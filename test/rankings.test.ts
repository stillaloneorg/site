import { beforeEach, expect, it } from "vitest";
import { pointsPerUnit } from "../src/desk/accept";
import { setHold } from "../src/desk/holds";
import { deleteAccount } from "../src/desk/people";
import { decideLine } from "../src/desk/reading";
import { publishTotals, readTotals } from "../src/desk/totals";
import {
  buildBoards, clearKept, leader, normaliseHandle, openedKinds, placing, readBoards,
  type Board, type BoardId, type Kind, type Scope,
} from "../src/rankings/board";
import { agent, db, first, page, second } from "./desk-fixtures";
import { countingDb } from "./helpers/sign-in";

const december = Date.UTC(2026, 11, 1) / 1000;
const at = december + 3600;
const choice = { period: "month", collection: null, at } as const;
const people: Scope = { view: "people", period: "month", collection: null };
const teams: Scope = { ...people, view: "teams" };
const everyKind: Kind[] = [
  "reading", "settling", "translation", "arbitration", "bilingual_passage",
  "check", "science_decision", "dispute_review", "dispute_accepted",
];

beforeEach(() => clearKept());

function addTeam(id: string, name: string) {
  // plain insert: no writer yet (row 20)
  return db.prepare("INSERT INTO teams (id, name) VALUES (?, ?)").bind(id, name).run();
}

function addPerson(id: string, handle: string, team: string | null = null) {
  // plain insert: no writer yet (row 04)
  return db.prepare("INSERT INTO people (id, handle, joined_at, team) VALUES (?, ?, 0, ?)")
    .bind(id, handle, team).run();
}

function markProject(id: string) {
  // plain insert: no writer yet (row 04)
  return db.prepare("UPDATE people SET project = 1 WHERE id = ?").bind(id).run();
}

async function readers(teamA: string | null = null, teamB: string | null = null) {
  await addPerson("reader-a", "alice", teamA);
  await addPerson("reader-b", "blair", teamB);
  await agent("agent-a", "reader-a");
  await agent("agent-b", "reader-b");
  await page();
}

function settle(line: string, person: string, time = at) {
  return decideLine(db, { line, decision: line, person, answer: "a", at: time });
}

async function read(at: number) {
  const kept = await readBoards(db, at);
  expect(kept).not.toBeNull();
  return kept!;
}

function board(built: Board[], id: BoardId) {
  const result = built.find(board => board.id === id);
  expect(result, id).toBeDefined();
  return result!;
}

function scores(built: Board[], id: BoardId) {
  return board(built, id).entries.map(({ name, points }) => [name, points]);
}

function failingDb(pattern: RegExp) {
  return new Proxy(db, {
    get(target, key: keyof D1Database) {
      if (key === "prepare") return (sql: string) => {
        if (pattern.test(sql)) throw new Error("Read failed");
        return target.prepare(sql);
      };
      return target[key].bind(target);
    },
  });
}

// Each call identifies the row that will supply the writer. Give each unit its own source event.
async function unopenedAward(work: "translation" | "bilingual_passage" | "check" | "science_decision" | "dispute_review",
  person: string, collection: string, unit: string) {
  const [kind, action] = {
    translation: ["work", "translation"], bilingual_passage: ["decision", "passage_decided"],
    check: ["work", "check"], science_decision: ["decision", "science_decision"], dispute_review: ["dispute", "vote"],
  }[work];
  await db.batch([
    db.prepare(`INSERT INTO events (kind, action, idem_key, at, person, team, collection, item)
      SELECT ?, ?, ?, ?, id, team, ?, ? FROM people WHERE id = ?`)
      .bind(kind, action, unit, at, collection, unit, person),
    db.prepare(`INSERT INTO ledger (event, source, person, team, work, collection, unit, points, month, at, status)
      SELECT id, id, person, team, ?, collection, item, ?, '2026-12', at, 'counted'
      FROM events WHERE kind = ? AND idem_key = ?`).bind(work, pointsPerUnit(work), kind, unit),
  ]);
}

async function denmarkExample() {
  await addTeam("t", "Team T");
  await readers("t");
  await db.exec("UPDATE units SET collection = 'denmark' WHERE id = 'p1'");
  const a = await first(at);
  await second(a.id, [], at);
  // plain insert: no writer yet (row 30)
  await unopenedAward("check", "reader-a", "other", "check-1");
  // plain insert: no writer yet (row 18)
  await unopenedAward("dispute_review", "reader-a", "denmark", "vote-1");
}

it("Only agreement or final settlement pays readers, once", async () => {
  await readers();
  await addPerson("s", "settler");
  const a = await first(at);
  expect(buildBoards(await read(at), people).every(b => b.ranking.length === 0)).toBe(true);
  await second(a.id, ["line"], at + 60);
  expect(buildBoards(await read(at + 60), people).every(b => b.ranking.length === 0)).toBe(true);

  await settle("line", "s", at + 120);
  await settle("line", "s", at + 121);
  const settled = buildBoards(await read(at + 121), people);
  expect(board(settled, "reading").entries).toMatchObject([
    { name: "@alice", points: 10, units: { reading: 1 } },
    { name: "@blair", points: 10, units: { reading: 1 } },
  ]);
  expect(board(settled, "settling").entries).toMatchObject([{ name: "@settler", points: 10, units: { settling: 1 } }]);

  await page("p2");
  const next = await first(at + 181, "p2", "first-p2");
  await second(next.id, [], at + 181, "p2", "second-p2");
  await second(next.id, [], at + 182, "p2", "second-p2");
  expect(board(buildBoards(await read(at + 182), people), "reading").entries).toMatchObject([
    { name: "@alice", points: 20, units: { reading: 2 } },
    { name: "@blair", points: 20, units: { reading: 2 } },
  ]);
});

it("A paid project settler counts in volunteers and in no rank or team sum", async () => {
  await addTeam("t", "Team T");
  await readers("t");
  await addPerson("s", "settler", "t");
  await markProject("s");
  const a = await first(at);
  await second(a.id, ["line"], at);
  await settle("line", "s");
  await publishTotals(db, at);
  expect((await readTotals(db, ["volunteers"])).values).toEqual({ volunteers: 3 });

  const kept = await read(at);
  const personal = buildBoards(kept, people);
  expect(scores(personal, "overall")).toEqual([["@alice", 10], ["@blair", 10]]);
  for (const b of personal) {
    expect(b.ranking.map(entry => entry.id)).not.toContain("s");
    expect(leader(b)?.first.id).not.toBe("s");
  }
  const byTeam = buildBoards(kept, teams);
  expect(scores(byTeam, "overall")).toEqual([["Team T", 10]]);
  expect(scores(byTeam, "settling")).toEqual([]);
  expect(leader(board(personal, "settling"))).toBeNull();
  for (const target of [{ handle: "settler" }, { person: "s" }] as const) {
    expect((await placing(db, { ...choice, ...target })).status).toBe("unknown");
  }

  await markProject("reader-a");
  expect(scores(buildBoards(await read(at + 30), people), "overall")).toEqual(scores(personal, "overall"));
  const refreshed = await read(at + 60);
  expect(scores(buildBoards(refreshed, people), "overall")).toEqual([["@blair", 10]]);
  expect(scores(buildBoards(refreshed, teams), "overall")).toEqual([]);
});

it("A late settlement, switch, hold and release keep the credited month and team", async () => {
  await addTeam("a", "Team A");
  await addTeam("b", "Team B");
  await readers("a");
  // plain insert: no writer yet (row 20)
  await db.prepare("UPDATE people SET team_next = 'b', team_next_from = ? WHERE id = 'reader-a'").bind(december).run();
  const november = december - 86400;
  const early = await first(november);
  await second(early.id, [], november);
  await page("p2");
  const late = await first(december - 60, "p2", "late");
  const before = await read(december - 60);
  expect(scores(buildBoards(before, people), "reading")).toEqual([["@alice", 10], ["@blair", 10]]);
  expect(scores(buildBoards(before, teams), "overall")).toEqual([["Team A", 10]]);

  const paid = await second(late.id, [], december + 60, "p2", "agreement");
  const sources = [late.id, paid.id];
  async function check(time: number, held: boolean) {
    const kept = await read(time);
    const personal = buildBoards(kept, people);
    const monthly = buildBoards(kept, teams);
    const lifetime = buildBoards(kept, { ...teams, period: "all" });
    for (const id of ["overall", "reading"] as const) {
      expect(scores(personal, id)).toEqual(held ? [] : [["@alice", 10], ["@blair", 10]]);
      expect(scores(monthly, id)).toEqual(held ? [] : [["Team B", 10]]);
      expect(scores(lifetime, id)).toEqual(held ? [["Team A", 10]] : [["Team A", 10], ["Team B", 10]]);
    }
    if (held) expect(personal.every(b => b.ranking.length === 0)).toBe(true);
  }
  await check(december + 60, false);
  await setHold(db, { action: "held", key: "hold-p2", sources, at: december + 61 });
  await check(december + 120, true);
  const january = Date.UTC(2027, 0, 1) / 1000;
  await setHold(db, { action: "released", key: "release-p2", sources, at: january });
  const released = await read(january);
  expect(scores(buildBoards(released, teams), "overall")).toEqual([]);
  expect(scores(buildBoards(released, { ...teams, period: "all" }), "overall")).toEqual([["Team A", 10], ["Team B", 10]]);
  await check(january - 1, false);
});

it("Overall reconciles with its parts for every filter", async () => {
  await denmarkExample();
  const kept = await read(at);
  for (const view of ["people", "teams"] as const) {
    const id = view === "people" ? "reader-a" : "t";
    for (const period of ["month", "all"] as const) {
      for (const collection of [null, "denmark", "other"]) {
        const built = buildBoards(kept, { view, period, collection }, everyKind);
        const overall = board(built, "overall").entries;
        for (const entry of overall) {
          expect(Object.values(entry.parts!).reduce((sum, points) => sum + points, 0)).toBe(entry.points);
          if (collection) expect(entry.parts).not.toHaveProperty("side_track");
        }
        if (collection === "other") {
          expect(overall).toEqual([]);
        } else {
          const entry = overall.find(entry => entry.id === id);
          expect(entry).toMatchObject({ points: collection ? 20 : 25, parts: { reading: 10, disputes: 10 } });
          if (!collection) expect(entry?.parts?.side_track).toBe(5);
        }
        expect(board(built, "side_track").entries).toMatchObject([{ id, points: 5, units: { check: 1 } }]);
      }
    }
  }
});

it("Boundary ties, handles below the list and You use the same ranks", async () => {
  await readers();
  const settlers = Array.from({ length: 55 }, (_, i) => ({
    id: "id-" + String(54 - i).padStart(2, "0"),
    handle: "settler_" + String(i).padStart(2, "0"),
  }));
  for (const { id, handle } of settlers) await addPerson(id, handle);

  async function decisions(unit: string, owners: string[], time: number) {
    const lines = owners.map((_, i) => unit + "-line-" + i);
    const a = await first(time, unit, "first-" + unit);
    await second(a.id, lines, time, unit, "second-" + unit);
    for (const [i, line] of lines.entries()) await settle(line, owners[i], time);
  }

  await decisions("p1", settlers.map(s => s.id), december - 1);
  const november = board(buildBoards(await read(december - 1), people), "settling");
  expect(november.ranking).toHaveLength(55);
  expect(november.entries.map(({ name, place }) => [name, place]))
    .toEqual(settlers.slice(0, 50).map(({ handle }) => ["@" + handle, 1]));
  expect(november.moreTied).toBe(5);
  expect(leader(november)).toEqual({ first: november.entries[0], tied: 54 });

  // Two leaders, seven at third and three at tenth. Ten more settlers score one line each.
  const linesPerPerson = [4, 4, ...Array(7).fill(3), 2, 2, 2, ...Array(10).fill(1)];
  await page("p2");
  await decisions("p2", linesPerPerson.flatMap((count, i) => Array<string>(count).fill(settlers[i].id)), at);
  const kept = await read(at);
  const monthly = board(buildBoards(kept, people), "settling");
  const expectedPlaces = [1, 1, 3, 3, 3, 3, 3, 3, 3, 10, 10, 10];
  expect(monthly.entries.map(({ name, place }) => [name, place]))
    .toEqual(expectedPlaces.map((place, i) => ["@" + settlers[i].handle, place]));
  expect(monthly.moreTied).toBe(0);
  expect(leader(monthly)).toEqual({ first: monthly.entries[0], tied: 1 });
  const top = await placing(db, { ...choice, person: settlers[0].id });
  expect(top.boards.overall).toEqual({ place: 1, points: 40 });

  // All time, 22 settlers and both readers have more than this person's November award.
  const lifetime = board(buildBoards(kept, { ...people, period: "all" }), "overall");
  const below = settlers[54];
  expect(lifetime.entries).toHaveLength(24);
  expect(lifetime.entries.map(e => e.id)).not.toContain(below.id);
  expect(lifetime.ranking.find(e => e.id === below.id)).toMatchObject({ place: 25, points: 10 });
  const query = { ...choice, period: "all" } as const;
  const finder = await placing(db, { ...query, handle: "  @" + below.handle.toUpperCase() + " " });
  expect(finder.status).toBe("placed");
  expect(finder.boards).toEqual({
    overall: { place: 25, points: 10, toNext: 10 },
    settling: { place: 23, points: 10 },
  });
  expect(await placing(db, { ...query, person: below.id })).toEqual(finder);
}, 30_000);

it("Deletion removes identity and keeps team points", async () => {
  await addTeam("t", "Team T");
  await readers("t", "t");
  await addPerson("s", "settler", "t");
  const a = await first(at);
  await second(a.id, ["one", "two"], at);
  await settle("one", "s");
  await settle("two", "s");
  const kept = await read(at);
  expect(scores(buildBoards(kept, people), "overall")).toEqual([["@settler", 20], ["@alice", 10], ["@blair", 10]]);
  const before = buildBoards(kept, teams);
  expect(scores(before, "overall")).toEqual([["Team T", 40]]);
  expect((await placing(db, { ...choice, person: "s" })).boards.overall).toEqual({ place: 1, points: 20 });

  await deleteAccount(db, { person: "s", at: at + 1 });
  for (const target of [{ handle: "settler" }, { person: "s" }] as const) {
    expect((await placing(db, { ...choice, ...target, at: at + 1 })).status).toBe("unknown");
  }
  expect(board(buildBoards(await read(at + 59), people), "overall").entries[0].name).toBe("@settler");
  const refreshed = await read(at + 60);
  const after = buildBoards(refreshed, people);
  expect(leader(board(after, "overall"))).toMatchObject({ first: { name: "@alice", place: 1 }, tied: 1 });
  for (const b of after) {
    expect(b.ranking.map(e => e.name)).not.toContain("@settler");
    expect(b.ranking.map(e => e.id)).not.toContain("s");
  }
  expect(buildBoards(refreshed, teams)).toEqual(before);
});

it("The finder and You distinguish no place, unknown identity and a failed read", async () => {
  await addPerson("m", "marta_r");
  await addPerson("p", "project_user");
  await markProject("p");
  expect(normaliseHandle("  @Marta_R ")).toBe("marta_r");
  for (const handle of ["a", "bad handle", "<b>", "@@marta_r"]) {
    expect(normaliseHandle(handle)).toBeNull();
    expect((await placing(failingDb(/FROM people/i), { ...choice, handle })).status).toBe("unknown");
  }
  for (const target of [{ handle: "  @Marta_R " }, { person: "m" }] as const) {
    expect((await placing(db, { ...choice, ...target })).status).toBe("no_place");
    expect((await placing(failingDb(/FROM people/i), { ...choice, ...target })).status).toBe("unavailable");
  }
  for (const handle of ["project_user", "missing_handle"]) {
    expect((await placing(db, { ...choice, handle })).status).toBe("unknown");
  }
});

it("Only opened kinds contribute to Overall and open their boards", async () => {
  await denmarkExample();
  const kept = await read(at);
  expect(openedKinds).toEqual(["reading", "settling"]);
  const launch = buildBoards(kept, people);
  expect(launch.map(b => [b.id, b.title, b.open])).toEqual([
    ["overall", "Overall", true], ["reading", "Reading", true], ["settling", "Settling", true],
    ["translating", "Translating", false], ["side_track", "Side track", false],
  ]);
  expect(scores(launch, "overall")).toEqual([["@alice", 10], ["@blair", 10]]);
  expect(board(launch, "side_track").ranking).toEqual([]);
  const opened = buildBoards(kept, people, everyKind);
  expect(opened.every(b => b.open)).toBe(true);
  expect(scores(opened, "overall")).toEqual([["@alice", 25], ["@blair", 10]]);
  expect(scores(opened, "side_track")).toEqual([["@alice", 5]]);
});

it("The lookup returns status, UTC season, observation time and scope URL", async () => {
  await denmarkExample();
  await addPerson("m", "marta_r");
  await addTeam("empty", "Empty");
  await read(at);
  const query = { ...choice, at: at + 30 };
  const season = { month: "2026-12", start: december, end: Date.UTC(2027, 0, 1) / 1000 };
  const observed = { season, asOf: at };
  const empty = { boards: {}, kinds: {} };
  const defaultUrl = "/rankings";
  expect(await placing(db, { ...query, person: "reader-a" })).toEqual({
    ...observed, status: "placed", url: defaultUrl,
    boards: { overall: { place: 1, points: 10 }, reading: { place: 1, points: 10 } },
    kinds: { reading: { points: 10, units: 1 } },
  });
  const teamQuery = { ...query, period: "all", collection: "denmark", opened: everyKind } as const;
  const url = "/rankings?view=teams&period=all&collection=denmark";
  expect(await placing(db, { ...teamQuery, team: "t" })).toEqual({
    ...observed, status: "placed", url,
    boards: { overall: { place: 1, points: 20 }, reading: { place: 1, points: 10 }, side_track: { place: 1, points: 5 } },
    kinds: { reading: { points: 10, units: 1 }, dispute_review: { points: 10, units: 1 }, check: { points: 5, units: 1 } },
  });
  expect(await placing(db, { ...teamQuery, team: "empty" })).toEqual({ ...observed, ...empty, url, status: "no_place" });
  expect(await placing(db, { ...teamQuery, team: "absent" })).toEqual({ ...observed, ...empty, url, status: "unknown" });
  expect(await placing(db, { ...query, person: "m", period: "all" })).toEqual({
    ...observed, ...empty, status: "no_place", url: "/rankings?period=all",
  });
  expect(await placing(db, { ...query, handle: "missing" })).toEqual({
    ...observed, ...empty, status: "unknown", url: defaultUrl,
  });
  for (const target of [{ person: "reader-a" }, { handle: "alice" }] as const) {
    expect(await placing(failingDb(/FROM ledger g/i), { ...choice, ...target, at: at + 60 })).toEqual({
      ...empty, season, asOf: null, url: defaultUrl, status: "unavailable",
    });
  }
});

it("The lookup matches the page", async () => {
  await readers();
  await addPerson("s", "settler");
  const a = await first(at);
  await second(a.id, ["one"], at);
  await settle("one", "s");
  const kept = await read(at);
  const [entry] = board(buildBoards(kept, people), "settling").entries;
  expect(entry).toMatchObject({ id: "s", place: 1, points: 10 });
  const result = await placing(db, { ...choice, person: "s", at: at + 18 });
  expect(result.status).toBe("placed");
  expect(result.boards.settling).toEqual({ place: entry.place, points: entry.points });
  expect(result.asOf).toBe(kept.asOf);
});

it("Reading counts credited readings, Settling counts lines and mixed boards keep units by kind", async () => {
  await addTeam("t", "Team T");
  await readers("t", "t");
  await addPerson("s", "settler", "t");
  const a = await first(at);
  await second(a.id, ["one", "two"], at);
  await settle("one", "s");
  await settle("two", "s");
  // plain insert: no writer yet (row 12)
  for (const unit of ["passage-a", "passage-b"]) await unopenedAward("translation", "s", "archive", unit);
  // plain insert: no writer yet (row 12)
  await unopenedAward("bilingual_passage", "s", "archive", "bilingual-a");
  // plain insert: no writer yet (row 30)
  await unopenedAward("check", "s", "science", "check-a");
  // plain insert: no writer yet (row 30)
  await unopenedAward("science_decision", "s", "science", "decision-a");

  const kept = await read(at);
  const byTeam = buildBoards(kept, teams, everyKind);
  expect(board(byTeam, "reading").entries).toMatchObject([{ id: "t", points: 20, units: { reading: 2 } }]);
  expect(board(byTeam, "settling").entries).toMatchObject([{ id: "t", points: 20, units: { settling: 2 } }]);
  const byPerson = buildBoards(kept, people, everyKind);
  const [translated] = board(byPerson, "translating").entries;
  expect(translated).toMatchObject({ id: "s", points: 30 });
  expect(translated.units).toEqual({ translation: 2, bilingual_passage: 1 });
  const [side] = board(byPerson, "side_track").entries;
  expect(side.points).toBe(15);
  expect(side.units).toEqual({ check: 1, science_decision: 1 });
  expect((await placing(db, { ...choice, person: "s", opened: everyKind })).kinds).toEqual({
    translation: { points: 10, units: 2 }, bilingual_passage: { points: 20, units: 1 }, settling: { points: 20, units: 2 },
    check: { points: 5, units: 1 }, science_decision: { points: 10, units: 1 },
  });
});

it("One grouped read serves both periods until expiry or a new UTC month, and a failed read is retried", async () => {
  await readers();
  const a = await first(december - 60);
  await second(a.id, [], december - 60);
  const counted = countingDb(db);
  const previous = await readBoards(counted.db, december - 2);
  expect(previous).toMatchObject({ month: "2026-11", asOf: december - 2 });
  expect(await readBoards(counted.db, december - 1)).toEqual(previous);
  expect(counted.count()).toBe(1);

  const current = await readBoards(counted.db, december);
  expect(current).toMatchObject({ month: "2026-12", asOf: december });
  expect(scores(buildBoards(current!, people), "reading")).toEqual([]);
  expect(scores(buildBoards(current!, { ...people, period: "all" }), "reading")).toEqual([["@alice", 10], ["@blair", 10]]);
  expect(await readBoards(counted.db, december + 59)).toEqual(current);
  expect(counted.count()).toBe(2);

  expect(await readBoards(failingDb(/FROM ledger g/i), december + 60)).toBeNull();
  expect(await readBoards(counted.db, december + 60)).toMatchObject({ month: "2026-12", asOf: december + 60 });
  expect(counted.count()).toBe(3);
  expect(await readBoards(counted.db, december + 59)).toMatchObject({ asOf: december + 59 });
  expect(counted.count()).toBe(4);
});

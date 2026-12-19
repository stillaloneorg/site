import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { pointsPerUnit } from "../src/desk/accept";
import { setHold } from "../src/desk/holds";
import { deleteAccount } from "../src/desk/people";
import { decideLine, recordReading } from "../src/desk/reading";
import { publishTotals, readTotals } from "../src/desk/totals";
import { app } from "../src/index";
import {
  buildBoards, clearKept, leader, normaliseHandle, openedKinds, placing, readBoards,
  type Board, type BoardId, type Kind, type Scope,
} from "../src/rankings/board";
import { awardTotalsDiffer, fooFighter, db, first, page, rows, second, thirdChecked } from "./desk-fixtures";
import { countingDb, signedInPerson, testEnv } from "./helpers/sign-in";

const december = Date.UTC(2026, 11, 1) / 1000;
const at = december + 3600;
const choice = { period: "month", collection: null, at } as const;
const people: Scope = { view: "people", period: "month", collection: null };
const teams: Scope = { ...people, view: "teams" };
const everyKind: Kind[] = [
  "reading", "settling", "translation", "arbitration", "bilingual_passage", "flag_check",
  "check", "science_decision", "dispute_review", "dispute_accepted",
];

beforeEach(() => clearKept());

afterEach(() => {
  vi.useRealTimers();
});

// December 2026, after `at` (december + 3600), so a run across 00:00 UTC cannot change the month.
function pinClock() {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(Date.UTC(2026, 11, 15, 12)));
}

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
  await fooFighter("agent-a", "reader-a");
  await fooFighter("agent-b", "reader-b", "gpt", "gpt-6.2-astra", "high");
  await page();
}

async function settle(line: string, person: string, time = at) {
  const unit = await db.prepare("SELECT unit FROM lines WHERE id = ?").bind(line).first<string>("unit");
  await thirdChecked(unit!);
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
async function unopenedAward(work: "translation" | "bilingual_passage" | "check" | "science_decision" | "dispute_review" | "description_check",
  person: string, collection: string, unit: string) {
  const [kind, action] = {
    translation: ["work", "translation"], bilingual_passage: ["decision", "passage_decided"],
    check: ["work", "check"], description_check: ["work", "description_check"], science_decision: ["decision", "science_decision"], dispute_review: ["dispute", "vote"],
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
  // plain insert: no writer yet (row 08)
  await db.prepare(`INSERT INTO projects (id, kind, state, data, "commit", changed_at)
    VALUES (?, ?, ?, ?, 'sample', 0)`).bind("denmark", "collection", "open", '{"title":"Denmark"}').run();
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

  await settle("a2:1", "s", at + 120);
  await settle("a2:1", "s", at + 121);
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
  await settle("a2:1", "s");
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
  pinClock();
  await readers();
  const settlers = Array.from({ length: 55 }, (_, i) => ({
    id: "id-" + String(54 - i).padStart(2, "0"),
    handle: "settler_" + String(i).padStart(2, "0"),
  }));
  for (const { id, handle } of settlers) await addPerson(id, handle);

  async function decisions(unit: string, owners: string[], time: number) {
    const attempt = "second-" + unit;
    const lines = owners.map((_, i) => `${attempt}:${i + 1}`);
    const a = await first(time, unit, "first-" + unit);
    await second(a.id, lines, time, unit, attempt);
    for (const [i, line] of lines.entries()) await settle(line, owners[i], time);
  }

  await decisions("p1", settlers.map(s => s.id), december - 1);
  const november = board(buildBoards(await read(december - 1), people), "settling");
  expect(november.ranking).toHaveLength(55);
  expect(november.entries.map(({ name, place }) => [name, place]))
    .toEqual(settlers.slice(0, 50).map(({ handle }) => ["@" + handle, 1]));
  expect(november.moreTied).toBe(5);
  expect(leader(november)).toEqual({ first: november.entries[0], tied: 54 });

  // December awards below would split this tie. All time still shows it; this month would not.
  const observedAt = Math.floor(Date.now() / 1000);
  const tied = board(buildBoards(await read(observedAt), { view: "people", period: "all", collection: null }), "settling");
  expect(tied.moreTied).toBe(5);
  const tiedPage = await body(await app.request("https://site.test/progress?period=all", undefined, testEnv()));
  expect(section(tiedPage, "settling")).toContain("and 5 more tied · use Find a volunteer");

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
  await settle("a2:1", "s");
  await settle("a2:2", "s");
  const kept = await read(at);
  expect(scores(buildBoards(kept, people), "overall")).toEqual([["@settler", 20], ["@alice", 10], ["@blair", 10]]);
  const before = {
    month: buildBoards(kept, teams),
    all: buildBoards(kept, { ...teams, period: "all" }),
  };
  expect(scores(before.month, "overall")).toEqual([["Team T", 40]]);
  expect((await placing(db, { ...choice, person: "s" })).boards.overall).toEqual({ place: 1, points: 20 });

  await deleteAccount(db, { person: "s", at: at + 1 });
  for (const target of [{ handle: "settler" }, { person: "s" }] as const) {
    expect((await placing(db, { ...choice, ...target, at: at + 1 })).status).toBe("unknown");
  }
  expect(board(buildBoards(await read(at + 59), people), "overall").entries[0].name).toBe("@settler");
  const refreshed = await read(at + 60);
  for (const period of ["month", "all"] as const) {
    const after = buildBoards(refreshed, { ...people, period });
    expect(leader(board(after, "overall"))).toMatchObject({ first: { name: "@alice", place: 1 }, tied: 1 });
    for (const b of after) {
      expect(b.ranking.map(e => e.name)).not.toContain("@settler");
      expect(b.ranking.map(e => e.id)).not.toContain("s");
    }
    expect(buildBoards(refreshed, { ...teams, period })).toEqual(before[period]);
  }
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
  expect(openedKinds).toEqual(["reading", "settling", "translation", "arbitration", "bilingual_passage", "flag_check", "check", "science_decision", "dispute_review", "dispute_accepted"]);
  const launch = buildBoards(kept, people);
  expect(launch.map(b => [b.id, b.title, b.open])).toEqual([
    ["overall", "Overall", true], ["reading", "Reading", true], ["settling", "Settling", true],
    ["translating", "Translating", true], ["side_track", "Side track", true],
  ]);
  expect(scores(launch, "overall")).toEqual([["@alice", 25], ["@blair", 10]]);
  expect(scores(launch, "side_track")).toEqual([["@alice", 5]]);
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
  const defaultUrl = "/progress#people";
  expect(await placing(db, { ...query, person: "reader-a" })).toEqual({
    ...observed, status: "placed", url: defaultUrl,
    boards: { overall: { place: 1, points: 25 }, reading: { place: 1, points: 10 }, side_track: { place: 1, points: 5 } },
    kinds: { reading: { points: 10, units: 1 }, dispute_review: { points: 10, units: 1 }, check: { points: 5, units: 1 } },
  });
  const teamQuery = { ...query, period: "all", collection: "denmark", opened: everyKind } as const;
  const url = "/progress?view=teams&period=all&collection=denmark#people";
  expect(await placing(db, { ...teamQuery, team: "t" })).toEqual({
    ...observed, status: "placed", url,
    boards: { overall: { place: 1, points: 20 }, reading: { place: 1, points: 10 }, side_track: { place: 1, points: 5 } },
    kinds: { reading: { points: 10, units: 1 }, dispute_review: { points: 10, units: 1 }, check: { points: 5, units: 1 } },
  });
  expect(await placing(db, { ...teamQuery, team: "empty" })).toEqual({ ...observed, ...empty, url, status: "no_place" });
  expect(await placing(db, { ...teamQuery, team: "absent" })).toEqual({ ...observed, ...empty, url, status: "unknown" });
  expect(await placing(db, { ...query, person: "m", period: "all" })).toEqual({
    ...observed, ...empty, status: "no_place", url: "/progress?period=all#people",
  });
  expect(await placing(db, { ...query, handle: "missing" })).toEqual({
    ...observed, ...empty, status: "unknown", url: defaultUrl,
  });
  for (const target of [{ person: "reader-a" }, { handle: "alice" }] as const) {
    expect(await placing(failingDb(/FROM award_totals a/i), { ...choice, ...target, at: at + 60 })).toEqual({
      ...empty, season, asOf: null, url: defaultUrl, status: "unavailable",
    });
  }
});

it("The lookup counts kinds only in the chosen collection", async () => {
  await denmarkExample();
  await page("p2");
  await db.exec("UPDATE units SET collection = 'other' WHERE id = 'p2'");
  const b = await first(at, "p2", "first-p2");
  await second(b.id, [], at, "p2", "second-p2");
  await read(at);
  const result = await placing(db, { ...choice, collection: "denmark", person: "reader-a", at: at + 30 });
  expect(result.kinds.reading).toEqual({ points: 10, units: 1 });
  expect(result.boards.reading?.points).toBe(10);
  const everywhere = await placing(db, { ...choice, collection: null, person: "reader-a", at: at + 30 });
  expect(everywhere.kinds.reading).toEqual({ points: 20, units: 2 });
  expect(everywhere.url).toBe("/progress#people");
});

it("The lookup ignores kept rows from a different UTC month", async () => {
  await readers();
  const a = await first(december - 60);
  await second(a.id, [], december - 60);
  const november = await read(december - 1);
  for (const unit of ["p2", "p3"]) {
    await page(unit);
    const b = await first(at, unit, "first-" + unit);
    await second(b.id, [], at, unit, "second-" + unit);
  }
  const result = await placing(db, { ...choice, person: "reader-a", kept: november });
  expect(result.boards.reading).toEqual({ place: 1, points: 20 });
  expect(result.kinds.reading).toEqual({ points: 20, units: 2 });
  expect(result.asOf).toBe(at);
});

it("The lookup matches the page", async () => {
  await readers();
  await addPerson("s", "settler");
  const a = await first(at);
  await second(a.id, ["one"], at);
  await settle("a2:1", "s");
  const kept = await read(at);
  const [entry] = board(buildBoards(kept, people), "settling").entries;
  expect(entry).toMatchObject({ id: "s", place: 1, points: 10 });
  const result = await placing(db, { ...choice, person: "s", at: at + 18 });
  expect(result.status).toBe("placed");
  expect(result.boards.settling).toEqual({ place: entry.place, points: entry.points });
  expect(result.asOf).toBe(kept.asOf);
});

it("The lookup matches the page over HTTP", async () => {
  pinClock();
  const t = Math.floor(Date.now() / 1000);
  await readers();
  await addPerson("s", "settler");
  const a = await first(t);
  await second(a.id, ["one"], t);
  await settle("a2:1", "s", t);

  const html = await body(await app.request("https://site.test/progress", undefined, testEnv()));
  const result = await placing(db, { period: "month", collection: null, person: "s", at: t });
  expect(result.status).toBe("placed");
  const settled = result.boards.settling;
  expect(settled).toBeDefined();
  if (!settled || result.asOf === null) throw new Error("lookup");
  const row = `<td>${settled.place}</td><td><ahref="/@settler">@settler</a></td><td>${settled.points}</td>`;
  expect(section(html, "settling").replace(/\s+/g, "")).toContain(row);
  expect(html).toContain("as of " + new Date(result.asOf * 1000).toISOString().slice(0, 16).replace("T", " ") + " UTC");

  const again = await body(await app.request("https://site.test" + result.url, undefined, testEnv()));
  expect(section(again, "settling").replace(/\s+/g, "")).toContain(row);
});

it("Reading counts credited readings, Settling counts lines and mixed boards keep units by kind", async () => {
  await addTeam("t", "Team T");
  await readers("t", "t");
  await addPerson("s", "settler", "t");
  const a = await first(at);
  await second(a.id, ["one", "two"], at);
  await settle("a2:1", "s");
  await settle("a2:2", "s");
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

it("A description check's points count with reading and add no page read (P305)", async () => {
  await readers();
  const a = await first(at);
  await second(a.id, [], at);
  // plain insert: the check's own writer is tested in document-descriptions
  await unopenedAward("description_check", "reader-a", "archive", "check-d001");
  const built = buildBoards(await read(at), people, everyKind);
  expect(board(built, "reading").entries.find(entry => entry.id === "reader-a"))
    .toMatchObject({ points: 13, units: { reading: 1 } });
  expect(board(built, "overall").entries.find(entry => entry.id === "reader-a")).toMatchObject({ points: 13 });
  expect((await placing(db, { ...choice, person: "reader-a", opened: everyKind })).kinds)
    .toEqual({ reading: { points: 13, units: 1 } });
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

  expect(await readBoards(failingDb(/FROM award_totals a/i), december + 60)).toBeNull();
  expect(await readBoards(counted.db, december + 60)).toMatchObject({ month: "2026-12", asOf: december + 60 });
  expect(counted.count()).toBe(3);
  expect(await readBoards(counted.db, december + 59)).toMatchObject({ asOf: december + 59 });
  expect(counted.count()).toBe(4);
});

function section(html: string, boardId: string) {
  const found = new RegExp(`<section\\b[^>]*data-board="${boardId}"[^>]*>[\\s\\S]*?</section>`).exec(html);
  expect(found, boardId).not.toBeNull();
  return found![0];
}

async function body(response: Response) {
  expect(response.status).toBe(200);
  return response.text();
}

function anchor(html: string, text: string) {
  const tag = [...html.matchAll(/<a\b([^>]*)>([^<]*)<\/a>/g)].find(match => match[2].trim() === text);
  return tag?.[1].match(/\bhref="([^"]*)"/)?.[1].replaceAll("&amp;", "&");
}

const openBoards = ["overall", "reading", "settling", "translating", "side_track"] as const;
const allBoards = openBoards;

it("Empty, unopened, failed and as-of have distinct output", async () => {
  pinClock();
  const html = await body(await app.request("https://site.test/progress", undefined, testEnv()));
  for (const id of openBoards) {
    const block = section(html, id);
    expect(block).toContain('data-state="empty"');
    expect(block).toContain("Nothing accepted here yet for this choice.");
  }
  expect(html).toMatch(/[A-Z][a-z]+ \d{4} · day \d+ of \d+ · closes 00:00 UTC/);
  expect(html).toContain("December 2026 · day 15 of 31 · closes 00:00 UTC");
  const seasonAt = html.indexOf("closes 00:00 UTC");
  const controlsAt = html.indexOf('class="rk-controls"');
  expect(seasonAt).toBeGreaterThanOrEqual(0);
  expect(controlsAt).toBeGreaterThan(seasonAt);
  expect(html).toMatch(/as of \d{4}-\d{2}-\d{2} \d{2}:\d{2} UTC/);
  const how = html.slice(html.indexOf("How points work"), html.indexOf("</main>")).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  expect(how).toMatch(/Reading\b.{0,80}\b10\b.{0,80}\bpage\b/);
  expect(how).toMatch(/Settling\b.{0,80}\b10\b.{0,80}\bline\b/);
  expect(how).toMatch(/Translation\s+5\s+page\s+Translating\s+Arbitration\s+3\s+page\s+Translating\s+Bilingual passage\s+20\s+passage\s+Translating/);
  expect(how).toMatch(/Check\s+5\s+entry or candidate\s+Side track/);

  clearKept();
  const failed = await body(await app.request("https://site.test/progress", undefined, {
    ...testEnv(), DB: failingDb(/FROM award_totals a/),
  }));
  for (const id of allBoards) {
    const block = section(failed, id);
    expect(block).toContain('data-state="failed"');
    expect(block).toContain("Not available right now");
    expect(block).not.toContain("<table");
  }
  expect(failed).not.toContain("First in");
  expect(failed).not.toContain("as of");
  expect(anchor(failed, "People")).toBe("/progress#people");
  expect(anchor(failed, "Teams")).toBe("/progress?view=teams#people");

  const again = await body(await app.request("https://site.test/progress", undefined, testEnv()));
  for (const id of openBoards) expect(section(again, id)).toContain('data-state="empty"');
});

it("Collections: admitted, paused, failed read and malformed id", async () => {
  pinClock();
  const t = Math.floor(Date.now() / 1000);
  // plain insert: no writer yet (row 08)
  for (const [id, kind, state, data] of [
    ["denmark", "collection", "open", '{"title":"Denmark"}'],
    ["paused-one", "collection", "paused", "{}"],
    ["draft-one", "collection", "draft", "{}"],
    ["check-one", "checking", "open", "{}"],
  ] as const) {
    await db.prepare(`INSERT INTO projects (id, kind, state, data, "commit", changed_at)
      VALUES (?, ?, ?, ?, 'sample', 0)`).bind(id, kind, state, data).run();
  }
  await readers();
  await db.exec("UPDATE units SET collection = 'denmark' WHERE id = 'p1'");
  const denmark = await first(t);
  await second(denmark.id, [], t);
  await addPerson("reader-c", "cara");
  await addPerson("reader-d", "drew");
  await fooFighter("agent-c", "reader-c");
  await fooFighter("agent-d", "reader-d", "gpt", "gpt-6.2-astra", "high");
  await page("p2");
  await db.exec("UPDATE units SET collection = 'other' WHERE id = 'p2'");
  const other = await recordReading(db, {
    page: "p2", attempt: "o1", agent: "agent-c", result: "passed_checks", at: t,
  });
  await recordReading(db, {
    page: "p2", attempt: "o2", agent: "agent-d", result: "passed_checks",
    comparison: { reading: other.id, items: [] }, at: t,
  });

  const html = await body(await app.request("https://site.test/progress", undefined, testEnv()));
  expect(html).toContain('<option value="denmark">');
  expect(html).toContain('<option value="paused-one">');
  expect(html).not.toContain("draft-one");
  expect(html).not.toContain("check-one");

  const chosen = await body(await app.request("https://site.test/progress?collection=denmark", undefined, testEnv()));
  const side = section(chosen, "side_track");
  expect(side).toContain('data-state="empty"');
  expect(side).toContain("Nothing accepted here yet for this choice.");
  expect(side).toContain("Side track counts every project");

  clearKept();
  const filtered = await body(await app.request("https://site.test/progress?collection=denmark", undefined, {
    ...testEnv(), DB: failingDb(/FROM projects/),
  }));
  expect(filtered).toContain("Collections not available right now");
  expect(filtered).not.toContain("<select");
  const boards = allBoards.map(id => section(filtered, id)).join("\n");
  expect(boards).toContain("@alice");
  expect(boards).toContain("@blair");
  expect(boards).not.toContain("@cara");
  expect(boards).not.toContain("@drew");
  expect(anchor(filtered, "Teams")).toContain("collection=denmark");

  const malformed = await body(await app.request("https://site.test/progress?collection=Z%3Cb%3E", undefined, testEnv()));
  expect(malformed).toContain("All collections");
  expect(malformed).not.toContain("Z<b>");

  function captions(pageHtml: string) {
    const found = [...pageHtml.matchAll(/<caption\b[^>]*>([\s\S]*?)<\/caption>/g)].map(match => match[1].trim());
    expect(found.length).toBeGreaterThan(0);
    return found;
  }

  const draft = await body(await app.request("https://site.test/progress?collection=draft-one", undefined, testEnv()));
  for (const caption of captions(draft)) {
    expect(caption.endsWith("All collections")).toBe(true);
    expect(caption).not.toContain("draft-one");
  }
  for (const id of ["overall", "reading"] as const) {
    const block = section(draft, id);
    expect(block).toContain("@alice");
    expect(block).toContain("@cara");
  }

  clearKept();
  const rejected = await body(await app.request("https://site.test/progress?collection=Z%3Cb%3E", undefined, {
    ...testEnv(), DB: failingDb(/FROM projects/),
  }));
  for (const caption of captions(rejected)) expect(caption.endsWith("All collections")).toBe(true);
  expect(rejected).toContain("@alice");
  expect(rejected).toContain("@cara");
  expect(rejected).not.toContain("Z&lt;b&gt;");

  function finder(html: string) {
    const found = html.match(/<p\b[^>]*role="status"[^>]*>[\s\S]*?<\/p>/);
    expect(found, "finder").not.toBeNull();
    return found![0];
  }

  for (const collection of ["absent-one", "draft-one"]) {
    const found = await body(await app.request(`https://site.test/progress?collection=${collection}&find=cara`, undefined, testEnv()));
    const sentence = finder(found);
    expect(sentence).toContain("@cara");
    expect(sentence).toContain("Overall 1st");
    expect(sentence).not.toContain("No place in this choice yet");
    expect(anchor(found, "Teams")).not.toContain("collection=");
  }

  const paused = await body(await app.request("https://site.test/progress?collection=paused-one&find=cara", undefined, testEnv()));
  expect(finder(paused)).toContain("No place in this choice yet");
  expect(anchor(paused, "Teams")).toContain("collection=paused-one");
});

it("Teams with no team awards and tied leaders", async () => {
  pinClock();
  const t = Math.floor(Date.now() / 1000);
  const handles = ["bruno", "anna"];
  await readers();
  await addPerson("s-bruno", handles[0]);
  await addPerson("s-anna", handles[1]);
  const reading = await first(t);
  await second(reading.id, ["line-a", "line-b"], t);
  await settle("a2:1", "s-bruno", t);
  await settle("a2:2", "s-anna", t);

  const teamsHtml = await body(await app.request("https://site.test/progress?view=teams", undefined, testEnv()));
  for (const id of openBoards) {
    const block = section(teamsHtml, id);
    expect(block).toContain('data-state="teams-empty"');
    expect(block).toContain("No team has accepted work yet.");
    expect(block).toContain('<a href="/account/team">Create or join a team</a>');
  }
  const peopleHtml = await body(await app.request("https://site.test/progress", undefined, testEnv()));
  expect(peopleHtml).toContain("First in Settling · @" + [...handles].sort()[0] + " and 1 more tied");

  const teamNames = ["Bravo", "Alpha"];
  await addTeam("ta", teamNames[0]);
  await addTeam("tb", teamNames[1]);
  await addPerson("m-bravo", "member_b", "ta");
  await addPerson("m-alpha", "member_a", "tb");
  await page("p2");
  const tied = await first(t, "p2", "first-p2");
  await second(tied.id, ["one", "two"], t, "p2", "second-p2");
  await settle("second-p2:1", "m-bravo", t);
  await settle("second-p2:2", "m-alpha", t);
  clearKept();
  const tiedTeams = await body(await app.request("https://site.test/progress?view=teams", undefined, testEnv()));
  const overall = section(tiedTeams, "overall").replace(/\s+/g, "");
  for (const name of teamNames) expect(overall).toContain(`<td>1</td><td><ahref="/team/${name === "Bravo" ? "ta" : "tb"}">${name}</a></td>`);
  const leader = [...tiedTeams.matchAll(/<p class="rk-leader">([\s\S]*?)<\/p>/g)].map(match => match[1])
    .find(line => line.startsWith("First in Overall"));
  expect(leader).toContain("First in Overall · " + [...teamNames].sort()[0] + " and 1 more tied");
});

it("Team names link to their team page and the empty Teams view links to the Team tab", async () => {
  pinClock();
  const t = Math.floor(Date.now() / 1000);
  const env = testEnv();
  const empty = await body(await app.request("https://site.test/progress?view=teams", undefined, env));
  expect(empty).toContain("No team has accepted work yet.");
  expect(anchor(empty, "Create or join a team")).toBe("/account/team");
  expect(empty).not.toContain("Teams open with the team pages.");
  await addTeam("ta", "Alpha");
  await addTeam("tb", "Bravo");
  await readers("ta", "tb");
  const reading = await first(t);
  await second(reading.id, [], t);
  clearKept();
  const html = await body(await app.request("https://site.test/progress?view=teams", undefined, env));
  expect(anchor(section(html, "overall"), "Alpha")).toBe("/team/ta");
  expect(anchor(section(html, "overall"), "Bravo")).toBe("/team/tb");
  const personal = await body(await app.request("https://site.test/progress", undefined, env));
  expect(personal).not.toContain('href="/team/');
});

it("The boards work without script", async () => {
  pinClock();
  const t = Math.floor(Date.now() / 1000);
  await addTeam("t", "Team T");
  await readers("t", "t");
  const awarded = await first(t);
  await second(awarded.id, [], t);

  const env = testEnv();
  const teamsAll = await body(await app.request("https://site.test/progress?view=teams&period=all", undefined, env));
  expect(teamsAll).toContain('id="people"');
  const captions = [...teamsAll.matchAll(/<caption\b[^>]*>([\s\S]*?)<\/caption>/g)].map(match => match[1]);
  expect(captions.length).toBeGreaterThan(0);
  for (const caption of captions) {
    expect(caption).toContain("Teams");
    expect(caption).toContain("All time");
  }
  const forms = [...teamsAll.matchAll(/<form\b[^>]*>/g)];
  expect(forms.length).toBeGreaterThan(0);
  for (const form of forms) expect(form[0]).toContain('method="get" action="/progress#people"');
  const controls = teamsAll.slice(teamsAll.indexOf('class="rk-controls"'), teamsAll.indexOf("</form>"));
  expect(controls.match(/href="\/progress[^"]*#people"/g)).toHaveLength(4);
});

it("Unknown filters fall back", async () => {
  const env = testEnv();
  function scopeOf(html: string, id: string) {
    const block = section(html, id);
    return {
      state: block.match(/data-state="([^"]*)"/)?.[1],
      caption: block.match(/<caption\b[^>]*>([\s\S]*?)<\/caption>/)?.[1] ?? "",
    };
  }
  const fallback = await body(await app.request("https://site.test/progress?view=x&period=y&collection=Z%3Cb%3E", undefined, env));
  const plain = await body(await app.request("https://site.test/progress", undefined, env));
  for (const id of allBoards) expect(scopeOf(fallback, id)).toEqual(scopeOf(plain, id));
  expect(fallback).not.toContain("Z<b>");
  expect(fallback).toContain('aria-current="true">People');
  expect(fallback).toContain('aria-current="true">This month');
  expect(fallback).toMatch(/<option value="" selected[^>]*>All collections/);
});

it("Sessions never share personal results", async () => {
  const env = testEnv();

  const { person, cookie } = await signedInPerson(env);
  const signed = await app.request("https://site.test/progress", { headers: { Cookie: cookie } }, env);
  expect(signed.headers.get("Cache-Control")).toBe("private, no-store");
  const signedHtml = await body(signed);
  const you = signedHtml.match(/<section\b[^>]*aria-label="You"[^>]*>[\s\S]*?<\/section>/);
  expect(you).not.toBeNull();
  expect(you![0]).toContain("No place in this choice yet");

  const visitor = await app.request("https://site.test/progress", undefined, env);
  expect(visitor.headers.get("Cache-Control")).toBe("private, no-cache");
  const visitorHtml = await visitor.text();
  expect(visitor.status).toBe(200);
  expect(visitorHtml).not.toContain('aria-label="You"');
  expect(visitorHtml).not.toContain("marta_r");

  const teamView = await body(await app.request("https://site.test/progress?view=teams", { headers: { Cookie: cookie } }, env));
  expect(teamView).not.toContain('aria-label="You"');
  expect(teamView).not.toContain('name="find"');

  await markProject(person);
  const project = await body(await app.request("https://site.test/progress", { headers: { Cookie: cookie } }, env));
  expect(project).not.toContain('aria-label="You"');
});

it("Launch shows no sample data", async () => {
  const html = await body(await app.request("https://site.test/progress", undefined, testEnv()));
  const start = html.indexOf("<main");
  const end = html.indexOf("</main>", start);
  expect(start).toBeGreaterThanOrEqual(0);
  expect(end).toBeGreaterThan(start);
  const main = html.slice(start, end);
  expect(main).not.toMatch(/@[a-z0-9_]/);
  expect(main).not.toContain('class="bar"');
  expect(main).not.toContain("First in");
});

it("Escaped handles, no private fields, no page script, same-origin resources", async () => {
  pinClock();
  const t = Math.floor(Date.now() / 1000);
  await readers();
  const awarded = await first(t);
  await second(awarded.id, [], t);
  const env = testEnv();
  const { person, cookie } = await signedInPerson(env);
  const html = await body(await app.request("https://site.test/progress", { headers: { Cookie: cookie } }, env));
  expect(html).not.toContain("reader-a");
  expect(html).not.toContain("reader-b");
  expect(html).not.toContain(person);
  expect(html).not.toContain("marta@example.org");
  expect(html).not.toContain("accuracy");

  const benchmark = await body(await app.request("https://site.test/benchmark", undefined, env));
  const scripts = (page: string) => page.match(/<script/g)?.length ?? 0;
  expect(scripts(benchmark)).toBe(scripts(html) + 1);
  expect(benchmark).toMatch(/<script[^>]*src="\/assets\/benchmark\/v1\/benchmark\.js"[^>]*\bdefer\b/);

  for (const value of html.matchAll(/\b(?:href|src)="([^"]*)"/g)) {
    const url = value[1];
    expect(
      url.startsWith("/") || url.startsWith("#") || url.startsWith("mailto:")
      || url === "https://github.com/stillaloneorg" || url === "https://x.com/stillaloneorg"
      || url === "https://www.youtube.com/@stillaloneorg" || url === "https://site.test/progress",
      url,
    ).toBe(true);
  }
  expect(html).toContain('href="/assets/progress/v1/progress.css"');

  const found = await body(await app.request("https://site.test/progress?find=%3Cb%3Ex", undefined, env));
  expect(found).not.toContain("<b>x");
});

// Mutation: drop `min-width:0` from `.rk-collection`, and a long collection title widens the page at 390 px.
it("The collection form may shrink below its longest option", () => {
  const sheets = import.meta.glob<string>("../public/assets/progress/v1/progress.css", {
    query: "?raw", import: "default", eager: true,
  });
  const css = sheets["../public/assets/progress/v1/progress.css"];
  expect(css).toBeTruthy();
  const rule = Array.from(css.matchAll(/([^{}]+)\{([^{}]*)\}/g))
    .find(([, head]) => head.split(",").map(item => item.trim()).includes(".rk-collection"));
  expect(rule?.[2]).toMatch(/(?:^|;)min-width:0(?:;|$)/);
});

it("Team names and collection titles are escaped", async () => {
  pinClock();
  const t = Math.floor(Date.now() / 1000);
  await addTeam("tb", "A<b>");
  // plain insert: no writer yet (row 08)
  await db.prepare(`INSERT INTO projects (id, kind, state, data, "commit", changed_at)
    VALUES (?, ?, ?, ?, 'sample', 0)`).bind("dk", "collection", "open", '{"title":"D<i>"}').run();
  await readers("tb");
  await db.exec("UPDATE units SET collection = 'dk' WHERE id = 'p1'");
  const awarded = await first(t);
  await second(awarded.id, [], t);

  const env = testEnv();
  const teamsHtml = await body(await app.request("https://site.test/progress?view=teams", undefined, env));
  const collectionHtml = await body(await app.request("https://site.test/progress?collection=dk", undefined, env));
  const bothHtml = await body(await app.request("https://site.test/progress?view=teams&collection=dk", undefined, env));
  for (const html of [teamsHtml, collectionHtml, bothHtml]) {
    expect(html).not.toContain("A<b>");
    expect(html).not.toContain("D<i>");
  }
  for (const id of ["overall", "reading"] as const) {
    expect(section(teamsHtml, id).replace(/\s+/g, "")).toContain('<td><ahref="/team/tb">A&lt;b&gt;</a></td>');
    expect(section(bothHtml, id).replace(/\s+/g, "")).toContain('<td><ahref="/team/tb">A&lt;b&gt;</a></td>');
  }
  expect(teamsHtml).toContain('<option value="dk">D&lt;i&gt;</option>');
  expect(collectionHtml).toMatch(/<option value="dk"(?: selected="")?>D&lt;i&gt;<\/option>/);
  expect(bothHtml).toMatch(/<option value="dk"(?: selected="")?>D&lt;i&gt;<\/option>/);
  function captions(pageHtml: string) {
    const found = [...pageHtml.matchAll(/<caption\b[^>]*>([\s\S]*?)<\/caption>/g)].map(match => match[1]);
    expect(found.length).toBeGreaterThan(0);
    return found;
  }
  for (const caption of [...captions(collectionHtml), ...captions(bothHtml)]) {
    expect(caption.endsWith("D&lt;i&gt;")).toBe(true);
  }
});

it("A handle below the list and You show the same place through the page", async () => {
  pinClock();
  const t = Math.floor(Date.now() / 1000);
  const env = testEnv();
  const { person, cookie } = await signedInPerson(env);
  await readers();
  const others = Array.from({ length: 24 }, (_, i) => ({
    id: "s" + String(i).padStart(2, "0"),
    handle: "vol_" + String(i).padStart(2, "0"),
  }));
  for (const { id, handle } of others) await addPerson(id, handle);
  // One page. Readers are paid 10 once and tie marta, so her place stays 25.
  const owners = others.flatMap((other, i) => Array<string>(i + 2).fill(other.id));
  owners.push(person);
  const lines = owners.map((_, i) => `a2:${i + 1}`);
  const awarded = await first(t);
  await second(awarded.id, lines, t);
  for (const [i, line] of lines.entries()) await settle(line, owners[i], t);

  function finder(html: string) {
    const found = html.match(/<p\b[^>]*role="status"[^>]*>[\s\S]*?<\/p>/);
    expect(found, "finder").not.toBeNull();
    return found![0];
  }

  const lookedUp = await body(await app.request("https://site.test/progress?period=all&find=marta_r", undefined, env));
  expect(finder(lookedUp)).toContain("Overall 25th");
  const yours = await body(await app.request("https://site.test/progress?period=all", { headers: { Cookie: cookie } }, env));
  const you = yours.match(/<section\b[^>]*aria-label="You"[^>]*>[\s\S]*?<\/section>/);
  expect(you).not.toBeNull();
  expect(you![0]).toContain("Overall 25th");
  const toNext = (await placing(db, { period: "all", collection: null, person, at: t })).boards.overall?.toNext;
  expect(toNext).toBeGreaterThan(0);
  expect(you![0]).toContain(`${toNext} points to the next place`);

  await addPerson("q", "quiet_one");
  const quiet = await body(await app.request("https://site.test/progress?find=quiet_one", undefined, env));
  expect(finder(quiet)).toContain("No place in this choice yet");
  const nobody = await body(await app.request("https://site.test/progress?find=nobody_here", undefined, env));
  expect(finder(nobody)).toContain("No volunteer with that handle");
  const malformed = await body(await app.request("https://site.test/progress?find=bad%20handle", undefined, env));
  expect(finder(malformed)).toContain("No volunteer with that handle");
  for (const query of ["find=", "find=%20%20"]) {
    const blank = await body(await app.request("https://site.test/progress?" + query, undefined, env));
    expect(blank).not.toMatch(/role="status"/);
    expect(blank).not.toContain("No volunteer with that handle");
  }
  const failed = await body(await app.request("https://site.test/progress?find=quiet_one", undefined, {
    ...testEnv(), DB: failingDb(/FROM people/),
  }));
  expect(finder(failed)).toContain("Not available right now");

  const youFailed = await body(await app.request("https://site.test/progress", {
    headers: { Cookie: cookie },
  }, { ...testEnv(), DB: failingDb(/FROM people/) }));
  const unavailable = youFailed.match(/<section\b[^>]*aria-label="You"[^>]*>[\s\S]*?<\/section>/);
  expect(unavailable).not.toBeNull();
  expect(unavailable![0]).toContain("Not available right now");
}, 120_000);

it("A failed board read is not retried for the finder or You", async () => {
  pinClock();
  const t = Math.floor(Date.now() / 1000);
  const env = testEnv();
  const { person, cookie } = await signedInPerson(env);
  await readers();
  const awarded = await first(t);
  await second(awarded.id, ["a2:1"], t);
  await settle("a2:1", person, t);
  clearKept();

  let grouped = 0;
  function failingOnce(pattern: RegExp) {
    return new Proxy(db, {
      get(target, key: keyof D1Database) {
        if (key === "prepare") return (sql: string) => {
          if (pattern.test(sql)) {
            grouped += 1;
            if (grouped === 1) throw new Error("Read failed");
          }
          return target.prepare(sql);
        };
        return target[key].bind(target);
      },
    });
  }

  const html = await body(await app.request("https://site.test/progress?find=alice", { headers: { cookie } }, {
    ...testEnv(), DB: failingOnce(/FROM award_totals a/),
  }));
  for (const id of allBoards) expect(section(html, id)).toContain("Not available right now");
  const status = html.match(/<p\b[^>]*role="status"[^>]*>[\s\S]*?<\/p>/);
  expect(status, "finder").not.toBeNull();
  expect(status![0]).toContain("Not available right now");
  expect(status![0]).not.toMatch(/\d+(?:st|nd|rd|th)/);
  const you = html.match(/<p\b[^>]*class="rk-you-line"[^>]*>[\s\S]*?<\/p>/);
  expect(you, "you").not.toBeNull();
  expect(you![0]).toContain("Not available right now");
  expect(you![0]).not.toContain("points");
  expect(grouped).toBe(1);
});

it("Science check and science decision counted rows contribute to Side track and Overall", async () => {
  await addTeam("science-team", "Science team");
  await addPerson("checker", "checker", "science-team");
  await unopenedAward("check", "checker", "ships", "entry");
  const ships = buildBoards(await read(at), { ...people, collection: "ships" });
  expect(board(ships, "side_track").entries).toMatchObject([{ points: 5, units: { check: 1 } }]);
  expect(board(ships, "side_track").entries).toHaveLength(1);
  // A collection's Overall excludes science work; Side track stays site-wide.
  expect(board(ships, "overall").entries).toEqual([]);
  await unopenedAward("science_decision", "checker", "solar", "candidate");
  clearKept();
  const kept = await read(at);
  for (const scope of [people, teams, { ...teams, period: "all" as const }]) {
    const built = buildBoards(kept, scope);
    for (const id of ["side_track", "overall"] as const) {
      expect(board(built, id).entries).toMatchObject([{ points: 15, units: { check: 1, science_decision: 1 } }]);
      expect(board(built, id).entries).toHaveLength(1);
    }
  }
});
it("Science project account counted check row is excluded from people teams and Overall", async () => {
  await addTeam("science-team", "Science team");
  await addPerson("project-checker", "project_checker", "science-team");
  await unopenedAward("check", "project-checker", "solar", "project-check");
  expect(board(buildBoards(await read(at), people), "side_track").entries).toHaveLength(1);
  await markProject("project-checker"); clearKept();
  expect(await db.prepare("SELECT count(*) AS n FROM ledger WHERE status = 'counted'").first("n")).toBe(1);
  const kept = await read(at);
  for (const scope of [people, teams]) for (const id of ["side_track", "overall"] as const)
    expect(board(buildBoards(kept, scope), id).entries).toEqual([]);
});
it("Rankings check unit is entry or candidate", async () => {
  pinClock();
  const html = await body(await app.request("https://site.test/progress", undefined, testEnv()));
  const how = html.slice(html.indexOf("How points work"), html.indexOf("</main>")).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  expect(how).toMatch(/Check\s+5\s+entry or candidate\s+Side track/);
});

it("People board handles, both finder states and You link to profiles while team rows stay plain", async () => {
  pinClock();
  const env = testEnv();
  const { person, cookie } = await signedInPerson(env);
  await addTeam("profile-team", "Profile team");
  await readers("profile-team", "profile-team");
  const reading = await first(at);
  await second(reading.id, ["line"], at);
  await settle("a2:1", person, at);
  const peopleHtml = await body(await app.request("https://site.test/progress?find=alice", { headers: { Cookie: cookie } }, env));
  for (const id of ["overall", "reading"] as const) expect(section(peopleHtml, id)).toContain('<a href="/@alice">@alice</a>');
  expect(peopleHtml.match(/<p[^>]*role="status"[^>]*>[\s\S]*?<\/p>/)![0]).toContain('<a href="/@alice">@alice</a>');
  expect(peopleHtml.match(/<p[^>]*class="rk-you-line"[^>]*>[\s\S]*?<\/p>/)![0]).toContain('<a href="/@marta_r">You</a>');
  await addPerson("quiet-profile", "quiet_profile");
  const quiet = await body(await app.request("https://site.test/progress?find=quiet_profile", undefined, env));
  expect(quiet.match(/<p[^>]*role="status"[^>]*>[\s\S]*?<\/p>/)![0]).toContain('<a href="/@quiet_profile">@quiet_profile</a> · No place in this choice yet');
  const teamHtml = await body(await app.request("https://site.test/progress?view=teams", undefined, env));
  for (const id of ["overall", "reading"] as const) {
    expect(section(teamHtml, id)).toContain("Profile team");
    expect(section(teamHtml, id)).not.toContain('href="/@');
  }
});

// add-running-totals: the award totals kept with the ledger, and the reads of Rankings and the header.
async function award(person: string, unit: string, team: string | null, month: string, points = 10, work = "reading") {
  const event = await db.prepare(`INSERT INTO events (at, kind, action, idem_key, person)
    VALUES (?, 'account', 'fixture', ?, ?) RETURNING id`).bind(at, unit, person).first<number>("id");
  await db.prepare(`INSERT INTO ledger (event, source, person, team, work, collection, unit, points, month, at, status)
    VALUES (?1, ?1, ?2, ?3, ?4, 'archive', ?5, ?6, ?7, ?8, 'counted')`)
    .bind(event, person, team, work, unit, points, month, at).run();
  expect(await awardTotalsDiffer()).toEqual([]);
  return event!;
}

function totalsOf(person: string) {
  return rows(`SELECT period, team, awards, points FROM award_totals WHERE person = ?
    ORDER BY period, team`, person);
}

it("An award, a hold and a release", async () => {
  await addTeam("a", "Team A");
  await addPerson("reader-a", "alice", "a");
  const source = await award("reader-a", "november-page", "a", "2026-11");
  const totals = (awards: number, points: number) => [
    { period: "2026-11", team: "a", awards, points }, { period: "all", team: "a", awards, points },
  ];
  expect(await totalsOf("reader-a")).toEqual(totals(1, 10));
  await setHold(db, { action: "held", key: "hold-november", sources: [source], at });
  expect(await awardTotalsDiffer()).toEqual([]);
  expect(await totalsOf("reader-a")).toEqual(totals(0, 0));
  await setHold(db, { action: "released", key: "release-november", sources: [source], at: at + 60 });
  expect(await awardTotalsDiffer()).toEqual([]);
  expect(await totalsOf("reader-a")).toEqual(totals(1, 10));
  expect(await rows("SELECT * FROM award_totals WHERE period = '2026-12'")).toEqual([]);
});

it("A correction by hand is counted", async () => {
  await addTeam("a", "Team A");
  await addTeam("b", "Team B");
  await addPerson("reader-a", "alice", "a");
  await award("reader-a", "november-page", "a", "2026-11");
  await db.exec("UPDATE ledger SET points = 5, team = 'b' WHERE unit = 'november-page'");
  expect(await awardTotalsDiffer()).toEqual([]);
  expect(await totalsOf("reader-a")).toEqual([
    { period: "2026-11", team: "a", awards: 0, points: 0 }, { period: "2026-11", team: "b", awards: 1, points: 5 },
    { period: "all", team: "a", awards: 0, points: 0 }, { period: "all", team: "b", awards: 1, points: 5 },
  ]);
  // The comparison looks both ways: a total the ledger does not give, and a sum the totals lack.
  await db.exec("UPDATE award_totals SET points = 1 WHERE period = 'all' AND team = 'a'");
  await db.exec("DELETE FROM award_totals WHERE period = '2026-11' AND team = 'b'");
  expect(await awardTotalsDiffer()).toEqual([
    { period: "all", person: "reader-a", team: "a", work: "reading", collection: "archive", awards: 0, points: 1 },
    { period: "2026-11", person: "reader-a", team: "b", work: "reading", collection: "archive", awards: 1, points: 5 },
  ]);
});

it("A failed award changes no total", async () => {
  await addPerson("reader-a", "alice");
  await award("reader-a", "first-page", null, "2026-12");
  const before = { ledger: await rows("SELECT * FROM ledger"), totals: await rows("SELECT * FROM award_totals") };
  await expect(db.batch([
    db.prepare(`INSERT INTO ledger (event, source, person, work, collection, unit, points, month, at, status)
      SELECT event, source, person, work, collection, 'second-page', 10, month, at, 'counted' FROM ledger`),
    db.prepare("INSERT INTO ledger (event) VALUES (NULL)"),
  ])).rejects.toThrow();
  expect({ ledger: await rows("SELECT * FROM ledger"), totals: await rows("SELECT * FROM award_totals") }).toEqual(before);
});

it("The boards do not read the ledger", async () => {
  pinClock();
  const env = testEnv();
  const { person, cookie } = await signedInPerson(env);
  const seen: { sql: string; args: unknown[] }[] = [];
  const recording = new Proxy(env.DB, {
    get(target, key: keyof D1Database) {
      if (key === "prepare") return (sql: string) => {
        const statement = target.prepare(sql);
        if (/\bFROM ledger\b/i.test(sql)) throw new Error(`ledger read: ${sql}`);
        if (!sql.includes("award_totals")) return statement;
        return { bind: (...args: unknown[]) => { seen.push({ sql, args }); return statement.bind(...args); } };
      };
      return target[key].bind(target);
    },
  });
  async function lines(from: number, to: number) {
    await db.prepare(`WITH RECURSIVE n(i) AS (SELECT ?1 UNION ALL SELECT i + 1 FROM n WHERE i < ?2)
      INSERT INTO events (at, kind, action, idem_key, person) SELECT ?3, 'account', 'fixture', 'line-' || i, ?4 FROM n`)
      .bind(from, to, at, person).run();
    await db.prepare(`INSERT INTO ledger (event, source, person, work, collection, unit, points, month, at, status)
      SELECT id, id, person, 'settling', 'archive', idem_key, 10, '2026-12', at, 'counted' FROM events
      WHERE action = 'fixture' AND id NOT IN (SELECT source FROM ledger)`).run();
    expect(await awardTotalsDiffer()).toEqual([]);
    clearKept();
    seen.length = 0;
    const response = await app.request("https://site.test/progress", { headers: { Cookie: cookie } }, { ...env, DB: recording });
    expect(response.status).toBe(200);
    expect(seen.map(({ sql }) => /FROM award_totals a\b/.test(sql) ? "boards" : "header").sort()).toEqual(["boards", "header"]);
    const measured: Record<string, { rows: number; points: number }> = {};
    for (const { sql, args } of seen) {
      const result = await db.prepare(sql).bind(...args).all<{ person?: string; this_month?: number; points: number }>();
      const points = result.results.filter(row => (row.person ?? person) === person && (row.this_month ?? 1) === 1)
        .reduce((sum, row) => sum + Number(row.points), 0);
      measured[/FROM award_totals a\b/.test(sql) ? "boards" : "header"] = { rows: result.meta.rows_read, points };
    }
    return measured;
  }
  const few = await lines(1, 3);
  const many = await lines(4, 300);
  expect(few.boards.points).toBe(30);
  expect(few.header.points).toBe(30);
  expect(many.boards.points).toBe(3_000);
  expect(many.header.points).toBe(3_000);
  expect(many.boards.rows).toBe(few.boards.rows);
  expect(many.header.rows).toBe(few.header.rows);
  const settling = buildBoards((await readBoards(db, Math.floor(Date.now() / 1000)))!, people);
  expect(board(settling, "settling").ranking.find(entry => entry.name === "@marta_r")?.points).toBe(3_000);
  const lifetime = buildBoards((await readBoards(db, Math.floor(Date.now() / 1000)))!, { ...people, period: "all" });
  expect(board(lifetime, "settling").ranking.find(entry => entry.name === "@marta_r")?.points).toBe(3_000);
});

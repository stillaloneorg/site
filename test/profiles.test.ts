import { beforeEach, describe, expect, it } from "vitest";
import { setHold } from "../src/desk/holds";
import { deleteAccount } from "../src/desk/people";
import { holdStatements } from "../src/desk/pool";
import { decideLine, recordReading } from "../src/desk/reading";
import { catalogue, launchDate, readBadges } from "../src/profiles/badges";
import {
  bestPlace, documents, placeWords, placings, profilePerson, publicAgents, teamName, weeks,
} from "../src/profiles/reads";
import { boards, buildBoards, clearKept, readBoards } from "../src/rankings/board";
import { db, first, fooFighter, page, second } from "./desk-fixtures";

const december = Date.UTC(2026, 11, 1) / 1000;
const at = december + 3600;
const week = 604800;
const monday = Date.UTC(2026, 10, 30) / 1000;

beforeEach(() => clearKept());

function addPerson(id: string, handle = id.replaceAll("-", "_")) {
  return db.prepare("INSERT INTO people (id, handle, joined_at) VALUES (?, ?, 0)").bind(id, handle).run();
}

function markProject(id: string) {
  return db.prepare("UPDATE people SET project = 1 WHERE id = ?").bind(id).run();
}

async function readers() {
  await addPerson("reader-a", "alice");
  await addPerson("reader-b", "blair");
  await addPerson("settler");
  await fooFighter("agent-a", "reader-a");
  await fooFighter("agent-b", "reader-b", "gpt", "gpt-6.2-astra", "high");
}

function settle(line: string, time: number, person = "settler") {
  return decideLine(db, { line, decision: line, person, answer: "a", at: time });
}

async function accepted(unit: string, time: number, lines: string[] = []) {
  await page(unit);
  const a = await first(time, unit, "first-" + unit);
  const b = await second(a.id, lines, time, unit, "second-" + unit);
  return { a, b };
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

async function collection(id: string, title: string) {
  await db.prepare(`INSERT INTO projects (id, kind, state, data, "commit", changed_at)
    VALUES (?, 'collection', 'open', ?, 'sample', 0)`).bind(id, JSON.stringify({ title })).run();
}

// Direct awards and their source/event rows keep threshold-volume fixtures in one batch,
// as in Rankings. Hold, replay and booking tests below use the real writers instead.
async function awards(person: string, work: string, count: number, options: {
  start?: number; prefix?: string; collection?: string; document?: string; points?: number;
  status?: "counted" | "released" | "held";
} = {}) {
  const { start = at, prefix = person + ":" + work, collection = "archive",
    document = "volume/d001", points = 10, status = "counted" } = options;
  await db.batch([
    db.prepare(`WITH RECURSIVE numbers(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM numbers WHERE n < ?1)
      INSERT INTO events (at, kind, action, idem_key, person, collection, document, item)
      SELECT ?2 + n - 1, 'work', ?3, ?4 || ':' || n, ?5, ?6, ?7, ?4 || ':' || n FROM numbers`)
      .bind(count, start, work, prefix, person, collection, document),
    db.prepare(`INSERT INTO ledger (event, source, person, work, collection, unit, points, month, at, status)
      SELECT id, id, person, ?1, collection, item, ?2, strftime('%Y-%m', at, 'unixepoch'), at, ?3
      FROM events WHERE kind = 'work' AND substr(idem_key, 1, length(?4) + 1) = ?4 || ':'`)
      .bind(work, points, status, prefix),
  ]);
}

async function earned(person: string, id: string) {
  const result = await readBadges(db, person);
  expect(result).not.toBeNull();
  return result!.earned.find(badge => badge.id === id);
}

describe("Accepted pages cross each badge threshold once; held, replayed and project reads add nothing", () => {
  it("Dates each reading and settling threshold at its qualifying award", async () => {
    await addPerson("volunteer");
    await awards("volunteer", "reading", 999);
    expect(await earned("volunteer", "reader_1000")).toBeUndefined();
    await awards("volunteer", "reading", 1, { prefix: "thousand", start: at + 999 });
    expect(await earned("volunteer", "reader_1000")).toMatchObject({ at: at + 999 });
    await awards("volunteer", "reading", 9000, { prefix: "ten-thousand", start: at + 1000 });
    expect(await earned("volunteer", "reader_10000")).toMatchObject({ at: at + 9999 });
    await readers();
    await accepted("decisions", at, Array<string>(100).fill("line"));
    for (let i = 1; i <= 100; i++) await settle("second-decisions:" + i, at + i - 1, "volunteer");
    expect(await earned("volunteer", "settler_100")).toMatchObject({ at: at + 99 });
    expect(await earned("volunteer", "settler_1000")).toBeUndefined();
    await awards("volunteer", "settling", 900, { prefix: "settling-thousand", start: at + 100 });
    expect(await earned("volunteer", "settler_1000")).toMatchObject({ at: at + 999 });
    expect((await readBadges(db, "volunteer"))!.earned.map(b => b.id)).toEqual([
      "reader_10000", "settler_1000", "reader_1000", "settler_100", "collection:archive", "first_contribution",
    ]);
  }, 30_000);

  it("A hold moves a badge only when it must", async () => {
    await readers();
    await awards("reader-a", "reading", 999, { start: at - 1000 });
    const { a } = await accepted("threshold", at);
    expect(await earned("reader-a", "reader_1000")).toMatchObject({ at });
    await setHold(db, { action: "held", key: "hold-threshold", sources: [a.id], at: at + 1 });
    expect(await earned("reader-a", "reader_1000")).toBeUndefined();
    await accepted("later", at + 2);
    expect(await earned("reader-a", "reader_1000")).toMatchObject({ at: at + 2 });
    await setHold(db, { action: "released", key: "release-threshold", sources: [a.id], at: at + 3 });
    const before = await readBadges(db, "reader-a");
    expect(before!.earned.find(b => b.id === "reader_1000")).toMatchObject({ at });
    const count = await db.prepare("SELECT count(*) AS n FROM ledger WHERE person = 'reader-a'").first<number>("n");
    const replay = await recordReading(db, { page: "threshold", attempt: "first-threshold", agent: "agent-a",
      result: "passed_checks", at: at + 4 });
    expect(replay.id).toBe(a.id);
    expect(await db.prepare("SELECT count(*) AS n FROM ledger WHERE person = 'reader-a'").first<number>("n")).toBe(count);
    expect(await readBadges(db, "reader-a")).toEqual(before);
  });

  it("A manual agent hold changes no badge and project readings earn no awards", async () => {
    await readers();
    await accepted("paid", at);
    const before = await readBadges(db, "reader-a");
    await db.batch(holdStatements({ action: "held", owner: "reader-a", family: "claude", command: "hold-agent", at: at + 1 })
      .map(sql => db.prepare(sql)));
    expect(await db.prepare("SELECT held FROM agents WHERE id = 'agent-a'").first<number>("held")).toBe(1);
    expect(await readBadges(db, "reader-a")).toEqual(before);
    await markProject("reader-a");
    await accepted("project-page", at + 2);
    expect(await db.prepare("SELECT count(*) AS n FROM ledger WHERE person = 'reader-a'").first<number>("n")).toBe(1);
    expect(await profilePerson(db, "alice")).toBeUndefined();
  });

  it("Contest rows earn no badge, including First contribution", async () => {
    await addPerson("contestant");
    await awards("contestant", "contest", 3, { points: 0 });
    expect((await readBadges(db, "contestant", { launch: december }))!.earned).toEqual([]);
  });

  it("Either failed award read returns null", async () => {
    await addPerson("volunteer");
    await awards("volunteer", "reading", 1);
    expect(await readBadges(failingDb(/GROUP BY work, collection, month/), "volunteer")).toBeNull();
    expect(await readBadges(failingDb(/PARTITION BY work ORDER BY at, id/), "volunteer")).toBeNull();
  });

  it("Collection badges use registry titles, earned order and a title-only failure fallback", async () => {
    await addPerson("volunteer");
    await collection("alpha", "Alpha files");
    await collection("beta", "Beta files");
    await awards("volunteer", "reading", 1, { prefix: "beta", collection: "beta" });
    await awards("volunteer", "reading", 1, { prefix: "alpha", collection: "alpha" });
    await awards("volunteer", "reading", 1, { prefix: "old", collection: "older", start: at - 1 });
    const result = await readBadges(db, "volunteer");
    expect(result!.earned.filter(b => b.id.startsWith("collection:"))).toEqual([
      { id: "collection:older", name: "Collection: older", top: "COLL.", bottom: "older",
        rule: "Accepted work in that collection (one badge per collection)", at: at - 1 },
      { id: "collection:alpha", name: "Collection: Alpha files", top: "COLL.", bottom: "Alpha files",
        rule: "Accepted work in that collection (one badge per collection)", at },
      { id: "collection:beta", name: "Collection: Beta files", top: "COLL.", bottom: "Beta files",
        rule: "Accepted work in that collection (one badge per collection)", at },
    ]);
    const failed = await readBadges(failingDb(/FROM projects/), "volunteer");
    expect(failed!.earned.filter(b => b.id.startsWith("collection:")).every(b =>
      b.name === "Collection: Not available right now" && b.bottom === "Not available right now")).toBe(true);
    expect(failed!.earned.find(b => b.id === "first_contribution")).toEqual(result!.earned.find(b => b.id === "first_contribution"));
  });
});

describe("UTC booking and release preserve the season; no test scores enter either view", () => {
  it("Seasons follow the booking month", async () => {
    await readers();
    await accepted("october", Date.UTC(2026, 9, 15) / 1000);
    await accepted("november", december - 86400);
    await page("late");
    const a = await first(december - 60, "late", "late-first");
    await second(a.id, ["disagreement"], december - 30, "late", "late-second");
    expect(await earned("reader-a", "three_seasons")).toBeUndefined();
    await settle("late-second:1", december + 60);
    expect(await earned("reader-a", "three_seasons")).toMatchObject({ at: december + 60 });
    await setHold(db, { action: "held", key: "hold-late", sources: [a.id], at: december + 61 });
    expect(await earned("reader-a", "three_seasons")).toBeUndefined();
    await setHold(db, { action: "released", key: "release-late", sources: [a.id], at: Date.UTC(2027, 0, 1) / 1000 });
    expect(await earned("reader-a", "three_seasons")).toMatchObject({ at: december + 60 });
  });

  it("Founding volunteer waits for launch and uses the first award's UTC month", async () => {
    expect(launchDate).toBeNull();
    await readers();
    await accepted("december", at);
    const unset = await readBadges(db, "reader-a", { launch: null });
    expect([...unset!.earned, ...unset!.toEarn].some(b => b.id === "founding_volunteer")).toBe(false);
    expect((await readBadges(db, "reader-a"))!.earned.some(b => b.id === "founding_volunteer")).toBe(false);
    const launch = december + 14 * 86400;
    expect((await readBadges(db, "reader-a", { launch }))!.earned.find(b => b.id === "founding_volunteer"))
      .toMatchObject({ at });
    await accepted("november", december - 1);
    const earlier = await readBadges(db, "reader-a", { launch });
    expect(earlier!.earned.some(b => b.id === "founding_volunteer")).toBe(false);
    expect(earlier!.toEarn.some(b => b.id === "founding_volunteer")).toBe(true);
  });

  it("Still to earn is exactly the eight-badge catalogue in its specified order", async () => {
    await addPerson("newcomer");
    const expected = [
      ["reader_10000", "Reader 10,000", "READER", "10,000", "10,000 pages accepted"],
      ["settler_1000", "Settler 1,000", "SETTLER", "1,000", "1,000 decisions recorded"],
      ["founding_volunteer", "Founding volunteer", "FOUNDING", "VOLUNTEER", "First accepted work in the launch month"],
      ["three_seasons", "Three seasons", "THREE", "SEASONS", "Accepted work in three different months"],
      ["reader_1000", "Reader 1,000", "READER", "1,000", "1,000 pages accepted from your agents"],
      ["settler_100", "Settler 100", "SETTLER", "100", "100 disagreement decisions recorded"],
      ["collection", "Collection", "COLL.", "", "Accepted work in that collection (one badge per collection)"],
      ["first_contribution", "First contribution", "FIRST", "CONTRIBUTION", "First accepted work of any kind"],
    ];
    expect(catalogue.map(b => [b.id, b.name, b.top, b.bottom, b.rule])).toEqual(expected);
    expect((await readBadges(db, "newcomer"))!.earned).toEqual([]);
    expect((await readBadges(db, "newcomer", { launch: december }))!.toEarn)
      .toEqual(expected.map(([id, name, , , rule]) => ({ id, name, rule })));
    expect((await readBadges(db, "newcomer"))!.toEarn.map(b => b.id))
      .toEqual(expected.map(b => b[0]).filter(id => id !== "founding_volunteer"));
    await readers();
    await accepted("first", at);
    expect((await readBadges(db, "reader-a"))!.toEarn.map(b => b.id))
      .toEqual(["reader_10000", "settler_1000", "three_seasons", "reader_1000", "settler_100"]);
  });

  it("Badge, document and weekly results expose no accuracy or test-score fields", async () => {
    await readers();
    await accepted("paid", at);
    const badges = (await readBadges(db, "reader-a"))!;
    expect(Object.keys(badges).sort()).toEqual(["earned", "toEarn"]);
    for (const badge of badges.earned) expect(Object.keys(badge).sort()).toEqual(["at", "bottom", "id", "name", "rule", "top"]);
    for (const badge of badges.toEarn) expect(Object.keys(badge).sort()).toEqual(["id", "name", "rule"]);
    const record = (await documents(db, "reader-a", 8))!;
    expect(Object.keys(record).sort()).toEqual(["rows", "titles"]);
    expect(Object.keys(record.rows[0]).sort()).toEqual(["collection", "count", "document", "last", "work"]);
    const strip = (await weeks(db, "reader-a", at))!;
    expect(Object.keys(strip).sort()).toEqual(["cells", "sinceLaunch", "start"]);
    for (const cell of strip.cells) expect(Object.keys(cell).sort()).toEqual(["points", "start"]);
  });
});

describe("Below-cutoff handles, points and named places agree with Rankings", () => {
  it("Place and points agree with Rankings", async () => {
    await addPerson("volunteer");
    await awards("volunteer", "reading", 1, { points: 40 });
    for (let i = 0; i < 11; i++) {
      const id = "leader_" + i;
      await addPerson(id);
      await awards(id, i < 3 ? "reading" : "settling", 1, { points: 100 });
    }
    const kept = (await readBoards(db, at))!;
    const result = await placings(db, "volunteer", at);
    expect(result.month.boards.overall?.place).toBe(12);
    expect(placeWords(bestPlace(result.month, boards), result.month.season)).toBe("4th in reading, December 2026");
    const overall = buildBoards(kept, { view: "people", period: "month", collection: null }).find(b => b.id === "overall")!;
    expect(result.month.boards.overall?.points).toBe(overall.ranking.find(e => e.id === "volunteer")!.points);
    expect(result.month.asOf).toBe(kept.asOf);
    expect(result.all.asOf).toBe(kept.asOf);
  });

  it("Equal best places name every open tied board in board order", async () => {
    await addPerson("volunteer");
    await awards("volunteer", "reading", 1);
    const { month } = await placings(db, "volunteer", at);
    month.boards = { overall: { place: 12, points: 20 }, reading: { place: 4, points: 10 },
      settling: { place: 4, points: 10 }, side_track: { place: 1, points: 5 } };
    const best = bestPlace(month, boards);
    expect(best).toEqual({ place: 4, boards: ["reading", "settling"] });
    expect(placeWords(best, month.season)).toBe("4th in reading and settling, December 2026");
    month.boards = { overall: { place: 1, points: 20 } };
    expect(placeWords(bestPlace(month, boards), month.season)).toBe("1st overall, December 2026");
    expect(placeWords({ place: 1, boards: ["overall", "reading"] }, month.season))
      .toBe("1st overall and in reading, December 2026");
    expect(placeWords({ place: 11, boards: ["reading"] }, month.season)).toBe("11th in reading, December 2026");
    expect(placeWords(null, month.season)).toBeNull();
    month.status = "unavailable";
    expect(bestPlace(month, boards)).toBeNull();
  });

  it("Both periods share one kept observation and distinguish all four placing states", async () => {
    await readers();
    await accepted("paid", december - 1);
    await accepted("current", at);
    const sql: string[] = [];
    const observedDb = new Proxy(db, {
      get(target, key: keyof D1Database) {
        if (key === "prepare") return (query: string) => { sql.push(query); return target.prepare(query); };
        return target[key].bind(target);
      },
    });
    const placed = await placings(observedDb, "reader-a", at);
    expect(sql.filter(query => query.includes("GROUP BY g.person"))).toHaveLength(1);
    expect(placed.month).toMatchObject({ status: "placed", asOf: at, boards: { overall: { points: 10 } } });
    expect(placed.all).toMatchObject({ status: "placed", asOf: at, boards: { overall: { points: 20 } } });
    expect(placed.month.season).toEqual(placed.all.season);
    await addPerson("newcomer");
    const empty = await placings(db, "newcomer", at);
    for (const period of ["month", "all"] as const) expect(empty[period]).toMatchObject({ status: "no_place", boards: {}, kinds: {} });
    await markProject("reader-a");
    const project = await placings(db, "reader-a", at);
    for (const period of ["month", "all"] as const) expect(project[period].status).toBe("unknown");
    await deleteAccount(db, { person: "reader-b", at: at + 1 });
    const deleted = await placings(db, "reader-b", at);
    for (const period of ["month", "all"] as const) expect(deleted[period].status).toBe("unknown");
    clearKept();
    const unavailable = await placings(failingDb(/GROUP BY g.person/), "newcomer", at);
    for (const period of ["month", "all"] as const) expect(unavailable[period]).toMatchObject({ status: "unavailable", asOf: null, boards: {}, kinds: {} });
  });

  it("Profile lookup accepts only a live volunteer's current valid handle", async () => {
    expect(await profilePerson(failingDb(/./), "bad handle")).toBeUndefined();
    await addPerson("volunteer", "alice");
    expect(await profilePerson(db, "ALICE")).toMatchObject({ id: "volunteer", handle: "alice", line: null, links: null,
      show_agents: 1, show_team: 1, show_activity: 1 });
    expect(await profilePerson(db, "nobody")).toBeUndefined();
    expect(await profilePerson(failingDb(/FROM people/), "alice")).toBeNull();
    await db.prepare("INSERT INTO handles (handle) VALUES ('earlier')").run();
    await markProject("volunteer");
    expect(await profilePerson(db, "alice")).toBeUndefined();
    expect(await profilePerson(db, "earlier")).toBeUndefined();
    await addPerson("deleted", "old_handle");
    await db.prepare("UPDATE people SET deleted_at = ? WHERE id = 'deleted'").bind(at).run();
    expect(await profilePerson(db, "old_handle")).toBeUndefined();
  });

  it("Team names follow effectiveTeam at the exact switch time and preserve gaps", async () => {
    await addPerson("volunteer");
    await db.batch([
      db.prepare("INSERT INTO teams (id, name) VALUES ('old', 'Old team'), ('new', 'New team')"),
      db.prepare("UPDATE people SET team = 'old', team_next = 'new', team_next_from = ? WHERE id = 'volunteer'").bind(at),
    ]);
    const person = (await profilePerson(db, "volunteer"))!;
    expect(await teamName(db, person, at - 1)).toEqual({ id: "old", name: "Old team" });
    expect(await teamName(db, person, at)).toEqual({ id: "new", name: "New team" });
    expect(await teamName(db, { ...person, team_next: null }, at)).toBeUndefined();
    expect(await teamName(failingDb(/FROM teams/), person, at)).toBeNull();
  });

  it("Weeks are UTC, zero-filled, launch-bounded and never mask a failed read", async () => {
    await addPerson("volunteer");
    await awards("volunteer", "reading", 1, { start: monday - 1, points: 7 });
    await awards("volunteer", "settling", 1, { start: monday, points: 11 });
    await awards("volunteer", "contest", 1, { start: monday, points: 99 });
    await awards("volunteer", "reading", 1, { prefix: "held", status: "held", start: monday, points: 99 });
    const strip = (await weeks(db, "volunteer", at, monday - 3 * week + 86400))!;
    expect(strip).toEqual({ start: monday - 3 * week, sinceLaunch: true, cells: [
      { start: monday - 3 * week, points: 0 }, { start: monday - 2 * week, points: 0 },
      { start: monday - week, points: 7 }, { start: monday, points: 11 },
    ] });
    await awards("volunteer", "reading", 1, {
      prefix: "mid-week", start: monday - 2 * week + 2 * 86400 + 12 * 3600, points: 13,
    });
    expect((await weeks(db, "volunteer", at, monday - 3 * week + 86400))!.cells[1])
      .toEqual({ start: monday - 2 * week, points: 13 });
    const unset = (await weeks(db, "volunteer", at, null))!;
    expect(unset.cells).toHaveLength(52);
    expect(unset.start).toBe(monday - 51 * week);
    expect(unset.cells.at(-1)).toEqual({ start: monday, points: 11 });
    expect(unset.sinceLaunch).toBe(false);
    expect((await weeks(db, "volunteer", at, monday - 51 * week))!.sinceLaunch).toBe(false);
    expect((await weeks(db, "volunteer", at, monday - 60 * week))!.start).toBe(monday - 51 * week);
    expect(await weeks(failingDb(/FROM ledger/), "volunteer", at)).toBeNull();
  });

  it("Documents group source documents and kinds, newest first, with independent titles", async () => {
    await addPerson("volunteer");
    await collection("archive", "Archive files");
    await awards("volunteer", "reading", 2);
    await awards("volunteer", "settling", 1, { start: at + 5, status: "released" });
    await awards("volunteer", "reading", 1, { prefix: "other", document: "volume/d002", start: at + 10 });
    await awards("volunteer", "contest", 1, { start: at + 20 });
    await awards("volunteer", "reading", 1, { prefix: "held", status: "held", start: at + 30 });
    const result = await documents(db, "volunteer", 8);
    expect(result).toEqual({ rows: [
      { collection: "archive", document: "volume/d002", work: "reading", count: 1, last: at + 10 },
      { collection: "archive", document: "volume/d001", work: "settling", count: 1, last: at + 5 },
      { collection: "archive", document: "volume/d001", work: "reading", count: 2, last: at + 1 },
    ], titles: { archive: "Archive files" } });
    expect((await documents(db, "volunteer", 2))!.rows).toEqual(result!.rows.slice(0, 2));
    expect(await documents(failingDb(/FROM ledger/), "volunteer", 8)).toBeNull();
    expect(await documents(failingDb(/FROM projects/), "volunteer", 8)).toEqual({ rows: result!.rows, titles: null });
  });

  it("Public agents exclude removed agents, preserve null names and order by creation then id", async () => {
    await addPerson("volunteer");
    expect(await publicAgents(db, "volunteer")).toEqual([]);
    await addPerson("other_owner");
    await fooFighter("other-agent", "other_owner");
    for (const id of ["later", "removed", "early-b", "early-a"]) await fooFighter(id, "volunteer");
    await db.batch([
      db.prepare("UPDATE agents SET created_at = 2, name = 'Later' WHERE id = 'later'"),
      db.prepare("UPDATE agents SET created_at = 1 WHERE id IN ('early-a', 'early-b')"),
      db.prepare("UPDATE agents SET state = 'removed', created_at = 0 WHERE id = 'removed'"),
    ]);
    expect(await publicAgents(db, "volunteer")).toEqual([
      { name: null, family: "claude" }, { name: null, family: "claude" }, { name: "Later", family: "claude" },
    ]);
    await db.prepare("UPDATE agents SET name = 'Early A' WHERE id = 'early-a'").run();
    expect((await publicAgents(db, "volunteer"))![0]).toEqual({ name: "Early A", family: "claude" });
    expect(await publicAgents(failingDb(/FROM agents/), "volunteer")).toBeNull();
  });
});

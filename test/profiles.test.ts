/// <reference types="vite/client" />

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { jsx } from "hono/jsx";
import { app } from "../src/index";
import { Stamp } from "../src/design/stamps";
import {
  acceptTerms, ageLinks, confirmEmail, device, expectError, fakeGitHub, githubCallbackUrl,
  pendingForm, redirect, signedInPerson, testEnv,
} from "./helpers/sign-in";
import { safeNext } from "../src/accounts/session";
import { setHold } from "../src/desk/holds";
import { deleteAccount } from "../src/desk/people";
import { holdStatements } from "../src/desk/pool";
import { decideLine, recordReading } from "../src/desk/reading";
import { catalogue, launchDate, readBadges } from "../src/profiles/badges";
import {
  bestPlace, documents, placeWords, placings, profilePerson, publicAgents, teamName, weeks,
} from "../src/profiles/reads";
import { boards, buildBoards, clearKept, readBoards } from "../src/rankings/board";
import { db, first, fooFighter, page, second, thirdChecked } from "./desk-fixtures";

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
    await thirdChecked("decisions");
    for (let i = 1; i <= 100; i++) await settle("second-decisions:" + i, at + i - 1, "volunteer");
    expect(await earned("volunteer", "settler_100")).toMatchObject({ at: at + 99 });
    expect(await earned("volunteer", "settler_1000")).toBeUndefined();
    await awards("volunteer", "settling", 900, { prefix: "settling-thousand", start: at + 100 });
    expect(await earned("volunteer", "settler_1000")).toMatchObject({ at: at + 999 });
    expect((await readBadges(db, "volunteer"))!.earned.map(b => b.id)).toEqual([
      "reader_10000", "settler_1000", "founding_volunteer", "reader_1000", "settler_100", "collection:archive", "first_contribution",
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
    await thirdChecked("late");
    expect(await earned("reader-a", "three_seasons")).toBeUndefined();
    await settle("late-second:1", december + 60);
    expect(await earned("reader-a", "three_seasons")).toMatchObject({ at: december + 60 });
    await setHold(db, { action: "held", key: "hold-late", sources: [a.id], at: december + 61 });
    expect(await earned("reader-a", "three_seasons")).toBeUndefined();
    await setHold(db, { action: "released", key: "release-late", sources: [a.id], at: Date.UTC(2027, 0, 1) / 1000 });
    expect(await earned("reader-a", "three_seasons")).toMatchObject({ at: december + 60 });
  });

  it("Founding volunteer waits for launch and uses the first award's UTC month", async () => {
    expect(launchDate).toBe(Date.UTC(2026, 11, 23) / 1000);
    await readers();
    await accepted("december", at);
    const unset = await readBadges(db, "reader-a", { launch: null });
    expect([...unset!.earned, ...unset!.toEarn].some(b => b.id === "founding_volunteer")).toBe(false);
    expect((await readBadges(db, "reader-a"))!.earned.find(b => b.id === "founding_volunteer")).toMatchObject({ at });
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
    expect((await readBadges(db, "newcomer", { launch: null }))!.toEarn.map(b => b.id))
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
    expect(Object.keys(badges).sort()).toEqual(["earned", "months", "toEarn"]);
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

  it("A description check's points show in the reading row (P305)", async () => {
    await addPerson("volunteer");
    await awards("volunteer", "reading", 1);
    await awards("volunteer", "description_check", 1, { points: 3 });
    const { month } = await placings(db, "volunteer", at);
    expect(month.kinds.reading).toEqual({ points: 13, units: 1 });
    expect(month.boards.reading?.points).toBe(13);
  });

  it("Equal best places name every open tied board in board order", async () => {
    await addPerson("volunteer");
    await awards("volunteer", "reading", 1);
    const { month } = await placings(db, "volunteer", at);
    month.boards = { overall: { place: 12, points: 20 }, reading: { place: 4, points: 10 },
      settling: { place: 4, points: 10 }, side_track: { place: 6, points: 5 } };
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
    expect(sql.filter(query => query.includes("FROM award_totals a"))).toHaveLength(1);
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
    const unavailable = await placings(failingDb(/FROM award_totals a/), "newcomer", at);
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
    const day = Date.UTC(2026, 11, 23, 12) / 1000;
    expect(await weeks(db, "volunteer", day, launchDate)).toEqual({
      start: Date.UTC(2026, 11, 21) / 1000, sinceLaunch: true, cells: [{ start: Date.UTC(2026, 11, 21) / 1000, points: 0 }],
    });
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


// Public-page tests use real writers for the reading credit; large badge catalogues
// use the same direct ledger fixture as the threshold tests above.
const profileSheets = import.meta.glob<string>([
  "../public/assets/v6/tokens.css", "../public/assets/profiles/v3/profiles.css", "../public/assets/profiles/card/v1/card.css",
], { query: "?raw", import: "default", eager: true });
const cardFiles = ["card.png", "card-tall.png"];
afterEach(() => vi.useRealTimers());

function profileEnv(database = db, failedSheet = "") {
  return { ...testEnv(), DB: database, ASSETS: { async fetch(input: Request) {
    const path = new URL(input.url).pathname;
    if (path.endsWith(".ttf")) return testEnv().ASSETS.fetch(input);
    const source = profileSheets["../public" + path];
    return new Response(source ?? "Missing", { status: source && path !== failedSheet ? 200 : 503 });
  } } as Fetcher };
}
function profileGet(path = "/@alice", environment: Omit<ReturnType<typeof profileEnv>, "GA4_MEASUREMENT_ID" | "CLARITY_PROJECT_ID"> & {
  GA4_MEASUREMENT_ID: string; CLARITY_PROJECT_ID: string;
} = profileEnv(), cookie = "", now = at + 60) {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(now * 1000));
  return app.request("https://site.test" + path, { headers: { Cookie: cookie } }, environment);
}
async function cardHtml(html: string) {
  let text = "";
  await new HTMLRewriter().on("#card", { element(el) { el.onEndTag(end => { end.before("PROFILE-CARD-END"); }); } })
    .transform(new Response(html)).text().then(value => { text = value.split('id="card"')[1]?.split("PROFILE-CARD-END")[0] ?? ""; });
  return text;
}
async function absentProfile(handle: string) {
  for (const suffix of ["", ...cardFiles.map(file => "/" + file)]) {
    const response = await profileGet("/@" + handle + suffix);
    expect(response.status, handle + suffix).toBe(404);
    const html = await response.text();
    expect(html).toContain("Page not found");
    expect(html).not.toMatch(/account (?:was )?deleted/i);
  }
}

describe("Verified zero, unknown handle and unavailable source give different pages", () => {
  it("A profile stays out of search until its person has accepted work", async () => {
    await addPerson("volunteer", "alice");
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date((at + 60) * 1000));
    const robots = async (database = db) => {
      clearKept();
      const response = await app.request("https://stillalone.org/@alice", undefined, { ...testEnv(), DB: database, ENVIRONMENT: "production" });
      expect(response.status).toBe(200);
      return response.headers.get("X-Robots-Tag");
    };
    expect(await robots()).toBe("noindex");
    // A failed read is a gap, not a person without work.
    expect(await robots(failingDb(/FROM award_totals a/))).toBeNull();
    await awards("volunteer", "reading", 1, { status: "held" });
    expect(await robots()).toBe("noindex");
    await awards("volunteer", "settling", 1);
    expect(await robots()).toBeNull();
  });
  it("Shows a verified newcomer and the site's missing page for every ineligible handle", async () => {
    await addPerson("volunteer", "alice");
    const response = await profileGet();
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-cache");
    const html = await response.text();
    const card = await cardHtml(html);
    expect(card).toContain("alice");
    expect(card).toContain("0</b> <span>points this month");
    expect(card).not.toContain('class="pc-place"');
    expect(card).not.toContain('class="stamp');
    expect(card).not.toMatch(/pc-pic|No finished work|Post on X|card\.png/);
    expect(card).toContain("Copy link");
    expect(html).toContain("No accepted work yet");
    expect(html).toContain("No activity yet");
    expect(card).not.toContain('class="pc-links"');
    const activity = html.split('class="pf-block pf-act"')[1].split("</section>")[0];
    for (const empty of ["pf-strip", "pf-ms", "pf-sub", "<table", "Week starting"]) expect(activity).not.toContain(empty);
    expect((await profileGet("/@ALICE")).status).toBe(200);
    await addPerson("deleted-person", "former");
    await deleteAccount(db, { person: "deleted-person", at });
    await addPerson("project-person", "project_now");
    await markProject("project-person");
    await db.prepare("INSERT INTO handles (handle) VALUES ('project_before')").run();
    for (const handle of ["never_held", "a", "UPPER", "former", "project_now", "project_before"]) await absentProfile(handle);
  });

  it("Keeps an unavailable board separate from zero and a failed identity separate from missing", async () => {
    await addPerson("volunteer", "alice");
    const html = await (await profileGet("/@alice", profileEnv(failingDb(/FROM award_totals a/)))).text();
    const card = await cardHtml(html);
    expect(card.match(/Not available right now/g)).toHaveLength(2);
    expect(card).not.toMatch(/>0<|0 points/);
    const response = await profileGet("/@alice", profileEnv(failingDb(/FROM people WHERE handle/)));
    expect(response.status).toBe(500);
    expect(await response.text()).toContain("Something went wrong");
  });
});

describe("The record lists accepted ledger work", () => {
  it("A first description check appears as a check in the work table", async () => {
    await addPerson("volunteer", "alice");
    await awards("volunteer", "description_check", 1, { points: 3 });
    const work = (await (await profileGet()).text()).split("<h3>Documents and projects</h3>")[1].split("</section>")[0];
    expect(work).toContain("volume/d001");
    expect(work).toContain("Description checks");
    expect(work).toContain("1 check");
  });

  it("Work with no visible kinds shows the empty message without a table", async () => {
    await addPerson("volunteer", "alice");
    await awards("volunteer", "unlisted", 1);
    const work = (await (await profileGet()).text()).split("<h3>Documents and projects</h3>")[1].split("</section>")[0];
    expect(work).toContain("No accepted work yet");
    expect(work).not.toContain("<table");
  });

  it("Shows accepted documents, units, dates and the Rankings place", async () => {
    await readers();
    await collection("archive", "Archive files");
    await accepted("credited", at);
    const html = await (await profileGet()).text();
    expect(html).toContain("Documents and projects");
    expect(html).toContain("Archive files");
    expect(html).toContain("Pages read by agents");
    expect(html).toContain("1 page");
    expect(html).toContain("2026-12-01");
    const placed = (await placings(db, "reader-a", at + 60)).month;
    expect(html).toContain(placeWords(bestPlace(placed, boards), placed.season)!.split(", ")[0].split(" ")[0]);
  });
});

describe("The card honours privacy; deletion removes it and preserves credit", () => {
  it("Shows only the public values, then removes all three routes without changing awards", async () => {
    await readers();
    await accepted("credited", at);
    await db.batch([
      db.prepare("INSERT INTO teams (id, name) VALUES ('private-team', 'Private team name')"),
      db.prepare(`UPDATE people SET team = 'private-team', show_team = 0, display_name = ?, line = 'Private biography',
        email = 'private@example.test', links = ? WHERE id = 'reader-a'`)
        .bind('<b>&"', JSON.stringify([{ kind: "GitHub", url: "https://github.com/example" }])),
    ]);
    const html = await (await profileGet()).text();
    const card = await cardHtml(html);
    expect(card).toContain("&lt;b&gt;&amp;&quot;");
    expect(html).toContain("Private biography");
    expect(html).not.toContain("Private team name");
    for (const secret of ["private@example.test", "reader-a", "agent-a"]) expect(html).not.toContain(secret);
    const stamps = (card.match(/class="stamp(?: |")/g) ?? []).length;
    expect(stamps).toBe(3);
    const before = (await db.prepare("SELECT * FROM ledger WHERE person = 'reader-a' ORDER BY id").all()).results;
    await deleteAccount(db, { person: "reader-a", at: at + 61 });
    await absentProfile("alice");
    expect((await db.prepare("SELECT * FROM ledger WHERE person = 'reader-a' ORDER BY id").all()).results).toEqual(before);
  });
});

describe("Switches suppress data in HTML; live visibility is independent", () => {
  it("Omits switched-off reads and their accessible text while Rankings still credits the volunteer", async () => {
    await readers();
    await accepted("credited", at);
    await db.batch([
      db.prepare("INSERT INTO teams (id, name) VALUES ('hidden-team', 'Hidden team')"),
      db.prepare("UPDATE people SET team = 'hidden-team', show_agents = 0, show_activity = 0, show_team = 0 WHERE id = 'reader-a'"),
      db.prepare("UPDATE agents SET name = 'Hidden agent', family = 'hidden-family' WHERE id = 'agent-a'"),
    ]);
    const queries: string[] = [];
    const database = new Proxy(db, { get(target, key: keyof D1Database) {
      if (key === "prepare") return (sql: string) => { queries.push(sql); return target.prepare(sql); };
      return target[key].bind(target);
    } });
    const html = await (await profileGet("/@alice", profileEnv(database))).text();
    for (const hidden of ["Hidden team", "Hidden agent", "hidden-family", "Activity", "Week starting", "pf-act"]) expect(html).not.toContain(hidden);
    expect(queries.some(sql => /SELECT name, family|sum\(points\) AS points|FROM teams AS t/.test(sql))).toBe(false);
    const rankings = await profileGet("/progress");
    expect(await rankings.text()).toContain("@alice");
  });
});

describe("Public profile rendering", () => {
  it("Adds only the card's script to the shell and consent scripts", async () => {
    await addPerson("volunteer", "alice");
    const environment = { ...profileEnv(), GA4_MEASUREMENT_ID: "G-TEST123", CLARITY_PROJECT_ID: "clarity-test" };
    const scripts = (html: string) => (html.match(/<script\b(?![^>]*application\/ld\+json)[^>]*>[\s\S]*?<\/script>/g) ?? [])
      .map(script => script.replace(/ data-route="[^"]*"/, ""));
    for (const cookie of ["", "theme=dark; __Host-sa_analytics=granted; __Host-sa_recordings=granted"]) {
      const profile = scripts(await (await profileGet("/@alice", environment, cookie)).text());
      const shell = scripts(await (await profileGet("/progress", environment, cookie)).text());
      expect(shell.length).toBe(cookie ? 2 : 1);
      expect(profile.filter(script => !script.includes("/assets/profiles/v3/card.js"))).toEqual(shell);
      expect(profile).toHaveLength(shell.length + 1);
    }
  });

  it("Uses safe labelled links and the request origin, with the biography below the card", async () => {
    await addPerson("volunteer", "alice");
    await db.prepare("UPDATE people SET line = 'One line here', links = ? WHERE id = 'volunteer'")
      .bind(JSON.stringify([{ kind: "Website", url: "https://example.org/path" }, { kind: "Other", url: "https://other.test" }, { kind: "GitHub", url: "https://github.com/example" }, { kind: "X", url: "https://x.com/example" }, { kind: "Other", url: "http://unsafe.test" }])).run();
    const html = await (await profileGet()).text();
    expect(html).toContain('aria-label="Website: example.org"');
    expect(html).toContain('rel="nofollow ugc noopener"');
    const card = await cardHtml(html);
    expect((card.match(/<circle cx="12" cy="12" r="9"/g) ?? [])).toHaveLength(2);
    expect(card).toContain('d="M3 12h18M12 3c2.6 2.6 4 5.7 4 9s-1.4 6.4-4 9c-2.6-2.6-4-5.7-4-9s1.4-6.4 4-9z"');
    expect(card).toContain('d="M8 8l-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14"');
    expect(card).toContain('d="M5 5l14 14M19 5L5 19"');
    const css = profileSheets["../public/assets/profiles/v3/profiles.css"];
    expect(css).toMatch(/\.pc-link svg\{[^}]*fill:none;stroke:currentColor/);
    expect(html).not.toContain("unsafe.test");
    expect(html).not.toContain('href="invalid"');
    expect(html).toContain('data-card-link="https://site.test/@alice"');
    expect(await cardHtml(html)).not.toContain("One line here");
    expect(html.indexOf("One line here")).toBeGreaterThan(html.indexOf("data-card-link"));
    await db.prepare("UPDATE people SET links = ? WHERE id = 'volunteer'")
      .bind(JSON.stringify([{ kind: "X", url: "invalid" }])).run();
    const invalid = await cardHtml(await (await profileGet()).text());
    expect(invalid).not.toContain('href="invalid"');
    expect(invalid).not.toContain('class="pc-links"');
  });

  it("Caps the card at six stamps and uses unique arc ids across card and badge list", async () => {
    await addPerson("volunteer", "alice");
    for (let i = 0; i < 7; i++) await awards("volunteer", "reading", 1, { prefix: "collection-" + i, collection: "collection-" + i });
    const html = await (await profileGet()).text();
    const card = await cardHtml(html);
    expect((card.match(/class="stamp(?: |")/g) ?? []).length).toBe(6);
    expect(card).toContain('href="#badges"');
    expect(card).toContain("+3");
    const css = profileSheets["../public/assets/profiles/v3/profiles.css"];
    expect(css).toMatch(/\.pc-st\{[^}]*flex-wrap:nowrap/);
    expect(css).toMatch(/\.pc-st \.stamp\{[^}]*flex:0 1 64px;min-width:0;height:auto;aspect-ratio:1/);
    const ids = [...html.matchAll(/id="(stamp-[^"]+)"/g)].map(match => match[1]);
    expect(ids.length).toBeGreaterThan(12);
    expect(new Set(ids).size).toBe(ids.length);
    const failed = await (await profileGet("/@alice", profileEnv(failingDb(/GROUP BY work, collection, month/)))).text();
    expect(await cardHtml(failed)).toContain("Not available right now");
    expect(failed.split('id="badges"')[1]).toContain("Not available right now");
  });

  it("Draws fixed stamp inks, rotations, motifs and the catalogue's faint codes", async () => {
    const rust = ["reader_10000", "settler_1000", "founding_volunteer", "three_seasons"];
    const codes = ["R·10K", "S·1K", "F·V", "3 S", "R·1K", "S·100", "COLL", "1ST"];
    const motifs: Record<string, string> = {};
    for (const [index, badge] of catalogue.entries()) {
      const props = { badge, prefix: "test-" + index };
      const earned = await jsx(Stamp, { ...props, at }).toString();
      expect(earned).toBe(await jsx(Stamp, { ...props, at }).toString());
      const native = await jsx(Stamp, { ...props, at, native: true }).toString();
      expect(native).toMatch(/^<svg\b/);
      expect(native).not.toContain("textPath");
      expect(native).toContain('aria-label="' + badge.name + ". Earned 2026-12-01\"");
      expect(earned.includes("stamp-rust")).toBe(rust.includes(badge.id));
      const group = badge.id.startsWith("reader") ? "reader" : badge.id.startsWith("settler") ? "settler" : "other";
      for (const drawn of [earned, native]) {
        expect(drawn).not.toContain("motif-");
        const motif = drawn.match(/class="stamp-motif" transform="translate\(13 46\.5\)" d="([^"]+)"/)![1];
        expect(motifs[group] ?? motif).toBe(motif);
        motifs[group] = motif;
      }
      const rotation = Number(earned.match(/rotate\(([-.0-9]+)/)![1]);
      expect(Math.abs(rotation)).toBeLessThanOrEqual(3);
      expect(await jsx(Stamp, props).toString()).toContain(codes[index]);
    }
    expect(new Set(Object.values(motifs)).size).toBe(3);
  });

  it("Renders all visible record sections, zero and failed reads, and bounded earlier work", async () => {
    await readers();
    const launched = launchDate! + 3600;
    await accepted("credited", launched);
    await db.prepare("UPDATE agents SET name = 'Visible agent' WHERE id = 'agent-a'").run();
    const html = await (await profileGet(undefined, undefined, undefined, launched + 60)).text();
    expect(html).toContain("Visible agent");
    expect(html).toContain(">Claude family</td>");
    expect(html).not.toContain("Model family");
    expect(html).toContain("Activity since launch");
    expect(html).toContain("Week starting");
    expect((html.match(/class="wk w[0-4]/g) ?? []).length).toBe(1);
    expect(html).toContain("All time: 10 points");
    const points = html.split("Points by kind of work")[1].split("</section>")[0];
    expect(points).toContain('class="pf-l pf-k-reading"');
    expect((points.match(/class="pf-l pf-k-/g) ?? [])).toHaveLength(1);
    expect(points).not.toMatch(/>0 points</);
    expect(points).not.toContain("Not open yet"); // every kind is open since row 18
    expect(html).toContain("Still to earn");
    expect(html).toContain("Earned 2026-12-23");
    for (let i = 0; i < 9; i++) await awards("reader-a", "reading", 1, { prefix: "document-" + i, document: "volume/d" + i, start: at + i });
    expect(await (await profileGet()).text()).toContain('href="?more=1"');
    const expanded = await (await profileGet("/@alice?more=1")).text();
    expect(expanded).toContain("volume/d8");
    expect(expanded).not.toContain("Show earlier work");
    const failed = await (await profileGet("/@alice", profileEnv(failingDb(/FROM ledger/)))).text();
    expect(failed).not.toContain("No accepted work yet");
    expect(failed).not.toContain("No activity yet");
    expect(failed.match(/Not available right now/g)!.length).toBeGreaterThanOrEqual(3);
  });
});


async function editorOwner() {
  const environment = profileEnv();
  const browser = device(environment);
  const owner = await signedInPerson(environment, { handle: "alice", email: "alice@example.org" }, browser);
  return { environment, browser, ...owner };
}
async function refused(response: Response, error: string) {
  expect(response.status).toBe(400);
  const html = await response.text();
  expect(html).toContain(error);
  expect(html).toContain("<title>Error: ");
  expect(html.match(/role="alert"/g)).toHaveLength(1);
  return html;
}
function linkFields(urls: string[], kind = "Website") {
  return Object.fromEntries([["field", "links"], ...urls.flatMap((url, index) => [
    ["kind_" + index, kind], ["url_" + index, url],
  ])]);
}

describe("Only the signed-in owner can edit; either sign-in returns to the editor", () => {
  it("Keeps signed-out and foreign-origin writes away from the owner's settings", async () => {
    const { environment, browser, person, cookie } = await editorOwner();
    const signedOut = device(environment);
    const gate = await (await signedOut.get("/account")).text();
    expect(gate).toContain('href="/sign-in?next=%2Faccount"');
    for (const [path, fields] of [
      ["/account/profile", { field: "display_name", value: "Intruder" }],
      ["/account/switch", { name: "team", value: "0" }],
    ] as const) {
      expect(await (await signedOut.post(path, fields)).text()).toContain("Sign in to continue");
      for (const headers of [
        { Origin: "https://other.test" },
        { Origin: "https://other.test", "Sec-Fetch-Site": "cross-site" },
        { Origin: "https://site.test", "Sec-Fetch-Site": "cross-site" },
      ] as Record<string, string>[]) {
        const response = await app.request("https://site.test" + path, {
          method: "POST", headers: { ...headers, Cookie: cookie, "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams(fields),
        }, environment);
        expect(response.status).toBe(403);
      }
    }
    expect(await db.prepare("SELECT display_name, show_team FROM people WHERE id = ?").bind(person).first())
      .toEqual({ display_name: null, show_team: 1 });
    const other = device(environment);
    await signedInPerson(environment, { handle: "other_person", email: "other@example.org" }, other);
    redirect(await other.post("/account/profile", { field: "display_name", value: "Other", person }), "/account?saved=1");
    expect(await db.prepare("SELECT display_name FROM people WHERE id = ?").bind(person).first<string>("display_name")).toBeNull();
    const response = await browser.get("/account");
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(response.headers.get("Referrer-Policy")).not.toBe("no-referrer");
  });

  it("Returns email-link and GitHub sign-ins to the exact editor path", async () => {
    const { environment } = await editorOwner();
    expect(safeNext("/account", "https://site.test/sign-in")).toBe("/account");
    for (const path of ["/account?x=1", "/account/other", "//other.test/account"]) expect(safeNext(path, "https://site.test/sign-in")).toBe("/");
    const mail = device(environment);
    await ageLinks(db, "alice@example.org");
    const form = await (await mail.get("/sign-in?next=%2Faccount")).text();
    redirect(await confirmEmail(environment, mail, "alice@example.org", form), "/account");
    const github = device(environment);
    const stub = fakeGitHub({ id: 211, emails: [{ email: "alice@example.org", primary: true, verified: true, visibility: null }] });
    try {
      const url = new URL(redirect(await github.get("/auth/github?next=%2Faccount")));
      redirect(await github.get(githubCallbackUrl({ state: url.searchParams.get("state")!, code: "test-code" })), "/account");
    } finally { stub.mockRestore(); }
  });
});

describe("Legacy defaults, field limits, link validation, concurrent edits and origin checks hold", () => {
  it("Keeps field refusals beside the invalid controls inside their open form", async () => {
    const { browser } = await editorOwner();
    for (const [fields, message, ids] of [
      [{ field: "display_name", value: "a".repeat(41) }, "Use up to 40 characters on one line.", ["display-name"]],
      [{ field: "line", value: "a".repeat(141) }, "Use up to 140 characters on one line.", ["profile-line"]],
      [linkFields(["http://example.org"]), "Use an https:// address of another site, up to 2,048 characters.",
        Array.from({ length: 5 }, (_, index) => "link-url-" + index)],
    ] as const) {
      const html = await refused(await browser.post("/account/profile", fields), message);
      const open = html.match(/<details class="pf-edit" open\b[^>]*>[\s\S]*?<\/details>/g) ?? [];
      expect(open).toHaveLength(1);
      const disclosure = open[0]!;
      const form = disclosure.match(/<form\b[^>]*>([\s\S]*?)<\/form>/)![1]!;
      expect(form).toContain('name="field" value="' + fields.field + '"');
      const alert = form.match(/<p class="note field-error" role="alert" id="([^"]+)">([^<]+)<\/p>/);
      expect(alert?.[2]).toBe(message);
      expect(form).toContain(alert![0] + '<div class="pf-actions">');
      for (const id of ids) {
        const control = form.match(new RegExp('<(?:input|textarea)\\b[^>]*id="' + id + '"[^>]*>'))?.[0];
        expect(control).toContain('aria-describedby="' + alert![1] + '"');
        expect(control).toContain('aria-invalid="true"');
      }
      expect(html.split(message)).toHaveLength(2);
      const otherForms = html.replace(disclosure, "");
      expect(otherForms).not.toContain('role="alert"');
      expect(otherForms).not.toContain('aria-invalid="true"');
      expect(otherForms).not.toContain('aria-describedby="' + alert![1] + '"');
    }
  });

  it("Keeps fieldless refusals in the error colour above the editor grid", async () => {
    const { browser } = await editorOwner();
    for (const [path, fields, message] of [
      ["/account/switch", { name: "not_a_switch", value: "1" }, "That switch does not exist."],
      ["/account/profile", { field: "not_a_field", value: "Text" }, "That field cannot be changed here."],
    ] as const) {
      const html = await refused(await browser.post(path, fields), message);
      expect(html).toContain('<p class="note field-error" role="alert">' + message + '</p><div class="pf-editor-grid">');
      expect(html).not.toMatch(/<details class="pf-edit" open/);
      expect(html).not.toContain('aria-invalid="true"');
      expect(html.split(message)).toHaveLength(2);
    }
  });

  it("Keeps the team together before the lock note and separates label and name inks", async () => {
    const { browser, person } = await editorOwner();
    await db.prepare("INSERT INTO teams (id, name) VALUES ('editor-team', 'Southern Cross')").run();
    await db.prepare("UPDATE people SET team = 'editor-team' WHERE id = ?").bind(person).run();
    const row = '<div class="pc-h">@alice<span class="pc-team-group"><span aria-hidden="true">·</span><span class="pc-team">Team <a class="pc-team-name" href="/team/editor-team">Southern Cross</a></span></span></div>';
    const html = await (await browser.get("/account")).text();
    expect(html).toContain(row + '<span class="pf-lock">');
    expect(html.indexOf('class="pc-team"')).toBeLessThan(html.indexOf('class="pf-lock"'));
    const publicPage = await (await browser.get("/@alice")).text();
    expect(publicPage.match(/<div class="pc-h">[\s\S]*?<\/div>/)?.[0]).toBe(row);
    expect(publicPage).not.toContain('class="pf-lock"');
    for (const page of [html, publicPage]) expect(page).toContain('href="/assets/profiles/v3/profiles.css"');
    const css = profileSheets["../public/assets/profiles/v3/profiles.css"];
    expect(css).toMatch(/\.pc-h\{[^}]*flex-wrap:wrap/);
    expect(css).toContain(".pf-editor .pc-h{font-size:13.5px}");
    expect(css).toMatch(/\.pc-team-group\{[^}]*display:inline-flex;[^}]*white-space:nowrap/);
    expect(css).toContain(".pc-team{font-family:var(--font);color:var(--text-2)}");
    expect(css).toContain(".pc-team-name{color:var(--text);font-weight:600}");
  });

  it("Draws legacy defaults, private native disclosures and the project-only Account column", async () => {
    const { browser, person } = await editorOwner();
    const response = await browser.get("/account");
    const html = await response.text();
    expect(html).not.toContain("Saved.");
    expect(html).toContain('name="value" maxlength="40" value=""');
    expect(html).toContain('maxlength="140"');
    expect(html.match(/role="switch" aria-checked="true"/g)).toHaveLength(3);
    expect(html.match(/<details class="pf-edit"/g)).toHaveLength(3);
    expect(html.match(/<select /g)).toHaveLength(5);
    expect(html).toContain('class="credit-slot" hidden');
    expect(html).toContain('href="#account"');
    expect(html).toContain('href="/@alice">View my public page');
    expect(html).toContain("Handles cannot be changed. Links to your page stay valid.");
    expect(html).not.toMatch(/Saved as you go|Enter saves|Add a link|Connect GitHub|Disconnect|Report this profile|character counter/);
    const masked = await new HTMLRewriter().on("[data-private]", { element(el) { el.remove(); } })
      .transform(new Response(html)).text();
    expect(masked).not.toMatch(/alice@example.org|@alice|name="field"|role="switch"/);
    const baseline = await (await browser.get("/progress")).text();
    expect(html.replace('<script type="module" src="/assets/profiles/v3/card.js"></script>', "").match(/<script\b(?![^>]*application\/ld\+json)[^>]*>[\s\S]*?<\/script>/g)).toEqual(baseline.match(/<script\b(?![^>]*application\/ld\+json)[^>]*>[\s\S]*?<\/script>/g));
    await markProject(person);
    const project = await (await browser.get("/account")).text();
    expect(project).toContain("Project accounts have no public profile.");
    expect(project).toContain("Only you see this");
    expect(project).not.toMatch(/id="card"|class="pf-edit"|role="switch"/);
    for (const [path, fields] of [["/account/profile", { field: "line", value: "No" }], ["/account/switch", { name: "team", value: "0" }]] as const) {
      expect((await browser.post(path, fields)).status).toBe(200);
    }
    expect(await db.prepare("SELECT line, show_team FROM people WHERE id = ?").bind(person).first()).toEqual({ line: null, show_team: 1 });
  });

  it("Keeps refused text open and saves only the submitted field without an event", async () => {
    const { browser, person } = await editorOwner();
    const events = await db.prepare("SELECT count(*) AS n FROM events").first<number>("n");
    for (const [field, length] of [["line", 140], ["display_name", 40]] as const) {
      const value = "a".repeat(length + 1);
      const html = await refused(await browser.post("/account/profile", { field, value }), `Use up to ${length} characters on one line.`);
      expect(html).toContain(value);
      expect(html).toMatch(/<details class="pf-edit" open/);
      const masked = await new HTMLRewriter().on("[data-private]", { element(el) { el.remove(); } })
        .transform(new Response(html)).text();
      expect(masked).not.toContain(value);
      expect(masked).not.toContain('role="alert"');
      for (const invalid of ["a\nb", "a\u0001b", "a\u007fb"]) await refused(await browser.post("/account/profile", { field, value: invalid }), `Use up to ${length} characters on one line.`);
      redirect(await browser.post("/account/profile", { field, value: "  " + "a".repeat(length) + "  " }), "/account?saved=1");
      expect(await db.prepare(`SELECT ${field} AS value FROM people WHERE id = ?`).bind(person).first<string>("value")).toBe("a".repeat(length));
    }
    expect(await (await browser.get("/account?saved=1")).text()).toContain("Saved.");
    redirect(await browser.post("/account/profile", { field: "line", value: " " }), "/account?saved=1");
    expect(await db.prepare("SELECT line, length(display_name) AS n FROM people WHERE id = ?").bind(person).first()).toEqual({ line: null, n: 40 });
    expect(await db.prepare("SELECT count(*) AS n FROM events").first<number>("n")).toBe(events);
  });

  it("Refuses unsafe links and a sixth row, preserves inputs, and removes emptied links", async () => {
    const { browser, person } = await editorOwner();
    const message = "Use an https:// address of another site, up to 2,048 characters.";
    for (const url of ["http://x.org", "https://user:pw@x.org", "https://x.org/" + "a".repeat(2035),
      "https://site.test/l/private", "https://site.test/pair/private", "https://site.test/sign-in/github/callback?code=private",
      "https://stillalone.org/l/private", "https://stillalone.org/pair/private", "https://stillalone.org/sign-in/github/callback?code=private"]) {
      const html = await refused(await browser.post("/account/profile", linkFields([url])), message);
      expect(html).toContain('value="' + url + '"');
      expect(html).toMatch(/<details class="pf-edit" open/);
    }
    await refused(await browser.post("/account/profile", linkFields(Array(6).fill("https://x.org/"))), message);
    await refused(await browser.post("/account/profile", linkFields(["https://x.org/"], "Invalid")), message);
    const valid = "https://x.org/" + "a".repeat(2034);
    redirect(await browser.post("/account/profile", linkFields([valid, "https://example.org/path"])), "/account?saved=1");
    expect(JSON.parse((await db.prepare("SELECT links FROM people WHERE id = ?").bind(person).first<string>("links"))!))
      .toEqual([{ kind: "Website", url: valid }, { kind: "Website", url: "https://example.org/path" }]);
    redirect(await browser.post("/account/profile", linkFields(["", "https://example.org/path"], "Other")), "/account?saved=1");
    expect(JSON.parse((await db.prepare("SELECT links FROM people WHERE id = ?").bind(person).first<string>("links"))!)).toEqual([{ kind: "Other", url: "https://example.org/path" }]);
    redirect(await browser.post("/account/profile", linkFields([""])), "/account?saved=1");
    expect(await db.prepare("SELECT links FROM people WHERE id = ?").bind(person).first<string>("links")).toBeNull();
  });

  it("Keeps two tabs independent and refuses unknown switch names or values", async () => {
    const { browser, environment, cookie, person } = await editorOwner();
    const oldTab = device(environment, cookie);
    await oldTab.get("/account");
    const events = await db.prepare("SELECT count(*) AS n FROM events").first<number>("n");
    redirect(await browser.post("/account/switch", { name: "team", value: "0" }), "/account?saved=1");
    redirect(await oldTab.post("/account/switch", { name: "activity", value: "0" }), "/account?saved=1");
    for (const fields of [{ name: "not_a_switch", value: "1" }, { name: "agents", value: "2" }]) {
      await refused(await browser.post("/account/switch", fields), "That switch does not exist.");
    }
    expect(await db.prepare("SELECT show_team, show_activity, show_agents FROM people WHERE id = ?").bind(person).first())
      .toEqual({ show_team: 0, show_activity: 0, show_agents: 1 });
    expect(await db.prepare("SELECT count(*) AS n FROM events").first<number>("n")).toBe(events);
  });

  it("Refuses a save authorised before deletion without restoring personal data", async () => {
    for (const [index, path] of ["/account/profile", "/account/switch"].entries()) {
      const environment = profileEnv();
      const owner = await signedInPerson(environment, { handle: "deleted_" + index, email: `deleted${index}@example.org` });
      let intercepted = false;
      const database = new Proxy(db, { get(target, key: keyof D1Database) {
        if (key === "prepare") return (sql: string) => {
          const statement = target.prepare(sql);
          if (!sql.startsWith("UPDATE people SET")) return statement;
          return new Proxy(statement, { get(stmt, method: keyof D1PreparedStatement) {
            if (method === "bind") return (...values: unknown[]) => {
              const bound = stmt.bind(...values);
              return new Proxy(bound, { get(saved, operation: keyof D1PreparedStatement) {
                if (operation === "run") return async () => {
                  intercepted = true;
                  await deleteAccount(db, { person: owner.person });
                  return saved.run();
                };
                return saved[operation].bind(saved);
              } });
            };
            return stmt[method].bind(stmt);
          } });
        };
        return target[key].bind(target);
      } });
      const browser = device({ ...environment, DB: database }, owner.cookie);
      const response = await browser.post(path, index === 0 ? { field: "line", value: "Resurrected" } : { name: "team", value: "0" });
      expect(intercepted).toBe(true);
      expect(await response.text()).toContain("Sign in to continue");
      expect(await db.prepare("SELECT line, links, display_name, show_team FROM people WHERE id = ?").bind(owner.person).first())
        .toEqual({ line: null, links: null, display_name: null, show_team: 1 });
    }
  });

  it("Keeps the reserved-handle refusal for two sign-ups choosing the same spelling", async () => {
    const environment = profileEnv();
    const a = device(environment), b = device(environment);
    const formA = await pendingForm(environment, a, "first@example.org");
    const formB = await pendingForm(environment, b, "second@example.org");
    let raced = false;
    const DB = new Proxy(db, { get(target, key: keyof D1Database) {
      if (key === "batch") return async (statements: D1PreparedStatement[]) => {
        if (!raced) {
          raced = true;
          redirect(await acceptTerms(a, formA, { handle: "same_handle" }), "/");
        }
        return target.batch(statements);
      };
      return target[key].bind(target);
    } });
    const oldForm = device({ ...environment, DB }, b.cookie("__Host-sa_signup"));
    const response = await acceptTerms(oldForm, formB, { handle: "same_handle" });
    expect(raced).toBe(true);
    expectError(await response.text(), "That handle is not available.");
  });
});

describe("Switches suppress data in HTML; live visibility is independent", () => {
  it("Applies each posted switch to visitor and owner while the editor offers Show it", async () => {
    const { browser, environment, person, cookie } = await editorOwner();
    await db.prepare("INSERT INTO teams (id, name) VALUES ('editor-team', 'Editor hidden team')").run();
    await db.prepare("UPDATE people SET team = 'editor-team' WHERE id = ?").bind(person).run();
    await fooFighter("editor-agent", person, "editor-family");
    await db.prepare("UPDATE agents SET name = 'Editor hidden agent' WHERE id = 'editor-agent'").run();
    await awards(person, "reading", 1);
    const events = await db.prepare("SELECT count(*) AS n FROM events").first<number>("n");
    for (const [name, secrets] of [
      ["agents", ["Editor hidden agent", "editor-family"]],
      ["team", ["Editor hidden team"]],
      ["activity", ["Activity, last 52 weeks", "Week starting"]],
    ] as const) {
      redirect(await browser.post("/account/switch", { name, value: "0" }), "/account?saved=1");
      for (const ownerCookie of ["", cookie]) {
        const html = await (await profileGet("/@alice", environment, ownerCookie)).text();
        for (const secret of secrets) expect(html).not.toContain(secret);
      }
      const editor = await (await browser.get("/account")).text();
      expect(editor).toContain("Hidden from your public page.");
      expect(editor).toContain('value="1">Show it');
      for (const secret of secrets) expect(editor).not.toContain(secret);
    }
    expect(await (await profileGet("/progress", environment)).text()).toContain("@alice");
    expect(await db.prepare("SELECT count(*) AS n FROM events").first<number>("n")).toBe(events);
    redirect(await browser.post("/account/switch", { name: "agents", value: "1" }), "/account?saved=1");
    expect(await (await browser.get("/account")).text()).toContain("Editor hidden agent");
  });
});

describe("Deletion removes the card and keeps credit", () => {
  it("Clears all editable text in the deletion batch and preserves ledger and team points", async () => {
    await readers();
    await db.prepare("INSERT INTO teams (id, name) VALUES ('kept-team', 'Kept team')").run();
    await db.prepare("UPDATE people SET team = 'kept-team', display_name = 'Alice', line = 'Bio', links = '[]' WHERE id = 'reader-a'").run();
    await accepted("delete-credit", at);
    const ledger = (await db.prepare("SELECT * FROM ledger ORDER BY id").all()).results;
    const points = await db.prepare("SELECT sum(points) AS n FROM ledger WHERE team = 'kept-team'").first<number>("n");
    await deleteAccount(db, { person: "reader-a", at: at + 61 });
    expect(await db.prepare("SELECT display_name, line, links FROM people WHERE id = 'reader-a'").first())
      .toEqual({ display_name: null, line: null, links: null });
    await absentProfile("alice");
    expect((await db.prepare("SELECT * FROM ledger ORDER BY id").all()).results).toEqual(ledger);
    expect(await db.prepare("SELECT sum(points) AS n FROM ledger WHERE team = 'kept-team'").first<number>("n")).toBe(points);
  });
});

it("Connects each point segment to its own equal-width label column", async () => {
  await addPerson("volunteer", "alice");
  await awards("volunteer", "reading", 1, { points: 4200 });
  await awards("volunteer", "settling", 1, { points: 120 });
  const html = await (await profileGet()).text();
  expect(html).toContain('class="pf-ls" style="--columns:2"');
  const leaders = html.split('class="pf-leaders"')[1].split("</svg>")[0];
  expect(leaders).toContain("H0V36");
  expect(leaders).toContain("H500V36");
});


describe("Review fixes: drawn parts, site addresses and safe text", () => {
  it("Names agent families as drawn: no header on the public page, small headers and bare names in the editor", async () => {
    await readers();
    const html = await (await profileGet()).text();
    const agents = html.split("<h3>Agents</h3>")[1].split("</section>")[0];
    expect(agents).toContain(">Claude family</td>");
    expect(agents).not.toContain("<thead>");
    const { browser, person } = await editorOwner();
    await fooFighter("editor-agent", person, "gpt", "gpt-6.2-astra", "high");
    const editor = (await (await browser.get("/account")).text()).split("<h3>Agents</h3>")[1].split("</section>")[0];
    expect(editor).toContain('<thead><tr><th scope="col">Name</th><th scope="col">Model family</th></tr></thead>');
    expect(editor).toContain("<td>GPT</td>");
    const css = profileSheets["../public/assets/profiles/v3/profiles.css"];
    expect(css).toContain(".pf-agents tbody th{font-size:18px");
    expect(css).not.toContain(".pf-agents th{font-size:18px");
  });

  it("Draws the record's table card", async () => {
    await readers();
    await accepted("credited", at);
    const html = await (await profileGet()).text();
    const work = html.split("<h3>Documents and projects</h3>")[1];
    expect(work.indexOf("Every collection and project this profile touched.")).toBeGreaterThanOrEqual(0);
    expect(work.indexOf("Every collection and project this profile touched.")).toBeLessThan(work.indexOf('class="pf-tw"'));
    const css = profileSheets["../public/assets/profiles/v3/profiles.css"];
    expect(css).toContain(".pf-tw{background:var(--surface);border:1px solid var(--hair);border-radius:12px;overflow:hidden}");
  });

  it("Marks the joining week, the weeks before it, the counted months and the legend", async () => {
    await addPerson("volunteer", "alice");
    const later = at + 60 * week; // past the launch year, so the strip is 52 weeks
    await db.prepare("UPDATE people SET joined_at = ? WHERE id = 'volunteer'").bind(later - 3 * week).run();
    await awards("volunteer", "reading", 1, { start: later - 2 * week });
    const html = await (await profileGet(undefined, undefined, undefined, later)).text();
    expect((html.match(/class="wk w[0-4] pre"/g) ?? [])).toHaveLength(48);
    expect(html).toMatch(/<p class="pf-join" style="left:calc\(48 \/ 52 \* 100% - 1.5px\)">Joined January 2028<\/p>/);
    expect(html.match(/class="pf-m c"/g)).toHaveLength(1);
    expect(html).toMatch(/class="pf-m c"[^>]*>J<span class="pf-long">an/);
    expect(html).toContain("A month with points booked counts toward Three seasons");
    const { browser, person } = await editorOwner();
    await awards(person, "reading", 1, { start: later - 2 * week });
    const editor = await (await browser.get("/account")).text();
    expect(editor).toContain("<span>fewer</span>");
    expect(editor).toContain("<span>more points</span>");
    expect(editor).toContain("month counted for Three seasons");
    expect(editor).not.toContain("A month with points booked");
  });

  it("Never saves or shows a sign-in or pairing address of the site or its staging host", async () => {
    const { browser, person } = await editorOwner();
    const linkMessage = "Use an https:// address of another site, up to 2,048 characters.";
    for (const url of ["https://staging.stillalone.org/l/private", "https://staging.stillalone.org/pair/private",
      "https://www.stillalone.org/", "https://STAGING.stillalone.org./x"]) {
      await refused(await browser.post("/account/profile", linkFields([url])), linkMessage);
    }
    for (const [field, value] of [["line", "Mine: https://staging.stillalone.org/l/private"], ["line", "stillalone.org/pair?code=private"],
      ["line", "https://site.test/l/private"], ["display_name", "staging.stillalone.org/l/x"],
      ["line", "https://staging.stillalone.org:443/l/private"], ["line", "STILLALONE.ORG.\\PAIR\\private"]] as const) {
      await refused(await browser.post("/account/profile", { field, value }), "Leave out sign-in and pairing links.");
    }
    for (const value of ["I repair radios.", "See https://example.org/l/x and https://stillalone.org/@alice"]) {
      redirect(await browser.post("/account/profile", { field: "line", value }), "/account?saved=1");
    }
    await db.prepare("UPDATE people SET line = ?, links = ? WHERE id = ?")
      .bind("Old https://staging.stillalone.org/l/private", JSON.stringify([{ kind: "Website", url: "https://staging.stillalone.org/pair/private" }, { kind: "X", url: "https://x.com/alice" }]), person).run();
    const text = await (await profileGet()).text();
    expect(text).not.toContain("staging.stillalone.org");
    expect(text).toContain("https://x.com/alice");
  });

  it("Refuses an agent key or claim in every public field without showing it again", async () => {
    const { browser, person } = await editorOwner();
    const secret = "Ab1-_".repeat(9).slice(0, 43), message = "Leave out agent keys.";
    for (const key of ["sa_" + secret, "sc_" + secret]) {
      // The form's own limit cuts a key pasted as a name to 40 characters.
      for (const fields of [{ field: "display_name", value: key }, { field: "display_name", value: key.slice(0, 40) },
        { field: "line", value: "My agent " + key }, { field: "line", value: "My agent" + key }, { field: "line", value: key + "a".repeat(140) },
        linkFields(["https://example.org/", "https://example.org/?k=" + key]), linkFields([key]), linkFields(["https://example.org/"], key)] as Record<string, string>[]) {
        expect(await refused(await browser.post("/account/profile", fields), message)).not.toContain(key.slice(0, 30));
      }
    }
    expect(await db.prepare("SELECT display_name, line, links FROM people WHERE id = ?").bind(person).first())
      .toEqual({ display_name: null, line: null, links: null });
    redirect(await browser.post("/account/profile", linkFields(["https://example.org/visa_requirements-for-visitors"])), "/account?saved=1");
  });

  it("Refuses an email address as display name, which the page title repeats", async () => {
    const { browser } = await editorOwner();
    for (const value of ["ana@example.org", "Ana <ana@example.org>"]) {
      await refused(await browser.post("/account/profile", { field: "display_name", value }), "Leave out email addresses.");
    }
    redirect(await browser.post("/account/profile", { field: "display_name", value: "Ana @ Example.org" }), "/account?saved=1");
  });

  it("Refuses bidi controls and XML-invalid characters in the name and line, keeping joined emoji", async () => {
    const { browser, person } = await editorOwner();
    for (const [field, length] of [["display_name", 40], ["line", 140]] as const) {
      for (const value of ["a‮b", "a⁦b", "a‏b", "a￿b", "a￾b", "a﻿b"]) {
        await refused(await browser.post("/account/profile", { field, value }), `Use up to ${length} characters on one line.`);
      }
    }
    redirect(await browser.post("/account/profile", { field: "display_name", value: "Ana \u{1F469}‍\u{1F52C}" }), "/account?saved=1");
    expect(await db.prepare("SELECT display_name FROM people WHERE id = ?").bind(person).first<string>("display_name")).toBe("Ana \u{1F469}‍\u{1F52C}");
  });

  it("Names the kinds not open yet in plain words and says when no badge is earned yet", async () => {
    await addPerson("volunteer", "alice");
    const html = await (await profileGet()).text();
    // Row 18 opened the last two kinds, so no "Not open yet" line is left to show.
    expect(html).not.toContain("Not open yet");
    expect(html.split('id="badges"')[1].split("Still to earn")[0]).toContain("<p>None yet.</p>");
  });

  it("A failed collection-title read shows as a gap on the page and in the badge notice", async () => {
    await addPerson("volunteer", "alice");
    await awards("volunteer", "reading", 1);
    const page = await (await profileGet("/@alice", profileEnv(failingDb(/WHERE kind = 'collection' AND id IN/)))).text();
    expect(page.split('id="badges"')[1]).toContain("Collection: Not available right now");
    const environment = profileEnv(failingDb(/WHERE kind = 'collection' AND id IN/));
    const browser = device(environment);
    const { person } = await signedInPerson(environment, { handle: "noticed", email: "noticed@example.org" }, browser);
    await awards(person, "reading", 1);
    const notices = (await (await browser.get("/dashboard")).text()).split('id="notices-h"')[1].split("</section>")[0];
    expect(notices).toContain("<p>Not available right now</p>");
    expect(notices).not.toContain("You earned");
  });
});

it("Profile links point at Progress", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(at * 1000));
  const { environment, cookie, person } = await editorOwner();
  await awards(person, "reading", 1);
  const profile = await (await profileGet()).text();
  expect(profile).toContain('href="/progress#people">Progress</a>');
  expect(await cardHtml(profile)).toContain('href="/progress?find=alice#people">See on Progress</a>');
  const editor = await (await profileGet("/account", environment, cookie)).text();
  expect(editor).toContain("Your handle still appears on Progress");
  for (const html of [profile, editor]) expect(html).not.toMatch(/Rankings|\/rankings/);
});

describe("The card is a picture of a real page the person's agent read", () => {
  // A 16 x 16 grey JPEG, as the loaders make them, stands in for each page copy; the scans bucket keeps its digest as the loader does.
  const page = Uint8Array.from(atob("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAAQABADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwAooooA/9k="), letter => letter.charCodeAt(0));
  const live = () => Object.assign(profileEnv(), { ENVIRONMENT: "production" as "staging" });
  async function shown(id: string, { file = "volume", document = "d001", place = 1, kind = "typed_text", reader = "volunteer", work = "reading", time = at } = {}) {
    const digest = Array.from(id, letter => letter.charCodeAt(0).toString(16)).join("").padEnd(64, "0");
    await db.prepare(`INSERT INTO units (id, collection, document, state, opened_at, changed_at, file, holder_page, scan_sha256, scan_use, scan_page_sha256, page_kind)
      VALUES (?1, 'archive', ?2 || '/' || ?3, 'read_twice', 0, 0, ?2, ?4, ?5, 'shown', ?5, ?6)`).bind(id, file, document, place, digest, kind).run();
    await testEnv().SCANS.put(`scans/${file}/p${String(place).padStart(3, "0")}.page`, page, { customMetadata: { sha256: digest } });
    if (reader) {
      await awards(reader, work, 1, { prefix: "award-" + id, document: file + "/" + document, start: time });
      if (work === "settling") await db.prepare("INSERT INTO lines (id, unit, status, opened_at) VALUES (?, ?, 'decided', 0)").bind("line-" + id, id).run();
      await db.prepare("UPDATE ledger SET unit = ? WHERE unit = ?").bind(work === "settling" ? "line-" + id : id, "award-" + id + ":1").run();
    }
  }
  const document = (html: string) => decodeURIComponent(/<img src="\/@alice\/card\.png\?read=([^"]+)"/.exec(html)?.[1] ?? "");

  it("Serves both PNG shapes, keeps held and cover pages off the card, and takes only the person's own documents", async () => {
    await addPerson("volunteer", "alice");
    await addPerson("somebody", "blair");
    await collection("archive", "Archive files");
    expect((await profileGet("/@alice/card.png", live())).status).toBe(404);
    await shown("cover", { kind: "cover_sheet", reader: "" });
    await shown("typed", { place: 2 });
    await shown("newer", { file: "later", time: at + 10 });
    await shown("foreign", { file: "other", reader: "somebody" });
    for (const [file, width, height] of [["card.png", 1200, 630], ["card-tall.png", 1080, 1350]] as const) {
      const response = await profileGet("/@alice/" + file, live());
      expect(response.status).toBe(200);
      expect(response.headers.get("Content-Type")).toBe("image/png");
      expect(response.headers.get("Cache-Control")).toBe("private, no-cache");
      expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
      expect(response.headers.get("Content-Disposition")).toBe("inline");
      const view = new DataView(await response.arrayBuffer());
      expect([view.getUint32(0), view.getUint32(4), view.getUint32(16), view.getUint32(20)]).toEqual([0x89504e47, 0x0d0a1a0a, width, height]);
    }
    expect((await profileGet("/@alice/card.png?save=1", live())).headers.get("Content-Disposition")).toBe('attachment; filename="stillalone-alice.png"');
    const page = async (query = "") => (await profileGet("/@alice" + query, live())).text();
    expect(document(await page())).toBe("later/d001");
    expect(document(await page("?read=volume/d001"))).toBe("volume/d001");
    expect(document(await page("?read=other/d001"))).toBe("later/d001");
    expect((await profileGet("/@alice/card.png?read=other/d001", live())).status).toBe(404);
    // The finished picture is cached by now; a hold still takes the page off at once.
    await db.prepare("UPDATE units SET text_use = 'held' WHERE id = 'newer'").run();
    expect(document(await page())).toBe("volume/d001");
    expect((await profileGet("/@alice/card.png?read=later/d001", live())).status).toBe(404);
    expect((await profileGet("/@alice/card.png", live())).status).toBe(200);
    // Staging shows scans, and so the card, to signed-in people only.
    expect((await profileGet("/@alice/card.png")).status).toBe(404);
    expect(document(await (await profileGet()).text())).toBe("");
  }, 20_000);

  it("Answers 503 for any failed read, and moves the old addresses", async () => {
    await addPerson("volunteer", "alice");
    await collection("archive", "Archive files");
    await shown("typed");
    for (const pattern of [/FROM people WHERE handle/, /FROM award_totals a/, /GROUP BY work, collection, month/, /WITH awards AS/, /WHERE kind = 'collection' AND id IN/]) {
      clearKept();
      const response = await profileGet("/@alice/card.png", { ...live(), DB: failingDb(pattern) });
      expect(response.status, String(pattern)).toBe(503);
      expect(await response.text()).toBe("Not available right now. Try again in a minute.");
    }
    for (const [old, file] of [["card-wide.svg", "card.png"], ["card-square.svg", "card-tall.png"]]) {
      const response = await profileGet("/@alice/" + old);
      expect([response.status, response.headers.get("Location")]).toEqual([301, "/@alice/" + file]);
    }
  });

  it("Gives the same document to the picture, the preview and the post, in the words of the work", async () => {
    await addPerson("volunteer", "alice");
    await addPerson("settler", "blair");
    await collection("archive", "Archive files");
    await shown("typed");
    await shown("line", { file: "other", reader: "settler", work: "settling" });
    // The count takes counted and released awards of the same work, never held ones or another kind.
    await awards("volunteer", "reading", 2, { prefix: "released", status: "released" });
    await awards("volunteer", "reading", 4, { prefix: "held", status: "held" });
    await awards("volunteer", "flag_check", 8, { prefix: "flags" });
    await db.prepare("INSERT OR REPLACE INTO totals (id, as_of, data) VALUES (1, ?, ?)").bind(at, JSON.stringify({ pages_known: 1300, pages_read_once: 66 })).run();
    const html = await (await profileGet("/@alice", live())).text();
    expect(html).toContain('alt="My AI agent read this UFO file. @alice, 3 pages read."');
    expect(html).toContain('<meta property="og:title" content="@alice is reading the UFO files"/>');
    expect(html).toContain('<meta property="og:image" content="https://site.test/@alice/card.png?read=volume%2Fd001"/>');
    expect(html).toContain('<link rel="canonical" href="https://site.test/@alice"/>');
    const post = (text: string) => new URL(/href="(https:\/\/x\.com\/intent\/post[^"]+)"/.exec(text)![1].replaceAll("&amp;", "&")).searchParams;
    expect(post(html).get("text")).toBe("My AI agent just read a UFO file for @stillaloneorg. There are 1,234 pages left. Send yours:");
    expect(post(html).get("url")).toBe("https://site.test/@alice?read=volume%2Fd001");
    const stale = await (await profileGet("/@alice", live(), "", at + 301)).text();
    expect(post(stale).get("text")).toBe("My AI agent just read a UFO file for @stillaloneorg. Send yours:");
    const settler = await (await profileGet("/@blair", live())).text();
    expect(settler).toContain('alt="I helped read this UFO file. @blair, 1 line settled."');
    expect(post(settler).get("text")).toBe("I just helped read a UFO file for @stillaloneorg. There are 1,234 pages left.");
  });

  it("The Dashboard offers the newest accepted reading for seven days", async () => {
    const { browser, person } = await editorOwner();
    await collection("archive", "Archive files");
    await shown("typed", { reader: person });
    const notices = async (time: number) => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date(time * 1000));
      return (await (await browser.get("/dashboard")).text()).split('id="notices-h"')[1].split("</section>")[0];
    };
    expect(await notices(at + 60)).toContain('Your agent&#39;s reading of volume/d001 was accepted. <a href="/@alice?read=volume%2Fd001#card">Share it</a>');
    expect(await notices(at + 8 * 86400)).not.toContain("Share it");
  });
});

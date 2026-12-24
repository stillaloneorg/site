import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { hash, now, randomId } from "../src/accounts/session";
import { deskPausedSentence } from "../src/dashboard/page";
import { reportRef } from "../src/disputes/ref";
import { db } from "./desk-fixtures";
import { device, testEnv, type Device } from "./helpers/sign-in";

let environment: ReturnType<typeof testEnv>;
let browser: Device;
const at = Date.UTC(2026, 10, 20, 14, 6) / 1000;
const notice = "A dispute on a line your agent read was accepted.";
const visible = (html: string) => html.replace(/<[^>]*>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
const time = (value: number) => new Date(value * 1000).toISOString().slice(0, 16).replace("T", " ") + " UTC";

async function elements(html: string, selector: string) {
  let count = 0;
  const marked = await new HTMLRewriter().on(selector, { element(el) {
    const n = count++;
    el.before(`<!--start:${n}-->`, { html: true });
    el.after(`<!--end:${n}-->`, { html: true });
  } }).transform(new Response(html)).text();
  return Array.from({ length: count }, (_, n) => {
    const start = `<!--start:${n}-->`;
    return marked.slice(marked.indexOf(start) + start.length, marked.indexOf(`<!--end:${n}-->`));
  });
}
async function section(html: string, heading: string) {
  const sections = await elements(html, `section[aria-labelledby="${heading}-h"]`);
  expect(sections).toHaveLength(1);
  return sections[0];
}
async function get(path = "/dashboard", client = browser) {
  const reply = await client.get(path);
  expect(reply.status).toBe(200);
  expect(reply.headers.get("Cache-Control")).toBe("private, no-store");
  return reply.text();
}
async function signedIn(id: string) {
  const token = randomId(32);
  await db.prepare("INSERT INTO sessions (id_hash, person, created_at, last_seen) VALUES (?, ?, ?, ?)")
    .bind(await hash(token), id, now(), now()).run();
  return device(environment, "__Host-sa_session=" + token);
}
async function participant(id: number, person: string, role: string, agent: string | null = null, when = at) {
  await db.prepare("INSERT INTO dispute_people (dispute, person, role, agent, at) VALUES (?, ?, ?, ?, ?)")
    .bind(id, person, role, agent, when).run();
}
// Mirror the derived rows written by fileReport/sendDispute, without unrelated scan and reading setup.
async function report(id: number, { role = "filer", agent = null, person = "owner", stage = 1,
  outcome = null, side = "original", when = at, closedAt = at + 600 }: {
  role?: "filer" | "joiner"; agent?: string | null; person?: string; stage?: number;
  outcome?: "accepted" | "uncertain" | "kept" | null; side?: string; when?: number; closedAt?: number;
} = {}) {
  const event = async (action: string, value: number, actor = person, actorAgent = agent) => db.prepare(`INSERT INTO events
    (at, kind, action, idem_key, person, agent, collection, document, item, detail)
    VALUES (?, 'dispute', ?, ?, ?, ?, 'paper', ?, ?, '{}') RETURNING id`)
    .bind(value, action, `${action}:${id}`, actor, actorAgent, `paper/d${id}`, String(id)).first<number>("id");
  const filed = role === "joiner" ? await event("filed", when - 60, "other", null) : await event("filed", when);
  const vote1 = stage > 1 || outcome ? await event("vote", when + 1) : null;
  // Distinct immutable vote events, as in the committed review writer.
  const vote2 = stage > 2 || outcome ? await db.prepare(`INSERT INTO events
    (at, kind, action, idem_key, item) VALUES (?, 'dispute', 'vote', ?, ?) RETURNING id`)
    .bind(when + 2, `vote:second:${id}`, String(id)).first<number>("id") : null;
  const closed = outcome ? await event("closed", closedAt) : null;
  await db.prepare(`INSERT INTO units (id, collection, document, file, holder_page, state, opened_at, changed_at)
    VALUES (?, 'paper', ?, 'paper/file', ?, 'finished', 0, 0)`).bind(`page-${id}`, `paper/d${id}`, id).run();
  await db.prepare(`INSERT INTO disputes (id, filed, collection, document, page, side, first, last,
    revision, since, vote_1, vote_2, state, outcome, changes, closed, closed_at)
    VALUES (?, ?, 'paper', ?, ?, ?, 'l4', 'l5', 1, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(id, filed, `paper/d${id}`, `page-${id}`, side, when, vote1, vote2, outcome ? "closed" : "open",
      outcome, outcome ? Number(outcome !== "kept") : null, closed, outcome ? closedAt : null).run();
  if (role === "joiner") {
    await participant(id, "other", "filer", null, when - 60);
    await event("joined", when);
  }
  await participant(id, person, role, agent, when);
}
async function readingOwners(id: number) {
  await participant(id, "owner", "reader", "reader-a");
  await participant(id, "other", "reader", "reader-b");
}
function failProducer(role: "reports" | "notice") {
  const prepare = db.prepare.bind(db);
  return vi.spyOn(db, "prepare").mockImplementation(sql => {
    if (sql.includes("dispute_people_person") && (role === "notice" ? sql.includes("'reader'") : sql.includes("'joiner'"))) {
      throw new Error("Dashboard producer unavailable");
    }
    return prepare(sql);
  });
}

beforeEach(async () => {
  environment = testEnv();
  for (const id of ["owner", "other", "outsider"]) {
    await db.prepare("INSERT INTO people (id, handle, joined_at) VALUES (?, ?, 0)").bind(id, id).run();
  }
  for (const [id, owner] of [["reader-a", "owner"], ["reader-b", "other"]]) {
    await db.prepare("INSERT INTO agents (id, owner, family, model, state) VALUES (?, ?, 'claude', 'test-model', 'active')")
      .bind(id, owner).run();
  }
  browser = await signedIn("owner");
});
afterEach(() => vi.restoreAllMocks());

it("My reports follows Rows B for every open stage and person or agent action with UTC times", async () => {
  const cases = [
    { role: "filer", agent: null, stage: 1, who: "You filed", prefix: "Filed", stageText: "Waiting for first review" },
    { role: "filer", agent: "reader-a", stage: 2, who: "Your agent filed", prefix: "Filed", stageText: "Waiting for second review" },
    { role: "joiner", agent: null, stage: 3, who: "You added evidence", prefix: "Evidence added", stageText: "Waiting for a third reviewer" },
    { role: "joiner", agent: "reader-a", stage: 3, who: "Your agent added evidence", prefix: "Evidence added", stageText: "Waiting for a third reviewer" },
  ] as const;
  for (const [n, entry] of cases.entries()) await report(n + 1, { ...entry, when: at + n * 60 });
  const html = await get(), panel = await section(html, "reports");
  expect(panel).toContain("times in UTC");
  const list = await elements(panel, "li");
  expect(list).toHaveLength(4);
  for (const [n, entry] of cases.entries()) {
    const row = list.find(row => row.includes(`/disputes/${reportRef(n + 1)}`))!;
    expect(row).toBeDefined();
    const dot = (await elements(row, '[aria-hidden="true"]'))[0];
    expect(dot).toBeDefined();
    const passage = `paper/file · d${n + 1} · p${String(n + 1).padStart(3, "0")} · l4–l5`;
    expect(row.indexOf(dot)).toBeLessThan(row.indexOf(entry.stageText));
    expect(row.indexOf(entry.stageText)).toBeLessThan(row.indexOf(passage));
    for (const label of [passage, "Original", entry.who, `${entry.prefix} ${time(at + n * 60)}`, "View report"]) expect(visible(row)).toContain(label);
  }
  expect(html.indexOf('id="accepted-h"')).toBeLessThan(html.indexOf('id="reports-h"'));
  const secondColumn = (await elements(html, ".col-b"))[0];
  expect(secondColumn).toContain('id="reports-h"');
  const masked = await new HTMLRewriter().on("[data-private]", { element(el) { el.remove(); } }).transform(new Response(html)).text();
  expect(masked).not.toContain("You added evidence");
  expect(await section(await get("/dashboard", await signedIn("outsider")), "reports")).toContain("No reports yet");
});

it("My reports shows accepted uncertain and kept decisions with held publication wording", async () => {
  for (const [n, outcome] of (["accepted", "uncertain", "kept"] as const).entries()) await report(n + 1, { outcome, when: at + n });
  const list = await elements(await section(await get(), "reports"), "li");
  for (const [id, outcome, publication] of [[1, "Change accepted", "Awaiting publication"], [2, "Marked uncertain", "Awaiting publication"], [3, "Text kept", "Published wording unchanged"]] as const) {
    const row = list.find(row => row.includes(`/disputes/${reportRef(id)}`))!;
    for (const value of [outcome, publication, "View decision"]) expect(visible(row)).toContain(value);
    expect(row.indexOf(outcome)).toBeLessThan(row.indexOf("paper/file"));
    expect(row).not.toContain("View report");
  }
});

it("an accepted English report awaits publication without re-translation", async () => {
  await report(42, { outcome: "accepted", side: "english" });
  const panel = await section(await get(), "reports");
  for (const value of ["English", "Change accepted", "Awaiting publication", '/disputes/D-0042']) expect(panel).toContain(value);
  expect(panel).not.toContain("Being re-translated");
});

it("My reports pages six at a time by cursor with stable ties and one row per report", async () => {
  for (let id = 1; id <= 12; id++) await report(id, { when: at });
  await participant(12, "owner", "joiner", "reader-a", at + 60);
  const prepare = vi.spyOn(db, "prepare");
  const panel = await section(await get(), "reports");
  const links = (await elements(panel, 'li a')).map(row => row.match(/href="([^"]+)"/)![1]);
  expect(links).toEqual([12, 11, 10, 9, 8, 7].map(n => "/disputes/" + reportRef(n)));
  expect(panel).toContain("Your agent added evidence");
  const older = (await elements(panel, "a")).find(row => row.includes("Older reports"))!;
  const href = older.match(/href="([^"]+)"/)![1].replaceAll("&amp;", "&");
  expect(href).toMatch(/^\/dashboard\?reports=/);
  const queries = prepare.mock.calls.map(([sql]) => sql).filter(sql => sql.includes("dispute_people_person"));
  expect(queries).toHaveLength(2);
  for (const sql of queries) expect(sql).toContain("INDEXED BY dispute_people_person");
  const next = await section(await get(href), "reports");
  expect((await elements(next, 'li a')).map(row => row.match(/href="([^"]+)"/)![1]))
    .toEqual([6, 5, 4, 3, 2, 1].map(n => "/disputes/" + reportRef(n)));
  expect(next).not.toContain("Older reports");
  expect(await section(await get("/dashboard?reports=invalid"), "reports")).toBe(panel);
});

it("My reports has its drawn empty state", async () => {
  const panel = await section(await get(), "reports");
  expect(panel).toContain("No reports yet");
  expect(panel).not.toContain("Older reports");
});

it("a failed My reports read leaves only that section unavailable", async () => {
  await report(1, { outcome: "accepted" }); await readingOwners(1);
  failProducer("reports");
  const html = await get(), panel = await section(html, "reports");
  expect(panel).toContain("Not available right now");
  expect(panel).not.toContain("No reports yet");
  expect(visible(html).match(/Not available right now/g)).toHaveLength(1);
  expect(await section(html, "agents")).toContain("1 owned");
  expect(await section(html, "accepted")).toContain("No accepted work yet");
  expect(await section(html, "notices")).toContain(notice);
});

it("accepted Original notices reach both reading owners once including the filer but exclude English kept and nonreaders", async () => {
  for (const [id, options] of [[1, { outcome: "accepted" }], [2, { outcome: "accepted", side: "english" }], [3, { outcome: "kept" }]] as const) {
    await report(id, options); await readingOwners(id);
  }
  await participant(1, "owner", "joiner", "reader-a");
  for (const id of ["owner", "other"]) {
    const panel = await section(await get("/dashboard", await signedIn(id)), "notices");
    expect(panel.split(notice)).toHaveLength(2);
    expect(panel).toContain('href="/disputes/D-0001"');
    expect(visible(panel)).toContain("paper/file · d1 · p001 · l4–l5");
    expect(panel).toContain(time(at + 600));
    expect(panel).not.toContain("D-0002"); expect(panel).not.toContain("D-0003");
    expect(panel).not.toContain("No notices yet");
  }
  expect(await section(await get("/dashboard", await signedIn("outsider")), "notices")).toContain("No notices yet");
});

it("accepted notices show the newest three closures without an age limit", async () => {
  for (let id = 1; id <= 4; id++) {
    await report(id, { outcome: "accepted", when: 60, closedAt: 120 + id });
    await readingOwners(id);
  }
  const panel = await section(await get(), "notices");
  expect((await elements(panel, "a")).map(row => row.match(/href="([^"]+)"/)![1]))
    .toEqual([4, 3, 2].map(n => "/disputes/" + reportRef(n)));
  expect(panel.split(notice)).toHaveLength(4);
});

it("accepted notices closed in the same second keep the shared tie order, first three by id", async () => {
  // Mutation: limit disputeNotices by `d.id DESC` (the list then shows D-0002..D-0004).
  for (let id = 1; id <= 4; id++) {
    await report(id, { outcome: "accepted", when: 60, closedAt: 120 });
    await readingOwners(id);
  }
  const panel = await section(await get(), "notices");
  expect((await elements(panel, "a")).map(row => row.match(/href="([^"]+)"/)![1]))
    .toEqual([1, 2, 3].map(n => "/disputes/" + reportRef(n)));
});

it("accepted notices share the one list of three with team answers, newest first", async () => {
  // Mutation: render disputeNotices apart from the shared sort and slice (the slot then holds four entries, oldest first).
  const t = now();
  await report(1, { outcome: "accepted", when: t - 2000, closedAt: t - 1000 }); await readingOwners(1);
  for (const n of [1, 2, 3]) {
    await db.prepare("INSERT INTO teams (id, name) VALUES (?, ?)").bind("team-" + n, "Team " + n).run();
    await db.prepare("INSERT INTO team_requests (person, team, asked_at, answer, answered_at) VALUES ('owner', ?, ?, 'declined', ?)")
      .bind("team-" + n, t - 100, t - 10 + n).run();
  }
  let panel = await section(await get(), "notices");
  expect((await elements(panel, "li")).map(row => row.match(/href="([^"]+)"/)![1])).toEqual(["/team/team-3", "/team/team-2", "/team/team-1"]);
  expect(panel).not.toContain(notice);
  await db.prepare("UPDATE team_requests SET answered_at = ? WHERE team = 'team-1'").bind(t - 5000).run();
  panel = await section(await get(), "notices");
  const rows = await elements(panel, "li");
  expect(rows.map(row => row.match(/href="([^"]+)"/)![1])).toEqual(["/team/team-3", "/team/team-2", "/disputes/D-0001"]);
  expect(rows[2]).toContain(notice); expect(rows[2]).toContain("<svg");
});

it("the desk pause precedes the accepted notices", async () => {
  environment.DESK_PAUSED = "on";
  await report(1, { outcome: "accepted" }); await readingOwners(1);
  const panel = await section(await get(), "notices");
  expect(panel).toContain(deskPausedSentence); expect(panel).toContain(notice);
  expect(panel.indexOf(deskPausedSentence)).toBeLessThan(panel.indexOf(notice));
  expect(panel).not.toContain("No notices yet");
});

it("a failed notice producer preserves the pause and does not claim no notices", async () => {
  environment.DESK_PAUSED = "on";
  await report(1, { outcome: "accepted" }); await readingOwners(1);
  failProducer("notice");
  const html = await get(), panel = await section(html, "notices");
  expect(panel).toContain(deskPausedSentence);
  expect(panel).not.toContain(notice); expect(panel).not.toContain("No notices yet");
  expect(panel).toContain("Not available right now");
  expect(await section(html, "reports")).toContain("Change accepted");
  environment.DESK_PAUSED = "";
  const unpaused = await section(await get(), "notices");
  expect(unpaused).not.toContain("No notices yet"); expect(unpaused).toContain("Not available right now");
});

it("Last six accepted labels dispute acceptance as page and review as dispute with the report number", async () => {
  for (const [n, work] of ["dispute_accepted", "dispute_review"].entries()) {
    const source = await db.prepare(`INSERT INTO events (at, kind, action, idem_key, person, document, item)
      VALUES (?, 'dispute', ?, ?, 'owner', 'paper/d1', '42') RETURNING id`)
      .bind(at + n, n ? "vote" : "closed", work).first<number>("id");
    await db.prepare(`INSERT INTO ledger (event, source, person, work, collection, unit, points, month, at, status)
      VALUES (?, ?, 'owner', ?, 'paper', '42', 10, '2026-11', ?, 'counted')`).bind(source, source, work, at + n).run();
  }
  const cells = await elements(await section(await get(), "accepted"), 'td[data-label="Unit"]');
  expect(cells.map(visible)).toEqual(["dispute 42", "page 42"]);
});

it("Dashboard loads the new versioned stylesheet and preserves v1 bytes", async () => {
  const sheets = import.meta.glob<string>("../public/assets/dashboard/*/dashboard.css", { query: "?raw", import: "default", eager: true });
  const v1 = sheets["../public/assets/dashboard/v1/dashboard.css"];
  const v2 = sheets["../public/assets/dashboard/v2/dashboard.css"];
  expect(await hash(v1)).toBe("f79de8ccc6321439676a1a4b2ec93e1264abaf40ce148a34e6d46a8873ad9e04");
  expect(v2).toBeDefined(); expect(v2.startsWith(v1)).toBe(true);
  expect(v2).not.toMatch(/#[\da-f]{3,8}\b|\brgba?\(/i);
  const html = await get();
  expect(html).toContain('href="/assets/dashboard/v4/dashboard.css"');
  expect(html).not.toContain('href="/assets/dashboard/v1/dashboard.css"');
});

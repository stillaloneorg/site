/// <reference types="vite/client" />

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { app } from "../src/index";
import { clearHomeKept } from "../src/home/page";
import { syncContests } from "../src/contests/sync";
import type { Batch, Entry, Official, Round } from "../src/contests/validate";
import { db, fileRow, rows } from "./desk-fixtures";
import { close, frozenContest, projectId, record, roundPath } from "./contests-fixtures";
import { origin, signedInPerson, testEnv } from "./helpers/sign-in";

// All identities and records in this file are invented. Public records come from the mirror fixtures.
const title = "Invented radio contest";
const commit = "e".repeat(40);
const url = `/contests/${projectId}`;
const chartUrl = `${url}/chart/round-001.svg`;
let clock: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  clock = vi.spyOn(Date, "now").mockReturnValue((close - 120) * 1000);
  clearHomeKept();
});
afterEach(() => { vi.restoreAllMocks(); clearHomeKept(); });
function at(seconds: number) { clock.mockReturnValue(seconds * 1000); }

function round(phase = "open"): Round { return record(`rounds/${phase}.json`); }
function entry(pr = 1): Entry { return { ...record(`entries/${Math.min(pr, 3)}.json`), pr }; }
async function project(state = "open", kind = "contest", id = projectId, fingerprint = round().kit_sha256) {
  const data = { id, kind, state, title: id === projectId ? title : "Invented second contest", language: "en",
    translation: false, unit: "program", holder: "Invented source", gate: { criteria: [], thresholds: {} },
    test_set: { size: 0, sha256: null }, ...(kind === "contest" ? { kit: { sha256: fingerprint } } : {}) };
  await db.prepare(`INSERT INTO projects (id, kind, state, data, "commit", changed_at) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET kind=excluded.kind, state=excluded.state, data=excluded.data`)
    .bind(id, kind, state, JSON.stringify(data), round().registry_commit, close - 1000).run();
}
async function saveRound(value: Round, refused: string | null = null, publication = commit) {
  await db.prepare(`INSERT INTO contest_rounds (project, round, phase, close, kit_sha256, data, "commit", imported_at, refused)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(project, round) DO UPDATE SET phase=excluded.phase,
    close=excluded.close, kit_sha256=excluded.kit_sha256, data=excluded.data, "commit"=excluded."commit", refused=excluded.refused`)
    .bind(value.project, value.round, value.phase, value.close === null ? null : Date.parse(value.close) / 1000,
      value.kit_sha256, JSON.stringify(value), publication, close - 900, refused).run();
}
async function saveKit(value = record("kits/radio-m072/kit.json"), pinned = round()) {
  await db.prepare(`INSERT INTO contest_kits (project, kit_commit, data) VALUES (?, ?, ?)
    ON CONFLICT(project, kit_commit) DO UPDATE SET data=excluded.data`)
    .bind(pinned.project, pinned.kit_commit, JSON.stringify(value)).run();
}
async function saveEntry(value: Entry) {
  await db.prepare(`INSERT INTO contest_entries (project, pr, data, "commit") VALUES (?, ?, ?, ?)
    ON CONFLICT(project, pr) DO UPDATE SET data=excluded.data`)
    .bind(projectId, value.pr, JSON.stringify(value), commit).run();
}
async function observe(pr = 1, options: { head?: string; when?: number; author?: number; login?: string;
  eligible?: boolean; state?: string; closed?: number | null } = {}) {
  const author = options.author ?? 80000 + pr;
  await db.prepare(`INSERT INTO contest_authors (author_id, login, seen_at) VALUES (?, ?, ?)
    ON CONFLICT(author_id) DO UPDATE SET login=excluded.login, seen_at=excluded.seen_at`)
    .bind(author, options.login ?? `invented-author-${pr}`, close - 100).run();
  await db.prepare(`INSERT INTO contest_prs (pr, project, author_id) VALUES (?, ?, ?)
    ON CONFLICT(pr) DO UPDATE SET project=coalesce(excluded.project, contest_prs.project), author_id=excluded.author_id`)
    .bind(pr, options.eligible === false ? null : projectId, author).run();
  await db.prepare(`INSERT INTO contest_heads (pr, head, base, state, closed_at, project, kit, author_id, observed_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(pr, options.head ?? entry(pr).revisions[0].revision, "a".repeat(40), options.state ?? "open",
      options.closed ?? null, options.eligible === false ? null : projectId,
      options.eligible === false ? null : round().kit, author, options.when ?? close - 600 + pr).run();
}
async function seed(phase: string | null = "open", state = "open") {
  await project(state);
  await db.prepare(`INSERT INTO contest_cursor (id, "commit", observed_at, pulls_seen_at, pulls_started_at)
    VALUES (1, ?, ?, ?, ?)`).bind(commit, close - 60, close - 60, close - 61).run();
  if (phase === null) return;
  const value = round(phase);
  await saveKit();
  for (const received of value.received) {
    await saveEntry(entry(received.pr));
    await observe(received.pr, { head: received.revision, when: received.received_at, author: received.author_id });
  }
  await saveRound(value);
  if (["scored", "corrected", "preparing", "scoring", "paused", "empty"].includes(phase)) at(close + 120);
}
async function saveBatch(edit: Partial<Batch> = {}) {
  const value: Batch = { ...record("checking/batch-001.json"), ...edit };
  await db.prepare(`INSERT INTO contest_batches (project, batch, data, "commit") VALUES (?, 1, ?, ?)
    ON CONFLICT(project, batch) DO UPDATE SET data=excluded.data`).bind(projectId, JSON.stringify(value), commit).run();
}
async function request(path = url, env = testEnv(), cookie?: string) {
  return app.request(new URL(path, origin).href, { headers: cookie ? { Cookie: cookie } : {} }, env);
}
async function page(path = url, env = testEnv(), cookie?: string) {
  const response = await request(path, env, cookie);
  expect(response.status, path).toBe(200);
  return response.text();
}
function text(html: string) {
  return html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<[^>]+>/g, " ").replace(/&#39;|&#x27;|&apos;/gi, "'")
    .replace(/&amp;/g, "&").replace(/&nbsp;|&#160;/g, " ").replace(/&#8722;|&minus;/g, "−")
    .replace(/&#183;|&middot;/g, "·").replace(/\s+/g, " ").replace(/\s+([.,;:!?])/g, "$1").trim();
}
// The cards' decorative pictures hold drawn words; readers skip them.
const spoken = (html: string) => text(html.replace(/<svg\b(?=[^>]*\baria-hidden="true")[^>]*>[\s\S]*?<\/svg>/gi, ""));
async function pieces(html: string, selector: string) {
  const found: { tag: string; attrs: Record<string, string> }[] = [];
  const marked = await new HTMLRewriter().on(selector, { element(el) {
    const i = found.length;
    found.push({ tag: el.tagName, attrs: Object.fromEntries(el.attributes) });
    el.before(`<!--c:${i}-->`, { html: true }); el.after(`<!--/c:${i}-->`, { html: true });
  } }).transform(new Response(html)).text();
  return found.map((item, i) => {
    const start = `<!--c:${i}-->`;
    const html = marked.slice(marked.indexOf(start) + start.length, marked.indexOf(`<!--/c:${i}-->`))
      .replace(/<!--\/?c:\d+-->/g, "");
    return { ...item, html, text: text(html) };
  });
}
async function section(html: string, heading: string) {
  const found = (await pieces(html, "section")).filter(s =>
    [...s.html.matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2>/g)].some(m => text(m[1]) === heading));
  expect(found, heading).toHaveLength(1);
  return found[0];
}
async function strip(html: string) {
  const found = (await pieces(html, "section")).filter(s => s.text.includes("Entries received"))
    .sort((a, b) => a.html.length - b.html.length);
  expect(found.length, "round strip").toBeGreaterThan(0);
  return found[0];
}
async function row(html: string, pr = 1) {
  const entries = await section(html, "Entries");
  const found = (await pieces(entries.html, "details")).filter(s =>
    new RegExp(`#${pr}(?!\\d)`).test(text(s.html.match(/<summary\b[^>]*>([\s\S]*?)<\/summary>/)?.[1] ?? "")));
  expect(found, `entry #${pr}`).toHaveLength(1);
  return found[0];
}
async function link(html: string, words: string) {
  const found = (await pieces(html, "a")).filter(a => a.text === words);
  expect(found.length, words).toBeGreaterThan(0);
  expect(found[0].attrs.href, words).toBeTruthy();
  return found[0].attrs.href;
}
async function noEntryAction(html: string) {
  const actions = (await pieces(html, "a, button")).filter(a => a.text === "Enter on GitHub");
  for (const action of actions) {
    expect(action.attrs.href).toBeUndefined();
    expect(Object.hasOwn(action.attrs, "disabled") || action.attrs["aria-disabled"] === "true").toBe(true);
  }
}
function figure(html: string, label: string, expected: string | number) {
  expect(text(html)).toMatch(new RegExp(`${label} ${String(expected)}(?= |$)`));
}
function failedDb(pattern: RegExp) {
  let failures = 0;
  const wrapped = new Proxy(db, { get(target, key: keyof D1Database) {
    if (key === "prepare") return (sql: string) => {
      if (pattern.test(sql)) { failures++; throw new Error("Invented read failure"); }
      return target.prepare(sql);
    };
    const value = target[key]; return typeof value === "function" ? value.bind(target) : value;
  } });
  return { db: wrapped, count: () => failures };
}
async function history(env = testEnv(), github: number | null = 80001) {
  const user = await signedInPerson(env, { handle: "invented_viewer", email: "invented-viewer@example.invalid" });
  await db.prepare("UPDATE people SET github_id = ? WHERE id = ?").bind(github, user.person).run();
  return { ...user, env };
}
function champion(value: Round, pr: number) {
  const result = value.results.find(r => r.pr === pr)!;
  return { kind: "champion" as const, pr, revision: result.revision, entry_sha256: result.official.entry_sha256!, round: value.round };
}
function failedOfficial(value: Official, status: "invalid" | "timeout" | "limit" = "invalid", reason = "not_json"): Official {
  return { ...value, status, reason, units: null, plants: null, recovered: null, candidates: null,
    set_aside: null, score: null, bins: null, bootstrap: null };
}
async function scored(edit: (value: Round) => void = () => {}) {
  await seed("scored"); const value = round("scored"); edit(value); await saveRound(value); return value;
}
async function only(prs: number[], value = round("scored")) {
  value.received = value.received.filter(r => prs.includes(r.pr));
  value.results = value.results.filter(r => prs.includes(r.pr));
  value.admitted_count = value.received.length;
  value.standings!.ranked = value.standings!.ranked.filter(r => prs.includes(r.pr));
  await saveRound(value); return value;
}

async function standings(html: string) { return section(html, "Standings"); }
async function boardRows(html: string) {
  const block = await standings(html), tables = await pieces(block.html, "table");
  const table = tables.find(t => /<caption\b/.test(t.html) && text(t.html.match(/<caption\b[^>]*>([\s\S]*?)<\/caption>/)![1]).includes("Current round"));
  expect(table, "captioned current-round standings").toBeDefined();
  return pieces(table!.html, "tbody:first-of-type tr");
}
async function fourth(value: Round, score: number, place: number) {
  const file = entry(4); file.revisions[0].revision = "4".repeat(40); await saveEntry(file);
  const received = { ...value.received[2], pr: 4, revision: file.revisions[0].revision, author_id: 80004, received_at: close - 100 };
  value.received.push(received); value.admitted_count++;
  value.results.push({ pr: 4, revision: received.revision,
    official: { ...structuredClone(value.results[2].official), entry_sha256: file.revisions[0].entry_sha256, score } });
  value.standings!.ranked.push({ pr: 4, revision: received.revision, score, place });
  await observe(4, { head: received.revision, when: received.received_at });
}

async function manyEntries(count = 12, author = 80001) {
  for (let pr = 1; pr <= count; pr++) {
    const value = entry(pr); value.revisions[0].revision = pr.toString(16).padStart(40, "0");
    await saveEntry(value); await observe(pr, { head: value.revisions[0].revision, author, login: "invented-history", when: close - 600 + pr });
  }
}
async function historyRows(html: string, heading = "Your entries") {
  return pieces((await section(html, heading)).html, "tbody tr");
}

async function privatePage(name: string, forbidden: string[]) {
  const setup = await frozenContest("scored");
  at(close + 180);
  // Keep a healthy scored download and a separate current round whose refused copy must show state I.
  const current = { ...round(), round: 2, close: new Date((close + 7 * 86400) * 1000).toISOString(), kit_commit: setup.kitCommit };
  await saveRound(current);
  const privateRecord = { ...record(`private/${name}.json`), round: 2, kit_commit: setup.kitCommit, close: current.close };
  await setup.gh.commit({ [roundPath.replace("001", "002")]: JSON.stringify(privateRecord) });
  await expect(syncContests(setup.env, close + 180, setup.gh.fetch, () => (close + 180) * 1000)).rejects.toThrow(/^contest_invalid$/);
  const html = await page(), image = await request(chartUrl);
  expect(image.status).toBe(200); expect(image.headers.get("Content-Type")).toContain("image/svg+xml");
  const svg = await image.text(); expect(svg).toContain("<svg");
  for (const value of [...forbidden, "u01", "917364", "fixture-one"]) {
    expect(html, name + " HTML").not.toContain(value); expect(svg, name + " SVG").not.toContain(value);
  }
  expect((await strip(html)).text).toContain("Round information is unavailable."); await noEntryAction(html);
  const kept = await db.prepare("SELECT data, refused FROM contest_rounds WHERE project = ? AND round = 2")
    .bind(projectId).first<{ data: string; refused: string }>();
  expect(kept!.refused).toBe("contest_invalid"); expect(JSON.parse(kept!.data)).toEqual(current);
}

async function docsItem(html: string) {
  const found = (await pieces(html, "li")).filter(s => s.text.startsWith("Detector contests"));
  expect(found).toHaveLength(1); return found[0];
}
async function science(html: string, path: "/" | "/take-part") {
  const found = await pieces(html, path === "/" ? "#shelfSci" : "#science"); expect(found).toHaveLength(1); return found[0];
}

async function practice(status: NonNullable<Entry["revisions"][number]["practice"]>["status"], score: number | null = null, reason: string | null = null) {
  await seed(); const value = entry(); value.revisions[0].practice = { status, score, reason };
  await saveEntry(value); await observe(); return row(await page());
}
async function refusedReview(reason: Entry["revisions"][number]["review"]["reason"], phrase: string) {
  await seed(); const value = entry(); value.revisions[0].review = { ...value.revisions[0].review, verdict: "refused", reason };
  value.revisions[0].practice = { status: "waiting", score: null, reason: "not_approved" };
  await saveEntry(value); await observe(); const result = await row(await page());
  for (const words of ["Review refused", "Reason", phrase, "Update the file in your pull request to request another review."]) expect(result.text).toContain(words);
  expect(result.text).not.toContain("Waiting for the operator"); expect(result.text).not.toContain("Practice score");
}
async function frozenOutcome(outcome: Round["received"][number]["outcome"], words: string[]) {
  await seed("empty"); await saveEntry(entry()); await observe();
  const value = round("empty"); value.received = [{ ...round("scored").received[0], outcome }]; await saveRound(value);
  const result = await row(await page()); for (const word of words) expect(result.text).toContain(word);
}

describe("3.4 Contest strip", () => {
  // mutation: render the kit and entry action without a pinned round file.
  it("A an approved contest without a round has no action or kit section", async () => {
    await seed(null, "approved"); const html = await page(), state = await strip(html);
    for (const words of ["Not open yet", "Opening date pending.", "This contest is waiting to open."]) expect(state.text).toContain(words);
    figure(state.html, "Entries received", 0);
    const headings = (await pieces(html, "h2")).map(h => h.text);
    for (const absent of ["Entries", "Standings", "Kit and rules"]) expect(headings).not.toContain(absent);
    expect((await section(html, "Past rounds")).text).toContain("No official rounds yet.");
    expect((await section(html, "Past rounds")).text).toContain("No public champion yet.");
    expect(state.text).not.toContain("Read the rules"); expect(text(html)).not.toContain("Enter on GitHub"); await noEntryAction(html);
  });
  // mutation: require approved state instead of also handling an open project with no round.
  it("A an open contest with no round still waits to open", async () => {
    await seed(null); const html = await page();
    expect((await strip(html)).text).toContain("This contest is waiting to open."); await noEntryAction(html);
  });
  // mutation: render an announced round as dated open intake.
  it("A2 announced round one offers practice and both entry actions without a close", async () => {
    await seed("announced"); await observe(1); await observe(2);
    const html = await page(), state = await strip(html);
    for (const words of ["Practice open", "Round 1", "Coming in a few days",
      "Entries made now get a practice score and can enter round 1 when it opens.", "Enter on GitHub", "You need a GitHub account to enter.", "Entries received", "Updated"]) expect(state.text).toContain(words);
    figure(state.html, "Entries received", 2);
    expect(text(html)).not.toMatch(/\bCloses\b|\bClosed \w+day|Opening date pending/);
    expect((await pieces(html, "time")).some(t => t.attrs.datetime === round("open").close)).toBe(false);
    expect(await link((await section(html, "How to enter")).html, "Enter on GitHub")).toContain("https://github.com/");
    expect((await section(html, "Kit and rules")).text).toContain("Practice data");
  });
  // mutation: infer an open phase after an announced round has aged thirty days.
  it("A2 remains announced at any request time and the page writes no opened event", async () => {
    await seed("announced"); const before = await rows("SELECT * FROM events");
    for (const days of [30, 3650]) {
      at(close + days * 86400); const state = await strip(await page());
      expect(state.text).toContain("Practice open"); expect(state.text).toContain("Coming in a few days");
      expect(state.text).not.toMatch(/\bCloses\b|\bClosed\b/);
    }
    expect(await rows("SELECT * FROM events")).toEqual(before);
    expect(await db.prepare("SELECT phase, close FROM contest_rounds").first()).toEqual({ phase: "announced", close: null });
  });
  // mutation: omit the open phase's entry action or put a comma after the close's weekday.
  it("B open intake with no entries shows a real zero and the UTC close", async () => {
    await seed(); const html = await page(), state = await strip(html);
    expect(state.text).toContain("Open for entries"); expect(state.text).toContain("Closes Sunday 6 December 2026, 23:59 UTC");
    expect(state.text).toContain("The official test set is made after entries close.");
    figure(state.html, "Entries received", 0); expect((await section(html, "Entries")).text).toContain("No entries yet.");
    await link(state.html, "Enter on GitHub");
  });
  // mutation: count entry records instead of observations before freezing.
  it("C one observed pull request is one received entry without a reviewed file", async () => {
    await seed(); await observe(1); const state = await strip(await page());
    expect(state.text).toContain("Open for entries"); figure(state.html, "Entries received", 1);
  });
  // mutation: count every observation rather than distinct eligible pull requests before close.
  it("D receipt counts exclude duplicate heads ineligible files and receipts at or after close", async () => {
    await seed(); await observe(1); await observe(1, { head: "f".repeat(40), when: close - 300 });
    await observe(2); await observe(3, { eligible: false }); await observe(4, { when: close }); await observe(5, { when: close + 1 });
    const state = await strip(await page()); expect(state.text).toContain("Open for entries"); figure(state.html, "Entries received", 2);
  });
  // mutation: apply the dated close cutoff to an announced round with close null.
  it("A2 receives every eligible pull request so far without a time window", async () => {
    await seed("announced"); await observe(1, { when: close - 90 * 86400 });
    await observe(2, { when: close + 60 * 86400 }); await observe(3, { eligible: false }); at(close + 61 * 86400);
    figure((await strip(await page())).html, "Entries received", 2);
  });
  // mutation: leave an open file accepting entries after its close or put a comma after the weekday.
  it("E an open file closes from the request clock while the operator is away", async () => {
    await seed(); at(close + 1); const html = await page(), state = await strip(html);
    expect(state.text).toContain("Closed to entries"); expect(state.text).toContain("Preparing the round");
    expect(state.text).toContain("Closed Sunday 6 December 2026, 23:59 UTC"); await link(state.html, "View round record"); await noEntryAction(html);
  });
  // mutation: keep intake open exactly at the published closing instant.
  it("E closes at the exact close rather than one second later", async () => {
    await seed(); at(close); const html = await page(); expect((await strip(html)).text).toContain("Closed to entries"); await noEntryAction(html);
  });
  // mutation: label preparing as scoring in progress.
  it("E preparing shows its own phase and frozen received and admitted counts", async () => {
    await seed("preparing"); await observe(4, { when: close + 1 }); const state = await strip(await page());
    expect(state.text).toContain("Preparing the round"); figure(state.html, "Entries received", 3); figure(state.html, "Entries admitted", 3);
  });
  // mutation: render scoring as preparing.
  it("E scoring shows Scoring in progress and the record link", async () => {
    await seed("scoring"); const state = await strip(await page());
    expect(state.text).toContain("Scoring in progress"); expect(state.text).toContain("Closed to entries"); await link(state.html, "View round record");
  });
  // mutation: give a registry pause the scoring-pause label.
  it("F a paused registry project stops intake and keeps the close and rules", async () => {
    await seed("open", "paused"); const html = await page(), state = await strip(html);
    expect(state.text).toContain("Intake paused"); expect(state.text).toContain("Waiting for the operator.");
    expect(state.text).toContain("23:59 UTC"); expect(await link(state.html, "Read the rules")).toMatch(/^#/); await noEntryAction(html);
  });
  // mutation: show Intake paused for the paused round phase.
  it("F a paused scoring phase keeps its frozen round and rules", async () => {
    await seed("paused"); const html = await page(), state = await strip(html);
    expect(state.text).toContain("Scoring paused"); expect(state.text).toContain("Waiting for the operator.");
    expect(state.text).toContain("23:59 UTC"); await link(state.html, "Read the rules"); await noEntryAction(html);
  });
  // mutation: use the no-qualified-entries sentence for a round with no receipts.
  it("G an empty round with no receipts says Closed with no entries", async () => {
    await seed("empty"); const state = await strip(await page());
    expect(state.text).toContain("Closed with no entries"); await link(state.html, "View past rounds"); figure(state.html, "Entries admitted", 0);
  });
  // mutation: use the no-receipts label when all received entries were refused.
  it("G an empty round with receipts says none qualified", async () => {
    await seed("empty"); const value = round("empty");
    value.received = [{ ...round("scored").received[0], outcome: "refused" }]; await saveRound(value);
    const state = await strip(await page()); expect(state.text).toContain("No entries qualified for this round.");
    figure(state.html, "Entries received", 1); figure(state.html, "Entries admitted", 0);
  });
  // mutation: omit the compact winner identity from the scored strip.
  it("H scored shows the compact new champion and See standings", async () => {
    await seed("scored"); const state = await strip(await page());
    expect(state.text).toContain("Round scored"); expect(state.text).toContain("New champion · @invented-author-1 · #1"); await link(state.html, "See standings");
  });
  // mutation: announce a new champion when the published champion is retained.
  it("H scored shows the compact retained champion identity", async () => {
    await scored(value => {
      value.incumbent = champion(value, 1);
      value.incumbent_result = structuredClone(value.results[0].official);
      value.kit_result = round("scored").incumbent_result;
      value.results[0].official.bootstrap = { conclusion: "retains", interval: [-1, 1] };
    });
    expect((await strip(await page())).text).toContain("Champion retained · @invented-author-1 · #1");
  });
  // mutation: keep an entry action enabled after the current record is refused.
  it("I a refused current round shows a gap and links the last scored round", async () => {
    await seed("scored"); const value = { ...round(), round: 2 }; await saveRound(value, "contest_invalid");
    const html = await page(), state = await strip(html); expect(state.text).toContain("Round information is unavailable.");
    expect(state.text).toContain("Last scored round:");
    expect((await pieces(state.html, "a")).some(a => a.text.startsWith("Round 1") && a.attrs.href?.includes("round=1"))).toBe(true);
    await noEntryAction(html);
  });
  // mutation: turn a failed round query into an empty healthy round.
  it("I a failed round read leaves checking usable and never reports zero", async () => {
    await seed(); await saveBatch(); const fail = failedDb(/\bFROM\s+contest_rounds\b/i);
    const html = await page(url, { ...testEnv(), DB: fail.db }); expect(fail.count()).toBeGreaterThan(0);
    expect(text(html)).toContain("Round information is unavailable."); await noEntryAction(html);
    figure((await strip(html)).html, "Entries received", "—");
    expect((await section(html, "Candidates for checking")).text).toContain("Waiting for the checking queue.");
  });
  // mutation: render a private-proof kit as if it had the public kit fields.
  it("I a kit missing public fields cannot enable entry", async () => {
    await seed(); await saveKit({ kit: round().kit }); const html = await page();
    expect(text(html)).toContain("Kit information is unavailable."); await noEntryAction(html);
  });
  // mutation: let a failed kit query erase independent receipt or delivery figures.
  it("I a failed kit read disables entry but preserves healthy counts and hand-off", async () => {
    await seed(); await observe(); await saveBatch(); const fail = failedDb(/\b(?:FROM|JOIN)\s+contest_kits\b/i);
    const html = await page(url, { ...testEnv(), DB: fail.db }); expect(fail.count()).toBeGreaterThan(0);
    expect(text(html)).toContain("Kit information is unavailable."); await noEntryAction(html);
    figure((await strip(html)).html, "Entries received", 1);
    expect((await section(html, "Candidates for checking")).text).toContain("Waiting for the checking queue.");
  });
  // mutation: skip checking the pinned kit fingerprint against the registry.
  it("I a published kit mismatch disables entry", async () => {
    await seed(); await project("open", "contest", projectId, "9".repeat(64)); const html = await page();
    expect(text(html)).toContain("The published kit does not match the approved kit."); await noEntryAction(html);
  });
  // mutation: coerce a failed receipt count to numeric zero.
  it("I a failed observation read shows a dash only for the failed figure", async () => {
    await seed(); await saveBatch(); const fail = failedDb(/\b(?:FROM|JOIN)\s+contest_heads\b/i);
    const html = await page(url, { ...testEnv(), DB: fail.db }); expect(fail.count()).toBeGreaterThan(0);
    const state = await strip(html); figure(state.html, "Entries received", "—"); expect(state.text).not.toMatch(/Entries received 0\b/);
    expect((await section(html, "Kit and rules")).text).toContain("Practice data");
    expect((await section(html, "Candidates for checking")).text).toContain("Waiting for the checking queue.");
  });
  // mutation: label the request time Updated instead of the mirror observation or include its weekday.
  it("Updated names the mirror observation even when a later request reads the page", async () => {
    await seed("scored"); at(close + 2 * 86400);
    const state = await strip(await page()); expect(state.text).toContain("Updated 6 December 2026, 23:58 UTC");
  });
  // mutation: serve a draft contest using its private registry title.
  it("J a draft contest returns the shared 404 without its title", async () => {
    await project("draft"); const response = await request(); expect(response.status).toBe(404);
    const html = await response.text(); expect(text(html)).toContain("Page not found"); expect(html).not.toContain(title);
  });
  // mutation: allow collection projects through the contest route guard.
  it("J another registry kind returns the shared 404", async () => {
    await project("open", "collection"); const response = await request(); expect(response.status).toBe(404);
    expect(text(await response.text())).toContain("Page not found");
  });
  // mutation: render an empty contest for an unknown project id.
  it("J an unknown id has the same missing-page body as the shared 404", async () => {
    const response = await request(); expect(response.status).toBe(404);
    const html = await response.text(), missing = await (await request("/invented-missing-page")).text();
    expect(text(html.match(/<main\b[^>]*>[\s\S]*?<\/main>/)![0])).toBe(text(missing.match(/<main\b[^>]*>[\s\S]*?<\/main>/)![0]));
  });
  // mutation: accept uppercase or underscore project ids on the contest route.
  it("J malformed project ids use the shared 404", async () => {
    for (const id of ["BAD", "bad_id"]) {
      await project("open", "contest", id); const response = await request(`/contests/${id}`);
      expect(response.status).toBe(404); expect(text(await response.text())).toContain("Page not found");
    }
  });
});

describe("3.5 Entry rows", () => {
  // mutation: treat an approved revision without practice as an operator wait or a score.
  it("An approved review with null practice is Practice queued without a score", async () => {
    await seed(); const value = entry(); value.revisions[0].practice = null;
    await saveEntry(value); await observe(); const result = await row(await page());
    expect(result.text).toContain("Practice queued"); expect(result.text).not.toContain("Practice score");
  });
  // mutation: let null practice hide a refused review.
  it("A refused review with null practice remains Review refused", async () => {
    await seed(); const value = entry(); value.revisions[0].practice = null;
    value.revisions[0].review = { ...value.revisions[0].review, verdict: "refused", reason: "network" };
    await saveEntry(value); await observe(); const result = await row(await page());
    expect(result.text).toContain("Review refused"); expect(result.text).not.toContain("Practice queued");
    expect(result.text).not.toContain("Practice score");
  });
  // mutation: map the embedded_data review code to another reason phrase.
  it("A refused review explains embedded data", async () => {
    await refusedReview("embedded_data", "Embedded data");
  });
  // mutation: map the obfuscation review code to another reason phrase.
  it("A refused review explains hidden or disguised code", async () => {
    await refusedReview("obfuscation", "Hidden or disguised code");
  });
  // mutation: map the network review code to another reason phrase.
  it("A refused review explains network access", async () => {
    await refusedReview("network", "Network access");
  });
  // mutation: map the file_access review code to another reason phrase.
  it("A refused review explains file access outside the allowed folders", async () => {
    await refusedReview("file_access", "File access outside the allowed folders");
  });
  // mutation: map the processes review code to another reason phrase.
  it("A refused review explains extra processes", async () => {
    await refusedReview("processes", "Extra processes");
  });
  // mutation: map the resources review code to another reason phrase.
  it("A refused review explains resource use", async () => {
    await refusedReview("resources", "Resource use");
  });
  // mutation: map the interface review code to another reason phrase.
  it("A refused review explains program interface", async () => {
    await refusedReview("interface", "Program interface");
  });
  // mutation: omit the safe changed_after_review operator phrase or ask the entrant to resubmit.
  it("An operator wait for changed_after_review needs no replacement file", async () => {
    const result = await practice("waiting", null, "changed_after_review");
    expect(result.text).toContain("Waiting for the operator"); expect(result.text).toContain("You do not need to send the file again.");
    expect(result.text).toContain("The file changed after review.");
  });
  // mutation: omit the safe not_approved operator phrase or ask the entrant to resubmit.
  it("An operator wait for not_approved needs no replacement file", async () => {
    const result = await practice("waiting", null, "not_approved");
    expect(result.text).toContain("Waiting for the operator"); expect(result.text).toContain("You do not need to send the file again.");
    expect(result.text).toContain("Approval could not be verified.");
  });
  // mutation: omit the safe not_frozen operator phrase or ask the entrant to resubmit.
  it("An operator wait for not_frozen needs no replacement file", async () => {
    const result = await practice("waiting", null, "not_frozen");
    expect(result.text).toContain("Waiting for the operator"); expect(result.text).toContain("You do not need to send the file again.");
    expect(result.text).toContain("The frozen inputs could not be verified.");
  });
  // mutation: omit the safe limit_unavailable operator phrase or ask the entrant to resubmit.
  it("An operator wait for limit_unavailable needs no replacement file", async () => {
    const result = await practice("waiting", null, "limit_unavailable");
    expect(result.text).toContain("Waiting for the operator"); expect(result.text).toContain("You do not need to send the file again.");
    expect(result.text).toContain("The runner is unavailable.");
  });
  // mutation: omit the safe private_mounted operator phrase or ask the entrant to resubmit.
  it("An operator wait for private_mounted needs no replacement file", async () => {
    const result = await practice("waiting", null, "private_mounted");
    expect(result.text).toContain("Waiting for the operator"); expect(result.text).toContain("You do not need to send the file again.");
    expect(result.text).toContain("The runner is unavailable.");
  });
  // mutation: treat a runner refusal as a volunteer review refusal.
  it("A runner refusal waits for the operator rather than another review", async () => {
    const result = await practice("refused", null, "not_approved");
    expect(result.text).toContain("Waiting for the operator"); expect(result.text).toContain("Approval could not be verified.");
    expect(result.text).toContain("You do not need to send the file again."); expect(result.text).not.toContain("Review refused");
  });
  // mutation: treat a head without an entry review record as queued practice.
  it("A received revision waits for review", async () => {
    await seed(); await observe(); const result = await row(await page());
    expect(result.text).toContain("Received"); expect(result.text).toContain("Waiting for review.");
    expect(result.text).not.toContain("Practice score");
  });
  // mutation: render running practice as a completed numeric score.
  it("Practice running carries no score", async () => {
    const result = await practice("running"); expect(result.text).toContain("Practice running"); expect(result.text).not.toContain("Practice score");
  });
  // mutation: drop the plus sign or hide zero practice scores.
  it("A zero practice score is signed +0.0", async () => {
    expect((await practice("scored", 0)).text).toContain("Practice score +0.0");
  });
  // mutation: clamp negative practice scores to zero.
  it("A negative practice score stays negative", async () => {
    expect((await practice("scored", -1)).text).toMatch(/Practice score [−-]1\.0/);
  });
  // mutation: substitute 0.0 for an invalid practice result.
  it("Invalid practice output has No score and its remedy", async () => {
    const result = await practice("invalid", null, "not_json");
    expect(result.text).toContain("Invalid output · No score");
    expect(result.text).toContain("The program did not produce a valid result. Check the output rules."); expect(result.text).not.toContain("Practice score");
  });
  // mutation: hide the timeout sentence or display a zero score.
  it("Timed out practice has No score and the time-limit sentence", async () => {
    const result = await practice("timeout", null, "wall_time");
    expect(result.text).toContain("Timed out · No score"); expect(result.text).toContain("The program exceeded the time limit.");
    expect(result.text).not.toContain("Practice score");
  });
  // mutation: display the resource code instead of its pinned kit label.
  it("A limit failure has No score the limit sentence and its kit label", async () => {
    const result = await practice("limit", null, "memory"); expect(result.text).toContain("Limit reached · No score");
    expect(result.text).toContain("The program exceeded a kit limit."); expect(result.text).toContain(record("kits/radio-m072/kit.json").limit_labels.memory);
    expect(result.text).not.toContain("Practice score");
  });
  // mutation: omit the pinned kit label when the limit reason is entry_bytes.
  it("An entry bytes limit has No score the limit sentence and its kit label", async () => {
    const result = await practice("limit", null, "entry_bytes");
    expect(result.text).toContain("Limit reached · No score");
    expect(result.text).toContain("The program exceeded a kit limit.");
    expect(result.text).toContain(record("kits/radio-m072/kit.json").limit_labels.entry_bytes);
    expect(result.text).not.toContain("Practice score");
  });
  // mutation: hide reviewed practice results once an entry is frozen.
  it("A frozen entry keeps practice separately from Entered in round", async () => {
    await seed("preparing"); const result = await row(await page());
    expect(result.text).toContain("Practice"); expect(result.text).toMatch(/Practice score [−-]1\.0/);
    expect(result.text).toContain("Weekly round"); expect(result.text).toContain("Entered in round 1");
  });
  // mutation: omit the official result link after scoring.
  it("Officially scored entries link their result separately from practice", async () => {
    await seed("scored"); const result = await row(await page());
    expect(result.text).toMatch(/Practice score [−-]1\.0/); expect(result.text).toContain("Official score +3.0"); await link(result.html, "View result");
  });
  // mutation: replace a successful practice score with the official failure.
  it("Official failure does not erase the same revision's negative practice score", async () => {
    await scored(value => {
      value.results[0].official = failedOfficial(value.results[0].official);
      value.standings!.ranked = value.standings!.ranked.filter(r => r.pr !== 1); value.standings!.champion = { kind: "kit" };
    });
    const result = await row(await page()); expect(result.text).toMatch(/Practice score [−-]1\.0/);
    expect(result.text).toContain("Invalid output · No score"); expect(result.text).toContain("The program did not produce a valid result. Check the output rules.");
  });
  // mutation: reuse the approved old practice result for an unreviewed new head.
  it("A changed head needs review while Earlier revisions keeps its prior result", async () => {
    await seed(); await saveEntry(entry()); await observe(); await observe(1, { head: "f".repeat(40), when: close - 200 });
    const result = await row(await page()); expect(result.text).toContain("Revision changed"); expect(result.text).toContain("This revision needs a new review.");
    expect(result.text).toMatch(/Earlier revisions .*Practice score [−-]1\.0/); expect(result.text).toContain("fffffff");
  });
  // mutation: move a late revision to a separate row or below its frozen revision.
  it("A revision received after close stays above the frozen one inside the same entry", async () => {
    await seed("preparing"); await observe(1, { head: "f".repeat(40), when: close + 10 }); const html = await page(), result = await row(html);
    expect(result.text).toContain("Revision changed"); expect(result.text).toContain("Received after close · This revision can enter a later open round.");
    expect(result.text).toContain("Entered in round 1"); expect(result.text.indexOf("fffffff")).toBeLessThan(result.text.lastIndexOf("ddddddd"));
    const entries = await section(html, "Entries");
    expect((await pieces(entries.html, "details > summary")).filter(s => /#1(?!\d)/.test(s.text))).toHaveLength(1);
  });
  // mutation: label an author withdrawal as an operator refusal.
  it("A withdrawn entry retains the public before-close outcome", async () => {
    await frozenOutcome("withdrawn", ["Withdrawn before close"]);
  });
  // mutation: render an ineligible pull request as Received.
  it("A non-entry explains that files other than the entry file changed", async () => {
    await seed(); await observe(); await observe(1, { eligible: false, head: "f".repeat(40), when: close - 200 });
    const result = await row(await page());
    expect(result.text).toContain("Not an entry"); expect(result.text).toContain("The pull request changes files other than the entry file.");
  });
  // mutation: drop the duplicate-program outcome from an entry row.
  it("A copy of another program shows the fixed duplicate sentence", async () => {
    await frozenOutcome("duplicate", ["Same program as an earlier entry."]);
  });
  // mutation: sort entries by PR number rather than latest observation time.
  it("Entries sort by latest activity first", async () => {
    await seed(); await observe(3, { when: close - 500 }); await observe(1, { when: close - 400 }); await observe(2, { when: close - 300 });
    const entries = await section(await page(), "Entries"), summaries = await pieces(entries.html, "details > summary");
    expect(summaries.map(s => s.text.match(/#\d+/)?.[0])).toEqual(["#2", "#1", "#3"]);
  });
  // mutation: omit the trusted project mark from an entry.
  it("A project account entry has the Project entry tag", async () => {
    await seed(); const value = entry(); value.project_entry = true; await saveEntry(value); await observe();
    expect((await row(await page())).text).toContain("Project entry");
  });
  // mutation: render GitHub's deleted-user placeholder as a handle.
  it("A deleted author is labelled Deleted GitHub account", async () => {
    await seed(); await observe(1, { login: "ghost" }); const result = await row(await page());
    expect(result.text).toContain("Deleted GitHub account"); expect(result.text).not.toContain("@ghost");
  });
  // mutation: keep an old login in an entry record instead of using contest_authors.
  it("All rows use the current login after a public author rename", async () => {
    await seed(); await observe(1); await observe(2, { author: 80001, login: "invented-renamed" }); const html = await page();
    expect((await row(html, 1)).text).toContain("@invented-renamed"); expect((await row(html, 2)).text).toContain("@invented-renamed");
    expect(text(html)).not.toContain("@invented-author-1");
  });
  // mutation: put a fabricated close into an announced entry's weekly cell.
  it("An announced round's opened weekly group says Coming in a few days", async () => {
    await seed("announced"); await observe(); const result = await row(await page());
    expect(result.text).toMatch(/Weekly round .*Coming in a few days/); expect(result.text).not.toContain("Closes");
  });
  // mutation: omit the UTC close from an open row's expanded weekly group.
  it("An open round's opened weekly group gives its UTC close", async () => {
    await seed(); await observe(); const result = await row(await page());
    expect(result.text).toMatch(/Weekly round .*Closes .*6 December 2026,? 23:59 UTC/);
  });
  // mutation: show the deferred sign-off checker state on current contest pages.
  it("No entry or history contains Missing sign-off while the check is unbuilt", async () => {
    await seed("scored"); const html = await page(`${url}?author=80001`);
    expect(text(html)).not.toContain("Missing sign-off");
  });
  // mutation: coerce a failed entry query to the healthy empty state.
  it("A failed entry read is a local gap while standings and checking remain", async () => {
    await seed("scored"); await saveBatch(); const fail = failedDb(/\b(?:FROM|JOIN)\s+contest_entries\b/i);
    const html = await page(url, { ...testEnv(), DB: fail.db }); expect(fail.count()).toBeGreaterThan(0);
    const entries = await section(html, "Entries"); expect(entries.text).toContain("Entry information is unavailable."); expect(entries.text).not.toContain("No entries yet.");
    expect((await section(html, "Standings")).text).toContain("Official score");
    expect((await section(html, "Candidates for checking")).text).toContain("Waiting for the checking queue.");
  });
});

describe("3.6 Standings and past rounds", () => {
  // mutation: drop a saved scored copy from the page and the chart once a later correction is refused.
  it("A refused correction keeps the last valid standings and chart with the refusal notice", async () => {
    await scored();
    await db.prepare("UPDATE contest_rounds SET refused = 'contest_invalid' WHERE project = ? AND round = 1").bind(projectId).run();
    const html = await page();
    expect((await strip(html)).text).toContain("Round information is unavailable.");
    expect((await boardRows(html)).length).toBeGreaterThan(0);
    expect((await request(chartUrl)).status).toBe(200);
  });
  // mutation: show the refusal notice only for the current round's strip, not beside a selected past round's standings.
  it("A selected past round whose correction was refused shows its standings with the refusal notice", async () => {
    await seed("scored");
    await db.prepare("UPDATE contest_rounds SET refused = 'contest_invalid' WHERE project = ? AND round = 1").bind(projectId).run();
    const current = { ...round("scored"), round: 2, close: "2026-12-13T23:59:00Z" };
    current.standings!.champion = champion(current, 1); await saveRound(current); at(Date.parse(current.close) / 1000 + 120);
    expect((await strip(await page())).text).not.toContain("Round information is unavailable.");
    expect((await standings(await page())).text).not.toContain("Round information is unavailable.");
    const selected = await standings(await page(`${url}?round=1`));
    expect(selected.text).toContain("Round 1");
    expect(selected.text).toContain("Round information is unavailable.");
  });
  // mutation: suppress a single volunteer's board, split it into two tables or omit the champion tag or entry counts.
  it("One scored volunteer has a captioned board and its real place", async () => {
    await seed("scored"); await only([1]); const html = await page(), ranked = await boardRows(html);
    expect(ranked.filter(r => /#1(?!\d)/.test(r.text))).toHaveLength(1);
    expect(ranked.find(r => /#1(?!\d)/.test(r.text))!.text).toMatch(/\b1\b.*#1.*\+3\.0/);
    expect((await pieces(ranked[0].html, ".tag.t-contest")).map(tag => tag.text)).toEqual(["Champion"]);
    const board = await standings(html); expect(await pieces(board.html, "table")).toHaveLength(1);
    expect((await pieces(board.html, ".bd-h")).map(head => head.text)).toEqual(["Current round 1 ranked entry Contest entries earn no site points or badges."]);
    expect((await pieces((await section(html, "Entries")).html, ".cs-sub")).map(p => p.text)).toEqual(["Round 1 · 3 entries"]);
  });
  // mutation: read standings from practice scores rather than the published official board.
  it("Many volunteers follow the published board rather than their practice order", async () => {
    await seed("scored"); const ranked = await boardRows(await page());
    expect(ranked.filter(r => /#\d/.test(r.text)).map(r => r.text.match(/#\d+/)![0])).toEqual(["#1", "#2", "#3"]);
    expect(ranked[0].text).toContain("+3.0");
    expect((await standings(await page())).text).toContain("Contest entries earn no site points or badges.");
  });
  // mutation: filter negative official scores out of the ranked board and chart.
  it("A negative official score is ranked and charted as a signed number", async () => {
    await scored(value => { value.results[2].official.score = -1; value.standings!.ranked[2] = { ...value.standings!.ranked[2], place: 3, score: -1 }; });
    const html = await page(), ranked = await boardRows(html);
    expect(ranked.find(r => r.text.includes("#3"))!.text).toMatch(/[−-]1\.0/);
    const svg = await pieces((await standings(html)).html, "svg"); expect(svg.some(s => /[−-]1\.0/.test(s.text))).toBe(true);
  });
  // mutation: retain a champion on a top tie or use lower PR number instead of earlier receipt.
  it("A top tie shares place one and the earliest receipt becomes champion", async () => {
    await scored(value => {
      value.results[1].official.score = 3; value.results[1].official.bootstrap = { conclusion: "replaces", interval: [1, 3] };
      value.received[1].received_at = value.received[0].received_at - 1;
      value.standings!.ranked[1] = { ...value.standings!.ranked[1], place: 1, score: 3 };
      value.standings!.ranked[2].place = 3; value.standings!.champion = champion(value, 2);
    });
    const html = await page(), ranked = await boardRows(html);
    expect(ranked.filter(r => r.text.includes("Shared place 1"))).toHaveLength(2);
    expect(ranked.find(r => r.text.includes("#3"))!.text).toMatch(/\b3\b.*#3/);
    expect((await strip(html)).text).toContain("New champion · @invented-author-2 · #2");
    expect(text(html)).not.toContain("Qualifying challengers tied.");
  });
  // mutation: label only first-place ties as shared places.
  it("A middle tie shares place two and skips the occupied next place", async () => {
    await seed("scored"); const value = round("scored"); await fourth(value, -1, 4); await saveRound(value);
    const ranked = await boardRows(await page()); expect(ranked.filter(r => r.text.includes("Shared place 2"))).toHaveLength(2);
    expect(ranked.find(r => r.text.includes("#4"))!.text).toMatch(/\b4\b.*#4/);
  });
  // mutation: always print one decimal even when distinct scores collapse to the same text.
  it("Distinct close scores get enough decimals while unrelated scores keep one", async () => {
    await scored(value => {
      for (const [i, score] of [3.04, 3.03, -1].entries()) {
        value.results[i].official.score = score; value.standings!.ranked[i] = { ...value.standings!.ranked[i], score, place: i + 1 };
      }
    });
    const ranked = await boardRows(await page()); expect(ranked[0].text).toContain("+3.04"); expect(ranked[1].text).toContain("+3.03");
    expect(ranked[2].text).toMatch(/[−-]1\.0(?: |$)/); expect(ranked[2].text).not.toMatch(/[−-]1\.00/);
  });
  // mutation: cap display precision at two decimals instead of up to four.
  it("Close published scores can require four decimals without changing their places", async () => {
    await scored(value => {
      for (const [i, score] of [3.0004, 3.0003].entries()) {
        value.results[i].official.score = score; value.standings!.ranked[i] = { ...value.standings!.ranked[i], score, place: i + 1 };
      }
      value.standings!.ranked[2].place = 3;
    });
    const ranked = await boardRows(await page()); expect(ranked[0].text).toContain("+3.0004"); expect(ranked[1].text).toContain("+3.0003");
    expect(ranked.map(r => r.text).join(" ")).not.toMatch(/[+−-]\d+\.\d{5}/);
  });
  // mutation: number or chart project entries, or separate their rows from the ranked table.
  it("Project entries score unranked and are excluded from the chart", async () => {
    await scored(value => {
      value.received[2].project_entry = true; value.standings!.ranked = value.standings!.ranked.filter(r => r.pr !== 3);
    });
    const html = await page(), board = await standings(html);
    expect(board.text).toContain("Project entry · unranked");
    for (const svg of await pieces(board.html, "svg")) expect(svg.text).not.toMatch(/#3(?!\d)|invented-author-3/);
    const projectRows = (await pieces(board.html, "tbody tr")).filter(r => r.text.includes("#3"));
    expect(projectRows).toHaveLength(1); expect(projectRows[0].text).toContain("Project entry · unranked");
    const table = (await pieces(board.html, "table"))[0]; expect(await pieces(board.html, "table")).toHaveLength(1);
    expect((await pieces(table.html, '[scope="rowgroup"]')).map(group => group.text)).toEqual(["Project entries"]);
    const bodies = await pieces(table.html, "tbody");
    expect((await pieces(bodies[bodies.length - 1].html, "tr")).map(r => r.text)).toEqual(["Project entries", projectRows[0].text, "Kit baseline +0.0"]);
    expect((await strip(html)).text).not.toContain("@invented-author-3");
  });
  // mutation: claim there are no scored results when only project accounts scored.
  it("Only project entries scored keeps the baseline and No public champion yet", async () => {
    await seed("scored"); const value = round("scored");
    value.received.forEach(r => { r.project_entry = true; }); value.standings = { ranked: [], champion: { kind: "kit" } }; await saveRound(value);
    const html = await page(), board = await standings(html); expect(board.text).toContain("Only project entries scored this round.");
    expect(board.text).toContain("Project entry · unranked"); expect(board.text).toContain("Kit baseline"); expect(text(html)).toContain("No public champion yet.");
    expect(await pieces(board.html, "svg")).toHaveLength(0);
  });
  // mutation: promote a failed entry or show zero as its official score.
  it("No eligible score has no ranked entries and keeps the kit incumbent", async () => {
    await scored(value => {
      value.results.forEach(r => { r.official = failedOfficial(r.official); }); value.standings = { ranked: [], champion: { kind: "kit" } };
    });
    const html = await page(), board = await standings(html); expect(board.text).toContain("No ranked entries this round.");
    expect(board.text).toContain("No qualifying challenger."); expect(text(html)).toContain("No public champion yet.");
    expect(board.text).not.toContain("New champion"); expect(await pieces(board.html, "svg")).toHaveLength(0);
  });
  // mutation: name a volunteer as the previous champion in the first scored round.
  it("The first volunteer champion replaces the kit baseline", async () => {
    await seed("scored"); const board = await standings(await page());
    expect(board.text).toContain("New champion"); expect(board.text).toContain("Kit baseline"); expect(board.text).not.toContain("Previous champion");
    expect(board.text).toMatch(/Difference from the program to beat (?:· )?Range \+1\.0 to \+3\.0/);
  });
  // mutation: replace the previous champion with unavailable, omit the chip or move the range out of the second line.
  it("A new champion names the previous volunteer champion", async () => {
    await scored(value => { value.incumbent = champion(value, 2); value.incumbent_result = value.results[1].official; value.kit_result = round("scored").incumbent_result; });
    const board = await standings(await page()); expect(board.text).toContain("New champion");
    expect((await pieces(board.html, ".chl-1 .tag")).map(tag => tag.text)).toEqual(["New champion"]);
    expect((await pieces(board.html, ".chl-1")).map(p => p.text)).toEqual(["New champion @invented-author-1 · #1"]);
    expect((await pieces(board.html, ".chl-2")).map(p => p.text)).toEqual(["Previous champion @invented-author-2 · #2 Difference from the program to beat · Range +1.0 to +3.0"]);
  });
  // mutation: treat every positive score as sufficient to replace a champion.
  it("A retained champion explains a challenger without clear improvement", async () => {
    await scored(value => { value.results[0].official.bootstrap = { conclusion: "retains", interval: [-1, 1] }; value.standings!.champion = { kind: "kit" }; });
    const board = await standings(await page()); expect(board.text).toContain("Champion retained");
    expect(board.text).toContain("Challenger did not show a clear improvement.");
    expect(board.text).toMatch(/Difference from the program to beat (?:· )?Range [−-]1\.0 to \+1\.0/);
  });
  // mutation: fabricate a challenger comparison when no volunteer qualifies.
  it("A retained volunteer champion with no ranked challenger says why", async () => {
    await seed("scored"); const value = round("scored"); value.incumbent = champion(value, 1);
    value.incumbent_result = value.results[0].official; value.kit_result = round("scored").incumbent_result;
    value.received.forEach(r => { r.project_entry = true; }); value.standings = { ranked: [], champion: value.incumbent }; await saveRound(value);
    expect((await standings(await page())).text).toContain("No qualifying challenger.");
  });
  // mutation: promote a challenger whose comparison conclusion is missing.
  it("Missing comparison promotes nobody and says No comparison available", async () => {
    await scored(value => {
      value.results.forEach(r => { r.official.bootstrap = { conclusion: "no_champion", interval: null }; }); value.standings!.champion = { kind: "kit" };
    });
    const board = await standings(await page()); expect(board.text).toContain("No comparison available."); expect(board.text).not.toContain("New champion");
  });
  // mutation: hide the fallback explanation when the volunteer incumbent fails.
  it("A failed volunteer champion compares challengers with the kit baseline", async () => {
    await scored(value => {
      value.incumbent = champion(value, 2); value.incumbent_result = failedOfficial(value.results[1].official, "timeout", "wall_time");
      value.kit_result = round("scored").incumbent_result;
    });
    const board = await standings(await page()); expect(board.text).toContain("New champion");
    expect(board.text).toContain("The champion did not score on this set; challengers were compared with the kit baseline.");
  });
  // mutation: promote a challenger when neither incumbent comparison scored.
  it("Failure of both incumbent and kit baseline leaves no comparison", async () => {
    await scored(value => {
      value.incumbent = champion(value, 2); value.incumbent_result = failedOfficial(value.results[1].official);
      value.kit_result = failedOfficial(round("scored").incumbent_result!);
      value.results.forEach(r => { r.official.bootstrap = { conclusion: "no_champion", interval: null }; }); value.standings!.champion = value.incumbent;
    });
    const board = await standings(await page()); expect(board.text).toContain("No comparison available."); expect(board.text).not.toContain("New champion");
  });
  // mutation: group all past scores under the current kit fingerprint or omit the past-round count.
  it("Past rounds under two kits are grouped separately and remain selectable", async () => {
    await seed("scored"); const old = round("scored"), current = { ...round("scored"), round: 2, kit_sha256: "8".repeat(64) };
    current.standings!.champion = champion(current, 1); await saveRound(current); await project("open", "contest", projectId, current.kit_sha256);
    const html = await page(), past = await section(html, "Past rounds");
    expect((await pieces(past.html, ".cs-sub")).map(p => p.text)).toEqual(["2 past rounds"]);
    for (const fingerprint of [old.kit_sha256, current.kit_sha256]) expect(text(html)).toContain(`Scored with kit ${fingerprint.slice(0, 12)}. Scores compare only within one kit.`);
    expect(await link(past.html, "View this round")).toContain("round=1");
    const selected = await page(`${url}?round=1`); expect((await standings(selected)).text).toContain("Round 1");
    expect(await link(selected, "Back to current round")).toMatch(new RegExp(`^${url}(?:#|$)`));
  });
  // mutation: hide the earlier publication when a result is corrected.
  it("A corrected round links the corrected and earlier committed publications", async () => {
    await seed("corrected"); const value = round("corrected"), html = await page();
    expect(text(html)).toContain("Corrected result"); expect(text(html)).toContain("Earlier publication");
    expect(await link(html, "Earlier publication")).toContain(value.earlier[0]);
    expect(await link(html, "Corrected result")).toContain(commit);
  });
  // mutation: draw the chart on the client, omit a responsive drawing, skip regular ticks or omit the download glyph.
  it("The scored page serves two accessible chart sizes and a same-origin SVG download", async () => {
    await seed("scored"); const html = await page(), board = await standings(html), charts = await pieces(board.html, "svg[role=img]");
    expect(charts).toHaveLength(2); expect(new Set(charts.map(c => c.attrs.viewBox ?? c.attrs.viewbox ?? c.attrs.width)).size).toBe(2);
    for (const chart of charts) {
      expect(chart.attrs["aria-label"] || chart.attrs["aria-labelledby"]).toBeTruthy(); expect(chart.text).toContain("+3.0");
      expect(chart.html).toMatch(/<text\b[^>]*>0<\/text>/);
      const ticks = (await pieces(chart.html, ".c-tick")).map(tick => Number(tick.text.replace("−", "-")));
      expect(ticks.length).toBeGreaterThan(chart.attrs.class.includes("wide") ? 3 : 2);
      if (chart.attrs.class.includes("wide")) for (let i = 2; i < ticks.length; i++) expect(ticks[i] - ticks[i - 1]).toBeCloseTo(ticks[1] - ticks[0]);
    }
    expect(await pieces(board.html, ".cf-save svg[aria-hidden=true]")).toHaveLength(1);
    const href = await link(board.html, "Save as image"); expect(href).toBe(chartUrl);
    const response = await request(href); expect(response.status).toBe(200); expect(response.headers.get("Content-Type")).toContain("image/svg+xml");
    expect(response.headers.get("Content-Disposition")).toMatch(/^attachment;.*round-001\.svg/);
    const svg = await response.text(); expect(svg).toContain("<svg"); expect(text(svg)).toContain("+3.0"); expect(text(svg)).toContain("Kit baseline");
  });
  // mutation: return a chart for a round which has never been scored.
  it("Unscored and unknown rounds return the shared chart 404", async () => {
    await seed();
    for (const path of [chartUrl, `${url}/chart/round-999.svg`]) {
      const response = await request(path); expect(response.status).toBe(404); expect(text(await response.text())).toContain("Page not found");
    }
  });
  // mutation: hide an independently healthy checking section after a failed standings query.
  it("A failed scored-round read leaves checking usable and offers no chart", async () => {
    await seed("scored"); await saveBatch(); const fail = failedDb(/\bFROM\s+contest_rounds\b/i);
    const html = await page(url, { ...testEnv(), DB: fail.db }); expect(fail.count()).toBeGreaterThan(0);
    expect(text(html)).toContain("Round information is unavailable."); expect(text(html)).not.toContain("Save as image");
    expect((await section(html, "Candidates for checking")).text).toContain("Waiting for the checking queue.");
  });
});

describe("3.7 Your entries", () => {
  // mutation: show an empty personal history instead of the signed-out directions.
  it("Signed out offers public entries and optional sign-in", async () => {
    await seed(); const yours = await section(await page(), "Your entries");
    expect(yours.text).toContain("You can follow any public entry."); expect(yours.text).toContain("Sign in to see entries matched to your account.");
    await link(yours.html, "Sign in"); await link(yours.html, "View public entries"); expect(Object.hasOwn(yours.attrs, "data-private")).toBe(false);
  });
  // mutation: infer zero entries from the absence of a GitHub match.
  it("An email-only account explains the unavailable match without claiming no entries", async () => {
    await seed(); await observe(); const user = await history(testEnv(), null), yours = await section(await page(url, user.env, user.cookie), "Your entries");
    expect(yours.text).toContain("This account has no verified match to a GitHub author.");
    expect(yours.text).toContain("You can still find your entry through its pull request."); expect(yours.text).not.toContain("You have no entries in this contest yet.");
    expect(Object.hasOwn(yours.attrs, "data-private")).toBe(false);
  });
  // mutation: show all public entries as the matched person's history when their lookup is empty.
  it("A matched account with no entries sees its own empty history", async () => {
    await seed(); await observe(2); const user = await history(), yours = await section(await page(url, user.env, user.cookie), "Your entries");
    expect(yours.text).toContain("You have no entries in this contest yet."); expect(yours.text).not.toContain("#2"); await link(yours.html, "How to enter");
  });
  // mutation: match history by typed site handle instead of people.github_id.
  it("One matched entry is private and belongs to the numeric GitHub author", async () => {
    await seed(); await observe(); await saveEntry(entry()); await observe(2); const user = await history();
    const html = await page(url, user.env, user.cookie), yours = await section(html, "Your entries");
    expect(Object.hasOwn(yours.attrs, "data-private")).toBe(true); expect(yours.text).toContain("#1"); expect(yours.text).not.toContain("#2");
    expect(await historyRows(html)).toHaveLength(1);
    for (const privateValue of [user.person, "invented-viewer@example.invalid", "github_id"]) expect(html).not.toContain(privateValue);
  });
  // mutation: keep only one pull request for the matched GitHub author.
  it("Many matched entries preserve latest activity order", async () => {
    await seed(); await manyEntries(3); const user = await history(); const html = await page(url, user.env, user.cookie);
    expect((await historyRows(html)).map(r => r.text.match(/#\d+/)?.[0])).toEqual(["#3", "#2", "#1"]);
    expect(Object.hasOwn((await section(html, "Your entries")).attrs, "data-private")).toBe(true);
  });
  // mutation: ignore a known public author selection when signed out.
  it("A known author selects public history under Entries by their current login", async () => {
    await seed(); await observe(); await observe(2); const html = await page(`${url}?author=80001`);
    const publicHistory = await section(html, "Entries by @invented-author-1"); expect(publicHistory.text).toContain("#1"); expect(publicHistory.text).not.toContain("#2");
    expect(Object.hasOwn(publicHistory.attrs, "data-private")).toBe(false);
  });
  // mutation: render Entries by for an author with no entry in this contest.
  it("An unknown author is ignored and signed-out history stays the default", async () => {
    await seed(); await observe(); const normal = await section(await page(), "Your entries");
    const unknown = await section(await page(`${url}?author=89999`), "Your entries"); expect(unknown.text).toBe(normal.text);
    expect(unknown.text).not.toContain("Entries by");
  });
  // mutation: replace the signed-in default view with an empty unknown-author result.
  it("An unknown author is ignored for a matched signed-in person too", async () => {
    await seed(); await observe(); const user = await history(), html = await page(`${url}?author=89999`, user.env, user.cookie);
    const yours = await section(html, "Your entries"); expect(yours.text).toContain("#1"); expect(Object.hasOwn(yours.attrs, "data-private")).toBe(true);
  });
  // mutation: mark every signed-in public author selection data-private.
  it("A signed-in person's view of another author stays public", async () => {
    await seed(); await observe(2); const user = await history(), html = await page(`${url}?author=80002`, user.env, user.cookie);
    const publicHistory = await section(html, "Entries by @invented-author-2"); expect(publicHistory.text).toContain("#2");
    expect(Object.hasOwn(publicHistory.attrs, "data-private")).toBe(false);
  });
  // mutation: page personal history in eleven rows or drop the reverse navigation link.
  it("Own history pages ten rows at a time with Older and Newer entries", async () => {
    await seed(); await manyEntries(); const user = await history(), html = await page(url, user.env, user.cookie);
    const yours = await section(html, "Your entries"), first = await historyRows(html); expect(first).toHaveLength(10);
    expect(first[0].text).toContain("#12"); expect(first[9].text).toContain("#3");
    const older = await link(yours.html, "Older entries"); expect(new URL(older, origin).searchParams.get("page")).toBe("2");
    expect((await pieces(yours.html, "a")).some(a => a.text === "Newer entries")).toBe(false);
    const next = await page(older, user.env, user.cookie), remaining = await historyRows(next); expect(remaining).toHaveLength(2);
    expect(remaining.map(r => r.text.match(/#\d+/)?.[0])).toEqual(["#2", "#1"]);
    const back = await link((await section(next, "Your entries")).html, "Newer entries");
    expect((await historyRows(await page(back, user.env, user.cookie))).map(r => r.text)).toEqual(first.map(r => r.text));
  });
  // mutation: lose the selected author id while following the next history page.
  it("Public history paging preserves author and never becomes private", async () => {
    await seed(); await manyEntries(); const html = await page(`${url}?author=80001`), heading = "Entries by @invented-history";
    expect(await historyRows(html, heading)).toHaveLength(10);
    const older = await link((await section(html, heading)).html, "Older entries"); expect(new URL(older, origin).searchParams.get("author")).toBe("80001");
    const next = await page(older); expect(await historyRows(next, heading)).toHaveLength(2);
    expect(Object.hasOwn((await section(next, heading)).attrs, "data-private")).toBe(false);
  });
  // mutation: return a shared or no-store cache policy to signed-out contest responses.
  it("Every signed-out contest response including charts and missing routes is private no-cache", async () => {
    await seed("scored");
    for (const path of [url, `${url}?round=1`, `${url}?author=80001&page=2`, chartUrl, `${url}/chart/round-999.svg`, "/contests/invented-unknown"]) {
      const response = await request(path); expect(response.status).toBe(path.includes("999") || path.includes("unknown") ? 404 : 200);
      expect(response.headers.get("Cache-Control"), path).toBe("private, no-cache");
    }
  });
  // mutation: inherit the SVG or shared 404 cache policy when a person is signed in.
  it("Every signed-in contest response including charts and missing routes is private no-store", async () => {
    await seed("scored"); const user = await history();
    for (const path of [url, `${url}?round=1`, `${url}?author=80001&page=2`, chartUrl, `${url}/chart/round-999.svg`, "/contests/invented-unknown"]) {
      const response = await request(path, user.env, user.cookie); expect(response.status).toBe(path.includes("999") || path.includes("unknown") ? 404 : 200);
      expect(response.headers.get("Cache-Control"), path).toBe("private, no-store");
    }
  });
  // mutation: cache the previous signed-in person's match for the next visitor.
  it("Sequential sessions never share their private match or personal fields", async () => {
    await seed(); await observe(); const user = await history(); await page(url, user.env, user.cookie);
    const response = await request(url, user.env), html = await response.text(); expect(response.status).toBe(200);
    expect((await section(html, "Your entries")).text).toContain("Sign in to see entries matched to your account.");
    for (const value of [user.person, "invented-viewer@example.invalid", "invented_viewer", "github_id"]) expect(html).not.toContain(value);
  });
  // mutation: report no entries after an identity lookup failure.
  it("A failed private history lookup is a gap while public evidence stays readable", async () => {
    await seed("scored"); const user = await history(); const fail = failedDb(/\bgithub_id\b/i);
    const html = await page(url, { ...user.env, DB: fail.db }, user.cookie); expect(fail.count()).toBeGreaterThan(0);
    const yours = await section(html, "Your entries"); expect(yours.text).toContain("Entry history is unavailable.");
    expect(yours.text).not.toContain("You have no entries in this contest yet."); expect((await standings(html)).text).toContain("Official score");
  });
});

describe("3.8 Candidates for checking", () => {
  // mutation: infer real-data candidates from the hidden-set score without a batch file.
  it("No batch file means No run on real data yet", async () => {
    await seed("scored"); const checking = await section(await page(), "Candidates for checking");
    expect(checking.text).toContain("No run on real data yet."); expect(checking.text).not.toContain("To be checked");
  });
  // mutation: treat a completed run with zero candidates as an unrun batch.
  it("A confirmed zero says No candidates found in this run", async () => {
    await seed(); await saveBatch({ candidates: 0 }); const checking = await section(await page(), "Candidates for checking");
    expect(checking.text).toContain("No candidates found in this run."); expect(checking.text).not.toContain("No run on real data yet.");
  });
  // mutation: show unsent candidates as already sent for checking.
  it("Waiting candidates keep their known pending count and unknown receiver count", async () => {
    await seed(); await saveBatch(); const checking = await section(await page(), "Candidates for checking");
    expect(checking.text).toContain("Waiting for the checking queue."); figure(checking.html, "Awaiting delivery", 12); figure(checking.html, "Sent for checking", "—");
    expect(checking.text).toContain("These candidates come from a separate run on real data."); expect(checking.text).toContain("Invented radio release");
  });
  // mutation: use all candidates as the acknowledged sent count.
  it("Partial hand-off shows sent and waiting separately", async () => {
    await seed(); await saveBatch({ sent: 5, acknowledged: 5 });
    expect((await section(await page(), "Candidates for checking")).text).toContain("5 sent · 7 waiting");
  });
  // mutation: keep the waiting label after the receiver acknowledges every candidate.
  it("All acknowledged candidates are To be checked with the sent count", async () => {
    await seed(); await saveBatch({ sent: 12, acknowledged: 12 });
    expect((await section(await page(), "Candidates for checking")).text).toContain("To be checked · 12 sent for checking");
  });
  // mutation: omit a valid receiving project's ordinary link.
  it("A destination links View checking project", async () => {
    await seed(); await project("open", "checking", "invented-checking"); await saveBatch({ destination: "invented-checking" });
    const checking = await section(await page(), "Candidates for checking");
    const href = await link(checking.html, "View checking project"); expect(new URL(href, origin).origin).toBe(origin);
    expect(href).toBe("/work/invented-checking");
    const crumbs = await pieces(await page(), "nav.crumbs a"); expect(crumbs.map(a => [a.text, a.attrs.href])[0]).toEqual(["Take part", "/take-part"]);
  });
  // mutation: coerce a failed delivery read into No run on real data yet.
  it("A failed hand-off read shows a local gap and leaves the round usable", async () => {
    await seed(); await saveBatch(); const fail = failedDb(/\bFROM\s+contest_batches\b/i);
    const html = await page(url, { ...testEnv(), DB: fail.db }); expect(fail.count()).toBeGreaterThan(0);
    const checking = await section(html, "Candidates for checking"); expect(checking.text).toContain("Checking hand-off unavailable.");
    expect(checking.text).not.toContain("No run on real data yet."); figure(checking.html, "Awaiting delivery", "—");
    expect((await strip(html)).text).toContain("Open for entries"); expect((await section(html, "Kit and rules")).text).toContain("Practice data");
  });
});

describe("3.9 Privacy on pages and charts", () => {
  // mutation: render the refused candidates-hash record instead of the saved public copy.
  it("The candidates-hash private variant never reaches HTML or the SVG download", async () => {
    await privatePage("candidates-hash", ["5".repeat(64)]);
  });
  // mutation: render the refused seed record instead of the saved public copy.
  it("The seed private variant never reaches HTML or the SVG download", async () => {
    await privatePage("seed", ["917364"]);
  });
  // mutation: render the refused plant-list record instead of the saved public copy.
  it("The plant-list private variant never reaches HTML or the SVG download", async () => {
    await privatePage("plant-list", ["plant_list"]);
  });
  // mutation: render the refused unit-name record instead of the saved public copy.
  it("The unit-name private variant never reaches HTML or the SVG download", async () => {
    await privatePage("unit-name", ["u01"]);
  });
  // mutation: render the refused per-unit-candidates record instead of the saved public copy.
  it("The per-unit-candidates private variant never reaches HTML or the SVG download", async () => {
    await privatePage("per-unit-candidates", ["fixture-one"]);
  });
  // mutation: render the refused review-record-hash record instead of the saved public copy.
  it("The review-record-hash private variant never reaches HTML or the SVG download", async () => {
    await privatePage("review-record-hash", ["6".repeat(64)]);
  });
  // mutation: render the refused bootstrap-champion record instead of the saved public copy.
  it("The bootstrap-champion private variant never reaches HTML or the SVG download", async () => {
    await privatePage("bootstrap-champion", ["7".repeat(64)]);
  });
  // mutation: render the refused bootstrap-resamples record instead of the saved public copy.
  it("The bootstrap-resamples private variant never reaches HTML or the SVG download", async () => {
    await privatePage("bootstrap-resamples", ["10000"]);
  });
  // mutation: render the refused bootstrap-seed record instead of the saved public copy.
  it("The bootstrap-seed private variant never reaches HTML or the SVG download", async () => {
    await privatePage("bootstrap-seed", ["917364"]);
  });
  // mutation: render the refused run-time record instead of the saved public copy.
  it("The run-time private variant never reaches HTML or the SVG download", async () => {
    await privatePage("run-time", ["2026-12-07T00:00:00Z"]);
  });
});

describe("3.10 Home Take part Docs gallery and page safeguards", () => {
  // mutation: replace the zero-contest Home Science frame with a fabricated open card.
  it("Home with zero contests shows the science projects in preparation", async () => {
    const block = await science(await page("/"), "/");
    expect(spoken(block.html)).toMatch(/^Science In preparation Solar images .* In preparation Ships’ logbooks .* In preparation Martian sky .* Not available yet$/);
    expect(block.html).not.toContain("/contests/");
  });
  // mutation: show a contest card, "Not available yet" or a bare "0 open" before any contest project exists.
  it("No contest project yet", async () => {
    const html = await page("/take-part"), block = await science(html, "/take-part");
    const frames = await pieces(block.html, "li.fr");
    expect(frames).toHaveLength(17);
    for (const frame of frames) expect(frame.text).toMatch(/(?:In preparation|On the list) .*Opens with /);
    expect(block.html).not.toContain("/contests/"); expect(await pieces(block.html, "li.br")).toHaveLength(0);
    expect(block.text).not.toContain("Not available yet"); expect(block.text).not.toMatch(/\b0 open\b/);
  });
  // mutation: decide the no-open message from contests.length, so a paused contest hides it.
  it("No contest open", async () => {
    await seed("open", "paused"); const html = await page("/take-part"), block = await science(html, "/take-part");
    expect(block.text).toContain("No detector contests are open yet.");
    expect(block.text.indexOf("No detector contests are open yet.")).toBeLessThan(block.text.indexOf("Solar images"));
    expect((await pieces(block.html, "li.br"))[0].text).toContain(title);
    expect(await pieces(block.html, "li.fr")).toHaveLength(17);
  });
  // mutation: gate the no-open message on the visible rows, so an approved-only registry hides it.
  it("No contest open, with only an approved contest", async () => {
    await project("approved"); const html = await page("/take-part"), block = await science(html, "/take-part");
    expect(block.text).toContain("No detector contests are open yet.");
    expect(block.text.indexOf("No detector contests are open yet.")).toBeLessThan(block.text.indexOf("Solar images"));
    expect(await pieces(block.html, "li.br")).toHaveLength(0); expect(block.html).not.toContain("/contests/");
    expect(await pieces(block.html, "li.fr")).toHaveLength(17);
  });
  // mutation: leave Home's contest slots unavailable after an open contest is mirrored.
  it("Home shows one open contest from the mirror without claiming any sky checks", async () => {
    await seed(); await observe(); const html = await page("/"), shelf = await science(html, "/");
    for (const words of [title, "Detector contest", "Open for entries", "1 entry"]) expect(shelf.text).toContain(words);
    expect((await pieces(shelf.html, "a")).some(a => a.attrs.href?.startsWith(url))).toBe(true);
    expect((await section(html, "Where the work is")).text).toContain(title);
    const sky = (await pieces(html, ".ticket")).find(t => t.text.includes("Next sky job")); expect(sky!.text).toContain("Not available yet");
  });
  // mutation: keep an open mirrored contest out of Take part's Science section and expanded row.
  it("Take part's open contest shows the count rules close and page-first entry action", async () => {
    await seed(); await observe(); const html = await page(`/take-part?open=${projectId}`), block = await science(html, "/take-part");
    for (const words of [title, "Detector contest", "Open for entries", "1 entry", "How a round works",
      "Programs are scored on a fresh hidden set made after entries close.", "Standings · top three detectors", "No official scores yet."]) expect(block.text).toContain(words);
    expect(block.text).toMatch(/Closes .*6 December 2026,? 23:59 UTC/); expect(await link(block.html, "Enter the contest")).toBe(url);
  });
  // mutation: pass a null Home document ticket whenever a contest strip read fails.
  it("A partial Home round failure leaves the document and checking frames unchanged", async () => {
    await seed(); await project("open", "collection", "archive");
    await fileRow("archive/file", "archive", { opened: 1, cut: 2 });
    await db.prepare(`INSERT INTO units (id, collection, document, file, state, opened_at, changed_at, text_use, scan_use)
      VALUES ('invented-page', 'archive', 'archive/file/d001', 'archive/file', 'not_started', 1, 1, 'publish', 'shown')`).run();
    const healthy = await page("/"), fail = failedDb(/\b(?:FROM|JOIN)\s+contest_rounds\b/i);
    const ticket = (await pieces(healthy, "#docSlot .ticket"))[0];
    expect(ticket.text).toContain("1 page · English"); expect(ticket.text).toContain("archive/file · d001");
    const html = await page("/", { ...testEnv(), DB: fail.db }); expect(fail.count()).toBeGreaterThan(0);
    const block = await science(html, "/"); expect(block.text).toContain("Round information is unavailable."); expect(block.text).toContain("—");
    expect(block.text).not.toMatch(/\b0 entries\b/);
    expect((await pieces(html, ".ticket")).map(t => t.text)).toEqual((await pieces(healthy, ".ticket")).map(t => t.text));
  });
  // mutation: substitute zero entries when Take part cannot read the round.
  it("A partial Take part round failure leaves documents usable and a local Science gap", async () => {
    await seed(); const healthy = await page("/take-part"), fail = failedDb(/\b(?:FROM|JOIN)\s+contest_rounds\b/i);
    const html = await page("/take-part", { ...testEnv(), DB: fail.db }); expect(fail.count()).toBeGreaterThan(0);
    const block = await science(html, "/take-part"); expect(block.text).toContain("Round information is unavailable."); expect(block.text).toContain("—");
    expect(block.text).not.toMatch(/\b0 entries\b/);
    expect((await pieces(html, "#documents"))[0].text).toBe((await pieces(healthy, "#documents"))[0].text);
  });
  // mutation: silently cut off a tie crossing the top-three preview boundary.
  it("Tie across third place", async () => {
    await seed("scored"); const value = round("scored"); value.results[1].official.score = 1;
    value.standings!.ranked[1].score = 1; value.standings!.ranked[2].place = 3; await fourth(value, 0, 3); await saveRound(value);
    const html = await page(`/take-part?open=${projectId}`), block = await science(html, "/take-part");
    expect(block.text).toContain("More programs share this place"); const href = await link(block.html, "More programs share this place");
    expect(href).toContain(url); expect(block.text).toContain("See all standings");
    const table = (await pieces(block.html, "table")).find(t => t.text.includes("PR author")); expect(table).toBeDefined();
    expect((await pieces(table!.html, "tbody tr")).filter(r => /#\d/.test(r.text))).toHaveLength(3);
    const home = await science(await page("/"), "/"); expect(home.text).toContain(title);
    expect((await pieces(home.html, "a")).some(a => a.attrs.href?.startsWith(url))).toBe(true);
  });
  // mutation: exclude announced practice intake from Home's open contests.
  it("Home counts an announced contest as open with practice wording and no close", async () => {
    await seed("announced"); const block = await science(await page("/"), "/");
    expect(block.text).toContain("Practice open"); expect(block.text).toContain("Coming in a few days"); expect(block.text).not.toContain("Closes");
  });
  // mutation: omit announced contests from Take part or use a dated close.
  it("Take part counts announced practice as open and shows Coming in a few days", async () => {
    await seed("announced"); const html = await page(`/take-part?open=${projectId}`), block = await science(html, "/take-part");
    expect(block.text).toContain("Practice open"); expect(block.text).toContain("Coming in a few days"); expect(block.text).not.toContain("Closes");
    expect(block.text).not.toContain("No detector contests are open yet."); expect(await link(block.html, "Enter the contest")).toBe(url);
  });
  // mutation: keep the old human-only checking sentence in planned Docs.
  it("Docs state A uses the approved agent-first checking sentence", async () => {
    const item = await docsItem(await page("/docs")); expect(item.text).toContain("Planned");
    expect(item.text).toContain("Kits, entry rules and closing times will appear when published.");
    expect(item.text).toContain("Candidates will be checked by agents, and by a person only when the agents disagree or cannot be trusted.");
    expect(item.text).not.toContain("Candidates will await human checking.");
  });
  // mutation: keep the planned Docs state once dated contest intake opens.
  it("First contest opens", async () => {
    await seed(); const item = await docsItem(await page("/docs"));
    expect(item.text).toContain("Submit a detector program by pull request. The kit explains how to prepare the file. Practice scores are separate from weekly standings.");
    expect(await link(item.html, "Find a contest on Take part")).toBe("/take-part#science");
  });
  // mutation: treat announced practice as planned rather than available in Docs.
  it("Docs state B also applies while round one is announced", async () => {
    await seed("announced"); const item = await docsItem(await page("/docs"));
    expect(item.text).toContain("Submit a detector program by pull request."); await link(item.html, "Find a contest on Take part"); expect(item.text).not.toContain("Planned");
  });
  // mutation: advertise entry in Docs while every known contest is paused.
  it("Docs state C says that no contest is taking entries", async () => {
    await seed("open", "paused"); const item = await docsItem(await page("/docs"));
    expect(item.text).toContain("No contest is taking entries now."); expect(await link(item.html, "View contests on Take part")).toBe("/take-part#science");
  });
  // mutation: replace an unavailable Docs opening read with the no-intake sentence.
  it("Docs state D reports a failed read and keeps View Take part", async () => {
    await seed(); const fail = failedDb(/\b(?:FROM|JOIN)\s+contest_rounds\b/i), html = await page("/docs", { ...testEnv(), DB: fail.db });
    expect(fail.count()).toBeGreaterThan(0); const item = await docsItem(html); expect(item.text).toContain("Contest openings could not be read.");
    expect(item.text).not.toContain("No contest is taking entries now."); expect(await link(item.html, "View Take part")).toBe("/take-part#science");
  });
  // mutation: fetch GitHub on each contest view instead of using the D1 mirror.
  it("Page and chart views use D1 alone and make no outbound fetch", async () => {
    await seed("scored"); const fetch = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("Invented forbidden page fetch"));
    await page(); const response = await request(chartUrl); expect(response.status).toBe(200); expect(await response.text()).toContain("<svg");
    expect(fetch).not.toHaveBeenCalled();
  });
  // mutation: import a remote script stylesheet image or preconnect into the contest page.
  it("Both themes keep all fetched resources on the same origin and GitHub links ordinary", async () => {
    await seed("scored");
    for (const theme of ["light", "dark"]) {
      const html = await page(url, testEnv(), `theme=${theme}`); expect((await pieces(html, "html"))[0].attrs["data-theme"]).toBe(theme);
      for (const el of await pieces(html, "script[src], link, img, image, iframe, source, video, audio")) {
        const imported = el.attrs.src ?? el.attrs["xlink:href"] ?? (el.tag === "image" || /stylesheet|preload|preconnect|dns-prefetch/.test(el.attrs.rel ?? "") ? el.attrs.href : undefined);
        if (imported) expect(new URL(imported, origin).origin, `${theme} ${imported}`).toBe(origin);
        for (const candidate of (el.attrs.srcset ?? "").split(",").filter(Boolean)) expect(new URL(candidate.trim().split(/\s+/)[0], origin).origin).toBe(origin);
      }
      const github = (await pieces(html, "a")).filter(a => a.attrs.href?.startsWith("https://github.com/")); expect(github.length).toBeGreaterThan(0);
      for (const a of github) expect(a.attrs.onclick).toBeUndefined();
      expect((await pieces(html, "link[rel=stylesheet]")).map(l => l.attrs.href)).toContain("/assets/contests/v1/contests.css");
    }
  });
  // mutation: implement entry disclosure with a mouse-only button instead of native details.
  it("Every entry chevron is in a keyboard-operable summary inside details", async () => {
    await seed("scored"); const html = await page();
    for (const pr of [1, 2, 3]) {
      const result = await row(html, pr), summaries = await pieces(result.html, "details > summary"); expect(summaries).toHaveLength(1);
      expect(summaries[0].attrs.tabindex).not.toBe("-1"); expect(await pieces(summaries[0].html, "svg")).toHaveLength(1);
      expect((await pieces(summaries[0].html, "button")).length).toBe(0);
    }
  });
  // mutation: render the contest copy control with a private script or omit its selectable line.
  it("How to enter carries the exact hand-off line and reuses the shared deferred script", async () => {
    await seed(); const html = await page(), enter = await section(html, "How to enter");
    expect(enter.text).toContain(`Prepare a detector for ${title} using the linked kit. Give me the file and the steps to submit it.`);
    const scripts = await pieces(html, "script[src]"); expect(scripts.some(s => s.attrs.src === "/assets/static-pages/v2/pages.js" && Object.hasOwn(s.attrs, "defer"))).toBe(true);
    expect(scripts.some(s => s.attrs.src?.includes("/contests/"))).toBe(false);
    expect((await pieces(enter.html, "[data-copy-text]")).some(e => e.text.startsWith("Prepare a detector for "))).toBe(true);
  });
  // mutation: remove the contest states from the staging gallery.
  it("The staging gallery includes every committed public round fixture in both themes", async () => {
    for (const theme of ["light", "dark"]) {
      const html = await page(`/_gallery?theme=${theme}`), words = text(html);
      for (const state of ["Not open yet", "Practice open", "Coming in a few days", "Open for entries", "Preparing the round",
        "Scoring in progress", "Scoring paused", "Closed with no entries", "Round scored", "Corrected result", "Practice score +0.0"]) expect(words, theme).toContain(state);
      expect(words, theme).not.toContain("Qualifying challengers tied.");
    }
  });
});

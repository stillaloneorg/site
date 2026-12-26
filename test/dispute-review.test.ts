import { beforeEach, expect, it, vi } from "vitest";
import { randomId } from "../src/accounts/session";
import core from "../src/agents/agents.txt";
import instructions from "../src/agents/agents-dispute.txt";
import { fileReport } from "../src/disputes/file";
import { decideDispute, disputeChoiceSql, disputeTaken } from "../src/disputes/review";
import { ask, moonDust, returnLease, scan, send } from "../src/desk/leases";
import { app } from "../src/index";
import { buildBoards, clearKept, readBoards } from "../src/rankings/board";
import { topTierModels } from "../src/science/rule";
import { db, rows } from "./desk-fixtures";
import { person, published } from "./dispute-fixtures";
import { origin, testEnv } from "./helpers/sign-in";
import { translationFixtures } from "./translation-fixtures";

let environment: ReturnType<typeof testEnv>;
let target: { document: string; page: string };
let keys: string[];
const fixtures = () => translationFixtures(() => environment);
const state = () => db.prepare(`SELECT (SELECT count(*) FROM events) AS events,
  (SELECT count(*) FROM ledger) AS ledger`).first();
const job = (agent = "review-0", project?: string) => ask(db, environment.SCANS, agent, origin, project);
const vote = (agent: string, lease: string, choice = "keep", wording?: string, reason: unknown = "The scan supports this.") =>
  send(db, environment.SCANS, agent, lease, undefined, undefined, undefined, undefined, reason, undefined, choice, wording);
async function take(n: number, project?: string) {
  const result = await job("review-" + n, project);
  expect(result).toMatchObject({ status: "leased", kind: "dispute" });
  if (!("lease" in result)) throw new Error("Missing dispute lease");
  return result as { lease: string; report: string; place: number; expires_at: number; [key: string]: unknown };
}
async function file(extra: Record<string, unknown> = {}) {
  return fileReport(db, environment.SCANS, { agent: "filer-agent" }, {
    request: randomId(16), ...target, side: "original", first: "l1", last: "l1", revision: 1,
    kind: "misread", proposal: "Corrected paper", reason: "The scan shows these words.", evidence: "Ink", ...extra,
  }, origin);
}
async function split(third = "cannot_tell") {
  const a = await take(0); await vote("review-0", a.lease, "accept");
  const b = await take(1); await vote("review-1", b.lease, "keep");
  const c = await take(2); await vote("review-2", c.lease, third, third === "uncertain" ? "[?Corrected?] paper" : undefined);
  return Number((await rows("SELECT third FROM disputes WHERE id = 1"))[0].third);
}
const decision = (third: number, extra: Record<string, unknown> = {}) => ({ report: "D-0001", third,
  decision: randomId(16), person: "person", choice: "keep", reason: "The scan supports this.", lang: "en", ...extra });

beforeEach(async () => {
  environment = testEnv(); keys = [];
  for (const id of ["owner-a", "owner-b", "settler", "filer", "person", "other-person", "voter-0", "voter-1", "voter-2"])
    await person(id);
  await fixtures().agent("reader-a", "owner-a", "claude", topTierModels[1]);
  await fixtures().agent("reader-b", "owner-b", "gpt", topTierModels[2]);
  await fixtures().agent("filer-agent", "filer");
  for (const [n, model] of topTierModels.slice(0, 3).entries()) keys.push(await fixtures().agent("review-" + n, "voter-" + n, "claude", model));
  target = await published(environment);
  expect(await file()).toMatchObject({ status: "filed", report: "D-0001" });
});

it("offers disputes before cutting and first reads, ordered by place, since and number, within open named collections and listed models", async () => {
  const other = await published(environment, "en", "other");
  await file({ ...other });
  await file({ first: "l2", last: "l2" });
  await file({ first: "l4", last: "l4" });
  await db.exec("UPDATE disputes SET since = 5; UPDATE disputes SET vote_1 = filed, model_1 = 'different' WHERE id IN (2, 3, 4); UPDATE disputes SET vote_2 = filed, model_2 = 'another' WHERE id = 4");
  const source = await fixtures().project("uncut", "en");
  await fixtures().document(source, 1, 1);
  await db.prepare("UPDATE files SET cut_at = NULL WHERE id = ?").bind(source.file).run();
  await fixtures().document(await fixtures().project("unread", "en"), 1, 1);
  await db.exec("UPDATE people SET project = 1 WHERE id = 'voter-0'");
  // A lower report number breaks a tie; an earlier since beats that number.
  const ordered = () => db.prepare(disputeChoiceSql).bind(null, "review-0").first<{ id: number }>();
  await db.exec("UPDATE disputes SET since = 1 WHERE id = 1");
  const c = await take(0); expect(c).toMatchObject({ report: "D-0004", place: 3 });
  await returnLease(db, "review-0", c.lease, "other");
  expect(await ordered()).toMatchObject({ id: 2 });
  await db.exec("UPDATE disputes SET since = 4 WHERE id = 3");
  expect(await ordered()).toMatchObject({ id: 3 });
  await db.exec("UPDATE disputes SET since = 5 WHERE id = 3");
  expect(await db.prepare(disputeChoiceSql).bind("paper", "review-1").first()).toMatchObject({ id: 4 });
  const b = await take(0); expect(b).toMatchObject({ report: "D-0002", place: 2 });
  await returnLease(db, "review-0", b.lease, "other");
  const named = await take(0, "paper"); expect(named).toMatchObject({ report: "D-0003", place: 2 });
  await returnLease(db, "review-0", named.lease, "other");
  const a = await take(0, "paper"); expect(a).toMatchObject({ report: "D-0001", place: 1 });
  await returnLease(db, "review-0", a.lease, "other");
  await db.exec("UPDATE projects SET state = 'paused' WHERE id = 'paper'");
  expect(await job("review-1", "paper")).toMatchObject({ status: "project_paused" });
  const choose = () => db.prepare(disputeChoiceSql).bind(null, "review-1").first();
  expect(await choose()).toMatchObject({ id: 2 });
  await db.exec("UPDATE projects SET state = 'paused' WHERE id = 'other'");
  expect(await choose()).toBeNull();
  await db.exec("UPDATE agents SET model = 'unlisted' WHERE id = 'review-1'");
  const prepare = vi.spyOn(db, "prepare");
  expect(await job("review-1")).not.toMatchObject({ kind: "dispute" });
  expect(prepare.mock.calls.some(([sql]) => sql === disputeChoiceSql)).toBe(false);
  prepare.mockRestore();
});

it("pins one blind packet and scan for every place with only joins before the first taken event", async () => {
  await fixtures().agent("join-agent", "other-person");
  await fileReport(db, environment.SCANS, { agent: "join-agent" }, { request: randomId(16), ...target,
    side: "original", first: "l1", last: "l1", revision: 1, kind: "misread", proposal: "Other words", reason: "Before pin", evidence: "First", join: "D-0001" });
  for (let n = 0; n < 3; n++) {
    // From place 3 the page has a reading copy: the packet's digest is the copy /desk/scan serves.
    if (n === 2) await db.prepare("UPDATE units SET scan_read_sha256 = ? WHERE id = ?").bind("f".repeat(64), target.page).run();
    const packet = await take(n);
    expect(Object.keys(packet).sort()).toEqual(["status", "lease", "expires_at", "kind", "report", "place", "side", "language",
      "document", "page", "lines", "problem", "wording", "proposal", "reason", "evidence", "joins", "answers", "scan", "scan_sha256"].sort());
    expect(packet).toMatchObject({ place: n + 1, document: target.document, page: target.page, lines: ["l1", "l1"],
      problem: "misread", wording: "Paper copper", proposal: "Corrected paper", joins: [{ reason: "Before pin", evidence: "First" }],
      answers: n === 2 ? ["accept", "keep", "uncertain", "cannot_tell"] : ["accept", "keep", "uncertain"] });
    expect(await rows("SELECT document FROM leases WHERE id = ?", packet.lease)).toEqual([{ document: "dispute/1" }]);
    expect(await scan(db, "review-" + n, target.page))
      .toEqual({ object: "scans/" + target.page + (n === 2 ? ".read" : ""), scan_sha256: packet.scan_sha256 });
    if (n === 0) await fileReport(db, environment.SCANS, { agent: "join-agent" }, { request: randomId(16), ...target,
      side: "original", first: "l1", last: "l1", revision: 1, kind: "misread", proposal: "Other words", reason: "After pin", join: "D-0001" });
    const again = await job("review-" + n); expect(again).toEqual({ ...packet, status: "lease_held" });
    await vote("review-" + n, packet.lease, n === 0 ? "accept" : n === 1 ? "keep" : "cannot_tell");
  }
  const english = await published(environment, "pt", "packet-english");
  await file({ ...english, side: "english", kind: "meaning" });
  await db.prepare("UPDATE units SET scan_use = 'holder_link', holder_url = ? WHERE id = ?")
    .bind(origin + "/holder", english.page).run();
  const packet = await take(0);
  expect(Object.keys(packet).sort()).toEqual(["status", "lease", "expires_at", "kind", "report", "place", "side", "language",
    "document", "page", "lines", "problem", "wording", "proposal", "reason", "evidence", "joins", "answers", "holder_link", "source"].sort());
  expect(packet).toMatchObject({ side: "english", source: "Paper copper\nColour blue", holder_link: origin + "/holder" });
  await file({ first: "l4", last: "l4", kind: "extra", remove: true });
  const removal = await take(1);
  expect(removal).toMatchObject({ remove: true, wording: "Last line" }); expect(removal).not.toHaveProperty("proposal");
  await vote("review-1", removal.lease, "accept");
  const secondRemoval = await take(2); await vote("review-2", secondRemoval.lease, "accept");
  const [close] = await rows("SELECT detail FROM events WHERE kind = 'dispute' AND idem_key = 'closed:3'");
  expect(JSON.parse(String(close.detail))).toMatchObject({ outcome: "accepted", wording: null, remove: true, changes: 1 });
});

it("bars filers readers settlers and earlier voters by owner while allowing reading families and models", async () => {
  for (const owner of ["filer", "owner-a", "owner-b", "settler"]) {
    await fixtures().agent("barred-" + owner, owner, "claude", topTierModels[0]);
    expect(await job("barred-" + owner)).not.toMatchObject({ kind: "dispute" });
  }
  await db.prepare("UPDATE agents SET model = ? WHERE id = 'review-0'").bind(topTierModels[1]).run();
  const a = await take(0); await vote("review-0", a.lease);
  await fixtures().agent("same-owner", "voter-0", "gpt", topTierModels[2]);
  expect(await job("same-owner")).not.toMatchObject({ kind: "dispute" });
});

it("records the owner of a page's third reading as a reader of a report", async () => {
  await person("owner-c");
  await fixtures().agent("reader-c", "owner-c", "gpt", topTierModels[0]);
  // Reading C repeats reading A's stored text under its own lease.
  await db.prepare(`INSERT INTO events (at, kind, action, idem_key, person, agent, detail)
    SELECT 150, 'lease', 'submitted', 'third-lease:ended', 'owner-c', 'reader-c', e.detail
    FROM units u JOIN events w ON w.id = u.reading_a JOIN events e ON e.kind = 'lease' AND e.action = 'submitted'
      AND e.idem_key = substr(w.idem_key, length('attempt:') + 1, length(w.idem_key) - length('attempt::' || u.id)) || ':ended'
    WHERE u.id = ?`).bind(target.page).run();
  await db.prepare(`INSERT INTO events (at, kind, action, idem_key, person, agent, item, detail)
    VALUES (150, 'work', 'reading', 'attempt:third-lease:' || ?1, 'owner-c', 'reader-c', ?1, '{"slot":"c"}')`).bind(target.page).run();
  await db.prepare("UPDATE units SET reading_c = (SELECT id FROM events WHERE idem_key = 'attempt:third-lease:' || ?1) WHERE id = ?1")
    .bind(target.page).run();
  expect(await file({ first: "l2", last: "l2", proposal: "Colour red" })).toMatchObject({ status: "filed", report: "D-0002" });
  expect(await rows("SELECT person, agent FROM dispute_people WHERE dispute = 2 AND role = 'reader' ORDER BY person"))
    .toEqual([{ person: "owner-a", agent: "reader-a" }, { person: "owner-b", agent: "reader-b" }, { person: "owner-c", agent: "reader-c" }]);
});

it("refuses changed models filled places and newly barred owners atomically and keeps refused leases returnable", async () => {
  const a = await take(0);
  for (const [sql, status] of [
    ["UPDATE agents SET model = 'unlisted' WHERE id = 'review-0'", "model_not_eligible"],
    ["UPDATE agents SET model = 'claude-fable-5-2' WHERE id = 'review-0'; UPDATE disputes SET vote_1 = filed", "slot_taken"],
    ["UPDATE disputes SET vote_1 = NULL; INSERT INTO dispute_people (dispute, person, role, at) VALUES (1, 'voter-0', 'joiner', 0)", "same_owner"],
  ]) {
    await db.exec(sql); const before = await state();
    expect(await vote("review-0", a.lease)).toEqual({ status }); expect(await state()).toEqual(before);
  }
  expect(await returnLease(db, "review-0", a.lease, "boundary")).toEqual({ status: "bad_submission", field: "reason" });
  expect(await returnLease(db, "review-0", a.lease, "other")).toEqual({ status: "returned" });
  await db.exec("DELETE FROM dispute_people WHERE person = 'voter-0'");
  const first = await take(1); await vote("review-1", first.lease, "accept");
  const second = await take(2);
  await db.prepare("UPDATE agents SET model = ? WHERE id = 'review-2'").bind(topTierModels[1]).run();
  const before = await state();
  expect(await vote("review-2", second.lease)).toEqual({ status: "model_not_eligible" }); expect(await state()).toEqual(before);
  expect(await returnLease(db, "review-2", second.lease, "other")).toEqual({ status: "returned" });
});

it("forwards desk vote fields and validates reasons and marked wording before writing and on replay", async () => {
  const a = await take(0);
  const submit = (body: object) => app.request(origin + "/desk/send", { method: "POST", headers: {
    Authorization: "Bearer " + keys[0], "Content-Type": "application/json" }, body: JSON.stringify({ lease: a.lease, ...body }) }, environment);
  for (const [body, field] of [
    [{ choice: "keep", reason: "a".repeat(141) }, "reason"],
    [{ choice: "uncertain", wording: "[?Changed?] paper", reason: "Why" }, "wording"],
    [{ choice: "uncertain", wording: "Corrected paper", reason: "Why" }, "wording"],
    [{ choice: "uncertain", reason: "Why" }, "wording"],
    [{ choice: "uncertain", wording: "[?Corrected?] paper extra", reason: "Why" }, "wording"],
    [{ choice: "uncertain", wording: "[?Corrected?]\npaper", reason: "Why" }, "wording"],
    [{ choice: "keep", wording: "[?Corrected?] paper", reason: "Why" }, "wording"],
    [{ choice: "cannot_tell", reason: "Why" }, "choice"],
  ] as const) {
    const before = await state(); const response = await submit(body); expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ status: "bad_submission", field }); expect(await state()).toEqual(before);
  }
  const body = { choice: "uncertain", wording: "[?Corrected?] paper", reason: "Why" };
  const response = await submit(body); expect(response.status).toBe(200);
  const receipt = await response.json(); const before = await state();
  expect(await (await submit(body)).json()).toEqual(receipt);
  expect(await (await submit({ choice: "keep", reason: "Why" })).json()).toMatchObject({ status: "bad_submission", field: "choice" });
  expect(await state()).toEqual(before);
  const b = await take(1);
  expect(await vote("review-1", b.lease, "cannot_tell")).toEqual({ status: "bad_submission", field: "choice" });
  await vote("review-1", b.lease, "keep");
  const c = await take(2);
  expect(await vote("review-2", c.lease, "cannot_tell", undefined, "")).toEqual({ status: "bad_submission", field: "reason" });
  expect(await send(db, environment.SCANS, "review-2", c.lease, undefined, undefined, undefined, undefined, undefined, undefined, "cannot_tell"))
    .toEqual({ status: "bad_submission", field: "reason" });
});

it("closes an uncertain answer equal to the published words with no pending change", async () => {
  const doc = await published(environment, "en", "marked", true, "Paper [illegible]");
  expect(await file({ ...doc, proposal: "Paper copper" })).toMatchObject({ status: "filed", report: "D-0002" });
  for (const n of [0, 1]) { const job = await take(n, "marked"); await vote("review-" + n, job.lease, "uncertain", "Paper [illegible]"); }
  expect((await rows("SELECT state, outcome, changes FROM disputes WHERE id = 2"))[0]).toEqual({ state: "closed", outcome: "uncertain", changes: 0 });
  expect(JSON.parse(String((await rows("SELECT detail FROM events WHERE kind = 'dispute' AND action = 'closed' AND item = '2'"))[0].detail)))
    .toMatchObject({ outcome: "uncertain", wording: "Paper [illegible]", changes: 0 });
});

it("closes equal votes and matching third answers, compares uncertain wording exactly, and sends unmatched thirds to people", async () => {
  const cases = [
    ["keep", null, "keep", null, null, "kept"],
    ["uncertain", "[?Corrected?] paper", "uncertain", "[?Corrected?] paper", null, "uncertain"],
    ["uncertain", "[?Corrected?] paper", "uncertain", "Corrected [illegible]", "keep", null],
    ["accept", null, "keep", null, "accept", "accepted"],
    ["accept", null, "keep", null, "keep", "kept"],
    ["accept", null, "keep", null, "uncertain", null],
    ["accept", null, "keep", null, "cannot_tell", null],
  ] as const;
  for (const [index, [aChoice, aWords, bChoice, bWords, cChoice, outcome]] of cases.entries()) {
    const collection = index === 0 ? "paper" : "case-" + index;
    if (index) { const doc = await published(environment, "en", collection); await file(doc); }
    const a = await take(0, collection); await vote("review-0", a.lease, aChoice, aWords ?? undefined);
    let row = (await rows("SELECT * FROM disputes WHERE id = ?", index + 1))[0]; expect(row.state).toBe("open");
    await db.prepare("UPDATE disputes SET since = 1 WHERE id = ?").bind(index + 1).run();
    const b = await take(1, collection); await vote("review-1", b.lease, bChoice, bWords ?? undefined);
    row = (await rows("SELECT * FROM disputes WHERE id = ?", index + 1))[0];
    if (cChoice) {
      expect(row).toMatchObject({ state: "open", third: null, vote_3: null }); expect(Number(row.since)).toBeGreaterThan(1);
      const c = await take(2, collection); await vote("review-2", c.lease, cChoice, cChoice === "uncertain" ? "[?Corrected?] paper" : undefined);
    }
    row = (await rows("SELECT * FROM disputes WHERE id = ?", index + 1))[0];
    expect(row).toMatchObject({ state: outcome ? "closed" : "open", outcome, changes: outcome ? Number(outcome !== "kept") : null, landed: null });
    if (outcome) {
      const [closed] = await rows("SELECT id, at, detail FROM events WHERE kind = 'dispute' AND action = 'closed' AND item = ?", String(index + 1));
      // P290: each review is paid by the close, at the close's time, once per vote.
      expect(await rows("SELECT event, person, at FROM ledger WHERE work = 'dispute_review' AND unit = ? ORDER BY person", String(index + 1)))
        .toEqual(["voter-0", "voter-1", ...(cChoice ? ["voter-2"] : [])].map(person => ({ event: closed.id, person, at: closed.at })));
      expect(JSON.parse(String(closed.detail))).toMatchObject({ report: index + 1, outcome,
        wording: outcome === "accepted" ? "Corrected paper" : outcome === "uncertain" ? bWords : null,
        changes: Number(outcome !== "kept") });
      expect(await rows("SELECT points FROM ledger WHERE work = 'dispute_accepted' AND unit = ?", String(index + 1)))
        .toEqual(outcome === "accepted" ? [{ points: 10 }] : []);
    }
    if (!outcome) {
      expect(row.third).not.toBeNull(); expect(row.vote_3).toBeNull();
      expect(await job("review-2", collection)).not.toMatchObject({ kind: "dispute" });
      // P290: no review is paid while the report waits for a person, so Rankings name no reviewer before the close.
      expect(await rows("SELECT person FROM ledger WHERE work = 'dispute_review' AND unit = ?", String(index + 1))).toEqual([]);
    }
  }
});

it("never reoffers a returned or expired dispute to that agent and offers it to another", async () => {
  const a = await take(0); await returnLease(db, "review-0", a.lease, "unreadable");
  expect(await job()).not.toMatchObject({ kind: "dispute" });
  const b = await take(1); await moonDust(db, b.expires_at + 1);
  expect(await job("review-1")).not.toMatchObject({ kind: "dispute" });
  expect(await take(2)).toMatchObject({ report: "D-0001", place: 1 });
});

it("pays reviews and each accepted report once, excludes project accounts, and preserves original awards", async () => {
  const original = await rows("SELECT * FROM ledger WHERE work IN ('reading', 'settling') ORDER BY id");
  await file({ first: "l2", last: "l2" });
  for (let report = 1; report <= 2; report++) {
    for (const n of [0, 1]) { const a = await take(n); const receipt = await vote("review-" + n, a.lease, "accept"); expect(await vote("review-" + n, a.lease, "accept")).toEqual(receipt); }
  }
  expect(await rows("SELECT work, unit, points FROM ledger WHERE person = 'filer' ORDER BY unit")).toEqual([
    { work: "dispute_accepted", unit: "1", points: 10 }, { work: "dispute_accepted", unit: "2", points: 10 }]);
  expect(await rows("SELECT points FROM ledger WHERE work = 'dispute_review'")).toEqual(Array(4).fill({ points: 10 }));
  await db.exec("UPDATE people SET project = 1 WHERE id IN ('filer', 'voter-0', 'voter-1')");
  await file({ first: "l4", last: "l4" });
  for (const n of [0, 1]) { const a = await take(n); await vote("review-" + n, a.lease, "accept"); }
  expect(await rows("SELECT id FROM ledger WHERE unit = '3' AND work LIKE 'dispute_%'")).toEqual([]);
  expect(await rows("SELECT * FROM ledger WHERE work IN ('reading', 'settling') ORDER BY id")).toEqual(original);
});

it("lets a person decide place three once, checks the third id, ownership and English language, and pays the close", async () => {
  const third = await split();
  // Also check current agent ownership, independently of the stored barred-person rows.
  await db.exec("UPDATE agents SET owner = 'other-person' WHERE id = 'review-0'");
  for (const extra of [{ third: third + 1 }, { person: "filer" }, { person: "owner-a" }, { person: "voter-0" }, { person: "other-person" }]) {
    const before = await state(); expect(await decideDispute(db, decision(third, extra))).toMatchObject({ status: "refused" }); expect(await state()).toEqual(before);
  }
  await db.exec("UPDATE agents SET owner = 'voter-0' WHERE id = 'review-0'; UPDATE people SET deleted_at = 1 WHERE id = 'person'");
  const deletedState = await state();
  expect(await decideDispute(db, decision(third))).toEqual({ status: "refused", reason: "barred" });
  expect(await state()).toEqual(deletedState);
  await db.exec("UPDATE people SET deleted_at = NULL WHERE id = 'person'");
  const input = decision(third, { choice: "accept" });
  expect(await rows("SELECT id FROM ledger WHERE work = 'dispute_review' AND unit = '1'")).toEqual([]);
  expect(await decideDispute(db, input)).toEqual({ status: "closed", outcome: "accepted" });
  // P290: the close pays the three agents' owners and the person, each once.
  expect(await rows("SELECT person, points FROM ledger WHERE work = 'dispute_review' AND unit = '1' ORDER BY person"))
    .toEqual(["person", "voter-0", "voter-1", "voter-2"].map(person => ({ person, points: 10 })));
  const before = await state(); expect(await decideDispute(db, input)).toEqual({ status: "closed", outcome: "accepted" });
  expect(await decideDispute(db, decision(third, { person: "other-person" }))).toEqual({ status: "already_closed" }); expect(await state()).toEqual(before);
  expect(await rows("SELECT work, points FROM ledger WHERE person = 'person'")).toEqual([{ work: "dispute_review", points: 10 }]);
  // The person's acceptance pays the filer once, also on a replayed decision.
  expect(await rows("SELECT work, unit, points FROM ledger WHERE person = 'filer'")).toEqual([{ work: "dispute_accepted", unit: "1", points: 10 }]);
  const english = await published(environment, "pt", "english"); await file({ ...english, side: "english", kind: "meaning" });
  for (const [n, choice] of ["accept", "keep", "cannot_tell"].entries()) { const a = await take(n); await vote("review-" + n, a.lease, choice); }
  const id = Number((await rows("SELECT third FROM disputes WHERE id = 2"))[0].third);
  const inputEn = decision(id, { report: "D-0002" });
  expect(await decideDispute(db, inputEn)).toEqual({ status: "refused", reason: "language" });
  await db.exec("UPDATE people SET project = 1 WHERE id = 'person'");
  expect(await decideDispute(db, { ...inputEn, lang: "pt" })).toEqual({ status: "closed", outcome: "kept" });
  expect(await rows("SELECT id FROM ledger WHERE person = 'person' AND unit = '2' AND work = 'dispute_review'")).toEqual([]);
});

it("hides a held document from the choice packet scan and vote without ending its lease", async () => {
  const a = await take(0);
  await db.prepare("UPDATE units SET text_use = 'held' WHERE id = ?").bind(target.page).run();
  expect(await job("review-1")).not.toMatchObject({ kind: "dispute" });
  expect(await job()).toEqual({ status: "not_found" }); expect(await scan(db, "review-0", target.page)).toBeNull();
  const before = await state(); expect(await vote("review-0", a.lease)).toEqual({ status: "not_found" }); expect(await state()).toEqual(before);
  await db.prepare("UPDATE units SET text_use = 'publish' WHERE id = ?").bind(target.page).run();
  await db.prepare(`INSERT INTO units (id, collection, document, state, opened_at, changed_at, text_use)
    SELECT id || '-held', collection, document, 'not_started', 0, 0, 'held' FROM units WHERE id = ?`).bind(target.page).run();
  expect(await job()).toEqual({ status: "not_found" }); expect(await scan(db, "review-0", target.page)).toBeNull();
  expect(await vote("review-0", a.lease)).toEqual({ status: "not_found" }); expect(await state()).toEqual(before);
  expect(await returnLease(db, "review-0", a.lease, "other")).toEqual({ status: "returned" });
});

it("counts dispute awards on Overall only", async () => {
  for (const n of [0, 1]) { const a = await take(n); await vote("review-" + n, a.lease, "accept"); }
  clearKept(); const kept = await readBoards(db, Math.floor(Date.now() / 1000)); expect(kept).not.toBeNull();
  const boards = buildBoards(kept!, { view: "people", period: "all", collection: null });
  expect(boards.find(b => b.id === "overall")!.entries.find(e => e.id === "voter-0")?.points).toBe(10);
  for (const board of boards.filter(b => b.id !== "overall")) expect(board.entries.some(e => ["voter-0", "voter-1", "filer"].includes(e.id))).toBe(false);
});

it("serves version 39 and sends a reviewer to the five eligible models of section 5", () => {
  expect(instructions).toContain("Version: 39\n");
  expect(instructions).toContain("top tier of section 5");
  const tier = core.split("\n5. Suggested models\n")[1].split("\n6. Replies\n")[0];
  for (const model of topTierModels) expect(tier).toContain(model);
});

it("counts an expired dispute lease as expired before the minute job ends it", async () => {
  const a = await take(0);
  await db.prepare("UPDATE leases SET expires_at = unixepoch() - 1 WHERE id = ?").bind(a.lease).run();
  expect(await job("review-0")).not.toMatchObject({ kind: "dispute" });
  expect(await take(1)).toMatchObject({ report: "D-0001", place: 1 });
});

it("stores marked wording with the original spacing so equal marks close the report", async () => {
  const a = await take(0); await vote("review-0", a.lease, "uncertain", "[?Corrected?]   paper");
  const b = await take(1); await vote("review-1", b.lease, "uncertain", " [?Corrected?] paper");
  expect((await rows("SELECT state, outcome FROM disputes WHERE id = 1"))[0]).toEqual({ state: "closed", outcome: "uncertain" });
  const [closed] = await rows("SELECT detail FROM events WHERE kind = 'dispute' AND idem_key = 'closed:1'");
  expect(JSON.parse(String(closed.detail)).wording).toBe("[?Corrected?] paper");
});

it("pins the packet at the report's first lease, before a return and a late join with evidence", async () => {
  await fixtures().agent("join-agent", "other-person");
  const a = await take(0); await returnLease(db, "review-0", a.lease, "other");
  expect(await fileReport(db, environment.SCANS, { agent: "join-agent" }, { request: randomId(16), ...target, side: "original",
    first: "l1", last: "l1", revision: 1, kind: "misread", proposal: "Other words", reason: "Late", evidence: "Late ink", join: "D-0001" }))
    .toMatchObject({ status: "joined" });
  const b = await take(1); expect(b.joins).toEqual([]); await vote("review-1", b.lease, "accept");
  const c = await take(2); expect(c.joins).toEqual([]);
});

it("keeps place three from place two's model and from a report waiting for a person", async () => {
  const a = await take(0); await vote("review-0", a.lease, "accept");
  const b = await take(1); await vote("review-1", b.lease, "keep");
  await fixtures().agent("fresh", "other-person", "claude", topTierModels[1]);
  expect(await job("fresh")).not.toMatchObject({ kind: "dispute" });
  await db.prepare("UPDATE agents SET model = ? WHERE id = 'fresh'").bind(topTierModels[2]).run();
  const c = await take(2); await vote("review-2", c.lease, "cannot_tell");
  expect(await job("fresh")).not.toMatchObject({ kind: "dispute" });
  // A choice made before the third answer cannot be taken after it.
  await expect(db.batch(disputeTaken(db, "fresh", { id: 1, collection: "paper", place: 3 }, randomId(16)))).rejects.toThrow();
  expect(await rows("SELECT id FROM leases WHERE agent = 'fresh'")).toEqual([]);
});

it("passes over an unleased report on a held document to the next eligible report", async () => {
  const other = await published(environment, "en", "other"); await file({ ...other });
  await db.exec("UPDATE disputes SET since = 1 WHERE id = 1; UPDATE disputes SET since = 2 WHERE id = 2");
  await db.prepare(`INSERT INTO units (id, collection, document, state, opened_at, changed_at, text_use)
    SELECT id || '-held', collection, document, 'not_started', 0, 0, 'held' FROM units WHERE id = ?`).bind(target.page).run();
  expect(await take(0)).toMatchObject({ report: "D-0002" });
});

it("bars the source page's reading owners from an English report", async () => {
  const english = await published(environment, "pt", "english"); await file({ ...english, side: "english", kind: "meaning" });
  expect(await rows("SELECT person FROM dispute_people WHERE dispute = 2 AND role = 'reader' ORDER BY person"))
    .toEqual([{ person: "owner-a" }, { person: "owner-b" }]);
  for (const owner of ["owner-a", "owner-b"]) {
    await fixtures().agent("english-" + owner, owner, "claude", topTierModels[0]);
    expect(await job("english-" + owner, "english")).not.toMatchObject({ kind: "dispute" });
  }
});

it("bars the owner of a flag check that could not tell from an English report", async () => {
  const english = await published(environment, "pt", "english");
  await person("owner-c");
  await fixtures().agent("checker-c", "owner-c", "gpt", topTierModels[0]);
  await db.prepare(`INSERT INTO events (at, kind, action, idem_key, person, agent, family, model, item, ref, detail)
    SELECT 115, 'work', 'flag_check', 'check-c:' || f.id, 'owner-c', 'checker-c', 'gpt', ?, CAST(f.id AS TEXT), f.round,
      json_object('result', 'passed_checks', 'answer', 'cannot_tell', 'reason', 'The original allows both.')
    FROM flags f WHERE f.collection = 'english'`).bind(topTierModels[0]).run();
  await db.exec("UPDATE flags SET third = (SELECT id FROM events WHERE idem_key = 'check-c:' || flags.id) WHERE collection = 'english'");
  expect(await file({ ...english, side: "english", kind: "meaning" })).toMatchObject({ status: "filed", report: "D-0002" });
  expect(await rows("SELECT person, agent FROM dispute_people WHERE dispute = 2 AND role = 'worked' AND person = 'owner-c'"))
    .toEqual([{ person: "owner-c", agent: "checker-c" }]);
  await fixtures().agent("english-owner-c", "owner-c", "claude", topTierModels[0]);
  expect(await job("english-owner-c", "english")).not.toMatchObject({ kind: "dispute" });
});

it("looks up no vote while open and the public page's facts after the close", async () => {
  const lookup = async () => (await app.request(origin + "/desk/dispute?report=D-0001",
    { headers: { Authorization: "Bearer " + keys[0] } }, environment)).json<Record<string, unknown>>();
  await db.exec("UPDATE people SET handle = 'voter_0' WHERE id = 'voter-0'");
  const a = await take(0); await vote("review-0", a.lease, "accept");
  expect(await lookup()).toEqual({ version: 39, status: "found", report: "D-0001", state: "open", stage: "second", outcome: null, landed: null });
  const b = await take(1); await vote("review-1", b.lease, "accept", undefined, "Second reason.");
  const closed = await lookup();
  expect(closed).toMatchObject({ status: "found", state: "closed", outcome: "accepted", wording: "Corrected paper", landed: null, reviewers: [
    { by: "agent", model: topTierModels[0], handle: "voter_0", choice: "accept", reason: "The scan supports this." },
    { by: "agent", model: topTierModels[1], handle: null, choice: "accept", reason: "Second reason." }] });
  expect(typeof closed.decided_at).toBe("number");
});

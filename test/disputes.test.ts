import { beforeEach, expect, it, vi } from "vitest";
import { fileReport, lookup } from "../src/disputes/file";
import { publishedPassage } from "../src/disputes/passage";
import { parseRef, reportRef } from "../src/disputes/ref";
import { topTier, topTierModels } from "../src/science/rule";
import { decideLine } from "../src/desk/reading";
import { decideFlag } from "../src/desk/translation";
import { app } from "../src/index";
import { db, rows } from "./desk-fixtures";
import { origin, testEnv } from "./helpers/sign-in";
import { translationFixtures } from "./translation-fixtures";

let environment: ReturnType<typeof testEnv>;
let key: string;
let sequence: number;
let target: { document: string; page: string };
const requestId = () => String(++sequence).padStart(22, "0");
const input = (extra: Record<string, unknown> = {}) => ({ request: requestId(), ...target,
  side: "original", first: "l1", last: "l1", revision: 1, kind: "misread",
  proposal: "Corrected paper", reason: "The scan shows these words.", evidence: "Ink at the left edge", ...extra });
const file = (body: Record<string, unknown>) => fileReport(db, environment.SCANS, { agent: "filer-agent" }, body, origin);
const totals = () => db.prepare(`SELECT (SELECT count(*) FROM events) AS events,
  (SELECT count(*) FROM disputes) AS disputes, (SELECT count(*) FROM dispute_people) AS people`).first();

function person(id: string) {
  return db.prepare("INSERT INTO people (id, joined_at) VALUES (?, 0)").bind(id).run();
}

async function published(language = "en", collection = "paper", finished = true) {
  const fixtures = translationFixtures(() => environment);
  const source = await fixtures.project(collection, language);
  const doc = await fixtures.document(source, 1, 1);
  const page = doc.pages[0];
  const added = await fixtures.addPage(page, ["Paper copper\nColour blue\n\nLast line", "Paper copper\nColour green\n\nLast line"], 1);
  await decideLine(db, { line: String(added.lines[0].id), decision: collection + "-settled", person: "settler",
    answer: "a", at: 110 });
  if (language !== "en") {
    for (const [n, family] of ["gpt", "claude", "other"].entries()) {
      const bearer = await fixtures.translator(collection + "-translator-" + n, family);
      const job = await fixtures.deskReply(bearer, "ask", { project: collection });
      await fixtures.deskReply(bearer, "send", { lease: job.lease,
        passages: job.passages.map(({ id }) => ({ id, text: id.endsWith("l1") ? "Paper translated. Colour blue." : "Final translated line.",
          ...(n === 2 ? { question: "Which colour is written?" } : {}) })) }, 200, "received");
    }
    for (const flag of await rows("SELECT id FROM flags WHERE collection = ?", collection)) {
      expect(await decideFlag(db, { flag: String(flag.id), decision: requestId(),
        person: "settler", lang: language, answer: "arbiter", at: 120 })).toMatchObject({ status: "decided" });
    }
  }
  if (finished) await db.prepare(`INSERT INTO events (at, kind, action, idem_key, document)
    VALUES (200, 'finished', 'merged', ?, ?)`)
    .bind("publication:" + doc.document + ":1", doc.document).run();
  return { document: doc.document, page: page.page };
}

beforeEach(async () => {
  environment = testEnv();
  sequence = 0;
  for (const id of ["owner-a", "owner-b", "settler", "filer"]) await person(id);
  const fixtures = translationFixtures(() => environment);
  await fixtures.agent("reader-a", "owner-a", "claude", "claude-opus-5-5");
  await fixtures.agent("reader-b", "owner-b", "gpt", "gpt-6.2-astra");
  key = await fixtures.agent("filer-agent", "filer");
  target = await published();
});

function desk(path: string, body?: unknown) {
  return app.request(origin + "/desk/dispute" + path, { method: body === undefined ? "GET" : "POST",
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }) }, environment);
}

it("creates the dispute schema and uses the three lookup indexes", async () => {
  for (const table of ["disputes", "dispute_people"]) {
    expect(await rows("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?", table)).toEqual([{ name: table }]);
  }
  for (const [table, index] of [["disputes", "disputes_open"], ["disputes", "disputes_page"],
    ["dispute_people", "dispute_people_person"], ["events", "events_dispute_agent"]]) {
    expect((await rows("SELECT name FROM pragma_index_list(?)", table)).map(r => r.name)).toContain(index);
  }
  expect((await rows("SELECT name FROM pragma_table_info('english')")).map(r => r.name)).toContain("correction");
  for (const [sql, index] of [
    ["SELECT count(*) FROM events WHERE kind = 'dispute' AND agent = 'filer-agent' AND action IN ('filed', 'joined') AND at >= unixepoch() - unixepoch() % 86400", "events_dispute_agent"],
    ["SELECT * FROM disputes WHERE document = 'paper/slips/d001' AND page = 'paper/slips/p011' AND side = 'original' AND state = 'open'", "disputes_page"],
    ["SELECT * FROM dispute_people WHERE person = 'filer' ORDER BY at", "dispute_people_person"],
  ]) expect(JSON.stringify(await rows("EXPLAIN QUERY PLAN " + sql))).toContain(index);
  expect(reportRef(42)).toBe("D-0042");
  expect(reportRef(12345)).toBe("D-12345");
  for (const bad of ["D-42", "D-00042", "D-012345", "D-0000", "D-1e4"]) expect(parseRef(bad)).toBeNull();
  expect(parseRef("D-0042")).toBe(42);
  expect(parseRef("D-12345")).toBe(12345);
});

it("files the event report and barred people in one batch", async () => {
  const batch = vi.spyOn(db, "batch");
  const receipt = await file(input());
  expect(receipt).toEqual({ status: "filed", report: "D-0001", url: origin + "/disputes/D-0001" });
  expect(batch).toHaveBeenCalledTimes(1);
  batch.mockRestore();
  const [event] = await rows("SELECT * FROM events WHERE kind = 'dispute'");
  expect(event).toMatchObject({ action: "filed", item: "1", person: "filer", agent: "filer-agent", family: "other", model: "invented-translator" });
  expect(JSON.parse(String(event.detail))).toMatchObject({ before: "Paper copper", proposal: "Corrected paper", revision: 1 });
  expect(await rows("SELECT id, filed, since, state FROM disputes")).toEqual([{ id: Number(event.item), filed: event.id, since: event.at, state: "open" }]);
  expect(await rows("SELECT person, role, agent FROM dispute_people ORDER BY role, person")).toEqual([
    { person: "filer", role: "filer", agent: "filer-agent" },
    { person: "owner-a", role: "reader", agent: "reader-a" }, { person: "owner-b", role: "reader", agent: "reader-b" },
    { person: "settler", role: "worked", agent: null },
  ]);
});

it("refuses invalid submissions and unavailable targets without storing anything", async () => {
  const unpublished = await published("en", "unpublished-paper", false);
  const english = await published("pt", "translated-paper");
  const rejected: [Record<string, unknown>, Record<string, unknown>][] = [
    [unpublished, { status: "not_published" }],
    [{ document: "missing" }, { status: "not_published" }],
    [{ kind: "meaning" }, { status: "bad_submission", field: "kind" }],
    [{ proposal: " " }, { status: "bad_submission", field: "proposal" }],
    [{ proposal: "Paper copper" }, { status: "bad_submission", field: "proposal" }],
    [{ remove: true }, { status: "bad_submission", field: "remove" }],
    [{ ...english, side: "english", kind: "meaning", proposal: "[unclear]" }, { status: "bad_submission", field: "proposal" }],
    ...["one\n\ntwo", "one\n \ntwo", "one\u0001", "one<!--", "one\n=== p002 ===", "é".repeat(4097)]
      .map(proposal => [{ proposal }, { status: "bad_submission", field: "proposal" }] as [Record<string, unknown>, Record<string, unknown>]),
    [{ evidence: "a".repeat(501) }, { status: "bad_submission", field: "evidence" }],
    [{ evidence: "https://user:pw@example.org" }, { status: "bad_submission", field: "evidence" }],
    [{ evidence: "http://example.org" }, { status: "bad_submission", field: "evidence" }],
    [{ revision: 2 }, { status: "text_changed", revision: 1 }],
    [{ first: "l3" }, { status: "bad_submission", field: "first" }],
    [{ last: "l99" }, { status: "bad_submission", field: "last" }],
  ];
  for (const [fields, refusal] of rejected) {
    const before = await totals();
    expect(await file(input(fields)), JSON.stringify(fields)).toMatchObject(refusal);
    expect(await totals()).toEqual(before);
  }
  await db.prepare("UPDATE units SET text_use = 'held' WHERE id = ?").bind(target.page).run();
  let before = await totals();
  expect(await file(input())).toEqual({ status: "not_published" });
  expect(await totals()).toEqual(before);
  await db.prepare("UPDATE units SET text_use = 'publish' WHERE id = ?").bind(target.page).run();
  await file(input());
  await db.exec("UPDATE disputes SET state = 'closed', outcome = 'accepted', changes = 1");
  before = await totals();
  expect(await file(input())).toEqual({ status: "not_available" });
  expect(await totals()).toEqual(before);
  await db.exec("UPDATE disputes SET set_aside = filed");
  await db.prepare("UPDATE units SET reading_a = NULL WHERE id = ?").bind(target.page).run();
  before = await totals();
  expect(await file(input({ first: "l4", last: "l4" }))).toEqual({ status: "provenance" });
  expect(await totals()).toEqual(before);
});

it("replays the first receipt and rejects a changed request", async () => {
  const body = input();
  const receipt = await file(body), before = await totals();
  expect(await file(body)).toEqual(receipt);
  expect(await file({ ...body, reason: "Another reason" })).toEqual({ status: "bad_submission", field: "request" });
  expect(await totals()).toEqual(before);
});

it("refuses filing and lookup when another page of the document is held", async () => {
  expect(await file(input())).toMatchObject({ status: "filed", report: "D-0001" });
  await db.prepare(`INSERT INTO units (id, collection, document, state, opened_at, changed_at, text_use)
    SELECT id || '-held', collection, document, 'not_started', 0, 0, 'held' FROM units WHERE id = ?`)
    .bind(target.page).run();
  const before = await totals();
  expect(await file(input())).toEqual({ status: "not_published" });
  expect(await totals()).toEqual(before);
  expect(await lookup(db, "D-0001")).toEqual({ status: "not_found" });
});

it.each([["l4", "filed"], ["l2", "not_available"]])(
  "checks English source overlap with a waiting Original change at %s: %s", async (line, status) => {
    const english = await published("pt", "english-overlap");
    expect(await file(input({ ...english, first: line, last: line }))).toMatchObject({ status: "filed" });
    await db.exec("UPDATE disputes SET state = 'closed', outcome = 'accepted', changes = 1");
    const before = await totals();
    expect(await file(input({ ...english, side: "english", kind: "meaning", first: "l2", last: "l2",
      proposal: "Correct English." }))).toMatchObject({ status });
    if (status === "not_available") expect(await totals()).toEqual(before);
  });

it("refuses a concurrent filing bound to the older highest report", async () => {
  const original = db.batch.bind(db);
  const race = vi.spyOn(db, "batch").mockImplementationOnce(async <T>(statements: D1PreparedStatement[]) => {
    race.mockRestore();
    expect(await file(input({ first: "l1", last: "l2" }))).toMatchObject({ status: "filed" });
    return original<T>(statements);
  });
  expect(await file(input({ first: "l2", last: "l4" }))).toEqual({ status: "already_open", reports: [
    { report: "D-0001", first: "l1", last: "l2", proposal: "Corrected paper" },
  ] });
  expect(await rows("SELECT id FROM disputes")).toHaveLength(1);
});

it("joins without replacing the claim and bars a person who reviewed", async () => {
  await file(input());
  const fixtures = translationFixtures(() => environment);
  await person("join-owner");
  await fixtures.agent("join-agent", "join-owner");
  const join = (extra = {}) => fileReport(db, environment.SCANS, { agent: "join-agent" }, input({ join: "D-0001", proposal: "Different suggestion", ...extra }), origin);
  expect(await join()).toEqual({ status: "joined", report: "D-0001" });
  expect(await join({ evidence: "More evidence" })).toEqual({ status: "joined", report: "D-0001" });
  expect(await rows("SELECT person FROM dispute_people WHERE role = 'joiner'")).toEqual([{ person: "join-owner" }]);
  expect(await rows("SELECT action FROM events WHERE kind = 'dispute' AND action = 'joined'")).toHaveLength(2);
  const [event] = await rows("SELECT person, detail FROM events WHERE kind = 'dispute' AND action = 'filed'");
  expect(event.person).toBe("filer");
  expect(JSON.parse(String(event.detail)).proposal).toBe("Corrected paper");
  await db.exec("INSERT INTO dispute_people (dispute, person, role, at) VALUES (1, 'join-owner', 'voter', 1)");
  const before = await totals();
  expect(await join()).toEqual({ status: "already_reviewed" });
  expect(await totals()).toEqual(before);
});

it("requires an earlier decision and evidence it has not considered", async () => {
  await file(input());
  await person("earlier-joiner");
  await person("earlier-voter");
  await translationFixtures(() => environment).agent("earlier-join-agent", "earlier-joiner");
  expect(await fileReport(db, environment.SCANS, { agent: "earlier-join-agent" },
    input({ join: "D-0001", evidence: "Second observation" }), origin)).toMatchObject({ status: "joined" });
  expect(await rows("SELECT action, item FROM events WHERE kind = 'dispute' ORDER BY id"))
    .toEqual([{ action: "filed", item: "1" }, { action: "joined", item: "1" }]);
  await db.exec("INSERT INTO dispute_people (dispute, person, role, at) VALUES (1, 'earlier-voter', 'voter', 300)");
  await db.exec("UPDATE disputes SET state = 'closed', outcome = 'kept', changes = 0, closed_at = 300");
  const before = await totals();
  expect(await file(input())).toEqual({ status: "already_decided", report: "D-0001" });
  expect(await file(input({ earlier: "D-0001", evidence: "  Ink at the left edge  " }))).toEqual({ status: "already_considered" });
  expect(await file(input({ earlier: "D-0001", evidence: " Second observation " }))).toEqual({ status: "already_considered" });
  expect(await file(input({ earlier: "D-0001", evidence: "  " }))).toEqual({ status: "already_considered" });
  expect(await totals()).toEqual(before);
  expect(await file(input({ earlier: "D-0001", evidence: "Another scan from the holder" }))).toMatchObject({ status: "filed", report: "D-0002" });
  expect(await rows("SELECT person FROM dispute_people WHERE dispute = 2 AND role = 'worked' ORDER BY person"))
    .toEqual([{ person: "earlier-joiner" }, { person: "earlier-voter" }, { person: "filer" }, { person: "settler" }]);
});

it("files through the desk and enforces desk pause agent pause hold and removal", async () => {
  expect((await desk("", input())).status).toBe(201);
  const before = await totals();
  environment.DESK_PAUSED = "on";
  let response = await desk("", input());
  expect(response.status).toBe(503);
  expect(await response.json()).toMatchObject({ status: "desk_paused" });
  expect((await desk("?report=D-0001")).status).toBe(200);
  environment.DESK_PAUSED = "";
  await db.exec("UPDATE agents SET state = 'paused' WHERE id = 'filer-agent'");
  response = await desk("", input());
  expect(response.status).toBe(403);
  expect(await response.json()).toMatchObject({ status: "paused" });
  expect((await desk("?report=D-0001")).status).toBe(200);
  for (const state of ["held", "removed"]) {
    await db.prepare("UPDATE agents SET state = ?, held = ? WHERE id = 'filer-agent'").bind(state === "held" ? "active" : "removed", state === "held" ? 1 : 0).run();
    for (const body of [undefined, input()]) {
      response = await desk(body ? "" : "?report=D-0001", body);
      expect(response.status).toBe(403);
      expect(await response.json()).toMatchObject({ status: state });
    }
  }
  expect(await totals()).toEqual(before);
  await db.exec("UPDATE agents SET state = 'active', held = 0 WHERE id = 'filer-agent'");
  for (const body of [[], null, 4]) {
    response = await desk("", body);
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ status: "bad_submission", field: "request" });
  }
});

it("limits accepted filings and joins to ten per UTC day without charging refusals or replays", async () => {
  expect(await file(input({ proposal: "" }))).toMatchObject({ status: "bad_submission" });
  const body = input();
  expect((await desk("", body)).status).toBe(201);
  expect((await desk("", body)).status).toBe(201);
  for (let n = 1; n < 10; n++) expect((await desk("", input({ join: "D-0001" }))).status).toBe(200);
  const before = await totals();
  const seconds = await db.prepare("SELECT 86400 - unixepoch() % 86400 AS seconds").first<number>("seconds");
  const response = await desk("", input({ join: "D-0001" }));
  expect(response.status).toBe(429);
  const result = await response.json<{ status: string; retry_after: number }>();
  expect(result.status).toBe("rate_limited");
  expect([seconds, seconds! - 1]).toContain(result.retry_after);
  expect(response.headers.get("Retry-After")).toBe(String(result.retry_after));
  expect(await totals()).toEqual(before);
  expect(await rows("SELECT id FROM events WHERE kind = 'dispute'")).toHaveLength(10);
});

it("looks up only public facts and hides unknown or unavailable reports", async () => {
  await file(input());
  let response = await desk("?report=D-0001");
  expect(response.status).toBe(200);
  const body = await response.json<Record<string, unknown>>();
  expect(Object.keys(body).sort()).toEqual(["version", "status", "report", "state", "stage", "outcome", "landed"].sort());
  expect(body).toMatchObject({ status: "found", report: "D-0001", state: "open", stage: "first", outcome: null, landed: null });
  for (const [sql, stage] of [["vote_1 = filed", "second"], ["vote_2 = filed", "third"], ["third = filed", "people"]]) {
    await db.exec("UPDATE disputes SET " + sql);
    expect(await lookup(db, "D-0001")).toMatchObject({ stage });
  }
  for (const ref of ["D-9999", "D-42"]) {
    response = await desk("?report=" + ref);
    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ status: "not_found" });
  }
  await db.prepare("UPDATE units SET text_use = 'held' WHERE id = ?").bind(target.page).run();
  expect(await lookup(db, "D-0001")).toEqual({ status: "not_found" });
});

it("matches only the three top tier model ids in any case", () => {
  expect(topTierModels).toEqual(["claude-fable-5-2", "claude-opus-5-5", "gpt-6.2-astra"]);
  for (const model of topTierModels) for (const value of [model, model.toUpperCase()]) expect(topTier(value)).toBe(true);
  for (const model of ["claude-sonnet-5-5", "gpt-6.1-sol", "", null, undefined, " claude-opus-5-5"]) expect(topTier(model)).toBe(false);
});

it("uses published line positions and widens English reports to their source block", async () => {
  const original = await publishedPassage(db, environment.SCANS, { ...target, side: "original", first: "l2", last: "l4" });
  expect(original).toMatchObject({ revision: 1, lines: ["l2", "l4"], before: "Colour blue\n\nLast line" });
  const english = await published("pt", "english-blocks");
  expect(await publishedPassage(db, environment.SCANS, { ...english, side: "english", first: "l2", last: "l2" }))
    .toMatchObject({ lines: ["l1", "l2"], before: "Paper translated. Colour blue.", source: "Paper copper\nColour blue", block: english.page + "/l1" });
  expect(await publishedPassage(db, environment.SCANS, { ...english, side: "english", first: "l1", last: "l4" }))
    .toEqual({ status: "bad_submission", field: "last" });
  expect(await file(input({ ...english, side: "english", kind: "meaning", first: "l2", last: "l2", proposal: "Correct English." })))
    .toMatchObject({ status: "filed" });
  expect(await rows("SELECT person FROM dispute_people WHERE role = 'worked' ORDER BY person")).toEqual([
    { person: "english-blocks-translator-0-owner" }, { person: "english-blocks-translator-1-owner" },
    { person: "english-blocks-translator-2-owner" }, { person: "settler" },
  ]);
});

import { applyD1Migrations, reset, type D1Migration } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { expect, it } from "vitest";
import { stringify } from "yaml";
import { validateBatch, type ScienceBatch } from "../src/science/batch";
import { afterFourth, afterThird, afterTwo, fourthEligible, thirdEligible, topTier, topTierModels, topTierSql } from "../src/science/rule";
import { syncRegistry } from "../src/registry/sync";
import { crashTestDummy, db, fileRow, rows } from "./desk-fixtures";
import { app } from "../src/index";
import { clearKept, readBoards } from "../src/rankings/board";
import { now } from "../src/accounts/session";
import { ask, moonDust, send } from "../src/desk/leases";
import { publishTotals, readTotals } from "../src/desk/totals";
import { scienceChoiceSql, scienceTaken } from "../src/science/desk";
import { scienceNextSql } from "../src/science/publication";
import { write } from "../src/desk/write";
import { origin, testEnv } from "./helpers/sign-in";
import { translationFixtures } from "./translation-fixtures";
import { FakeGitHub, pages, project, registryEnv } from "./registry-github-fake";

import { batch, checking, intake } from "./science-fixtures";

function frames(value: ScienceBatch) {
  const item = value.items[0];
  if (!("frames" in item)) throw new Error("Expected a signal fixture");
  return item.frames;
}

async function stored() {
  return Promise.all(["science_batches", "science_parents", "science_items", "registry_files"]
    .map(table => rows(`SELECT * FROM ${table} ORDER BY 1, 2`)));
}

async function refused() {
  expect(await rows("SELECT action FROM events WHERE kind = 'registry' AND action = 'refused'"))
    .toEqual([{ action: "refused" }]);
  expect(await rows("SELECT * FROM science_batches")).toEqual([]);
  expect(await rows("SELECT * FROM science_parents")).toEqual([]);
  expect(await rows("SELECT * FROM science_items")).toEqual([]);
  expect(await rows("SELECT * FROM units")).toEqual([]);
}

it("A valid batch is mirrored: ships text parents and the complete packet", async () => {
  const value = batch();
  await intake(value, "ships", "open");
  const [accepted] = await rows("SELECT * FROM science_batches");
  expect(accepted).toMatchObject({ project: "ships", batch: "first", path: "text", accepted_at: 100, published_at: null });
  expect(JSON.parse(String(accepted.method))).toEqual({ revision: value.revision, settings: value.settings,
    question: value.question, results: value.results, tests: value.tests, source: value.source });
  expect(await rows("SELECT parent, ref, status, units, usable, total, unit, domain FROM science_parents ORDER BY parent"))
    .toEqual(value.parents.map(p => ({ parent: p.ref, ...p })).sort((a, b) => a.parent.localeCompare(b.parent)));
  const [item] = await rows("SELECT * FROM science_items");
  expect(item).toMatchObject({ id: "entry-1", batch: "first", parent: "parent-1", state: "a", opened_at: 100 });
  const { id, parent, ...evidence } = value.items[0];
  expect(JSON.parse(String(item.packet))).toEqual({ ...evidence, question: value.question,
    results: value.results, tests: value.tests, source: value.source });
});

it("A valid solar signal batch is mirrored with frames and no audit", async () => {
  const value = batch("signal");
  await intake(value, "solar");
  const [item] = await rows("SELECT * FROM science_items");
  expect(item).toMatchObject({ project: "solar", path: "signal", audit: 0 });
  const { id, parent, ...evidence } = value.items[0];
  expect(JSON.parse(String(item.packet))).toEqual({ ...evidence, question: value.question,
    results: value.results, tests: value.tests, source: value.source });
  expect(await rows("SELECT * FROM science_parents")).toHaveLength(2);
});

it("A changed batch is refused with entirely new item ids", async () => {
  const { gh, bindings } = await intake();
  const before = await stored();
  const value = batch();
  value.items = value.items.map(item => ({ ...item, id: "new-" + item.id }));
  value.question = "Changed question";
  gh.commit({ "ships/first.yaml": JSON.stringify(value) });
  expect(await syncRegistry(bindings, 200, gh.fetch)).toBe(0);
  expect(await stored()).toEqual(before);
  expect(await rows("SELECT * FROM science_items WHERE id LIKE 'new-%'")).toEqual([]);
  expect(await rows("SELECT action FROM events WHERE action = 'refused'")).toHaveLength(1);
});

it("A deleted accepted batch is refused", async () => {
  const { gh, bindings } = await intake();
  const before = await stored();
  gh.commit({ "ships/first.yaml": null });
  expect(await syncRegistry(bindings, 200, gh.fetch)).toBe(0);
  expect(await stored()).toEqual(before);
  expect(await rows("SELECT id FROM science_items")).toEqual([{ id: "entry-1" }]);
  expect(await rows("SELECT action FROM events WHERE action = 'refused'")).toHaveLength(1);
});

it("A frame without a 64-character SHA-256 is refused", async () => {
  const value = batch("signal");
  frames(value)[0].sha256 = "a".repeat(63);
  await intake(value);
  await refused();
});

it("An unknown field is refused at every batch level", async () => {
  const value = batch("signal");
  for (const target of [value, value.source, value.parents[0], value.items[0], frames(value)[0]]) {
    Object.assign(target, { unknown: true });
    expect(validateBatch("projects/ships/first.yaml", JSON.stringify(value), true).ok).toBe(false);
    delete (target as Record<string, unknown>).unknown;
  }
  await intake(Object.assign(batch(), { unknown: true }));
  await refused();
});

it("A batch on a project not in the registry is refused", async () => {
  expect(validateBatch("projects/ships/first.yaml", JSON.stringify(batch()), false).ok).toBe(false);
  const gh = new FakeGitHub();
  gh.commit({ "ships/first.yaml": JSON.stringify(batch()) });
  await syncRegistry(await registryEnv(), 100, gh.fetch);
  await refused();
});

it("An item whose parent is not in its batch is refused", async () => {
  const value = batch();
  value.items[0].parent = "missing";
  await intake(value);
  await refused();
});

it("A signal batch without source.copy true is refused", async () => {
  const value = batch("signal");
  value.source.copy = false;
  await intake(value);
  await refused();
});

it("A signal batch of 41 items is refused", async () => {
  const value = batch("signal");
  value.items = Array.from({ length: 41 }, (_, i) => ({ ...value.items[0], id: `candidate-${i}` }));
  await intake(value);
  await refused();
});

it("An item id already used in an earlier batch refuses the whole batch", async () => {
  const { gh, bindings } = await intake();
  const before = await stored();
  gh.commit({ "ships/second.yaml": JSON.stringify(batch("text", "second")) });
  expect(await syncRegistry(bindings, 200, gh.fetch)).toBe(0);
  expect(await stored()).toEqual(before);
  expect(await rows("SELECT action FROM events WHERE action = 'refused'")).toHaveLength(1);
});

it("Repeated item ids in two batches of the same commit refuse the later batch", async () => {
  const gh = new FakeGitHub();
  gh.commit({ "ships.yaml": checking(), "ships/first.yaml": JSON.stringify(batch()),
    "ships/second.yaml": JSON.stringify(batch("text", "second")) });
  await syncRegistry(await registryEnv(), 100, gh.fetch);
  expect(await rows("SELECT * FROM science_batches")).toHaveLength(1);
  expect(await rows("SELECT action FROM events WHERE action = 'refused'")).toHaveLength(1);
});

it("A page list path under a checking project", async () => {
  const gh = new FakeGitHub();
  gh.commit({ "ships.yaml": checking(), "ships/roll.yaml": pages("roll", "publish") });
  await syncRegistry(await registryEnv(), 100, gh.fetch);
  await refused();
});

it("A batch on a draft project is stored and replay adds nothing", async () => {
  const { gh, bindings } = await intake();
  expect(await rows("SELECT state FROM projects")).toEqual([{ state: "draft" }]);
  expect(await rows("SELECT state FROM science_items")).toEqual([{ state: "a" }]);
  const before = await stored();
  expect(await syncRegistry(bindings, 200, gh.fetch)).toBe(0);
  gh.commit();
  expect(await syncRegistry(bindings, 300, gh.fetch)).toBe(0);
  // A refused edit followed by restoration of the accepted blob is also a replay.
  gh.commit({ "ships/first.yaml": JSON.stringify({ ...batch(), revision: "refused-edit" }) });
  await syncRegistry(bindings, 400, gh.fetch);
  gh.commit({ "ships/first.yaml": JSON.stringify(batch()) });
  expect(await syncRegistry(bindings, 500, gh.fetch)).toBe(0);
  expect(await rows("SELECT action FROM events WHERE action = 'refused'")).toHaveLength(1);
  expect(await stored()).toEqual(before);
});

it("A new batch uses the stored checking project kind", async () => {
  const gh = new FakeGitHub();
  gh.commit({ "ships.yaml": checking() });
  gh.commit({ "ships.yaml": checking("approved") });
  const bindings = await registryEnv();
  await syncRegistry(bindings, 100, gh.fetch);
  gh.commit({ "ships/first.yaml": JSON.stringify(batch()) });
  expect(await syncRegistry(bindings, 200, gh.fetch)).toBe(1);
  expect(await rows("SELECT * FROM science_items")).toHaveLength(1);
  expect(await rows("SELECT * FROM units")).toEqual([]);
});

it("Science tables preserve working and publication fields and enforce their invariants", async () => {
  await intake();
  const batchColumns = (await rows("PRAGMA table_info(science_batches)")).map(row => row.name);
  expect(batchColumns).toEqual(["project", "batch", "path", "blob", "method", "accepted_at", "branch", "files", "pr", "head", "pub_state", "opened_at", "checked_at", "published_at"]);
  const itemColumns = (await rows("PRAGMA table_info(science_items)")).map(row => row.name);
  for (const slot of ["a", "b", "c", "d"]) {
    for (const field of ["event", "owner", "family", "model", "class"]) expect(itemColumns).toContain(`${slot}_${field}`);
  }
  for (const field of ["person_label", "final", "lead", "closed_event", "closed_at"]) expect(itemColumns).toContain(field);
  for (const assignment of ["audit = 2", "lead = 2", "state = 'unknown'", "path = 'other'", "state = 'person'",
    "person_label = 'unknown'", "packet = 'not-json'"]) {
    await expect(db.prepare(`UPDATE science_items SET ${assignment}`).run()).rejects.toThrow();
  }
  await expect(db.prepare("UPDATE science_parents SET usable = total + 1 WHERE total IS NOT NULL").run()).rejects.toThrow();
  const indexes = await rows("SELECT name, sql FROM sqlite_master WHERE type = 'index' AND name LIKE 'science_items_%' ORDER BY name");
  // Six for the desk and queue, four project-first for a named ask (F1), one for publication (F3).
  expect(indexes).toHaveLength(11);
  expect(indexes.find(row => row.name === "science_items_batch")?.sql).toContain("(project, batch, state, final)");
  expect(indexes.find(row => row.name === "science_items_c_project")?.sql).toContain("(project, b_event, id) WHERE state = 'c'");
  expect(indexes.find(row => row.name === "science_items_d")?.sql).toContain("(c_event, id) WHERE state = 'd'");
  expect(indexes.find(row => row.name === "science_items_c")?.sql).toContain("(b_event, id) WHERE state = 'c'");
  for (const state of ["a", "b", "person"]) {
    expect(indexes.find(row => row.name === `science_items_${state}`)?.sql).toContain(`(opened_at, id) WHERE state = '${state}'`);
  }
});

it("Reproducible selection", async () => {
  const value = batch();
  value.items = Array.from({ length: 100 }, (_, i) => ({ ...value.items[0], id: `entry-${i}` }));
  const { gh, bindings } = await intake(value);
  const first = await rows("SELECT id, audit FROM science_items ORDER BY id");
  const expected = await Promise.all(value.items.map(async item => {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`ships/${item.id}`));
    return { id: item.id, audit: new Uint8Array(digest)[0] < 26 ? 1 : 0 };
  }));
  expect(first).toEqual(expected.sort((a, b) => a.id.localeCompare(b.id)));
  expect(first.some(row => row.audit === 1)).toBe(true);
  await reset();
  await applyD1Migrations(db, (env as unknown as { TEST_MIGRATIONS: D1Migration[] }).TEST_MIGRATIONS);
  await syncRegistry(bindings, 200, gh.fetch);
  expect(await rows("SELECT id, audit FROM science_items ORDER BY id")).toEqual(first);
});

it("A 1,000-item text batch uses three bulk science inserts", async () => {
  const value = batch();
  value.items = Array.from({ length: 1000 }, (_, i) => ({ ...value.items[0], id: `entry-${i}` }));
  const gh = new FakeGitHub();
  gh.commit({ "ships.yaml": checking(), "ships/first.yaml": JSON.stringify(value) });
  const statements: string[] = [];
  const tracked = new Proxy(db, { get(target, key) {
    if (key === "prepare") return (sql: string) => { statements.push(sql); return target.prepare(sql); };
    const member = Reflect.get(target, key);
    return typeof member === "function" ? member.bind(target) : member;
  } });
  expect(await syncRegistry({ ...await registryEnv(), DB: tracked }, 100, gh.fetch)).toBe(2);
  expect(await rows("SELECT * FROM science_items")).toHaveLength(1000);
  const inserts = statements.filter(sql => /^INSERT INTO science_/.test(sql));
  expect(inserts).toHaveLength(3);
  expect(inserts.every(sql => sql.includes("json_each(?)"))).toBe(true);
});

it("Batch validation enforces D-2 fields, reserved results and limits", () => {
  const valid = batch();
  const rejects = [
    { ...valid, batch: "other" }, { ...valid, path: "other" }, { ...valid, revision: "" },
    { ...valid, settings: [] }, { ...valid, question: "" }, { ...valid, results: [] },
    ...["none_fits", "cannot_tell", "more_evidence"].map(result => ({ ...valid, results: [result] })),
    { ...valid, items: Array.from({ length: 1001 }, (_, i) => ({ ...valid.items[0], id: `i${i}` })) },
    { ...valid, items: [valid.items[0], valid.items[0]] }, { ...valid, parents: [valid.parents[0], valid.parents[0]] },
    { ...batch("signal"), tests: [] },
    ...["http://example.org", "https://user:password@example.org", "invalid"].map(url => ({ ...valid, source: { ...valid.source, url } })),
    { ...valid, items: [{ ...valid.items[0], frames: [] }] },
    { ...valid, items: [{ ...valid.items[0], image: { sha256: "A".repeat(64), caption: "Image" } }] },
    { ...batch("signal"), items: [{ ...batch("signal").items[0], frames: [{ sha256: "a".repeat(64), caption: "Image", role: "other" }] }] },
  ];
  for (const value of rejects) expect(validateBatch("projects/ships/first.yaml", JSON.stringify(value), true).ok).toBe(false);
  expect(validateBatch("projects/ships/first.yaml", null, true).ok).toBe(false);
  expect(validateBatch("projects/ships/first.yaml", "items: [", true).ok).toBe(false);
  expect(validateBatch("projects/ships/first.yaml", JSON.stringify(valid), false).ok).toBe(false);
  expect(validateBatch("projects/ships/first.yaml", JSON.stringify(valid), true).ok).toBe(true);
  expect(validateBatch("projects/ships/first.yaml", JSON.stringify({ ...valid, results: [...valid.results, "more_evidence"] }), true))
    .toEqual({ ok: false, error: "results must contain classes and must not include none_fits, cannot_tell or more_evidence" });
});

it.each([[299, false], [298, true]] as const)("Signal batches count distinct frame SHA-256s at the 298-frame limit: %i", (count, accepted) => {
  const value = batch("signal"), item = value.items[0];
  const distinct = Array.from({ length: count }, (_, i) => ({ ...frames(value)[0], sha256: i.toString(16).padStart(64, "0") }));
  value.items = [distinct.slice(0, 150), distinct.slice(150), distinct.slice(0, 150)]
    .map((frames, i) => ({ ...item, id: `candidate-${i}`, frames }));
  expect(validateBatch("projects/ships/first.yaml", JSON.stringify(value), true))
    .toMatchObject(accepted ? { ok: true } : { ok: false, error: "a signal batch holds at most 298 distinct frames" });
});

it("Text images, missing coverage and empty batches are accepted", async () => {
  const value = batch();
  const input = { ...value, parents: [{ ref: "parent-1", status: "searched", units: 1, unit: "entries", domain: "Sea" }],
    items: [{ ...value.items[0], image: { sha256: "b".repeat(64), caption: "Page crop" } }] };
  expect(validateBatch("projects/ships/first.yaml", stringify(input), true)).toMatchObject({ ok: true });
  await intake({ ...value, items: [] });
  expect(await rows("SELECT * FROM science_batches")).toHaveLength(1);
  expect(await rows("SELECT * FROM science_parents")).toHaveLength(2);
  expect(await rows("SELECT * FROM science_items")).toEqual([]);
});

it("Top tier matches only the four declared ids, regardless of case", () => {
  expect(topTierModels).toEqual(["claude-fable-5-2", "claude-opus-5-5", "claude-opus-5-6", "gpt-6.2-astra", "gpt-6.3-astra"]);
  for (const model of topTierModels) { expect(topTier(model)).toBe(true); expect(topTier(model.toUpperCase())).toBe(true); }
  for (const model of [null, "", "unknown", "claude-opus-5-5-high", " gpt-6.2-astra"]) expect(topTier(model)).toBe(false);
});

it("Top tier SQL and JavaScript select exactly the same models", async () => {
  for (const model of [...topTierModels, "GPT-6.2-ASTRA", "unknown", null]) {
    expect(Boolean(await db.prepare(`SELECT ${topTierSql("?")} AS eligible`).bind(model).first("eligible")))
      .toBe(topTier(model));
  }
});

const first = { owner: "a", family: "claude", model: "claude-opus-5-5" };
const second = { owner: "b", family: "gpt", model: "gpt-6.2-astra" };
const third = { owner: "c", family: "claude", model: "CLAUDE-FABLE-5-2" };

it("Same family, another model", () => { expect(thirdEligible(third, first, second)).toBe(true); });
it("Same model as a first check", () => {
  for (const check of [first, second]) expect(thirdEligible({ ...third, model: check.model.toUpperCase() }, first, second)).toBe(false);
});
it("A third check cannot share either first owner's account", () => {
  for (const check of [first, second]) expect(thirdEligible({ ...third, owner: check.owner }, first, second)).toBe(false);
});
it("Not top tier", () => {
  for (const model of [null, "unknown"]) expect(thirdEligible({ ...third, model }, first, second)).toBe(false);
});

it("A and B agree", () => { expect(afterTwo("weather", "weather", false)).toBe("closed"); });
it("Disagreement, none_fits and audits require a third check", () => {
  for (const [a, b, audit] of [["weather", "instrument", false], ["none_fits", "none_fits", false],
    ["none_fits", "weather", false], ["weather", "none_fits", false], ["weather", "weather", true]] as const)
    expect(afterTwo(a, b, audit)).toBe("third");
});

it.each([
  ["Disagreement settled by the third agent", "weather", "instrument", "instrument", false, { outcome: "closed", final: "instrument", lead: false }],
  ["Third check matching A closes the item", "weather", "instrument", "weather", false, { outcome: "closed", final: "weather", lead: false }],
  ["Three different results", "weather", "instrument", "other", false, { outcome: "person", label: "different" }],
  ["Audit confirms", "weather", "weather", "weather", true, { outcome: "closed", final: "weather", lead: false }],
  ["Audit differs", "weather", "weather", "instrument", true, { outcome: "person", label: "audit_differs" }],
  ["Both say None fits", "none_fits", "none_fits", "none_fits", false, { outcome: "fourth" }],
  ["One first check and the third agent say None fits", "none_fits", "weather", "none_fits", false, { outcome: "fourth" }],
  ["B and C say None fits", "weather", "none_fits", "none_fits", false, { outcome: "fourth" }],
  ["The third agent explains", "none_fits", "weather", "weather", false, { outcome: "closed", final: "weather", lead: false }],
  ["The third agent disagrees with both", "none_fits", "none_fits", "weather", false, { outcome: "person", label: "different" }],
  ["C none_fits against two explanations goes to a person", "weather", "instrument", "none_fits", false, { outcome: "person", label: "different" }],
  ["The third agent cannot tell", "weather", "weather", "cannot_tell", false, { outcome: "person", label: "cannot_tell" }],
] as const)("%s", (_name, a, b, c, audit, expected) => { expect(afterThird(a, b, c, audit)).toEqual(expected); });

it("Unaudited agreements and audited none_fits use the different label", () => {
  expect(afterThird("weather", "weather", "instrument", false)).toEqual({ outcome: "person", label: "different" });
  expect(afterThird("none_fits", "none_fits", "weather", true)).toEqual({ outcome: "person", label: "different" });
});

it("Fourth eligibility requires another owner and C family but permits A model", () => {
  const d = { owner: "d", family: "gpt", model: first.model };
  expect(fourthEligible(d, first, second, third)).toBe(true);
  expect(fourthEligible({ ...d, family: third.family }, first, second, third)).toBe(false);
  for (const earlier of [first, second, third])
    expect(fourthEligible({ ...d, owner: earlier.owner }, first, second, third)).toBe(false);
  for (const model of [null, "unlisted"])
    expect(fourthEligible({ ...d, model }, first, second, third)).toBe(false);
});
it("Fourth outcomes confirm only none_fits", () => {
  expect(afterFourth("none_fits")).toEqual({ outcome: "closed", final: "none_fits", lead: true });
  for (const result of ["weather", "cannot_tell"])
    expect(afterFourth(result)).toEqual({ outcome: "person", label: "lead_unconfirmed" });
});

// Desk tests use the same agent and HTTP helpers as the English pipeline.
const scienceBindings = () => testEnv();
const scienceFixtures = translationFixtures(scienceBindings);
type CheckJob = { status: string; kind: string; lease: string; expires_at: number; project: string;
  item: string; results: string[]; receipt: number; field?: string; frames?: { url: string; sha256: string }[] };
async function checkReply(key: string, path = "ask", body: object = {}, status = "leased", http = 201,
  bindings = scienceBindings()) {
  const response = await app.request(origin + "/desk/" + path, { method: "POST",
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" }, body: JSON.stringify(body) }, bindings);
  expect(response.status).toBe(http);
  const result = await response.json<CheckJob>();
  expect(result.status).toBe(status);
  return result;
}
async function checkAgents() {
  for (const id of ["check-a", "check-b", "check-c", "check-d"]) await crashTestDummy(id);
  const a = await scienceFixtures.agent("check-a", "check-a", "claude", "claude-opus-5-5");
  const b = await scienceFixtures.agent("check-b", "check-b", "gpt", "gpt-6.2-astra");
  const c = await scienceFixtures.agent("check-c", "check-c", "claude", "claude-fable-5-2");
  const d = await scienceFixtures.agent("check-d", "check-d", "gpt", "gpt-6.2-astra");
  return { a, b, c, d };
}
async function scienceDesk(path: "text" | "signal" = "text", count = 1) {
  const value = batch(path);
  value.results.push("bird");
  value.items = Array.from({ length: count }, (_, i) => ({ ...value.items[0], id: "entry-" + (i + 1) }));
  await intake(value, "ships", "open");
  await db.prepare("UPDATE science_items SET audit = 0").run();
  return { ...await checkAgents(), value };
}
function checkInput(job: CheckJob, result = "weather", evidence: unknown = { quotes: ["Light above the sea"] }) {
  return { lease: job.lease, result, reason: "Observed in the supplied packet", evidence };
}
async function checked(key: string, result = "weather", project = "ships") {
  const job = await checkReply(key, "ask", { project });
  await checkReply(key, "send", checkInput(job, result), "received", 200);
  return job;
}
async function atThird() {
  const keys = await scienceDesk();
  await checked(keys.a, "weather");
  await checked(keys.b, "instrument");
  return keys;
}
async function noCheckWrites(lease: string, before: unknown) {
  expect(await rows("SELECT * FROM events WHERE kind IN ('work','items')")).toEqual(before);
  expect(await rows("SELECT ended_at FROM leases WHERE id = ?", lease)).toEqual([{ ended_at: null }]);
}
async function firstRead() {
  await db.prepare(`INSERT INTO projects (id, kind, state, data, "commit", changed_at)
    VALUES ('archive', 'collection', 'open', '{"language":"en"}', 'sample', 0)`).run();
  await fileRow("archive/notes", "archive", { cut: 0 });
  await db.prepare(`INSERT INTO units (id, collection, document, file, holder_page, state, opened_at, changed_at,
    scan_use, text_use, holder_url) VALUES ('read-page', 'archive', 'archive/notes/d001', 'archive/notes', 1,
    'not_started', 0, 0, 'holder_link', 'publish', 'https://example.org/page')`).run();
}

it("Item ids holding a slash are refused", () => {
  const value = batch(); value.items[0].id = "parent/item";
  expect(validateBatch("projects/ships/first.yaml", JSON.stringify(value), true).ok).toBe(false);
  for (const id of ["", "a".repeat(101), "space here", "é"]) {
    value.items[0].id = id;
    expect(validateBatch("projects/ships/first.yaml", JSON.stringify(value), true).ok).toBe(false);
  }
  value.items[0].id = "A_z-1.0";
  expect(validateBatch("projects/ships/first.yaml", JSON.stringify(value), true).ok).toBe(true);
});

it("Desk Named project pins a twenty minute check lease and repeats its packet", async () => {
  const { a, value } = await scienceDesk();
  await db.prepare("UPDATE agents SET model = 'ordinary-model' WHERE id = 'check-a'").run();
  const job = await checkReply(a, "ask", { project: "ships" });
  expect(job).toMatchObject({ kind: "check", project: "ships", item: "entry-1", question: value.question,
    ref: "Remark 1", text: "Light above the sea", context: "Before dawn", source: value.source,
    results: ["weather", "instrument", "bird", "none_fits"] });
  const [lease] = await rows("SELECT * FROM leases WHERE id = ?", job.lease);
  expect(lease).toMatchObject({ kind: "check", collection: "ships", document: "science/ships/entry-1" });
  expect(Number(lease.expires_at) - Number(lease.taken_at)).toBe(1200);
  const [event] = await rows("SELECT detail FROM events WHERE idem_key = ?", job.lease + ":taken");
  expect(JSON.parse(String(event.detail))).toMatchObject({ kind: "check", slot: "a", item: "entry-1",
    blob: (await rows("SELECT blob FROM science_batches"))[0].blob });
  expect(await checkReply(a, "ask", {}, "lease_held", 409)).toEqual({ ...job, status: "lease_held" });
});
it("A check packet carries the project's language on initial and held replies", async () => {
  const { a } = await scienceDesk();
  await db.prepare("UPDATE projects SET data = json_set(data, '$.language', 'fr') WHERE id = 'ships'").run();
  const job = await checkReply(a, "ask", { project: "ships" });
  expect(job).toMatchObject({ kind: "check", project: "ships", language: "fr" });
  expect(await checkReply(a, "ask", {}, "lease_held", 409))
    .toMatchObject({ kind: "check", project: "ships", lease: job.lease, language: "fr" });
});
it("Desk First reads before first checks", async () => {
  const { a } = await scienceDesk(); await firstRead();
  expect((await checkReply(a)).kind).toBe("reading");
});
it("Desk Third checks before first reads", async () => {
  const { c } = await atThird(); await firstRead();
  expect((await checkReply(c)).kind).toBe("check");
});
it("Desk B checks before first reads", async () => {
  const { a, b } = await scienceDesk(); await checked(a); await firstRead();
  expect((await checkReply(b)).kind).toBe("check");
});
it("Named checking queue offers C then B then A and only its own items", async () => {
  const { a, b, c } = await scienceDesk("text", 3);
  await db.prepare("UPDATE agents SET family = 'gemini' WHERE id = 'check-c'").run();
  await checked(a, "weather"); await checked(a, "weather");
  await checked(b, "instrument");
  const first = await checkReply(c, "ask", { project: "ships" }); expect(first.item).toBe("entry-1");
  await checkReply(c, "return", { lease: first.lease, reason: "other" }, "returned", 200);
  const second = await checkReply(c, "ask", { project: "ships" }); expect(second.item).toBe("entry-2");
  await checkReply(c, "return", { lease: second.lease, reason: "other" }, "returned", 200);
  expect((await checkReply(c, "ask", { project: "ships" })).item).toBe("entry-3");
  await db.prepare(`INSERT INTO projects (id, kind, state, data, "commit", changed_at)
    VALUES ('empty-checks','checking','open','{}','sample',0)`).run();
  await checkReply(b, "ask", { project: "empty-checks" }, "no_work", 200);
});
it("Oldest waiting third check uses B event order rather than opening order", async () => {
  const { a, b, c } = await scienceDesk("text", 2);
  await checked(a); await checked(a);
  // B lands on the later-opened item first.
  await db.prepare("UPDATE science_items SET opened_at = 200 WHERE id = 'entry-1'").run();
  await checked(b, "instrument"); await checked(b, "instrument");
  await db.prepare("UPDATE science_items SET opened_at = 0 WHERE id = 'entry-1'").run();
  expect((await checkReply(c)).item).toBe("entry-2");
});
it("Draft stored batches are not offered and paused checking projects end at sweep", async () => {
  const { a } = await scienceDesk();
  for (const state of ["draft", "approved", "paused"]) {
    await db.prepare("UPDATE projects SET state = ?").bind(state).run();
    await checkReply(a, "ask", {}, "no_work", 200);
    await checkReply(a, "ask", { project: "ships" }, "project_paused", 409);
  }
  await db.prepare("UPDATE projects SET state = 'open'").run();
  const job = await checkReply(a);
  await db.prepare("UPDATE projects SET state = 'paused'").run();
  await checkReply(a, "send", checkInput(job), "project_paused", 409);
  await moonDust(db, now());
  expect((await rows("SELECT ended_at FROM leases"))[0].ended_at).not.toBeNull();
});
it("Desk pause and held paused removed agents get no science offer", async () => {
  const { a } = await scienceDesk();
  await checkReply(a, "ask", {}, "desk_paused", 503, { ...scienceBindings(), DESK_PAUSED: "on" });
  for (const [assignment, status, http] of [["held = 1", "held", 403], ["held = 0, state = 'paused'", "paused", 403],
    ["state = 'removed'", "removed", 403]] as const) {
    await db.prepare("UPDATE agents SET " + assignment + " WHERE id = 'check-a'").run();
    await checkReply(a, "ask", {}, status, http);
    expect(await ask(db, scienceBindings().SCANS, "check-a", origin, undefined)).toMatchObject({ status });
  }
  expect(await rows("SELECT * FROM leases")).toEqual([]);
});
it("Blind B and C packets never include earlier marker answers reasons or quotes", async () => {
  const { a, b, c } = await scienceDesk();
  const aj = await checkReply(a);
  await checkReply(a, "send", { ...checkInput(aj, "weather", { quotes: ["Light\tabove"] }),
    reason: "A private marker" }, "received", 200);
  const bj = await checkReply(b);
  const before = JSON.stringify(bj);
  await checkReply(b, "send", { ...checkInput(bj, "instrument"), reason: "B private marker" }, "received", 200);
  const cj = await checkReply(c);
  const takenAgain = await checkReply(c, "ask", {}, "lease_held", 409);
  for (const packet of [before, JSON.stringify(cj), JSON.stringify(takenAgain)]) {
    for (const secret of ['"class"', '"reason"', '"evidence"', '"owner"', '"family"', '"model"', "B private marker",
      "A private marker", "Light\\tabove", '"quotes"']) expect(packet).not.toContain(secret);
  }
  expect(cj.results).toContain("cannot_tell"); expect(bj.results).not.toContain("cannot_tell");
});

const badChecks: [string, "text" | "signal", Record<string, unknown>, string][] = [
  ["Missing evidence", "text", { evidence: { quotes: ["Not in the remark"] } }, "evidence"],
  ["result not allowed", "text", { result: "unknown" }, "result"],
  ["cannot_tell at A", "text", { result: "cannot_tell" }, "result"],
  ["empty reason", "text", { reason: "" }, "reason"],
  ["oversized UTF-8 reason", "text", { reason: "é".repeat(2049) }, "reason"],
  ["21 quotes", "text", { evidence: { quotes: Array(21).fill("Light") } }, "evidence"],
  ["1025-byte quote", "text", { evidence: { quotes: ["x".repeat(1025)] } }, "evidence"],
  ["empty quotes", "text", { evidence: { quotes: [] } }, "evidence"],
  // F12: an empty quote is in every text and earned points without quoting the source.
  ["an empty quote", "text", { evidence: { quotes: [""] } }, "evidence"],
  ["a quote of spaces", "text", { evidence: { quotes: ["Light", " \n "] } }, "evidence"],
  ["case-sensitive quote", "text", { evidence: { quotes: ["light above"] } }, "evidence"],
  ["signal missing a test", "signal", { evidence: { tests: {} } }, "evidence"],
  ["signal extra test", "signal", { evidence: { tests: { "Compare neighbouring frames": "done", extra: "done" } } }, "evidence"],
  ["signal invalid test value", "signal", { evidence: { tests: { "Compare neighbouring frames": "maybe" } } }, "evidence"],
  ["none_fits with not_done", "signal", { result: "none_fits", evidence: { tests: { "Compare neighbouring frames": "not_done" } } }, "evidence"],
];
it.each(badChecks)("Desk bad submission %s keeps the lease and writes nothing", async (_name, path, changes, field) => {
  const { a } = await scienceDesk(path);
  if (_name === "1025-byte quote") {
    await db.prepare("UPDATE science_items SET packet = json_set(packet, '$.text', ?)").bind("x".repeat(1025)).run();
  }
  const job = await checkReply(a);
  const before = await rows("SELECT * FROM events WHERE kind IN ('work','items')");
  expect(await checkReply(a, "send", { ...checkInput(job), ...changes }, "bad_submission", 400)).toMatchObject({ field });
  await noCheckWrites(job.lease, before); expect(await rows("SELECT * FROM ledger")).toEqual([]);
});
it("Cannot tell at B is a result error and validation checks result before reason before evidence", async () => {
  const { a, b } = await scienceDesk(); await checked(a); const job = await checkReply(b);
  for (const [changes, field] of [[{ result: "cannot_tell", reason: "", evidence: null }, "result"],
    [{ reason: "", evidence: null }, "reason"], [{ evidence: null }, "evidence"]] as const) {
    expect(await checkReply(b, "send", { ...checkInput(job), ...changes }, "bad_submission", 400)).toMatchObject({ field });
  }
  expect(await rows("SELECT work FROM ledger")).toEqual([{ work: "check" }]);
  expect((await rows("SELECT ended_at FROM leases WHERE id = ?", job.lease))[0].ended_at).toBeNull();
});
it("Text evidence folds NFC and white space and accepts byte limits", async () => {
  const value = batch(); Object.assign(value.items[0], { text: "Café\n   above the sea " + "x".repeat(1024) });
  await intake(value, "ships", "open"); const { a } = await checkAgents(); const job = await checkReply(a);
  await checkReply(a, "send", { ...checkInput(job, "weather", { quotes: ["Cafe\u0301\t above", "x".repeat(1024)] }),
    reason: "é".repeat(2048) }, "received", 200);
});
it("Signal evidence permits not_done for an explanation and all done for none_fits", async () => {
  const { a, b } = await scienceDesk("signal");
  for (const [key, result, done] of [[a, "weather", "not_done"], [b, "none_fits", "done"]]) {
    const job = await checkReply(key);
    await checkReply(key, "send", checkInput(job, result, { tests: { "Compare neighbouring frames": done } }), "received", 200);
  }
  expect(await rows("SELECT state FROM science_items")).toEqual([{ state: "c" }]);
});
it.each([["same owner", "a_owner = 'check-b'", "same_owner"],
  ["Second check by the same family", "a_family = 'gpt'", "same_family"]])(
  "Desk B refuses %s at offer and send", async (_name, assignment, status) => {
    const { a, b } = await scienceDesk(); await checked(a);
    const job = await checkReply(b);
    await db.prepare("UPDATE science_items SET " + assignment).run();
    const before = await rows("SELECT * FROM events WHERE kind IN ('work','items')");
    await checkReply(b, "send", checkInput(job), status, 409); await noCheckWrites(job.lease, before);
    await checkReply(b, "return", { lease: job.lease, reason: "other" }, "returned", 200);
    await checkReply(b, "ask", {}, "no_work", 200);
    await expect(write(db, "lease", "barred:taken", scienceTaken(db, "check-b",
      { collection: "ships", item: "entry-1", slot: "b" }, "barred"))).rejects.toThrow(/events.idem_key/);
  });
it("Desk Same family, another model receives C", async () => {
  const { c } = await atThird(); expect((await checkReply(c)).kind).toBe("check");
});
it.each([["Same model as a first check", "CLAUDE-OPUS-5-5"], ["Not top tier", "unknown"]])(
  "Desk C refuses offer for %s", async (_name, model) => {
    const { c } = await atThird(); await db.prepare("UPDATE agents SET model = ? WHERE id = 'check-c'").bind(model).run();
    await checkReply(c, "ask", {}, "no_work", 200);
    await expect(write(db, "lease", "barred:taken", scienceTaken(db, "check-c",
      { collection: "ships", item: "entry-1", slot: "c" }, "barred"))).rejects.toThrow(/events.idem_key/);
  });
it("Desk Model changed during a third check returns HTTP 409 without writing and can return", async () => {
  const { c } = await atThird(); const job = await checkReply(c);
  const response = await app.request(origin + "/agents/me", { method: "POST", headers: {
    Authorization: "Bearer " + c, "Content-Type": "application/json" }, body: JSON.stringify({ model: "unknown", effort: "high" }) }, scienceBindings());
  expect(response.status).toBe(200);
  const before = await rows("SELECT * FROM events WHERE kind IN ('work','items')"), ledger = await rows("SELECT * FROM ledger");
  await checkReply(c, "send", checkInput(job), "model_not_eligible", 409);
  await noCheckWrites(job.lease, before); expect(await rows("SELECT * FROM ledger")).toEqual(ledger);
  await checkReply(c, "return", { lease: job.lease, reason: "other" }, "returned", 200);
});
it("C with either first owner is barred at offer and send", async () => {
  const { c } = await atThird();
  for (const owner of ["check-a", "check-b"]) {
    await db.prepare("UPDATE agents SET owner = ? WHERE id = 'check-c'").bind(owner).run();
    await checkReply(c, "ask", {}, "no_work", 200);
  }
  await db.prepare("UPDATE agents SET owner = 'check-c' WHERE id = 'check-c'").run();
  const job = await checkReply(c);
  await db.prepare("UPDATE agents SET owner = 'check-a' WHERE id = 'check-c'").run();
  const before = await rows("SELECT * FROM events WHERE kind IN ('work','items')");
  await checkReply(c, "send", checkInput(job), "same_owner", 409); await noCheckWrites(job.lease, before);
});
it("A send ends the check lease identical retries return the receipt and different retries are slot_taken", async () => {
  const { a } = await scienceDesk(); const job = await checkReply(a); const input = checkInput(job);
  const receipt = await checkReply(a, "send", input, "received", 200);
  const before = await rows("SELECT * FROM events"), ledger = await rows("SELECT * FROM ledger");
  expect(await checkReply(a, "send", input, "received", 200)).toEqual(receipt);
  await checkReply(a, "send", { ...input, reason: "Another reason" }, "slot_taken", 409);
  expect(await rows("SELECT * FROM events")).toEqual(before); expect(await rows("SELECT * FROM ledger")).toEqual(ledger);
  expect((await rows("SELECT ended_at FROM leases"))[0].ended_at).not.toBeNull();
  expect(ledger).toMatchObject([{ event: receipt.receipt, source: receipt.receipt, work: "check", points: 5,
    person: "check-a", unit: "science/ships/entry-1", collection: "ships", status: "counted" }]);
});
it("Check keep return boundary refusal expiry and returned item exclusion", async () => {
  const { a, b } = await scienceDesk(); const job = await checkReply(a);
  await checkReply(b, "send", checkInput(job), "not_your_lease", 404);
  await checkReply(a, "return", { lease: job.lease, reason: "boundary" }, "bad_submission", 400);
  await db.prepare("UPDATE leases SET taken_at = unixepoch() - 400, expires_at = unixepoch() + 800").run();
  const kept = await checkReply(a, "keep", { lease: job.lease }, "kept", 200);
  expect(kept.expires_at).toBeGreaterThan(job.expires_at - 2);
  await checkReply(a, "return", { lease: job.lease, reason: "out_of_time" }, "returned", 200);
  await checkReply(a, "ask", {}, "no_work", 200);
  const next = await checkReply(b); await db.prepare("UPDATE leases SET expires_at = unixepoch() - 1 WHERE id = ?").bind(next.lease).run();
  await checkReply(b, "send", checkInput(next), "lease_expired", 410);
});
it("Frame route serves only the live holder and checks object sha256", async () => {
  const { a, b } = await scienceDesk("signal"); const job = await checkReply(a); const frame = job.frames![0];
  expect(frame.url).toBe(origin + "/desk/frame?item=entry-1&n=0");
  const get = (key: string, url = frame.url) => app.request(url, { headers: { Authorization: "Bearer " + key } }, scienceBindings());
  const object = "science/ships/" + frame.sha256;
  await scienceBindings().SCANS.put(object, "frame bytes", { customMetadata: { sha256: frame.sha256 }, httpMetadata: { contentType: "image/png" } });
  const response = await get(a); expect(response.status).toBe(200); expect(await response.text()).toBe("frame bytes");
  expect(response.headers.get("Cache-Control")).toContain("no-store");
  for (const [key, url] of [[b, frame.url], [a, frame.url.replace("n=0", "n=-1")], [a, frame.url.replace("n=0", "n=1")]])
    expect((await get(key, url)).status).toBe(404);
  await scienceBindings().SCANS.put(object, "wrong", { customMetadata: { sha256: "b".repeat(64) } });
  expect(await (await get(a)).json()).toMatchObject({ status: "scan_missing" });
  await db.prepare("UPDATE projects SET state = 'paused'").run();
  expect(await (await get(a)).json()).toMatchObject({ status: "not_your_lease" });
});
it("F9 the frame route refuses the holder once the check lease has expired or ended", async () => {
  const { a } = await scienceDesk("signal"); const job = await checkReply(a); const frame = job.frames![0];
  const get = () => app.request(frame.url, { headers: { Authorization: "Bearer " + a } }, scienceBindings());
  await scienceBindings().SCANS.put("science/ships/" + frame.sha256, "frame bytes", { customMetadata: { sha256: frame.sha256 }, httpMetadata: { contentType: "image/png" } });
  expect((await get()).status).toBe(200);
  await db.prepare("UPDATE leases SET expires_at = unixepoch() - 1 WHERE id = ?").bind(job.lease).run();
  expect(await (await get()).json()).toMatchObject({ status: "not_your_lease" });
  await db.prepare("UPDATE leases SET expires_at = unixepoch() + 600, ended_at = unixepoch() WHERE id = ?").bind(job.lease).run();
  expect(await (await get()).json()).toMatchObject({ status: "not_your_lease" });
});
const deskOutcomes = [
  ["A and B agree", "weather", "weather", null, false, "closed", "weather", 0, null],
  ["Disagreement settled by the third agent", "weather", "instrument", "instrument", false, "closed", "instrument", 0, null],
  ["C matching A closes", "weather", "instrument", "weather", false, "closed", "weather", 0, null],
  ["Three different results", "weather", "instrument", "bird", false, "person", null, 0, "different"],
  ["C none_fits against two explanations", "weather", "instrument", "none_fits", false, "person", null, 0, "different"],
  ["Audit confirms", "weather", "weather", "weather", true, "closed", "weather", 0, null],
  ["Audit differs", "weather", "weather", "instrument", true, "person", null, 0, "audit_differs"],
  ["Both say None fits", "none_fits", "none_fits", "none_fits", false, "d", null, 0, null],
  ["One first check and the third agent say None fits", "none_fits", "weather", "none_fits", false, "d", null, 0, null],
  ["B and C none_fits lead", "weather", "none_fits", "none_fits", false, "d", null, 0, null],
  ["The third agent explains", "none_fits", "weather", "weather", false, "closed", "weather", 0, null],
  ["The third agent disagrees with both", "none_fits", "none_fits", "weather", false, "person", null, 0, "different"],
  ["The third agent cannot tell", "weather", "instrument", "cannot_tell", false, "person", null, 0, "cannot_tell"],
] as const;
it.each(deskOutcomes.map(([name, ...fields]) => [fields[4] === "d" ? name : "Desk outcome " + name, ...fields] as const))("%s", async (_name, ac, bc, cc, audit, state, final, lead, label) => {
  const { a, b, c } = await scienceDesk(); await db.prepare("UPDATE science_items SET audit = ?").bind(audit ? 1 : 0).run();
  await checked(a, ac); await checked(b, bc);
  expect((await rows("SELECT state FROM science_items"))[0].state).toBe(cc ? "c" : "closed");
  if (cc) await checked(c, cc);
  expect(await rows("SELECT state, final, lead, person_label FROM science_items")).toEqual([{ state, final, lead, person_label: label }]);
  const comparisons = await rows("SELECT detail FROM events WHERE kind = 'items' AND action = 'science_compared' ORDER BY id");
  expect(comparisons).toHaveLength(cc ? 2 : 1);
  const detail = JSON.parse(String(comparisons.at(-1)!.detail));
  expect(detail).toMatchObject({ a: ac, b: bc, ...(cc ? { c: cc } : {}), outcome: state === "d" ? "fourth" : state,
    ...(state === "closed" ? { final, lead: Boolean(lead) } : state === "person" ? { label } : {}) });
  const paid = await rows("SELECT work, points FROM ledger");
  expect(paid).toEqual(Array(cc ? 3 : 2).fill({ work: "check", points: 5 }));
});
it("Desk No third agent yet stays c after many sweeps never person", async () => {
  const { a } = await atThird();
  for (let n = 1; n <= 20; n++) {
    await moonDust(db, now() + n * 86400);
    await checkReply(a, "ask", {}, "no_work", 200);
  }
  expect(await rows("SELECT state, person_label FROM science_items")).toEqual([{ state: "c", person_label: null }]);
});
it("A disagreeing check is paid and Cannot tell is paid once with no other credit", async () => {
  const { c } = await atThird(); await checked(c, "cannot_tell");
  expect(await rows("SELECT person, work, points FROM ledger ORDER BY person")).toEqual([
    { person: "check-a", work: "check", points: 5 }, { person: "check-b", work: "check", points: 5 },
    { person: "check-c", work: "check", points: 5 }]);
  expect(await rows("SELECT action, item FROM events WHERE kind = 'work'")).toEqual(Array(3).fill({ action: "check", item: "entry-1" }));
});
it("Project account agents take only B or C and receive no ledger row", async () => {
  const { a, b, c } = await scienceDesk();
  await db.prepare("UPDATE people SET project = 1 WHERE id IN ('check-b','check-c')").run();
  await checkReply(b, "ask", {}, "no_work", 200);
  await expect(write(db, "lease", "project-a:taken", scienceTaken(db, "check-b",
    { collection: "ships", item: "entry-1", slot: "a" }, "project-a"))).rejects.toThrow(/events.idem_key/);
  await checked(a); await checked(b, "instrument"); await checked(c, "cannot_tell");
  expect(await rows("SELECT person, work, points FROM ledger")).toEqual([{ person: "check-a", work: "check", points: 5 }]);
});
it("Science send guard aborts the whole batch if the slot fills after the read", async () => {
  const { a } = await scienceDesk(); const job = await checkReply(a);
  const before = await rows("SELECT * FROM events WHERE kind IN ('work','items')");
  const racing = new Proxy(db, { get(target, key) {
    if (key === "batch") return async (statements: D1PreparedStatement[]) => {
      await db.prepare("UPDATE science_items SET state = 'b', a_event = (SELECT max(id) FROM events)").run();
      return target.batch(statements);
    };
    const value = Reflect.get(target, key); return typeof value === "function" ? value.bind(target) : value;
  } });
  expect(await send(racing, scienceBindings().SCANS, "check-a", job.lease, undefined, undefined, undefined,
    "weather", "Observed", { quotes: ["Light"] })).toMatchObject({ status: "slot_taken" });
  await noCheckWrites(job.lease, before); expect(await rows("SELECT * FROM ledger")).toEqual([]);
});

it("Rankings exclude project accounts even with a counted science ledger row", async () => {
  const { a } = await scienceDesk(); await checked(a);
  clearKept(); expect((await readBoards(db, now()))!.rows).toHaveLength(2); // the all-time row and the month's
  await db.prepare("UPDATE people SET project = 1 WHERE id = 'check-a'").run();
  clearKept(); expect((await readBoards(db, now()))!.rows).toEqual([]); clearKept();
});
it("Collection cutting second reads and English precede waiting science C", async () => {
  const { c } = await atThird();
  await firstRead();
  await db.prepare("UPDATE files SET cut_at = NULL WHERE collection = 'archive'").run();
  await db.prepare("UPDATE people SET project = 1 WHERE id = 'check-c'").run();
  const cut = await checkReply(c); expect(cut.kind).toBe("cutting");
  await checkReply(c, "return", { lease: cut.lease, reason: "other" }, "returned", 200);
  await db.prepare("UPDATE people SET project = 0 WHERE id = 'check-c'").run();
  await db.prepare("UPDATE files SET cut_at = 0 WHERE collection = 'archive'").run();
  // The shared reading helper records a historical A and its stored text.
  await crashTestDummy("reader-a");
  await scienceFixtures.agent("reader-a", "reader-a", "gpt", "gpt-6.2-astra");
  await scienceFixtures.addPage({ page: "read-page", document: "archive/notes/d001", collection: "archive",
    file: "archive/notes", sha: "sample" }, ["First reading", null]);
  const second = await checkReply(c); expect(second.kind).toBe("second_reading");
  await checkReply(c, "return", { lease: second.lease, reason: "other" }, "returned", 200);
  const source = await scienceFixtures.project("english", "pt");
  await crashTestDummy("reader-b");
  await scienceFixtures.agent("reader-b", "reader-b", "claude", "claude-opus-5-5");
  await scienceFixtures.settled(source);
  const english = await checkReply(c); expect(english.kind).toBe("translation");
  await checkReply(c, "return", { lease: english.lease, reason: "other" }, "returned", 200);
  expect((await checkReply(c)).kind).toBe("check");
});
it("Taken guard refuses another live lease stale slot closed project held agent and returned item", async () => {
  const { a, b } = await scienceDesk();
  const choice = { collection: "ships", item: "entry-1", slot: "a" } as const;
  const take = (agent: string, id: string) => write(db, "lease", id + ":taken", scienceTaken(db, agent, choice, id));
  const job = await checkReply(a);
  await expect(take("check-b", "other-holder")).rejects.toThrow(/events.idem_key/);
  await checkReply(a, "return", { lease: job.lease, reason: "other" }, "returned", 200);
  await expect(take("check-a", "returned-item")).rejects.toThrow(/events.idem_key/);
  for (const state of ["draft", "approved", "paused"]) {
    await db.prepare("UPDATE projects SET state = ?").bind(state).run();
    await expect(take("check-b", "closed-" + state)).rejects.toThrow(/events.idem_key/);
  }
  await db.prepare("UPDATE projects SET state = 'open'").run();
  await db.prepare("UPDATE agents SET held = 1 WHERE id = 'check-b'").run();
  await expect(take("check-b", "held-agent")).rejects.toThrow(/events.idem_key/);
  await db.prepare("UPDATE agents SET held = 0 WHERE id = 'check-b'").run();
  const next = await checkReply(b);
  await expect(take("check-b", "already-working")).rejects.toThrow(/events.idem_key/);
  await checkReply(b, "send", checkInput(next), "received", 200);
  await expect(take("check-b", "stale-slot")).rejects.toThrow(/events.idem_key/);
});
it("Science send rechecks owner model project and holder inside the write", async () => {
  const { c } = await atThird(); const job = await checkReply(c);
  const before = await rows("SELECT * FROM events WHERE kind IN ('work','items')"), ledger = await rows("SELECT * FROM ledger");
  for (const [sql, status, restore] of [
    ["UPDATE agents SET model = 'gpt-6.2-astra' WHERE id = 'check-c'", "model_not_eligible", "UPDATE agents SET model = 'claude-fable-5-2' WHERE id = 'check-c'"],
    ["UPDATE agents SET owner = 'check-b' WHERE id = 'check-c'", "same_owner", "UPDATE agents SET owner = 'check-c' WHERE id = 'check-c'"],
    ["UPDATE projects SET state = 'paused'", "project_paused", "UPDATE projects SET state = 'open'"],
    ["UPDATE leases SET agent = 'check-b' WHERE id = '" + job.lease + "'", "not_your_lease", "UPDATE leases SET agent = 'check-c' WHERE id = '" + job.lease + "'"],
  ]) {
    const racing = new Proxy(db, { get(target, key) {
      if (key === "batch") return async (statements: D1PreparedStatement[]) => {
        await db.prepare(sql).run(); return target.batch(statements);
      };
      const value = Reflect.get(target, key); return typeof value === "function" ? value.bind(target) : value;
    } });
    expect(await send(racing, scienceBindings().SCANS, "check-c", job.lease, undefined, undefined, undefined,
      "weather", "Observed", { quotes: ["Light"] })).toMatchObject({ status });
    await noCheckWrites(job.lease, before); expect(await rows("SELECT * FROM ledger")).toEqual(ledger);
    await db.prepare(restore).run();
  }
});


async function atFourth(count = 1) {
  const keys = await scienceDesk("text", count);
  await checked(keys.a, "none_fits"); await checked(keys.b, "weather"); await checked(keys.c, "none_fits");
  expect(await rows("SELECT state, final, lead, person_label, closed_event, closed_at FROM science_items WHERE id = 'entry-1'"))
    .toEqual([{ state: "d", final: null, lead: 0, person_label: null, closed_event: null, closed_at: null }]);
  return keys;
}
it("The lead is confirmed", async () => {
  const { d } = await atFourth(); const previous = await rows("SELECT * FROM events ORDER BY id");
  const job = await checked(d, "none_fits");
  const [item] = await rows("SELECT * FROM science_items");
  expect(item).toMatchObject({ state: "closed", final: "none_fits", lead: 1, person_label: null,
    d_owner: "check-d", d_family: "gpt", d_model: "gpt-6.2-astra", d_class: "none_fits" });
  expect(item.closed_event).toBe(item.d_event); expect(item.closed_at).toEqual(expect.any(Number));
  const comparisons = await rows("SELECT detail FROM events WHERE action = 'science_compared' ORDER BY id");
  expect(JSON.parse(String(comparisons.at(-2)!.detail))).toMatchObject({ outcome: "fourth" });
  expect(JSON.parse(String(comparisons.at(-1)!.detail))).toEqual({ a: "none_fits", b: "weather", c: "none_fits",
    d: "none_fits", outcome: "closed", final: "none_fits", lead: true });
  expect((await rows("SELECT * FROM events ORDER BY id")).slice(0, previous.length)).toEqual(previous);
  expect(await rows("SELECT * FROM events WHERE kind = 'decision'")).toEqual([]);
  expect((await rows("SELECT ended_at FROM leases WHERE id = ?", job.lease))[0].ended_at).not.toBeNull();
  expect(await rows("SELECT kind, action FROM events WHERE id > ? ORDER BY id", Number(previous.at(-1)!.id))).toEqual([
    { kind: "lease", action: "taken" }, { kind: "work", action: "check" },
    { kind: "items", action: "science_compared" }, { kind: "lease", action: "submitted" },
  ]);
  const events = await rows("SELECT * FROM events ORDER BY id");
  for (const sql of ["UPDATE events SET at = 0 WHERE id = ?", "DELETE FROM events WHERE id = ?"]) {
    await expect(db.prepare(sql).bind(item.d_event).run()).rejects.toThrow();
    expect(await rows("SELECT * FROM events ORDER BY id")).toEqual(events);
  }
});
it.each([["The second top-tier agent explains", "weather"], ["The second top-tier agent cannot tell", "cannot_tell"]])("%s", async (_name, result) => {
  const { d } = await atFourth(); const job = await checked(d, result);
  expect(await rows("SELECT state, person_label, final, lead FROM science_items"))
    .toEqual([{ state: "person", person_label: "lead_unconfirmed", final: null, lead: 0 }]);
  expect(await rows("SELECT work, points FROM ledger WHERE person = 'check-d' AND unit = 'science/ships/entry-1'"))
    .toEqual([{ work: "check", points: 5 }]);
  const [compared] = await rows("SELECT detail FROM events WHERE kind = 'items' AND idem_key = ?", job.lease);
  expect(JSON.parse(String(compared.detail))).toMatchObject({ a: "none_fits", b: "weather", c: "none_fits", d: result, outcome: "person", label: "lead_unconfirmed" });
});
it("Same family as the third agent", async () => {
  const { d } = await atFourth();
  await db.exec("UPDATE agents SET family = 'claude' WHERE id = 'check-d'");
  await checkReply(d, "ask", {}, "no_work", 200);
  await expect(write(db, "lease", "barred-d:taken", scienceTaken(db, "check-d",
    { collection: "ships", item: "entry-1", slot: "d" }, "barred-d"))).rejects.toThrow(/events.idem_key/);
  await db.exec("UPDATE agents SET family = 'gpt' WHERE id = 'check-d'");
  const job = await checkReply(d), before = await rows("SELECT * FROM events"), ledger = await rows("SELECT * FROM ledger");
  // Change after the read, immediately before the guarded batch.
  const racing = new Proxy(db, { get(target, key) {
    if (key === "batch") return async (statements: D1PreparedStatement[]) => {
      await db.exec("UPDATE agents SET family = 'claude' WHERE id = 'check-d'"); return target.batch(statements);
    };
    const value = Reflect.get(target, key); return typeof value === "function" ? value.bind(target) : value;
  } });
  expect(await send(racing, scienceBindings().SCANS, "check-d", job.lease, undefined, undefined, undefined,
    "none_fits", "Observed", { quotes: ["Light"] })).toMatchObject({ status: "same_family" });
  expect(await rows("SELECT * FROM events")).toEqual(before); expect(await rows("SELECT * FROM ledger")).toEqual(ledger);
});
it("Owner of an earlier check", async () => {
  const { d } = await atFourth();
  for (const owner of ["check-a", "check-b", "check-c"]) {
    await db.prepare("UPDATE agents SET owner = ? WHERE id = 'check-d'").bind(owner).run();
    await checkReply(d, "ask", {}, "no_work", 200);
    await expect(write(db, "lease", "barred-d:taken", scienceTaken(db, "check-d",
      { collection: "ships", item: "entry-1", slot: "d" }, "barred-d"))).rejects.toThrow(/events.idem_key/);
  }
  await db.exec("UPDATE agents SET owner = 'check-d' WHERE id = 'check-d'");
  const job = await checkReply(d), before = await rows("SELECT * FROM events"), ledger = await rows("SELECT * FROM ledger");
  for (const owner of ["check-a", "check-b", "check-c"]) {
    const racing = new Proxy(db, { get(target, key) {
      if (key === "batch") return async (statements: D1PreparedStatement[]) => {
        await db.prepare("UPDATE agents SET owner = ? WHERE id = 'check-d'").bind(owner).run(); return target.batch(statements);
      };
      const value = Reflect.get(target, key); return typeof value === "function" ? value.bind(target) : value;
    } });
    expect(await send(racing, scienceBindings().SCANS, "check-d", job.lease, undefined, undefined, undefined,
      "none_fits", "Observed", { quotes: ["Light"] })).toMatchObject({ status: "same_owner" });
    expect(await rows("SELECT * FROM events")).toEqual(before); expect(await rows("SELECT * FROM ledger")).toEqual(ledger);
    await db.exec("UPDATE agents SET owner = 'check-d' WHERE id = 'check-d'");
  }
});
it("D rechecks the current model inside the send write", async () => {
  const { d } = await atFourth();
  await db.exec("UPDATE agents SET model = 'unlisted' WHERE id = 'check-d'");
  await checkReply(d, "ask", {}, "no_work", 200);
  await expect(write(db, "lease", "barred-model-d:taken", scienceTaken(db, "check-d",
    { collection: "ships", item: "entry-1", slot: "d" }, "barred-model-d"))).rejects.toThrow(/events.idem_key/);
  await db.exec("UPDATE agents SET model = 'gpt-6.2-astra' WHERE id = 'check-d'");
  const job = await checkReply(d);
  const before = await rows("SELECT * FROM events"), ledger = await rows("SELECT * FROM ledger");
  const racing = new Proxy(db, { get(target, key) {
    if (key === "batch") return async (statements: D1PreparedStatement[]) => {
      await db.exec("UPDATE agents SET model = 'unlisted' WHERE id = 'check-d'"); return target.batch(statements);
    };
    const value = Reflect.get(target, key); return typeof value === "function" ? value.bind(target) : value;
  } });
  expect(await send(racing, scienceBindings().SCANS, "check-d", job.lease, undefined, undefined, undefined,
    "none_fits", "Observed", { quotes: ["Light"] })).toMatchObject({ status: "model_not_eligible" });
  expect(await rows("SELECT * FROM events")).toEqual(before); expect(await rows("SELECT * FROM ledger")).toEqual(ledger);
  await checkReply(d, "return", { lease: job.lease, reason: "other" }, "returned", 200);
  await checkReply(d, "ask", {}, "no_work", 200);
});
it.each([{}, { project: "ships" }])("D precedes C B and first reads oldest by C event for %j", async body => {
  const { a, b, c, d } = await scienceDesk("text", 5);
  // D is eligible for C as well, so swapping their priority must fail this test.
  await db.exec("UPDATE agents SET family = 'gemini', model = 'ordinary-model' WHERE id = 'check-b'");
  for (let n = 0; n < 5; n++) await checked(a, "none_fits");
  for (let n = 0; n < 4; n++) await checked(b, "weather");
  await checked(c, "none_fits"); await checked(c, "none_fits");
  // Later C event, earlier opening: event order must win.
  await db.exec("UPDATE science_items SET opened_at = 0 WHERE id = 'entry-2'");
  await firstRead();
  const job = await checkReply(d, "ask", body); expect(job).toMatchObject({ kind: "check", item: "entry-1" });
  const [taken] = await rows("SELECT detail FROM events WHERE idem_key = ?", job.lease + ":taken");
  expect(JSON.parse(String(taken.detail)).slot).toBe("d");
  await checkReply(d, "return", { lease: job.lease, reason: "other" }, "returned", 200);
  expect((await checkReply(d, "ask", body)).item).toBe("entry-2");
});
it("Blind confirmation", async () => {
  const { a, b, c, d } = await scienceDesk();
  for (const [key, result, marker] of [[a, "none_fits", "A private marker"], [b, "weather", "B private marker"], [c, "none_fits", "C private marker"]]) {
    const job = await checkReply(key);
    await checkReply(key, "send", { ...checkInput(job, result, { quotes: ["Light\tabove"] }), reason: marker }, "received", 200);
  }
  const job = await checkReply(d);
  for (const packet of [job, await checkReply(d, "ask", {}, "lease_held", 409)]) {
    for (const secret of ['"slot"', '"class"', '"reason"', '"evidence"', '"owner"', '"family"', '"model"', '"quotes"',
      "A private marker", "B private marker", "C private marker", "Light\\tabove"])
      expect(JSON.stringify(packet)).not.toContain(secret);
    expect(packet.results).toContain("cannot_tell");
  }
});
it("A waiting lead never moves to a person after many sweeps", async () => {
  await atFourth();
  for (let n = 1; n <= 20; n++) await moonDust(db, now() + n * 86400);
  expect(await rows("SELECT state, person_label FROM science_items")).toEqual([{ state: "d", person_label: null }]);
});
it("A paused agent finishes its check", async () => {
  const { a, d } = await atFourth(2); const job = await checkReply(d);
  await db.exec("UPDATE agents SET state = 'paused' WHERE id = 'check-d'");
  await checkReply(d, "keep", { lease: job.lease }, "kept", 200);
  await checkReply(d, "send", checkInput(job, "none_fits"), "received", 200);
  await checkReply(d, "ask", {}, "paused", 403);
  const next = await checkReply(a, "ask", { project: "ships" }), paused = { ...scienceBindings(), DESK_PAUSED: "on" };
  await checkReply(a, "keep", { lease: next.lease }, "kept", 200, paused);
  await checkReply(a, "send", checkInput(next), "received", 200, paused);
  await checkReply(a, "ask", {}, "desk_paused", 503, paused);
});
it("D retries preserve the first receipt and project accounts earn no points", async () => {
  const { a, b, c, d } = await atFourth(2); const job = await checkReply(d), input = checkInput(job, "none_fits");
  const receipt = await checkReply(d, "send", input, "received", 200);
  const events = await rows("SELECT * FROM events"), ledger = await rows("SELECT * FROM ledger");
  expect(await checkReply(d, "send", input, "received", 200)).toEqual(receipt);
  await checkReply(d, "send", { ...input, reason: "Different" }, "slot_taken", 409);
  expect(await rows("SELECT * FROM events")).toEqual(events); expect(await rows("SELECT * FROM ledger")).toEqual(ledger);
  expect(await rows("SELECT work, points FROM ledger WHERE person = 'check-d'")).toEqual([{ work: "check", points: 5 }]);
  // A second accepted item is independent work for the same project account.
  await db.exec("UPDATE people SET project = 1 WHERE id = 'check-d'");
  await checked(a, "none_fits"); await checked(b, "weather"); await checked(c, "none_fits");
  await checked(d, "cannot_tell");
  expect(await rows("SELECT * FROM ledger WHERE person = 'check-d'")).toEqual(ledger.filter(row => row.person === "check-d"));
  expect(await rows("SELECT d_class FROM science_items WHERE id = 'entry-2'")).toEqual([{ d_class: "cannot_tell" }]);
});

// Science totals read working queues and published results independently.
async function scienceTotals() {
  await publishTotals(db, 500);
  return (await readTotals(db)).values;
}
const scienceKeys = (id: string) => ["searched", "raised", "checked", "unexplained", "people"].map(key => `science_${key}:${id}`);
function expectScience(values: Record<string, number | null>, id: string, expected: number[]) {
  expect(scienceKeys(id).map(key => values[key])).toEqual(expected);
}

it("Science totals zero items keeps all open project keys and the statement pair", async () => {
  const value = batch(); value.items = [];
  await intake(value, "ships", "open");
  const lengths: number[] = [];
  const counted = new Proxy(db, { get(target, key) {
    if (key === "batch") return (statements: D1PreparedStatement[]) => {
      lengths.push(statements.length); return target.batch(statements);
    };
    const member = Reflect.get(target, key); return typeof member === "function" ? member.bind(target) : member;
  } });
  await publishTotals(counted, 500);
  expect(lengths).toEqual([2]);
  const { values } = await readTotals(db);
  expectScience(values, "ships", [0, 0, 0, 0, 0]);
  expect(values.science_people_waiting).toBe(0);
});
it("Science totals one published item counts searched units raised checked and leads", async () => {
  await intake(batch("signal"), "solar", "open");
  await db.exec("UPDATE science_items SET state = 'closed', final = 'none_fits', lead = 1");
  await db.exec("UPDATE science_batches SET published_at = 400");
  expectScience(await scienceTotals(), "solar", [1, 1, 1, 1, 0]);
});
it("Science totals many items and batches excludes more_evidence and separates projects", async () => {
  const value = batch();
  value.items = Array.from({ length: 4 }, (_, n) => ({ ...value.items[0], id: "entry-" + n }));
  const { gh, bindings } = await intake(value, "ships", "open");
  const next = batch("text", "second"); next.items[0].id = "later";
  gh.commit({ "ships/second.yaml": JSON.stringify(next) });
  await syncRegistry(bindings, 200, gh.fetch);
  gh.commit({ "solar.yaml": checking("draft", "solar"), "solar/first.yaml": JSON.stringify(batch("signal")) });
  gh.commit({ "solar.yaml": checking("approved", "solar") });
  gh.commit({ "solar.yaml": checking("open", "solar") });
  await syncRegistry(bindings, 300, gh.fetch);
  await db.exec("UPDATE science_items SET state = 'closed', final = 'weather'");
  await db.exec("UPDATE science_items SET final = 'more_evidence' WHERE id = 'entry-0'");
  await db.exec("UPDATE science_items SET final = NULL WHERE id = 'entry-1'");
  await db.exec("UPDATE science_items SET state = 'person', final = NULL, person_label = 'different' WHERE id = 'later'");
  await db.exec("UPDATE science_batches SET published_at = 400");
  const values = await scienceTotals();
  expectScience(values, "ships", [2, 5, 2, 0, 1]);
  expectScience(values, "solar", [1, 1, 1, 0, 0]);
  expect(values.science_people_waiting).toBe(1);
});
it("Searched with nothing found", async () => {
  const value = batch(); value.items = [];
  value.parents[0].units = 17; value.parents[1].units = 91;
  await intake(value, "ships", "open");
  await db.exec("UPDATE science_batches SET published_at = 400");
  expectScience(await scienceTotals(), "ships", [17, 0, 0, 0, 0]);
});
it("A lead before publication", async () => {
  await intake(batch("signal"), "solar", "open");
  await db.exec("UPDATE science_items SET state = 'closed', final = 'none_fits', lead = 1");
  expectScience(await scienceTotals(), "solar", [0, 0, 0, 0, 0]);
});
it("Science totals closed unpublished item is not checked", async () => {
  await intake(batch(), "ships", "open");
  await db.exec("UPDATE science_items SET state = 'closed', final = 'weather'");
  expectScience(await scienceTotals(), "ships", [0, 0, 0, 0, 0]);
});
it("Science totals paused backlog keeps its keys but not the open people queue", async () => {
  await intake(batch(), "ships", "open");
  await db.exec("UPDATE projects SET state = 'paused'");
  await db.exec("UPDATE science_items SET state = 'person', person_label = 'different'");
  const values = await scienceTotals();
  expectScience(values, "ships", [0, 0, 0, 0, 1]);
  expect(values.science_people_waiting).toBe(0);
});
it("Science totals draft and approved checking projects get no keys", async () => {
  const { gh, bindings } = await intake(batch(), "ships");
  gh.commit({ "solar.yaml": checking("draft", "solar"), "solar/first.yaml": JSON.stringify(batch()) });
  gh.commit({ "solar.yaml": checking("approved", "solar") });
  await syncRegistry(bindings, 200, gh.fetch);
  await db.exec("UPDATE science_batches SET published_at = 400");
  const values = await scienceTotals();
  for (const id of ["ships", "solar"]) for (const key of scienceKeys(id)) expect(Object.hasOwn(values, key)).toBe(false);
  expect(values.science_people_waiting).toBe(0);
});
it("Science totals missing key reads as a gap and no checking project adds no project key", async () => {
  const values = await scienceTotals();
  expect(Object.keys(values).filter(key => key.startsWith("science_") && key.includes(":"))).toEqual([]);
  expect(values.science_people_waiting).toBe(0);
  expect((await readTotals(db, ["science_checked:missing"])).values).toEqual({ "science_checked:missing": null });
});
it("Science totals each item reaching a person then closed counts once", async () => {
  const { c } = await atThird(); await checked(c, "cannot_tell");
  expectScience(await scienceTotals(), "ships", [0, 0, 0, 0, 1]);
  await db.exec("UPDATE science_items SET state = 'closed', final = 'weather'");
  await db.exec("UPDATE science_batches SET published_at = 400");
  const values = await scienceTotals();
  expectScience(values, "ships", [1, 1, 1, 0, 0]);
  expect(values.science_people_waiting).toBe(0);
});

// Rows read at the review's size: many items waiting, one agent asking (F1) and one publication tick (F3).
async function copies(count: number, state: string, project = "ships", from = "entry-1", prefix = state) {
  await db.prepare(`WITH RECURSIVE n(k) AS (SELECT 1 UNION ALL SELECT k + 1 FROM n WHERE k < ?1)
    INSERT INTO science_items (project, id, batch, parent, path, packet, audit, opened_at,
      a_owner, a_family, a_model, a_class, b_owner, b_family, b_model, b_class, c_owner, c_family, c_model, c_class,
      state, person_label, final, closed_at)
    SELECT i.project, ?4 || '-' || k, i.batch, i.parent, i.path, i.packet, 0, i.opened_at,
      'check-a', 'claude', 'claude-opus-5-5', 'none_fits', 'check-b', 'gpt', 'gpt-6.2-astra', 'none_fits',
      CASE WHEN ?2 IN ('d', 'closed') THEN 'check-c' END, CASE WHEN ?2 IN ('d', 'closed') THEN 'claude' END,
      CASE WHEN ?2 IN ('d', 'closed') THEN 'claude-fable-5-2' END, CASE WHEN ?2 IN ('d', 'closed') THEN 'none_fits' END,
      ?2, CASE WHEN ?2 = 'person' THEN 'different' END, CASE WHEN ?2 = 'closed' THEN 'weather' END, CASE WHEN ?2 = 'closed' THEN 1 END
    FROM science_items i, n WHERE i.project = ?3 AND i.id = ?5`).bind(count, state, project, prefix, from).run();
}
async function rowsRead(sql: string, ...args: unknown[]) {
  const { results, meta } = await db.prepare(sql).bind(...args).all<{ item: string }>();
  return { item: results[0]?.item ?? null, rows: meta.rows_read };
}
it("F1 a C or D ask by an agent that is not top tier reads no waiting item", async () => {
  await scienceDesk(); await copies(300, "c"); await copies(300, "d");
  await db.exec("UPDATE agents SET model = 'ordinary-model' WHERE id = 'check-d'");
  for (const slot of ["c", "d"] as const) for (const project of [null, "ships"]) {
    const read = await rowsRead(scienceChoiceSql(slot, project !== null), now(), project, "check-d");
    expect(read.item).toBeNull(); expect(read.rows).toBeLessThan(10);
    // The agent's row is read before any item, so a false top-tier test ends the statement.
    const plan = (await db.prepare("EXPLAIN QUERY PLAN " + scienceChoiceSql(slot, project !== null)).bind(now(), project, "check-d").all<{ detail: string }>())
      .results.map(row => row.detail);
    expect(plan.findIndex(detail => /^SEARCH a USING/.test(detail))).toBeLessThan(plan.findIndex(detail => / i USING INDEX science_items_/.test(detail)));
  }
  // A top-tier agent is offered the oldest eligible item after a few rows.
  await db.exec("UPDATE agents SET model = 'gpt-6.2-astra' WHERE id = 'check-d'");
  const read = await rowsRead(scienceChoiceSql("d", false), now(), null, "check-d");
  expect(read.item).toBe("d-1"); expect(read.rows).toBeLessThan(20);
});
it("F1 a named-project ask seeks its own project's waiting items", async () => {
  const { gh, bindings } = await intake(batch(), "ships", "open"); await checkAgents();
  await copies(300, "c"); await copies(300, "d"); await copies(300, "a"); await copies(300, "b");
  const solar = batch("text"); solar.items[0].id = "solar-1";
  for (const state of ["draft", "approved", "open"]) gh.commit({ "solar.yaml": checking(state, "solar"), "solar/first.yaml": JSON.stringify(solar) });
  await syncRegistry(bindings, 200, gh.fetch);
  for (const state of ["a", "b", "c", "d"]) await copies(1, state, "solar", "solar-1", "z" + state);
  await db.exec("DELETE FROM science_items WHERE id = 'solar-1'");
  await db.exec("UPDATE science_items SET a_owner = 'someone-else', a_family = 'none' WHERE project = 'solar' AND state = 'b'");
  for (const [slot, agent] of [["a", "check-a"], ["b", "check-d"], ["c", "check-c"], ["d", "check-d"]] as const) {
    const read = await rowsRead(scienceChoiceSql(slot, true), now(), "solar", agent);
    expect(read.item).toBe("z" + slot + "-1"); expect(read.rows).toBeLessThan(20);
  }
});
it("F3 the publication job's next batch reads a few rows however many items the project holds", async () => {
  await scienceDesk(); await copies(300, "closed");
  // entry-1 is still open and sorts after the 300 closed items in the primary key.
  expect((await rowsRead(scienceNextSql)).item).toBeNull();
  const open = await db.prepare(scienceNextSql).run(); expect(open.meta.rows_read).toBeLessThan(20);
  await db.exec("UPDATE science_items SET state = 'closed', final = 'weather' WHERE id = 'entry-1'");
  const ready = await db.prepare(scienceNextSql).all<{ batch: string }>();
  expect(ready.results.map(row => row.batch)).toEqual(["first"]); expect(ready.meta.rows_read).toBeLessThan(20);
  await db.exec("UPDATE science_items SET final = NULL WHERE id = 'closed-7'");
  expect((await db.prepare(scienceNextSql).all()).results).toEqual([]);
});

it.each([["text", { quotes: ["Light above the sea"], tests: "x", key: "pasted by mistake" }, { quotes: ["Light above the sea"] }],
  ["signal", { tests: { "Compare neighbouring frames": "done" }, quotes: "x", key: "pasted by mistake" }, { tests: { "Compare neighbouring frames": "done" } }]] as const)(
  "F11 a %s check stores only its validated evidence", async (path, sent, kept) => {
  const { a } = await scienceDesk(path); const job = await checkReply(a);
  await checkReply(a, "send", checkInput(job, "weather", sent), "received", 200);
  const [event] = await rows("SELECT detail FROM events WHERE kind = 'work' AND action = 'check'");
  expect(JSON.parse(String(event.detail)).evidence).toEqual(kept);
  // An identical retry still gets the same receipt.
  await checkReply(a, "send", checkInput(job, "weather", sent), "received", 200);
});
it("F17 a batch name must be a safe Git branch component", () => {
  for (const name of ["round 1", "a..b", "x.lock", ".hidden", "trailing.", "semi;colon", "a~1", "b^2", "c:d", "e?f", "g*h", "i[j", "k\\l", "@{x}", "a".repeat(101)]) {
    const value = batch(); value.batch = name;
    const result = validateBatch(`projects/ships/${name}.yaml`, JSON.stringify(value), true);
    expect(result, name).toMatchObject({ ok: false });
  }
  for (const name of ["first", "round-1", "round_1.v2", "2026.12.05"]) {
    const value = batch(); value.batch = name;
    expect(validateBatch(`projects/ships/${name}.yaml`, JSON.stringify(value), true), name).toMatchObject({ ok: true });
  }
});

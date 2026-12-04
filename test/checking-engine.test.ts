import { applyD1Migrations, reset, type D1Migration } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { expect, it } from "vitest";
import { stringify } from "yaml";
import { validateBatch, type ScienceBatch } from "../src/science/batch";
import { afterThird, afterTwo, thirdEligible, topTier, topTierModels, topTierSql } from "../src/science/rule";
import { syncRegistry } from "../src/registry/sync";
import { db, rows } from "./desk-fixtures";
import { FakeGitHub, pages, project, registryEnv } from "./registry-github-fake";

function batch(path: "text" | "signal" = "text", name = "first"): ScienceBatch {
  return { batch: name, path, revision: "sample-1", settings: {}, question: "What explains this observation?",
    results: ["weather", "instrument"], tests: path === "signal" ? ["Compare neighbouring frames"] : [],
    source: { credit: "Sample holder", url: "https://example.org/source", rights: "Public domain", copy: true },
    parents: [{ ref: "parent-1", status: "searched", units: 1, usable: 8, total: 10, unit: "frames", domain: "Sample day" },
      { ref: "empty", status: "incomplete", units: 1, usable: null, total: null, unit: "frames", domain: "Another day" }],
    items: path === "text" ? [{ id: "entry-1", parent: "parent-1", ref: "Remark 1", date: "1800-01-01",
      limitations: "A transcription", text: "Light above the sea", context: "Before dawn" }] : [
      { id: "candidate-1", parent: "parent-1", ref: "Frame 1", date: "2026-01-01", limitations: "Reduced frame",
        frames: [{ sha256: "a".repeat(64), caption: "Marked frame", role: "marked" }], known_objects: ["Sun"] }],
  };
}

function frames(value: ScienceBatch) {
  const item = value.items[0];
  if (!("frames" in item)) throw new Error("Expected a signal fixture");
  return item.frames;
}

function checking(state = "draft", id = "ships") {
  return JSON.stringify({ ...JSON.parse(project(state, id)), kind: "checking" });
}

async function intake(value = batch(), id = "ships", state = "draft") {
  const gh = new FakeGitHub();
  gh.commit({ [`${id}/${value.batch}.yaml`]: JSON.stringify(value), [`${id}.yaml`]: checking("draft", id) });
  if (state !== "draft") gh.commit({ [`${id}.yaml`]: checking("approved", id) });
  if (state === "open") gh.commit({ [`${id}.yaml`]: checking("open", id) });
  const bindings = await registryEnv();
  await syncRegistry(bindings, 100, gh.fetch);
  return { gh, bindings };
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
  expect(batchColumns).toEqual(["project", "batch", "path", "blob", "method", "accepted_at", "branch", "files", "pr", "head", "pub_state", "published_at"]);
  const itemColumns = (await rows("PRAGMA table_info(science_items)")).map(row => row.name);
  for (const slot of ["a", "b", "c"]) {
    for (const field of ["event", "owner", "family", "model", "class"]) expect(itemColumns).toContain(`${slot}_${field}`);
  }
  for (const field of ["person_label", "final", "lead", "closed_event", "closed_at"]) expect(itemColumns).toContain(field);
  for (const assignment of ["audit = 2", "lead = 2", "state = 'unknown'", "path = 'other'", "state = 'person'",
    "person_label = 'unknown'", "packet = 'not-json'"]) {
    await expect(db.prepare(`UPDATE science_items SET ${assignment}`).run()).rejects.toThrow();
  }
  await expect(db.prepare("UPDATE science_parents SET usable = total + 1 WHERE total IS NOT NULL").run()).rejects.toThrow();
  const indexes = await rows("SELECT name, sql FROM sqlite_master WHERE type = 'index' AND name LIKE 'science_items_%' ORDER BY name");
  expect(indexes).toHaveLength(5);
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
    ...["none_fits", "cannot_tell"].map(result => ({ ...valid, results: [result] })),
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

it("Top tier matches only the three declared ids, regardless of case", () => {
  expect(topTierModels).toEqual(["claude-fable-5-2", "claude-opus-5-5", "gpt-6.2-astra"]);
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
  ["Both say None fits", "none_fits", "none_fits", "none_fits", false, { outcome: "closed", final: "none_fits", lead: true }],
  ["One first check and the third agent say None fits", "none_fits", "weather", "none_fits", false, { outcome: "closed", final: "none_fits", lead: true }],
  ["B and C say None fits", "weather", "none_fits", "none_fits", false, { outcome: "closed", final: "none_fits", lead: true }],
  ["The third agent explains", "none_fits", "weather", "weather", false, { outcome: "closed", final: "weather", lead: false }],
  ["The third agent disagrees with both", "none_fits", "none_fits", "weather", false, { outcome: "person", label: "different" }],
  ["C none_fits against two explanations goes to a person", "weather", "instrument", "none_fits", false, { outcome: "person", label: "different" }],
  ["The third agent cannot tell", "weather", "weather", "cannot_tell", false, { outcome: "person", label: "cannot_tell" }],
] as const)("%s", (_name, a, b, c, audit, expected) => { expect(afterThird(a, b, c, audit)).toEqual(expected); });

it("Unaudited agreements and audited none_fits use the different label", () => {
  expect(afterThird("weather", "weather", "instrument", false)).toEqual({ outcome: "person", label: "different" });
  expect(afterThird("none_fits", "none_fits", "weather", true)).toEqual({ outcome: "person", label: "different" });
});

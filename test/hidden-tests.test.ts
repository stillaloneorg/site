import { describe, expect, it, vi } from "vitest";
import { hash, now } from "../src/accounts/session";
import { agreedText, compare } from "../src/desk/compare";
import { exportDesk } from "../src/desk/export";
import { moonDust } from "../src/desk/leases";
import { canonical, holdStatements, inline, lineKind, seedSet, sha256, verifySet, type Hold, type Query, type Store } from "../src/desk/pool";
import { decideLine, recordReading } from "../src/desk/reading";
import { app } from "../src/index";
import { fooFighter, fileRow, crashTestDummy, thirdChecked } from "./desk-fixtures";
import { device, hidden, origin, redirect, signedInPerson, testEnv, type Device } from "./helpers/sign-in";

const { DB: db, SCANS, EXPORTS } = testEnv();
const query: Query = { all: async (sql, ...args) => (await db.prepare(inline(sql, args)).all()).results as never };
function store(bucket: R2Bucket): Store {
  return {
    get: async key => (await bucket.get(key))?.text() ?? null,
    head: async key => (await bucket.head(key)) !== null,
    put: async (key, body) => { await bucket.put(key, body); },
  };
}
const scans = store(SCANS), output = store(EXPORTS);
const f1 = "sample/f1", f2 = "sample/f2", f3 = "sample/f3";
const recordKey = (digest: string) => `pool/sample/pages/${digest}.json`;
const setKey = (digest: string) => `pool/sample/sets/${digest}.json`;
type Revision = { project: string; language: string; files: string[]; pages: { page: string; record: string }[] };

async function revision(digest: string) {
  return (await EXPORTS.get(setKey(digest)))!.json<Revision>();
}

async function collection(...files: string[]) {
  await db.prepare(`INSERT INTO projects (id, kind, state, data, "commit", changed_at)
    VALUES ('sample', 'collection', 'open', '{"language":"pt"}', 'sample', 0)`).run();
  for (const file of files) await fileRow(file, "sample", { cut: 0 });
  for (const id of ["owner-a", "owner-b", "decider"]) await crashTestDummy(id);
  await fooFighter("agent-a", "owner-a", "claude", "sample-amber", "high");
  await fooFighter("agent-b", "owner-b", "gpt", "sample-blue", null);
}

async function addPage(file: string, n: number, a: string, b: string | null = a, shown = true) {
  const page = file + "/p" + String(n).padStart(3, "0"), document = file + "/d001";
  const fingerprint = shown ? await hash("scan " + page) : null;
  await db.prepare(`INSERT INTO units (id, file, holder_page, document, collection, state,
    opened_at, changed_at, scan_use, scan_sha256) VALUES (?, ?, ?, ?, 'sample', 'not_started', 0, 0, ?, ?)`)
    .bind(page, file, n, document, shown ? "shown" : "none", fingerprint).run();

  async function read(text: string, first?: number) {
    const slot = first === undefined ? "a" : "b", reader = "agent-" + slot;
    const at = slot === "a" ? 10 : 20, lease = crypto.randomUUID();
    const digest = await hash(text), json = JSON.stringify([{ page, text, sha256: digest }]);
    const object = `attempts/${lease}-${await hash(json)}.json`;
    await scans.put(object, json);
    await db.prepare(`INSERT INTO events (at, kind, action, idem_key, ref, agent, person, family, model, collection, document, detail)
      SELECT ?, 'lease', 'submitted', ?, ?, id, owner, family, model, 'sample', ?, ? FROM agents WHERE id = ?`)
      .bind(at, lease + ":ended", lease, document, JSON.stringify({ texts: object, pages: { [page]: digest } }), reader).run();
    const { id } = await recordReading(db, { page, agent: reader, attempt: lease + ":" + page, at, result: "passed_checks",
      comparison: first === undefined ? undefined : { reading: first, items: compare(a, text).open, rule: "layout-2" } });
    return { id, object, digest };
  }
  const first = await read(a);
  const second = b === null ? null : await read(b, first.id);
  await thirdChecked(page);
  return { page, document, fingerprint, first, second };
}

it("The seed keeps both readings and every decision of a settled page", async () => {
  await collection(f1, f2, f3);
  const plain = await addPage(f1, 1, "Stamp in violet");
  const a = "Ballot ☐\nBearing [illegible]\nCrate copper\nLabel raincoat";
  const b = "Ballot ☑\nBearing north\nCrate silver\nLabel rain-\ncoat";
  const sheet = await addPage(f1, 2, a, b);
  const { open, fromB } = compare(a, b);
  expect(open).toHaveLength(3);
  expect(fromB).toHaveLength(1);
  const lines = await query.all<{ id: string }>("SELECT id FROM lines WHERE unit = ? ORDER BY a_start", sheet.page);
  const answers = ["a", "b", "neither"] as const;
  for (const [i, answer] of answers.entries()) {
    await decideLine(db, { line: lines[i].id, decision: "vote-" + i, person: "decider", answer, at: 30 + i });
  }
  const replacement = (await db.prepare("SELECT id FROM lines WHERE unit = ? AND status = 'open'")
    .bind(sheet.page).first<string>("id"))!;
  await decideLine(db, { line: replacement, decision: "vote-again", person: "decider", answer: "b", at: 33 });
  const other = await addPage(f2, 1, "Loose leaf");
  await addPage(f2, 2, "Pending leaf", null);
  await addPage(f3, 1, "Intact leaf before the damaged one");
  const mj12 = await addPage(f3, 2, "Original slip");
  const changed = "Altered slip";
  await scans.put(mj12.first.object, JSON.stringify([{ page: mj12.page, text: changed, sha256: await hash(changed) }]));

  const seed = await seedSet(query, scans, output, "sample", [f1, f2]);
  expect(seed).toMatchObject({ pages: 3, skipped: 1 });
  const set = await revision(seed.digest);
  expect(set).toEqual({ project: "sample", language: "pt", files: [f1, f2],
    pages: [plain, sheet, other].map(({ page }) => ({ page, record: expect.stringMatching(/^[0-9a-f]{64}$/) })) });
  const keys = [setKey(seed.digest), ...set.pages.map(p => recordKey(p.record))];
  const objects = (await EXPORTS.list()).objects;
  expect(objects.map(o => o.key).sort()).toEqual([...keys].sort());
  expect(seed.bytes).toBe(objects.reduce((sum, o) => sum + o.size, 0));
  for (const key of keys) {
    const body = (await output.get(key))!;
    expect(key.split("/").at(-1)).toBe(await hash(body) + ".json");
    expect(body).toBe(canonical(JSON.parse(body)));
  }
  expect(JSON.parse((await output.get(keys[1]))!).lines).toEqual([]);
  const record = JSON.parse((await output.get(keys[2]))!);
  expect(record.text).toBe(agreedText(a, b, [
    { span: open[0], side: "A" }, { span: open[1], side: "B" }, { span: open[2], side: "B" },
    ...fromB.map(span => ({ span, side: "B" as const })),
  ]));
  expect(record).toEqual({
    page: sheet.page, file: f1, document: sheet.document, scan_use: "shown", scan_sha256: sheet.fingerprint,
    rule: "layout-2", settled_at: 33, text: "Ballot ☐\nBearing north\nCrate silver\nLabel rain-\ncoat",
    readings: [
      { slot: "a", event: sheet.first.id, agent: "agent-a", owner: "owner-a", family: "claude", model: "sample-amber",
        effort: "high", at: 10, sha256: sheet.first.digest, text: a },
      { slot: "b", event: sheet.second!.id, agent: "agent-b", owner: "owner-b", family: "gpt", model: "sample-blue",
        effort: null, at: 20, sha256: sheet.second!.digest, text: b },
    ],
    lines: [
      { line: lines[0].id, a: [6, 10], b: [6, 10], kind: "checkbox", status: "decided",
        answer: "a", text: null, control: null, decider: "decider", at: 30, replacement: null },
      { line: lines[1].id, a: [18, 30], b: [18, 24], kind: "mark", status: "decided",
        answer: "b", text: null, control: null, decider: "decider", at: 31, replacement: null },
      { line: lines[2].id, a: [36, 43], b: [30, 37], kind: "text", status: "returned",
        answer: "neither", text: null, control: null, decider: "decider", at: 32, replacement },
      { line: replacement, a: [36, 43], b: [30, 37], kind: "text", status: "decided",
        answer: "b", text: null, control: null, decider: "decider", at: 33, replacement: null },
    ],
  });

  const put = vi.fn(output.put), observed = { ...output, put };
  expect(await seedSet(query, scans, observed, "sample", [f2, f1, f2])).toEqual(seed);
  await expect(seedSet(query, scans, observed, "sample", [f3])).rejects.toThrow();
  await SCANS.delete(mj12.first.object);
  await expect(seedSet(query, scans, observed, "sample", [f3])).rejects.toThrow();

  // Model an older desk writing E4 at submission time. Existing events are append-only.
  await db.prepare(`CREATE TRIGGER older_comparison BEFORE INSERT ON events
    WHEN NEW.kind = 'items' AND NEW.action = 'compared' AND NEW.detail ->> '$.rule' = 'layout-2'
    BEGIN
      INSERT INTO events (at, kind, action, idem_key, collection, document, item, n, detail)
      VALUES (NEW.at, NEW.kind, NEW.action, NEW.idem_key, NEW.collection, NEW.document, NEW.item, NEW.n,
        json_set(NEW.detail, '$.rule', 'sample-old-rule'));
      SELECT RAISE(IGNORE);
    END`).run();
  await addPage(f2, 3, "Older slip");
  await expect(seedSet(query, scans, observed, "sample", [f2])).rejects.toThrow();
  expect(put).not.toHaveBeenCalled();
  expect((await EXPORTS.list()).objects.map(o => o.key)).toEqual(objects.map(o => o.key));
});

it("The seed records a typed answer and builds the page text with the shared splice", async () => {
  await collection(f1);
  const a = "Wrap raincoat here\nInk amber\nSeal intact";
  const b = "Wrap rain-\ncoat here\nInk teal\nSeal intact";
  const sheet = await addPage(f1, 1, a, b);
  expect(compare(a, b).open).toHaveLength(1);
  expect(compare(a, b).fromB).toHaveLength(1);
  await db.prepare("UPDATE units SET text_use = 'publish' WHERE id = ?").bind(sheet.page).run();
  await SCANS.put("scans/" + sheet.page, "scan " + sheet.page, {
    httpMetadata: { contentType: "image/png" }, customMetadata: { sha256: sheet.fingerprint! },
  });
  const lines = await query.all<{ id: string }>("SELECT id FROM lines WHERE unit = ? AND status = 'open'", sheet.page);
  expect(lines).toHaveLength(1);
  const decision = await decideLine(db, { line: lines[0].id, decision: "seed-typed", person: "decider",
    answer: "text", text: "faded ink", at: 30,
    review: { control: "text", scan: sheet.fingerprint, sitting: 21, served_at: 24, delay: 0 },
  });
  expect(decision).toMatchObject({ status: "settled" });

  const { pages, skipped, digest } = await seedSet(query, scans, output, "sample", [f1]);
  expect({ pages, skipped }).toEqual({ pages: 1, skipped: 0 });
  const set = await revision(digest);
  const record = JSON.parse((await output.get(recordKey(set.pages[0].record)))!);
  expect(record).toEqual({
    page: "sample/f1/p001", file: "sample/f1", document: "sample/f1/d001", scan_use: "shown",
    scan_sha256: sheet.fingerprint, rule: "layout-2", settled_at: 30,
    text: "Wrap rain-\ncoat here\nInk faded ink\nSeal intact",
    readings: [
      { slot: "a", event: sheet.first.id, agent: "agent-a", owner: "owner-a", family: "claude", model: "sample-amber",
        effort: "high", at: 10, sha256: sheet.first.digest, text: "Wrap raincoat here\nInk amber\nSeal intact" },
      { slot: "b", event: sheet.second!.id, agent: "agent-b", owner: "owner-b", family: "gpt", model: "sample-blue",
        effort: null, at: 20, sha256: sheet.second!.digest, text: "Wrap rain-\ncoat here\nInk teal\nSeal intact" },
    ],
    lines: [
      { line: lines[0].id, a: [22, 28], b: [24, 29], kind: "text", status: "decided",
        answer: "text", text: "faded ink", control: "text", decider: "decider", at: 30, replacement: null },
    ],
  });
  expect(await verifySet(output, "sample", digest)).toEqual({ pages: 1, digest });
});

it("The seed reads back and a changed byte fails", async () => {
  await collection(f1);
  await addPage(f1, 1, "Blue slip");
  await addPage(f1, 2, "Gold slip");
  const { pages, digest } = await seedSet(query, scans, output, "sample", [f1]);
  expect(await verifySet(output, "sample", digest)).toEqual({ pages, digest });
  const fresh = await revision(digest);
  async function storeRevision(pages: Revision["pages"]) {
    const body = canonical({ ...fresh, pages }), digest = await hash(body);
    await output.put(setKey(digest), body);
    return digest;
  }
  const [first, second] = fresh.pages;
  const duplicate = await storeRevision([first, first]);
  await expect(verifySet(output, "sample", duplicate)).rejects.toThrow("entry 1: set pages not in order");
  const reversed = await storeRevision([second, first]);
  await expect(verifySet(output, "sample", reversed)).rejects.toThrow("entry 1: set pages not in order");
  const uppercase = await storeRevision([{ page: first.page, record: first.record.toUpperCase() }]);
  await expect(verifySet(output, "sample", uppercase)).rejects.toThrow("entry 0: record reference invalid");
  const pageOnly = canonical({ page: first.page }), pageOnlyDigest = await hash(pageOnly);
  await output.put(recordKey(pageOnlyDigest), pageOnly);
  const incomplete = await storeRevision([{ page: first.page, record: pageOnlyDigest }]);
  await expect(verifySet(output, "sample", incomplete)).rejects.toThrow("entry 0: record fields missing");
  const swapped = canonical({ ...fresh, pages: [
    { page: fresh.pages[0].page, record: fresh.pages[1].record },
    { page: fresh.pages[1].page, record: fresh.pages[0].record },
  ] });
  const swappedDigest = await hash(swapped);
  await output.put(setKey(swappedDigest), swapped);
  await expect(verifySet(output, "sample", swappedDigest)).rejects.toThrow("entry 0: record page differs");
  const set = await revision(digest), entry = set.pages[1], key = recordKey(entry.record);
  const body = (await output.get(key))!;
  expect(body).toContain("Gold slip");
  await output.put(key, body.replace("Gold slip", "Cold slip"));
  await expect(verifySet(output, "sample", digest)).rejects.toThrow();
  await EXPORTS.delete(key);
  await expect(verifySet(output, "sample", digest)).rejects.toThrow();

  // Give the noncanonical record its correct hash so verification must also check its bytes are canonical.
  const padded = body + " ";
  entry.record = await hash(padded);
  await output.put(recordKey(entry.record), padded);
  const revised = canonical(set), revisedDigest = await hash(revised);
  await output.put(setKey(revisedDigest), revised);
  await expect(verifySet(output, "sample", revisedDigest)).rejects.toThrow();
  await output.put(key, body);
  const paddedSet = (await output.get(setKey(digest)))! + " ", paddedDigest = await hash(paddedSet);
  await output.put(setKey(paddedDigest), paddedSet);
  await expect(verifySet(output, "sample", paddedDigest)).rejects.toThrow();
  await output.put(setKey(digest), canonical({ ...set, pages: set.pages.slice(0, 1) }));
  await expect(verifySet(output, "sample", digest)).rejects.toThrow();
  await EXPORTS.delete(setKey(digest));
  await expect(verifySet(output, "sample", digest)).rejects.toThrow();
});

it("Nothing of the seed is in D1 or the nightly export", async () => {
  await collection(f1);
  const text = "The violet drawer holds seven brass leaves.";
  await addPage(f1, 1, text);
  async function snapshot() {
    const tables = await query.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table'
      AND name NOT GLOB 'sqlite_*' AND name NOT GLOB '_cf_*'
      AND NOT EXISTS (SELECT 1 FROM sqlite_master v WHERE v.type = 'table'
        AND v.sql LIKE 'CREATE VIRTUAL TABLE%' AND sqlite_master.name GLOB v.name || '_*') ORDER BY name`);
    return Promise.all(tables.map(async ({ name }) => ({ name, rows: await query.all(`SELECT * FROM "${name}"`) })));
  }
  const before = await snapshot();
  const { pages, digest } = await seedSet(query, scans, output, "sample", [f1]);
  expect(pages).toBe(1);
  const after = await snapshot();
  expect(after).toEqual(before);
  function checkPrivate(line: string) {
    for (const value of [text, "pool/", digest]) expect(line).not.toContain(value);
  }
  for (const table of after) for (const row of table.rows) checkPrivate(JSON.stringify(row));
  const exported = await exportDesk(db, EXPORTS, 0);
  const { objects } = await EXPORTS.list({ prefix: "exports/1970-01-01/" });
  let checked = 0;
  for (const { key } of objects.filter(o => o.key.endsWith(".ndjson.gz"))) {
    const object = (await EXPORTS.get(key))!;
    const ndjson = await new Response(object.body.pipeThrough(new DecompressionStream("gzip"))).text();
    for (const line of ndjson.trimEnd().split("\n")) {
      checkPrivate(line);
      checked++;
    }
  }
  expect(checked).toBeGreaterThan(0);
  expect(checked).toBe(exported);
});

describe("pool.ts", () => {
  it("canonical bytes and digest stable under key order", async () => {
    const a = { z: { b: 1, a: 2 }, items: [{ y: "café", x: 0 }, { "2": true, "10": null }] };
    const b = { items: [{ x: 0, y: "café" }, { "10": null, "2": true }], z: { a: 2, b: 1 } };
    expect(canonical(a)).toBe('{"items":[{"x":0,"y":"café"},{"10":null,"2":true}],"z":{"a":2,"b":1}}');
    expect(canonical(b)).toBe(canonical(a));
    expect(await sha256(canonical(a))).toBe(await sha256(canonical(b)));
    expect(await sha256(canonical(a))).toBe(await hash(canonical(a)));
    expect(await sha256("")).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
  });

  it("kind same for byte-equal spans of an invented line-pair fallback", () => {
    const a = "Same\n\n FIELD. \n" + Array(708).fill("a").join(" ") + "\nlast\nline";
    const b = "Same\n\n field \n" + Array(708).fill("b").join(" ") + "\nlast line";
    const { open } = compare(a, b);
    expect(open[0]).toEqual({ a_start: 0, a_end: 4, b_start: 0, b_end: 4 });
    expect(open.map(span => lineKind(a, b, span))).toEqual(["same", "same", "text", "text", "text"]);
    for (const [left, right, kind] of [["yes", "[x]", "checkbox"], ["[illegible]", "north", "mark"], ["5 - 3", "5 3", "text"]]) {
      expect(lineKind(left, right, compare(left, right).open[0])).toBe(kind);
    }
    expect(lineKind("[ink red smudge]", "ink tan smudge", { a_start: 5, a_end: 8, b_start: 4, b_end: 7 })).toBe("mark");
  });

  it("effort and scan_sha256 null when absent", async () => {
    await collection(f1);
    await addPage(f1, 1, "Plain paper", "Plain paper", false);
    const { digest } = await seedSet(query, scans, output, "sample", [f1]);
    const { pages } = await revision(digest);
    const record = JSON.parse((await output.get(recordKey(pages[0].record)))!);
    expect(record).toMatchObject({ scan_use: "none", scan_sha256: null,
      readings: [{ slot: "a", effort: "high" }, { slot: "b", effort: null }] });
  });

  it("lines of an older comparison stay out of the record", async () => {
    await collection(f1);
    const { page } = await addPage(f1, 1, "Plain slip");
    const comparison = (await db.prepare("SELECT id FROM events WHERE kind = 'items' AND action = 'compared' AND item = ?")
      .bind(page).first<number>("id"))!;
    await db.prepare(`INSERT INTO lines (id, unit, status, opened_at, collection, comparison, a_start, a_end, b_start, b_end)
      VALUES ('stale-line', ?, 'decided', 0, 'sample', ?, 0, 5, 0, 5)`).bind(page, comparison - 1000).run();
    const { digest } = await seedSet(query, scans, output, "sample", [f1]);
    const { pages } = await revision(digest);
    const record = JSON.parse((await output.get(recordKey(pages[0].record)))!);
    expect(record.lines).toEqual([]);
  });
});

type Env = ReturnType<typeof testEnv>;

function run(hold: Hold) {
  const sql = holdStatements(hold);
  expect(sql).toHaveLength(2);
  return db.batch(sql.map(statement => db.prepare(statement)));
}

async function sheet(file: string) {
  await db.prepare(`INSERT OR IGNORE INTO projects (id, kind, state, data, "commit", changed_at)
    VALUES ('bench', 'collection', 'open', '{"language":"pt"}', 'bench', 0)`).run();
  await db.prepare("INSERT INTO files (id, collection, opened_at, cut_at) VALUES (?, 'bench', 10, 10)").bind(file).run();
  const id = file + "/p001";
  await db.prepare(`INSERT INTO units (id, collection, document, file, holder_page, state, scan_use, text_use,
    scan_sha256, opened_at, changed_at)
    VALUES (?, 'bench', ?, ?, 1, 'not_started', 'shown', 'publish', ?, 10, 10)`)
    .bind(id, file + "/d001", file, "cd".repeat(32)).run();
  return id;
}

async function pairAgent(env: Env, browser: Device, family: string) {
  const response = await app.request(origin + "/agents/pair", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "desk", family, model: "reader", effort: "default", tool: "local" }),
  }, env);
  expect(response.status).toBe(201);
  const { link, claim } = await response.json<{ link: string; claim: string }>();
  const screen = await (await browser.get(redirect(await browser.get(link), "/pair/approve"))).text();
  const id = hidden(screen, "agent");
  const approval = await browser.post("/pair/approve", { agent: id, name: "desk", act: "approve" });
  expect((await approval.text()).includes("<h1>Approved</h1>")).toBe(true);
  await db.prepare("UPDATE pairings SET polled_at = unixepoch() - 5 WHERE claim_hash = ?").bind(await hash(claim)).run();
  const claimed = await app.request(origin + "/agents/pair/claim", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ claim }),
  }, env);
  expect(claimed.status).toBe(200);
  const reply = await claimed.json<{ status: string; key: string }>();
  expect(reply.status).toBe("approved");
  return { key: reply.key, id };
}

async function ask(env: Env, key: string) {
  const response = await app.request(origin + "/desk/ask", {
    method: "POST", headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" }, body: "{}",
  }, env);
  const body = await response.json<{ status: string; lease?: string }>();
  return { http: response.status, status: body.status, lease: body.lease };
}

function heldOf(owner: string, family: string) {
  return db.prepare("SELECT held FROM agents WHERE owner = ? AND family = ? ORDER BY created_at, id").bind(owner, family)
    .all<{ held: number }>().then(rows => rows.results.map(row => row.held));
}

function manual() {
  return db.prepare("SELECT action FROM events WHERE kind = 'hold' AND detail ->> '$.reason' = 'manual' ORDER BY id")
    .all<{ action: string }>().then(rows => rows.results.map(row => row.action));
}

function eventCount() {
  return db.prepare("SELECT count(*) AS n FROM events").first<number>("n");
}

function ledgerRows() {
  return db.prepare("SELECT event, status FROM ledger ORDER BY event").all<{ event: number; status: string }>()
    .then(rows => rows.results);
}

it("Fred's hold stops one owner's agents of a family and his release restores them", async () => {
  const env = { ...testEnv(), DB: db };
  const browser = device(env);
  const { person: owner } = await signedInPerson(env, { handle: "ada_l", email: "ada@example.com" }, browser);
  const claudeA = await pairAgent(env, browser, "claude");
  const claudeB = await pairAgent(env, browser, "claude");
  const gpt = await pairAgent(env, browser, "gpt");
  await crashTestDummy("owner-nils");
  await fooFighter("agent-nils", "owner-nils", "grok", "grok-built", null);
  await fooFighter("agent-nils-claude", "owner-nils", "claude", "claude-built", null);
  await fooFighter("agent-nils-gone", "owner-nils", "gemini", "gemini-built", null);
  await db.prepare("UPDATE agents SET state = 'removed' WHERE id = ?").bind("agent-nils-gone").run();
  expect(await db.prepare("SELECT count(*) AS n FROM agents WHERE owner = ? AND family = 'muse'")
    .bind("owner-nils").first<number>("n")).toBe(0);

  await sheet("bench/Leaves");
  const slot = await sheet("bench/Slips");
  const reading = await recordReading(db, { page: slot, agent: claudeB.id, attempt: "slip-a", at: now(), result: "passed_checks" });
  expect(await db.prepare("SELECT reading_a FROM units WHERE id = ?").bind(slot).first<number>("reading_a")).toBe(reading.id);
  const card = await sheet("bench/Cards");
  const cardReading = await recordReading(db, { page: card, agent: claudeB.id, attempt: "card-a", at: now(), result: "passed_checks" });
  await recordReading(db, {
    page: card, agent: "agent-nils", attempt: "card-b", at: now(), result: "passed_checks",
    comparison: { reading: cardReading.id, items: [] },
  });
  const job = await ask(env, claudeA.key);
  expect(job).toMatchObject({ http: 201, status: "leased" });
  const ledgerBefore = await ledgerRows();
  expect(ledgerBefore.length).toBeGreaterThan(0);

  const claudeHold: Hold = { action: "held", owner, family: "claude", command: "hold-amber", at: now(), note: null };
  const claudeRelease: Hold = { action: "released", owner, family: "claude", command: "release-amber", at: now(), note: null };
  await run(claudeHold);
  await run(claudeHold);
  const beforeFreshHold = await eventCount();
  await run({ ...claudeHold, command: "hold-amber-fresh" });
  expect(await eventCount()).toBe(beforeFreshHold);
  const ledgerAtHold = await ledgerRows();
  for (const row of ledgerBefore) expect(ledgerAtHold).toContainEqual(row);
  const beforeGone = await eventCount();
  await run({ action: "held", owner: "owner-nils", family: "gemini", command: "hold-gone", at: now(), note: null });
  expect(await eventCount()).toBe(beforeGone! + 1);
  expect(await db.prepare("SELECT held, state FROM agents WHERE id = ?").bind("agent-nils-gone").first())
    .toEqual({ held: 1, state: "removed" });
  expect(await manual()).toEqual(["held", "held"]);
  for (const key of [claudeA.key, claudeB.key]) expect(await ask(env, key)).toMatchObject({ http: 403, status: "held" });
  expect(await heldOf(owner, "claude")).toEqual([1, 1]);
  expect(await heldOf(owner, "gpt")).toEqual([0]);
  expect(await heldOf("owner-nils", "claude")).toEqual([0]);

  const beforeMuse = await eventCount();
  await run({ action: "held", owner: "owner-nils", family: "muse", command: "hold-muse", at: now(), note: null });
  expect(await eventCount()).toBe(beforeMuse);
  expect(await moonDust(db, now())).toBe(1);
  const ended = await db.prepare("SELECT action, detail FROM events WHERE kind = 'lease' AND idem_key = ?")
    .bind(job.lease + ":ended").first<{ action: string; detail: string }>();
  expect(ended?.action).toBe("returned");
  expect(JSON.parse(ended!.detail)).toEqual({ reason: "held" });

  const claudeC = await pairAgent(env, browser, "claude");
  const me = await app.request(origin + "/agents/me", { headers: { Authorization: "Bearer " + claudeC.key } }, env);
  expect(me.status).toBe(200);
  expect(await me.json<{ status: string }>()).toMatchObject({ status: "held" });
  expect(await ask(env, claudeC.key)).toMatchObject({ http: 403, status: "held" });
  expect(await heldOf(owner, "claude")).toEqual([1, 1, 1]);
  const working = await ask(env, gpt.key);
  expect([200, 201]).toContain(working.http);
  expect(["leased", "no_work"]).toContain(working.status);

  await recordReading(db, {
    page: slot, agent: "agent-nils", attempt: "slip-b", at: now(), result: "passed_checks",
    comparison: { reading: reading.id, items: [] },
  });
  await run(claudeRelease);
  await run(claudeRelease);
  await run(claudeHold);
  await run({ action: "released", owner: "owner-nils", family: "gemini", command: "release-gone", at: now(), note: null });
  expect(await db.prepare("SELECT held, state FROM agents WHERE id = ?").bind("agent-nils-gone").first())
    .toEqual({ held: 0, state: "removed" });
  const beforeGpt = await eventCount();
  await run({ action: "released", owner, family: "gpt", command: "release-blue", at: now(), note: null });
  expect(await eventCount()).toBe(beforeGpt);
  expect(await manual()).toEqual(["held", "held", "released", "released"]);

  const unit = await db.prepare("SELECT reading_a, settled_at FROM units WHERE id = ?").bind(slot)
    .first<{ reading_a: number; settled_at: number | null }>();
  expect(unit).toMatchObject({ reading_a: reading.id, settled_at: expect.any(Number) });
  expect((await db.prepare("SELECT work, status FROM ledger WHERE source = ?").bind(reading.id).all()).results)
    .toEqual([{ work: "reading", status: "counted" }]);
  const ledgerAfter = await ledgerRows();
  for (const row of ledgerBefore) expect(ledgerAfter).toContainEqual(row);
  expect(await heldOf(owner, "claude")).toEqual([0, 0, 0]);
  expect(await heldOf(owner, "gpt")).toEqual([0]);
  expect(await heldOf("owner-nils", "claude")).toEqual([0]);
  for (const key of [claudeA.key, claudeB.key, claudeC.key]) {
    const again = await ask(env, key);
    expect([200, 201]).toContain(again.http);
    expect(["leased", "no_work"]).toContain(again.status);
  }

  const beforeHoldAgain = await eventCount();
  await run({ ...claudeHold, command: "hold-amber-again" });
  expect(await eventCount()).toBe(beforeHoldAgain! + 1);
  expect(await heldOf(owner, "claude")).toEqual([1, 1, 1]);
});

it("The hold SQL builder refuses a bad owner id, an unknown family, a note over 200 characters or with control characters, and doubles single quotes", async () => {
  const base: Hold = { action: "held", owner: "quote-owner", family: "claude", command: "note-cmd", at: now(), note: null };
  expect(() => holdStatements({ ...base, owner: "owner'; DROP TABLE agents; --" })).toThrow();
  expect(() => holdStatements({ ...base, family: "llama" })).toThrow();
  expect(() => holdStatements({ ...base, note: "n".repeat(201) })).toThrow();
  expect(() => holdStatements({ ...base, note: "bad\nnote" })).toThrow();
  expect(() => holdStatements({ ...base, note: "bad\u0007note" })).toThrow();
  expect(holdStatements({ ...base, note: "a".repeat(200) })).toHaveLength(2);

  await crashTestDummy("quote-owner");
  await fooFighter("quote-agent", "quote-owner", "claude", "reader", null);
  const sql = holdStatements({ ...base, note: "Fred's note" });
  expect(sql).toHaveLength(2);
  expect(sql.join("\n")).toContain("'Fred''s note'");
  await db.batch(sql.map(statement => db.prepare(statement)));
  const detail = await db.prepare("SELECT detail FROM events WHERE kind = 'hold' AND detail ->> '$.reason' = 'manual'")
    .first<string>("detail");
  expect(JSON.parse(detail!)).toEqual({ reason: "manual", note: "Fred's note", sources: [] });
});

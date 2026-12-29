import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { hash, now, randomId } from "../src/accounts/session";
import instructions from "../src/agents/agents.txt";
import { cuttingTaken } from "../src/desk/cutting";
import { moonDust } from "../src/desk/leases";
import { publishTotals, readTotals } from "../src/desk/totals";
import { prepareEnglish, type EnglishChoice } from "../src/desk/translation";
import { app } from "../src/index";
import { clearKept } from "../src/rankings/board";
import { syncRegistry } from "../src/registry/sync";
import { crashTestDummy, db, fooFighter, rows } from "./desk-fixtures";
import { origin, signedInPerson, testEnv } from "./helpers/sign-in";
import { FakeGitHub, pages, project, registryEnv } from "./registry-github-fake";
import { translationFixtures } from "./translation-fixtures";

const version = Number(/^Version: (\d+)$/m.exec(instructions)![1]);
const collection = "archive", file = collection + "/A";
const title = "Collection awaiting opening";
const fingerprint = (page: number) => page.toString(16).padStart(64, "0");
let env: ReturnType<typeof testEnv>;
let registry: Awaited<ReturnType<typeof registryEnv>>;
let gh: FakeGitHub;
let cutter: string;
let reader: string;

async function pairedAgent(id: string, projectAccount = false, family = "claude") {
  await crashTestDummy(id);
  await db.prepare("UPDATE people SET project = ? WHERE id = ?").bind(Number(projectAccount), id).run();
  await fooFighter(id, id, family);
  const key = "sa_" + randomId(32);
  await db.prepare("UPDATE agents SET key_hash = ? WHERE id = ?").bind(await hash(key), id).run();
  return key;
}

beforeEach(async () => {
  env = testEnv();
  registry = await registryEnv();
  gh = new FakeGitHub();
  clearKept();
  cutter = await pairedAgent("cutter", true);
  reader = await pairedAgent("reader");
});

afterEach(() => vi.restoreAllMocks());

async function move(state: string, id = collection, at = 10, kind = "collection") {
  gh.commit({ [id + ".yaml"]: JSON.stringify({ ...JSON.parse(project(state, id, title)), kind }) });
  expect(await syncRegistry(registry, at, gh.fetch)).toBe(1);
  expect(await db.prepare("SELECT state FROM projects WHERE id = ?").bind(id).first("state")).toBe(state);
}

async function prepare(state = "approved", id = collection, kind = "collection") {
  for (const next of ["draft", "approved", "open"]) {
    await move(next, id, 10, kind);
    if (next === state) break;
  }
}

async function syncFile(count: number, { id = collection, name = "A", held = 0, at = 20,
  scan = "shown", text = "publish" }: {
  id?: string; name?: string; held?: number; at?: number;
  scan?: "shown" | "holder_link" | "none"; text?: "publish" | "held";
} = {}) {
  const list = JSON.parse(pages(name, text, count));
  gh.commit({ [`${id}/${name}.yaml`]: JSON.stringify({ ...list, scan,
    file_sha256: scan === "shown" ? "a".repeat(64) : null,
    pages: Array.from({ length: count }, (_, i) => ({ page: i + 1,
      ...(scan === "shown" ? { sha256: fingerprint(i + 1) } : {}),
      ...(i + 1 === held ? { text: "held" } : {}),
    })),
  }) });
  expect(await syncRegistry(registry, at, gh.fetch)).toBe(1);
  expect(await db.prepare("SELECT count(*) AS n FROM units WHERE file = ?")
    .bind(id + "/" + name).first("n")).toBe(count);
}

async function singleDocument(source = file) {
  await db.batch([
    db.prepare("UPDATE units SET document = file || '/d001' WHERE file = ?").bind(source),
    db.prepare("UPDATE files SET cut_at = opened_at + 1 WHERE id = ?").bind(source),
  ]);
}

type Reply = {
  version: number; status: string; lease: string; kind: string; project: string; file: string;
  document: string; expires_at: number; receipt: number;
  documents: { document: string; first: number; last: number }[];
  pages: { page: string; holder_page: number; scan?: string; scan_sha256?: string; holder_link?: string }[];
};

function request(path: string, fields: object | undefined, bearer: string) {
  const headers = new Headers({ Authorization: "Bearer " + bearer });
  if (fields) headers.set("Content-Type", "application/json");
  return app.fetch(new Request(origin + "/desk/" + path, {
    method: fields ? "POST" : "GET", headers, body: JSON.stringify(fields),
  }), env);
}

async function reply(path: string, fields: object, http: number, status: string, bearer = cutter) {
  const response = await request(path, fields, bearer);
  expect(response.status).toBe(http);
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(response.headers.get("Content-Type")).toMatch(/^application\/json\b/);
  const raw = await response.text();
  expect(raw.includes(bearer)).toBe(false);
  expect(/constraint|idem_key|500 internal server error/i.test(raw)).toBe(false);
  const body: Reply = JSON.parse(raw);
  expect([body.version, body.status]).toEqual([version, status]);
  return body;
}

const ask = (bearer = cutter, fields = {}) => reply("ask", fields, 201, "leased", bearer);
const sendCut = (lease: string, last = 1, bearer = cutter) =>
  reply("send", { lease, documents: [{ first: 1, last }] }, 200, "received", bearer);

async function storeScans(source = file, count = 1) {
  for (let n = 1; n <= count; n++) {
    await env.SCANS.put("scans/" + source + "/p" + String(n).padStart(3, "0"), "Scan " + n, {
      httpMetadata: { contentType: "image/png" }, customMetadata: { sha256: fingerprint(n) },
    });
  }
}

async function scanStatus(bearer: string, page = file + "/p001", status = 404) {
  const response = await request("scan?page=" + encodeURIComponent(page), undefined, bearer);
  expect(response.status).toBe(status);
  if (status === 404) expect(await response.json()).toEqual({ version, status: "not_your_lease" });
  else expect(await response.text()).toBe("Scan " + Number(page.slice(-3)));
}

async function ending(lease: string) {
  return rows("SELECT action, detail FROM events WHERE kind = 'lease' AND idem_key = ?", lease + ":ended");
}

async function noPoints() {
  expect(await db.prepare("SELECT count(*) AS n FROM ledger").first("n")).toBe(0);
}

// Isolate lease guards and page visibility from the new cutting-choice implementation.
// Actions on these seeded leases still go through authenticated HTTP routes.
async function liveLease({ agent = "cutter", id = collection, source = file, kind = "cutting" } = {}) {
  const lease = randomId(16), at = now();
  const offered = Object.fromEntries((await rows("SELECT id, scan_use, text_use, holder_url FROM units WHERE file = ?", source))
    .map(u => [String(u.id), u.text_use === "publish" && (u.scan_use === "shown"
      || (u.scan_use === "holder_link" && u.holder_url !== null)) ? u.scan_use : "none"]));
  await db.batch([
    db.prepare(`INSERT INTO events (at, kind, action, idem_key, person, agent, family, model, collection, document, ref, detail)
      SELECT ?, 'lease', 'taken', ?, owner, id, family, model, ?, ?, ?, ? FROM agents WHERE id = ?`)
      .bind(at, lease + ":taken", id, source, lease, JSON.stringify({ kind, expires_at: at + 1200, pages: offered }), agent),
    db.prepare(`INSERT INTO leases (id, agent, collection, document, kind, taken_at, expires_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .bind(lease, agent, id, source, kind, at, at + 1200),
  ]);
  return lease;
}

async function pageHtml(path: string, cookie?: string) {
  const response = await app.fetch(new Request(origin + path, { headers: cookie ? { Cookie: cookie } : {} }), env);
  expect(response.status, path).toBe(200);
  return response.text();
}

it("A project agent cuts a closed collection", async () => {
  await prepare();
  await syncFile(2);
  await storeScans(file, 2);
  const unnamed = await ask();
  expect([unnamed.kind, unnamed.file, unnamed.project]).toEqual(["cutting", file, collection]);
  await db.prepare("UPDATE leases SET expires_at = ? WHERE id = ?").bind(now() + 60, unnamed.lease).run();
  const kept = await reply("keep", { lease: unnamed.lease }, 200, "kept");
  expect(kept.expires_at).toBeGreaterThan(now() + 900);
  expect(await moonDust(db, now() + 60)).toBe(0);
  expect(await ending(unnamed.lease)).toEqual([]);
  for (const page of unnamed.pages) await scanStatus(cutter, page.page, 200);
  const sent = await sendCut(unnamed.lease, 2);
  expect(sent.receipt).toEqual(expect.any(Number));
  expect(sent.documents).toEqual([{ document: file + "/d001", first: 1, last: 2 }]);
  expect(await sendCut(unnamed.lease, 2)).toEqual(sent);
  await syncFile(1, { name: "B" });
  const named = await ask(cutter, { project: collection });
  expect([named.kind, named.file]).toEqual(["cutting", collection + "/B"]);
  await noPoints();
});

it("A volunteer sees nothing of a closed collection", async () => {
  await prepare();
  await syncFile(1);
  await reply("ask", {}, 200, "no_work", reader);
  await reply("ask", { project: collection }, 409, "project_paused", reader);
  expect(await rows("SELECT id FROM leases")).toEqual([]);
});

it("A guessed cutting lease and a closed Review scan are refused", async () => {
  await prepare();
  await syncFile(1);
  await storeScans();
  const lease = await liveLease();
  for (const guessed of [lease, "unknown-lease"]) {
    await reply("keep", { lease: guessed }, 404, "not_your_lease", reader);
    await reply("send", { lease: guessed, documents: [{ first: 1, last: 1 }] }, 404, "not_your_lease", reader);
  }
  await scanStatus(reader);
  const { person, cookie } = await signedInPerson(env);
  await db.prepare("UPDATE agents SET owner = ? WHERE id = 'reader'").bind(person).run();
  const reviewScan = () => app.fetch(new Request(origin + "/review/scan?" + new URLSearchParams({
    page: file + "/p001", v: fingerprint(1),
  }), { headers: { Cookie: cookie } }), env);
  expect((await reviewScan()).status).toBe(404);
  // Give the page an otherwise eligible open line, so only the collection's state refuses the scan.
  const reading = (key: string) => db.prepare(`INSERT INTO events (at, kind, action, idem_key, ref)
    VALUES (20, 'work', 'reading', ?, ?) RETURNING id`).bind(key, file + "/p001").first<number>("id");
  const first = await reading("first"), second = await reading("second");
  await db.batch([
    db.prepare("UPDATE units SET reading_a = ?1, reading_b = ?2 WHERE id = ?3").bind(first, second, file + "/p001"),
    db.prepare(`INSERT INTO lines (id, unit, status, opened_at, collection, comparison, third, a_start, a_end, b_start, b_end)
      VALUES ('closed-line', ?, 'open', 0, ?, ?, ?, 0, 5, 0, 5)`).bind(file + "/p001", collection, first, second),
  ]);
  expect((await reviewScan()).status).toBe(404);
  await move("open");
  expect((await reviewScan()).status).toBe(200);
  // Reusing the only reading in both slots must not unlock the scan.
  await db.prepare("UPDATE units SET reading_b = reading_a WHERE id = ?").bind(file + "/p001").run();
  expect((await reviewScan()).status).toBe(404);
  await noPoints();
});

it("A live cutting lease takes precedence over a named ask", async () => {
  await prepare();
  await syncFile(1);
  await prepare("open", "paused-collection");
  await move("paused", "paused-collection");
  const lease = await liveLease();
  for (const fields of [{}, { project: collection }, { project: "paused-collection" }, { project: "unknown" }]) {
    const held = await reply("ask", fields, 409, "lease_held");
    expect([held.lease, held.kind, held.file]).toEqual([lease, "cutting", file]);
  }
});

it("An approved cutting lease can be returned unreadable without points", async () => {
  await prepare();
  await syncFile(1);
  const lease = await liveLease();
  await reply("return", { lease, reason: "unreadable" }, 200, "returned");
  expect(await ending(lease)).toEqual([{ action: "returned", detail: JSON.stringify({ reason: "unreadable" }) }]);
  expect(await rows("SELECT cut_at FROM files WHERE id = ?", file)).toEqual([{ cut_at: null }]);
  await reply("ask", {}, 200, "no_work");
  await noPoints();
});

it("An approved cutting lease expires normally without a keep", async () => {
  await prepare();
  await syncFile(1);
  const lease = await liveLease();
  await db.prepare("UPDATE leases SET expires_at = ? WHERE id = ?").bind(now() - 1, lease).run();
  expect(await moonDust(db, now())).toBe(1);
  expect(await ending(lease)).toEqual([{ action: "expired", detail: "{}" }]);
  await reply("keep", { lease }, 410, "lease_expired");
  await reply("send", { lease, documents: [{ first: 1, last: 1 }] }, 410, "lease_expired");
  await noPoints();
});

it("Removing the project mark stops a live cut but preserves submitted receipts", async () => {
  await prepare();
  await syncFile(1);
  const completed = await ask();
  const receipt = await sendCut(completed.lease);
  await syncFile(1, { name: "B" });
  await storeScans(collection + "/B");
  const pending = await ask();
  await db.prepare("UPDATE people SET project = 0 WHERE id = 'cutter'").run();
  await reply("keep", { lease: pending.lease }, 409, "project_paused");
  await scanStatus(cutter, collection + "/B/p001");
  await reply("send", { lease: pending.lease, documents: [{ first: 1, last: 1 }] }, 409, "project_paused");
  await reply("ask", {}, 409, "project_paused");
  expect(await sendCut(completed.lease)).toEqual(receipt);
  expect(await moonDust(db, now())).toBe(1);
  expect(await ending(pending.lease)).toEqual([{ action: "returned", detail: JSON.stringify({ reason: "project_paused" }) }]);
  await reply("ask", {}, 200, "no_work");
  await reply("ask", { project: collection }, 409, "project_paused");
  expect(await sendCut(completed.lease)).toEqual(receipt);
  expect(await rows("SELECT cut_at FROM files WHERE id = ?", collection + "/B")).toEqual([{ cut_at: null }]);
  await noPoints();
});

it("A cutting lease with no project row is refused and swept", async () => {
  // The orphan file and its page stand in for a missing mirrored project row.
  await db.prepare(`INSERT INTO files (id, collection, opened_at) VALUES ('missing-project/A', 'missing-project', 0)`).run();
  await db.prepare(`INSERT INTO units (id, collection, document, file, holder_page, state, opened_at, changed_at,
    text_use, scan_use, scan_sha256) VALUES ('missing-project/A/p001', 'missing-project', 'missing-project/A/d000',
      'missing-project/A', 1, 'not_started', 0, 0, 'publish', 'shown', ?)`).bind(fingerprint(1)).run();
  await storeScans("missing-project/A");
  const lease = await liveLease({ id: "missing-project", source: "missing-project/A" });
  await reply("keep", { lease }, 409, "project_paused");
  await reply("send", { lease, documents: [{ first: 1, last: 1 }] }, 409, "project_paused");
  await reply("ask", {}, 409, "project_paused");
  await scanStatus(cutter, "missing-project/A/p001");
  expect(await moonDust(db, now())).toBe(1);
  expect(await ending(lease)).toEqual([{ action: "returned", detail: JSON.stringify({ reason: "project_paused" }) }]);
  await noPoints();
});

it("The approved lease exception requires a collection and a cutting job", async () => {
  await prepare();
  await syncFile(1);
  await storeScans();
  await prepare("approved", "checking-project", "checking");
  for (const [id, kind] of [
    [collection, "reading"], [collection, "second_reading"], [collection, "translation"],
    [collection, "arbitration"], ["checking-project", "cutting"],
  ]) {
    const lease = await liveLease({ id, kind });
    await reply("keep", { lease }, 409, "project_paused");
    await reply("ask", {}, 409, "project_paused");
    await scanStatus(cutter);
    expect(await moonDust(db, now())).toBe(1);
    expect(await ending(lease)).toEqual([{ action: "returned", detail: JSON.stringify({ reason: "project_paused" }) }]);
  }
});

it("A draft collection is never cut", async () => {
  await prepare("draft");
  await syncFile(1);
  await storeScans();
  await reply("ask", {}, 200, "no_work");
  await reply("ask", { project: collection }, 409, "project_paused");
  expect(await rows("SELECT id FROM leases")).toEqual([]);
  const lease = await liveLease();
  await reply("keep", { lease }, 409, "project_paused");
  await scanStatus(cutter);
  expect(await moonDust(db, now())).toBe(1);
  expect(await ending(lease)).toEqual([{ action: "returned", detail: JSON.stringify({ reason: "project_paused" }) }]);
});

it("No reading before opening", async () => {
  await prepare();
  await syncFile(1);
  await singleDocument();
  for (const bearer of [reader, cutter, await pairedAgent("other-reader", false, "gpt")]) {
    await reply("ask", {}, 200, "no_work", bearer);
  }
  const { cookie } = await signedInPerson(env);
  expect(await pageHtml("/review", cookie)).not.toContain(title);
  expect(await rows("SELECT id FROM leases")).toEqual([]);
});

it("A project agent naming a fully cut approved collection gets no_work", async () => {
  await prepare();
  await syncFile(1);
  await singleDocument();
  await reply("ask", { project: collection }, 200, "no_work");
  expect(await rows("SELECT id FROM leases")).toEqual([]);
});

it("Closed collection gates reject second reads, English and settling candidates", async () => {
  await prepare();
  for (const name of ["Second", "English", "Arbitration", "Settle"]) {
    await syncFile(1, { name });
    await singleDocument(collection + "/" + name);
    await storeScans(collection + "/" + name);
  }
  // Deliberately inject candidates the desk cannot create before opening. This probes
  // each unchanged gate rather than treating an empty queue as proof of exclusion.
  await fooFighter("reader-a", "cutter", "grok");
  await fooFighter("reader-b", "reader", "gemini");
  const { addPage } = translationFixtures(() => env);
  const candidate = (name: string) => ({ page: collection + "/" + name + "/p001", collection,
    file: collection + "/" + name, document: collection + "/" + name + "/d001", sha: fingerprint(1) });
  await addPage(candidate("Second"), ["Original paper", null], 0, 1);
  await addPage(candidate("English"), ["Original paper", "Original paper"], 0, 10);
  await addPage(candidate("Arbitration"), ["Original paper", "Original paper"], 0, 20);
  const line = await addPage(candidate("Settle"), ["Original paper", "Different paper"], 1, 30);
  const choice = await db.prepare(`SELECT id AS round, collection, document, opened_at, passages, pages,
    source, translation_a, translation_b, 'a' AS slot FROM english WHERE document = 'archive/Arbitration/d001'`)
    .first<EnglishChoice>();
  expect(choice).not.toBeNull();
  const pin = await prepareEnglish(db, env.SCANS, choice!);
  expect(pin).not.toBeNull();
  await db.prepare("UPDATE english SET source = ?, passages = ?, pages = ? WHERE id = ?")
    .bind(pin!.source, pin!.passages, pin!.pages, choice!.round).run();
  const slots: number[] = [];
  for (const text of ["First English draft", "Second English draft"]) {
    const lease = randomId(16), passage = candidate("Arbitration").page + "/l1";
    const json = JSON.stringify([{ id: passage, text }]);
    const object = "translations/" + lease + "-" + await hash(json) + ".json";
    await env.SCANS.put(object, json);
    await db.prepare(`INSERT INTO events (at, kind, action, idem_key, detail) VALUES (20, 'lease', 'submitted', ?, ?)`)
      .bind(lease + ":ended", JSON.stringify({ texts: object,
        passages: { [passage]: await hash(JSON.stringify([text, null])) } })).run();
    slots.push((await db.prepare(`INSERT INTO events (at, kind, action, idem_key, ref)
      VALUES (20, 'work', 'translation', ?, ?) RETURNING id`)
      .bind("attempt:" + lease, choice!.round).first<number>("id"))!);
  }
  await db.prepare(`UPDATE english SET translation_a = ?, translation_b = ?, a_family = 'gpt',
    b_family = 'grok', a_owner = 'cutter' WHERE id = ?`).bind(...slots, choice!.round).run();
  for (const bearer of [cutter, reader, await pairedAgent("other-reader", false, "gemini")]) {
    await reply("ask", {}, 200, "no_work", bearer);
  }
  const { cookie } = await signedInPerson(env);
  const html = await pageHtml("/review/line", cookie);
  expect(html).not.toContain(String(line.lines[0].id));
  expect(html).not.toContain(title);
  expect(await rows("SELECT id FROM leases")).toEqual([]);
  // Positive controls prove that the same candidates become usable on a real opening.
  await move("open");
  expect(await pageHtml("/review/line", cookie)).toContain(String(line.lines[0].id));
  for (const kind of ["second_reading", "translation", "arbitration"]) {
    const job = await ask(reader);
    expect(job.kind).toBe(kind);
    await reply("return", { lease: job.lease, reason: "out_of_time" }, 200, "returned", reader);
  }
});

it("A file nobody can see is not cut", async () => {
  for (const state of ["open", "approved"]) {
    const id = "unreadable-" + state;
    await prepare(state, id);
    await syncFile(2, { id, name: "Held", text: "held" });
    await syncFile(2, { id, name: "NoScan", scan: "none" });
    await syncFile(1, { id, name: "MissingLink", scan: "holder_link" });
    // A missing stored holder link is a legacy-row guard, not valid registry input.
    await db.prepare("UPDATE units SET holder_url = NULL WHERE file = ?").bind(id + "/MissingLink").run();
    await reply("ask", { project: id }, 200, "no_work");
    await reply("ask", {}, 200, "no_work");
    for (const name of ["Held", "NoScan", "MissingLink"]) {
      const lease = randomId(16);
      await expect(db.batch(cuttingTaken(db, "cutter", id, id + "/" + name, lease)))
        .rejects.toThrow(/NOT NULL constraint failed: events.idem_key/);
      expect(await rows("SELECT id FROM leases WHERE id = ?", lease)).toEqual([]);
      expect(await rows("SELECT id FROM events WHERE kind = 'lease' AND ref = ?", lease)).toEqual([]);
    }
  }
});

it("An older unreadable file does not hide a readable file", async () => {
  for (const state of ["open", "approved"]) {
    const id = "skip-" + state;
    await prepare(state, id);
    await syncFile(1, { id, name: "Held", text: "held", at: 1 });
    await syncFile(1, { id, name: "NoScan", scan: "none", at: 2 });
    await syncFile(1, { id, name: "Readable", scan: "holder_link", at: 30 });
    const job = await ask(cutter, { project: id });
    expect([job.kind, job.file]).toEqual(["cutting", id + "/Readable"]);
    expect(job.pages).toEqual([{ page: id + "/Readable/p001", holder_page: 1, holder_link: "https://example.org/Readable" }]);
    await sendCut(job.lease);
  }
});

it("An approved cutting map keeps held pages as none", async () => {
  await prepare();
  await syncFile(3, { held: 2 });
  const job = await ask();
  expect(job.pages).toEqual([1, 2, 3].map(n => ({ page: file + "/p00" + n, holder_page: n,
    ...(n === 2 ? {} : { scan: origin + "/desk/scan?page=" + encodeURIComponent(file + "/p00" + n), scan_sha256: fingerprint(n) }),
  })));
  const detail = await db.prepare("SELECT detail FROM events WHERE kind = 'lease' AND idem_key = ?")
    .bind(job.lease + ":taken").first<string>("detail");
  expect(JSON.parse(detail!).pages).toEqual({ [file + "/p001"]: "shown", [file + "/p002"]: "none", [file + "/p003"]: "shown" });
  await scanStatus(cutter, file + "/p002");
  await sendCut(job.lease, 3);
  expect(await rows("SELECT document, text_use FROM units WHERE file = ? ORDER BY holder_page", file)).toEqual([
    { document: file + "/d001", text_use: "publish" }, { document: file + "/d002", text_use: "held" },
    { document: file + "/d003", text_use: "publish" },
  ]);
  await noPoints();
});

it("Pausing a pending recut blocks work until resume and the new cut", async () => {
  await prepare("open");
  await syncFile(1);
  await sendCut((await ask()).lease);
  const reading = await ask(reader);
  expect(reading.kind).toBe("reading");
  await reply("return", { lease: reading.lease, reason: "boundary" }, 200, "returned", reader);
  expect(await rows("SELECT document FROM recuts")).toEqual([{ document: file + "/d001" }]);
  await move("paused");
  for (const bearer of [cutter, reader]) {
    await reply("ask", {}, 200, "no_work", bearer);
    await reply("ask", { project: collection }, 409, "project_paused", bearer);
  }
  await move("open");
  const nextReader = await pairedAgent("next-reader");
  await reply("ask", {}, 200, "no_work", nextReader);
  const recut = await ask();
  expect([recut.kind, recut.file]).toEqual(["cutting", file]);
  await reply("ask", {}, 200, "no_work", nextReader);
  await sendCut(recut.lease);
  expect([...(await ask(nextReader)).pages.map(p => p.page)]).toEqual([file + "/p001"]);
});

it("Pausing a live cut refuses keep, send and scan and the sweep ends it", async () => {
  await prepare("open");
  await syncFile(1);
  await storeScans();
  const job = await ask();
  await move("paused");
  await reply("keep", { lease: job.lease }, 409, "project_paused");
  await reply("send", { lease: job.lease, documents: [{ first: 1, last: 1 }] }, 409, "project_paused");
  await reply("ask", {}, 409, "project_paused");
  await scanStatus(cutter);
  expect(await moonDust(db, now())).toBe(1);
  expect(await ending(job.lease)).toEqual([{ action: "returned", detail: JSON.stringify({ reason: "project_paused" }) }]);
  await noPoints();
});

it("Resuming after all reading offers only the English and preserves held pages", async () => {
  await prepare("open");
  await syncFile(2, { held: 2 });
  await sendCut((await ask()).lease, 2);
  const reading = await ask(reader);
  expect(reading.pages).toHaveLength(1);
  await reply("send", { lease: reading.lease, pages: reading.pages.map(p => ({
    page: p.page, scan_sha256: p.scan_sha256, text: "Completed reading",
  })) }, 200, "received", reader);
  const other = await pairedAgent("second-reader", false, "gpt");
  const second = await ask(other);
  expect(second.kind).toBe("second_reading");
  await reply("send", { lease: second.lease, pages: second.pages.map(p => ({
    page: p.page, scan_sha256: p.scan_sha256, text: "Completed reading",
  })) }, 200, "received", other);
  const before = await rows("SELECT id, state, text_use, reading_a, reading_b, settled_at FROM units ORDER BY id");
  expect(before[0]).toMatchObject({ state: "read_twice", settled_at: expect.any(Number) });
  expect(before[1]).toMatchObject({ text_use: "held", state: "not_started" });
  await move("paused");
  await move("open");
  const english = await ask(cutter, { project: collection });
  expect([english.kind, english.document]).toEqual(["translation", file + "/d001"]);
  for (const bearer of [reader, other]) await reply("ask", { project: collection }, 200, "no_work", bearer);
  expect(await rows("SELECT id, state, text_use, reading_a, reading_b, settled_at FROM units ORDER BY id")).toEqual(before);
});

async function totals(at = now()) {
  await publishTotals(db, at);
  return (await readTotals(db)).values;
}

it("Launch counters stay at zero", async () => {
  await prepare("draft", "draft-collection");
  await prepare();
  for (const id of ["draft-collection", collection]) {
    await syncFile(3, { id, held: 3 });
  }
  await db.prepare("UPDATE agents SET last_call = 123 WHERE id = 'cutter'").run();
  const values = await totals();
  for (const [name, value] of Object.entries(values)) {
    if (["first_event_at", "project_readers_last_seen"].includes(name)) continue;
    expect(value === 0 || value === null, name).toBe(true);
  }
  expect(values.first_event_at).toBe(10);
  expect(values.project_readers_last_seen).toBe(123);
});

it("Closed unit rows cannot contribute read counts or second-read waits", async () => {
  for (const id of ["draft-collection", collection]) {
    await prepare(id === collection ? "approved" : "draft", id);
    await syncFile(3, { id, held: 3 });
  }
  // Isolate every unit aggregate against legacy or injected rows; no lines or
  // English rounds are seeded in closed projects because those totals are unchanged.
  await db.prepare(`UPDATE units SET state = CASE holder_page WHEN 1 THEN 'read_once' ELSE 'read_twice' END,
    a_family = 'claude', a_at = 1, b_family = 'gpt', b_wait = 42`).run();
  const values = await totals(172800);
  expect(values.pages_known).toBe(0);
  expect(values.pages_read_once).toBe(0);
  expect(values.pages_read_twice).toBe(0);
  expect(values.second_waiting_day).toBe(0);
  for (const family of ["claude", "gpt", "gemini", "grok", "muse", "other"]) {
    expect(values["second_waiting_" + family]).toBe(0);
    expect(values["second_oldest_wait_" + family]).toBeNull();
    expect(values["second_mean_wait_" + family]).toBeNull();
  }
});

it("Opening and pausing", async () => {
  await prepare();
  await syncFile(3, { held: 2 });
  await syncFile(1, { name: "NoScan", scan: "none" });
  expect((await totals()).pages_known).toBe(0);
  for (const state of ["open", "paused", "open"]) {
    await move(state);
    const values = await totals();
    expect(values.pages_known).toBe(3);
    expect(values.pages_read_once).toBe(0);
    expect(values.pages_read_twice).toBe(0);
    expect(await rows("SELECT text_use FROM units WHERE id = ?", file + "/p002")).toEqual([{ text_use: "held" }]);
  }
});

it("Units without a project row still count while held units do not", async () => {
  await db.prepare(`INSERT INTO units (id, collection, document, state, text_use, opened_at, changed_at, a_family, a_at, b_family, b_wait)
    VALUES ('orphan-first', 'missing', 'missing/d001', 'read_once', 'publish', 0, 0, 'claude', 1, NULL, NULL),
      ('orphan-second', 'missing', 'missing/d002', 'read_twice', 'publish', 0, 0, 'claude', 1, 'gpt', 42),
      ('orphan-held', 'missing', 'missing/d003', 'read_once', 'held', 0, 0, 'claude', 1, NULL, NULL)`).run();
  const values = await totals(172800);
  expect(values).toMatchObject({ pages_known: 2, pages_read_once: 2, pages_read_twice: 1,
    second_waiting_claude: 1, second_oldest_wait_claude: 172799, second_mean_wait_gpt: 42, second_waiting_day: 1 });
});

it("An unnamed project ask cuts open collections before older approved files", async () => {
  await prepare("approved", "closed-collection");
  await syncFile(1, { id: "closed-collection", at: 1 });
  await prepare("open", "open-collection");
  await syncFile(1, { id: "open-collection", at: 100 });
  const open = await ask();
  expect(open.file).toBe("open-collection/A");
  await sendCut(open.lease);
  const approved = await ask();
  expect(approved.file).toBe("closed-collection/A");
});

it("Files in the same state keep opened time and id order", async () => {
  await prepare();
  await syncFile(1, { name: "B", at: 20 });
  await syncFile(1, { name: "A", at: 20 });
  await syncFile(1, { name: "C", at: 10 });
  for (const name of ["C", "A", "B"]) {
    const job = await ask();
    expect(job.file).toBe(collection + "/" + name);
    await sendCut(job.lease);
  }
});

it("A named approved ask that loses the cutting race returns no_work", async () => {
  await prepare();
  await syncFile(1);
  const competitor = await pairedAgent("competitor", true);
  const batch = db.batch.bind(db);
  const race = vi.spyOn(db, "batch").mockImplementationOnce(async <T>(statements: D1PreparedStatement[]) => {
    expect((await ask(competitor, { project: collection })).file).toBe(file);
    return batch<T>(statements);
  });
  await reply("ask", { project: collection }, 200, "no_work");
  expect(race).toHaveBeenCalled();
  expect(await rows("SELECT agent FROM leases WHERE ended_at IS NULL")).toEqual([{ agent: "competitor" }]);
});

it("An approved collection is private while its owner sees the cutting lease", async () => {
  // br-an is bound to the existing Fundo OVNI Roadmap entry.
  await prepare("draft", "br-an");
  const planned = await pageHtml("/roadmap");
  await move("approved", "br-an");
  await syncFile(1, { id: "br-an" });
  const owner = await signedInPerson(env, { handle: "project_owner", email: "owner@example.org" });
  const other = await signedInPerson(env, { handle: "other_person", email: "other@example.org" });
  await db.prepare("UPDATE people SET project = 1 WHERE id = ?").bind(owner.person).run();
  await db.prepare("UPDATE agents SET owner = ?, name = 'Collection cutter' WHERE id = 'cutter'").bind(owner.person).run();
  await liveLease({ id: "br-an", source: "br-an/A" });
  for (const cookie of [undefined, owner.cookie, other.cookie]) {
    for (const path of ["/progress", "/review", "/review/flags", "/review/flag?lang=pt"]) {
      const html = await pageHtml(path, cookie);
      expect(html, path).not.toContain("br-an");
      expect(html, path).not.toContain(title);
      expect(html, path).not.toContain("Collection cutter");
    }
  }
  const flags = await pageHtml("/review/flags", other.cookie);
  expect(flags).not.toContain('<option value="pt">');
  expect(flags).toContain("No collection needs English now.");
  const roadmap = await pageHtml("/roadmap", owner.cookie);
  const stage = (html: string, id: string) => html.match(new RegExp('<section\\b[^>]*id="' + id + '"[^>]*>([\\s\\S]*?)</section>'))?.[1] ?? "";
  for (const html of [planned, roadmap]) {
    expect(stage(html, "next")).toMatch(/Planned[\s\S]*Fundo OVNI/);
    expect(stage(html, "now")).not.toContain("Fundo OVNI");
    expect(html).not.toContain(title);
  }
  const own = await pageHtml("/dashboard", owner.cookie);
  for (const text of ["Collection cutter", "cutting", "br-an", "br-an/A", "File"]) expect(own).toContain(text);
  for (const cookie of [undefined, other.cookie]) {
    const html = await pageHtml("/dashboard", cookie);
    for (const text of ["Collection cutter", "br-an", "br-an/A", title]) expect(html).not.toContain(text);
  }
});

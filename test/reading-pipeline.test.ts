import { describe, expect, it } from "vitest";
import { hash, now, randomId } from "../src/accounts/session";
import { rule, type Item } from "../src/desk/compare";
import { secondChoiceSql, secondFallbackSql, secondTaken } from "../src/desk/leases";
import { digest, family, key, pairs, partners, projectWinners } from "../src/desk/pairs";
import { readingStatements, recordReading } from "../src/desk/reading";
import { write } from "../src/desk/write";
import { app } from "../src/index";
import { agent, db, decide, fileRow, first, firstReader, page, person, rows, second, secondReader } from "./desk-fixtures";
import raw from "./fixtures/pairs.json?raw";
import { origin, testEnv } from "./helpers/sign-in";

const file = "archive/notes";
const hour = 3600;
const pageId = (n: number, source = file) => source + "/p" + String(n).padStart(3, "0");
const documentId = (n: number, source = file) => source + "/d" + String(n).padStart(3, "0");
const fingerprint = (n: number) => n.toString(16).padStart(64, "0");

async function openCollection(source = file) {
  await db.prepare(`INSERT INTO projects (id, kind, state, data, "commit", changed_at)
    VALUES ('archive', 'collection', 'open', '{"language":"pt"}', 'sample', 0)`).run();
  await fileRow(source, "archive", { cut: 0 });
}

function shownPage(n: number, { document = n, source = file, sha256 = fingerprint(n) } = {}) {
  return db.prepare(`INSERT INTO units (id, collection, document, file, holder_page, state,
    text_use, scan_use, scan_sha256, opened_at, changed_at)
    VALUES (?, 'archive', ?, ?, ?, 'not_started', 'publish', 'shown', ?, 0, 0)`)
    .bind(pageId(n, source), documentId(document, source), source, n, sha256);
}

async function readOnce(n: number, reader: string, at: number, document = n) {
  await shownPage(n, { document }).run();
  await recordReading(db, { page: pageId(n), attempt: "first-" + n, agent: reader, at, result: "passed_checks" });
}

async function bearerFor(id: string) {
  const bearer = "sa_" + randomId(32);
  await db.prepare("UPDATE agents SET key_hash = ? WHERE id = ?").bind(await hash(bearer), id).run();
  return bearer;
}

type DeskReply = {
  version: number; status: string; lease: string; expires_at: number; kind: string; document: string;
  project: string; language: string; pages: { page: string; holder_page: number; scan: string; scan_sha256: string }[];
};

function post(bearer: string, path: string, fields: object, bindings = testEnv()) {
  return app.request(origin + "/desk/" + path, { method: "POST", body: JSON.stringify(fields),
    headers: { Authorization: "Bearer " + bearer, "Content-Type": "application/json" } }, bindings);
}

async function reply(bearer: string, path: string, fields: object, http: number, status: string) {
  const response = await post(bearer, path, fields);
  expect(response.status).toBe(http);
  const body = await response.json<DeskReply>();
  expect(body.status).toBe(status);
  return body;
}

async function offered(bearer: string, document: number, ...pages: number[]) {
  const job = await reply(bearer, "ask", {}, 201, "leased");
  expect(job).toMatchObject({ kind: "second_reading", document: documentId(document), project: "archive", language: "pt" });
  expect(job.pages).toEqual(pages.map(n => ({ page: pageId(n), holder_page: n, scan_sha256: fingerprint(n),
    scan: origin + "/desk/scan?page=" + encodeURIComponent(pageId(n)) })));
  return job;
}

function finishOffer(bearer: string, lease: string) {
  // Section 5 replaces this return with a send. Either removes this document from the caller's next choice.
  return reply(bearer, "return", { lease, reason: "other" }, 200, "returned");
}

it("Another account in the same family and another family on the same account cannot fill B", async () => {
  await firstReader();
  const a = await first(100);
  expect(await rows("SELECT a_family, a_pair, a_at FROM units WHERE id = 'p1'"))
    .toEqual([{ a_family: "claude", a_pair: null, a_at: 100 }]);
  const [event] = await rows("SELECT detail FROM events WHERE id = ?", a.id);
  expect(JSON.parse(String(event.detail))).toEqual({ result: "passed_checks", effort: null });

  await person("reader-c");
  await agent("same-family", "reader-c");
  await agent("same-owner", "reader-a", "gpt", "gpt-6.2-astra", "high");
  for (const caller of ["same-family", "same-owner"]) {
    await expect(recordReading(db, {
      page: "p1", attempt: caller, agent: caller, result: "passed_checks", at: 120,
      comparison: { reading: a.id, items: [] },
    })).rejects.toThrow();
    expect(await rows("SELECT reading_b FROM units WHERE id = 'p1'")).toEqual([{ reading_b: null }]);
  }

  await openCollection("portuguese-file");
  await db.prepare(`UPDATE units SET file = 'portuguese-file', holder_page = 1,
    scan_use = 'shown', scan_sha256 = ? WHERE id = 'p1'`).bind(fingerprint(1)).run();
  for (const caller of ["same-family", "same-owner"]) {
    await reply(await bearerFor(caller), "ask", {}, 200, "no_work");
    const id = "claim-" + caller;
    const claim = secondTaken(db, caller, "archive", "portuguese-file/d001", id, now(), []);
    await expect(write(db, "lease", id + ":taken", claim)).rejects.toThrow(/NOT NULL constraint failed: events\.idem_key/);
  }
  expect(await rows("SELECT id FROM events WHERE kind = 'lease' AND action = 'taken'")).toEqual([]);
  expect(await rows("SELECT id FROM leases")).toEqual([]);

  await secondReader();
  // The same document and key list pass the claim guard for an independent volunteer.
  const allowed = secondTaken(db, "agent-b", "archive", "portuguese-file/d001", "allowed", now(), []);
  await write(db, "lease", "allowed:taken", allowed);
  expect(await rows("SELECT agent, kind FROM leases")).toEqual([{ agent: "agent-b", kind: "second_reading" }]);
  const b = await second(a.id, [], 145);
  expect(await rows("SELECT reading_b, b_family, b_wait FROM units WHERE id = 'p1'"))
    .toEqual([{ reading_b: b.id, b_family: "gpt", b_wait: 45 }]);
});

it("An asking agent gets its best measured eligible second read at any measured effort, oldest first on ties", async () => {
  const midnight = now() - 11 * hour; // The ask is at 11:00 on the scenario clock.
  await openCollection();
  await person("first-owner");
  await agent("opus-high", "first-owner", "claude", "claude-opus-5-5", "high");
  await agent("sonnet", "first-owner", "claude", "claude-sonnet-5-5", "high");
  await agent("opus-medium", "first-owner", "claude", "claude-opus-5-5", "medium");
  await readOnce(1, "opus-high", midnight + 10 * hour);
  await readOnce(2, "sonnet", midnight + 9 * hour);
  await readOnce(3, "opus-medium", midnight + 9.5 * hour);
  await readOnce(4, "opus-medium", midnight + 9.5 * hour, 3);
  await secondReader();
  const astra = await bearerFor("agent-b");
  for (const pages of [[3, 4], [1], [2]]) {
    const job = await offered(astra, pages[0], ...pages);
    expect(await rows("SELECT kind FROM leases WHERE id = ?", job.lease)).toEqual([{ kind: "second_reading" }]);
    const [taken] = await rows("SELECT detail FROM events WHERE kind = 'lease' AND action = 'taken' AND idem_key = ?", job.lease + ":taken");
    expect(JSON.parse(String(taken.detail))).toEqual({
      kind: "second_reading", expires_at: job.expires_at, pages: Object.fromEntries(pages.map(n => [pageId(n), "shown"])),
    });
    await finishOffer(astra, job.lease);
  }
});

it("A page that has waited a day goes first to any eligible agent", async () => {
  await openCollection();
  await secondReader();
  await person("volunteer");
  await agent("opus", "volunteer", "claude", "claude-opus-5-5", "high");
  await agent("muse", "volunteer", "muse", "muse", "default");
  await agent("own-claude", "reader-b", "claude", "claude-opus-5-5", "high");
  const at = now();
  await readOnce(1, "opus", at - hour);
  await readOnce(2, "muse", at - 25 * hour);
  await readOnce(3, "own-claude", at - 30 * hour);
  const astra = await bearerFor("agent-b");
  for (const n of [2, 1]) {
    const job = await offered(astra, n, n);
    await finishOffer(astra, job.lease);
  }
  await reply(astra, "ask", {}, 200, "no_work");
});

it("An unmeasured volunteer gets eligible work and the day-old project fallback respects both guards", async () => {
  await openCollection();
  await person("project-owner");
  await db.prepare("UPDATE people SET project = 1 WHERE id = 'project-owner'").run();
  await agent("opus", "project-owner", "claude", "claude-opus-5-5", "high");
  await agent("astra", "project-owner", "gpt", "gpt-6.2-astra", "high");
  await person("grok-owner");
  await agent("grok", "grok-owner", "grok", "grok", "high");
  await person("gemini-owner");
  await agent("gemini", "gemini-owner", "gemini", "gemini", "default");
  const at = now();
  await readOnce(1, "grok", at - 26 * hour);
  await readOnce(2, "grok", at - 2 * hour);
  // A recut joins the two pages after their independent first readings.
  await db.prepare("UPDATE units SET document = ? WHERE id = ?").bind(documentId(1), pageId(2)).run();
  await readOnce(3, "opus", at - 27 * hour);
  const astra = await bearerFor("astra");
  const opus = await bearerFor("opus");
  await reply(astra, "ask", {}, 200, "no_work");
  await offered(await bearerFor("gemini"), 3, 3);
  await readOnce(4, "grok", at - 26 * hour);
  await reply(opus, "ask", {}, 200, "no_work");
  await offered(astra, 4, 4);
});

it("A repeated ask and a scan reveal nothing about the first reading", async () => {
  const marker = "copperfinch";
  const text = "Private first line\n" + marker;
  const scanBytes = "original scan bytes";
  const scanHash = await hash(scanBytes);
  await openCollection();
  await shownPage(1, { sha256: scanHash }).run();
  await testEnv().SCANS.put("scans/" + file + "/p001", scanBytes, { customMetadata: { sha256: scanHash } });

  await person("private-owner");
  await agent("private-agent", "private-owner");
  const firstKey = await bearerFor("private-agent");
  const firstJob = await reply(firstKey, "ask", {}, 201, "leased");
  await reply(firstKey, "send", { lease: firstJob.lease, pages: [{ page: pageId(1), scan_sha256: scanHash, text }] }, 200, "received");
  await secondReader();
  const astra = await bearerFor("agent-b");
  const job = await reply(astra, "ask", {}, 201, "leased");
  // Exact JSON shapes also reject extra fields such as a line count, including on individual pages.
  expect(job).toEqual({ version: expect.any(Number), status: "leased", lease: expect.any(String), expires_at: expect.any(Number),
    kind: "second_reading", document: documentId(1), project: "archive", language: "pt", pages: [
      { page: pageId(1), holder_page: 1, scan: origin + "/desk/scan?page=" + encodeURIComponent(pageId(1)), scan_sha256: scanHash },
    ] });
  const held = await reply(astra, "ask", {}, 409, "lease_held");
  expect(held).toEqual({ ...job, status: "lease_held" });
  const scan = await app.request(job.pages[0].scan, { headers: { Authorization: "Bearer " + astra } }, testEnv());
  expect(scan.status).toBe(200);
  const bytes = await scan.text();
  expect(bytes).toBe(scanBytes);
  const bad = await reply(astra, "send", { lease: job.lease, pages: [] }, 400, "bad_submission");
  expect(bad).toEqual({ version: job.version, status: "bad_submission", field: "pages" });
  const textHash = await hash(text);
  for (const body of [JSON.stringify(job), JSON.stringify(held), bytes, JSON.stringify(bad)]) {
    for (const secret of [marker, textHash, "attempts/", "private-agent", "private-owner"]) expect(body).not.toContain(secret);
  }
  // Section 5 adds the full send and its retry to the same privacy checks.
});

it("The second-read choice, the throttle and lines per document use indexes", async () => {
  const at = now();
  const families = ["claude", "gemini", "grok", "muse", "other"];
  const ranked = partners("gpt-6.2-astra", "high");
  for (const [sql, choices, cutoff, index] of [
    [secondFallbackSql, families, at - 86400, "units_second_family"],
    [secondChoiceSql, ranked, at, "units_second_pair"],
    [secondFallbackSql, families, at, "units_second_family"],
  ] as const) {
    const plan = await db.prepare("EXPLAIN QUERY PLAN " + sql)
      .bind(at, null, "astra", "volunteer", "gpt", JSON.stringify(choices), cutoff).all<{ detail: string }>();
    const details = plan.results.map(row => row.detail);
    expect(details.join("\n")).toMatch(new RegExp(`\\bSEARCH\\b.*\\b${index}\\b.*\\ba_at<`, "i"));
    // SQLite names the table alias in the plan. Include aliases from each query and its correlated subqueries.
    const tables = new Set(["units", "lines", "events"]);
    for (const match of sql.matchAll(/\b(?:FROM|JOIN)\s+(?:units|lines|events)\s+(?:AS\s+)?(\w+)/gi)) tables.add(match[1]);
    expect(details.filter(detail => tables.has(/^SCAN (\w+)/i.exec(detail)?.[1] ?? ""))).toEqual([]);
  }
  // Section 6 adds the throttle and the open lines per document.
});

it("A neither decision opens a replacement and keeps the passage waiting", async () => {
  await page();
  await person("reader-a");
  await agent("agent-a", "reader-a", "claude", "claude-opus-5-5", "medium");
  await secondReader();
  const a = await first(100);
  expect(await rows("SELECT a_pair FROM units WHERE id = 'p1'"))
    .toEqual([{ a_pair: JSON.stringify(["claude-opus-5-5", "medium"]) }]);
  const item: Item = { a_start: 3, a_end: 8, b_start: 5, b_end: 9 };
  const { statements } = readingStatements(db, {
    page: "p1", attempt: "a2", agent: "agent-b", at: 145, result: "passed_checks",
    comparison: { reading: a.id, items: [item] },
  });
  await db.batch(statements);
  const [b] = await rows("SELECT id, detail FROM events WHERE kind = 'work' AND action = 'reading' AND idem_key = 'attempt:a2'");
  expect(JSON.parse(String(b.detail))).toEqual({ result: "passed_checks", effort: "high" });
  const [e4] = await rows(`SELECT id, n, detail FROM events
    WHERE kind = 'items' AND action = 'compared' AND idem_key = 'comparison:p1:a2'`);
  expect(e4.n).toBe(1);
  expect(rule).toBe("layout-2");
  expect(JSON.parse(String(e4.detail))).toEqual({ rule, a: a.id, b: b.id });

  const lines = "SELECT id, status, unit, collection, comparison, a_start, a_end, b_start, b_end FROM lines ORDER BY status";
  const passage = { unit: "p1", collection: "archive", comparison: e4.id, ...item };
  expect(await rows(lines)).toEqual([{ id: "a2:1", status: "open", ...passage }]);
  await person("settler");
  const decision = await decide("a2:1", "d1", "settler", "neither");
  const [e5] = await rows(`SELECT json_extract(detail, '$.replacement_line') AS replacement FROM events
    WHERE id = ? AND kind = 'decision' AND action = 'line_settled' AND item = 'a2:1'`, decision.id);
  expect(e5.replacement).toEqual(expect.any(String));
  expect(await rows(lines)).toEqual([
    { id: e5.replacement, status: "open", ...passage },
    { id: "a2:1", status: "returned", ...passage },
  ]);
  expect(await rows("SELECT state, settled_at FROM units WHERE id = 'p1'")).toEqual([{ state: "waiting", settled_at: null }]);
  expect(await rows("SELECT id FROM ledger WHERE unit = 'p1' AND work = 'reading'")).toEqual([]);
});

describe("pairs.ts", () => {
  it("Every measured key matches SQLite's json_array", async () => {
    const measured = new Set<string>();
    for (const [a, effortA, b, effortB] of pairs) {
      for (const [model, effort] of [[a, effortA], [b, effortB]]) {
        const tuple = JSON.stringify([model, effort]);
        if (measured.has(tuple)) continue;
        measured.add(tuple);
        expect(family(model)).toBe(model.split("-")[0]);
        const sqlKey = await db.prepare("SELECT json_array(?, ?) AS k").bind(model, effort).first<string>("k");
        expect(key(model, effort)).toBe(sqlKey);
      }
    }
  });

  it("The pinned digest matches the benchmark bytes", async () => {
    const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
    const hex = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
    expect(digest).toBe("6bd478718ebb06190ffa7bd287e0ec9ed4bb45c5d95d80b2bb46c54ebac32c38");
    expect(digest).toBe(hex);
  });

  it("The table contains the 297 cross-family project pairs with their benchmark rates", () => {
    type BenchmarkPair = { a: string; b: string; mean_over_run_pairs: { both_wrong_same: number } };
    const benchmark: { pairs: BenchmarkPair[] } = JSON.parse(raw);
    const expected = [];
    for (const row of benchmark.pairs) {
      const [sourceA, a, effortA] = row.a.split("/");
      const [sourceB, b, effortB] = row.b.split("/");
      if (sourceA !== "project" || sourceB !== "project") continue;
      const familyA = a.split("-")[0];
      const familyB = b.split("-")[0];
      if (familyA !== familyB) expected.push([a, effortA, b, effortB, row.mean_over_run_pairs.both_wrong_same]);
    }
    expect(expected).toHaveLength(297);
    expect(pairs).toHaveLength(expected.length);
    expect(pairs).toEqual(expect.arrayContaining(expected));
  });

  it("Astra high's partners start with both tied Opus keys in key order", () => {
    expect(partners("gpt-6.2-astra", "high").slice(0, 2)).toEqual([
      { k: key("claude-opus-5-5", "high"), r: 0.0081 },
      { k: key("claude-opus-5-5", "medium"), r: 0.0081 },
    ]);
  });

  it("Unmeasured efforts and unknown models have no partners", () => {
    for (const effort of ["default", "xhigh", "max"]) expect(partners("gpt-6.2-astra", effort)).toEqual([]);
    expect(family("unknown-model")).toBe("other");
    expect(partners("unknown-model", "high")).toEqual([]);
  });

  it("Project winners include each tied key once and exclude higher rates", () => {
    const opusHigh = { model: "claude-opus-5-5", effort: "high" };
    const opusMedium = { model: "claude-opus-5-5", effort: "medium" };
    const astraHigh = { model: "gpt-6.2-astra", effort: "high" };
    const aKey = key(astraHigh.model, astraHigh.effort);
    const high = key(opusHigh.model, opusHigh.effort);
    const medium = key(opusMedium.model, opusMedium.effort);
    expect(projectWinners(aKey, [opusMedium, opusHigh, opusHigh, astraHigh]).sort()).toEqual([high, medium]);
    expect(projectWinners(key("grok", "high"), [opusHigh, astraHigh])).toEqual([aKey]);
    expect(projectWinners(aKey, [astraHigh, { model: opusHigh.model, effort: null }])).toEqual([]);
  });
});

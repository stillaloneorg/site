/// <reference types="vite/client" />

import { env } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import comparisonSource from "../src/desk/compare.ts?raw";
import layout3Source from "../src/desk/layout-3.ts?raw";
import layout4Source from "../src/desk/layout-4.ts?raw";
import layout5Source from "../src/desk/layout-5.ts?raw";
import layout6Source from "../src/desk/layout-6.ts?raw";
import { hash, randomId } from "../src/accounts/session";
import { archiveFor, bundle, candidate, needsEnglish, publicationState, publish, ready, type Bundle } from "../src/desk/publication";
import { decideLine } from "../src/desk/reading";
import { settledPage } from "../src/desk/settle";
import { decideFlag } from "../src/desk/translation";
import { installationToken, registryClient } from "../src/registry/github";
import { crashTestDummy, db, fileRow, fooFighter, rows } from "./desk-fixtures";
import { FakeGitHub, pages as registryPages, project as registryProject, registryEnv } from "./registry-github-fake";
import { FakeArchive } from "./archive-github-fake";
import { runJob } from "../src/desk/jobs";
import { syncRegistry } from "../src/registry/sync";
import { publishTotals, readTotals } from "../src/desk/totals";
import { testEnv } from "./helpers/sign-in";
import { translationFixtures } from "./translation-fixtures";

const bindings = env as Cloudflare.StagingEnv;
const collection = "br-test", file = collection + "/INVENTED.0.0.1", document = file + "/d001";
const root = "br/br-test/INVENTED.0.0.1/";
const rawA = "Papel cobre\r\n=== p002 ===\r\nCor azul\r\n";
const rawB = "Papel cobre\n=== p002 ===\nCor verde\n";
const fixtureFiles = import.meta.glob<string>("./fixtures/archive/**/*", {
  query: "?raw", import: "default", eager: true,
});

function goldenRecord() {
  const prefix = "./fixtures/archive/";
  return new Map(Object.entries(fixtureFiles).map(([path, text]) => [path.slice(prefix.length), text]));
}

async function sourceDocument({ blank = false, neither = false, pending = false, described = false } = {}) {
  const environment = testEnv();
  const { project, addPage, translator, deskReply } = translationFixtures(() => environment);
  await project(collection, "pt");
  await fileRow(file, collection, { cut: 10 });
  // The helper's default file has no pages and must not become a cutting job.
  const people = [
    ["reader-a-owner", "reed_reader"], ["reader-b-owner", "moss_reader"],
    ["settler", "linen_settler"], ["returner", "copper_reviewer"],
    ["translator-a-owner", "ochre_translator"], ["translator-b-owner", "pearl_translator"],
    ["arbiter-owner", "slate_arbiter"], ["decider", "willow_decider"],
  ];
  for (const [id, handle] of people) {
    await crashTestDummy(id);
    await db.prepare("UPDATE people SET handle = ? WHERE id = ?").bind(handle, id).run();
  }
  await fooFighter("reader-a", "reader-a-owner", "grok", "invented-reed", "high");
  await fooFighter("reader-b", "reader-b-owner", "gemini", "invented-moss");
  await db.prepare(`INSERT INTO leases (id, agent, collection, document, taken_at, expires_at, ended_at, kind)
    VALUES ('fixture-cut', 'reader-a', ?, ?, 1, 1201, 10, 'cutting')`).bind(collection, file).run();
  await db.prepare(`INSERT INTO events (at, kind, action, idem_key, person, agent, family, model, team, collection, item, n, detail)
    SELECT 10, 'work', 'cutting', 'cut:fixture-cut', owner, id, family, model, NULL, ?, ?, 1, ?
    FROM agents WHERE id = 'reader-a'`)
    .bind(collection, file, JSON.stringify({ documents: { [document]: [1, 2] }, retired: [] })).run();
  await db.prepare(`INSERT INTO registry_files (path, blob, "commit") VALUES (?, ?, ?)`)
    .bind("projects/" + file + ".yaml", "b".repeat(40), "c".repeat(40)).run();
  const pages: { page: string; collection: string; document: string; file: string; sha: string }[] = [];
  for (const n of [1, 2]) {
    const page = file + "/p00" + n;
    await db.prepare(`INSERT INTO units (id, collection, document, file, holder_page, state, opened_at, changed_at,
      scan_use, scan_sha256, holder_url, text_use)
      VALUES (?, ?, ?, ?, ?, 'not_started', 0, 0, ?, ?, ?, 'publish')`)
      .bind(page, collection, document, file, n, n === 1 ? "shown" : "holder_link",
        n === 1 ? "1".repeat(64) : null, n === 2 ? "https://example.org/invented.pdf" : null).run();
    pages.push({ page, collection, document, file, sha: n === 1 ? "1".repeat(64) : "" });
  }
  const wholeDocument = described ? {
    leases: [randomId(16), randomId(16)] as [string, string],
    pages: [{ page: pages[0], texts: [rawA, rawB] as [string, string] },
      { page: pages[1], texts: ["", ""] as [string, string] }],
    description: { doc_type: "report", sightings: "none", summary: "Copper paper. Silver colour." },
  } : undefined;
  const first = await addPage(pages[0], blank ? ["\n\n", "\n\n"] : [rawA, rawB], blank ? 0 : 1, 100, wholeDocument);
  if (neither) {
    await decideLine(db, { line: String(first.lines[0].id), decision: "fixture-return", person: "returner", answer: "neither", at: 105 });
    first.lines = await rows("SELECT id, status FROM lines WHERE unit = ? AND status = 'open'", pages[0].page);
  }
  if (!blank && !pending) {
    await decideLine(db, { line: String(first.lines[0].id), decision: "fixture-choice", person: "settler",
      answer: "text", text: "prata", at: 110 });
  }
  await addPage(pages[1], ["", ""], 0, 120, wholeDocument);
  if (pending) return { pages, first };
  const keys = [];
  for (const [id, family, owner] of [
    ["translator-a", "gpt", "translator-a-owner"], ["translator-b", "claude", "translator-b-owner"],
    ["arbiter", "gemini", "arbiter-owner"],
  ]) keys.push(await translator(id, family, owner));
  await db.prepare("UPDATE people SET project = 1 WHERE id = 'translator-b-owner'").run();
  if (blank) {
    await deskReply(keys[0], "ask", { project: collection }, 200, "no_work");
    await db.prepare("UPDATE english SET ready_at = 400 WHERE document = ?").bind(document).run();
    return { pages, first };
  }
  for (const [n, key] of keys.entries()) {
    const job = await deskReply(key, "ask", { project: collection });
    expect(job.passages).toHaveLength(1);
    await deskReply(key, "send", { lease: job.lease, passages: job.passages.map(({ id }) => ({ id,
      text: ["Copper paper, silver colour.", "Copper sheet, silver colour.", "Copper paper. Colour: silver."][n],
      ...(n === 2 ? { question: "Does the colour describe the paper?" } : {}),
    })) }, 200, "received");
  }
  // This golden fixture represents flags that already reached people, without new check evidence.
  await db.prepare("UPDATE flags SET third = (SELECT arbitration FROM english WHERE id = flags.round) WHERE collection = ?")
    .bind(collection).run();
  const flags = await rows("SELECT id FROM flags WHERE collection = ?", collection);
  expect(await decideFlag(db, { flag: String(flags[0].id), decision: "fixture_flag_choice_01", person: "decider",
    lang: "pt", answer: "text", text: "Copper paper. Silver colour.", at: 400 })).toMatchObject({ status: "decided" });
  return { pages, first };
}

function rendered(value: Awaited<ReturnType<typeof bundle>>): Bundle {
  expect(value).not.toHaveProperty("refused");
  expect(value).not.toHaveProperty("waiting");
  if ("refused" in value || "waiting" in value) throw new Error("Fixture bundle refused");
  return value;
}

function audit(value: Bundle) {
  const entry = value.files.find(f => f.path.endsWith(".audit.json"))!;
  return JSON.parse(new TextDecoder().decode(entry.bytes));
}

it("The rendered files match the shared fixture", async () => {
  await sourceDocument({ described: true });
  const result = rendered(await bundle(bindings, document)), fixture = goldenRecord();
  expect(await hash(comparisonSource)).toBe("6ad09a937185871354b7c7b5386fff75b5ff957f0dc73348c9730ef1b9ca9b26");
  // The archives verify layout-3 pages with a byte copy of this file.
  expect(await hash(layout3Source)).toBe("062fee486964391e178eb6f2f1e98a3e708ce82730439d8ee465fb582ba62c97");
  // And layout-4 pages with a byte copy of this one.
  expect(await hash(layout4Source)).toBe("a2a6a942b0fa19b24204d205737028922c70514beec341338be7f1eed3effd31");
  // And layout-5 pages with a byte copy of this one.
  expect(await hash(layout5Source)).toBe("2647f76ebc18b55c5e4ae0909b128bbc38b3f439ff77ea31ba4289c60e050416");
  // And layout-6 pages with a byte copy of this one.
  expect(await hash(layout6Source)).toBe("ab973e6b7b8a992303e97a204db1a1c21d75043faab16ba0fe4621db424d463b");
  expect(audit(result).pages.every((page: { rule: string }) => page.rule === "layout-2")).toBe(true);
  expect(result.files.find(f => f.path === root + "d001.description.md")).toBeDefined();
  expect(result.files.map(f => f.path)).toEqual([...fixture.keys()].filter(p => p !== "SHA256SUMS").sort());
  for (const entry of result.files) {
    expect(entry.bytes, entry.path).toEqual(new TextEncoder().encode(fixture.get(entry.path)!));
    expect(entry.sha256).toBe(await hash(fixture.get(entry.path)!));
    const header = new TextEncoder().encode(`blob ${entry.bytes.length}\0`);
    const object = new Uint8Array(header.length + entry.bytes.length);
    object.set(header); object.set(entry.bytes, header.length);
    const blob = [...new Uint8Array(await crypto.subtle.digest("SHA-1", object))].map(b => b.toString(16).padStart(2, "0")).join("");
    expect(entry.blob).toBe(blob);
  }
  for (const line of fixture.get("SHA256SUMS")!.trimEnd().split("\n")) {
    const [sum, path] = line.split("  ");
    expect(await hash(fixture.get(path)!), path).toBe(sum);
  }
  expect(result.digest).toBe(await hash(result.files.map(f => `${f.path}\t${f.blob}\n`).join("")));
  expect(result.branch).toBe(`publish/${(await hash(document)).slice(0, 16)}/r1-${result.digest.slice(0, 12)}`);
  expect(result.credits).toEqual(["linen_settler", "moss_reader", "ochre_translator", "reed_reader", "slate_arbiter", "willow_decider"]);
});

it("refuses a raw object whose text differs from its submission hash", async () => {
  await sourceDocument();
  const page = await settledPage(db, bindings.SCANS, file + "/p001");
  await bindings.SCANS.put(page!.evidence.raw[0].object!, JSON.stringify([
    { page: file + "/p001", text: "Altered paper", sha256: page!.evidence.raw[0].sha256 },
  ]));
  expect(await bundle(bindings, document)).toEqual({ refused: "evidence" });
});

it("refuses a holder file name beginning with two dots before reading objects", async () => {
  await sourceDocument();
  await db.prepare("UPDATE files SET id = ? WHERE id = ?").bind(collection + "/..x", file).run();
  await db.prepare("UPDATE units SET file = ?, document = ? WHERE file = ?")
    .bind(collection + "/..x", collection + "/..x/d001", file).run();
  let objectReads = 0;
  const scans = { async get() { objectReads++; throw new Error("Object read before path validation"); } } as unknown as R2Bucket;
  expect(await bundle({ ...bindings, SCANS: scans }, collection + "/..x/d001")).toEqual({ refused: "path" });
  expect(objectReads).toBe(0);
});

it("refuses a holder link containing a user name and password", async () => {
  await sourceDocument();
  await db.prepare("UPDATE units SET holder_url = 'https://user:password@example.org/paper' WHERE holder_page = 2").run();
  expect(await bundle(bindings, document)).toEqual({ refused: "url" });
});

it("replaces every deleted account handle and omits it from credits", async () => {
  await sourceDocument({ neither: true });
  await db.prepare("UPDATE people SET deleted_at = 500").run();
  const result = rendered(await bundle(bindings, document)), value = audit(result);
  expect(Object.values(value.readers).map(reader => (reader as { owner: string }).owner)).toEqual(Array(5).fill("former volunteer"));
  expect(value.pages[0].choices[0].by).toBe("former volunteer");
  expect(value.english.blocks[0].by).toBe("former volunteer");
  expect(value.settlers).toEqual(["former volunteer"]);
  expect(value.deciders).toEqual(["former volunteer"]);
  expect(result.credits).toEqual([]);
});

it("renders a zero-block English round with pinned pages and page markers only", async () => {
  await sourceDocument({ blank: true });
  const result = rendered(await bundle(bindings, document));
  expect(audit(result).english).toEqual({ ready_at: 400, source_pages: [
    { page: "p001", settled_at: 100 }, { page: "p002", settled_at: 120 },
  ], blocks: [] });
  expect(new TextDecoder().decode(result.files.find(f => f.path === root + "d001.en.md")!.bytes))
    .toBe("=== p001 ===\n=== p002 ===\n");
});

it("throws not ready when an original line remains open", async () => {
  await sourceDocument({ pending: true });
  await expect(bundle(bindings, document)).rejects.toThrow(/^not ready$/);
});

it("refuses English slots sharing an evidence event", async () => {
  await sourceDocument();
  await db.prepare("UPDATE english SET translation_b = translation_a WHERE document = ?").bind(document).run();
  expect(await bundle(bindings, document)).toEqual({ refused: "evidence" });
});

it("refuses a document with a second English round even when that round is pending", async () => {
  await sourceDocument();
  await db.prepare(`INSERT INTO english (id, document, collection, opened_at)
    VALUES ('additional-round', ?, ?, 500)`).bind(document, collection).run();
  expect(await bundle(bindings, document)).toEqual({ refused: "evidence" });
});

it("returns both raw readings, the typed choice and a neither-only settler", async () => {
  await sourceDocument({ neither: true });
  const page = await settledPage(db, bindings.SCANS, file + "/p001");
  expect(page!.evidence).toEqual({ settled_at: 110, raw: [
    { side: "a", event: expect.any(Number), object: expect.any(String), sha256: await hash(rawA), text: rawA },
    { side: "b", event: expect.any(Number), object: expect.any(String), sha256: await hash(rawB), text: rawB },
  ], choices: [{ a: [30, 35], b: [28, 34], answer: "text", text: "prata", person: "settler" }],
  settlers: ["returner", "settler"] });
  expect(page!.evidence.raw.map(r => r.event)).toEqual([
    await db.prepare("SELECT reading_a FROM units WHERE id = ?").bind(page!.page).first("reading_a"),
    await db.prepare("SELECT reading_b FROM units WHERE id = ?").bind(page!.page).first("reading_b"),
  ]);
});

it("uses fixed installation-token errors and rejects foreign repositories before fetching", async () => {
  const environment = await registryEnv();
  const permissions = { contents: "write", pull_requests: "write" } as const;
  let calls = 0;
  const reply = (response: Response): typeof fetch => async () => { calls++; return response; };
  expect(await installationToken(environment, "stillaloneorg/archive-staging", permissions, "Archive", async (input, init) => {
    const request = new Request(input, init);
    expect(request.method).toBe("POST");
    expect(request.url).toBe("https://api.github.com/app/installations/187843965/access_tokens");
    expect(request.headers.get("User-Agent")).toBe("stillalone-publisher");
    expect(await request.json()).toEqual({ repositories: ["archive-staging"], permissions });
    return Response.json({ token: "invented-archive-token" });
  })).toBe("invented-archive-token");
  await expect(installationToken(environment, "stillaloneorg/archive-staging", permissions, "Archive", reply(new Response("private reply"))))
    .rejects.toThrow(/^Invalid installation token response$/);
  await expect(installationToken(environment, "stillaloneorg/archive-staging", permissions, "Archive", reply(new Response("", { status: 502 }))))
    .rejects.toThrow(/^Archive GitHub HTTP 502$/);
  await expect(installationToken(environment, "stillaloneorg/archive-staging", permissions, "Archive", reply(Response.json({}))))
    .rejects.toThrow(/^Missing installation token$/);
  expect(calls).toBe(3);
  await expect(installationToken(environment, "outsider/archive", permissions, "Archive", reply(Response.json({ token: "invented" }))))
    .rejects.toThrow(/^Unknown archive repository$/);
  expect(calls).toBe(3);
});

it("keeps the registry installation-token request unchanged", async () => {
  const requests: Request[] = [];
  const fetchFn: typeof fetch = async (input, init) => {
    const request = new Request(input, init); requests.push(request);
    return Response.json({ token: "invented-installation-token" });
  };
  await registryClient(await registryEnv(), { repository: "stillaloneorg/index-staging", folder: "projects" }, fetchFn);
  expect(requests).toHaveLength(1);
  const request = requests[0];
  expect(request.url).toBe("https://api.github.com/app/installations/187843965/access_tokens");
  expect(request.method).toBe("POST");
  expect(request.headers.get("User-Agent")).toBe("stillalone-registry");
  expect(await request.json()).toEqual({ repositories: ["index-staging"], permissions: { contents: "read", pull_requests: "read" } });
});

it("selects only ready claimable documents and applies the English language rule", async () => {
  expect([null, "pt", "english", "en", "EN-us"].map(needsEnglish)).toEqual([true, true, true, false, false]);
  await sourceDocument();
  expect(await ready(db, document)).toBe(true);
  const prepared = vi.spyOn(db, "prepare");
  expect(await candidate(db)).toEqual({ document, file, collection });
  const sql = prepared.mock.calls[0][0]; prepared.mockRestore();
  // One row a document before the checks that read the whole document.
  const plan = (await db.prepare("EXPLAIN QUERY PLAN " + sql).all<{ detail: string }>()).results.map(row => row.detail);
  expect(plan.slice(0, 2)).toEqual(["MATERIALIZE settled", "SCAN units USING INDEX units_publish"]);
  await db.prepare(`INSERT INTO publications (document, revision, file, repository, branch, files, state, opened_at)
    VALUES (?, 1, ?, 'stillaloneorg/archive-staging', 'publish/test', '{}', 'opening', 500)`)
    .bind(file + "/d002", file).run();
  expect(await candidate(db)).toBeNull();
  expect(await ready(db, document)).toBe(true);
  await db.prepare("UPDATE units SET text_use = 'held' WHERE holder_page = 2").run();
  expect(await ready(db, document)).toBe(false);
  await db.prepare("UPDATE units SET text_use = 'publish' WHERE holder_page = 2").run();
  for (const [sql, reset] of [
    ["UPDATE units SET settled_at = NULL WHERE holder_page = 2", "UPDATE units SET settled_at = 120 WHERE holder_page = 2"],
    ["UPDATE units SET state = 'finished' WHERE holder_page = 2", "UPDATE units SET state = 'read_twice' WHERE holder_page = 2"],
    ["UPDATE files SET cut_at = NULL", "UPDATE files SET cut_at = 10"],
    [`INSERT INTO recuts VALUES ('${document}', '${file}', 1)`, "DELETE FROM recuts"],
    ["UPDATE projects SET state = 'paused'", "UPDATE projects SET state = 'open'"],
    ["UPDATE projects SET kind = 'contest'", "UPDATE projects SET kind = 'collection'"],
    ["UPDATE english SET ready_at = NULL", "UPDATE english SET ready_at = 400"],
  ]) {
    await db.prepare(sql).run();
    expect(await ready(db, document), sql).toBe(false);
    await db.prepare(reset).run();
    expect(await ready(db, document), reset).toBe(true);
  }
  await db.prepare(`INSERT INTO lines (id, unit, status, opened_at, collection)
    VALUES ('reopened-fixture', ?, 'open', 500, ?)`).bind(file + "/p002", collection).run();
  expect(await ready(db, document)).toBe(false);
  await db.prepare("DELETE FROM lines WHERE id = 'reopened-fixture'").run();
  await db.prepare("UPDATE publications SET state = 'closed'").run();
  expect(await candidate(db)).toEqual({ document, file, collection });
  await db.prepare(`INSERT INTO publications (document, revision, file, repository, state, opened_at)
    VALUES (?, 1, ?, 'stillaloneorg/archive-staging', 'failed', 500)`).bind(document, file).run();
  expect(await candidate(db)).toBeNull();
  expect(await ready(db, document)).toBe(true);
  await db.prepare("DELETE FROM flags").run();
  await db.prepare("DELETE FROM english").run();
  expect(await ready(db, document)).toBe(false);
  await db.prepare(`UPDATE projects SET data = json_set(data, '$.language', 'EN-us')`).run();
  expect(await ready(db, document)).toBe(true);
  await db.prepare("UPDATE units SET document = ? WHERE document = ?").bind(file + "/d000", document).run();
  expect(await ready(db, file + "/d000")).toBe(false);
  expect(await ready(db, file + "/d999")).toBe(false);
});

describe("archive publication ticks", () => {
  let environment: Awaited<ReturnType<typeof registryEnv>>, archive: FakeArchive;
  let errorLog: ReturnType<typeof vi.spyOn>, warningLog: ReturnType<typeof vi.spyOn>;
  beforeEach(async () => {
    environment = await registryEnv(); archive = new FakeArchive();
    errorLog = vi.spyOn(console, "error").mockImplementation(() => {});
    warningLog = vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(async () => {
    const notes = await rows("SELECT note FROM job_runs WHERE note IS NOT NULL");
    const lines = [...errorLog.mock.calls, ...warningLog.mock.calls, ...notes.map(r => [r.note])].map(String);
    for (const line of lines) {
      expect(line).not.toMatch(/Papel|Copper|prata|Cor azul|Cor verde|Does the colour describe the paper|Invented English slip|reed_reader|moss_reader|linen_settler|copper_reviewer|ochre_translator|pearl_translator|slate_arbiter|willow_decider|https?:|invented-archive-token|ghs_|ghp_|Bearer|PRIVATE KEY/);
    }
    vi.restoreAllMocks();
  });
  async function fresh(at = 500) {
    await db.prepare(`INSERT INTO job_runs (job, last_attempt, last_success, outcome) VALUES ('registry', ?, ?, 'ok')
      ON CONFLICT(job) DO UPDATE SET last_attempt = excluded.last_attempt, last_success = excluded.last_success, outcome = 'ok'`)
      .bind(at, at).run();
  }
  async function tick(at = 500, binding = environment) {
    await fresh(at);
    return runJob(binding.DB, "publication", at, () => publish(binding, at, archive.fetch, 0));
  }
  const row = (id = document) => db.prepare("SELECT * FROM publications WHERE document = ?").bind(id)
    .first<{ state: string; reason: string | null; branch: string; pr: number; head: string; landed: string; files: string }>();
  const finished = () => rows("SELECT * FROM events WHERE kind = 'finished'");
  async function english(id = "us-paper", number = 1, sameFile?: string) {
    const fixture = translationFixtures(() => environment);
    const source = sameFile ? { collection: id, file: sameFile } : await fixture.project(id, "en");
    const doc = await fixture.settled(source, number, "Invented English slip", 200 + number);
    if (!sameFile) await db.prepare(`INSERT INTO registry_files (path, blob, "commit") VALUES (?, ?, ?)`)
      .bind("projects/" + source.file + ".yaml", "b".repeat(40), "c".repeat(40)).run();
    const lease = "cut-" + id + number;
    await db.prepare(`INSERT INTO leases (id, agent, collection, document, taken_at, expires_at, ended_at, kind)
      VALUES (?, 'reader-a', ?, ?, 1, 1201, 20, 'cutting')`).bind(lease, id, source.file).run();
    const units = await rows("SELECT document, min(holder_page) AS first, max(holder_page) AS last FROM units WHERE file = ? GROUP BY document", source.file);
    await db.prepare(`INSERT INTO events (at, kind, action, idem_key, collection, item, n, detail)
      VALUES (20, 'work', 'cutting', ?, ?, ?, ?, ?)`)
      .bind("cut:" + lease, id, source.file, units.length,
        JSON.stringify({ documents: Object.fromEntries(units.map(u => [u.document, [u.first, u.last]])), retired: [] })).run();
    return doc;
  }
  async function onlyEnglish() {
    await sourceDocument();
    await db.prepare("UPDATE english SET ready_at = NULL WHERE document = ?").bind(document).run();
    return english();
  }
  async function comparisonFiles(head: string) {
    const response = await archive.fetch(`https://api.github.com/repos/stillaloneorg/archive-staging/compare/main...${head}`, {
      headers: { Authorization: "Bearer invented-archive-token" },
    });
    expect(response.status).toBe(200);
    return (await response.json() as { files: { filename: string; status: string; sha: string }[] }).files;
  }
  async function verifiedPublications(...collections: string[]) {
    const documents = [await onlyEnglish()];
    for (const collection of collections) documents.push(await english(collection));
    // Open every row before giving any head a successful verifier run.
    for (let n = 0; n < documents.length; n++) await tick(500 + n);
    const publications = [];
    for (const [n, doc] of documents.entries()) {
      const publication = (await row(doc.document))!;
      expect(publication.state).toBe("open");
      archive.verify(publication.head);
      await db.prepare("UPDATE publications SET checked_at = ? WHERE document = ?").bind(n + 1, doc.document).run();
      publications.push({ ...publication, document: doc.document });
    }
    return publications;
  }
  function failPrepare(fragment: string): D1Database {
    return new Proxy(db, { get(target, property) {
      if (property === "prepare") return (sql: string) => {
        if (sql.includes(fragment)) throw new Error("Private database failure");
        return target.prepare(sql);
      };
      const value = Reflect.get(target, property); return typeof value === "function" ? value.bind(target) : value;
    } });
  }

  it("Staging can write only archive-staging and registry tokens stay read-only", async () => {
    await sourceDocument();
    const registry = new FakeGitHub(); registry.commit({ "us-extra.yaml": registryProject("draft", "us-extra") });
    await runJob(db, "registry", 500, () => syncRegistry(environment, 500, registry.fetch));
    await runJob(db, "publication", 500, () => publish(environment, 500, archive.fetch, 0));
    expect(archive.tokenRequests).toEqual([{ repositories: ["archive-staging"], permissions: { contents: "write", pull_requests: "write", actions: "read" } }]);
    expect(registry.requests.find(r => r.method === "POST")!.body).toEqual({ repositories: ["index-staging"], permissions: { contents: "read", pull_requests: "read" } });
    expect(archive.archiveCalls.every(r => r.url.pathname.startsWith("/repos/stillaloneorg/archive-staging/"))).toBe(true);
    expect(archive.requests.every(r => r.headers.get("User-Agent") === "stillalone-publisher")).toBe(true);
    expect(() => archiveFor("test")).toThrow(/^unknown environment$/);
    expect(archiveFor("production")).toBe("stillaloneorg/archive");
    const commit = archive.commits.get((await row())!.head)!;
    const renderedBundle = rendered(await bundle(bindings, document));
    expect(commit.message).toBe(`Publish ${document} (revision 1)\n\n2 pages of ${collection}.\n\n` +
      renderedBundle.credits.map(h => `Co-authored-by: ${h} <${h}@users.noreply.stillalone.org>\n`).join("") +
      "Signed-off-by: estantef <2853530+fredestante@users.noreply.github.com>");
    expect(archive.pulls.get(1)!.body).toContain(`https://github.com/stillaloneorg/archive-staging/tree/${commit.sha}/${root.slice(0, -1)}`);
    expect(archive.pulls.get(1)!.body).toContain(`node scripts/verify.ts '${root}d001'`);
    expect(archive.pulls.get(1)!.body).not.toContain("Papel");
    expect(archive.pulls.get(1)!.title).toBe(`Publish ${document} (revision 1)`);
  });

  it("publishes to the production archive with a repository-scoped token", async () => {
    await sourceDocument(); archive = new FakeArchive("stillaloneorg/archive");
    await fresh(); await publish({ ...environment, ENVIRONMENT: "production" }, 500, archive.fetch, 0);
    expect(archive.pulls.size).toBe(1);
    expect(archive.tokenRequests).toEqual([{ repositories: ["archive"], permissions: { contents: "write", pull_requests: "write", actions: "read" } }]);
    expect(archive.requests.filter(r => r.url.pathname.startsWith("/repos/"))
      .every(r => r.url.pathname.startsWith("/repos/stillaloneorg/archive/"))).toBe(true);
    expect(await db.prepare("SELECT repository, state FROM publications WHERE document = ?").bind(document).first())
      .toEqual({ repository: "stillaloneorg/archive", state: "open" });
  });

  it("A verified pull request is merged once and counted on the next tick", async () => {
    await sourceDocument(); await tick(); const original = (await row())!;
    archive.verify(original.head); await tick(501);
    const body = { merge_method: "merge", sha: original.head,
      commit_title: `Publish ${document} (revision 1) (#1)`,
      commit_message: "Signed-off-by: estantef <2853530+fredestante@users.noreply.github.com>" };
    expect(archive.mergeBodies).toEqual([body]);
    expect(archive.archiveCalls.filter(r => r.method === "PUT" && r.url.pathname.endsWith("/pulls/1/merge"))).toHaveLength(1);
    const landed = archive.pulls.get(1)!.merge_commit_sha!;
    expect(archive.pulls.get(1)!.merged).toBe(true);
    expect(archive.commits.get(landed)!.message).toBe(body.commit_title + "\n\n" + body.commit_message);
    expect(await finished()).toHaveLength(0); expect((await row())!.state).toBe("open");
    expect(await rows("SELECT id FROM units WHERE document = ? AND state = 'finished'", document)).toEqual([]);
    expect(await db.prepare("SELECT outcome, note FROM job_runs WHERE job = 'publication'").first()).toEqual({ outcome: "ok", note: null });
    await tick(502);
    expect(await finished()).toHaveLength(1); expect(await row()).toMatchObject({ state: "merged", landed });
    expect((await finished())[0].ref).toBe(landed);
    await tick(503); expect(await finished()).toHaveLength(1); expect(archive.mergeBodies).toEqual([body]);
  });

  it("A failed verifier run is never merged and is shown", async () => {
    await sourceDocument(); await tick(); archive.verify((await row())!.head, "failure");
    const note = `Verify archive failed (document ${(await hash(document)).slice(0, 16)})`;
    await expect(tick(501)).rejects.toThrow(note);
    expect(await db.prepare("SELECT outcome, note FROM job_runs WHERE job = 'publication'").first()).toEqual({ outcome: "failed", note });
    expect(archive.mergeBodies).toHaveLength(0); expect(archive.pulls.get(1)!.state).toBe("open");
    expect((await row())!.state).toBe("open"); expect(await finished()).toHaveLength(0);
  });

  it("A missing verifier run is shown after an hour", async () => {
    await sourceDocument(); await tick(); archive.verify("f".repeat(40));
    await tick(4100);
    expect(await db.prepare("SELECT outcome, note FROM job_runs WHERE job = 'publication'").first()).toEqual({ outcome: "ok", note: null });
    expect(archive.mergeBodies).toHaveLength(0); expect(await finished()).toHaveLength(0);
    const note = `Verify archive missing (document ${(await hash(document)).slice(0, 16)})`;
    await expect(tick(4101)).rejects.toThrow(note);
    expect(await db.prepare("SELECT outcome, note FROM job_runs WHERE job = 'publication'").first()).toEqual({ outcome: "failed", note });
    expect(archive.mergeBodies).toHaveLength(0); expect((await row())!.state).toBe("open");
    expect(archive.pulls.get(1)!.state).toBe("open"); expect(await finished()).toHaveLength(0);
  });

  it("waits for a verifier run that has not finished, then shows it missing after an hour", async () => {
    await sourceDocument(); await tick(500); archive.verify((await row())!.head, null, "in_progress");
    await tick(501);
    expect(await db.prepare("SELECT outcome, note FROM job_runs WHERE job = 'publication'").first()).toEqual({ outcome: "ok", note: null });
    expect(archive.mergeBodies).toHaveLength(0); expect((await row())!.state).toBe("open");
    const note = `Verify archive missing (document ${(await hash(document)).slice(0, 16)})`;
    await expect(tick(4101)).rejects.toThrow(note);
    expect(await db.prepare("SELECT outcome, note FROM job_runs WHERE job = 'publication'").first()).toEqual({ outcome: "failed", note });
    expect(archive.mergeBodies).toHaveLength(0); expect((await row())!.state).toBe("open");
    expect(archive.pulls.get(1)!.state).toBe("open"); expect(await finished()).toHaveLength(0);
  });

  it("A pushed, foreign or partial head is never merged", async () => {
    const publications = await verifiedPublications("us-foreign", "us-partial");
    const [pushed, foreign, partial] = publications;
    await archive.push(pushed.pr);
    archive.compareFiles.set(foreign.head, [...await comparisonFiles(foreign.head), {
      filename: ".github/workflows/verify.yml", status: "added", sha: "e".repeat(40),
    }]);
    const complete = await comparisonFiles(partial.head);
    expect(complete.some(file => file.filename.endsWith("/d001.raw-2.md"))).toBe(true);
    archive.compareFiles.set(partial.head, complete.filter(file => !file.filename.endsWith("/d001.raw-2.md")));
    for (const [n, publication] of publications.entries()) {
      await db.prepare("UPDATE publications SET checked_at = 2").run();
      await db.prepare("UPDATE publications SET checked_at = 1 WHERE document = ?").bind(publication.document).run();
      const note = `Archive head moved (document ${(await hash(publication.document)).slice(0, 16)})`;
      await expect(tick(503 + n)).rejects.toThrow(note);
      expect(await db.prepare("SELECT outcome, note FROM job_runs WHERE job = 'publication'").first()).toEqual({ outcome: "failed", note });
    }
    expect(archive.mergeBodies).toHaveLength(0); expect(await finished()).toHaveLength(0);
    for (const publication of publications) {
      expect((await row(publication.document))!.state).toBe("open");
      expect(archive.pulls.get(publication.pr)!.state).toBe("open");
    }
  });

  it("refuses a head that brings the job's files in more than one commit", async () => {
    await sourceDocument(); await tick(500); const original = (await row())!;
    await archive.push(1);
    const head = archive.pulls.get(1)!.head.sha;
    const files = JSON.parse(original.files) as Record<string, { blob: string }>;
    expect((await comparisonFiles(head)).sort((a, b) => a.filename.localeCompare(b.filename))).toEqual(
      Object.keys(files).sort((a, b) => a.localeCompare(b)).map(filename => ({ filename, status: "added", sha: files[filename].blob })));
    // Adopt the pushed tip so the head checks pass and only the extra commit prevents merging.
    await db.prepare("UPDATE publications SET head = ? WHERE document = ?").bind(head, document).run();
    archive.verify(head);
    const note = `Archive head moved (document ${(await hash(document)).slice(0, 16)})`;
    await expect(tick(501)).rejects.toThrow(note);
    expect(await db.prepare("SELECT outcome, note FROM job_runs WHERE job = 'publication'").first()).toEqual({ outcome: "failed", note });
    expect(archive.mergeBodies).toHaveLength(0); expect(archive.pulls.get(1)!.state).toBe("open");
    expect((await row())!.state).toBe("open"); expect(await finished()).toHaveLength(0);
  });

  it("At most one merge a tick, and a refusal does not block the others", async () => {
    const [first, second, third] = await verifiedPublications("us-second", "us-third");
    archive.status("PUT", `pulls/${first.pr}/merge`, 405);
    const before = archive.archiveCalls.length, note = `Archive GitHub HTTP 405 (document ${(await hash(first.document)).slice(0, 16)})`;
    await expect(tick(503)).rejects.toThrow(note);
    expect(archive.archiveCalls.slice(before).filter(r => r.method === "PUT").map(r => r.url.pathname))
      .toEqual([first, second].map(row => `/repos/stillaloneorg/archive-staging/pulls/${row.pr}/merge`));
    expect(archive.mergeBodies).toHaveLength(2);
    expect(archive.pulls.get(first.pr)!.merged).toBe(false); expect((await row(first.document))!.state).toBe("open");
    expect(archive.pulls.get(second.pr)!.merged).toBe(true); expect(archive.pulls.get(third.pr)!.merged).toBe(false);
    expect(await finished()).toHaveLength(0);
    expect(await db.prepare("SELECT outcome, note FROM job_runs WHERE job = 'publication'").first()).toEqual({ outcome: "failed", note });
  });

  it("a 409 on the merge also frees the tick's merge for the next row", async () => {
    const [first, second] = await verifiedPublications("us-second");
    archive.status("PUT", `pulls/${first.pr}/merge`, 409);
    const before = archive.archiveCalls.length;
    await expect(tick(503)).rejects.toThrow(`Archive GitHub HTTP 409 (document ${(await hash(first.document)).slice(0, 16)})`);
    expect(archive.archiveCalls.slice(before).filter(r => r.method === "PUT").map(r => r.url.pathname))
      .toEqual([first, second].map(row => `/repos/stillaloneorg/archive-staging/pulls/${row.pr}/merge`));
    expect(archive.pulls.get(first.pr)!.merged).toBe(false); expect(archive.pulls.get(second.pr)!.merged).toBe(true);
  });

  it("never counts a run of another head or event, even when GitHub ignores the filters", async () => {
    await sourceDocument(); await tick(); const original = (await row())!;
    archive.ignoreRunFilter = true;
    archive.verify(original.head, "success", "completed", "push"); archive.verify("f".repeat(40));
    await tick(501);
    expect(await db.prepare("SELECT outcome, note FROM job_runs WHERE job = 'publication'").first()).toEqual({ outcome: "ok", note: null });
    expect(archive.mergeBodies).toHaveLength(0); expect(archive.pulls.get(1)!.state).toBe("open");
    archive.verify(original.head); archive.verify("f".repeat(40), "failure");
    await tick(502); expect(archive.mergeBodies).toHaveLength(1); expect(archive.pulls.get(1)!.merged).toBe(true);
  });

  it("never merges on a cancelled, skipped, neutral or timed-out run", async () => {
    await sourceDocument(); await tick(); const id = archive.verify((await row())!.head, "cancelled");
    const note = `Verify archive failed (document ${(await hash(document)).slice(0, 16)})`;
    for (const [n, conclusion] of ["cancelled", "skipped", "neutral", "timed_out", "action_required"].entries()) {
      archive.rerun(id, conclusion);
      await expect(tick(501 + n)).rejects.toThrow(note);
    }
    expect(archive.mergeBodies).toHaveLength(0); expect(archive.pulls.get(1)!.state).toBe("open");
    expect((await row())!.state).toBe("open"); expect(await finished()).toHaveLength(0);
  });

  it("refuses a comparison with a wrong blob or a modified document file", async () => {
    await sourceDocument(); await tick(); const original = (await row())!; archive.verify(original.head);
    const complete = await comparisonFiles(original.head), target = root + "d001.md";
    expect(complete.some(file => file.filename === target && file.status === "added")).toBe(true);
    const note = `Archive head moved (document ${(await hash(document)).slice(0, 16)})`;
    for (const [n, change] of [{ sha: "e".repeat(40) }, { status: "modified" }].entries()) {
      archive.compareFiles.set(original.head, complete.map(file => file.filename === target ? { ...file, ...change } : file));
      await expect(tick(501 + n)).rejects.toThrow(note);
    }
    expect(archive.mergeBodies).toHaveLength(0); expect(archive.pulls.get(1)!.state).toBe("open");
    archive.compareFiles.delete(original.head); await tick(503);
    expect(archive.mergeBodies).toHaveLength(1);
  });

  it("The pause stops opening and merging but not confirming", async () => {
    const verified = await onlyEnglish(); await tick();
    const handMerged = await english("us-merged"); await tick(501);
    const opening = await english("us-opening");
    // The lost reply leaves no pull request number recorded on the opening row.
    archive.lose("POST", "pulls"); await expect(tick(502)).rejects.toThrow();
    const candidate = await english("us-ready"), verifiedRow = (await row(verified.document))!;
    archive.verify(verifiedRow.head);
    const landed = await archive.merge((await row(handMerged.document))!.pr);
    expect(await row(opening.document)).toMatchObject({ state: "opening", pr: null });
    const before = archive.archiveCalls.length, count = await db.prepare("SELECT count(*) AS n FROM publications").first("n");
    const paused = { ...environment, PUBLICATION_PAUSED: "on" };
    await tick(503, paused);
    expect(await db.prepare("SELECT count(*) AS n FROM publications").first("n")).toBe(count);
    expect(await row(candidate.document)).toBeNull(); expect(await row(opening.document)).toMatchObject({ state: "opening", pr: null });
    const calls = archive.archiveCalls.slice(before);
    expect(calls.filter(r => r.method === "GET" && r.url.pathname.endsWith("/pulls"))).toHaveLength(0);
    expect(calls.filter(r => r.method === "POST" && /\/(git\/(trees|commits|refs)|pulls)$/.test(r.url.pathname))).toHaveLength(0);
    expect(calls.filter(r => r.method === "PUT")).toHaveLength(0);
    expect(archive.pulls.get(verifiedRow.pr)!.state).toBe("open"); expect((await row(verified.document))!.state).toBe("open");
    expect(await row(handMerged.document)).toMatchObject({ state: "merged", landed });
    expect(await finished()).toHaveLength(1); expect((await finished())[0].document).toBe(handMerged.document);
    expect(await db.prepare("SELECT outcome FROM job_runs WHERE job = 'publication'").first("outcome")).toBe("ok");
  });

  it("takes the latest verifier run on the head, not the first", async () => {
    await sourceDocument(); await tick(); const original = (await row())!;
    const older = archive.verify(original.head), newer = archive.verify(original.head, "failure");
    expect(newer).toBeGreaterThan(older);
    const note = `Verify archive failed (document ${(await hash(document)).slice(0, 16)})`;
    await expect(tick(501)).rejects.toThrow(note);
    expect(await db.prepare("SELECT outcome, note FROM job_runs WHERE job = 'publication'").first()).toEqual({ outcome: "failed", note });
    expect(archive.mergeBodies).toHaveLength(0); expect((await row())!.state).toBe("open");
    archive.rerun(newer, "success"); await tick(502);
    expect(archive.mergeBodies).toHaveLength(1); expect(archive.pulls.get(1)!.merged).toBe(true);
    expect(await finished()).toHaveLength(0);
  });

  it("refuses a merge whose head moved between the checks and the merge", async () => {
    await sourceDocument(); await tick(); const original = (await row())!; archive.verify(original.head);
    const fetchArchive = archive.fetch;
    archive.fetch = async (input, init) => {
      const request = new Request(input, init);
      if (request.method === "PUT" && new URL(request.url).pathname.endsWith("/pulls/1/merge")) await archive.push(1);
      return fetchArchive(input, init);
    };
    const note = `Archive GitHub HTTP 409 (document ${(await hash(document)).slice(0, 16)})`;
    await expect(tick(501)).rejects.toThrow(note);
    expect(archive.mergeBodies).toHaveLength(1); expect(archive.pulls.get(1)!.merged).toBe(false);
    expect(archive.pulls.get(1)!.head.sha).not.toBe(original.head);
    expect((await row())!.state).toBe("open"); expect(await finished()).toHaveLength(0);
    expect(await db.prepare("SELECT outcome, note FROM job_runs WHERE job = 'publication'").first()).toEqual({ outcome: "failed", note });
  });

  it("merges a head whose comparison leaves out an unchanged file.yaml", async () => {
    await sourceDocument(); await tick(); const original = (await row())!;
    // Put identical holder metadata on main; the branch's merge-base comparison still lists it.
    await archive.advance({ [root + "file.yaml"]: archive.contents(1)[root + "file.yaml"] });
    const complete = await comparisonFiles(original.head);
    expect(complete.some(file => file.filename === root + "file.yaml")).toBe(true);
    archive.compareFiles.set(original.head, complete.filter(file => !file.filename.endsWith("/file.yaml")));
    archive.verify(original.head); await tick(501);
    expect(archive.mergeBodies).toHaveLength(1); expect(archive.pulls.get(1)!.merged).toBe(true);
    expect((await row())!.state).toBe("open"); expect(await finished()).toHaveLength(0);
    await tick(502); expect((await row())!.state).toBe("merged"); expect(await finished()).toHaveLength(1);
  });

  it("a failed merge call leaves the row retryable with no duplicate event", async () => {
    await sourceDocument(); await tick(); archive.verify((await row())!.head);
    archive.status("PUT", "pulls/1/merge", 502);
    const note = `Archive GitHub HTTP 502 (document ${(await hash(document)).slice(0, 16)})`;
    await expect(tick(501)).rejects.toThrow(note);
    expect(await db.prepare("SELECT outcome, note FROM job_runs WHERE job = 'publication'").first()).toEqual({ outcome: "failed", note });
    expect((await row())!.state).toBe("open"); expect(archive.pulls.get(1)!.state).toBe("open");
    expect(await finished()).toHaveLength(0); expect(archive.mergeBodies).toHaveLength(1);
    await tick(502); expect(archive.pulls.get(1)!.merged).toBe(true); expect(await finished()).toHaveLength(0);
    await tick(503); expect(await finished()).toHaveLength(1); expect((await row())!.state).toBe("merged");
    expect(archive.mergeBodies).toHaveLength(2);
  });

  it("a lost merge reply is confirmed next tick without a second merge", async () => {
    await sourceDocument(); await tick(); archive.verify((await row())!.head); archive.lose("PUT", "pulls/1/merge");
    const note = `publication failed (document ${(await hash(document)).slice(0, 16)})`;
    await expect(tick(501)).rejects.toThrow(note);
    expect(await db.prepare("SELECT outcome, note FROM job_runs WHERE job = 'publication'").first()).toEqual({ outcome: "failed", note });
    expect(archive.pulls.get(1)!.merged).toBe(true); expect((await row())!.state).toBe("open");
    expect(await finished()).toHaveLength(0); expect(archive.mergeBodies).toHaveLength(1);
    const landed = archive.pulls.get(1)!.merge_commit_sha;
    await tick(502); expect(await row()).toMatchObject({ state: "merged", landed });
    expect(await finished()).toHaveLength(1); expect(archive.mergeBodies).toHaveLength(1);
    await tick(503); expect(await finished()).toHaveLength(1); expect(archive.mergeBodies).toHaveLength(1);
  });

  it("a lost merge reply keeps the tick's merge used", async () => {
    const [first, second] = await verifiedPublications("us-second");
    archive.lose("PUT", `pulls/${first.pr}/merge`);
    const before = archive.archiveCalls.length, note = `publication failed (document ${(await hash(first.document)).slice(0, 16)})`;
    await expect(tick(502)).rejects.toThrow(note);
    expect(archive.archiveCalls.slice(before).filter(r => r.method === "PUT").map(r => r.url.pathname))
      .toEqual([`/repos/stillaloneorg/archive-staging/pulls/${first.pr}/merge`]);
    expect(archive.mergeBodies).toHaveLength(1); expect(archive.pulls.get(first.pr)!.merged).toBe(true);
    expect(archive.pulls.get(second.pr)!.state).toBe("open"); expect((await row(second.document))!.state).toBe("open");
    expect(await finished()).toHaveLength(0);
    expect(await db.prepare("SELECT outcome, note FROM job_runs WHERE job = 'publication'").first()).toEqual({ outcome: "failed", note });
  });

  it("the pause with no open row makes no GitHub call and skips the registry check", async () => {
    await sourceDocument(); await fresh(499);
    const paused = { ...environment, PUBLICATION_PAUSED: "on" };
    await runJob(db, "publication", 500, () => publish(paused, 500, archive.fetch, 0));
    expect(await db.prepare("SELECT last_success FROM job_runs WHERE job = 'registry'").first("last_success")).toBe(499);
    expect(await db.prepare("SELECT outcome, note FROM job_runs WHERE job = 'publication'").first()).toEqual({ outcome: "ok", note: null });
    expect(archive.requests).toHaveLength(0); expect(archive.archiveCalls).toHaveLength(0); expect(archive.tokenRequests).toHaveLength(0);
    expect(await row()).toBeNull(); expect(await db.prepare("SELECT count(*) AS n FROM publications").first("n")).toBe(0);
  });

  it("refuses a verified head on another branch or in another repository", async () => {
    await sourceDocument(); await tick(); const original = (await row())!, pull = archive.pulls.get(1)!;
    archive.verify(original.head);
    for (const [n, field] of ["head branch", "head repository", "base branch", "base repository"].entries()) {
      pull.head.ref = field === "head branch" ? "publish/invented-other" : original.branch;
      pull.head.repo.full_name = field === "head repository" ? "stillaloneorg/other-archive" : "stillaloneorg/archive-staging";
      pull.base.ref = field === "base branch" ? "other" : "main";
      pull.base.repo.full_name = field === "base repository" ? "stillaloneorg/other-archive" : "stillaloneorg/archive-staging";
      const note = `Archive head moved (document ${(await hash(document)).slice(0, 16)})`;
      await expect(tick(501 + n)).rejects.toThrow(note);
      expect(await db.prepare("SELECT outcome, note FROM job_runs WHERE job = 'publication'").first()).toEqual({ outcome: "failed", note });
      expect(archive.mergeBodies).toHaveLength(0); expect((await row())!.state).toBe("open");
      expect(await finished()).toHaveLength(0);
    }
  });

  it("English pending blocks publication", async () => {
    const doc = await onlyEnglish();
    await tick(); await tick(501);
    expect((await row(doc.document))!.state).toBe("open");
    expect(archive.pulls.size).toBe(1);
    expect(Object.keys(archive.contents(1)).some(p => p.endsWith(".en.md"))).toBe(false);
    expect(await publicationState(db, document)).toEqual({ state: "english_pending", since: expect.any(Number) });
    await db.prepare("UPDATE english SET ready_at = 400 WHERE document = ?").bind(document).run();
    await tick(502);
    expect(Object.keys(archive.contents(2))).toContain(root + "d001.md");
    expect(Object.keys(archive.contents(2))).toContain(root + "d001.en.md");
  });

  it("Held text, an open line or a stale registry blocks a candidate", async () => {
    await sourceDocument(); const second = await english();
    await db.prepare("UPDATE units SET text_use = 'held' WHERE document = ?").bind(document).run();
    await db.prepare(`INSERT INTO lines (id, unit, collection, status, opened_at) VALUES ('reopen', ?, 'us-paper', 'open', 450)`)
      .bind(second.pages[0].page).run();
    await tick(); expect(archive.requests).toHaveLength(0);
    expect(await db.prepare("SELECT outcome, items_changed FROM job_runs WHERE job = 'publication'").first()).toEqual({ outcome: "ok", items_changed: 0 });
    await english("us-next");
    await expect(runJob(db, "publication", 501, () => publish(environment, 501, archive.fetch, 0))).rejects.toThrow(/^registry stale$/);
    expect(archive.requests).toHaveLength(0);
    expect(await db.prepare("SELECT outcome, note FROM job_runs WHERE job = 'publication'").first()).toEqual({ outcome: "failed", note: "registry stale" });
  });

  it("A registry sync that is catching up neither opens nor merges a pull request", async () => {
    await sourceDocument();
    const behind = async (at: number) => {
      await fresh(at);
      await db.prepare("UPDATE job_runs SET note = 'catching up' WHERE job = 'registry'").run();
      await expect(runJob(db, "publication", at, () => publish(environment, at, archive.fetch, 0))).rejects.toThrow(/^registry stale$/);
      await db.prepare("UPDATE job_runs SET note = NULL WHERE job = 'registry'").run();
    };
    await behind(500); expect(archive.requests).toHaveLength(0);
    await tick(501); archive.verify((await row())!.head);
    await behind(502); expect(archive.mergeBodies).toHaveLength(0);
    await tick(503); expect(archive.mergeBodies).toHaveLength(1);
  });

  it("First publication writes the cut and retired ids", async () => {
    await sourceDocument();
    for (const [n, retired] of [[2, [file + "/d002"]], [3, [file + "/d004", file + "/d000"]]] as const) {
      await db.prepare(`INSERT INTO leases (id, agent, collection, document, taken_at, expires_at, ended_at, kind)
        VALUES (?, 'reader-a', ?, ?, 1, 1201, ?, 'cutting')`).bind("recut-" + n, collection, file, 10 + n).run();
      await db.prepare(`INSERT INTO events (at, kind, action, idem_key, person, agent, family, model, team, collection, item, n, detail)
        SELECT ?, 'work', 'cutting', ?, owner, id, family, model, NULL, ?, ?, 1, ? FROM agents WHERE id = 'reader-a'`)
        .bind(10 + n, "cut:recut-" + n, collection, file, JSON.stringify({ documents: { [document]: [1, 2] }, retired })).run();
    }
    await tick(); const files = archive.contents(1), yaml = JSON.parse(files[root + "file.yaml"]);
    expect(yaml.retired).toEqual(["d002", "d004"]);
    expect(yaml.cut).toEqual([{ document: "d001", first: 1, last: 2 }]);
    expect(yaml.pages).toEqual(JSON.parse(goldenRecord().get(root + "file.yaml")!).pages);
    expect(yaml.registry).toEqual(JSON.parse(goldenRecord().get(root + "file.yaml")!).registry);
    expect(Object.keys(files).filter(p => p !== "README.md").every(p => p.startsWith(root))).toBe(true);
    expect(files["README.md"]).toBe("Invented archive\n");
  });

  it("A bad raw hash or an unsafe name stops before the first write", async () => {
    await sourceDocument(); const second = await english();
    const page = (await settledPage(db, bindings.SCANS, file + "/p001"))!;
    await bindings.SCANS.put(page.evidence.raw[0].object!, "[]");
    await db.prepare("UPDATE files SET id = 'us-paper/..x' WHERE id = ?").bind(second.pages[0].file).run();
    await db.prepare("UPDATE units SET file = 'us-paper/..x', document = 'us-paper/..x/d001' WHERE document = ?").bind(second.document).run();
    await tick(); await tick(501);
    expect((await row())!.reason).toBe("evidence");
    expect((await row("us-paper/..x/d001"))!.reason).toBe("path");
    expect(archive.writes).toHaveLength(0);
    expect(await finished()).toHaveLength(0);
  });

  it("One pull request per holder file at a time", async () => {
    const first = await onlyEnglish(); const sibling = await english("us-paper", 2, first.pages[0].file);
    const other = await english("us-other");
    await fresh();
    await Promise.all([publish(environment, 500, archive.fetch, 0), publish(environment, 500, archive.fetch, 0)]);
    await tick(501);
    expect(archive.pulls.size).toBe(2);
    expect((await row(sibling.document))).toBeNull();
    expect((await row(other.document))!.state).toBe("open");
    await archive.merge((await row(first.document))!.pr);
    await tick(502);
    expect((await row(sibling.document))!.state).toBe("open");
    expect(archive.pulls.size).toBe(3);
  });

  it("A pair lands together and counts once", async () => {
    await sourceDocument(); await tick(); const original = (await row())!;
    archive.verify(original.head); await tick(501);
    const landed = archive.pulls.get(original.pr)!.merge_commit_sha; expect(landed).toEqual(expect.any(String));
    archive.truncateNextTree = true;
    await expect(tick(502)).rejects.toThrow(`Archive GitHub reply (document ${(await hash(document)).slice(0, 16)})`);
    expect({ row: await row(), events: await finished() }).toMatchObject({ row: { state: "open" }, events: [] });
    await tick(503);
    const events = await finished(); expect(events).toHaveLength(1);
    const detail = JSON.parse(String(events[0].detail));
    expect(detail.files).toEqual(Object.fromEntries(Object.entries(JSON.parse(original.files)).map(([p, f]) => [p, (f as { sha256: string }).sha256])));
    expect(detail).toMatchObject({ revision: 1, commit: landed, pages: [file + "/p001", file + "/p002"] });
    expect(Object.keys(detail.files)).toContain(root + "d001.md"); expect(Object.keys(detail.files)).toContain(root + "d001.en.md");
    expect(await rows("SELECT DISTINCT state FROM units WHERE document = ?", document)).toEqual([{ state: "finished" }]);
    await tick(504); await publishTotals(db, 505); expect((await readTotals(db)).values.documents_finished).toBe(1);
  });

  it("A merge by a person is found by overlapping ticks and counted once", async () => {
    await sourceDocument(); await tick(); const landed = await archive.merge(1); await fresh(501);
    await Promise.all([runJob(db, "publication", 501, () => publish(environment, 501, archive.fetch, 0)),
      runJob(db, "publication", 501, () => publish(environment, 501, archive.fetch, 0))]);
    expect(await finished()).toHaveLength(1); expect(await row()).toMatchObject({ state: "merged", landed });
    expect(await db.prepare("SELECT outcome FROM job_runs WHERE job = 'publication'").first("outcome")).toBe("ok");
  });

  it("Overlapping runs and a failed D1 write leave one E6", async () => {
    await sourceDocument(); await tick(); const stored = (await row())!.files; await archive.merge(1); await fresh(501);
    let fail = true;
    let reachedBatch!: () => void, releaseBatch!: () => void;
    const reached = new Promise<void>(resolve => { reachedBatch = resolve; });
    const release = new Promise<void>(resolve => { releaseBatch = resolve; });
    const failing = new Proxy(db, { get(target, property) {
      if (property === "batch") return async (statements: D1PreparedStatement[]) => {
        if (fail) { fail = false; reachedBatch(); await release; throw new Error("Private D1 batch failure"); }
        return target.batch(statements);
      };
      const value = Reflect.get(target, property); return typeof value === "function" ? value.bind(target) : value;
    } });
    const first = publish({ ...environment, DB: failing }, 501, archive.fetch, 0);
    await reached;
    const second = publish(environment, 501, archive.fetch, 0);
    releaseBatch();
    const outcomes = await Promise.allSettled([first, second]);
    expect(fail).toBe(false);
    for (const outcome of outcomes) if (outcome.status === "rejected") expect(outcome.reason.message).toBe(`publication failed (document ${(await hash(document)).slice(0, 16)})`);
    await tick(502); expect(await finished()).toHaveLength(1); expect((await row())!.files).toBe(stored);
    expect((await row())!.state).toBe("merged");
    expect(JSON.parse(String((await finished())[0].detail)).files).toEqual(
      Object.fromEntries(Object.entries(JSON.parse(stored)).map(([path, value]) => [path, (value as { sha256: string }).sha256])));
  });

  it("A landed file that differs is not counted", async () => {
    await sourceDocument(); await tick(); await archive.merge(1, { changes: { [root + "d001.md"]: "Changed" } }); await tick(501);
    expect(await finished()).toHaveLength(0); expect((await row())!.state).toBe("changed");
    expect(await db.prepare("SELECT outcome FROM job_runs WHERE job = 'publication'").first("outcome")).toBe("ok");
  });

  it.each(["head", "repository", "base branch", "document file set"] as const)("rejects a byte-identical merge with a changed %s", async field => {
    await sourceDocument(); await tick(); const pull = archive.pulls.get(1)!;
    if (field === "head") await archive.push(1);
    if (field === "repository") pull.base.repo.full_name = "stillaloneorg/other-archive";
    if (field === "base branch") pull.base.ref = "other";
    await archive.merge(1, { changes: field === "document file set" ? { [root + "d001.x.md"]: "Extra" } : {} });
    await tick(501);
    expect((await row())!.state).toBe("changed");
    expect(await finished()).toHaveLength(0);
    expect(await rows("SELECT id FROM units WHERE document = ? AND state = 'finished'", document)).toEqual([]);
  });

  it("does not finish units when a hold lands inside the e6 batch", async () => {
    await sourceDocument(); await tick(); await archive.merge(1); await fresh(501);
    let reachedBatch!: () => void, releaseBatch!: () => void;
    const reached = new Promise<void>(resolve => { reachedBatch = resolve; });
    const release = new Promise<void>(resolve => { releaseBatch = resolve; });
    const waiting = new Proxy(db, { get(target, property) {
      if (property === "batch") return async (statements: D1PreparedStatement[]) => {
        reachedBatch(); await release; return target.batch(statements);
      };
      const value = Reflect.get(target, property); return typeof value === "function" ? value.bind(target) : value;
    } });
    const finishing = publish({ ...environment, DB: waiting }, 501, archive.fetch, 0);
    await reached;
    try { await db.prepare("UPDATE units SET text_use = 'held' WHERE document = ?").bind(document).run(); }
    finally { releaseBatch(); }
    await finishing;
    expect(await finished()).toHaveLength(0);
    expect(await rows("SELECT id FROM units WHERE document = ? AND state = 'finished'", document)).toEqual([]);
  });

  it("A GitHub failure shows a gap and never marks the candidate published", async () => {
    await sourceDocument(); archive.status("POST", "pulls", 502);
    const note = `Archive GitHub HTTP 502 (document ${(await hash(document)).slice(0, 16)})`;
    await expect(tick()).rejects.toThrow(note);
    expect(await db.prepare("SELECT outcome, note FROM job_runs WHERE job = 'publication'").first()).toEqual({ outcome: "failed", note });
    expect((await row())!.state).toBe("opening"); expect(await finished()).toHaveLength(0);
    expect(await publicationState(db, document)).toEqual({ state: "publishing", pr: null, since: 500 });
  });

  it("A lost PR creation reply leads back to the same PR", async () => {
    await sourceDocument(); archive.lose("POST", "pulls");
    await expect(tick()).rejects.toThrow(`publication failed (document ${(await hash(document)).slice(0, 16)})`);
    const before = archive.requests.length; await tick(501);
    expect(archive.pulls.size).toBe(1); expect((await row())!.state).toBe("open");
    expect(archive.requests.slice(before).filter(r => r.method !== "GET" && r.url.pathname.includes("/repos/"))).toHaveLength(0);
    expect(archive.archiveCalls.filter(r => r.method === "POST" && r.url.pathname.endsWith("/pulls"))).toHaveLength(1);
  });

  it("A rights change before merge blocks the checked head", async () => {
    await sourceDocument(); const registry = new FakeGitHub();
    await db.prepare("DELETE FROM registry_files").run();
    registry.commit({ [collection + ".yaml"]: registryProject("open", collection), [file + ".yaml"]: registryPages("INVENTED.0.0.1", "publish", 2) });
    await runJob(db, "registry", 500, () => syncRegistry(environment, 500, registry.fetch));
    await runJob(db, "publication", 500, () => publish(environment, 500, archive.fetch, 0));
    registry.commit({ [file + ".yaml"]: registryPages("INVENTED.0.0.1", "held", 2) });
    await runJob(db, "registry", 501, () => syncRegistry(environment, 501, registry.fetch));
    await runJob(db, "publication", 501, () => publish(environment, 501, archive.fetch, 0));
    expect(archive.pulls.get(1)!.state).toBe("closed"); expect(await row()).toMatchObject({ state: "withdrawn", reason: "ineligible" });
    await archive.merge(1); await tick(502); expect(await finished()).toHaveLength(0);
  });

  it("A merge that wins the race with the close is recorded, not counted", async () => {
    await sourceDocument(); await tick(); await db.prepare("UPDATE units SET text_use = 'held'").run(); archive.closeMerged = true;
    await tick(501); expect(await finished()).toHaveLength(0);
    expect(await row()).toMatchObject({ state: "withdrawn", reason: "landed", landed: expect.any(String) });
    expect(await publicationState(db, document)).toEqual({ state: "stopped", reason: "landed", pr: 1 });
  });

  it("States follow the publication", async () => {
    await sourceDocument(); await db.prepare("UPDATE english SET ready_at = NULL").run();
    const queued = await english(), sibling = await english("us-paper", 2, queued.pages[0].file);
    const stopped = await english("us-stopped"), merged = await english("us-merged");
    await tick(); await tick(501); await tick(502);
    await db.prepare("UPDATE units SET text_use = 'held' WHERE document = ?").bind(stopped.document).run();
    const landed = await archive.merge((await row(merged.document))!.pr); await tick(503);
    expect((await publicationState(db, document))!.state).toBe("english_pending");
    expect(await publicationState(db, sibling.document)).toEqual({ state: "queued", since: 202 });
    expect((await publicationState(db, queued.document))!.state).toBe("publishing");
    expect(await publicationState(db, stopped.document)).toEqual({ state: "stopped", reason: "ineligible", pr: (await row(stopped.document))!.pr });
    expect(await publicationState(db, merged.document)).toEqual({ state: "published", revision: 1, commit: landed, pr: (await row(merged.document))!.pr, at: 503 });
    await expect(publicationState(failPrepare("SELECT"), document)).rejects.toThrow();
  });

  it("recovers a pull request Fred already closed", async () => {
    await sourceDocument(); archive.lose("POST", "pulls"); await expect(tick()).rejects.toThrow(); archive.close(1);
    await tick(501); expect((await row())!.state).toBe("closed"); expect(await finished()).toHaveLength(0);
    expect(await publicationState(db, document)).toEqual({ state: "stopped", reason: null, pr: 1 });
  });
  it("opens a new pull request when only an older closed one exists for the branch", async () => {
    await sourceDocument(); archive.lose("POST", "pulls"); await expect(tick()).rejects.toThrow(); archive.close(1);
    await tick(501); expect((await row())!.state).toBe("closed");
    archive.pulls.get(1)!.created_at = new Date(500_000).toISOString();
    await db.prepare("DELETE FROM publications WHERE document = ? AND revision = 1 AND state IN ('closed','withdrawn','changed','failed')").bind(document).run();
    archive.status("POST", "pulls", 502); await expect(tick(4000)).rejects.toThrow();
    await tick(4001); expect((await row())!.state).toBe("open"); expect((await row())!.pr).not.toBe(1);
    expect(archive.pulls.size).toBe(2);
  });
  it("moves an opening row to the changed bundle's branch", async () => {
    await sourceDocument(); archive.status("POST", "git/trees", 502); await expect(tick()).rejects.toThrow(); const old = (await row())!.branch;
    await db.prepare("UPDATE registry_files SET blob = ?").bind("e".repeat(40)).run(); await tick(501);
    expect((await row())!.branch).not.toBe(old); expect((await row())!.state).toBe("open");
  });
  it("continues past a failing row to confirm a later merge", async () => {
    const doc = await onlyEnglish(); await db.prepare("UPDATE english SET ready_at = 400").run(); await tick(); await tick(501);
    await db.prepare("UPDATE publications SET checked_at = 1 WHERE document = ?").bind(doc.document).run();
    archive.status("GET", "pulls/" + (await row(doc.document))!.pr, 502); await archive.merge((await row())!.pr);
    await expect(tick(502)).rejects.toThrow(`Archive GitHub HTTP 502 (document ${(await hash(doc.document)).slice(0, 16)})`);
    expect((await row())!.state).toBe("merged"); expect(await finished()).toHaveLength(1);
  });
  it("opens an existing recovery branch after main moves without rebuilding it", async () => {
    await sourceDocument(); archive.status("POST", "pulls", 502); await expect(tick()).rejects.toThrow();
    const head = archive.refs.get((await row())!.branch); await archive.advance({ "Other.md": "Later main" });
    const before = archive.writes.length; await tick(501);
    expect(archive.writes.slice(before).map(r => r.url.pathname.split("/").pop())).toEqual(["pulls"]);
    expect((await row())!.head).toBe(head);
  });
  it("stops a tree refused with 413 without failing the run", async () => {
    await sourceDocument(); archive.status("POST", "git/trees", 413); await tick();
    expect(await row()).toMatchObject({ state: "failed", reason: "github" });
    expect(await db.prepare("SELECT outcome FROM job_runs WHERE job = 'publication'").first("outcome")).toBe("ok");
  });
  it("fails not ready without claiming when the English reader returns null", async () => {
    await sourceDocument();
    // A missing block makes englishDocument return null while ready's D1 predicate remains true.
    await db.prepare("UPDATE english SET passages = '[]' WHERE document = ?").bind(document).run();
    expect(await ready(db, document)).toBe(true);
    const note = `not ready (document ${(await hash(document)).slice(0, 16)})`;
    await expect(tick()).rejects.toThrow(note); expect(await row()).toBeNull();
    expect(await db.prepare("SELECT note FROM job_runs WHERE job = 'publication'").first("note")).toBe(note);
  });
  it("counts archive calls separately and leaves an idle tick entirely local", async () => {
    const registry = new FakeGitHub(); registry.commit();
    await runJob(db, "registry", 500, () => syncRegistry(environment, 500, registry.fetch));
    await runJob(db, "publication", 500, () => publish(environment, 500, archive.fetch, 0));
    expect(registry.requests.length).toBeGreaterThan(0); expect(archive.archiveCalls).toHaveLength(0); expect(archive.tokenRequests).toHaveLength(0);
  });
  it("propagates a registry_files infrastructure failure from bundle", async () => {
    await sourceDocument();
    await expect(bundle({ ...bindings, DB: failPrepare("FROM registry_files") }, document)).rejects.toThrow("Private database failure");
    await expect(tick(500, { ...environment, DB: failPrepare("FROM registry_files") }))
      .rejects.toThrow(`publication failed (document ${(await hash(document)).slice(0, 16)})`);
    expect(await row()).toBeNull();
  });

  it("stops the tick on a rate limit before touching a later row", async () => {
    const other = await onlyEnglish(); await db.prepare("UPDATE english SET ready_at = 400").run();
    await tick(); await tick(501);
    await db.prepare("UPDATE publications SET checked_at = 1 WHERE document = ?").bind(other.document).run();
    archive.status("GET", "pulls/" + (await row(other.document))!.pr, 403, { "x-ratelimit-remaining": "0" });
    await archive.merge((await row())!.pr);
    const before = archive.archiveCalls.length;
    await expect(tick(502)).rejects.toThrow(/^rate limited$/);
    expect(archive.archiveCalls.slice(before)).toHaveLength(1); expect(await finished()).toHaveLength(0);
    await tick(503); expect(await finished()).toHaveLength(1);
  });
  it("normalizes malformed GitHub replies and token errors", async () => {
    await sourceDocument(); await fresh();
    const bad: typeof fetch = async (input, init) => {
      const request = new Request(input, init);
      if (request.url.includes("access_tokens")) return archive.fetch(input, init);
      return new Response("Papel reed_reader https://example.org private token");
    };
    const note = `Archive GitHub reply (document ${(await hash(document)).slice(0, 16)})`;
    await expect(runJob(db, "publication", 500, () => publish(environment, 500, bad, 0))).rejects.toThrow(note);
    expect(await db.prepare("SELECT note FROM job_runs WHERE job = 'publication'").first("note")).toBe(note);
    await expect(publish(environment, 500, async () => Response.json({}), 0))
      .rejects.toThrow(`Missing installation token (document ${(await hash(document)).slice(0, 16)})`);
    expect(await finished()).toHaveLength(0);
  });
  it("recovers duplicate ref and pull creation through the existing head", async () => {
    await sourceDocument(); const built = rendered(await bundle(bindings, document));
    archive.lose("POST", "pulls"); await expect(tick()).rejects.toThrow();
    // Repeat the interrupted creation against the same GitHub objects, with a fresh D1 claim.
    await db.prepare("DELETE FROM publications WHERE document = ?").bind(document).run();
    await archive.advance({ "Later.md": "Later" }); await tick(501);
    expect(archive.pulls.size).toBe(1); expect((await row())!.head).toBe(archive.refs.get(built.branch));
    expect((await row())!.pr).toBe(1);
    expect(archive.archiveCalls.filter(r => r.url.pathname.endsWith("git/ref/heads/" + built.branch))).toHaveLength(1);
    expect(archive.archiveCalls.some(r => r.url.searchParams.get("state") === "all")).toBe(true);
  });
  it("keeps a publishable open document through a pause and a sibling recut", async () => {
    await sourceDocument(); await tick();
    await db.prepare("UPDATE projects SET state = 'paused'").run(); await db.prepare("UPDATE files SET cut_at = NULL").run();
    await tick(501); expect((await row())!.state).toBe("open");
    expect(archive.writes.filter(r => r.method === "PATCH")).toHaveLength(0);
    await archive.merge(1); await tick(502); expect(await finished()).toHaveLength(1);
  });
  it("stops a refused pull without blocking another file", async () => {
    await sourceDocument(); archive.status("POST", "pulls", 422); await tick();
    expect(await row()).toMatchObject({ state: "failed", reason: "github" });
    expect(archive.pulls.size).toBe(0);
    expect(await db.prepare("SELECT outcome FROM job_runs WHERE job = 'publication'").first("outcome")).toBe("ok");
    const other = await english(); await tick(501);
    expect(await row(other.document)).toMatchObject({ state: "open" }); expect(archive.pulls.size).toBe(1);
  });
  it("stops a refused ref when the branch is absent", async () => {
    await sourceDocument(); archive.status("POST", "git/refs", 422); await tick();
    expect(await row()).toMatchObject({ state: "failed", reason: "github" });
    expect(archive.refs.has((await row())!.branch)).toBe(false);
    expect(await db.prepare("SELECT outcome FROM job_runs WHERE job = 'publication'").first("outcome")).toBe("ok");
  });
  it("retries an opening row for one hour then stops without a write", async () => {
    await sourceDocument(); const note = `Archive GitHub HTTP 502 (document ${(await hash(document)).slice(0, 16)})`;
    archive.status("POST", "pulls", 502); await expect(tick()).rejects.toThrow(note);
    expect(await db.prepare("SELECT note FROM job_runs WHERE job = 'publication'").first("note")).toBe(note);
    archive.status("POST", "pulls", 502); await expect(tick(4100)).rejects.toThrow(note);
    expect((await row())!.state).toBe("opening");
    expect(archive.writes.filter(r => r.url.pathname.endsWith("/pulls"))).toHaveLength(2);
    const before = archive.writes.length; await tick(4101);
    expect(await row()).toMatchObject({ state: "failed", reason: "github" });
    expect(archive.writes.slice(before)).toHaveLength(0);
    expect(await db.prepare("SELECT outcome FROM job_runs WHERE job = 'publication'").first("outcome")).toBe("ok");
  });
  it("does not claim another document while an opening row fails to read", async () => {
    await sourceDocument(); archive.status("POST", "pulls", 502); await expect(tick()).rejects.toThrow();
    const other = await english(); archive.status("GET", "pulls", 502);
    await expect(tick(501)).rejects.toThrow(`Archive GitHub HTTP 502 (document ${(await hash(document)).slice(0, 16)})`);
    expect(await db.prepare("SELECT count(*) AS n FROM publications").first("n")).toBe(1);
    expect(await row(other.document)).toBeNull();
  });
  it("retries a forbidden tree without rate limit headers", async () => {
    await sourceDocument(); archive.status("POST", "git/trees", 403);
    const note = `Archive GitHub HTTP 403 (document ${(await hash(document)).slice(0, 16)})`;
    await expect(tick()).rejects.toThrow(note);
    expect(await db.prepare("SELECT outcome, note FROM job_runs WHERE job = 'publication'").first()).toEqual({ outcome: "failed", note });
    expect((await row())!.state).toBe("opening");
    await tick(501); expect((await row())!.state).toBe("open");
  });
  it("stops on a retry-after only rate limit and retries next tick", async () => {
    await sourceDocument(); archive.status("POST", "git/trees", 429, { "Retry-After": "60" });
    await expect(tick()).rejects.toThrow(/^rate limited$/);
    expect(await db.prepare("SELECT outcome, note FROM job_runs WHERE job = 'publication'").first()).toEqual({ outcome: "failed", note: "rate limited" });
    expect((await row())!.state).toBe("opening"); expect(archive.archiveCalls).toHaveLength(3);
    expect(archive.archiveCalls[2].method).toBe("POST"); expect(archive.archiveCalls[2].url.pathname).toMatch(/\/git\/trees$/);
    await tick(501); expect((await row())!.state).toBe("open");
  });
  it("keeps an open row when github refuses to close its pull", async () => {
    await sourceDocument(); await tick();
    await db.prepare("UPDATE units SET text_use = 'held' WHERE document = ?").bind(document).run();
    archive.status("PATCH", "pulls/1", 422);
    const note = `Archive GitHub reply (document ${(await hash(document)).slice(0, 16)})`;
    await expect(tick(501)).rejects.toThrow(note);
    expect(await db.prepare("SELECT outcome, note FROM job_runs WHERE job = 'publication'").first()).toEqual({ outcome: "failed", note });
    expect((await row())!.state).toBe("open"); expect(archive.pulls.get(1)!.state).toBe("open");
    await tick(502); expect(archive.pulls.get(1)!.state).toBe("closed");
    expect(await row()).toMatchObject({ state: "withdrawn", reason: "ineligible" }); expect(await finished()).toHaveLength(0);
  });
  it("records a merge that answers a close with 422 without counting it", async () => {
    await sourceDocument(); await tick();
    await db.prepare("UPDATE units SET text_use = 'held' WHERE document = ?").bind(document).run();
    archive.closeMerged422 = true; await tick(501);
    expect(archive.pulls.get(1)!.merged).toBe(true);
    expect(await row()).toMatchObject({ state: "withdrawn", reason: "landed", landed: archive.pulls.get(1)!.merge_commit_sha });
    expect(await finished()).toHaveLength(0);
  });
  it("closes a newly made pull after an overlapping tick withdraws its row", async () => {
    await sourceDocument(); await fresh();
    let reachedPull!: () => void, releasePull!: () => void;
    const reached = new Promise<void>(resolve => { reachedPull = resolve; });
    const release = new Promise<void>(resolve => { releasePull = resolve; });
    const waiting: typeof fetch = async (input, init) => {
      const request = new Request(input, init);
      if (request.method === "POST" && new URL(request.url).pathname.endsWith("/pulls")) { reachedPull(); await release; }
      return archive.fetch(input, init);
    };
    const opening = runJob(db, "publication", 500, () => publish(environment, 500, waiting, 0));
    await reached;
    try {
      await db.prepare("UPDATE units SET text_use = 'held' WHERE document = ?").bind(document).run();
      await tick(); expect(await row()).toMatchObject({ state: "withdrawn", reason: "ineligible" });
    } finally { releasePull(); }
    await opening;
    expect(archive.pulls.get(1)!.state).toBe("closed"); expect(archive.writes.filter(r => r.method === "PATCH")).toHaveLength(1);
    expect(await row()).toMatchObject({ state: "withdrawn", reason: "ineligible" }); expect(await finished()).toHaveLength(0);
  });
  it("does not close the pull request its own row holds after an overlapping recovery", async () => {
    await sourceDocument(); archive.status("POST", "git/trees", 502); await expect(tick()).rejects.toThrow(); await fresh(501);
    let reachedRef!: () => void, releaseRef!: () => void;
    const reached = new Promise<void>(resolve => { reachedRef = resolve; });
    const release = new Promise<void>(resolve => { releaseRef = resolve; });
    const waiting: typeof fetch = async (input, init) => {
      const request = new Request(input, init);
      if (request.method === "POST" && new URL(request.url).pathname.endsWith("/git/refs")) { reachedRef(); await release; }
      return archive.fetch(input, init);
    };
    const opening = runJob(db, "publication", 501, () => publish(environment, 501, waiting, 0));
    await reached;
    try { await tick(501); } finally { releaseRef(); }
    await opening;
    expect(archive.writes.filter(r => r.method === "PATCH")).toHaveLength(0); expect(archive.pulls.get(1)!.state).toBe("open");
    expect(await row()).toMatchObject({ state: "open", pr: 1 });
  });
  it("withdraws an open pull when its project becomes a contest", async () => {
    await sourceDocument(); await tick(); await db.prepare("UPDATE projects SET kind = 'contest'").run();
    await tick(501); expect(archive.pulls.get(1)!.state).toBe("closed");
    expect(await row()).toMatchObject({ state: "withdrawn", reason: "ineligible" }); expect(await finished()).toHaveLength(0);
  });
  it("does not claim a document when the app token is refused", async () => {
    await sourceDocument(); await fresh();
    const refused: typeof fetch = async (input, init) => {
      const request = new Request(input, init);
      if (request.method === "POST" && new URL(request.url).pathname.endsWith("/access_tokens")) return new Response(null, { status: 422 });
      return archive.fetch(input, init);
    };
    const note = `Archive GitHub HTTP 422 (document ${(await hash(document)).slice(0, 16)})`;
    await expect(runJob(db, "publication", 500, () => publish(environment, 500, refused, 0))).rejects.toThrow(note);
    expect(await db.prepare("SELECT note FROM job_runs WHERE job = 'publication'").first("note")).toBe(note);
    expect(await db.prepare("SELECT count(*) AS n FROM publications").first("n")).toBe(0); expect(archive.requests).toHaveLength(0);
  });
  it("recovers only the requested branch when github ignores the head filter", async () => {
    const other = await onlyEnglish(); await tick(); const first = (await row(other.document))!.pr;
    await db.prepare("UPDATE english SET ready_at = 400 WHERE document = ?").bind(document).run();
    archive.ignoreHead = true; archive.lose("POST", "pulls"); await expect(tick(501)).rejects.toThrow();
    expect((await row())!.state).toBe("opening"); await tick(502);
    const recovered = (await row())!;
    expect(recovered.state).toBe("open"); expect(recovered.pr).not.toBe(first);
    expect(archive.pulls.get(recovered.pr)!.head.ref).toBe(recovered.branch); expect(archive.pulls.size).toBe(2);
  });
  it.each([
    ["INVENTED @fred #1 x", "'br/br-test/INVENTED @fred #1 x/d001'", "INVENTED%20%40fred%20%231%20x"],
    ["INVENTED @fred's #1 x", "'br/br-test/INVENTED @fred'\\''s #1 x/d001'", "INVENTED%20%40fred's%20%231%20x"],
  ])("quotes and encodes the holder path %s", async (name, quoted, encoded) => {
    await sourceDocument({ blank: true }); const renamed = collection + "/" + name, renamedDocument = renamed + "/d001";
    await db.prepare("UPDATE files SET id = ? WHERE id = ?").bind(renamed, file).run();
    await db.prepare("UPDATE units SET file = ?, document = ? WHERE document = ?").bind(renamed, renamedDocument, document).run();
    await db.prepare("UPDATE english SET document = ? WHERE document = ?").bind(renamedDocument, document).run();
    await db.prepare("UPDATE leases SET document = ? WHERE document = ? AND kind = 'cutting'").bind(renamed, file).run();
    await db.prepare("UPDATE registry_files SET path = ? WHERE path = ?").bind("projects/" + renamed + ".yaml", "projects/" + file + ".yaml").run();
    await tick(); const pull = archive.pulls.get(1)!;
    expect(pull.body).toContain("node scripts/verify.ts " + quoted);
    expect(pull.body).toContain(`https://github.com/stillaloneorg/archive-staging/tree/${pull.head.sha}/br/br-test/${encoded}`);
    expect(pull.body.replace(/`[^`]*`/g, "")).not.toContain("@");
  });
  it("keeps a backtick in a holder file name inside the code span of the pull request body", async () => {
    await sourceDocument({ blank: true }); const renamed = collection + "/INVENTED`@name", renamedDocument = renamed + "/d001";
    await db.prepare("UPDATE files SET id = ? WHERE id = ?").bind(renamed, file).run();
    await db.prepare("UPDATE units SET file = ?, document = ? WHERE document = ?").bind(renamed, renamedDocument, document).run();
    await db.prepare("UPDATE english SET document = ? WHERE document = ?").bind(renamedDocument, document).run();
    await db.prepare("UPDATE leases SET document = ? WHERE document = ? AND kind = 'cutting'").bind(renamed, file).run();
    await db.prepare("UPDATE registry_files SET path = ? WHERE path = ?").bind("projects/" + renamed + ".yaml", "projects/" + file + ".yaml").run();
    await tick(); const pull = archive.pulls.get(1)!;
    expect(pull.body).toContain("`` " + renamedDocument + " ``"); expect(pull.body).not.toContain("`" + renamedDocument + "`");
  });
  it("ignores a live row belonging to the production archive", async () => {
    await sourceDocument();
    await db.prepare(`INSERT INTO publications (document, revision, file, repository, branch, files, state, opened_at)
      VALUES (?, 1, ?, 'stillaloneorg/archive', 'publish/invented', '{}', 'opening', 500)`).bind(document, file).run();
    await tick(); expect(archive.requests).toHaveLength(0);
    expect(await db.prepare("SELECT checked_at FROM publications WHERE document = ?").bind(document).first("checked_at")).toBeNull();
    expect((await row())!.state).toBe("opening");
  });
});

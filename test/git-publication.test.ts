/// <reference types="vite/client" />

import { env } from "cloudflare:workers";
import { expect, it } from "vitest";
import comparisonSource from "../src/desk/compare.ts?raw";
import { hash } from "../src/accounts/session";
import { bundle, candidate, needsEnglish, ready, type Bundle } from "../src/desk/publication";
import { decideLine } from "../src/desk/reading";
import { settledPage } from "../src/desk/settle";
import { decideFlag } from "../src/desk/translation";
import { installationToken, registryClient } from "../src/registry/github";
import { crashTestDummy, db, fileRow, fooFighter, rows } from "./desk-fixtures";
import { registryEnv } from "./registry-github-fake";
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

async function sourceDocument({ blank = false, neither = false, pending = false } = {}) {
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
  await db.prepare(`INSERT INTO events (at, kind, action, idem_key, collection, document, detail)
    VALUES (10, 'work', 'cutting', 'cut:fixture-cut', ?, ?, ?)`)
    .bind(collection, file, JSON.stringify({ documents: { [document]: [1, 2] }, retired: [] })).run();
  await db.prepare(`INSERT INTO registry_files (path, blob, "commit") VALUES (?, ?, ?)`)
    .bind("projects/" + file + ".yaml", "b".repeat(40), "c".repeat(40)).run();
  const pages = [];
  for (const n of [1, 2]) {
    const page = file + "/p00" + n;
    await db.prepare(`INSERT INTO units (id, collection, document, file, holder_page, state, opened_at, changed_at,
      scan_use, scan_sha256, holder_url, text_use)
      VALUES (?, ?, ?, ?, ?, 'not_started', 0, 0, ?, ?, ?, 'publish')`)
      .bind(page, collection, document, file, n, n === 1 ? "shown" : "holder_link",
        n === 1 ? "1".repeat(64) : null, n === 2 ? "https://example.org/invented.pdf" : null).run();
    pages.push({ page, collection, document, file, sha: n === 1 ? "1".repeat(64) : "" });
  }
  const first = await addPage(pages[0], blank ? ["\n\n", "\n\n"] : [rawA, rawB], blank ? 0 : 1, 100);
  if (neither) {
    await decideLine(db, { line: String(first.lines[0].id), decision: "fixture-return", person: "returner", answer: "neither", at: 105 });
    first.lines = await rows("SELECT id, status FROM lines WHERE unit = ? AND status = 'open'", pages[0].page);
  }
  if (!blank && !pending) {
    await decideLine(db, { line: String(first.lines[0].id), decision: "fixture-choice", person: "settler",
      answer: "text", text: "prata", at: 110 });
  }
  await addPage(pages[1], ["", ""], 0, 120);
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
  const flags = await rows("SELECT id FROM flags WHERE collection = ?", collection);
  expect(await decideFlag(db, { flag: String(flags[0].id), decision: "fixture_flag_choice_01", person: "decider",
    lang: "pt", answer: "text", text: "Copper paper. Silver colour.", at: 400 })).toMatchObject({ status: "decided" });
  return { pages, first };
}

function rendered(value: Awaited<ReturnType<typeof bundle>>): Bundle {
  expect(value).not.toHaveProperty("refused");
  if ("refused" in value) throw new Error("Fixture bundle refused");
  return value;
}

function audit(value: Bundle) {
  const entry = value.files.find(f => f.path.endsWith(".audit.json"))!;
  return JSON.parse(new TextDecoder().decode(entry.bytes));
}

it("The rendered files match the shared fixture", async () => {
  await sourceDocument();
  const result = rendered(await bundle(bindings, document)), fixture = goldenRecord();
  expect(await hash(comparisonSource)).toBe("6ad09a937185871354b7c7b5386fff75b5ff957f0dc73348c9730ef1b9ca9b26");
  expect(audit(result).pages.every((page: { rule: string }) => page.rule === "layout-2")).toBe(true);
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
  await registryClient(await registryEnv(), async (input, init) => {
    const request = new Request(input, init); requests.push(request);
    return Response.json({ token: "invented-installation-token" });
  });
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
  expect(await candidate(db)).toEqual({ document, file, collection });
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

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { archiveProject } from "../src/archive/guard";
import { copyDocuments } from "../src/archive/copies";
import { parseEnglish, parseOriginal } from "../src/archive/text";
import { publish } from "../src/desk/publication";
import { decideFlag } from "../src/desk/translation";
import { runJob } from "../src/desk/jobs";
import { publishTotals, readTotals } from "../src/desk/totals";
import { catalogue, kindLabels } from "../src/archive/catalogue";
import { descriptionColumns, readDescription } from "../src/archive/descriptions";
import projects from "../src/archive/projects.json";
import { crashTestDummy, db, fooFighter, page, rows } from "./desk-fixtures";
import { FakeArchive } from "./archive-github-fake";
import { registryEnv } from "./registry-github-fake";
import { translationFixtures } from "./translation-fixtures";
import { device, signedInPerson, testEnv } from "./helpers/sign-in";

describe("Archive display scans", () => {
  const collection = "br-paper", file = collection + "/slips", document = file + "/d001", page = file + "/p001";
  let environment: ReturnType<typeof testEnv>;
  const fingerprints = { page: "a".repeat(64), small: "b".repeat(64), original: "c".repeat(64) };
  const address = (size = "page", v = fingerprints.page, unit = page) =>
    "/archive/_scan?" + new URLSearchParams({ page: unit, size, v });
  const production = () => device(Object.assign({}, environment, { ENVIRONMENT: "production" }));
  async function refused(response: Response) {
    expect(response.status).toBe(404);
    expect(await response.text()).toBe("");
  }
  beforeEach(async () => {
    environment = testEnv();
    vi.spyOn(globalThis, "fetch").mockImplementation(() => { throw new Error("Unexpected outbound request"); });
    await db.prepare(`INSERT INTO projects (id, kind, state, data, "commit", changed_at)
      VALUES (?, 'collection', 'open', '{}', 'sample', 0)`).bind(collection).run();
    await db.prepare(`INSERT INTO units (id, collection, document, file, holder_page, state, opened_at, changed_at,
      text_use, scan_use, scan_sha256, scan_page_sha256, scan_small_sha256)
      VALUES (?, ?, ?, ?, 1, 'not_started', 0, 0, 'publish', 'shown', ?, ?, ?)`)
      .bind(page, collection, document, file, fingerprints.original, fingerprints.page, fingerprints.small).run();
    // Only display copies exist: reading the original cannot accidentally pass.
    for (const size of ["page", "small"] as const) await environment.SCANS.put("scans/" + page + "." + size, size, {
      httpMetadata: { contentType: "image/webp" }, customMetadata: { sha256: fingerprints[size] },
    });
  });
  afterEach(() => vi.restoreAllMocks());

  it("Archive serves both display sizes with their own digest and private headers", async () => {
    const get = vi.spyOn(environment.SCANS, "get");
    expect(environment.GA4_MEASUREMENT_ID).toBe("");
    expect(environment.CLARITY_PROJECT_ID).toBe("");
    for (const size of ["page", "small"] as const) {
      const response = await production().get(address(size, fingerprints[size]));
      expect(response.status).toBe(200);
      expect(response.headers.get("Content-Type")).toBe("image/webp");
      expect(response.headers.get("ETag")).toBe('"' + fingerprints[size] + '"');
      expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
      expect(response.headers.get("Cache-Control")).toBe("private, no-cache");
      expect(await response.text()).toBe(size);
    }
    expect(get.mock.calls.map(([key]) => key)).toEqual(["scans/" + page + ".page", "scans/" + page + ".small"]);
  });

  it("Archive staging scans require sign-in and signed-in copies cannot be stored", async () => {
    await refused(await device(environment).get(address()));
    const person = await signedInPerson(environment);
    const response = await device(environment, person.cookie).get(address());
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await response.text()).toBe("page");
  });

  it("Archive refuses original digests, missing copies and mismatched stored metadata", async () => {
    await refused(await production().get(address("page", fingerprints.original)));
    await refused(await production().get(address("small", fingerprints.original)));
    await refused(await production().get(address("original", fingerprints.original)));
    await refused(await production().get(address("page", fingerprints.page, "missing")));
    await environment.SCANS.put("scans/" + page + ".page", "replaced", { customMetadata: { sha256: fingerprints.small } });
    await refused(await production().get(address()));
    await db.prepare("UPDATE units SET scan_small_sha256 = NULL WHERE id = ?").bind(page).run();
    await refused(await production().get(address("small", fingerprints.small)));
    await environment.SCANS.delete("scans/" + page + ".small");
    await db.prepare("UPDATE units SET scan_small_sha256 = ? WHERE id = ?").bind(fingerprints.small, page).run();
    await refused(await production().get(address("small", fingerprints.small)));
  });

  it("Archive hides an entire held document and the uncut document", async () => {
    await db.prepare(`INSERT INTO units (id, collection, document, file, holder_page, state, opened_at, changed_at, text_use)
      VALUES (?, ?, ?, ?, 2, 'not_started', 0, 0, 'held')`).bind(file + "/p002", collection, document, file).run();
    await refused(await production().get(address()));
    await db.prepare("UPDATE units SET document = file || '/d000' WHERE id = ?").bind(page).run();
    await refused(await production().get(address()));
  });

  it.each(["holder_link", "none"])("Archive refuses %s scan permission even with stored copies", async scanUse => {
    await db.prepare("UPDATE units SET scan_use = ? WHERE id = ?").bind(scanUse, page).run();
    await refused(await production().get(address()));
  });

  it("Archive project guard admits only open and paused collections", async () => {
    for (const state of ["open", "paused", "draft", "approved"]) {
      await db.prepare("UPDATE projects SET state = ? WHERE id = ?").bind(state, collection).run();
      const allowed = state === "open" || state === "paused";
      expect(Boolean(await archiveProject(db, collection))).toBe(allowed);
      const response = await production().get(address());
      if (allowed) { expect(response.status).toBe(200); await response.text(); }
      else await refused(response);
    }
    for (const kind of ["checking", "contest"]) {
      await db.prepare("UPDATE projects SET state = 'open', kind = ? WHERE id = ?").bind(kind, collection).run();
      expect(await archiveProject(db, collection)).toBeNull();
      await refused(await production().get(address()));
    }
    expect(await archiveProject(db, "missing")).toBeNull();
  });

  it("Archive revalidates rights and object metadata before a conditional response", async () => {
    const headers = { "If-None-Match": '"' + fingerprints.page + '"' };
    const cached = await production().get(address(), headers);
    expect(cached.status).toBe(304);
    expect(await cached.text()).toBe("");
    expect(cached.headers.get("ETag")).toBe(headers["If-None-Match"]);
    expect(cached.headers.get("Cache-Control")).toBe("private, no-cache");
    await refused(await device(environment).get(address(), headers));
    await refused(await production().get(address("page", fingerprints.original), headers));
    await db.prepare("UPDATE projects SET state = 'draft' WHERE id = ?").bind(collection).run();
    await refused(await production().get(address(), headers));
    await db.prepare("UPDATE projects SET state = 'open' WHERE id = ?").bind(collection).run();
    await db.prepare("UPDATE units SET scan_use = 'none' WHERE id = ?").bind(page).run();
    await refused(await production().get(address(), headers));
    await db.prepare("UPDATE units SET scan_use = 'shown', document = file || '/d000' WHERE id = ?").bind(page).run();
    await refused(await production().get(address(), headers));
    await db.prepare("UPDATE units SET document = ? WHERE id = ?").bind(document, page).run();
    await db.prepare("UPDATE units SET text_use = 'held' WHERE id = ?").bind(page).run();
    await refused(await production().get(address(), headers));
    await db.prepare("UPDATE units SET text_use = 'publish' WHERE id = ?").bind(page).run();
    await environment.SCANS.put("scans/" + page + ".page", "replaced", { customMetadata: { sha256: fingerprints.small } });
    await refused(await production().get(address(), headers));
  });
});

describe("migration 0014", () => {
  it("Stores a copy and finds an accented passage without accents", async () => {
    const document = "invented-file/d001";
    await db.prepare(`INSERT INTO copies (document, revision, event, state, claimed_at)
      VALUES (?, 1, 1, 'copying', 20)`).bind(document).run();
    expect(await db.prepare("SELECT * FROM copies WHERE document = ?").bind(document).first()).toEqual({
      document, revision: 1, event: 1, state: "copying", claimed_at: 20, attempts: 1,
      note: null, commit: null, collection: null, country: null, language: null, english: null,
      finished_at: null, excerpt: null, contributors: null, copied_at: null,
      title: null, title_en: null, date: null, issuer: null, tags: null,
    });
    await db.prepare("INSERT INTO passages (text, document, line, lang) VALUES (?, ?, ?, ?)")
      .bind("Operação Prato", document, "p001/l1", "original").run();
    expect((await db.prepare("SELECT text, document, line, lang FROM passages WHERE passages MATCH ?")
      .bind('"operacao"').all()).results).toEqual([
      { text: "Operação Prato", document, line: "p001/l1", lang: "original" },
    ]);
    await page();
    expect(await db.prepare("SELECT scan_page_sha256, scan_small_sha256 FROM units WHERE id = 'p1'").first())
      .toEqual({ scan_page_sha256: null, scan_small_sha256: null });
  });
});

it("The committed catalogue totals match its 56 countries and project mappings resolve", () => {
  expect(catalogue.meta.countries).toBe(56);
  expect(Object.keys(catalogue.countries)).toHaveLength(56);
  for (const tier of ["measured", "stated", "claimed"] as const) {
    expect(catalogue.meta.totals[tier]).toBe(Object.values(catalogue.countries).reduce((sum, country) => sum + country[tier], 0));
  }
  const ids = catalogue.collections.map(c => c.id);
  for (const id of Object.values(projects)) expect(ids).toContain(id);
  expect(kindLabels).toEqual([
    "National archives and presidential libraries", "Universities and museums", "Parliaments and courts",
    "Armed forces and defence ministries", "Space and science agencies", "Regional governments", "Police",
    "Civil aviation", "Intelligence services",
  ]);
});

it("Description columns preserve the five empty places and valid values", () => {
  expect(descriptionColumns).toEqual(["title", "title_en", "date", "issuer", "tags"]);
  const empty = { title: null, title_en: null, date: null, issuer: null, tags: null };
  expect(readDescription(empty)).toEqual(empty);
  const tags = ["date", "place", "organisation", "case", "person"].map(kind => ({ kind, text: "Invented label" }));
  for (const date of ["1977", "1977-10", "1977-10-12"]) {
    const row = { title: "Invented record", title_en: "Invented English title", date, issuer: "Invented office" };
    expect(readDescription({ ...row, tags: JSON.stringify(tags) })).toEqual({ ...row, tags });
  }
});

it("Malformed description dates and tag JSON read as null", () => {
  const empty = { title: null, title_en: null, date: null, issuer: null, tags: null };
  for (const date of ["77", "1977-1", "1977-10-1", "1977-10-12x", "x1977", ""]) {
    expect(readDescription({ ...empty, date }).date).toBeNull();
  }
  for (const tags of ["{", "null", "{}", '[{"kind":"unknown","text":"Invented"}]',
    '[{"kind":"place","text":3}]', "[null]", '[{"kind":"place"}]']) {
    expect(readDescription({ ...empty, tags }).tags).toBeNull();
  }
});

it("Parses original page markers and preserves numbered blank lines", () => {
  expect(parseOriginal("=== p001 ===\nCopper  <!-- l1 -->\n\n=== p009 ===  <!-- l3 -->\n\n=== p002 ===\n\n"))
    .toEqual([
      { page: "p001", lines: [{ n: 1, text: "Copper" }, { n: 2, text: "" },
        { n: 3, text: "=== p009 ===" }, { n: 4, text: "" }] },
      { page: "p002", lines: [{ n: 1, text: "" }] },
    ]);
});

it("Parses English ranges and multiline blocks without swallowing empty pages", () => {
  expect(parseEnglish("=== p001 ===\n<!-- l1-l3 -->\nCopper\npaper\n\n<!-- l5 -->\nSilver.\n\n=== p002 ===\n"))
    .toEqual([
      { page: "p001", blocks: [{ first: 1, last: 3, text: "Copper\npaper" }, { first: 5, last: 5, text: "Silver." }] },
      { page: "p002", blocks: [] },
    ]);
});

describe("checked publication copies", () => {
  let environment: Awaited<ReturnType<typeof registryEnv>>, archive: FakeArchive;
  const collection = "br-paper", file = collection + "/slips", document = file + "/d001";
  const key = (id = document) => "published/" + id + "/r1.json";
  const original = "Copper\n\nSilver\nOchre\nPearl";
  const copy = (id = document) => db.prepare("SELECT * FROM copies WHERE document = ?").bind(id).first();
  const indexed = (id = document) => rows("SELECT text, line, lang FROM passages WHERE document = ? ORDER BY rowid", id);
  const tick = (at = 600, binding = environment, fetchFn = archive.fetch) =>
    runJob(binding.DB, "copies", at, () => copyDocuments(binding, at, fetchFn));

  beforeEach(async () => {
    environment = await registryEnv(); archive = new FakeArchive();
    for (const [id, handle] of [["reader-a-owner", "reed_reader"], ["reader-b-owner", "moss_reader"], ["decider", "linen_decider"]]) {
      await crashTestDummy(id);
      await db.prepare("UPDATE people SET handle = ? WHERE id = ?").bind(handle, id).run();
    }
    await fooFighter("reader-a", "reader-a-owner", "gpt", "invented-reader-a");
    await fooFighter("reader-b", "reader-b-owner", "claude", "invented-reader-b");
  });

  async function evidence(id: string) {
    const lease = "cut-" + id;
    await db.prepare(`INSERT OR IGNORE INTO registry_files (path, blob, "commit") VALUES (?, ?, ?)`)
      .bind("projects/" + file + ".yaml", "b".repeat(40), "c".repeat(40)).run();
    await db.prepare(`INSERT INTO leases (id, agent, collection, document, taken_at, expires_at, ended_at, kind)
      VALUES (?, 'reader-a', ?, ?, 1, 1201, 20, 'cutting')`).bind(lease, collection, file).run();
    const units = await rows("SELECT document, min(holder_page) AS first, max(holder_page) AS last FROM units WHERE file = ? GROUP BY document", file);
    await db.prepare(`INSERT INTO events (at, kind, action, idem_key, collection, item, n, detail)
      VALUES (20, 'work', 'cutting', ?, ?, ?, ?, ?)`).bind("cut:" + lease, collection, file, units.length,
      JSON.stringify({ documents: Object.fromEntries(units.map(u => [u.document, [u.first, u.last]])), retired: [] })).run();
  }

  async function source(texts = [original], number = 1) {
    const fixture = translationFixtures(() => environment);
    const source = number === 1 ? await fixture.project(collection, "en") : { collection, file };
    const doc = await fixture.document(source, number, texts.length);
    for (const [i, text] of texts.entries()) await fixture.addPage(doc.pages[i], [text, text], 0, 100 + i);
    await evidence(doc.document);
    return doc.document;
  }

  async function publishDocument(id = document, at = 500) {
    async function publication(time: number) {
      await db.prepare(`INSERT INTO job_runs (job, last_attempt, last_success) VALUES ('registry', ?, ?)
        ON CONFLICT(job) DO UPDATE SET last_attempt = excluded.last_attempt, last_success = excluded.last_success`)
        .bind(time, time).run();
      await runJob(db, "publication", time, () => publish(environment, time, archive.fetch, 0));
    }
    await publication(at);
    const pr = await db.prepare("SELECT pr FROM publications WHERE document = ?").bind(id).first<number>("pr");
    expect(pr).not.toBeNull();
    await archive.merge(pr!); await publication(at + 1);
    const event = await db.prepare("SELECT id, ref, at, detail FROM events WHERE idem_key = ?")
      .bind("publication:" + id + ":1").first<{ id: number; ref: string; at: number; detail: string }>();
    expect(event).not.toBeNull();
    archive.requests.length = 0; archive.tokenRequests.length = 0;
    return { ...event!, files: archive.contents(pr!) };
  }

  function batchFailure(times: number) {
    return new Proxy(db, { get(target, property) {
      if (property === "batch") return (statements: D1PreparedStatement[]) => {
        if (times-- > 0) return target.batch([...statements, target.prepare("SELECT * FROM missing_copy_fixture")]);
        return target.batch(statements);
      };
      const value = Reflect.get(target, property);
      return typeof value === "function" ? value.bind(target) : value;
    } });
  }

  it("Copies every checked file and publishes metadata and searchable lines together", async () => {
    await source(); const event = await publishDocument();
    expect(await copyDocuments(environment, 600, archive.fetch)).toBe(1);
    const object = await environment.SCANS.get(key());
    expect(await object!.json()).toEqual({ document, revision: 1, commit: event.ref,
      files: Object.fromEntries(Object.entries(event.files).filter(([path]) => path.includes("/"))
        .map(([path, text]) => [path.split("/").pop(), text])) });
    expect(await copy()).toEqual({ document, revision: 1, event: event.id, state: "ready", claimed_at: 600, attempts: 1,
      note: null, commit: event.ref, collection, country: "br", language: "en", english: 0, finished_at: 501,
      excerpt: JSON.stringify({ page: "p011", lines: [{ n: 1, text: "Copper" }, { n: 3, text: "Silver" },
        { n: 4, text: "Ochre" }, { n: 5, text: "Pearl" }], english: [] }), contributors: 2, copied_at: 600,
      title: null, title_en: null, date: null, issuer: null, tags: null });
    expect(await indexed()).toHaveLength(4);
    expect(await rows("SELECT line, lang FROM passages WHERE passages MATCH 'copper'"))
      .toEqual([{ line: "p011-l1", lang: "original" }]);
    expect(archive.tokenRequests).toEqual([{ repositories: ["archive-staging"], permissions: { contents: "read", pull_requests: "read" } }]);
    expect(archive.archiveCalls.every(r => r.method === "GET" && r.url.pathname.includes("/git/blobs/"))).toBe(true);
  });

  it("Decodes base64 split across GitHub response lines before hashing", async () => {
    await source(["Cópper 銅"]); await publishDocument();
    const split: typeof fetch = async (input, init) => {
      const response = await archive.fetch(input, init);
      if (!new Request(input, init).url.includes("/git/blobs/")) return response;
      const data = await response.json<{ content: string; encoding: string }>();
      return Response.json({ ...data, content: data.content.match(/.{1,12}/g)!.join("\n") + "\n" });
    };
    await tick(600, environment, split);
    expect(await indexed()).toEqual([{ text: "Cópper 銅", line: "p011-l1", lang: "original" }]);
  });

  it.each(["wrong digest", "missing path", "extra path"])("Rejects %s and records only copy digest", async mode => {
    await source(); await publishDocument();
    const sibling = await source(["Later slip"], 2); await publishDocument(sibling, 502);
    const row = await db.prepare("SELECT files FROM publications WHERE document = ?").bind(document).first<string>("files");
    const files = JSON.parse(row!) as Record<string, { blob: string; sha256: string }>;
    const path = Object.keys(files)[0];
    if (mode === "wrong digest") archive.blobs.set(files[path].blob, "Private changed document text");
    if (mode === "missing path") delete files[path];
    if (mode === "extra path") files[path + ".extra"] = files[path];
    await db.prepare("UPDATE publications SET files = ? WHERE document = ?").bind(JSON.stringify(files), document).run();
    await expect(tick()).rejects.toThrow(/^copy digest$/);
    expect(await copy()).toMatchObject({ state: "failed", note: "copy digest" });
    expect(await environment.SCANS.get(key())).toBeNull(); expect(await indexed()).toEqual([]);
    expect(await copy(sibling)).toMatchObject({ state: "ready" });
    expect(await db.prepare("SELECT note FROM job_runs WHERE job = 'copies'").first("note")).toBe("copy digest");
  });

  it("Overlapping runs claim three documents once and index each line once", async () => {
    const ids = [];
    for (let n = 1; n <= 3; n++) { const id = await source(["Copper"], n); ids.push(id); await publishDocument(id, 500 + n * 2); }
    const result = await Promise.all([copyDocuments(environment, 600, archive.fetch), copyDocuments(environment, 600, archive.fetch)]);
    expect(result[0] + result[1]).toBe(3);
    expect(await rows("SELECT document, state, attempts FROM copies ORDER BY document"))
      .toEqual(ids.map(document => ({ document, state: "ready", attempts: 1 })));
    expect(await rows("SELECT document, count(*) AS n FROM passages GROUP BY document ORDER BY document"))
      .toEqual(ids.map(document => ({ document, n: 1 })));
  });

  it("Retakes only claims older than 600 seconds", async () => {
    await source(); const event = await publishDocument();
    await db.prepare("INSERT INTO copies (document, revision, event, state, claimed_at) VALUES (?, 1, ?, 'copying', 600)")
      .bind(document, event.id).run();
    expect(await copyDocuments(environment, 1200, archive.fetch)).toBe(0);
    expect(archive.requests).toEqual([]);
    expect(await copyDocuments(environment, 1201, archive.fetch)).toBe(1);
    expect(await copy()).toMatchObject({ state: "ready", attempts: 2, claimed_at: 1201 });
  });

  it("Keeps an interrupted object invisible then retries the same bytes", async () => {
    await source(); await publishDocument();
    await expect(tick(600, { ...environment, DB: batchFailure(1) })).rejects.toThrow(/^copy write$/);
    const bytes = await (await environment.SCANS.get(key()))!.text();
    expect(await copy()).toMatchObject({ state: "copying", attempts: 1 }); expect(await indexed()).toEqual([]);
    await tick(1201);
    expect(await (await environment.SCANS.get(key()))!.text()).toBe(bytes);
    expect(await copy()).toMatchObject({ state: "ready", attempts: 2 }); expect(await indexed()).toHaveLength(4);
  });

  it("Stops a third failed visibility batch with copy write", async () => {
    await source(); await publishDocument();
    const failing = { ...environment, DB: batchFailure(3) };
    for (const at of [600, 1201, 1802]) await expect(tick(at, failing)).rejects.toThrow(/^copy write$/);
    expect(await copy()).toMatchObject({ state: "failed", note: "copy write", attempts: 3 });
    expect(await indexed()).toEqual([]);
    expect(await db.prepare("SELECT note FROM job_runs WHERE job = 'copies'").first("note")).toBe("copy write");
    archive.requests.length = 0; expect(await copyDocuments(environment, 2403, archive.fetch)).toBe(0);
    expect(archive.requests).toEqual([]);
  });

  it("Chunks passage JSON by UTF-8 bytes and keeps all 3000 lines in order", async () => {
    await source([Array.from({ length: 3000 }, (_, n) => "銅".repeat(16) + " " + n).join("\n")]); await publishDocument();
    const sizes: number[] = [];
    const watched = new Proxy(db, { get(target, property) {
      if (property === "prepare") return (sql: string) => {
        const statement = target.prepare(sql);
        if (!sql.includes("json_each")) return statement;
        return new Proxy(statement, { get(target, property) {
          if (property === "bind") return (...values: unknown[]) => {
            sizes.push(...values.filter((v): v is string => typeof v === "string" && v.startsWith("["))
              .map(v => new TextEncoder().encode(v).length));
            return target.bind(...values);
          };
          const value = Reflect.get(target, property); return typeof value === "function" ? value.bind(target) : value;
        } });
      };
      const value = Reflect.get(target, property); return typeof value === "function" ? value.bind(target) : value;
    } });
    await tick(600, { ...environment, DB: watched });
    expect(sizes.length).toBeGreaterThan(1); expect(sizes.every(size => size <= 80_000)).toBe(true);
    const passages = await indexed(); expect(passages).toHaveLength(3000);
    expect(passages[2999]).toEqual({ text: "銅".repeat(16) + " 2999", line: "p011-l3000", lang: "original" });
  });

  it("Copies an older historical file.yaml after a sibling changes the archive head", async () => {
    await source(); const older = await publishDocument();
    const sibling = await source(["Later slip"], 2); const later = await publishDocument(sibling, 502);
    const yaml = Object.keys(older.files).find(path => path.endsWith("/file.yaml"))!;
    expect(later.files[yaml]).not.toBe(older.files[yaml]);
    expect(await copyDocuments(environment, 600, archive.fetch)).toBe(2);
    const object = await (await environment.SCANS.get(key()))!.json<{ files: Record<string, string> }>();
    expect(object.files["file.yaml"]).toBe(older.files[yaml]);
  });

  it("Idle copying obtains no token and makes no GitHub request", async () => {
    expect(await copyDocuments(environment, 600, archive.fetch)).toBe(0); expect(archive.requests).toEqual([]);
    await source(); await publishDocument(); await tick(); archive.requests.length = 0;
    expect(await copyDocuments(environment, 601, archive.fetch)).toBe(0); expect(archive.requests).toEqual([]);
  });

  it("Recovers a deleted copy and an expired ready copy without duplicating passages", async () => {
    await source(); await publishDocument(); const sibling = await source(["Later slip"], 2); await publishDocument(sibling, 502);
    await tick(); await db.prepare("DELETE FROM copies WHERE document = ?").bind(sibling).run();
    expect(await copyDocuments(environment, 1201, archive.fetch)).toBe(1);
    expect(await indexed(sibling)).toHaveLength(1);
    expect(await copy(sibling)).toMatchObject({ state: "ready" });
    await db.prepare(`UPDATE copies SET state = 'copying', claimed_at = 0, title = 'Invented slip', title_en = 'Invented subtitle',
      date = '1977', issuer = 'Invented office', tags = '[]' WHERE document = ?`).bind(document).run();
    expect(await copyDocuments(environment, 1202, archive.fetch)).toBe(1); expect(await indexed()).toHaveLength(4);
    expect(await copy()).toMatchObject({ title: "Invented slip", title_en: "Invented subtitle", date: "1977", issuer: "Invented office", tags: "[]" });
  });

  it("Indexes English blocks and omits an anonymous contributor count", async () => {
    const fixture = translationFixtures(() => environment);
    const round = await fixture.flaggedRound({ collection, text: "Papel cobre\nCor prata" });
    await decideFlag(db, { flag: round.flags[0], decision: "fixture_english_choice", person: "decider", lang: "pt",
      answer: "text", text: "Copper paper. Silver colour.", at: 400 });
    await db.prepare("UPDATE people SET handle = id WHERE handle IS NULL").run();
    await db.prepare("UPDATE people SET deleted_at = 450 WHERE id = 'decider'").run();
    await evidence(document); await publishDocument(); await tick();
    expect(await copy()).toMatchObject({ english: 1, contributors: null });
    expect(await indexed()).toEqual([
      { text: "Papel cobre", line: "p011-l1", lang: "original" }, { text: "Cor prata", line: "p011-l2", lang: "original" },
      { text: "Copper paper. Silver colour.", line: "p011-l1-l2", lang: "en" },
    ]);
    expect(JSON.parse((await copy())!.excerpt as string)).toEqual({ page: "p011", lines: [{ n: 1, text: "Papel cobre" },
      { n: 2, text: "Cor prata" }], english: ["Copper paper. Silver colour."] });
  });

  it("Indexes separate English blocks around a blank and counts distinct audit handles", async () => {
    const fixture = translationFixtures(() => environment);
    await fixture.flaggedRound({ collection, text: "Papel cobre\n\nCor prata",
      owners: ["reader-a-owner", "reader-b-owner", "arbiter-owner"] });
    const flags = await rows("SELECT id FROM flags WHERE collection = ? ORDER BY passage", collection);
    for (const [n, flag] of flags.entries()) await decideFlag(db, { flag: String(flag.id), decision: "fixture_block_choice_" + n,
      person: "decider", lang: "pt", answer: "text", text: ["Copper paper.", "Silver colour."][n], at: 400 });
    await db.prepare("UPDATE people SET handle = id WHERE handle IS NULL").run();
    await evidence(document); await publishDocument(); await tick();
    expect(await copy()).toMatchObject({ language: "pt", english: 1, contributors: 4 });
    expect(await indexed()).toEqual([
      { text: "Papel cobre", line: "p011-l1", lang: "original" }, { text: "Cor prata", line: "p011-l3", lang: "original" },
      { text: "Copper paper.", line: "p011-l1", lang: "en" }, { text: "Silver colour.", line: "p011-l3", lang: "en" },
    ]);
    expect(JSON.parse((await copy())!.excerpt as string).english).toEqual(["Copper paper.", "Silver colour."]);
  });

  it("Chooses the first page with four nonblank lines for the excerpt", async () => {
    await source(["Early slip", original, "Later\nfour\nline\nslip"]); await publishDocument(); await tick();
    expect(JSON.parse((await copy())!.excerpt as string).page).toBe("p012");
  });

  it.each(["github", "store"])("Keeps a %s failure retryable and still copies the next document", async mode => {
    await source(); await publishDocument(); const sibling = await source(["Later slip"], 2); await publishDocument(sibling, 502);
    let failStore = true;
    const scans = new Proxy(environment.SCANS, { get(target, property) {
      if (property === "put") return (...args: Parameters<R2Bucket["put"]>) => {
        if (failStore) { failStore = false; throw new Error("Private object error"); }
        return target.put(...args);
      };
      const value = Reflect.get(target, property); return typeof value === "function" ? value.bind(target) : value;
    } });
    const files = JSON.parse((await db.prepare("SELECT files FROM publications WHERE document = ?").bind(document).first<string>("files"))!);
    if (mode === "github") archive.status("GET", "git/blobs/" + Object.values(files as Record<string, { blob: string }>)[0].blob, 502);
    await expect(tick(600, mode === "store" ? { ...environment, SCANS: scans } : environment))
      .rejects.toThrow(mode === "github" ? /^Archive GitHub HTTP 502$/ : /^copy store$/);
    expect(await copy()).toMatchObject({ state: "copying" }); expect(await copy(sibling)).toMatchObject({ state: "ready" });
    await tick(1201); expect(await copy()).toMatchObject({ state: "ready" });
  });

  it("Claims before a refused token and records the fixed token error", async () => {
    await source(); await publishDocument();
    const refused: typeof fetch = async () => Response.json({ token: null, private: "Private token response" });
    await expect(tick(600, environment, refused)).rejects.toThrow(/^Missing installation token$/);
    expect(await copy()).toMatchObject({ state: "copying", attempts: 1 });
    expect(await db.prepare("SELECT note FROM job_runs WHERE job = 'copies'").first("note")).toBe("Missing installation token");
  });

  it("Excludes a published document with any later held page from documents_finished", async () => {
    await source([original, "Second slip"]); await publishDocument(); await publishTotals(db, 600);
    expect((await readTotals(db, ["documents_finished"])).values.documents_finished).toBe(1);
    await db.prepare("UPDATE units SET text_use = 'held' WHERE document = ? AND holder_page = 11").bind(document).run();
    await publishTotals(db, 601);
    expect((await readTotals(db, ["documents_finished"])).values.documents_finished).toBe(0);
  });
});

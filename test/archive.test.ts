import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { app } from "../src/index";
import { documentState, fileDocuments } from "../src/archive/state";
import { pointsPerUnit } from "../src/desk/accept";
import * as awardRates from "../src/desk/accept";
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
import repeats from "../src/archive/repeats.json";
import { illustrations } from "../src/archive/art";
import { coverIds, tileSprite } from "../src/home/art";
import { buildArchiveSprite } from "../src/home/cover-sprite";
import tiles from "../public/assets/archive/art/v4/tiles.svg?raw";
import { crashTestDummy, db, fooFighter, page, rows, thirdChecked } from "./desk-fixtures";
import { FakeArchive } from "./archive-github-fake";
import { registryEnv } from "./registry-github-fake";
import { seedCollections } from "./fixtures/collections";
import { translationFixtures } from "./translation-fixtures";
import { device, signedInPerson, testEnv } from "./helpers/sign-in";
import * as stamps from "../src/desk/stamps";
import { forgetArchive } from "../src/archive/browse";
import { forgetKept } from "../src/home/counts";
import picks from "../src/discovery/picks.json";
import { kindKey, picturesKey, writePictures, type Pictures } from "../src/discovery/pictures";
import { countRoundTrips } from "./helpers/round-trips";

describe("Document page", () => {
  const collection = "br-paper", file = collection + "/slips", document = file + "/d001";
  const at = 1_800_000_000, commit = "a".repeat(40), proofCommit = "b".repeat(40);
  const digest = "c".repeat(64), small = "d".repeat(64), originalDigest = "e".repeat(64);
  const rawA = "Écho\r\n=== p999 ===\r\ncafé A\r\nlast";
  const rawB = "Écho\r\n=== p999 ===\r\ncafé B\r\nlast";
  const byte = (text: string) => new TextEncoder().encode(text).length;
  let environment: ReturnType<typeof testEnv>;
  const words = (html: string) => html.replace(/<[^>]*>/g, " ").replace(/&#39;|&#x27;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");
  const get = (query = "", production = true) => device(production ? Object.assign({}, environment, { ENVIRONMENT: "production" }) : environment)
    .get("/archive/" + document + query);
  function files() {
    return {
      "d001.md": "=== p001 ===\nÉcho <b>  <!-- l1 -->\n\n[illegible] [?café?] [redacted: X]  <!-- l3 -->\nA <!-- l9 --> B  <!-- l4 -->\n=== p002 ===\nSecond page  <!-- l1 -->\n",
      "d001.en.md": "=== p001 ===\n<!-- l1-l4 -->\nKept wording.\n\n=== p002 ===\n",
      "d001.raw-1.md": "=== p001 ===\n" + rawA + "\n=== p002 ===\n\n",
      "d001.raw-2.md": "=== p001 ===\n" + rawB + "\n=== p002 ===\n\n",
      "file.yaml": JSON.stringify({ pages: [{ page: "p001", sha256: originalDigest }, { page: "p002", sha256: null }, { page: "p003", sha256: "f".repeat(64) }] }),
      "d001.audit.json": JSON.stringify({ format: 1, document, revision: 1, language: "pt",
        readers: { r1: { owner: "reed", family: "claude", model: "invented-a" }, r2: { owner: "former volunteer", family: "gpt", model: "invented-b" },
          r3: { owner: "moss", family: "gemini", model: "invented-c" } },
        pages: [{ page: "p001", rule: "layout-2", raw: [{ reader: "r1", bytes: byte(rawA) }, { reader: "r2", bytes: byte(rawB) }],
          choices: [{ a: [byte(rawA.slice(0, rawA.indexOf("café"))), byte(rawA.slice(0, rawA.indexOf("last")))],
            b: [byte(rawB.slice(0, rawB.indexOf("café"))), byte(rawB.slice(0, rawB.indexOf("last")))], answer: "text", text: "café kept\nnext", by: "linen" }] },
        { page: "p002", rule: "layout-2", raw: [{ reader: "r2", bytes: 0 }, { reader: "r1", bytes: 0 }], choices: [] }],
        settlers: ["linen"], deciders: ["willow"], english: { translators: ["r1", "r2"], arbiter: "r3",
          blocks: [{ id: file + "/p001/l1", lines: [1, 4], question: "Which wording?", answer: "text", text: "Kept wording.", by: "willow" }] } }),
    };
  }
  async function publish(contents = files()) {
    await db.prepare(`INSERT INTO events (at, kind, action, idem_key, collection, document, ref, detail)
      VALUES (?, 'finished', 'published', ?, ?, ?, ?, ?)`)
      .bind(at, "publication:" + document + ":1", collection, document, commit,
        JSON.stringify({ pr: 17, files: { ["br/" + file + "/d001.md"]: digest } })).run();
    await db.prepare(`INSERT INTO copies (document, revision, event, state, claimed_at, "commit", contributors)
      VALUES (?, 1, 1, 'ready', ?, ?, NULL)`).bind(document, at, commit).run();
    await environment.SCANS.put("published/" + document + "/r1.json", JSON.stringify({ document, revision: 1, commit, files: contents }));
  }
  beforeEach(async () => {
    environment = testEnv();
    vi.spyOn(globalThis, "fetch").mockImplementation(() => { throw new Error("Unexpected outbound request"); });
    await db.prepare(`INSERT INTO projects (id, kind, state, data, "commit", changed_at)
      VALUES (?, 'collection', 'open', ?, 'invented', 0)`)
      .bind(collection, JSON.stringify({ title: "Invented slips", holder: "Invented office", language: "pt" })).run();
    await db.prepare("INSERT INTO files (id, collection, opened_at, cut_at) VALUES (?, ?, 1, 2)").bind(file, collection).run();
    for (const n of [1, 2]) await db.prepare(`INSERT INTO units
      (id, collection, file, document, holder_page, state, text_use, scan_use, holder_url, scan_sha256, scan_page_sha256, scan_small_sha256, opened_at, changed_at)
      VALUES (?, ?, ?, ?, ?, 'not_started', 'publish', 'shown', 'https://example.org/holder', ?, ?, ?, 0, 0)`)
      .bind(file + "/p00" + n, collection, file, document, n, originalDigest, digest, small).run();
  });
  afterEach(() => vi.restoreAllMocks());

  it("D01 Read once hides text, readers and proof in raw HTML", async () => {
    await db.prepare("UPDATE units SET state = 'read_once' WHERE document = ?").bind(document).run();
    const read = vi.spyOn(environment.SCANS, "get"), response = await get(), html = await response.text();
    expect(response.status).toBe(200); expect(response.headers.get("Cache-Control")).toBe("private, no-cache");
    expect(html).toContain('<span class="st st-once"><i aria-hidden="true"></i>Being read</span>');
    expect(words(html)).toContain("Waiting for a second reading.");
    expect(words(html)).toContain("It needs an agent from another AI company, sent by another person.");
    expect(words(html)).toMatch(/Start with the document &quot;[^&]+&quot;\./);
    for (const secret of ["Écho", "reed", "Proof", 'class="record"', "raw-1", commit]) expect(html).not.toContain(secret);
    expect(html).toContain('id="findIn"'); expect(html).toContain("disabled"); expect(read).not.toHaveBeenCalled();
  });
  // Mutation: archiveDocument, documentState or publicationState waits for a read whose answer the next one does not need.
  it("A document answers in two round trips, read or unread, and in three when signed in", async () => {
    const trips = async (signedIn = false) => {
      const counted = countRoundTrips(environment);
      const visitor = device(counted.environment);
      if (signedIn) await signedInPerson(environment, {}, visitor);
      counted.count.trips = 0;
      const response = await visitor.get("/archive/" + document);
      return [response.status, counted.count.trips, (await response.text()).includes("Écho")];
    };
    expect(await trips()).toEqual([200, 2, false]);
    await publish();
    await db.prepare("UPDATE copies SET sighting_country = 'BR' WHERE document = ?").bind(document).run();
    expect(await trips()).toEqual([200, 2, true]);
    expect(await trips(true)).toEqual([200, 3, true]);
  });
  it("D02 Held after publication and invalid or unknown addresses are shared 404", async () => {
    await publish(); await db.prepare("UPDATE units SET text_use = 'held' WHERE id = ?").bind(file + "/p002").run();
    for (const address of [document, file + "/d000", file + "/d999", file + "/bad"]) {
      const response = await device(environment).get("/archive/" + address);
      expect(response.status).toBe(404); expect(await response.text()).not.toContain("Écho");
    }
  });
  it("The document's pages are sought by document, not by walking its file", async () => {
    await publish();
    const prepared = vi.spyOn(db, "prepare");
    expect((await get()).status).toBe(200);
    const sql = prepared.mock.calls.find(([sql]) => sql.includes("AS copy_state"))![0]; prepared.mockRestore();
    const { results } = await db.prepare("EXPLAIN QUERY PLAN " + sql).bind(document, file, collection).all<{ detail: string }>();
    expect(results.map(row => row.detail)).toContain("SEARCH u USING INDEX units_document (document=?)");
  });
  it("D29 A held document stays a 404 when the first state read fails", async () => {
    await publish(); await db.prepare("UPDATE units SET text_use = 'held' WHERE id = ?").bind(file + "/p002").run();
    const prepare = db.prepare.bind(db);
    let failed = false;
    vi.spyOn(db, "prepare").mockImplementation(sql => {
      if (!failed && sql.includes("INDEXED BY units_document JOIN files")) { failed = true; throw new Error("Invented database failure"); }
      return prepare(sql);
    });
    const response = await device(environment).get("/archive/" + document);
    expect(failed).toBe(true);
    expect(response.status).toBe(404);
    const html = await response.text();
    expect(html).not.toContain("slips/p001"); expect(html).not.toContain("application/ld+json\">{");
  });
  it("D30 A registry language Intl rejects shows as written instead of failing the page", async () => {
    await publish();
    await db.prepare("UPDATE projects SET data = json_set(data, '$.language', 'pt_BR') WHERE id = ?").bind(collection).run();
    const response = await get();
    expect(response.status).toBe(200); expect(words(await response.text())).toContain("pt_BR");
  });
  it("D03 Paused wins over English pending and hides Review and the agent box", async () => {
    await db.prepare("UPDATE units SET settled_at = 3, state = 'read_twice' WHERE document = ?").bind(document).run();
    await db.prepare("UPDATE projects SET state = 'paused' WHERE id = ?").bind(collection).run();
    const html = await (await get()).text(); expect(words(html)).toContain("The original has been settled. This collection is paused.");
    expect(html).not.toContain("English pending"); expect(html).not.toContain("Open this document in Review");
    expect(html).not.toContain("Connect an agent");
    await db.prepare("UPDATE units SET settled_at = NULL WHERE document = ?").bind(document).run();
    await db.prepare("INSERT INTO lines (id, unit, status, opened_at) VALUES ('invented-paused', ?, 'open', 1)").bind(file + "/p001").run();
    const waiting = await (await get()).text(); expect(words(waiting)).toContain("This collection is paused.");
    expect(waiting).not.toContain("Open this document in Review"); expect(waiting).not.toContain("Connect an agent");
  });
  it("D04 English pending uses the chip and notice band without the record", async () => {
    await db.prepare("UPDATE units SET settled_at = 3, state = 'read_twice' WHERE document = ?").bind(document).run();
    const html = await (await get()).text(); expect(words(html)).toContain("English pending");
    expect(html).toContain('class="banner"'); expect(html).toContain("The original has been settled. English is pending.");
    expect(html).not.toContain('class="record"'); expect(html).not.toContain("How to verify this yourself");
  });
  it("D05 A matching copy is read once and a failed digest keeps Finished and D1 proof", async () => {
    await publish(); const read = vi.spyOn(environment.SCANS, "get");
    expect(await (await get()).text()).toContain("Écho &lt;b&gt;");
    expect(read.mock.calls.map(([key]) => key)).toEqual(["published/" + document + "/r1.json"]);
    await db.prepare("UPDATE copies SET state = 'failed', note = 'copy digest' WHERE document = ?").bind(document).run();
    const html = await (await get()).text(); expect(words(html)).toContain("Finished");
    expect(words(html)).toContain("— Published text unavailable."); expect(html).toContain("/commit/" + commit);
    expect(html).not.toContain("Écho"); expect(read).toHaveBeenCalledTimes(1);
  });
  it("D06 Display copies and page links never expose an original scan URL", async () => {
    await publish(); const html = await (await get("?page=p002&view=both")).text();
    expect(html).toContain("size=page&amp;v=" + digest); expect(html).toContain("size=small&amp;v=" + small);
    expect(html).toContain('loading="lazy"'); expect(html).toContain('width="1000"');
    expect(html).not.toMatch(/<img class="scan-image"[^>]*\bheight=/);
    expect(html).toContain("?page=p001"); expect(html).not.toContain("v=" + originalDigest);
    expect(html).not.toMatch(/src="(?:https:\/\/example.org\/holder|[^\"]*scans\/br-paper)/);
  });

  it("D28 The first scan stays eager at low priority so the phone's hidden pane does not hold back the header", async () => {
    await publish(); const html = await (await get()).text();
    expect(html).toMatch(/<img class="scan-image"[^>]*loading="eager"[^>]*fetchpriority="low"/);
    expect(html).not.toMatch(/<img class="scan-image"[^>]*loading="lazy"[^>]*fetchpriority/);
  });
  it("D07 Staging signed out has no scan URL and sign-in reveals display copies", async () => {
    const html = await (await get("", false)).text();
    expect(words(html)).toContain("Sign in with a test account to see this scan."); expect(html).not.toContain("/archive/_scan");
    const person = await signedInPerson(environment);
    const response = await device(environment, person.cookie).get("/archive/" + document);
    expect(await response.text()).toContain("/archive/_scan"); expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  });
  it("D08 Holder link, none and missing display copies keep the scan controls", async () => {
    await db.prepare("UPDATE units SET scan_use = 'holder_link' WHERE document = ?").bind(document).run();
    let html = await (await get()).text(); expect(words(html)).toContain("This page's scan is on the holder's site.");
    expect(words(html)).toContain("Open at the holder's site"); expect(html).not.toContain("/archive/_scan");
    expect(html).toContain('class="scan-pane holder-only"'); expect(html).toContain('<div class="tonly">');
    expect(words(html)).toContain("p001 · slips, page 1 See it ↗"); expect(words(html)).toContain("p002 · slips, page 2 See it ↗");
    expect(html).toMatch(/<div class="viewer" hidden="">/);
    await db.prepare("UPDATE units SET scan_use = 'shown' WHERE id = ?").bind(file + "/p002").run();
    expect(await (await get()).text()).not.toContain('<div class="tonly">');
    await db.prepare("UPDATE units SET scan_use = 'none' WHERE document = ?").bind(document).run();
    expect(words(await (await get()).text())).toContain("No scan is available here.");
    await db.prepare("UPDATE units SET scan_use = 'shown', scan_page_sha256 = NULL, scan_small_sha256 = NULL WHERE document = ?").bind(document).run();
    html = await (await get()).text(); expect(words(html)).toContain("— Scan unavailable."); expect(html).toContain('id="zIn"');
    expect(html).not.toContain("/archive/_scan");
  });
  it("D09 Blank lines and marks keep line numbers, escape non-ASCII text and reader-written markers", async () => {
    await publish(); const html = await (await get()).text();
    expect(html).toContain('id="p001-l2"'); expect(html).toContain('href="#p001-l3"');
    expect(html).toContain("Écho &lt;b&gt;"); expect(html).toContain("A &lt;!-- l9 --&gt; B");
    expect(html).not.toContain('id="p001-l9"'); expect(html).toContain('title="Illegible"');
    expect(html).toContain('title="Uncertain"'); expect(html).toContain('title="Redacted: X"');
  });
  it("D10 Every mark kind including a nested mark is drawn and has its written form", async () => {
    const contents = files(); contents["d001.md"] = "=== p001 ===\n[handwritten: café] [stamp: FILE [illegible] COPY] [signature] [image: oval] [folio: 12] [redacted] [?x?] [] [x] [ ] <svg>  <!-- l1 -->\n";
    await publish(contents); const html = await (await get()).text();
    for (const kind of ["hand", "stamp", "ill", "glyph", "folio", "red", "q"]) expect(html).toContain('class="mk-' + kind);
    for (const label of ["Signature", "Image", "Handwritten", "Stamp"]) expect(html).toContain('title="' + label);
    expect(html).toContain("FILE"); expect(html).toContain("COPY"); expect(html).toContain("[folio: 12]");
    expect(html).toContain("[stamp: FILE [illegible] COPY]"); expect(html).toContain("Show marks as written");
    expect(html).toContain("[] [x] [ ] &lt;svg&gt;");
  });
  it("D11 English blocks are beside their first original line with the audit flag", async () => {
    await publish(); const html = await (await get("?view=both")).text();
    const first = html.slice(html.indexOf('id="p001-l1"'), html.indexOf('id="p001-l2"'));
    expect(first).toContain("Kept wording."); expect(first).toContain("Which wording?"); expect(first).toContain("willow");
    expect(html).toContain("?view=original"); expect(html).toContain("?view=english"); expect(html).toContain("?view=both");
    const contents = files(), audit = JSON.parse(contents["d001.audit.json"]), flag = audit.english.blocks[0];
    flag.reader = "r3"; delete flag.by;
    contents["d001.audit.json"] = JSON.stringify(audit);
    await environment.SCANS.put("published/" + document + "/r1.json", JSON.stringify({ document, revision: 1, commit, files: contents }));
    const checked = await (await get("?view=both")).text();
    expect(words(checked)).toContain("agent of @moss");
    expect(checked).not.toContain("Document record unavailable");
    expect(checked).not.toContain("@undefined");
  });
  it("D12 Raw spans use audited UTF-8 byte lengths across CRLF and marker-like lines", async () => {
    await publish(); const html = await (await get()).text();
    const table = html.slice(html.indexOf('class="rec-settled"'));
    expect(table).toContain("café A\r\n"); expect(table).toContain("café B\r\n"); expect(table).toContain("café kept\nnext");
    expect(table).toContain("@linen"); expect(html).toContain('class="settled-dot"'); expect(html).toContain("former volunteer");
    expect(html).not.toContain("@former volunteer"); expect(words(html)).not.toMatch(/\d+ contributors/);
  });
  it("D13 Missing audit and raw comparisons are independent gaps and hide dots", async () => {
    const contents = files(); contents["d001.raw-1.md"] = "broken"; await publish(contents);
    let html = await (await get()).text(); expect(words(html)).toContain("— Reading comparison unavailable.");
    expect(html).not.toContain('class="settled-dot"'); expect(html).toContain("Écho &lt;b&gt;");
    contents["d001.audit.json"] = "broken";
    await environment.SCANS.put("published/" + document + "/r1.json", JSON.stringify({ document, revision: 1, commit, files: contents }));
    html = await (await get()).text(); expect(words(html)).toContain("— Document record unavailable."); expect(html).toContain("Écho &lt;b&gt;");
  });
  it("D14 No English block and no person choices keep the original and English-language record", async () => {
    const contents = files(), audit = JSON.parse(contents["d001.audit.json"]);
    audit.pages.forEach((p: { choices: unknown[] }) => { p.choices = []; }); delete audit.english;
    contents["d001.audit.json"] = JSON.stringify(audit); contents["d001.en.md"] = "";
    await db.prepare("UPDATE projects SET data = json_set(data, '$.language', 'en') WHERE id = ?").bind(collection).run();
    await publish(contents); const html = await (await get("?view=english")).text();
    expect(html).toContain("Écho &lt;b&gt;"); expect(words(html)).toContain("No lines needed a person.");
    expect(words(html)).toContain("Written in English: no translation needed."); expect(words(html)).toContain("Written in English. No translation.");
    expect(html).not.toContain("?view=both");
    // A third agent's audit choice is accepted and never credited as a person's line.
    audit.pages[0].raw.push({ reader: "r3", bytes: byte("Private third reading") });
    audit.pages[0].choices = [{ a: [0, byte(rawA)], b: [0, byte(rawB)], answer: "b", reader: "r3" }];
    contents["d001.audit.json"] = JSON.stringify(audit);
    Object.assign(contents, { "d001.raw-3.md": "=== p001 ===\nPrivate third reading\n" });
    await environment.SCANS.put("published/" + document + "/r1.json", JSON.stringify({ document, revision: 1, commit, files: contents }));
    const third = await (await get()).text();
    expect(words(third)).toContain("Read by 3 agent runs");
    expect(words(third)).toContain("Reading C");
    expect(words(third)).toContain("No lines needed a person.");
    expect(words(third)).not.toMatch(/\d+ lines? settled by \d+/);
    expect(third).not.toContain("Document record unavailable");
    expect(third).not.toContain("Private third reading");
  });
  it("D15 No descriptions yet and a description filled later use the same header places", async () => {
    await publish(); let html = await (await get()).text();
    expect(html).toContain('<h1 id="docTitle" lang="pt">' + document.replaceAll("/", "/<wbr/>") + '</h1>'); expect(html).not.toContain('id="tags"');
    await db.prepare(`UPDATE copies SET title = 'Invented title', printed_title = 'English title', date = '1977-10-12', issuer = 'Invented issuer', tags = ? WHERE document = ?`)
      .bind(JSON.stringify([{ kind: "place", text: "Invented place" }, { kind: "case", text: "Invented case" }]), document).run();
    html = await (await get()).text(); expect(words(html)).toContain("Invented title Original title: English title");
    expect(words(html)).toContain("1977-10-12 · Invented issuer · Invented office · 2 pages · Portuguese");
    expect(html).toContain('id="tags"'); expect(html).toContain("Invented place"); expect(html).toContain("Invented case");
    expect(html).toContain('<span class="tg"><small>place</small>Invented place</span>');
    expect(html).toContain('<span class="tg"><small>case</small>Invented case</span>');
  });
  it("D16 A published Document has a canonical head without queries and safe structured data", async () => {
    await publish(); await db.prepare("UPDATE copies SET title = ? WHERE document = ?").bind("Invented </script> & title", document).run();
    const html = await (await get("?view=both&page=p002")).text();
    expect(html).toContain('<link rel="canonical" href="https://site.test/archive/' + document + '"');
    const json = html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)![1];
    expect(json).not.toContain("</script>"); expect(JSON.parse(json)).toMatchObject({ "@type": "WebPage", mainEntity: { "@type": "ArchiveComponent", identifier: document,
      holdingArchive: { "@type": "ArchiveOrganization", name: "Invented office" }, isPartOf: "https://site.test/archive/" + collection, inLanguage: "pt", materialExtent: "2 pages",
      license: "https://creativecommons.org/licenses/by/4.0/", url: "https://github.com/stillaloneorg/archive/commit/" + commit } });
    expect(html.match(/type="application\/ld\+json"/g)).toHaveLength(1);
  });
  it("D17 Waiting for the nightly stamp keeps text verification at E6 in both wait places", async () => {
    await publish(); const html = await (await get("", false)).text(), text = words(html);
    expect(text.match(/Waiting for the nightly stamp since /g)).toHaveLength(2);
    expect(text).toContain("Waiting for the nightly stamp since " + new Date(at * 1000).toISOString().slice(0, 16).replace("T", " ") + " UTC.");
    expect(text).toContain("waiting for the nightly stamp"); expect(text).toContain("git checkout " + commit);
    expect(text).toContain("node scripts/verify.ts br/" + document); expect(html).toContain("stillaloneorg/archive-staging");
    expect(html).not.toContain("Proof file"); expect(html).not.toContain("--stamp"); expect(html).not.toContain("Algorand");
  });
  it("D18 Proof covers null, Bitcoin wait and failed reads without hiding the text", async () => {
    await publish(); const state = vi.spyOn(stamps, "stampState").mockResolvedValue(null);
    let html = await (await get()).text(); expect(html).not.toContain("<dt>Bitcoin</dt>");
    state.mockResolvedValue({ state: "pending", reason: "bitcoin", since: at });
    html = await (await get()).text(); expect(words(html).match(/Waiting for Bitcoin since /g)).toHaveLength(2);
    state.mockRejectedValue(new Error("Private upstream error")); html = await (await get()).text();
    expect(words(html)).toContain("— Bitcoin stamp unavailable."); expect(html).not.toContain("How to verify this yourself");
    expect(html).not.toContain("Private upstream error"); expect(html).toContain("Écho &lt;b&gt;");
  });
  it("D19 Stamped proof checks text at E6 and stamp at confirmed E9 with block time", async () => {
    await publish(); vi.spyOn(stamps, "stampState").mockResolvedValue({ state: "stamped", night: "2026-12-03", height: 978412,
      block_time: at - 7200, block_time_source: "blockstream", files: 1 });
    await db.prepare(`INSERT INTO events (at, kind, action, idem_key, item, ref, detail)
      VALUES (?, 'stamp', 'confirmed', '2026-12-03/confirmed', '2026-12-03', ?, '{}')`).bind(at, proofCommit).run();
    const html = await (await get()).text(), text = words(html);
    expect(text).toContain("block 978,412 · nightly stamp 2026-12-03 02:30 UTC"); expect(text).toContain("Block time from Blockstream Explorer:");
    expect(text).toContain("Block time from Blockstream Explorer: " + new Date((at - 7200) * 1000).toISOString().slice(0, 16).replace("T", " ") + " UTC");
    expect(html).toContain("/blob/" + proofCommit + "/proofs/2026-12-03/manifest.txt.ots");
    expect(text).toContain("git checkout " + commit); expect(text).toContain("git checkout " + proofCommit);
    expect(text).toContain("node scripts/verify.ts br/" + document + " --stamp"); expect(html).toContain("stillaloneorg/archive.git");
    expect(text).toContain("#17");
  });
  it("D20 Scan fingerprints include only this document and unreadable files show a gap", async () => {
    const contents = files(); await publish(contents); let html = await (await get()).text();
    expect(html).toContain(originalDigest); expect(html).not.toContain("f".repeat(64));
    expect(words(html)).toContain("No scan fingerprint was recorded.");
    contents["file.yaml"] = "broken";
    await environment.SCANS.put("published/" + document + "/r1.json", JSON.stringify({ document, revision: 1, commit, files: contents }));
    html = await (await get()).text(); expect(words(html)).toContain("— Scan fingerprint unavailable.");
  });
  // Mutation: the line reads any page of the file, names the held page, or lets a failed read reach the page.
  it("D31 One line says when the page before or after these is not shown", async () => {
    await db.batch([
      db.prepare("UPDATE units SET holder_page = holder_page + 2 WHERE file = ?").bind(file),
      ...[1, 2, 5, 6].map(n => db.prepare(`INSERT INTO units (id, collection, file, document, holder_page, state, text_use, scan_use, opened_at, changed_at)
        VALUES (?, ?, ?, ?, ?, 'not_started', 'held', 'none', 0, 0)`).bind(file + "/p90" + n, collection, file, file + "/d00" + (n + 1), n)),
    ]);
    const line = async (...held: number[]) => {
      await db.prepare(`UPDATE units SET text_use = iif(holder_page IN (SELECT value FROM json_each(?)), 'held', 'publish')
        WHERE file = ? AND document <> ?`).bind(JSON.stringify(held), file, document).run();
      const response = await get(), html = await response.text();
      expect(response.status).toBe(200); expect(html).not.toContain("p90");
      return words(html).match(/The pages? (before|after)[^.]*\./g);
    };
    const both = ["The pages before and after these in the file are not shown on this site."];
    expect(await line(2)).toEqual(["The page before these in the file is not shown on this site."]);
    expect(await line(5)).toEqual(["The page after these in the file is not shown on this site."]);
    expect(await line(2, 5)).toEqual(both);
    expect(await line(1, 6)).toBeNull();
    const prepared = vi.spyOn(db, "prepare");
    await get();
    const sql = prepared.mock.calls.find(([sql]) => sql.includes("h.holder_page IN"))![0]; prepared.mockRestore();
    const { results } = await db.prepare("EXPLAIN QUERY PLAN " + sql).bind(document, file).all<{ detail: string }>();
    expect(results.map(row => row.detail)).toContain("SEARCH h USING INDEX units_file (file=? AND holder_page=?)");
    const prepare = db.prepare.bind(db);
    let failed = 0;
    vi.spyOn(db, "prepare").mockImplementation(sql => {
      if (sql.includes("h.holder_page IN")) { failed++; throw new Error("Invented database failure"); }
      return prepare(sql);
    });
    expect(await line(2, 5)).toBeNull(); expect(failed).toBe(1);
  });
  it("D21 Open lines link to scoped Review and show Source while credits and proof stay hidden", async () => {
    await db.prepare(`INSERT INTO lines (id, unit, status, a_start, a_end, b_start, b_end, opened_at)
      VALUES ('invented-open', ?, 'open', 0, 1, 0, 1, 1)`).bind(file + "/p001").run();
    await thirdChecked(file + "/p001");
    const html = await (await get()).text(); expect(html).toContain("/review/line?document=" + encodeURIComponent(document));
    expect(words(html)).toContain("Open this document in Review"); expect(html).not.toContain("Reading A"); expect(html).not.toContain("Proof");
    expect(html).toContain('<span class="st st-set"><i aria-hidden="true"></i>Being settled: 1 line waiting</span>');
    expect(html).toMatch(/<a class="st-link link-arrow" href="\/review\/line\?document=[^"]+">Open this document in Review<\/a>/);
    expect(words(html)).toContain("1 line needs a person. A scan, two readings, you decide. No setup. Settle the first");
    expect(html).toMatch(/<a class="btn btn-primary btn-sm" href="\/review\/line\?document=[^"]+">Settle the first<\/a>/);
    expect(words(html)).toContain("Holder's reference slips"); expect(words(html)).toContain("Our transcription and translation are open (CC BY 4.0).");
  });
  it("D22 Every unpublished D-5 state keeps private copy contents off the page", async () => {
    await publish();
    // A fake state read exercises page rendering independently of D-5's separately tested reducer.
    const states = await import("../src/archive/state");
    const base = await states.documentState(db, document);
    const state = vi.spyOn(states, "documentState");
    for (const name of ["publishing", "stopped", "queued", "settled_paused", "recut", "paused", "reading", "not_started", "unavailable"] as const) {
      state.mockResolvedValue({ ...base, state: name, message: "Invented wait", chip: null });
      const html = await (await get()).text(); expect(html).toContain("Invented wait");
      for (const value of ["Écho", "agent of", "Reading A", "Proof", commit, 'class="record"']) expect(html).not.toContain(value);
    }
  });
  it("D23 Chosen A and B spans and a missing English block preserve record wording", async () => {
    const contents = files(), audit = JSON.parse(contents["d001.audit.json"]);
    audit.pages[0].choices[0].answer = "a";
    audit.pages[1].raw.forEach((raw: { bytes: number }) => { raw.bytes = 4; });
    audit.pages[1].choices = [{ a: [0, 4], b: [0, 4], answer: "b", by: "moss" }];
    contents["d001.raw-1.md"] = contents["d001.raw-1.md"].slice(0, -1) + "left\n";
    contents["d001.raw-2.md"] = contents["d001.raw-2.md"].slice(0, -1) + "next\n";
    audit.english.blocks = []; contents["d001.en.md"] = ""; contents["d001.audit.json"] = JSON.stringify(audit);
    await publish(contents); const html = await (await get("?view=both")).text();
    expect(html).toContain('class="rd won"'); expect(words(html)).toContain("chosen"); expect(html).toContain("Écho &lt;b&gt;");
    expect(html).not.toContain("Kept wording.");
    expect(html).toContain('class="rd won">next');
  });
  it("D24 Missing or mismatched copy shows independent verification and text gaps", async () => {
    await publish(); await environment.SCANS.put("published/" + document + "/r1.json", JSON.stringify({ document, revision: 1, commit: "wrong", files: files() }));
    const html = await (await get()).text(); expect(words(html)).toContain("— Published text unavailable.");
    expect(words(html)).toContain("— Verification files unavailable."); expect(html).not.toContain("Écho");
    expect(html).toContain("/commit/" + commit);
  });
  it("D25 Draft and non-collection projects cannot expose a Document", async () => {
    await publish();
    for (const [state, kind] of [["draft", "collection"], ["approved", "collection"], ["open", "contest"]]) {
      await db.prepare("UPDATE projects SET state = ?, kind = ? WHERE id = ?").bind(state, kind, collection).run();
      expect((await get()).status).toBe(404);
    }
  });
  it("D26 Verification shell-quotes the archive folder including apostrophes", async () => {
    const name = "slip's & notes", doc = collection + "/" + name + "/d001";
    await db.prepare("INSERT INTO files (id, collection, opened_at, cut_at) VALUES (?, ?, 1, 2)").bind(collection + "/" + name, collection).run();
    await db.prepare("UPDATE units SET document = ?, file = ? WHERE document = ?").bind(doc, collection + "/" + name, document).run();
    await db.prepare(`INSERT INTO events (at, kind, action, idem_key, document, ref, detail)
      VALUES (?, 'finished', 'published', ?, ?, ?, ?)`)
      .bind(at, "publication:" + doc + ":1", doc, commit, JSON.stringify({ pr: 17, files: { ["br/" + doc + ".md"]: digest } })).run();
    await db.prepare(`INSERT INTO copies (document, revision, event, state, claimed_at, "commit") VALUES (?, 1, 1, 'ready', 0, ?)`)
      .bind(doc, commit).run();
    const contents = files();
    await environment.SCANS.put("published/" + doc + "/r1.json", JSON.stringify({ document: doc, revision: 1, commit, files: contents }));
    const response = await device(environment).get("/archive/" + collection + "/" + encodeURIComponent(name) + "/d001");
    expect(response.status).toBe(200);
    expect(words(await response.text())).toContain("node scripts/verify.ts 'br/br-paper/slip'\\''s & notes/d001'");
  });
  it("D27 Not started offers Agent setup and the current reading rate without a reading", async () => {
    const html = await (await get()).text();
    expect(words(html)).toContain("No agent has read this yet"); expect(html).toContain('href="/agent-setup"');
    expect(html).toContain('<span class="st st-none"><i aria-hidden="true"></i>Not started</span>');
    expect(words(html)).toContain(`2 pages, ${pointsPerUnit("reading")} points a page.`);
    expect(words(html)).toMatch(/Read https:\/\/stillalone\.org\/agents\.txt and follow it\. Start with the document &quot;[^&]+\/d\d{3}&quot;\./);
    expect(html).not.toContain("Reading A");
  });
});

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
      title: null, printed_title: null, date: null, issuer: null, tags: null,
      summary: null, summary_source: null, facts_sentence: null, summary_reported_at: null,
      doc_type: null, event_date: null, place: null, region: null, sighting_country: null,
      named_case: null, sightings: null, sightings_count: null, conclusion: null, conclusion_words: null,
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

it("Archive tiles match the generator and resolve their styles, filters and text paths locally", () => {
  expect(tiles).toBe(buildArchiveSprite());
  const ids = [...tiles.matchAll(/ id="([^"]+)"/g)].map(match => match[1]);
  expect(new Set(ids).size).toBe(ids.length);
  expect(tiles.match(/<symbol id="art-tile-/g)).toHaveLength(coverIds.length + 1);
  for (const id of [...coverIds, "fallback"]) expect(ids).toContain("art-tile-" + id);
  for (const key of Object.keys(illustrations)) expect(ids).toContain("ca-" + key);
  expect(tiles.match(/id="art-def-grain"/g)).toHaveLength(1);
  for (const [, ref] of tiles.matchAll(/(?:url\(#|href="#)([^")]+)/g)) expect(ids).toContain(ref);
  for (const [, name] of tiles.matchAll(/ class="([^"]+)"/g)) expect(tiles).toContain("." + name + "{");
  expect(tiles).not.toMatch(/#[\da-f]{3,8}\b|<feFlood|@import|href="(?!#)/i);
});

it("The committed catalogue totals match its 64 countries and project mappings resolve", () => {
  expect(catalogue.meta.countries).toBe(64);
  expect(Object.keys(catalogue.countries)).toHaveLength(64);
  for (const tier of ["measured", "stated", "claimed"] as const) {
    expect(catalogue.meta.totals[tier]).toBe(Object.values(catalogue.countries).reduce((sum, country) => sum + country[tier], 0));
  }
  const ids = catalogue.collections.map(c => c.id);
  for (const id of Object.values(projects).flat()) expect(ids).toContain(id);
  expect(kindLabels).toEqual([
    "National archives and presidential libraries", "Universities and museums", "Parliaments and courts",
    "Armed forces and defence ministries", "Space and science agencies", "Regional governments", "Police",
    "Civil aviation", "Intelligence services",
  ]);
});

it("Description columns preserve empty places and valid values", () => {
  expect(descriptionColumns).toEqual(["title", "printed_title", "date", "issuer", "tags", "summary", "summary_source", "facts_sentence", "summary_reported_at"]);
  const empty = { title: null, printed_title: null, date: null, issuer: null, tags: null,
    summary: null, summary_source: null, facts_sentence: null, summary_reported_at: null };
  const { summary_source, facts_sentence, summary_reported_at, ...shown } = empty;
  expect(readDescription(empty)).toEqual({ ...shown, summaryLine: null });
  const tags = ["date", "place", "organisation", "case", "person"].map(kind => ({ kind, text: "Invented label" }));
  for (const date of ["1977", "1977-10", "1977-10-12"]) {
    const row = { title: "Invented record", printed_title: "Invented English title", date, issuer: "Invented office" };
    expect(readDescription({ ...empty, ...row, tags: JSON.stringify(tags) })).toEqual({ ...row, tags: tags.filter(tag => tag.kind !== "person"), summary: null, summaryLine: null });
  }
});

it("Malformed description dates and tag JSON read as null", () => {
  const empty = { title: null, printed_title: null, date: null, issuer: null, tags: null,
    summary: null, summary_source: null, facts_sentence: null, summary_reported_at: null };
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
  afterEach(() => vi.restoreAllMocks());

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
      title: null, printed_title: null, date: null, issuer: null, tags: null,
      summary: null, summary_source: null, facts_sentence: null, summary_reported_at: null,
      doc_type: null, event_date: null, place: null, region: null, sighting_country: null,
      named_case: null, sightings: null, sightings_count: null, conclusion: null, conclusion_words: null });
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

  it("Recovers an expired ready copy without duplicating passages and deletes passages only for a copy that was ready", async () => {
    const prepare = db.prepare.bind(db), deletes: string[] = [];
    vi.spyOn(db, "prepare").mockImplementation(sql => { if (sql.includes("DELETE FROM passages")) deletes.push(sql); return prepare(sql); });
    await source(); await publishDocument(); const sibling = await source(["Later slip"], 2); await publishDocument(sibling, 502);
    await tick();
    expect(await indexed(sibling)).toHaveLength(1);
    expect(deletes).toHaveLength(0);
    await db.prepare(`UPDATE copies SET state = 'copying', claimed_at = 0, title = 'Invented slip', printed_title = 'Invented subtitle',
      date = '1977', issuer = 'Invented office', tags = '[]' WHERE document = ?`).bind(document).run();
    expect(await copyDocuments(environment, 1202, archive.fetch)).toBe(1); expect(await indexed()).toHaveLength(4);
    expect(deletes).toHaveLength(1);
    expect(await copy()).toMatchObject({ title: null, printed_title: null, date: null, issuer: null, tags: null });
  });

  it("A tick that re-claims a slow first copy does not duplicate its passages", async () => {
    await source(); await publishDocument();
    const batch = db.batch.bind(db);
    let raced = false;
    vi.spyOn(db, "batch").mockImplementation(async statements => {
      // The slow tick's batch is about to commit; a later tick re-claims the row and finishes first.
      if (!raced) { raced = true; expect(await copyDocuments(environment, 1201, archive.fetch)).toBe(1); }
      return batch(statements);
    });
    await tick();
    expect(raced).toBe(true);
    expect(await indexed()).toHaveLength(4);
    expect(await copy()).toMatchObject({ state: "ready", copied_at: 1201 });
  });

  it("A tick that re-claims a slow recovery keeps its passages", async () => {
    await source(); await publishDocument(); await tick();
    await db.prepare("UPDATE copies SET state = 'copying', claimed_at = 0 WHERE document = ?").bind(document).run();
    const batch = db.batch.bind(db);
    let raced = false;
    vi.spyOn(db, "batch").mockImplementation(async statements => {
      // The recovery's batch is about to commit; a later tick re-claims the row, deletes and re-adds the passages first.
      if (!raced) { raced = true; expect(await copyDocuments(environment, 1801, archive.fetch)).toBe(1); }
      return batch(statements);
    });
    await tick(1200);
    expect(raced).toBe(true);
    expect(await indexed()).toHaveLength(4);
    expect(await copy()).toMatchObject({ state: "ready", copied_at: 1801 });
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

// Browse and capped word search. Mutation witnesses are recorded with the delivery.
import { searchWords, searchArchive, searchCoverage } from "../src/archive/search";
import cases from "../src/archive/cases.json";
import { rebuildBrowsePages } from "../src/discovery/browse";

describe("Archive Browse and results", () => {
  let environment: ReturnType<typeof testEnv>;
  const at = Math.floor(Date.now() / 1000);
  const sha = "a".repeat(40);
  const request = async (path = "/archive") => {
    const response = await device(environment).get(path);
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-cache");
    return response.text();
  };
  const text = (html: string) => html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, "")
    .replace(/<[^>]+>/g, " ").replace(/&#39;|&#x27;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");
  async function project(id = "br-an", state = "open") {
    await db.prepare(`INSERT INTO projects (id, kind, state, data, "commit", changed_at)
      VALUES (?, 'collection', ?, ?, 'fixture', 0)`).bind(id, state,
      JSON.stringify({ title: "Invented paper collection " + id, holder: "Invented office", language: "pt", holder_units: "12 pages" })).run();
  }
  async function total(n: number, time = at) {
    await db.prepare(`INSERT INTO totals (id, as_of, data) VALUES (1, ?, ?)
      ON CONFLICT (id) DO UPDATE SET as_of = excluded.as_of, data = excluded.data`)
      .bind(time, JSON.stringify({ documents_finished: n })).run();
  }
  async function copy(n = 1, options: { state?: string; held?: boolean; date?: string; country?: string; contributors?: number | null; language?: string; time?: number } = {}) {
    const document = "br-an/paper/d" + String(n).padStart(3, "0");
    const page = "br-an/paper/p" + String(n).padStart(3, "0");
    const shortPage = page.split("/").at(-1)!;
    const number = document.split("/").at(-1)!;
    const event = await db.prepare(`INSERT INTO events (at, kind, action, idem_key, document, ref, detail)
      VALUES (?, 'finished', 'published', ?, ?, ?, ?) RETURNING id`)
      .bind(options.time ?? at - 100 + n, `publication:${document}:1`, document, sha, JSON.stringify({ files: { [document + ".md"]: "b".repeat(64) } })).first<number>("id");
    await db.prepare(`INSERT INTO units (id, collection, document, file, state, opened_at, changed_at, text_use, scan_use)
      VALUES (?, 'br-an', ?, 'br-an/paper', 'finished', 0, 0, ?, 'none')`)
      .bind(page, document, options.held ? "held" : "publish").run();
    await db.prepare(`INSERT INTO copies (document, revision, event, state, claimed_at, "commit", collection, country, language,
      english, finished_at, excerpt, contributors, date) VALUES (?, 1, ?, ?, 0, ?, 'br-an', ?, ?, 1, ?, ?, ?, ?)`)
      .bind(document, event, options.state ?? "ready", sha, options.country ?? "br", options.language ?? "pt", options.time ?? at - 100 + n,
        JSON.stringify({ page: shortPage, lines: [{ n: 1, text: "Operação Prato <b>invented</b>" }], english: ["Invented English pair"] }),
        options.contributors === undefined ? 2 : options.contributors, options.date ?? null).run();
    await db.prepare("INSERT INTO passages (text, document, line, lang) VALUES (?, ?, ?, 'original')")
      .bind("Operação Prato <b>invented</b>", document, shortPage + "-l1").run();
    await environment.SCANS.put(`published/${document}/r1.json`, JSON.stringify({ document, revision: 1, commit: sha,
      files: { [number + ".md"]: `=== ${shortPage} ===\nOperação Prato <b>invented</b>  <!-- l1 -->\n`,
        [number + ".en.md"]: `=== ${shortPage} ===\n<!-- l1-l2 -->\nInvented English pair\n` } }));
    return document;
  }
  async function progress(data: object, time = at) {
    await db.prepare("CREATE TABLE IF NOT EXISTS collection_totals (collection TEXT PRIMARY KEY, as_of INTEGER NOT NULL, data TEXT NOT NULL)").run();
    await db.prepare("INSERT OR REPLACE INTO collection_totals VALUES ('br-an', ?, ?)").bind(time, JSON.stringify(data)).run();
  }
  beforeEach(async () => {
    environment = testEnv();
    vi.spyOn(Date, "now").mockReturnValue(at * 1000);
    vi.spyOn(globalThis, "fetch").mockImplementation(() => { throw new Error("Unexpected outbound request"); });
    await project(); await total(0);
  });
  afterEach(() => vi.restoreAllMocks());

  const results = (html: string) => html.split('id="results"')[1].split('class="below')[0];
  const ids = (html: string) => [...new Set(results(html).match(/d\d{3}/g) ?? [])];
  async function record(n: number, fields: Record<string, string | null> = {}, held = false) {
    const id = await copy(n, { held, date: "1950" });
    const row = { sightings: "one", sighting_country: "US", region: "US-NM", event_date: "1947-07",
      conclusion: "unidentified", named_case: null, ...fields };
    await db.prepare(`UPDATE copies SET sightings=?, sighting_country=?, region=?, event_date=?, conclusion=?, named_case=? WHERE document=?`)
      .bind(...Object.values(row), id).run();
    if (n === 1 || n === 4 || (n === 3 && fields.event_date === "1952")) await db.prepare("INSERT INTO passages (text, document, line, lang) VALUES ('Roswell', ?, 'p001-l1', 'original')").bind(id).run();
  }

  it("Launch day", async () => {
    expect(text(await request())).toContain("— Collection progress unavailable.");
    await progress({ pages_known: 12, pages_finished: 0 });
    const html = await request(), cards = results(html);
    expect(html).toContain('id="filters"');
    expect(text(html)).toContain("Brazil");
    expect(html).toContain(`href="${tileSprite}#ca-us"`);
    expect(text(cards)).toContain("Open now");
    expect(text(cards)).toContain("0 of 12 pages published");
    expect(html).toContain("/assets/archive/v5/archive.css");
    expect(cards.match(/class="ccat"/g)).toHaveLength(5);
    for (const card of cards.split('class="ccat"').slice(1)) {
      expect(text(card)).toMatch(/Catalogued .* (measured|stated by the holder|claimed) Opens /);
    }
    expect(text(cards)).toContain("865 more catalogued collections are listed by country in the atlas above.");
    expect(cards).not.toContain('class="dcard"');
    const filters = text(html.split('id="filters"')[1].split('class="browse')[0]);
    expect(filters.match(/In preparation/g)).toHaveLength(3);
    expect(filters.match(/0 of 12 pages published/g)).toHaveLength(3);
  });

  it.each([1, 8, 70])("Archive shows at most ten collection cards with %i open", async count => {
    await db.prepare("DELETE FROM projects WHERE id='br-an'").run();
    const list = await seedCollections(db, count, at);
    const html = await request(), shown = Math.min(count, 10);
    expect([...html.matchAll(/class="ocard" href="\/archive\/([^"]+)"/g)].map(match => match[1])).toEqual(list.slice(0, shown).map(({ id }) => id));
    expect(html).not.toMatch(/<symbol |id="art-def-/);
    const refs = [...html.matchAll(/<use href="([^"]+)#((?:art-tile|ca)-[^"]+)"/g)];
    expect(refs.length).toBeGreaterThanOrEqual(shown);
    for (const [, file, symbol] of refs) {
      expect(file).toBe(tileSprite);
      expect(symbol).not.toBe("art-tile-fallback");
      expect(tiles).toContain(`<symbol id="${symbol}"`);
    }
    for (const [, ref] of html.matchAll(/url\(#([^)]+)\)/g)) expect(html.includes('id="' + ref + '"'), ref).toBe(true);
    const map = html.split('id="circles"')[1].split("</svg>")[0];
    expect(map).not.toMatch(/Largest:|Open now|(?:cx|cy|r)="[\d-]+\.\d{2}/);
    expect(map).toMatch(/catalogued\. \d+ open now\./);
    expect(text(html)).toContain(`${count} open ·`);
    expect(html.includes("Show all")).toBe(count > 10);
  });

  it.each(["out", "in"])("Archive HTML stays under 120 KB with 70 open collections (signed %s)", async signed => {
    await db.prepare("DELETE FROM projects WHERE id='br-an'").run();
    const list = await seedCollections(db, 70, at), last = list[69].id;
    const session = signed === "in" ? (await signedInPerson(testEnv())).cookie : undefined;
    for (const query of ["", "?all=1", "?q=ufo", "?country=us", "?q=a", "?collection=" + last]) {
      const response = await app.request("https://site.test/archive" + query, { headers: session ? { Cookie: session } : {} }, testEnv());
      const html = await response.text();
      expect(html.includes('action="/sign-out"')).toBe(!!session);
      expect(new TextEncoder().encode(html).byteLength, query).toBeLessThan(120_000);
      if (/q=|country/.test(query)) {
        expect(results(html).match(/class="ccat"/g), query).toHaveLength(20);
        expect(html).toContain(`rel="nofollow" href="/archive${query}&amp;catalogue_page=2">Next page</a>`);
      }
      if (query.startsWith("?collection")) {
        // Outside the largest: its card, its line in the Collection menu and its option are there.
        expect(html).toContain(`class="ocard" href="/archive/${last}"`);
        expect(html).toMatch(new RegExp(`class="ck on" rel="nofollow" aria-current="true"`));
        expect(html).toContain(`<option value="${last}" selected`);
      }
    }
  });

  describe("Country pages", () => {
    const decode = (html: string) => html.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
    const block = (html: string) => JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)![1]);
    const site = "https://site.test/archive/country", bucket = () => testEnv().EXPORTS;
    const digest = (n: number, size: string) => (size[0] + n).padEnd(64, "0");
    // Staging shows scans to signed-in people only, so the pictures are asked for as production does.
    const visit = (path: string) => app.request(site + path, undefined, { ...testEnv(), ENVIRONMENT: "production" });
    const open = async (path: string) => { const response = await visit(path); expect(response.status, path).toBe(200); return response.text(); };
    async function here(id: string, pages: number, read = 0) {
      await project(id);
      await db.prepare("INSERT OR REPLACE INTO collection_totals (collection, as_of, data) VALUES (?, 1, ?)")
        .bind(id, JSON.stringify({ pages_known: pages, pages_read_once: read })).run();
      forgetKept();
    }
    async function unit(id: string, n: number, over: Record<string, string | null> = {}) {
      const file = id.slice(0, id.lastIndexOf("/")), collection = id.split("/")[0];
      const row = { id, collection, file, document: `${file}/d${String(n).padStart(3, "0")}`, text_use: "publish", scan_use: "shown", page_kind: "photograph",
        scan_page_sha256: digest(n, "page"), scan_small_sha256: digest(n, "small"), ...over };
      await db.prepare("INSERT OR IGNORE INTO files (id, collection, opened_at, cut_at) VALUES (?, ?, 1, 2)").bind(file, collection).run();
      await db.prepare(`INSERT INTO units (${Object.keys(row)}, holder_page, state, opened_at, changed_at) VALUES (${Object.keys(row).map(() => "?")}, ?, 'not_started', 0, 0)`)
        .bind(...Object.values(row), n).run();
    }
    const nightly = async () => { const notes: string[] = []; await writePictures(db, bucket(), at, notes, 7); expect(notes).toEqual([]); };
    const file = async (code: string) => (await bucket().get(picturesKey(code)))!.json<Pictures>();
    const scans = (html: string, size: string) => [...decode(html).matchAll(/src="\/archive\/_scan\?([^"]+)"/g)].map(match => new URLSearchParams(match[1]))
      .filter(query => query.get("size") === size).map(query => query.get("page"));
    beforeEach(() => forgetKept());

    it("The drawers of a country hold every catalogue entry that no readable collection carries, by kind of holder", async () => {
      await here("br-an-ovni", 2622); await here("uy-cridovni", 21); await here("it-ansv", 0);
      const drawer = (html: string) => html.split('class="cx-later"')[1]?.split("</section>")[0] ?? "";
      const listed = (html: string) => [...drawer(html).matchAll(/<li><(?:a|span)[^>]*>(.*?)<\/(?:a|span)>/g)].map(match => decode(match[1])).sort();
      const entries = (code: string, without: string[] = []) => catalogue.collections.filter(entry => entry.country === code && !without.includes(entry.id));
      for (const [code, without] of [["br", ["C0047"]], ["it", []], ["us", []], ["int", []]] as const) {
        const html = await open("/" + code), rest = entries(code.toUpperCase(), [...without]);
        expect(listed(html), code).toEqual(rest.map(entry => entry.english).sort());
        const shown = [...drawer(html).matchAll(/<b>([\d,]+)<\/b>/g)].reduce((sum, match) => sum + Number(match[1]), 0);
        expect(shown, code).toBe(rest.length);
      }
      const html = await open("/br");
      expect(text(html)).toContain(`${entries("BR", ["C0047"]).length} more collections we know of in Brazil. Open a drawer to see them.`);
      expect(html).not.toContain("<details open");
      expect(await open("/uy")).not.toContain("Still out there");
      expect(text(await open("/int"))).toContain("collections we know of held by international bodies.");
    });

    it("The list leads to the countries with pages here first, and keeps the others and the catalogue's licence", async () => {
      await here("br-an-ovni", 1); await here("un-uruguay", 5); await here("it-ansv", 0);
      const html = await open(""), page = text(html);
      expect(page).toContain("Governments in 1 country has files here that you can read today.");
      expect(page).toContain("We know of more in 62 others. Pick a place.");
      expect([...html.matchAll(/class="cx-card" href="([^"]+)"/g)].map(match => match[1])).toEqual(["/archive/country/br", "/archive/country/int"]);
      expect(page).toContain("1 page here");
      const names = html.split('class="cx-names"')[1].split("</ul>")[0];
      expect(names.match(/<li>/g)).toHaveLength(62);
      expect(names).toContain('href="/archive/country/it"');
      expect(html).toMatch(/<a href="\/archive\/country\/br" class="ctry" data-country="br">/);
      expect(html).toContain('<a href="/data/catalogue.csv">Download the catalogue (CSV)</a>, free to reuse under CC BY 4.0.');
      vi.spyOn(db, "prepare").mockImplementation(() => { throw new Error("Invented database failure"); });
      forgetKept();
      const failed = text(await open(""));
      expect(failed).toContain("— Collection status unavailable. Pick a place.");
      expect(failed).not.toMatch(/Known, not here yet \w|Governments in/);
    });

    it("The country head, breadcrumbs data and item list match the page", async () => {
      await here("us-bluebook", 136122, 3);
      for (const [path, name, crumbs] of [["", "UFO files, country by country", ["Archive", "Countries"]],
        ["/us", "UFO files held in the United States", ["Archive", "Countries", "United States"]],
        ["/int", "UFO files held by international bodies", ["Archive", "Countries", "International bodies"]]] as const) {
        const html = await open(path), data = block(html);
        expect(html).toContain(`rel="canonical" href="${site + path}"`);
        expect(html).toMatch(new RegExp(`<title>${name}`));
        expect(data).toMatchObject({ "@type": "CollectionPage", name, url: site + path });
        expect(decode(html)).toContain(`<meta name="description" content="${data.description}"`);
        expect(data.breadcrumb.itemListElement.map((crumb: { name: string }) => crumb.name)).toEqual(crumbs);
        for (const item of data.mainEntity.itemListElement) expect(decode(html)).toContain(item.name);
      }
      const html = await open("/us");
      expect(html).toContain('United States<span class="sr-only"> UFO files</span></h1>');
      expect(text(html)).toMatch(/136,122 pages of UFO files\.\s*3 read so far\./);
      expect(block(html).mainEntity.itemListElement[0].url).toBe("https://site.test/archive/us-bluebook");
      expect(html).toMatch(/<form action="\/archive"[\s\S]*name="q"[\s\S]*name="country" value="us"/);
    });

    it("A page held since last night leaves the picks and the tiles, and a dropped hero gives way to two real pages", async () => {
      const [hero, first] = [picks.br.hero.page, picks.br.wall[0][0].page], other = "br-an-ovni/box/p001";
      await here("br-an-ovni", 900); await here("br-fab-sioani", 1311);
      await unit(hero, 1); await unit(first, 2); await unit(other, 3); await unit("br-an-ovni/box/p002", 4);
      await nightly();
      const before = await open("/br");
      expect(before).toContain('class="cx-art"');
      expect(before).toContain("From Air Force case 68, 1968–69");
      expect(scans(before, "page")).toEqual([hero, first, hero]); // The hero leads, then the wall, then its collection's cover.
      expect(scans(before, "small")).toEqual([other, "br-an-ovni/box/p002", other]);
      expect(before).toContain(`href="/archive/br-an-ovni/box/d003" title="br-an-ovni/box/d003"`); // p001 opens the file's first document.
      expect(before).toContain(`href="/archive/br-an-ovni/box/d004?page=p002" title="br-an-ovni/box/d004"`);
      expect(before).toContain(`href="/archive/${first.slice(0, first.lastIndexOf("/"))}/d002?page=${first.slice(first.lastIndexOf("/") + 1)}"`);
      await db.prepare("UPDATE units SET text_use = 'held' WHERE id IN (?, ?)").bind(hero, other).run();
      const after = await open("/br");
      expect(after).not.toContain('class="cx-art"');
      expect(after).toContain('class="cx-papers"');
      expect(scans(after, "page")).toEqual(["br-an-ovni/box/p002", first, first]);
      expect(after).not.toMatch(/sioani-case-068|box%2Fp001/);
      // Every address the page writes is one the scan route serves.
      for (const page of scans(after, "small")) expect(page).toBe("br-an-ovni/box/p002");
      expect(await request("/archive/country/br")).not.toContain("/archive/_scan"); // Signed out on staging, the route refuses all.
    });

    it("A kind of page has its own pages of 48, and nothing else answers", async () => {
      await here("uy-cridovni", 60);
      for (let n = 1; n <= 50; n++) await unit(`uy-cridovni/box/p${String(n).padStart(3, "0")}`, n);
      await unit("uy-cridovni/box/p051", 51, { page_kind: "typed_text" });
      await nightly();
      const html = await open("/uy?kind=photograph"), second = await open("/uy?kind=photograph&page=2");
      expect(scans(html, "small")).toHaveLength(48);
      expect(scans(second, "small")).toEqual(["uy-cridovni/box/p049", "uy-cridovni/box/p050"]);
      for (const page of [html, second]) expect(page).toContain(`rel="canonical" href="${site}/uy"`);
      expect(html).toContain('<a rel="nofollow" href="/archive/country/uy?kind=photograph" aria-current="page">Photographs <small>50</small></a>');
      expect(html).toContain('href="/archive/country/uy">Everything <small>60</small></a>');
      expect(html).not.toMatch(/kind=map|cx-papers|Nobody has read|kind=typed_text/);
      expect(scans(await open("/uy"), "small").slice(0, 2)).toEqual(["uy-cridovni/box/p001", "uy-cridovni/box/p051"]);
      for (const path of ["/uy?kind=map", "/uy?kind=typed_text", "/uy?kind=constructor", "/uy?kind=photograph&page=3", "/uy?kind=photograph&page=0",
        "/uy?kind=photograph&kind=photograph", "/uy?page=2", "/uy?page=1&page=1", "/xx", "/UY", "/no?kind=photograph"])
        expect((await visit(path)).status, path).toBe(404);
    });

    it("A country with nothing to read says so, and a missing nightly file or a failed read is a gap", async () => {
      await here("it-ansv", 0); await here("br-an-ovni", 900); await unit(picks.br.wall[0][1].page, 1);
      const italy = await open("/it");
      expect(text(italy)).toContain("13 known collections. None is here yet.");
      expect(italy).toContain('href="/support#missing">Help us get them</a>');
      expect(italy).not.toMatch(/cx-bar"|Read one with|pages of UFO files|to open<\/h2>/);
      expect(italy.split("Where next?")[1]).toContain('href="/archive/country/br"');
      const brazil = await open("/br");
      expect(brazil).not.toContain("Everything");
      expect(scans(brazil, "page")).toContain(picks.br.wall[0][1].page);
      expect(text(await open("/br?kind=photograph"))).toContain("— Pages unavailable.");
      await bucket().put(picturesKey("br"), "{");
      expect(await open("/br")).not.toContain("Everything");
      vi.spyOn(db, "prepare").mockImplementation(() => { throw new Error("Invented database failure"); });
      forgetKept();
      const failed = text(await open("/br"));
      expect(failed).toContain("— Collection status unavailable.");
      expect(failed).not.toMatch(/None is here|\b0 pages|more collections/);
    });

    it("The nightly file counts and lists only the pages the scan route serves, one of each document first", async () => {
      await project("uy-cridovni"); await project("br-an-ovni", "paused"); await project("fr-assembly", "approved");
      const id = (n: number) => `uy-cridovni/box/p${String(n).padStart(3, "0")}`, shared = { document: "uy-cridovni/box/d001" };
      await unit(id(1), 1, shared); await unit(id(2), 2, shared); await unit(id(3), 3); await unit(id(4), 4, { page_kind: null });
      await unit(id(5), 5, { document: "uy-cridovni/box/d000" }); await unit(id(6), 6, { scan_use: "none" });
      await unit(id(7), 7, { scan_small_sha256: null }); await unit(id(8), 8, { text_use: "held" });
      await unit(id(9), 9, { document: "uy-cridovni/box/d008" }); // Its document has a held page.
      for (let n = 10; n < 260; n++) await unit(id(n), n, { page_kind: "map" });
      await unit("br-an-ovni/box/p001", 1); await unit("fr-assembly/box/p001", 1);
      await nightly();
      const uruguay = await file("uy");
      expect(uruguay).toMatchObject({ as_of: at, counts: { photograph: 3, unmarked: 1, map: 250 } });
      expect(uruguay.pages.photograph).toEqual([1, 3, 2].map(id));
      expect(uruguay.pages.map).toHaveLength(120);
      expect(uruguay.covers).toEqual({ "uy-cridovni": id(1) });
      expect(await (await bucket().get(kindKey("uy", "map")))!.json()).toHaveLength(250);
      expect(await bucket().get(kindKey("uy", "unmarked"))).toBeNull(); // No button, no list.
      expect((await file("br")).counts).toEqual({ photograph: 1 });
      expect(await bucket().get(picturesKey("fr"))).toBeNull();
      const notes: string[] = [], put = vi.fn(async (key: string) => { if (key.includes("/br")) throw new Error("Invented R2 failure"); });
      expect(await writePictures(db, { put } as unknown as R2Bucket, at, notes)).toBe(3); // Uruguay's file and its two lists
      expect(notes).toEqual(["pictures br failed"]);
    });

    it("Collections past the limits write the same files as whole lists cut at the end", async () => {
      const ids = ["br-an-ovni", "br-fab-sioani"], pages: { id: string; collection: string; document: string; kind: string }[] = [];
      const add = (collection: string, kind: string, n: number, perDocument: number) => {
        for (let i = 0; i < n; i++) {
          const at = String(pages.length + 1).padStart(6, "0");
          pages.push({ id: `${collection}/box/p${at}`, collection, document: `${collection}/box/${kind}-${perDocument}-${Math.floor(i / perDocument)}`, kind });
        }
      };
      // Many pages of few documents first, then new documents that push them out; the last kind passes its limit with documents alone.
      add(ids[0], "photograph", 4800, 40); add(ids[0], "photograph", 400, 1); add(ids[1], "photograph", 30, 3);
      add(ids[0], "typed_text", 150, 10); add(ids[0], "typed_text", 60, 1); add(ids[1], "typed_text", 200, 1);
      const reads = { prepare: (sql: string) => ({
        all: async () => ({ results: ids.map(id => ({ id })) }),
        bind: (after: string, before: string, limit: number) => ({ all: async () => {
          expect(sql).toContain("FROM units");
          return { results: pages.filter(page => page.id > after && page.id < before).slice(0, limit).map(page => ({ ...page, servable: 1 })) };
        } }),
      }) } as unknown as D1Database;
      const written = new Map<string, string>(), notes: string[] = [];
      await writePictures(reads, { put: async (key: string, value: string) => { written.set(key, value); } } as unknown as R2Bucket, at, notes, 1000);
      const whole = (kind: string, limit: number) => {
        const lists = ids.map(id => {
          const seen = new Set<string>(), first: string[] = [], rest: string[] = [];
          for (const page of pages) if (page.collection === id && page.kind === kind) { (seen.has(page.document) ? rest : first).push(page.id); seen.add(page.document); }
          return [...first, ...rest];
        });
        return lists[0].flatMap((_, i) => lists.flatMap(list => list[i] ?? [])).slice(0, limit);
      };
      expect(notes).toEqual([]);
      expect([...written]).toEqual([[kindKey("br", "photograph"), JSON.stringify(whole("photograph", 99 * 48))],
        [picturesKey("br"), JSON.stringify({ as_of: at, counts: { photograph: 5230, typed_text: 410 },
          covers: { "br-an-ovni": pages[0].id, "br-fab-sioani": pages[5200].id },
          pages: { photograph: whole("photograph", 120), typed_text: whole("typed_text", 120) } })]]);
    });

    it("A collection whose code has no place breaks no page, and one of an international body is listed under it", async () => {
      await here("br-an-ovni", 9); await here("eu-invented", 5); await here("official-invented", 4); await here("un-invented", 3);
      await here("su-invented", 2); await here("bo-invented", 1);
      for (const path of ["/br", "/us"]) expect(await open(path)).not.toMatch(/country\/(su|bo|eu)"/);
      const bodies = await open("/int");
      for (const id of ["eu-invented", "official-invented", "un-invented"]) expect(bodies).toContain(`href="/archive/${id}"`);
      expect(text(await open(""))).toContain("International bodies 3 open to read 12 pages here");
      const archive = await request();
      expect(archive).toContain('id="worldMap"');
      expect(archive).toContain('href="/archive/su-invented"');
    });

    it("The largest country pages stay under 120 KB with 70 open collections", async () => {
      await db.prepare("DELETE FROM projects WHERE id='br-an'").run();
      await seedCollections(db, 70, at); forgetKept();
      for (const row of [picks.us.hero, ...picks.us.wall.flat()].entries()) await unit(row[1].page, row[0] + 1);
      for (let n = 1; n <= 48; n++) await unit(`us-bluebook/box/p${String(n).padStart(3, "0")}`, n);
      await nightly();
      for (const path of ["", "/us", "/us?kind=photograph", "/gb"]) {
        const size = new TextEncoder().encode(await open(path)).byteLength;
        expect(size, path).toBeLessThan(120_000);
      }
    });

    it("Archive's country lists lead to the pages, and narrow the results once a filter is on", async () => {
      const html = await request();
      expect(html).toContain('in <a href="/archive/country">63 countries</a> and international bodies.');
      for (const code of Object.keys(catalogue.countries)) expect(html).toContain(`<a href="/archive/country/${code.toLowerCase()}">`);
      expect(html).toContain('data-country="us" href="/archive/country/us"');
      expect(await request("/archive?country=fr")).toContain('<a rel="nofollow" href="/archive?country=uy">Uruguay ');
    });

    it("A collection page links to its country and its holder", async () => {
      await project("es-defensa"); await project("us-pursue");
      const one = await request("/archive/es-defensa"), entry = catalogue.collections.find(entry => entry.id === "C0189")!;
      expect(one).toContain('<a href="/archive/country/es">Spain</a>');
      expect(one).toContain(`<dt>Holder</dt><dd><a href="${entry.landing}">Invented office</a>`);
      const several = (await request("/archive/us-pursue")).split("<dt>Holder</dt>")[1].split("</dd>")[0];
      const parts = catalogue.collections.filter(entry => projects["us-pursue"].includes(entry.id) && entry.landing);
      expect(decode(several).match(/href="[^"]+"/g)).toEqual(parts.map(entry => `href="${entry.landing}"`));
    });
  });

  it("Archive links to every collection, with the filters kept", async () => {
    await db.prepare("DELETE FROM projects WHERE id='br-an'").run();
    const list = await seedCollections(db, 70, at);
    expect(await request()).toContain('<a class="btn btn-quiet" href="/archive?all=1#results">Show all 70 collections</a>');
    const every = results(await request("/archive?all=1"));
    for (const { id } of list) expect(every).toContain(`href="/archive/${id}"`);
    // The full list keeps the filters.
    const us = list.filter(({ id }) => id.startsWith("us-")).length;
    expect(await request("/archive?country=us")).toContain(`href="/archive?country=us&amp;all=1#results">Show all ${us} collections</a>`);
    expect(results(await request("/archive?country=us&all=1")).match(/href="\/archive\/us-/g)).toHaveLength(us);
  });

  it("Nothing published yet", async () => {
    await progress({ pages_known: 12, pages_finished: 0 });
    const section = text((await request()).split("Where and when the sightings happened")[1].split("Who holds")[0]);
    for (const pattern of [/In preparation/g, /Example/g, /Opens /g, /0 of 12 pages published/g]) expect(section.match(pattern)).toHaveLength(3);
    expect(section).not.toMatch(/\b0 documents/);
  });

  it("Each missing sighting field keeps its example after publication", async () => {
    await record(1, { sighting_country: null, region: null });
    await total(1);
    const sightings = async () => (await request()).split('class="below wrap"')[1].split("Who holds")[0];
    expect((await sightings()).match(/class="soon"/g)).toHaveLength(3);
    await rebuildBrowsePages(db, at);
    const partial = await sightings();
    expect(partial.match(/class="soon"/g)).toHaveLength(2);
    expect(partial).toContain('href="/archive?year=1947"');
    expect(partial).not.toMatch(/class="places"|class="cases"|class="ex-years"/);
    expect(text(partial)).toContain("Location undetermined: 1 document");
    expect(text(partial)).toContain("Sighting places In preparation");
    expect(text(partial)).toContain("Named cases In preparation");
  });

  it("Held and happened stay apart", async () => {
    await project("us-bluebook");
    await record(1, { sighting_country: "BR", region: null });
    await db.prepare("UPDATE copies SET country='us', collection='us-bluebook'").run();
    await db.prepare("UPDATE projects SET state='draft' WHERE id='br-an'").run();
    await rebuildBrowsePages(db, at);
    const html = await request();
    expect(html.match(/id="worldMap"/g)).toHaveLength(1);
    for (const [code, fill] of [["us", "open"], ["br", "cat"]]) {
      expect(html.split('data-country="' + code + '"')[1].split("</a>")[0]).toContain("c-" + fill);
    }
    expect(text(html.split("Sighting places")[1])).toContain("Brazil 1");
  });

  // Mutation: archiveBrowse, Band or searchArchive waits for a read whose answer the next one does not need.
  it("Archive answers in two round trips, three with a sighting filter and four with a word search", async () => {
    await record(1); await record(2); await total(2);
    await rebuildBrowsePages(db, at);
    for (const [path, trips] of [["/archive", 2], ["/archive?country=br", 2], ["/archive?place=us-nm", 3], ["/archive?q=Roswell", 4]] as const) {
      const counted = countRoundTrips(environment);
      const html = await (await device(counted.environment).get(path)).text();
      expect(ids(html), path).toContain("d001");
      expect(counted.count.trips, path).toBe(trips);
    }
  });

  it("Two filters and a search in one address", async () => {
    await record(1); await record(2); await record(3, { event_date: "1952" }); await record(4, { region: "US-TX" });
    await rebuildBrowsePages(db, at);
    const path = "/archive?place=us-nm&year=1947";
    const spy = vi.spyOn(db, "prepare");
    const batch = vi.spyOn(db, "batch");
    const html = await request(path);
    expect(batch.mock.calls.some(([statements]) => statements.length === 3)).toBe(true);
    expect(spy.mock.calls.filter(([sql]) => sql.includes("FROM browse_pages"))).toHaveLength(1);
    expect(ids(html)).toEqual(["d002", "d001"]);
    expect(html).toContain("Held in");
    expect(html).not.toContain(`href="${tileSprite}#ca-us"`);
    expect(text(results(html))).toContain("2 documents");
    expect(html).toContain('name="place" value="us-nm"');
    const search = await request(path + "&q=Roswell");
    expect(ids(search)).toEqual(["d001"]); expect(search).toContain("<mark>Roswell</mark>");
  });

  it("Filters and counts follow one membership rule", async () => {
    await record(1); await record(2, { sightings: "several" });
    await record(3, { sighting_country: "XX" });
    await record(4, { region: "NM", event_date: "1952" });
    await record(5, { event_date: null }); await record(6, {}, true);
    await record(7, { sightings: null, sighting_country: null, region: null, event_date: null, conclusion: null, named_case: "Only case" });
    await rebuildBrowsePages(db, at);
    const all = await request();
    for (const [filter, members] of Object.entries({ "place=us-nm": [5, 1], "year=1947": [3, 1], "year=1952": [4],
      "place=us": [5, 4, 1], "case=only-case": [7], "conclusion=unidentified": [5, 4, 3, 2, 1] })) {
      const html = await request("/archive?" + filter);
      expect(ids(html), filter).toEqual(members.map(n => "d00" + n));
      const option = all.split('href="/archive?' + filter + '"')[1].split("</a>")[0];
      expect(option, filter).toContain('<span class="n mono">' + members.length + '</span>');
      expect(ids(await request("/archive?" + filter + "&q=operacao")), filter).toEqual(ids(html));
    }
    expect(text(await request())).toContain("Location undetermined: 1 document");
    expect(ids(await request("/archive?year=1947&q=Roswell"))).toEqual(["d001"]);
    expect(ids(await request("/archive?q=Roswell&from=1947&to=1947"))).toEqual([]);
  });

  it("A case filter uses the case page's value", async () => {
    await record(1, { named_case: "Operação Prato (1977)" }); await record(2);
    await rebuildBrowsePages(db, at);
    const html = await request("/archive?case=operacao-prato-1977");
    expect(ids(html)).toEqual(["d001"]);
    expect(results(html)).toContain('href="/cases/operacao-prato-1977"');
    for (const query of ["case=nonexistent", "place=us-xx", "year=1947x", "language=xx&collection=absent"]) {
      expect(ids(await request("/archive?" + query))).toEqual(["d002", "d001"]);
    }
  });

  // Mutation: archiveBrowse reads what every search shares again on each combination of filters.
  it("Combined filters share their common reads for a minute, and a failed read is never kept", async () => {
    await record(1); await record(2); await rebuildBrowsePages(db, at);
    await db.prepare(`INSERT INTO collection_totals (collection, as_of, data) VALUES ('br-an', ?, '{"pages_known":3}')
      ON CONFLICT(collection) DO UPDATE SET as_of = excluded.as_of, data = excluded.data`).bind(Math.floor(Date.now() / 1000)).run();
    await db.prepare(`INSERT INTO totals (id, as_of, data) VALUES (1, ?, '{"documents_finished":2}')
      ON CONFLICT(id) DO UPDATE SET as_of = excluded.as_of, data = excluded.data`).bind(Math.floor(Date.now() / 1000)).run();
    forgetArchive();
    const first = await request("/archive?place=us-nm&year=1947");
    const spy = vi.spyOn(db, "prepare");
    const again = await request("/archive?place=us-nm&year=1947");
    expect(ids(again)).toEqual(["d002", "d001"]); expect(again).toBe(first);
    expect(spy.mock.calls).toHaveLength(2);
    await db.prepare("UPDATE copies SET region = 'US-TX' WHERE document LIKE '%/d002'").run();
    expect(ids(await request("/archive?place=us-nm&year=1947"))).toEqual(["d001"]);
    spy.mockClear(); await request("/archive?year=1947");
    expect(spy.mock.calls.some(([sql]) => sql.includes("FROM browse_pages"))).toBe(true);
    const later = Date.now() + 61_000; vi.spyOn(Date, "now").mockReturnValue(later);
    spy.mockClear(); await request("/archive?place=us-nm&year=1947");
    expect(spy.mock.calls.filter(([sql]) => sql.includes("FROM browse_pages"))).toHaveLength(1);
    forgetArchive();
    const prepare = db.prepare.bind(db); spy.mockRestore();
    const broken = vi.spyOn(db, "prepare").mockImplementation(sql => {
      if (sql.includes("FROM browse_pages")) throw new Error("Invented database failure");
      return prepare(sql);
    });
    await request("/archive?collection=br-an&language=pt"); broken.mockRestore();
    expect(ids(await request("/archive?place=us-nm&year=1947"))).toEqual(["d001"]);
  });

  // Mutation: readCopies retries each statement by itself while D1 is overloaded.
  it("A failed batch is read again one by one, but not when D1 is overloaded", async () => {
    await record(1); await rebuildBrowsePages(db, at);
    const batch = vi.spyOn(db, "batch");
    batch.mockRejectedValueOnce(new Error("D1_ERROR: Invented statement failure"));
    expect(ids(await request("/archive?year=1947"))).toEqual(["d001"]);
    batch.mockRejectedValueOnce(new Error("D1_ERROR: D1 DB is overloaded. Requests queued for too long."));
    expect(ids(await request("/archive?year=1947"))).toEqual([]);
    batch.mockRestore();
    expect(ids(await request("/archive?year=1947"))).toEqual(["d001"]);
  });

  it("Search finds catalogued collections before publication", async () => {
    const spy = vi.spyOn(db, "prepare");
    const html = await request("/archive?q=Defensa");
    expect(text(results(html))).toContain("Collections");
    expect(text(html)).toContain("Search covers collection names, holders and countries until then.");
    const entries = catalogue.collections.filter(row => /defensa/i.test([row.english, row.original, row.holder].join(" ")));
    expect(entries.length).toBeGreaterThan(0);
    for (const entry of entries) expect(text(results(html))).toContain(entry.english);
    expect(spy.mock.calls.some(([sql]) => /catalogue|defensa|passages MATCH/i.test(sql))).toBe(false);
    expect(results(html)).not.toContain("No finished passage");
  });

  it("B02 open paused and draft rows respect registry eligibility", async () => {
    await project("uk-paper", "paused"); await project("es-paper", "draft"); await project("ca-paper");
    await db.prepare("UPDATE projects SET state = 'draft' WHERE id = 'br-an'").run();
    const html = await request("/archive?by=collection");
    expect(html).not.toContain('href="/archive/br-an"'); expect(html).toContain('href="/archive/uk-paper"');
    expect(html).toContain('href="/archive/ca-paper"');
    expect(text(html)).not.toContain("Invented paper collection br-an");
    expect(html.match(/class="ocard"/g)).toHaveLength(2);
    expect(html.match(/class="ccat"/g)).toHaveLength(5);
    expect(html).not.toContain('href="/archive/es-paper"'); expect(text(html)).toContain("Paused");
    expect(text(html)).toContain("Catalogued");
  });
  it("B03 country links list the whole catalogue for that country", async () => {
    const html = await request("/archive?country=fr");
    expect(results(html).match(/class="ccat"/g)).toHaveLength(catalogue.countries.FR.collections);
    expect(html).toContain('href="/archive?country=br"');
  });
  it("Pages country matches in catalogue order and keeps the total past the last page", async () => {
    const names = catalogue.collections.filter(row => row.country === "US").map(row => row.english || row.original);
    const shown = (html: string) => [...results(html).matchAll(/class="cc-b"><b>(.*?)<\/b>/g)]
      .map(([, title]) => text(title).replaceAll("&quot;", '"'));
    const path = "/archive?country=us&catalogue_page=";
    const second = await request(path + 2);
    expect(shown(second)).toEqual(names.slice(20, 40));
    expect(second).toContain('rel="canonical" href="https://site.test/archive"');
    expect(second).toContain('rel="nofollow" href="/archive?country=us&amp;catalogue_page=1">Previous page</a>');
    expect(second).toContain('rel="nofollow" href="/archive?country=us&amp;catalogue_page=3">Next page</a>');
    expect(second).toContain('href="/archive?country=br"');
    expect(second).not.toContain('name="catalogue_page"');
    const last = Math.ceil(names.length / 20);
    const final = await request(path + last), past = await request(path + (last + 1));
    expect(shown(final)).toEqual(names.slice((last - 1) * 20));
    expect(shown(past)).toEqual([]);
    for (const html of [second, final, past]) expect(text(results(html))).toContain(names.length + " catalogued");
    for (const html of [final, past]) {
      expect(results(html)).toContain("Previous page");
      expect(results(html)).not.toContain("Next page");
    }
  });
  it("Catalogue and finished text links change only their own page", async () => {
    for (let i = 1; i <= 11; i++) await copy(i);
    await db.prepare("INSERT INTO passages (text, document, line, lang) SELECT 'UFO', document, 'p001-l1', 'original' FROM copies").run();
    await total(11);
    const path = "/archive?q=ufo&english=1&tag=a&tag=b&catalogue_page=2";
    const first = await request(path), second = await request(path + "&page=2");
    expect(first).toContain('href="/archive?q=ufo&amp;english=1&amp;tag=a&amp;tag=b&amp;catalogue_page=2&amp;page=2">Show 1 more document</a>');
    expect(ids(second)).toEqual(["d001"]);
    expect(second).toContain('rel="nofollow" href="/archive?q=ufo&amp;english=1&amp;tag=a&amp;tag=b&amp;catalogue_page=3&amp;page=2">Next page</a>');
    expect(results(second).match(/class="ccat"/g)).toHaveLength(20);
    expect(second).toContain('href="/archive?english=1&amp;q=ufo&amp;country=br"');
  });
  it("A failed totals read", async () => {
    await total(3, at - 301);
    expect(text(await request())).toContain("Totals last published:");
    expect(text(await request())).toContain("These totals are more than five minutes old.");
    await db.prepare("DROP TABLE totals").run();
    const html = await request(); expect(text(html)).toContain("— Finished count unavailable.");
    expect(html).toContain('href="/archive/br-an"'); expect(text(html)).toContain("Where the files are held");
    expect(html.match(/class="soon"/g)).toHaveLength(3);
  });
  it("B05 failed registry and finished reads show separate gaps", async () => {
    await db.prepare("DROP TABLE projects").run();
    expect(text(await request())).toContain("— Collection status unavailable.");
    await db.prepare("DROP TABLE copies").run();
    const words = text(await request());
    expect(words).toContain("— Finished documents unavailable."); expect(words).toContain("— Citation unavailable.");
  });
  it("A failed card list keeps the live count, published collection figures and newest citation", async () => {
    await copy(); await copy(2, { language: "en" }); await total(2);
    await progress({ documents_finished: 1, pages_known: 12, pages_finished: 1 });
    const prepare = db.prepare.bind(db);
    vi.spyOn(db, "prepare").mockImplementation(sql => prepare(sql.replace("AS card FROM picked", "AS card FROM missing_cards")));
    const html = await request("/archive?language=pt");
    expect(text(results(html))).toContain("1 document");
    expect(text(results(html))).toContain("— Finished documents unavailable.");
    expect(text(html)).toContain("Invented paper collection br-an · 1");
    expect(text(html)).toContain("br-an/paper/p002/l1 · commit aaaaaaa");
  });
  it("B21 a failed registry read leaves a gap in the collection heading", async () => {
    await db.prepare("DROP TABLE projects").run();
    const words = text(await request());
    expect(words).not.toContain("0 collections open for reading"); expect(words).toContain("— Collection status unavailable.");
  });
  it("B22 a registry language Intl rejects shows as written on Browse and the collection page", async () => {
    await db.prepare("UPDATE projects SET data = json_set(data, '$.language', 'pt_BR') WHERE id = 'br-an'").run();
    expect(text(await request())).toContain("pt_BR");
    expect(text(await request("/archive?by=collection"))).toContain("pt_BR");
    const response = await device(environment).get("/archive/br-an");
    expect(response.status).toBe(200); expect(text(await response.text())).toMatch(/ · pt_BR Finished /);
  });
  it("B06 collection totals enforce the 900 second boundary per field", async () => {
    await progress({ pages_known: 10, pages_finished: 2 }, at - 900);
    expect(text(await request())).toContain("2 of 10 pages published");
    await progress({ pages_known: 10, pages_finished: 2 }, at - 901);
    expect(text(await request())).toContain("— Collection progress unavailable.");
    await progress({ pages_known: 10 });
    expect(text(await request())).toContain("— Collection progress unavailable.");
    await progress({ pages_known: 0, pages_finished: 0 });
    expect(text(await request())).toContain("Links only. Read these files at the holder.");
  });
  it("B07 newest public copies page by fifty and never show held or copying documents", async () => {
    for (let n = 1; n <= 51; n++) await copy(n);
    await copy(52, { held: true }); await copy(53, { state: "copying" });
    await total(51);
    const html = await request();
    expect(ids(html)).toHaveLength(50);
    expect(ids(html).slice(0, 2)).toEqual(["d051", "d050"]);
    expect(ids(await request("/archive?page=2"))).toEqual(["d001"]);
    expect(html).toContain('href="/archive?page=2"');
  });
  it("B09 citation reads the first original line and keeps the full attribution", async () => {
    expect(text(await request())).toContain("Each published line has a permanent address.");
    await copy(); await copy(2, { held: true }); const html = await request();
    expect(text(html)).toContain("br-an/paper/p001/l1 · commit aaaaaaa");
    expect(html).toContain("Still Alone, br-an/paper/d001, br-an/paper/p001/l1, commit " + sha);
    expect(html).toContain("https://site.test/archive/br-an/paper/d001#p001-l1, CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/), Quoted as published.");
    expect(html).not.toContain("stamped 2026");
  });
  it("B10 stamp band distinguishes absent confirmed and failed reads", async () => {
    expect(text(await request())).toContain("No confirmed stamp yet.");
    await db.prepare(`INSERT INTO events (at, kind, action, idem_key, item, detail) VALUES (?, 'stamp', 'confirmed', 'proofs/2026-11-30/confirmed', 'proofs/2026-11-30', '{"height":123456}')`).bind(at).run();
    expect(text(await request())).toContain("At 02:30 UTC, with Bitcoin block 123,456 as of 2026-11-30.");
    await db.prepare("DROP TABLE events").run();
    expect(text(await request())).toContain("Stamped nightly. — Latest stamp unavailable.");
  });
  it("B11 cards keep written and sighting dates separate", async () => {
    await record(1);
    await db.prepare("UPDATE copies SET title='Invented title', printed_title='Invented subtitle'").run();
    const card = text(results(await request()));
    for (const word of ["Invented title", "Invented subtitle", "written 1950", "happened 1947-07", "Portuguese",
      "1 page", "Invented paper collection br-an", "Invented office", "Published"]) expect(card).toContain(word);
  });
  it("B12 Archive head is canonical and has compact parseable collection data", async () => {
    const title = 'Invented </script><b> & collection';
    await db.prepare("UPDATE projects SET data = ? WHERE id = 'br-an'").bind(JSON.stringify({ title, holder: "Invented office", language: "pt", holder_units: "12 pages" })).run();
    const html = await request("/archive?q=x&page=2");
    expect(html.match(/name="description"/g)).toHaveLength(1);
    expect(html).toContain('rel="canonical" href="https://site.test/archive"');
    const encoded = html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)![1];
    expect(encoded.length).toBeLessThan(1200);
    expect(JSON.parse(encoded)).toMatchObject({ "@type": ["CollectionPage", "DataCatalog"], name: "Archive" });
    const site = "https://site.test";
    expect(JSON.parse(encoded).dataset).toEqual([{ "@type": "Dataset", "@id": site + "/archive#catalogue", name: "Catalogue of government UFO and UAP collections",
      description: "871 collections in 63 countries and international bodies, with holder, languages, years and size.",
      url: site + "/archive", creator: { "@type": ["Organization", "ResearchProject"], "@id": site + "/#project", name: "Still Alone", url: site + "/" }, dateModified: catalogue.meta.made, isAccessibleForFree: true, license: "https://creativecommons.org/licenses/by/4.0/",
      distribution: [{ "@type": "DataDownload", encodingFormat: "text/csv", contentUrl: site + "/data/catalogue.csv" }] }]);
    expect(JSON.parse(encoded).dataset[0].description.length).toBeGreaterThan(50);
    expect(text(html)).toContain("871 collections in 63 countries and international bodies.");
    expect(html).toContain('<a href="/data/catalogue.csv">Download the catalogue (CSV)</a>');
    expect(encoded).not.toMatch(/[<>&]/);
    expect(html).toContain('content="871 collections of government UFO and UAP files from 63 countries and international bodies: who holds them, which are open for reading, and the text published so far."');
  });
  it("S01 word syntax is inert and bounded", () => {
    expect(searchWords('operacao OR *')).toBe('"operacao" AND "OR"');
    expect(searchWords('a I -- ¿? *')).toBe("");
    expect(searchWords('aa bb cc dd ee ff gg hh ii')).toBe('"aa" AND "bb" AND "cc" AND "dd" AND "ee" AND "ff" AND "gg" AND "hh"');
    expect(searchWords('"NEAR"')).toBe('"""NEAR"""');
  });
  it("S02 search folds accents and case but searches OR as a word", async () => {
    await copy();
    expect(text(await request("/archive?q=OPERACAO"))).toContain("1 passage in 1 document");
    expect(text(await request("/archive?q=operacao+OR+*"))).toContain("No finished passage");
    const prepare = vi.spyOn(db, "prepare"); await request("/archive?q=a+--+%C2%BF%3F");
    expect(prepare.mock.calls.filter(([sql]) => sql.includes("passages MATCH"))).toHaveLength(0);
  });
  it("S03 held unready and unpublished text never enters results or facets", async () => {
    await copy(1, { held: true, country: "xx" }); await copy(2, { state: "copying", country: "yy" });
    await db.prepare("INSERT INTO passages (text, document, line, lang) VALUES ('Colares invented secret', 'br-an/unpublished/d001', 'p001-l1', 'original')").run();
    const result = await searchArchive(db, new URL("https://site.test/archive?q=operacao"));
    expect(result.hits).toEqual([]); expect(result.documents).toEqual([]);
    const html = await request("/archive?q=Colares");
    expect(html).not.toContain("invented secret");
    expect(html).not.toContain('class="dcard"');
  });
  it("S04 capped hits determine facets newest order grouping and paging", async () => {
    for (let n = 1; n <= 12; n++) await copy(n, { country: n === 1 ? "xx" : "br" });
    await db.prepare(`INSERT INTO passages (text, document, line, lang) SELECT 'Operação invented', 'br-an/paper/d012', 'p012-l' || value, 'original'
      FROM json_each(?)`).bind(JSON.stringify(Array.from({ length: 2050 }, (_, i) => i + 2))).run();
    const capped = await searchArchive(db, new URL("https://site.test/archive?q=operacao"));
    expect(capped.hits).toHaveLength(2000); expect(capped.documents).toHaveLength(1);
    expect(capped.hits[0].line).toBe("p012-l2051");
    expect(capped.hits.every(hit => hit.document.endsWith("d012"))).toBe(true);
    expect([...capped.facets.country]).toEqual([["br", 1]]);
    expect(text(await request("/archive?q=operacao"))).toContain("Showing the newest 2,000 matching passages.");
    await db.prepare("DELETE FROM passages WHERE rowid > 12").run();
    const get = vi.spyOn(environment.SCANS, "get");
    const first = await request("/archive?q=operacao"); const second = await request("/archive?q=operacao&page=2");
    expect(first.match(/class="rs-card"/g)).toHaveLength(10); expect(second.match(/class="rs-card"/g)).toHaveLength(2);
    expect(text(first)).toContain("Show 2 more documents"); expect(second.indexOf("d002")).toBeLessThan(second.indexOf("d001"));
    // One citation read and ten pair reads on page one; one citation and two pairs on page two.
    expect(get.mock.calls).toHaveLength(14);
  });
  it("Only visible results read the first shown thumbnail and count all pages", async () => {
    for (let n = 1; n <= 11; n++) await copy(n);
    await db.prepare(`INSERT INTO units (id, collection, document, file, state, opened_at, changed_at, holder_page, scan_use, scan_small_sha256)
      VALUES ('late', 'br-an', 'br-an/paper/d001', 'br-an/paper', 'finished', 0, 0, 5, 'shown', ?),
             ('early', 'br-an', 'br-an/paper/d001', 'br-an/paper', 'finished', 0, 0, 2, 'shown', ?)`)
      .bind("b".repeat(64), "a".repeat(64)).run();
    const search = await searchArchive(db, new URL("https://site.test/archive?q=operacao&page=2"));
    expect(search.shown).toEqual(["br-an/paper/d001"]);
    expect(search.metadata.size).toBe(11);
    expect([...search.metadata.values()].filter(row => row.card !== null).map(row => JSON.parse(row.card!)))
      .toEqual([[3, "early", "a".repeat(64)]]);
  });

  it("English originals with a region have no translation switch or language count inferred from the collection", async () => {
    await copy(1, { language: "en-GB" });
    const html = await request("/archive?q=operacao");
    const cards = results(html);
    expect(cards).toContain("English original");
    expect(cards).toContain('data-text="original" lang="en-GB"');
    expect(cards).not.toMatch(/data-text="en"|Language of the text|Text unavailable/);
    expect(html).toContain('value="pt">Portuguese</option>');
    expect(ids(await request("/archive?language=pt"))).toEqual([]);
  });

  it("S05 snippets escape markup and pairs come from the checked copy", async () => {
    await copy(); const html = await request("/archive?q=operacao");
    expect(html).toContain("<mark>Operação</mark>"); expect(html).toContain("&lt;b&gt;invented&lt;/b&gt;");
    expect(html).not.toContain("<b>invented</b>"); expect(html).toContain("Invented English pair");
    await db.prepare("INSERT INTO passages (text, document, line, lang) VALUES ('Invented English pair', 'br-an/paper/d001', 'p001-l1-l2', 'en')").run();
    expect(await request("/archive?q=English")).toContain("Operação Prato &lt;b&gt;invented&lt;/b&gt;");
  });
  it("S06 filters apply before the cap and keep failed reads as gaps", async () => {
    await copy(); await copy(2, { country: "es", language: "es" });
    await db.prepare("UPDATE copies SET english = 0 WHERE document = 'br-an/paper/d002'").run();
    expect((await searchArchive(db, new URL("https://site.test/archive?q=operacao&country=br&collection=br-an&language=pt&english=1"))).documents).toEqual(["br-an/paper/d001"]);
    expect((await searchArchive(db, new URL("https://site.test/archive?q=operacao&english=1"))).documents).toEqual(["br-an/paper/d001"]);
    await db.prepare("DROP TABLE passages").run();
    expect(text(await request("/archive?q=operacao"))).toContain("— Search unavailable. Try again.");
  });
  it("S12 filters and rights apply within the newest 20,000 matching passages", async () => {
    await copy(); await copy(2, { country: "es", language: "es" });
    const url = new URL("https://site.test/archive?q=operacao&country=br");
    expect((await searchArchive(db, url)).documents).toEqual(["br-an/paper/d001"]);
    await db.prepare(`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 20000)
      INSERT INTO passages (text, document, line, lang) SELECT 'operacao newer', 'br-an/paper/d002', 'p002-l1', 'original' FROM n`).run();
    expect((await searchArchive(db, url)).documents).toEqual([]);
    expect((await searchArchive(db, new URL("https://site.test/archive?q=operacao"))).hits).toHaveLength(2000);
  });
  it("S15 a full search window says older passages are left out instead of saying nothing is finished", async () => {
    await copy(); await copy(2, { country: "es", language: "es" });
    expect((await searchArchive(db, new URL("https://site.test/archive?q=operacao&country=br"))).full).toBe(false);
    await db.prepare(`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 20000)
      INSERT INTO passages (text, document, line, lang) SELECT 'operacao newer', 'br-an/paper/d002', 'p002-l1', 'original' FROM n`).run();
    const words = text(await request("/archive?q=operacao&country=br"));
    expect(words).toContain("No match for ‘operacao’ in the newest 20,000 matching passages.");
    expect(words).toContain("Only the newest 20,000 matching passages are searched; older ones are left out.");
    expect(words).not.toContain("Nothing in the finished text yet.");
  });
  it("S07 coverage stops before a pending E6 and accepts a failed copy", async () => {
    expect(await searchCoverage(db)).toContain("Waiting for the first search update.");
    await copy(1, { time: 1793491200 }); const pending = await copy(2, { state: "copying", time: 1793577600 }); await copy(3, { time: 1793664000 });
    let words = text(await request("/archive?q=missing"));
    expect(words).toContain("Search covers changes up to 2026-11-01."); expect(words).toContain("Search is being updated.");
    await db.prepare("UPDATE copies SET state = 'failed' WHERE document = ?").bind(pending).run();
    words = text(await request("/archive?q=missing")); expect(words).not.toContain("Search is being updated.");
    expect(words).toContain("Search covers changes up to 2026-11-03.");
    await db.prepare("INSERT INTO job_runs (job, last_attempt, outcome) VALUES ('copies', 1, 'failed')").run();
    expect(text(await request("/archive?q=missing"))).toContain("— Search update failed.");
    await db.prepare("DROP TABLE job_runs").run();
    expect(text(await request("/archive?q=missing"))).toContain("— Search coverage unavailable.");
  });
  it("S08 no match stays in the card column with checked examples only", async () => {
    expect(text(await request("/archive?q=zzzzzz"))).toContain("No matching collections.");
    await copy(); await total(1);
    const checked = { name: "Invented case", year: "1977", query: "invented case", collections: ["br-an"], checked: "2026-12-04" };
    const mutable = cases as typeof checked[];
    const html = await request("/archive?q=absent");
    expect(html).toMatch(/class="rs-list"[^>]*><div class="rs-none"/);
    expect(text(html)).toContain("The search reads the 1 finished documents only"); expect(html).not.toContain('class="sx-try"');
    mutable.push(checked, { ...checked, name: "Unchecked case", checked: "" });
    try {
      const examples = await request("/archive?q=absent");
      expect(examples).toContain('href="/archive?q=invented+case"'); expect(examples).not.toContain("Unchecked case");
    } finally { mutable.splice(-2); }
  });

  it("B13 shown thumbnails use the small digest and first shown page", async () => {
    await copy(1, { language: "en" });
    await db.prepare("UPDATE units SET scan_use = 'shown', scan_small_sha256 = ? WHERE document = 'br-an/paper/d001'").bind("b".repeat(64)).run();
    const staging = await request();
    expect(staging).not.toContain("/archive/_scan?"); expect(text(staging)).toContain("Sign in with a test account to see this scan.");
    const html = await (await device(Object.assign({}, environment, { ENVIRONMENT: "production" })).get("/archive")).text();
    expect(html).toContain("size=small&amp;v=" + "b".repeat(64));
    expect(html).toMatch(/<img[^>]*width="280"[^>]*height="204"[^>]*loading="lazy"/);
    expect(text(html)).toContain("English");
  });
  it("B15 written ranges select dated finished copies", async () => {
    await copy(1, { date: "1977-10-12" }); await copy(2, { date: "1980" }); await copy(3);
    const html = await request("/archive?by=year&from=1977&to=1977");
    const shelf = results(html);
    expect(shelf).toContain("d001"); expect(shelf).not.toContain("d002"); expect(shelf).not.toContain("d003");

  });
  it("B14 citation stamp uses the confirmed night and scheduled UTC time", async () => {
    const document = await copy();
    const file = document + ".md", digest = "b".repeat(64);
    await db.prepare("INSERT INTO stamp_files (night, path, sha256) VALUES ('2026-11-30', ?, ?)").bind(file, digest).run();
    await db.prepare(`INSERT INTO events (at, kind, action, idem_key, item, detail) VALUES (?, 'stamp', 'written', '2026-11-30/written', '2026-11-30', '{"submitted_at":1}')`).bind(at).run();
    await db.prepare(`INSERT INTO events (at, kind, action, idem_key, item, detail) VALUES (?, 'stamp', 'confirmed', '2026-11-30/confirmed', '2026-11-30', '{"height":123456,"block_time":1,"block_time_source":"invented"}')`).bind(at).run();
    expect(text(await request())).toContain("stamped 2026-11-30 02:30 UTC");
  });
  it("S10 missing pair text is a gap and a document shows at most three hits", async () => {
    await copy();
    await db.prepare(`INSERT INTO passages (text, document, line, lang) SELECT 'Operação invented', 'br-an/paper/d001', 'p001-l' || value, 'original' FROM json_each('[2,3,4,5]')`).run();
    await environment.SCANS.delete("published/br-an/paper/d001/r1.json");
    const html = await request("/archive?q=operacao");
    expect(text(html)).toContain("— Text unavailable.");
    expect(text(html)).toContain("2 more passages in this document");
    expect(html.match(/class="ref"/g)).toHaveLength(3);
  });

  it("B16 search filters submit without scripts and preserve the selected year range", async () => {
    await copy(1, { date: "1977-10-12" });
    const html = await request("/archive?q=operacao&from=1977&to=1977&english=1");
    expect(html).toMatch(/<form action="\/archive" method="get"[^>]*role="search"/);
    expect(html).toMatch(/<button[^>]*type="submit"[^>]*aria-label="Search the finished text"/);
    expect(html).toContain('name="from" value="1977"'); expect(html).toContain('name="to" value="1977"');
    expect(html).toMatch(/name="english"[^>]*checked/);
    expect(html).not.toContain("Kind of page");
  });

  it("B17 new tags use the earliest file and the atlas and holder bar use sourced counts", async () => {
    await db.prepare("INSERT INTO files (id, collection, opened_at) VALUES ('br-an/paper', 'br-an', ?)").bind(at - 60).run();
    const html = await request();
    expect(html).toContain('class="chip">new</span>');
    expect(text(html)).toContain(`${catalogue.meta.primaries} collections · ${Object.keys(catalogue.countries).filter(code => code !== "INT").length} countries · international bodies · 1 open now`);
    expect(html.match(/class="hseg"/g)).toHaveLength(9);
    expect(html.match(/class="ct-row"/g)).toHaveLength(10);
    expect(html).toContain(`href="${tileSprite}#art-tile-br-an"`);
    expect(tiles).toContain(".grn{fill:var(--grain-ink)}");
    const brazil = tiles.split('<symbol id="art-tile-br-an"')[1].split("</symbol>")[0];
    expect(brazil).toContain('class="grn" filter="url(#art-def-grain)"');
    await db.prepare("INSERT INTO files (id, collection, opened_at) VALUES ('br-an/older', 'br-an', ?)").bind(at - 15 * 86400).run();
    expect(await request()).not.toContain('class="chip">new</span>');
    expect(text(await request())).not.toContain("Text only");
    await progress({ pages_scan_shown: 0 }); expect(text(await request())).toContain("Text only");
    await progress({ pages_scan_shown: 4 }); expect(text(await request())).not.toContain("Text only");
  });

  it("B18 empty open rows and failed text retain their own places", async () => {
    await db.prepare("UPDATE projects SET state = 'draft'").run();
    expect(text(await request())).toContain("No collections are open yet.");
    await db.prepare("UPDATE projects SET state = 'paused'").run();
    await copy();
    const html = await request();
    expect(text(html)).toContain("Published");
    expect(html).toContain(`<title>Brazil, ${catalogue.countries.BR.collections} collections catalogued.</title>`);
    await environment.SCANS.delete("published/br-an/paper/d001/r1.json");
    expect(text(await request())).toContain("— Citation unavailable.");
  });

  it("B19 a paused collection stays listed but is not counted as open or stamped Open", async () => {
    await total(0); await project("us-records", "paused");
    const html = await request(), words = text(html);
    expect(words).toContain("1 collection open for reading.");
    expect(words).toContain("international bodies · 1 open now");
    expect(words).toMatch(/1 open · [\d,]+ catalogued/);
    expect(html).toContain("Brazil, " + catalogue.countries.BR.collections + " collections catalogued. 1 open now.");
    expect(html).toContain("United States, " + catalogue.countries.US.collections + " collections catalogued.</title>");
    const cards = html.split('class="ocard"').slice(1).map(card => card.split("</a>")[0]);
    expect(cards).toHaveLength(2);
    const paused = cards.find(card => card.includes("us-records"))!, open = cards.find(card => card.includes("br-an"))!;
    expect(paused).toContain('class="chip">Paused</span>'); expect(paused).not.toContain("pill-open");
    expect(open).toContain('class="pill-open"'); expect(open).not.toContain("Paused");
  });
  it("B20 a collection moved back to draft takes its documents off the shelf, the facets and the results", async () => {
    await copy();
    expect(text(await request())).toContain("Published");
    expect(text(await request("/archive?q=prato"))).toContain("1 passage in 1 document");
    await db.prepare("UPDATE projects SET state = 'draft' WHERE id = 'br-an'").run();
    const browse = await request();
    expect(text(browse)).not.toContain("Published"); expect(text(browse)).toContain("Documents appear here as they are published.");
    expect(browse).not.toContain('href="/archive/br-an/paper/d001"');
    const results = await request("/archive?q=prato");
    expect(text(results)).toContain("Search covers collection names, holders and countries until then."); expect(results).not.toContain('href="/archive/br-an/paper/d001"');
  });
  it("S11 year facets count capped passages and paired ranges retain every original line", async () => {
    const document = await copy(1, { date: "1977-10-12" });
    await db.prepare("INSERT INTO passages (text, document, line, lang) VALUES ('Operacao invented pair', ?, 'p001-l1-l2', 'en')").bind(document).run();
    const result = await searchArchive(db, new URL("https://site.test/archive?q=operacao"));
    expect([...result.facets.year]).toEqual([["1977", 2]]);
    await environment.SCANS.put(`published/${document}/r1.json`, JSON.stringify({ document, revision: 1, files: {
      "d001.md": "=== p001 ===\nInvented first  <!-- l1 -->\nInvented second  <!-- l2 -->\n",
      "d001.en.md": "=== p001 ===\n<!-- l1-l2 -->\nInvented English pair\n",
    } }));
    const html = await request("/archive?q=pair");
    expect(html).toContain("Invented first\nInvented second");
    expect(html).toContain('class="g-year"');
    expect(text(await request("/archive?q=operacao&from=1980"))).toContain("No finished passage");
  });

  it("B19 stamp band calls the current UTC night today", async () => {
    const night = new Date(at * 1000).toISOString().slice(0, 10);
    await db.prepare("INSERT INTO events (at, kind, action, idem_key, item, detail) VALUES (?, 'stamp', 'confirmed', 'invented-current-stamp', ?, '{\"height\":123456}')").bind(at, night).run();
    expect(text(await request())).toContain("At 02:30 UTC, with Bitcoin block 123,456 as of today.");
  });

});

// Separate regressions for the checked-copy boundaries not exercised by display scans.
describe("Archive search read contract", () => {
  it("S09 an empty expression performs no match and facets stay empty", async () => {
    const prepare = vi.spyOn(db, "prepare");
    try {
      const result = await searchArchive(db, new URL("https://site.test/archive?q=--+%C2%BF%3F"));
      expect(result.facets.country.size).toBe(0);
      expect(prepare.mock.calls).toHaveLength(0);
    } finally { prepare.mockRestore(); }
  });
});

// Piece 7: the conductor runs these tests in the Workers pool.
describe("Archive collection, file and document states", () => {
  const at = 1_800_000_000, collection = "br-paper", file = collection + "/slips", document = file + "/d001";
  let environment: ReturnType<typeof testEnv>;
  const plain = (value: string) => value.replace(/<[^>]*>/g, " ").replace(/&#39;|&#x27;/g, "'").replace(/\s+/g, " ");
  const get = (suffix = "") => device(environment).get("/archive/" + collection + suffix);
  async function unit(n = 1, doc = document, state = "not_started") {
    await db.prepare(`INSERT INTO units (id, collection, file, document, holder_page, state, text_use, scan_use, opened_at, changed_at)
      VALUES (?, ?, ?, ?, ?, ?, 'publish', 'shown', 1, 2)`)
      .bind(file + "/p" + String(n).padStart(3, "0"), collection, file, doc, n, state).run();
  }
  async function publication(state: string) {
    await db.prepare(`INSERT INTO publications (document, revision, file, repository, branch, files, state, opened_at)
      VALUES (?, 1, ?, 'invented/archive', 'publish/invented', '{}', ?, 3)`)
      .bind(document, file, state).run();
  }
  async function finished(doc = document, time = at) {
    await db.prepare(`INSERT INTO events (at, kind, action, idem_key, collection, document, ref, detail)
      VALUES (?, 'finished', 'published', ?, ?, ?, ?, '{"pr":1}')`)
      .bind(time, `publication:${doc}:1`, collection, doc, "a".repeat(40)).run();
  }
  async function progress(data: object, time = at) {
    await db.prepare("CREATE TABLE IF NOT EXISTS collection_totals (collection TEXT PRIMARY KEY, as_of INTEGER NOT NULL, data TEXT NOT NULL)").run();
    await db.prepare("INSERT OR REPLACE INTO collection_totals VALUES (?, ?, ?)").bind(collection, time, JSON.stringify(data)).run();
  }
  const totals = { pages_known: 10, pages_read_once: 0, pages_read_twice: 0, pages_settled: 0, pages_to_read: 10,
    pages_translated: 0, lines_open: 0, lines_waiting: 0, documents_known: 2, documents_finished: 0 };
  beforeEach(async () => {
    environment = testEnv();
    vi.spyOn(Date, "now").mockReturnValue(at * 1000);
    vi.spyOn(globalThis, "fetch").mockImplementation(() => { throw new Error("Unexpected outbound request"); });
    await db.prepare(`INSERT INTO projects (id, kind, state, data, "commit", changed_at)
      VALUES (?, 'collection', 'open', ?, 'fixture', 0)`).bind(collection,
      JSON.stringify({ title: "Invented slips", holder: "Invented office", language: "pt", holder_units: "10 pages" })).run();
    await db.prepare("INSERT INTO files (id, collection, opened_at, cut_at) VALUES (?, ?, 1, 2)").bind(file, collection).run();
  });
  afterEach(() => vi.restoreAllMocks());

  it("a credit shows on the collection, file and document pages, with its address as a link, and nowhere without one", async () => {
    await unit();
    for (const page of ["", "/slips", "/slips/d001"]) expect(await (await get(page)).text()).not.toMatch(/Credit:|<dt>Credit/);
    await db.prepare("UPDATE projects SET data = json_set(data, '$.credit', ?) WHERE id = ?")
      .bind("Courtesy of <Invented> society (https://example.org/slips?a=1&b=2).", collection).run();
    for (const page of ["", "/slips", "/slips/d001"]) {
      expect(await (await get(page)).text(), page).toContain((page.endsWith("d001") ? '<p class="wait-line"><span>Credit: ' : "<dt>Credit</dt><dd>")
        + 'Courtesy of &lt;Invented&gt; society (<a href="https://example.org/slips?a=1&amp;b=2">https://example.org/slips?a=1&amp;b=2</a>).');
    }
  });

  it("S01 D-5 state order agrees between one document and its file", async () => {
    vi.spyOn(awardRates, "pointsPerUnit").mockReturnValue(37);
    await unit();
    await db.prepare(`INSERT INTO events (at, kind, action, idem_key, document, ref, detail)
      VALUES (1, 'work', 'reading', 'invented-order-reading', ?, ?, ?)` )
      .bind(document, "c".repeat(40), JSON.stringify({ text: "Private order reading", handle: "order-reader" })).run();
    const check = async (state: string, message: string) => {
      const individual = await documentState(db, document);
      const grouped = await fileDocuments(db, file);
      expect(individual.state).toBe(state); expect(individual.message).toBe(message);
      expect(grouped?.documents[0]).toEqual(individual);
      const html = await (await get("/slips")).text();
      expect(html).not.toContain("Private order reading"); expect(html).not.toContain("order-reader");
      expect(html).not.toMatch(/[a-f0-9]{40}/);
    };
    await check("not_started", "No agent has read this yet");
    const fresh = await documentState(db, document);
    expect(fresh.agent).toContain(`${pointsPerUnit("reading")} points a page.`);
    await db.prepare("INSERT INTO recuts VALUES (?, ?, 1)").bind(document, file).run();
    expect((await documentState(db, document)).agent).toBeNull();
    await db.prepare("DELETE FROM recuts").run();
    expect(fresh.agent).toContain("The scan is here; the text is not.");
    await db.prepare("UPDATE units SET scan_use = 'none'").run();
    expect((await documentState(db, document)).agent).not.toContain("The scan is here");
    await db.prepare("UPDATE units SET state = 'read_once'").run();
    await check("read_once", "Waiting for a second reading.");
    expect((await documentState(db, document)).chip).toBe("Being read");
    await unit(2); await check("reading", "Reading is in progress.");
    await db.prepare("INSERT INTO lines (id, unit, status, opened_at) VALUES ('invented-line', ?, 'open', 4)").bind(file + "/p001").run();
    await check("reading", "Reading is in progress.");
    expect((await documentState(db, document)).review).toBeNull();
    expect((await documentState(db, document)).person).toBeNull();
    await thirdChecked(file + "/p001");
    await check("settling", "Being settled: 1 line waiting");
    expect((await documentState(db, document)).review).toBe("/review/line?document=" + encodeURIComponent(document));
    await db.prepare("UPDATE projects SET state = 'paused'").run();
    await check("paused", "This collection is paused.");
    const paused = await documentState(db, document);
    expect(paused.chip).toBe("Being settled: 1 line waiting");
    expect(paused.review).toBeNull(); expect(paused.agent).toBeNull();
    await db.prepare("UPDATE lines SET status = 'decided'").run();
    await db.prepare("UPDATE units SET settled_at = 5, state = 'read_twice'").run();
    await check("settled_paused", "The original has been settled. This collection is paused.");
    await db.prepare("UPDATE projects SET state = 'open'").run();
    await db.prepare("UPDATE files SET cut_at = NULL").run();
    await check("recut", "The original has been settled. Waiting for the file to be divided again.");
    await db.prepare("UPDATE files SET cut_at = 2").run();
    await db.prepare("INSERT INTO recuts VALUES (?, ?, 1)").bind(document, file).run();
    await check("recut", "The original has been settled. Waiting for the file to be divided again.");
    await db.prepare("DELETE FROM recuts").run();
    await check("english_pending", "The original has been settled. English is pending.");
    expect((await documentState(db, document)).chip).toBe("English pending");
    await db.prepare(`UPDATE projects SET data = json_set(data, '$.language', 'en')`).run();
    await check("queued", "Waiting to be published.");
    await publication("open");
    await db.prepare("UPDATE projects SET state = 'paused'").run();
    await db.prepare("UPDATE files SET cut_at = NULL").run();
    await check("publishing", "Publication in progress.");
    await db.prepare("UPDATE publications SET state = 'failed'").run();
    await check("stopped", "Publication stopped. The operator will check it.");
    await finished();
    await check("published", "— Published text unavailable.");
    await db.prepare("UPDATE units SET text_use = 'held' WHERE holder_page = 2").run();
    await check("held", "Held back: not shown on this site");
    expect((await documentState(db, document)).found).toBe(false);
    const html = await (await get("/slips")).text();
    expect(html).toContain("Held back: not shown on this site");
    expect(html).not.toContain('href="/archive/' + document + '"');
  });

  it("S02 unknown, d000, failed reads and unmatched states stay distinct", async () => {
    expect((await documentState(db, document)).state).toBe("not_found");
    await unit(1, file + "/d000");
    expect((await documentState(db, file + "/d000")).found).toBe(false);
    await db.prepare("UPDATE units SET document = ?, state = 'waiting'").bind(document).run();
    expect((await documentState(db, document)).state).toBe("unavailable");
    const prepare = db.prepare.bind(db);
    vi.spyOn(db, "prepare").mockImplementation(sql => {
      if (sql.includes("FROM events")) throw new Error("Invented database failure");
      return prepare(sql);
    });
    expect((await documentState(db, document)).message).toBe("— Document status unavailable.");
  });

  it("S03 file pages keep unpublished text and identities out of raw HTML", async () => {
    await unit();
    await db.prepare(`INSERT INTO events (at, kind, action, idem_key, document, ref, detail)
      VALUES (1, 'work', 'reading', 'invented-private-reading', ?, ?, ?)`)
      .bind(document, "b".repeat(40), JSON.stringify({ text: "Private invented reading", handle: "private-reader" })).run();
    for (const state of ["not_started", "read_once", "read_twice", "waiting"]) {
      await db.prepare("UPDATE units SET state = ?").bind(state).run();
      for (const response of [await get(), await get("/slips")]) {
        expect(response.status).toBe(200);
        const html = await response.text();
        expect(html).not.toContain("Private invented reading"); expect(html).not.toContain("private-reader");
        expect(html).not.toMatch(/[a-f0-9]{40}/); expect(html).not.toContain("Co-authored-by");
      }
    }
    expect((await get("/slips/d000")).status).toBe(404);
    expect((await get("/slips/missing")).status).toBe(404);
  });

  it("S04 progress uses fresh fields, preserves zero and gaps missing document counts", async () => {
    await progress(totals);
    let words = plain(await (await get()).text());
    expect(words).toContain("Open: 0% settled"); expect(words).toContain("Finished 0 of 2 documents");
    expect(words).toContain("0 lines waiting · 10 pages to read"); expect(words).toContain("Join");
    await progress({ ...totals, lines_open: 12, lines_waiting: 3 });
    words = plain(await (await get()).text());
    expect(words).toContain("3 lines waiting · 10 pages to read");
    expect(words).not.toContain("12 lines waiting");
    await progress({ ...totals, documents_known: undefined, documents_finished: undefined });
    words = plain(await (await get()).text());
    expect(words).not.toContain("Finished 0 of"); expect(words).toContain("— Collection progress unavailable.");
    await progress({ ...totals, pages_settled: 3 });
    await db.prepare("UPDATE projects SET state = 'paused'").run();
    words = plain(await (await get()).text());
    expect(words).toContain("This collection is paused."); expect(words).toContain("30%"); expect(words).not.toContain("Join");
  });

  it("S04 a collection with no document shows no finished count", async () => {
    await progress({ ...totals, documents_known: 0, documents_finished: 0 });
    const words = plain(await (await get()).text());
    expect(words).not.toContain("Finished 0"); expect(words).not.toContain("of 0 documents");
  });

  it("S04 an open collection whose every page is held links to the holder instead of counting", async () => {
    await progress({ ...totals, documents_known: 0, documents_finished: 0, pages_known: 0, pages_read_once: 0, pages_read_twice: 0, pages_settled: 0, pages_to_read: 0 });
    const words = plain(await (await get()).text());
    expect(words).toContain("Links only"); expect(words).toContain("Read these files at the holder.");
    expect(words).not.toContain("0% settled"); expect(words).not.toContain("Join");
    await db.prepare(`INSERT INTO projects (id, kind, state, data, "commit", changed_at)
      SELECT 'jp-defence', kind, state, data, "commit", changed_at FROM projects WHERE id = 'br-paper'`).run();
    await db.prepare("INSERT INTO collection_totals (collection, as_of, data) SELECT 'jp-defence', as_of, data FROM collection_totals WHERE collection = 'br-paper'").run();
    expect(await (await device(environment).get("/archive/jp-defence")).text())
      .toContain('href="https://www.mod.go.jp/j/press/kisha/2020/0915a.html">Open the holder');
  });

  it("S05 missing table, missing row, missing field and stale progress are gaps", async () => {
    await db.prepare("DROP TABLE IF EXISTS collection_totals").run();
    expect(plain(await (await get()).text())).toContain("— Collection progress unavailable.");
    await progress(totals, at - 901);
    const stale = plain(await (await get()).text());
    expect(stale).toContain("— Collection progress unavailable."); expect(stale).not.toContain("Open: 0% settled");
    await db.prepare("DELETE FROM collection_totals").run();
    expect(plain(await (await get()).text())).toContain("— Collection progress unavailable.");
    await progress({ ...totals, pages_settled: undefined });
    expect(plain(await (await get()).text())).not.toContain("Open: 0% settled");
    await progress(totals, at - 900);
    expect(plain(await (await get()).text())).toContain("Open: 0% settled");
  });

  it("199 of 200 settled pages stay below 100% and only a fully published file is Finished", async () => {
    await db.prepare(`INSERT INTO units (id, collection, file, document, holder_page, state, text_use, scan_use, opened_at, changed_at, settled_at)
      WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 200)
      SELECT ?1 || '/p' || i, ?2, ?1, ?1 || CASE WHEN i < 200 THEN '/d001' ELSE '/d002' END,
        i, 'read_twice', 'publish', 'shown', 1, 2, CASE WHEN i < 200 THEN 3 END FROM n`).bind(file, collection).run();
    await progress({ ...totals, pages_known: 200, pages_settled: 199 });
    const state = async () => plain((await (await get()).text()).split('data-label="State"')[1].split("</td>")[0]);
    expect(await state()).toContain("In progress · 99%");
    expect(plain(await (await get()).text())).toContain("Open: 99% settled");
    await db.prepare("UPDATE units SET settled_at = 3 WHERE holder_page = 200").run();
    expect(await state()).toContain("All lines settled");
    await finished();
    expect(await state()).toContain("All lines settled");
    await finished(file + "/d002");
    expect(await state()).toContain("Finished");
  });

  it("A file keeps its reference and marks an agent's title until every page is held", async () => {
    await unit(); await unit(2);
    await db.prepare("INSERT INTO file_titles (file, collection, title, source) VALUES (?, ?, 'A slip of paper', 'agent')").bind(file, collection).run();
    await db.prepare("UPDATE units SET text_use = 'held' WHERE holder_page = 1").run();
    const list = await (await get("?find=other")).text();
    expect(list).not.toContain("Did anyone see something");
    expect(list).toContain('href="/archive/br-paper/slips">A slip of paper</a>');
    expect(plain(list)).toContain("slips · Agent's title");
    const html = await (await get("/slips")).text();
    expect(html).toContain('<span aria-current="page">A slip of paper</span>');
    expect(html).toContain("<h1>A slip of paper</h1>");
    expect(html).toContain('<dt>File</dt><dd class="mono">slips</dd>');
    expect(html).toContain("Title written by an agent.");
    await db.prepare("UPDATE units SET text_use = 'held'").run();
    for (const suffix of ["", "/slips"]) expect(await (await get(suffix)).text()).not.toMatch(/A slip of paper|Title written by/);
    await db.prepare("DROP TABLE file_titles").run();
    expect(await (await get()).text()).toContain('href="/archive/br-paper/slips">br-paper/slips</a>');
    expect(await (await get("/slips")).text()).toContain("<h1>slips</h1>");
  });

  it("Blue Book links use indexed ranges in reference order and title searches take wildcards literally", async () => {
    await db.prepare("UPDATE projects SET id = 'us-bluebook'").run();
    await db.prepare(`INSERT INTO files (id, collection, opened_at)
      WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 9)
      SELECT 'us-bluebook/' || i, 'us-bluebook', 1 FROM n`).run();
    await db.prepare(`INSERT INTO file_titles SELECT id, collection,
      CASE WHEN id = 'us-bluebook/9' THEN 'Roswell 10%_off' ELSE 'Roswell' END, 'catalogue', 'NM', 1952
      FROM files WHERE collection = 'us-bluebook'`).run();
    const read = async (query: string) => (await device(environment).get("/archive/us-bluebook?" + query)).text();
    const prepare = vi.spyOn(db, "prepare");
    for (const [key, value, heading] of [["state", "NM", "9 files from New Mexico"], ["year", "1952", "9 files from 1952"]]) {
      prepare.mockClear();
      const html = await read(key + "=" + value);
      expect(html).toContain(heading);
      expect(html).toContain('rel="canonical" href="https://site.test/archive/us-bluebook"');
      expect(html).toContain("Show all files");
      expect(html).toContain(`?page=2&amp;dir=asc&amp;${key}=${value}`);
      expect(html).toContain(`?page=1&amp;dir=desc&amp;${key}=${value}`);
      expect(html).toContain('aria-label="New Mexico, 232 files"');
      expect(html).toContain('aria-label="1952, 575 files"');
      expect(html.match(/href="\?state=/g)).toHaveLength(51);
      expect(html.match(/href="\?year=/g)).toHaveLength(23);
      expect(plain(html)).not.toContain("Agent's title");
      expect(new TextEncoder().encode(html).length).toBeLessThan(120_000);
      const sql = prepare.mock.calls.find(([q]) => q.includes("WITH selected"))![0];
      const plan = await db.prepare("EXPLAIN QUERY PLAN " + sql).bind("us-bluebook", value, 0).all<{ detail: string }>();
      expect(plan.results.map(r => r.detail).join("\n")).toContain(`file_titles_${key} (collection=? AND ${key}=?)`);
    }
    expect(await read("state=nm&dir=desc")).toContain("Roswell 10%_off");
    const next = await read("find=roswell&page=2");
    expect(next).toContain("Roswell 10%_off");
    expect(next).toContain("?page=1&amp;dir=asc&amp;find=roswell");
    expect(await read("find=ROSWELL")).toContain("9 files matching “ROSWELL”");
    expect(await read("find=%25_")).toContain("1 file matching “%_”");
    expect(await read("find=x&state=XY&year=1970")).toContain('<h2 id="flH">Files</h2>');
    expect(await read("find=" + "a".repeat(61))).not.toContain("Show all files");
    await db.prepare(`INSERT INTO units (id, collection, file, document, holder_page, state, text_use, opened_at, changed_at)
      VALUES ('us-bluebook/9/p001', 'us-bluebook', 'us-bluebook/9', 'us-bluebook/9/d000', 1, 'not_started', 'held', 1, 2)`).run();
    expect(await read("find=%25_")).toContain("0 files matching");
    for (const query of ["state=NM", "year=1952"]) {
      const shown = await read(query + "&dir=desc");
      expect(shown).toContain("8 files from"); expect(shown).not.toContain("us-bluebook/9");
    }
    await db.prepare("DROP TABLE file_titles").run();
    const fallback = await read("state=NM");
    expect(fallback).toContain('href="/archive/us-bluebook/1">us-bluebook/1</a>');
    expect(fallback).not.toContain("Did anyone see something");
  });

  it("S06 files page eight references only, with paging and local sort controls", async () => {
    await unit();
    for (let n = 9; n >= 1; n--) await db.prepare("INSERT INTO files (id, collection, opened_at, cut_at) VALUES (?, ?, 1, 2)")
      .bind(collection + "/paper-" + n, collection).run();
    const html = await (await get("?sort=pages")).text();
    const table = html.slice(html.indexOf('id="fileTable"'), html.indexOf("</table>"));
    expect(table).not.toContain("paper-9"); expect(table).not.toContain("/slips");
    expect(table.indexOf("paper-1")).toBeLessThan(table.indexOf("paper-2"));
    expect(table.match(/<tr class="row"/g)).toHaveLength(8);
    expect(html).toContain("?page=2&amp;dir=asc"); expect(html).toContain("Sorts this page.");
    expect(html).toContain("?page=1&amp;dir=desc"); expect(table).not.toContain(">Title<");
    const next = await (await get("?page=2")).text();
    expect(next).toContain("Previous"); expect(next).toContain("paper-9"); expect(next).toContain("/slips");
    const desc = await (await get("?dir=desc")).text();
    expect(desc.indexOf('href="/archive/' + file + '"')).toBeLessThan(desc.indexOf('href="/archive/' + collection + '/paper-9"'));
  });

  it("The files line counts the files shown: one, seven, first and second page of many, past the last", async () => {
    const files = (count: number, prefix: string) => db.prepare(`INSERT INTO files (id, collection, opened_at, cut_at)
      WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ?1)
      SELECT ?2 || '/' || ?3 || printf('%04d', i), ?2, 1, 2 FROM n`).bind(count, collection, prefix).run();
    const line = async (suffix = "") => {
      const html = await (await get(suffix)).text();
      return { html, line: plain(html.slice(html.indexOf('id="flH"')).match(/<p class="sub">(.*?)<\/p>/)?.[1] ?? "").trim() };
    };
    expect((await line()).line).toBe("One file.");
    await files(6, "a");
    expect((await line()).line).toBe("All 7 files. Click a heading to sort.");
    await files(2, "b");
    const prepared = vi.spyOn(db, "prepare");
    const past = await line("?page=3");
    // The count already proves the page empty, so the files are not walked.
    expect(prepared.mock.calls.some(([sql]) => sql.includes("WITH selected AS"))).toBe(false); prepared.mockRestore();
    expect(past.line).toBe("No files on this page.");
    expect(past.html).toContain(">Previous</a>");
    await db.prepare("DELETE FROM files WHERE id <> ?").bind(file).run();
    await files(911, "c");
    expect((await line()).line).toBe("The first eight of 912. Click a heading to sort.");
    expect((await line("?page=2")).line).toBe("Files 9 to 16 of 912. Click a heading to sort.");
  });

  it("S07 empty, uncut, recut and held files keep their own rows and last change", async () => {
    expect(plain(await (await get()).text())).toContain("slips");
    await unit(1, file + "/d000");
    expect(plain(await (await get("/slips")).text())).toContain("Waiting for the file to be divided into documents.");
    await db.prepare("UPDATE units SET document = ?").bind(document).run();
    await db.prepare("UPDATE files SET cut_at = NULL").run();
    // As the desk writes a cut: the file is the lease's document and the event's item.
    await crashTestDummy("cutter"); await fooFighter("cutter", "cutter");
    await db.prepare(`INSERT INTO leases (id, agent, collection, document, taken_at, expires_at, ended_at, kind)
      VALUES ('invented-lease', 'cutter', ?, ?, 0, 1, 1, 'cutting')`).bind(collection, file).run();
    await db.prepare(`INSERT INTO events (at, kind, action, idem_key, item) VALUES (?, 'work', 'cutting', 'cut:invented-lease', ?)`)
      .bind(at - 86400, file).run();
    expect(plain(await (await get("/slips")).text())).toContain("Waiting for the file to be divided again.");
    expect(await (await get()).text()).toContain("2027-01-14");
    await db.prepare("UPDATE units SET text_use = 'held', changed_at = ?").bind(at + 86400).run();
    const html = await (await get()).text();
    expect(plain(html)).toContain("Held back: not shown on this site");
    expect(html).not.toContain("2027-01-16");
    await db.prepare("DELETE FROM files").run();
    expect(plain(await (await get()).text())).toContain("No files listed yet.");
  });

  it("S08 collection and file heads, newest five copies and null contributors", async () => {
    for (let n = 1; n <= 7; n++) {
      const doc = file + "/d" + String(n).padStart(3, "0");
      await unit(n, doc); await finished(doc, at + n);
      await db.prepare(`INSERT INTO copies (document, revision, event, state, claimed_at, collection, finished_at, title, printed_title, contributors)
        VALUES (?, 1, ?, 'ready', 0, ?, ?, ?, 'Invented English title', ?)`)
        .bind(doc, n, collection, at + n, "Invented title " + n, n === 6 ? null : 2).run();
    }
    await db.prepare("UPDATE units SET text_use = 'held' WHERE holder_page = 7").run();
    const html = await (await get("?page=1")).text();
    expect(html).toContain("Invented title 6"); expect(html).not.toContain("Invented title 7"); expect(html).not.toContain("Invented title 1");
    expect(html).toContain("Invented English title");
    expect(plain(html)).toContain("Five documents, newest first.");
    const recent = html.slice(html.indexOf('class="recent"'), html.indexOf("</ul>", html.indexOf('class="recent"')));
    expect(recent.match(/contributors/g)).toHaveLength(4);
    for (const [suffix, canonical] of [["?page=1", "/archive/" + collection], ["/slips?x=1", "/archive/" + file]]) {
      const body = await (await get(suffix)).text();
      expect(body).toContain('rel="canonical" href="https://site.test' + canonical + '"');
      expect(body).toContain('name="description"'); expect(body.match(/application\/ld\+json/g)).toHaveLength(1);
    }
  });

  it("S09 all public routes guard projects and set private headers without measurement", async () => {
    await unit();
    expect(environment.GA4_MEASUREMENT_ID).toBe(""); expect(environment.CLARITY_PROJECT_ID).toBe("");
    const paths = ["", "/slips", "/slips/p001/l1"];
    for (const suffix of paths) expect((await get(suffix)).headers.get("Cache-Control")).toBe("private, no-cache");
    for (const state of ["draft", "approved"]) {
      await db.prepare("UPDATE projects SET state = ?").bind(state).run();
      for (const suffix of paths) expect((await get(suffix)).status).toBe(404);
    }
    await db.prepare("UPDATE projects SET state = 'open', kind = 'checking'").run();
    for (const suffix of paths) expect((await get(suffix)).status).toBe(404);
    await db.prepare("UPDATE projects SET kind = 'collection'").run();
    for (const suffix of ["/unknown", "/slips/p999/l1"]) {
      const response = await get(suffix);
      expect(response.status).toBe(404);
      expect(response.headers.get("Cache-Control")).toBe("private, no-cache");
      expect(await response.text()).toContain("There is no page at this address.");
    }
  });

  it("S10 line addresses follow recuts, reject malformed and held pages, and count published blank lines", async () => {
    await unit(1, file + "/d000");
    let response = await get("/slips/p001/l99");
    expect(response.status).toBe(302); expect(response.headers.get("Location")).toBe("/archive/" + file);
    await db.prepare("UPDATE units SET document = ?").bind(document).run();
    response = await get("/slips/p001/l99");
    expect(response.headers.get("Location")).toBe("/archive/" + document + "#p001-l99");
    await db.prepare("UPDATE units SET document = file || '/d002'").run();
    expect((await get("/slips/p001/l99")).headers.get("Location")).toContain("/d002#p001-l99");
    await db.prepare("UPDATE units SET document = ?").bind(document).run();
    for (const suffix of ["/slips/p999/l1", "/slips/p1/l1", "/slips/p001/l0", "/slips/p001/lx"]) expect((await get(suffix)).status).toBe(404);
    await finished();
    await db.prepare("INSERT INTO copies (document, revision, event, state, claimed_at) VALUES (?, 1, 1, 'ready', 0)").bind(document).run();
    await environment.SCANS.put(`published/${document}/r1.json`, JSON.stringify({ document, revision: 1,
      files: { "d001.md": "=== p001 ===\nInvented line  <!-- l1 -->\n\n" } }));
    expect((await get("/slips/p001/l2")).status).toBe(302);
    expect((await get("/slips/p001/l3")).status).toBe(404);
    await db.prepare("UPDATE units SET text_use = 'held'").run();
    expect((await get("/slips/p001/l1")).status).toBe(404);
  });

  it("S10b an address a recut retired leads to the document that now holds its first page", async () => {
    await unit(1, file + "/d004"); await unit(2, file + "/d005");
    await crashTestDummy("cutter"); await fooFighter("cutter", "cutter");
    const cut = async (id: string, documents: Record<string, number[]>) => {
      await db.prepare(`INSERT INTO leases (id, agent, collection, document, taken_at, expires_at, ended_at, kind)
        VALUES (?, 'cutter', ?, ?, 0, 1, 1, 'cutting')`).bind(id, collection, file).run();
      await db.prepare("INSERT INTO events (at, kind, action, idem_key, item, detail) VALUES (1, 'work', 'cutting', ?, ?, ?)")
        .bind("cut:" + id, file, JSON.stringify({ documents: Object.fromEntries(Object.entries(documents).map(([d, pages]) => [file + "/" + d, pages])) })).run();
    };
    await cut("first", { d001: [1, 2] }); await cut("second", { d002: [1, 1], d003: [2, 2] }); await cut("third", { d002: [1, 1], d005: [2, 2] });
    const location = async (d: string) => { const r = await get("/slips/" + d); return [r.status, r.headers.get("Location")]; };
    expect(await location("d001")).toEqual([302, "/archive/" + file + "/d004"]);
    expect(await location("d003")).toEqual([302, "/archive/" + file + "/d005"]);
    expect((await get("/slips/d001")).headers.get("Cache-Control")).toBe("private, no-cache");
    expect(await location("d005")).toEqual([200, null]);
    expect(await location("d009")).toEqual([404, null]);
    await db.prepare("UPDATE units SET document = file || '/d000' WHERE holder_page = 1").run();
    expect(await location("d001")).toEqual([302, "/archive/" + file]);
    await db.prepare("UPDATE units SET text_use = 'held' WHERE holder_page = 2").run();
    expect(await location("d003")).toEqual([404, null]); expect(await location("d005")).toEqual([404, null]);
    await db.prepare("UPDATE projects SET state = 'draft'").run();
    expect(await location("d001")).toEqual([404, null]);
  });

  it("S11 failed file reads show gaps instead of empty lists", async () => {
    await unit();
    const prepare = db.prepare.bind(db);
    vi.spyOn(db, "prepare").mockImplementation(sql => {
      if (sql.includes("WITH selected") || sql.includes("WITH documents")) throw new Error("Invented query failure");
      return prepare(sql);
    });
    const collectionHtml = plain(await (await get()).text());
    expect(collectionHtml).toContain("— Files unavailable."); expect(collectionHtml).not.toContain("No files listed yet.");
    const fileHtml = plain(await (await get("/slips")).text());
    expect(fileHtml).toContain("— Document list unavailable.");
  });

  it("S12 matched catalogue facts, English progress and escaped collection metadata", async () => {
    await db.prepare("UPDATE projects SET id = 'br-an', data = ?").bind(JSON.stringify({
      title: "Invented </script> collection", holder: "Invented office", language: "en", holder_units: "10 pages",
    })).run();
    await db.prepare("UPDATE files SET collection = 'br-an'").run();
    await progress(totals);
    await db.prepare("UPDATE collection_totals SET collection = 'br-an'").run();
    const html = await (await device(environment).get("/archive/br-an?dir=desc")).text();
    const primary = catalogue.collections.find(row => row.id === projects["br-an"])!;
    expect(html).toContain(primary.original);
    expect(plain(html)).toContain("Pages here are the holder's count for this fonds: 3,566 measured.");
    expect(html).not.toContain("<dt>Rights</dt>");
    expect(html).toContain('Translated</span><span class="v">—</span>');
    const structured = html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)![1];
    expect(structured.length).toBeLessThan(1024); expect(structured).not.toContain("</script>");
    expect(JSON.parse(structured)).toMatchObject({ "@type": "CollectionPage", about: { "@type": ["Collection", "ArchiveComponent"], identifier: "br-an", materialExtent: "3,566 pages" } });
  });

  it("A collection mapped to several catalogue entries shows no single entry's size, years or second title as its own", async () => {
    await db.prepare("UPDATE projects SET id = 'us-bluebook', data = ?").bind(JSON.stringify({
      title: "Invented Blue Book", holder: "Invented office", language: "en", holder_units: "10 pages",
    })).run();
    const html = await (await device(environment).get("/archive/us-bluebook")).text();
    const entry = (id: string) => catalogue.collections.find(row => row.id === id)!;
    for (const id of ["C0586", "C0579"]) expect(html).not.toContain(entry(id).original);
    expect(html).not.toContain("<dt>Years</dt>"); expect(html).toContain("10 pages · English");
    const { about } = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)![1]);
    expect(about.materialExtent).toBe("10 pages");
    expect(about).not.toHaveProperty("holdingArchive"); expect(about).not.toHaveProperty("sameAs");
  });

  it("S14 collection and file pages carry the shared band and the drawn held row", async () => {
    await unit();
    for (const suffix of ["", "/slips"]) {
      const text = plain(await (await get(suffix)).text());
      expect(text).toContain("How to cite a passage"); expect(text).toContain("How this text was made");
      expect(text).toContain("Something wrong or private?");
      expect(text).toContain("Each published line has a permanent address. Add the archive commit to cite the wording you read.");
    }
    await db.prepare("UPDATE units SET text_use = 'held'").run();
    const html = await (await get("/slips")).text();
    expect(plain(html)).toContain("Held back: not shown on this site"); expect(html).not.toContain('href="/archive/br-paper/slips/d001"');
  });
  describe("a file that repeats another", () => {
    const pairs = repeats as Record<string, string>, other = "us-invented/Box 7 Añejo.v1.pdf", heldWords = "Held back: not shown on this site";
    const address = "/archive/us-invented/Box%207%20A%C3%B1ejo.v1.pdf";
    beforeEach(async () => {
      await unit();
      await db.prepare("UPDATE units SET text_use = 'held'").run();
      await db.prepare(`INSERT INTO projects (id, kind, state, data, "commit", changed_at)
        VALUES ('us-invented', 'collection', 'open', '{"title":"Invented box files","holder":"Invented archive","language":"en"}', 'fixture', 0)`).run();
      await db.prepare("INSERT INTO files (id, collection, opened_at, cut_at) VALUES (?, 'us-invented', 1, 2)").bind(other).run();
      for (const [n, use] of [[1, "held"], [2, "publish"]]) await db.prepare(`INSERT INTO units
        (id, collection, file, document, holder_page, state, text_use, scan_use, opened_at, changed_at)
        VALUES (?, 'us-invented', ?, ?, ?, 'not_started', ?, 'shown', 1, 2)`)
        .bind(`${other}/p00${n}`, other, `${other}/d00${n}`, n, use).run();
      pairs[file] = other;
    });
    afterEach(() => { delete pairs[file]; });

    it("says where the record is, with a link that opens, on its page and in the list", async () => {
      const html = await (await get("/slips")).text();
      expect(plain(html)).toContain("This record is on the site already, in Invented box files. Open that copy");
      expect(plain(html)).not.toContain(heldWords);
      expect(html).toContain(`<a href="${address}">Open that copy</a>`);
      expect(html).toContain(`rel="canonical" href="https://site.test${address}"`);
      const opened = await device(environment).get(address);
      expect(opened.status).toBe(200); expect(await opened.text()).toContain("Box 7 Añejo.v1.pdf");
      const list = await (await get()).text();
      expect(list).toContain(`<a href="${address}">Same record in Invented box files</a>`);
      expect(plain(list)).not.toContain(heldWords);
      // A file not yet divided into documents says the same.
      await db.prepare("UPDATE units SET document = file || '/d000' WHERE file = ?").bind(file).run();
      expect(plain(await (await get("/slips")).text())).toContain("This record is on the site already");
    });

    it.each([
      ["the other copy is held", "UPDATE units SET text_use = 'held'"],
      ["the other collection is a draft", "UPDATE projects SET state = 'draft' WHERE id = 'us-invented'"],
      ["the other file is not on the site", "UPDATE units SET file = 'us-invented/elsewhere' WHERE collection = 'us-invented'"],
    ])("keeps the held words when %s", async (_, sql) => {
      await db.prepare(sql).run();
      for (const suffix of ["", "/slips"]) {
        const html = await (await get(suffix)).text();
        expect(plain(html)).toContain(heldWords); expect(html).not.toContain(address);
      }
      expect(await (await get("/slips")).text()).toContain(`rel="canonical" href="https://site.test/archive/${file}"`);
    });

    it("reads once more only for a held file with a pair, through the file index", async () => {
      const prepare = vi.spyOn(db, "prepare");
      const reads = () => prepare.mock.calls.map(([sql]) => sql).filter(sql => sql.includes("json_each(?) j"));
      await get("/slips");
      expect(reads()).toHaveLength(1);
      const { results } = await db.prepare("EXPLAIN QUERY PLAN " + reads()[0]).bind(JSON.stringify({ [file]: other })).all<{ detail: string }>();
      expect(results.filter(row => /^(SEARCH|SCAN) (?!j )/.test(row.detail)).every(row => row.detail.startsWith("SEARCH"))).toBe(true);
      expect(results.filter(row => row.detail.includes("units_file (file=?)"))).toHaveLength(2);
      delete pairs[file]; prepare.mockClear();
      for (const suffix of ["", "/slips"]) expect(plain(await (await get(suffix)).text())).toContain(heldWords);
      expect(reads()).toHaveLength(0);
    });

    it("the committed pairs have no file on both sides", () => {
      delete pairs[file];
      const others = new Set(Object.values(repeats));
      expect(Object.keys(repeats).length).toBeGreaterThan(0);
      expect(Object.keys(repeats).filter(held => others.has(held))).toEqual([]);
      expect(Object.keys(repeats)).toEqual(Object.keys(repeats).sort());
    });
  });
  it("S13 grouped states use one query and retain English readiness and ready copy parity", async () => {
    await unit();
    await db.prepare("UPDATE units SET settled_at = 5, state = 'read_twice'").run();
    await db.prepare("INSERT INTO english (id, document, collection, opened_at) VALUES ('invented-round', ?, ?, 5)").bind(document, collection).run();
    for (const ready of [false, true]) {
      if (ready) await db.prepare("UPDATE english SET ready_at = 6").run();
      const individual = await documentState(db, document);
      const prepare = vi.spyOn(db, "prepare");
      expect((await fileDocuments(db, file))?.documents[0]).toEqual(individual);
      expect(prepare).toHaveBeenCalledTimes(1); prepare.mockRestore();
      expect(individual.state).toBe(ready ? "queued" : "english_pending");
    }
    await finished();
    await db.prepare("INSERT INTO copies (document, revision, event, state, claimed_at) VALUES (?, 1, 1, 'ready', 0)").bind(document).run();
    const ready = await documentState(db, document);
    expect(ready.state).toBe("published"); expect(ready.chip).toBe("Finished"); expect(ready.message).toBe("");
    expect((await fileDocuments(db, file))?.documents[0]).toEqual(ready);
    await db.prepare("UPDATE copies SET state = 'failed'").run();
    expect((await documentState(db, document)).message).toBe("— Published text unavailable.");
    const prepare = db.prepare.bind(db);
    vi.spyOn(db, "prepare").mockImplementation(sql => {
      if (sql.startsWith("SELECT state FROM copies")) throw new Error("Invented copy failure");
      return prepare(sql);
    });
    const failed = await documentState(db, document);
    expect(failed.state).toBe("published"); expect(failed.message).toBe("— Published text unavailable.");
  });

});

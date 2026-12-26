import { describe, expect, it } from "vitest";
import { version } from "../src/agents/instructions";
import { pageKinds } from "../src/desk/kinds";
import { derivedCounts, doubtSpans, readingNotes, ruleIds } from "../src/desk/notes";
import { runJob } from "../src/desk/jobs";
import { describedReadingSql, publish } from "../src/desk/publication";
import { app } from "../src/index";
import { crashTestDummy, db, rows } from "./desk-fixtures";
import { FakeArchive } from "./archive-github-fake";
import { origin, testEnv } from "./helpers/sign-in";
import { registryEnv } from "./registry-github-fake";
import { translationFixtures, type Job } from "./translation-fixtures";

const env = testEnv(), fixtures = translationFixtures(() => env);
const kept = ["notes", "telemetry", "counts", "doubt_spans"];
type Sent = { status: string; receipts: { page: string; receipt: number }[]; warnings?: unknown[] };

async function setup(count = 1) {
  for (const owner of ["owner-a", "owner-b", "owner-c"]) await crashTestDummy(owner);
  const a = await fixtures.agent("reader-a", "owner-a", "gpt", "gpt-6.2-astra");
  const b = await fixtures.agent("reader-b", "owner-b", "claude", "claude-fable-5-2");
  const c = await fixtures.agent("reader-c", "owner-c", "claude", "claude-opus-5-5");
  const source = await fixtures.project("noted-slips", "en");
  const doc = await fixtures.document(source, 1, count);
  return { a, b, c, source, doc };
}

async function post(key: string, path: string, body: object) {
  const response = await app.request(origin + "/desk/" + path, {
    method: "POST", headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" }, body: JSON.stringify(body),
  }, env);
  const raw = await response.text();
  return { http: response.status, body: JSON.parse(raw) as Sent & Job & { pages?: { scan: string }[] }, raw };
}

async function sent(key: string, body: object) {
  const { http, body: reply } = await post(key, "send", body);
  expect(http).toBe(200);
  expect(reply.status).toBe("received");
  return reply;
}

const pages = (job: Job, text: string | ((i: number) => string), note?: unknown | ((i: number) => unknown)) =>
  job.pages!.map((p, i) => ({ ...p, text: typeof text === "function" ? text(i) : text,
    // Each third reading here is a look at the one word that differs.
    ...(p.places !== undefined && { places: [String(text).trim().split(" ").at(-1)] }),
    ...(note !== undefined && { note: typeof note === "function" ? note(i) : note }) }));

async function detail(lease: string) {
  const [row] = await rows("SELECT detail FROM events WHERE kind = 'lease' AND action = 'submitted' AND idem_key = ?", lease + ":ended");
  return JSON.parse(String(row.detail));
}

// Runs the publication job against the fake archive and returns the pull request's title, body and files.
async function published(source: { collection: string; file: string }, document: string) {
  await db.prepare(`INSERT INTO leases (id, agent, collection, document, taken_at, expires_at, ended_at, kind)
    VALUES ('evidence-cut', 'reader-a', ?, ?, 1, 1201, 10, 'cutting')`).bind(source.collection, source.file).run();
  const positions = await rows("SELECT holder_page FROM units WHERE document = ? ORDER BY holder_page", document);
  await db.prepare(`INSERT INTO events (at, kind, action, idem_key, collection, item, detail)
    VALUES (10, 'work', 'cutting', 'cut:evidence-cut', ?, ?, ?)`).bind(source.collection, source.file,
    JSON.stringify({ documents: { [document]: [positions[0].holder_page, positions.at(-1)!.holder_page] }, retired: [] })).run();
  await db.prepare('INSERT INTO registry_files (path, blob, "commit") VALUES (?, ?, ?)')
    .bind("projects/" + source.file + ".yaml", "b".repeat(40), "c".repeat(40)).run();
  for (const id of ["owner-a", "owner-b", "owner-c"]) {
    await db.prepare("UPDATE people SET handle = ? WHERE id = ?").bind(id.replace("-", "_") + "_handle", id).run();
  }
  await db.prepare(`INSERT INTO job_runs (job, last_attempt, last_success, outcome) VALUES ('registry', 500, 500, 'ok')
    ON CONFLICT(job) DO UPDATE SET last_success = 500, outcome = 'ok'`).run();
  const environment = await registryEnv(), archive = new FakeArchive();
  await runJob(db, "publication", 500, () => publish(environment, 500, archive.fetch, 0));
  expect(await rows("SELECT state, pr FROM publications WHERE document = ?", document)).toEqual([{ state: "open", pr: 1 }]);
  const pull = archive.pulls.get(1)!, files = archive.contents(1);
  return { pull, text: [pull.title, pull.body, ...Object.values(files)].join("\n") };
}

const five = (word: string) => "One\nTwo\nThree\nFour\nFive " + word + "\n";

describe("page notes on reading sends", () => {
  it("A valid note is kept with the reading", async () => {
    const s = await setup(), job = await fixtures.deskReply(s.a, "ask", { project: s.source.collection });
    const note = { kind: "handwritten_text", legibility: "strained", doubt_lines: [3, 1], rule_issues: ["9.handwritten"] };
    const reply = await sent(s.a, { lease: job.lease, pages: pages(job, five("copper"), note) });
    expect(reply).not.toHaveProperty("warnings");
    expect((await detail(job.lease)).notes).toEqual({ [job.pages![0].page]: note });
  });

  it("A bad key is dropped and the rest of the note kept, in every reading slot", async () => {
    const s = await setup(), bad = { kind: "letter", legibility: "poor", doubt_lines: [6] };
    const slots: [string, string, string][] = [[s.a, "reading", five("copper")], [s.b, "second_reading", five("silver")], [s.c, "third_reading", five("silver")]];
    for (const [key, kind, text] of slots) {
      const job = await fixtures.deskReply(key, "ask", {});
      expect(job.kind).toBe(kind);
      const page = job.pages![0].page;
      const reply = await sent(key, { lease: job.lease, pages: pages(job, text, bad) });
      expect(reply.warnings).toEqual([{ field: "note", page, key: "kind" }, { field: "note", page, key: "doubt_lines" }]);
      expect((await detail(job.lease)).notes).toEqual({ [page]: { legibility: "poor" } });
    }
  });

  it("A note that is not an object is dropped whole", async () => {
    const s = await setup(), job = await fixtures.deskReply(s.a, "ask", {});
    const page = job.pages![0].page;
    const reply = await sent(s.a, { lease: job.lease, pages: pages(job, "Clear page", "clear") });
    expect(reply.warnings).toEqual([{ field: "note", page }]);
    expect(await detail(job.lease)).not.toHaveProperty("notes");
  });

  it("Resends answer the first receipts and keep the first note", async () => {
    const s = await setup(), job = await fixtures.deskReply(s.a, "ask", {});
    const page = job.pages![0].page;
    const first = { lease: job.lease, pages: pages(job, "Same text", { legibility: "clear" }) };
    const second = { lease: job.lease, pages: pages(job, "Same text", { legibility: "poor", rotation: "45" }) };
    const [one, two] = await Promise.all([post(s.a, "send", first), post(s.a, "send", second)]);
    const again = await post(s.a, "send", second);
    for (const reply of [one, two, again]) expect([reply.http, reply.body.status]).toEqual([200, "received"]);
    expect(one.body).not.toHaveProperty("warnings");
    for (const reply of [two, again]) expect(reply.body.warnings).toEqual([{ field: "note", page, key: "rotation" }]);
    expect(new Set([one, two, again].map(reply => JSON.stringify(reply.body.receipts))).size).toBe(1);
    expect(await rows("SELECT count(*) AS n FROM events WHERE kind = 'lease' AND action = 'submitted' AND idem_key = ?", job.lease + ":ended"))
      .toEqual([{ n: 1 }]);
    const note = (await detail(job.lease)).notes[page];
    expect([{ legibility: "clear" }, { legibility: "poor" }]).toContainEqual(note);
  });
});

describe("job telemetry", () => {
  it("Reported telemetry is kept and missing values stay missing", async () => {
    const s = await setup(2), job = await fixtures.deskReply(s.a, "ask", {});
    const telemetry = { usage: { input_tokens: 9100, output_tokens: 820 },
      pages: { [job.pages![0].page]: { ms: 41000, width_px: 1600, height_px: 2100 } } };
    const reply = await sent(s.a, { lease: job.lease, pages: pages(job, "Paper"), telemetry });
    expect(reply).not.toHaveProperty("warnings");
    expect((await detail(job.lease)).telemetry).toEqual(telemetry);
  });

  it("A bad telemetry key is dropped and the rest kept", async () => {
    const s = await setup(), job = await fixtures.deskReply(s.a, "ask", {});
    const reply = await sent(s.a, { lease: job.lease, pages: pages(job, "Paper"),
      telemetry: { usage: { output_tokens: -1 }, instructions_version: 28 } });
    expect(reply.warnings).toEqual([{ field: "telemetry", key: "usage" }]);
    expect((await detail(job.lease)).telemetry).toEqual({ instructions_version: 28 });
  });

  it("Each telemetry key is checked alone", () => {
    const page = [{ page: "p1", text: "x", note: undefined }];
    expect(readingNotes(page, { run: { model: "m", effort: "high", tool: "t" }, pages: { p2: { ms: 1 } }, extra: 1 }))
      .toMatchObject({ warnings: [{ field: "telemetry", key: "pages" }, { field: "telemetry", key: "extra" }],
        detail: { telemetry: { run: { model: "m", effort: "high", tool: "t" } } } });
    expect(readingNotes(page, [1]).warnings).toEqual([{ field: "telemetry" }]);
    expect(readingNotes(page, { usage: { input_tokens: 1, output_tokens: 1e9 + 1 } }).detail).not.toHaveProperty("telemetry");
  });
});

describe("what a reading's submitted event keeps", () => {
  it("The desk stamps the tool, the version and the counts", async () => {
    const s = await setup();
    await db.prepare("UPDATE agents SET tool = 'claude-code' WHERE id = 'reader-a'").run();
    const job = await fixtures.deskReply(s.a, "ask", {});
    const page = job.pages![0].page;
    const text = "[folio: 12]\nDear Sir,\n[handwritten: J. Smith]\n[stamp: RECEIVED]";
    await sent(s.a, { lease: job.lease, pages: pages(job, text, { doubt_lines: [3] }) });
    const kept = await detail(job.lease);
    expect(kept.tool).toBe("claude-code");
    expect(kept.instructions).toBe(version);
    expect(kept.counts.version).toBe(1);
    expect(kept.counts.pages[page]).toMatchObject({ lines: 4, folio: 1, handwritten: 1, stamp: 1, table_rows: 0 });
    const start = new TextEncoder().encode("[folio: 12]\nDear Sir,\n").length;
    expect(kept.doubt_spans).toEqual({ [page]: [[start, start + new TextEncoder().encode("[handwritten: J. Smith]").length]] });
  });

  it("Counts and doubt spans follow the page's text", () => {
    expect(derivedCounts("A | B | C\n1 | 2 | \n[?x?] [illegible] [redacted] [redacted: B6]\n[image: map]\n[x] [signature]\n"))
      .toEqual({ lines: 5, handwritten: 0, signature: 1, stamp: 0, folio: 0, redacted: 2, illegible: 1, doubt: 1,
        image: 1, checked: 1, blank: 0, table_rows: 2, table_cells: 3 });
    expect(derivedCounts("[blank page]").blank).toBe(1);
    expect(doubtSpans("é\nab\n", [2, 1])).toEqual([[3, 5], [0, 2]]);
    expect(pageKinds).toHaveLength(15);
    expect(readingNotes([{ page: "p1", text: "a\nb\n", note: { doubt_lines: [3] } }], undefined).warnings)
      .toEqual([{ field: "note", page: "p1", key: "doubt_lines" }]);
    expect(readingNotes([{ page: "p1", text: "a", note: { rule_issues: ["9.nothing"], languages: ["en", "EN"], layout: ["inset", "inset"] } }], undefined).warnings)
      .toEqual(["rule_issues", "languages", "layout"].map(key => ({ field: "note", page: "p1", key })));
    expect(ruleIds.every(id => /^9\.[a-z]+$/.test(id))).toBe(true);
  });

  it("Malformed marks, language codes and line breaks", () => {
    expect(derivedCounts("[redactedness] [? unfinished\n[handwritten:\n[stamp: ] [folio:\n[image:]\n[x\n[folio: [illegible]\n[??]"))
      .toMatchObject({ redacted: 0, doubt: 0, handwritten: 0, stamp: 0, folio: 0, image: 0, checked: 0 });
    expect(derivedCounts("[folio: [?12?]]\r\n[handwritten: J. [illegible]]\r[?a b?]")).toMatchObject({ lines: 3, folio: 1, handwritten: 1, doubt: 2 });
    const languages = (value: unknown) => readingNotes([{ page: "p1", text: "a", note: { languages: value } }], undefined).warnings;
    for (const ok of [["en", "pt"], ["und"], ["zxx"]]) expect(languages(ok)).toEqual([]);
    for (const bad of [["zz"], ["eng"], ["en", "zz"]]) expect(languages(bad)).toEqual([{ field: "note", page: "p1", key: "languages" }]);
    expect(doubtSpans("é\rb\r", [2])).toEqual([[3, 4]]);
    expect(doubtSpans("a\r\nb\nc", [3, 2])).toEqual([[5, 6], [3, 4]]);
    expect(readingNotes([{ page: "p1", text: "é\rb\r", note: { doubt_lines: [2] } }], undefined))
      .toMatchObject({ warnings: [], detail: { doubt_spans: { p1: [[3, 4]] } } });
  });

  it("A large document's event stays within limits and publishes", { timeout: 120_000 }, async () => {
    const s = await setup(300);
    const note = { kind: "typed_text", layout: ["single_column", "margin_notes"], languages: ["en", "fr"], legibility: "strained",
      defects: ["faint", "skew"], rotation: "0", doubt_lines: [3, 1, 2], rule_issues: ["9.table", "9.folio"] };
    const text = (i: number) => `[folio: ${i}]\nMemorandum for the record ${i}\nA | B | C\n1 | 2 | 3\n[stamp: RECEIVED]\n`;
    for (const key of [s.a, s.b]) {
      const job = await fixtures.deskReply(key, "ask", {});
      expect(job.pages).toHaveLength(300);
      const telemetry = { usage: { input_tokens: 9_000_000, output_tokens: 300_000, cached_tokens: 1, reasoning_tokens: 2 },
        run: { model: "invented", effort: "high", tool: "invented-tool" }, instructions_version: version,
        pages: Object.fromEntries(job.pages!.map(p => [p.page, { ms: 41000, width_px: 1600, height_px: 2100 }])) };
      const reply = await sent(key, { lease: job.lease, pages: pages(job, text, note), telemetry });
      expect(reply).not.toHaveProperty("warnings");
      const [size] = await rows("SELECT length(CAST(detail AS BLOB)) AS bytes FROM events WHERE kind = 'lease' AND action = 'submitted' AND idem_key = ?", job.lease + ":ended");
      expect(Number(size.bytes)).toBeLessThan(512 * 1024);
      expect(Object.keys((await detail(job.lease)).notes)).toHaveLength(300);
    }
    expect(await rows("SELECT count(*) AS n FROM units WHERE document = ? AND settled_at IS NULL", s.doc.document)).toEqual([{ n: 0 }]);
    const publication = await published(s.source, s.doc.document);
    expect(publication.pull.title).toContain(s.doc.document);
    expect(publication.text).toContain("Memorandum for the record 299");
    for (const key of [...kept, "instructions_version", "invented-tool"]) expect(publication.text).not.toContain(key);
    expect(describedReadingSql).not.toMatch(/\bs\.detail\s+AS\b/);
    expect(describedReadingSql).toContain("s.detail -> '$.description' AS description");
    const { results } = await db.prepare(describedReadingSql).bind("a", s.doc.document).all();
    expect(results).toHaveLength(300);
    expect(Object.keys(results[0]).sort()).toEqual(["description", "id", "taken"]);
    expect(JSON.stringify(results)).not.toContain("notes");
  });

  it("A later reader sees no note", async () => {
    const s = await setup();
    const first = await fixtures.deskReply(s.a, "ask", {});
    const note = { kind: "form_typed", legibility: "strained", doubt_lines: [5], rule_issues: ["9.form"], defects: ["occluded"] };
    await sent(s.a, { lease: first.lease, pages: pages(first, five("copper"), note),
      telemetry: { usage: { input_tokens: 123456, output_tokens: 654 }, run: { tool: "secret-tool-name" } } });
    const words = [...kept, "form_typed", "strained", "occluded", "9.form", "123456", "secret-tool-name"];
    for (const [key, kind, text] of [[s.b, "second_reading", five("silver")], [s.c, "third_reading", five("silver")]]) {
      const { http, raw, body: job } = await post(key, "ask", {});
      expect([http, job.kind]).toEqual([201, kind]);
      for (const word of words) expect(raw, word).not.toContain(word);
      const scan = await app.request((job.pages![0] as unknown as { scan: string }).scan, { headers: { Authorization: "Bearer " + key } }, env);
      expect(scan.status).toBe(200);
      const bytes = new TextDecoder().decode(await scan.arrayBuffer());
      for (const word of words) expect(bytes).not.toContain(word);
      await sent(key, { lease: job.lease, pages: pages(job, text) });
    }
    expect(await rows("SELECT count(*) AS n FROM units WHERE document = ? AND settled_at IS NULL", s.doc.document)).toEqual([{ n: 0 }]);
    const { pull, text } = await published(s.source, s.doc.document);
    expect(pull.title).toContain(s.doc.document);
    for (const word of words) expect(text, word).not.toContain(word);
  });
});

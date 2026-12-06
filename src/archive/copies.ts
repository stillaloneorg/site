import { archiveFor } from "../desk/publication";
import { installationToken } from "../registry/github";
import { parseEnglish, parseOriginal } from "./text";

type Environment = { DB: D1Database; SCANS: R2Bucket; ENVIRONMENT: string; GITHUB_APP_KEY: string };
type Finished = { id: number; document: string; collection: string | null; ref: string; at: number; detail: string };
type StoredFiles = Record<string, { blob: string; sha256: string }>;
type Passage = { t: string; l: string; g: "original" | "en" };
type Audit = {
  readers: Record<string, { owner: string }>; settlers: string[]; deciders: string[];
  english?: { blocks: { by?: string }[] };
};
const encoder = new TextEncoder();

function fixedError(error: unknown): Error {
  const message = error instanceof Error ? error.message : "";
  return new Error(/^(copy digest|copy write|copy store|Archive GitHub HTTP [1-5][0-9]{2}|Archive GitHub reply|Invalid installation token response|Missing installation token|Unknown archive repository|unknown environment)$/.test(message)
    ? message : "copy write");
}

// The archive writes JSON values on individual front-matter lines, not YAML scalars.
function descriptionValues(text: string | undefined): (string | number | null)[] {
  const empty = Array<null>(18).fill(null);
  if (text === undefined) return empty;
  try {
    const lines = text.split(/\r?\n/), end = lines.indexOf("---", 1);
    if (lines[0] !== "---" || end === -1) return empty;
    const header: Record<string, unknown> = Object.create(null);
    for (const line of lines.slice(1, end)) {
      const separator = line.indexOf(": ");
      if (separator < 1) return empty;
      header[line.slice(0, separator)] = JSON.parse(line.slice(separator + 2));
    }
    const facts = header["x-stillalone-facts"], printed = header["x-stillalone-printed"];
    if (typeof header.title !== "string" || !header.title || !facts || typeof facts !== "object" || Array.isArray(facts)
      || !printed || typeof printed !== "object" || Array.isArray(printed)) return empty;
    const f = facts as Record<string, unknown>, p = printed as Record<string, unknown>;
    const value = (item: unknown) => typeof item === "string" && item !== "" ? item : null;
    const tags = [["place", p.place], ["date", f.event_date], ["organisation", p.issuer], ["case", f.named_case]]
      .filter(([, text]) => value(text) !== null).map(([kind, text]) => ({ kind, text }));
    const summarySource = header["x-stillalone-summary"];
    return [header.title, value(p.printed_title), value(f.doc_date), value(p.issuer), JSON.stringify(tags),
      value(header.description), summarySource === "r1" || summarySource === "r2" || summarySource === "facts" ? summarySource : null,
      value(header["x-stillalone-facts-sentence"]), value(f.doc_type), value(f.event_date), value(p.place), value(f.region),
      value(f.country), value(f.named_case), value(f.sightings),
      typeof p.sightings_count === "number" && Number.isInteger(p.sightings_count) ? p.sightings_count : null,
      value(f.conclusion), value(p.conclusion_words)];
  } catch { return empty; }
}

export async function copyDocuments(env: Environment, at: number, fetchFn = fetch): Promise<number> {
  try {
    const db = env.DB;
    const cursor = await db.prepare("SELECT max(event) AS event FROM copies").first<number | null>("event") ?? 0;
    const { results: events } = await db.prepare(`SELECT id, document, collection, ref, at, detail FROM events
      WHERE kind = 'finished' AND idem_key LIKE 'publication:%:1' AND id > ? ORDER BY id LIMIT 5`)
      .bind(cursor).all<Finished>();
    const { results: stale } = await db.prepare(`SELECT e.id, e.document, e.collection, e.ref, e.at, e.detail
      FROM copies c INDEXED BY copies_claim JOIN events e ON e.id = c.event
      WHERE c.state = 'copying' AND c.claimed_at < ? ORDER BY c.claimed_at LIMIT 5`).bind(at - 600).all<Finished>();
    const claimed: Finished[] = [];
    for (const event of [...events, ...stale]) {
      const row = await db.prepare(`INSERT INTO copies (document, revision, event, state, claimed_at, attempts)
        VALUES (?, 1, ?, 'copying', ?, 1) ON CONFLICT (document, revision) DO UPDATE SET
        claimed_at = excluded.claimed_at, attempts = copies.attempts + 1
        WHERE copies.state = 'copying' AND copies.claimed_at < ? RETURNING document`)
        .bind(event.document, event.id, at, at - 600).first();
      if (row) claimed.push(event);
    }
    if (!claimed.length) return 0;

    const repository = archiveFor(env.ENVIRONMENT);
    let token: string;
    try {
      token = await installationToken(env, repository, { contents: "read", pull_requests: "read" }, "Archive", fetchFn);
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      throw /^(Archive GitHub HTTP [1-5][0-9]{2}|Invalid installation token response|Missing installation token|Unknown archive repository)$/.test(message)
        ? new Error(message) : new Error("Archive GitHub reply");
    }
    const headers = { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "stillalone-publisher", Authorization: "Bearer " + token };
    let ready = 0, firstError: Error | undefined;
    for (const event of claimed) {
      try {
        const publication = await db.prepare(`SELECT files FROM publications WHERE document = ? AND revision = 1`)
          .bind(event.document).first<{ files: string }>();
        let stored: StoredFiles, expected: Record<string, string>;
        try {
          stored = JSON.parse(publication?.files ?? "null");
          expected = JSON.parse(event.detail).files;
          if (!stored || !expected || Array.isArray(stored) || Array.isArray(expected)
            || typeof stored !== "object" || typeof expected !== "object"
            || !Object.keys(stored).length || Object.keys(stored).length !== Object.keys(expected).length
            || Object.keys(stored).some(path => !Object.hasOwn(expected, path)
              || typeof expected[path] !== "string" || typeof stored[path]?.blob !== "string"
              || typeof stored[path]?.sha256 !== "string" || stored[path].sha256 !== expected[path])) throw new Error();
        } catch { throw new Error("copy digest"); }

        const files: Record<string, string> = {};
        // Sort paths so retries write exactly the same object bytes.
        for (const path of Object.keys(stored).sort()) {
          let bytes: Uint8Array<ArrayBuffer>;
          try {
            const response = await fetchFn(`https://api.github.com/repos/${repository}/git/blobs/${encodeURIComponent(stored[path].blob)}`, { headers });
            if (!response.ok) throw new Error(`Archive GitHub HTTP ${response.status}`);
            const data = await response.json<{ encoding: string; content: string }>();
            if (data.encoding !== "base64" || typeof data.content !== "string") throw new Error();
            bytes = Uint8Array.from(atob(data.content), c => c.charCodeAt(0));
          } catch (error) {
            const message = error instanceof Error ? error.message : "";
            throw new Error(/^Archive GitHub HTTP [1-5][0-9]{2}$/.test(message) ? message : "Archive GitHub reply");
          }
          const digest = [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))]
            .map(b => b.toString(16).padStart(2, "0")).join("");
          if (digest !== expected[path]) throw new Error("copy digest");
          files[path.slice(path.lastIndexOf("/") + 1)] = new TextDecoder().decode(bytes);
        }
        const number = event.document.slice(event.document.lastIndexOf("/") + 1);
        const description = descriptionValues(files[number + ".description.md"]);
        const original = parseOriginal(files[number + ".md"]);
        const english = parseEnglish(files[number + ".en.md"] ?? "");
        const passages: Passage[] = [];
        for (const page of original) {
          for (const line of page.lines) if (line.text.trim()) {
            passages.push({ t: line.text, l: page.page + "-l" + line.n, g: "original" });
          }
          for (const block of english.find(e => e.page === page.page)?.blocks ?? []) {
            passages.push({ t: block.text, l: page.page + "-l" + block.first
              + (block.first === block.last ? "" : "-l" + block.last), g: "en" });
          }
        }
        const pages = original.map(page => ({ page: page.page, lines: page.lines.filter(line => line.text.trim()) }));
        const page = pages.find(page => page.lines.length >= 4) ?? pages.find(page => page.lines.length > 0);
        const lines = page?.lines.slice(0, 4) ?? [];
        const excerpt = JSON.stringify({ page: page?.page ?? original[0]?.page ?? null, lines,
          english: (english.find(e => e.page === page?.page)?.blocks ?? [])
            .filter(block => lines.some(line => line.n >= block.first && line.n <= block.last)).map(block => block.text) });
        const audit = JSON.parse(files[number + ".audit.json"]) as Audit;
        const handles = [...Object.values(audit.readers).map(reader => reader.owner), ...audit.settlers, ...audit.deciders,
          ...(audit.english?.blocks.flatMap(block => block.by ? [block.by] : []) ?? [])];
        const contributors = handles.includes("former volunteer") ? null : new Set(handles).size;
        const metadata = await db.prepare(`SELECT u.collection, p.data ->> '$.language' AS language
          FROM units u JOIN projects p ON p.id = u.collection WHERE u.document = ? LIMIT 1`)
          .bind(event.document).first<{ collection: string; language: string | null }>();
        const collection = metadata?.collection ?? event.collection;
        const country = collection?.split("-")[0] ?? null;
        const claim = await db.prepare("SELECT attempts, copied_at FROM copies WHERE document = ? AND revision = 1")
          .bind(event.document).first<{ attempts: number; copied_at: number | null }>();
        const attempts = claim?.attempts ?? null;
        try {
          await env.SCANS.put(`published/${event.document}/r1.json`, JSON.stringify({ document: event.document,
            revision: 1, commit: event.ref, files }));
        } catch { throw new Error("copy store"); }

        // `document` is UNINDEXED, so this delete scans every passage. A first copy has none to remove: its batch below
        // is atomic, so only a row that was ready before (copied_at set) can have passages. The delete and the inserts
        // act only while the row is still copying, so when a later tick re-claims a slow copy, whichever batch lands
        // second changes nothing.
        const copying = "(SELECT state FROM copies WHERE document = ?2 AND revision = 1) = 'copying'";
        const statements = claim?.copied_at != null
          ? [db.prepare(`DELETE FROM passages WHERE document = ?1 AND ${copying}`).bind(event.document, event.document)] : [];
        let chunk: string[] = [], size = 2;
        function insert() {
          if (!chunk.length) return;
          statements.push(db.prepare(`INSERT INTO passages (text, document, line, lang)
            SELECT value ->> '$.t', ?2, value ->> '$.l', value ->> '$.g' FROM json_each(?1) WHERE ${copying}`)
            .bind("[" + chunk.join(",") + "]", event.document));
          chunk = []; size = 2;
        }
        for (const passage of passages) {
          const json = JSON.stringify(passage), bytes = encoder.encode(json).length;
          if (chunk.length && size + bytes + 1 > 80_000) insert();
          size += bytes + (chunk.length ? 1 : 0); chunk.push(json);
        }
        insert();
        statements.push(db.prepare(`UPDATE copies SET state = 'ready', note = NULL, "commit" = ?, collection = ?,
          country = ?, language = ?, english = ?, finished_at = ?, excerpt = ?, contributors = ?, copied_at = ?,
          title = ?, printed_title = ?, date = ?, issuer = ?, tags = ?, summary = ?, summary_source = ?, facts_sentence = ?,
          doc_type = ?, event_date = ?, place = ?, region = ?, sighting_country = ?, named_case = ?, sightings = ?,
          sightings_count = ?, conclusion = ?, conclusion_words = ?
          WHERE document = ? AND revision = 1 AND state = 'copying'`)
          .bind(event.ref, collection, country, metadata?.language ?? null, Object.hasOwn(files, number + ".en.md") ? 1 : 0,
            event.at, excerpt, contributors, at, ...description, event.document));
        try { await db.batch(statements); }
        catch {
          if (attempts !== null && attempts >= 3) await db.prepare(`UPDATE copies SET state = 'failed', note = 'copy write'
            WHERE document = ? AND revision = 1 AND state = 'copying'`).bind(event.document).run();
          throw new Error("copy write");
        }
        ready++;
      } catch (error) {
        const fixed = fixedError(error);
        if (fixed.message === "copy digest") {
          await db.prepare(`UPDATE copies SET state = 'failed', note = 'copy digest'
            WHERE document = ? AND revision = 1 AND state = 'copying'`).bind(event.document).run();
        }
        firstError ??= fixed;
      }
    }
    if (firstError) throw firstError;
    return ready;
  } catch (error) { throw fixedError(error); }
}

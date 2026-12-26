import { descriptionFile, settleDescription, siteOrigin, validDescription } from "./describe";
import { hash } from "../accounts/session";
import { installationToken, repositoryFor } from "../registry/github";
import { needsEnglish as englishLanguageSql } from "./reading";
import { waitsForRecut } from "./recut";
import { settledDocument } from "./settle";
import { catchingUp } from "./jobs";
import { write } from "./write";
import { englishDocument, readSource, readTranslation } from "./translation";

export type Refusal = { refused: "evidence" | "path" | "url" };
export type Waiting = { waiting: {
  document: string; collection: string; pins: Record<string, number>; a_event: number; b_event: number;
} };
export type Bundle = {
  document: string; file: string; collection: string; language: string | null; pages: string[];
  files: { path: string; bytes: Uint8Array; blob: string; sha256: string }[];
  digest: string; branch: string; credits: string[];
};
type Environment = { DB: D1Database; SCANS: R2Bucket; ENVIRONMENT: string };
type DocumentRow = { document: string; file: string; collection: string };

// Key reads only: a submitted event also carries page notes, telemetry and counts that publication never needs.
export const describedReadingSql = `SELECT s.id, json_object('describe', t.detail -> '$.describe', 'pages', t.detail -> '$.pages',
    'named_cases', t.detail -> '$.named_cases') AS taken, s.detail -> '$.description' AS description
  FROM units u JOIN events w ON w.id = CASE ? WHEN 'a' THEN u.reading_a ELSE u.reading_b END
    AND w.kind = 'work' AND w.action = 'reading'
  JOIN events t ON t.kind = 'lease' AND t.action = 'taken'
    AND t.idem_key = substr(w.idem_key, 9, length(w.idem_key) - 9 - length(u.id)) || ':taken'
  JOIN events s ON s.kind = 'lease' AND s.action = 'submitted'
    AND s.idem_key = substr(w.idem_key, 9, length(w.idem_key) - 9 - length(u.id)) || ':ended'
  WHERE u.document = ? AND t.document = u.document ORDER BY u.holder_page`;

export function needsEnglish(language: string | null): boolean {
  const value = (language ?? "").toLowerCase();
  return value !== "en" && !value.startsWith("en-");
}

const readySql = `u.document <> u.file || '/d000' AND f.cut_at IS NOT NULL AND NOT ${waitsForRecut("u.document")}
  AND p.kind = 'collection' AND p.state = 'open'
  AND NOT EXISTS (SELECT 1 FROM units g INDEXED BY units_document WHERE g.document = u.document
    AND (g.settled_at IS NULL OR g.text_use IS NOT 'publish' OR g.state = 'finished'
      OR EXISTS (SELECT 1 FROM lines l WHERE l.unit = g.id AND l.status = 'open')))
  AND NOT EXISTS (SELECT 1 FROM description_checks c WHERE c.document = u.document AND c.ready_at IS NULL
    AND json_type(c.pins) = 'object'
    AND (SELECT count(*) FROM json_each(c.pins)) = (SELECT count(*) FROM units g WHERE g.document = u.document)
    AND NOT EXISTS (SELECT 1 FROM json_each(c.pins) pin LEFT JOIN units g ON g.id = pin.key AND g.document = u.document
      WHERE g.id IS NULL OR g.settled_at IS NOT pin.value))
  AND (NOT (${englishLanguageSql}) OR (
    EXISTS (SELECT 1 FROM english e WHERE e.document = u.document)
    AND NOT EXISTS (SELECT 1 FROM english e WHERE e.document = u.document AND e.ready_at IS NULL)))`;

export async function candidate(db: D1Database): Promise<DocumentRow | null> {
  // One row a document first: readySql reads every page of its document, so it must not run once a page.
  return db.prepare(`WITH settled AS MATERIALIZED (
      SELECT document, file, collection, max(settled_at) AS settled_at FROM units INDEXED BY units_publish
      WHERE settled_at IS NOT NULL AND state <> 'finished' GROUP BY document, file, collection)
    SELECT u.document, u.file, u.collection FROM settled u
    JOIN files f ON f.id = u.file JOIN projects p ON p.id = u.collection
    WHERE ${readySql}
      AND NOT EXISTS (SELECT 1 FROM publications r WHERE r.document = u.document AND r.revision = 1)
      AND NOT EXISTS (SELECT 1 FROM publications r WHERE r.file = u.file AND r.state IN ('opening', 'open'))
    ORDER BY coalesce((SELECT max(e.ready_at) FROM english e WHERE e.document = u.document), u.settled_at), u.document
    LIMIT 1`).first<DocumentRow>();
}

const readyRead = (db: D1Database, document: string) => db.prepare(`SELECT 1 FROM units u INDEXED BY units_publish
    JOIN files f ON f.id = u.file JOIN projects p ON p.id = u.collection
    WHERE u.document = ? AND u.settled_at IS NOT NULL AND u.state <> 'finished' AND ${readySql} LIMIT 1`).bind(document);
export async function ready(db: D1Database, document: string): Promise<boolean> {
  return (await readyRead(db, document).first()) !== null;
}

type FilePage = {
  id: string; document: string; holder_page: number; scan_use: string; holder_url: string | null;
  scan_sha256: string | null; text_use: string; settled_at: number | null;
};
type EnglishRound = { id: string; ready_at: number | null; source: string | null; pages: string | null };
type Person = { handle: string | null; deleted_at: number | null; project: number };
type Reader = { agent: string | null; person: string | null; family: string | null; model: string | null; effort: string | null };
type AuditReader = { owner: string; family: string; model: string; effort: string | null; project: boolean };
type EnglishAuditBlock = {
  id: string; lines: [number, number]; sha256: string; a: string; a_receipt: string; b: string; b_receipt: string;
  arbiter: string; question?: string; arbiter_receipt: string; answer?: "a" | "b" | "arbiter" | "text";
  text?: string; by?: string; reader?: string; lang?: string;
  check?: { reader: string; answer: "cannot_tell"; reason: string };
};
type EnglishAudit = {
  ready_at: number; translators?: string[]; arbiter?: string;
  source_pages: { page: string; settled_at: number }[]; blocks: EnglishAuditBlock[];
};
const encoder = new TextEncoder();
const last = (id: string) => id.slice(id.lastIndexOf("/") + 1);
const json = (value: unknown) => JSON.stringify(value, null, 1) + "\n";
const unique = (values: string[]) => [...new Set(values)].sort();

class EvidenceFailure extends Error {}
function evidence(): never { throw new EvidenceFailure(); }

async function digestBytes(algorithm: "SHA-1" | "SHA-256", bytes: Uint8Array) {
  const digest = await crypto.subtle.digest(algorithm, bytes);
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, "0")).join("");
}

export async function bundle(env: Environment, document: string): Promise<Bundle | Refusal | Waiting> {
  const db = env.DB;
  const metadata = await db.prepare(`SELECT u.file, u.collection, p.data ->> '$.language' AS language
    FROM units u JOIN projects p ON p.id = u.collection WHERE u.document = ? LIMIT 1`)
    .bind(document).first<{ file: string; collection: string; language: string | null }>();
  if (!metadata) throw new Error("not ready");
  const { file, collection, language } = metadata;
  const separator = collection.indexOf("-");
  const name = file.startsWith(collection + "/") ? file.slice(collection.length + 1) : "";
  if (separator <= 0 || !name || name.startsWith(".") || name.includes("..") || /[\x00-\x1f\x7f\\]/.test(name)
    || encoder.encode(name).length > 100) return { refused: "path" };
  const { results: names } = await db.prepare("SELECT id FROM files WHERE collection = ?").bind(collection).all<{ id: string }>();
  if (names.some(row => row.id !== file && row.id.slice(collection.length + 1).toLowerCase() === name.toLowerCase())) {
    return { refused: "path" };
  }
  const { results: filePages } = await db.prepare(`SELECT id, document, holder_page, scan_use, holder_url,
    scan_sha256, text_use, settled_at FROM units WHERE file = ? ORDER BY holder_page`).bind(file).all<FilePage>();
  for (const page of filePages) {
    if (page.scan_use !== "holder_link") continue;
    try {
      const url = new URL(page.holder_url!);
      if (!page.holder_url?.startsWith("https://") || url.username || url.password) return { refused: "url" };
    } catch { return { refused: "url" }; }
  }

  const { results: rounds } = await db.prepare("SELECT id, ready_at, source, pages FROM english WHERE document = ?")
    .bind(document).all<EnglishRound>();
  if (rounds.length > 1) return { refused: "evidence" };
  let settled: Awaited<ReturnType<typeof settledDocument>>;
  let english: Awaited<ReturnType<typeof englishDocument>> = [];
  try { settled = await settledDocument(db, env.SCANS, document); }
  catch { return { refused: "evidence" }; }
  if (settled === null) throw new Error("not ready");
  const original = settled;
  if (needsEnglish(language)) {
    try { english = await englishDocument(db, env.SCANS, document); }
    catch { return { refused: "evidence" }; }
    if (english === null) throw new Error("not ready");
  }

  try {
    const path = "projects/" + file + ".yaml";
    const registry = await db.prepare('SELECT "commit", blob FROM registry_files WHERE path = ?')
      .bind(path).first<{ commit: string; blob: string }>();
    if (!registry) evidence();
    const { results: cuts } = await db.prepare(`SELECT c.detail FROM leases k JOIN events c
      ON c.kind = 'work' AND c.idem_key = 'cut:' || k.id
      WHERE k.document = ? AND k.kind = 'cutting' ORDER BY c.id DESC`).bind(file).all<{ detail: string }>();
    if (!cuts.length) evidence();
    const history = cuts.map(c => JSON.parse(c.detail) as { documents: Record<string, [number, number]>; retired: string[] });
    const cut = Object.entries(history[0].documents).map(([id, [first, lastPage]]) => ({ document: last(id), first, last: lastPage }))
      .sort((a, b) => a.first - b.first);
    const retired = unique(history.flatMap(c => c.retired.map(last)).filter(id => id !== "d000"))
      .sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
    let withdrawals: { document: string; pages: string; date: string; revision: number }[];
    try {
      const result = await db.prepare(`SELECT document, pages, date, revision FROM withdrawals
        WHERE document IN (SELECT DISTINCT document FROM units WHERE file = ?)
        ORDER BY at, document`).bind(file).all<{ document: string; pages: string; date: string; revision: number }>();
      if (!result.success) evidence();
      withdrawals = result.results;
    } catch { evidence(); }
    const withdrawnPages = new Set<string>();
    const marks = withdrawals.map(row => {
      const pages: unknown = JSON.parse(row.pages);
      if (!Array.isArray(pages) || pages.some(page => typeof page !== "string")) evidence();
      for (const page of pages) withdrawnPages.add(page);
      // The archive's own day, not the merge time: marks.ts needs the entry unchanged.
      return { document: last(row.document), pages: pages.map(last), date: row.date, revision: row.revision };
    });
    const fileYaml = {
      file, registry: { repository: repositoryFor(env.ENVIRONMENT), path, commit: registry.commit, blob: registry.blob },
      pages: filePages.map(page => ({ page: last(page.id), position: page.holder_page, scan: page.scan_use,
        address: page.scan_use === "shown" ? "scans/" + page.id : page.scan_use === "holder_link" ? page.holder_url : null,
        sha256: page.scan_sha256, text: withdrawnPages.has(page.id) ? "withdrawn" : page.text_use })), cut, retired,
      ...(marks.length ? { withdrawals: marks } : {}),
    };

    const people = new Map<string, Person>();
    const credited = new Set<string>();
    async function person(id: string | null) {
      if (!id) evidence();
      if (!people.has(id)) {
        const row = await db.prepare("SELECT handle, deleted_at, project FROM people WHERE id = ?").bind(id).first<Person>();
        if (!row || (row.deleted_at === null && !row.handle)) evidence();
        people.set(id, row);
      }
      credited.add(id);
      return people.get(id)!;
    }
    async function handle(id: string | null) {
      const row = await person(id);
      return row.deleted_at !== null ? "former volunteer" : row.handle!;
    }
    const readers: Record<string, AuditReader> = {};
    const readerIds = new Map<string, string>();
    async function reader(row: Reader) {
      if (!row.agent || !row.person || !row.family || !row.model) evidence();
      const owner = await person(row.person);
      const key = row.agent + "\u0000" + row.model;
      if (!readerIds.has(key)) {
        const id = "r" + (readerIds.size + 1);
        readerIds.set(key, id);
        readers[id] = { owner: await handle(row.person), family: row.family, model: row.model,
          effort: row.effort, project: owner.project === 1 };
      }
      return readerIds.get(key)!;
    }
    const settlers: string[] = [], deciders: string[] = [];
    const pages = [];
    let markdown = "", rawA = "", rawB = "", rawC = "", englishMarkdown = "";
    for (const page of original) {
      const marker = "=== " + last(page.page) + " ===\n";
      markdown += marker + page.text.split("\n").map((line, n) => line === "" ? "\n" : line + `  <!-- l${n + 1} -->\n`).join("");
      rawA += marker + page.evidence.raw[0].text + "\n";
      rawB += marker + page.evidence.raw[1].text + "\n";
      const third = page.evidence.raw.find(entry => entry.side === "c");
      if (third) rawC += marker + third.text + "\n";
      const raw = [];
      const readingIds = new Map<number, string>();
      for (const entry of page.evidence.raw) {
        const row = await db.prepare(`SELECT agent, person, family, model, detail ->> '$.effort' AS effort FROM events
          WHERE id = ? AND kind = 'work' AND action = 'reading' AND item = ?`)
          .bind(entry.event, page.page).first<Reader>();
        if (!row) evidence();
        const id = await reader(row);
        readingIds.set(entry.event, id);
        raw.push({ reader: id, bytes: encoder.encode(entry.text).length, sha256: entry.sha256 });
      }
      const choices = [];
      for (const choice of page.evidence.choices) choices.push({ a: choice.a, b: choice.b, answer: choice.answer,
        ...(choice.answer === "text" ? { text: choice.text } : {}),
        ...("reader" in choice ? { reader: readingIds.get(choice.reader!) ?? evidence() } : { by: await handle(choice.person!) }) });
      for (const id of page.evidence.settlers) settlers.push(await handle(id));
      pages.push({ page: last(page.page), settled_at: page.evidence.settled_at, rule: page.rule,
        ...(page.evidence.look ? { look: page.evidence.look } : {}), raw, choices });
      englishMarkdown += marker;
      for (const block of english.filter(block => block.page === page.page)) {
        const [first, end] = block.lines;
        englishMarkdown += `<!-- l${first}${first === end ? "" : "-l" + end} -->\n` + block.english + "\n\n";
      }
    }

    let englishAudit: EnglishAudit | undefined;
    if (needsEnglish(language)) {
      if (rounds.length !== 1 || rounds[0].ready_at === null) evidence();
      const round = rounds[0];
      const pinned: unknown = JSON.parse(round.pages ?? "null");
      if (!pinned || typeof pinned !== "object" || Array.isArray(pinned)) evidence();
      const timestamps = pinned as Record<string, number>;
      if (Object.keys(timestamps).length !== original.length
        || original.some(page => timestamps[page.page] !== page.evidence.settled_at)) evidence();
      // Empty rounds pin pages in D1 but prepareEnglish intentionally writes no source object.
      let sourcePages = original.map(page => ({ page: last(page.page), settled_at: timestamps[page.page] }));
      if (round.source !== null) {
        const source = await readSource(env.SCANS, round.source);
        if (!source || source.document !== document || source.pages.length !== original.length
          || source.pages.some((page, i) => page.page !== original[i].page || page.revision !== original[i].revision
            || page.settled_at !== original[i].evidence.settled_at)) evidence();
        sourcePages = source.pages.map(page => ({ page: last(page.page), settled_at: page.settled_at }));
      } else if (english.length) evidence();
      const blocks: EnglishAuditBlock[] = [];
      let translators: string[] | undefined, arbiterId: string | undefined;
      const translations = new Map<number, NonNullable<Awaited<ReturnType<typeof readTranslation>>>>();
      for (const block of english) {
        const { a, b, arbiter, decision } = block.evidence;
        if (block.round !== round.id || new Set([a.event, b.event, arbiter.event]).size !== 3) evidence();
        const slots = [a, b, arbiter];
        const ids = [];
        const texts = [];
        // Only these freshly checked evidence events may be passed to readTranslation.
        for (const slot of slots) {
          ids.push(await reader({ ...slot, effort: null }));
          if (!translations.has(slot.event)) {
            const value = await readTranslation(db, env.SCANS, slot.event, round.id, slot === arbiter ? "arbitration" : "translation");
            if (value === null) evidence();
            translations.set(slot.event, value);
          }
          const text = translations.get(slot.event)!.find(t => t.id === block.id);
          if (!text || await hash(JSON.stringify([text.text, text.question ?? null])) !== slot.passage_sha256) evidence();
          texts.push(text);
        }
        translators = ids.slice(0, 2); arbiterId = ids[2];
        if (Boolean(decision) !== (texts[2].question !== undefined)) evidence();
        let flag: { lang: string | null } | null = null;
        let checker: string | undefined, check: EnglishAuditBlock["check"];
        if (decision) {
          flag = await db.prepare(`SELECT CASE WHEN d.kind = 'work' THEN f.language ELSE d.detail ->> '$.lang' END AS lang
            FROM flags f JOIN events d ON d.id = f.decision WHERE f.round = ? AND f.passage = ? AND d.id = ?`)
            .bind(round.id, block.id, decision.event).first<{ lang: string | null }>();
          if (!flag?.lang) evidence();
          const checkedReader = async (event: number) => {
            const row = await db.prepare(`SELECT agent, person, family, model, detail ->> '$.effort' AS effort
              FROM events WHERE id = ? AND kind = 'work' AND action = 'flag_check'`)
              .bind(event).first<Reader>();
            if (!row) evidence();
            return reader(row);
          };
          if (decision.agent) checker = await checkedReader(decision.event);
          else {
            deciders.push(await handle(decision.person));
            if (decision.check) check = { reader: await checkedReader(decision.check.event),
              answer: "cannot_tell", reason: decision.check.reason };
          }
        }
        blocks.push({ id: block.id, lines: block.lines, sha256: block.sha256,
          a: texts[0].text, a_receipt: a.passage_sha256, b: texts[1].text, b_receipt: b.passage_sha256,
          arbiter: texts[2].text, ...(decision ? { question: texts[2].question! } : {}), arbiter_receipt: arbiter.passage_sha256,
          ...(decision ? { answer: decision.answer, ...(decision.answer === "text" ? { text: decision.text! } : {}),
            ...(checker ? { reader: checker } : { by: await handle(decision.person) }), lang: flag!.lang!,
            ...(check ? { check } : {}) } : {}),
        });
      }
      englishAudit = { ready_at: round.ready_at!, ...(translators ? { translators, arbiter: arbiterId! } : {}),
        source_pages: sourcePages, blocks };
    }
    // A description belongs to a whole-document lease, not just to any reading of one page.
    async function describedReading(side: "a" | "b") {
      const { results } = await db.prepare(describedReadingSql).bind(side, document)
        .all<{ id: number; taken: string; description: string | null }>();
      if (results.length !== original.length || results.some(row => row.id !== results[0].id)) return null;
      const taken = JSON.parse(results[0].taken);
      if (taken.describe !== true || !taken.pages || typeof taken.pages !== "object" || Array.isArray(taken.pages)
        || Object.keys(taken.pages).length !== original.length || original.some(page => !Object.hasOwn(taken.pages, page.page))) return null;
      const description = results[0].description === null ? null : validDescription(JSON.parse(results[0].description));
      if (!description) return null;
      return { event: results[0].id, description, namedCases: Array.isArray(taken.named_cases)
        && taken.named_cases.every((value: unknown) => typeof value === "string") ? taken.named_cases as string[] : [] };
    }
    let description: string | undefined;
    let waiting: Waiting | undefined;
    const a = await describedReading("a"), b = await describedReading("b");
    if (a && b) {
      const pins = Object.fromEntries(original.map(page => [page.page, page.evidence.settled_at]));
      const checked = await db.prepare(`SELECT c.pins, e.person, e.model, e.at, e.detail FROM description_checks c
        JOIN events e ON e.id = c."check" AND e.kind = 'lease' AND e.action = 'submitted'
        WHERE c.document = ? AND c.ready_at IS NOT NULL AND c.a_event = ? AND c.b_event = ?`)
        .bind(document, a.event, b.event).first<{ pins: string; person: string | null; model: string | null; at: number; detail: string }>();
      let check: ReturnType<typeof validDescription> = null;
      if (checked) {
        let stored: unknown;
        try { stored = JSON.parse(checked.pins); } catch { stored = null; }
        if (stored && typeof stored === "object" && !Array.isArray(stored)
          && Object.keys(stored).length === original.length
          && original.every(page => (stored as Record<string, unknown>)[page.page] === pins[page.page])) {
          check = validDescription(JSON.parse(checked.detail).description);
        }
      }
      const settled = settleDescription({ a: a.description, b: b.description, check, namedCases: a.namedCases,
        original: original.map(page => page.text).join("\n"),
        english: needsEnglish(language) ? english.map(block => block.english).join("\n") : null, document });
      if ("waiting" in settled) waiting = { waiting: { document, collection, pins, a_event: a.event, b_event: b.event } };
      else {
        if (check && !checked!.model) evidence();
        description = descriptionFile({ settled, a: a.description, b: b.description,
          check: check ? { reader: await handle(checked!.person), model: checked!.model!, description: check } : null,
          namedCases: a.namedCases, origin: siteOrigin(env.ENVIRONMENT), document,
          at: Math.max(...Object.values(pins), englishAudit?.ready_at ?? 0, check ? checked!.at : 0) });
      }
    }
    // A page changed after the evidence read must not produce an apparently consistent snapshot.
    const { results: current } = await db.prepare(`SELECT id, settled_at FROM units WHERE document = ? ORDER BY holder_page`)
      .bind(document).all<{ id: string; settled_at: number | null }>();
    const snapshot = filePages.filter(page => page.document === document);
    if (snapshot.length !== original.length || snapshot.some((page, i) => page.id !== original[i].page
      || page.settled_at !== original[i].evidence.settled_at)) evidence();
    if (current.length !== original.length || current.some((page, i) => page.id !== original[i].page
      || page.settled_at !== original[i].evidence.settled_at)) evidence();
    if (waiting) return waiting;
    const audit = { format: 1, document, revision: 1, language, readers, pages,
      ...(englishAudit ? { english: englishAudit } : {}), settlers: unique(settlers), deciders: unique(deciders) };
    const base = collection.slice(0, separator) + "/" + collection + "/" + name + "/";
    const number = last(document);
    const contents: Record<string, string> = { "file.yaml": json(fileYaml),
      [number + ".md"]: markdown, [number + ".raw-1.md"]: rawA, [number + ".raw-2.md"]: rawB,
      [number + ".audit.json"]: json(audit), ...(rawC ? { [number + ".raw-3.md"]: rawC } : {}), ...(englishAudit ? { [number + ".en.md"]: englishMarkdown } : {}),
      ...(description === undefined ? {} : { [number + ".description.md"]: description }) };
    const files = [];
    for (const path of Object.keys(contents).sort()) {
      const bytes = encoder.encode(contents[path]);
      const header = encoder.encode(`blob ${bytes.length}\0`);
      const object = new Uint8Array(header.length + bytes.length);
      object.set(header); object.set(bytes, header.length);
      files.push({ path: base + path, bytes, blob: await digestBytes("SHA-1", object), sha256: await digestBytes("SHA-256", bytes) });
    }
    const digest = await hash(files.map(f => f.path + "\t" + f.blob + "\n").join(""));
    const credits = unique([...credited].flatMap(id => {
      const row = people.get(id)!;
      return row.project === 0 && row.deleted_at === null ? [row.handle!] : [];
    }));
    return { document, file, collection, language, pages: original.map(page => page.page), files, digest,
      branch: `publish/${(await hash(document)).slice(0, 16)}/r1-${digest.slice(0, 12)}`, credits };
  } catch (error) {
    if (error instanceof EvidenceFailure || error instanceof SyntaxError) return { refused: "evidence" };
    throw error;
  }
}

export function archiveFor(environment: string): string {
  if (environment === "staging") return "stillaloneorg/archive-staging";
  if (environment === "production") return "stillaloneorg/archive";
  throw new Error("unknown environment");
}

export const signOff = "Signed-off-by: estantef <2853530+fredestante@users.noreply.github.com>";
type PublisherEnvironment = Environment & { GITHUB_APP_KEY: string; PUBLICATION_PAUSED?: string };
export type ArchiveFile = { path: string } & ({ bytes: Uint8Array } | { blob: string });
type StoredFiles = Record<string, { blob: string; sha256: string }>;
type Publication = {
  document: string; revision: number; file: string; repository: string; branch: string;
  files: string; state: string; reason: string | null; pr: number | null; head: string | null;
  landed: string | null; opened_at: number; checked_at: number | null;
};
type Pull = {
  number: number; state: "open" | "closed"; merged: boolean; merge_commit_sha: string | null;
  head: { sha: string; ref: string | null; repo: string | null }; base: { ref: string; repo: { full_name: string } };
};
class GitHubRefusal extends Error {}
const replyError = () => new Error("Archive GitHub reply");
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw replyError();
  return value as Record<string, unknown>;
}
function nonempty(value: unknown): string {
  if (typeof value !== "string" || !value.length) throw replyError();
  return value;
}
function codeSpan(text: string) {
  const fence = "`".repeat(1 + Math.max(0, ...(text.match(/`+/g) ?? []).map(run => run.length)));
  return fence + " " + text + " " + fence;
}
function pullNumber(value: unknown): number {
  if (!Number.isSafeInteger(value) || (value as number) < 1) throw replyError();
  return value as number;
}
function parsePull(value: unknown): Pull {
  const data = object(value);
  if ((data.state !== "open" && data.state !== "closed") || typeof data.merged !== "boolean"
    || (data.merged && (typeof data.merge_commit_sha !== "string" || !data.merge_commit_sha))) throw replyError();
  const head = object(data.head);
  const repo = head.repo && typeof head.repo === "object" && !Array.isArray(head.repo)
    ? (head.repo as Record<string, unknown>).full_name : null;
  return { number: pullNumber(data.number), state: data.state, merged: data.merged,
    merge_commit_sha: data.merged ? nonempty(data.merge_commit_sha) : null,
    head: { sha: nonempty(head.sha), ref: typeof head.ref === "string" && head.ref.length ? head.ref : null,
      repo: typeof repo === "string" && repo.length ? repo : null },
    base: { ref: nonempty(object(data.base).ref), repo: { full_name: nonempty(object(object(data.base).repo).full_name) } } };
}
function rateLimit(response: Response) {
  if ((response.status === 403 || response.status === 429)
    && (response.headers.has("retry-after") || response.headers.get("x-ratelimit-remaining") === "0")) {
    throw new Error("rate limited");
  }
  return response;
}

// One client and one installation token belong to a tick. Only content writes are paced.
export async function archiveClient(env: PublisherEnvironment, fetchFn: typeof fetch = fetch, delay = 1000) {
  const repository = archiveFor(env.ENVIRONMENT);
  const tokenFetch: typeof fetch = async (input, init) => rateLimit(await fetchFn(input, init));
  const token = await installationToken(env, repository, { contents: "write", pull_requests: "write", actions: "read" }, "Archive", tokenFetch);
  const prefix = `https://api.github.com/repos/${repository}/`;
  const headers = { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "stillalone-publisher", Authorization: "Bearer " + token, "Content-Type": "application/json" };
  let lastWrite: number | null = null;
  async function request(method: string, path: string, body?: unknown, allowed: number[] = [], creation = false): Promise<unknown> {
    if (method !== "GET") {
      if (lastWrite !== null) {
        const remaining = lastWrite + delay - Date.now();
        if (remaining > 0) await new Promise(resolve => setTimeout(resolve, remaining));
      }
      lastWrite = Date.now();
    }
    const response = rateLimit(await fetchFn(prefix + path, {
      method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }));
    if (allowed.includes(response.status)) return response.status;
    if (!response.ok) {
      if (creation && (response.status === 413 || response.status === 422)) throw new GitHubRefusal();
      throw new Error(`Archive GitHub HTTP ${response.status}`);
    }
    return response.json().catch(() => { throw replyError(); });
  }
  const ref = async (branch: string, missing = false) => {
    const value = await request("GET", "git/ref/heads/" + branch, undefined, missing ? [404] : []);
    return value === 404 ? null : nonempty(object(object(value).object).sha);
  };
  const find = async (branch: string, since: number) => {
    const value = await request("GET", "pulls?head=stillaloneorg:" + branch + "&state=all");
    if (!Array.isArray(value)) throw replyError();
    const match = value.find(item => {
      const data = object(item);
      if (nonempty(object(data.head).ref) !== branch) return false;
      if (data.state === "closed" && data.merged_at === null) {
        const created = typeof data.created_at === "string" ? Date.parse(data.created_at) / 1000 : NaN;
        if (!Number.isFinite(created)) throw replyError();
        if (created < since - 60) return false;
      }
      return true;
    });
    if (!match) return null;
    const data = object(match);
    return { pr: pullNumber(data.number), head: nonempty(object(data.head).sha) };
  };
  const getPull = async (pr: number) => parsePull(await request("GET", "pulls/" + pr));
  const verifierRun = async (head: string) => {
    const value = object(await request("GET", "actions/workflows/verify.yml/runs?head_sha=" + encodeURIComponent(head) + "&event=pull_request"));
    if (!Array.isArray(value.workflow_runs)) throw replyError();
    const runs = value.workflow_runs.map(item => {
      const run = object(item);
      if (!Number.isSafeInteger(run.id) || typeof run.status !== "string"
        || (run.conclusion !== null && typeof run.conclusion !== "string")) throw replyError();
      return { id: run.id as number, status: run.status, conclusion: run.conclusion, mine: run.head_sha === head && run.event === "pull_request" };
    });
    // The query filters are GitHub's; a run of another head or event never counts even if they are ignored.
    return runs.filter(run => run.mine).sort((a, b) => b.id - a.id)[0] ?? null;
  };
  const brings = async (head: string, files: StoredFiles) => {
    const value = object(await request("GET", "compare/main..." + encodeURIComponent(head)));
    if (!Number.isSafeInteger(value.ahead_by) || (value.ahead_by as number) < 0
      || !Array.isArray(value.commits) || !Array.isArray(value.files)) throw replyError();
    const commits = value.commits.map(item => nonempty(object(item).sha));
    const entries = value.files.map(item => {
      const entry = object(item);
      return { path: nonempty(entry.filename), status: nonempty(entry.status), sha: nonempty(entry.sha) };
    });
    if (value.ahead_by !== 1 || commits.length !== 1 || commits[0] !== head) return false;
    const seen = new Set<string>();
    for (const entry of entries) {
      if (!Object.hasOwn(files, entry.path) || seen.has(entry.path) || entry.sha !== files[entry.path].blob
        || (last(entry.path) === "file.yaml" ? !["added", "modified"].includes(entry.status) : entry.status !== "added")) return false;
      seen.add(entry.path);
    }
    return Object.keys(files).every(path => last(path) === "file.yaml" || seen.has(path));
  };
  const merge = (pr: number, head: string, title: string) => request("PUT", "pulls/" + pr + "/merge",
    { merge_method: "merge", sha: head, commit_title: title, commit_message: signOff }, [405, 409]);
  const close = async (pr: number) => {
    const value = await request("PATCH", "pulls/" + pr, { state: "closed" }, [422]);
    // The close can race a merge. Always read again if the close reports it merged.
    if (value === 422) {
      const pull = await getPull(pr);
      if (pull.state === "open" && !pull.merged) throw replyError();
      return pull;
    }
    const pull = parsePull(value);
    return pull.merged ? getPull(pr) : pull;
  };
  async function landedFiles(commit: string, folder: string): Promise<StoredFiles | null> {
    let tree = nonempty(object(object(await request("GET", "git/commits/" + commit)).tree).sha);
    for (const part of [...folder.split("/"), null]) {
      const value = object(await request("GET", "git/trees/" + tree));
      if (value.truncated !== false || !Array.isArray(value.tree)) throw replyError();
      const entries = value.tree.map(item => {
        const entry = object(item);
        if (entry.type !== "tree" && entry.type !== "blob" && entry.type !== "commit") throw replyError();
        return { path: nonempty(entry.path), type: entry.type, sha: nonempty(entry.sha) };
      });
      if (part === null) return Object.fromEntries(entries.map(e => [folder + "/" + e.path, { blob: e.sha, sha256: "" }]));
      const entry = entries.find(e => e.path === part);
      if (!entry || entry.type !== "tree") return null;
      tree = entry.sha;
    }
    return null;
  }
  async function open(bundle: Pick<Bundle, "document" | "language" | "pages" | "files">, branch: string, head: string, since: number) {
    const title = `Publish ${bundle.document} (revision 1)`;
    const folder = bundle.files[0].path.slice(0, bundle.files[0].path.lastIndexOf("/"));
    const body = `${codeSpan(bundle.document)}\n\n${bundle.pages.length} pages. Language: ${bundle.language ?? "unknown"}.\n\n`
      + `Verify: ${codeSpan("node scripts/verify.ts '" + (folder + "/" + last(bundle.document)).replace(/'/g, "'\\''") + "'")}\n\n`
      + `Still Alone, ${codeSpan(bundle.document)}, https://github.com/${repository}/tree/${head}/${folder.split("/").map(encodeURIComponent).join("/")}, `
      + "CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/), first publication (revision 1)";
    return openPull(branch, head, since, title, body);
  }
  async function openPull(branch: string, head: string, since: number, title: string, body: string) {
    const value = await request("POST", "pulls", { head: branch, base: "main", title, body }, [422], true);
    if (value === 422) {
      const existing = await find(branch, since);
      if (!existing) throw new GitHubRefusal();
      return existing;
    }
    const data = object(value);
    return { pr: pullNumber(data.number), head: nonempty(object(data.head).sha) };
  }
  async function blob(bytes: Uint8Array): Promise<string> {
    const content = btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(""));
    return nonempty(object(await request("POST", "git/blobs", { content, encoding: "base64" }, [], true)).sha);
  }
  async function createCommit(files: ArchiveFile[], branch: string, message: string): Promise<string> {
    const base = (await ref("main"))!;
    const baseTree = nonempty(object(object(await request("GET", "git/commits/" + base)).tree).sha);
    const tree = nonempty(object(await request("POST", "git/trees", { base_tree: baseTree,
      tree: files.map(f => ({ path: f.path, mode: "100644", type: "blob", ...("bytes" in f
        ? { content: new TextDecoder("utf-8", { ignoreBOM: true, fatal: false }).decode(f.bytes) } : { sha: f.blob }) })),
    }, [], true)).sha);
    let head = nonempty(object(await request("POST", "git/commits", { tree, parents: [base], message }, [], true)).sha);
    const reference = await request("POST", "git/refs", { ref: "refs/heads/" + branch, sha: head }, [422], true);
    if (reference === 422) {
      const existing = await ref(branch, true);
      if (existing === null) throw new GitHubRefusal();
      head = existing;
    } else head = nonempty(object(object(reference).object).sha);
    return head;
  }
  async function create(bundle: Bundle, since: number) {
    const title = `Publish ${bundle.document} (revision 1)`;
    const message = `${title}\n\n${bundle.pages.length} pages of ${bundle.collection}.\n\n`
      + bundle.credits.map(h => `Co-authored-by: ${h} <${h}@users.noreply.stillalone.org>\n`).join("") + signOff;
    const head = await createCommit(bundle.files, bundle.branch, message);
    return open(bundle, bundle.branch, head, since);
  }
  return { find, ref, getPull, verifierRun, brings, merge, close, landedFiles, open, create, blob, createCommit, openPull };
}

// Callers own the tick's merge budget. Reserve it only at the merge call; an
// uncertain reply keeps it reserved, while 405/409 explicitly release it.
export async function mergeVerified(
  github: Awaited<ReturnType<typeof archiveClient>>, repository: string, pull: Pull,
  row: { pr: number; head: string | null; branch: string | null; opened_at: number; files: StoredFiles },
  at: number, title: string, useMerge: (used: boolean) => void,
): Promise<"merged" | "waiting"> {
  if (pull.head.sha !== row.head || pull.head.ref !== row.branch || pull.head.repo !== repository
    || pull.base.repo.full_name !== repository || pull.base.ref !== "main") throw new Error("Archive head moved");
  const run = await github.verifierRun(row.head);
  if (run === null || run.status !== "completed") {
    if (at - row.opened_at > 3600) throw new Error("Verify archive missing");
    return "waiting";
  }
  if (run.conclusion !== "success") throw new Error("Verify archive failed");
  if (!await github.brings(row.head, row.files)) throw new Error("Archive head moved");
  useMerge(true);
  const result = await github.merge(row.pr, row.head, title);
  if (result === 405 || result === 409) {
    useMerge(false); throw new Error(`Archive GitHub HTTP ${result}`);
  }
  return "merged";
}

// Existing publications survive a cleared cut and a paused project.
const publishableSql = `EXISTS (SELECT 1 FROM units WHERE document = ?1)
  AND (SELECT p.kind FROM units u JOIN projects p ON p.id = u.collection WHERE u.document = ?1 LIMIT 1) = 'collection'
  AND NOT EXISTS (SELECT 1 FROM units u WHERE u.document = ?1
    AND (u.settled_at IS NULL OR u.text_use IS NOT 'publish'
      OR EXISTS (SELECT 1 FROM lines l WHERE l.unit = u.id AND l.status = 'open')))`;
const publishableRead = (db: D1Database, document: string) => db.prepare(`SELECT 1 WHERE ${publishableSql}`).bind(document);
async function stillPublishable(db: D1Database, document: string): Promise<boolean> {
  return !!await publishableRead(db, document).first();
}
function storedFiles(value: Bundle): string {
  return JSON.stringify(Object.fromEntries(value.files.map(f => [f.path, { blob: f.blob, sha256: f.sha256 }])));
}
function readFiles(row: Publication): StoredFiles {
  const value = JSON.parse(row.files) as StoredFiles;
  if (!value || typeof value !== "object" || Array.isArray(value) || !Object.keys(value).length
    || Object.values(value).some(f => !f || typeof f.blob !== "string" || typeof f.sha256 !== "string")) throw new Error("publication failed");
  return value;
}
const fixedPublicationError = (error: unknown): Error => {
  const message = error instanceof Error ? error.message : "";
  return new Error(/^(Archive GitHub HTTP [1-5][0-9]{2}|Invalid installation token response|Missing installation token|Unknown archive repository|Archive GitHub reply|Verify archive failed|Verify archive missing|Archive head moved|rate limited|registry stale|not ready|unknown environment|publication failed)( \(document [0-9a-f]{16}\))?$/.test(message)
    ? message : "publication failed");
};

export async function publish(env: PublisherEnvironment, at: number, fetchFn = fetch, delay = 1000): Promise<number> {
  const paused = !!env.PUBLICATION_PAUSED;
  try {
    const db = env.DB, repository = archiveFor(env.ENVIRONMENT);
    const { results: live } = await db.prepare(`SELECT * FROM publications INDEXED BY publications_live
      WHERE state IN ('opening', 'open')${paused ? " AND state = 'open'" : ""} AND repository = ? ORDER BY checked_at NULLS FIRST LIMIT 10`).bind(repository).all<Publication>();
    const nextCandidate = paused ? null : await candidate(db);
    if (!live.length && !nextCandidate) return 0;
    // A sync that stopped before the head it read may have a hold still to apply.
    const registry = await db.prepare("SELECT last_success FROM job_runs WHERE job = 'registry' AND note IS NOT ?")
      .bind(catchingUp).first<number>("last_success");
    if (registry !== at) throw new Error("registry stale");
    let clientPromise: ReturnType<typeof archiveClient> | undefined;
    const client = () => clientPromise ??= archiveClient(env, fetchFn, delay);
    let creationUsed = false;
    let mergeUsed = false;
    let firstError: Error | undefined;
    const changed = new Set<string>();
    async function update(row: Publication, state: string, reason: string | null = null, landed: string | null = null) {
      const result = await db.prepare(`UPDATE publications SET state = ?, reason = ?, landed = ?, checked_at = ?
        WHERE document = ? AND revision = 1 AND state = ? AND branch = ?`)
        .bind(state, reason, landed, at, row.document, row.state, row.branch).run();
      if (result.meta.changes) { changed.add(row.document); row.state = state; }
    }
    async function setOpen(row: Publication, pull: { pr: number; head: string }): Promise<boolean> {
      const result = await db.prepare(`UPDATE publications SET state = 'open', pr = ?, head = ?, checked_at = ?
        WHERE document = ? AND revision = 1 AND state = 'opening' AND branch = ?`)
        .bind(pull.pr, pull.head, at, row.document, row.branch).run();
      if (!result.meta.changes) return false;
      changed.add(row.document); row.state = "open"; row.pr = pull.pr; row.head = pull.head; return true;
    }
    async function setCreated(row: Publication, pull: { pr: number; head: string }) {
      if (await setOpen(row, pull)) return;
      const pr = await db.prepare("SELECT pr FROM publications WHERE document = ? AND revision = 1")
        .bind(row.document).first<number>("pr");
      if (pr !== pull.pr) await (await client()).close(pull.pr);
    }
    async function finish(row: Publication, commit: string, files: StoredFiles) {
      const pages = (await db.prepare("SELECT id FROM units WHERE document = ? ORDER BY holder_page")
        .bind(row.document).all<{ id: string }>()).results.map(p => p.id);
      const collection = await db.prepare("SELECT collection FROM units WHERE document = ? LIMIT 1").bind(row.document).first<string>("collection");
      const key = `publication:${row.document}:1`;
      const detail = JSON.stringify({ revision: 1, repository, pr: row.pr, commit, pages,
        files: Object.fromEntries(Object.entries(files).map(([p, f]) => [p, f.sha256])) });
      try {
        const receipt = await write(db, "finished", key, [
          db.prepare(`INSERT INTO events (at, kind, action, idem_key, collection, document, n, ref, detail)
            SELECT ?2, 'finished', 'finished', CASE WHEN EXISTS (
              SELECT 1 FROM publications WHERE document = ?1 AND revision = 1 AND state = 'open' AND branch = ?3)
              AND (${publishableSql}) THEN ?4 END, ?5, ?1, ?6, ?7, ?8 RETURNING id, at, 1 AS inserted`)
            .bind(row.document, at, row.branch, key, collection, pages.length, commit, detail),
          db.prepare("UPDATE units SET state = 'finished', changed_at = ? WHERE document = ?").bind(at, row.document),
          db.prepare(`UPDATE publications SET state = 'merged', landed = ?, checked_at = ?
            WHERE document = ? AND revision = 1 AND state = 'open' AND branch = ?`).bind(commit, at, row.document, row.branch),
        ]);
        // write's existing-receipt path returns only id and at, never this RETURNING marker.
        if ("inserted" in receipt) changed.add(row.document);
      } catch (error) {
        const current = await db.prepare("SELECT state, branch FROM publications WHERE document = ? AND revision = 1")
          .bind(row.document).first<{ state: string; branch: string }>();
        if (current?.state !== "open" || current.branch !== row.branch || !await stillPublishable(db, row.document)) return;
        throw error;
      }
    }
    async function inspect(row: Publication) {
      const github = await client();
      if (row.pr === null) throw replyError();
      let pull = await github.getPull(row.pr);
      if (pull.state === "open" && !pull.merged) {
        if (await stillPublishable(db, row.document)) {
          if (paused || mergeUsed) return;
          await mergeVerified(github, repository, pull, {
            ...row, pr: row.pr,
            // Validate stored files only after the head and verifier guards, as before.
            get files() { return readFiles(row); },
          }, at, `Publish ${row.document} (revision 1) (#${row.pr})`, used => { mergeUsed = used; });
          return;
        }
        pull = await github.close(row.pr);
        if (!pull.merged) { await update(row, "withdrawn", "ineligible"); return; }
      }
      if (!pull.merged) { await update(row, "closed"); return; }
      const commit = pull.merge_commit_sha!;
      if (pull.base.repo.full_name !== repository || pull.base.ref !== "main" || pull.head.sha !== row.head) {
        await update(row, "changed"); return;
      }
      const files = readFiles(row), paths = Object.keys(files), folder = paths[0].slice(0, paths[0].lastIndexOf("/"));
      const landed = await github.landedFiles(commit, folder), prefix = folder + "/" + last(row.document) + ".";
      if (!landed || paths.some(path => landed[path]?.blob !== files[path].blob)
        || Object.keys(landed).some(path => path.startsWith(prefix) && !(path in files))) {
        await update(row, "changed"); return;
      }
      if (!await stillPublishable(db, row.document)) { await update(row, "withdrawn", "landed", commit); return; }
      await finish(row, commit, files);
    }
    async function recover(row: Publication) {
      const github = await client(), found = await github.find(row.branch, row.opened_at);
      if (found) {
        if (await setOpen(row, found)) await inspect(row);
        return;
      }
      if (at - row.opened_at > 3600) { await update(row, "failed", "github"); return; }
      if (creationUsed) return;
      if (!await stillPublishable(db, row.document)) { await update(row, "withdrawn", "ineligible"); return; }
      creationUsed = true;
      const head = await github.ref(row.branch, true);
      if (head !== null) {
        const pages = (await db.prepare("SELECT id FROM units WHERE document = ? ORDER BY holder_page")
          .bind(row.document).all<{ id: string }>()).results.map(p => p.id);
        const language = await db.prepare(`SELECT p.data ->> '$.language' AS language FROM units u
          JOIN projects p ON p.id = u.collection WHERE u.document = ? LIMIT 1`).bind(row.document).first<string>("language");
        // Recovery uses the recorded branch and paths, without rebuilding against a newer main.
        const files = Object.keys(readFiles(row)).map(path => ({ path, bytes: new Uint8Array(), blob: "", sha256: "" }));
        await setCreated(row, await github.open({ document: row.document, language, pages, files }, row.branch, head, row.opened_at));
        return;
      }
      const built = await bundle(env, row.document);
      if ("waiting" in built) { await update(row, "failed", "evidence"); return; }
      if ("refused" in built) { await update(row, "failed", built.refused); return; }
      if (built.branch !== row.branch || storedFiles(built) !== row.files) {
        const result = await db.prepare(`UPDATE publications SET branch = ?, files = ?, checked_at = ?
          WHERE document = ? AND revision = 1 AND state = 'opening' AND branch = ?`)
          .bind(built.branch, storedFiles(built), at, row.document, row.branch).run();
        if (!result.meta.changes) return;
        row.branch = built.branch; row.files = storedFiles(built);
      }
      if (!await stillPublishable(db, row.document)) { await update(row, "withdrawn", "ineligible"); return; }
      await setCreated(row, await github.create(built, row.opened_at));
    }
    for (const row of live) {
      try {
        const checked = await db.prepare(`UPDATE publications SET checked_at = ?
          WHERE document = ? AND revision = 1 AND state = ? AND branch = ?`)
          .bind(at, row.document, row.state, row.branch).run();
        if (!checked.meta.changes) continue;
        if (row.state === "open") await inspect(row); else await recover(row);
      } catch (error) {
        if (error instanceof GitHubRefusal) {
          try { await update(row, "failed", "github"); } catch (failure) {
            const fixed = fixedPublicationError(failure);
            fixed.message += ` (document ${(await hash(row.document)).slice(0, 16)})`; firstError ??= fixed;
          }
        } else {
          if (error instanceof Error && error.message === "rate limited") throw error;
          if (row.state === "opening") creationUsed = true;
          const fixed = fixedPublicationError(error);
          fixed.message += ` (document ${(await hash(row.document)).slice(0, 16)})`; firstError ??= fixed;
        }
      }
    }
    if (!paused && !creationUsed) {
      let document: string | undefined;
      try {
        // A confirmation above may have released the next document of the same file.
        const next = live.length ? await candidate(db) : nextCandidate;
        document = next?.document;
        creationUsed = true;
        if (next && await ready(db, next.document)) {
          const built = await bundle(env, next.document);
          if ("waiting" in built) {
            const waiting = built.waiting;
            await db.prepare(`INSERT INTO description_checks (document, collection, opened_at, pins, a_event, b_event)
              VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (document) DO UPDATE SET
                opened_at = excluded.opened_at, pins = excluded.pins, a_event = excluded.a_event, b_event = excluded.b_event,
                "check" = NULL, ready_at = NULL
              WHERE description_checks.pins IS NOT excluded.pins OR description_checks.a_event IS NOT excluded.a_event
                OR description_checks.b_event IS NOT excluded.b_event`)
              .bind(waiting.document, waiting.collection, at, JSON.stringify(waiting.pins), waiting.a_event, waiting.b_event).run();
          } else {
            await client();
            const refused = "refused" in built;
            let claimed = false;
            try {
              const insert = await db.prepare(`INSERT INTO publications
                (document, revision, file, repository, branch, files, state, reason, opened_at)
                VALUES (?, 1, ?, ?, ?, ?, ?, ?, ?)`)
                .bind(next.document, next.file, repository, refused ? null : built.branch,
                  refused ? null : storedFiles(built), refused ? "failed" : "opening", refused ? built.refused : null, at).run();
              claimed = insert.meta.changes > 0;
            } catch (error) {
              // Only the claim's two uniqueness constraints are an overlapping tick, not a D1 outage.
              if (!(error instanceof Error) || !/UNIQUE constraint failed: publications\.(document|file)/.test(error.message)) throw error;
            }
            if (claimed) {
              changed.add(next.document);
              if (!refused) {
                const row: Publication = { ...next, revision: 1, repository, branch: built.branch, files: storedFiles(built),
                  state: "opening", reason: null, pr: null, head: null, landed: null, opened_at: at, checked_at: null };
                try {
                  if (!await ready(db, next.document)) throw new Error("not ready");
                  await setCreated(row, await (await client()).create(built, row.opened_at));
                } catch (error) {
                  if (error instanceof GitHubRefusal) await update(row, "failed", "github"); else throw error;
                }
              }
            }
          }
        }
      } catch (error) {
        if (error instanceof Error && error.message === "rate limited") throw error;
        const fixed = fixedPublicationError(error);
        if (document !== undefined) fixed.message += ` (document ${(await hash(document)).slice(0, 16)})`;
        firstError ??= fixed;
      }
    }
    if (firstError !== undefined) throw firstError;
    return changed.size;
  } catch (error) { throw fixedPublicationError(error); }
}

export type PublicationState =
  | { state: "published"; revision: 1; commit: string; pr: number; at: number }
  | { state: "publishing"; pr: number | null; since: number }
  | { state: "stopped"; reason: string | null; pr: number | null }
  | { state: "queued" | "english_pending"; since: number };

export async function publicationState(db: D1Database, document: string): Promise<PublicationState | null> {
  // Two round trips at most: what is published or under way, then why it waits.
  const [finished, publications] = await db.batch([db.prepare(`SELECT at, ref, detail ->> '$.pr' AS pr FROM events
    WHERE kind = 'finished' AND idem_key = ?`).bind(`publication:${document}:1`),
  db.prepare("SELECT state, pr, reason, opened_at FROM publications WHERE document = ? AND revision = 1").bind(document)]);
  const event = finished.results[0] as { at: number; ref: string; pr: number } | undefined;
  if (event) return { state: "published", revision: 1, commit: event.ref, pr: event.pr, at: event.at };
  const row = publications.results[0] as Pick<Publication, "state" | "pr" | "reason" | "opened_at"> | undefined;
  if (row) {
    if (row.state === "opening" || row.state === "open") return { state: "publishing", pr: row.pr, since: row.opened_at };
    if (["closed", "withdrawn", "changed", "failed"].includes(row.state)) return { state: "stopped", reason: row.state === "closed" ? null : row.reason, pr: row.pr };
    return null;
  }
  // readySql skips a document with an unsent check; the page still says it waits to be published.
  const [settled, unsent, isReady, publishable, english] = await db.batch([db.prepare(`SELECT max(u.settled_at) AS settled,
    coalesce((SELECT max(e.ready_at) FROM english e WHERE e.document = ?), max(u.settled_at)) AS since,
    (SELECT min(e.opened_at) FROM english e WHERE e.document = ?) AS opened,
    p.data ->> '$.language' AS language FROM units u JOIN projects p ON p.id = u.collection
    WHERE u.document = ? GROUP BY u.document`).bind(document, document, document),
  db.prepare(`SELECT 1 FROM description_checks WHERE document = ?1 AND ready_at IS NULL AND EXISTS (SELECT 1 FROM units u
    JOIN projects p ON p.id = u.collection JOIN files f ON f.id = u.file WHERE u.document = ?1 AND p.state = 'open' AND f.cut_at IS NOT NULL
      AND NOT ${waitsForRecut("?1")})`).bind(document),
  readyRead(db, document), publishableRead(db, document),
  db.prepare("SELECT 1 FROM english WHERE document = ? AND ready_at IS NOT NULL LIMIT 1").bind(document)]);
  const times = settled.results[0] as { settled: number; since: number; opened: number | null; language: string | null } | undefined;
  if (!times) return null;
  if (unsent.results.length || isReady.results.length) return { state: "queued", since: times.since };
  if (needsEnglish(times.language) && publishable.results.length && !english.results.length) {
    return { state: "english_pending", since: times.opened ?? times.settled };
  }
  return null;
}

import { hash } from "../accounts/session";
import { repositoryFor } from "../registry/github";
import { needsEnglish as englishLanguageSql } from "./reading";
import { settledDocument } from "./settle";
import { englishDocument, readSource, readTranslation } from "./translation";

export type Refusal = { refused: "evidence" | "path" | "url" };
export type Bundle = {
  document: string; file: string; collection: string; language: string | null; pages: string[];
  files: { path: string; bytes: Uint8Array; blob: string; sha256: string }[];
  digest: string; branch: string; credits: string[];
};
type Environment = { DB: D1Database; SCANS: R2Bucket; ENVIRONMENT: string };
type DocumentRow = { document: string; file: string; collection: string };

export function needsEnglish(language: string | null): boolean {
  const value = (language ?? "").toLowerCase();
  return value !== "en" && !value.startsWith("en-");
}

const readySql = `u.document <> u.file || '/d000' AND f.cut_at IS NOT NULL
  AND p.kind = 'collection' AND p.state = 'open'
  AND NOT EXISTS (SELECT 1 FROM units g INDEXED BY units_document WHERE g.document = u.document
    AND (g.settled_at IS NULL OR g.text_use IS NOT 'publish' OR g.state = 'finished'
      OR EXISTS (SELECT 1 FROM lines l WHERE l.unit = g.id AND l.status = 'open')))
  AND (NOT (${englishLanguageSql}) OR (
    EXISTS (SELECT 1 FROM english e WHERE e.document = u.document)
    AND NOT EXISTS (SELECT 1 FROM english e WHERE e.document = u.document AND e.ready_at IS NULL)))`;

export async function candidate(db: D1Database): Promise<DocumentRow | null> {
  return db.prepare(`SELECT u.document, u.file, u.collection FROM units u INDEXED BY units_publish
    JOIN files f ON f.id = u.file JOIN projects p ON p.id = u.collection
    WHERE u.settled_at IS NOT NULL AND u.state <> 'finished' AND ${readySql}
      AND NOT EXISTS (SELECT 1 FROM publications r WHERE r.document = u.document AND r.revision = 1)
      AND NOT EXISTS (SELECT 1 FROM publications r WHERE r.file = u.file AND r.state IN ('opening', 'open'))
    GROUP BY u.document, u.file, u.collection
    ORDER BY coalesce((SELECT max(e.ready_at) FROM english e WHERE e.document = u.document), max(u.settled_at)), u.document
    LIMIT 1`).first<DocumentRow>();
}

export async function ready(db: D1Database, document: string): Promise<boolean> {
  return (await db.prepare(`SELECT 1 FROM units u INDEXED BY units_publish
    JOIN files f ON f.id = u.file JOIN projects p ON p.id = u.collection
    WHERE u.document = ? AND u.settled_at IS NOT NULL AND u.state <> 'finished' AND ${readySql} LIMIT 1`)
    .bind(document).first()) !== null;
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
  text?: string; by?: string; lang?: string;
};
type EnglishAudit = {
  ready_at: number; translators?: string[]; arbiter?: string;
  source_pages: { page: string; settled_at: number }[]; blocks: EnglishAuditBlock[];
};
const encoder = new TextEncoder();
const last = (id: string) => id.slice(id.lastIndexOf("/") + 1);
const json = (value: unknown) => JSON.stringify(value, null, 1) + "\n";
const unique = (values: string[]) => [...new Set(values)].sort();

function evidence(): never { throw new Error("evidence"); }

async function digestBytes(algorithm: "SHA-1" | "SHA-256", bytes: Uint8Array) {
  const digest = await crypto.subtle.digest(algorithm, bytes);
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, "0")).join("");
}

export async function bundle(env: Environment, document: string): Promise<Bundle | Refusal> {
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
    const fileYaml = {
      file, registry: { repository: repositoryFor(env.ENVIRONMENT), path, commit: registry.commit, blob: registry.blob },
      pages: filePages.map(page => ({ page: last(page.id), position: page.holder_page, scan: page.scan_use,
        address: page.scan_use === "shown" ? "scans/" + page.id : page.scan_use === "holder_link" ? page.holder_url : null,
        sha256: page.scan_sha256, text: page.text_use })), cut, retired,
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
      if (!readerIds.has(row.agent)) {
        const id = "r" + (readerIds.size + 1);
        readerIds.set(row.agent, id);
        readers[id] = { owner: await handle(row.person), family: row.family, model: row.model,
          effort: row.effort, project: owner.project === 1 };
      }
      return readerIds.get(row.agent)!;
    }
    const settlers: string[] = [], deciders: string[] = [];
    const pages = [];
    let markdown = "", rawA = "", rawB = "", englishMarkdown = "";
    for (const page of original) {
      const marker = "=== " + last(page.page) + " ===\n";
      markdown += marker + page.text.split("\n").map((line, n) => line === "" ? "\n" : line + `  <!-- l${n + 1} -->\n`).join("");
      rawA += marker + page.evidence.raw[0].text + "\n";
      rawB += marker + page.evidence.raw[1].text + "\n";
      const raw = [];
      for (const entry of page.evidence.raw) {
        const row = await db.prepare(`SELECT agent, person, family, model, detail ->> '$.effort' AS effort FROM events
          WHERE id = ? AND kind = 'work' AND action = 'reading' AND item = ?`)
          .bind(entry.event, page.page).first<Reader>();
        if (!row) evidence();
        raw.push({ reader: await reader(row), bytes: encoder.encode(entry.text).length, sha256: entry.sha256 });
      }
      const choices = [];
      for (const choice of page.evidence.choices) choices.push({ a: choice.a, b: choice.b, answer: choice.answer,
        ...(choice.answer === "text" ? { text: choice.text } : {}), by: await handle(choice.person) });
      for (const id of page.evidence.settlers) settlers.push(await handle(id));
      pages.push({ page: last(page.page), settled_at: page.evidence.settled_at, rule: page.rule, raw, choices });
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
            const value = await readTranslation(db, env.SCANS, slot.event);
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
        if (decision) {
          flag = await db.prepare(`SELECT detail ->> '$.lang' AS lang FROM events
            WHERE id = ? AND kind = 'decision' AND action = 'passage_decided'`)
            .bind(decision.event).first<{ lang: string | null }>();
          if (!flag?.lang) evidence();
          deciders.push(await handle(decision.person));
        }
        blocks.push({ id: block.id, lines: block.lines, sha256: block.sha256,
          a: texts[0].text, a_receipt: a.passage_sha256, b: texts[1].text, b_receipt: b.passage_sha256,
          arbiter: texts[2].text, ...(decision ? { question: texts[2].question! } : {}), arbiter_receipt: arbiter.passage_sha256,
          ...(decision ? { answer: decision.answer, ...(decision.answer === "text" ? { text: decision.text! } : {}),
            by: await handle(decision.person), lang: flag!.lang! } : {}),
        });
      }
      englishAudit = { ready_at: round.ready_at!, ...(translators ? { translators, arbiter: arbiterId! } : {}),
        source_pages: sourcePages, blocks };
    }
    // A page changed after the evidence read must not produce an apparently consistent snapshot.
    const { results: current } = await db.prepare(`SELECT id, settled_at FROM units WHERE document = ? ORDER BY holder_page`)
      .bind(document).all<{ id: string; settled_at: number | null }>();
    const snapshot = filePages.filter(page => page.document === document);
    if (snapshot.length !== original.length || snapshot.some((page, i) => page.id !== original[i].page
      || page.settled_at !== original[i].evidence.settled_at)) evidence();
    if (current.length !== original.length || current.some((page, i) => page.id !== original[i].page
      || page.settled_at !== original[i].evidence.settled_at)) evidence();
    const audit = { format: 1, document, revision: 1, language, readers, pages,
      ...(englishAudit ? { english: englishAudit } : {}), settlers: unique(settlers), deciders: unique(deciders) };
    const base = collection.slice(0, separator) + "/" + collection + "/" + name + "/";
    const number = last(document);
    const contents: Record<string, string> = { "file.yaml": json(fileYaml),
      [number + ".md"]: markdown, [number + ".raw-1.md"]: rawA, [number + ".raw-2.md"]: rawB,
      [number + ".audit.json"]: json(audit), ...(englishAudit ? { [number + ".en.md"]: englishMarkdown } : {}) };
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
  } catch { return { refused: "evidence" }; }
}

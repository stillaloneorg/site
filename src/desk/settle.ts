import { hash, reviewDocument } from "../accounts/session";
import { type Closed, type Item } from "./compare";
import { settledText } from "./rules";
import { type pageKinds } from "./kinds";
import { readable } from "./leases";
import { eligible } from "./reading";

export { type Closed } from "./compare";
export { settledText } from "./rules";

export type Side = { before: string; span: string; after: string };
export type OfferedLine = {
  id: string; page: string; document: string; collection: string; title: string;
  file: string; holder_page: number; line_number: number; line_count: number;
  kind: "illegible" | "punct" | "word"; page_count: number; progress: { place: number; total: number };
  scan_use: "shown" | "holder_link"; scan_sha256: string | null; scan_page_sha256: string | null; scan_read_sha256: string | null; holder_url: string | null; scan_ok: boolean;
  lookFor: string; placed: boolean; a: Side; b: Side;
};
export type Offer = PublicOffer | { state: "own_work" };
export type PublicOffer = { state: "line"; line: OfferedLine } | { state: "empty"; withheld: string[] };

export const hasPair = `u.reading_a IS NOT NULL AND u.reading_b IS NOT NULL AND u.reading_a <> u.reading_b AND l.comparison IS NOT NULL
  AND l.a_start IS NOT NULL AND l.a_end IS NOT NULL AND l.b_start IS NOT NULL AND l.b_end IS NOT NULL`;
const scanKey = "'scans/' || u.file || '/p' || printf('%03d', u.holder_page)";

export async function openProjects(db: D1Database): Promise<{ id: string; title: string; holder: string | null }[]> {
  return (await db.prepare(`SELECT id, data ->> '$.title' AS title, data ->> '$.holder' AS holder FROM projects
    WHERE state = 'open' AND kind = 'collection' ORDER BY title`).all<{ id: string; title: string; holder: string | null }>()).results;
}

export async function scanObject(db: D1Database, person: string, page: string, v: string, size?: "page"): Promise<string | null> {
  return db.prepare(`SELECT ${scanKey}${size ? " || '.page'" : ""} AS object FROM units u JOIN projects p ON p.id = u.collection
    WHERE u.id = ?2 AND u.${size ? "scan_page_sha256" : "scan_sha256"} = ?3 AND u.scan_use = 'shown' AND u.text_use = 'publish'
      AND p.state = 'open' AND p.kind = 'collection' AND ${eligible}
      AND EXISTS (SELECT 1 FROM lines l WHERE l.unit = u.id AND l.status = 'open' AND l.third IS NOT NULL AND ${hasPair})`)
    .bind(person, page, v).first<string>("object");
}

export async function publicScanObject(db: D1Database, page: string, v: string, size?: "page"): Promise<string | null> {
  return db.prepare(`SELECT ${scanKey}${size ? " || '.page'" : ""} AS object FROM units u JOIN projects p ON p.id = u.collection
    WHERE u.id = ?1 AND u.${size ? "scan_page_sha256" : "scan_sha256"} = ?2 AND u.scan_use = 'shown' AND u.text_use = 'publish'
      AND p.state = 'open' AND p.kind = 'collection'
      AND EXISTS (SELECT 1 FROM lines l WHERE l.unit = u.id AND l.status = 'open' AND l.third IS NOT NULL AND ${hasPair})`)
    .bind(page, v).first<string>("object");
}

// The offer's own predicates, counted: `by` is what Review can offer the person in each open collection (the rail),
// `own` the lines of the chosen scope on pages their own agents read.
export type PersonLines = { own: number; by: Record<string, number> };

export async function personLines(db: D1Database, person: string, collection: string | null, document?: string): Promise<PersonLines> {
  // Materialized so that ownership is checked once a line. A person without agents skips its probes, as in the offer.
  const { results } = await db.prepare(`WITH pending AS MATERIALIZED (
      SELECT p.id, u.document, CASE WHEN EXISTS (SELECT 1 FROM agents INDEXED BY agents_owner WHERE owner = ?1)
        THEN (${eligible}) ELSE 1 END AS not_own
      FROM projects p CROSS JOIN lines l INDEXED BY lines_people_collection ON l.collection = p.id
      JOIN units u ON u.id = l.unit
      WHERE p.kind = 'collection' AND p.state = 'open'
        AND l.status = 'open' AND l.third IS NOT NULL AND ${readable} AND ${hasPair}
    )
    SELECT id, sum(not_own) AS n,
      count(*) FILTER (WHERE NOT not_own AND (?2 IS NULL OR id = ?2) AND (?3 IS NULL OR document = ?3)) AS own
    FROM pending GROUP BY id`)
    .bind(person, collection, reviewDocument(document) || null).all<{ id: string; n: number; own: number }>();
  return { own: results.reduce((sum, row) => sum + row.own, 0), by: Object.fromEntries(results.map(row => [row.id, row.n])) };
}

export async function unreadPages(db: D1Database, collection: string): Promise<number> {
  // UNION ALL streams both seeks through one LIMIT, including the overflow sentinel.
  // units_second_pair also visits excluded pages: its partial predicate is only read_once.
  return (await db.prepare(`SELECT count(*) AS n FROM (
      SELECT 1 FROM projects p CROSS JOIN units u INDEXED BY units_first_read ON u.collection = p.id
      WHERE p.id = ?1 AND p.kind = 'collection' AND p.state = 'open'
        AND u.state = 'not_started' AND u.text_use = 'publish' AND u.scan_use <> 'none'
      UNION ALL
      SELECT 1 FROM projects p CROSS JOIN units u INDEXED BY units_second_pair ON u.collection = p.id
      WHERE p.id = ?1 AND p.kind = 'collection' AND p.state = 'open'
        AND u.state = 'read_once' AND u.text_use = 'publish' AND u.scan_use <> 'none'
      LIMIT 1001
    )`)
    .bind(collection).first<number>("n"))!;
}

// Work in code points so neither the marks nor the shared hint split a letter's surrogate pair.
export function difference(left: string, right: string) {
  const a = Array.from(left), b = Array.from(right);
  let start = 0, end = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  while (end < a.length - start && end < b.length - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  return { prefix: a.slice(0, start).join(""), suffix: a.slice(a.length - end).join(""),
    changed: a.slice(start, a.length - end).join(""), other: b.slice(start, b.length - end).join("") };
}

function excerpt(raw: string, start: number, end: number) {
  const bytes = new TextEncoder().encode(raw);
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const prefix = decoder.decode(bytes.subarray(0, start));
  const span = decoder.decode(bytes.subarray(start, end));
  const leading = span.match(/^[ \t\r\n]*/)![0];
  const line_number = (prefix + (leading.length < span.length ? leading : "")).split(/\r\n|[\r\n]/).length;
  // The text at an insertion point can belong to the next field.
  if (leading.length === span.length) return { side: { before: "", span, after: "" }, line_number };
  const suffix = decoder.decode(bytes.subarray(end));
  const before = prefix.slice(Math.max(prefix.lastIndexOf("\r"), prefix.lastIndexOf("\n")) + 1);
  const after = /[\r\n]$/.test(span) ? "" : suffix.split(/[\r\n]/, 1)[0];
  return { side: { before, span, after }, line_number };
}

type Source = Omit<OfferedLine, "a" | "b" | "line_number" | "line_count" | "kind" | "page_count" | "progress" | "scan_ok" | "placed" | "lookFor"> & Item & {
  page_kind: typeof pageKinds[number] | null; object: string | null; digest: string | null; scan_key: string | null;
};

async function rawText(scans: R2Bucket, objects: Map<string, Promise<unknown>>, { object, page, digest }: Pick<Source, "object" | "page" | "digest">) {
  if (!object || !digest) return null;
  if (!objects.has(object)) {
    objects.set(object, (async () => {
      const body = await scans.get(object);
      try {
        return body ? await body.json() : null;
      } catch {
        return null;
      }
    })());
  }
  const entries = await objects.get(object);
  if (!Array.isArray(entries) || !entries.every(entry => typeof entry?.page === "string"
    && typeof entry.text === "string" && typeof entry.sha256 === "string")) return null;
  const matches = entries.filter(entry => entry?.page === page);
  const text: unknown = matches[0]?.text;
  return matches.length === 1 && typeof text === "string" && await hash(text) === digest ? text : null;
}

export async function nextLine(db: D1Database, scans: R2Bucket, person: string,
  choice: { collection: string | null; skip: string[]; document?: string }): Promise<Offer> {
  // Count before filtering. The oldest eligible line ranks its entire current document.
  const { results } = await db.prepare(`WITH pending AS (
      SELECT l.id, l.opened_at, l.a_start, u.document, u.holder_page, (${readable}) AS can_read,
        (${hasPair}) AS paired, CASE WHEN EXISTS (SELECT 1 FROM agents INDEXED BY agents_owner WHERE owner = ?1)
          THEN (${eligible}) ELSE 1 END AS not_own, count(*) OVER (PARTITION BY u.document) AS remaining
      FROM projects p CROSS JOIN lines l INDEXED BY lines_people_collection ON l.collection = p.id
      JOIN units u ON u.id = l.unit
      WHERE p.kind = 'collection' AND p.state = 'open' AND (?2 IS NULL OR p.id = ?2) AND l.status = 'open' AND l.third IS NOT NULL
        AND (?4 IS NULL OR u.document = ?4)
    ), picks AS (
      SELECT id, remaining, document, holder_page, a_start, min(opened_at) OVER (PARTITION BY document) AS oldest FROM pending
      WHERE can_read AND paired AND not_own AND id NOT IN (SELECT value FROM json_each(?3))
    ), tally AS (
      SELECT max(CASE WHEN can_read THEN not_own END) = 0 AS own_work FROM pending
    )
    SELECT id, own_work FROM tally LEFT JOIN picks ON true
    ORDER BY remaining, oldest, document, holder_page, a_start, id LIMIT 3`)
    .bind(person, choice.collection, JSON.stringify(choice.skip.slice(-20)), reviewDocument(choice.document) || null)
    .all<{ id: string | null; own_work: number | null }>();

  if (results[0].id === null) return results[0].own_work ? { state: "own_work" } : { state: "empty", withheld: [] };
  return offerLines(db, scans, results.map(row => row.id!), person);
}

export async function publicLine(db: D1Database, scans: R2Bucket, collection: string | null,
  skip: string[], document?: string): Promise<PublicOffer> {
  // LIMIT belongs before the rights and pair filters: a public view walks at most 100 open lines.
  const { results } = await db.prepare(`SELECT l.id FROM (
      SELECT l.* FROM projects p CROSS JOIN lines l INDEXED BY lines_people_collection ON l.collection = p.id
      WHERE p.kind = 'collection' AND p.state = 'open' AND (?1 IS NULL OR p.id = ?1) AND l.status = 'open' AND l.third IS NOT NULL
        AND (?3 IS NULL OR l.unit IN (SELECT id FROM units WHERE document = ?3))
      ORDER BY p.id, l.unit LIMIT 100
    ) l JOIN units u ON u.id = l.unit
    WHERE ${hasPair} AND ${readable} AND l.id NOT IN (SELECT value FROM json_each(?2))
    ORDER BY l.collection, l.unit LIMIT 3`)
    .bind(collection, JSON.stringify(skip.slice(-20)), reviewDocument(document) || null).all<{ id: string }>();
  return offerLines(db, scans, results.map(row => row.id));
}

const lineCount = (text: string) => Math.max(1, text.replace(/(?:\r\n|[\r\n])$/, "").split(/\r\n|[\r\n]/).length);
export const linePlace = (line: number, count: number) => (line - .5) / count;
// Two places at most a tenth of the page apart, in whole numbers so that exactly a tenth passes.
const near = (a: number, aCount: number, b: number, bCount: number) =>
  5 * Math.abs((2 * a - 1) * bCount - (2 * b - 1) * aCount) <= aCount * bCount;

// A form may be read box by box. Use a rougher caption there even when both readers agree.
const runningText: (typeof pageKinds[number] | null)[] = ["typed_text", "typeset_text", "computer_printout", "teletype", "handwritten_text"];

async function offerLines(db: D1Database, scans: R2Bucket, ids: string[], person?: string): Promise<PublicOffer> {
  const objects = new Map<string, Promise<unknown>>();
  const withheld: string[] = [];
  for (const id of ids) {
    const line = await pairedLine(db, scans, objects, id, person);
    if (line) return { state: "line", line };
    console.warn(id);
    withheld.push(id);
  }
  return { state: "empty", withheld };
}

async function pairedLine(db: D1Database, scans: R2Bucket, objects: Map<string, Promise<unknown>>, id: string,
  person?: string): Promise<OfferedLine | null> {
  const pair = await db.prepare(`SELECT l.id, u.id AS page, u.document, u.collection, u.file, p.data ->> '$.title' AS title,
    u.holder_page, u.scan_use, u.scan_sha256, u.scan_page_sha256, u.scan_read_sha256, u.holder_url, u.page_kind, ${scanKey} AS scan_key,
    l.a_start, l.a_end, l.b_start, l.b_end, e.detail ->> '$.texts' AS object, e.detail -> '$.pages' ->> u.id AS digest
    FROM lines l JOIN units u ON u.id = l.unit JOIN projects p ON p.id = u.collection
    JOIN events c ON c.id = l.comparison AND c.kind = 'items' AND c.action = 'compared'
    CROSS JOIN json_each(c.detail) side
    JOIN events w ON w.id = side.value AND w.kind = 'work' AND w.action = 'reading' AND w.item = u.id
    JOIN events e ON e.kind = 'lease' AND e.action = 'submitted' AND e.idem_key =
      substr(w.idem_key, length('attempt:') + 1, length(w.idem_key) - length('attempt::' || u.id)) || ':ended'
    WHERE l.id = ?2 AND l.status = 'open' AND l.third IS NOT NULL AND p.state = 'open' AND p.kind = 'collection'
      AND ${readable} AND ${hasPair} AND (?1 IS NULL OR (${eligible}))
      AND ((side.key = 'a' AND w.id = u.reading_a) OR (side.key = 'b' AND w.id = u.reading_b))
    ORDER BY side.key`).bind(person ?? null, id).all<Source>();
  if (pair.results.length !== 2) return null;
  const [left, right] = pair.results;
  const { page, document, collection, file, title, holder_page, scan_use, scan_sha256, scan_page_sha256, scan_read_sha256, holder_url } = left;
  const [a, b, scan_ok, page_count, { results: lines }] = await Promise.all([
    rawText(scans, objects, left),
    rawText(scans, objects, right),
    scan_use === "holder_link" ||
      (left.scan_key !== null && scans.head(left.scan_key + (scan_page_sha256 ? ".page" : ""))
        .then(scan => scan?.customMetadata?.sha256 === (scan_page_sha256 || scan_sha256))),
    db.prepare("SELECT count(*) AS n FROM units INDEXED BY units_file WHERE file = ?")
      .bind(file).first<number>("n"),
    db.prepare(`SELECT l.id FROM units u INDEXED BY units_document
    JOIN lines l INDEXED BY lines_unit_status ON l.unit = u.id
    WHERE u.document = ? AND u.text_use = 'publish' AND l.third IS NOT NULL AND l.status IN ('open', 'decided')
      AND NOT EXISTS (SELECT 1 FROM events t, json_each(t.detail, '$.settled') settled
        WHERE t.id = l.third AND settled.key = l.id) ORDER BY u.holder_page, l.a_start, l.id`)
      .bind(document).all<{ id: string }>(),
  ]);
  if (a === null || b === null) return null;
  let first: ReturnType<typeof excerpt>, second: ReturnType<typeof excerpt>;
  try {
    first = excerpt(a, left.a_start, left.a_end);
    second = excerpt(b, left.b_start, left.b_end);
  } catch {
    // An offset inside a UTF-8 character withholds this line too.
    return null;
  }
  const spans = [first.side.span.trim(), second.side.span.trim()];
  const { changed, other } = difference(spans[0], spans[1]);
  const punctuation = [changed, other].map(part => part.replace(/\s/gu, ""));
  // Compare the complete source lines even when excerpt deliberately hides an empty side's neighbours.
  const { prefix, suffix } = difference(a.split(/\r\n|[\r\n]/)[first.line_number - 1], b.split(/\r\n|[\r\n]/)[second.line_number - 1]);
  const lookFor = prefix || suffix ? prefix + "_" + suffix : "";
  const kind = spans.some((span, i) => span === "[illegible]" && spans[1 - i] !== "") ? "illegible"
    : punctuation.some(span => span !== "") && punctuation.every(span => /^\p{P}*$/u.test(span)) ? "punct" : "word";
  const line_count = lineCount(a);
  const placed = runningText.includes(left.page_kind)
    && near(first.line_number, line_count, second.line_number, lineCount(b));
  return { id, page, document, collection, file, title, holder_page, scan_use, scan_sha256, scan_page_sha256, scan_read_sha256,
    holder_url, scan_ok, line_number: first.line_number, line_count, placed, lookFor, kind, page_count: page_count!,
    progress: { place: lines.findIndex(line => line.id === id) + 1, total: lines.length }, a: first.side, b: second.side };
}

export async function settledPage(db: D1Database, scans: R2Bucket, page: string) {
  const unit = await db.prepare(`SELECT document, reading_b, reading_c, settled_at FROM units
    WHERE id = ? AND settled_at IS NOT NULL AND text_use = 'publish'
      AND NOT EXISTS (SELECT 1 FROM lines WHERE unit = units.id AND status = 'open')`)
    .bind(page).first<{ document: string; reading_b: number; reading_c: number | null; settled_at: number }>();
  if (!unit) return null;

  const { results: pair } = await db.prepare(`SELECT u.id AS page, c.id AS comparison, c.detail ->> '$.rule' AS rule,
      w.id AS event, e.detail ->> '$.texts' AS object, e.detail -> '$.pages' ->> u.id AS digest
    FROM units u JOIN events b ON b.id = u.reading_b AND b.kind = 'work' AND b.action = 'reading' AND b.item = u.id
    JOIN events c ON c.kind = 'items' AND c.action = 'compared' AND c.item = u.id
      AND c.idem_key = 'comparison:' || u.id || ':' || substr(b.idem_key, length('attempt:') + 1)
    CROSS JOIN json_each(c.detail) side
    JOIN events w ON w.id = side.value AND w.kind = 'work' AND w.action = 'reading' AND w.item = u.id
    JOIN events e ON e.kind = 'lease' AND e.action = 'submitted' AND e.idem_key =
      substr(w.idem_key, length('attempt:') + 1, length(w.idem_key) - length('attempt::' || u.id)) || ':ended'
    WHERE u.id = ? AND ((side.key = 'a' AND w.id = u.reading_a) OR (side.key = 'b' AND w.id = u.reading_b))
    ORDER BY side.key`).bind(page).all<Pick<Source, "page" | "object" | "digest"> & { comparison: number; rule: string; event: number }>();
  if (pair.length !== 2) throw new Error(page + ": comparison or submission missing");
  const objects = new Map<string, Promise<unknown>>();
  const a = await rawText(scans, objects, pair[0]);
  const b = await rawText(scans, objects, pair[1]);
  if (a === null || b === null) throw new Error(page + ": reading text missing or hash differs");

  const raw = (["a", "b"] as const).map((side, i) => ({ side: side as "a" | "b" | "c", event: pair[i].event,
    object: pair[i].object!, sha256: pair[i].digest!, text: i === 0 ? a : b }));
  if (unit.reading_c !== null) {
    const third = await db.prepare(`SELECT w.item AS page, w.id AS event,
        e.detail ->> '$.texts' AS object, e.detail -> '$.pages' ->> w.item AS digest
      FROM events w JOIN events e ON e.kind = 'lease' AND e.action = 'submitted' AND e.idem_key =
        substr(w.idem_key, length('attempt:') + 1, length(w.idem_key) - length('attempt::' || w.item)) || ':ended'
      WHERE w.id = ? AND w.item = ? AND w.kind = 'work' AND w.action = 'reading' AND w.detail ->> '$.slot' = 'c'`)
      .bind(unit.reading_c, page).first<Pick<Source, "page" | "object" | "digest"> & { event: number }>();
    const c = third && await rawText(scans, objects, third);
    if (c == null) throw new Error(page + ": reading text missing or hash differs");
    raw.push({ side: "c", event: third!.event, object: third!.object!, sha256: third!.digest!, text: c });
  }

  const { results: decisions } = await db.prepare(`SELECT l.a_start, l.a_end, l.b_start, l.b_end, l.status,
      d.event AS event, e.id AS person_decision, e.person, e.detail ->> '$.answer' AS answer, e.detail ->> '$.text' AS text,
      t.id AS third_event, t.detail ->> '$.c' AS reader,
      (SELECT value FROM json_each(t.detail, '$.settled') WHERE key = l.id) AS third_answer
    FROM lines l INDEXED BY lines_unit_status
    LEFT JOIN ledger d ON d.unit = l.id AND d.work = 'settling'
    LEFT JOIN events e ON e.id = d.event AND e.kind = 'decision' AND e.action = 'line_settled' AND e.item = l.id
    LEFT JOIN events t ON t.id = l.third AND t.kind = 'items' AND t.action = 'third_compared' AND t.item = l.unit
    WHERE l.unit = ? AND l.status IN ('decided', 'returned') AND l.comparison = ? ORDER BY l.a_start, l.id`)
    .bind(page, pair[0].comparison).all<Closed & { event: number | null; person_decision: number | null; person: string | null;
      third_event: number | null; reader: number | null; third_answer: string | null }>();
  const lines = decisions.map(line => {
    if (line.third_answer !== null) {
      if (line.person_decision !== null || line.status !== "decided" || !["a", "b"].includes(line.third_answer)
        || line.reader === null || line.reader !== unit.reading_c) throw new Error(page + ": line decision missing");
      return { ...line, answer: line.third_answer as "a" | "b", text: null, event: line.third_event! };
    }
    if (line.event === null || line.person === null) throw new Error(page + ": line decision missing");
    return line;
  });
  const { text, passages } = settledText(a, b, pair[0].rule, lines);
  const revision = lines.reduce((latest, line) => Math.max(latest, line.event!), lines.length ? 0 : unit.reading_b);
  return { page, document: unit.document, revision, rule: pair[0].rule, text,
    passages: passages.map(p => ({ id: page + "/l" + p.line, text: p.text })),
    evidence: {
      settled_at: unit.settled_at,
      raw,
      choices: lines.filter(line => line.status === "decided").map(line => ({
        a: [line.a_start, line.a_end] as [number, number], b: [line.b_start, line.b_end] as [number, number],
        answer: line.answer as "a" | "b" | "text", text: line.text,
        ...(line.third_answer !== null ? { reader: line.reader! } : { person: line.person! }),
      })),
      settlers: [...new Set(lines.flatMap(line => line.person === null ? [] : [line.person]))].sort(),
    } };
}

export async function settledDocument(db: D1Database, scans: R2Bucket, document: string) {
  const { results } = await db.prepare(`SELECT id FROM units INDEXED BY units_document
    WHERE document = ? ORDER BY holder_page`).bind(document).all<{ id: string }>();
  if (!results.length) return null;
  const pages = [];
  for (const { id } of results) {
    const page = await settledPage(db, scans, id);
    if (page === null) return null;
    pages.push(page);
  }
  return pages;
}

export async function sitting(db: D1Database, person: string, sitting: number): Promise<{ median: number | null; count: number; points: number; controls: string[]; seconds: number[] }> {
  const { results } = await db.prepare(`SELECT CASE WHEN (e.detail ->> '$.served_at') BETWEEN ?2 AND e.at
      THEN (e.detail ->> '$.seconds') - (e.detail ->> '$.delay') END AS seconds, e.detail ->> '$.control' AS control, coalesce(l.points, 0) AS points
    FROM events e INDEXED BY events_decision_person
    LEFT JOIN ledger l ON l.unit = e.item AND l.work = 'settling' AND l.event = e.id
    WHERE e.person = ?1 AND e.at >= ?2 AND e.kind = 'decision' AND e.detail ->> '$.sitting' = ?2
    ORDER BY e.at, e.id`).bind(person, sitting).all<{ seconds: number | null; control: string; points: number }>();
  const valid = results.filter(row => row.seconds !== null && row.seconds >= 0 && row.seconds <= 3600);
  const times = valid.map(row => row.seconds!);
  const sorted = [...times].sort((a, b) => a - b);
  const count = times.length;
  const middle = (count - 1) / 2;
  const median = count ? Number(((sorted[Math.floor(middle)] + sorted[Math.ceil(middle)]) / 2).toFixed(1)) : null;
  return { median, count, seconds: times, controls: valid.map(row => row.control), points: valid.reduce((sum, row) => sum + row.points, 0) };
}

export async function finishedDocuments(db: D1Database, person: string, sitting: number): Promise<string[]> {
  const { results } = await db.prepare(`SELECT DISTINCT f.document FROM events f
    WHERE f.kind = 'finished' AND f.at >= ?2 AND EXISTS (
      SELECT 1 FROM events e INDEXED BY events_decision_person
      JOIN lines l ON l.id = e.item JOIN units u ON u.id = l.unit
      WHERE e.kind = 'decision' AND e.person = ?1 AND e.at >= ?2
        AND e.detail ->> '$.sitting' = ?2 AND u.document = f.document
    ) ORDER BY f.document`).bind(person, sitting).all<{ document: string }>();
  return results.map(row => row.document);
}

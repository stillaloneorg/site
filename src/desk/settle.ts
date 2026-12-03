import { hash } from "../accounts/session";
import { settledText, type Closed, type Item } from "./compare";
import { readable } from "./leases";
import { eligible } from "./reading";

export { settledText, type Closed } from "./compare";

export type Side = { before: string; span: string; after: string };
export type OfferedLine = {
  id: string; page: string; document: string; collection: string; title: string;
  holder_page: number; line_number: number;
  scan_use: "shown" | "holder_link"; scan_sha256: string | null; holder_url: string | null; scan_ok: boolean;
  a: Side; b: Side;
};
export type Offer = { state: "line"; line: OfferedLine } | { state: "own_work" } | { state: "empty"; withheld: string[] };

const hasPair = `u.reading_a IS NOT NULL AND u.reading_b IS NOT NULL AND l.comparison IS NOT NULL
  AND l.a_start IS NOT NULL AND l.a_end IS NOT NULL AND l.b_start IS NOT NULL AND l.b_end IS NOT NULL`;
const scanKey = "'scans/' || u.file || '/p' || printf('%03d', u.holder_page)";

export async function openProjects(db: D1Database): Promise<{ id: string; title: string }[]> {
  return (await db.prepare(`SELECT id, data ->> '$.title' AS title FROM projects
    WHERE state = 'open' AND kind = 'collection' ORDER BY title`).all<{ id: string; title: string }>()).results;
}

export async function scanObject(db: D1Database, person: string, page: string, v: string): Promise<string | null> {
  return db.prepare(`SELECT ${scanKey} AS object FROM units u JOIN projects p ON p.id = u.collection
    WHERE u.id = ?2 AND u.scan_sha256 = ?3 AND u.scan_use = 'shown' AND u.text_use = 'publish'
      AND p.state = 'open' AND p.kind = 'collection' AND ${eligible}
      AND EXISTS (SELECT 1 FROM lines l WHERE l.unit = u.id AND l.status = 'open' AND ${hasPair})`)
    .bind(person, page, v).first<string>("object");
}

function excerpt(raw: string, start: number, end: number) {
  const bytes = new TextEncoder().encode(raw);
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const prefix = decoder.decode(bytes.subarray(0, start));
  const span = decoder.decode(bytes.subarray(start, end));
  const suffix = decoder.decode(bytes.subarray(end));
  const leading = span.match(/^[ \t\r\n]*/)![0];
  const line_number = (prefix + (leading.length < span.length ? leading : "")).split(/\r\n|[\r\n]/).length;
  const before = prefix.slice(Math.max(prefix.lastIndexOf("\r"), prefix.lastIndexOf("\n")) + 1);
  const after = /[\r\n]$/.test(span) ? "" : suffix.split(/[\r\n]/, 1)[0];
  return { side: { before, span, after }, line_number };
}

type Source = Omit<OfferedLine, "a" | "b" | "line_number" | "scan_ok"> & Item & {
  object: string | null; digest: string | null; scan_key: string | null;
};

async function rawText(scans: R2Bucket, objects: Map<string, unknown>, { object, page, digest }: Pick<Source, "object" | "page" | "digest">) {
  if (!object || !digest) return null;
  if (!objects.has(object)) {
    const body = await scans.get(object);
    try {
      objects.set(object, body ? await body.json() : null);
    } catch {
      objects.set(object, null);
    }
  }
  const entries = objects.get(object);
  if (!Array.isArray(entries) || !entries.every(entry => typeof entry?.page === "string"
    && typeof entry.text === "string" && typeof entry.sha256 === "string")) return null;
  const matches = entries.filter(entry => entry?.page === page);
  const text: unknown = matches[0]?.text;
  return matches.length === 1 && typeof text === "string" && await hash(text) === digest ? text : null;
}

export async function nextLine(db: D1Database, scans: R2Bucket, person: string,
  choice: { collection: string | null; skip: string[] }): Promise<Offer> {
  // Count before filtering. The oldest eligible line ranks its entire current document.
  const { results } = await db.prepare(`WITH pending AS (
      SELECT l.id, l.opened_at, l.a_start, u.document, u.holder_page, (${readable}) AS can_read,
        (${hasPair}) AS paired, (${eligible}) AS not_own, count(*) OVER (PARTITION BY u.document) AS remaining
      FROM projects p CROSS JOIN lines l INDEXED BY lines_open_collection ON l.collection = p.id
      JOIN units u ON u.id = l.unit
      WHERE p.kind = 'collection' AND p.state = 'open' AND (?2 IS NULL OR p.id = ?2) AND l.status = 'open'
    ), picks AS (
      SELECT id, remaining, document, holder_page, a_start, min(opened_at) OVER (PARTITION BY document) AS oldest FROM pending
      WHERE can_read AND paired AND not_own AND id NOT IN (SELECT value FROM json_each(?3))
    )
    SELECT id FROM (SELECT 1) LEFT JOIN picks ON true
    -- A null id denotes own work. With no readable lines, max is null and there is no row.
    WHERE id IS NOT NULL OR (SELECT max(not_own) FROM pending WHERE can_read) = 0
    ORDER BY remaining, oldest, document, holder_page, a_start, id LIMIT 3`)
    .bind(person, choice.collection, JSON.stringify(choice.skip.slice(-20))).all<{ id: string | null }>();

  const objects = new Map<string, unknown>();
  const withheld: string[] = [];
  for (const { id } of results) {
    if (id === null) return { state: "own_work" };
    const pair = await db.prepare(`SELECT l.id, u.id AS page, u.document, u.collection, p.data ->> '$.title' AS title,
      u.holder_page, u.scan_use, u.scan_sha256, u.holder_url, ${scanKey} AS scan_key,
      l.a_start, l.a_end, l.b_start, l.b_end, e.detail ->> '$.texts' AS object, e.detail -> '$.pages' ->> u.id AS digest
      FROM lines l JOIN units u ON u.id = l.unit JOIN projects p ON p.id = u.collection
      JOIN events c ON c.id = l.comparison AND c.kind = 'items' AND c.action = 'compared'
      CROSS JOIN json_each(c.detail) side
      JOIN events w ON w.id = side.value AND w.kind = 'work' AND w.action = 'reading' AND w.item = u.id
      JOIN events e ON e.kind = 'lease' AND e.action = 'submitted' AND e.idem_key =
        substr(w.idem_key, length('attempt:') + 1, length(w.idem_key) - length('attempt::' || u.id)) || ':ended'
      WHERE l.id = ?2 AND l.status = 'open' AND p.state = 'open' AND ${readable} AND ${eligible}
        AND ((side.key = 'a' AND w.id = u.reading_a) OR (side.key = 'b' AND w.id = u.reading_b))
      ORDER BY side.key`).bind(person, id).all<Source>();
    if (pair.results.length === 2) {
      const [left, right] = pair.results;
      const a = await rawText(scans, objects, left);
      const b = await rawText(scans, objects, right);
      if (a !== null && b !== null) {
        const { page, document, collection, title, holder_page, scan_use, scan_sha256, holder_url } = left;
        const scan_ok = scan_use === "holder_link" ||
          (left.scan_key !== null && (await scans.head(left.scan_key))?.customMetadata?.sha256 === scan_sha256);
        try {
          const first = excerpt(a, left.a_start, left.a_end);
          const second = excerpt(b, left.b_start, left.b_end);
          return { state: "line", line: { id, page, document, collection, title, holder_page, scan_use, scan_sha256,
            holder_url, scan_ok, line_number: first.line_number, a: first.side, b: second.side } };
        } catch {
          // An offset inside a UTF-8 character withholds this line too.
        }
      }
    }
    console.warn(id);
    withheld.push(id);
  }
  return { state: "empty", withheld };
}

export async function settledPage(db: D1Database, scans: R2Bucket, page: string) {
  const unit = await db.prepare(`SELECT document, reading_b, settled_at FROM units
    WHERE id = ? AND settled_at IS NOT NULL AND text_use = 'publish'
      AND NOT EXISTS (SELECT 1 FROM lines WHERE unit = units.id AND status = 'open')`)
    .bind(page).first<{ document: string; reading_b: number; settled_at: number }>();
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
  const objects = new Map<string, unknown>();
  const a = await rawText(scans, objects, pair[0]);
  const b = await rawText(scans, objects, pair[1]);
  if (a === null || b === null) throw new Error(page + ": reading text missing or hash differs");

  const { results: lines } = await db.prepare(`SELECT l.a_start, l.a_end, l.b_start, l.b_end, l.status,
      e.id AS event, e.person, e.detail ->> '$.answer' AS answer, e.detail ->> '$.text' AS text
    FROM lines l INDEXED BY lines_unit_status
    LEFT JOIN ledger d ON d.unit = l.id AND d.work = 'settling'
    LEFT JOIN events e ON e.id = d.event AND e.kind = 'decision' AND e.action = 'line_settled' AND e.item = l.id
    WHERE l.unit = ? AND l.status IN ('decided', 'returned') AND l.comparison = ? ORDER BY l.a_start, l.id`)
    .bind(page, pair[0].comparison).all<Closed & { event: number | null; person: string | null }>();
  if (lines.some(line => line.event === null || line.person === null)) throw new Error(page + ": line decision missing");
  const { text, passages } = settledText(a, b, pair[0].rule, lines);
  const revision = lines.reduce((latest, line) => Math.max(latest, line.event!), lines.length ? 0 : unit.reading_b);
  return { page, document: unit.document, revision, rule: pair[0].rule, text,
    passages: passages.map(p => ({ id: page + "/l" + p.line, text: p.text })),
    evidence: {
      settled_at: unit.settled_at,
      raw: (["a", "b"] as const).map((side, i) => ({ side, event: pair[i].event,
        object: pair[i].object!, sha256: pair[i].digest!, text: i === 0 ? a : b })),
      choices: lines.filter(line => line.status === "decided").map(line => ({
        a: [line.a_start, line.a_end] as [number, number], b: [line.b_start, line.b_end] as [number, number],
        answer: line.answer as "a" | "b" | "text", text: line.text, person: line.person!,
      })),
      settlers: [...new Set(lines.map(line => line.person!))].sort(),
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

export async function sitting(db: D1Database, person: string, sitting: number): Promise<{ median: number | null; count: number; points: number }> {
  const { results } = await db.prepare(`SELECT CASE WHEN (e.detail ->> '$.served_at') BETWEEN ?2 AND e.at
      THEN (e.detail ->> '$.seconds') - (e.detail ->> '$.delay') END AS seconds, coalesce(l.points, 0) AS points
    FROM events e INDEXED BY events_decision_person
    LEFT JOIN ledger l ON l.unit = e.item AND l.work = 'settling' AND l.event = e.id
    WHERE e.person = ?1 AND e.at >= ?2 AND e.kind = 'decision' AND e.detail ->> '$.sitting' = ?2
    ORDER BY seconds`).bind(person, sitting).all<{ seconds: number | null; points: number }>();
  const times = results.flatMap(({ seconds }) => seconds !== null && seconds >= 0 && seconds <= 3600 ? [seconds] : []);
  const count = times.length;
  const middle = (count - 1) / 2;
  const median = count ? Number(((times[Math.floor(middle)] + times[Math.ceil(middle)]) / 2).toFixed(1)) : null;
  return { median, count, points: results.reduce((sum, row) => sum + row.points, 0) };
}

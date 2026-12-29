import { actor, askFailure, endLease, eventColumns, jobFailure, leaseFrom, live, readable, refusedGuard, type LeaseFailure } from "./leases";
import { pageKinds } from "./kinds";
import { write } from "./write";

// A file waits for a cut when it was never cut or gained pages, or when one of its documents waits for a recut.
// Each kind has its own index: one OR over both would read every file of the collection. File ids start with
// '<collection>/', and '0' is the character after '/', so the range below is the collection's rows of recuts.
const oldestWaiting = (from: string) => `(
  SELECT x.id FROM ${from}
    AND NOT EXISTS (SELECT 1 FROM leases l WHERE l.document = x.id AND l.ended_at IS NULL AND l.expires_at > ?1)
    AND NOT EXISTS (SELECT 1 FROM leases r JOIN events e ON e.kind = 'lease' AND e.idem_key = r.id || ':ended'
                    WHERE r.document = x.id AND r.agent = ?3 AND e.action = 'returned'
                      AND json_extract(e.detail, '$.reason') IN ('unreadable', 'out_of_time'))
    AND EXISTS (SELECT 1 FROM units u WHERE u.file = x.id AND ${readable})
  ORDER BY x.opened_at, x.id LIMIT 1)`;

export const cuttingChoiceSql = `SELECT c.collection, c.id AS file
FROM projects p
JOIN files c ON c.id IN (${oldestWaiting("files x WHERE x.collection = p.id AND x.cut_at IS NULL")},
  ${oldestWaiting(`recuts w CROSS JOIN files x ON x.id = w.file
  WHERE w.file > p.id || '/' AND w.file < p.id || '0' AND x.collection = p.id`)})
WHERE p.kind = 'collection' AND p.state IN ('open', 'approved') AND (?2 IS NULL OR p.id = ?2)
  AND EXISTS (SELECT 1 FROM agents a JOIN people o ON o.id = a.owner WHERE a.id = ?3 AND o.project = 1)
ORDER BY p.state <> 'open', c.opened_at, c.id LIMIT 1`;

export function cuttingTaken(db: D1Database, agent: string, collection: string, file: string, id: string) {
  return [
    db.prepare(`WITH pages AS (
      SELECT count(*) AS n, count(*) FILTER (WHERE ${readable}) AS readable_n,
        json_group_object(u.id, CASE WHEN ${readable} THEN u.scan_use ELSE 'none' END) AS offered
      FROM files c JOIN units u ON u.file = c.id WHERE c.id = ?3 AND c.collection = ?2
        AND (c.cut_at IS NULL OR EXISTS (SELECT 1 FROM recuts w WHERE w.file = c.id)))
      INSERT INTO events ${eventColumns}
      SELECT unixepoch(), 'lease', 'taken', CASE WHEN ${askFailure} IS NULL AND p.project = 1 AND pages.n > 0 AND pages.readable_n > 0
        AND EXISTS (SELECT 1 FROM projects WHERE id = ?2 AND kind = 'collection' AND state IN ('open', 'approved'))
        AND NOT EXISTS (SELECT 1 FROM leases l WHERE l.agent = ?1 AND ${live})
        AND NOT EXISTS (SELECT 1 FROM leases l WHERE l.document = ?3 AND ${live})
        AND NOT EXISTS (SELECT 1 FROM leases r JOIN events e ON e.kind = 'lease' AND e.idem_key = r.id || ':ended'
          WHERE r.document = ?3 AND r.agent = ?1 AND e.action = 'returned'
            AND json_extract(e.detail, '$.reason') IN ('unreadable', 'out_of_time'))
        THEN ?4 || ':taken' END, p.id, ${actor}, ?2, ?3, ?4,
        json_object('kind', 'cutting', 'expires_at', unixepoch() + 1200, 'pages', json(pages.offered))
      FROM pages LEFT JOIN agents a ON a.id = ?1 LEFT JOIN people p ON p.id = a.owner RETURNING id, at`)
      .bind(agent, collection, file, id),
    db.prepare(`INSERT INTO leases (id, agent, collection, document, taken_at, expires_at, kind)
      SELECT ref, agent, collection, document, at, at + 1200, 'cutting' FROM events WHERE kind = 'lease' AND idem_key = ?`)
      .bind(id + ":taken"),
  ];
}

export async function flagged(db: D1Database, file: string) {
  // CROSS JOIN keeps leases_document first; otherwise SQLite walks every lease event since the last cut, per document.
  const { results } = await db.prepare(`SELECT u.document, min(u.holder_page) AS first, max(u.holder_page) AS last
    FROM units u WHERE u.file = ?1 AND u.document <> ?1 || '/d000' GROUP BY u.document
    HAVING EXISTS (SELECT 1 FROM leases r CROSS JOIN events e ON e.kind = 'lease' AND e.idem_key = r.id || ':ended'
      WHERE r.document = u.document AND e.action = 'returned' AND e.detail ->> '$.reason' = 'boundary'
        AND e.id > coalesce((SELECT t.id FROM leases k JOIN events c ON c.kind = 'work' AND c.idem_key = 'cut:' || k.id
          JOIN events t ON t.kind = 'lease' AND t.idem_key = k.id || ':taken'
          WHERE k.document = ?1 AND k.kind = 'cutting' ORDER BY c.id DESC LIMIT 1), 0))
    ORDER BY first`).bind(file).all<{ document: string; first: number; last: number }>();
  return results;
}

// The offered map is from the immutable taken event. Check both directions of set equality.
const changedPage = `SELECT u.id FROM units u WHERE u.file = l.document AND u.id NOT IN (SELECT key FROM json_each(?3))
  UNION ALL SELECT o.key FROM json_each(?3) o
    WHERE NOT EXISTS (SELECT 1 FROM units u WHERE u.id = o.key AND u.file = l.document) LIMIT 1`;
const settledPage = `SELECT u.id FROM units u WHERE u.document IN (SELECT value FROM json_each(?4))
  AND u.settled_at IS NOT NULL LIMIT 1`;

type Range = [number, number];

async function cutOutcome(db: D1Database, lease: string, agent: string, offered: string, retired: string, ranges: Range[]) {
  const row = await db.prepare(`SELECT ${jobFailure} AS refusal, e.action, e.agent, e.detail -> '$.documents' AS ranges,
    w.id AS receipt, w.detail -> '$.documents' AS documents, CASE WHEN e.id IS NULL THEN (${changedPage}) END AS changed,
    s.id AS settled, s.document, (SELECT min(holder_page) FROM units WHERE document = s.document) AS first,
    (SELECT max(holder_page) FROM units WHERE document = s.document) AS last
    ${leaseFrom}
    LEFT JOIN events e ON e.kind = 'lease' AND e.idem_key = ?1 || ':ended'
    LEFT JOIN events w ON w.kind = 'work' AND w.idem_key = 'cut:' || ?1
    LEFT JOIN units s ON s.id = CASE WHEN e.id IS NULL THEN (${settledPage}) END`)
    .bind(lease, agent, offered, retired).first<{
      refusal: LeaseFailure | null; action: string | null; agent: string; ranges: string; receipt: number; documents: string;
      changed: string | null; settled: string | null; document: string; first: number; last: number;
    }>();
  if (row!.action) {
    if (row!.agent !== agent) return { status: "not_your_lease" } as const;
    if (row!.action !== "submitted") return { status: "lease_expired" } as const;
    if (row!.ranges !== JSON.stringify(ranges)) return { status: "bad_submission", field: "documents" } as const;
    const documents: Record<string, Range> = JSON.parse(row!.documents);
    return { status: "received", lease, receipt: row!.receipt,
      documents: Object.entries(documents).map(([document, [first, last]]) => ({ document, first, last })) } as const;
  }
  if (row!.refusal) return { status: row!.refusal };
  if (row!.changed) return { status: "scan_changed", page: row!.changed } as const;
  if (row!.settled) return { status: "page_settled", page: row!.settled, document: row!.document, first: row!.first, last: row!.last } as const;
  return null;
}

const handwritten: readonly (string | null)[] = ["handwritten_text", "form_handwritten"];

// D-1: a key for exactly each page the taken event offered with a scan or holder link, in canonical decimal.
function validKinds(input: unknown, file: string, offered: Record<string, string>) {
  if (typeof input !== "object" || input === null || Array.isArray(input)) return null;
  const kinds = new Map<string, string>();
  for (const [key, kind] of Object.entries(input)) {
    const page = file + "/p" + key.padStart(3, "0");
    if (!/^[1-9]\d*$/.test(key) || !Object.hasOwn(offered, page) || offered[page] === "none"
      || typeof kind !== "string" || !(pageKinds as readonly string[]).includes(kind)) return null;
    kinds.set(page, kind);
  }
  return kinds.size === Object.values(offered).filter(use => use !== "none").length ? kinds : null;
}

export async function sendCut(db: D1Database, agent: string, lease: string, file: string, offered: string,
  input: unknown, submitted: boolean, kindsInput?: unknown) {
  const invalid = { status: "bad_submission", field: "documents" } as const;
  if (!Array.isArray(input) || !input.length) return invalid;
  const count = Object.keys(JSON.parse(offered)).length;
  const ranges: Range[] = [];
  let next = 1;
  for (const entry of input) {
    if (entry?.first !== next || !Number.isInteger(entry.last) || entry.last < next || entry.last > count) return invalid;
    ranges.push([next, entry.last]);
    next = entry.last + 1;
  }
  if (next !== count + 1) return invalid;
  const kinds = kindsInput === undefined ? null : validKinds(kindsInput, file, JSON.parse(offered));
  if (kindsInput !== undefined && !kinds) return { status: "bad_submission", field: "kinds" } as const;
  if (submitted) return (await cutOutcome(db, lease, agent, offered, "[]", ranges))!;

  const { results: current } = await db.prepare(`SELECT document, min(holder_page) AS first, max(holder_page) AS last,
    min(CASE WHEN settled_at IS NOT NULL THEN id END) AS settled,
    json_group_object(id, json_array(page_kind, document_handwritten, text_use = 'held')) AS pages
    FROM units WHERE file = ? GROUP BY document ORDER BY first`)
    .bind(file).all<{ document: string; first: number; last: number; settled: string | null; pages: string }>();
  const existing = current.filter(d => d.document !== file + "/d000");
  const byFirst = new Map(existing.map(d => [d.first, d]));
  const stored = new Map<string, [string | null, number, number]>(current.flatMap(d => Object.entries(JSON.parse(d.pages))));
  // A cut never joins held and other pages, whatever the agent sent (Fred HP2a). A document kept as it is with a
  // settled page stays whole, because no cut may move that page.
  const held = (n: number) => stored.get(file + "/p" + String(n).padStart(3, "0"))?.[2] === 1;
  const divided = ranges.flatMap(([first, last]) => {
    const old = byFirst.get(first);
    if (old?.last === last && old.settled !== null) return [[first, last] as Range];
    const parts: Range[] = [[first, first]];
    for (let n = first + 1; n <= last; n++) {
      if (held(n) === held(n - 1)) parts[parts.length - 1][1] = n;
      else parts.push([n, n]);
    }
    return parts;
  });
  let highest = existing.reduce((n, d) => Math.max(n, Number(d.document.slice(file.length + 2))), 0);
  const documents: Record<string, Range> = {};
  const changes = [];
  for (const [first, last] of divided) {
    const old = byFirst.get(first);
    if (old?.last === last) {
      documents[old.document] = [first, last];
      continue;
    }
    const document = file + "/d" + String(++highest).padStart(3, "0");
    documents[document] = [first, last];
    for (let n = first; n <= last; n++) changes.push({ page: file + "/p" + String(n).padStart(3, "0"), document });
  }
  // D-2: a send with kinds replaces the file's kinds, one without keeps them; every cut recomputes the flag.
  const kindOf = (page: string) => kinds ? kinds.get(page) ?? null : stored.get(page)?.[0] ?? null;
  const marks = [];
  for (const [first, last] of divided) {
    const pages = Array.from({ length: last - first + 1 }, (_, i) => file + "/p" + String(first + i).padStart(3, "0"));
    const flag = pages.some(page => handwritten.includes(kindOf(page))) ? 1 : 0;
    for (const page of pages) {
      const [kind, flagged] = stored.get(page) ?? [null, 0];
      if (kindOf(page) !== kind || flag !== flagged) marks.push({ page, kind: kindOf(page), handwritten: flag });
    }
  }
  const retiring = existing.filter(d => !Object.hasOwn(documents, d.document));
  const retired = retiring.map(d => d.document);
  const retiredJson = JSON.stringify(retired);
  const outcome = () => cutOutcome(db, lease, agent, offered, retiredJson, ranges);
  if (current.some(d => d.last > count) || retiring.some(d => d.settled !== null)) {
    const result = await outcome();
    if (result) return result;
    throw new Error("Refused desk write without a named reason");
  }

  const statements = [
    db.prepare(`INSERT INTO events ${eventColumns}
      SELECT unixepoch(), 'lease', 'submitted', CASE WHEN ${jobFailure} IS NULL AND NOT EXISTS (${changedPage})
        AND NOT EXISTS (${settledPage}) THEN ?1 || ':ended' END, p.id, ${actor}, l.collection, l.document, l.id, ?5
      ${leaseFrom} RETURNING id, at`).bind(lease, agent, offered, retiredJson, JSON.stringify({ documents: ranges })),
    db.prepare(endLease).bind(lease),
    db.prepare(`INSERT INTO events (at, kind, action, idem_key, person, agent, family, model, team, collection, item, n, detail)
      SELECT at, 'work', 'cutting', 'cut:' || ref, person, agent, family, model, team, collection, document, ?, ?
      FROM events WHERE kind = 'lease' AND idem_key = ?`).bind(divided.length, JSON.stringify({ documents, retired }), lease + ":ended"),
    db.prepare(`INSERT INTO events ${eventColumns}
      SELECT unixepoch(), 'lease', 'returned', l.id || ':ended', p.id, ${actor}, l.collection, l.document, l.id,
        json_object('reason', 'recut') FROM leases l JOIN agents a ON a.id = l.agent JOIN people p ON p.id = a.owner
      WHERE l.document IN (SELECT value FROM json_each(?)) AND l.kind <> 'cutting' AND ${live}
        AND NOT EXISTS (SELECT 1 FROM events WHERE kind = 'lease' AND idem_key = l.id || ':ended')`).bind(retiredJson),
    db.prepare(`UPDATE leases SET ended_at = unixepoch() WHERE ended_at IS NULL AND document IN (SELECT value FROM json_each(?))
      AND EXISTS (SELECT 1 FROM events WHERE kind = 'lease' AND idem_key = leases.id || ':ended')`).bind(retiredJson),
    db.prepare(`UPDATE units SET document = j.value ->> '$.document' FROM json_each(?) j WHERE units.id = j.value ->> '$.page'`)
      .bind(JSON.stringify(changes)),
    db.prepare(`UPDATE units SET page_kind = j.value ->> '$.kind', document_handwritten = j.value ->> '$.handwritten'
      FROM json_each(?) j WHERE units.id = j.value ->> '$.page'`).bind(JSON.stringify(marks)),
    db.prepare("UPDATE files SET cut_at = unixepoch() WHERE id = ?").bind(file),
    // A document this cut kept, returned with 'boundary' after the cut was taken, still waits for the next one.
    db.prepare(`DELETE FROM recuts WHERE file = ?1
      AND (event < (SELECT id FROM events WHERE kind = 'lease' AND idem_key = ?2 || ':taken')
        OR NOT EXISTS (SELECT 1 FROM units u WHERE u.document = recuts.document))`).bind(file, lease),
  ];
  try {
    await write(db, "lease", lease + ":ended", statements);
  } catch (error) {
    if (!refusedGuard(error)) throw error;
  }
  const result = await outcome();
  if (result) return result;
  throw new Error("Refused desk write without a named reason");
}

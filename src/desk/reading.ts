import { acceptance, pointsPerUnit } from "./accept";
import { type Item } from "./compare";
import { current } from "./rules";
import { effectiveTeam } from "./people";
import { waitsForRecut } from "./recut";
import { write } from "./write";

export const needsEnglish = `coalesce(lower(p.data ->> '$.language'), '') <> 'en'
  AND coalesce(lower(p.data ->> '$.language'), '') NOT LIKE 'en-%'`;

const readyToSettle = `u.reading_a IS NOT NULL AND u.reading_b IS NOT NULL AND u.settled_at IS NULL
  AND NOT EXISTS (SELECT 1 FROM lines WHERE unit = u.id AND status = 'open')`;

export function settlePage(db: D1Database, kind: "work" | "items" | "decision", key: string, item: string, at: number) {
  const page = kind === "decision" ? "(SELECT unit FROM lines WHERE id = ?)" : "?";
  return [
    db.prepare(`INSERT INTO ledger (event, source, person, team, work, collection, unit, points, month, at, status)
      SELECT accepted.id, reading.id, p.id, ${effectiveTeam("accepted.at")}, 'reading', u.collection, u.id,
        ?, strftime('%Y-%m', accepted.at, 'unixepoch'), accepted.at, 'counted'
      FROM units AS u
      JOIN events AS reading ON reading.id IN (u.reading_a, u.reading_b, u.reading_c)
      JOIN people AS p ON p.id = reading.person
      JOIN events AS accepted ON accepted.kind = ? AND accepted.idem_key = ?
      WHERE u.id = ${page} AND p.project = 0 AND ${readyToSettle}`)
      .bind(pointsPerUnit("reading"), kind, key, item),
    db.prepare(`UPDATE units AS u SET state = 'read_twice', settled_at = ?, changed_at = ?
      WHERE u.id = ${page} AND ${readyToSettle}`).bind(at, at, item),
    db.prepare(`INSERT INTO english (id, document, collection, opened_at)
      SELECT lower(hex(randomblob(11))), u.document, u.collection, ?
      FROM units u JOIN projects p ON p.id = u.collection
      WHERE u.id = ${page} AND u.settled_at = ? AND p.kind = 'collection' AND ${needsEnglish}
        AND u.document NOT LIKE '%/d000'
        AND NOT EXISTS (SELECT 1 FROM units AS pending INDEXED BY units_document
          WHERE pending.document = u.document AND pending.settled_at IS NULL)
        AND NOT EXISTS (SELECT 1 FROM english WHERE document = u.document AND ready_at IS NULL)`)
      .bind(at, item, at),
  ];
}

type Reading = {
  page: string;
  attempt: string;
  agent: string;
  result: "passed_checks" | "failed_checks" | "failed_test" | "rejected";
  // rule: the rule that made items, the current one unless a fixture says otherwise.
  comparison?: { reading: number; items: Item[]; rule?: string };
  at?: number;
};

export function readingStatements(db: D1Database, { page, attempt, agent, result, comparison, at = Math.floor(Date.now() / 1000) }: Reading) {
  const key = `attempt:${attempt}`;
  const event = { kind: "work", action: "reading", result } as const;
  const passing = acceptance("reading", event) === "on_settlement";
  const slotAvailable = comparison
    ? `u.reading_a = ? AND u.reading_b IS NULL
       AND (SELECT a.owner FROM events AS e JOIN agents AS a ON a.id = e.agent WHERE e.id = u.reading_a)
           <> (SELECT owner FROM agents WHERE id = ?)
       AND u.a_family <> (SELECT family FROM agents WHERE id = ?)`
    : "u.reading_a IS NULL";
  const slotArgs = comparison ? [comparison.reading, agent, agent] : [];

  // Keep one input row even for an unknown page or agent so the null key aborts the batch.
  const insert = db.prepare(`INSERT INTO events
    (at, kind, action, idem_key, person, agent, family, model, team, collection, document, item, detail)
    SELECT ?, ?, ?, CASE WHEN u.id IS NOT NULL AND p.id IS NOT NULL AND ${passing ? slotAvailable : "1"}
      THEN ? ELSE NULL END, p.id, a.id, a.family, a.model, ${effectiveTeam("?")},
      u.collection, u.document, u.id, json_object('result', ?, 'effort', a.effort)
    FROM (SELECT 1)
    LEFT JOIN units AS u ON u.id = ?
    LEFT JOIN agents AS a ON a.id = ?
    LEFT JOIN people AS p ON p.id = a.owner
    RETURNING id, at`).bind(at, event.kind, event.action, ...(passing ? slotArgs : []), key, at, result, page, agent);

  if (!passing) return { kind: event.kind, key, statements: [insert] };

  const slotUpdate = comparison
    ? `(reading_b, b_family, b_wait) = (
        SELECT id, family, at - u.a_at FROM events WHERE kind = 'work' AND idem_key = ?)`
    : `(reading_a, a_family, a_pair, a_at) = (
        SELECT e.id, e.family, CASE WHEN a.effort IS NOT NULL THEN json_array(e.model, a.effort) END, e.at
        FROM events e JOIN agents a ON a.id = e.agent WHERE e.kind = 'work' AND e.idem_key = ?)`;
  const statements = [
    insert,
    db.prepare(`UPDATE units AS u
      SET ${slotUpdate}, state = ?, changed_at = ?
      WHERE u.id = ? AND ${slotAvailable}`).bind(key, comparison ? "waiting" : "read_once", at, page, ...slotArgs),
  ];

  if (comparison) {
    const comparisonKey = `comparison:${page}:${attempt}`;
    statements.push(
      db.prepare(`INSERT INTO events (at, kind, action, idem_key, collection, document, item, n, detail)
        SELECT at, 'items', 'compared', ?, collection, document, item, ?, json_object('rule', ?, 'a', ?, 'b', id)
        FROM events WHERE kind = 'work' AND idem_key = ?`)
        .bind(comparisonKey, comparison.items.length, comparison.rule ?? current.rule, comparison.reading, key),
      db.prepare(`INSERT INTO lines (id, unit, status, opened_at, collection, comparison, a_start, a_end, b_start, b_end)
        SELECT ? || ':' || (j.key + 1), e.item, 'open', e.at, e.collection, e.id,
          json_extract(j.value, '$.a_start'), json_extract(j.value, '$.a_end'),
          json_extract(j.value, '$.b_start'), json_extract(j.value, '$.b_end')
        FROM events e, json_each(?) j WHERE e.kind = 'items' AND e.idem_key = ?`)
        .bind(attempt, JSON.stringify(comparison.items), comparisonKey),
      ...settlePage(db, event.kind, key, page, at),
    );
  }
  return { kind: event.kind, key, statements };
}

export function recordReading(db: D1Database, reading: Reading) {
  const { kind, key, statements } = readingStatements(db, reading);
  return write(db, kind, key, statements);
}

// Bind ?1 to the settling person's id. Removed agents still identify their owner.
export const eligible = `NOT EXISTS (SELECT 1 FROM events AS reading JOIN agents AS a ON a.id = reading.agent
  WHERE reading.id IN (u.reading_a, u.reading_b, u.reading_c) AND a.owner = ?1)`;

type Review = {
  control: "a" | "b" | "text" | "illegible"; scan: string | null; sitting: number; served_at: number; delay: 0 | 1 | 2 | 3 | 4 | 5;
};
type Decision = {
  line: string;
  decision: string;
  person: string;
  answer: "a" | "b" | "neither" | "text";
  text?: string;
  review?: Review;
  at?: number;
};

type Receipt = Awaited<ReturnType<typeof write>>;
type Refusal = "unknown_line" | "already_settled" | "own_work" | "project_paused" | "unavailable" | "changed" | "decision_reused";
type ReviewResult = ({ status: "settled" } & Receipt) | { status: "refused"; reason: Refusal };

export function decideLine(db: D1Database, decision: Decision & { review: Review }): Promise<ReviewResult>;
export function decideLine(db: D1Database, decision: Decision & { review?: undefined }): Promise<Receipt>;
export function decideLine(db: D1Database, decision: Decision): Promise<Receipt | ReviewResult>;
export async function decideLine(db: D1Database, { line, decision, person, answer, text, review, at = Math.floor(Date.now() / 1000) }: Decision) {
  if (answer === "text") {
    if (!text?.trim() || new TextEncoder().encode(text).length > 65536) throw new TypeError("bad_answer");
    text = text.replace(/\r\n?/g, "\n");
    if (/(?![\t\n])\p{Cc}/u.test(text)) throw new TypeError("bad_answer");
  } else if (text !== undefined || !["a", "b", "neither"].includes(answer)) {
    throw new TypeError("bad_answer");
  }
  if (review && (review.control === "illegible" ? answer !== "text" || text !== "[illegible]" : review.control !== answer)) {
    throw new TypeError("bad_answer");
  }
  const key = `decision:${decision}`;
  const event = { kind: "decision", action: "line_settled" } as const;
  const replacement = answer === "neither" ? crypto.randomUUID() : undefined;
  const detail = JSON.stringify({ answer, replacement_line: replacement, text,
    ...(review && { ...review, seconds: at - review.served_at }) });
  // Only Review depends on the Worker lease module. The legacy staging caller runs in Node.
  const reviewGuards = review ? `
    WHEN j.state IS NOT 'open' THEN 'project_paused'
    WHEN NOT (${(await import("./leases")).readable}) THEN 'unavailable'
    WHEN l.comparison IS NULL OR l.a_start IS NULL OR l.a_end IS NULL OR l.b_start IS NULL OR l.b_end IS NULL
      OR u.reading_a IS NULL OR u.reading_b IS NULL THEN 'unavailable'
    WHEN u.scan_sha256 IS NOT ?3 THEN 'changed'` : "";
  const refusal = `CASE WHEN l.id IS NULL THEN 'unknown_line'
    WHEN l.status <> 'open' THEN 'already_settled'
    WHEN l.third IS NULL OR ${waitsForRecut("u.document")} THEN 'unavailable'
    WHEN NOT (${eligible}) THEN 'own_work'
    ${reviewGuards} END`;
  const from = `FROM (SELECT 1) LEFT JOIN lines AS l ON l.id = ?2
    LEFT JOIN units AS u ON u.id = l.unit LEFT JOIN people AS p ON p.id = ?1
    ${review ? "LEFT JOIN projects AS j ON j.id = u.collection" : ""}`;
  const statements = [
    db.prepare(`INSERT INTO events (at, kind, action, idem_key, person, team, collection, document, item, detail)
      SELECT ?4, 'decision', 'line_settled', CASE WHEN p.id IS NOT NULL AND (${refusal}) IS NULL THEN ?5 END,
        p.id, ${effectiveTeam("?4")}, u.collection, u.document, l.id, ?6
      ${from} RETURNING id, at`).bind(person, line, review?.scan ?? null, at, key, detail),
  ];
  if (acceptance("settling", event) === "now") {
    statements.push(db.prepare(`INSERT INTO ledger (event, source, person, team, work, collection, unit, points, month, at, status)
      SELECT id, id, person, team, 'settling', collection, item, ?, strftime('%Y-%m', at, 'unixepoch'), at, 'counted'
      FROM events WHERE kind = 'decision' AND idem_key = ?`).bind(pointsPerUnit("settling"), key));
  }

  statements.push(db.prepare("UPDATE lines SET status = ?, closed_at = ? WHERE id = ?")
    .bind(answer === "neither" ? "returned" : "decided", at, line));
  if (replacement) {
    statements.push(db.prepare(`INSERT INTO lines (id, unit, status, opened_at, collection, comparison, a_start, a_end, b_start, b_end, third)
      SELECT ?, unit, 'open', ?, collection, comparison, a_start, a_end, b_start, b_end, third
      FROM lines WHERE id = ?`).bind(replacement, at, line));
  }
  statements.push(...settlePage(db, event.kind, key, line, at));
  let receipt: Receipt;
  try {
    receipt = await write(db, event.kind, key, statements);
  } catch (error) {
    if (review) {
      const row = await db.prepare(`SELECT ${refusal} AS reason ${from}`)
        .bind(person, line, review.scan).first<{ reason: Refusal | null }>();
      if (row?.reason) return { status: "refused", reason: row.reason } as const;
    }
    throw error;
  }
  if (!review) return receipt;
  const match = await db.prepare(`SELECT 1 FROM events WHERE id = ? AND person = ? AND item = ?
    AND detail ->> '$.control' = ? AND detail ->> '$.text' IS ?`)
    .bind(receipt.id, person, line, review.control, text ?? null).first();
  return match ? { status: "settled", ...receipt } as const : { status: "refused", reason: "decision_reused" } as const;
}

import { acceptance, pointsPerUnit } from "./accept";
import { rule, type Item } from "./compare";
import { effectiveTeam } from "./people";
import { write } from "./write";

const readyToSettle = `u.reading_a IS NOT NULL AND u.reading_b IS NOT NULL AND u.settled_at IS NULL
  AND NOT EXISTS (SELECT 1 FROM lines WHERE unit = u.id AND status = 'open')`;

function settlePage(db: D1Database, kind: "work" | "decision", key: string, item: string, at: number) {
  const page = kind === "work" ? "?" : "(SELECT unit FROM lines WHERE id = ?)";
  return [
    db.prepare(`INSERT INTO ledger (event, source, person, team, work, collection, unit, points, month, at, status)
      SELECT accepted.id, reading.id, p.id, ${effectiveTeam("accepted.at")}, 'reading', u.collection, u.id,
        ?, strftime('%Y-%m', accepted.at, 'unixepoch'), accepted.at, 'counted'
      FROM units AS u
      JOIN events AS reading ON reading.id IN (u.reading_a, u.reading_b)
      JOIN people AS p ON p.id = reading.person
      JOIN events AS accepted ON accepted.kind = ? AND accepted.idem_key = ?
      WHERE u.id = ${page} AND p.project = 0 AND ${readyToSettle}`)
      .bind(pointsPerUnit("reading"), kind, key, item),
    db.prepare(`UPDATE units AS u SET state = 'read_twice', settled_at = ?, changed_at = ?
      WHERE u.id = ${page} AND ${readyToSettle}`).bind(at, at, item),
  ];
}

type Reading = {
  page: string;
  attempt: string;
  agent: string;
  result: "passed_checks" | "failed_checks" | "failed_test" | "rejected";
  comparison?: { reading: number; items: Item[] };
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
        .bind(comparisonKey, comparison.items.length, rule, comparison.reading, key),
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

type Decision = {
  line: string;
  decision: string;
  person: string;
  answer: "a" | "b" | "neither";
  at?: number;
};

export function decideLine(db: D1Database, { line, decision, person, answer, at = Math.floor(Date.now() / 1000) }: Decision) {
  const key = `decision:${decision}`;
  const event = { kind: "decision", action: "line_settled" } as const;
  const replacement = answer === "neither" ? crypto.randomUUID() : undefined;
  const statements = [
    db.prepare(`INSERT INTO events (at, kind, action, idem_key, person, team, collection, document, item, detail)
      SELECT ?, ?, ?, CASE WHEN l.status = 'open' AND p.id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM events AS reading JOIN agents AS a ON a.id = reading.agent
        WHERE reading.id IN (u.reading_a, u.reading_b) AND a.owner = p.id
      ) THEN ? ELSE NULL END, p.id, ${effectiveTeam("?")}, u.collection, u.document, l.id, ?
      FROM (SELECT 1)
      LEFT JOIN lines AS l ON l.id = ?
      LEFT JOIN units AS u ON u.id = l.unit
      LEFT JOIN people AS p ON p.id = ?
      RETURNING id, at`).bind(at, event.kind, event.action, key, at, JSON.stringify({ answer, replacement_line: replacement }), line, person),
  ];
  if (acceptance("settling", event) === "now") {
    statements.push(db.prepare(`INSERT INTO ledger (event, source, person, team, work, collection, unit, points, month, at, status)
      SELECT id, id, person, team, 'settling', collection, item, ?, strftime('%Y-%m', at, 'unixepoch'), at, 'counted'
      FROM events WHERE kind = 'decision' AND idem_key = ?`).bind(pointsPerUnit("settling"), key));
  }

  statements.push(db.prepare("UPDATE lines SET status = ?, closed_at = ? WHERE id = ?")
    .bind(answer === "neither" ? "returned" : "decided", at, line));
  if (replacement) {
    statements.push(db.prepare(`INSERT INTO lines (id, unit, status, opened_at, collection, comparison, a_start, a_end, b_start, b_end)
      SELECT ?, unit, 'open', ?, collection, comparison, a_start, a_end, b_start, b_end
      FROM lines WHERE id = ?`).bind(replacement, at, line));
  }
  statements.push(...settlePage(db, event.kind, key, line, at));
  return write(db, event.kind, key, statements);
}

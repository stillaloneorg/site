import { acceptance, pointsPerUnit } from "./accept";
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
  comparison?: { reading: number; lines: string[] };
  at?: number;
};

export function readingStatements(db: D1Database, { page, attempt, agent, result, comparison, at = Math.floor(Date.now() / 1000) }: Reading) {
  const key = `attempt:${attempt}`;
  const event = { kind: "work", action: "reading", result } as const;
  const passing = acceptance("reading", event) === "on_settlement";
  const slotAvailable = comparison
    ? `u.reading_a = ? AND u.reading_b IS NULL
       AND (SELECT a.owner FROM events AS e JOIN agents AS a ON a.id = e.agent WHERE e.id = u.reading_a)
           <> (SELECT owner FROM agents WHERE id = ?)`
    : "u.reading_a IS NULL";
  const slotArgs = comparison ? [comparison.reading, agent] : [];

  // Keep one input row even for an unknown page or agent so the null key aborts the batch.
  const insert = db.prepare(`INSERT INTO events
    (at, kind, action, idem_key, person, agent, family, model, team, collection, document, item, detail)
    SELECT ?, ?, ?, CASE WHEN u.id IS NOT NULL AND p.id IS NOT NULL AND ${passing ? slotAvailable : "1"}
      THEN ? ELSE NULL END, p.id, a.id, a.family, a.model, ${effectiveTeam("?")},
      u.collection, u.document, u.id, ?
    FROM (SELECT 1)
    LEFT JOIN units AS u ON u.id = ?
    LEFT JOIN agents AS a ON a.id = ?
    LEFT JOIN people AS p ON p.id = a.owner
    RETURNING id, at`).bind(at, event.kind, event.action, ...(passing ? slotArgs : []), key, at, JSON.stringify({ result }), page, agent);

  if (!passing) return { kind: event.kind, key, statements: [insert] };

  const statements = [
    insert,
    db.prepare(`UPDATE units AS u
      SET ${comparison ? "reading_b" : "reading_a"} = (SELECT id FROM events WHERE kind = 'work' AND idem_key = ?),
        state = ?, changed_at = ?
      WHERE u.id = ? AND ${slotAvailable}`).bind(key, comparison ? "waiting" : "read_once", at, page, ...slotArgs),
  ];

  if (comparison) {
    statements.push(
      db.prepare(`INSERT INTO events (at, kind, action, idem_key, collection, document, item, n)
        SELECT at, 'items', 'compared', ?, collection, document, item, ?
        FROM events WHERE kind = 'work' AND idem_key = ?`)
        .bind(`comparison:${page}:${attempt}`, comparison.lines.length, key),
      db.prepare(`INSERT INTO lines (id, unit, status, opened_at)
        SELECT value, ?, 'open', ? FROM json_each(?)`).bind(page, at, JSON.stringify(comparison.lines)),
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
    statements.push(db.prepare(`INSERT INTO lines (id, unit, status, opened_at)
      SELECT ?, unit, 'open', ? FROM lines WHERE id = ?`).bind(replacement, at, line));
  }
  statements.push(...settlePage(db, event.kind, key, line, at));
  return write(db, event.kind, key, statements);
}

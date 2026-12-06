import { topTierModels } from "../science/rule";
import { acceptance, pointsPerUnit } from "./accept";
import { validDescription } from "./describe";
import { actor, askFailure, endLease, eventColumns, jobFailure, leaseFrom, live, refusedGuard, type LeaseFailure } from "./leases";
import { effectiveTeam } from "./people";
import { settledDocument } from "./settle";
import { write } from "./write";

type Choice = { document: string; collection: string; pins: string; a_event: number; b_event: number };
const models = topTierModels.map(model => "'" + model + "'").join(", ");
const eligibleModel = `lower(a.model) IN (${models})
  AND lower(a.model) <> lower(ra.model) AND lower(a.model) <> lower(rb.model)`;
const eligibleOwner = "a.owner <> ra.person AND a.owner <> rb.person";
const unchanged = `EXISTS (SELECT 1 FROM units u INDEXED BY units_document WHERE u.document = c.document)
  AND NOT EXISTS (SELECT 1 FROM units u INDEXED BY units_document WHERE u.document = c.document
    AND (u.text_use IS NOT 'publish' OR u.settled_at IS NULL OR u.settled_at IS NOT (c.pins ->> u.id)
      OR EXISTS (SELECT 1 FROM lines ln WHERE ln.unit = u.id AND ln.status = 'open')))
  AND NOT EXISTS (SELECT 1 FROM json_each(c.pins) pin
    WHERE NOT EXISTS (SELECT 1 FROM units u WHERE u.id = pin.key AND u.document = c.document))`;

function available(at: string, agent: string) {
  return `c.ready_at IS NULL AND ${unchanged} AND (${eligibleModel}) AND (${eligibleOwner})
    AND NOT EXISTS (SELECT 1 FROM leases l WHERE l.document = 'description/' || c.document
      AND l.ended_at IS NULL AND l.expires_at > ${at})
    AND NOT EXISTS (SELECT 1 FROM leases r INDEXED BY leases_document
      JOIN events ended ON ended.kind = 'lease' AND ended.idem_key = r.id || ':ended'
      WHERE r.document = 'description/' || c.document AND r.agent = ${agent} AND ended.action = 'returned'
        AND ended.detail ->> '$.reason' IN ('unreadable', 'out_of_time', 'other'))`;
}
const readers = `LEFT JOIN events ra ON ra.id = c.a_event AND ra.kind = 'lease' AND ra.action = 'submitted'
  LEFT JOIN events rb ON rb.id = c.b_event AND rb.kind = 'lease' AND rb.action = 'submitted'`;

export const descriptionChoiceSql = `SELECT c.document, c.collection, c.pins, c.a_event, c.b_event
  FROM description_checks c INDEXED BY description_checks_waiting
  JOIN projects j ON j.id = c.collection JOIN agents a ON a.id = ?3
  ${readers}
  WHERE j.state = 'open' AND j.kind = 'collection' AND (?2 IS NULL OR j.id = ?2)
    AND ${available("?1", "?3")}
  ORDER BY c.opened_at, c.document LIMIT 1`;

export function descriptionTaken(db: D1Database, agent: string, choice: Choice, lease: string) {
  return [
    db.prepare(`INSERT INTO events ${eventColumns}
      SELECT unixepoch(), 'lease', 'taken', CASE WHEN ${askFailure} IS NULL
        AND c.collection = ?2 AND c.pins = ?5 AND c.a_event = ?6 AND c.b_event = ?7
        AND ${available("unixepoch()", "?1")}
        AND EXISTS (SELECT 1 FROM projects j WHERE j.id = c.collection AND j.state = 'open' AND j.kind = 'collection')
        AND NOT EXISTS (SELECT 1 FROM leases l WHERE l.agent = ?1 AND ${live})
        THEN ?4 || ':taken' END, p.id, ${actor}, c.collection, c.document, ?4,
        json_object('kind', 'description_check', 'expires_at', unixepoch() + 1200,
          'pins', json(c.pins), 'a_event', c.a_event, 'b_event', c.b_event)
      FROM (SELECT 1) LEFT JOIN description_checks c ON c.document = ?3
      LEFT JOIN agents a ON a.id = ?1 LEFT JOIN people p ON p.id = a.owner
      ${readers} RETURNING id, at`)
      .bind(agent, choice.collection, choice.document, lease, choice.pins, choice.a_event, choice.b_event),
    // A separate target keeps the check from colliding with a reading lease.
    db.prepare(`INSERT INTO leases (id, agent, collection, document, taken_at, expires_at, kind)
      SELECT ref, agent, collection, 'description/' || document, at, at + 1200, 'description_check'
      FROM events WHERE kind = 'lease' AND idem_key = ?`).bind(lease + ":taken"),
  ];
}

const pinnedRow = `c.document IS NOT NULL AND c.ready_at IS NULL
  AND json(c.pins) IS json(t.detail -> '$.pins')
  AND c.a_event IS (t.detail ->> '$.a_event') AND c.b_event IS (t.detail ->> '$.b_event')
  AND ${unchanged}`;
function checkFrom() {
  return `${leaseFrom}
    LEFT JOIN events t ON t.kind = 'lease' AND t.idem_key = l.id || ':taken'
    LEFT JOIN description_checks c ON c.document = t.document AND c.collection = l.collection`;
}

export async function descriptionPacket(db: D1Database, scans: R2Bucket, agent: string, lease: string) {
  const row = await db.prepare(`SELECT t.document, (j.state IS 'open' AND j.kind IS 'collection' AND ${pinnedRow}) AS unchanged,
      ta.detail ->> '$.named_cases' AS named_cases
    ${checkFrom()}
    LEFT JOIN events submitted ON submitted.id = t.detail ->> '$.a_event'
    LEFT JOIN events ta ON ta.kind = 'lease' AND ta.idem_key = submitted.ref || ':taken'`)
    .bind(lease, agent).first<{ document: string; unchanged: number; named_cases: string }>();
  if (!row?.unchanged) return { status: "source_changed", lease } as const;
  let pages;
  try {
    pages = await settledDocument(db, scans, row.document);
  } catch {
    throw new Error("description evidence");
  }
  if (!pages) return { status: "source_changed", lease } as const;
  return { document: row.document, named_cases: JSON.parse(row.named_cases ?? "[]"),
    pages: pages.map(({ page, text }) => ({ page, text })) };
}

function sendFrom() {
  return `${checkFrom()}
    LEFT JOIN events ra ON ra.id = t.detail ->> '$.a_event' AND ra.kind = 'lease' AND ra.action = 'submitted'
    LEFT JOIN events rb ON rb.id = t.detail ->> '$.b_event' AND rb.kind = 'lease' AND rb.action = 'submitted'`;
}
function sendFailure() {
  return `coalesce(${jobFailure}, CASE
    WHEN j.kind IS NOT 'collection' THEN 'project_paused'
    WHEN NOT (${pinnedRow}) THEN 'source_changed'
    WHEN (${eligibleModel}) IS NOT TRUE THEN 'model_not_eligible'
    WHEN (${eligibleOwner}) IS NOT TRUE THEN 'same_owner' END)`;
}
type Failure = LeaseFailure | "source_changed" | "model_not_eligible" | "same_owner";

async function sendOutcome(db: D1Database, agent: string, lease: string) {
  const row = await db.prepare(`SELECT ${sendFailure()} AS refusal, s.action, s.agent, w.id AS receipt
    ${sendFrom()}
    LEFT JOIN events s ON s.kind = 'lease' AND s.idem_key = ?1 || ':ended'
    LEFT JOIN events w ON w.kind = 'work' AND w.idem_key = 'attempt:' || ?1`)
    .bind(lease, agent).first<{ refusal: Failure | null; action: string | null; agent: string; receipt: number }>();
  if (row!.action) {
    if (row!.agent !== agent) return { status: "not_your_lease" } as const;
    if (row!.action !== "submitted") return { status: "lease_expired" } as const;
    return { status: "received", lease, receipt: row!.receipt } as const;
  }
  if (row!.refusal) return { status: row!.refusal };
  return null;
}

export async function sendDescriptionCheck(db: D1Database, agent: string, lease: string, input: unknown, submitted: boolean) {
  const description = validDescription(input);
  if (!description) return { status: "bad_submission", field: "description" } as const;
  if (submitted) return (await sendOutcome(db, agent, lease))!;
  const statements = [
    db.prepare(`INSERT INTO events ${eventColumns}
      SELECT unixepoch(), 'lease', 'submitted', CASE WHEN ${sendFailure()} IS NULL THEN ?1 || ':ended' END,
        p.id, ${actor}, l.collection, t.document, l.id, ?3
      ${sendFrom()} RETURNING id, at`).bind(lease, agent, JSON.stringify({ description })),
    db.prepare(endLease).bind(lease),
    db.prepare(`INSERT INTO events
      (at, kind, action, idem_key, person, agent, family, model, team, collection, document, item, ref, n, detail)
      SELECT at, 'work', 'description_check', 'attempt:' || ?1, person, agent, family, model, team, collection,
        document, document, ref, 1, '{"result":"passed_checks"}' FROM events
      WHERE kind = 'lease' AND action = 'submitted' AND idem_key = ?1 || ':ended'`).bind(lease),
    db.prepare(`UPDATE description_checks SET "check" = (
        SELECT id FROM events WHERE kind = 'lease' AND idem_key = ?1 || ':ended'),
      ready_at = (SELECT at FROM events WHERE kind = 'lease' AND idem_key = ?1 || ':ended')
      WHERE document = (SELECT document FROM events WHERE kind = 'lease' AND idem_key = ?1 || ':ended')
        AND ready_at IS NULL`).bind(lease),
  ];
  if (acceptance("description_check", { kind: "work", action: "description_check", result: "passed_checks" }) === "now") {
    statements.push(db.prepare(`INSERT INTO ledger (event, source, person, team, work, collection, unit, points, month, at, status)
      SELECT w.id, w.id, p.id, ${effectiveTeam("w.at")}, w.action, w.collection, w.item, ?2,
        strftime('%Y-%m', w.at, 'unixepoch'), w.at, 'counted'
      FROM events w JOIN people p ON p.id = w.person
      WHERE w.kind = 'work' AND w.idem_key = 'attempt:' || ?1 AND p.project = 0`)
      .bind(lease, pointsPerUnit("description_check")));
  }
  try {
    await write(db, "lease", lease + ":ended", statements);
  } catch (error) {
    if (!refusedGuard(error)) throw error;
  }
  const outcome = await sendOutcome(db, agent, lease);
  if (outcome) return outcome;
  throw new Error("description refused");
}

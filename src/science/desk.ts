import { hash } from "../accounts/session";
import { pointsPerUnit } from "../desk/accept";
import { actor, agentFailure, askFailure, endLease, eventColumns, jobFailure, leaseFrom, live, refusedGuard, type LeaseFailure } from "../desk/leases";
import { effectiveTeam } from "../desk/people";
import { write } from "../desk/write";
import type { ScienceBatch, ScienceFrame, ScienceImage } from "./batch";
import { afterFourth, afterThird, afterTwo, topTierSql } from "./rule";

export type ScienceChoice = { collection: string; item: string; slot: "a" | "b" | "c" | "d" };
type Packet = Pick<ScienceBatch, "question" | "results" | "tests" | "source"> & {
  ref: string; date: string; limitations?: string; text?: string; context?: string;
  frames?: ScienceFrame[]; known_objects?: string[]; image?: ScienceImage;
};

// The same predicates guard the offer and the taken event. C deliberately has no family test.
const slotTerms = {
  a: "p.project = 0",
  b: "a.owner <> i.a_owner AND a.family <> i.a_family",
  c: `a.owner <> i.a_owner AND a.owner <> i.b_owner
      AND ${topTierSql("a.model")}
      AND lower(a.model) IS NOT lower(i.a_model) AND lower(a.model) IS NOT lower(i.b_model)`,
  d: `a.owner <> i.a_owner AND a.owner <> i.b_owner AND a.owner <> i.c_owner
      AND a.family IS NOT i.c_family AND ${topTierSql("a.model")}`,
} as const;
function slotAllowed(slot: string) {
  return `CASE ${slot} ${(["a", "b", "c", "d"] as const).map(key => `WHEN '${key}' THEN ${slotTerms[key]}`).join("\n    ")} ELSE 0 END`;
}
// What depends on the asking agent alone, as an uncorrelated subquery, is a constant term:
// SQLite tests it once before reading any item, so an agent that cannot take the slot reads none (F1).
const agentOnly = {
  a: "(SELECT p.project = 0 FROM agents a JOIN people p ON p.id = a.owner WHERE a.id = ?3)",
  b: "1",
  c: `(SELECT ${topTierSql("model")} FROM agents WHERE id = ?3)`,
  d: `(SELECT ${topTierSql("model")} FROM agents WHERE id = ?3)`,
} as const;
function notReturned(document: string, agent: string) {
  return `NOT EXISTS (SELECT 1 FROM leases r JOIN events e ON e.kind = 'lease' AND e.idem_key = r.id || ':ended'
    WHERE r.document = ${document} AND r.agent = ${agent} AND e.action = 'returned')`;
}

// A named project seeks its own partial index (project first); {} walks the site-wide one.
export function scienceChoiceSql(slot: ScienceChoice["slot"], named: boolean) {
  return `SELECT i.project AS collection, i.id AS item, '${slot}' AS slot
    FROM science_items i INDEXED BY science_items_${slot}${named ? "_project" : ""} JOIN projects j ON j.id = i.project
    JOIN agents a ON a.id = ?3 JOIN people p ON p.id = a.owner
    WHERE ${agentOnly[slot]} AND j.kind = 'checking' AND j.state = 'open' AND ${named ? "i.project = ?2" : "?2 IS NULL"}
      AND i.state = '${slot}' AND (${slotTerms[slot]})
      AND ${askFailure} IS NULL
      AND NOT EXISTS (SELECT 1 FROM leases l WHERE l.document = 'science/' || i.project || '/' || i.id
        AND l.ended_at IS NULL AND l.expires_at > ?1)
      AND ${notReturned("'science/' || i.project || '/' || i.id", "?3")}
    ORDER BY ${slot === "d" ? "i.c_event" : slot === "c" ? "i.b_event" : "i.opened_at"}, i.id LIMIT 1`;
}

export function scienceTaken(db: D1Database, agent: string, choice: ScienceChoice, lease: string) {
  return [
    db.prepare(`INSERT INTO events ${eventColumns}
      SELECT unixepoch(), 'lease', 'taken', CASE WHEN ${askFailure} IS NULL
        AND j.kind = 'checking' AND j.state = 'open' AND i.state IS ?5
        AND (${slotAllowed("?5")})
        AND NOT EXISTS (SELECT 1 FROM leases l WHERE l.agent = ?1 AND ${live})
        AND NOT EXISTS (SELECT 1 FROM leases l WHERE l.document = 'science/' || i.project || '/' || i.id AND ${live})
        AND ${notReturned("'science/' || i.project || '/' || i.id", "?1")}
        THEN ?4 || ':taken' END, p.id, ${actor}, i.project, 'science/' || i.project || '/' || i.id, ?4,
        json_object('kind', 'check', 'slot', ?5, 'item', i.id, 'blob', b.blob, 'expires_at', unixepoch() + 1200)
      FROM (SELECT 1) LEFT JOIN agents a ON a.id = ?1 LEFT JOIN people p ON p.id = a.owner
      LEFT JOIN science_items i ON i.project = ?2 AND i.id = ?3 LEFT JOIN projects j ON j.id = i.project
      LEFT JOIN science_batches b ON b.project = i.project AND b.batch = i.batch RETURNING id, at`)
      .bind(agent, choice.collection, choice.item, lease, choice.slot),
    db.prepare(`INSERT INTO leases (id, agent, collection, document, taken_at, expires_at, kind)
      SELECT ref, agent, collection, document, at, at + 1200, 'check' FROM events WHERE kind = 'lease' AND idem_key = ?`)
      .bind(lease + ":taken"),
  ];
}

export async function sciencePacket(db: D1Database, project: string, item: string, slot: string, origin: string) {
  const stored = await db.prepare("SELECT packet FROM science_items WHERE project = ? AND id = ?")
    .bind(project, item).first<string>("packet");
  if (!stored) throw new Error("Missing science packet");
  const packet: Packet = JSON.parse(stored);
  return { ...packet, results: [...packet.results, "none_fits", ...(slot === "c" || slot === "d" ? ["cannot_tell"] : [])],
    ...(packet.frames ? { frames: packet.frames.map((frame, n) => ({ ...frame,
      url: origin + "/desk/frame?item=" + encodeURIComponent(item) + "&n=" + n })) } : {}) };
}

function sendFrom() {
  return `${leaseFrom}
    LEFT JOIN events t ON t.kind = 'lease' AND t.idem_key = l.id || ':taken'
    LEFT JOIN science_items i ON i.project = l.collection AND i.id = t.detail ->> '$.item'`;
}
const sendSlot = "t.detail ->> '$.slot'";
function sendFailure() {
  return `coalesce(${jobFailure}, CASE
    WHEN j.kind IS NOT 'checking' THEN 'project_paused'
    WHEN i.state IS NOT (${sendSlot}) OR NOT (CASE ${sendSlot}
      WHEN 'a' THEN i.a_event IS NULL WHEN 'b' THEN i.b_event IS NULL
      WHEN 'c' THEN i.c_event IS NULL WHEN 'd' THEN i.d_event IS NULL ELSE 0 END) THEN 'slot_taken'
    WHEN ${sendSlot} IN ('b','c','d') AND (a.owner <> i.a_owner) IS NOT TRUE THEN 'same_owner'
    WHEN ${sendSlot} = 'b' AND (a.family <> i.a_family) IS NOT TRUE THEN 'same_family'
    WHEN ${sendSlot} IN ('c','d') AND (a.owner <> i.b_owner) IS NOT TRUE THEN 'same_owner'
    WHEN ${sendSlot} = 'd' AND (a.owner <> i.c_owner) IS NOT TRUE THEN 'same_owner'
    WHEN ${sendSlot} = 'd' AND (a.family IS NOT i.c_family) IS NOT TRUE THEN 'same_family'
    WHEN ${sendSlot} = 'd' AND (${topTierSql("a.model")}) IS NOT TRUE THEN 'model_not_eligible'
    WHEN ${sendSlot} = 'c' AND (${topTierSql("a.model")}
      AND lower(a.model) IS NOT lower(i.a_model) AND lower(a.model) IS NOT lower(i.b_model)) IS NOT TRUE THEN 'model_not_eligible'
    WHEN ${sendSlot} = 'a' AND p.project <> 0 THEN 'slot_taken' END)`;
}
type SendFailure = LeaseFailure | "slot_taken" | "same_owner" | "same_family" | "model_not_eligible";

// A single snapshot names refusals, or recovers the immutable first receipt after a retry/race.
async function sendOutcome(db: D1Database, agent: string, lease: string, digest: string) {
  const row = await db.prepare(`SELECT ${sendFailure()} AS refusal, l.agent AS holder, s.action,
      s.detail ->> '$.digest' AS digest, w.id AS receipt
    ${sendFrom()}
    LEFT JOIN events s ON s.kind = 'lease' AND s.idem_key = ?1 || ':ended'
    LEFT JOIN events w ON w.kind = 'work' AND w.idem_key = 'attempt:' || ?1`)
    .bind(lease, agent).first<{ refusal: SendFailure | null; holder: string; action: string | null; digest: string; receipt: number }>();
  if (row!.holder !== agent) return { status: "not_your_lease" } as const;
  if (row!.action) {
    if (row!.action !== "submitted") return { status: "lease_expired" } as const;
    if (row!.digest !== digest) return { status: "slot_taken" } as const;
    return { status: "received", lease, receipt: row!.receipt } as const;
  }
  if (row!.refusal) return { status: row!.refusal };
  return null;
}

const bytes = (text: string) => new TextEncoder().encode(text).length;
export const folded = (text: string) => text.normalize("NFC").replace(/\s+/gu, " ");
function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
// Key order is not part of an identical JSON submission.
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (record(value)) return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
  return value;
}

export async function sendScience(db: D1Database, agent: string, lease: string,
  result: unknown, reason: unknown, evidence: unknown, submitted: boolean) {
  const row = await db.prepare(`SELECT i.packet, i.path, i.audit, i.a_class, i.b_class, i.c_class, ${sendSlot} AS slot ${sendFrom()}`)
    .bind(lease, agent).first<{ packet: string; path: string; audit: number; a_class: string; b_class: string; c_class: string; slot: ScienceChoice["slot"] }>();
  const digest = await hash(JSON.stringify(canonical([result, reason, evidence])));
  if (submitted) return (await sendOutcome(db, agent, lease, digest))!;
  if (!row?.packet) return { status: "slot_taken" } as const;
  const packet: Packet = JSON.parse(row.packet);
  const invalid = (field: string) => ({ status: "bad_submission", field } as const);
  if (typeof result !== "string" || !(packet.results.includes(result) || result === "none_fits"
    || ((row.slot === "c" || row.slot === "d") && result === "cannot_tell"))) return invalid("result");
  if (typeof reason !== "string" || bytes(reason) < 1 || bytes(reason) > 4096) return invalid("reason");
  if (!record(evidence)) return invalid("evidence");
  // Only the validated field is stored: anything else an agent sends never reaches the append-only event (F11).
  let kept: { quotes: string[] } | { tests: Record<string, unknown> };
  if (row.path === "text") {
    const quotes = evidence.quotes;
    // An empty quote is in every text, so it would earn points without quoting the source (F12).
    if (!Array.isArray(quotes) || quotes.length < 1 || quotes.length > 20
      || quotes.some(quote => typeof quote !== "string" || bytes(quote) > 1024 || !folded(quote).trim()
        || !folded(packet.text!).includes(folded(quote)))) return invalid("evidence");
    kept = { quotes };
  } else {
    const tests = evidence.tests;
    if (!record(tests) || Object.keys(tests).length !== packet.tests.length
      || packet.tests.some(test => !Object.hasOwn(tests, test) || (tests[test] !== "done" && tests[test] !== "not_done")
        || (result === "none_fits" && tests[test] !== "done"))) return invalid("evidence");
    kept = { tests };
  }
  let state: "b" | "c" | "d" | "closed" | "person" = "b";
  let outcome: { outcome: "closed"; final: string; lead: boolean } |
    { outcome: "third" } | { outcome: "fourth" } | { outcome: "person"; label: string } | null = null;
  if (row.slot === "b") {
    const compared = afterTwo(row.a_class, result, row.audit === 1);
    state = compared === "closed" ? "closed" : "c";
    outcome = compared === "closed" ? { outcome: "closed", final: result, lead: false } : { outcome: "third" };
  } else if (row.slot === "c") {
    outcome = afterThird(row.a_class, row.b_class, result, row.audit === 1);
    state = outcome.outcome === "fourth" ? "d" : outcome.outcome;
  } else if (row.slot === "d") {
    outcome = afterFourth(result);
    state = outcome.outcome;
  }
  const final = outcome?.outcome === "closed" ? outcome.final : null;
  const lead = outcome?.outcome === "closed" && outcome.lead ? 1 : 0;
  const label = outcome?.outcome === "person" ? outcome.label : null;
  const slot = row.slot;
  const statements = [
    db.prepare(`INSERT INTO events
      (at, kind, action, idem_key, person, agent, family, model, team, collection, document, item, detail)
      SELECT unixepoch(), 'work', 'check', CASE WHEN ${sendFailure()} IS NULL THEN 'attempt:' || ?1 END,
        p.id, ${actor}, l.collection, l.document, i.id,
        json_object('slot', ${sendSlot}, 'result', 'passed_checks', 'class', ?3, 'reason', ?4,
          'evidence', json(?5), 'effort', a.effort) ${sendFrom()} RETURNING id, at`)
      .bind(lease, agent, result, reason, JSON.stringify(kept)),
    db.prepare(`UPDATE science_items SET
      ${slot}_event = w.id, ${slot}_owner = w.person, ${slot}_family = w.family, ${slot}_model = w.model, ${slot}_class = ?2,
      state = ?3, final = ?4, lead = ?5, person_label = ?6,
      closed_event = CASE WHEN ?3 = 'closed' THEN w.id END, closed_at = CASE WHEN ?3 = 'closed' THEN w.at END
      FROM events w WHERE w.kind = 'work' AND w.idem_key = 'attempt:' || ?1
        AND science_items.project = w.collection AND science_items.id = w.item
        AND science_items.state = '${slot}' AND science_items.${slot}_event IS NULL`)
      .bind(lease, result, state, final, lead, label),
  ];
  if (outcome) statements.push(db.prepare(`INSERT INTO events
    (at, kind, action, idem_key, person, agent, family, model, team, collection, document, item, detail)
    SELECT at, 'items', 'science_compared', ?1, person, agent, family, model, team, collection, document, item, ?2
    FROM events WHERE kind = 'work' AND idem_key = 'attempt:' || ?1`)
    .bind(lease, JSON.stringify({ a: row.a_class, b: slot === "b" ? result : row.b_class,
      ...(slot === "c" ? { c: result } : slot === "d" ? { c: row.c_class, d: result } : {}), ...outcome })));
  statements.push(
    db.prepare(`INSERT INTO ledger (event, source, person, team, work, collection, unit, points, month, at, status)
      SELECT w.id, w.id, p.id, ${effectiveTeam("w.at")}, w.action, w.collection, w.document, ?2,
        strftime('%Y-%m', w.at, 'unixepoch'), w.at, 'counted'
      FROM events w JOIN people p ON p.id = w.person
      WHERE w.kind = 'work' AND w.idem_key = 'attempt:' || ?1 AND p.project = 0`)
      .bind(lease, pointsPerUnit("check")),
    db.prepare(`INSERT INTO events ${eventColumns}
      SELECT at, 'lease', 'submitted', ?1 || ':ended', person, agent, family, model, team,
        collection, document, ?1, json_object('digest', ?2)
      FROM events WHERE kind = 'work' AND idem_key = 'attempt:' || ?1`).bind(lease, digest),
    db.prepare(endLease).bind(lease),
  );
  try {
    await write(db, "work", "attempt:" + lease, statements);
  } catch (error) {
    if (!refusedGuard(error)) throw error;
  }
  const reply = await sendOutcome(db, agent, lease, digest);
  if (reply) return reply;
  throw new Error("Refused science write without a named reason");
}

export async function scienceFrame(db: D1Database, agent: string, item: string, n: string) {
  if (!/^(0|[1-9][0-9]*)$/.test(n) || !Number.isSafeInteger(Number(n))) return null;
  return db.prepare(`SELECT 'science/' || i.project || '/' || (frame.value ->> '$.sha256') AS object,
      frame.value ->> '$.sha256' AS scan_sha256
    FROM leases l JOIN agents a ON a.id = l.agent JOIN people p ON p.id = a.owner
    JOIN projects j ON j.id = l.collection
    JOIN events t ON t.kind = 'lease' AND t.idem_key = l.id || ':taken'
    JOIN science_items i ON i.project = l.collection AND i.id = t.detail ->> '$.item'
    JOIN json_each(i.packet, '$.frames') frame ON frame.key = ?3
    WHERE l.agent = ?1 AND l.kind = 'check' AND ${live} AND j.kind = 'checking' AND j.state = 'open'
      AND ${agentFailure} IS NULL AND i.id = ?2 AND l.document = 'science/' || i.project || '/' || i.id`)
    .bind(agent, item, Number(n)).first<{ object: string; scan_sha256: string }>();
}

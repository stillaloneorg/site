import { now } from "../accounts/session";
import { thirdAgentSql } from "../science/rule";
import { pointsPerUnit } from "./accept";
import { actor, askFailure, endLease, eventColumns, jobFailure, leaseFrom, live, refusedGuard, type LeaseFailure } from "./leases";
import { effectiveTeam } from "./people";
import { englishSourceUnchanged, readSource, readTranslation } from "./translation";
import { write } from "./write";

export type FlagCheckChoice = { collection: string; document: string; round: string; opened_at: number };
const { sameOwner: earlierOwner, modelAllowed } = thirdAgentSql("a", ["e.translation_a", "e.translation_b", "e.arbitration"]);
const roundAvailable = `e.arbitration IS NOT NULL AND e.ready_at IS NULL AND e.pages IS NOT NULL
  AND ${englishSourceUnchanged}`;
const notReturned = `NOT EXISTS (SELECT 1 FROM leases r JOIN events ended
  ON ended.kind = 'lease' AND ended.idem_key = r.id || ':ended'
  WHERE r.document = e.document AND r.agent = a.id AND ended.action = 'returned'
    AND ended.detail ->> '$.reason' IN ('unreadable', 'out_of_time', 'other', 'boundary'))`;

// ?1 = time, ?2 = optional collection, ?3 = agent, ?4 = rounds this ask skips.
// The waiting index supplies age order across rounds; the third-reading slot compares this age.
export const flagCheckChoiceSql = `SELECT e.collection, e.document, e.id AS round, f.opened_at
  FROM flags f INDEXED BY flags_third_waiting JOIN english e ON e.id = f.round
  JOIN projects j ON j.id = e.collection JOIN agents a ON a.id = ?3
  WHERE f.status = 'open' AND f.third IS NULL AND ${roundAvailable}
    AND j.state = 'open' AND j.kind = 'collection' AND j.data ->> '$.translation' = 1
    AND (?2 IS NULL OR j.id = ?2) AND NOT (${earlierOwner}) AND ${modelAllowed}
    AND NOT EXISTS (SELECT 1 FROM leases l WHERE l.document = e.document AND l.ended_at IS NULL AND l.expires_at > ?1)
    AND ${notReturned} AND e.id NOT IN (SELECT value FROM json_each(?4))
  ORDER BY f.opened_at, f.id LIMIT 1`;

export function flagCheckTaken(db: D1Database, agent: string, choice: FlagCheckChoice, id: string) {
  return [
    db.prepare(`INSERT INTO events ${eventColumns}
      SELECT unixepoch(), 'lease', 'taken', CASE WHEN ${askFailure} IS NULL AND ${roundAvailable}
        AND NOT (${earlierOwner}) AND ${modelAllowed} AND ${notReturned}
        AND e.collection = ?2 AND e.document = ?3
        AND EXISTS (SELECT 1 FROM flags f WHERE f.round = e.id AND f.status = 'open' AND f.third IS NULL)
        AND EXISTS (SELECT 1 FROM projects j WHERE j.id = ?2 AND j.state = 'open'
          AND j.kind = 'collection' AND j.data ->> '$.translation' = 1)
        AND NOT EXISTS (SELECT 1 FROM leases l WHERE l.agent = ?1 AND ${live})
        AND NOT EXISTS (SELECT 1 FROM leases l WHERE l.document = ?3 AND ${live})
        THEN ?4 || ':taken' END, p.id, ${actor}, ?2, ?3, ?4,
        json_object('kind', 'flag_check', 'round', e.id, 'source', e.source, 'arbitration', e.arbitration,
          'flags', json((SELECT json_group_array(id) FROM
            (SELECT id FROM flags WHERE round = e.id AND status = 'open' AND third IS NULL ORDER BY id))),
          'expires_at', unixepoch() + 1200)
      FROM (SELECT 1) LEFT JOIN english e ON e.id = ?5
      LEFT JOIN agents a ON a.id = ?1 LEFT JOIN people p ON p.id = a.owner RETURNING id, at`)
      .bind(agent, choice.collection, choice.document, id, choice.round),
    db.prepare(`INSERT INTO leases (id, agent, collection, document, taken_at, expires_at, kind)
      SELECT ref, agent, collection, document, at, at + 1200, 'flag_check'
      FROM events WHERE kind = 'lease' AND idem_key = ?`).bind(id + ":taken"),
  ];
}

type Pin = { round: string; source: string; flags: string; translation_a: number; translation_b: number; arbitration: number };

// A round whose texts cannot be read throws to the ask's skip loop, before any lease.
export async function prepareFlagCheck(db: D1Database, scans: R2Bucket, { round }: FlagCheckChoice) {
  const row = await db.prepare(`SELECT id AS round, source, translation_a, translation_b, arbitration,
      (SELECT json_group_array(id) FROM flags WHERE round = english.id AND status = 'open' AND third IS NULL) AS flags
    FROM english WHERE id = ?`).bind(round).first<Pin>();
  await packet(db, scans, row!);
}

export async function flagCheckPacket(db: D1Database, scans: R2Bucket, lease: string) {
  const row = await db.prepare(`SELECT e.id AS round, t.detail ->> '$.source' AS source,
      t.detail ->> '$.flags' AS flags, e.translation_a, e.translation_b, t.detail ->> '$.arbitration' AS arbitration
    FROM events t JOIN english e ON e.id = t.detail ->> '$.round'
    WHERE t.kind = 'lease' AND t.idem_key = ?`).bind(lease + ":taken").first<Pin>();
  if (!row) throw new Error("Missing flag check pin");
  return packet(db, scans, row);
}

async function packet(db: D1Database, scans: R2Bucket, row: Pin) {
  const [source, a, b, arbiter] = await Promise.all([
    readSource(scans, row.source), readTranslation(db, scans, row.translation_a, row.round, "translation"),
    readTranslation(db, scans, row.translation_b, row.round, "translation"),
    readTranslation(db, scans, row.arbitration, row.round, "arbitration"),
  ]);
  const { results: flags } = await db.prepare(`SELECT f.id, f.passage FROM json_each(?1) pin
    JOIN flags f ON f.id = pin.value AND f.round = ?2 ORDER BY f.id`).bind(row.flags, row.round)
    .all<{ id: string; passage: string }>();
  if (flags.length !== JSON.parse(row.flags).length) throw new Error(row.round);
  return flags.map(({ id, passage }) => {
    const original = source?.passages.find(p => p.id === passage), left = a?.find(p => p.id === passage);
    const right = b?.find(p => p.id === passage), final = arbiter?.find(p => p.id === passage);
    if (!original || !left || !right || !final?.question) throw new Error(row.round);
    return { id, passage, original: original.text, a: left.text, b: right.text, arbiter: final.text, question: final.question };
  });
}

const from = `${leaseFrom}
  LEFT JOIN events t ON t.kind = 'lease' AND t.idem_key = l.id || ':taken'
  LEFT JOIN english e ON e.id = t.detail ->> '$.round' AND e.document = l.document AND e.collection = l.collection`;
const sendFailure = `coalesce(${jobFailure}, CASE
  WHEN j.kind IS NOT 'collection' OR j.data ->> '$.translation' IS NOT 1 THEN 'project_paused'
  WHEN e.id IS NULL OR e.ready_at IS NOT NULL OR e.pages IS NULL OR e.passages IS NULL
    OR e.source IS NOT (t.detail ->> '$.source') OR e.arbitration IS NOT (t.detail ->> '$.arbitration')
    OR NOT (${englishSourceUnchanged}) THEN 'source_changed'
  WHEN EXISTS (SELECT 1 FROM json_each(t.detail, '$.flags') pin LEFT JOIN flags f ON f.id = pin.value
    WHERE f.round IS NOT e.id OR f.status IS NOT 'open' OR f.third IS NOT NULL) THEN 'slot_taken'
  WHEN ${earlierOwner} THEN 'same_owner'
  WHEN NOT (${modelAllowed}) THEN 'model_not_eligible' END)`;
type Failure = LeaseFailure | "source_changed" | "slot_taken" | "same_owner" | "model_not_eligible";
type Answer = { id: string; answer: "a" | "b" | "arbiter" | "cannot_tell"; reason?: string };

export async function sendFlagCheck(db: D1Database, agent: string, lease: string, input: unknown, submitted: boolean) {
  const pinned = await db.prepare(`SELECT t.detail ->> '$.flags' AS flags ${from}`)
    .bind(lease, agent).first<string>("flags");
  if (!pinned) throw new Error("Missing flag check flags");
  const ids: string[] = JSON.parse(pinned), answers = new Map<string, Answer>();
  const invalid = (field: string) => ({ status: "bad_submission", field } as const);
  if (!Array.isArray(input) || input.length !== ids.length) return invalid("flags");
  // Check the full id set before answers, so a repeated or extra id always names flags.
  for (const entry of input) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry) || typeof entry.id !== "string"
      || !ids.includes(entry.id) || answers.has(entry.id)) return invalid("flags");
    answers.set(entry.id, entry);
  }
  for (const entry of answers.values()) {
    if (!["a", "b", "arbiter", "cannot_tell"].includes(entry.answer)) return invalid("answer");
    if (entry.answer === "cannot_tell" ? typeof entry.reason !== "string" || !entry.reason.trim()
      || [...entry.reason].length > 500 : Object.hasOwn(entry, "reason")) return invalid("reason");
  }
  const entries = ids.map(id => {
    const { answer, reason } = answers.get(id)!;
    return { id, answer, ...(answer === "cannot_tell" ? { reason } : {}) };
  });
  const json = JSON.stringify(entries), at = now();
  const statements: D1PreparedStatement[] = [];
  if (!submitted) {
    for (const entry of entries) {
      const key = "attempt:" + lease + ":" + entry.id;
      statements.push(
        db.prepare(`INSERT INTO events
          (at, kind, action, idem_key, person, agent, family, model, team, collection, document, item, ref, detail)
          SELECT ?3, 'work', 'flag_check', CASE WHEN ${sendFailure} IS NULL
            AND f.status = 'open' AND f.third IS NULL THEN ?5 END,
            p.id, a.id, a.family, a.model, ${effectiveTeam("?3")}, l.collection, l.document, f.id, e.id,
            json_set(?6, '$.effort', a.effort)
          ${from} LEFT JOIN flags f ON f.id = ?4 AND f.round = e.id RETURNING id, at`)
          .bind(lease, agent, at, entry.id, key, JSON.stringify({ result: "passed_checks", answer: entry.answer,
            ...(entry.reason === undefined ? {} : { reason: entry.reason }) })),
        db.prepare(`INSERT INTO ledger (event, source, person, team, work, collection, unit, points, month, at, status)
          SELECT w.id, w.id, p.id, w.team, 'flag_check', w.collection, w.item, ?2,
            strftime('%Y-%m', w.at, 'unixepoch'), w.at, 'counted'
          FROM events w JOIN people p ON p.id = w.person
          WHERE w.kind = 'work' AND w.idem_key = ?1 AND p.project = 0`)
          .bind(key, pointsPerUnit("flag_check")),
      );
    }
    // Update flags only after all event guards pass: every guard sees the original pinned set.
    for (const entry of entries) {
      statements.push(db.prepare(`UPDATE flags SET third = (SELECT id FROM events WHERE kind = 'work' AND idem_key = ?1),
        status = CASE WHEN ?3 = 'cannot_tell' THEN status ELSE 'decided' END,
        closed_at = CASE WHEN ?3 = 'cannot_tell' THEN closed_at ELSE ?4 END,
        decision = CASE WHEN ?3 = 'cannot_tell' THEN decision ELSE (SELECT id FROM events WHERE kind = 'work' AND idem_key = ?1) END
        WHERE id = ?2 AND status = 'open' AND third IS NULL`)
        .bind("attempt:" + lease + ":" + entry.id, entry.id, entry.answer, at));
    }
    statements.push(
      db.prepare(`UPDATE english SET ready_at = ?2 WHERE id =
        (SELECT detail ->> '$.round' FROM events WHERE kind = 'lease' AND idem_key = ?1 || ':taken')
        AND arbitration IS NOT NULL AND NOT EXISTS (SELECT 1 FROM flags WHERE round = english.id AND status = 'open')`)
        .bind(lease, at),
      db.prepare(`INSERT INTO events ${eventColumns}
        SELECT ?3, 'lease', 'submitted', CASE WHEN ${jobFailure} IS NULL THEN ?1 || ':ended' END,
          p.id, ${actor}, l.collection, l.document, l.id, json_object('flags', json(?4)) ${leaseFrom} RETURNING id, at`)
        .bind(lease, agent, at, json),
      db.prepare(endLease).bind(lease),
    );
    try {
      await write(db, "lease", lease + ":ended", statements);
    } catch (error) {
      if (!refusedGuard(error)) throw error;
    }
  }
  // One read names a refused write or returns the immutable per-flag receipts.
  const { results } = await db.prepare(`SELECT ${sendFailure} AS refusal, ended.action, ended.agent,
      ended.detail ->> '$.flags' AS sent, flag.value ->> '$.id' AS flag, w.id AS receipt
    ${from} LEFT JOIN events ended ON ended.kind = 'lease' AND ended.idem_key = ?1 || ':ended'
    LEFT JOIN json_each(ended.detail, '$.flags') flag ON true
    LEFT JOIN events w ON w.kind = 'work' AND w.idem_key = 'attempt:' || ?1 || ':' || (flag.value ->> '$.id')
    ORDER BY flag.key`).bind(lease, agent).all<{
      refusal: Failure | null; action: string | null; agent: string; sent: string; flag: string; receipt: number;
    }>();
  const row = results[0];
  if (row.action) {
    if (row.agent !== agent) return { status: "not_your_lease" } as const;
    if (row.action !== "submitted") return { status: "lease_expired" } as const;
    if (row.sent !== json) return invalid("flags");
    return { status: "received", lease, receipts: results.map(({ flag, receipt }) => ({ flag, receipt })) } as const;
  }
  if (row.refusal) return { status: row.refusal };
  throw new Error("Refused desk write without a named reason");
}

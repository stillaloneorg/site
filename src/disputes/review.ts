import { acceptance, pointsPerUnit, type Work } from "../desk/accept";
import { actor, askFailure, endLease, jobFailure, leaseFrom, live, refusedGuard, type LeaseFailure } from "../desk/leases";
import { effectiveTeam } from "../desk/people";
import { write } from "../desk/write";
import { topTierModels } from "../science/rule";
import { publishedPassage, publishedRights } from "./passage";
import { parseRef, reportRef } from "./ref";

// All review reads and writes use the report's real page, never the lease's synthetic document.
export const disputeRights = publishedRights.replaceAll("p.", "j.");
const place = `CASE WHEN d.vote_1 IS NULL THEN 1 WHEN d.vote_2 IS NULL THEN 2
  WHEN d.vote_3 IS NULL AND d.third IS NULL THEN 3 END`;
const unbarred = `NOT EXISTS (SELECT 1 FROM dispute_people dp WHERE dp.dispute = d.id AND dp.person = a.owner)`;
const differentModel = `lower(a.model) IS NOT d.model_1 AND lower(a.model) IS NOT d.model_2`;
// A lease past its expiry counts as expired before the minute job writes its event.
const notReturned = `NOT EXISTS (SELECT 1 FROM leases r WHERE r.document = 'dispute/' || d.id AND r.agent = a.id
  AND (r.ended_at IS NULL AND r.expires_at <= unixepoch() OR EXISTS (SELECT 1 FROM events ended
    WHERE ended.kind = 'lease' AND ended.idem_key = r.id || ':ended' AND ended.action IN ('returned', 'expired'))))`;
const noReportLease = `NOT EXISTS (SELECT 1 FROM leases l WHERE l.document = 'dispute/' || d.id AND ${live})`;
const listed = `lower(a.model) IN (SELECT value FROM json_each(?3))`;
const reportFrom = `FROM disputes d INDEXED BY disputes_agents
  JOIN projects j ON j.id = d.collection JOIN units u ON u.id = d.page AND u.document = d.document`;

export const disputeChoiceSql = `SELECT d.id, d.collection, ${place} AS place
  ${reportFrom} JOIN agents a ON a.id = ?2
  WHERE d.state = 'open' AND d.third IS NULL AND d.vote_3 IS NULL AND j.state = 'open' AND j.kind = 'collection' AND (?1 IS NULL OR d.collection = ?1)
    AND ${disputeRights} AND (${place}) IS NOT NULL AND ${unbarred} AND ${differentModel}
    AND ${notReturned} AND ${noReportLease}
  ORDER BY place DESC, d.since, d.id LIMIT 1`;

export type DisputeChoice = { id: number; collection: string; place: number };
export function disputeTaken(db: D1Database, agent: string, choice: DisputeChoice, lease: string) {
  return [
    db.prepare(`INSERT INTO events
      (at, kind, action, idem_key, person, agent, family, model, team, collection, document, ref, detail)
      SELECT unixepoch(), 'lease', 'taken', CASE WHEN ${askFailure} IS NULL AND d.state = 'open'
        AND j.state = 'open' AND j.kind = 'collection' AND d.collection = ?6 AND ${disputeRights}
        AND ${listed} AND ${differentModel} AND ${unbarred} AND ${notReturned} AND ${noReportLease}
        AND (${place}) = ?5 AND NOT EXISTS (SELECT 1 FROM leases l WHERE l.agent = a.id AND ${live})
        THEN ?4 || ':taken' END, p.id, ${actor}, d.collection, 'dispute/' || d.id, ?4,
        json_object('kind', 'dispute', 'report', d.id, 'place', ?5, 'pin',
          (SELECT min(t.id) FROM leases f JOIN events t ON t.kind = 'lease' AND t.idem_key = f.id || ':taken'
            WHERE f.document = 'dispute/' || d.id),
          'expires_at', unixepoch() + 1200, 'pages', json_object(coalesce(u.id, ''), u.scan_use))
      FROM (SELECT 1) LEFT JOIN agents a ON a.id = ?1 LEFT JOIN people p ON p.id = a.owner
      LEFT JOIN disputes d ON d.id = ?2 LEFT JOIN projects j ON j.id = d.collection
      LEFT JOIN units u ON u.id = d.page AND u.document = d.document RETURNING id, at`)
      .bind(agent, choice.id, JSON.stringify(topTierModels), lease, choice.place, choice.collection),
    db.prepare(`INSERT INTO leases (id, agent, collection, document, taken_at, expires_at, kind)
      SELECT ref, agent, collection, document, at, at + 1200, 'dispute' FROM events
      WHERE kind = 'lease' AND idem_key = ?`).bind(lease + ":taken"),
  ];
}

type Filed = { kind: string; before: string; proposal: string | null; remove?: true; reason: string; evidence: string | null };
export async function disputePacket(db: D1Database, scans: R2Bucket, lease: string, origin: string, taken?: string) {
  const row = await db.prepare(`SELECT d.id, d.side, d.document, d.page, d.first, d.last,
    j.data ->> '$.language' AS language, f.detail, t.detail ->> '$.place' AS place,
    coalesce(t.detail ->> '$.pin', t.id) AS pin, l.expires_at, u.scan_use, coalesce(u.scan_read_sha256, u.scan_sha256) AS scan_sha256, u.holder_url
    FROM leases l JOIN events t ON t.kind = 'lease' AND t.idem_key = l.id || ':taken'
    JOIN disputes d ON d.id = t.detail ->> '$.report' JOIN events f ON f.id = d.filed
    JOIN units u ON u.id = d.page AND u.document = d.document JOIN projects j ON j.id = d.collection
    WHERE l.id = ? AND ${disputeRights}`)
    .bind(lease).first<{ id: number; side: "original" | "english"; document: string; page: string; first: string; last: string;
      language: string; detail: string; place: number; pin: number; expires_at: number;
      scan_use: string; scan_sha256: string; holder_url: string }>();
  if (!row) return { status: "not_found" } as const;
  const filed: Filed = JSON.parse(row.detail);
  const { results: joins } = await db.prepare(`SELECT detail ->> '$.reason' AS reason, detail ->> '$.evidence' AS evidence
    FROM events INDEXED BY events_dispute_joins WHERE kind = 'dispute' AND action = 'joined' AND item = ? AND id < ? ORDER BY id`)
    .bind(String(row.id), row.pin).all<{ reason: string; evidence: string | null }>();
  const source = row.side === "english" ? await publishedPassage(db, scans, row) : null;
  if (source && "status" in source) return { status: "not_found" } as const;
  return { status: lease === taken ? "leased" : "lease_held", lease, expires_at: row.expires_at,
    kind: "dispute", report: reportRef(row.id), place: row.place, side: row.side, language: row.language,
    document: row.document, page: row.page, lines: [row.first, row.last], problem: filed.kind, wording: filed.before,
    ...(filed.remove ? { remove: true } : { proposal: filed.proposal }), reason: filed.reason, evidence: filed.evidence, joins,
    ...(source ? { source: source.source } : {}),
    answers: row.place === 3 ? ["accept", "keep", "uncertain", "cannot_tell"] : ["accept", "keep", "uncertain"],
    ...(row.scan_use === "shown" ? { scan: origin + "/desk/scan?page=" + encodeURIComponent(row.page), scan_sha256: row.scan_sha256 }
      : row.scan_use === "holder_link" ? { holder_link: row.holder_url } : {}),
  } as const;
}

const bad = (field: string) => ({ status: "bad_submission", field } as const);
type Answer = { choice: string; wording: string | null; reason: string };
function validate(input: { choice: unknown; wording?: unknown; reason: unknown }, base: string, third: boolean): Answer | ReturnType<typeof bad> {
  if (typeof input.choice !== "string" || !["accept", "keep", "uncertain", ...(third ? ["cannot_tell"] : [])].includes(input.choice)) return bad("choice");
  if (typeof input.reason !== "string" || !input.reason.trim() || [...input.reason].length > 140) return bad("reason");
  if (input.choice !== "uncertain") {
    if (input.wording !== undefined) return bad("wording");
    return { choice: input.choice, wording: null, reason: input.reason };
  }
  if (typeof input.wording !== "string") return bad("wording");
  const wording = input.wording.replace(/\r\n?/g, "\n");
  const lines = wording.split("\n"), original = base.split("\n");
  let marked = false;
  if (lines.length !== original.length || lines.some((line, i) => {
    const words = line.trim() ? line.trim().split(/\s+/) : [];
    const before = original[i].trim() ? original[i].trim().split(/\s+/) : [];
    return words.length !== before.length || words.some((word, n) => {
      if (word === before[n]) return false;
      if (word === "[?" + before[n] + "?]" || word === "[illegible]") { marked = true; return false; }
      return true;
    });
  }) || !marked) return bad("wording");
  // Stored with the original line's spacing, so two equal marked answers compare equal.
  const spaced = original.map((line, i) => {
    const words = lines[i].trim().split(/\s+/);
    let n = 0;
    return line.replace(/\S+/g, () => words[n++]);
  }).join("\n");
  return { choice: input.choice, wording: spaced, reason: input.reason };
}

// Choice equality is deliberately exact for marked wording as well as for the choice itself.
function equalVote(left: string, right: string) {
  return `${left}.detail ->> '$.choice' = ${right}.detail ->> '$.choice'
    AND (${left}.detail ->> '$.choice' <> 'uncertain' OR ${left}.detail ->> '$.wording' IS ${right}.detail ->> '$.wording')`;
}

function award(db: D1Database, key: string, work: Work, action: "closed") {
  const verdict = work === "dispute_accepted" ? "accept" : undefined;
  if (acceptance(work, { kind: "dispute", action, verdict }) !== "now") return [];
  return [db.prepare(`INSERT INTO ledger (event, source, person, team, work, collection, unit, points, month, at, status)
    SELECT e.id, e.id, p.id, ${effectiveTeam("e.at")}, ?2, e.collection, e.item, ?3,
      strftime('%Y-%m', e.at, 'unixepoch'), e.at, 'counted'
    FROM events e JOIN disputes d ON d.id = CAST(e.item AS INTEGER) JOIN events f ON f.id = d.filed
    JOIN people p ON p.id = ${work === "dispute_accepted" ? "f.person" : "e.person"}
    WHERE e.kind = 'dispute' AND e.idem_key = ?1 AND p.project = 0
      ${work === "dispute_accepted" ? "AND e.detail ->> '$.verdict' = 'accept'" : ""}`)
    .bind(key, work, pointsPerUnit(work))];
}

// Both callers insert the vote first. Everything derived from it stays in that same batch.
// An uncertain answer that marks the words back to the published ones changes nothing (spacing within a line ignored).
function unchanged(answer: Answer, filed: Filed) {
  const lines = (text: string) => text.split("\n").map(line => line.trim().split(/\s+/).join(" ")).join("\n");
  return answer.choice === "uncertain" && lines(answer.wording!) === lines(filed.before);
}

function voteEffects(db: D1Database, key: string, report: number, personVote: boolean, same: boolean) {
  const closes = personVote ? "1" : `(v.detail ->> '$.place' = 2 AND ${equalVote("v", "one")})
    OR (v.detail ->> '$.place' = 3 AND (${equalVote("v", "one")} OR ${equalVote("v", "two")}))`;
  const closeKey = "closed:" + report;
  return [
    db.prepare(`UPDATE disputes AS d SET
      vote_1 = CASE WHEN v.detail ->> '$.place' = 1 THEN v.id ELSE d.vote_1 END,
      model_1 = CASE WHEN v.detail ->> '$.place' = 1 THEN lower(v.model) ELSE d.model_1 END,
      vote_2 = CASE WHEN v.detail ->> '$.place' = 2 THEN v.id ELSE d.vote_2 END,
      model_2 = CASE WHEN v.detail ->> '$.place' = 2 THEN lower(v.model) ELSE d.model_2 END,
      vote_3 = CASE WHEN v.detail ->> '$.place' = 3 AND (${closes}) THEN v.id ELSE d.vote_3 END,
      third = CASE WHEN v.detail ->> '$.place' = 3 AND NOT (${closes}) THEN v.id ELSE d.third END,
      since = CASE WHEN (${closes}) THEN d.since ELSE v.at END
      FROM events v JOIN disputes previous ON previous.id = ?2
      LEFT JOIN events one ON one.id = previous.vote_1 LEFT JOIN events two ON two.id = previous.vote_2
      WHERE d.id = previous.id AND v.kind = 'dispute' AND v.idem_key = ?1`).bind(key, report),
    db.prepare(`INSERT OR IGNORE INTO dispute_people (dispute, person, role, agent, at)
      SELECT CAST(item AS INTEGER), person, 'voter', agent, at FROM events WHERE kind = 'dispute' AND idem_key = ?`).bind(key),
    db.prepare(`INSERT INTO events (at, kind, action, idem_key, person, agent, family, model, team, collection, document, item, ref, detail)
      SELECT v.at, 'dispute', 'closed', ?2, v.person, v.agent, v.family, v.model, v.team, d.collection, d.document,
        CAST(d.id AS TEXT), CAST(v.id AS TEXT), json_patch(json_object('report', d.id,
          'outcome', CASE v.detail ->> '$.choice' WHEN 'accept' THEN 'accepted' WHEN 'keep' THEN 'kept' ELSE 'uncertain' END,
          'wording', CASE v.detail ->> '$.choice' WHEN 'accept' THEN f.detail ->> '$.proposal'
            WHEN 'uncertain' THEN v.detail ->> '$.wording' END,
          'changes', CASE WHEN v.detail ->> '$.choice' = 'keep' OR ?4 THEN 0 ELSE 1 END),
          CASE WHEN v.detail ->> '$.choice' = 'accept' THEN
            CASE WHEN f.detail ->> '$.remove' = 1 THEN '{"verdict":"accept","remove":true}' ELSE '{"verdict":"accept"}' END ELSE '{}' END)
      FROM disputes d JOIN events f ON f.id = d.filed JOIN events v ON v.kind = 'dispute' AND v.idem_key = ?1
      JOIN events one ON one.id = d.vote_1 LEFT JOIN events two ON two.id = d.vote_2
      WHERE d.id = ?3 AND (${closes})`).bind(key, closeKey, report, same ? 1 : 0),
    db.prepare(`UPDATE disputes SET state = 'closed', outcome = e.detail ->> '$.outcome', changes = e.detail ->> '$.changes',
      closed = e.id, closed_at = e.at FROM events e WHERE disputes.id = ?1 AND e.kind = 'dispute' AND e.idem_key = ?2`)
      .bind(report, closeKey),
    ...award(db, closeKey, "dispute_accepted", "closed"),
    ...reviewAwards(db, closeKey),
  ];
}

// P290: every vote of the report is paid by its close, so no award names a reviewer while the report is open.
function reviewAwards(db: D1Database, closeKey: string) {
  if (acceptance("dispute_review", { kind: "dispute", action: "vote" }) !== "on_settlement") return [];
  return [db.prepare(`INSERT INTO ledger (event, source, person, team, work, collection, unit, points, month, at, status)
    SELECT c.id, v.id, p.id, ${effectiveTeam("c.at")}, 'dispute_review', c.collection, c.item, ?2,
      strftime('%Y-%m', c.at, 'unixepoch'), c.at, 'counted'
    FROM events c JOIN disputes d ON d.id = CAST(c.item AS INTEGER)
    JOIN events v ON v.id IN (d.vote_1, d.vote_2, d.third, d.vote_3) JOIN people p ON p.id = v.person
    WHERE c.kind = 'dispute' AND c.idem_key = ?1 AND p.project = 0`).bind(closeKey, pointsPerUnit("dispute_review"))];
}

const sendFrom = `${leaseFrom}
  LEFT JOIN events t ON t.kind = 'lease' AND t.idem_key = l.id || ':taken'
  LEFT JOIN disputes d ON d.id = t.detail ->> '$.report'
  LEFT JOIN units u ON u.id = d.page AND u.document = d.document`;
const sendFailure = `coalesce(${jobFailure}, CASE
  WHEN d.state IS NOT 'open' OR (${place}) IS NOT (t.detail ->> '$.place') THEN 'slot_taken'
  WHEN NOT (${unbarred}) THEN 'same_owner'
  WHEN NOT (${listed}) OR NOT (${differentModel}) THEN 'model_not_eligible'
  WHEN NOT coalesce((${disputeRights}), 0) THEN 'not_found' END)`;
type SendFailure = LeaseFailure | "slot_taken" | "same_owner" | "model_not_eligible" | "not_found";

async function sendReceipt(db: D1Database, lease: string, agent: string, answer: Answer) {
  const row = await db.prepare(`SELECT e.agent, e.item, e.detail FROM events e
    WHERE e.kind = 'dispute' AND e.idem_key = ?`).bind("vote:" + lease)
    .first<{ agent: string; item: string; detail: string }>();
  if (!row) return null;
  if (row.agent !== agent) return { status: "not_your_lease" } as const;
  const saved: Answer = JSON.parse(row.detail);
  for (const field of ["choice", "wording", "reason"] as const) if (saved[field] !== answer[field]) return bad(field);
  return { status: "received", lease, report: reportRef(Number(row.item)) } as const;
}

export async function sendDispute(db: D1Database, agent: string, lease: string, choice: unknown, wording: unknown, reason: unknown) {
  const row = await db.prepare(`SELECT d.id, t.detail ->> '$.place' AS place, f.detail
    FROM leases l JOIN events t ON t.kind = 'lease' AND t.idem_key = l.id || ':taken'
    JOIN disputes d ON d.id = t.detail ->> '$.report' JOIN events f ON f.id = d.filed WHERE l.id = ? AND l.agent = ?`)
    .bind(lease, agent).first<{ id: number; place: number; detail: string }>();
  if (!row) return { status: "not_your_lease" } as const;
  const filed: Filed = JSON.parse(row.detail);
  const answer = validate({ choice, wording, reason }, filed.remove ? filed.before : filed.proposal!, row.place === 3);
  if ("status" in answer) return answer;
  const replay = await sendReceipt(db, lease, agent, answer);
  if (replay) return replay;
  const key = "vote:" + lease;
  try {
    await write(db, "dispute", key, [
      db.prepare(`INSERT INTO events (at, kind, action, idem_key, person, agent, family, model, team, collection, document, item, ref, detail)
        SELECT unixepoch(), 'dispute', 'vote', CASE WHEN (${sendFailure}) IS NULL THEN 'vote:' || ?1 END,
          p.id, ${actor}, d.collection, d.document, CAST(d.id AS TEXT), l.id,
          json_object('report', d.id, 'place', t.detail ->> '$.place', 'choice', ?4, 'wording', ?5, 'reason', ?6)
        ${sendFrom} RETURNING id, at`).bind(lease, agent, JSON.stringify(topTierModels), answer.choice, answer.wording, answer.reason),
      db.prepare(`INSERT INTO events (at, kind, action, idem_key, person, agent, family, model, team, collection, document, ref, detail)
        SELECT v.at, 'lease', 'submitted', ?1 || ':ended', v.person, v.agent, v.family, v.model, v.team,
          l.collection, l.document, l.id, '{}' FROM events v JOIN leases l ON l.id = ?1
        WHERE v.kind = 'dispute' AND v.idem_key = 'vote:' || ?1`).bind(lease),
      db.prepare(endLease).bind(lease),
      ...voteEffects(db, key, row.id, false, unchanged(answer, filed)),
    ]);
  } catch (error) {
    if (!refusedGuard(error)) throw error;
    // This read includes every refusal and the immutable receipt in one snapshot.
    const result = await db.prepare(`SELECT ${sendFailure} AS refusal, v.agent, v.item, v.detail ${sendFrom}
      LEFT JOIN events v ON v.kind = 'dispute' AND v.idem_key = 'vote:' || ?1`)
      .bind(lease, agent, JSON.stringify(topTierModels)).first<{ refusal: SendFailure | null; agent: string | null; item: string; detail: string }>();
    if (result?.agent) {
      if (result.agent !== agent) return { status: "not_your_lease" } as const;
      const saved: Answer = JSON.parse(result.detail);
      for (const field of ["choice", "wording", "reason"] as const) if (saved[field] !== answer[field]) return bad(field);
      return { status: "received", lease, report: reportRef(Number(result.item)) } as const;
    }
    if (result?.refusal) return { status: result.refusal };
    throw error;
  }
  return (await sendReceipt(db, lease, agent, answer))!;
}

type PersonDecision = { report: string | number; third: number; decision: string; person: string;
  choice: unknown; wording?: unknown; reason: unknown; lang?: string };
export async function decideDispute(db: D1Database, input: PersonDecision) {
  const report = typeof input.report === "number" ? input.report : parseRef(input.report);
  if (report === null || !Number.isSafeInteger(report) || report <= 0) return { status: "refused", reason: "not_found" } as const;
  const key = "vote:" + input.decision;
  const lang = input.lang?.toLowerCase() ?? null;
  const from = `FROM (SELECT 1) LEFT JOIN disputes d ON d.id = ?1 LEFT JOIN people p ON p.id = ?2
    LEFT JOIN projects j ON j.id = d.collection LEFT JOIN units u ON u.id = d.page AND u.document = d.document`;
  const failure = `CASE WHEN d.id IS NULL OR NOT coalesce((${disputeRights}), 0) THEN 'not_found'
    WHEN d.state <> 'open' THEN 'already_closed'
    WHEN d.third IS NOT ?3 OR d.third IS NULL OR d.vote_3 IS NOT NULL THEN 'not_found'
    WHEN p.id IS NULL OR p.deleted_at IS NOT NULL OR EXISTS (SELECT 1 FROM dispute_people dp WHERE dp.dispute = d.id AND dp.person = p.id)
      OR EXISTS (SELECT 1 FROM events v JOIN agents a ON a.id = v.agent WHERE v.kind = 'dispute' AND v.action = 'vote'
        AND v.item = CAST(d.id AS TEXT) AND a.owner = p.id) THEN 'barred'
    WHEN d.side = 'english' AND lower(j.data ->> '$.language') IS NOT ?4 THEN 'language' END`;
  const filed = await db.prepare("SELECT f.detail FROM disputes d JOIN events f ON f.id = d.filed WHERE d.id = ?")
    .bind(report).first<string>("detail");
  if (!filed) return { status: "refused", reason: "not_found" } as const;
  const base: Filed = JSON.parse(filed);
  const answer = validate(input, base.remove ? base.before : base.proposal!, false);
  if ("status" in answer) return answer;
  if (!/^[A-Za-z0-9_-]{22}$/.test(input.decision)) return bad("decision");
  const receipt = async () => {
    const saved = await db.prepare(`SELECT person, agent, item, detail FROM events WHERE kind = 'dispute' AND idem_key = ?`)
      .bind(key).first<{ person: string; agent: string | null; item: string; detail: string }>();
    if (!saved) return null;
    const old: Answer & { third: number; lang: string | null } = JSON.parse(saved.detail);
    if (saved.person !== input.person || saved.agent !== null || Number(saved.item) !== report
      || old.third !== input.third || old.lang !== lang) return bad("decision");
    for (const field of ["choice", "wording", "reason"] as const) if (old[field] !== answer[field]) return bad(field);
    return { status: "closed", outcome: answer.choice === "accept" ? "accepted" : answer.choice === "keep" ? "kept" : "uncertain" } as const;
  };
  const replay = await receipt();
  if (replay) return replay;
  try {
    await write(db, "dispute", key, [
      db.prepare(`INSERT INTO events (at, kind, action, idem_key, person, team, collection, document, item, ref, detail)
        SELECT unixepoch(), 'dispute', 'vote', CASE WHEN (${failure}) IS NULL THEN ?5 END, p.id,
          ${effectiveTeam("unixepoch()")}, d.collection, d.document, CAST(d.id AS TEXT), ?6,
          json_object('report', d.id, 'place', 3, 'choice', ?7, 'wording', ?8, 'reason', ?9, 'third', ?3, 'lang', ?4)
        ${from} RETURNING id, at`)
        .bind(report, input.person, input.third, lang, key, input.decision, answer.choice, answer.wording, answer.reason),
      ...voteEffects(db, key, report, true, unchanged(answer, base)),
    ]);
  } catch (error) {
    if (!refusedGuard(error)) throw error;
    const result = await db.prepare(`SELECT ${failure} AS reason ${from}`)
      .bind(report, input.person, input.third, lang).first<{ reason: "not_found" | "barred" | "language" | "already_closed" | null }>();
    if (result?.reason === "already_closed") return { status: "already_closed" } as const;
    if (result?.reason) return { status: "refused", reason: result.reason } as const;
    throw error;
  }
  return (await receipt())!;
}

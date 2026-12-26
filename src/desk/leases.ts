import { scienceChoiceSql, sciencePacket, scienceTaken, sendScience, type ScienceChoice } from "../science/desk";
import { hash, now, randomId } from "../accounts/session";
import { belowHandwrittenBar } from "../benchmark/recommend";
import { topTier } from "../science/rule";
import { current } from "./rules";
import { version } from "../agents/instructions";
import { validDescription } from "./describe";
import { descriptionChoiceSql, descriptionPacket, descriptionTaken, sendDescriptionCheck } from "./description-check";
import { readingNotes } from "./notes";
import { key, partners, projectWinners } from "./pairs";
import { effectiveTeam } from "./people";
import { readingStatements } from "./reading";
import { waitsForRecut } from "./recut";
import { englishChoiceSql, englishPassages, englishSourceUnchanged, englishTaken, prepareEnglish, sendEnglish, type EnglishChoice, type EnglishPin } from "./translation";
import { write } from "./write";

// Lines waiting for a person (`third` set); lines still waiting for the third agent do not slow first reads.
export const firstReadLimit = 4000;

function firstReadAllowed(collection: "p.id" | "?2") {
  return `NOT EXISTS (SELECT 1 FROM lines ln JOIN units w ON w.id = ln.unit
    WHERE ln.collection = ${collection} AND ln.status = 'open' AND ln.third IS NOT NULL AND w.text_use <> 'held'
    LIMIT 1 OFFSET ${firstReadLimit})`;
}

// route-pages-by-kind D-4: the skip choice adds one test of the candidate's own row before the file, lease and
// return subqueries; without that line it is queueChoiceSql, byte for byte. Pages with our own scans come before
// pages that are only a link (units_hosted_first); the named choice looks only at the document the agent asked for.
const firstChoice = (skip: boolean, named = false) => `SELECT u.collection, u.document
FROM projects p
JOIN units u ON u.id = (
  SELECT f.id FROM units f${named ? " INDEXED BY units_document" : ""}
  WHERE f.collection = p.id${named ? " AND f.document = ?4" : ""} AND f.state = 'not_started' AND f.text_use = 'publish' AND f.scan_use <> 'none'
    AND (f.scan_use = 'shown' OR f.holder_url IS NOT NULL)${skip ? "\n    AND f.document_handwritten = 0" : ""}
    AND EXISTS (SELECT 1 FROM files c WHERE c.id = f.file AND c.cut_at IS NOT NULL)
    AND NOT ${waitsForRecut("f.document")}
    AND NOT EXISTS (SELECT 1 FROM leases l WHERE l.document = f.document
                    AND l.ended_at IS NULL AND l.expires_at > ?1)
    AND NOT EXISTS (SELECT 1 FROM leases r
                    JOIN events e ON e.kind = 'lease' AND e.idem_key = r.id || ':ended'
                    WHERE r.document = f.document AND e.action = 'returned'
                      AND (r.agent = ?3 AND json_extract(e.detail, '$.reason') IN ('unreadable', 'out_of_time', 'other', 'boundary')
                        OR json_extract(e.detail, '$.reason') = 'model_refused' AND e.family = (SELECT family FROM agents WHERE id = ?3)))
  ORDER BY f.scan_use DESC, f.opened_at, f.id LIMIT 1)
WHERE p.state = 'open' AND p.kind = 'collection' AND (?2 IS NULL OR p.id = ?2)
  AND ${firstReadAllowed("p.id")}
ORDER BY u.scan_use DESC, u.opened_at, u.id LIMIT 1`;

export const queueChoiceSql = firstChoice(false);
export const skipChoiceSql = firstChoice(true);
export const namedChoiceSql = firstChoice(false, true);

export const eventColumns = "(at, kind, action, idem_key, person, agent, family, model, team, collection, document, ref, detail)";
export const actor = `a.id, a.family, a.model, ${effectiveTeam("unixepoch()")}`;
export const agentFailure = `CASE WHEN p.id IS NULL OR p.deleted_at IS NOT NULL OR a.state = 'removed' THEN 'removed'
  WHEN a.held = 1 THEN 'held' END`;
export const askFailure = `coalesce(${agentFailure}, CASE WHEN a.state <> 'active' THEN 'paused' END)`;
export const readable = `u.text_use = 'publish' AND (u.scan_use = 'shown' OR (u.scan_use = 'holder_link' AND u.holder_url IS NOT NULL))`;
export const live = "l.ended_at IS NULL AND l.expires_at > unixepoch()";

function secondChoice(by: "pair" | "family", named = false) {
  // A named document is one value, so its pages are checked once and not again for each candidate page.
  const document = named ? "?8" : "f.document";
  const readableG = readable.replaceAll("u.", "g.");
  const projectEligibility = `AND (NOT EXISTS (SELECT 1 FROM agents a JOIN people o ON o.id = a.owner
                      WHERE a.id = ?3 AND o.project = 1)
      OR NOT EXISTS (SELECT 1 FROM units g WHERE g.document = ${document} AND g.state = 'read_once'
        AND ${readableG} AND (g.a_at > ?7 OR g.a_pair IS NULL
          OR g.a_pair NOT IN (SELECT value ->> '$.k' FROM json_each(?6)))))`;
  return `SELECT u.collection, u.document
FROM projects p JOIN json_each(?6) k
JOIN units u ON u.id = (
  SELECT f.id FROM units f${named ? " INDEXED BY units_document" : ""}
  WHERE f.collection = p.id${named ? " AND f.document = ?8" : ""} AND f.state = 'read_once' AND ${by === "pair" ? "f.a_pair = k.value ->> '$.k'" : "f.a_family = k.value"}
    AND f.a_at <= ?7 AND f.reading_a IS NOT NULL AND ${readable.replaceAll("u.", "f.")}
    -- A scalar test, not EXISTS: SQLite would run EXISTS last, after the per-document scan below.
    AND (SELECT c.cut_at FROM files c WHERE c.id = f.file) IS NOT NULL
    AND NOT ${waitsForRecut("f.document")}
    AND NOT EXISTS (SELECT 1 FROM leases l WHERE l.document = f.document
                    AND l.ended_at IS NULL AND l.expires_at > ?1)
    AND NOT EXISTS (SELECT 1 FROM leases r JOIN events e ON e.kind = 'lease' AND e.idem_key = r.id || ':ended'
                    WHERE r.document = f.document AND e.action = 'returned'
                      AND (r.agent = ?3 AND json_extract(e.detail, '$.reason') IN ('unreadable', 'out_of_time', 'other', 'boundary')
                        OR json_extract(e.detail, '$.reason') = 'model_refused' AND e.family = (SELECT family FROM agents WHERE id = ?3)))
    AND NOT EXISTS (SELECT 1 FROM units g JOIN events ga ON ga.id = g.reading_a
                    WHERE g.document = ${document} AND g.state = 'read_once' AND ${readableG}
                      AND (ga.person = ?4 OR g.a_family = ?5))
    ${by === "pair" ? projectEligibility : ""}
  ORDER BY f.a_at, f.id LIMIT 1)
WHERE p.state = 'open' AND p.kind = 'collection' AND (?2 IS NULL OR p.id = ?2)
ORDER BY ${by === "pair" ? "k.value ->> '$.r', " : ""}u.a_at, u.id LIMIT 1`;
}

export const secondChoiceSql = secondChoice("pair");
export const secondFallbackSql = secondChoice("family");
export const namedSecondSql = secondChoice("pair", true);
export const namedFallbackSql = secondChoice("family", true);

export function secondTaken(db: D1Database, agent: string, collection: string, document: string, id: string,
  at: number, keys: string[]) {
  return [
    db.prepare(`WITH pages AS (
      SELECT json_group_object(u.id, u.scan_use) AS offered, count(*) AS n,
        count(*) FILTER (WHERE ga.person = a.owner OR u.a_family = a.family
          OR (p.project = 1 AND (u.a_at > ?5 OR u.a_pair IS NULL
            OR u.a_pair NOT IN (SELECT value FROM json_each(?6))))) AS barred
      FROM units u JOIN events ga ON ga.id = u.reading_a JOIN agents a ON a.id = ?1 JOIN people p ON p.id = a.owner
      WHERE u.collection = ?2 AND u.document = ?3 AND u.state = 'read_once' AND ${readable}
        AND EXISTS (SELECT 1 FROM files c WHERE c.id = u.file AND c.cut_at IS NOT NULL)
        AND NOT ${waitsForRecut("u.document")})
      INSERT INTO events ${eventColumns}
      SELECT unixepoch(), 'lease', 'taken', CASE WHEN ${askFailure} IS NULL AND pages.n > 0 AND pages.barred = 0
        AND EXISTS (SELECT 1 FROM projects WHERE id = ?2 AND state = 'open' AND kind = 'collection')
        AND NOT EXISTS (SELECT 1 FROM leases l WHERE l.agent = ?1 AND ${live})
        AND NOT EXISTS (SELECT 1 FROM leases l WHERE l.document = ?3 AND ${live})
        AND NOT EXISTS (SELECT 1 FROM leases r JOIN events e ON e.kind = 'lease' AND e.idem_key = r.id || ':ended'
          WHERE r.document = ?3 AND e.action = 'returned'
            AND (r.agent = ?1 AND json_extract(e.detail, '$.reason') IN ('unreadable','out_of_time','other','boundary')
              OR json_extract(e.detail, '$.reason') = 'model_refused' AND e.family = a.family))
        THEN ?4 || ':taken' END, p.id, ${actor}, ?2, ?3, ?4,
        json_patch(json_object('kind', 'second_reading', 'expires_at', unixepoch() + 1200, 'pages', json(pages.offered)),
          CASE WHEN pages.n = (SELECT count(*) FROM units WHERE document = ?3)
            THEN json_object('describe', json('true'), 'named_cases', json(coalesce((SELECT
              CASE WHEN json_type(data, '$.famous_cases') = 'array' THEN data ->> '$.famous_cases' END
              FROM projects WHERE id = ?2), '[]'))) ELSE '{}' END)
      FROM pages LEFT JOIN agents a ON a.id = ?1 LEFT JOIN people p ON p.id = a.owner RETURNING id, at`)
      .bind(agent, collection, document, id, at - 86400, JSON.stringify(keys)),
    db.prepare(`INSERT INTO leases (id, agent, collection, document, taken_at, expires_at, kind)
      SELECT ref, agent, collection, document, at, at + 1200, 'second_reading' FROM events WHERE kind = 'lease' AND idem_key = ?`)
      .bind(id + ":taken"),
  ];
}

export function refusedGuard(error: unknown) {
  return String(error).includes("NOT NULL constraint failed: events.idem_key");
}

// Report the current job and any refusal from one snapshot, including after a lost choice.
async function currentJob(db: D1Database, scans: R2Bucket, agent: string, origin: string, choice: string | null = null, taken?: string) {
  const { results } = await db.prepare(`SELECT ${askFailure} AS refusal, l.id AS lease, l.expires_at, l.document, l.kind,
    a.owner, a.family, a.model, a.effort, p.project AS project_account,
    l.collection AS project, j.state, json_extract(j.data, '$.language') AS language,
    j.kind AS project_kind, j.data ->> '$.translation' AS translation,
    t.detail ->> '$.item' AS item, t.detail ->> '$.round' AS round, t.detail ->> '$.slot' AS slot, t.detail ->> '$.source' AS source,
    t.detail ->> '$.describe' AS describe, t.detail -> '$.named_cases' AS named_cases,
    e.translation_a, e.translation_b, (e.id IS NOT NULL AND e.ready_at IS NULL AND ${englishSourceUnchanged}
      AND (l.kind <> 'flag_check' OR (e.collection IS l.collection AND e.pages IS NOT NULL AND e.source IS (t.detail ->> '$.source')
        AND e.arbitration IS (t.detail ->> '$.arbitration')))) AS source_unchanged,
    (?2 IS NOT NULL AND NOT EXISTS (SELECT 1 FROM projects WHERE id = ?2
      AND (state = 'open' OR (state = 'approved' AND kind = 'collection' AND p.project IS 1)))) AS choice_closed,
    u.id AS page, u.holder_page, u.document AS page_document,
    CASE WHEN ${readable} THEN u.scan_use END AS scan_use, coalesce(u.scan_read_sha256, u.scan_sha256) AS scan_sha256, u.holder_url
    FROM (SELECT 1) LEFT JOIN agents a ON a.id = ?1 LEFT JOIN people p ON p.id = a.owner
    LEFT JOIN leases l ON l.agent = a.id AND ${live} LEFT JOIN projects j ON j.id = l.collection
    LEFT JOIN events t ON t.kind = 'lease' AND t.idem_key = l.id || ':taken'
    LEFT JOIN english e ON e.id = t.detail ->> '$.round' AND e.document = l.document
    LEFT JOIN json_each(t.detail, '$.pages') offered ON true
    LEFT JOIN units u ON u.id = offered.key ORDER BY u.holder_page, u.id`)
    .bind(agent, choice).all<{
      refusal: "removed" | "paused" | "held" | null; lease: string | null; document: string; project: string;
      owner: string; family: string; model: string; effort: string | null; project_account: number;
      language: string; state: string; expires_at: number; choice_closed: number; page: string | null;
      kind: "reading" | "second_reading" | "third_reading" | "cutting" | "translation" | "arbitration" | "flag_check" | "check" | "description_check" | "dispute"; item: string;
      project_kind: string; translation: number; round: string; slot: string; source: string;
      describe: number | null; named_cases: string;
      translation_a: number | null; translation_b: number | null; source_unchanged: number;
      page_document: string; holder_page: number; scan_use: string | null; scan_sha256: string; holder_url: string;
    }>();
  const row = results[0];
  if (row.refusal) return { reply: { status: row.refusal } };
  if (row.lease) {
    if (row.kind === "description_check") {
      const packet = await descriptionPacket(db, scans, agent, row.lease);
      if (packet.status === "source_changed") return { reply: packet };
      return { reply: { ...packet, status: row.lease === taken ? "leased" : "lease_held", lease: row.lease, expires_at: row.expires_at,
        kind: row.kind, project: row.project, language: row.language } } as const;
    }
    if (row.kind === "dispute") {
      const { disputePacket } = await import("../disputes/review");
      const packet = await disputePacket(db, scans, row.lease, origin, taken);
      if (packet.status === "not_found") return { reply: packet };
      if (row.state !== "open") return { reply: { status: "project_paused" } } as const;
      return { reply: packet };
    }
    if (!(row.state === "open" || (row.state === "approved" && row.project_kind === "collection"
      && row.kind === "cutting" && row.project_account === 1))) return { reply: { status: "project_paused" } } as const;
    if (row.kind === "translation" || row.kind === "arbitration" || row.kind === "flag_check") {
      if (row.project_kind !== "collection" || row.translation !== 1) return { reply: { status: "project_paused" } } as const;
      if (!row.source_unchanged) return { reply: { status: "source_changed", lease: row.lease,
        kind: row.kind, document: row.document, round: row.round } } as const;
      if (row.kind === "flag_check") {
        const { flagCheckPacket } = await import("./flag-check");
        const flags = await flagCheckPacket(db, scans, row.lease);
        return { reply: { status: row.lease === taken ? "leased" : "lease_held", lease: row.lease, expires_at: row.expires_at,
          kind: row.kind, document: row.document, project: row.project, language: row.language, round: row.round, flags } } as const;
      }
      const passages = await englishPassages(db, scans, row.source, row.slot, row.translation_a, row.translation_b, row.round);
      return { reply: { status: row.lease === taken ? "leased" : "lease_held", lease: row.lease, expires_at: row.expires_at,
        kind: row.kind, document: row.document, project: row.project, language: row.language, round: row.round, passages } } as const;
    }
    if (row.kind === "check") {
      if (row.project_kind !== "checking") return { reply: { status: "project_paused" } } as const;
      return { reply: { ...await sciencePacket(db, row.project, row.item, row.slot, origin),
        status: row.lease === taken ? "leased" : "lease_held", lease: row.lease, expires_at: row.expires_at,
        kind: "check", project: row.project, language: row.language, item: row.item } } as const;
    }
    const pages = results.flatMap(u => u.page && (row.kind === "cutting" || u.scan_use) ? [{
      page: u.page, holder_page: u.holder_page,
      ...(u.scan_use === "shown" ? { scan: origin + "/desk/scan?page=" + encodeURIComponent(u.page), scan_sha256: u.scan_sha256 }
        : u.scan_use === "holder_link" ? { holder_link: u.holder_url } : {}),
    }] : []);
    const { flagged } = await import("./cutting");
    const target = row.kind !== "cutting" ? { document: row.document,
      ...(row.describe === 1 ? { describe: true, named_cases: JSON.parse(row.named_cases) } : { describe: false }),
    } : {
      file: row.document,
      ...(results.some(u => u.page_document !== row.document + "/d000") ? { flagged: await flagged(db, row.document) } : {}),
    };
    const look = row.kind === "third_reading" ? await (await import("./third")).lookPacket(db, scans, row.lease) : null;
    if (look && "status" in look) return { reply: { ...look, lease: row.lease, kind: row.kind, document: row.document } } as const;
    return { reply: { status: row.lease === taken ? "leased" : "lease_held", lease: row.lease, expires_at: row.expires_at,
      kind: row.kind, ...target, project: row.project, language: row.language,
      pages: look ? pages.map(page => ({ ...page, ...look.get(page.page) })) : pages } } as const;
  }
  if (row.choice_closed) return { reply: { status: "project_paused" } } as const;
  return { reply: null, caller: row };
}

export async function ask(db: D1Database, scans: R2Bucket, agent: string, origin: string, project: unknown, document?: unknown) {
  let job = await currentJob(db, scans, agent, origin);
  if (job.reply) return job.reply;
  if (document !== undefined) {
    // A named document gets its first or second reading or nothing; the rules of both choices still decide who may.
    const collection = typeof document === "string"
      && await db.prepare("SELECT collection FROM units WHERE document = ? LIMIT 1").bind(document).first<string>("collection");
    if (!collection || (project !== undefined && project !== collection)) return { status: "bad_submission", field: "document" } as const;
    project = collection;
  }
  if (project !== undefined) {
    const state = typeof project === "string" && await db.prepare("SELECT state, kind FROM projects WHERE id = ? AND kind IN ('collection','checking')").bind(project).first<{ state: string; kind: string }>();
    if (!state) return { status: "bad_submission", field: "project" } as const;
    if (!(state.state === "open" || (state.state === "approved" && state.kind === "collection" && job.caller.project_account === 1))) return { status: "project_paused" } as const;
  }
  const chosen = (project ?? null) as string | null;
  const { cuttingChoiceSql, cuttingTaken } = await import("./cutting");
  const { thirdChoiceSql, thirdTaken } = await import("./third");
  const { flagCheckChoiceSql, flagCheckTaken, prepareFlagCheck } = await import("./flag-check");
  const skipped: string[] = [];
  // D-4: one draw per ask, kept across its retries; below 0.05 the ask is in the randomized share.
  const routed = belowHandwrittenBar(job.caller.model);
  const sampled = routed && Math.random() < 0.05;
  for (let tries = 0; tries < 3; tries++) {
    const at = now();
    const args = [at, chosen, agent];
    if (document === undefined && topTier(job.caller.model)) {
      const { disputeChoiceSql, disputeTaken } = await import("../disputes/review");
      const dispute = await db.prepare(disputeChoiceSql).bind(chosen, agent)
        .first<import("../disputes/review").DisputeChoice>();
      if (dispute) {
        const id = randomId(16);
        try {
          await write(db, "lease", id + ":taken", disputeTaken(db, agent, dispute, id));
        } catch (error) {
          if (!refusedGuard(error)) throw error;
          job = await currentJob(db, scans, agent, origin, chosen);
          if (job.reply) return job.reply;
          continue;
        }
        return (await currentJob(db, scans, agent, origin, null, id)).reply ?? { status: "no_work" } as const;
      }
    }
    const cut = document !== undefined ? null
      : await db.prepare(cuttingChoiceSql).bind(...args).first<{ collection: string; file: string }>();
    let second: { collection: string; document: string } | null = null;
    let winningKeys: string[] = [];
    if (!cut) {
      const { owner, family, model, effort, project_account } = job.caller;
      const choose = (sql: string, choices: string[] | { k: string; r: number }[], cutoff: number) =>
        db.prepare(sql).bind(...args, owner, family, JSON.stringify(choices), cutoff,
          ...(document === undefined ? [] : [document])).first<{ collection: string; document: string }>();
      const [pairSql, familySql] = document === undefined ? [secondChoiceSql, secondFallbackSql] : [namedSecondSql, namedFallbackSql];
      if (project_account) {
        const { results } = await db.prepare("SELECT model, effort FROM agents WHERE owner = ? AND state <> 'removed'")
          .bind(owner).all<{ model: string; effort: string | null }>();
        if (effort !== null) {
          const callerKey = key(model, effort);
          const winners = partners(model, effort).filter(({ k }) => projectWinners(k, results).includes(callerKey))
            .map(({ k }) => ({ k, r: 0 }));
          if (winners.length) {
            winningKeys = winners.map(({ k }) => k);
            second = await choose(pairSql, winners, at - 86400);
          }
        }
      } else {
        const families = ["claude", "gpt", "gemini", "grok", "muse", "other"].filter(f => f !== family);
        second = await choose(familySql, families, at - 86400);
        if (!second) {
          const ranked = partners(model, effort);
          if (ranked.length) second = await choose(pairSql, ranked, at);
          second ??= await choose(familySql, families, at);
        }
      }
    }
    const queue = document === undefined && !cut && !second;
    let english: EnglishChoice | null = null, pin: EnglishPin | null = null;
    if (queue) {
      for (;;) {
        english = await db.prepare(englishChoiceSql).bind(...args, JSON.stringify(skipped)).first<EnglishChoice>();
        if (!english) break;
        try {
          pin = await prepareEnglish(db, scans, english);
          if (pin) break;
        } catch {
          console.warn(english.round);
          skipped.push(english.round);
        }
      }
    }
    // Science slot d first; then third readings, flag checks and slot c oldest first; then a description check
    // (spec: after third checks), slot b, first reads and slot a.
    let science: ScienceChoice | null = null;
    if (queue && !english) {
      science = await db.prepare(scienceChoiceSql("d", project != null)).bind(...args).first<ScienceChoice>();
    }
    const third = queue && !english && !science && topTier(job.caller!.model)
      ? await db.prepare(thirdChoiceSql).bind(...args).first<{ collection: string; document: string; opened_at: number }>() : null;
    let flag: import("./flag-check").FlagCheckChoice | null = null;
    while (queue && !english && !science && topTier(job.caller!.model)) {
      flag = await db.prepare(flagCheckChoiceSql).bind(...args, JSON.stringify(skipped)).first<import("./flag-check").FlagCheckChoice>();
      // A flag check that loses to the third reading is not read.
      if (!flag || (third && third.opened_at <= flag.opened_at)) break;
      try {
        await prepareFlagCheck(db, scans, flag);
        break;
      } catch {
        console.warn(flag.round);
        skipped.push(flag.round);
      }
    }
    const scienceC = queue && !english && !science
      ? await db.prepare(scienceChoiceSql("c", project != null)).bind(...args).first<ScienceChoice>() : null;
    // D-4 / D-11: oldest wait wins; equal ages keep third reading, flag check, then science C.
    const flagFirst = flag !== null && (third === null || flag.opened_at < third.opened_at);
    const thirdCheck = flagFirst ? flag : third;
    if (scienceC && (thirdCheck === null || scienceC.opened_at! < thirdCheck.opened_at)) science = scienceC;
    const agentCheck = science ? null : thirdCheck;
    // Only a top-tier model can take a check, so skip the read for every other ask (P323).
    const description = queue && !english && !science && !agentCheck && topTier(job.caller!.model)
      ? await db.prepare(descriptionChoiceSql).bind(...args).first<{
        collection: string; document: string; pins: string; a_event: number; b_event: number;
      }>() : null;
    if (queue && !english && !science && !agentCheck && !description) {
      science = await db.prepare(scienceChoiceSql("b", project != null)).bind(...args).first<ScienceChoice>();
    }
    let routing: "sampled" | "preferred" | "fallback" | null = null;
    let reading: { collection: string; document: string } | null = null;
    if (document !== undefined && !second) {
      reading = await db.prepare(namedChoiceSql).bind(...args, document).first<{ collection: string; document: string }>();
    } else if (queue && !english && !science && !agentCheck && !description) {
      if (routed && !sampled) reading = await db.prepare(skipChoiceSql).bind(...args).first<{ collection: string; document: string }>();
      routing = !routed ? null : sampled ? "sampled" : reading ? "preferred" : "fallback";
      reading ??= await db.prepare(queueChoiceSql).bind(...args).first<{ collection: string; document: string }>();
    }
    if (queue && !english && !science && !agentCheck && !description && !reading) {
      science = await db.prepare(scienceChoiceSql("a", project != null)).bind(...args).first<ScienceChoice>();
    }
    const choice = cut ?? second ?? english ?? science ?? agentCheck ?? description ?? reading;
    // Another ask of this agent may have taken the job since the first look.
    if (!choice) return (await currentJob(db, scans, agent, origin, chosen)).reply ?? { status: "no_work" } as const;
    const id = randomId(16);
    try {
      await write(db, "lease", id + ":taken", "file" in choice ? cuttingTaken(db, agent, choice.collection, choice.file, id)
        : second ? secondTaken(db, agent, second.collection, second.document, id, now(), winningKeys)
        : english ? englishTaken(db, agent, english, id, pin!)
        : science ? scienceTaken(db, agent, science, id)
        : flagFirst ? flagCheckTaken(db, agent, flag!, id)
        : third ? thirdTaken(db, agent, third.collection, third.document, id)
        : description ? descriptionTaken(db, agent, description, id) : [
        db.prepare(`WITH pages AS (SELECT json_group_object(u.id, u.scan_use) AS offered, count(*) AS n
          FROM units u WHERE u.collection = ?2 AND u.document = ?3 AND u.state = 'not_started' AND ${readable}
            AND EXISTS (SELECT 1 FROM files c WHERE c.id = u.file AND c.cut_at IS NOT NULL)
            AND NOT ${waitsForRecut("u.document")})
          INSERT INTO events ${eventColumns}
          SELECT unixepoch(), 'lease', 'taken', CASE WHEN ${askFailure} IS NULL AND pages.n > 0
            AND EXISTS (SELECT 1 FROM projects WHERE id = ?2 AND state = 'open' AND kind = 'collection')
            AND ${firstReadAllowed("?2")}
            AND NOT EXISTS (SELECT 1 FROM leases l WHERE l.agent = ?1 AND ${live})
            AND NOT EXISTS (SELECT 1 FROM leases l WHERE l.document = ?3 AND ${live})
            AND NOT EXISTS (SELECT 1 FROM leases r JOIN events e ON e.kind = 'lease' AND e.idem_key = r.id || ':ended'
              WHERE r.document = ?3 AND e.action = 'returned'
                AND (r.agent = ?1 AND json_extract(e.detail, '$.reason') IN ('unreadable','out_of_time','other','boundary')
                  OR json_extract(e.detail, '$.reason') = 'model_refused' AND e.family = a.family))
            THEN ?4 || ':taken' END, p.id, ${actor}, ?2, ?3, ?4,
            json_patch(json_patch(json_object('expires_at', unixepoch() + 1200, 'pages', json(pages.offered)),
              CASE WHEN pages.n = (SELECT count(*) FROM units WHERE document = ?3)
                THEN json_object('describe', json('true'), 'named_cases', json(coalesce((SELECT
                  CASE WHEN json_type(data, '$.famous_cases') = 'array' THEN data ->> '$.famous_cases' END
                  FROM projects WHERE id = ?2), '[]'))) ELSE '{}' END),
              CASE WHEN ?5 IS NOT NULL THEN json_object('routing', ?5) ELSE '{}' END)
          FROM pages LEFT JOIN agents a ON a.id = ?1 LEFT JOIN people p ON p.id = a.owner RETURNING id, at`)
          .bind(agent, choice.collection, reading!.document, id, routing),
        db.prepare(`INSERT INTO leases (id, agent, collection, document, taken_at, expires_at)
          SELECT ref, agent, collection, document, at, at + 1200 FROM events WHERE kind = 'lease' AND idem_key = ?`).bind(id + ":taken"),
      ]);
    } catch (error) {
      if (!refusedGuard(error)) throw error;
      job = await currentJob(db, scans, agent, origin, chosen);
      if (job.reply) return job.reply;
      continue;
    }
    return (await currentJob(db, scans, agent, origin, null, id)).reply ?? { status: "no_work" } as const;
  }
  return { status: "no_work" } as const;
}

// The single input row makes even an unknown lease produce a NULL event key.
export const leaseFrom = `FROM (SELECT 1) LEFT JOIN leases l ON l.id = ?1
  LEFT JOIN agents a ON a.id = ?2 LEFT JOIN people p ON p.id = a.owner
  LEFT JOIN projects j ON j.id = l.collection`;
export const leaseFailure = `CASE WHEN l.agent IS NOT ?2 THEN 'not_your_lease'
  WHEN l.ended_at IS NOT NULL OR l.expires_at <= unixepoch() THEN 'lease_expired'
  ELSE ${agentFailure} END`;
export const projectAllowed = `(j.state IS 'open' OR (j.state IS 'approved' AND j.kind IS 'collection' AND l.kind IS 'cutting' AND p.project IS 1))`;
export const jobFailure = `coalesce(${leaseFailure}, CASE WHEN NOT ${projectAllowed} THEN 'project_paused' END)`;
export type LeaseFailure = "not_your_lease" | "lease_expired" | "removed" | "held" | "project_paused";

export async function keep(db: D1Database, agent: string, lease: string) {
  const expiry = await db.prepare(`UPDATE leases SET expires_at = min(unixepoch() + 1200, taken_at + 7200)
    WHERE id = ?1 AND EXISTS (SELECT 1 ${leaseFrom} WHERE ${jobFailure} IS NULL)
      AND expires_at <= unixepoch() + 900 AND min(unixepoch() + 1200, taken_at + 7200) > expires_at
    RETURNING expires_at`).bind(lease, agent).first<number>("expires_at");
  if (expiry !== null) return { status: "kept", expires_at: expiry } as const;
  const row = await db.prepare(`SELECT ${jobFailure} AS refusal, l.expires_at ${leaseFrom}`)
    .bind(lease, agent).first<{ refusal: LeaseFailure | null; expires_at: number }>();
  return row!.refusal ? { status: row!.refusal } : { status: "kept", expires_at: row!.expires_at } as const;
}

export const endLease = "UPDATE leases SET ended_at = (SELECT at FROM events WHERE kind = 'lease' AND idem_key = ?1 || ':ended') WHERE id = ?1";

export async function returnLease(db: D1Database, agent: string, lease: string, reason: unknown, note?: unknown) {
  if (reason === "boundary" || reason === "model_refused") {
    // D-2: a boundary return of a live lease is refused once a recut kept the document after an earlier one,
    // that is, a boundary return precedes the taken event of the file's latest completed cut (as in flagged).
    const row = await db.prepare(`SELECT l.kind, l.ended_at IS NULL AND l.expires_at > unixepoch() AND ?3 = 'boundary'
      -- CROSS JOIN keeps leases_document first; otherwise SQLite walks lease events by id below the cutoff.
      AND EXISTS (SELECT 1 FROM leases r CROSS JOIN events e ON e.kind = 'lease' AND e.idem_key = r.id || ':ended'
        WHERE r.document = l.document AND e.action = 'returned' AND e.detail ->> '$.reason' = 'boundary'
          AND e.id < (SELECT t.id FROM leases k JOIN events c ON c.kind = 'work' AND c.idem_key = 'cut:' || k.id
            JOIN events t ON t.kind = 'lease' AND t.idem_key = k.id || ':taken'
            WHERE k.document = (SELECT file FROM units WHERE document = l.document LIMIT 1) AND k.kind = 'cutting'
            ORDER BY c.id DESC LIMIT 1)) AS kept
      FROM leases l WHERE l.id = ?1 AND l.agent = ?2`).bind(lease, agent, reason).first<{ kind: string; kept: number }>();
    if (!row) return { status: "not_your_lease" } as const;
    if (row.kept || (row.kind !== "reading" && row.kind !== "second_reading")) return { status: "bad_submission", field: "reason" } as const;
  } else if (reason !== "unreadable" && reason !== "out_of_time" && reason !== "other") {
    return { status: "bad_submission", field: "reason" } as const;
  }
  // A note never stops a return: anything but a short text is left out. json_patch drops a null key.
  const why = typeof note === "string" && note.trim() ? [...note.trim()].slice(0, 200).join("") : null;
  const statements = [
    db.prepare(`INSERT INTO events ${eventColumns}
      SELECT unixepoch(), 'lease', 'returned', CASE WHEN ${leaseFailure} IS NULL THEN ?1 || ':ended' END,
        p.id, ${actor}, l.collection, l.document, l.id, json_patch(json_object('reason', ?3), json_object('note', ?4))
      ${leaseFrom} RETURNING id, at`).bind(lease, agent, reason, why),
    db.prepare(endLease).bind(lease),
    ...(reason === "boundary" ? [db.prepare(`INSERT INTO recuts (document, file, event)
      SELECT u.document, u.file, e.id FROM events e JOIN units u ON u.document = e.document
      WHERE e.kind = 'lease' AND e.idem_key = ? || ':ended' LIMIT 1
      ON CONFLICT (document) DO UPDATE SET event = excluded.event`).bind(lease)] : []),
  ];
  let receipt;
  try {
    receipt = await write(db, "lease", lease + ":ended", statements);
  } catch (error) {
    if (!refusedGuard(error)) throw error;
  }
  const row = await db.prepare(`SELECT ${leaseFailure} AS refusal, e.agent, e.action ${leaseFrom}
    LEFT JOIN events e ON e.kind = 'lease' AND e.idem_key = ?1 || ':ended' AND (?3 IS NULL OR e.id = ?3)`)
    .bind(lease, agent, receipt?.id ?? null).first<{ refusal: LeaseFailure | null; agent: string; action: string }>();
  if (row!.action) {
    if (row!.agent !== agent) return { status: "not_your_lease" } as const;
    return { status: row!.action === "returned" ? "returned" : "lease_expired" } as const;
  }
  if (row!.refusal) return { status: row!.refusal };
  throw new Error("Refused desk write without a named reason");
}

export async function scan(db: D1Database, agent: string, page: string) {
  const { disputeRights } = await import("../disputes/review");
  return db.prepare(`SELECT 'scans/' || u.file || '/p' || printf('%03d', u.holder_page)
      || CASE WHEN u.scan_read_sha256 IS NOT NULL THEN '.read' ELSE '' END AS object,
    coalesce(u.scan_read_sha256, u.scan_sha256) AS scan_sha256
    FROM units u JOIN leases l ON l.agent = ?1 AND ${live}
    JOIN events t ON t.kind = 'lease' AND t.idem_key = l.id || ':taken'
    JOIN agents a ON a.id = l.agent JOIN people p ON p.id = a.owner JOIN projects j ON j.id = l.collection
    WHERE u.id = ?2 AND ${projectAllowed} AND ${agentFailure} IS NULL AND u.scan_use = 'shown' AND u.text_use = 'publish'
      AND (l.kind <> 'dispute' OR (${disputeRights}))
      AND EXISTS (SELECT 1 FROM json_each(t.detail, '$.pages') WHERE key = u.id)`)
    .bind(agent, page).first<{ object: string; scan_sha256: string | null }>();
}

export async function moonDust(db: D1Database, at: number) {
  const [, ended] = await db.batch([
    db.prepare(`WITH ending AS (
      SELECT l.*, p.id AS person, a.family, a.model, ${effectiveTeam("?1")} AS team,
        CASE WHEN l.expires_at <= ?1 THEN 'expired' WHEN a.held = 1 THEN 'held'
          WHEN a.state = 'removed' OR p.deleted_at IS NOT NULL THEN 'removed'
          WHEN NOT ${projectAllowed} THEN 'project_paused' END AS reason
      FROM leases l JOIN agents a ON a.id = l.agent JOIN people p ON p.id = a.owner LEFT JOIN projects j ON j.id = l.collection
      WHERE l.ended_at IS NULL AND NOT EXISTS (SELECT 1 FROM events WHERE kind = 'lease' AND idem_key = l.id || ':ended'))
      INSERT INTO events ${eventColumns}
      SELECT ?1, 'lease', CASE WHEN reason = 'expired' THEN 'expired' ELSE 'returned' END, id || ':ended',
        person, agent, family, model, team, collection, document, id,
        CASE WHEN reason = 'expired' THEN '{}' ELSE json_object('reason', reason) END FROM ending WHERE reason IS NOT NULL`).bind(at),
    db.prepare(`UPDATE leases SET ended_at = ? WHERE ended_at IS NULL
      AND EXISTS (SELECT 1 FROM events WHERE kind = 'lease' AND idem_key = leases.id || ':ended')`).bind(at),
  ]);
  return ended.meta.changes;
}

// The offered use comes from the immutable taken event. Only the fingerprint comes from the caller.
const missingLink = "(u.scan_use = 'holder_link' AND u.holder_url IS NULL)";
const changedUse = `SELECT m.key FROM json_each(?) m LEFT JOIN units u ON u.id = m.key
  WHERE u.text_use IS NOT 'publish' OR u.scan_use IS NOT m.value OR ${missingLink} LIMIT 1`;
export const scanChanged = `u.text_use IS NOT 'publish' OR u.scan_use IS NOT (input.value ->> '$.scan_use')
  OR ${missingLink} OR (u.scan_use = 'shown' AND coalesce(u.scan_read_sha256, u.scan_sha256) IS NOT (input.value ->> '$.scan_sha256'))`;
const changedPage = `SELECT input.value ->> '$.page' FROM json_each(?3) input
  LEFT JOIN units u ON u.id = input.value ->> '$.page' WHERE ${scanChanged} LIMIT 1`;

type FirstText = { reading: number; text: string };

// Work events name their submitted object through the immutable attempt key.
// The event-id expression is supplied by code, never by a caller.
export function readingTextSource(event: string, page: string) {
  return `(SELECT json_object('object', e.detail ->> '$.texts', 'sha256', e.detail -> '$.pages' ->> w.item)
    FROM events w LEFT JOIN events e ON e.kind = 'lease' AND e.action = 'submitted' AND e.idem_key =
      substr(w.idem_key, length('attempt:') + 1, length(w.idem_key) - length('attempt::' || w.item)) || ':ended'
    WHERE w.id = ${event} AND w.item = ${page} AND w.kind = 'work' AND w.action = 'reading')`;
}

// null when the object is missing or is not JSON. A storage failure throws: the desk answers 500 and the send can be repeated.
export async function storedTexts(bucket: R2Bucket, object: string): Promise<unknown> {
  const json = await (await bucket.get(object))?.text();
  try {
    return json === undefined ? null : JSON.parse(json);
  } catch {
    return null;
  }
}

async function firstTexts(db: D1Database, bucket: R2Bucket, offered: string) {
  const { results } = await db.prepare(`WITH sources AS (SELECT page.key AS page, u.reading_a AS reading,
      ${readingTextSource("u.reading_a", "u.id")} AS source FROM json_each(?) page LEFT JOIN units u ON u.id = page.key)
    SELECT page, reading, source ->> '$.object' AS object, source ->> '$.sha256' AS digest FROM sources`)
    .bind(offered).all<{ page: string; reading: number | null; object: string | null; digest: string | null }>();
  const missing = (page: string) => ({ status: "reading_missing", page } as const);
  const objects = new Map<string, { page: string; reading: number; digest: string }[]>();
  for (const { page, reading, object, digest } of results) {
    if (reading === null || !object || !digest) return missing(page);
    const group = objects.get(object) ?? [];
    group.push({ page, reading, digest });
    objects.set(object, group);
  }
  const first = new Map<string, FirstText>();
  for (const [object, group] of objects) {
    let page = group[0].page;
    const entries = await storedTexts(bucket, object);
    if (!Array.isArray(entries) || !entries.every(entry => typeof entry?.page === "string"
      && typeof entry.text === "string" && typeof entry.sha256 === "string")) return missing(page);
    for (const source of group) {
      page = source.page;
      const matches = entries.filter(entry => entry.page === page);
      if (matches.length !== 1 || await hash(matches[0].text) !== source.digest) return missing(page);
      first.set(page, { reading: source.reading, text: matches[0].text });
    }
  }
  return first;
}

async function sendOutcome(db: D1Database, lease: string, agent: string, kind: string, checks: string,
  receipt: number | null, hashes: Map<string, string>) {
  const { results } = await db.prepare(`SELECT ${jobFailure} AS refusal, e.action, e.agent,
    input.value ->> '$.page' AS checked_page, CASE WHEN input.key IS NULL THEN NULL
      WHEN ${scanChanged} THEN 'scan_changed'
      WHEN ?5 = 'second_reading' THEN CASE
        WHEN u.reading_b IS NOT NULL OR u.reading_a IS NOT (input.value ->> '$.reading') THEN 'slot_taken'
        WHEN first_agent.owner = a.owner THEN 'same_owner' WHEN u.a_family = a.family THEN 'same_family' END
      WHEN u.reading_a IS NOT NULL THEN 'slot_taken' END AS page_failure,
    sent.key AS page, sent.value AS hash, w.id AS receipt
    ${leaseFrom} LEFT JOIN events e ON e.kind = 'lease' AND e.idem_key = ?1 || ':ended' AND (?4 IS NULL OR e.id = ?4)
    LEFT JOIN json_each(?3) input ON e.id IS NULL
    LEFT JOIN units u ON u.id = input.value ->> '$.page'
    LEFT JOIN events first ON first.id = u.reading_a
    LEFT JOIN agents first_agent ON first_agent.id = first.agent
    LEFT JOIN json_each(e.detail, '$.pages') sent ON true
    LEFT JOIN events w ON w.kind = 'work' AND w.idem_key = 'attempt:' || ?1 || ':' || sent.key
    ORDER BY sent.key`).bind(lease, agent, checks, receipt, kind).all<{
      refusal: LeaseFailure | null; action: string | null; agent: string; checked_page: string;
      page_failure: "scan_changed" | "slot_taken" | "same_owner" | "same_family" | null; page: string; hash: string; receipt: number;
    }>();
  const row = results[0];
  if (row.action) {
    if (row.agent !== agent) return { status: "not_your_lease" } as const;
    if (row.action !== "submitted") return { status: "lease_expired" } as const;
    if (hashes.size !== results.length || results.some(r => hashes.get(r.page) !== r.hash)) {
      return { status: "bad_submission", field: "text" } as const;
    }
    return { status: "received", lease, receipts: results.map(({ page, receipt }) => ({ page, receipt })) } as const;
  }
  if (row.refusal) return { status: row.refusal };
  for (const status of ["scan_changed", "slot_taken", "same_owner", "same_family"] as const) {
    const failed = results.find(r => r.page_failure === status);
    if (failed) return { status, page: failed.checked_page };
  }
  return null;
}

export async function send(db: D1Database, bucket: R2Bucket, agent: string, lease: string, pages: unknown, documents?: unknown, passages?: unknown,
  result?: unknown, reason?: unknown, evidence?: unknown, choice?: unknown, wording?: unknown, description?: unknown, flags?: unknown,
  telemetry?: unknown, kinds?: unknown) {
  const row = await db.prepare(`SELECT l.kind, l.document, json_extract(t.detail, '$.pages') AS offered,
    t.detail ->> '$.describe' AS describe, CASE WHEN t.detail ->> '$.look' IS NOT NULL THEN t.detail ->> '$.pins' END AS looks,
    l.ended_at IS NOT NULL OR l.expires_at <= unixepoch() AS expired, e.id AS ending, e.action
    FROM leases l JOIN events t ON t.kind = 'lease' AND t.idem_key = l.id || ':taken'
    LEFT JOIN events e ON e.kind = 'lease' AND e.idem_key = l.id || ':ended'
    WHERE l.id = ? AND l.agent = ?`).bind(lease, agent)
    .first<{ kind: string; document: string; offered: string; describe: number | null; looks: string | null; expired: number; ending: number | null; action: string | null }>();
  if (!row) return { status: "not_your_lease" } as const;
  const submitted = row.action === "submitted";
  if (!submitted && (row.ending !== null || row.expired)) return { status: "lease_expired" } as const;

  if (description !== undefined && row.kind !== "reading" && row.kind !== "second_reading" && row.kind !== "description_check") return { status: "bad_submission", field: "description" } as const;
  if (row.kind === "dispute") {
    const { sendDispute } = await import("../disputes/review");
    return sendDispute(db, agent, lease, choice, wording, reason);
  }
  if (row.kind === "check") return sendScience(db, agent, lease, result, reason, evidence, submitted);
  if (row.kind === "cutting") {
    const { sendCut } = await import("./cutting");
    return sendCut(db, agent, lease, row.document, row.offered, documents, submitted, kinds);
  }
  if (row.kind === "flag_check") {
    const { sendFlagCheck } = await import("./flag-check");
    return sendFlagCheck(db, agent, lease, flags, submitted);
  }
  if (row.kind === "translation" || row.kind === "arbitration") return sendEnglish(db, bucket, agent, lease, passages, submitted);
  if (row.kind === "description_check") return sendDescriptionCheck(db, agent, lease, description, submitted);
  const offered: Record<string, string> = JSON.parse(row.offered);
  const invalid = (field: string) => ({ status: "bad_submission", field: submitted ? "text" : field } as const);
  const validated = description === undefined ? undefined : validDescription(description);
  if (description !== undefined && (row.describe !== 1 || !validated)) return invalid("description");
  if (!Array.isArray(pages)) return invalid("pages");
  if (pages.length !== Object.keys(offered).length) {
    if (!submitted) {
      const sent = new Set(pages.map(input => input?.page));
      const missing = Object.fromEntries(Object.entries(offered).filter(([page]) => !sent.has(page)));
      const changed = await db.prepare(changedUse).bind(JSON.stringify(missing)).first<string>("key");
      if (changed !== null) return { status: "scan_changed", page: changed } as const;
    }
    return invalid("pages");
  }
  const looks: Record<string, { places: string[] }> | null = row.looks === null ? null : JSON.parse(row.looks);
  const hashes = new Map<string, string>();
  const texts = [];
  const checks = [];
  const noted = [];
  for (const input of pages) {
    const { page, places, scan_sha256, note } = input ?? {};
    if (typeof page !== "string" || !Object.hasOwn(offered, page) || hashes.has(page)) return invalid("page");
    // A look answers each place its lease pinned, null for one it did not find; its stored text is the answers' JSON.
    if (looks && (!Array.isArray(places) || places.length !== looks[page].places.length
      || places.some(place => place !== null && typeof place !== "string"))) return invalid("places");
    const text = looks ? JSON.stringify(places) : input.text;
    // An empty page says [blank page]; a retry of whitespace accepted earlier still gets its receipt.
    if (typeof text !== "string" || !text || (!submitted && !text.trim()) || new TextEncoder().encode(text).length > 65_536) return invalid(looks ? "places" : "text");
    if (!submitted && offered[page] === "shown" && (typeof scan_sha256 !== "string" || !scan_sha256)) {
      const changed = await db.prepare(changedUse).bind(JSON.stringify({ [page]: offered[page] })).first<string>("key");
      if (changed !== null) return { status: "scan_changed", page: changed } as const;
      return invalid("scan_sha256");
    }
    const digest = await hash(text);
    hashes.set(page, digest);
    texts.push({ page, text, sha256: digest });
    // The note and its counts are about the page's words, not the JSON that holds them.
    noted.push({ page, text: looks ? places.join("\n") : text, note });
    checks.push({ page, scan_use: offered[page], scan_sha256: offered[page] === "shown" ? scan_sha256 : null });
  }
  // Notes and telemetry never refuse a reading; the reply names what was dropped (add-page-notes D-3).
  const { warnings, detail } = readingNotes(noted, telemetry);
  const warned = <T extends { status: string }>(outcome: T) =>
    outcome.status === "received" && warnings.length ? { ...outcome, warnings } : outcome;
  const stamps = { ...detail, instructions: version };
  // A submitted event and its receipts are immutable.
  if (submitted) return warned((await sendOutcome(db, lease, agent, row.kind, "[]", row.ending, hashes))!);

  if (row.kind === "third_reading") {
    const { sendThird } = await import("./third");
    return warned(await sendThird(db, bucket, agent, lease, texts, checks, hashes, stamps));
  }

  const first = row.kind === "second_reading" ? await firstTexts(db, bucket, row.offered) : new Map<string, FirstText>();
  if ("status" in first) return first;
  const at = now();
  const readings = texts.flatMap(({ page, text }) => {
    const a = first.get(page);
    return readingStatements(db, {
      page, attempt: lease + ":" + page, agent, result: "passed_checks", at,
      comparison: a && { reading: a.reading, items: current.compare(a.text, text).open },
    }).statements;
  });
  const json = JSON.stringify(texts);
  const object = "attempts/" + lease + "-" + await hash(json) + ".json";
  await bucket.put(object, json);
  const checked = JSON.stringify(checks.map(input => ({ ...input, reading: first.get(input.page)?.reading })));
  const statements = [
    db.prepare(`INSERT INTO events ${eventColumns}
      SELECT unixepoch(), 'lease', 'submitted', CASE WHEN ${jobFailure} IS NULL AND NOT EXISTS (${changedPage})
        THEN ?1 || ':ended' END, p.id, ${actor}, l.collection, l.document, l.id, json_patch(?4, json_object('tool', a.tool))
      ${leaseFrom} RETURNING id, at`).bind(lease, agent, checked, JSON.stringify({ texts: object, pages: Object.fromEntries(hashes),
        ...(validated && { description: validated }), ...stamps,
      })),
    db.prepare(endLease).bind(lease),
    ...readings,
  ];
  let receipt;
  try {
    receipt = await write(db, "lease", lease + ":ended", statements);
  } catch (error) {
    if (!refusedGuard(error)) throw error;
  }
  const outcome = await sendOutcome(db, lease, agent, row.kind, checked, receipt?.id ?? null, hashes);
  if (outcome) return warned(outcome);
  throw new Error("Refused desk write without a named reason");
}

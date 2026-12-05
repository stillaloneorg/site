import { hash } from "../accounts/session";
import { acceptance, pointsPerUnit } from "./accept";
import { actor, askFailure, endLease, eventColumns, jobFailure, leaseFrom, live, refusedGuard, type LeaseFailure } from "./leases";
import { effectiveTeam } from "./people";
import { write } from "./write";
import { settledDocument } from "./settle";

export type Block = { id: string; page: string; lines: [number, number]; text: string; sha256: string; marks: number };
type Pin = Omit<Block, "text">;
type Previous = { round: string; passages: { id: string; sha256: string }[] };
export type Translation = { id: string; text: string; question?: string };
type Source = { document: string; pages: { page: string; revision: number; settled_at: number }[]; passages: Block[] };
export type EnglishChoice = {
  round: string; collection: string; document: string; slot: "a" | "b" | "arbiter";
  passages: string | null; pages: string | null; source: string | null; opened_at: number;
  translation_a: number | null; translation_b: number | null;
};
export type EnglishPin = { passages: string; pages: string; source: string };

export function markCount(text: string) {
  let depth = 0, count = 0;
  for (const char of text) {
    if (char === "\n" || char === "\r") depth = 0;
    else if (char === "[") {
      if (depth === 0) count++;
      depth++;
    } else if (char === "]" && depth) depth--;
  }
  return count;
}

export async function blocks(pages: { page: string; text: string }[]): Promise<Block[]> {
  const result: Block[] = [];
  for (const { page, text } of pages) {
    const lines = text.split("\n");
    for (let start = 0; start < lines.length;) {
      if (!lines[start].trim()) { start++; continue; }
      let end = start + 1;
      while (end < lines.length && end - start < 4 && lines[end].trim()) end++;
      const text = lines.slice(start, end).join("\n");
      result.push({ id: page + "/l" + (start + 1), page, lines: [start + 1, end], text,
        sha256: await hash(text), marks: markCount(text) });
      start = end;
    }
  }
  return result;
}

export function dueBlocks(previous: Previous[], current: Block[]) {
  const due: Block[] = [], carried: { block: Block; round: string }[] = [];
  for (const block of current) {
    let match: Previous | undefined;
    for (let n = previous.length - 1; n >= 0; n--) {
      if (previous[n].passages.some(p => p.id === block.id && p.sha256 === block.sha256)) { match = previous[n]; break; }
    }
    if (match) carried.push({ block, round: match.round });
    else due.push(block);
  }
  return { due, carried };
}

export async function readTranslation(db: D1Database, scans: R2Bucket, event: number, round: string,
  action: "translation" | "arbitration"): Promise<Translation[] | null> {
  const row = await db.prepare(`SELECT s.detail ->> '$.texts' AS object, s.detail -> '$.passages' AS passages
    FROM events w JOIN events s ON s.kind = 'lease' AND s.action = 'submitted'
      AND s.idem_key = substr(w.idem_key, length('attempt:') + 1) || ':ended'
    WHERE w.id = ? AND w.kind = 'work' AND w.ref = ? AND w.action = ?
      AND w.idem_key LIKE 'attempt:%'`).bind(event, round, action).first<{ object: string; passages: string }>();
  if (!row?.object) return null;
  try {
    const body = await scans.get(row.object);
    if (!body) return null;
    const text = await body.text(), digest = /-([0-9a-f]{64})\.json$/.exec(row.object)?.[1];
    if (!digest || await hash(text) !== digest) return null;
    const entries: unknown = JSON.parse(text);
    const hashes: unknown = JSON.parse(row.passages);
    if (!hashes || typeof hashes !== "object" || Array.isArray(hashes) || !Array.isArray(entries)
      || entries.length !== Object.keys(hashes).length) return null;
    const seen = new Set<string>();
    for (const entry of entries) {
      if (typeof entry?.id !== "string" || typeof entry.text !== "string"
        || (entry.question !== undefined && typeof entry.question !== "string")
        || seen.has(entry.id) || !Object.hasOwn(hashes, entry.id)
        || (hashes as Record<string, unknown>)[entry.id] !== await hash(JSON.stringify([entry.text, entry.question ?? null]))) return null;
      seen.add(entry.id);
    }
    return entries;
  } catch {
    return null;
  }
}

export async function readSource(scans: R2Bucket, source: string | null): Promise<Source | null> {
  if (!source) return null;
  const digest = /^english\/[0-9a-f]{22}-([0-9a-f]{64})\.json$/.exec(source)?.[1];
  if (!digest) return null;
  try {
    const body = await scans.get(source);
    if (!body) return null;
    const text = await body.text();
    if (await hash(text) !== digest) return null;
    const value = JSON.parse(text);
    if (typeof value?.document !== "string" || !Array.isArray(value.pages) || !Array.isArray(value.passages)
      || !value.passages.every((p: Block) => typeof p?.id === "string" && typeof p.text === "string")) return null;
    return value;
  } catch {
    return null;
  }
}

type SlotEvidence = {
  event: number; object: string; sha256: string; passage_sha256: string;
  agent: string | null; family: string | null; model: string | null; person: string | null;
};
export type DecisionEvidence = {
  event: number; person: string; answer: "a" | "b" | "arbiter" | "text"; text: string | null;
  agent?: string; model?: string;
  check?: { event: number; agent: string; model: string; answer: "cannot_tell"; reason: string };
};
type EnglishBlock = {
  id: string; page: string; lines: [number, number]; source: string; sha256: string;
  english: string; round: string; revision: number;
  evidence: { source: { object: string; sha256: string }; a: SlotEvidence; b: SlotEvidence; arbiter: SlotEvidence;
    decision?: DecisionEvidence };
};

export async function englishDocument(db: D1Database, scans: R2Bucket, document: string): Promise<EnglishBlock[] | null> {
  const pages = await settledDocument(db, scans, document);
  if (!pages) return null;
  const { results: rounds } = await db.prepare(`SELECT id AS round, passages, source, translation_a, translation_b,
    arbitration, ready_at FROM english WHERE document = ? ORDER BY opened_at, id`).bind(document).all<{
      round: string; passages: string | null; source: string | null; translation_a: number | null;
      translation_b: number | null; arbitration: number | null; ready_at: number | null;
    }>();
  if (rounds.some(r => r.ready_at === null)) return null;
  const current = await blocks(pages);
  const { due, carried } = dueBlocks(rounds.map(r => ({ round: r.round, passages: JSON.parse(r.passages ?? "[]") })), current);
  if (due.length) return null;
  const checked = new Map<string, {
    source: Source; object: string; slots: { evidence: Omit<SlotEvidence, "passage_sha256">; hashes: Record<string, string>; texts: Translation[] }[];
    decisions: (DecisionEvidence & { passage: string })[];
  }>();
  const result: EnglishBlock[] = [];
  for (const { block, round } of carried) {
    if (!checked.has(round)) {
      const pinned = rounds.find(r => r.round === round)!;
      if (await db.prepare("SELECT 1 FROM flags WHERE round = ? AND status = 'open' LIMIT 1").bind(round).first()) return null;
      const source = await readSource(scans, pinned.source);
      if (!source || source.document !== document) throw new Error(round);
      const slots = [];
      for (const [index, event] of [pinned.translation_a, pinned.translation_b, pinned.arbitration].entries()) {
        const texts = event === null ? null : await readTranslation(db, scans, event, round, index === 2 ? "arbitration" : "translation");
        const row = await db.prepare(`SELECT w.id AS event, w.agent, w.family, w.model, w.person,
            s.detail ->> '$.texts' AS object, s.detail ->> '$.passages' AS hashes
          FROM events w JOIN events s ON s.kind = 'lease' AND s.action = 'submitted'
            AND s.idem_key = substr(w.idem_key, length('attempt:') + 1) || ':ended'
          WHERE w.id = ? AND w.kind = 'work' AND w.ref = ? AND w.action = ?`)
          .bind(event, round, index === 2 ? "arbitration" : "translation")
          .first<Omit<SlotEvidence, "sha256" | "passage_sha256"> & { hashes: string }>();
        if (!texts || !row || texts.length !== source.passages.length
          || source.passages.some(p => !texts.some(t => t.id === p.id))) throw new Error(round);
        const { hashes, ...evidence } = row;
        slots.push({ evidence: { ...evidence, sha256: evidence.object.slice(-69, -5) },
          hashes: JSON.parse(hashes) as Record<string, string>, texts });
      }
      const { results: rows } = await db.prepare(`SELECT f.passage, d.id AS event, d.person, d.kind,
          d.agent, d.model, d.detail ->> '$.answer' AS answer, d.detail ->> '$.text' AS text,
          c.id AS check_event, c.agent AS check_agent, c.model AS check_model,
          c.detail ->> '$.answer' AS check_answer, c.detail ->> '$.reason' AS check_reason
        FROM flags f LEFT JOIN events d ON d.id = f.decision AND
          ((d.kind = 'decision' AND d.action = 'passage_decided') OR
           (d.kind = 'work' AND d.action = 'flag_check' AND d.id = f.third AND d.item = f.id AND d.ref = f.round
            AND d.detail ->> '$.result' = 'passed_checks' AND d.detail ->> '$.answer' IN ('a', 'b', 'arbiter')))
        LEFT JOIN events c ON c.id = f.third AND c.kind = 'work' AND c.action = 'flag_check'
          AND c.item = f.id AND c.ref = f.round AND c.detail ->> '$.result' = 'passed_checks'
        WHERE f.round = ? AND f.status = 'decided'`).bind(round).all<DecisionEvidence & { passage: string; kind: string;
          check_event: number | null; check_agent: string; check_model: string; check_answer: string; check_reason: string;
        }>();
      const decisions = rows.map(d => {
        if (d.event === null) throw new Error(round);
        const decision: DecisionEvidence & { passage: string } = {
          passage: d.passage, event: d.event, person: d.person, answer: d.answer, text: d.text,
        };
        if (d.kind === "work") {
          if (!d.agent || !d.model) throw new Error(round);
          decision.agent = d.agent; decision.model = d.model;
        } else if (d.check_event !== null) {
          if (!d.check_agent || !d.check_model || d.check_answer !== "cannot_tell"
            || typeof d.check_reason !== "string" || !d.check_reason.trim()) throw new Error(round);
          decision.check = { event: d.check_event, agent: d.check_agent, model: d.check_model,
            answer: "cannot_tell", reason: d.check_reason };
        }
        return decision;
      });
      checked.set(round, { source, object: pinned.source!, slots, decisions });
    }
    const { source, object, slots, decisions } = checked.get(round)!;
    const original = source.passages.find(p => p.id === block.id && p.sha256 === block.sha256);
    const revision = source.pages.find(p => p.page === block.page)?.revision;
    if (!original || revision === undefined || await hash(original.text) !== block.sha256) throw new Error(round);
    const [a, b, arbiter] = slots.map(s => ({ ...s.evidence, passage_sha256: s.hashes[block.id] }));
    const texts = slots.map(s => s.texts.find(p => p.id === block.id)!.text);
    const decision = decisions.find(d => d.passage === block.id);
    let english = texts[2];
    if (decision) {
      if (decision.answer === "text") {
        if (decision.text === null) throw new Error(round);
        english = decision.text;
      } else {
        const slot = { a: 0, b: 1, arbiter: 2 }[decision.answer];
        if (slot === undefined) throw new Error(round);
        english = texts[slot];
      }
    }
    result.push({ id: block.id, page: block.page, lines: block.lines, source: block.text, sha256: block.sha256,
      english, round, revision, evidence: { source: { object, sha256: object.slice(-69, -5) }, a, b, arbiter,
        ...(decision ? { decision: { event: decision.event, person: decision.person, answer: decision.answer, text: decision.text,
          ...(decision.agent ? { agent: decision.agent, model: decision.model } : {}),
          ...(decision.check ? { check: decision.check } : {}) } } : {}) } });
  }
  return result;
}

// The same page checks apply to choice, take and resume. A pin also detects pages removed from the document.
function unchangedPages(pages: string) {
  return `EXISTS (SELECT 1 FROM units g INDEXED BY units_document WHERE g.document = e.document)
    AND NOT EXISTS (SELECT 1 FROM units g INDEXED BY units_document WHERE g.document = e.document
      AND (g.text_use IS NOT 'publish' OR g.settled_at IS NULL
        OR (${pages} IS NOT NULL AND g.settled_at IS NOT (${pages} ->> g.id))
        OR EXISTS (SELECT 1 FROM lines ln WHERE ln.unit = g.id AND ln.status = 'open')))
    AND NOT EXISTS (SELECT 1 FROM json_each(${pages}) pinned
      WHERE NOT EXISTS (SELECT 1 FROM units g WHERE g.id = pinned.key AND g.document = e.document))`;
}
export const englishSourceUnchanged = unchangedPages("e.pages");
const slot = `CASE WHEN e.translation_a IS NOT NULL AND e.translation_b IS NOT NULL THEN 'arbiter'
  WHEN e.translation_a IS NULL THEN 'a' ELSE 'b' END`;
const slotAllowed = `CASE WHEN e.translation_a IS NOT NULL AND e.translation_b IS NOT NULL
    THEN e.translation_a <> e.translation_b AND a.family <> e.a_family AND a.family <> e.b_family
  WHEN e.translation_a IS NULL THEN 1
  ELSE e.translation_b IS NULL AND a.family <> e.a_family AND a.owner <> e.a_owner END`;

function available(at: string, agent: string) {
  return `e.ready_at IS NULL AND e.arbitration IS NULL AND ${englishSourceUnchanged}
    AND NOT EXISTS (SELECT 1 FROM leases l WHERE l.document = e.document AND l.ended_at IS NULL AND l.expires_at > ${at})
    AND NOT EXISTS (SELECT 1 FROM leases r INDEXED BY leases_document
      JOIN events t ON t.kind = 'lease' AND t.idem_key = r.id || ':taken'
      JOIN events ended ON ended.kind = 'lease' AND ended.idem_key = r.id || ':ended'
      WHERE r.document = e.document AND r.agent = ${agent} AND t.detail ->> '$.round' = e.id
        AND ended.action = 'returned' AND ended.detail ->> '$.reason' IN ('unreadable', 'out_of_time', 'other'))
    AND (${slotAllowed})`;
}

export const englishChoiceSql = `SELECT chosen.id AS round, chosen.collection, chosen.document, chosen.opened_at,
  chosen.passages, chosen.pages, chosen.source, chosen.translation_a, chosen.translation_b,
  CASE WHEN chosen.translation_a IS NOT NULL AND chosen.translation_b IS NOT NULL THEN 'arbiter'
    WHEN chosen.translation_a IS NULL THEN 'a' ELSE 'b' END AS slot
FROM projects p JOIN agents a ON a.id = ?3
JOIN english chosen ON chosen.id = (
  SELECT e.id FROM english e INDEXED BY english_jobs WHERE e.collection = p.id AND ${available("?1", "?3")}
    AND e.id NOT IN (SELECT value FROM json_each(?4)) ORDER BY e.opened_at, e.id LIMIT 1)
WHERE p.state = 'open' AND p.kind = 'collection' AND p.data ->> '$.translation' = 1
  AND (?2 IS NULL OR p.id = ?2)
ORDER BY chosen.opened_at, chosen.id LIMIT 1`;

// null means an empty document was made ready; a broken source throws to the ask's skip loop.
export async function prepareEnglish(db: D1Database, scans: R2Bucket, choice: EnglishChoice): Promise<EnglishPin | null> {
  if (choice.passages !== null) {
    await englishPassages(db, scans, choice.source, choice.slot, choice.translation_a, choice.translation_b, choice.round);
    return { source: choice.source!, passages: choice.passages, pages: choice.pages! };
  }
  const pages = await settledDocument(db, scans, choice.document);
  if (!pages) throw new Error(choice.round);
  const { results: times } = await db.prepare("SELECT id, settled_at FROM units WHERE document = ?")
    .bind(choice.document).all<{ id: string; settled_at: number }>();
  const pinned = Object.fromEntries(times.map(p => [p.id, p.settled_at]));
  const pagesJson = JSON.stringify(pinned);
  const current = await blocks(pages);
  if (!current.length) {
    const updated = await db.prepare(`UPDATE english AS e SET passages = '[]', pages = ?1, ready_at = unixepoch()
      WHERE e.id = ?2 AND e.passages IS NULL AND e.ready_at IS NULL AND e.arbitration IS NULL
        AND ${unchangedPages("?1")}
        AND EXISTS (SELECT 1 FROM projects j WHERE j.id = e.collection AND j.state = 'open'
          AND j.kind = 'collection' AND j.data ->> '$.translation' = 1)`)
      .bind(pagesJson, choice.round).run();
    if (updated.meta.changes === 0) throw new Error(choice.round);
    return null;
  }
  const { results: previous } = await db.prepare(`SELECT id AS round, passages FROM english WHERE document = ?1
    AND ready_at IS NOT NULL AND (opened_at < ?2 OR (opened_at = ?2 AND id < ?3)) ORDER BY opened_at, id`)
    .bind(choice.document, choice.opened_at, choice.round).all<{ round: string; passages: string }>();
  const { due } = dueBlocks(previous.map(p => ({ round: p.round, passages: JSON.parse(p.passages) as Pin[] })), current);
  const json = JSON.stringify({ document: choice.document,
    pages: pages.map(({ page, revision }) => ({ page, revision, settled_at: pinned[page] })), passages: due });
  const source = `english/${choice.round}-${await hash(json)}.json`;
  await scans.put(source, json);
  return { source, pages: pagesJson, passages: JSON.stringify(due.map(({ text, ...block }) => block)) };
}

export function englishTaken(db: D1Database, agent: string, choice: EnglishChoice, id: string, pin: EnglishPin) {
  const kind = choice.slot === "arbiter" ? "arbitration" : "translation";
  return [
    db.prepare(`INSERT INTO events ${eventColumns}
      SELECT unixepoch(), 'lease', 'taken', CASE WHEN ${askFailure} IS NULL
        AND e.collection = ?2 AND e.document = ?3 AND ${available("unixepoch()", "?1")}
        AND (${slot}) = ?8
        AND EXISTS (SELECT 1 FROM projects j WHERE j.id = ?2 AND j.state = 'open'
          AND j.kind = 'collection' AND j.data ->> '$.translation' = 1)
        AND NOT EXISTS (SELECT 1 FROM leases l WHERE l.agent = ?1 AND ${live})
        AND (e.passages IS NULL OR e.source = ?6) AND ${unchangedPages("CASE WHEN e.passages IS NULL THEN ?7 ELSE e.pages END")}
        THEN ?4 || ':taken' END, p.id, ${actor}, ?2, ?3, ?4,
        json_object('kind', ?9, 'round', ?5, 'slot', ?8, 'expires_at', unixepoch() + 1200, 'source', ?6)
      FROM (SELECT 1) LEFT JOIN english e ON e.id = ?5
      LEFT JOIN agents a ON a.id = ?1 LEFT JOIN people p ON p.id = a.owner RETURNING id, at`)
      .bind(agent, choice.collection, choice.document, id, choice.round, pin.source, pin.pages, choice.slot, kind),
    db.prepare(`INSERT INTO leases (id, agent, collection, document, taken_at, expires_at, kind)
      SELECT ref, agent, collection, document, at, at + 1200, detail ->> '$.kind'
      FROM events WHERE kind = 'lease' AND idem_key = ?`).bind(id + ":taken"),
    db.prepare("UPDATE english SET passages = ?, pages = ?, source = ? WHERE id = ? AND passages IS NULL")
      .bind(pin.passages, pin.pages, pin.source, choice.round),
  ];
}

export async function englishPassages(db: D1Database, scans: R2Bucket, source: string | null, slot: string,
  translationA: number | null, translationB: number | null, round: string) {
  const original = await readSource(scans, source);
  if (!original) throw new Error(round);
  if (slot !== "arbiter") return original.passages.map(({ id, text }) => ({ id, text }));
  const a = translationA === null ? null : await readTranslation(db, scans, translationA, round, "translation");
  const b = translationB === null ? null : await readTranslation(db, scans, translationB, round, "translation");
  if (!a || !b) throw new Error(round);
  const left = new Map(a.map(p => [p.id, p.text])), right = new Map(b.map(p => [p.id, p.text]));
  if (a.length !== original.passages.length || b.length !== original.passages.length
    || original.passages.some(p => !left.has(p.id) || !right.has(p.id))) throw new Error(round);
  return original.passages.map(({ id, text }) => ({ id, text, a: left.get(id)!, b: right.get(id)! }));
}

function englishSendFrom() {
  return `${leaseFrom}
  LEFT JOIN events t ON t.kind = 'lease' AND t.idem_key = l.id || ':taken'
  LEFT JOIN english e ON e.id = t.detail ->> '$.round' AND e.document = l.document AND e.collection = l.collection`;
}
const sendSlot = "t.detail ->> '$.slot'";
function englishSendFailure() {
  return `coalesce(${jobFailure}, CASE
  WHEN j.kind IS NOT 'collection' OR j.data ->> '$.translation' IS NOT 1 THEN 'project_paused'
  WHEN e.id IS NULL OR e.ready_at IS NOT NULL OR e.pages IS NULL OR e.passages IS NULL
    OR e.source IS NOT (t.detail ->> '$.source') OR NOT (${englishSourceUnchanged}) THEN 'source_changed'
  WHEN NOT (CASE ${sendSlot}
    WHEN 'a' THEN e.translation_a IS NULL AND e.arbitration IS NULL
    WHEN 'b' THEN e.translation_a IS NOT NULL AND e.translation_b IS NULL AND e.arbitration IS NULL
    WHEN 'arbiter' THEN e.translation_a IS NOT NULL AND e.translation_b IS NOT NULL
      AND e.translation_a <> e.translation_b AND e.arbitration IS NULL
    ELSE 0 END) THEN 'slot_taken'
  WHEN ${sendSlot} = 'b' AND (a.owner <> e.a_owner) IS NOT TRUE THEN 'same_owner'
  WHEN (${sendSlot} = 'b' AND (a.family <> e.a_family) IS NOT TRUE)
    OR (${sendSlot} = 'arbiter' AND (a.family <> e.a_family AND a.family <> e.b_family) IS NOT TRUE) THEN 'same_family' END)`;
}
type EnglishSendFailure = LeaseFailure | "source_changed" | "slot_taken" | "same_owner" | "same_family";

async function englishSendOutcome(db: D1Database, lease: string, agent: string, hashes: Map<string, string>) {
  const row = await db.prepare(`SELECT ${englishSendFailure()} AS refusal, s.action, s.agent,
    s.detail ->> '$.passages' AS passages, w.id AS receipt
    ${englishSendFrom()}
    LEFT JOIN events s ON s.kind = 'lease' AND s.idem_key = ?1 || ':ended'
    LEFT JOIN events w ON w.kind = 'work' AND w.idem_key = 'attempt:' || ?1`)
    .bind(lease, agent).first<{
      refusal: EnglishSendFailure | null; action: string | null; agent: string; passages: string; receipt: number;
    }>();
  if (row!.action) {
    if (row!.agent !== agent) return { status: "not_your_lease" } as const;
    if (row!.action !== "submitted") return { status: "lease_expired" } as const;
    const sent: Record<string, string> = JSON.parse(row!.passages);
    if (hashes.size !== Object.keys(sent).length || Object.entries(sent).some(([id, hash]) => hashes.get(id) !== hash)) {
      return { status: "bad_submission", field: "text" } as const;
    }
    return { status: "received", lease, receipt: row!.receipt } as const;
  }
  if (row!.refusal) return { status: row!.refusal };
  return null;
}

export async function sendEnglish(db: D1Database, bucket: R2Bucket, agent: string, lease: string,
  input: unknown, submitted: boolean) {
  const row = await db.prepare(`SELECT e.id AS round, e.passages, ${sendSlot} AS slot ${englishSendFrom()}`)
    .bind(lease, agent).first<{ round: string; passages: string; slot: string }>();
  const invalid = (field: string, passage?: string) => ({ status: "bad_submission",
    field: submitted ? "text" : field, ...(!submitted && passage !== undefined ? { passage } : {}) } as const);
  if (!Array.isArray(input)) return invalid("passages");
  if (!row?.passages) throw new Error(row?.round ?? "Missing English round");
  const pinned: Pin[] = JSON.parse(row.passages);
  const pins = new Map(pinned.map(p => [p.id, p]));
  const entries = new Map<string, Translation>(), hashes = new Map<string, string>();
  for (const entry of input) {
    const id = typeof entry?.id === "string" ? entry.id : undefined;
    if (!entry || typeof entry !== "object" || Array.isArray(entry) || id === undefined || !pins.has(id) || entries.has(id)) {
      return invalid("passages", id);
    }
    const { text } = entry;
    if (typeof text !== "string" || !text.trim() || new TextEncoder().encode(text).length > 65_536
      || markCount(text) !== pins.get(id)!.marks) return invalid("text", id);
    const question = Object.hasOwn(entry, "question");
    if (question && (row.slot !== "arbiter" || typeof entry.question !== "string"
      || !entry.question.trim() || [...entry.question].length > 500)) return invalid("question", id);
    entries.set(id, { id, text, ...(question ? { question: entry.question } : {}) });
    hashes.set(id, await hash(JSON.stringify([text, entry.question ?? null])));
  }
  for (const pin of pinned) if (!entries.has(pin.id)) return invalid("passages", pin.id);
  if (submitted) return (await englishSendOutcome(db, lease, agent, hashes))!;

  const texts = pinned.map(p => entries.get(p.id)!);
  const json = JSON.stringify(texts), object = `attempts/${lease}-${await hash(json)}.json`;
  await bucket.put(object, json);
  const work = row.slot === "arbiter" ? "arbitration" : "translation";
  const slot = row.slot === "a" ? "translation_a" : row.slot === "b" ? "translation_b" : "arbitration";
  const statements = [
    db.prepare(`INSERT INTO events ${eventColumns}
      SELECT unixepoch(), 'lease', 'submitted', CASE WHEN ${englishSendFailure()} IS NULL THEN ?1 || ':ended' END,
        p.id, ${actor}, l.collection, l.document, l.id, ?3
      ${englishSendFrom()} RETURNING id, at`)
      .bind(lease, agent, JSON.stringify({ texts: object, passages: Object.fromEntries(hashes) })),
    db.prepare(endLease).bind(lease),
    db.prepare(`INSERT INTO events
      (at, kind, action, idem_key, person, agent, family, model, team, collection, document, ref, n, detail)
      SELECT at, 'work', ?2, 'attempt:' || ?1, person, agent, family, model, team, collection, document,
        ?3, ?4, '{"result":"passed_checks"}' FROM events
      WHERE kind = 'lease' AND action = 'submitted' AND idem_key = ?1 || ':ended'`)
      .bind(lease, work, row.round, pinned.length),
    db.prepare(`UPDATE english SET ${slot} = (SELECT id FROM events WHERE kind = 'work' AND idem_key = 'attempt:' || ?1)
      ${row.slot === "a" ? ", a_family = (SELECT family FROM agents WHERE id = ?2), a_owner = (SELECT owner FROM agents WHERE id = ?2)"
        : row.slot === "b" ? ", b_family = (SELECT family FROM agents WHERE id = ?2)" : ""}
      WHERE id = ?3 AND EXISTS (SELECT 1 FROM agents WHERE id = ?2)`).bind(lease, agent, row.round),
  ];
  if (acceptance(work, { kind: "work", action: work, result: "passed_checks" }) === "now") {
    statements.push(db.prepare(`INSERT INTO ledger (event, source, person, team, work, collection, unit, points, month, at, status)
      SELECT w.id, w.id, p.id, ${effectiveTeam("w.at")}, w.action, w.collection, page.id, ?2,
        strftime('%Y-%m', w.at, 'unixepoch'), w.at, 'counted'
      FROM events w JOIN people p ON p.id = w.person JOIN english e ON e.id = w.ref
      JOIN (SELECT DISTINCT value ->> '$.page' AS id FROM json_each(?3)) page ON true
      WHERE w.kind = 'work' AND w.idem_key = 'attempt:' || ?1 AND p.project = 0`)
      .bind(lease, pointsPerUnit(work), row.passages));
  }
  if (work === "arbitration") {
    statements.push(
      db.prepare(`INSERT INTO flags (id, round, passage, collection, language, status, opened_at)
        SELECT e.id || ':' || passage.value, e.id, passage.value, e.collection,
          j.data ->> '$.language', 'open', w.at
        FROM english e JOIN projects j ON j.id = e.collection JOIN events w ON w.id = e.arbitration
        JOIN json_each(?2) passage ON true WHERE e.id = ?1`)
        .bind(row.round, JSON.stringify(texts.filter(p => p.question !== undefined).map(p => p.id))),
      db.prepare(`UPDATE english SET ready_at = (SELECT at FROM events WHERE id = english.arbitration)
        WHERE id = ? AND NOT EXISTS (SELECT 1 FROM flags WHERE round = english.id AND status = 'open')`)
        .bind(row.round),
    );
  }
  try {
    await write(db, "lease", lease + ":ended", statements);
  } catch (error) {
    if (!refusedGuard(error)) throw error;
    const outcome = await englishSendOutcome(db, lease, agent, hashes);
    if (outcome) return outcome;
    throw error;
  }
  const outcome = await englishSendOutcome(db, lease, agent, hashes);
  if (outcome) return outcome;
  throw new Error(row.round);
}

// Bind ?1 to the deciding person. Removed agents still identify their owner.
export const flagEligible = `NOT EXISTS (SELECT 1 FROM events w JOIN agents a ON a.id = w.agent
  WHERE w.id IN (e.translation_a, e.translation_b, e.arbitration, f.third) AND a.owner = ?1)`;

type FlagDecision = {
  flag: string; decision: string; person: string; lang: string;
  answer: "a" | "b" | "arbiter" | "text"; text?: string; at?: number;
};
type FlagRefusal = "unknown_flag" | "already_decided" | "changed" | "own_work" | "wrong_language" | "project_paused" | "decision_reused";

export async function decideFlag(db: D1Database, { flag, decision, person, lang, answer, text,
  at = Math.floor(Date.now() / 1000) }: FlagDecision) {
  if (typeof decision !== "string" || !/^[A-Za-z0-9_-]{22}$/.test(decision)) throw new TypeError("bad_answer");
  if (answer === "text") {
    if (typeof text !== "string") throw new TypeError("bad_answer");
    text = text.replace(/\r\n?/g, "\n");
    if (!text.trim() || new TextEncoder().encode(text).length > 65_536 || /(?![\t\n])\p{Cc}/u.test(text)) {
      throw new TypeError("bad_answer");
    }
    const pin = await db.prepare(`SELECT passage.value ->> '$.marks' AS marks FROM flags f
      LEFT JOIN english e ON e.id = f.round LEFT JOIN json_each(e.passages) passage ON passage.value ->> '$.id' = f.passage
      WHERE f.id = ?`).bind(flag).first<{ marks: number | null }>();
    if (pin && markCount(text) !== pin.marks) throw new TypeError("bad_answer");
  } else if (text !== undefined || !["a", "b", "arbiter"].includes(answer)) {
    throw new TypeError("bad_answer");
  }
  const key = "decision:" + decision;
  const refusal = `CASE WHEN f.id IS NULL THEN 'unknown_flag'
    WHEN f.status <> 'open' THEN 'already_decided'
    WHEN f.third IS NULL OR e.pages IS NULL OR NOT (${englishSourceUnchanged}) THEN 'changed'
    WHEN NOT (${flagEligible}) THEN 'own_work'
    WHEN f.language IS NOT ?3 THEN 'wrong_language'
    WHEN j.state IS NOT 'open' THEN 'project_paused' END`;
  const from = `FROM (SELECT 1) LEFT JOIN flags f ON f.id = ?2
    LEFT JOIN english e ON e.id = f.round LEFT JOIN projects j ON j.id = f.collection
    LEFT JOIN people p ON p.id = ?1`;
  const statements = [
    db.prepare(`INSERT INTO events (at, kind, action, idem_key, person, team, collection, document, item, ref, detail)
      SELECT ?4, 'decision', 'passage_decided', CASE WHEN p.id IS NOT NULL AND p.deleted_at IS NULL
        AND (${refusal}) IS NULL THEN ?5 END, p.id, ${effectiveTeam("?4")}, f.collection, e.document, f.id, e.id, ?6
      ${from} RETURNING id, at`).bind(person, flag, lang, at, key, JSON.stringify({ answer, text, lang })),
  ];
  if (acceptance("bilingual_passage", { kind: "decision", action: "passage_decided" }) === "now") {
    statements.push(db.prepare(`INSERT INTO ledger (event, source, person, team, work, collection, unit, points, month, at, status)
      SELECT id, id, person, team, 'bilingual_passage', collection, item, ?, strftime('%Y-%m', at, 'unixepoch'), at, 'counted'
      FROM events WHERE kind = 'decision' AND idem_key = ?`).bind(pointsPerUnit("bilingual_passage"), key));
  }
  statements.push(
    db.prepare(`UPDATE flags SET status = 'decided', closed_at = ?1,
      decision = (SELECT id FROM events WHERE kind = 'decision' AND idem_key = ?2)
      WHERE id = ?3 AND status = 'open'`).bind(at, key, flag),
    db.prepare(`UPDATE english SET ready_at = ?1 WHERE id = (SELECT round FROM flags WHERE id = ?2)
      AND arbitration IS NOT NULL AND NOT EXISTS (SELECT 1 FROM flags WHERE round = english.id AND status = 'open')`)
      .bind(at, flag),
  );
  let receipt: Awaited<ReturnType<typeof write>>;
  try {
    receipt = await write(db, "decision", key, statements);
  } catch (error) {
    if (!refusedGuard(error)) throw error;
    const row = await db.prepare(`SELECT ${refusal} AS reason, p.id AS person, p.deleted_at ${from}`)
      .bind(person, flag, lang).first<{ reason: FlagRefusal | null; person: string | null; deleted_at: number | null }>();
    if (row?.person && row.deleted_at === null && row.reason) return { status: "refused", reason: row.reason } as const;
    throw error;
  }
  const match = await db.prepare(`SELECT 1 FROM events WHERE id = ? AND person = ? AND item = ?
    AND detail ->> '$.answer' = ? AND detail ->> '$.text' IS ? AND detail ->> '$.lang' = ?`)
    .bind(receipt.id, person, flag, answer, text ?? null, lang).first();
  return match ? { status: "decided", ...receipt } as const : { status: "refused", reason: "decision_reused" } as const;
}

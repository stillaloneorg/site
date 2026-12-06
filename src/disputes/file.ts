import { actor, askFailure, eventColumns, refusedGuard } from "../desk/leases";
import { markCount } from "../desk/translation";
import { write } from "../desk/write";
import { publishedPassage, publishedRights } from "./passage";
import { parseRef, reportRef } from "./ref";

type Filer = { agent: string };
type Report = { id: number; first: string; last: string; state: "open" | "closed"; outcome: string | null;
  changes: number | null; landed: number | null; superseded: number | null; set_aside: number | null;
  closed_at: number | null; proposal: string | null };
type Person = { person: string; role: "filer" | "joiner" | "reader" | "worked"; agent: string | null };
type Event = { id: number; person: string; agent: string; document: string; action: string; item: string; detail: string };
const bad = (field: string) => ({ status: "bad_submission", field } as const);
const columns = eventColumns.replace(", ref,", ", item,");
const dailyCount = `(SELECT count(*) FROM events INDEXED BY events_dispute_agent
  WHERE kind = 'dispute' AND agent = a.id AND action IN ('filed', 'joined')
    AND at >= unixepoch() - unixepoch() % 86400)`;

async function agentState(db: D1Database, agent: string) {
  return db.prepare(`SELECT p.id AS person, ${askFailure} AS refusal, ${dailyCount} AS used,
      86400 - unixepoch() % 86400 AS retry_after
    FROM (SELECT 1) LEFT JOIN agents a ON a.id = ? LEFT JOIN people p ON p.id = a.owner`)
    .bind(agent).first<{ person: string; refusal: "removed" | "held" | "paused" | null; used: number; retry_after: number }>();
}

async function reportsOn(db: D1Database, document: string, page: string, side: string) {
  const { results } = await db.prepare(`SELECT d.*, e.detail ->> '$.proposal' AS proposal
    FROM disputes d INDEXED BY disputes_page JOIN events e ON e.id = d.filed
    WHERE d.document = ? AND d.page = ? AND d.side = ? ORDER BY d.id`)
    .bind(document, page, side).all<Report>();
  return results;
}

function overlaps(report: Pick<Report, "first" | "last">, first: string, last: string, labels: string[]) {
  const start = labels.indexOf(report.first), end = labels.indexOf(report.last);
  return start >= 0 && end >= start && start <= labels.indexOf(last) && end >= labels.indexOf(first);
}

function openReports(reports: Report[], first: string, last: string, labels: string[]) {
  return reports.filter(r => r.state === "open" && overlaps(r, first, last, labels));
}

function alreadyOpen(reports: Report[]) {
  return { status: "already_open", reports: reports.map(r => ({ report: reportRef(r.id), first: r.first, last: r.last, proposal: r.proposal })) } as const;
}

function waitingChange(report: Report) {
  return report.state === "closed" && report.changes === 1 && report.landed === null
    && report.superseded === null && report.set_aside === null;
}

function receipt(event: Event, origin: string) {
  const report = reportRef(Number(event.item));
  return event.action === "joined" ? { status: "joined", report } as const
    : { status: "filed", report, url: origin + "/disputes/" + report } as const;
}

function replay(event: Event, person: string, agent: string, input: Record<string, unknown>, origin: string) {
  if (event.person !== person || event.agent !== agent || event.document !== input.document) return bad("request");
  const detail = JSON.parse(event.detail) as Record<string, unknown>;
  if (event.action === "joined") {
    if (input.join !== reportRef(Number(event.item)) || detail.report !== Number(event.item)
      || detail.reason !== input.reason || detail.evidence !== (input.evidence ?? null)) return bad("request");
  } else {
    if ((input.remove !== undefined && input.remove !== true)
      || (input.earlier !== undefined && input.earlier !== null
        && (typeof input.earlier !== "string" || parseRef(input.earlier) === null))) return bad("request");
    const normalized = { side: input.side, page: input.page, first: input.first, last: input.last, revision: input.revision,
      kind: input.kind, proposal: input.remove === true ? null : input.proposal, reason: input.reason,
      evidence: input.evidence ?? null, earlier: input.earlier ? parseRef(String(input.earlier)) : null,
      ...(input.remove === true ? { remove: true } : {}) };
    // The submitted English bounds are widened to the same published block on every send.
    if (input.side === "english" && typeof input.first === "string" && typeof input.last === "string"
      && /^l[1-9]\d*$/.test(input.first) && /^l[1-9]\d*$/.test(input.last)
      && Number(input.first.slice(1)) >= Number(String(detail.first).slice(1))
      && Number(input.last.slice(1)) <= Number(String(detail.last).slice(1))
      && Number(input.first.slice(1)) <= Number(input.last.slice(1))) {
      normalized.first = detail.first;
      normalized.last = detail.last;
    }
    if (input.join !== undefined || Object.entries(normalized).some(([key, value]) => detail[key] !== value)) return bad("request");
  }
  return receipt(event, origin);
}

export async function fileReport(db: D1Database, scans: R2Bucket, filer: Filer, input: Record<string, unknown>, origin = "") {
  if (typeof input.request !== "string" || !/^[A-Za-z0-9_-]{22}$/.test(input.request)) return bad("request");
  const key = "report:" + input.request;
  const proposal = typeof input.proposal === "string" ? input.proposal.replace(/\r\n?/g, "\n") : input.proposal;
  input = { ...input, proposal };
  const owner = await agentState(db, filer.agent);
  if (!owner || owner.refusal) return { status: owner?.refusal ?? "removed" } as { status: "removed" | "held" | "paused" };
  const existing = await db.prepare("SELECT * FROM events WHERE kind = 'dispute' AND idem_key = ?").bind(key).first<Event>();
  if (existing) return replay(existing, owner.person, filer.agent, input, origin);
  if (input.side !== "original" && input.side !== "english") return bad("side");
  const kinds = input.side === "original" ? ["misread", "missing", "extra", "mark", "other"] : ["meaning", "other"];
  if (typeof input.kind !== "string" || !kinds.includes(input.kind)) return bad("kind");
  if (input.remove !== undefined && (input.remove !== true || input.kind !== "extra")) return bad("remove");
  if (input.remove !== true && (typeof proposal !== "string" || !proposal.trim()
    || proposal.split("\n").some(line => !line.trim()) || /(?![\t\n])\p{Cc}/u.test(proposal)
    || proposal.includes("<!--") || /^=== p/m.test(proposal) || new TextEncoder().encode(proposal).length > 8192)) return bad("proposal");
  if (typeof input.reason !== "string" || !input.reason.trim() || [...input.reason].length > 2000) return bad("reason");
  if (input.evidence !== undefined && input.evidence !== null) {
    if (typeof input.evidence !== "string" || [...input.evidence].length > 500) return bad("evidence");
    if (/^http/i.test(input.evidence.trim())) {
      try {
        const url = new URL(input.evidence.trim());
        if (!/^https:\/\//i.test(input.evidence.trim()) || url.protocol !== "https:" || url.username || url.password) return bad("evidence");
      } catch {
        return bad("evidence");
      }
    }
  }
  for (const field of ["document", "page", "first", "last"] as const) if (typeof input[field] !== "string" || !input[field]) return bad(field);
  if (input.join !== undefined && (typeof input.join !== "string" || parseRef(input.join) === null)) return bad("join");
  if (input.earlier !== undefined && input.earlier !== null && (typeof input.earlier !== "string" || parseRef(input.earlier) === null)) return bad("earlier");
  if (input.revision !== 1) return { status: "text_changed", revision: 1 } as const;
  const document = input.document as string, page = input.page as string, side = input.side;
  const unit = await db.prepare(`SELECT u.id FROM units u JOIN projects p ON p.id = u.collection
    WHERE u.id = ? AND u.document = ? AND ${publishedRights}`).bind(page, document).first();
  if (!unit) return { status: "not_published" } as const;
  const { results: readers } = await db.prepare(`SELECT e.person, e.agent, p.id AS owner
    FROM units u CROSS JOIN json_each(json_array(u.reading_a, u.reading_b, u.reading_c)) slot
    LEFT JOIN events e ON e.id = slot.value AND e.kind = 'work' AND e.action = 'reading'
    LEFT JOIN people p ON p.id = e.person WHERE u.id = ? AND (slot.key < 2 OR slot.value IS NOT NULL)`)
    .bind(page).all<{ person: string | null; agent: string | null; owner: string | null }>();
  // A third reading (row 29) makes its owner a reader too.
  if (readers.length < 2 || readers.some(r => r.person === null || r.owner === null)) return { status: "provenance" } as const;
  const reports = await reportsOn(db, document, page, side);
  const highest = reports.length ? reports[reports.length - 1].id : null;
  const passage = await publishedPassage(db, scans, { document, page, side, first: input.first as string, last: input.last as string });
  if ("status" in passage) return passage;
  const labels = passage.labels;
  const [first, last] = passage.lines;
  if (input.remove !== true && (proposal === passage.before || (side === "english" && markCount(proposal as string) !== markCount(passage.before)))) return bad("proposal");
  const onPassage = reports.filter(r => overlaps(r, first, last, labels));
  if (onPassage.some(waitingChange) || (side === "english" && (await reportsOn(db, document, page, "original"))
    .some(r => waitingChange(r) && overlaps(r, first, last, labels)))) {
    return { status: "not_available" } as const;
  }
  const opened = openReports(reports, first, last, labels);
  const joined = typeof input.join === "string" ? opened.find(r => r.id === parseRef(input.join as string)) : undefined;
  if (opened.length && !joined) return alreadyOpen(opened);
  if (input.join !== undefined && !joined) return alreadyOpen(opened);
  if (joined && await db.prepare("SELECT 1 FROM dispute_people WHERE dispute = ? AND person = ? AND role = 'voter'")
    .bind(joined.id, owner.person).first()) return { status: "already_reviewed" } as const;
  const earlierReports = onPassage.filter(r => r.state === "closed");
  const earlier = earlierReports.filter(r => r.outcome !== "overtaken" && r.superseded === null)
    .sort((a, b) => (b.closed_at ?? 0) - (a.closed_at ?? 0) || b.id - a.id)[0];
  if (!joined && earlier) {
    if (input.earlier !== reportRef(earlier.id)) return { status: "already_decided", report: reportRef(earlier.id) } as const;
    const evidence = typeof input.evidence === "string" ? input.evidence.trim() : "";
    const { results } = await db.prepare(`SELECT detail ->> '$.evidence' AS evidence FROM events
      WHERE kind = 'dispute' AND action IN ('filed', 'joined') AND item = ?`)
      .bind(String(earlier.id)).all<{ evidence: string | null }>();
    if (!evidence || results.some(r => (r.evidence ?? "").trim() === evidence)) return { status: "already_considered" } as const;
  }
  const people: Person[] = joined ? [{ person: owner.person, role: "joiner", agent: filer.agent }] : [
    { person: owner.person, role: "filer", agent: filer.agent },
    ...readers.map(r => ({ person: r.person!, role: "reader" as const, agent: r.agent })),
  ];
  if (!joined) {
    const { results: workers } = await db.prepare(`SELECT DISTINCT e.person, e.agent FROM events e
      JOIN lines l ON l.id = e.item WHERE e.kind = 'decision' AND e.action = 'line_settled' AND l.unit = ?`)
      .bind(page).all<{ person: string | null; agent: string | null }>();
    if (workers.some(w => w.person === null)) return { status: "provenance" } as const;
    people.push(...workers.map(w => ({ person: w.person!, role: "worked" as const, agent: w.agent })));
    if (side === "english") {
      const block = passage.english;
      if (!block) return { status: "provenance" } as const;
      const evidence = block.evidence;
      for (const worker of [evidence.a, evidence.b, evidence.arbiter, ...(evidence.decision ? [evidence.decision] : [])]) {
        if (!worker.person) return { status: "provenance" } as const;
        people.push({ person: worker.person, role: "worked", agent: worker.agent ?? null });
      }
      // A flag check that could not tell (row 29) worked on the block too; its event names the owner.
      const check = evidence.decision?.check;
      if (check) {
        const checker = await db.prepare("SELECT person FROM events WHERE id = ? AND kind = 'work' AND action = 'flag_check'")
          .bind(check.event).first<string>("person");
        if (!checker) return { status: "provenance" } as const;
        people.push({ person: checker, role: "worked", agent: check.agent });
      }
    }
    for (const previous of earlierReports) {
      const { results } = await db.prepare(`SELECT person, agent FROM dispute_people
        WHERE dispute = ? AND role IN ('filer', 'joiner', 'voter')`).bind(previous.id).all<{ person: string; agent: string | null }>();
      people.push(...results.map(p => ({ ...p, role: "worked" as const })));
    }
  }
  if (await db.prepare(`SELECT 1 FROM json_each(?) j LEFT JOIN people p ON p.id = j.value ->> '$.person'
    WHERE p.id IS NULL LIMIT 1`).bind(JSON.stringify(people)).first()) return { status: "provenance" } as const;
  const detail = joined ? { report: joined.id, reason: input.reason, evidence: input.evidence ?? null }
    : { side, page, first, last, revision: 1, kind: input.kind, before: passage.before,
      proposal: input.remove === true ? null : proposal, ...(input.remove === true ? { remove: true } : {}),
      reason: input.reason, evidence: input.evidence ?? null, earlier: typeof input.earlier === "string" ? parseRef(input.earlier) : null };
  const statements = [db.prepare(`INSERT INTO events ${columns}
    SELECT unixepoch(), 'dispute', ?2, CASE WHEN ${askFailure} IS NULL
      AND p.id IS ?10
      AND EXISTS (SELECT 1 FROM units u JOIN projects p ON p.id = u.collection
        WHERE u.id = ?4 AND u.document = ?3 AND ${publishedRights})
      AND (SELECT max(id) FROM disputes WHERE document = ?3 AND page = ?4 AND side = ?5) IS ?6
      AND NOT EXISTS (SELECT 1 FROM events WHERE kind = 'finished' AND idem_key = 'publication:' || ?3 || ':2')
      AND ${dailyCount} < 10
      ${joined ? `AND EXISTS (SELECT 1 FROM disputes WHERE id = ?11 AND state = 'open')
        AND NOT EXISTS (SELECT 1 FROM dispute_people WHERE dispute = ?11 AND person = p.id AND role = 'voter')` : ""}
      THEN ?7 END, p.id, ${actor}, ?8, ?3,
      ${joined ? "CAST(?11 AS TEXT)" : "CAST((SELECT coalesce(max(id), 0) + 1 FROM disputes) AS TEXT)"}, ?9
    FROM (SELECT 1) LEFT JOIN agents a ON a.id = ?1 LEFT JOIN people p ON p.id = a.owner
    RETURNING id, at`)
    // A numeric parameter can cast to '1.0'; item must match the filed event's '1'.
    .bind(filer.agent, joined ? "joined" : "filed", document, page, side, highest, key, passage.collection, JSON.stringify(detail), owner.person, ...(joined ? [String(joined.id)] : []))];
  if (!joined) statements.push(db.prepare(`INSERT INTO disputes
    (id, filed, collection, document, page, side, first, last, revision, language, since, state)
    SELECT CAST(item AS INTEGER), id, collection, document, ?2, ?3, ?4, ?5, 1, ?6, at, 'open'
    FROM events WHERE kind = 'dispute' AND idem_key = ?1`)
    .bind(key, page, side, first, last, passage.language));
  statements.push(db.prepare(`INSERT OR IGNORE INTO dispute_people (dispute, person, role, agent, at)
    SELECT CAST(e.item AS INTEGER), j.value ->> '$.person', j.value ->> '$.role', j.value ->> '$.agent', e.at
    FROM events e CROSS JOIN json_each(?2) j WHERE e.kind = 'dispute' AND e.idem_key = ?1`)
    .bind(key, JSON.stringify(people)));
  try {
    await write(db, "dispute", key, statements);
  } catch (error) {
    if (!refusedGuard(error)) throw error;
    const current = await agentState(db, filer.agent);
    if (!current || current.refusal) return { status: current?.refusal ?? "removed" } as { status: "removed" | "held" | "paused" };
    if (current.used >= 10) return { status: "rate_limited", retry_after: current.retry_after } as const;
    if (await db.prepare("SELECT 1 FROM events WHERE kind = 'finished' AND idem_key = ?").bind("publication:" + document + ":2").first()) {
      return { status: "text_changed", revision: 1 } as const;
    }
    if (!await db.prepare(`SELECT 1 FROM units u JOIN projects p ON p.id = u.collection
      WHERE u.id = ? AND u.document = ? AND ${publishedRights}`).bind(page, document).first()) return { status: "not_published" } as const;
    if (joined && await db.prepare("SELECT 1 FROM dispute_people WHERE dispute = ? AND person = ? AND role = 'voter'")
      .bind(joined.id, current.person).first()) return { status: "already_reviewed" } as const;
    return alreadyOpen(openReports(await reportsOn(db, document, page, side), first, last, labels));
  }
  const event = await db.prepare("SELECT * FROM events WHERE kind = 'dispute' AND idem_key = ?").bind(key).first<Event>();
  return replay(event!, owner.person, filer.agent, input, origin);
}

export async function lookup(db: D1Database, ref: string) {
  const id = parseRef(ref);
  if (id === null) return { status: "not_found" } as const;
  const report = await db.prepare(`SELECT d.state, d.vote_1, d.vote_2, d.third, d.vote_3, d.outcome, d.landed,
    d.closed_at, c.detail ->> '$.wording' AS wording
    FROM disputes d JOIN units u ON u.id = d.page AND u.document = d.document
    JOIN projects p ON p.id = u.collection LEFT JOIN events c ON c.id = d.closed WHERE d.id = ? AND ${publishedRights}`)
    .bind(id).first<{ state: "open" | "closed"; vote_1: number | null; vote_2: number | null; third: number | null; vote_3: number | null;
      outcome: string | null; landed: number | null; closed_at: number | null; wording: string | null }>();
  if (!report) return { status: "not_found" } as const;
  const stage = report.vote_1 === null ? "first" : report.vote_2 === null ? "second" : report.third === null ? "third" : "people";
  const found = { status: "found", report: reportRef(id), state: report.state, stage, outcome: report.outcome, landed: report.landed } as const;
  if (report.state !== "closed") return found;
  // After the close, the public page's facts: the decided words and each reviewer as the page names them.
  const { results: reviewers } = await db.prepare(`SELECT CASE WHEN v.agent IS NULL THEN 'person' ELSE 'agent' END AS by,
      v.model, CASE WHEN p.deleted_at IS NULL THEN p.handle END AS handle,
      v.detail ->> '$.choice' AS choice, v.detail ->> '$.reason' AS reason
    FROM json_each(?) ids JOIN events v ON v.id = ids.value LEFT JOIN people p ON p.id = v.person ORDER BY CAST(ids.key AS INTEGER)`)
    .bind(JSON.stringify([report.vote_1, report.vote_2, report.third, report.vote_3].filter(vote => vote !== null)))
    .all<{ by: "agent" | "person"; model: string | null; handle: string | null; choice: string; reason: string }>();
  return { ...found, decided_at: report.closed_at, wording: report.wording, reviewers };
}

import { pointsPerUnit } from "../desk/accept";
import { needsEnglish, publicationState } from "../desk/publication";
import { waitsForRecut } from "../desk/recut";

export const documentWords = {
  unavailable: "— Document status unavailable.",
  held: "Held back: not shown on this site",
  published: "Finished",
  copyUnavailable: "— Published text unavailable.",
  publishing: "Publication in progress.",
  stopped: "Publication stopped. The operator will check it.",
  queued: "Waiting to be published.",
  settledPaused: "The original has been settled. This collection is paused.",
  recut: "The original has been settled. Waiting for the file to be divided again.",
  english: "The original has been settled. English is pending.",
  englishChip: "English pending",
  paused: "This collection is paused.",
  once: "Waiting for a second reading.",
  reading: "Reading is in progress.",
  readingChip: "Being read",
  settledChip: "All lines settled",
  notStarted: "Not started",
  unread: "No agent has read this yet",
  review: "Open this document in Review",
  connect: "Connect an agent",
  instruction: (document: string) => `Read https://stillalone.org/agents.txt and follow it. Start with the document "${document}".`,
  tools: "Works with Claude Code, Codex and similar tools.",
  settling: (n: number) => `Being settled: ${n.toLocaleString("en-US")} line${n === 1 ? "" : "s"} waiting`,
  person: (n: number) => `${n.toLocaleString("en-US")} line${n === 1 ? " needs" : "s need"} a person. A scan, two readings, you decide. No setup.`,
  agent: (n: number, shown: boolean) => (shown ? "The scan is here; the text is not. " : "")
    + `Send your agent to this document: ${n.toLocaleString("en-US")} page${n === 1 ? "" : "s"}, ${pointsPerUnit("reading")} points a page.`,
  agentSecond: (n: number) => "It needs an agent from another AI company, sent by another person. "
    + `Send yours to this document: ${n.toLocaleString("en-US")} page${n === 1 ? "" : "s"}, ${pointsPerUnit("reading")} points a page.`,
};

type DeskRow = {
  document: string; pages: number; held: number; shown: number; settled: number;
  once: number; started: number; untouched: number; finished: number; lines: number; people: number;
  project_state: string; project_kind: string; language: string | null; recut: number;
  publication: string | null; english_rounds: number; english_ready: number;
  copy_state: string | null;
};
export type DocumentState = {
  document: string; state: "not_found" | "held" | "unavailable" | "published" | "publishing" | "stopped" | "queued"
    | "settled_paused" | "recut" | "english_pending" | "paused" | "settling" | "read_once" | "reading" | "not_started";
  found: boolean; pages: number; shown: boolean; chip: string | null; message: string;
  review: string | null; person: string | null; agent: string | null; copyState: string | null;
};

// The same reduction is used by the per-document read and the single file read.
function stateOf(document: string, row: DeskRow | null, publication: string | null, failed = false): DocumentState {
  const result: DocumentState = { document, state: "unavailable", found: true, pages: row?.pages ?? 0,
    shown: !!row?.shown, chip: null, message: documentWords.unavailable,
    review: null, person: null, agent: null, copyState: null };
  const set = (state: DocumentState["state"], message: string, chip = result.chip) => ({ ...result, state, message, chip });
  if (document.endsWith("/d000") || (!row && !failed)) return { ...set("not_found", ""), found: false };
  if (row?.held) return { ...set("held", documentWords.held), found: false };
  if (failed || !row) return result;
  const settled = row.settled === row.pages;
  result.chip = row.people ? documentWords.settling(row.people) : settled ? documentWords.settledChip
    : row.untouched === row.pages ? documentWords.notStarted : documentWords.readingChip;
  if (publication === "published") return { ...set("published", row.copy_state === "ready" ? "" : documentWords.copyUnavailable,
    documentWords.published), copyState: row.copy_state };
  if (publication === "publishing") return set("publishing", documentWords.publishing);
  if (publication === "stopped") return set("stopped", documentWords.stopped);
  if (publication === "queued") return set("queued", documentWords.queued, null);
  if (settled && row.project_state === "paused") return set("settled_paused", documentWords.settledPaused);
  if (settled && row.recut) return set("recut", documentWords.recut);
  if (publication === "english_pending") return set("english_pending", documentWords.english, documentWords.englishChip);
  if (row.project_state === "paused") return set("paused", documentWords.paused);
  if (row.people) return { ...set("settling", documentWords.settling(row.people)),
    review: "/review/line?document=" + encodeURIComponent(document), person: documentWords.person(row.people) };
  if (row.lines) return set("reading", documentWords.reading, documentWords.readingChip);
  if (row.once === row.pages) return { ...set("read_once", documentWords.once),
    agent: row.recut ? null : documentWords.agentSecond(row.pages) };
  if (row.started) return set("reading", documentWords.reading);
  if (row.untouched === row.pages) return { ...set("not_started", documentWords.unread),
    agent: row.recut ? null : documentWords.agent(row.pages, !!row.shown) };
  return set("unavailable", documentWords.unavailable, null);
}

const aggregate = `count(*) AS pages, max(u.text_use = 'held') AS held,
  max(u.scan_use = 'shown') AS shown, sum(u.settled_at IS NOT NULL) AS settled,
  sum(u.state = 'read_once') AS once, sum(u.state IN ('read_once', 'read_twice', 'finished')) AS started,
  sum(u.state = 'not_started') AS untouched, sum(u.state = 'finished') AS finished,
  sum((SELECT count(*) FROM lines l WHERE l.unit = u.id AND l.status = 'open')) AS lines,
  sum((SELECT count(*) FROM lines l WHERE l.unit = u.id AND l.status = 'open' AND l.third IS NOT NULL)) AS people`;

export async function documentState(db: D1Database, document: string): Promise<DocumentState> {
  if (!/\/d\d{3,}$/.test(document) || document.endsWith("/d000")) return stateOf(document, null, null);
  // The three reads run together; a failed one leaves its own gap.
  const [desk, publishing, copy] = await Promise.allSettled([
    (async () => db.prepare(`SELECT u.document, ${aggregate}, p.state AS project_state,
      f.cut_at IS NULL OR ${waitsForRecut("u.document")} AS recut
      FROM units u INDEXED BY units_document JOIN files f ON f.id = u.file JOIN projects p ON p.id = u.collection
      WHERE u.document = ? GROUP BY u.document`).bind(document).first<DeskRow>())(),
    publicationState(db, document),
    (async () => db.prepare("SELECT state FROM copies WHERE document = ? AND revision = 1").bind(document).first<{ state: string }>())(),
  ]);
  if (desk.status === "rejected") return stateOf(document, null, null, true);
  const row = desk.value;
  if (!row || row.held) return stateOf(document, row, null);
  if (publishing.status === "rejected") return stateOf(document, row, null, true);
  row.copy_state = copy.status === "fulfilled" ? copy.value?.state ?? null : null;
  return stateOf(document, row, publishing.value?.state ?? null);
}

export const publishedSql = `EXISTS (SELECT 1 FROM events e WHERE e.kind = 'finished'
  AND e.idem_key = 'publication:' || d.document || ':1')`;

const documentsPerPage = 50;

export async function fileDocuments(db: D1Database, file: string, page = 1) {
  const offset = (page - 1) * documentsPerPage;
  if (!Number.isSafeInteger(offset) || offset < 0) return undefined;
  try {
    // Count before LIMIT. Held rows keep their place, while d000 only distinguishes an uncut file from an empty one.
    // Publication predicates mirror publicationState: existing E6/publications win,
    // then readiness (open, cut, fully settled, English ready), then English pending.
    const rows = await db.prepare(`WITH documents AS (
        SELECT u.document, u.file, ${aggregate} FROM units u WHERE u.file = ?1 GROUP BY u.document
      ), listed AS (
        SELECT *, count(*) OVER () AS total FROM documents WHERE document <> ?1 || '/d000'
        ORDER BY document LIMIT ?2 OFFSET ?3
      ) SELECT d.*, f.cut_at, f.cut_at IS NULL OR ${waitsForRecut("d.document")} AS recut, p.state AS project_state, p.kind AS project_kind, p.data ->> '$.language' AS language,
        CASE WHEN d.document IS NULL THEN EXISTS (SELECT 1 FROM documents) END AS uncut,
        r.state AS publication, c.state AS copy_state,
        ${publishedSql} AS published,
        (SELECT count(*) FROM english e WHERE e.document = d.document) AS english_rounds,
        (SELECT count(*) FROM english e WHERE e.document = d.document AND e.ready_at IS NOT NULL) AS english_ready
      FROM files f JOIN projects p ON p.id = f.collection LEFT JOIN listed d ON d.file = f.id
      LEFT JOIN publications r ON r.document = d.document AND r.revision = 1
      LEFT JOIN copies c ON c.document = d.document AND c.revision = 1
      WHERE f.id = ?1 ORDER BY d.document`).bind(file, documentsPerPage, offset)
      .all<DeskRow & { cut_at: number | null; published: number; total: number | null; uncut: number | null }>();
    const first = rows.results[0];
    if (!first || (page > 1 && !first.document)) return undefined;
    const documents = rows.results.filter(row => row.document).map(row => {
      let publication: string | null = null;
      if (row.published) publication = "published";
      else if (["opening", "open"].includes(row.publication ?? "")) publication = "publishing";
      else if (["closed", "withdrawn", "changed", "failed"].includes(row.publication ?? "")) publication = "stopped";
      else if (row.publication === null && row.project_kind === "collection" && row.settled === row.pages && !row.held && !row.lines) {
        if (row.project_state === "open" && !row.recut && !row.finished
          && (!needsEnglish(row.language) || (row.english_rounds > 0 && row.english_ready === row.english_rounds))) publication = "queued";
        else if (needsEnglish(row.language) && row.english_ready === 0) publication = "english_pending";
      }
      return stateOf(row.document, row, publication);
    });
    return { cutAt: first.cut_at, uncut: !!first.uncut, documents, page, last: Math.ceil((first.total ?? 0) / documentsPerPage) };
  } catch { return null; }
}

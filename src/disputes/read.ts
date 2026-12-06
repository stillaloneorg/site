import { settledPage } from "../desk/settle";
import { publishedRights } from "./passage";
import { parseRef, reportRef } from "./ref";

// The labels of design.md's kinds table, as document-report.html draws them.
export const kinds: Record<string, string> = {
  misread: "A word or passage was read wrongly", missing: "Text is missing", extra: "There is text that is not on the page",
  mark: "A mark is wrong", other: "Something else about this passage", meaning: "The translation changes the meaning",
};
export const choices: Record<string, string> = { accept: "Accept the change", keep: "Keep the text", uncertain: "Mark as uncertain", cannot_tell: "Could not tell" };
export const outcomes: Record<string, string> = { accepted: "Change accepted", kept: "Text kept", uncertain: "Marked uncertain", overtaken: "Overtaken" };
export const utc = (at: number) => new Date(at * 1000).toISOString().slice(0, 16).replace("T", " ") + " UTC";
export type Claim = { kind: string; before: string; proposal: string | null; remove?: boolean; reason: string; evidence: string | null };
export type Answer = { choice: string; wording: string | null; reason: string };
export type Reviewer = Answer & { handle: string | null; model: string | null; agent: string | null };
export type Report = {
  id: number; collection: string; document: string; page: string; file: string; holder_page: number;
  side: "original" | "english"; first: string; last: string; language: string | null; since: number;
  state: "open" | "closed"; outcome: string | null; changes: number | null; vote_1: number | null; vote_2: number | null; vote_3: number | null; third: number | null;
  filed_at: number; filer_agent: string | null; filer_handle: string | null; closed_at: number | null; closed_detail: string | null;
  scan_use: string; scan_sha256: string | null; scan_page_sha256: string | null; holder_url: string | null; detail: string; lock: string | null;
};
export function passageRef(r: Pick<Report, "file" | "document" | "holder_page" | "first" | "last">) {
  return `${r.file} · ${r.document.split("/").at(-1)} · p${String(r.holder_page).padStart(3, "0")} · ${r.first}${r.first === r.last ? "" : "–" + r.last}`;
}
export function archiveLinks(r: Report) {
  // Row 16's addresses: the Document page on the report's page, and the line address that redirects to it.
  const path = (id: string) => "/archive/" + id.split("/").map(encodeURIComponent).join("/");
  const page = "p" + String(r.holder_page).padStart(3, "0");
  return { whole: path(r.document) + "?page=" + page, line: path(r.file) + "/" + page + "/" + r.first };
}

// Each branch seeks the report/person primary key, or the person's indexed agents.
// Current agent ownership is checked as well as the provenance captured at filing.
const lock = `CASE
  WHEN EXISTS (SELECT 1 FROM dispute_people dp WHERE dp.dispute = d.id AND dp.person = ?1 AND dp.role IN ('filer', 'joiner'))
    THEN 'You filed or joined this report.'
  WHEN EXISTS (SELECT 1 FROM dispute_people dp WHERE dp.dispute = d.id AND dp.person = ?1 AND dp.role IN ('reader', 'worked') AND dp.agent IS NOT NULL)
    THEN 'Your agent worked on this passage.'
  WHEN EXISTS (SELECT 1 FROM dispute_people dp WHERE dp.dispute = d.id AND dp.person = ?1 AND dp.role IN ('reader', 'worked'))
    THEN 'You worked on this passage.'
  WHEN EXISTS (SELECT 1 FROM dispute_people dp WHERE dp.dispute = d.id AND dp.person = ?1 AND dp.role = 'voter' AND dp.agent IS NULL)
    THEN 'You already reviewed this report.'
  WHEN EXISTS (SELECT 1 FROM dispute_people dp WHERE dp.dispute = d.id AND dp.person = ?1 AND dp.role = 'voter')
    OR EXISTS (SELECT 1 FROM events v JOIN agents a ON a.id = v.agent
      WHERE v.id IN (d.vote_1, d.vote_2, d.third, d.vote_3) AND a.owner = ?1)
    THEN 'Your agent reviewed this report.' END`;
const from = `JOIN units u ON u.id = d.page AND u.document = d.document
  JOIN projects p ON p.id = d.collection JOIN events f ON f.id = d.filed`;
const columns = `d.*, p.data ->> '$.language' AS language, u.file, u.holder_page, u.scan_use, u.scan_sha256, u.scan_page_sha256, u.holder_url,
  f.at AS filed_at, f.agent AS filer_agent, f.detail`;
export async function queue(db: D1Database, person: string, lang: string, skip: number[], cursor?: { since: number; id: number }) {
  // One bounded queue read; no per-row reads and no answers or identities in the list.
  return (await db.prepare(`SELECT ${columns}, ${lock} AS lock FROM disputes d INDEXED BY disputes_open ${from}
    WHERE d.state = 'open' AND d.third IS NOT NULL AND d.vote_3 IS NULL AND ${publishedRights}
      AND (?2 = '' OR d.side = 'original' OR lower(p.data ->> '$.language') = ?2)
      AND d.id NOT IN (SELECT value FROM json_each(?3))
      ${cursor ? "AND (d.since, d.id) > (?4, ?5)" : ""}
    ORDER BY d.since, d.id LIMIT 21`)
    .bind(person, lang, JSON.stringify(skip), ...(cursor ? [cursor.since, cursor.id] : [])).all<Report>()).results;
}
export async function report(db: D1Database, ref: string, person = "") {
  const id = parseRef(ref);
  if (id === null) return null;
  return db.prepare(`SELECT ${columns}, ${lock} AS lock,
    CASE WHEN owner.deleted_at IS NULL THEN owner.handle END AS filer_handle,
    closed.detail AS closed_detail
    FROM disputes d ${from} LEFT JOIN people owner ON owner.id = f.person LEFT JOIN events closed ON closed.id = d.closed
    WHERE d.id = ?2 AND ${publishedRights}`).bind(person, id).first<Report>();
}
export async function answers(db: D1Database, r: Report, identities: boolean) {
  // The public caller asks only after closure; Review asks only for an eligible person at place 3.
  return (await db.prepare(`SELECT v.detail, ${identities ? "v.model, v.agent, CASE WHEN p.deleted_at IS NULL THEN p.handle END AS handle" : "NULL AS model, NULL AS agent, NULL AS handle"}
    FROM json_each(?) ids JOIN events v ON v.id = ids.value
    ${identities ? "LEFT JOIN people p ON p.id = v.person" : ""} ORDER BY CAST(ids.key AS INTEGER)`)
    .bind(JSON.stringify([r.vote_1, r.vote_2, r.third, r.vote_3].filter(id => id !== null))).all<{ detail: string; model: string | null; agent: string | null; handle: string | null }>()).results
    .map(({ detail, ...identity }) => ({ ...JSON.parse(detail) as Answer, ...identity }));
}
export async function additions(db: D1Database, r: Report) {
  return (await db.prepare(`SELECT at, agent, detail FROM events INDEXED BY events_dispute_joins
    WHERE kind = 'dispute' AND item = ? AND action = 'joined' ORDER BY id`)
    .bind(String(r.id)).all<{ at: number; agent: string | null; detail: string }>()).results;
}
export async function sourcePage(db: D1Database, scans: R2Bucket, r: Report) {
  const page = await settledPage(db, scans, r.page);
  if (!page) throw new Error("dispute passage unavailable");
  const lines = page.text.split("\n");
  return { count: lines.length, source: lines.slice(Number(r.first.slice(1)) - 1, Number(r.last.slice(1))).join("\n") };
}
export async function sourceLanguages(db: D1Database) {
  return (await db.prepare(`SELECT DISTINCT p.data ->> '$.language' AS language FROM projects p
    WHERE p.kind = 'collection' AND p.state IN ('open', 'paused') AND p.data ->> '$.language' IS NOT NULL
      AND lower(p.data ->> '$.language') <> 'en'
      AND EXISTS (SELECT 1 FROM units u WHERE u.collection = p.id AND ${publishedRights}) ORDER BY language`)
    .all<{ language: string }>()).results.map(row => row.language);
}
export async function disputeScanObject(db: D1Database, person: string, ref: string, page: string, digest: string, lang: string, size?: "page") {
  const r = await report(db, ref, person);
  if (!r || r.lock || r.state !== "open" || r.third === null || r.vote_3 !== null
    || r.page !== page || (size ? r.scan_page_sha256 : r.scan_sha256) !== digest || r.scan_use !== "shown"
    || r.side === "english" && r.language?.toLowerCase() !== lang.toLowerCase()) return null;
  return "scans/" + r.file + "/p" + String(r.holder_page).padStart(3, "0") + (size ? ".page" : "");
}
export function queueUrl(lang: string, skip: number[], ref?: number, cursor?: { since: number; id: number }) {
  const query = new URLSearchParams();
  if (lang) query.set("lang", lang);
  for (const id of skip.slice(-20)) query.append("skip", String(id));
  if (cursor) { query.set("since", String(cursor.since)); query.set("after", String(cursor.id)); }
  return "/review/disputes" + (ref ? "/" + reportRef(ref) : "") + (query.size ? "?" + query : "");
}

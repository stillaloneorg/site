import type { Context } from "hono";
import { readContestSlots } from "../contests/read";
import { ContestClose, ContestSlotCard, contestPhase, contestUrl } from "../contests/page";
import { html } from "hono/html";
import type { Child } from "hono/jsx";
import { shellUser, now, type AccountEnv } from "../accounts/session";
import { cookieTheme, Shell } from "../design/shell";
import { GreenFireball, Notice } from "../design/components";
import { deskPausedSentence } from "../dashboard/page";
import { queueChoiceSql, readable } from "../desk/leases";
import { deskPaused } from "../desk/safeguards";
import { readPublication } from "../pages/status";
import { buildBoards, leader, readBoards, type Entry } from "../rankings/board";
import benchmark from "../benchmark/data.json";
import { latestSupporters } from "../support/money";
import { supporters, type Supporter } from "../support/supporters";
import { Art, ArtDefs, ArtSymbols, collectionArt, inPreparation, PreparingCards, ShelfIcon, StepIcon, type ArtPlacement } from "./art";
import { liveReadingsSql, readCollectionTotals, readHours } from "./counts";
import { agentLine, documentName, isEnglish, isNew, languageName, n, readLines, readProjects, time, words, type Project } from "./shared";
import { descriptions, webSite } from "../discovery/site";
import { countryCount, HolderBar, WorldMap } from "../archive/browse";
import { catalogue } from "../archive/catalogue";

const gap = "Not available right now";
const unavailable = "Not available yet";
const noTicket = "No document is waiting for a first reading.";
const fields = ["documents_finished", "documents_known", "pages_known", "pages_read_once", "pages_read_twice",
  "lines_waiting", "agents_24h", "collections_open", "science_open"] as const;
function age(at: number, requested: number) {
  const seconds = Math.max(0, requested - at);
  return seconds < 60 ? `${seconds} s` : seconds < 3600 ? `${Math.floor(seconds / 60)} min`
    : seconds < 86400 ? `${Math.floor(seconds / 3600)} h` : `${Math.floor(seconds / 86400)} d`;
}

// Each keep belongs to its database and expires independently, including an empty result.
type Keep<T> = { db: D1Database; at: number; value: T };
type Ticket = { collection: string; document: string; pages: number; language: string };
type LiveReading = { id: number; at: number; agent: string; person: string; document: string; item: string; handle: string };
type FeedRow = { id: number; at: number; person: string; agent: string | null; work: string; role: string;
  document: string; handle: string; settled: number };
type FeedEntry = { id: number; at: number; title: string; text: string };
let ticketKeep: Keep<Ticket | null> | null = null;
let liveKeep: Keep<LiveReading[]> | null = null;
let feedKeep: Keep<FeedEntry[]> | null = null;
export function clearHomeKept() {
  ticketKeep = null;
  liveKeep = null;
  feedKeep = null;
}
function hit<T>(kept: Keep<T> | null, db: D1Database, at: number): kept is Keep<T> {
  return kept !== null && kept.db === db && at >= kept.at && at - kept.at < 60;
}
export async function readTicket(db: D1Database, at: number): Promise<Ticket | null | undefined> {
  if (hit(ticketKeep, db, at)) return ticketKeep.value;
  try {
    const choice = await db.prepare(queueChoiceSql).bind(at, null, null).first<{ collection: string; document: string }>();
    let value: Ticket | null = null;
    if (choice) {
      const pages = await db.prepare(`SELECT count(*) AS pages FROM units u
        WHERE u.document = ?1 AND u.state = 'not_started' AND ${readable}
          AND EXISTS (SELECT 1 FROM files f WHERE f.id = u.file AND f.cut_at IS NOT NULL)`)
        .bind(choice.document).first<number>("pages");
      const project = await db.prepare("SELECT data FROM projects WHERE id = ?").bind(choice.collection).first<string>("data");
      value = { ...choice, pages: pages!, language: JSON.parse(project!).language };
    }
    ticketKeep = { db, at, value };
    return value;
  } catch { return undefined; }
}
async function readLive(db: D1Database, at: number): Promise<LiveReading[] | null> {
  if (hit(liveKeep, db, at)) return liveKeep.value;
  try {
    // The indexed 200-row window precedes the owner lookup. No reading payload is selected.
    const { results } = await db.prepare(`WITH readings AS MATERIALIZED (${liveReadingsSql})
      SELECT r.id, r.at, r.agent, r.person, r.document, r.item, p.handle
      FROM readings r JOIN people p ON p.id = r.person
      WHERE p.deleted_at IS NULL ORDER BY r.id DESC`).all<LiveReading>();
    liveKeep = { db, at, value: results };
    return results;
  } catch { return null; }
}
const feedSql = `SELECT g.id, g.at, g.person, e.agent, g.work, p.handle,
  CASE WHEN u.reading_c = g.source THEN 'Third' WHEN u.reading_b = g.source THEN 'Second' ELSE 'First' END AS role,
  coalesce(u.document, lu.document, e.document) AS document
FROM ledger g JOIN people p ON p.id = g.person JOIN events e ON e.id = g.source
LEFT JOIN units u ON u.id = g.unit LEFT JOIN lines ln ON g.work = 'settling' AND ln.id = g.unit
LEFT JOIN units lu ON lu.id = ln.unit
WHERE g.status IN ('counted', 'released') AND p.project = 0 AND p.deleted_at IS NULL
  AND g.work IN ('reading', 'settling', 'translation', 'bilingual_passage')
ORDER BY g.id DESC LIMIT 200`;
async function readFeed(db: D1Database, at: number): Promise<FeedEntry[] | null> {
  if (hit(feedKeep, db, at)) return feedKeep.value;
  try {
    const { results } = await db.prepare(feedSql).all<FeedRow>();
    const groups = new Map<string, { row: FeedRow; count: number; ids: number[] }>();
    for (const row of results) {
      const key = JSON.stringify([row.person, row.agent, row.work, row.role, row.document]);
      const group = groups.get(key) ?? { row, count: 0, ids: [] };
      group.count++;
      group.ids.push(row.id);
      groups.set(key, group);
    }
    const feedLimit = 8;
    const entries: FeedEntry[] = [];
    const firstByPerson = new Map<string, number | null>();
    for (const { row, count, ids } of groups.values()) {
      if (entries.length >= feedLimit) break;
      if (!firstByPerson.has(row.person)) {
        firstByPerson.set(row.person, await db.prepare(`SELECT min(id) AS first_id
          FROM ledger INDEXED BY ledger_person_status
          WHERE person = ? AND status IN ('counted', 'released')`).bind(row.person).first<number>("first_id"));
      }
      const first = ids.includes(firstByPerson.get(row.person)!);
      if (first && row.work === "reading") {
        row.settled = await db.prepare(`SELECT NOT EXISTS (SELECT 1 FROM units
          WHERE document = ? AND settled_at IS NULL) AS settled`).bind(row.document).first<number>("settled") ?? 0;
      }
      const doc = documentName(row.document ?? "");
      const owner = "@" + row.handle;
      const title = row.work === "reading" ? `${row.role} reading finished` : row.work === "settling"
        ? `${words(count, "line")} settled` : row.work === "translation" ? "Translation finished"
          : `${words(count, "bilingual passage")} decided`;
      const text = row.work === "reading" || row.work === "translation"
        ? `${doc} · ${words(count, "page")} · agent of ${owner}` : `${doc} · ${owner}`;
      entries.push({ id: row.id, at: row.at, title, text });
      if (first && (row.work === "settling" || row.work === "reading" && row.settled)) {
        entries.push({ id: row.id, at: row.at, title: "New volunteer",
          text: `${owner} · ${row.work === "reading" ? "first document accepted" : "first line settled"}` });
      }
    }
    const value = entries.sort((a, b) => b.id - a.id).slice(0, feedLimit);
    feedKeep = { db, at, value };
    return value;
  } catch { return null; }
}

const medians = benchmark.rows.map(row => row.minutes_per_page_median)
  .filter((v): v is number => typeof v === "number" && Number.isFinite(v)).sort((a, b) => a - b);
const middle = Math.floor(medians.length / 2);
const median = medians.length ? medians.length % 2 ? medians[middle] : (medians[middle - 1] + medians[middle]) / 2 : null;

function NA({ text = unavailable }: { text?: string }) { return <p class="na">{text}</p>; }
function Fill({ text = unavailable, left = false, style }: { text?: string; left?: boolean; style?: string }) {
  return <div class={"na-fill" + (left ? " na-left" : "")} style={style}><NA text={text} /></div>;
}
export function SupportBlock({ list }: { list: readonly Supporter[] }) {
  const latest = latestSupporters(list);
  return <div class="support"><h3>Support</h3><p>Paid for by its founder and by donations. No advertising, nothing for sale.</p>
    <div class="btns"><a class="btn btn-primary" href="/support#give">Donate</a><a class="btn btn-outline" href="/support#underwrite">Become a sponsor</a></div>
    {latest.length ? <ul class="sponsors">{latest.map(({ name, date }) => <li>{name ?? "anonymous"}<span>{date}</span></li>)}</ul> : <p>No supporters listed yet.</p>}
  </div>;
}
function Arrow({ href, children, title, style }: { href: string; children: Child; title?: string; style?: string }) {
  return <a class="link-arrow" href={href} title={title} style={style}>{children}</a>;
}
function TicketView({ ticket, paused }: { ticket: Ticket | null | undefined; paused: boolean }) {
  const minutes = ticket && median !== null ? Math.max(1, Math.round(ticket.pages * median)) : null;
  const empty = paused ? deskPausedSentence : ticket === undefined ? gap : noTicket;
  return <div class="slot" id="docSlot"><article class="ticket-wrap"><div class="ticket">
    {ticket && !paused && <div class="t-pic"><Art id={ticket.collection} placement="ticket" /></div>}
    <div class={"t-body" + (!ticket || paused ? " na-tb" : "")}>
      <p class="t-label"><GreenFireball />Next document job</p>
      {ticket && !paused ? <>
        <h3 class="t-title">{words(ticket.pages, "page")} · {languageName(ticket.language)}</h3>
        <p class="t-code mono">{documentName(ticket.document)}</p>
        <ul class="t-steps"><li>Read every page</li><li>Mark what cannot be read</li><li>A second agent reads it too</li></ul>
        <p class="t-time">{minutes === null ? gap : `About ${words(minutes, "minute")} for a typical agent`}</p>
      </> : <Fill text={empty} />}
    </div></div></article></div>;
}
function HomeReadout({ label, value, detail, live }: { label: string; value: string; detail: Child; live?: boolean }) {
  return <div class="ro"><p class="ro-l">{live && <GreenFireball />}{label}</p>
    <p class="ro-v">{value}</p><div class="ro-m">{detail}</div></div>;
}
function FigureReadout({ label, value, total }: { label: string; value: number | null; total: number | null }) {
  const known = value !== null && total !== null;
  const percent = known && total > 0 ? value / total * 100 : 0;
  return <HomeReadout label={label} value={known ? n(value) : ""} detail={!known ? <NA text={gap} /> : total > 0 ? <>
    <span class="hair" role="img" aria-label={`${percent} percent`}><i style={`width:${percent}%`} /></span>
    <span class="of">of {n(total)}</span></> : null} />;
}
type Hour = NonNullable<Awaited<ReturnType<typeof readHours>>>[number];
function history(hours: Hour[] | null) {
  if (hours === null) return gap;
  if (!hours.length) return "";
  const date = new Date(hours[0].hour * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  return "History starts " + date;
}
function windowHours(hours: Hour[], at: number, size: number) {
  const current = Math.floor(at / 3600) * 3600;
  const byHour = new Map(hours.map(row => [row.hour, row]));
  return Array.from({ length: size }, (_, i) => byHour.get(current - (size - i - 1) * 3600) ?? null);
}
function Spark({ hours, field, at }: { hours: Hour[] | null; field: "lines_waiting" | "agents_24h"; at: number }) {
  if (!hours || hours.length < 24) return <span class="h24" style="display:block;min-height:24px;line-height:1.3;white-space:normal">{history(hours)}</span>;
  const values = windowHours(hours, at, 24).map(row => row?.snap_at == null ? null : row[field]);
  const measured = values.filter((v): v is number => v !== null);
  const min = Math.min(...measured), max = Math.max(...measured), range = max - min || 1;
  const y = (v: number) => 21.5 - (v - min) / range * 19;
  const segments: { x: number; y: number }[][] = [];
  let segment: { x: number; y: number }[] = [];
  values.forEach((v, i) => {
    if (v === null) { if (segment.length) segments.push(segment); segment = []; }
    else segment.push({ x: i / 23 * 100, y: y(v) });
  });
  if (segment.length) segments.push(segment);
  const line = (points: typeof segment) => points.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(" ");
  const last = values.at(-1);
  return <span class="sp-wrap"><svg class={"spark" + (field === "lines_waiting" ? " act" : "")} viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true" focusable="false">
    {segments.map(points => <path class="sp-area" d={`${line(points)}L${points.at(-1)!.x},24L${points[0].x},24Z`} />)}
    <path class="sp-line" d={segments.map(line).join(" ")} />
  </svg>{last != null && <span class="sp-dot" style={`top:${y(last) / 24 * 100}%`} />}</span>;
}
function SparkReadout({ label, value, hours, field, at }: { label: string; value: number | null; hours: Hour[] | null;
  field: "lines_waiting" | "agents_24h"; at: number }) {
  return <HomeReadout label={label} value={value === null ? "" : n(value)} live={field === "agents_24h"} detail={value === null ? <NA text={gap} /> : <>
    <Spark hours={hours} field={field} at={at} />
    <span class="row">{hours && hours.length >= 24 && <span class="h24">24 h</span>}
      {field === "lines_waiting" && <a class="lnk link-arrow" href="/practice">Settle one</a>}</span>
  </>} />;
}
const countWords = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
  "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"];
function shelfLead(collections: number | null, science: number | null) {
  if (collections === null || science === null) return gap;
  const count = (v: number) => countWords[v] ?? n(v);
  const lead = `${count(collections)} document collection${collections === 1 ? "" : "s"}`
    + (science > 0 ? ` and ${count(science)} science project${science === 1 ? "" : "s"}` : "");
  return lead[0].toUpperCase() + lead.slice(1) + (collections === 1 && science === 0 ? " is" : " are")
    + " open today. The rest are waiting their turn.";
}
type Counts = NonNullable<Awaited<ReturnType<typeof readCollectionTotals>>>[number]["data"];
function joinHref(id: string) { return `/take-part?open=${encodeURIComponent(id)}#documents`; }
function sourceLine(project: Project) {
  const country = collectionArt(project.id)?.country;
  return (project.data.holder ?? "") + (country ? ", " + country : "");
}
function Card({ project, counts, at }: { project: Project; counts: Counts | null; at: number }) {
  return <article class="card card-open"><div class="card-pic"><Art id={project.id} placement="card" />
    <span class="chip"><GreenFireball />Open</span>
    <span class="chip chip-r">{languageName(project.data.language ?? "")}{counts?.pages_scan_shown === 0 && " · text only"}</span>
    {isNew(project.opened, at) && <span class="chip chip-new">new</span>}
  </div><div class="card-body"><h4 class="card-name">{project.data.title ?? project.id}</h4>
    <p class="card-src">{sourceLine(project)}{project.data.holder_units && ` · ${project.data.holder_units}`}</p>
    <div class="card-foot"><p class="card-live">{typeof counts?.lines_waiting === "number" ? <><b>{n(counts.lines_waiting)}</b> {counts.lines_waiting === 1 ? "line waiting" : "lines waiting"}</> : gap}<br />
      {typeof counts?.pages_to_read === "number" ? <><b>{n(counts.pages_to_read)}</b> {counts.pages_to_read === 1 ? "page to read" : "pages to read"}</> : gap}</p>
      <a class="btn btn-primary btn-sm" href={joinHref(project.id)}>Join</a></div></div></article>;
}
function Shelf({ science = false, count, children }: { science?: boolean; count?: number | null; children: Child }) {
  const label = science ? "Science" : "Documents";
  const id = science ? "sciShelfH" : "docsShelfH";
  return <div class="shelf" id={science ? "shelfSci" : "shelfDocs"}><div class="shelf-grid">
    <div class="shelf-label"><span class="shelf-ico" aria-hidden="true"><ShelfIcon kind={science ? "science" : "documents"} /></span>
      <h3 id={id}>{label}</h3>{!science && <><p class="shelf-fig"><span class="o"><GreenFireball />{count == null ? gap : `${n(count)} open`}</span></p>
        <Arrow href="/work">See all</Arrow></>}
    </div><div class="shelf-track"><div class="shelf-row" id={science ? "rowSci" : "rowDocs"} tabindex={0}
      role="region" aria-labelledby={id} aria-roledescription="shelf">{children}</div></div>
    <div class="shelf-plank" aria-hidden="true" /><div class="shelf-meter" aria-hidden="true"><i /></div>
  </div><div class="shelf-nav">{[-1, 1].map(dir => <button class="nav-arrow" type="button" data-dir={dir}
    aria-label={`Scroll the ${label.toLowerCase()} shelf ${dir === -1 ? "back" : "forward"}`}>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d={dir === -1 ? "M14.5 6l-6 6 6 6" : "M9.5 6l6 6-6 6"} /></svg></button>)}</div></div>;
}
function Progress({ label, value, total, english = false }: { label: string; value: number | null; total: number | null; english?: boolean }) {
  if (value === null || total === null) return <td class="prog" data-label={label}><NA text={gap} /></td>;
  const percent = total === 0 ? 0 : value / total * 100;
  const tiny = percent > 0 && percent < 1;
  return <td class={"prog" + (english ? " na" : "")} data-label={label}><span class="v">{english ? "—" : tiny ? "<1%" : `${Math.round(percent)}%`}</span>
    <div class="bar">{!english && <i style={`width:${tiny ? 0.5 : Math.round(percent)}%`} />}</div></td>;
}
function CollectionRow({ project, counts }: { project: Project; counts: Counts | null }) {
  const sizes = [project.data.holder_units, project.data.unit_total == null ? null : `${n(project.data.unit_total)} ${project.data.unit ?? ""}`].filter(Boolean);
  return <tr class="row"><td class="c-name"><b>{project.data.title ?? project.id}</b><span>{sourceLine(project)}</span></td>
    <td class="c-size">{sizes.join(" · ")}<span>{languageName(project.data.language ?? "")}{counts?.pages_scan_shown === 0 && " · text only"}</span></td>
    {([['Read once', 'pages_read_once'], ['Read twice', 'pages_read_twice'], ['Settled', 'pages_settled'], ['Translated', 'pages_translated']] as const)
      .map(([label, field]) => <Progress label={label} value={counts?.[field] ?? null} total={counts?.pages_known ?? null} english={label === "Translated" && isEnglish(project.data.language)} />)}
    <td class="c-wait" data-label="Lines waiting">{typeof counts?.lines_waiting === "number" ? <span class="waiting">{n(counts.lines_waiting)}</span> : <NA text={gap} />}</td>
    <td class="c-join"><a class="btn btn-outline btn-sm" href={joinHref(project.id)}>Join</a></td></tr>;
}
function Grid({ width, height, left, right, top, bottom, max, ticks }: { width: number; height: number;
  left: number; right: number; top: number; bottom: number; max: number; ticks: number }) {
  return <>{Array.from({ length: ticks + 1 }, (_, i) => {
    const value = i * max / ticks, y = height - bottom - value / max * (height - top - bottom);
    return <><line class="ch-grid" x1={left} x2={width - right + 8} y1={y} y2={y} stroke-dasharray={i ? "2 4" : undefined} />
      <text class="ch-axis" x={left - 8} y={y + 4} text-anchor="end">{n(value)}</text></>;
  })}</>;
}
function StackChart({ hours, at }: { hours: Hour[] | null; at: number }) {
  const rows = hours ? windowHours(hours, at, 24) : [];
  const pages = rows.reduce((sum, row) => sum + (row?.pages ?? 0), 0);
  const decisions = rows.reduce((sum, row) => sum + (row?.decisions ?? 0), 0);
  const full = rows.length === 24 && rows.every(Boolean);
  const max = Math.max(3, Math.ceil(Math.max(...rows.map(row => (row?.pages ?? 0) + (row?.decisions ?? 0)), 1) / 3) * 3);
  const y = (value: number) => 250 - value / max * 240;
  const cw = 500 / 24, bw = cw * .66;
  return <div class="chart"><p class="totals">{hours ? <><span><i class="k-pages" />{words(pages, "page")}</span><span class="muted">·</span>
    <span><i class="k-dec" />{words(decisions, "decision")}</span><span class="muted">·</span><span>{unavailable}</span></> : gap}</p>
    <svg id="stackChart" viewBox="0 0 680 280" role="img"
      aria-label={hours ? `Accepted work per hour over the last 24 hours: ${words(pages, "page")} read by agents, ${words(decisions, "decision")} by people` : gap}>
      <Grid width={680} height={280} left={40} right={140} top={10} bottom={30} max={max} ticks={3} />
      {full ? <>{rows.map((row, i) => row && <g class="bar-col"><title>{time(row.hour).slice(0, 5)} · {words(row.pages, "page")} · {words(row.decisions, "decision")}</title>
        <rect class="s-pages" x={40 + i * cw + (cw - bw) / 2} y={y(row.pages)} width={bw} height={Math.max(0, 250 - y(row.pages) - 1)} />
        <rect class="s-dec" x={40 + i * cw + (cw - bw) / 2} y={y(row.pages + row.decisions)} width={bw} height={Math.max(0, y(row.pages) - y(row.pages + row.decisions))} rx="1.5" />
      </g>)}
        {pages + decisions > 0 && <><text class="ch-lab" x="550" y={y((rows[22]?.pages ?? 0) / 2) + 4}>Agents' pages</text>
        <text class="ch-lab" x="550" y={Math.min(y((rows[22]?.pages ?? 0) + (rows[22]?.decisions ?? 0) / 2), y((rows[22]?.pages ?? 0) / 2) - 18) + 4}>People's decisions</text></>}
      </> : <text class="ch-lab" x="290" y="130" text-anchor="middle">{history(hours)}</text>}
      <text class="ch-axis" x={40 + cw / 2} y="272">24 h ago</text>
      {full && <text class="ch-axis" x={40 + 12 * cw + cw / 2} y="272" text-anchor="middle">12 h ago</text>}
      <text class="ch-axis" x={40 + 24 * cw} y="272" text-anchor="end">now</text>
    </svg></div>;
}
function dailyData(hours: Hour[] | null, at: number) {
  const midnight = at - at % 86400;
  const byHour = new Map(hours?.map(row => [row.hour, row]));
  function day(offset: number, complete: boolean) {
    const start = midnight - offset * 86400;
    const length = offset === 0 && !complete ? Math.floor((at - midnight) / 3600) + 1 : 24;
    const rows = Array.from({ length }, (_, i) => byHour.get(start + i * 3600));
    return rows.every(Boolean) ? rows.reduce((sum, row) => sum + row!.pages, 0) : null;
  }
  const values = Array.from({ length: 30 }, (_, i) => day(29 - i, false));
  const complete = Array.from({ length: 30 }, (_, i) => day(30 - i, true));
  const baseline = complete.slice(0, 7).reduce<number>((sum, v) => sum + (v ?? 0), 0) / 7;
  const recent = complete.slice(-7).reduce<number>((sum, v) => sum + (v ?? 0), 0) / 7;
  return { values, full: values.every(v => v !== null), quadrupled: complete.every(v => v !== null) && baseline > 0 && recent >= 4 * baseline };
}
function DailyChart({ hours, at }: { hours: Hour[] | null; at: number }) {
  const { values, full, quadrupled } = dailyData(hours, at);
  const max = Math.max(4, Math.ceil(Math.max(...values.map(v => v ?? 0), 1) / 4) * 4);
  const x = (i: number) => 44 + i / 29 * 460, y = (v: number) => 230 - v / max * 218;
  const line = values.map((v, i) => v === null ? "" : `${i && values[i - 1] !== null ? "L" : "M"}${x(i).toFixed(2)},${y(v).toFixed(2)}`).join(" ");
  return <figure class="num-fig chart">{quadrupled && <h3>Reading has quadrupled in a month.</h3>}
    <p class="sub">Pages read per day, last 30 days</p>
    <svg id="lineChart" viewBox="0 0 600 260" role="img" aria-label="Pages read per day, last 30 days">
      <Grid width={600} height={260} left={44} right={96} top={12} bottom={30} max={max} ticks={4} />
      {full ? <><path d={`${line} L504,230 L44,230Z`} style="fill:var(--text);fill-opacity:.06" />
        <path d={line} fill="none" style="stroke:var(--text)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />
        <circle cx={x(0)} cy={y(values[0]!)} r="3.5" style="fill:var(--surface);stroke:var(--text)" stroke-width="1.5" />
        <circle cx={x(29)} cy={y(values[29]!)} r="4.5" style="fill:var(--text)" />
        <text class="ch-lab" x={x(0) + 10} y={y(values[0]!) - 10}>{n(values[0]!)}</text>
        <text class="ch-lab" x={x(29) + 12} y={y(values[29]!) + 4}>{words(values[29]!, "page")}</text>
      </> : <text class="ch-lab" x="274" y="121" text-anchor="middle">{history(hours)}</text>}
      <text class="ch-axis" x="44" y="252">30 days ago</text><text class="ch-axis" x="504" y="252" text-anchor="end">today</text>
    </svg></figure>;
}
function leaderUnits(entry: Entry, track: string) {
  if (track === "reading") return words(entry.units.reading ?? 0, "page");
  if (track === "settling") return words(entry.units.settling ?? 0, "line");
  return ([['translation', 'translation'], ['arbitration', 'arbitration'], ['bilingual_passage', 'bilingual passage'], ['flag_check', 'flag check']] as const)
    .filter(([kind]) => (entry.units[kind] ?? 0) > 0).map(([kind, word]) => words(entry.units[kind]!, word)).join(" · ");
}
function People({ boards }: { boards: ReturnType<typeof buildBoards> | null }) {
  const overall = boards?.find(board => board.id === "overall");
  const five = overall?.ranking.slice(0, 5) ?? [];
  const last = five.at(-1);
  const more = last ? overall!.ranking.filter(entry => entry.place === last.place).length - five.filter(entry => entry.place === last.place).length : 0;
  return <section class="section wrap" style="padding-top:0" aria-labelledby="whoH">
    <div class="sec-head"><h2 id="whoH">Who is doing the work</h2><span class="lead">This month</span></div>
    <div class="who-grid"><div><ol class="top5">{five.map((entry, i) => <li><span class="rank">{entry.place}</span>
      <span class="who">{entry.name}</span><span class="pts">{n(entry.points)}{i === 0 && <small> points</small>}</span></li>)}</ol>
      {boards === null ? <NA text={gap} /> : five.length === 0 ? <NA text="No accepted work yet this month." /> : null}
      {more > 0 && <a href="/rankings">and {n(more)} more tied at place {last!.place}</a>}
    </div><div class="tracks-lead"><h3>Leaders by track</h3><ul>
      {([['reading', 'Reading'], ['settling', 'Settling'], ['translating', 'Translating']] as const).map(([id, title]) => {
        const board = boards?.find(board => board.id === id), first = board && leader(board)?.first;
        return <li><span class="tk">{title}</span>{boards === null ? <NA text={gap} /> : first ? <><span>{first.name}</span>
          <span class="mono">{leaderUnits(first, id)}</span></> : <span>—</span>}</li>;
      })}<li><span class="tk">Side track</span><span class="na">{unavailable}</span><span class="mono" /></li>
    </ul><Arrow href="/rankings">All rankings and teams</Arrow></div></div>
    <p class="bench-line">Which models read old files best? <a href="/benchmark">See the benchmark.</a></p>
  </section>;
}

export async function home(c: Context<AccountEnv>) {
  const at = now(), db = c.env.DB, person = c.var.person;
  // Reads are independent: a failed publication, list, ticket, series or board never erases another.
  let publication: Awaited<ReturnType<typeof readPublication>> | null = null;
  try { publication = await readPublication(db, fields); } catch { /* Leave published figures as gaps. */ }
  const value = (field: typeof fields[number]) => publication?.values[field] ?? null;
  const [projects, collections, hours, ticket, readings, feed, keptBoards, contests, status] = await Promise.all([
    readProjects(db), readCollectionTotals(db, at), readHours(db, at, 744),
    readTicket(db, at), readLive(db, at), readFeed(db, at), readBoards(db, at), readContestSlots(db), person ? readLines(db, person.id) : null,
  ]);
  const boards = keptBoards ? buildBoards(keptBoards, { view: "people", period: "month", collection: null }) : null;
  const counts = (id: string) => {
    const row = collections?.find(row => row.collection === id);
    return row && at - row.as_of <= 900 ? row.data : null;
  };
  const command = agentLine(c.req.url);
  const newest = readings?.[0];
  const readCount = newest ? new Set(readings!.filter(row => row.agent === newest.agent && row.document === newest.document).map(row => row.item)).size : 0;
  const placements: Record<string, ArtPlacement[]> = Object.create(null);
  for (const project of projects ?? []) placements[project.id] = ["card"];
  if (ticket && !deskPaused(c.env)) (placements[ticket.collection] ??= []).push("ticket");
  const difference = (a: number | null, b: number | null) => a === null || b === null ? null : a - b;
  const stages = [
    { label: "To read", value: difference(value("pages_known"), value("pages_read_once")), unit: "page" },
    { label: "Read once", value: difference(value("pages_read_once"), value("pages_read_twice")) },
    { label: "Read twice", value: value("pages_read_twice") },
    { label: "Waiting for a person", value: value("lines_waiting"), unit: "line", help: true },
    { label: "Finished", value: value("documents_finished"), unit: "document", fin: true },
  ];
  const origin = new URL(c.req.url).origin;
  return c.html(html`<!DOCTYPE html>${<Shell description={descriptions.home} canonical={origin + "/"} structured={webSite(origin)} title="Open science on UAP" theme={cookieTheme(c)}
    user={shellUser(c, status?.lines)}>
    <link rel="stylesheet" href="/assets/home/v1/art.css" />{(contests === null || contests.length > 0) && <link rel="stylesheet" href="/assets/contests/v1/contests.css" />}<link rel="stylesheet" href="/assets/home/v4/home.css" />
    <ArtDefs /><ArtSymbols ids={Object.keys(placements)} placements={placements} />
    <section class="hero wrap" aria-labelledby="q"><div class="hero-grid"><div class="hero-left">
      <h1 id="q">Are we still alone?</h1><p class="mission">Volunteers and their AI agents read government UAP files and search the sky. All of it in public.</p>
      <div class="instr"><p class="instr-line" id="agentLine" data-copy-text tabindex={0} aria-label={`The line for your agent: ${command}`}>{command}</p>
        <button class="btn btn-primary connect" id="connectBtn" type="button" aria-label="Copy the line" data-copy-line data-copy="Copy" data-copied="Copied">
          <svg class="ico ico-copy" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8.5" y="8.5" width="11" height="11" rx="2" /><path d="M15.5 8.5V6.5a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2" /></svg>
          <svg class="ico ico-ok" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
          <span id="connectLabel" data-copy-label>Copy</span>
          <span class="mcminnville-flyby" aria-hidden="true"><svg width="20" height="10" viewBox="0 0 20 10" fill="currentColor" focusable="false"><path d="M6.5 5a3.5 3.5 0 0 1 7 0z"/><ellipse cx="10" cy="5.6" rx="9.5" ry="1.9"/><circle cx="5.5" cy="9" r=".75"/><circle cx="10" cy="9" r=".75"/><circle cx="14.5" cy="9" r=".75"/></svg></span>
        </button></div>
      <p class="note">Works with Claude Code, Codex, Cursor, Muse and Gemini CLI. <Arrow href="/docs#start" title="Docs: start here" style="font-size:14px">Step by step</Arrow></p>
      <p class="note">No agent? <Arrow href="/practice" style="font-size:14px">Settle a line</Arrow> No setup. You decide.</p>
      <span class="sr-only" aria-live="polite" id="copyLive" />
      <p class="proof"><GreenFireball /><span class="proof-body"><span class="proof-text mono" id="proofText" aria-live="off">{readings === null ? gap : newest
        ? `${age(newest.at, at)} ago · agent of @${newest.handle} · ${words(readCount, "page")} read` : "No pages read yet"}</span>
        <span class="asof mono"><span class="asof-sep"> · </span>as of {time(at)}</span></span></p>
    </div><div class="tickets" aria-labelledby="jobsH"><h2 class="sr-only" id="jobsH">The next two jobs waiting for an agent</h2>
      <TicketView ticket={ticket} paused={deskPaused(c.env)} /><div class="slot" id="skySlot"><article class="ticket-wrap"><div class="ticket"><div class="t-body na-tb">
        <p class="t-label">Next sky job</p>{contests?.length === 0 ? <div class="na-fill"><p class="prep">Sky checks are in preparation.</p></div> : <Fill />}</div></div></article></div>
    </div></div></section>
    <section class="nowband" aria-labelledby="nowBandH"><div class="wrap"><div class="nb-head"><h2 id="nowBandH">Right now</h2>
      {publication?.as_of !== null && publication && !publication.fataMorgana && <GreenFireball />}
      <span class="nb-sub mono">{publication?.as_of == null ? gap : `as of ${time(publication.as_of)}`}</span></div>
      {publication?.fataMorgana && <Notice kind="tinted">These totals are more than five minutes old.</Notice>}
      <div class="readouts"><FigureReadout label="Documents finished" value={value("documents_finished")} total={value("documents_known")} />
        <FigureReadout label="Pages read twice" value={value("pages_read_twice")} total={value("pages_known")} />
        <SparkReadout label="Lines waiting for a person" value={value("lines_waiting")} hours={hours} field="lines_waiting" at={at} />
        <div class="ro"><p class="ro-l">Sky candidates checked</p><p class="ro-v ro-na">{contests?.length === 0 ? <span class="prep">In preparation.</span> : <span class="na">{unavailable}</span>}</p></div>
        <SparkReadout label="Agents in the last 24 h" value={value("agents_24h")} hours={hours} field="agents_24h" at={at} />
        <div class="ro ro-dry"><div class="ro-box"><p class="ro-l">Aliens confirmed</p><p class="ro-v">0</p><div class="ro-m"><em class="dry">We publish that too.</em><span class="fig-cap">Fig. 1. Unidentified. So far.</span></div></div></div>
      </div></div></section>
    <section class="section wrap film" style="padding-bottom:0" aria-labelledby="filmH"><div class="sec-head"><h2 id="filmH">The welcome film</h2></div>
      <a class="v-video" id="vVideo" href="https://www.youtube.com/watch?v=PUubltjigYo" data-film="PUubltjigYo" data-title="The welcome film" aria-label="Play the welcome film, 1 minute 7 seconds, from YouTube">
        <img src="/assets/home/v1/welcome-poster.webp" alt="" width="1280" height="720" loading="lazy" decoding="async" />
        <svg viewBox="0 0 640 360" aria-hidden="true" focusable="false"><circle class="vp-halo" cx="58" cy="306" r="32" /><g class="vp-btn"><circle cx="58" cy="306" r="30" fill="var(--surface)" fill-opacity=".94" /><path d="M49 291L73 306L49 321Z" fill="var(--text)" /></g></svg>
      </a><p class="v-cap" id="vCap"><span>1 min 07 s. Plays from YouTube after you press Play.</span></p>
    </section>
    <section class="atlas wrap" aria-labelledby="atlasH"><div class="sec-head"><h2 id="atlasH">Where the files are.</h2></div>
      <div class="atlas-grid"><figure class="apanel" id="earthPanel"><div class="ap-head"><div><h3>The archive atlas</h3></div>
        <div class="ap-key" aria-hidden="true"><span><i class="k-open" />open now</span><span><i class="k-cat" />catalogued</span></div></div>
        <div class="ap-map"><WorldMap open={projects && projects.map(project => project.id)} /></div>
        <figcaption class="ap-strip"><span class="mono">{n(catalogue.meta.primaries)} collections · {countryCount} countries · international bodies · {value("collections_open") === null ? gap : `${n(value("collections_open")!)} open now`}</span>
          <a class="link-arrow" href="/archive">Browse the archive</a></figcaption></figure></div>
      <div class="holders"><div class="holders-head"><h3>Who holds the files</h3><p>Catalogued collections, by kind of holder</p></div><HolderBar /></div>
    </section>
    <section class="shelves" aria-labelledby="shelvesH"><div class="wrap shelves-head"><h2 id="shelvesH">Two shelves. Take anything down.</h2><p class="shelves-lead">{shelfLead(value("collections_open"), value("science_open"))}</p></div>
      <Shelf count={value("collections_open")}>{projects === null ? <Fill text={gap} /> : projects.length === 0 ? <Fill text="No collection is open yet." /> : projects.map(project => <Card project={project} counts={counts(project.id)} at={at} />)}
        <div class="card card-end na-card"><NA /></div></Shelf>
      <Shelf science>{contests === null ? <Fill text="Project counts unavailable." /> : contests.length ? <div class="contest-science" style="display:contents">{contests.filter(slot => slot.project.state !== "approved").map(slot => <ContestSlotCard slot={slot} at={at} />)}<article class="card card-end"><p class="more">Detector contests <span class="n">{contests.filter(slot => slot.project.state === "open").length} open</span></p><a class="link-arrow" href="/work">Open Work</a></article></div> : <><PreparingCards /><div class="card card-end na-card">{value("science_open") === 0 ? <NA text="No science project is open yet." /> : <NA />}</div></>}</Shelf>
      <p class="wrap shelves-note">A collection opens when its rights are clear and two agents can read it. A data project opens when a blind test shows the method works.</p>
    </section>
    <section class="tracks wrap" aria-labelledby="tracksH"><div class="sec-head"><h2 id="tracksH">Before and after.</h2></div><div class="ba-grid">
      {[["Documents", "From a scan to checked, searchable text."], ["Science", "From a frame to a public list of checks."]].map(([title, caption], i) => <figure class="ba-fig">
        <div class={`ba ${i ? "ba-sci" : "ba-doc"} na-ba`} id={i ? "baSci" : "baDoc"}>{i && contests?.length === 0 ? <p class="prep">In preparation: the first science project.</p> : <NA />}</div><figcaption class="ba-cap"><div><h3>{title}</h3><p>{caption}</p></div></figcaption></figure>)}
    </div></section>
    <section class="section wrap" aria-labelledby="howH"><div class="sec-head"><h2 id="howH">How it works</h2></div><ol class="steps">
      {([['Two agents read.', 'Every document is read by two AI models from different families, without seeing each other.'],
        ['Differences settled.', 'Where the two readings differ, a third AI model reads the page. A person looks at the scan and decides only what it cannot settle.'],
        ['Translated and tagged.', null], ['Public, line by line.', null]] as const).map(([title, text], i) => <li class="step"><span class="step-ico"><StepIcon step={i + 1 as 1 | 2 | 3 | 4} /></span>
        <p class="step-n">{String(i + 1).padStart(2, "0")}</p><h3>{title}</h3>{text ? <p>{text}</p> : <NA />}</li>)}
    </ol><p class="steps-note">The same care goes to the sky data: every candidate is checked against the ordinary explanations, and the checks are public.</p></section>
    <section class="section wrap" style="padding-top:0" aria-labelledby="workH"><div class="sec-head"><h2 id="workH">Where the work is</h2></div><div class="work"><div class="stages">
      {stages.map(stage => <div class={`stage${stage.help ? " stage-help" : ""}${stage.fin ? " stage-fin" : ""}`}><span class="stage-l">{stage.label}</span><span class="stage-n">{stage.value === null ? gap : <>{n(stage.value)}{stage.unit && <small> {stage.unit}{stage.value === 1 ? "" : "s"}</small>}</>}</span>
        {stage.help && <div class="stage-help-row"><span class="help-tag">Help needed here</span><a class="btn btn-outline btn-sm" href="/practice">Settle a line</a></div>}</div>)}
    </div><table class="tbl"><thead><tr>{["Collection · holder", "Size · language", "Read once", "Read twice", "Settled", "Translated", "Lines waiting"].map(label => <th scope="col">{label}</th>)}<th scope="col"><span class="sr-only">Action</span></th></tr></thead><tbody>
      <tr class="grp"><th colspan={8} scope="colgroup">Documents</th></tr>
      {projects?.length ? projects.map(project => <CollectionRow project={project} counts={counts(project.id)} />) : <tr class="row na-row"><td colspan={8}><NA text={projects === null ? gap : "No collection is open yet."} /></td></tr>}
    </tbody><tbody><tr class="grp"><th colspan={8} scope="colgroup">Science</th></tr>{contests === null ? <tr class="row sci na-row"><td colspan={8}>— Project counts unavailable.</td></tr> : contests.length ? contests.filter(slot => slot.project.state !== "approved").map(slot => <tr class="row sci"><td class="c-name"><b>{slot.project.data.title}</b><span>Detector contest</span></td><td class="c-size">{slot.project.data.unit_total == null ? slot.project.data.unit : `${slot.project.data.unit_total} ${slot.project.data.unit ?? ""}`}</td><td colspan={5}>{contestPhase(slot.project, slot.strip, at)} · <ContestClose strip={slot.strip} at={at} />{!slot.strip && <> — Round information is unavailable.</>}</td><td class="c-join"><a class="btn btn-outline btn-sm" href={contestUrl(slot.project.id)}>View contest</a></td></tr>) : inPreparation.map(project => <tr class="row sci"><td class="c-name"><b>{project.title}</b><span>{project.opener}</span></td><td class="sci-cell" colspan={6}>{project.stamp}</td><td class="c-join" /></tr>)}</tbody></table></div></section>
    <section class="section wrap" style="padding-top:0" aria-labelledby="nowH"><div class="sec-head"><h2 id="nowH" class="h2-live">The last 24 hours <GreenFireball /></h2><span class="lead">Accepted work, hour by hour</span></div>
      <div class="now-grid"><StackChart hours={hours} at={at} /><div><h3 class="sr-only">Latest events</h3><ul class="feed" id="feed" aria-live="off">{feed?.map(entry => <li><span class="ev-time">{age(entry.at, at)}</span><span><span class="ev-head">{entry.title}</span> <span class="ev-ids mono">· {entry.text}</span></span></li>)}</ul>
        {feed === null ? <NA text={gap} /> : feed.length === 0 ? <NA text="Nothing accepted yet." /> : null}<p class="asof mono">as of {time(at)}</p></div></div></section>
    <section class="section wrap" style="padding-top:0" aria-labelledby="numH"><div class="sec-head"><h2 id="numH">In numbers</h2><Arrow href="/analytics">All charts</Arrow></div><div class="num-grid">
      <DailyChart hours={hours} at={at} /><figure class="num-fig"><h3>Every candidate so far has an ordinary explanation.</h3><p class="sub">Checked sky candidates, by explanation</p><Fill style="min-height:206px" /></figure>
    </div></section><People boards={boards} />
    <section class="section band" aria-labelledby="nextH"><div class="wrap"><h2 class="h2" id="nextH">What comes next, and how to help</h2><div class="band-grid"><div><h3>Next</h3><div class="next-cols">
      {[["Collections", ["GEIPAN, France", "Library and Archives Canada", "Norway", "Sweden"]], ["The search", ["Radio-telescope archives", "Arecibo asteroid radar", "Weather radar", "3I/ATLAS"]], ["The record", ["Tagging", "An Algorand stamp for every event", "The timeline and the map of connections"]]].map(([title, items]) => <div><h4>{title}</h4><ul>{(items as string[]).map(item => <li>{item}</li>)}</ul></div>)}
    </div></div><SupportBlock list={supporters} /></div></div></section>
    <script defer src="/assets/static-pages/v2/pages.js" /><script defer src="/assets/home/v1/shelf.js" />
  </Shell>}`, 200, { "Cache-Control": person ? "private, no-store" : "private, no-cache" });
}

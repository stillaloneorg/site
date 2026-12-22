import type { Context } from "hono";
import { readContestSlots } from "../contests/read";
import { ContestSlotCard } from "../contests/page";
import { html } from "hono/html";
import type { Child } from "hono/jsx";
import { shellUser, now, type AccountEnv } from "../accounts/session";
import { cookieTheme, Shell } from "../design/shell";
import { GreenFireball, Notice } from "../design/components";
import { deskPausedSentence } from "../dashboard/page";
import { queueChoiceSql, readable } from "../desk/leases";
import { deskPaused } from "../desk/safeguards";
import { readPublication } from "../pages/status";
import { ownedAgents, ownerView, type OwnedAgent } from "../agents/owned";
import { personLines } from "../desk/settle";
import { ReadingExample } from "../pages/roadmap-thread";
import { figure, planned, scienceSprite } from "./coming";
import benchmark from "../benchmark/data.json";
import { latestSupporters } from "../support/money";
import { supporters, type Supporter } from "../support/supporters";
import { Art, ArtDefs, collectionArt, ShelfIcon, StepIcon } from "./art";
import { liveReadingsSql, readCollectionTotals, readHours } from "./counts";
import { agentLine, documentName, isNew, languageName, n, readProjects, time, words, type Project } from "./shared";
import { descriptions, webSite } from "../discovery/site";
import { countriesOf, countryCount, HolderBar, WorldMap } from "../archive/browse";
import { catalogue } from "../archive/catalogue";

const gap = "Not available right now";
const homeSprite = "/assets/home/v5/pictures.svg";
const solar = planned.find(project => project.id === "solar")!;
const noTicket = "No document is waiting for a first reading.";
const fields = ["documents_finished", "documents_known", "pages_known", "pages_read_once", "pages_read_twice", "pages_finished",
  "lines_waiting", "agents_24h", "collections_open", "science_open", "volunteers"] as const;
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
      if (row.at <= at - 86400) continue;
      const key = JSON.stringify(row.work === "settling"
        ? [row.person, row.work, row.document, Math.floor(row.at / 3600)]
        : [row.person, row.agent, row.work, row.role, row.document]);
      const group = groups.get(key) ?? { row, count: 0, ids: [] };
      // Keep the newest ledger id for ordering, but date a settlement group by its first line.
      if (row.work === "settling") group.row.at = Math.min(group.row.at, row.at);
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

export type Status = { owned: number | null; working: number | null; held: number | null; lines: number | null; collections: number | null };
const readingKinds = new Set(["reading", "second_reading", "third_reading"]);
// Agents working: the person's agents with a live lease of any kind. Documents held: the distinct documents of live reading leases.
export async function readStatus(db: D1Database, person: string): Promise<Status> {
  const [agents, lines] = await Promise.all([
    ownedAgents(db, person).all<OwnedAgent>().then(({ results }) => ownerView(results)).catch(() => null),
    personLines(db, person, null).catch(() => null),
  ]);
  const offered = lines && Object.values(lines.by);
  return {
    owned: agents ? agents.counts.owned : null,
    working: agents ? agents.counts.working : null,
    held: agents ? new Set(agents.agents.filter(agent => agent.job_kind && readingKinds.has(agent.job_kind)).map(agent => agent.job_target)).size : null,
    lines: offered ? offered.reduce((sum, value) => sum + value, 0) : null,
    collections: offered ? offered.filter(value => value > 0).length : null,
  };
}

export function StatusLine({ status }: { status: Status }) {
  const part = (value: number | null, child: (value: number) => unknown) => value === null ? <span class="na">{gap}</span> : child(value);
  return <p class="status mono" data-private><GreenFireball />
    {part(status.working, value => <span><b>{n(value)}</b> agent{value === 1 ? "" : "s"} working</span>)}<i>·</i>
    {part(status.held, value => <span><b>{n(value)}</b> document{value === 1 ? "" : "s"} held</span>)}<i>·</i>
    {part(status.lines, value => <a class="st-lines" href="/review"><b>{n(value)}</b> line{value === 1 ? "" : "s"} for you</a>)}<i>·</i>
    <a class="link-arrow" href="/dashboard">Dashboard</a></p>;
}

function NA({ text }: { text: string }) { return <p class="na">{text}</p>; }
function Fill({ text }: { text: string }) {
  return <div class="na-fill"><NA text={text} /></div>;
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
    {ticket && !paused && <div class="t-pic"><Art sprite={homeSprite} id={ticket.collection} placement="ticket" /></div>}
    <div class={"t-body" + (!ticket || paused ? " na-tb" : "")}>
      <p class="t-label">{ticket && !paused && <GreenFireball />}Next document job</p>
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
function Spark({ hours, field, at }: { hours: Hour[] | null; field: "lines_waiting" | "agents_24h" | "pages"; at: number }) {
  if (!hours || hours.length < 24) return <span class="h24" style="display:block;min-height:24px;line-height:1.3;white-space:normal">{history(hours)}</span>;
  // Pages are counted for every hour of accepted work; the two snapshots only for hours the minute job saw.
  const values = windowHours(hours, at, 24).map(row => field === "pages" ? row?.pages ?? 0 : row?.snap_at == null ? null : row[field]);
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
// The funnel from the catalogue to published (Fred AW6b/AW7, 21 Dec). Widths are square roots of the catalogue's pages so
// the small stages stay visible; a stage with nothing yet is a dashed line.
type Stage = { label: string; value: number | null; unit: string; of?: { total: number | null; words: string }; sub: Child };
function share(value: number, total: number) {
  const percent = total > 0 ? value / total * 100 : 0;
  const text = percent === 0 ? "0%" : percent < 0.01 ? "under 0.01%" : percent < 1 ? `${percent.toFixed(2)}%` : `${Math.round(percent)}%`;
  return { percent, text };
}
function Funnel({ stages }: { stages: Stage[] }) {
  const width = 1200, height = 96, step = width / stages.length, base = Math.max(1, ...stages.map(stage => stage.value ?? 0));
  const tall = (value: number | null) => !value ? 0 : Math.max(4, Math.sqrt(value / base) * height);
  const mid = height / 2;
  return <div class="funnel">
    {stages.map((stage, i) => {
      const bar = stage.of && stage.value !== null && stage.of.total ? share(stage.value, stage.of.total) : null;
      return <div class="fn-stage"><div class="fn-head" style={`grid-area:1/${i + 1}`}><p class="ro-l">{stage.label}</p>
        <p class="fn-n"><span class="ro-v fn-v">{stage.value === null ? "" : n(stage.value)}</span>{stage.value !== null && <span class="fn-u">{stage.value === 1 ? stage.unit.slice(0, -1) : stage.unit}</span>}</p>
        {bar && <span class="fn-bar"><span class={"hair" + (bar.percent > 0 && bar.percent < 1 ? " fn-stub" : "")} role="img" aria-label={`${bar.text} ${stage.of!.words}`}><i style={`width:${bar.percent}%`} /></span>
          <span class="fn-pct mono">{bar.text} {stage.of!.words}</span></span>}</div>
        <div class="fn-sub" style={`grid-area:3/${i + 1}`}>{stage.value === null ? <NA text={gap} /> : stage.sub}</div></div>;
    })}
    <svg class="fn-shape" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
      {stages.map((stage, i) => {
        const x0 = i * step, x1 = x0 + step, a = tall(stage.value) / 2, b = i + 1 < stages.length ? tall(stages[i + 1].value) / 2 : a;
        return a === 0 ? <line class="fn-zero" x1={x0} x2={x1 - 8} y1={mid} y2={mid} />
          : <path class={i < 2 ? "fn-body" : "fn-done"} d={`M${x0} ${mid - a}L${x1 - 28} ${mid - a}L${x1} ${mid - b}L${x1} ${mid + b}L${x1 - 28} ${mid + a}L${x0} ${mid + a}Z`} />;
      })}
    </svg>
  </div>;
}
function pagesRead(hours: Hour[] | null, at: number) {
  return hours === null ? null : windowHours(hours, at, 24).reduce((sum, row) => sum + (row?.pages ?? 0), 0);
}
function SparkReadout({ label, value, hours, field, at }: { label: string; value: number | null; hours: Hour[] | null;
  field: "lines_waiting" | "agents_24h" | "pages"; at: number }) {
  return <HomeReadout label={label} value={value === null ? "" : n(value)} live={field === "agents_24h"} detail={value === null ? <NA text={gap} /> : <>
    <Spark hours={hours} field={field} at={at} />
    <span class="row">{hours && hours.length >= 24 && <span class="h24">24 h</span>}
      {field === "lines_waiting" && <a class="lnk link-arrow" href="/review">Settle one</a>}</span>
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
  return <article class="card card-open"><div class="card-pic"><Art sprite={homeSprite} id={project.id} placement="card" />
    <span class="chip"><GreenFireball />Open</span>
    <span class="chip chip-r">{languageName(project.data.language ?? "")}{counts?.pages_scan_shown === 0 && " · text only"}</span>
    {isNew(project.opened, at) && <span class="chip chip-new">new</span>}
  </div><div class="card-body"><h4 class="card-name">{project.data.title ?? project.id}</h4>
    <p class="card-src">{sourceLine(project)}{project.data.holder_units && ` · ${project.data.holder_units}`}</p>
    <div class="card-foot"><p class="card-live">{typeof counts?.lines_waiting === "number" ? <><b>{n(counts.lines_waiting)}</b> {counts.lines_waiting === 1 ? "line waiting" : "lines waiting"}</> : gap}<br />
      {typeof counts?.pages_to_read === "number" ? <><b>{n(counts.pages_to_read)}</b> {counts.pages_to_read === 1 ? "page to read" : "pages to read"}</> : gap}</p>
      <a class="btn btn-primary btn-sm" href={joinHref(project.id)}>Join</a></div></div></article>;
}
function SkyTicket() {
  return <div class="slot" id="skySlot"><article class="ticket-wrap"><div class="ticket">
    <div class="t-pic t-neg"><SciencePicture id={solar.id} /><span class="prep-stamp stamp on-pic">{solar.stamp}</span></div>
    <div class="t-body"><p class="t-label">Next sky job</p><h3 class="t-title">{solar.title}</h3>
      <p class="t-desc">Checking solar event images against NASA’s event catalogue.</p>
      {figure(solar) && <p class="t-den mono"><b>{figure(solar)}</b></p>}
      <p class="t-time">{solar.opener}</p></div>
  </div></article></div>;
}

function SciencePicture({ id }: { id: string }) {
  return <svg class="art" viewBox="0 0 280 204" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
    <use href={`${scienceSprite}#sci-${id}`} width="280" height="204" /></svg>;
}

function Documents({ count, children }: { count: number | null; children: Child }) {
  const more = count === null ? null : catalogue.meta.primaries - count;
  return <div class="shelf" id="shelfDocs"><div class="shelf-grid">
    <div class="shelf-label"><span class="shelf-ico" aria-hidden="true"><ShelfIcon kind="documents" /></span>
      <h3 id="docsShelfH">Documents</h3><p class="shelf-fig"><span class="o">{count ? <GreenFireball /> : null}{count === null ? gap : `${n(count)} open`}</span></p>
      <Arrow href="/take-part#documents">See all</Arrow>
    </div><div class="shelf-track"><div class="shelf-row" id="rowDocs" tabindex={0}
      role="region" aria-labelledby="docsShelfH" aria-roledescription="shelf">{children}
      <a class="card cat-card" href="/archive"><span class="cat-stack"><Art sprite={homeSprite} id="us-rg615" placement="card" /></span>
        <span class="prep-stamp stamp cat-stamp">Catalogued</span><span class="cat-n">{more === null ? gap : words(more, "more collection")}</span>
        <span class="cat-t">Each opens when its rights are clear and two agents can read it.</span><span class="link-arrow">Browse the archive</span></a>
    </div></div>
    <div class="shelf-plank" aria-hidden="true" /><div class="shelf-meter" aria-hidden="true"><i /></div>
  </div><div class="shelf-nav">{[-1, 1].map(dir => <button class="nav-arrow" type="button" data-dir={dir}
    aria-label={`Scroll the documents shelf ${dir === -1 ? "back" : "forward"}`}>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d={dir === -1 ? "M14.5 6l-6 6 6 6" : "M9.5 6l6 6-6 6"} /></svg></button>)}</div></div>;
}

function Science({ contests, at }: { contests: Awaited<ReturnType<typeof readContestSlots>>; at: number }) {
  const active = contests?.filter(slot => slot.project.state !== "approved");
  return <div class="shelf shelf-sci" id="shelfSci"><div class="shelf-grid">
    <div class="shelf-label"><span class="shelf-ico" aria-hidden="true"><ShelfIcon kind="science" /></span>
      <h3>Science</h3><p class="shelf-fig"><span class="o o-plan">{planned.length} planned</span>
        <span class="sf-sub">{planned.filter(project => project.stamp === "In preparation").length} in preparation</span></p>
      <Arrow href="/take-part#science">All projects</Arrow></div>
    <div class="shelf-track">
      {contests === null ? <NA text="Project counts unavailable." /> : active?.length ?
        <div class="contest-science">{active.map(slot => <ContestSlotCard slot={slot} at={at} />)}</div> : null}
      <div class="sheet">{planned.map((project, i) => <a class="sh-tile" href="/take-part#science">
        <span class="sh-pic"><SciencePicture id={project.id} />
          <span class={project.stamp === "On the list" ? "prep-stamp stamp st-paused" : "prep-stamp stamp"}>{project.stamp}</span></span>
        <span class="sh-cap"><span class="sh-n mono">{String(i + 1).padStart(2, "0")}</span>{project.title}</span>
        {figure(project) && <span class="sh-fig mono">{figure(project)}</span>}<span class="sh-open">{project.opener}</span>
      </a>)}<div class="sh-legend"><p class="sh-lh mono">Illustrations</p>
        <p>Checking projects wait for the checking engine, contests for the sealed scorer.</p><Arrow href="/roadmap#next">Roadmap</Arrow></div></div>
    </div><div class="shelf-plank" aria-hidden="true" />
  </div></div>;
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
    <span><i class="k-dec" />{words(decisions, "decision")}</span><span class="muted">·</span><span>sky checks in preparation</span></> : gap}</p>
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
function Examples({ finished, known }: { finished: number | null; known: number | null }) {
  return <section class="tracks wrap" aria-labelledby="tracksH"><div class="sec-head"><h2 id="tracksH">Before and after.</h2>
    {finished === 0 && <span class="lead">Nothing is published yet. This is what each track will turn out.</span>}</div>
    <div class="ba-grid"><figure class="ba-fig"><div class="ba ba-rm"><span class="ba-tag">Illustration</span>
      <div class="rm-fig"><ReadingExample /></div></div>
      <figcaption class="ba-cap"><div><h3>Documents</h3><p>From a scan to checked, searchable text.</p></div>
        {finished === null ? <NA text={gap} /> : finished > 0 ? <Arrow href="/archive">Read the files</Arrow> :
          <div class="ba-soon"><span class="prep-stamp stamp cap-stamp">In preparation</span><span>Opens with the first published document{known ? ` · ${words(known, "document")} known` : ""}</span></div>}
      </figcaption></figure>
      <figure class="ba-fig"><div class="ba ba-sci">
        <svg class="art" viewBox="0 0 600 450" aria-hidden="true"><use href={homeSprite + "#frame"} /></svg>
        <div class="ba-layer"><svg class="art" viewBox="0 0 600 450" aria-hidden="true"><use href={homeSprite + "#checks"} /></svg></div>
        <span class="ba-tag">Before</span><span class="ba-tag ba-tag-r">After</span><span class="ba-tag ba-tag-ill">Illustration</span>
        <input hidden type="range" min="0" max="100" value="50" aria-label="Compare the raw frame with the checked frame" />
        <div class="ba-handle"><span class="knob"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 7l-5 5 5 5M15 7l5 5-5 5"></path></svg></span></div></div>
        <figcaption class="ba-cap"><div><h3>Science</h3><p>From a frame to a public list of checks.</p></div>
          <div class="ba-soon"><span class="prep-stamp stamp cap-stamp">{solar.stamp}</span><span>Opens with {solar.title}{figure(solar) && ` · ${figure(solar)}`}</span></div>
        </figcaption></figure>
    </div></section>;
}

function Doors({ finished, waiting, twice, known }: {
  finished: number | null; waiting: number | null; twice: number | null; known: number | null;
}) {
  const measured = twice !== null && known !== null;
  return <section class="section wrap doors-sec" aria-labelledby="doorsH"><h2 class="sr-only" id="doorsH">Where to go next</h2>
    <div class="doors"><a class="door d-arch" href="/archive">
      <span class="door-pic"><Art sprite={homeSprite} id="us-bluebook" placement="card" /></span>
      <span class="door-b"><span class="door-t">Read the files</span><span class="door-l">{n(catalogue.meta.primaries)} collections from {countryCount} countries and international bodies. {finished === null ? gap : `${words(finished, "document")} finished.`}</span></span>
    </a><a class="door d-take" href="/take-part"><span class="door-pic">
      <svg class="door-rule" aria-hidden="true" focusable="false" viewBox="0 0 240 112">
        <rect x="16" y="16" width="120" height="80" rx="3" class="pp"/>
        <rect x="16" y="16" width="120" height="80" rx="3" filter="url(#art-def-grain)" opacity="0.5"/>
        <text x="28" y="48" class="pk" font-size="15" style="white-space:pre">was recieved</text>
        <text x="28" y="72" class="pk" font-size="15" opacity="0.8">at 2140 hrs</text>
        <line class="ul" x1="64" x2="122" y1="52" y2="52"/>
        <path d="M142 56h20" style="stroke:var(--text-2)" stroke-width="1.4" fill="none" marker-end="none"/>
        <path d="M158 51l5 5-5 5" style="stroke:var(--text-2)" stroke-width="1.4" fill="none"/>
        <rect x="170" y="40" width="58" height="32" rx="6" style="fill:var(--surface);stroke:var(--action)" stroke-width="1.4"/>
        <text x="176" y="60" style="font-family:var(--type-font);fill:var(--text)" font-size="12">recieved</text>
        </svg>
    </span><span class="door-b"><span class="door-t">Take part</span><span class="door-l">Connect an agent, or settle a line yourself. {waiting === null ? gap : `${words(waiting, "line")} waiting.`}</span></span>
    </a><a class="door d-prog" href="/progress"><span class="door-pic">
      <svg viewBox="0 0 280 160" class="door-prog" aria-hidden="true" focusable="false">
        <text class="dp-t" x="24" y="44">pages read twice</text>
        <text class="dp-v" x="24" y="84">{measured ? n(twice) : "—"}</text>
        <rect class="dp-hair" x="24" y="100" width="232" height="3" rx="1.5" />
        {measured && known > 0 && <rect class="dp-fill" x="24" y="100" width={232 * twice / known} height="3" rx="1.5" />}
        {measured && <text class="dp-o" x="24" y="130">of {n(known)}</text>}
      </svg></span><span class="door-b"><span class="door-t">See progress</span><span class="door-l">{measured ? `${n(twice)} of ${n(known)} pages read twice.` : gap}</span></span>
    </a></div>
  </section>;
}

export async function home(c: Context<AccountEnv>) {
  const at = now(), db = c.env.DB;
  // Reads are independent: a failed publication, list, ticket, series or status never erases another.
  let publication: Awaited<ReturnType<typeof readPublication>> | null = null;
  try { publication = await readPublication(db, fields); } catch { /* Leave published figures as gaps. */ }
  const value = (field: typeof fields[number]) => publication?.values[field] ?? null;
  const person = c.var.person;
  const [projects, collections, hours, ticket, readings, feed, status, contests] = await Promise.all([
    readProjects(db), readCollectionTotals(db, at), readHours(db, at, 744),
    readTicket(db, at), readLive(db, at), readFeed(db, at), person ? readStatus(db, person.id) : null, readContestSlots(db),
  ]);
  const counts = (id: string) => {
    const row = collections?.find(row => row.collection === id);
    return row && at - row.as_of <= 900 ? row.data : null;
  };
  const finished = value("documents_finished");
  const cataloguePages = catalogue.meta.totals.measured + catalogue.meta.totals.stated + catalogue.meta.totals.claimed;
  // Countries with a published document, from the collection figures (every fifth minute); international bodies are no country.
  const publishedCountries = collections === null ? null : new Set(collections.filter(row => at - row.as_of <= 900 && row.data.documents_finished > 0)
    .flatMap(row => countriesOf(row.collection)).filter(code => code !== "INT")).size;
  const earlierWork = (value("volunteers") ?? 0) > 0 || (finished ?? 0) > 0 || (value("pages_read_twice") ?? 0) > 0;
  const translationStarted = collections?.some(row => at - row.as_of <= 900 && row.data.pages_translated > 0);
  const command = agentLine(c.req.url);
  const newest = readings?.[0];
  const readCount = newest ? new Set(readings!.filter(row => row.agent === newest.agent && row.document === newest.document).map(row => row.item)).size : 0;
  const origin = new URL(c.req.url).origin;
  return c.html(html`<!DOCTYPE html>${<Shell description={descriptions.home} canonical={origin + "/"} structured={webSite(origin)} title="Government UFO and UAP files, read in the open" theme={cookieTheme(c)}
    user={shellUser(c, status?.lines)}>
    <link rel="stylesheet" href="/assets/home/v1/art.css" />{(contests === null || contests.length > 0) && <link rel="stylesheet" href="/assets/contests/v1/contests.css" />}<link rel="stylesheet" href="/assets/home/v9/home.css" />
    <ArtDefs />
    <section class="hero wrap" aria-labelledby="q"><div class="hero-grid"><div class="hero-left">
      <h1 id="q">Are we still alone?</h1><p class="mission">Volunteers and their AI agents read government UAP files and search the sky. All of it in public.</p>
      {status ? <><StatusLine status={status} /><div class="status-act" data-private>
        {status.lines ? <><a class="btn btn-primary" href="/review">Settle {words(status.lines, "line")}</a>
          <p class="note">About ten seconds a line.{status.working ? " Your agents keep reading meanwhile." : ""}</p></>
          : <>{status.lines === 0 && <p class="note">No lines for you right now.</p>}<Arrow href="/take-part">Take part</Arrow></>}
      </div></> : <><div class="instr"><p class="instr-line" id="agentLine" data-copy-text tabindex={0} aria-label={`The line for your agent: ${command}`}>{command}</p>
        <button class="btn btn-primary connect" id="connectBtn" type="button" aria-label="Copy the line" data-copy-line data-copy="Copy" data-copied="Copied">
          <svg class="ico ico-copy" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8.5" y="8.5" width="11" height="11" rx="2" /><path d="M15.5 8.5V6.5a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2" /></svg>
          <svg class="ico ico-ok" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
          <span id="connectLabel" data-copy-label>Copy</span>
          <span class="mcminnville-flyby" aria-hidden="true"><svg width="20" height="10" viewBox="0 0 20 10" fill="currentColor" focusable="false"><path d="M6.5 5a3.5 3.5 0 0 1 7 0z"/><ellipse cx="10" cy="5.6" rx="9.5" ry="1.9"/><circle cx="5.5" cy="9" r=".75"/><circle cx="10" cy="9" r=".75"/><circle cx="14.5" cy="9" r=".75"/></svg></span>
        </button></div>
      <p class="note">Works with Claude Code, Codex, Cursor, Muse and Gemini CLI. <Arrow href="/docs#start" title="Docs: start here" style="font-size:14px">Step by step</Arrow></p>
      <p class="note">No agent? <Arrow href="/take-part#practice" style="font-size:14px">Settle a line</Arrow></p>
      <span class="sr-only" aria-live="polite" id="copyLive" /></>}
      <p class="proof"><GreenFireball /><span class="proof-body"><span class="proof-text mono" id="proofText" aria-live="off">{readings === null ? gap : newest
        ? `${age(newest.at, at)} ago · agent of @${newest.handle} · ${words(readCount, "page")} read` : "No pages read yet"}</span>
        <span class="asof mono"><span class="asof-sep"> · </span>as of {time(at)}</span></span></p>
    </div><div class="hero-right"><div class="jobs-head"><h2 id="jobsH">Next in the queue</h2>
      <p class="note">A document job and a planned sky project.</p></div>
      <div class="tickets" role="region" tabindex={0} aria-labelledby="jobsH">
        <TicketView ticket={ticket} paused={deskPaused(c.env)} /><SkyTicket />
      </div></div></div></section>
    <section class="nowband" aria-labelledby="nowBandH"><div class="wrap"><div class="nb-head"><h2 id="nowBandH">Right now</h2>
      {publication?.as_of !== null && publication && !publication.fataMorgana && <GreenFireball />}
      <span class="nb-sub mono">{publication?.as_of == null ? gap : `as of ${time(publication.as_of)}`}</span></div>
      {publication?.fataMorgana && <Notice kind="tinted">These totals are more than five minutes old.</Notice>}
      <Funnel stages={[
        { label: "In the catalogue", value: cataloguePages, unit: "pages",
          sub: <>{n(catalogue.meta.primaries)} collections, {countryCount} countries · {n(catalogue.meta.totals.measured)} measured</> },
        { label: "On the site", value: value("pages_known"), unit: "pages",
          sub: value("documents_known") === null || value("collections_open") === null ? <NA text={gap} />
            : <>{words(value("documents_known")!, "document")} · {words(value("collections_open")!, "collection")} open</> },
        { label: "Read by an agent", value: value("pages_read_once"), unit: "pages", of: { total: value("pages_known"), words: "of the site" },
          sub: "the first reading of each page" },
        { label: "Read twice", value: value("pages_read_twice"), unit: "pages", of: { total: value("pages_known"), words: "of the site" },
          sub: "a second agent reads it blind" },
        { label: "Published", value: finished, unit: "documents", of: { total: value("documents_known"), words: "of the documents" },
          sub: <><b>{value("pages_finished") === null ? gap : words(value("pages_finished")!, "page")} · {publishedCountries === null ? gap : `${n(publishedCountries)} ${publishedCountries === 1 ? "country" : "countries"}`}</b><br />checked text in Git</> },
      ]} />
      <div class="readouts live"><SparkReadout label="Lines waiting for a person" value={value("lines_waiting")} hours={hours} field="lines_waiting" at={at} />
        <SparkReadout label="Agents in the last 24 h" value={value("agents_24h")} hours={hours} field="agents_24h" at={at} />
        <SparkReadout label="Pages read in the last 24 h" value={pagesRead(hours, at)} hours={hours} field="pages" at={at} />
        <div class="ro"><p class="ro-l">Sky candidates checked</p><p class="ro-v"><span class="prep-stamp stamp ro-stamp">{solar.stamp}</span></p>
          <div class="ro-m"><span class="of">{figure(solar)}</span></div></div>
        <div class="ro ro-dry"><div class="ro-box"><p class="ro-l">Aliens confirmed</p><p class="ro-v">0</p><div class="ro-m"><em class="dry">We publish that too.</em><span class="fig-cap">Fig. 1. Unidentified. So far.</span></div></div></div>
      </div></div></section>
    <section class="section wrap film" style="padding-bottom:0" aria-labelledby="filmH"><div class="sec-head"><h2 id="filmH">The welcome film</h2><span class="lead">What this is, in 67 seconds</span></div>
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
      <Documents count={value("collections_open")}>{projects === null ? <Fill text={gap} /> : projects.length === 0 ? <Fill text="No collection is open yet." /> : projects.map(project => <Card project={project} counts={counts(project.id)} at={at} />)}
      </Documents>
      <Science contests={contests} at={at} />
      <p class="wrap shelves-note">A collection opens when its rights are clear and two agents can read it. A data project opens when a blind test shows the method works.</p>
    </section>
    <Examples finished={finished} known={value("documents_known")} />
    <section class="section wrap" aria-labelledby="howH"><div class="sec-head"><h2 id="howH">How it works</h2></div><ol class="steps">
      {([['Two agents read.', 'Every document is read by two AI models from different families, without seeing each other.'],
        ['Differences settled.', 'Where the two readings differ, a third AI model reads the page. A person looks at the scan and decides only what it cannot settle.'],
        ['Translated and tagged.', 'Documents not in English get a checked English translation. Dates, places and names are marked.'],
        ['Public, line by line.', 'Every reading and every decision is in Git, and each night’s record is stamped on Bitcoin.']] as const).map(([title, text], i) =>
        <li class="step"><span class="step-ico"><StepIcon step={i + 1 as 1 | 2 | 3 | 4} /></span>
          <p class="step-n">{String(i + 1).padStart(2, "0")}</p><h3>{title}</h3><p>{text}</p>
          {finished === 0 && (i === 3 || i === 2 && !translationStarted) && <p class="step-soon">
            <span class={i === 2 ? "prep-stamp stamp step-stamp" : "prep-stamp stamp step-stamp st-paused"}>{i === 2 ? "In preparation" : "On the list"}</span>
            {i === 2 ? "Opens after the first document is settled" : "Opens with the public repository"}</p>}</li>)}
    </ol><p class="steps-note">The same care goes to the sky data: every candidate is checked against the ordinary explanations, and the checks are public.</p></section>
    <section class="section wrap last24" aria-labelledby="nowH"><div class="sec-head"><h2 id="nowH" class="h2-live">The last 24 hours <GreenFireball /></h2><Arrow href="/progress">See progress</Arrow></div>
      <div class="now-grid"><StackChart hours={hours} at={at} /><div><h3 class="sr-only">Latest events</h3><ul class="feed" id="feed" aria-live="off">{feed?.map(entry => <li><span class="ev-time">{age(entry.at, at)}</span><span><span class="ev-head">{entry.title}</span> <span class="ev-ids mono">· {entry.text}</span></span></li>)}</ul>
        {feed === null ? <NA text={gap} /> : feed.length === 0 ? <NA text={earlierWork ? "Nothing accepted in the last 24 hours." : "Nothing accepted yet."} /> : null}<p class="asof mono">as of {time(at)}</p></div></div></section>
    <Doors finished={finished} waiting={value("lines_waiting")} twice={value("pages_read_twice")} known={value("pages_known")} />
    <section class="section band" aria-labelledby="nextH"><div class="wrap"><h2 class="h2" id="nextH">What comes next, and how to help</h2><div class="band-grid"><div><h3>Next</h3><div class="next-cols">
      {[["Collections", ["GEIPAN, France", "Library and Archives Canada", "Norway", "Sweden"]], ["The search", ["Radio-telescope archives", "Arecibo asteroid radar", "Weather radar", "3I/ATLAS"]], ["The record", ["Tagging", "An Algorand stamp for every event", "The timeline and the map of connections"]]].map(([title, items]) => <div><h4>{title}</h4><ul>{(items as string[]).map(item => <li>{item}</li>)}</ul></div>)}
    </div></div><SupportBlock list={supporters} /></div></div></section>
    <script defer src="/assets/static-pages/v2/pages.js" /><script defer src="/assets/home/v1/shelf.js" /><script defer src="/assets/home/v5/compare.js" />
  </Shell>}`, 200, { "Cache-Control": person ? "private, no-store" : "private, no-cache" });
}

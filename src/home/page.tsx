import type { Context } from "hono";
import { readContestSlots } from "../contests/read";
import { ContestSlotCard } from "../contests/page";
import { html } from "hono/html";
import type { Child } from "hono/jsx";
import { shellUser, now, type AccountEnv } from "../accounts/session";
import { cookieTheme, Shell } from "../design/shell";
import { GreenFireball, Notice } from "../design/components";
import { queueChoiceSql, readable } from "../desk/leases";
import { waitsForRecut } from "../desk/recut";
import { readPublication, utc } from "../pages/status";
import { itAsks, whichApp, worksWith } from "../agents/line";
import { ownedAgents, ownerView, type OwnedAgent } from "../agents/owned";
import { personLines } from "../desk/settle";
import { ReadingExample } from "../pages/roadmap-thread";
import { figure, planned, scienceSprite } from "./coming";
import { latestSupporters } from "../support/money";
import { supporters, type Supporter } from "../support/supporters";
import { Art, ArtDefs, collectionArt, ShelfIcon } from "./art";
import { readCollectionTotals, readHours } from "./counts";
import { Lamp } from "./lamp";
import { agentLine, documentName, isNew, languageName, n, readProjects, time, words, type Project } from "./shared";
import { descriptions, webSite } from "../discovery/site";
import { countriesOf, countryCount, entriesLeft, HolderBar, WorldMap } from "../archive/browse";
import { catalogue } from "../archive/catalogue";
import { path as archivePath } from "../archive/collection";

const gap = "Not available right now";
// The paragraph under the headline: one place for its words, laid out for 8 to 26 of them.
export const homeLead = "You’ve seen the documentaries. Now open the files. Volunteers’ AI agents turn old government UFO scans into text anyone can search.";
const homeSprite = "/assets/home/v5/pictures.svg";
const solar = planned.find(project => project.id === "solar")!;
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
type FeedRow = { id: number; at: number; person: string; agent: string | null; work: string; role: string;
  document: string; handle: string; settled: number };
type FeedEntry = { id: number; at: number; title: string; text: string };
let ticketKeep: Keep<Ticket | null> | null = null;
let feedKeep: Keep<FeedEntry[]> | null = null;
export function clearHomeKept() {
  ticketKeep = null;
  feedKeep = null;
}
function hit<T>(kept: Keep<T> | null, db: D1Database, at: number): kept is Keep<T> {
  return kept !== null && kept.db === db && at >= kept.at && at - kept.at < 60;
}
// Take part's document waiting for its first reading; Home no longer shows it (Fred MF1d).
export async function readTicket(db: D1Database, at: number): Promise<Ticket | null | undefined> {
  if (hit(ticketKeep, db, at)) return ticketKeep.value;
  try {
    const choice = await db.prepare(queueChoiceSql).bind(at, null, null).first<{ collection: string; document: string }>();
    let value: Ticket | null = null;
    if (choice) {
      const pages = await db.prepare(`SELECT count(*) AS pages FROM units u
        WHERE u.document = ?1 AND u.state = 'not_started' AND ${readable}
          AND EXISTS (SELECT 1 FROM files f WHERE f.id = u.file AND f.cut_at IS NOT NULL)
          AND NOT ${waitsForRecut("?1")}`)
        .bind(choice.document).first<number>("pages");
      const project = await db.prepare("SELECT data FROM projects WHERE id = ?").bind(choice.collection).first<string>("data");
      value = { ...choice, pages: pages!, language: JSON.parse(project!).language };
    }
    ticketKeep = { db, at, value };
    return value;
  } catch { return undefined; }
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
// The first hour of the 24 that windowHours counts, the current one included.
const since = (at: number) => utc((Math.floor(at / 3600) - 23) * 3600);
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
    <span class="row">{hours && hours.length >= 24 && field !== "pages" && <span class="h24">24 h</span>}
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
    <span class="chip chip-r">{languageName(project.data.language ?? "")}{counts?.pages_known === 0 ? " · links only" : counts?.pages_scan_shown === 0 && " · text only"}</span>
    {isNew(project.opened, at) && <span class="chip chip-new">new</span>}
  </div><div class="card-body"><h4 class="card-name"><a href={archivePath(project.id)}>{project.data.title ?? project.id}</a></h4>
    <p class="card-src">{sourceLine(project)}{project.data.holder_units && ` · ${project.data.holder_units}`}</p>
    <div class="card-foot"><p class="card-live">{typeof counts?.lines_waiting === "number" ? <><b>{n(counts.lines_waiting)}</b> {counts.lines_waiting === 1 ? "line waiting" : "lines waiting"}</> : gap}<br />
      {typeof counts?.pages_to_read === "number" ? <><b>{n(counts.pages_to_read)}</b> {counts.pages_to_read === 1 ? "page to read" : "pages to read"}</> : gap}</p>
      <a class="btn btn-primary btn-sm" href={joinHref(project.id)}>Join</a></div></div></article>;
}
function SciencePicture({ id }: { id: string }) {
  return <svg class="art" viewBox="0 0 280 204" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
    <use href={`${scienceSprite}#sci-${id}`} width="280" height="204" /></svg>;
}

// The shelf shows the collections with the most pages to read, as Take part does; its full list is there.
const shelfSize = 12;
function Documents({ count, listed, children }: { count: number | null; listed: number; children: Child }) {
  const more = count === null ? null : entriesLeft;
  return <div class="shelf" id="shelfDocs"><div class="shelf-grid">
    <div class="shelf-label"><span class="shelf-ico" aria-hidden="true"><ShelfIcon kind="documents" /></span>
      <h3 id="docsShelfH">Documents</h3><p class="shelf-fig"><span class="o">{count ? <GreenFireball /> : null}{count === null ? gap : `${n(count)} open`}</span></p>
      {listed > shelfSize ? <Arrow href="/take-part?all=1#documents">Show all {n(listed)} collections</Arrow> : <Arrow href="/take-part#documents">See all</Arrow>}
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
        <p>Checking starts when the first project is approved. Contests wait for the sealed scorer.</p><Arrow href="/roadmap#next">Roadmap</Arrow></div></div>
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
      aria-label={hours ? `Accepted work per hour since ${since(at)}: ${words(pages, "page")} credited to agents, ${words(decisions, "decision")} by people` : gap}>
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

// What the site does, in three pictures (Fred HW3a). The page, its two readings of one blurred word and the words found are
// from the published document the first picture links to.
function Steps({ known, read, finished }: { known: number | null; read: number | null; finished: number | null }) {
  const count = (value: number | null, one: string, rest: string) =>
    value === null ? <NA text={gap} /> : <p class="hw-n">{n(value)} {value === 1 ? one : rest}</p>;
  return <section class="how" aria-labelledby="howH"><div class="wrap"><h2 id="howH">From an old scan to a page you can search</h2><ol>
    <li><a class="hw-pic hw-scan" href="/archive/us-bluebook/28929393/d009">
      <img src="/assets/home/v11/page.webp" alt="A typed page stamped Unclassified. A police officer feeding pigeons on 4 July 1947 sees five large discs in the air east of Portland." width="600" height="467" loading="lazy" decoding="async" />
      <span class="hw-tag">US Air Force, 1947</span></a>
      <h3>1. An old scan</h3><p>A real page from the files. You can look at it, but not search it.</p>
      {count(known === null || read === null ? null : known - read, "page is still waiting", "pages are still waiting")}</li>
    <li><div class="hw-pic hw-read">
      <img src="/assets/home/v11/strip.webp" alt="Four lines of that page, close up. One typed word is blurred." width="804" height="152" loading="lazy" decoding="async" />
      <span class="hw-slip"><span class="hw-who">First AI</span> <span>and <mark>fluttered</mark> in the air</span></span>
      <span class="hw-slip"><span class="hw-who">Second AI</span> <span>and <mark>flattered</mark> in the air</span></span>
      <span class="hw-slip hw-ok"><span class="hw-who">Third AI <i aria-hidden="true">✓</i></span> <span>and fluttered in the air</span></span></div>
      <h3>2. AI agents read it</h3><p>Two read it separately. Where they differ, a third one looks again, and if needed a person.</p>
      {count(read, "page read so far", "pages read so far")}</li>
    <li><a class="hw-pic hw-find" href="/archive?q=pigeons">
      <span class="hw-box"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5L21 21" /></svg><span class="sr-only">Search the archive for </span>pigeons<i /></span>
      <span class="hw-hit"><b>A sighting at Portland, Oregon</b> <span class="hw-src">4 July 1947 · Project Blue Book</span>
        <q>…the <mark>pigeons</mark> became quite excited over something and fluttered in the air… saw 5 large discs in the air east of Portland</q></span></a>
      <h3>3. Anyone can search it</h3><p>A policeman was feeding pigeons when he looked up. Now one word finds his report.</p>
      {count(finished, "document ready to search", "documents ready to search")}</li>
  </ol><p class="hw-note">Documents in other languages also get a checked English translation. Every reading and decision is public. <a class="fs-nb" href="/about#method">How it works</a></p></div></section>;
}

export async function home(c: Context<AccountEnv>) {
  const at = now(), db = c.env.DB;
  // Reads are independent: a failed publication, list, series or status never erases another.
  let publication: Awaited<ReturnType<typeof readPublication>> | null = null;
  try { publication = await readPublication(db, fields); } catch { /* Leave published figures as gaps. */ }
  const value = (field: typeof fields[number]) => publication?.values[field] ?? null;
  const person = c.var.person;
  const [projects, collections, hours, feed, status, contests] = await Promise.all([
    readProjects(db), readCollectionTotals(db, at), readHours(db, at, 744),
    readFeed(db, at), person ? readStatus(db, person.id) : null, readContestSlots(db),
  ]);
  const counts = (id: string) => {
    const row = collections?.find(row => row.collection === id);
    return row && at - row.as_of <= 900 ? row.data : null;
  };
  const shelf = [...projects ?? []].sort((a, b) => (counts(b.id)?.pages_to_read ?? 0) - (counts(a.id)?.pages_to_read ?? 0)).slice(0, shelfSize);
  const finished = value("documents_finished");
  const cataloguePages = catalogue.meta.totals.measured + catalogue.meta.totals.stated + catalogue.meta.totals.claimed;
  // Countries with a published document, from the collection figures (every fifth minute); international bodies are no country.
  const publishedCountries = collections === null ? null : new Set(collections.filter(row => at - row.as_of <= 900 && row.data.documents_finished > 0)
    .flatMap(row => countriesOf(row.collection)).filter(code => code !== "INT")).size;
  const earlierWork = (value("volunteers") ?? 0) > 0 || (finished ?? 0) > 0 || (value("pages_read_twice") ?? 0) > 0;
  const command = agentLine(c.req.url);
  const origin = new URL(c.req.url).origin;
  return c.html(html`<!DOCTYPE html>${<Shell description={descriptions.home} canonical={origin + "/"} structured={webSite(origin)} title="Government UFO and UAP files, read in the open" theme={cookieTheme(c)}
    user={shellUser(c, status?.lines)}>
    <link rel="stylesheet" href="/assets/home/v1/art.css" />{(contests === null || contests.length > 0) && <link rel="stylesheet" href="/assets/contests/v1/contests.css" />}<link rel="stylesheet" href="/assets/home/v11/home.css" />
    <ArtDefs />
    <section class="hero wrap" aria-labelledby="q"><div class="fs-words">
      <h1 id="q">Are we still alone?</h1><p class="fs-lead">{homeLead}</p>
      <div class="fs-cta"><div class="fs-act">
        <a class="btn btn-primary fs-join" id="joinBtn" href="/take-part">Join the search</a>
        <div class="fs-panel" id="joinPanel" role="region" aria-labelledby="joinBtn" hidden>
          <div class="fs-row"><h2>I have an AI agent</h2>
            <div class="instr"><p class="instr-line" id="agentLine" data-copy-text tabindex={0} aria-label={`The line for your agent: ${command}`}>{command}</p>
              <button class="btn btn-primary connect" type="button" aria-label="Copy the line" data-copy-line data-copy="Copy" data-copied="Copied">
                <span data-copy-label>Copy</span>
                <span class="mcminnville-flyby" aria-hidden="true"><svg width="20" height="10" viewBox="0 0 20 10" fill="currentColor" focusable="false"><path d="M6.5 5a3.5 3.5 0 0 1 7 0z"/><ellipse cx="10" cy="5.6" rx="9.5" ry="1.9"/><circle cx="5.5" cy="9" r=".75"/><circle cx="10" cy="9" r=".75"/><circle cx="14.5" cy="9" r=".75"/></svg></span>
              </button></div>
            <p class="fs-small"><span class="fs-phone">Copy it now, run it on your computer. </span>{worksWith} {whichApp} {itAsks} <a class="fs-nb" href="/docs#start">Step by step <span aria-hidden="true">→</span></a></p></div>
          <div class="fs-row fs-none"><h2>I don’t have one</h2><a class="btn btn-quiet" href="/take-part#practice">Try three practice lines</a>
            <p class="fs-small">Real lines come to people when three agents can’t agree.</p></div>
          <span class="sr-only" aria-live="polite" id="copyLive" /></div>
        <a class="fs-send" href="/archive">Read the files <span aria-hidden="true">→</span></a>
        <a class="fs-film" href="#vVideo"><svg viewBox="0 0 30 30" aria-hidden="true" focusable="false"><circle cx="15" cy="15" r="15" /><path d="M11.5 9L22.5 15L11.5 21z" /></svg>Watch the 1-minute film</a></div></div>
      {status && <div class="fs-mine" data-private><StatusLine status={status} />
        {status.lines ? <p><Arrow href="/review">Settle {words(status.lines, "line")}</Arrow> <span>About ten seconds a line.{status.working ? " Your agents keep reading meanwhile." : ""}</span></p>
          : status.lines === 0 && <p><span>No lines for you right now.</span></p>}</div>}
      <p class="fs-hope">If something is in there, this is how it gets found.</p>
    </div><Lamp /></section>
    <Steps known={value("pages_known")} read={value("pages_read_once")} finished={finished} />
    <section class="section wrap film" aria-labelledby="filmH"><div class="sec-head"><h2 id="filmH">The welcome film</h2><span class="lead">What this is, in 67 seconds</span></div>
      <a class="v-video" id="vVideo" href="https://www.youtube.com/watch?v=PUubltjigYo" data-film="PUubltjigYo" data-title="The welcome film" aria-label="Play the welcome film, 1 minute 7 seconds, from YouTube">
        <img src="/assets/home/v1/welcome-poster.webp" alt="" width="1280" height="720" loading="lazy" decoding="async" />
        <svg viewBox="0 0 640 360" aria-hidden="true" focusable="false"><circle class="vp-halo" cx="58" cy="306" r="32" /><g class="vp-btn"><circle cx="58" cy="306" r="30" fill="var(--surface)" fill-opacity=".94" /><path d="M49 291L73 306L49 321Z" fill="var(--text)" /></g></svg>
      </a><p class="v-cap" id="vCap"><span>1 min 07 s. Plays from YouTube after you press Play.</span></p>
    </section>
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
        <SparkReadout label={"Pages credited since " + since(at)} value={pagesRead(hours, at)} hours={hours} field="pages" at={at} />
        <div class="ro"><p class="ro-l">Sky candidates checked</p><p class="ro-v"><span class="prep-stamp stamp ro-stamp">{solar.stamp}</span></p>
          <div class="ro-m"><span class="of">{figure(solar)}</span></div></div>
        <div class="ro ro-dry"><div class="ro-box"><p class="ro-l">Aliens confirmed</p><p class="ro-v">0</p><div class="ro-m"><em class="dry">We publish that too.</em><span class="fig-cap">Fig. 1. Unidentified. So far.</span></div></div></div>
      </div></div></section>
    <section class="atlas wrap" aria-labelledby="atlasH"><div class="sec-head"><h2 id="atlasH">Where the files are.</h2></div>
      <div class="atlas-grid"><figure class="apanel" id="earthPanel"><div class="ap-head"><div><h3>The archive atlas</h3></div>
        <div class="ap-key" aria-hidden="true"><span><i class="k-open" />open now</span><span><i class="k-cat" />catalogued</span></div></div>
        <div class="ap-map"><WorldMap open={projects && projects.map(project => project.id)} /></div>
        <figcaption class="ap-strip"><span class="mono">{n(catalogue.meta.primaries)} collections · {countryCount} countries · international bodies · {value("collections_open") === null ? gap : `${n(value("collections_open")!)} open now`}</span>
          <a class="link-arrow" href="/archive">Browse the archive</a></figcaption></figure></div>
      <div class="holders"><div class="holders-head"><h3>Who holds the files</h3><p>Catalogued collections, by kind of holder</p></div><HolderBar /></div>
    </section>
    <section class="shelves" aria-labelledby="shelvesH"><div class="wrap shelves-head"><h2 id="shelvesH">Two shelves. Take anything down.</h2><p class="shelves-lead">{shelfLead(value("collections_open"), value("science_open"))}</p></div>
      <Documents count={value("collections_open")} listed={projects?.length ?? 0}>{projects === null ? <Fill text={gap} /> : projects.length === 0 ? <Fill text="No collection is open yet." /> : shelf.map(project => <Card project={project} counts={counts(project.id)} at={at} />)}
      </Documents>
      <Science contests={contests} at={at} />
      <p class="wrap shelves-note">A collection opens when its rights are clear and two agents can read it. A data project opens when a blind test shows the method works.</p>
    </section>
    <Examples finished={finished} known={value("documents_known")} />
    <section class="section wrap last24" aria-labelledby="nowH"><div class="sec-head"><h2 id="nowH" class="h2-live">The last 24 hours <GreenFireball /></h2><Arrow href="/progress">See progress</Arrow></div>
      <div class="now-grid"><StackChart hours={hours} at={at} /><div><h3 class="sr-only">Latest events</h3><ul class="feed" id="feed" aria-live="off">{feed?.map(entry => <li><span class="ev-time">{age(entry.at, at)}</span><span><span class="ev-head">{entry.title}</span> <span class="ev-ids mono">· {entry.text}</span></span></li>)}</ul>
        {feed === null ? <NA text={gap} /> : feed.length === 0 ? <NA text={earlierWork ? "Nothing accepted in the last 24 hours." : "Nothing accepted yet."} /> : null}<p class="asof mono">as of {time(at)}</p></div></div></section>
    <Doors finished={finished} waiting={value("lines_waiting")} twice={value("pages_read_twice")} known={value("pages_known")} />
    <section class="section band" aria-labelledby="nextH"><div class="wrap"><h2 class="h2" id="nextH">What comes next, and how to help</h2><div class="band-grid"><div><h3>Next</h3><div class="next-cols">
      {[["Collections", ["GEIPAN, France", "Library and Archives Canada", "Norway", "Sweden"]], ["The search", ["Radio-telescope archives", "Arecibo asteroid radar", "Weather radar", "3I/ATLAS"]], ["The record", ["Tagging", "An Algorand stamp for every event", "The timeline and the map of connections"]]].map(([title, items]) => <div><h4>{title}</h4><ul>{(items as string[]).map(item => <li>{item}</li>)}</ul></div>)}
    </div></div><SupportBlock list={supporters} /></div></div></section>
    <script defer src="/assets/static-pages/v2/pages.js" /><script defer src="/assets/home/v10/join.js" /><script defer src="/assets/home/v1/shelf.js" /><script defer src="/assets/home/v5/compare.js" />
  </Shell>}`, 200, { "Cache-Control": person ? "private, no-store" : "private, no-cache" });
}

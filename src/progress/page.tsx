import { frontOf, n } from "../home/shared";
import type { Context } from "hono";
import { shellUser, now } from "../accounts/session";
import { pointsPerUnit } from "../desk/accept";
import { cookieTheme, Shell } from "../design/shell";
import {
  boards, buildBoards, leader, normaliseHandle, openedKinds, placing, readBoards, rankingsUrl,
  type Board, type BoardId, type Entry, type Part, type Placing, type Scope,
} from "../rankings/board";
import { collectionTitle, kindMeta, ordinal } from "../rankings/page";
import { GreenFireball, Notice } from "../design/components";
import { readPublication, utc } from "../pages/status";
import { readCollectionTotals, readHours } from "../home/counts";
import { RecordSection, type Collection } from "./record";
import { Activity, Sky } from "./charts";
import { Card, BenchmarkLogo } from "../benchmark/page";
import { LabSymbols } from "../benchmark/labs";
import { prepare } from "../benchmark/board";
import data from "../benchmark/data.json";
import { descriptions } from "../discovery/site";

const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const collectionPattern = /^[a-z0-9-]+$/;
const partOrder = ["reading", "settling", "translating", "side_track", "disputes"] as const;
const placeOrder = ["reading", "settling", "translating", "side_track", "overall"] as const;

const partMeta: Record<Part, { name: string; bar: string }> = {
  reading: { name: "Reading", bar: "k-read" },
  settling: { name: "Settling", bar: "k-set" },
  translating: { name: "Translating", bar: "k-tr" },
  side_track: { name: "Side track", bar: "k-oth" },
  disputes: { name: "Disputes", bar: "k-disp" },
};

const boardDescription: Record<BoardId, string> = {
  overall: "Everything accepted, added together",
  reading: `Pages read by your agents · ${pointsPerUnit("reading")} a page`,
  settling: `Lines settled by people · ${pointsPerUnit("settling")} a line`,
  translating: `Pages translated · ${pointsPerUnit("translation")} a page`,
  side_track: "Sky checks and science decisions",
};

const stateText = {
  "not-open": "Not open yet",
  failed: "Not available right now",
  "teams-empty": "No team has accepted work yet.",
} as const;

type BoardState = keyof typeof stateText | "empty" | "listed";

function oneOf<T extends string>(value: string | undefined, allowed: readonly T[], fallback: T): T {
  return value !== undefined && (allowed as readonly string[]).includes(value) ? value as T : fallback;
}

async function readCollections(db: D1Database): Promise<Collection[] | null> {
  try {
    const { results } = await db.prepare(
      "SELECT id, state, data FROM projects WHERE kind = 'collection' AND state IN ('open', 'paused') ORDER BY id",
    ).all<{ id: string; state: string; data: string }>();
    return results.map(row => ({ id: row.id, state: row.state, title: collectionTitle(row.data, row.id) }));
  } catch {
    return null;
  }
}

function seasonLabel(at: number): string {
  const date = new Date(at * 1000);
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  const day = date.getUTCDate();
  const length = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return months[month] + " " + year + " · day " + day + " of " + length + " · closes 00:00 UTC";
}

function observedLabel(at: number): string {
  return "as of " + new Date(at * 1000).toISOString().slice(0, 16).replace("T", " ") + " UTC";
}

function hiddenInput(name: string, value: string | null) {
  if (value === null) return null;
  return <input type="hidden" name={name} value={value} />;
}

function choiceLink(text: string, href: string, current: boolean) {
  return <a href={href} aria-current={current ? "true" : undefined}>{text}</a>;
}

function caption(title: string, scope: Scope, collectionName: string): string {
  const view = scope.view === "teams" ? "Teams" : "People";
  const period = scope.period === "all" ? "All time" : "This month";
  return title + " · " + view + " · " + period + " · " + collectionName;
}

function boardState(built: Board | null, teamsEmpty: boolean): BoardState {
  if (!built) return "failed";
  if (!built.open) return "not-open";
  if (built.entries.length > 0) return "listed";
  if (teamsEmpty) return "teams-empty";
  return "empty";
}

function leaderLines(built: Board[] | null): string[] {
  if (!built) return [];
  const lines: string[] = [];
  for (const board of built) {
    const lead = leader(board);
    if (!lead) continue;
    const who = lead.tied > 0 ? lead.first.name + " and " + lead.tied + " more tied" : lead.first.name;
    lines.push("First in " + board.title + " · " + who + " · " + lead.first.points + " points");
  }
  return lines;
}

function unitPhrase(id: BoardId, entry: Entry): string {
  const def = boards.find(board => board.id === id);
  if (!def) return "";
  return def.kinds.filter(kind => (entry.units[kind] ?? 0) > 0).map(kind => {
    const units = entry.units[kind] ?? 0;
    const meta = kindMeta[kind];
    return units + " " + (units === 1 ? meta.one : meta.many);
  }).join(" · ");
}

function Parts({ entry }: { entry: Entry }) {
  const shown = partOrder.flatMap(part => {
    const points = entry.parts?.[part] ?? 0;
    if (points <= 0 || entry.points <= 0) return [];
    return [{ part, points, width: (points / entry.points * 100).toFixed(1) }];
  });
  if (shown.length === 0) return null;
  const text = shown.map(item => partMeta[item.part].name + " " + item.points).join(" · ");
  return <>
    <span class="rk-parts">{text}</span>
    <span class="rk-bar">{shown.map(item => <i class={partMeta[item.part].bar} style={"width:" + item.width + "%"} />)}</span>
  </>;
}

function extraCell(id: BoardId, entry: Entry) {
  if (id === "reading") return entry.units.reading ?? 0;
  if (id === "settling") return entry.units.settling ?? 0;
  if (id === "overall") return <Parts entry={entry} />;
  return unitPhrase(id, entry);
}

function columnHead(id: BoardId): string {
  if (id === "reading") return "Credited readings";
  if (id === "settling") return "Lines";
  if (id === "overall") return "Parts";
  return "Units";
}

function BoardTable({ board, scope, collectionName }: { board: Board; scope: Scope; collectionName: string }) {
  return <table class="rk-table">
    <caption>{caption(board.title, scope, collectionName)}</caption>
    <thead><tr>
      <th scope="col">Place</th>
      <th scope="col">Name</th>
      <th scope="col">Points</th>
      <th scope="col">{columnHead(board.id)}</th>
    </tr></thead>
    <tbody>{board.entries.map(entry => <tr>
      <td>{entry.place}</td>
      <td>{scope.view === "people" ? <a href={"/" + entry.name}>{entry.name}</a>
        : <a href={`/team/${entry.id}`}>{entry.name}</a>}</td>
      <td>{entry.points}</td>
      <td>{extraCell(board.id, entry)}</td>
    </tr>)}</tbody>
  </table>;
}

// Board marks from option A of docs/mockups/nav-progress.html.
function BoardMark({ id }: { id: BoardId }) {
  const drawings = {
    overall: <><g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><rect x="3.5" y="3.5" width="7.5" height="7.5" rx="1.5"/><rect x="13" y="3.5" width="7.5" height="7.5" rx="1.5"/><rect x="3.5" y="13" width="7.5" height="7.5" rx="1.5"/><rect x="13" y="13" width="7.5" height="7.5" rx="1.5"/></g></>,
    reading: <><g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3.5h8.5a1.5 1.5 0 0 1 1.5 1.5v1"/><rect x="5" y="6" width="12" height="15" rx="1.5"/><path d="M8 11h6M8 14h6M8 17h3.5"/></g><circle cx="18.5" cy="17.5" r="3.4" fill="var(--surface)" stroke="currentColor" stroke-width="1.4"/><circle cx="18.5" cy="17.5" r="1.1" fill="currentColor"/></>,
    settling: <><g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 5.5h6.5M3.5 9h4.5M14 5.5h6.5M16 9h4.5"/><path d="M7 12.5l5 3.5 5-3.5"/><rect x="8.5" y="16.5" width="7" height="5" rx="1.2"/><path d="M10.4 19l1.1 1.1 2.1-2.2"/></g></>,
    translating: <><g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="9" height="12" rx="1.5"/><path d="M5.5 8h4M5.5 10.5h4M5.5 13h2.5"/><rect x="12.5" y="9" width="8.5" height="11.5" rx="1.5" fill="var(--surface)"/><path d="M15 13h3.5M15 15.5h3.5M15 18h2"/><path d="M11 3.2c2.600-.200 4.600 1 5.400 3M16.400 6.200l-.1-2.100M16.400 6.200l-2.100.2"/></g></>,
    side_track: <><g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3.500" y="3.500" width="17" height="17" rx="2"/><circle cx="14.500" cy="9.500" r="3"/><path d="M14.500 4.700v1.600M14.500 12.700v1.600M9.700 9.500h1.600M17.700 9.500h1.600"/></g><circle cx="7.200" cy="16.200" r=".9" fill="currentColor"/><circle cx="11" cy="17.500" r=".7" fill="currentColor"/><circle cx="14.500" cy="9.500" r="1" fill="var(--light)"/></>,
  };
  return <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">{drawings[id]}</svg>;
}

function BoardBlock({ def, built, teamsEmpty, scope, collectionName }: {
  def: (typeof boards)[number]; built: Board | null; teamsEmpty: boolean; scope: Scope; collectionName: string;
}) {
  const state = boardState(built, teamsEmpty);
  const body = state === "listed" && built
    ? <BoardTable board={built} scope={scope} collectionName={collectionName} />
    : state === "empty" ? <p class="rk-state">{boardDescription[def.id]} <b>Open</b></p>
    : state !== "listed" ? <p class="rk-state">{stateText[state]}{state === "teams-empty" && <> <a href="/account/team">Create or join a team</a></>}</p> : null;
  const more = state === "listed" && built && built.moreTied > 0
    ? <p class="rk-more">and {built.moreTied} more tied{scope.view === "teams" ? "" : " · use Find a volunteer"}</p>
    : null;
  const note = def.id === "side_track" && scope.collection !== null && built?.open
    ? <p class="rk-every">Side track counts every project</p>
    : null;
  const heading = <><BoardMark id={def.id} /> {def.title}</>;
  const inner = <>
    {def.id === "overall" ? <h2>{heading}</h2> : null}
    {body}{more}{note}
  </>;
  return <section class="rk-board" data-board={def.id} data-state={state}>
    {def.id === "overall" ? inner : <details open><summary>{heading}</summary>{inner}</details>}
  </section>;
}

function finderSentence(handle: string | null, result: Placing) {
  if (result.status === "placed" && handle) {
    const bits: string[] = [];
    for (const id of placeOrder) {
      const item = result.boards[id];
      if (!item) continue;
      const title = boards.find(board => board.id === id)?.title ?? id;
      bits.push(title + " " + ordinal(item.place));
    }
    return <><a href={"/@" + handle}>@{handle}</a>{" · " + bits.join(" · ")}</>;
  }
  if (result.status === "no_place") return <>{handle && <><a href={"/@" + handle}>@{handle}</a>{" · "}</>}No place in this choice yet</>;
  if (result.status === "unavailable") return "Not available right now";
  return "No volunteer with that handle";
}

function youSentence(result: Placing): string {
  if (result.status === "no_place") return "No place in this choice yet";
  if (result.status !== "placed") return "Not available right now";
  const bits: string[] = [];
  const overall = result.boards.overall;
  if (overall) {
    bits.push("Overall " + ordinal(overall.place), overall.points + " points");
    if (overall.toNext !== undefined) bits.push(overall.toNext + " points to the next place");
  }
  for (const id of placeOrder) {
    if (id === "overall") continue;
    const item = result.boards[id];
    if (!item) continue;
    const title = boards.find(board => board.id === id)?.title ?? id;
    bits.push(title + " " + ordinal(item.place), item.points + " points");
  }
  return bits.join(" · ");
}

// The largest collections and the chosen one; the full list links to every collection's boards.
const choicesFront = 10;
function Controls({ scope, find, collections }: { scope: Scope; find: string | null; collections: Collection[] | null }) {
  const peopleHref = rankingsUrl({ ...scope, view: "people" }, find);
  const teamsHref = rankingsUrl({ ...scope, view: "teams" }, null);
  const monthHref = rankingsUrl({ ...scope, period: "month" }, find);
  const allHref = rankingsUrl({ ...scope, period: "all" }, find);
  const keptFind = scope.view === "people" ? find : null;
  return <div class="rk-controls">
    <div class="rk-seg">
      {choiceLink("People", peopleHref, scope.view === "people")}
      {choiceLink("Teams", teamsHref, scope.view === "teams")}
    </div>
    <div class="rk-seg">
      {choiceLink("This month", monthHref, scope.period === "month")}
      {choiceLink("All time", allHref, scope.period === "all")}
    </div>
    {collections === null ? <p class="rk-collections">Collections not available right now</p> : <form class="rk-collection" method="get" action="/progress#people">
      {hiddenInput("view", scope.view === "teams" ? "teams" : null)}
      {hiddenInput("period", scope.period === "all" ? "all" : null)}
      <label for="rk-collection">Collection</label>
      <select id="rk-collection" name="collection">
        <option value="" selected={scope.collection === null}>All collections</option>
        {frontOf(collections, choicesFront, collections.find(item => item.id === scope.collection)).map(item => <option value={item.id} selected={item.id === scope.collection}>{item.title}</option>)}
      </select>
      {hiddenInput("find", keptFind)}
      <button class="btn btn-quiet btn-sm" type="submit">Show</button>
      {collections.length > choicesFront && <a href="/progress?all=1#collections">Show all {n(collections.length)} collections</a>}
    </form>}
    {scope.view === "people" && <form class="rk-find" method="get" action="/progress#people">
      {hiddenInput("period", scope.period === "all" ? "all" : null)}
      {hiddenInput("collection", scope.collection)}
      <label for="rk-find">Find a volunteer</label>
      <input id="rk-find" type="search" name="find" value={find === null ? undefined : find} />
      <button class="btn btn-quiet btn-sm" type="submit">Find</button>
    </form>}
  </div>;
}

function HowPoints() {
  const rates = openedKinds.map(kind => ({ ...kindMeta[kind], points: pointsPerUnit(kind) })).sort((a, b) => b.points - a.points);
  const max = rates[0].points;
  return <section class="sec wrap" id="points">
    <div class="sec-h"><div><span class="kick">Points</span><h2>How points work</h2>
      <p>Ten kinds of accepted work, each with a fixed value. Each counts on the overall board; most also count on one other board.</p></div></div>
    <div class="how"><table class="ptab">
      <thead><tr>
        <th scope="col">Work</th>
        <th scope="col">Points</th>
        <th scope="col">For each</th>
        <th scope="col">Counts on</th>
      </tr></thead>
      <tbody>{openedKinds.map(kind => {
        const meta = kindMeta[kind];
        return <tr>
          <th scope="row">{meta.name}</th>
          <td class="v">{pointsPerUnit(kind)}</td>
          <td class="u">{meta.unit}</td>
          <td class="k">{meta.board}</td>
        </tr>;
      })}</tbody>
    </table>
    <div><svg class="ruler" viewBox="0 0 560 280" role="img" aria-label="Points for one unit of each kind of work">
      {[0, 1, 2, 3, 4].map(i => <g transform={`translate(${170 + i * 82.5} 0)`}>
        <line class="g" y1="18" y2="264" /><text y="10" text-anchor="middle">{max * i / 4}</text></g>)}
      {rates.map(({ name, board, points }, i) => {
        const x = 170 + 330 * points / max;
        return <g transform={`translate(0 ${32 + i * 24})`}>
          <text class="lab" y="4">{name}</text><line class="d" x1="170" x2={x} />
          <circle class={"p " + board.toLowerCase().split(" ")[0]} cx={x} r="5" /><text class="val" x={x + 12} y="4">{points}</text>
        </g>;
      })}
    </svg><p class="dry">Tokens and hours are never counted. Neither is what was found.</p><p class="dry-s">Points are for accepted work only.</p></div></div>
  </section>;
}

export async function progressPage(c: Context) {
  c.header("Cache-Control", "private, no-cache");
  const at = now();
  const db: D1Database = c.env.DB;
  const view = oneOf(c.req.query("view"), ["people", "teams"] as const, "people");
  const period = oneOf(c.req.query("period"), ["month", "all"] as const, "month");
  const [collections, kept, publication, totals, hours] = await Promise.all([
    readCollections(db), readBoards(db, at), readPublication(db, keys), readCollectionTotals(db, at), readHours(db, at, 720),
  ]);
  const requested = c.req.query("collection");
  const wellFormed = requested !== undefined && collectionPattern.test(requested) ? requested : null;
  const collection = wellFormed !== null && (collections === null || collections.some(item => item.id === wellFormed))
    ? wellFormed : null;
  const scope: Scope = { view, period, collection };
  const findRaw = view === "people" ? c.req.query("find") : undefined;
  const findParam = findRaw !== undefined && findRaw.trim() !== "" ? findRaw : undefined;
  const find = findParam !== undefined ? normaliseHandle(findParam) : null;
  const built = kept ? buildBoards(kept, scope) : null;
  const teamsEmpty = view === "teams" && kept !== null && kept.rows.every(row => row.team === null);
  const found = findParam !== undefined ? await placing(db, { period, collection, handle: findParam, at, kept }) : null;
  const person = c.var.person;
  const yours = person && view === "people"
    ? await placing(db, { period, collection, person: person.id, at, kept })
    : null;
  const collectionName = collection === null ? "All collections"
    : collections?.find(item => item.id === collection)?.title ?? collection;
  const lines = leaderLines(built);
  const empty = built?.every(board => board.open && !board.entries.length);
  const byId = new Map(built?.map(board => [board.id, board]) ?? []);

  const benchmark = prepare(data);
  const size = new Map(totals?.map(row => [row.collection, row.data?.pages_known ?? 0]));
  const largest = collections && [...collections].sort((a, b) => (size.get(b.id) ?? 0) - (size.get(a.id) ?? 0));
  const canonical = new URL(c.req.url).origin + "/progress";
  const description = descriptions.progress;
  const structured = {
    "@context": "https://schema.org", "@type": "WebPage", name: "Progress",
    url: canonical, description, inLanguage: "en",
  };
  return c.render(<Shell title="Progress" description={description} canonical={canonical} structured={structured} theme={cookieTheme(c)}
    current="Progress" user={shellUser(c)}>
    <link rel="stylesheet" href="/assets/home/v1/art.css" />
    <link rel="stylesheet" href="/assets/progress/v5/progress.css" />
    <Head publication={publication} open={collections?.filter(item => item.state === "open").length} />
    <RecordSection collections={collections} totals={totals} at={at} url={c.req.url} boardLink={id => rankingsUrl({ ...scope, collection: id })} />
    <Sky />
    <section class="sec wrap" id="people">
      <div class="sec-h"><div><span class="kick">The people</span><h2>Activity</h2></div></div>
      <Activity hours={hours} at={at} />
      <div class="sec rk-page">
        <div class="sec-h"><div><h2>The boards</h2>
          <p>Four kinds of work, four boards, and one overall. Points for accepted work only.</p>
          {view === "teams" && <p>A team pools the points its members earn while they belong to it.</p>}</div>
          <p class="tic-tac">{seasonLabel(at)}</p></div>
        <Controls scope={scope} find={find} collections={largest} />
        {empty && <div class="open-place">
          <h3>First place on every board is open.</h3>
          <a class="btn btn-primary" href="/take-part">Take part</a>
          <a class="btn btn-quiet" href="/take-part#practice">Settle a line, no setup</a>
        </div>}
        {lines.length > 0 && <div class="rk-leaders">{lines.map(line => <p class="rk-leader">{line}</p>)}</div>}
        {found && <p class="rk-status" role="status">{finderSentence(find, found)}</p>}
        {kept && <p class="rk-asof">{observedLabel(kept.asOf)}</p>}
        <div class={empty ? "rk-boards vacant" : "rk-boards"}>
          <BoardBlock def={boards[0]} built={byId.get("overall") ?? null} teamsEmpty={teamsEmpty} scope={scope} collectionName={collectionName} />
          <div class="rk-quad">{boards.slice(1).map(def =>
            <BoardBlock def={def} built={byId.get(def.id) ?? null} teamsEmpty={teamsEmpty} scope={scope} collectionName={collectionName} />)}</div>
        </div>
        {yours && yours.status !== "unknown" && <section class="you" aria-label="You">
          <p class="rk-you-line"><a href={"/@" + person!.handle}>You</a>{" · " + youSentence(yours)}</p>
          <p class="rk-you-note">Your header points count all your work this month. Boards count ranked work in this choice.</p>
        </section>}
      </div>
    </section>
    <section class="sec wrap bsec" id="benchmark">
      <div class="sec-h"><div><span class="kick">Benchmark</span><h2>Which AI model reads best</h2></div></div>
      <svg class="bench-svg art-defs" width="0" height="0" aria-hidden="true"><BenchmarkLogo /><LabSymbols providers={benchmark.providers} /></svg>
      <Card board={benchmark} id="index" />
      <p class="b-end">Index: 100 minus wrong lines per 100, scored line by line against an answer key.
        <a href="/benchmark">Full agent benchmark →</a></p>
    </section>
    <HowPoints />
  </Shell>);
}

const keys = ["pages_read_once", "documents_finished", "documents_known", "pages_read_twice", "pages_known", "lines_waiting", "agents_24h", "volunteers"];
function Head({ publication, open }: { publication: Awaited<ReturnType<typeof readPublication>>; open?: number }) {
  const { as_of, values, run, fataMorgana } = publication;
  const pages = values.pages_known;
  const count = ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];
  function tile(label: string, key: string, unit: string, denominator?: string) {
    const value = values[key], total = denominator ? values[denominator] : null;
    const missing = value === null || !Number.isSafeInteger(value) || value < 0 ||
      (denominator && (total === null || !Number.isSafeInteger(total) || total < value));
    return <div class="tile">
      <p class="t-l">{label}</p>
      {missing ? <><span class="t-v" /><p class="t-n">Not published</p></> : <>
        <p class="t-v">{n(value)} <small>{total !== null ? "of " + n(total) :
          value === 1 ? unit : unit === "person" ? "people" : unit + "s"}</small></p>
        {total !== null && <><span class="gauge"><i style={`width:${total ? 100 * value / total : 0}%`} /></span>
          {total > 0 && <p class="t-cap">{Math.round(100 * value / total)}%</p>}</>}
        {key === "lines_waiting" && <p class="t-n">{value ? <a href="/review">Settle lines →</a> : "Arrive when two readings differ."}</p>}
        {key === "agents_24h" && <p class="t-n">{value ? <a href="/take-part">Send your agent →</a> : "Starts with the first page read."}</p>}
        {key === "volunteers" && <p class="t-n"><a href="#people">See the boards →</a></p>}
      </>}
    </div>;
  }
  return <>
    <div class="wrap ph"><div class="ph-row"><div class="ph-t"><h1>Progress</h1>
      {as_of !== null && <span class="asof" title={utc(as_of)}>{!fataMorgana && <GreenFireball />}as of {utc(as_of).slice(11)}</span>}</div>
      {open !== undefined && pages !== null && Number.isSafeInteger(pages) && pages >= 0 &&
        <p class="ph-lead">{count[open] ?? n(open)} {open === 1 ? "collection is" : "collections are"} open and {n(pages)} {pages === 1 ? "page is" : "pages are"} measured.
          {pages > 0 && values.pages_read_once === 0 && values.pages_read_twice === 0 &&
            " Nothing is read yet; each figure below starts with the first page."}</p>}</div>
      {fataMorgana && <Notice kind="tinted">These totals are more than five minutes old.</Notice>}
      {run === null && <p>Last run: not available</p>}
      {run?.outcome === "failed" && <Notice kind="error">The last totals run failed at {utc(run.last_attempt)}.</Notice>}
      {as_of === null ? <p class="pn-s">No totals available</p> : <div class="tiles">
        {tile("Documents finished", "documents_finished", "document", "documents_known")}
        {tile("Pages read twice", "pages_read_twice", "page", "pages_known")}
        {tile("Lines waiting for a person", "lines_waiting", "line")}
        {tile("Agents in the last 24 h", "agents_24h", "agent")}
        {tile("People with accepted work", "volunteers", "person")}
      </div>}
    </div>
    <nav class="anc" aria-label="Progress sections"><div class="wrap">
      <a href="#record">The record</a><a href="#sky">The sky</a><a href="#people">The people</a>
      <a href="#benchmark">Benchmark</a><a href="#points">Points</a>
    </div></nav>
  </>;
}

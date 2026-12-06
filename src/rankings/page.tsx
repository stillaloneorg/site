import type { Context } from "hono";
import { now } from "../accounts/session";
import { pointsPerUnit } from "../desk/accept";
import { cookieTheme, Shell } from "../design/shell";
import {
  boards, buildBoards, leader, normaliseHandle, openedKinds, placing, readBoards, rankingsUrl,
  type Board, type BoardId, type Entry, type Kind, type Part, type Placing, type Scope,
} from "./board";
import { descriptions } from "../discovery/site";

const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const collectionPattern = /^[a-z0-9-]+$/;
const partOrder = ["reading", "settling", "translating", "side_track", "disputes"] as const;
const placeOrder = ["reading", "settling", "translating", "side_track", "overall"] as const;

export const kindMeta: Record<Kind, { name: string; unit: string; one: string; many: string; board: string }> = {
  reading: { name: "Reading", unit: "page", one: "credited reading", many: "credited readings", board: "Reading" },
  settling: { name: "Settling", unit: "line", one: "line", many: "lines", board: "Settling" },
  translation: { name: "Translation", unit: "page", one: "translation", many: "translations", board: "Translating" },
  arbitration: { name: "Arbitration", unit: "page", one: "arbitration", many: "arbitrations", board: "Translating" },
  bilingual_passage: { name: "Bilingual passage", unit: "passage", one: "bilingual passage", many: "bilingual passages", board: "Translating" },
  flag_check: { name: "Flag check", unit: "passage", one: "flag check", many: "flag checks", board: "Translating" },
  check: { name: "Check", unit: "entry or candidate", one: "check", many: "checks", board: "Side track" },
  science_decision: { name: "Science decision", unit: "decision", one: "science decision", many: "science decisions", board: "Side track" },
  dispute_review: { name: "Dispute review", unit: "review", one: "review", many: "reviews", board: "Overall" },
  dispute_accepted: { name: "Dispute accepted", unit: "dispute", one: "dispute", many: "disputes", board: "Overall" },
};

const partMeta: Record<Part, { name: string; bar: string }> = {
  reading: { name: "Reading", bar: "k-read" },
  settling: { name: "Settling", bar: "k-set" },
  translating: { name: "Translating", bar: "k-tr" },
  side_track: { name: "Side track", bar: "k-oth" },
  disputes: { name: "Disputes", bar: "k-disp" },
};

const stateText = {
  "not-open": "Not open yet",
  empty: "Nothing accepted here yet for this choice.",
  failed: "Not available right now",
  "teams-empty": "No team has accepted work yet.",
} as const;

type BoardState = keyof typeof stateText | "listed";
type CollectionRow = { id: string; title: string };

function oneOf<T extends string>(value: string | undefined, allowed: readonly T[], fallback: T): T {
  return value !== undefined && (allowed as readonly string[]).includes(value) ? value as T : fallback;
}

export function collectionTitle(data: unknown, id: string): string {
  if (typeof data !== "string" || data === "") return id;
  try {
    const parsed: unknown = JSON.parse(data);
    if (typeof parsed === "object" && parsed !== null && "title" in parsed) {
      const title = parsed.title;
      if (typeof title === "string" && title !== "") return title;
    }
  } catch {
    // Registry data that is not JSON is still listed, by id.
  }
  return id;
}

async function readCollections(db: D1Database): Promise<CollectionRow[] | null> {
  try {
    const { results } = await db.prepare(
      "SELECT id, state, data FROM projects WHERE kind = 'collection' AND state IN ('open', 'paused') ORDER BY id",
    ).all<{ id: string; state: string; data: string }>();
    return results.map(row => ({ id: row.id, title: collectionTitle(row.data, row.id) }));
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

export function ordinal(place: number): string {
  const tail = place % 100;
  const digit = place % 10;
  const suffix = tail >= 11 && tail <= 13 ? "th" : digit === 1 ? "st" : digit === 2 ? "nd" : digit === 3 ? "rd" : "th";
  return place + suffix;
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
    <span class="bar">{shown.map(item => <i class={partMeta[item.part].bar} style={"width:" + item.width + "%"} />)}</span>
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
        : scope.view === "teams" ? <a href={`/team/${entry.id}`}>{entry.name}</a> : entry.name}</td>
      <td>{entry.points}</td>
      <td>{extraCell(board.id, entry)}</td>
    </tr>)}</tbody>
  </table>;
}

function BoardBlock({ def, built, teamsEmpty, scope, collectionName }: {
  def: (typeof boards)[number]; built: Board | null; teamsEmpty: boolean; scope: Scope; collectionName: string;
}) {
  const state = boardState(built, teamsEmpty);
  const body = state === "listed" && built
    ? <BoardTable board={built} scope={scope} collectionName={collectionName} />
    : state !== "listed" ? <p class="rk-state">{stateText[state]}{state === "teams-empty" && <> <a href="/account/team">Create or join a team</a></>}</p> : null;
  const more = state === "listed" && built && built.moreTied > 0
    ? <p class="rk-more">and {built.moreTied} more tied{scope.view === "teams" ? "" : " · use Find a volunteer"}</p>
    : null;
  const note = def.id === "side_track" && scope.collection !== null && built?.open
    ? <p class="rk-every">Side track counts every project</p>
    : null;
  const inner = <>
    {def.id === "overall" ? <h2>{def.title}</h2> : null}
    {body}{more}{note}
  </>;
  return <section class="rk-board" data-board={def.id} data-state={state}>
    {def.id === "overall" ? inner : <details open><summary>{def.title}</summary>{inner}</details>}
  </section>;
}

function finderSentence(handle: string | null, result: Placing) {
  if (result.status === "placed" && handle) {
    const bits = ["@" + handle];
    for (const id of placeOrder) {
      const item = result.boards[id];
      if (!item) continue;
      const title = boards.find(board => board.id === id)?.title ?? id;
      bits.push(title + " " + ordinal(item.place));
    }
    return <><a href={"/@" + handle}>@{handle}</a>{" · " + bits.slice(1).join(" · ")}</>;
  }
  if (result.status === "no_place") return <>{handle && <><a href={"/@" + handle}>@{handle}</a>{" · "}</>}No place in this choice yet</>;
  if (result.status === "unavailable") return "Not available right now";
  return "No volunteer with that handle";
}

function youSentence(result: Placing): string {
  if (result.status === "no_place") return "No place in this choice yet";
  if (result.status !== "placed") return "Not available right now";
  const bits = ["You"];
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

function Controls({ scope, find, collections }: { scope: Scope; find: string | null; collections: CollectionRow[] | null }) {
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
    {collections === null ? <p class="rk-collections">Collections not available right now</p> : <form class="rk-collection" method="get" action="/rankings">
      {hiddenInput("view", scope.view === "teams" ? "teams" : null)}
      {hiddenInput("period", scope.period === "all" ? "all" : null)}
      <label for="rk-collection">Collection</label>
      <select id="rk-collection" name="collection">
        <option value="" selected={scope.collection === null}>All collections</option>
        {collections.map(item => <option value={item.id} selected={item.id === scope.collection}>{item.title}</option>)}
      </select>
      {hiddenInput("find", keptFind)}
      <button class="btn btn-quiet btn-sm" type="submit">Show</button>
    </form>}
    {scope.view === "people" && <form class="rk-find" method="get" action="/rankings">
      {hiddenInput("period", scope.period === "all" ? "all" : null)}
      {hiddenInput("collection", scope.collection)}
      <label for="rk-find">Find a volunteer</label>
      <input id="rk-find" type="search" name="find" value={find === null ? undefined : find} />
      <button class="btn btn-quiet btn-sm" type="submit">Find</button>
    </form>}
  </div>;
}

function HowPoints() {
  return <section class="rk-how">
    <h2>How points work</h2>
    <table class="rk-pt">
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
          <td>{pointsPerUnit(kind)}</td>
          <td>{meta.unit}</td>
          <td>{meta.board}</td>
        </tr>;
      })}</tbody>
    </table>
    <p>Tokens and hours are never counted. Points are for accepted work only.</p>
  </section>;
}

export async function rankingsPage(c: Context) {
  c.header("Cache-Control", "private, no-cache");
  const at = now();
  const db: D1Database = c.env.DB;
  const view = oneOf(c.req.query("view"), ["people", "teams"] as const, "people");
  const period = oneOf(c.req.query("period"), ["month", "all"] as const, "month");
  const [collections, kept] = await Promise.all([readCollections(db), readBoards(db, at)]);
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
  const byId = new Map(built?.map(board => [board.id, board]) ?? []);

  const canonical = new URL(c.req.url).origin + "/rankings";
  const description = descriptions.rankings;
  const structured = {
    "@context": "https://schema.org", "@type": "WebPage", name: "Rankings",
    url: canonical, description, inLanguage: "en",
  };
  return c.render(<Shell title="Rankings" description={description} canonical={canonical} structured={structured} theme={cookieTheme(c)} current="Rankings"
    user={person && { handle: "@" + person.handle, points: person.points }}>
    <link rel="stylesheet" href="/assets/rankings/v2/rankings.css" />
    <div class="wrap rk-page">
      <div class="rk-head">
        <h1>Rankings</h1>
        <p class="rk-intro">Four kinds of work, four boards, and one overall. Points for accepted work only.</p>
      </div>
      <p class="tic-tac">{seasonLabel(at)}</p>
      <Controls scope={scope} find={find} collections={collections} />
      {lines.length > 0 && <div class="rk-leaders">{lines.map(line => <p class="rk-leader">{line}</p>)}</div>}
      {found && <p class="rk-status" role="status">{finderSentence(find, found)}</p>}
      {kept && <p class="rk-asof">{observedLabel(kept.asOf)}</p>}
      <div class="rk-boards">
        <BoardBlock def={boards[0]} built={byId.get("overall") ?? null} teamsEmpty={teamsEmpty} scope={scope} collectionName={collectionName} />
        <div class="rk-quad">{boards.slice(1).map(def =>
          <BoardBlock def={def} built={byId.get(def.id) ?? null} teamsEmpty={teamsEmpty} scope={scope} collectionName={collectionName} />)}</div>
      </div>
      {yours && yours.status !== "unknown" && <section class="you" aria-label="You">
        <p class="rk-you-line"><a href={"/@" + person!.handle}>You</a>{" · " + youSentence(yours).replace(/^You · /, "")}</p>
        <p class="rk-you-note">Your header points count all your work this month; boards count ranked work in this choice.</p>
      </section>}
      <HowPoints />
    </div>
  </Shell>);
}

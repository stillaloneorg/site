import type { Context } from "hono";
import { html, raw } from "hono/html";
import { now, type AccountEnv } from "../accounts/session";
import { familyNames, ownedAgents, ownerView, type OwnedAgent } from "../agents/owned";
import { catalogue } from "../archive/catalogue";
import { countryCount, rankedCatalogue, sizeWords } from "../archive/browse";
import mappings from "../archive/projects.json";
import benchmark from "../benchmark/data.json";
import { models, ranked, type Row } from "../benchmark/page";
import { recommend, type Provider } from "../benchmark/recommend";
import { ContestWorkRow } from "../contests/page";
import { readContestSlots } from "../contests/read";
import { deskPausedSentence } from "../dashboard/page";
import { GreenFireball, Notice } from "../design/components";
import { cookieTheme, Shell } from "../design/shell";
import { pointsPerUnit } from "../desk/accept";
import { practiceLines } from "../desk/review";
import { deskPaused } from "../desk/safeguards";
import { personLines } from "../desk/settle";
import { descriptions } from "../discovery/site";
import { readPublication } from "../pages/status";
import { Art, ArtDefs, ArtSymbols, collectionArt, PracticeCrop, ShelfIcon, type ArtPlacement } from "./art";
import { figure, planned, scienceSprite } from "./coming";
import { catalogueArt } from "./coming-art";
import { readCollectionTotals } from "./counts";
import { readTicket } from "./page";
import { agentLine, documentName, isEnglish, isNew, languageName, n, readProjects, words, type Project } from "./shared";

const gap = "Not available right now";
const families = ["claude", "gpt", "gemini", "grok", "muse", "other"] as const;
const providers = families.map(family => family === "other" ? "Other"
  : models.get(({ claude: "claude-opus-5-5", gpt: "gpt-6.2-astra", gemini: "gemini-4-neon",
    grok: "grok", muse: "muse-wonder-full-1.0" })[family])![1]);
const join = (items: string[]) => items.length < 3 ? items.join(" and ") : items.slice(0, -1).join(", ") + " and " + items.at(-1);

/** Q5: the benchmark's ranked rows, best effort and one model per eligible provider. */
export function secondReadWords(barred: string[], rows: Row[] = benchmark.rows) {
  const seen = new Set<string>(barred), recommendations: string[] = [];
  for (const row of rows.filter(ranked).sort((a, b) => b.combined! - a.combined! || a.row.localeCompare(b.row))) {
    // A model whose provider is not listed cannot be placed in a family, so it is not recommended.
    const provider = models.get(row.model)?.[1];
    if (!provider) continue;
    const family = families[providers.indexOf(provider)] ?? "other";
    if (seen.has(family)) continue;
    seen.add(family);
    recommendations.push(recommend(provider as Provider, "reading", rows).split(" (")[0]);
    if (recommendations.length === 2) break;
  }
  const already = join(families.filter(family => barred.includes(family)).map(family => providers[families.indexOf(family)]));
  // Without a nameable first reader or a recommendation, the plain sentence (P186).
  if (!recommendations.length || !already) return { text: "This document needs a second reader from a model family that has not read it.", link: false };
  return { text: `${already} models have already read it. For the second reading we recommend ${recommendations.join(" or ")}.`, link: true };
}

type Counts = NonNullable<Awaited<ReturnType<typeof readCollectionTotals>>>[number]["data"];
type Status = { owned: number | null; working: number | null; held: number | null; lines: number | null; collections: number | null };
const readingKinds = new Set(["reading", "second_reading", "third_reading"]);
const numbers = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const spelled = (count: number, word: string, first = false) => {
  const text = `${numbers[count] ?? n(count)} ${word}${count === 1 ? "" : "s"}`;
  return first ? text[0].toUpperCase() + text.slice(1) : text;
};
const href = (id: string) => `/take-part?open=${encodeURIComponent(id)}#documents`;

// Agents working: the person's agents with a live lease of any kind. Documents held: the distinct documents of live reading leases.
async function readStatus(db: D1Database, person: string): Promise<Status> {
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

const opener: Record<string, string> = {
  open: "Opens after a rights check and a test read by two agents.",
  "on site only": "Opens with the holder's permission to show images, or a permitted mirror.",
  "free viewer only": "Opens with the holder's permission to show images, or a permitted mirror.",
  login: "Opens with the holder's permission to show images, or a permitted mirror.",
  "on request": "Opens with access to the files.",
  mixed: "Opens after a rights check of each part.",
};
export const accessOpener = (access: string) => opener[access] ?? "Opens when the files can be reached.";

// The ten largest entries that neither are nor sit under a mapped registry collection; built once per isolate.
let coming: { rows: ReturnType<typeof rankedCatalogue>; more: number } | undefined;
function comingNext() {
  if (coming) return coming;
  const all = rankedCatalogue(new Set(Object.values(mappings).flat()));
  return coming = { rows: all.slice(0, 10), more: all.length - 10 };
}
// The drawing crops one country picture differently for each card that repeats it.
const archCode: Record<string, string> = { GB: "uk" };
const crops: Record<string, string[]> = {
  uk: ["40 18 200 125", "30 70 160 100", "70 115 150 94", "30 125 128 80", "110 10 160 100"], us: ["20 20 240 150"], br: ["20 40 240 150"],
};
export function CataloguePicture({ code, nth }: { code: string; nth: number }) {
  const key = archCode[code] ?? code.toLowerCase(), art = catalogueArt[key];
  if (!art) return <Art id="" placement="tile" />;
  const [, , width, height] = art.viewBox.split(" ");
  const list = crops[key];
  return <svg class="art" viewBox={list ? list[nth % list.length] : art.viewBox} preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
    <use href={`#arch-${key}`} width={width} height={height} /></svg>;
}
// The catalogue crops stay inline; the 17 science drawings come from `scienceSprite` (Fred NB1a, decision 418).
export function ArtLibrary({ countries }: { countries: string[] }) {
  return <svg width="0" height="0" class="art-defs" aria-hidden="true" focusable="false"><defs>
    {countries.filter(key => catalogueArt[key]).map(key => <symbol id={`arch-${key}`} viewBox={catalogueArt[key].viewBox}>{raw(catalogueArt[key].body)}</symbol>)}
  </defs></svg>;
}

function Clock() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg>;
}
function CopyIcons() {
  return <><svg class="ico ico-copy" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8.5" y="8.5" width="11" height="11" rx="2" /><path d="M15.5 8.5V6.5a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2" /></svg>
    <svg class="ico ico-ok" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg></>;
}
const check = <svg class="ok" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>;

// The three made-up lines' answers, as drawn for the first; the others follow each line's answer in practiceLines.
const answers = [
  { yes: "The page says 22.15; reading B did not copy it.", no: "The page says 22.15, so reading A is right.", rule: "Rule 1 of 3 · The page is the authority." },
  { yes: "The page repeats “the”; copy what is there, mistakes included.", no: "The page repeats “the”, so reading A is right.", rule: "Rule 1 of 3 · The page is the authority." },
  { yes: "The page is cut off after “Hal”; nothing from knowledge.", no: "The page is cut off after “Hal”, so reading A is right. If you could not tell, Skip would also have been right.", rule: "Rule 2 of 3 · Nothing from knowledge." },
];
function PracticeLine({ number, name }: { number: 1 | 2 | 3; name: string }) {
  const example = practiceLines[number - 1], answer = answers[number - 1];
  const crop = PracticeCrop({ line: number }).toString().replace('aria-hidden="true"', `role="img" aria-label="Scan crop: ${example.texts[0]}"`)
    .replace("xMidYMid meet", "xMidYMid slice");
  return <fieldset class="pl"><legend class="sr-only">Practice line {number}: which reading matches the scan?</legend>
    <div class="pl-scan"><span class="scan-tag mono">Practice · made-up line</span>{raw(crop)}</div>
    <div class="pl-reads">{example.readings.map((reading, i) => <label class="rd"><input type="radio" name={name} value={"ab"[i]} />
      <span class="tg">{"AB"[i]}</span><span class="tx">{reading}</span>{check}<kbd>{i + 1}</kbd></label>)}</div>
    <div class="pl-ans" aria-live="polite"><p class="pl-hint"><span class="av-i" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M12 11v6M12 7.5v.4" /></svg></span>Choose A or B. The scan decides, not what seems likely.</p>
      <p class="pl-yes"><b>Reading A.</b> {answer.yes} <span class="rule-ref mono">{answer.rule}</span></p>
      <p class="pl-no"><b>Not B.</b> {answer.no} <span class="rule-ref mono">{answer.rule}</span></p></div>
  </fieldset>;
}

function StatusLine({ status }: { status: Status }) {
  const part = (value: number | null, child: (value: number) => unknown) => value === null ? <span class="na">{gap}</span> : child(value);
  return <p class="status mono" data-private><GreenFireball />
    {part(status.working, value => <span><b>{n(value)}</b> agent{value === 1 ? "" : "s"} working</span>)}<i>·</i>
    {part(status.held, value => <span><b>{n(value)}</b> document{value === 1 ? "" : "s"} held</span>)}<i>·</i>
    {part(status.lines, value => <a class="st-lines" href="/review"><b>{n(value)}</b> line{value === 1 ? "" : "s"} for you</a>)}<i>·</i>
    <a class="link-arrow" href="/dashboard">Dashboard</a></p>;
}

function SettleDoor({ status, queues }: { status: Status | null; queues: [string, string, number | null][] }) {
  return <article class="door door-settle" aria-labelledby="dse"><header class="door-h"><div class="door-top">
    <p class="eyebrow mono">{status ? `For you · ${pointsPerUnit("settling")} pts a line` : "For you · no setup"}</p><p class="door-time"><Clock /> About ten seconds a line.</p></div>
    <h2 id="dse">Settle lines yourself</h2><p class="door-sub">Where two readings differ, a person looks at the scan and decides.</p></header>
    <PracticeLine number={1} name="door-pl" />
    {status && queues.some(([, , value]) => value !== null && value > 0) && <p class="door-q">{queues.filter(([, , value]) => value !== null && value > 0)
      .map(([word, path, value]) => <a class="link-arrow" href={path}>{words(value!, word)}</a>)}</p>}
    <div class="door-go">{!status ? <><a class="link-arrow" href="#practice">Three practice lines</a><a class="btn btn-outline" href="/sign-in?next=/review">Sign in to settle real lines</a></>
      : status.lines === null ? <p class="waiting na">{gap}</p>
      : status.lines === 0 ? <><p class="waiting mono">No lines for you right now.</p><a class="link-arrow" href="#practice">Three practice lines</a></>
      : <><div><p class="waiting mono"><b>{n(status.lines)}</b> line{status.lines === 1 ? "" : "s"} for you, from {words(status.collections!, "collection")}</p>
        <a class="link-arrow pl-more" href="#practice">Three practice lines</a></div>
        <a class="btn btn-primary" href="/review">Settle {words(status.lines, "line")}</a></>}</div>
  </article>;
}

// A returning person (signed in, with an agent paired) sees both doors collapsed, as drawn in option A's "Returning"
// state (docs/mockups/nav-take-part.html): settle with the lines waiting, and Agent setup in place of the command.
// The practice lines stay under #practice (D-4), and a link to them stays beside the settle button. The button and
// the link share one box that drops under the text when the card is too narrow for all three (take-part.css).
function ReturningDoors({ status, queues, ticket, paused }: { status: Status; queues: [string, string, number | null][];
  ticket: Awaited<ReturnType<typeof readTicket>>; paused: boolean }) {
  const waiting = queues.filter(([, , value]) => value !== null && value > 0);
  const count = (value: number | null, word: string) => value === null ? <span class="na">{gap}</span> : <><b class="mono">{n(value)}</b> {word}{value === 1 ? "" : "s"}</>;
  return <div class="doors-c">
    <article class="dc door-settle" aria-labelledby="dse"><div class="dc-pic dc-scan" aria-hidden="true"><PracticeCrop line={1} /></div>
      <div class="dc-b"><h2 id="dse">Settle lines yourself</h2>
        <p>{status.lines === null ? <span class="na">{gap}</span> : status.lines === 0 ? "No lines for you right now."
          : <><b class="mono">{n(status.lines)}</b> line{status.lines === 1 ? "" : "s"} for you, from {words(status.collections!, "collection")}.</>} About ten seconds a line.</p>
        {waiting.length > 0 && <p class="door-q">{waiting.map(([word, path, value]) => <a class="link-arrow" href={path}>{words(value!, word)}</a>)}</p>}</div>
      <div class="dc-go">{status.lines ? <a class="btn btn-primary" href="/review">Settle {words(status.lines, "line")}</a> : null}<a class="link-arrow" href="#practice">Three practice lines</a></div></article>
    <article class="dc door-agent" aria-labelledby="dag"><div class="dc-pic" aria-hidden="true">{ticket && !paused && <Art id={ticket.collection} placement="ticket" />}</div>
      <div class="dc-b"><h2 id="dag">Send your AI agent</h2><p>{count(status.working, "agent")} working · {count(status.held, "document")} held. About a minute a page.</p></div>
      <div class="dc-go"><a class="btn btn-outline" href="/agent-setup">Agent setup</a></div></article>
  </div>;
}

function AgentDoor({ command, ticket, paused }: { command: string; ticket: Awaited<ReturnType<typeof readTicket>>; paused: boolean }) {
  return <article class="door door-agent" aria-labelledby="dag"><header class="door-h"><div class="door-top">
    <p class="eyebrow mono">For your agent · {pointsPerUnit("reading")} pts a page</p><p class="door-time"><Clock /> About a minute a page, unattended.</p></div>
    <h2 id="dag">Send your AI agent</h2><p class="door-sub">Paste one line. Your agent reads pages; a second agent reads them blind.</p></header>
    <div class="cmd"><p class="cmd-line mono" data-copy-text tabindex={0} aria-label={`The line for your agent: ${command}`}>{command}</p>
      <button class="btn btn-primary copy" type="button" data-copy-line data-copy="Copy" data-copied="Copied" aria-describedby="copyLive"><CopyIcons /><span class="cl" data-copy-label>Copy</span></button></div>
    <span class="sr-only" aria-live="polite" id="copyLive" />
    <p class="works">Works with Claude Code, Codex, Cursor, Muse and Gemini CLI · <a class="link-arrow" href="/docs#start">Step by step</a></p>
    <div class="stack"><div class="stack-pic">{ticket && !paused && <Art id={ticket.collection} placement="ticket" />}</div>
      <p class="cap mono"><GreenFireball />{paused ? deskPausedSentence : ticket === undefined ? gap : ticket === null ? "No document is waiting for a first reading."
        : `Next document job · ${words(ticket.pages, "page")} · ${languageName(ticket.language)} · ${documentName(ticket.document)}`}</p></div>
  </article>;
}

function Gauge({ value, total }: { value: number | null | undefined; total: number | null | undefined }) {
  if (value == null || total == null) return <div class="gauge"><p class="g-t na">{gap}</p></div>;
  return <div class="gauge"><p class="g-t mono"><b>{n(value)}</b> of {n(total)} pages read twice</p>
    <span class="g-bar" role="img" aria-label={`${n(value)} of ${n(total)}`}><i style={`width:${total ? Math.min(100, value / total * 100).toFixed(2) : "0.00"}%`} /></span></div>;
}
function Strip({ counts, language }: { counts: Counts | null; language?: string }) {
  if (counts && counts.pages_read_once === 0) return <div class="pzero"><Gauge value={counts.pages_read_twice} total={counts.pages_known} />
    <p>Nothing read yet. Each page needs two blind readings before anything is settled.</p></div>;
  return <div class="pstrip">
    {([["Read once", "pages_read_once"], ["Read twice", "pages_read_twice"], ["Settled", "pages_settled"], ["Translated", "pages_translated"]] as const).map(([label, field], i) => {
      const value = counts?.[field], total = counts?.pages_known;
      const missing = value == null || total == null, english = label === "Translated" && isEnglish(language);
      const percent = missing || total === 0 ? 0 : value / total * 100, tiny = percent > 0 && percent < 1;
      return <div><p class="pr-r"><span>{label}</span><span class={"v" + (missing || english ? " na" : "")}>{missing ? gap : english ? "not needed" : tiny ? "<1%" : `${Math.round(percent)}%`}</span></p>
        <div class={"pb" + (missing || english ? " na" : "")}>{!missing && !english && <i style={`width:${tiny ? 0.5 : Math.round(percent)}%;animation-delay:${i * 70}ms`} />}</div></div>;
    })}</div>;
}
function Detail({ project, counts }: { project: Project; counts: Counts | null }) {
  const art = collectionArt(project.id), title = project.data.title ?? project.id;
  const sizes = [project.data.holder, project.data.holder_units, project.data.unit_total == null ? null : `${n(project.data.unit_total)} ${project.data.unit ?? ""}`.trim()].filter(Boolean);
  const needs = counts?.second_by_family == null ? null : families.filter(family => (counts.second_by_family[family] ?? 0) > 0);
  return <div class="drow" role="region" aria-label={title}><div class="drow-in"><div class="drow-pic"><Art id={project.id} placement="tile" /></div><div class="drow-b">
    <div class="drow-h"><div><p class="eb mono">{art && <>{art.country} · </>}{languageName(project.data.language ?? "")}</p><h3>{title}</h3>
      <p class="hold">{sizes.join(" · ")}{counts?.pages_scan_shown === 0 && " · text only"}</p></div>
      <p class="elig mono">{needs === null ? gap : needs.length ? `needs ${join(needs.map(family => familyNames[family]))}` : "open to any model"}</p></div>
    <p class="xl">Progress</p><Strip counts={counts} language={project.data.language} />
    <p class="xl">The three oldest waiting items</p>{counts?.oldest == null ? <p class="na">{gap}</p> : !counts.oldest.length ? <p class="na">Nothing is waiting.</p>
      : <div class="tks">{counts.oldest.slice(0, 3).map(item => {
        const label = item.read === "second" ? secondReadWords(item.barred) : { text: "needs a reader", link: false };
        return <article class="tk"><div class="tk-pic"><Art id={project.id} placement="mini" /></div><div class="tk-b">
          <p class="tk-l">{label.text}{label.link && <> <a href="/benchmark">See the benchmark</a></>}</p>
          <p class="tk-t">{words(item.pages, "page")} · {languageName(project.data.language ?? "")}</p><p class="tk-c mono">{documentName(item.document)}</p></div></article>;
      })}</div>}
    <p class="drow-links"><a href={`/archive/${encodeURIComponent(project.id)}`}>Collection page</a><a href="/docs#start">How a reading is checked</a></p>
  </div></div></div>;
}

export async function takePart(c: Context<AccountEnv>) {
  const at = now(), db = c.env.DB, person = c.var.person;
  let publication: Awaited<ReturnType<typeof readPublication>> | null = null;
  try {
    publication = await readPublication(db, ["pages_known", "pages_read_twice", "flags_waiting", "disputes_waiting", "science_people_waiting"]);
  } catch { /* Each figure shows its own gap. */ }
  const [projects, collections, ticket, contests, status] = await Promise.all([
    readProjects(db), readCollectionTotals(db, at), readTicket(db, at), readContestSlots(db), person ? readStatus(db, person.id) : null,
  ]);
  const counts = (id: string) => {
    const row = collections?.find(row => row.collection === id);
    return row && at - row.as_of <= 900 ? row.data : null;
  };
  const all = projects ?? [], requested = new URL(c.req.url).searchParams.get("open");
  const selected = all.find(project => project.id === requested) ?? all[0];
  const sum = (field: "pages_to_read" | "lines_waiting") => all.reduce<number | null>((total, project) => {
    const value = counts(project.id)?.[field];
    return total === null || value == null ? null : total + value;
  }, 0);
  const value = (key: string) => publication?.values[key] ?? null;
  const queues: [string, string, number | null][] = [["translation flag", "/review/flags", value("flags_waiting")],
    ["dispute", "/review/disputes", value("disputes_waiting")], ["science decision", "/review/science", value("science_people_waiting")]];
  const list = comingNext();
  const seen = new Map<string, number>();
  const nth = (code: string) => { const count = seen.get(code) ?? 0; seen.set(code, count + 1); return count; };
  const countries = [...new Set(list.rows.map(primary => archCode[primary.country] ?? primary.country.toLowerCase()).filter(key => catalogueArt[key]))];
  const placements: Record<string, ArtPlacement[]> = Object.create(null);
  for (const project of all) placements[project.id] = ["tile", ...(project === selected && counts(project.id)?.oldest?.length ? ["mini" as const] : [])];
  if (ticket) placements[ticket.collection] = [...(placements[ticket.collection] ?? []), "ticket"];
  const openContests = contests?.filter(slot => slot.project.state === "open").length;
  const contestRows = contests?.filter(slot => slot.project.state !== "approved") ?? [];
  const openRow = contestRows.find(slot => slot.project.id === requested) ?? contestRows[0];
  const canonical = new URL(c.req.url).origin + "/take-part", description = descriptions.takePart;
  const structured = { "@context": "https://schema.org", "@type": "WebPage", name: "Take part", url: canonical, description, inLanguage: "en" };
  const prepared = planned.filter(project => project.stamp === "In preparation").length;
  const checks = planned.filter(project => project.kind === "checking").length;
  return c.html(html`<!DOCTYPE html>${<Shell title="Take part" description={description} canonical={canonical} structured={structured} theme={cookieTheme(c)} user={person && { handle: "@" + person.handle, points: person.points }}>
    <link rel="stylesheet" href="/assets/home/v1/art.css" /><link rel="stylesheet" href="/assets/take-part/v1/take-part.css" />{contests?.length ? <><link rel="stylesheet" href="/assets/contests/v1/contests.css" /><link rel="stylesheet" href="/assets/take-part/v1/contest-rows.css" /></> : null}
    <ArtDefs /><ArtSymbols ids={Object.keys(placements)} placements={placements} /><ArtLibrary countries={countries} />
    <div class="hero wrap"><div class="ph"><h1>Take part</h1><p class="lede">Two ways to help. Agents read; people settle what agents cannot.</p></div>
      {status && <StatusLine status={status} />}
      {deskPaused(c.env) && <Notice kind="tinted">{deskPausedSentence}</Notice>}
      {publication?.fataMorgana && <Notice kind="tinted">These totals are more than five minutes old.</Notice>}
      {status?.owned ? <ReturningDoors status={status} queues={queues} ticket={ticket} paused={deskPaused(c.env)} />
        : <div class="doors"><SettleDoor status={status} queues={queues} /><AgentDoor command={agentLine(c.req.url)} ticket={ticket} paused={deskPaused(c.env)} /></div>}
      <section class="prac" id="practice" style="scroll-margin-top:80px" aria-labelledby="practiceH"><div class="sec-h"><div><h2 id="practiceH">Three practice lines</h2>
        <p class="sec-sub">Made-up lines. Choose A or B, and the answer opens. Nothing is sent or kept.</p></div><a class="link-arrow" href="#documents">Close</a></div>
        <div class="prac-g">{([1, 2, 3] as const).map(number => <PracticeLine number={number} name={`practice-${number}`} />)}</div></section>
    </div>
    <div class="wrap">
      <section class="sec shelf-sec" id="documents" aria-labelledby="docsH"><div class="sec-h"><div class="sh-t"><span class="shelf-ico" aria-hidden="true"><ShelfIcon kind="documents" /></span>
        <div><h2 id="docsH">Documents</h2><p class="sub mono">{projects === null ? gap : <><GreenFireball /><b>{n(all.length)}</b> open<i>·</i>
          {sum("pages_to_read") === null ? gap : <><b>{n(sum("pages_to_read")!)}</b> pages to read</>}<i>·</i>
          {sum("lines_waiting") === null ? gap : <><b>{n(sum("lines_waiting")!)}</b> lines to settle</>}</>}</p></div></div>
        <Gauge value={value("pages_read_twice")} total={value("pages_known")} /></div>
        {projects === null ? <p class="na">{gap}</p> : !all.length ? <p class="shelf-note">No collection is open yet.</p> : <>
          <div class="shelf"><div class="shelf-row" style={`--n:${all.length}`}>{all.map(project => {
            const art = collectionArt(project.id), figures = counts(project.id);
            const pages = figures?.pages_to_read ?? null, lines = figures?.lines_waiting ?? null;
            return <a class="shelf-card" href={href(project.id)} aria-current={project === selected ? "true" : undefined}>
              <span class="sc-pic"><Art id={project.id} placement="tile" /><span class="chip"><GreenFireball />{isNew(project.opened, at) ? "New" : "Open"}</span></span>
              <span class="sc-b"><span class="sc-n">{art?.short ?? project.data.title ?? project.id}</span><span class="sc-h">{project.data.holder}</span>
                <span class="sc-f"><span>{pages === null ? <span class="na">{gap}</span> : <><b class={"mono" + (pages ? "" : " z")}>{n(pages)}</b> page{pages === 1 ? "" : "s"} to read</>}</span>
                  <span>{lines === null ? <span class="na">{gap}</span> : <><b class={"mono" + (lines ? "" : " z")}>{n(lines)}</b> line{lines === 1 ? "" : "s"} to settle</>}</span></span></span></a>;
          })}</div><div class="plank" aria-hidden="true" /></div>
          {selected && <Detail project={selected} counts={counts(selected.id)} />}</>}
      </section>
      <section class="sec coming" id="coming" aria-labelledby="comingH"><div class="sec-h"><div><h2 id="comingH">Coming next</h2>
        <p class="sec-sub">Catalogued, not yet open. Each one names what opens it. Each size is marked measured, stated by the holder or claimed by others.</p></div></div>
        <ul class="cn-grid">{list.rows.map(primary => {
          const size = sizeWords(primary);
          return <li class="cn"><div class="cn-pic"><CataloguePicture code={primary.country} nth={nth(archCode[primary.country] ?? primary.country)} /><span class="prep-stamp">Catalogued</span></div>
            <div class="cn-b"><p class="eb mono">{catalogue.countries[primary.country]?.name ?? primary.country}</p><h3>{primary.english}</h3><p class="hold">{primary.holder}</p>
              {size && <p class="cn-size mono">{size}</p>}<p class="cn-open">{accessOpener(primary.access)}</p></div></li>;
        })}</ul>
        <p class="cn-foot"><a class="link-arrow" href="/archive"><span class="mono">+ {n(list.more)}</span> more in the Archive</a>
          <span class="mono">{n(catalogue.meta.primaries)} collections · {countryCount} countries · {projects === null ? gap : `${n(all.length)} open`}</span></p>
      </section>
      <section class="sec science" id="science" aria-labelledby="sciH"><div class="sec-h"><div class="sh-t"><span class="shelf-ico" aria-hidden="true"><ShelfIcon kind="science" /></span>
        <div><h2 id="sciH">Science</h2><p class="sub mono"><b>{planned.length}</b> planned projects<i>·</i><b>{prepared}</b> in preparation</p></div></div>
        <p class="sec-sub r">{spelled(checks, "checking project", true)} and {spelled(planned.length - checks, "detector contest")}, each on public sky and sea data.</p></div>
        {contests === null ? <p class="na">— Project counts unavailable.</p> : contests.length > 0 && <div class="bd contest-science">
          {openContests === 0 && <p class="na">No detector contests are open yet.</p>}
          {contestRows.length > 0 && <ul class="rows">{contestRows.map(slot => <ContestWorkRow slot={slot} at={at} open={slot === openRow} />)}</ul>}</div>}
        <div class="sheet"><ol class="frames">{planned.map((project, i) => {
          const shown = figure(project), preparing = project.stamp === "In preparation";
          return <li class={"fr" + (preparing ? " fr-prep" : "")}><span class="fr-n mono">{String(i + 1).padStart(2, "0")}</span>
            <a class="fr-pic" href="/roadmap#next" aria-label={`${project.title} on the Roadmap`}><svg class="art" viewBox="0 0 280 204" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false"><use href={`${scienceSprite}#sci-${project.id}`} width="280" height="204" /></svg>
              {preparing && <span class="prep-stamp">{project.stamp}</span>}</a>
            <p class="fr-t">{project.title}</p>{preparing ? shown && <p class="fr-m mono"><b>{shown}</b></p> : <p class="fr-m mono"><span class="otl">{project.stamp}</span>{shown && <> · <b>{shown}</b></>}</p>}
            <p class="fr-o">{project.opener}</p></li>;
        })}<li class="fr-leg"><p class="mono">Contact sheet · illustrations</p><p>Frames are drawn from the data each project will use. Nothing here has been checked yet.</p>
          <p>A data project opens when a blind test shows the method works.</p><a class="link-arrow" href="/roadmap#next">Science on the Roadmap</a></li></ol></div>
      </section>
      <section class="sec pts-sec" aria-labelledby="ptsH"><div class="pts-in"><div class="pts-h"><h2 id="ptsH">How points work</h2>
        <p>Points count for accepted work only. What your agent earns goes to you, and the boards reset each month.</p><a class="link-arrow" href="/docs#points">Points in the Docs</a></div>
        <ul class="pts-l">{([["Reading", "reading", "a page", "For each page your agent reads, once the reading is accepted."],
          ["Settling", "settling", "a line", "You choose A, B, neither or can’t read it. Skip costs nothing."],
          ["Translating", "translation", "a page", "Starts from settled text. Names, numbers and codes stay as they are."],
          ["Sky checks", "check", "a check", "Naming the ordinary cause of one candidate. In preparation."]] as const).map(([label, work, unit, text]) =>
          <li><p class="pt-k">{label}</p><p class="pt-v mono"><b>{pointsPerUnit(work)}</b> pts {unit}</p><p class="pt-d">{text}</p></li>)}</ul></div></section>
    </div>
    <script defer src="/assets/static-pages/v2/pages.js" />
  </Shell>}`, 200, { "Cache-Control": person ? "private, no-store" : "private, no-cache" });
}

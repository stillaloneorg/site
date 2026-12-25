import { usStates } from "../discovery/places";
import { currentPublicCopy } from "../discovery/fields";
import { conclusions, copyFilters } from "../discovery/membership";
import { allPage, allSize, allSlice, frontOf, isEnglish } from "../home/shared";
import { Art, hasArt, tileSprite } from "../home/art";
import type { Context } from "hono";
import { html, raw } from "hono/html";
import { shellUser, now, type AccountEnv } from "../accounts/session";
import { drawingStyles, SpottingCard } from "../design/drawings";
import { cookieTheme, Shell } from "../design/shell";
import { stampState } from "../desk/stamps";
import { STALE_AFTER_SECONDS, utc } from "../pages/status";
import { readTotals } from "../desk/totals";
import { catalogue, kindLabels, shortYears } from "./catalogue";
import { projectRef } from "../discovery/site";
import mappings from "./projects.json";
import cases from "./cases.json";
import { atlasPlate, illustrations, positions, methodIcons, copyIcon } from "./art";
import { readDescription } from "./descriptions";
import { cardInfo, searchArchive, searchCoverage, searchPairs, searchWindow, type CopyRow } from "./search";
import { parseOriginal } from "./text";

type Primary = typeof catalogue.collections[number];
type Project = { id: string; state: string; title: string; holder: string; language: string; holder_units?: string;
  opened: number | null; shown: number | null };
type NamedCase = { name: string; year: string | number; query: string; collections: string[]; checked: string };

type Progress = Record<string, number>;
// A project maps to one catalogue id or to several, the first being its primary; every id it lists counts as mapped.
const projectMappings: Record<string, string | string[]> = mappings;
export const catalogueIds = (project: string) => [projectMappings[project] ?? []].flat();
/** Catalogue entries that no registry project carries: the one count of "not open yet" for Home and Take part. */
export const entriesLeft = catalogue.meta.primaries - new Set(Object.values(projectMappings).flat()).size;
const number = (n: number) => n.toLocaleString("en-US");
const count = (n: number, noun: string) => `${number(n)} ${noun}${n === 1 ? "" : "s"}`;
export const countryCount = Object.keys(catalogue.countries).filter(code => code !== "INT").length;
const countryName = (code: string) => catalogue.countries[code.toUpperCase()]?.name ?? code;
// The registry validator accepts any non-empty language, so a tag Intl rejects shows as written instead of failing the page.
export function languageName(code: string) {
  try { return new Intl.DisplayNames(["en"], { type: "language" }).of(code) ?? code; } catch { return code; }
}
const path = (document: string) => "/archive/" + document.split("/").map(encodeURIComponent).join("/");
const query = (values: Record<string, string>) => "/archive?" + new URLSearchParams(values);
const checkedCases = () => (cases as NamedCase[]).filter(item => item.checked);
export const countriesOf = (project: string) => catalogueIds(project).flatMap(id => catalogue.collections.find(entry => entry.id === id)?.country ?? []);
// Looked up by id: the world map asks for every open collection once per country.
const primaries = new Map(catalogue.collections.map(primary => [primary.id, primary]));
export const primaryOf = (project: string) => primaries.get(catalogueIds(project)[0]);
// A project made of several catalogue entries has no size, years or second title of its own: the first entry's would pass for the whole.
export const onlyEntryOf = (project: string) => catalogueIds(project).length === 1 ? primaryOf(project) : undefined;
// The first tier with a figure: measured, then stated by the holder, then claimed by others (design.md D-7). `value` only ranks and scales.
export type Tier = "measured" | "stated" | "claimed";
type Sized = { pages: Partial<Record<Tier, { as_written: string; value: number } | null>> };
export function pagesOf(primary?: Sized) {
  const tier = (["measured", "stated", "claimed"] as const).find(tier => primary?.pages[tier]);
  return tier && { ...primary!.pages[tier]!, tier };
}
const tierWords: Record<Tier, string> = { measured: "measured", stated: "stated by the holder", claimed: "claimed" };
/** An entry's size as written, with " pages" when it has no unit of its own, then its tier's words; null without a figure. */
export function sizeWords(primary?: Sized) {
  const figure = pagesOf(primary);
  return figure ? `${figure.as_written}${/[\d+]$/.test(figure.as_written) ? " pages" : ""}, ${tierWords[figure.tier]}` : null;
}
/** The country a project's files are held in, "int" for an international body; a prefix with no country of its own, such as "su", stays as written. */
export const countryOf = (project: string) => primaryOf(project)?.country.toLowerCase() ?? (/^(un|eu|official)-/.test(project) ? "int" : project.split("-")[0]);

function Examples() {
  const examples = checkedCases().slice(0, 4);
  return examples.length > 0 && <div class="sx-try" role="group" aria-label="Example searches"><span class="q">Try</span>
    {examples.map(item => <a class="xchip" rel="nofollow" href={query({ q: item.query })}>{item.name}</a>)}</div>;
}

function GreatSilence({ finished }: { finished: number | null }) {
  return <div class="rs-none"><b>Nothing in the finished text yet.</b>{" "}
    {finished === null ? "— Finished documents unavailable." : `The search reads the ${number(finished)} finished documents only; the rest are still being read, and a name may be waiting in one of them.`}
    <Examples /></div>;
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

function Tags({ project }: { project: Project }) {
  return <>{project.opened !== null && project.opened <= now() && now() - project.opened < 14 * 86400 && <span class="chip">new</span>}
    {project.shown === 0 && <span class="chip">Text only</span>}</>;
}

// The catalogue's entries by page figure, largest first, leaving out an excluded entry and the children of one; /archive and Work rank with it.
export function rankedCatalogue(excluded: Set<string>) {
  return catalogue.collections.filter(primary => !excluded.has(primary.id) && !(primary.parent && excluded.has(primary.parent)))
    .sort((a, b) => (pagesOf(b)?.value ?? 0) - (pagesOf(a)?.value ?? 0));
}

// Each entry ranks once, by the figure of its first tier (pagesOf), as rankedCatalogue does.
export function largest(code: string, collections: Primary[] = catalogue.collections) {
  const top = collections.filter(primary => primary.country === code.toUpperCase() && pagesOf(primary))
    .sort((a, b) => pagesOf(b)!.value - pagesOf(a)!.value)[0];
  return top ? top.english + " · " + sizeWords(top) : "named in the full catalogue";
}

// Home passes open collections. Archive passes open and paused collections and the current filters.
// A failed registry read passes null on either page. The list of countries passes its own addresses for the circles.
export function WorldMap({ open, selected = "", filters, link }: { open: string[] | null; selected?: string; filters?: URLSearchParams; link?: (code: string) => string }) {
  const compact = !!filters;
  const round = (n: number) => Math.round(n * 10) / 10;
  return <svg id="worldMap" class={filters && "atlas-svg"} viewBox="0 0 630 300" role="group" aria-label={`World map of the ${number(catalogue.meta.primaries)} catalogued collections, one circle per country`}>
      {raw(atlasPlate)}<g id="circles">{Object.entries(catalogue.countries).map(([code, country]) => {
        const [lon, lat, label] = positions[code];
        const x = round((lon + 169) * 1.75), y = round((84 - lat) * 2.1);
        const r = round(Math.max(2.3, 30 * Math.sqrt(country.collections / 203)));
        const opened = open?.filter(id => countryOf(id) === code.toLowerCase()).length ?? 0;
        const phone = ({ US: [["United", "States"], x - r - 4, y - 3, "end"], GB: [["United", "Kingdom"], x - r - 4, y - 14, "end"], BR: [["Brazil"], x + r + 4, y + 5, "start"], FR: [["France"], x - 36, y + 14, "end"], ES: [["Spain"], x - 24, y + 20, "end"], INT: [["International", "bodies"], 2, y + r + 14, "start"] } as Record<string, [string[], number, number, string]>)[code];
        return <a rel={link ? undefined : "nofollow"} href={link ? link(code) : change(filters, "country", code.toLowerCase())} class={"ctry" + (selected === code.toLowerCase() ? " on" : "")} data-country={code.toLowerCase()}>
          <title>{country.name}, {count(country.collections, "collection")} catalogued.{!compact && ` Largest: ${largest(code)}.`}{open === null ? " — Collection status unavailable." : compact ? opened > 0 && ` ${opened} open now.` : ` Open now · ${opened} of ${country.collections}`}</title>
          <circle class="hit" cx={x} cy={y} r={Math.max(r, 7)} /><circle class="ring" cx={x} cy={y} r={round(r + 3.5)} />
          <circle class={"c " + (opened ? "c-open" : "c-cat")} cx={x} cy={y} r={r} />
          {opened > 0 && <circle class="livedot" cx={round(x + r * .72)} cy={round(y - r * .72)} r={3} />}
          {(label || code === "INT") && <text class="wl wide-label" x={label ? x + label[0] : x} y={label ? y + label[1] : y + r + 12} text-anchor={label?.[2] ?? "middle"}>{country.name}</text>}
          {phone && <text class="wl phone-label" x={phone[1]} y={phone[2]} text-anchor={phone[3]}>{phone[0].map((line, index) => <tspan x={phone[1]} dy={index ? 15 : 0}>{line}</tspan>)}</text>}
        </a>;
      })}</g></svg>;
}

function LanguageSwitch({ language, name }: { language: string; name: string }) {
  return isEnglish(language) ? <span class="seg-static">English original</span> : <fieldset class="seg"><legend class="sr-only">Language of the text</legend>
    <label><input type="radio" name={name} value="original" checked />Original</label><label><input type="radio" name={name} value="en" />English</label></fieldset>;
}

function queryScan(page: string, digest: string) {
  return "/archive/_scan?" + new URLSearchParams({ page, size: "small", v: digest });
}

// The stacked bar of catalogued collections by kind of holder, entries without a kind left out; /archive and Home draw it.
export function HolderBar() {
  const kinds = kindLabels.map(label => ({ label, n: catalogue.collections.filter(primary => primary.kind === label).length }));
  const total = kinds.reduce((sum, kind) => sum + kind.n, 0);
  let x = 0;
  return <><svg class="hbar" viewBox="0 0 1000 28" preserveAspectRatio="none" role="img" aria-label={kinds.map(kind => kind.label + " " + kind.n).join(", ")}>{kinds.map((kind, i) => {
      const width = kind.n / total * 1000, start = x; x += width;
      return <rect class="hseg" x={start} y={0} width={Math.max(0, width - 2)} height={28} style={{ "--mix": (90 - i * 8) + "%" }}><title>{kind.label}: {kind.n}</title></rect>;
    })}</svg><svg class="hlead" viewBox="0 0 1000 30" preserveAspectRatio="none" aria-hidden="true">{kinds.map((kind, index) => {
      const before = kinds.slice(0, index).reduce((sum, item) => sum + item.n, 0);
      // As drawn: from the middle of the segment to the start of its label column (nine columns, 12 px gaps at about 1,100 px wide).
      return <path d={`M${(before + kind.n / 2) / total * 1000} 0V6L${index * (1000 + 11) / kinds.length + .5} 24V30`} vector-effect="non-scaling-stroke" />;
    })}</svg><div class="hlabels">{kinds.map(kind => <span class="hl"><b>{kind.n}</b><span class="hn">{kind.label}</span></span>)}</div></>;
}

function Holders() {
  return <section class="holders wrap" aria-labelledby="holdH"><div class="holders-head"><h2 id="holdH" class="h3">Who holds the files</h2><p>Catalogued collections, by kind of holder</p></div>
    <HolderBar /></section>;
}

export async function Band({ c, newest, failed }: { c: Context<AccountEnv>; newest?: Pick<CopyRow, "document" | "commit">; failed: boolean }) {
  let citationFailed = failed;
  const readCitation = async () => {
    if (!newest) return null;
    try {
      const reading = stampState(c.env.DB, newest.document);
      reading.catch(() => {}); // The await below reports it; a missing copy ends first.
      const object = await c.env.SCANS.get(`published/${newest.document}/r1.json`);
      if (!object) throw new Error();
      const copy = await object.json<{ document: string; revision: number; files: Record<string, string> }>();
      if (copy.document !== newest.document || copy.revision !== 1) throw new Error();
      const pages = parseOriginal(copy.files[newest.document.split("/").at(-1)! + ".md"]);
      const page = pages.find(page => page.lines.length);
      if (!page) throw new Error();
      const line = page.lines[0], file = newest.document.slice(0, newest.document.lastIndexOf("/"));
      const address = file + "/" + page.page + "/l" + line.n;
      const permalink = new URL(path(newest.document), c.req.url).href + "#" + page.page + "-l" + line.n;
      const citation = { address, sha: newest.commit, stamped: "", payload: `Still Alone, ${newest.document}, ${address}, commit ${newest.commit}, ${permalink}, CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/), Quoted as published.` };
      const stamp = await reading;
      if (stamp?.state === "stamped") citation.stamped = ` · stamped ${stamp.night.replace(/^proofs\//, "")} 02:30 UTC`;
      return citation;
    } catch { citationFailed = true; return null; }
  };
  const readStampWords = async () => { try {
    const stamp = await c.env.DB.prepare(`SELECT item, detail ->> '$.height' AS height FROM events
      WHERE kind = 'stamp' AND action = 'confirmed' ORDER BY id DESC LIMIT 1`).first<{ item: string; height: number }>();
    const night = stamp?.item.replace(/^proofs\//, "");
    return stamp ? ["Stamped nightly.", `At 02:30 UTC, with Bitcoin block ${number(stamp.height)} as of ${night === new Date(now() * 1000).toISOString().slice(0, 10) ? "today" : night}.`]
      : ["Changes to published files are stamped nightly.", "No confirmed stamp yet."];
  } catch { return ["Stamped nightly.", "— Latest stamp unavailable."]; } };
  const [stampWords, citation] = await Promise.all([readStampWords(), readCitation()]);
  return <section class="hk band" aria-label="About this text"><div class="wrap hk-grid"><div><h2>How to cite a passage</h2>
    {citationFailed ? <p>— Citation unavailable.</p> : citation ? <><p>Every line has an address. Quote the address and the commit it was stamped in, and anyone can check it against the holder's page.</p>
      <div class="cite"><code>{citation.address} · commit {citation.sha.slice(0, 7)}{citation.stamped}</code>
      <button class="copy-ico" type="button" data-copy={citation.payload} aria-label="Copy the citation">{raw(copyIcon)}</button><span class="copy-feedback" role="status" /></div></>
      : <><p>Each published line has a permanent address. Add the archive commit to cite the wording you read.</p>
        <div class="cite soonc"><code>collection/part · document · page · line</code><p class="mono">Example of the form. The first citation appears when a document is published.</p></div></>}</div>
    <div><h2>How this text was made</h2><ol class="mk-steps">
      <li>{raw(methodIcons[0])}<div><b>Two readers.</b> <span>Each reads the page alone and types what is there.</span></div></li>
      <li>{raw(methodIcons[1])}<div><b>People settle.</b> <span>A third agent or a person settles differences between readings.</span></div></li>
      <li>{raw(methodIcons[2])}<div><b>{stampWords[0]}</b> <span>{stampWords[1]}</span></div></li></ol></div>
    <PrivacyNotice /></div></section>;
}

export function PrivacyNotice() {
  return <div><h2>Something wrong or private?</h2><p>A misread letter, a name that should not be public, a page the holder withdrew.</p>
    <p>Write to <a href="mailto:firstcontact@stillalone.org">firstcontact@stillalone.org</a>.</p></div>;
}

function Snippet({ text }: { text: string }) {
  return <>{text.split("\uE000").map((part, i) => {
    if (!i) return part;
    const end = part.indexOf("\uE001");
    return end < 0 ? part : <><mark>{part.slice(0, end)}</mark>{part.slice(end + 1)}</>;
  })}</>;
}

function ResultYears({ years, link }: { years: Map<string, number>; link: (year: string) => string }) {
  const ordered = [...years.keys()].sort(), first = Number(ordered[0]), last = Number(ordered.at(-1));
  if (ordered.length === 1) return <div class="g-year"><a class="ychip" rel="nofollow" href={link(ordered[0])}>
    Written in {first}<span class="mono">{count(years.get(ordered[0])!, "passage")}</span></a></div>;
  const width = 220 / (last - first + 1), max = Math.max(...years.values());
  return <div class="g-year"><h3>Written year</h3><div class="hist"><svg viewBox="0 0 220 70" role="img" aria-label={`Passages by year, ${first} to ${last}`}>
    {ordered.map(year => {
      const n = years.get(year)!, height = Math.max(2, n / max * 50);
      return <a rel="nofollow" href={link(year)}><rect class="h-b" x={(Number(year) - first) * width + .5} y={54 - height} width={Math.max(1.5, width - 1.2)} height={height}><title>{year}: {n}</title></rect></a>;
    })}
    <line class="h-ax" x1="0" x2="220" y1="54" y2="54" /><text class="h-t" x="0" y="67">{first}</text>
    {last !== first && <text class="h-t" x="220" y="67" text-anchor="end">{last}</text>}
  </svg></div></div>;
}

type Choice = { value: string; label: string; n?: number; path?: string };
const labels = { place: "Sighting place", year: "Sighting year", case: "Named case", collection: "Collection",
  conclusion: "Conclusion", language: "Language" };
type Field = keyof typeof labels;
const fields = Object.keys(labels) as Field[];
const mainFields = fields.slice(0, 4);
type Choices = Record<Field, Choice[]>;

const noChoices = (): Choices => ({ place: [], year: [], case: [], conclusion: [], collection: [], language: [] });

// Collection and language stay empty here: they come from the registry.
async function browseChoices(db: D1Database) {
  const options = noChoices();
  let undetermined: number | null = null, asOf: number | null = null, failed = false;
  try {
    const rows = await db.prepare(`SELECT path, kind, value, documents, snapshot,
      CASE WHEN kind = 'hub' THEN header ->> '$.undetermined' END AS undetermined FROM browse_pages
      WHERE kind IN ('country','state','year','case','conclusion','hub') ORDER BY documents DESC, value`)
      .all<{ path: string; kind: "country" | "state" | "year" | "case" | "conclusion" | "hub";
        value: string; documents: number; snapshot: number; undetermined: number | null }>();
    asOf = rows.results[0]?.snapshot ?? null;
    for (const { kind, path, value, documents: n, undetermined: missing } of rows.results) {
      if (kind === "hub") undetermined = missing;
      else if (kind === "country") options.place.push({ value, label: countryName(value), n, path });
      else if (kind === "state") options.place.push({ value: "us-" + value, label: usStates[value], n, path });
      else if (kind === "case") options.case.push({ value: path.slice(7), label: value, n, path });
      else options[kind].push({ value, label: kind === "conclusion" ? conclusions[value] ?? value : value, n, path });
    }
    options.year.sort((a, b) => a.value.localeCompare(b.value));
  } catch { failed = true; }
  return { options, failed, undetermined, asOf };
}
type Browse = Awaited<ReturnType<typeof browseChoices>>;

// Two rows of cards, and as many lines in the Collection menu; the rest wait behind a link to the full list.
const collectionsFront = 10;
const cataloguePageSize = 20;
function pageNumber(value: string | null, size: number) {
  const page = Number(value);
  return Number.isSafeInteger(page) && page > 1 && page <= Number.MAX_SAFE_INTEGER / size ? page : 1;
}

// Paging changes only one list. Filter links and forms start both lists over.
function pageLink(url: string, field: "page" | "catalogue_page", page: number) {
  const params = new URL(url).searchParams;
  params.set(field, String(page));
  return "/archive?" + params;
}

function validated(input: URLSearchParams, options: Choices) {
  const params = new URLSearchParams();
  for (const field of fields) {
    const value = input.get(field);
    if (value && options[field].some(o => o.value === value)) params.set(field, value);
  }
  const country = input.get("country");
  if (country && Object.hasOwn(catalogue.countries, country.toUpperCase())) params.set("country", country.toLowerCase());
  for (const key of ["from", "to"]) {
    const value = input.get(key);
    if (value && /^\d{4}$/.test(value)) params.set(key, value);
  }
  if (input.get("english") === "1") params.set("english", "1");
  const words = input.get("q")?.trim();
  if (words) params.set("q", words);
  const page = pageNumber(input.get("page"), 50);
  if (page > 1) params.set("page", String(page));
  return params;
}

function change(params: URLSearchParams | undefined, field: string, value: string) {
  const next = new URLSearchParams(params);
  next.delete("page");
  if (value) next.set(field, value); else next.delete(field);
  if (field === "from" && value) next.set("to", value);
  return "/archive" + (next.size ? "?" + next : "");
}

/** The full list of the collections that the current filters leave; the filters stay in the address. */
function allCollections(params: URLSearchParams, page: number) {
  const next = new URLSearchParams(params);
  next.delete("page");
  next.set("all", String(page));
  return "/archive?" + next + "#results";
}

// An open collection whose every page is held counts no page: nothing is missing, there is only the holder to go to.
export const linksOnly = "Links only. Read these files at the holder.";

function Gauge({ totals }: { totals?: Progress }) {
  const known = totals?.pages_known, published = totals?.pages_finished;
  if (!known || published === undefined) return <span class="g-t">— Collection progress unavailable.</span>;
  return <span class="gauge"><span class="g-line" aria-hidden="true"><i style={{ width: Math.min(100, Math.round(published / known * 1000) / 10) + "%" }} /></span>
    <span class="g-t mono"><b>{number(published)}</b> of {number(known)} pages published</span></span>;
}
const openers = {
  place: "Opens with the first published document that gives a sighting place.",
  year: "Opens with the first published document that dates a sighting. Written date and sighting date are kept apart.",
  case: "Opens when a case has published documents from at least one collection.",
};

function Preparing({ field, totals }: { field: keyof typeof openers; totals?: Progress }) {
  return <><span class="stamp">In preparation</span><p>{openers[field]}</p><Gauge totals={totals} /></>;
}

function Filters({ params, browse, totals, today }: { params: URLSearchParams; browse: Browse; totals?: Progress; today: boolean }) {
  const { options, failed } = browse;
  const menu = (field: Field) => <>
    <p class="fp-h">{labels[field]}</p>
    {options[field].length ? (field === "collection" ? frontOf(options.collection, collectionsFront, options.collection.find(o => o.value === params.get("collection")))
      : options[field]).map(({ label, value, n }) => {
      const on = params.get(field) === value;
      return <a class={"ck" + (on ? " on" : "")} rel="nofollow" aria-current={on ? "true" : undefined}
        href={change(params, field, on ? "" : value)}><span class={field === "case" ? "case-name" : undefined}>{label}</span>
        {n !== undefined && <span class="n mono">{number(n)}</span>}</a>;
    }) : field === "collection" || field === "language" ? <p>No collections listed.</p>
      : failed ? <p>— Sighting filters unavailable.</p>
      : field === "conclusion" ? <p>No conclusions listed.</p>
      : <div class="soon-mini"><Preparing field={field} totals={totals} /></div>}
    {field === "collection" && options.collection.length > collectionsFront &&
      <a class="arrow" href="/archive?all=1#results">Show all {number(options.collection.length)} collections</a>}
  </>;
  const chevron = <svg class="chev" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="m2 4 4 4 4-4" /></svg>;
  const q = params.get("q") ?? "";
  return <div id="filters"><div class="a-search">
    <form action="/archive" method="get" class="sx sx-xl" role="search">
      <label class="sr-only" for="archive-query">Search the archive</label>
      <button class="sx-ico" type="submit" aria-label={today ? "Search the catalogue" : "Search the finished text"}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5L20 20" /></svg></button>
      <input id="archive-query" type="search" name="q" value={q} aria-keyshortcuts="/"
        placeholder={today ? "Search collections, holders and countries" : "Search the published text, collections and holders"} /><span class="short-hint" aria-hidden="true">Search archive</span><kbd aria-hidden="true">/</kbd>
      {[...params].map(([key, value]) => key !== "q" && key !== "page" && <input type="hidden" name={key} value={value} />)}
    </form>
    <details class="fsheet" name="archive-menu"><summary class="fbtn big">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h2M10 17h10" /><circle cx="16" cy="7" r="2" /><circle cx="8" cy="17" r="2" /></svg>Filters</summary>
      <form class="sheet" method="get" action="/archive"><div class="sh-top"><b>Filters</b><span class="mono">{count(catalogue.meta.primaries, "collection")}</span></div>
        <div class="sh-body">
          {q && <input type="hidden" name="q" value={q} />}
          {params.has("country") && <input type="hidden" name="country" value={params.get("country")!} />}
          {fields.map(field => <label class="sh-g">{labels[field]}<select name={field}>
            <option value="">Any</option>{options[field].map(o => <option class={field === "case" ? "case-name" : undefined} value={o.value} selected={params.get(field) === o.value}>{o.label}{o.n !== undefined && " · " + number(o.n)}</option>)}
          </select></label>)}
          {["from", "to"].map(key => <label class="sh-g">Written {key}<input type="number" min="1000" max="9999" name={key} value={params.get(key) ?? ""} /></label>)}
          <label><input type="checkbox" name="english" value="1" checked={params.has("english")} /> Has a translation</label>
        </div><div class="sh-foot"><a class="btn btn-quiet" href="/archive">Clear all</a><button class="btn btn-primary" type="submit">Apply filters</button></div>
      </form>
    </details>
  </div>
  <div class="frow" role="group" aria-label="Narrow the archive">
    {mainFields.map(field => {
      const active = options[field].find(o => o.value === params.get(field));
      return <details name="archive-menu" class={"fdd" + (active ? " active" : "")}><summary class="fbtn"><span class="fl">{labels[field]}</span>
        {active && <span class="fv"><span class={field === "case" ? "case-name" : undefined}>{active.label}</span></span>}{chevron}</summary>
        <div class="fpanel">{menu(field)}</div></details>;
    })}
    <details name="archive-menu" class="more-f fdd"><summary>More filters {chevron}</summary><div class="fpanel">{menu("conclusion")}{menu("language")}</div></details>
    <span class="frow-note">{today ? "Filters fill in as documents are published." : "Filters combine with search in the address."}</span>
  </div></div>;
}

const countries = Object.entries(catalogue.countries).sort(([, a], [, b]) => a.name.localeCompare(b.name));
const ten = countries.filter(([code]) => code !== "INT").sort(([, a], [, b]) => b.collections - a.collections).slice(0, 10);
const artKey = (code: string) => illustrations[code.toLowerCase()] ? code.toLowerCase() : "generic";

export function CountryArt({ code }: { code: string }) {
  return <svg class="art" viewBox="0 0 280 204" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><use href={tileSprite + "#ca-" + artKey(code)} width="280" height="204" /></svg>;
}

function Atlas({ params, projects, failed, options, matches }: { params: URLSearchParams; projects: Project[]; failed: boolean;
  options: Choices; matches: CopyRow[] }) {
  const held = new Set(matches.map(copy => copy.country));
  const collections = new Set(matches.map(copy => copy.collection));
  const selected = params.get("country") ?? "";
  const active = [...params].filter(([key]) => key !== "page");
  const reading = projects.filter(p => p.state === "open");
  const open = (code: string) => reading.filter(p => countryOf(p.id) === code.toLowerCase()).length;
  // With no filter on, a country leads to its page; with one, it narrows the results, as the map's circles always do.
  const link = (code: string) => active.length ? change(params, "country", code.toLowerCase()) : "/archive/country/" + code.toLowerCase();
  const map = <WorldMap open={failed ? null : reading.map(p => p.id)} selected={selected} filters={params} />;
  const list = <details class="all-countries" id="countries"><summary class="arrow">All {countries.length}, A to Z</summary>
    <div>{countries.map(([code, country]) => <a rel={active.length ? "nofollow" : undefined} href={link(code)}>{country.name} <span class="mono">{country.collections}</span></a>)}</div></details>;
  return <section class="browse wrap" aria-label="Browse by where the files are held">
    {active.length > 0 && <div class="strip-in" aria-label="Active filters">
      {held.size === 1 && <div class="strip-held"><span class="mono">Held in</span><b>{countryName(matches[0].country)}</b>
        <span class="mono">{count(matches.length, "document")} · {count(collections.size, "collection")}</span></div>}
      <div class="strip-chips">{active.map(([key, value]) => {
        const choice = options[key as Field]?.find(o => o.value === value);
        const label = key === "country" ? countryName(value) : choice?.label ?? value;
        const prefix = key === "place" ? "Happened in" : key === "country" ? "Held in" : key === "q" ? "Text has" : key === "year" ? "" : labels[key as Field] ?? key;
        return <a class="xchip" rel="nofollow" href={change(params, key, "")}>{prefix} <b class={key === "case" ? "case-name" : undefined}>{label}</b>
          <span class="sr-only">Remove filter</span><svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6" /></svg></a>;
      })}<a class="clear" href="/archive">Clear all</a></div>
      <details class="atlas-switch"><summary class="arrow"><span>Show the atlas</span><span>Collapse atlas</span></summary></details>
    </div>}
      <div class="browse-grid"><figure class="atlas"><div class="atlas-head"><div><h2 class="h3">Where the files are held</h2>
        <p>One circle per country, its area set by the number of collections.</p></div>
        <div class="key"><span><i class="k-open" />open now</span><span><i class="k-cat" />catalogued</span></div></div>
        <div class="atlas-map">{map}</div>
        <figcaption class="atlas-strip"><span class="mono">{number(catalogue.meta.primaries)} collections · {countryCount} countries · international bodies · {failed ? "— Collection status unavailable." : reading.length + " open now"}</span>
          <a class="arrow" href="#countries">Country list</a></figcaption></figure>
        {!active.length && <div class="ctable"><div class="ct-head"><h2 class="h3">Countries</h2><span class="mono">collections</span></div>
          <div class="ct-rows">{ten.map(([code, country]) => {
            const n = open(code);
            return <a class="ct-row" data-country={code.toLowerCase()} href={link(code)}>
              <span class="ct-pic"><CountryArt code={code} /></span><span class="ct-name"><b>{country.name}</b></span>
              <span class="ct-n mono">{country.collections}</span>
              <span class={n ? "ct-open" : "ct-open cat"}>{failed ? "—" : n ? <><i class="dot" />{n} open</> : "Catalogued"}</span></a>;
          })}</div><div class="ct-foot"><span>The ten largest of {countries.length}</span></div>
        </div>}
      </div>{list}
    </section>;
}

function Collections({ projects, cards, all, allLink, entries, progress, failed, today, totals, more, paging }: { projects: Project[]; cards: Project[];
  all: number; allLink: (page: number) => string; entries: Primary[]; progress: Map<string, Progress>; failed: boolean; today: boolean; totals?: Progress; more: number;
  paging?: { url: string; page: number } }) {
  const end = paging ? paging.page * cataloguePageSize : entries.length;
  const shown = paging ? entries.slice(end - cataloguePageSize, end) : entries;
  return <>
    <div class="sec-head"><div><h2>Collections</h2>{today && <p>Documents appear here as they are published. Search covers collection names, holders and countries until then.</p>}</div>
      {failed ? <p>— Collection status unavailable.</p> : (projects.length || entries.length) ? <span class="sec-count mono"><b>{projects.filter(p => p.state === "open").length}</b> open · <b>{number(entries.length + more)}</b> catalogued</span> : null}</div>
    {!failed && !projects.length && !entries.length && <p>No matching collections.</p>}
    {projects.length > 0 && <><h3 class="sub-h"><i class="dot" />{all && !totals ? "Open now, pages published" : "Open now"} {totals && <Gauge totals={totals} />}</h3>
      {all > 0 ? <div class="all-countries"><div style="grid-template-columns:repeat(auto-fit,minmax(min(100%,560px),1fr))">{cards.map(p => {
        const row = progress.get(p.id), known = row?.pages_known;
        return <a href={path(p.id)}>{p.title} <span class="mono">{"\u00a0"}{countryName(countryOf(p.id))}{p.state === "paused" && " · paused"} · {known === undefined || row?.pages_finished === undefined ? "—"
          : known ? `${number(row.pages_finished)}\u00a0of\u00a0${number(known)}` : "links only"}</span></a>;
      })}</div></div> : <div class="grid5">{cards.map(p => <a class="ocard" href={path(p.id)}>
        <span class="oc-pic">{hasArt(p.id, "tile") ? <Art id={p.id} placement="tile" external /> : <CountryArt code={countryOf(p.id)} />}{p.state === "open" && <span class="pill-open"><i class="dot" />Open</span>}</span>
        <span class="oc-b"><span class="oc-k mono">{countryName(countryOf(p.id))} · {languageName(p.language)}</span>
          <b class="oc-n">{p.title}</b><span class="oc-h">{[p.holder, shortYears(onlyEntryOf(p.id)?.years)].filter(Boolean).join(" · ")}</span>
          <span>{p.state === "paused" && <span class="chip">Paused</span>} <Tags project={p} /></span>
          {progress.get(p.id)?.pages_known === 0 ? <span class="g-t">{linksOnly}</span> : <Gauge totals={progress.get(p.id)} />}</span></a>)}</div>}
      {projects.length > cards.length && <div class="more-row" style="margin-block:24px 36px">{!all ? <a class="btn btn-quiet" href={allLink(1)}>Show all {number(projects.length)} collections</a> : <>
        {all > 1 && <a class="btn btn-quiet" href={allLink(all - 1)}>Previous page</a>}
        {all * allSize < projects.length && <a class="btn btn-quiet" href={allLink(all + 1)}>Next page</a>}</>}</div>}</>}
    {entries.length > 0 && <><h3 class="sub-h">{failed ? "Catalogued" : "Catalogued, not yet open"}</h3>
      <div class="grid5">{shown.map(entry => <a class="ccat" href={entry.landing ?? undefined}>
        <span class="cc-pic"><CountryArt code={entry.country} /><span class="stamp on-art">Catalogued</span></span>
        <span class="cc-b"><b>{entry.english || entry.original}</b><span class="cc-h">{entry.holder} · {countryName(entry.country)}</span>
          {sizeWords(entry) && <span class="cc-l mono">{sizeWords(entry)}</span>}
          <span class="cc-h">{accessOpener(entry.access)}</span></span></a>)}</div></>}
    {paging && (paging.page > 1 || end < entries.length) && <nav class="more-row" aria-label="Catalogue pages">
      {paging.page > 1 && <a class="btn btn-quiet" rel="nofollow" href={pageLink(paging.url, "catalogue_page", paging.page - 1)}>Previous page</a>}
      {end < entries.length && <a class="btn btn-quiet" rel="nofollow" href={pageLink(paging.url, "catalogue_page", paging.page + 1)}>Next page</a>}
    </nav>}
    {more > 0 && <p class="quiet">{number(more)} more catalogued collections are listed by country in the atlas above. <a class="arrow" href="#countries">Open the country list</a></p>}
  </>;
}

function Example({ field }: { field: keyof typeof openers }) {
  return <div class="soon-ex"><span class="ex-tag mono">Example</span>
    {field === "place" ? <div class="ex-places">{[["United States", 1204], ["Brazil", 88], ["Spain", 64], ["United Kingdom", 41]].map(([name, n]) =>
      <span class="pl-row"><span>{name}</span><span class="pl-bar"><i style={{ width: Number(n) / 12.04 + "%" }} /></span><span class="mono">{number(Number(n))}</span></span>)}</div>
    : field === "year" ? <div class="ex-years">{[[1947, 38], [1948, 12], [1949, 11], [1952, 212], [1957, 98]].map(([year, n]) =>
      <span class="ychip">{year}<span class="mono">{n}</span></span>)}</div>
    : <div class="ex-case">{[["1964", "Socorro", "New Mexico, United States", "11"], ["1977", "Operação Prato", "Pará, Brazil", "23"]].map(([year, title, place, n]) =>
      <span class="case"><span class="case-y mono">{year}</span><span class="case-t"><b>{title}</b><span class="case-p">{place}</span></span>
        <span class="case-n mono">{n}<small>documents</small></span></span>)}</div>}
  </div>;
}

function Sightings({ params, browse, totals }: { params: URLSearchParams; browse: Browse; totals?: Progress }) {
  const { options, undetermined, failed } = browse;
  const pending = (["place", "year", "case"] as const).filter(field => !options[field].length);
  const rows = (state: boolean) => {
    const places = options.place.filter(o => o.value.startsWith("us-") === state);
    return places.map(o => <a class="pl-row" rel="nofollow" href={change(params, "place", o.value)}>
      <span>{o.label}</span><span class="pl-bar"><i style={{ width: 100 * o.n! / places[0].n! + "%" }} /></span><span class="mono">{number(o.n!)}</span></a>);
  };
  const decades = new Map<string, Choice[]>();
  for (const o of options.year) {
    const key = o.value.slice(0, 3) + "0s";
    decades.set(key, [...(decades.get(key) ?? []), o]);
  }
  return <section class="below wrap"><div class="sec-head"><div><h2>Where and when the sightings happened</h2>
    <p>Counts are of documents. A file can be held in a different country from the sighting it describes.</p>
    {browse.asOf !== null && <p>Counts as of {utc(browse.asOf)}.</p>}</div></div>
    {failed ? <p>— Sighting filters unavailable.</p> : <>
      {options.place.length > 0 && <><h3>Sighting places</h3><div class="places"><div><h4 class="pl-h">Countries</h4>{rows(false)}</div>
        {options.place.some(o => o.value.startsWith("us-")) && <div><h4 class="pl-h">United States, by state</h4><div class="pl-2">{rows(true)}</div></div>}</div></>}
      {undetermined ? <p class="und">Location undetermined: {count(undetermined, "document")}</p> : null}
      {options.year.length > 0 && <><h3>Sighting years</h3><div class="decades">{[...decades].map(([decade, years]) => <div class="dec"><h4>{decade}</h4>
        <div class="ychips">{years.map(o => <a class="ychip" rel="nofollow" href={change(params, "year", o.value)}>{o.label}<span class="mono">{number(o.n!)}</span></a>)}</div></div>)}</div></>}
      {options.case.length > 0 && <><h3>Named cases</h3><div class="cases">{options.case.map(o => <a class="case" rel="nofollow" href={change(params, "case", o.value)}>
        <b class="case-name">{o.label}</b><span class="case-n mono">{number(o.n!)}<small>{o.n === 1 ? "document" : "documents"}</small></span></a>)}</div></>}
      {pending.length > 0 && <div class="soon-grid">{pending.map(field => <article class="soon"><Example field={field} />
        <div class="soon-b"><h3>{labels[field]}s</h3><Preparing field={field} totals={totals} /></div></article>)}</div>}
    </>}
    <SpottingCard />
  </section>;
}

type Search = Awaited<ReturnType<typeof searchArchive>>;
function Card({ copy, project, signedOut, passages }: { copy: CopyRow; project?: Project; signedOut: boolean; passages?: ReturnType<typeof Matches> }) {
  const description = readDescription(copy);
  const [pages, scan, digest]: [number, string | null, string | null] = copy.card ? JSON.parse(copy.card) : [0, null, null];
  const title = description.title || copy.document;
  return <article class="dcard">
    {scan && signedOut ? <p class="scan-note">Sign in with a test account to see this scan.</p>
      : <a class="dc-pic" href={path(copy.document)} aria-label={"Open " + title}>
        {scan && digest ? <img class="dthumb" src={queryScan(scan, digest)} alt="" width="280" height="204" loading="lazy" />
          : <span>{scan ? "— Scan unavailable." : "Text only"}</span>}</a>}
    <div class="dc-b"><div class="dc-top"><h3><a href={path(copy.document)} lang={description.title ? "en" : copy.language}>{title}</a></h3><span class="stchip st-pub">Published</span></div>
      {description.printed_title && <p class="dc-o" lang={copy.language}>{description.printed_title}</p>}
      <p class="dc-m mono"><span>written <b>{description.date ?? "—"}</b></span><span>happened <b>{copy.event_date || "—"}</b></span>
        <span>{languageName(copy.language)}</span><span>{count(pages, "page")}</span></p>
      <p class="dc-c"><b>{project?.title ?? copy.collection}</b><span>{project?.holder ?? "—"}</span></p>
      {passages}
    </div>
  </article>;
}

function Matches({ copy, hits, pair, index }: { copy: CopyRow; hits: Search["hits"]; pair: Awaited<ReturnType<typeof searchPairs>>; index: number }) {
  return <div class="passages"><LanguageSwitch language={copy.language} name={"result-" + index} />
          <ul class="ps">{hits.slice(0, 3).map(hit => {
            const texts = pair?.get(hit.rowid), fragment = hit.line.replace("/", "-").replace(/(-l\d+)-l\d+$/, "$1");
            return <li><span class="tx"><span data-text="original" lang={copy.language}>{hit.lang === "original" ? <Snippet text={hit.s} /> : texts?.original || "— Text unavailable."}</span>
              {!isEnglish(copy.language) && <span data-text="en" lang="en">{hit.lang === "en" ? <Snippet text={hit.s} /> : texts?.english || "— Text unavailable."}</span>}</span>
              <a class="ref" href={path(copy.document) + "#" + fragment}>{hit.line.replace(/[-/]l/g, " · l")}</a></li>;
          })}</ul><div class="rs-cfoot"><span>{hits.length > 3 ? `${number(hits.length - 3)} more passages in this document` : "All matching passages shown"}</span>
      <a class="link-arrow" href={path(copy.document)}>Open document</a></div></div>;
}

async function Results({ c, url, finished, projects, result, coverage }: { c: Context<AccountEnv>; url: URL; finished: number | null;
  projects: Project[]; result: Search; coverage: string[] }) {
  const words = url.searchParams.get("q") ?? "";
  const pairs = new Map(await Promise.all(result.shown.map(async document => [document,
    await searchPairs(c.env.SCANS, document, result.hits.filter(hit => hit.document === document).slice(0, 3))] as const)));
  const heading = result.failed ? "— Search unavailable. Try again." : result.hits.length ? `${count(result.hits.length, "passage")} in ${count(result.documents.length, "document")} for ‘${words}’`
    : result.full ? `No match for ‘${words}’ in the newest ${number(searchWindow)} matching passages.` : `No finished passage for ‘${words}’.`;
  const remaining = result.documents.length - result.page * 10;
  return <><div class="sec-head"><div><h2>{heading}</h2>
    {result.hits.length === 2000 && <p>Showing the newest 2,000 matching passages.</p>}
    {result.full && <p>Only the newest {number(searchWindow)} matching passages are searched; older ones are left out.</p>}
    {coverage.map(line => <p>{line}</p>)}</div>
    {result.facets.year.size > 0 && <ResultYears years={result.facets.year} link={year => change(url.searchParams, "from", year)} />}</div>
    <div class="rs-list">{!result.failed && !result.full && !result.hits.length && <GreatSilence finished={finished} />}
      {result.shown.map((document, index) => {
        const copy = result.metadata.get(document)!;
        return <div class="rs-card"><Card copy={copy} project={projects.find(p => p.id === copy.collection)}
          signedOut={c.env.ENVIRONMENT === "staging" && !c.var.person}
          passages={<Matches copy={copy} hits={result.hits.filter(h => h.document === document)} pair={pairs.get(document) ?? null} index={index} />} /></div>;
      })}</div>
    {remaining > 0 && <div class="more-row"><a class="btn btn-quiet" rel="nofollow" href={pageLink(c.req.url, "page", result.page + 1)}>Show {count(remaining, "more document")}</a></div>}
  </>;
}

// The committed catalogue is searchable even before a transcription exists.
const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
function matches(entry: Primary, words: string) {
  return [entry.english, entry.original, entry.holder, countryName(entry.country)].some(s => fold(s).includes(words));
}

async function readRegistry(db: D1Database): Promise<Project[] | null> {
  try {
    const rows = await db.prepare(`SELECT p.id, p.state, p.data,
      (SELECT min(opened_at) FROM files WHERE collection = p.id) AS opened
      FROM projects p WHERE p.kind = 'collection' AND p.state IN ('open', 'paused') ORDER BY p.id`)
      .all<{ id: string; state: string; data: string; opened: number | null }>();
    return rows.results.map(row => ({ ...JSON.parse(row.data), id: row.id, state: row.state, opened: row.opened, shown: null }));
  } catch { return null; }
}

async function readProgress(db: D1Database) {
  const progress = new Map<string, Progress>();
  try {
    const rows = await db.prepare(`SELECT collection, as_of, data FROM collection_totals
      WHERE collection IN (SELECT id FROM projects WHERE kind = 'collection' AND state IN ('open', 'paused'))`)
      .all<{ collection: string; as_of: number; data: string }>();
    for (const row of rows.results) {
      if (now() - row.as_of > 900) continue;
      try {
        const values = JSON.parse(row.data);
        if (!values || typeof values !== "object" || Array.isArray(values)) continue;
        progress.set(row.collection, Object.fromEntries(Object.entries(values).filter((entry): entry is [string, number] => typeof entry[1] === "number" && Number.isFinite(entry[1]) && entry[1] >= 0)));
      } catch { /* An unreadable collection publication leaves a gap. */ }
    }
  } catch { /* Row 23 has not supplied this table yet. */ }
  return progress;
}

// What every search reads the same way: the registry, its figures, the filter choices, the newest copy and the band.
// A signed-out search with two or more filters takes these from the last 60 seconds, so that a crawler walking every
// combination of filters costs the database only the documents and their count. A failed read is never kept.
type Shared = { registry: Awaited<ReturnType<typeof readRegistry>>; progress: Awaited<ReturnType<typeof readProgress>>;
  publication: Awaited<ReturnType<typeof readTotals>>; browse: Browse };
type Newest = { latest: D1Result<unknown>; band: string };
let keptShared: { db: D1Database; at: number; value: Shared } | null = null;
let keptNewest: { db: D1Database; at: number; host: string; value: Newest } | null = null;
const fresh = (kept: { db: D1Database; at: number } | null, db: D1Database, at: number) =>
  kept !== null && kept.db === db && at >= kept.at && at - kept.at < 60;

export function forgetArchive() { keptShared = keptNewest = null; }

async function readShared(db: D1Database): Promise<Shared> {
  const [registry, progress, publication, browse] = await Promise.all([readRegistry(db), readProgress(db),
    readTotals(db, ["documents_finished"]), browseChoices(db)]);
  return { registry, progress, publication, browse };
}

// The newest public copy for the citation and, without a word search, the page of documents and its count.
async function readCopies(db: D1Database, snapshot: number, params: URLSearchParams, namedCase?: string, newest?: D1Result<unknown>) {
  const statements = newest ? [] : [db.prepare(`SELECT c.collection, c.document, c."commit", c.revision, c.finished_at
    FROM copies c WHERE ${currentPublicCopy} ORDER BY c.finished_at DESC, c.document DESC LIMIT 1`).bind(snapshot)];
  const { where, bindings } = copyFilters(params, namedCase);
  if (!fold(params.get("q") ?? "")) {
    const predicate = currentPublicCopy + where;
    statements.push(db.prepare(`WITH picked AS MATERIALIZED (SELECT c.* FROM copies c WHERE ${predicate}
      ORDER BY c.finished_at DESC, c.document DESC LIMIT 50 OFFSET ?)
      SELECT c.*, ${cardInfo} AS card FROM picked c ORDER BY c.finished_at DESC, c.document DESC`)
      .bind(snapshot, ...bindings, (Number(params.get("page") ?? 1) - 1) * 50));
    if (where) statements.push(db.prepare(`SELECT count(*) AS n FROM copies c WHERE ${predicate}`).bind(snapshot, ...bindings));
  }
  // D1 rejects the whole batch on one error. Retry separately so a failed list keeps its count and citation,
  // but never when D1 says it is overloaded: the retries would add load just then.
  const read = statements.length ? await db.batch(statements).catch(error => /overloaded/i.test(String(error))
    ? statements.map(() => null) : Promise.all(statements.map(statement => statement.all().catch(() => null)))) : [];
  const [latest, rows, counts] = newest ? [newest, ...read] : read;
  return { latest, rows, counts, where };
}

export async function archiveBrowse(c: Context<AccountEnv>) {
  c.header("Cache-Control", "private, no-cache");
  const db = c.env.DB, url = new URL(c.req.url), snapshot = now();
  // Only these filters are checked against the choices read below; without one the documents are read at the same time.
  const early = !fields.some(field => url.searchParams.get(field));
  const keeps = !c.var.person && [...fields, "country"].filter(field => url.searchParams.get(field)).length > 1;
  const [shared, first] = await Promise.all([keeps && fresh(keptShared, db, snapshot) ? keptShared!.value : readShared(db),
    early ? readCopies(db, snapshot, validated(url.searchParams, noChoices())) : null]);
  const { registry, progress, publication, browse } = shared;
  if (keeps && !fresh(keptShared, db, snapshot) && registry && progress.size && publication.as_of !== null && !browse.failed) {
    keptShared = { db, at: snapshot, value: shared };
  }
  const projects = registry ?? [], registryFailed = !registry;
  // Shown pages come from the per-collection figures (one source, no count over units); a gap leaves the tag off.
  for (const project of projects) project.shown = progress.get(project.id)?.pages_scan_shown ?? null;
  // The largest first, here and in the Collection menu.
  projects.sort((a, b) => (progress.get(b.id)?.pages_known ?? 0) - (progress.get(a.id)?.pages_known ?? 0));
  const finished = publication.values.documents_finished;
  browse.options.collection = projects.map(p => ({ value: p.id, label: p.title }));
  browse.options.language = [...new Set(projects.map(p => p.language).filter(Boolean))].sort().map(value => ({ value, label: languageName(value) }));
  const cataloguePage = pageNumber(url.searchParams.get("catalogue_page"), cataloguePageSize);
  const params = validated(url.searchParams, browse.options);
  url.search = params.toString();
  const country = params.get("country"), collection = params.get("collection"), words = fold(params.get("q") ?? "");
  const namedCase = browse.options.case.find(o => o.value === params.get("case"))?.label;
  const page = Number(params.get("page") ?? 1);
  const active = [...params.keys()].filter(key => key !== "page");
  const single = active.length === 1 && ["case", "place", "year"].includes(active[0])
    ? browse.options[active[0] as Field].find(o => o.value === params.get(active[0])) : null;

  // Collection counts and dataset links come from the minute-chain totals, so they may differ from ready copies for a run.
  for (const option of browse.options.collection) option.n = progress.get(option.value)?.documents_finished;
  const known = keeps && fresh(keptNewest, db, snapshot) && keptNewest!.host === url.host ? keptNewest!.value : null;
  const { latest, rows, counts, where } = first ?? await readCopies(db, snapshot, params, namedCase, known?.latest);
  const newest = latest?.results[0] as Pick<CopyRow, "document" | "commit"> | undefined;
  const copies = (rows?.results ?? []) as CopyRow[];
  const total = where ? (counts?.results[0] as { n: number } | undefined)?.n ?? null : finished;
  const today = finished === 0 && latest?.results.length === 0;
  // The band needs only the newest copy and the search only the words, so they run together.
  const [band, search] = await Promise.all([known ? raw(known.band) : Band({ c, newest, failed: !latest }),
    words && !today ? Promise.all([searchArchive(db, url, namedCase), searchCoverage(db)]) : null]);
  if (keeps && latest && !known) {
    const written = String(await band);
    if (!written.includes("unavailable.")) keptNewest = { db, at: snapshot, host: url.host, value: { latest, band: written } };
  }
  const totals = projects.length && projects.every(p => progress.get(p.id)?.pages_known !== undefined && progress.get(p.id)?.pages_finished !== undefined)
    ? projects.reduce((sum, p) => {
      const row = progress.get(p.id)!;
      return { pages_known: sum.pages_known + row.pages_known, pages_finished: sum.pages_finished + row.pages_finished };
    }, { pages_known: 0, pages_finished: 0 }) : undefined;
  const mapped = new Set(projects.flatMap(p => catalogueIds(p.id)));
  // The five highlights omit children of mapped entries. The complete country and
  // search lists still include every primary without its own registry mapping.
  const remaining = catalogue.collections.filter(e => !mapped.has(e.id));
  const selected = projects.filter(p => (!country || countryOf(p.id) === country) && (!collection || collection === p.id)
    && (!words || fold(p.title + " " + p.holder + " " + countryName(countryOf(p.id))).includes(words)
      || catalogue.collections.some(e => catalogueIds(p.id).includes(e.id) && matches(e, words))));
  const all = selected.length > collectionsFront ? allPage(c.req.url, selected.length) : 0;
  const cards = all ? allSlice(selected, all) : selected.slice(0, collectionsFront);
  const matching = collection ? [] : remaining.filter(e => (!country || e.country.toLowerCase() === country) && (!words || matches(e, words)));
  const entries = country || words ? matching : collection ? [] : rankedCatalogue(mapped).slice(0, 5);
  const result = search && search[0];
  const results = search && await Results({ c, url, finished, projects, result: search[0], coverage: search[1] });
  const showCollections = !active.length || !!country || !!collection || !!words;
  const open = projects.filter(p => p.state === "open").length;
  const description = `${count(catalogue.meta.primaries, "collection")} of government UFO and UAP files from ${countryCount} countries and international bodies: who holds them, which are open for reading, and the text published so far.`;
  // The catalogue only: Google reads a bare @id here as a dataset with no name, and each collection's own is described on its page.
  const datasets = [{ "@type": "Dataset", "@id": url.origin + "/archive#catalogue", name: "Catalogue of government UFO and UAP collections",
    description: `${count(catalogue.meta.primaries, "collection")} in ${countryCount} countries and international bodies, with holder, languages, years and size.`,
    url: url.origin + "/archive", creator: projectRef(url.origin), dateModified: catalogue.meta.made, isAccessibleForFree: true,
    license: "https://creativecommons.org/licenses/by/4.0/",
    distribution: [{ "@type": "DataDownload", encodingFormat: "text/csv", contentUrl: url.origin + "/data/catalogue.csv" }] }];
  const structured = { "@context": "https://schema.org", "@type": ["CollectionPage", "DataCatalog"], name: "Archive",
    url: url.origin + "/archive", description, inLanguage: "en", publisher: projectRef(url.origin),
    dataset: datasets };
  return c.html(html`<!DOCTYPE html>${<Shell title="Archive of government UFO and UAP files" current="Archive" theme={cookieTheme(c)}
    user={shellUser(c)}
    description={description} canonical={url.origin + "/archive"} structured={structured}>
    <link rel="stylesheet" href="/assets/archive/v5/archive.css" /><link rel="stylesheet" href={drawingStyles} /><script defer src="/assets/archive/v1/archive.js" />
    <div class="archive-page">
      <div class="a-top wrap">
        <p class="addr mono" aria-label="Address"><span class="a-host">{url.host}</span>/archive{active.map((key, i) => <><span class="a-k">{i ? "&" : "?"}{key}=</span>
          <span class="a-v"><span class={key === "case" ? "case-slug" : undefined}>{encodeURIComponent(params.get(key)!)}</span></span></>)}</p>
        <div class="a-title"><h1>Archive</h1><p class="lead">{count(catalogue.meta.primaries, "collection")} in <a href="/archive/country">{countryCount} countries</a> and international bodies.{" "}
          {finished === null ? "— Finished count unavailable." : finished ? count(finished, "document") + " published."
            : registryFailed ? "— Collection status unavailable." : !open ? "No collections are open yet." : count(open, "collection") + " open for reading."}</p></div>
        {publication.as_of !== null && now() - publication.as_of > STALE_AFTER_SECONDS && <><p>Totals last published: {utc(publication.as_of)}</p><p>These totals are more than five minutes old.</p></>}
        <Filters params={params} browse={browse} totals={totals} today={today} />
      </div>
      <Atlas params={params} projects={projects} failed={registryFailed} options={browse.options}
        matches={result && !result.full && result.hits.length < 2000 ? [...result.metadata.values()] : copies.length === total ? copies : []} />
      <section class="results wrap" id="results">
        {results || (!words && (!today || single || !rows) ? <>
          <div class="sec-head"><div><h2>{total === null ? "— Finished count unavailable." : single ? <a href={single.path}>{single.label} · {count(total, "document")}</a>
            : !total && copies.length ? "Newest documents" : count(total, "document")}</h2>
            <p>Newest first. Each has two blind readings, settled lines and a permanent address.</p></div></div>
          {!rows && <p>— Finished documents unavailable.</p>}
          <div class={active.length ? "dlist" : "dgrid"}>{copies.map(copy => <Card copy={copy} project={projects.find(p => p.id === copy.collection)}
            signedOut={c.env.ENVIRONMENT === "staging" && !c.var.person} />)}</div>
          <div class="more-row">{page > 1 && <a class="btn btn-quiet" rel="nofollow" href={pageLink(c.req.url, "page", page - 1)}>Previous page</a>}
            {(where ? total !== null && total > page * 50 : copies.length === 50) && <a class="btn btn-quiet" rel="nofollow" href={pageLink(c.req.url, "page", page + 1)}>Next page</a>}</div>
        </> : null)}
        {showCollections && (!words || selected.length > 0 || entries.length > 0 || today) &&
          <Collections projects={selected} cards={cards} all={all} allLink={page => allCollections(params, page)} progress={progress} entries={entries} failed={registryFailed} today={today}
            totals={selected.length === projects.length ? totals : undefined} more={matching.length - entries.length}
            paging={country || words ? { url: c.req.url, page: cataloguePage } : undefined} />}
      </section>
      <Sightings params={params} browse={browse} totals={totals} />
      <Holders />
      <p class="wrap tiers">Catalogue release {catalogue.meta.made}. Pages by where the figure comes from:{" "}
        {number(catalogue.meta.totals.measured)} measured · {number(catalogue.meta.totals.stated)} stated by holders · {number(catalogue.meta.totals.claimed)} claimed by others.{" "}
        <a href="/data/catalogue.csv">Download the catalogue (CSV)</a>, free to reuse under CC BY 4.0.</p>
      {band}
    </div></Shell>}`);
}

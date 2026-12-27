import type { Context } from "hono";
import type { Child } from "hono/jsx";
import { now, type AccountEnv } from "../accounts/session";
import { positions } from "../archive/art";
import { catalogueIds, CountryArt, countryCount, countryOf, sizeWords, WorldMap } from "../archive/browse";
import { catalogue, kindLabels, shortYears } from "../archive/catalogue";
import { path as archivePath } from "../archive/collection";
import { servedPage } from "../archive/scan";
import { casePath, caseTitle } from "../cases/path";
import { readCollectionTotals } from "../home/counts";
import { notFoundHandler } from "../pages/routes";
import { Pager, render } from "./pages";
import picked from "./picks.json";
import { buttons, kindKey, picturesKey, type Button, type PictureKind, type Pictures } from "./pictures";
import { countryName } from "./places";

type Entry = typeof catalogue.collections[number];
type Pick = { page: string; crop: number[]; ratio: number; caption: string };
type Collection = { id: string; title: string; code: string; pages: number; read: number };
type Served = { id: string; document: string; collection: string; page: string | null; small: string | null };

const picks: Record<string, { hero: Pick; wall: Pick[][] }> = picked;
const stylesheet = "/assets/archive/countries/v1/countries.css";
const kindPageSize = 48, tileCount = 24;
const number = (n: number) => n.toLocaleString("en-US");
const count = (n: number, noun: string) => `${number(n)} ${noun}${n === 1 ? "" : "s"}`;
export const countriesPath = "/archive/country";
export const countryPath = (code: string) => countriesPath + "/" + code.toLowerCase();
/** Every country of the catalogue and its international bodies, A to Z. */
export const heldIn = Object.entries(catalogue.countries).sort(([, a], [, b]) => a.name.localeCompare(b.name));
const named = (code: string, name: string) => code === "INT" ? "international bodies" : (/^(United|Nether|Philipp|Falkland)/.test(name) ? "the " : "") + name;
const held = (code: string, name: string) => (code === "INT" ? "held by " : "held in ") + named(code, name);

const buttonKinds = Object.keys(buttons) as Button[];

const drawers: Record<string, typeof kindLabels[number] | null> = {
  "Armed forces": "Armed forces and defence ministries", Intelligence: "Intelligence services",
  "National archives": "National archives and presidential libraries", Police: "Police", "Civil aviation": "Civil aviation",
  "Space and science": "Space and science agencies", "Parliament and courts": "Parliaments and courts",
  "States and towns": "Regional governments", Universities: "Universities and museums", Others: null,
};

// The collections with pages here, the largest first. Null when a read failed: nothing can then be said to be here or not.
async function readCollections(db: D1Database): Promise<Collection[] | null> {
  try {
    const [projects, totals] = await Promise.all([db.prepare(`SELECT id, data ->> '$.title' AS title FROM projects
      WHERE kind = 'collection' AND state IN ('open', 'paused') ORDER BY id`).all<{ id: string; title: string }>(), readCollectionTotals(db, now())]);
    if (!totals || (projects.results.length && !totals.length)) return null;
    const figures = new Map(totals.map(row => [row.collection, row.data]));
    return projects.results.map(({ id, title }) => ({ id, title, code: countryOf(id).toUpperCase(),
      pages: figures.get(id)?.pages_known ?? 0, read: figures.get(id)?.pages_read_once ?? 0 }))
      .filter(collection => collection.pages > 0).sort((a, b) => b.pages - a.pages);
  } catch { return null; }
}

async function readFile<T>(bucket: R2Bucket, key: string): Promise<T | null> {
  try { return await (await bucket.get(key))?.json<T>() ?? null; } catch { return null; }
}

// The pages about to be shown that the scan route would serve now, looked up by id. Staging shows scans to signed-in people only.
async function readServed(c: Context<AccountEnv>, ids: string[]): Promise<Map<string, Served> | null> {
  if (!ids.length || (c.env.ENVIRONMENT === "staging" && !c.var.person)) return new Map();
  try {
    const { results } = await c.env.DB.prepare(`SELECT u.id, u.document, u.collection, u.scan_page_sha256 AS page, u.scan_small_sha256 AS small
      FROM units u WHERE u.id IN (SELECT value FROM json_each(?)) AND ${servedPage}
        AND EXISTS (SELECT 1 FROM projects p WHERE p.id = u.collection AND p.kind = 'collection' AND p.state IN ('open', 'paused'))`)
      .bind(JSON.stringify([...new Set(ids)])).all<Served>();
    return new Map(results.map(row => [row.id, row]));
  } catch { return null; }
}

// One page of each kind in turn, the picture kinds first, so that a short list shows what a country has. Blank pages show nothing.
function mixed(pictures: Pictures | null): string[] {
  const { blank, ...pages } = pictures?.pages ?? {};
  const lists = [...buttonKinds, ...(Object.keys(pages) as PictureKind[]).filter(kind => !(kind in buttons))]
    .flatMap(kind => kind === "blank" || !pages[kind] ? [] : [pages[kind]]);
  const longest = Math.max(0, ...lists.map(list => list.length));
  return Array.from({ length: longest }, (_, i) => lists.flatMap(list => list[i] ? [list[i]] : [])).flat();
}

/** The nearest countries with pages here; international bodies and codes without a position are nobody's neighbour. */
function nearest(code: string, places: string[]) {
  const [lon, lat] = positions[code];
  const distance = ([x, y]: typeof positions[string]) => Math.hypot(Math.min(Math.abs(x - lon), 360 - Math.abs(x - lon)), y - lat);
  return places.filter(other => other !== code && other !== "INT" && Object.hasOwn(positions, other)).sort((a, b) => distance(positions[a]) - distance(positions[b])).slice(0, 4);
}

/** Structured data of a page that lists something: also the case page (src/cases/varginha.tsx). */
export function structured(origin: string, canonical: string, name: string, description: string,
  crumbs: { name: string; path?: string }[], items: { name: string; url?: string }[]) {
  return { "@context": "https://schema.org", "@type": "CollectionPage", name, url: canonical, description, inLanguage: "en",
    isPartOf: { "@type": "WebSite", name: "Still Alone", url: origin + "/" },
    mainEntity: { "@type": "ItemList", numberOfItems: items.length, itemListElement: items.map((item, i) => ({ "@type": "ListItem", position: i + 1, ...item })) },
    breadcrumb: { "@type": "BreadcrumbList", itemListElement: crumbs.map((crumb, i) => ({ "@type": "ListItem", position: i + 1, name: crumb.name,
      ...(crumb.path ? { item: origin + crumb.path } : {}) })) } };
}

// Opens the document on the page shown. A file's first page is always its document's first, where the plain address opens.
const pagePath = (unit: Served) => {
  const page = unit.id.slice(unit.id.lastIndexOf("/") + 1);
  return archivePath(unit.document) + (page === "p001" ? "" : "?page=" + page);
};
const scan = (page: string, size: "page" | "small", digest: string) => "/archive/_scan?" + new URLSearchParams({ page, size, v: digest });

// The part of the page a pick shows: the whole copy, scaled and shifted inside a box of the pick's ratio.
function Crop({ pick, digest, alt, first, hero }: { pick: Pick; digest: string; alt: string; first?: boolean; hero?: boolean }) {
  const [left, top, right, bottom] = pick.crop, width = right - left, height = bottom - top;
  const percent = (n: number) => Math.round(n * 1e4) / 100 + "%";
  return <span class="cx-crop" style={{ "--r": String(pick.ratio) }}><img src={scan(pick.page, "page", digest)} alt={alt} loading={first ? undefined : "lazy"}
    fetchpriority={hero ? "high" : undefined}
    style={{ width: percent(1 / width), height: percent(1 / height), left: percent(-left / width), top: percent(-top / height) }} /></span>;
}

function Card({ code, collections }: { code: string; collections: Collection[] }) {
  const here = collections.filter(collection => collection.code === code);
  return <a class="cx-card" href={countryPath(code)}><span class="cx-pic"><CountryArt code={code} /></span>
    <span class="cx-text"><b>{catalogue.countries[code].name}</b><span class="cx-open">{number(here.length)} open to read</span>
      <small>{count(here.reduce((sum, { pages }) => sum + pages, 0), "page")} here</small></span></a>;
}

export async function countriesPage(c: Context<AccountEnv>) {
  c.header("Cache-Control", "private, no-cache");
  const origin = new URL(c.req.url).origin, collections = await readCollections(c.env.DB);
  const title = "UFO files, country by country";
  const description = `${count(catalogue.meta.primaries, "collection")} of government UFO and UAP files in ${countryCount} countries and international bodies: how many are held in each, and how many are open for reading here.`;
  const crumbs = [{ name: "Archive", path: "/archive" }, { name: "Countries" }];
  const open = (code: string) => collections?.filter(collection => collection.code === code).length ?? 0;
  const here = heldIn.filter(([code]) => open(code)).sort(([a, x], [b, y]) => open(b) - open(a) || y.collections - x.collections);
  const others = heldIn.filter(([code]) => !open(code));
  const countries = (list: typeof heldIn) => list.filter(([code]) => code !== "INT").length;
  return render(c, title, description, origin + countriesPath, structured(origin, origin + countriesPath, title, description, crumbs,
    [...here, ...others].map(([code, country]) => ({ name: country.name, url: origin + countryPath(code) }))),
  <div class="wrap cx cx-list">
    <nav class="cx-crumbs" aria-label="Breadcrumb"><a href="/archive">Archive</a><span aria-hidden="true">›</span><span aria-current="page">Countries</span></nav>
    <h1>{title}</h1>
    <p class="cx-lead">{collections ? `Governments in ${countries(here)} ${countries(here) === 1 ? "country has" : "countries have"} files here that you can read today. We know of more in ${countries(others)} others.`
      : "— Collection status unavailable."} Pick a place.</p>
    <figure class="cx-map"><WorldMap open={collections && collections.map(({ id }) => id)} link={countryPath} />
      <figcaption><span class="cx-on">open to read</span><span class="cx-off">known, not here yet</span><span>One circle per country, sized by its collections</span></figcaption></figure>
    {here.length > 0 && <section><h2>Open to read now</h2><div class="cx-cards">{here.map(([code]) => <Card code={code} collections={collections!} />)}</div></section>}
    <section>{collections ? <><h2>Known, not here yet</h2><p class="cx-sub">These governments hold UFO files too. We are working on getting them here.</p></> : <h2>Countries</h2>}
      <ul class="cx-names">{others.map(([code, country]) => <li><a href={countryPath(code)}>{country.name}<span>{number(country.collections)}</span></a></li>)}</ul></section>
    <p class="cx-note">Catalogue release {catalogue.meta.made}. <a href="/data/catalogue.csv">Download the catalogue (CSV)</a>, free to reuse under CC BY 4.0.</p>
  </div>, [stylesheet]);
}

function Hero({ name, hidden, low, steps, picture, children }: { name: string; hidden: string; low?: boolean; steps?: string[]; picture?: Child; children?: Child }) {
  const longest = Math.max(...name.split(" ").map(word => word.length));
  return <section class={"cx-hero" + (low ? " cx-low" : "") + (picture ? "" : " cx-bare")}>{picture}<div class="wrap">
    <nav class="cx-crumbs" aria-label="Breadcrumb"><a href="/archive">Archive</a><span aria-hidden="true">›</span><a href={countriesPath}>Countries</a></nav>
    {steps && steps.length > 0 && <nav class="cx-steps" aria-label="Nearest countries">
      {steps.map((code, i) => <a href={countryPath(code)}>{i ? <>{catalogue.countries[code].name} <span aria-hidden="true">›</span></>
        : <><span aria-hidden="true">‹</span> {catalogue.countries[code].name}</>}</a>)}</nav>}
    <h1 class={name.includes(" ") ? "cx-two" : undefined} style={{ "--n": String(longest) }}>{name}<span class="sr-only">{hidden}</span></h1>{children}</div></section>;
}

const numerals = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve"];

export async function countryPage(c: Context<AccountEnv>) {
  c.header("Cache-Control", "private, no-cache");
  const url = new URL(c.req.url), written = c.req.param("country") ?? "", name = countryName(written);
  if (!name || written !== written.toLowerCase()) return notFoundHandler(c);
  const kinds = url.searchParams.getAll("kind"), pages = url.searchParams.getAll("page"), page = Number(pages[0] ?? 1);
  const kind = kinds[0] as Button | undefined;
  if (kinds.length > 1 || pages.length > 1 || !/^[1-9]\d?$/.test(pages[0] ?? "1") || (kind === undefined ? page > 1 : !Object.hasOwn(buttons, kind)))
    return notFoundHandler(c);
  const code = written.toUpperCase(), address = countryPath(code), canonical = url.origin + address;
  const [collections, pictures, all] = await Promise.all([readCollections(c.env.DB), readFile<Pictures>(c.env.EXPORTS, picturesKey(code)),
    kind ? readFile<string[]>(c.env.EXPORTS, kindKey(code, kind)) : null]);
  const mine = collections?.filter(collection => collection.code === code) ?? [];
  const total = mine.reduce((sum, { pages }) => sum + pages, 0), read = mine.reduce((sum, collection) => sum + collection.read, 0);
  // A list outlives the last page of its kind; the country's own file says whether the kind still has any.
  const listed = kind && pictures?.counts[kind] ? all : null, last = Math.ceil((listed?.length ?? 0) / kindPageSize);
  // Only what is known decides a 404: without last night's file, or after a failed read, the pages are a gap.
  if (kind && collections && (!mine.length || (pictures && (!pictures.counts[kind] || (listed && page > last))))) return notFoundHandler(c);

  const titles = new Map(mine.map(({ id, title }) => [id, title]));
  const choice = mine.length && !kind ? picks[written] : undefined, chosen = choice ? [choice.hero, ...choice.wall.flat()] : [];
  const queue = kind ? [] : mixed(pictures);
  // More candidates than tiles: some are other pages of one document, a pick, or held since last night.
  const candidates = kind ? (listed ?? []).slice((page - 1) * kindPageSize, page * kindPageSize) : queue.slice(0, 4 * tileCount);
  const from = (id: string) => (page: string) => page.startsWith(id + "/");
  const covers = kind ? [] : mine.flatMap(({ id }) => pictures?.covers[id] ?? []);
  const served = mine.length ? await readServed(c, [...chosen.map(pick => pick.page), ...candidates, ...covers]) : new Map<string, Served>();
  const show = (pick?: Pick) => pick && served?.get(pick.page)?.page ? pick : undefined;
  const hero = show(choice?.hero), wall = (choice?.wall ?? []).map(row => row.filter(show)).filter(row => row.length);
  const documents = new Set<string>();
  const tiles = candidates.flatMap(id => {
    const unit = served?.get(id);
    if (!unit?.small || (!kind && (documents.has(unit.document) || chosen.some(pick => pick.page === id)))) return [];
    documents.add(unit.document);
    return [unit];
  }).slice(0, kind ? kindPageSize : tileCount);
  const pageAlt = (unit: Served) => "Page from " + (titles.get(unit.collection) ?? unit.collection);

  const entries = catalogue.collections.filter(entry => entry.country === code).sort((a, b) => a.english.localeCompare(b.english));
  const carried = new Set(collections?.flatMap(({ id }) => catalogueIds(id)));
  const rest = entries.filter(entry => !carried.has(entry.id));
  const near = nearest(code, [...new Set(collections?.map(collection => collection.code))]);
  const title = `UFO files ${held(code, name)}`;
  const description = `${count(entries.length, "collection")} of UFO and UAP files ${held(code, name)}: who holds each one, its years and size, and whether it is open for reading here.`;
  const crumbs = [{ name: "Archive", path: "/archive" }, { name: "Countries", path: countriesPath }, { name }];
  const data = structured(url.origin, canonical, title, description, crumbs,
    [...mine.map(({ id, title }) => ({ name: title, url: url.origin + archivePath(id) })), ...rest.map(entry => ({ name: entry.english }))]);

  const whose = named(code, name), search = `Search ${whose}${whose.endsWith("s") ? "’" : "’s"} files`;
  const shown = buttonKinds.filter(value => pictures?.counts[value]);
  const bar = mine.length > 0 && <div class="cx-bar"><div class="wrap">
    {pictures && <nav aria-label="Kinds of page"><a href={address} aria-current={kind ? undefined : "page"}>Everything <small>{number(total)}</small></a>
      {shown.map(value => <a rel="nofollow" href={address + "?kind=" + value} aria-current={kind === value ? "page" : undefined}>{buttons[value]} <small>{number(pictures.counts[value]!)}</small></a>)}</nav>}
    <form action="/archive" role="search" style={{ "--n": String(search.length) }}><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg>
      <input type="search" name="q" required placeholder={search} aria-label={search} /><input type="hidden" name="country" value={written} /></form></div></div>;
  const grid = tiles.length > 0 && <div class="cx-tiles">{tiles.map((unit, i) => <a href={pagePath(unit)} title={unit.document}>
    <img src={scan(unit.id, "small", unit.small!)} alt={pageAlt(unit)} width="240" height="320" loading={kind && i < 8 ? undefined : "lazy"} /></a>)}</div>;

  if (kind) return render(c, `${buttons[kind]}: ${title}${page > 1 ? `, page ${page}` : ""}`, description, canonical, data, <>
    <Hero name={name} hidden={" UFO files: " + buttons[kind]} low />{bar}
    <div class="wrap cx">{!served || !listed || !collections ? <p class="cx-gap">— Pages unavailable.</p> : grid}
      {listed && pictures && pictures.counts[kind]! > listed.length && page === last && <p class="cx-sub">These are the first {number(listed.length)} of {number(pictures.counts[kind]!)}.</p>}
      <Pager page={page} last={last || 1} link={n => `${address}?kind=${kind}${n > 1 ? "&page=" + n : ""}`} /></div></>, [stylesheet, "/assets/sightings/v2/sightings.css"]);

  const papers = hero ? [] : tiles.filter(unit => unit.page).slice(0, 2);
  const picture = hero ? <figure class="cx-art" style={{ "--r": String(hero.ratio) }}>
      <Crop pick={hero} digest={served!.get(hero.page)!.page!} alt={hero.caption || pageAlt(served!.get(hero.page)!)} first hero />
      {hero.caption && <figcaption aria-hidden="true">{hero.caption}</figcaption>}</figure>
    : papers.length > 0 && <div class="cx-papers">{papers.map(unit => <img src={scan(unit.id, "page", unit.page!)} alt={pageAlt(unit)} width="340" height="480" fetchpriority="high" />)}</div>;
  return render(c, title, description, canonical, data, <>
    <Hero name={name} hidden=" UFO files" low={!mine.length} steps={near.slice(0, 2)} picture={picture || undefined}>
      {!collections ? <p>— Collection status unavailable.</p> : mine.length ? <>
        <p>{count(total, "page")} of UFO files.<br />{read ? `${number(read)} read so far.` : total === 1 ? "Nobody has read it yet." : "Nobody has read them yet."}</p>
        <a class="btn" href="/docs#start">Read one with my AI agent</a></>
      : <><p>{count(entries.length, "known collection")}. {entries.length === 1 ? "It is not here yet." : "None is here yet."}</p><a class="btn" href="/support#missing">Help us get them</a></>}
    </Hero>{bar}
    <div class="wrap cx">
      {!served && <p class="cx-gap">— Pages unavailable.</p>}
      {wall.length > 0 && <div class="cx-wall">{wall.map((row, i) => <div>{row.map(pick => {
        const unit = served!.get(pick.page)!;
        return <a href={pagePath(unit)} style={{ "--r": String(pick.ratio) }}><Crop pick={pick} digest={unit.page!} alt={pick.caption || pageAlt(unit)} first={!i} />
          {pick.caption && <span class="cx-cap" aria-hidden="true">{pick.caption}</span>}</a>;
      })}</div>)}</div>}
      {grid}
      {mine.length > 0 && <section><h2>{numerals[mine.length] ?? number(mine.length)} {mine.length === 1 ? "collection" : "collections"} to open</h2>
        {code === "BR" && <p class="cx-sub"><a href={casePath}>The case: {caseTitle}</a></p>}
        <div class="cx-covers">{mine.map(({ id, title, pages }) => {
          const pick = chosen.find(pick => from(id)(pick.page) && show(pick));
          const unit = served?.get(pictures?.covers[id] ?? "");
          return <a href={archivePath(id)}><span class="cx-cover">{pick ? <Crop pick={pick} digest={served!.get(pick.page)!.page!} alt="" />
            : unit?.small ? <img src={scan(unit.id, "small", unit.small)} alt="" width="240" height="320" loading="lazy" /> : <CountryArt code={code} />}</span>
            <b>{title}</b><small>{count(pages, "page")}</small></a>;
        })}</div></section>}
      {rest.length > 0 && <section class="cx-later"><h2>Still out there</h2>
        <p>{number(rest.length)} {mine.length ? "more " : ""}{rest.length === 1 ? "collection" : "collections"} we know of {code === "INT" ? held(code, name) : "in " + named(code, name)}. Open a drawer to see {rest.length === 1 ? "it" : "them"}.</p>
        <div>{Object.entries(drawers).map(([label, holder]) => {
          const list = rest.filter(entry => entry.kind === holder);
          return list.length > 0 && <details><summary><b>{number(list.length)}</b>{label}</summary><ul>{list.map(entry => <li>
            {entry.landing ? <a href={entry.landing}>{entry.english}</a> : <span>{entry.english}</span>}
            <small>{[entry.holder, years(entry), sizeWords(entry)].filter(Boolean).join(" · ")}</small></li>)}</ul></details>;
        })}</div></section>}
      {near.length > 0 && <section><h2>Where next?</h2><div class="cx-cards cx-near">{near.map(other => <Card code={other} collections={collections!} />)}</div></section>}
    </div></>, [stylesheet]);
}

// The catalogue writes "unknown", or a note with addresses in it, where it has no plain range.
function years(entry: Entry) {
  const range = shortYears(entry.years);
  return range && range !== "unknown" && !range.includes("http") ? range : null;
}

import type { Context } from "hono";
import type { AccountEnv } from "../accounts/session";
import { catalogueIds, countryOf, sizeWords } from "../archive/browse";
import { catalogue, shortYears } from "../archive/catalogue";
import { path as archivePath } from "../archive/collection";
import { notFoundHandler } from "../pages/routes";
import { Pager, render } from "./pages";
import { countryName } from "./places";

type Project = { id: string; state: string; title: string };
type Entry = typeof catalogue.collections[number];
const pageSize = 150;
const number = (n: number) => n.toLocaleString("en-US");
const stylesheet = <link rel="stylesheet" href="/assets/archive/countries/v1/countries.css" />;
const count = (n: number) => `${number(n)} collection${n === 1 ? "" : "s"}`;
export const countriesPath = "/archive/country";
export const countryPath = (code: string) => countriesPath + "/" + code.toLowerCase();
/** Every country of the catalogue and its international bodies, A to Z. */
export const heldIn = Object.entries(catalogue.countries).sort(([, a], [, b]) => a.name.localeCompare(b.name));
const held = (code: string, name: string) => code === "INT" ? "held by international bodies"
  : `held in ${/^(United|Nether|Philipp|Falkland)/.test(name) ? "the " : ""}${name}`;

async function openProjects(db: D1Database): Promise<Project[] | null> {
  try {
    return (await db.prepare(`SELECT id, state, data ->> '$.title' AS title FROM projects
      WHERE kind = 'collection' AND state IN ('open', 'paused') ORDER BY id`).all<Project>()).results;
  } catch { return null; }
}
const openIn = (projects: Project[], code: string) =>
  projects.filter(project => project.state === "open" && countryOf(project.id) === code.toLowerCase()).length;

// The catalogue writes "unknown", or a note with addresses in it, where it has no plain range.
function years(entry: Entry) {
  const written = shortYears(entry.years);
  return written && written !== "unknown" && !written.includes("http") ? written : "—";
}

function structured(origin: string, canonical: string, name: string, description: string,
  crumbs: { name: string; path?: string }[], items: { position: number; name: string; url?: string }[]) {
  return { "@context": "https://schema.org", "@type": "CollectionPage", name, url: canonical, description, inLanguage: "en",
    isPartOf: { "@type": "WebSite", name: "Still Alone", url: origin + "/" },
    mainEntity: { "@type": "ItemList", numberOfItems: items.length, itemListElement: items.map(item => ({ "@type": "ListItem", ...item })) },
    breadcrumb: { "@type": "BreadcrumbList", itemListElement: crumbs.map((crumb, i) => ({ "@type": "ListItem", position: i + 1, name: crumb.name,
      ...(crumb.path ? { item: origin + crumb.path } : {}) })) } };
}
function Crumbs({ crumbs }: { crumbs: { name: string; path?: string }[] }) {
  return <nav class="crumbs" aria-label="Breadcrumb">{crumbs.map((crumb, i) => <>{i > 0 && <span class="sep" aria-hidden="true">›</span>}
    {crumb.path ? <a href={crumb.path}>{crumb.name}</a> : <span aria-current="page">{crumb.name}</span>}</>)}</nav>;
}

export async function countriesPage(c: Context<AccountEnv>) {
  c.header("Cache-Control", "private, no-cache");
  const origin = new URL(c.req.url).origin, projects = await openProjects(c.env.DB);
  const title = "Government UFO and UAP files by country";
  const description = `${count(catalogue.meta.primaries)} of government UFO and UAP files in ${heldIn.length - 1} countries and international bodies: how many are held in each, and how many are open for reading here.`;
  const crumbs = [{ name: "Archive", path: "/archive" }, { name: "Countries" }];
  const row = (name: string, collections: number, open: string, href?: string) => <tr class="row">
    <td class="cn">{href ? <a href={href}><b>{name}</b></a> : <b>{name}</b>}</td>
    <td data-label="Collections">{number(collections)}</td><td data-label="Open here">{open}</td></tr>;
  return render(c, title, description, origin + countriesPath, structured(origin, origin + countriesPath, title, description, crumbs,
    heldIn.map(([code, country], i) => ({ position: i + 1, name: country.name, url: origin + countryPath(code) }))),
  <div class="collection-page wrap sg-page held held-list">{stylesheet}<Crumbs crumbs={crumbs} />
    <section class="pg" aria-labelledby="pgH"><div class="pg-title"><h1 id="pgH">{title}</h1>
      <p class="lead">Where the files are held, not where the sightings happened. Each country has a page that lists its collections and who holds them.</p></div></section>
    <section class="rs" aria-label="Countries"><div class="ft-wrap"><table class="ft"><thead><tr>
      {["Country", "Collections", "Open here"].map(label => <th scope="col">{label}</th>)}</tr></thead>
      <tbody>{heldIn.map(([code, country]) => row(country.name, country.collections, projects ? number(openIn(projects, code)) : "—", countryPath(code)))}
        {row("All", catalogue.meta.primaries, projects ? number(projects.filter(project => project.state === "open").length) : "—")}</tbody></table></div>
      <p class="cp-foot-note">Open here counts our own collections, as Archive does; one of them can cover several of the catalogue's. Catalogue release {catalogue.meta.made}.{" "}
        <a href="/data/catalogue.csv">Download the catalogue (CSV)</a>, free to reuse under CC BY 4.0.</p></section></div>);
}

export async function countryPage(c: Context<AccountEnv>) {
  c.header("Cache-Control", "private, no-cache");
  const url = new URL(c.req.url), written = c.req.param("country") ?? "", name = countryName(written);
  if (!name || written !== written.toLowerCase()) return notFoundHandler(c);
  const code = written.toUpperCase(), address = countryPath(code);
  const entries = catalogue.collections.filter(entry => entry.country === code)
    .sort((a, b) => a.holder.localeCompare(b.holder) || a.english.localeCompare(b.english));
  const last = Math.ceil(entries.length / pageSize), asked = url.searchParams.getAll("page"), page = Number(asked[0] ?? 1);
  if (asked.length > 1 || !/^[1-9]\d{0,3}$/.test(asked[0] ?? "1") || page > last) return notFoundHandler(c);
  const link = (n: number) => address + (n > 1 ? "?page=" + n : "");
  const offset = (page - 1) * pageSize, shown = entries.slice(offset, offset + pageSize);
  const projects = await openProjects(c.env.DB);
  // An entry can be in two of our collections: an open one leads.
  const here = (entry: Entry) => (projects ?? []).filter(project => catalogueIds(project.id).includes(entry.id))
    .sort((a, b) => a.state.localeCompare(b.state));
  const holders = new Map<string, Entry[]>();
  for (const entry of shown) holders.set(entry.holder, [...(holders.get(entry.holder) ?? []), entry]);
  const title = `${name}: ${code === "INT" ? "" : "government "}UFO and UAP files`;
  const description = `${count(entries.length)} of UFO and UAP files ${held(code, name)}: who holds each one, its years and size, and whether it is open for reading here.`;
  const crumbs = [{ name: "Archive", path: "/archive" }, { name: "Countries", path: countriesPath }, { name }];
  const { measured, stated, claimed } = catalogue.countries[code];
  const figures = [[measured, "measured"], [stated, "stated by holders"], [claimed, "claimed by others"]].filter(([n]) => n)
    .map(([n, words]) => `${number(Number(n))} ${words}`);
  return render(c, title + (page > 1 ? `, page ${page}` : ""), description, url.origin + link(page),
    structured(url.origin, url.origin + link(page), title, description, crumbs, shown.map((entry, i) => {
      const project = here(entry)[0];
      return { position: offset + i + 1, name: entry.english, ...(project ? { url: url.origin + archivePath(project.id) } : {}) };
    })),
    <div class="collection-page wrap sg-page held">{stylesheet}<Crumbs crumbs={crumbs} />
      <section class="pg" aria-labelledby="pgH"><div class="pg-title"><h1 id="pgH">{title}</h1>
        <p class="lead sg-head">{count(entries.length)}{figures.length > 0 && ` · Pages: ${figures.join(", ")}`}
          {!projects && " · — Collection status unavailable."}</p></div></section>
      <section class="rs" aria-label="Collections"><div class="ft-wrap"><table class="ft"><thead><tr>
        {["Collection", "Years", "Size", "Open here", "Source"].map(label => <th scope="col">{label}</th>)}</tr></thead>
        {[...holders].map(([holder, list]) => <tbody><tr class="grp"><th colspan={5} scope="rowgroup">{holder}</th></tr>
          {list.map(entry => {
            const [first, ...others] = here(entry);
            return <tr class="row"><td class="cn">{first ? <a href={archivePath(first.id)}><b>{entry.english}</b></a> : <b>{entry.english}</b>}
              {others.map(project => <span class="sub">Also in <a href={archivePath(project.id)}>{project.title}</a></span>)}</td><td data-label="Years">{years(entry)}</td>
              <td data-label="Size">{sizeWords(entry) ?? "—"}</td>
              <td data-label="Open here">{!projects ? "—" : !first ? "Not yet" : first.state === "paused" ? "Paused" : "Open"}</td>
              <td data-label="Source">{entry.landing ? <a href={entry.landing}>Holder's page</a> : "—"}</td></tr>;
          })}</tbody>)}</table></div>
        <Pager page={page} last={last} link={link} />
        <p class="cp-foot-note">Catalogue release {catalogue.meta.made}. A dash means the catalogue has no figure or address.{" "}
          <a rel="nofollow" href={"/archive?country=" + written}>Search these in the Archive</a></p></section></div>);
}

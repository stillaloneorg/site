import type { Context } from "hono";
import type { Child } from "hono/jsx";
import { html } from "hono/html";
import type { AccountEnv } from "../accounts/session";
import { Shell, cookieTheme } from "../design/shell";
import { notFoundHandler } from "../pages/routes";
import { path as documentPath } from "../archive/collection";
import { languageName } from "../archive/browse";
import { currentPublicCopy, descriptionColumns, type DescriptionRow } from "./fields";
import { countryName, usStates } from "./places";

type BrowseRow = { path: string; kind: "hub" | "country" | "state" | "year" | "decade" | "conclusion" | "case";
  value: string; documents: number; indexable: number; header: string; snapshot: number };
type Header = { first: number | null; last: number | null; unidentified: number; places: string[];
  facets: Record<string, Record<string, number>>; undetermined?: number };
type Card = DescriptionRow & { document: string; collection: string; language: string; pages: number };
type Crumb = { name: string; path?: string };
const number = (n: number) => n.toLocaleString("en-US");
const documents = (n: number) => `${number(n)} ${n === 1 ? "document" : "documents"}`;
const conclusions: Record<string, string> = {
  unidentified: "Left unidentified", astronomical: "Explained as astronomical objects",
  aircraft: "Explained as aircraft", balloon: "Explained as balloons", other_explained: "With other explanations",
  insufficient_data: "Closed for insufficient data", open: "Still open",
};
const hubTitle = "UFO sighting records by place, year and conclusion";
const lead = "Where and when the sightings in published documents happened. Counts are of documents: three memos on one event count three.";
const uap = "The files say UFO, and so do most searches. Governments now say UAP, unidentified anomalous phenomena; so does the rest of this site.";

function label(row: BrowseRow): string {
  switch (row.kind) {
    case "country": return countryName(row.value)!;
    case "state": return usStates[row.value];
    case "conclusion": return conclusions[row.value];
    default: return row.value;
  }
}
function scope(row: BrowseRow) {
  switch (row.kind) {
    case "country": return "in " + label(row);
    case "state": return "in " + label(row) + ", United States";
    case "year": return "from " + row.value;
    case "decade": return "from the " + row.value;
    case "case": return "in the " + row.value + " case";
    default: return label(row).toLowerCase();
  }
}
function trail(row: BrowseRow): Crumb[] {
  return [{ name: "Sightings", path: "/sightings" },
    ...(row.kind === "state" ? [{ name: "United States", path: "/sightings/place/us" }] : []),
    ...(row.kind === "year" ? [{ name: row.value.slice(0, 3) + "0s", path: "/sightings/decade/" + row.value.slice(0, 3) + "0s" }] : []),
    { name: label(row) }];
}
function headerLine(row: BrowseRow, header: Header) {
  return [documents(row.documents), header.first === null ? null : header.first === header.last ? String(header.first) : `${header.first} to ${header.last}`,
    row.documents ? `${Math.round(100 * header.unidentified / row.documents)}% unidentified` : null,
    header.places.length ? "most in " + header.places.join(", ") : null].filter(Boolean).join(" · ");
}
function filterLabel(field: string, value: string) {
  return field === "conclusion" ? conclusions[value] : field === "place"
    ? value.startsWith("us-") ? usStates[value.slice(3)] : countryName(value)! : value;
}
function railEntries(field: string, values: Record<string, number>) {
  const entries = Object.entries(values);
  if (field === "decade") return entries.sort(([a], [b]) => a.localeCompare(b, "en"));
  if (field === "conclusion") {
    const order = Object.keys(conclusions);
    return entries.sort(([a], [b]) => order.indexOf(a) - order.indexOf(b));
  }
  return entries;
}
function membership(row: BrowseRow): [string, string] {
  switch (row.kind) {
    case "country": return ["c.sightings = 'one' AND c.sighting_country = ?", row.value.toUpperCase()];
    case "state": return ["c.sightings = 'one' AND c.sighting_country = 'US' AND c.region = ?", "US-" + row.value.toUpperCase()];
    case "year": return ["c.sightings = 'one' AND substr(c.event_date, 1, 4) = ?", row.value];
    case "decade": return ["c.sightings = 'one' AND substr(c.event_date, 1, 3) = ?", row.value.slice(0, 3)];
    case "conclusion": return ["c.conclusion = ?", row.value];
    default: return ["c.named_case = ?", row.value];
  }
}
function filterCondition(field: string, value: string): [string, string] {
  if (field === "decade") return ["substr(c.event_date, 1, 3) = ?", value.slice(0, 3)];
  if (field === "conclusion") return ["c.conclusion = ?", value];
  return value.startsWith("us-") ? ["c.region = ?", value.toUpperCase()] : ["c.sighting_country = ?", value.toUpperCase()];
}
function Pager({ page, last, link }: { page: number; last: number; link: (n: number) => string }) {
  if (last === 1) return null;
  const numbers = Array.from({ length: last <= 7 ? last : 0 }, (_, i) => i + 1);
  if (last > 7) numbers.push(...[...new Set([1, page - 1, page, page + 1, last])].filter(n => n >= 1 && n <= last).sort((a, b) => a - b));
  return <nav class="sg-pager" aria-label="Pages"><span class="sg-of">Page {page} of {last}</span><span class="sg-pp">
    {page === 1 ? <span class="sg-off" aria-disabled="true">Previous</span> : <a href={link(page - 1)} rel="prev">Previous</a>}
    {numbers.map((n, i) => <>{i > 0 && n > numbers[i - 1] + 1 && <span>…</span>}<a href={link(n)} aria-current={n === page ? "page" : undefined}>{n}</a></>)}
    {page === last ? <span class="sg-off" aria-disabled="true">Next</span> : <a href={link(page + 1)} rel="next">Next</a>}
  </span></nav>;
}
function render(c: Context<AccountEnv>, title: string, description: string, canonical: string, structured: object | undefined, content: Child) {
  return c.html(html`<!DOCTYPE html>${<Shell title={title} current="Sightings" theme={cookieTheme(c)}
    user={c.var.person && { handle: "@" + c.var.person.handle, points: c.var.person.points }}
    description={description} canonical={canonical} structured={structured}>
    <link rel="stylesheet" href="/assets/archive/v4/archive.css" /><link rel="stylesheet" href="/assets/sightings/v2/sightings.css" />
    <div class="archive-page">{content}</div></Shell>}`);
}

export async function browsePage(c: Context<AccountEnv>) {
  c.header("Cache-Control", "private, no-cache");
  const url = new URL(c.req.url), path = url.pathname;
  if (path !== path.toLowerCase()) return notFoundHandler(c);
  const row = await c.env.DB.prepare("SELECT * FROM browse_pages WHERE path = ?").bind(path).first<BrowseRow>();
  if (!row) return notFoundHandler(c);
  const header: Header = JSON.parse(row.header);
  const parameters = [...url.searchParams];
  const filters = parameters.filter(([key]) => ["decade", "conclusion", "place"].includes(key));
  if (filters.length > 1 || (row.kind === "case" && filters.length)
    || parameters.some(([key]) => !["page", "decade", "conclusion", "place"].includes(key))
    || url.searchParams.getAll("page").length > 1) return notFoundHandler(c);
  const filter = filters[0];
  if (filter && !Object.hasOwn(header.facets[filter[0]] ?? {}, filter[1])) return notFoundHandler(c);
  const total = filter ? header.facets[filter[0]][filter[1]] : row.documents;
  const last = Math.max(1, Math.ceil(total / 50)), written = url.searchParams.get("page") ?? "1";
  if (!/^[1-9]\d*$/.test(written) || !Number.isSafeInteger(Number(written)) || Number(written) > last) return notFoundHandler(c);
  const page = Number(written), offset = (page - 1) * 50;
  const link = (n: number) => {
    const params = new URLSearchParams();
    if (filter) params.set(filter[0], filter[1]);
    if (n > 1) params.set("page", String(n));
    return path + (params.size ? "?" + params : "");
  };
  const canonical = url.origin + path + (!filter && page > 1 ? "?page=" + page : "");
  if (!row.indexable && c.env.ENVIRONMENT === "production") c.header("X-Robots-Tag", "noindex");
  // The nightly job stored this page's ids in order; the live read drops any that stopped being public since.
  const listed = await c.env.DB.prepare("SELECT documents FROM browse_lists WHERE path = ? AND filter = ? AND page = ? AND snapshot = ?")
    .bind(path, filter ? filter.join("=") : "", page, row.snapshot).first<{ documents: string }>();
  const ids: string[] = listed ? JSON.parse(listed.documents) : [], order = new Map(ids.map((id, i) => [id, i]));
  const [condition, value] = membership(row), narrowed = filter && filterCondition(...filter);
  const cards = !ids.length ? [] : (await c.env.DB.prepare(`SELECT c.document, c.collection, c.language,
    ${descriptionColumns.map(column => "c." + column).join(", ")},
    (SELECT count(*) FROM units WHERE document = c.document) AS pages FROM copies c
    WHERE c.document IN (SELECT value FROM json_each(?)) AND ${currentPublicCopy} AND ${condition} ${narrowed ? "AND " + narrowed[0] : ""}`)
    .bind(JSON.stringify(ids), row.snapshot, value, ...(narrowed ? [narrowed[1]] : [])).all<Card>()).results
    .sort((a, b) => order.get(a.document)! - order.get(b.document)!);
  const titles = new Map<string, string>();
  if (cards.length) {
    const projects = await c.env.DB.prepare("SELECT id, data FROM projects WHERE id IN (SELECT value FROM json_each(?))")
      .bind(JSON.stringify([...new Set(cards.map(card => card.collection))])).all<{ id: string; data: string }>();
    for (const project of projects.results) titles.set(project.id, JSON.parse(project.data).title);
  }
  const title = row.kind === "case" ? row.value + ": UFO sighting records" : "UFO sighting records " + scope(row);
  const range = row.kind !== "year" && header.first !== null && header.last !== null && header.first !== header.last ? `, ${header.first} to ${header.last}` : "";
  const description = `${number(row.documents)} published ${row.documents === 1 ? "document" : "documents"} on UFO sightings ${scope(row)}${range}, each transcribed and checked by independent readers.`;
  const crumbs = trail(row);
  const structured = { "@context": "https://schema.org", "@type": "CollectionPage", name: title, url: canonical, description, inLanguage: "en",
    isPartOf: { "@type": "WebSite", name: "Still Alone", url: url.origin + "/" },
    mainEntity: { "@type": "ItemList", numberOfItems: cards.length, itemListElement: cards.map((card, i) => ({ "@type": "ListItem", position: offset + i + 1, url: url.origin + documentPath(card.document) })) },
    breadcrumb: { "@type": "BreadcrumbList", itemListElement: crumbs.map((crumb, i) => ({ "@type": "ListItem", position: i + 1, name: crumb.name, ...(crumb.path ? { item: url.origin + crumb.path } : {}) })) } };
  return render(c, title, description, canonical, structured, <div class="collection-page wrap sg-page">
    <nav class="crumbs" aria-label="Breadcrumb">{crumbs.map((crumb, i) => <>{i > 0 && <span class="sep" aria-hidden="true">›</span>}
      {crumb.path ? <a href={crumb.path}>{crumb.name}</a> : <span aria-current="page">{crumb.name}</span>}</>)}</nav>
    <section class="pg" aria-labelledby="pgH"><div class="pg-title"><h1 id="pgH">{title}</h1><p class="lead sg-head">{headerLine(row, header)}</p></div></section>
    <section class="rs" aria-label="Documents"><div class={"rs-grid" + (row.kind === "case" ? " sg-full" : "")}>
      {row.kind !== "case" && <aside class="rail" aria-label="Narrow the list"><h2 class="sr-only">Filters</h2>{Object.entries(header.facets).map(([field, values]) => <div>
        <h3>{field[0].toUpperCase() + field.slice(1)}</h3>{railEntries(field, values).map(([value, n]) => <a class="rk" rel="nofollow"
          href={filter?.[0] === field && filter[1] === value ? path : path + "?" + new URLSearchParams({ [field]: value })}
          aria-current={filter?.[0] === field && filter[1] === value ? "true" : undefined}>
          <span class="bx" aria-hidden="true" /><span class="t">{filterLabel(field, value)}</span><span class="n">{number(n)}</span></a>)}</div>)}</aside>}
      <div class="rs-list"><h2 class="sr-only">Documents</h2>{cards.map(card => {
        const summary = card.summary_reported_at !== null ? card.facts_sentence : card.summary;
        return <article class="rs-card"><div class="rs-ctop"><div><h3><a href={documentPath(card.document)}>{card.title || card.document}</a></h3></div></div>
          {summary && <p class="sg-sum">{summary}</p>}<p class="rs-facts">{[card.date, card.issuer, card.language ? languageName(card.language) : null, card.document].filter(Boolean).join(" · ")}</p>
          <div class="rs-cfoot"><span>{titles.get(card.collection)} · {number(card.pages)} {card.pages === 1 ? "page" : "pages"}</span><a class="link-arrow" href={documentPath(card.document)}>Open document</a></div></article>;
      })}<Pager page={page} last={last} link={link} /></div></div></section></div>);
}

export async function sightingsHub(c: Context<AccountEnv>) {
  c.header("Cache-Control", "private, no-cache");
  if (["decade", "conclusion", "place"].some(key => new URL(c.req.url).searchParams.has(key))) return notFoundHandler(c);
  const rows = (await c.env.DB.prepare("SELECT * FROM browse_pages").all<BrowseRow>()).results;
  const hub = rows.find(row => row.path === "/sightings"), origin = new URL(c.req.url).origin;
  if ((!hub || !hub.indexable) && c.env.ENVIRONMENT === "production") c.header("X-Robots-Tag", "noindex");
  const byKind = (kind: BrowseRow["kind"]) => rows.filter(row => row.kind === kind);
  const alphabetic = (a: BrowseRow, b: BrowseRow) => label(a).localeCompare(label(b), "en");
  const countries = byKind("country").sort((a, b) => b.documents - a.documents || alphabetic(a, b));
  const states = byKind("state").sort(alphabetic), decades = byKind("decade").sort(alphabetic), years = byKind("year").sort(alphabetic);
  const explained = byKind("conclusion").sort((a, b) => Object.keys(conclusions).indexOf(a.value) - Object.keys(conclusions).indexOf(b.value));
  const cases = byKind("case").sort(alphabetic), us = countries.find(row => row.value === "us");
  const categories: BrowseRow[] = [];
  const chips = (items: BrowseRow[], className?: string) => <ul class={className}>{items.map(row => {
    categories.push(row);
    return <li><a class="case" href={row.path}>{label(row)} <span class="mono">{number(row.documents)}</span></a></li>;
  })}</ul>;
  const section = (id: string, heading: string, content: Child, extra = "") => <section class={"rr wrap" + extra} aria-labelledby={id}><div class="rr-head"><h2 id={id}>{heading}</h2></div>{content}</section>;
  const undetermined = hub ? (JSON.parse(hub.header) as Header).undetermined ?? 0 : 0;
  const content = <><section class="pg wrap" aria-labelledby="pgH"><div class="pg-band"><div class="pg-title"><h1 id="pgH">{hubTitle}</h1><p class="lead">{lead}</p></div><div><p class="sg-uap">{uap}</p></div></div></section>
    {!hub ? <div class="wrap"><p class="sg-none">No documents finished yet.</p></div> : <>
      {(countries.length > 0 || states.length > 0 || undetermined > 0) && section("hPlace", "By place", <>{chips(countries, "sg-chips")}
        {states.length > 0 && <section class="sg-sub"><h3>{us ? <a href={us.path}>United States</a> : "United States"}{us && <span class="mono">{number(us.documents)}</span>}</h3>{chips(states, "sg-chips")}</section>}
        {undetermined > 0 && <p class="sg-none">Location undetermined: {documents(undetermined)}</p>}</>, " sg-first")}
      {decades.length > 0 && section("hYear", "By year", <div class="wall sg-wall">{decades.map(decade => {
        categories.push(decade);
        return <section><h3><a href={decade.path}>{label(decade)}</a><span class="mono">{number(decade.documents)}</span></h3>{chips(years.filter(year => year.value.slice(0, 3) === decade.value.slice(0, 3)))}</section>;
      })}</div>)}
      {explained.length > 0 && section("hConc", "By conclusion", chips(explained, "sg-chips"))}
      {cases.length > 0 && section("hCase", "By named case", chips(cases, "sg-chips"), " sg-last")}</>}
  </>;
  const structured = hub ? { "@context": "https://schema.org", "@type": "CollectionPage", name: hubTitle, url: origin + "/sightings", description: lead, inLanguage: "en",
    mainEntity: { "@type": "ItemList", itemListElement: categories.map((row, i) => ({ "@type": "ListItem", position: i + 1, name: label(row), url: origin + row.path })) } } : undefined;
  return render(c, hubTitle, lead, origin + "/sightings", structured, content);
}

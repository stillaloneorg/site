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
  return [{ name: "Archive", path: "/archive" },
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
  return c.html(html`<!DOCTYPE html>${<Shell title={title} current="Archive" theme={cookieTheme(c)}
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

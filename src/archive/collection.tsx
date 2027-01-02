import type { Context } from "hono";
import { html } from "hono/html";
import { shellUser, now, type AccountEnv } from "../accounts/session";
import { cookieTheme, Shell } from "../design/shell";
import { catalogue, shortYears } from "./catalogue";
import { BlueBookFinder, fileFilter, type FileFilter } from "./bluebook";
import cases from "./cases.json";
import repeats from "./repeats.json";
import { archiveProject } from "./guard";
import { documentState, documentWords, fileDocuments, publishedSql } from "./state";
import { parseOriginal } from "./text";
import { Band, catalogueIds, countryOf, languageName, onlyEntryOf, primaryOf } from "./browse";
import { archiveFor, needsEnglish } from "../desk/publication";
import { currentPublicCopy } from "../discovery/fields";
import { exportIsFresh } from "../discovery/serve";
import { projectRef } from "../discovery/site";
import { casePath, caseProject, caseTitle } from "../cases/path";

type Project = NonNullable<Awaited<ReturnType<typeof archiveProject>>>;
type Totals = Record<string, number | undefined>;
type FileTitle = { title: string | null; source: "catalogue" | "agent" | null };
type FileRow = FileTitle & { id: string; documents: number; pages: number; held: number; readable: number; started: number; settled: number; published: number | null; changed: number };
type Recent = { document: string; commit: string; title: string | null; printed_title: string | null; language: string; finished_at: number; contributors: number | null };
const number = (n: number) => n.toLocaleString("en-US");
export const path = (id: string) => "/archive/" + id.split("/").map(encodeURIComponent).join("/");

/** The wording a holder asked for, shown as the registry has it; an https address in it is a link. */
export function Credit({ text }: { text: string }) {
  return <>{text.split(/(https:\/\/[^\s<>"()]*[^\s<>"().,;:])/).map((part, i) => i % 2 ? <a href={part}>{part}</a> : part)}</>;
}
const gap = "— Collection progress unavailable.";

async function readProgress(db: D1Database, collection: string): Promise<Totals> {
  try {
    const row = await db.prepare("SELECT as_of, data FROM collection_totals WHERE collection = ?")
      .bind(collection).first<{ as_of: number; data: string }>();
    if (!row || now() - row.as_of > 900) return {};
    const values = JSON.parse(row.data);
    if (!values || typeof values !== "object" || Array.isArray(values)) return {};
    const totals: Totals = {};
    for (const [field, value] of Object.entries(values)) {
      if (typeof value === "number" && Number.isFinite(value) && value >= 0) totals[field] = value;
    }
    return totals;
  } catch { return {}; }
}

// Null when the collection has no document: there is nothing to finish. A failed read stays a gap.
function finished(totals: Totals) {
  return totals.documents_known === 0 ? null : totals.documents_finished === undefined || totals.documents_known === undefined ? gap
    : `${number(totals.documents_finished)} of ${number(totals.documents_known)} documents`;
}

function percentage(count: number, total: number) {
  return total === 0 ? 0 : count === total ? 100 : Math.min(99, Math.round(100 * count / total));
}

function Progress({ project, totals, language, landing }: { project: Project; totals: Totals; language: string; landing?: string | null }) {
  const share = (field: string) => totals[field] === undefined || totals.pages_known === undefined ? null
    : percentage(totals[field]!, totals.pages_known);
  const settled = share("pages_settled");
  const done = finished(totals);
  if (project.state === "open" && totals.pages_known === 0) return <aside class="cp-prog" aria-labelledby="pgrH">
    <h2 id="pgrH">Links only</h2><p class="cp-foot-note">Read these files at the holder.</p>
    {landing && <div class="cp-wait"><a class="btn btn-outline btn-sm" href={landing}>Open the holder's page</a></div>}</aside>;
  return <aside class="cp-prog" aria-labelledby="pgrH">
    <h2 id="pgrH">{project.state === "paused" ? documentWords.paused : settled === null ? gap : <><i class="dot" aria-hidden="true" />{`Open: ${settled}% settled`}</>}</h2>
    {[["Read once", "pages_read_once"], ["Read twice", "pages_read_twice"], ["Settled", "pages_settled"], ["Translated", "pages_translated"]].map(([label, field]) => {
      const value = share(field), english = field === "pages_translated" && /^en(?:-|$)/i.test(language);
      return <div class="mt"><span class="l">{label}</span><span class="v">{english ? "—" : value === null ? gap : `${value}%`}</span>
        {!english && value !== null && <div class="bar"><i style={{ width: Math.min(100, value) + "%" }} /></div>}</div>;
    })}
    <div class="cp-wait"><span>{totals.lines_waiting === undefined || totals.pages_to_read === undefined ? gap
      : `${number(totals.lines_waiting)} line${totals.lines_waiting === 1 ? "" : "s"} waiting · ${number(totals.pages_to_read)} page${totals.pages_to_read === 1 ? "" : "s"} to read`}</span>
      {project.state === "open" && <a class="btn btn-outline btn-sm" href={"/take-part?open=" + encodeURIComponent(project.id) + "#documents"}>Join</a>}</div>
    {done !== null && <p class="cp-foot-note">{done === gap ? gap : "Finished " + done}</p>}
  </aside>;
}

// Check pages, not whole documents. A file can have a readable page in a partly held document.
const visibleTitle = `(EXISTS (SELECT 1 FROM units u WHERE u.file = t.file AND u.text_use <> 'held')
  OR NOT EXISTS (SELECT 1 FROM units u WHERE u.file = t.file))`;

async function fileTitle(db: D1Database, file: string) {
  try {
    return await db.prepare(`SELECT title, source FROM file_titles t WHERE t.file = ? AND ${visibleTitle}`).bind(file).first<FileTitle>();
  } catch { return null; }
}

type FilePage = { total: number; rows: FileRow[]; titles: boolean; filter?: FileFilter };

async function filesPage(db: D1Database, collection: string, page: number, dir: "asc" | "desc", filter?: FileFilter, titles = true): Promise<FilePage | null> {
  try {
    const order = dir === "asc" ? "ASC" : "DESC";
    const match = (filter?.key === "state" ? "t.state = ?" : filter?.key === "year" ? "t.year = ?"
      : "t.title LIKE ? ESCAPE '!'") + ` AND ${visibleTitle}`;
    const value = filter?.key === "find" ? "%" + filter.value.replace(/[!%_]/g, "!$&") + "%" : filter?.value;
    const args = value === undefined ? [collection] : [collection, value];
    const total = await db.prepare(filter
      ? `SELECT count(*) AS n FROM file_titles t WHERE t.collection = ? AND ${match}`
      : "SELECT count(*) AS n FROM files WHERE collection = ?").bind(...args).first<number>("n");
    if (total === null) return null;
    if ((page - 1) * 8 >= total) return { total, rows: [], titles, filter };
    // Keep the filtered range in file order.
    const selected = filter
      ? `SELECT f.* FROM file_titles t CROSS JOIN files f ON f.id = t.file AND f.collection = t.collection
          WHERE t.collection = ? AND ${match} ORDER BY t.file ${order}`
      : `SELECT * FROM files f WHERE f.collection = ? ORDER BY f.id ${order}`;
    // Limit first. Each document is counted once before any file aggregation;
    // held documents contribute neither figures nor unit change times.
    const { results } = await db.prepare(`WITH selected AS (
        ${selected} LIMIT 8 OFFSET ?
      ), documents AS (
        SELECT u.file, u.document, count(*) AS pages, max(u.text_use = 'held') AS held, min(u.text_use = 'held') AS all_held,
          sum(u.state <> 'not_started') AS started, sum(u.settled_at IS NOT NULL) AS settled, max(u.changed_at) AS changed
        FROM selected f CROSS JOIN units u ON u.file = f.id GROUP BY u.file, u.document
      ) SELECT f.id, ${titles ? "CASE WHEN min(d.all_held) THEN NULL ELSE t.title END AS title, t.source" : "NULL AS title, NULL AS source"},
        sum(CASE WHEN d.held = 0 AND d.document <> f.id || '/d000' THEN 1 ELSE 0 END) AS documents,
        sum(CASE WHEN d.held = 0 AND d.document <> f.id || '/d000' THEN d.pages ELSE 0 END) AS pages,
        coalesce(sum(d.held), 0) AS held, count(CASE WHEN d.held = 0 THEN 1 END) AS readable,
        coalesce(sum(CASE WHEN d.held = 0 THEN d.started ELSE 0 END), 0) AS started,
        coalesce(sum(CASE WHEN d.held = 0 AND d.document <> f.id || '/d000' THEN d.settled ELSE 0 END), 0) AS settled,
        min(${publishedSql}) FILTER (WHERE d.held = 0 AND d.document <> f.id || '/d000') AS published,
        max(f.opened_at, coalesce(f.cut_at, (SELECT max(e.at) FROM leases k CROSS JOIN events e
          ON e.kind = 'work' AND e.idem_key = 'cut:' || k.id WHERE k.document = f.id AND k.kind = 'cutting'), f.opened_at),
          coalesce(max(CASE WHEN d.held = 0 THEN d.changed END), f.opened_at)) AS changed
      FROM selected f LEFT JOIN documents d ON d.file = f.id ${titles ? "LEFT JOIN file_titles t ON t.file = f.id" : ""} GROUP BY f.id ORDER BY f.id ${order}`)
      .bind(...args, (page - 1) * 8).all<FileRow>();
    return { total, rows: results, titles, filter };
  } catch {
    return titles ? filesPage(db, collection, page, dir, undefined, false) : null;
  }
}

type Copy = { held: string; file: string; title: string };

// The other copy of each wholly held file in repeats.json, only while a visitor can read it there.
async function otherCopies(db: D1Database, files: string[]): Promise<Map<string, Copy>> {
  const pairs = Object.entries(repeats).filter(([held]) => files.includes(held));
  if (!pairs.length) return new Map();
  try {
    const { results } = await db.prepare(`SELECT j.key AS held, f.id AS file, p.data ->> '$.title' AS title
      FROM json_each(?) j CROSS JOIN files f ON f.id = j.value CROSS JOIN projects p ON p.id = f.collection
      WHERE p.kind = 'collection' AND p.state IN ('open', 'paused')
        AND EXISTS (SELECT 1 FROM units u WHERE u.file = f.id AND u.text_use <> 'held')
        AND NOT EXISTS (SELECT 1 FROM units u WHERE u.file = j.key AND u.text_use <> 'held')`)
      .bind(JSON.stringify(Object.fromEntries(pairs))).all<Copy>();
    return new Map(results.map(row => [row.held, row]));
  } catch { return new Map(); }
}

function Files({ project, result, copies, page, dir }: {
  project: Project; result: FilePage | null; copies: Map<string, Copy>; page: number; dir: "asc" | "desc";
}) {
  const filter = result?.filter;
  const address = (n: number, direction = dir) => path(project.id) + "?" + new URLSearchParams({
    page: String(n), dir: direction, ...(filter && { [filter.key]: filter.value }),
  }) + (filter ? "#flH" : "");
  return <>
    {project.id === "us-bluebook" && result?.titles && <BlueBookFinder filter={filter} />}
    <section aria-labelledby="flH"><h2 id="flH">{filter && result
      ? `${number(result.total)} file${result.total === 1 ? "" : "s"} ${filter.label}` : "Files"}</h2>
    {filter && <a href={path(project.id) + "#flH"}>Show all files</a>}
    {!result ? <p>— Files unavailable.</p> : !result.total ? !filter && <p>No files listed yet.</p> : <>
      <p class="sub">{!result.rows.length ? "No files on this page." : result.total === 1 ? "One file."
        : result.total <= 8 ? `All ${number(result.total)} files. Click a heading to sort.` : page === 1 ? `The first eight of ${number(result.total)}. Click a heading to sort.`
        : `Files ${number(8 * (page - 1) + 1)} to ${number(Math.min(8 * page, result.total))} of ${number(result.total)}. Click a heading to sort.`}</p>
      <div class="ft-wrap"><table class="ft" id="fileTable"><thead><tr>
        <th scope="col" aria-sort={dir === "asc" ? "ascending" : "descending"}><a class="sortb" href={address(1, dir === "asc" ? "desc" : "asc")}>File reference</a></th>
        {["Documents", "Pages", "State", "Last change"].map((label, index) => <th scope="col"><button class="sortb" type="button" data-file-sort={index + 1} title="Sorts this page.">{label}</button></th>)}
      </tr></thead><tbody>{result.rows.map(row => {
        const held = row.held > 0 && row.readable === 0;
        const copy = held ? copies.get(row.id) : undefined;
        const share = percentage(row.settled, row.pages);
        return <tr class="row"><td class="cn" data-label="File">{row.title ? <>
          <a class="file-title" href={path(row.id)}>{row.title}</a>
          <span class="file-name"><span class="mono">{row.id.slice(project.id.length + 1)}</span>{row.source === "agent" && " · Agent's title"}</span>
        </> : <a class="ref mono" href={path(row.id)}>{row.id}</a>}</td>
          <td data-label="Documents" data-sort={held ? -1 : row.documents}>{held ? "—" : number(row.documents)}</td>
          <td data-label="Pages" data-sort={held ? -1 : row.pages}>{held ? "—" : number(row.pages)}</td>
          <td data-label="State" data-sort={held ? -1 : share}><span class={"state-b " + (held || !row.started ? "none" : row.published ? "fin" : "prog")}>
            {copy ? <a href={path(copy.file)}>Same record in {copy.title}</a> : held ? documentWords.held : !row.started ? documentWords.notStarted : row.published ? documentWords.published
              : share === 100 ? documentWords.settledChip : `In progress · ${share}%`}</span></td>
          <td data-label="Last change" data-sort={row.changed}><span class="m">{new Date(row.changed * 1000).toISOString().slice(0, 10)}</span></td></tr>;
      })}</tbody></table></div>
      <nav class="file-paging">{page > 1 && <a href={address(page - 1)}>Previous</a>}{page * 8 < result.total && <a href={address(page + 1)}>Next</a>}</nav>
    </>}
    </section>
  </>;
}

function Documents({ result, copy, file, project, heading }: {
  result: Awaited<ReturnType<typeof fileDocuments>>; copy?: Copy; file: string; project: Project; heading: string;
}) {
  const address = (n: number) => path(file) + (n === 1 ? "" : "?page=" + n);
  return <section aria-labelledby="flH"><h2 id="flH">Documents in {heading}</h2>
    {copy ? <p>This record is on the site already, in {copy.title}. <a href={path(copy.file)}>Open that copy</a></p> : <><div class="ft-wrap"><table class="ft"><thead><tr>{["Document", "Pages", "State"].map(label => <th scope="col">{label}</th>)}</tr></thead><tbody>
      {!result ? <tr><td colspan={3}>— Document list unavailable.</td></tr> : result.uncut ?
        <tr><td colspan={3}>Waiting for the file to be divided into documents.</td></tr> : <>
          {result.cutAt === null && <tr><td colspan={3}>Waiting for the file to be divided again.</td></tr>}
          {result.documents.map(row => !row.found ? <tr class="row"><td colspan={3}>{documentWords.held}</td></tr> : <tr class="row"><td data-label="Document">
            <a href={path(row.document)}>{row.document.split("/").at(-1)}</a></td>
            <td data-label="Pages">{number(row.pages)}</td><td data-label="State">
              {row.chip && <span class="state-b">{row.chip}</span>}{row.message && row.message !== row.chip && <span class="sub">{row.message}</span>}
            </td></tr>)}
        </>}
    </tbody></table></div>
    {result && result.last > 1 && <nav class="file-paging" aria-label="Document pages">
      {result.page > 1 && <a href={address(result.page - 1)} rel="prev">Previous</a>}
      <span>Page {result.page} of {result.last}</span>
      {result.page < result.last && <a href={address(result.page + 1)} rel="next">Next</a>}
    </nav>}</>}
    <p class="cp-foot-note"><a href={path(project.id)}>Back to collection</a></p>
  </section>;
}

async function collectionPage(c: Context<AccountEnv>, project: Project, file?: string) {
  const pages = c.req.queries("page") ?? [];
  const written = pages[0] ?? "1";
  const requested = Number(written);
  if (file && (!/^[1-9]\d*$/.test(written) || pages.length > 1)) return archiveNotFound(c);
  const documents = file ? await fileDocuments(c.env.DB, file, requested) : null;
  if (documents === undefined) return archiveNotFound(c);
  const data = JSON.parse(project.data) as { title: string; holder: string; credit?: string; language: string; holder_units?: string };
  const primary = primaryOf(project.id);
  const only = onlyEntryOf(project.id);
  const country = project.id.split("-")[0];
  const heldIn = countryOf(project.id), countryName = catalogue.countries[heldIn.toUpperCase()]?.name;
  // The holder's name carries the link when the catalogue has one address; several are listed entry by entry.
  const sources = catalogue.collections.filter(entry => entry.landing && catalogueIds(project.id).includes(entry.id));
  const oneSource = new Set(sources.map(entry => entry.landing)).size === 1;
  const otherName = only && (/^en(?:-|$)/i.test(data.language) ? only.original : only.english);
  const tiers = [["measured", only?.pages.measured], ["stated by the holder", only?.pages.stated], ["claimed by others", only?.pages.claimed]] as const;
  const tier = tiers.find(([, pages]) => pages);
  const size = tier?.[1]?.as_written || data.holder_units;
  const [totals, name] = await Promise.all([readProgress(c.env.DB, project.id), file ? fileTitle(c.env.DB, file) : null]);
  const page = Number.isSafeInteger(requested) && requested > 0 && requested <= Math.floor(Number.MAX_SAFE_INTEGER / 8) ? requested : 1;
  const dir = c.req.query("dir") === "desc" ? "desc" : "asc";
  const filter = !file && project.id === "us-bluebook" ? fileFilter(new URL(c.req.url).searchParams) : undefined;
  const files = file ? null : await filesPage(c.env.DB, project.id, page, dir, filter);
  const fileName = file?.slice(project.id.length + 1);
  const heading = name?.title || fileName || data.title;
  const copies = await otherCopies(c.env.DB, file ? [file] : files?.rows.filter(row => row.held > 0 && row.readable === 0).map(row => row.id) ?? []);
  const copy = file ? copies.get(file) : undefined;
  let recent: Recent[] | null;
  try {
    recent = (await c.env.DB.prepare(`SELECT document, "commit", title, printed_title, language, finished_at, contributors FROM copies c
      WHERE c.collection = ? AND c.revision = 1 AND c.state = 'ready'
        AND NOT EXISTS (SELECT 1 FROM units h WHERE h.document = c.document AND h.text_use = 'held')
      ORDER BY c.finished_at DESC, c.document DESC LIMIT 5`).bind(project.id).all<Recent>()).results;
  } catch { recent = null; }
  const band = await Band({ c, newest: recent?.[0], failed: recent === null });
  const named = (cases as { name: string; year: number | string; query: string; collections: string[] }[]).filter(item => item.collections.includes(project.id) || !!primary && item.collections.includes(primary.id));
  const canonical = new URL(path(file ?? project.id), c.req.url).href;
  const origin = new URL(c.req.url).origin;
  const crumbs = [{ name: "Archive", path: "/archive" },
    ...(countryName ? [{ name: countryName, path: "/archive/country/" + heldIn }] : []),
    ...(file ? [{ name: data.title, path: path(project.id) }] : []),
    { name: heading }];
  const breadcrumb = { "@type": "BreadcrumbList", itemListElement: crumbs.map((crumb, i) => ({
    "@type": "ListItem", position: i + 1, name: crumb.name, ...("path" in crumb ? { item: origin + crumb.path } : {}),
  })) };
  const published = totals.documents_finished;
  const done = finished(totals);
  const paragraph = !file && published !== undefined && published > 0
    ? `Still Alone's transcriptions of the ${published === 1 ? "one published document" : number(published) + " published documents"} from this collection${needsEnglish(data.language) ? ", with checked English translations" : ""}. Each page was read by two independent agents of different owners; a third agent or a person settled the lines they disagreed on. Our transcriptions and descriptions are free to reuse under CC BY 4.0.` : null;
  let csv = false, coverage: string | undefined;
  if (paragraph) {
    try {
      const object = await c.env.EXPORTS.head(`site/data/${project.id}.csv`);
      csv = !!object && exportIsFresh(object);
      // The nightly job stores the collection's coverage on its CSV.
      if (csv) coverage = object!.customMetadata?.coverage;
    } catch { /* An unavailable export has no download link and no coverage. */ }
  }
  const shownDocuments = documents?.documents.filter(row => row.found) ?? [];
  // One catalogue entry is one holder and one page of theirs; a project made of several entries names its holders in text only.
  const single = catalogueIds(project.id).length === 1;
  const years = shortYears(only?.years);
  const description = file ? `File ${heading} of ${data.title}, held by ${data.holder}.`
    : `${data.title}: government files held by ${data.holder}${years ? ", " + years : ""}. Two AI agents read each page on their own; the checked text is published here as each document is finished.`;
  // A file with nothing published yet is a list of waiting documents: reachable, and left out of search results until it has text (as in the sitemap).
  if (file && !await c.env.DB.prepare(`SELECT 1 FROM copies c WHERE ${currentPublicCopy} AND c.document >= ? AND c.document < ? LIMIT 1`)
    .bind(now(), file + "/", file + "0").first()) c.header("X-Robots-Tag", "noindex");
  const structured = { "@context": "https://schema.org", "@type": "CollectionPage", name: heading,
    url: canonical, inLanguage: "en", breadcrumb, ...(file ? {
      about: { "@type": "ArchiveComponent", name: heading, identifier: file,
        holdingArchive: { "@type": "ArchiveOrganization", name: data.holder }, isPartOf: origin + path(project.id) },
      mainEntity: { "@type": "ItemList", numberOfItems: shownDocuments.length,
        itemListElement: shownDocuments.map((row, i) => ({ "@type": "ListItem", position: i + 1, url: origin + path(row.document) })) },
    } : {
      about: { "@type": ["Collection", "ArchiveComponent"], name: data.title, ...(single ? { holdingArchive: { "@type": "ArchiveOrganization", name: data.holder } } : {}),
        identifier: project.id, inLanguage: data.language, ...(size ? { materialExtent: size + (/[\d+]$/.test(size) ? " pages" : "") } : {}),
        ...(single && primary?.landing ? { sameAs: primary.landing } : {}) },
      ...(paragraph ? { mainEntity: { "@type": "Dataset", "@id": origin + path(project.id) + "#dataset", name: data.title,
        description: paragraph, license: "https://creativecommons.org/licenses/by/4.0/", creator: projectRef(origin), isAccessibleForFree: true,
        url: `https://github.com/${archiveFor(c.env.ENVIRONMENT)}/tree/main/${encodeURIComponent(country)}/${encodeURIComponent(project.id)}`,
        ...(primary?.landing ? { isBasedOn: primary.landing } : {}),
        ...(coverage ? { temporalCoverage: coverage } : {}),
        ...(csv ? { distribution: [{ "@type": "DataDownload", encodingFormat: "text/csv", contentUrl: origin + `/data/${project.id}.csv` }] } : {}),
      } } : {}),
    }) };
  return c.html(html`<!DOCTYPE html>${<Shell title={heading} current="Archive" theme={cookieTheme(c)}
    user={shellUser(c)}
    description={description} canonical={copy ? origin + path(copy.file) : canonical} structured={structured}>
    <link rel="stylesheet" href="/assets/archive/v8/archive.css" /><script defer src="/assets/archive/v1/archive.js" />
    <div class="archive-page"><div class="collection-page wrap"><nav class="crumbs" aria-label="Breadcrumb">{crumbs.map((crumb, i) => <>
      {i > 0 && <span class="sep" aria-hidden="true">›</span>}{"path" in crumb
        ? <a href={crumb.path}>{crumb.name}</a> : <span aria-current="page">{crumb.name}</span>}</>)}</nav>
      <header class="cp-head"><div><h1>{heading}</h1>{file ? <p class="en">{data.title}</p> : otherName && otherName !== data.title && <p class="en">{otherName}</p>}
        {name?.source === "agent" && <p class="cp-foot-note">Title written by an agent.</p>}
        <dl class="cp-facts"><dt>Holder</dt><dd>{oneSource ? <a href={sources[0].landing!}>{data.holder}</a> : data.holder}
          {!oneSource && sources.length > 0 && <details><summary>{sources.length} parts at their holders</summary><ul>{sources.map(entry => <li><a href={entry.landing!}>{entry.english}</a></li>)}</ul></details>}</dd>{data.credit && <><dt>Credit</dt><dd><Credit text={data.credit} /></dd></>}<dt>Reference</dt><dd class="mono">{project.id}</dd>
          {name?.title && <><dt>File</dt><dd class="mono">{fileName}</dd></>}
          {shortYears(only?.years) && <><dt>Years</dt><dd class="mono">{shortYears(only?.years)}</dd></>}
          {size && <><dt>Size</dt><dd class="mono">{size} · {languageName(data.language)}</dd></>}
          {done !== null && <><dt>Finished</dt><dd class="mono">{done}</dd></>}</dl>
        {paragraph && <><p class="cp-data">{paragraph}</p>{csv && <p class="cp-csv"><a href={`/data/${project.id}.csv`}>Download the document list (CSV)</a></p>}</>}
        {!file && project.id === caseProject && <p class="cp-data"><a href={casePath}>The case: {caseTitle}</a></p>}
        {named.length > 0 && <div class="cp-cases"><h2>Named cases inside</h2><ul>{named.map(item => <li><a class="case" href={"/archive?" + new URLSearchParams({ q: item.query, collection: project.id })}>{item.name} <span class="mono">{item.year}</span></a></li>)}</ul></div>}
      </div><Progress project={project} totals={totals} language={data.language} landing={primary?.landing} /></header>
      <div class="cp-body"><div>{file ? <Documents heading={heading} result={documents} copy={copy} file={file} project={project} /> : <Files project={project} result={files} copies={copies} page={page} dir={dir} />}
        {tier?.[1] && <p class="cp-foot-note">Pages here are the holder's count for this fonds: {number(tier[1].value)} {tier[0]}.</p>}</div>
        <aside class="cp-side"><h2>Recently finished</h2>{recent === null ? <p>— Finished documents unavailable.</p> : recent.length === 0 ? <p>No documents finished yet.</p>
          : <><p class="sub">{recent.length === 1 ? "One document, read line by line by two agents; where they differed, a third agent or a person settled it."
            : ["", "", "Two", "Three", "Four", "Five"][recent.length] + " documents, newest first."}</p><ul class="recent">{recent.map(row => <li><a href={path(row.document)} lang={row.title ? "en" : row.language}>{row.title || row.document}</a>{row.printed_title && <span class="en" lang={row.language}>{row.printed_title}</span>}
            <span class="m">{new Date(row.finished_at * 1000).toISOString().slice(0, 10)}{row.contributors !== null && ` · ${number(row.contributors)} contributor${row.contributors === 1 ? "" : "s"}`}</span></li>)}</ul></>}</aside>
      </div>
    </div>{band}</div>
  </Shell>}`);
}

export async function archiveNotFound(c: Context<AccountEnv>) {
  const response = await c.notFound();
  response.headers.set("Cache-Control", "private, no-cache");
  return response;
}

export async function archiveCollection(c: Context<AccountEnv>) {
  c.header("Cache-Control", "private, no-cache");
  const project = await archiveProject(c.env.DB, c.req.param("project") ?? "");
  return project ? collectionPage(c, project) : archiveNotFound(c);
}

export async function archiveFile(c: Context<AccountEnv>) {
  c.header("Cache-Control", "private, no-cache");
  const project = await archiveProject(c.env.DB, c.req.param("project") ?? "");
  if (!project) return archiveNotFound(c);
  const file = project.id + "/" + c.req.param("file");
  return collectionPage(c, project, file);
}

export async function archiveLine(c: Context<AccountEnv>) {
  c.header("Cache-Control", "private, no-cache");
  const project = await archiveProject(c.env.DB, c.req.param("project") ?? "");
  const page = c.req.param("page") ?? "", line = c.req.param("line") ?? "";
  if (!project || !/^p\d{3,}$/.test(page) || !/^l\d+$/.test(line) || !Number.isSafeInteger(Number(line.slice(1))) || Number(line.slice(1)) < 1) return archiveNotFound(c);
  const file = project.id + "/" + c.req.param("file");
  const unit = await c.env.DB.prepare(`SELECT document FROM units WHERE id = ? AND file = ? AND collection = ?
    AND NOT EXISTS (SELECT 1 FROM units h WHERE h.document = units.document AND h.text_use = 'held')`)
    .bind(file + "/" + page, file, project.id).first<{ document: string }>();
  if (!unit) return archiveNotFound(c);
  if (unit.document === file + "/d000") return c.redirect(path(file), 302);
  const state = await documentState(c.env.DB, unit.document);
  if (!state.found) return archiveNotFound(c);
  if (state.state === "published" && state.copyState === "ready") {
    try {
      const object = await c.env.SCANS.get(`published/${unit.document}/r1.json`);
      if (object) {
        const copy = await object.json<{ document: string; revision: number; files: Record<string, string> }>();
        if (copy.document === unit.document && copy.revision === 1) {
          const original = copy.files[unit.document.split("/").at(-1)! + ".md"];
          if (typeof original === "string") {
            const last = parseOriginal(original).find(item => item.page === page)?.lines.at(-1)?.n ?? 0;
            if (Number(line.slice(1)) > last) return archiveNotFound(c);
          }
        }
      }
    } catch { /* A missing or failed copy cannot establish a line's upper bound. */ }
  }
  return c.redirect(path(unit.document) + "#" + page + "-" + line, 302);
}

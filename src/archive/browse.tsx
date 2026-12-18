import { caseSlug } from "../discovery/places";
import type { Context } from "hono";
import { html, raw } from "hono/html";
import { now, type AccountEnv } from "../accounts/session";
import { cookieTheme, Shell } from "../design/shell";
import { stampState } from "../desk/stamps";
import { readPublication, utc } from "../pages/status";
import { catalogue, kindLabels } from "./catalogue";
import mappings from "./projects.json";
import cases from "./cases.json";
import { atlasPlate, illustrationDefs, illustrations, positions, doorIcons, methodIcons, copyIcon } from "./art";
import { readDescription } from "./descriptions";
import { searchArchive, searchCoverage, searchPairs, searchWindow, type CopyRow } from "./search";
import { parseOriginal } from "./text";

type Primary = typeof catalogue.collections[number];
type Project = { id: string; state: string; title: string; holder: string; language: string; holder_units?: string;
  opened: number | null; shown: number | null };
type NamedCase = { name: string; year: string | number; query: string; collections: string[]; checked: string };
type ShelfCopy = CopyRow & { pages: number; shown: number; scan: string | null; digest: string | null };
type Progress = Record<string, number>;
// A project maps to one catalogue id or to several, the first being its primary; every id it lists counts as mapped.
const projectMappings: Record<string, string | string[]> = mappings;
const catalogueIds = (project: string) => [projectMappings[project] ?? []].flat();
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
export const primaryOf = (project: string) => catalogue.collections.find(primary => primary.id === catalogueIds(project)[0]);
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
const countryOf = (project: string) => primaryOf(project)?.country.toLowerCase() ?? project.split("-")[0];

function Examples() {
  const examples = checkedCases().slice(0, 4);
  return examples.length > 0 && <div class="sx-try" role="group" aria-label="Example searches"><span class="q">Try</span>
    {examples.map(item => <a class="xchip" href={query({ q: item.query })}>{item.name}</a>)}</div>;
}

function GreatSilence({ finished }: { finished: number | null }) {
  return <div class="rs-none"><b>Nothing in the finished text yet.</b>{" "}
    {finished === null ? "— Finished documents unavailable." : `The search reads the ${number(finished)} finished documents only; the rest are still being read, and a name may be waiting in one of them.`}
    <Examples /></div>;
}

function Tiers() {
  return <p class="tiers">Pages in the catalogue, in three tiers that are never added together: <span class="mono">
    {number(catalogue.meta.totals.measured)} <i>measured</i> · {number(catalogue.meta.totals.stated)} <i>stated by holders</i> · {number(catalogue.meta.totals.claimed)} <i>claimed by others</i>
  </span></p>;
}

function Finished({ progress }: { progress?: Progress }) {
  const finished = progress?.documents_finished, known = progress?.documents_known;
  if (finished === undefined || known === undefined) return <span class="m">— Collection status unavailable.</span>;
  return <><span class="fin">{finished === 0 ? "0 finished" : `${number(finished)} of ${number(known)} finished`}</span>
    {finished > 0 && known > 0 && <div class="bar" role="img" aria-label={`${Math.round(finished / known * 100)} percent finished`}>
      <i style={{ width: Math.min(100, finished / known * 100) + "%" }} /></div>}</>;
}

function State({ project, primary, progress }: { project?: Project; primary?: Primary; progress?: Progress }) {
  if (!project) return <span class="st cat">{primary && ["on request", "login"].includes(primary.access)
    ? "Needs the holder's permission" : "Catalogued"}</span>;
  if (project.state === "paused") return <span class="st txt">Paused</span>;
  const known = progress?.pages_known, settled = progress?.pages_settled;
  return <span class="st"><i class="dot" aria-hidden="true" />Open{settled !== undefined && known !== undefined
    && settled > 0 && known > 0 ? `: ${Math.round(settled / known * 100)}% settled` : ""}</span>;
}

function Tags({ project }: { project: Project }) {
  return <>{project.opened !== null && project.opened <= now() && now() - project.opened < 14 * 86400 && <span class="chip">new</span>}
    {project.shown === 0 && <span class="chip">Text only</span>}</>;
}

function OpenRows({ projects, selected, progress, failed }: { projects: Project[]; selected: string; progress: Map<string, Progress>; failed: boolean }) {
  const rows = projects.filter(project => !selected || countryOf(project.id) === selected);
  const country = catalogue.countries[selected.toUpperCase()];
  return <div><div class="clist-head"><h3>{selected ? "Open now in " + countryName(selected) : "Open now, all countries"}</h3>
    {selected && <a class="reset" href="/archive">Show all open</a>}</div>
    {failed ? <p>— Collection status unavailable.</p> : rows.length ? <ul class="clist">{rows.map(project => {
      const primary = primaryOf(project.id), totals = progress.get(project.id);
      return <li class="coll"><div class="coll-c"><span>{countryName(countryOf(project.id))} <Tags project={project} /></span>
        <State project={project} progress={totals} /></div><div class="coll-n">
        <h4><a href={path(project.id)}>{project.title}</a></h4>
        {primary && primary.original !== project.title && <p class="en">{primary.original}</p>}
        <p class="meta">{project.holder}<br /><span class="mono">{[primary?.years, project.holder_units || pagesOf(primary)?.as_written, languageName(project.language)].filter(Boolean).join(" · ")}</span></p>
        {(totals?.pages_known === undefined || totals?.pages_settled === undefined) && <p class="meta">— Collection progress unavailable.</p>}
      </div><div class="coll-f"><Finished progress={totals} /><a class="link-arrow" href={path(project.id)}>Open</a></div></li>;
    })}</ul> : <div class="coll-empty"><b>{selected ? `No collection is open in ${countryName(selected)} yet.` : "No collections are open yet."}</b>
      {country && <p>{count(country.collections, "collection")} {country.collections === 1 ? "is" : "are"} catalogued there. Open collections appear here when the work starts.</p>}</div>}
    <Tiers /></div>;
}

// The catalogue's entries by page figure, largest first, leaving out an excluded entry and the children of one; /archive and Work rank with it.
export function rankedCatalogue(excluded: Set<string>) {
  return catalogue.collections.filter(primary => !excluded.has(primary.id) && !(primary.parent && excluded.has(primary.parent)))
    .sort((a, b) => (pagesOf(b)?.value ?? 0) - (pagesOf(a)?.value ?? 0));
}

function CollectionRows({ projects, progress, failed }: { projects: Project[]; progress: Map<string, Progress>; failed: boolean }) {
  const matched = new Set(projects.flatMap(project => catalogueIds(project.id)));
  // As drawn: the open and paused collections, then only the largest of the rest; the atlas and the country list name them all.
  const largestRest = rankedCatalogue(matched).slice(0, 6);
  const row = ({ project, primary }: { primary?: Primary; project?: Project }) => {
    const finished = project && progress.get(project.id);
    return <tr class="row">
      <td class="cn"><span class="ctr">{countryName(primary?.country ?? countryOf(project!.id))}</span>
        <b>{project?.title ?? primary?.original ?? primary?.english}</b>{primary?.english !== (project?.title ?? primary?.original) && <span class="en">{primary?.english}</span>}
        {project && <Tags project={project} />}</td><td data-label="Holder">{project?.holder ?? primary?.holder}</td>
      <td data-label="Years"><span class="m yrs" title={primary?.years}>{primary?.years || "—"}</span></td>
      <td data-label="Size · language"><span class="m sz">{project ? project.holder_units || pagesOf(primary)?.as_written : sizeWords(primary)}</span><span class="sub">{project ? languageName(project.language) : primary?.languages}</span></td>
      <td data-label="State"><State project={project} primary={primary} progress={finished} /></td>
      <td class="num" data-label="Finished" data-sort={finished?.documents_known ? finished.documents_finished / finished.documents_known : -1}>{project ? <Finished progress={finished} /> : "—"}</td>
      <td class="go">{project ? <a class="link-arrow" href={path(project.id)}>Open</a> : primary?.landing && <a class="link-arrow" href={primary.landing}>Open</a>}</td>
    </tr>;
  };
  return <>{failed && <p>— Collection status unavailable.</p>}<div class="ft-wrap"><table class="ft"><thead><tr>
    {["Collection", "Holder", "Years", "Size · language", "State", "Finished"].map((label, index) => <th scope="col" class={index === 5 ? "num" : undefined}>
      <button class="sortb" type="button" data-col-sort={index}>{label}</button></th>)}<th scope="col"><span class="sr-only">Open</span></th>
  </tr></thead><tbody><tr class="grp"><th colspan={7} scope="colgroup">Open now · {failed ? "—" : count(projects.length, "collection")}</th></tr>
    {projects.map(project => row({ project, primary: primaryOf(project.id) }))}</tbody>
    <tbody><tr class="grp"><th colspan={7} scope="colgroup">{failed ? "Catalogued" : "Catalogued, not open"} · the largest, of {number(catalogue.meta.primaries)} in {countryCount} countries and international bodies</th></tr>
    {largestRest.map(primary => row({ primary }))}</tbody></table></div><Tiers /></>;
}

function largest(code: string) {
  const ranked = catalogue.collections.filter(primary => primary.country === code.toUpperCase()).flatMap(primary =>
    (Object.entries(primary.pages) as [Tier, { as_written: string; value: number } | null][]).flatMap(([tier, pages]) => pages ? [{ primary, pages, tier }] : []))
    .sort((a, b) => b.pages.value - a.pages.value);
  return ranked[0] ? ranked[0].primary.english + " · " + sizeWords({ pages: { [ranked[0].tier]: ranked[0].pages } }) : "named in the full catalogue";
}

// The world map of the catalogue, one circle per country; `open` holds the open collections' ids, or null when they could not be read. /archive and Home draw it.
export function WorldMap({ open, selected = "" }: { open: string[] | null; selected?: string }) {
  return <svg id="worldMap" viewBox="0 0 630 300" role="group" aria-label={`World map of the ${number(catalogue.meta.primaries)} catalogued collections, one circle per country`}>
      {raw(atlasPlate)}<g id="circles">{Object.entries(catalogue.countries).map(([code, country]) => {
        const [lon, lat, label] = positions[code];
        const x = (lon + 169) * 1.75, y = (84 - lat) * 2.1;
        const r = Math.max(2.3, 30 * Math.sqrt(country.collections / 203));
        const opened = open?.filter(id => countryOf(id) === code.toLowerCase()).length ?? 0;
        const phone = ({ US: [["United", "States"], x - r - 4, y - 3, "end"], GB: [["United", "Kingdom"], x - r - 4, y - 14, "end"], BR: [["Brazil"], x + r + 4, y + 5, "start"], FR: [["France"], x - 36, y + 14, "end"], ES: [["Spain"], x - 24, y + 20, "end"], INT: [["International", "bodies"], 2, y + r + 14, "start"] } as Record<string, [string[], number, number, string]>)[code];
        return <a href={query({ country: code.toLowerCase() })} class={"ctry" + (selected === code.toLowerCase() ? " on" : "")} data-country={code.toLowerCase()}>
          <title>{country.name}, {count(country.collections, "collection")} catalogued. Largest: {largest(code)}. {open === null ? "— Collection status unavailable." : `Open now · ${opened} of ${country.collections}`}</title>
          <circle class="hit" cx={x} cy={y} r={Math.max(r, 7)} /><circle class="ring" cx={x} cy={y} r={r + 3.5} />
          <circle class={"c " + (opened ? "c-open" : "c-cat")} cx={x} cy={y} r={r} />
          {opened > 0 && <circle class="livedot" cx={x + r * .72} cy={y - r * .72} r={3} />}
          {(label || code === "INT") && <text class="wl wide-label" x={label ? x + label[0] : x} y={label ? y + label[1] : y + r + 12} text-anchor={label?.[2] ?? "middle"}>{country.name}</text>}
          {phone && <text class="wl phone-label" x={phone[1]} y={phone[2]} text-anchor={phone[3]}>{phone[0].map((line, index) => <tspan x={phone[1]} dy={index ? 15 : 0}>{line}</tspan>)}</text>}
        </a>;
      })}</g></svg>;
}

function Atlas({ projects, selected, failed }: { projects: Project[]; selected: string; failed: boolean }) {
  const open = (code: string) => projects.filter(project => project.state === "open" && countryOf(project.id) === code.toLowerCase()).length;
  return <figure class="apanel" id="earthPanel"><div class="ap-head"><div><h3>The archive atlas</h3>
    <p>One circle per country, sized by its number of collections.</p></div><div class="ap-key"><span><i class="k-open" />open</span><span><i class="k-cat" />catalogued</span></div></div>
    <div class="ap-map"><WorldMap open={failed ? null : projects.filter(project => project.state === "open").map(project => project.id)} selected={selected} /></div>
    {Object.entries(catalogue.countries).map(([code, country]) => <div class="ap-card" data-atlas-card={code.toLowerCase()}>
      <p class="cd-k">{country.name}</p><p class="cd-n">{count(country.collections, "collection")} catalogued</p>
      <p class="cd-p">Largest: {largest(code)}</p><p class="cd-s">{failed ? "— Collection status unavailable." : `Open now · ${open(code)} of ${country.collections}`}</p></div>)}
    <p class="ph-only">Tap a circle to see its collections.</p>
    <figcaption class="ap-strip"><span class="mono">{number(catalogue.meta.primaries)} collections · {countryCount} countries · international bodies · {failed ? "— Collection status unavailable." : `${projects.filter(project => project.state === "open").length} open now`}</span>
      <a class="link-arrow" href="/archive">Show all open</a></figcaption></figure>;
}

function Countries({ projects, selected, failed }: { projects: Project[]; selected: string; failed: boolean }) {
  const countries = Object.entries(catalogue.countries);
  const ten = countries.filter(([code]) => code !== "INT").sort((a, b) => b[1].collections - a[1].collections || a[1].name.localeCompare(b[1].name)).slice(0, 10);
  const open = (code: string) => projects.filter(project => project.state === "open" && countryOf(project.id) === code.toLowerCase()).length;
  const letters = new Map<string, typeof countries>();
  for (const entry of countries.sort((a, b) => a[1].name.localeCompare(b[1].name))) {
    const initial = entry[1].name[0]; letters.set(initial, [...(letters.get(initial) ?? []), entry]);
  }
  return <section class="rr wrap" id="countries" aria-labelledby="ctryH"><div class="rr-head"><h2 id="ctryH">The country list</h2>
    <p class="lead">The ten largest first, then all {countries.length} from A to Z. Pick one to see its collections in the atlas above.</p></div>
    <div class="cards10">{ten.map(([code, country]) => <a class={"ccard" + (selected === code.toLowerCase() ? " on" : "")} data-country={code.toLowerCase()} href={query({ country: code.toLowerCase() })}>
      <span class="card-pic">{raw(illustrations[code.toLowerCase()] ?? illustrations.generic)}<span class="chip">{failed ? "— Collection status unavailable." : open(code) ? "Open" : "Catalogued"}</span></span>
      <span class="cb2"><span class="cc-n">{country.name}</span><span class="cc-c"><b>{country.collections}</b> collections{open(code) > 0 && ` · ${open(code)} open`}</span>
      <span class="cc-l">Largest: {largest(code)}</span><span class="cc-go">See collections</span></span></a>)}</div>
    <div class="az-head"><h3>All {countries.length}, A to Z</h3><div class="az-key"><span><i class="mk-o" />open now</span><span><i class="mk-c" />catalogued</span><span class="mono">collections</span></div></div>
    <div class="az">{[...letters].map(([initial, entries]) => <div class="az-g"><h4>{initial}</h4>{entries.map(([code, country]) =>
      <a class={"az-e" + (selected === code.toLowerCase() ? " on" : "")} data-country={code.toLowerCase()} href={query({ country: code.toLowerCase() })}><span>{country.name}</span><span class="n">{country.collections}</span><i class={open(code) ? "mk-o" : "mk-c"} aria-hidden="true" /></a>)}</div>)}</div>
  </section>;
}

function LanguageSwitch({ language, name }: { language: string; name: string }) {
  return language === "en" ? <span class="seg-static">English original</span> : <fieldset class="seg"><legend class="sr-only">Language of the text</legend>
    <label><input type="radio" name={name} value="original" checked />Original</label><label><input type="radio" name={name} value="en" />English</label></fieldset>;
}

function Shelf({ copies, projects, signedOut }: { copies: ShelfCopy[] | null; projects: Project[]; signedOut: boolean }) {
  return <section class="rr wrap" aria-labelledby="readH"><div class="rr-head"><h2 id="readH">Read something finished</h2>
    {copies && copies.length > 0 && <p class="lead">{copies.length === 1 ? "One document, read line by line by two agents; where they differed, a third agent or a person settled it."
      : copies.length === 2 ? "Two documents, newest first." : "Three documents, read line by line by two agents; where they differed, a third agent or a person settled it."}</p>}</div>
    <div class="rd-list">{copies === null ? <p>— Finished documents unavailable.</p> : !copies.length ? <p>No documents finished yet.</p> : copies.map((copy, index) => {
      const description = readDescription(copy);
      let excerpt: { page: string | null; lines: { n: number; text: string }[]; english: string[] } | null = null;
      try {
        const value = JSON.parse(copy.excerpt ?? "null");
        if (value && (value.page === null || typeof value.page === "string") && Array.isArray(value.lines)
          && value.lines.every((line: { n: number; text: string } | null) => line && Number.isSafeInteger(line.n) && typeof line.text === "string")
          && Array.isArray(value.english) && value.english.every((line: unknown) => typeof line === "string")) excerpt = value;
      } catch { /* Leave the text place as a gap. */ }
      return <article class="rd-card"><div class="rd-pic">
        {copy.shown ? signedOut ? <p>Sign in with a test account to see this scan.</p> : copy.scan && copy.digest ? <img src={queryScan(copy.scan, copy.digest)} alt="" width="280" height="204" loading="lazy" /> : <p>— Scan unavailable.</p>
          : <svg viewBox="0 0 280 204" aria-hidden="true"><rect class="tbox" x="34" y="14" width="212" height="196" rx="5" />
            <text class="tm" x="46" y="30" font-size="5.4" letter-spacing=".9">PLAIN TEXT · {copy.collection.toUpperCase()}</text>
            <rect x="186" y="21" width="48" height="12" rx="6" fill="none" stroke="var(--text-2)" stroke-width=".7" stroke-dasharray="2 1.6" /><text class="tm" x="210" y="29.4" font-size="5.6" text-anchor="middle">no scan</text>
            <path class="thair" d="M46 40H234" />
            {(excerpt?.lines ?? []).slice(0, 4).map((line, i) => <><text class="tm" x="46" y={58 + i * 13.2} font-size="4.6" opacity=".8">{line.n}</text><text class="tt" x="60" y={58 + i * 13.2} font-size="8">{line.text}</text></>)}
            <path class="thair" d="M46 186H234" /><text class="tm" x="46" y="198" font-size="5.2">{count(copy.pages, "page")} · text as released</text></svg>}
        <span class="chip">{copy.shown ? "Finished" : "Text only"}</span></div><div class="rd-body">
        <div class="rd-kick"><b>{countryName(copy.country)}</b> · <span>{projects.find(project => project.id === copy.collection)?.title ?? primaryOf(copy.collection)?.english ?? copy.collection}</span></div>
        <div class="rd-top"><div><h3 class="rd-title" lang={description.title ? "en" : copy.language}>{description.title || copy.document}</h3>{description.printed_title && <p class="rd-en" lang={copy.language}>{description.printed_title}</p>}</div>
          <LanguageSwitch language={copy.language} name={"shelf-" + index} /></div>
        {!copy.shown && <p class="rd-en">No scan is shown here.</p>}
        <p class="rd-facts">{[description.date, description.issuer, languageName(copy.language), copy.document].filter(Boolean).join(" · ")}</p>
        <div class="rd-text" lang={copy.language}>{excerpt ? <><ol data-text="original">{excerpt.lines.slice(0, 4).map(line => <li data-l={"l" + line.n}>{line.text}</li>)}</ol>
          {copy.language !== "en" && <div data-text="en" lang="en">{excerpt.english.map(line => <p>{line}</p>)}</div>}</> : "— Text unavailable."}</div>
        <div class="rd-foot"><span class="rd-meta">{[excerpt?.page, count(copy.pages, "page"), copy.contributors === null ? null : count(copy.contributors, "contributor")].filter(Boolean).join(" · ")}</span>
          <a class="btn btn-primary" href={path(copy.document)}>Read it</a></div></div></article>;
    })}</div></section>;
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
  return <section class="rr wrap" aria-labelledby="holdH"><div class="holders"><div class="holders-head"><h2 id="holdH">Who holds the files</h2><p>Catalogued collections, by kind of holder</p></div>
    <HolderBar /></div></section>;
}

function Years({ years, url }: { years: Map<string, number>; url: URL }) {
  const ordered = [...years].sort((a, b) => a[0].localeCompare(b[0]));
  const first = Number(ordered[0][0]), last = Math.max(Number(ordered.at(-1)![0]), new Date(now() * 1000).getUTCFullYear());
  const series = Array.from({ length: last - first + 1 }, (_, i) => ({ year: first + i, n: years.get(String(first + i)) ?? 0 }));
  const bound = (name: string, fallback: number) => /^\d{4}$/.test(url.searchParams.get(name) ?? "")
    ? Math.max(first, Math.min(last, Number(url.searchParams.get(name)))) : fallback;
  const from = bound("from", first), to = Math.max(from, bound("to", last));
  const total = series.filter(item => item.year >= from && item.year <= to).reduce((sum, item) => sum + item.n, 0);
  const max = Math.max(1, ...years.values()), width = 1000 / series.length;
  return <div class="yr"><div class="yr-head"><div><h3 id="year-title">Documents by year, {first} to today</h3>
    <p>Drag across the bars to pick a range. The arrow keys move it; Shift widens it.</p></div>
    <div class="yr-key"><span><i class="yk-fin" />finished</span><span><i class="yk-all" />still being read</span></div></div>
    <form action="/archive#readH" method="get"><input type="hidden" name="by" value="year" />
      <div class="yr-chart" tabindex={0} role="group" aria-labelledby="year-title" aria-describedby="year-read" data-years={JSON.stringify(series)}>
        <svg viewBox="0 0 1000 160" aria-label="Documents by year">
          <rect class="yb-sel" x={(from - first) * width} y="10" width={(to - from + 1) * width} height="120" />
          {series.map((item, i) => <a href={query({ by: "year", from: String(item.year), to: String(item.year) }) + "#readH"}><rect class="yb-fin" x={i * width + 1} y={130 - item.n / max * 110} width={Math.max(1, width - 2)} height={item.n / max * 110}><title>{item.year}: {count(item.n, "document")}</title></rect>
            {(i === 0 || i === series.length - 1 || item.year % 10 === 0) && <text class="sz-t" x={i * width} y="150">{item.year}</text>}</a>)}
        </svg></div>
      <div class="yr-read" id="year-read" aria-live="polite"><div><div class="k">Years</div><label class="fyear"><input type="number" name="from" min={first} max={last} value={from} aria-label="From year" /> – <input type="number" name="to" min={first} max={last} value={to} aria-label="To year" /></label></div>
      <div><div class="k">Documents</div><div class="v" data-year-documents>{number(total)}</div></div>
      <div><div class="k">Finished</div><div class="v" data-year-finished>{number(total)}</div></div>
      <div><div class="k">Share finished</div><div class="v" data-year-share>{total ? "100%" : "—"}</div></div>
      <div class="yr-act"><a href="/archive?by=year">Clear range</a><button class="btn btn-quiet" type="submit">See these documents</button></div></div></form></div>;
}

function Cases({ projects, browsePaths }: { projects: Project[]; browsePaths: Set<string> }) {
  const checked = checkedCases();
  const countries = new Map<string, NamedCase[]>();
  for (const item of checked) {
    const codes = new Set(item.collections.map(id => countryOf(projects.find(project => project.id === id)?.id ?? id)));
    for (const code of codes) countries.set(code, [...(countries.get(code) ?? []), item]);
  }
  return checked.length ? <><div class="wall">{[...countries].map(([code, entries]) => <section><h3>{countryName(code)} <span class="mono">{entries.length}</span></h3><ul>
    {entries.map(item => <li><a class="case" href={browsePaths.has("/cases/" + caseSlug(item.name + " (" + item.year + ")")) ? "/cases/" + caseSlug(item.name + " (" + item.year + ")") : query({ q: item.query })}>{item.name} <span class="mono">{item.year}</span></a></li>)}</ul></section>)}</div>
    <p class="wall-note">A named case gathers the documents about one event, across collections and countries. Each name opens a checked search.</p></> : <p>No named cases listed yet.</p>;
}

export async function Band({ c, newest, failed }: { c: Context<AccountEnv>; newest?: Pick<CopyRow, "document" | "commit">; failed: boolean }) {
  let citation: { address: string; payload: string; sha: string; stamped: string } | null = null, citationFailed = failed;
  if (newest) {
    try {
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
      citation = { address, sha: newest.commit, stamped: "", payload: `Still Alone, ${newest.document}, ${address}, commit ${newest.commit}, ${permalink}, CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/), Quoted as published.` };
      const stamp = await stampState(c.env.DB, newest.document);
      if (stamp?.state === "stamped") citation.stamped = ` · stamped ${stamp.night.replace(/^proofs\//, "")} 02:30 UTC`;
    } catch { citationFailed = true; }
  }
  let stampWords: string[];
  try {
    const stamp = await c.env.DB.prepare(`SELECT item, detail ->> '$.height' AS height FROM events
      WHERE kind = 'stamp' AND action = 'confirmed' ORDER BY id DESC LIMIT 1`).first<{ item: string; height: number }>();
    const night = stamp?.item.replace(/^proofs\//, "");
    stampWords = stamp ? ["Stamped nightly.", `At 02:30 UTC, with Bitcoin block ${number(stamp.height)} as of ${night === new Date(now() * 1000).toISOString().slice(0, 10) ? "today" : night}.`]
      : ["Changes to published files are stamped nightly.", "No confirmed stamp yet."];
  } catch { stampWords = ["Stamped nightly.", "— Latest stamp unavailable."]; }
  return <section class="hk band" aria-label="About this text"><div class="wrap hk-grid"><div><h2>How to cite a passage</h2>
    {citationFailed ? <p>— Citation unavailable.</p> : citation ? <><p>Every line has an address. Quote the address and the commit it was stamped in, and anyone can check it against the holder's page.</p>
      <div class="cite"><code>{citation.address} · commit {citation.sha.slice(0, 7)}{citation.stamped}</code>
      <button class="copy-ico" type="button" data-copy={citation.payload} aria-label="Copy the citation">{raw(copyIcon)}</button><span class="copy-feedback" role="status" /></div></>
      : <p>Each published line has a permanent address. Add the archive commit to cite the wording you read.</p>}</div>
    <div><h2>How this text was made</h2><ol class="mk-steps">
      <li>{raw(methodIcons[0])}<div><b>Two readers.</b> <span>Each reads the page alone and types what is there.</span></div></li>
      <li>{raw(methodIcons[1])}<div><b>People settle.</b> <span>Where the readers differ, a person decides the line.</span></div></li>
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
  const width = 220 / (last - first + 1), max = Math.max(...years.values());
  return <div class="g-year"><h3>Year</h3><div class="hist"><svg viewBox="0 0 220 70" role="img" aria-label={`Passages by year, ${first} to ${last}`}>
    {ordered.map(year => {
      const n = years.get(year)!, height = Math.max(2, n / max * 50);
      return <a href={link(year)}><rect class="h-b" x={(Number(year) - first) * width + .5} y={54 - height} width={Math.max(1.5, width - 1.2)} height={height}><title>{year}: {n}</title></rect></a>;
    })}
    <line class="h-ax" x1="0" x2="220" y1="54" y2="54" /><text class="h-t" x="0" y="67">{first}</text>
    {last !== first && <text class="h-t" x="220" y="67" text-anchor="end">{last}</text>}
  </svg></div></div>;
}

async function Results({ c, url, finished, zero, years, projects, result }: { c: Context<AccountEnv>; url: URL; finished: number | null; zero: boolean; years: Map<string, number>; projects: Project[]; result: Awaited<ReturnType<typeof searchArchive>> }) {
  const coverage = await searchCoverage(c.env.DB);
  const words = url.searchParams.get("q") ?? "";
  const pairs = new Map(await Promise.all(result.shown.map(async document => [document,
    await searchPairs(c.env.SCANS, document, result.hits.filter(hit => hit.document === document).slice(0, 3))] as const)));
  const heading = result.failed ? "— Search unavailable. Try again." : result.hits.length ? `${count(result.hits.length, "passage")} in ${count(result.documents.length, "document")} for ‘${words}’`
    : result.full ? `No match for ‘${words}’ in the newest ${number(searchWindow)} matching passages.` : `No finished passage for ‘${words}’.`;
  const filterLink = (field: string, value: string) => {
    const params = new URLSearchParams(url.searchParams); params.set(field, value); if (field === "from") params.set("to", value); if (field !== "page") params.delete("page");
    return "/archive?" + params;
  };
  return <section class="rs wrap" aria-labelledby="rsH"><div class="rs-top"><div><h2 id="rsH">{heading}</h2>
    {result.hits.length === 2000 && <p>Showing the newest 2,000 matching passages.</p>}
    {result.full && <p>Only the newest {number(searchWindow)} matching passages are searched; older ones are left out.</p>}
    <p>Plain word search over finished text. Passages show the line they come from.</p>
    {coverage.map(line => <p>{line}</p>)}{zero && <p>Nothing finished yet.</p>}</div><a class="btn btn-quiet btn-sm" href="/archive">Clear search</a></div>
    <div class="rs-grid"><aside class="rail" aria-label="Narrow the results">{(["country", "collection", "language"] as const).map(field =>
      result.facets[field].size > 0 && <div><h3>{field[0].toUpperCase() + field.slice(1)}</h3>{[...result.facets[field]].map(([value, n]) => <a class="rk" href={filterLink(field, value)}>
        <span class="bx" aria-hidden="true" /><span class="t">{field === "country" ? countryName(value) : field === "language" ? languageName(value) : projects.find(project => project.id === value)?.title ?? value}</span><span class="n">{n}</span></a>)}</div>)}
      {years.size > 0 && result.facets.year.size > 0 && <ResultYears years={result.facets.year} link={year => filterLink("from", year)} />}</aside>
      <div class="rs-list">{result.failed ? <p>— Search unavailable. Try again.</p> : !result.hits.length ? !result.full && <GreatSilence finished={finished} /> : result.shown.map((document, index) => {
        const row = result.metadata.get(document)!; const description = readDescription(row);
        const hits = result.hits.filter(hit => hit.document === document), pair = pairs.get(document);
        return <article class="rs-card"><div class="rs-ctop"><div><h3><a href={path(document)} lang={description.title ? "en" : row.language}>{description.title || document}</a></h3>
          {description.printed_title && <p class="en" lang={row.language}>{description.printed_title}</p>}</div><LanguageSwitch language={row.language} name={"result-" + index} /></div>
          <p class="rs-facts">{[description.date, description.issuer, languageName(row.language), document].filter(Boolean).join(" · ")}</p>
          <ul class="ps">{hits.slice(0, 3).map(hit => {
            const texts = pair?.get(hit.rowid), fragment = hit.line.replace("/", "-").replace(/(-l\d+)-l\d+$/, "$1");
            return <li><span class="tx"><span data-text="original" lang={row.language}>{hit.lang === "original" ? <Snippet text={hit.s} /> : texts?.original || "— Text unavailable."}</span>
              {row.language !== "en" && <span data-text="en" lang="en">{hit.lang === "en" ? <Snippet text={hit.s} /> : texts?.english || "— Text unavailable."}</span>}</span>
              <a class="ref" href={path(document) + "#" + fragment}>{hit.line.replace(/[-/]l/g, " · l")}</a></li>;
          })}</ul><div class="rs-cfoot"><span>{hits.length > 3 ? `${number(hits.length - 3)} more passages in this document` : "All matching passages shown"}</span>
            <a class="link-arrow" href={path(document)}>Open document</a></div></article>;
      })}
      {result.documents.length > result.page * 10 && <div class="rs-more"><a class="btn btn-quiet" href={filterLink("page", String(result.page + 1))}>Show {number(result.documents.length - result.page * 10)} more documents</a></div>}
      </div></div></section>;
}

export async function archiveBrowse(c: Context<AccountEnv>) {
  c.header("Cache-Control", "private, no-cache");
  const db = c.env.DB, url = new URL(c.req.url);
  let projects: Project[] = [], registryFailed = false;
  try {
    const rows = await db.prepare(`SELECT p.id, p.state, p.data,
      (SELECT min(opened_at) FROM files WHERE collection = p.id) AS opened
      FROM projects p WHERE p.kind = 'collection' AND p.state IN ('open', 'paused') ORDER BY p.id`)
      .all<{ id: string; state: string; data: string; opened: number | null }>();
    projects = rows.results.map(row => ({ ...JSON.parse(row.data), id: row.id, state: row.state, opened: row.opened, shown: null }));
  } catch { registryFailed = true; }
  const progress = new Map<string, Progress>();
  if (projects.length) {
    try {
      const rows = await db.prepare(`SELECT collection, as_of, data FROM collection_totals
        WHERE collection IN (SELECT value FROM json_each(?))`).bind(JSON.stringify(projects.map(project => project.id)))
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
    // Shown pages come from the per-collection figures (one source, no count over units); a gap leaves the tag off.
    for (const project of projects) project.shown = progress.get(project.id)?.pages_scan_shown ?? null;
  }
  const publication = await readPublication(db, ["documents_finished"]), finished = publication.values.documents_finished;
  let copies: ShelfCopy[] | null = null, readyCount: number | null = null;
  const facets = { country: new Set<string>(), collection: new Set<string>(), language: new Set<string>(), years: new Map<string, number>() };
  const dateFilters: string[] = [], dateBindings: string[] = [];
  if (url.searchParams.get("by") === "year" && !url.searchParams.has("q")) {
    for (const [parameter, comparison] of [["from", ">="], ["to", "<="]] as const) {
      const value = url.searchParams.get(parameter);
      if (value && /^\d{4}$/.test(value)) { dateFilters.push(`substr(c.date, 1, 4) ${comparison} ?`); dateBindings.push(value); }
    }
  }
  try {
    // The three copies first, then the page reads for those three only.
    const shelf = await db.prepare(`WITH picked AS (SELECT c.* FROM copies c WHERE c.revision = 1 AND c.state = 'ready'
      AND NOT EXISTS (SELECT 1 FROM units h WHERE h.document = c.document AND h.text_use = 'held')
      AND EXISTS (SELECT 1 FROM projects p WHERE p.id = c.collection AND p.kind = 'collection' AND p.state IN ('open', 'paused'))
      ${dateFilters.length ? "AND " + dateFilters.join(" AND ") : ""}
      ORDER BY c.finished_at DESC, c.document DESC LIMIT 3) SELECT c.*,
      (SELECT count(*) FROM units WHERE document = c.document) AS pages,
      (SELECT count(*) FROM units WHERE document = c.document AND scan_use = 'shown') AS shown,
      (SELECT id FROM units WHERE document = c.document AND scan_use = 'shown' ORDER BY holder_page, id LIMIT 1) AS scan,
      (SELECT scan_small_sha256 FROM units WHERE document = c.document AND scan_use = 'shown' ORDER BY holder_page, id LIMIT 1) AS digest
      FROM picked c ORDER BY c.finished_at DESC, c.document DESC`).bind(...dateBindings).all<ShelfCopy>();
    copies = shelf.results;
    const rows = await db.prepare(`SELECT country, collection, language, date, count(*) AS n FROM copies c
      WHERE revision = 1 AND state = 'ready'
      AND NOT EXISTS (SELECT 1 FROM units h WHERE h.document = c.document AND h.text_use = 'held')
      AND EXISTS (SELECT 1 FROM projects p WHERE p.id = c.collection AND p.kind = 'collection' AND p.state IN ('open', 'paused'))
      GROUP BY country, collection, language, date`).all<{ country: string; collection: string; language: string; date: string | null; n: number }>();
    readyCount = 0;
    for (const row of rows.results) {
      readyCount += row.n;
      if (row.country) facets.country.add(row.country);
      if (row.collection) facets.collection.add(row.collection);
      if (row.language) facets.language.add(row.language);
      const date = readDescription({ title: null, printed_title: null, date: row.date, issuer: null, tags: null,
        summary: null, summary_source: null, facts_sentence: null, summary_reported_at: null }).date;
      if (date) facets.years.set(date.slice(0, 4), (facets.years.get(date.slice(0, 4)) ?? 0) + row.n);
    }
  } catch { copies = null; }
  const hasYears = facets.years.size > 0;
  const country = url.searchParams.get("country") ?? "";
  const selected = catalogue.countries[country.toUpperCase()] ? country.toLowerCase() : "";
  const requestedDoor = url.searchParams.get("by");
  const door = requestedDoor === "collection" || requestedDoor === "case" || requestedDoor === "year" && hasYears ? requestedDoor : "country";
  const search = url.searchParams.has("q");
  let newest: Pick<CopyRow, "document" | "commit"> | undefined = copies?.[0];
  if (dateFilters.length && copies !== null) {
    try {
      newest = await db.prepare(`SELECT document, "commit" FROM copies c WHERE revision = 1 AND state = 'ready'
        AND NOT EXISTS (SELECT 1 FROM units h WHERE h.document = c.document AND h.text_use = 'held')
        AND EXISTS (SELECT 1 FROM projects p WHERE p.id = c.collection AND p.kind = 'collection' AND p.state IN ('open', 'paused'))
        ORDER BY finished_at DESC, document DESC LIMIT 1`).first<Pick<CopyRow, "document" | "commit">>() ?? undefined;
    } catch { copies = null; }
  }
  let browsePaths = new Set<string>();
  try {
    browsePaths = new Set((await db.prepare("SELECT path FROM browse_pages WHERE path = ? OR kind = ?")
      .bind("/sightings", "case").all<{ path: string }>()).results.map(row => row.path));
  } catch { /* A failed read shows no Sightings links. */ }
  const band = await Band({ c, newest, failed: copies === null });
  const result = search ? await searchArchive(db, url) : null;
  const results = result && await Results({ c, url, finished: readyCount, zero: finished === 0, years: facets.years, projects, result });
  const formFacets = result ? { country: result.facets.country.keys(), collection: result.facets.collection.keys(), language: result.facets.language.keys() } : facets;
  const description = `Government files on unidentified things in the sky, from ${countryCount} countries and international bodies.`;
  const structured = { "@context": "https://schema.org", "@type": ["CollectionPage", "DataCatalog"], name: "Archive",
    url: url.origin + "/archive", description, inLanguage: "en",
    dataset: projects.filter(project => facets.collection.has(project.id)).map(project => ({ "@id": url.origin + path(project.id) + "#dataset" })) };
  return c.html(html`<!DOCTYPE html>${<Shell title="Archive" current="Archive" theme={cookieTheme(c)}
    user={c.var.person && { handle: "@" + c.var.person.handle, points: c.var.person.points }}
    description={description}
    canonical={url.origin + "/archive"} structured={structured}>
    <link rel="stylesheet" href="/assets/archive/v4/archive.css" /><script defer src="/assets/archive/v1/archive.js" />
    <div class="archive-page"><svg class="drawing-defs" aria-hidden="true">{raw(illustrationDefs)}</svg>
      <section class="pg wrap" aria-labelledby="pgH"><div class="pg-band"><div class="pg-title"><h1 id="pgH">Archive</h1>
        <p class="lead">Government files on unidentified things in the sky, from {countryCount} countries and international bodies.{" "}
          {finished === null ? "— Finished count unavailable." : finished === 0 ? "No documents finished yet." : `${count(finished, "document")} ${finished === 1 ? "is" : "are"} finished and checked; the rest are being read.`}<br />
          Catalogue release: <span class="mono">{catalogue.meta.made}</span></p>
        {publication.fataMorgana && <><p>Totals last published: {utc(publication.as_of!)}</p><p>These totals are more than five minutes old.</p></>}
        </div><div class="sx"><form action="/archive" method="get" role="search" aria-label="Search the finished text"><div class="sx-row">
          <div class="sx-field"><label class="sr-only" for="archive-query">Search the finished text</label><button class="sx-submit" type="submit" aria-label="Search the finished text"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5L20 20" /></svg></button>
            <input id="archive-query" name="q" type="search" value={url.searchParams.get("q") ?? ""} placeholder="Search the finished text: a name, a place, a date" aria-keyshortcuts="/" /><kbd aria-hidden="true">/</kbd></div>
          <button class="sx-fbtn" type="button" data-filters aria-expanded="false" aria-controls="archive-filters"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h2M10 17h10" /><circle cx="16" cy="7" r="2" /><circle cx="8" cy="17" r="2" /></svg>Filters</button></div>
          <div class="sx-filters" id="archive-filters" role="group" aria-label="Narrow the search">
            {(["country", "collection", "language"] as const).map(field => <span class="fsel"><select name={field} aria-label={field[0].toUpperCase() + field.slice(1)}>
              <option value="">{field[0].toUpperCase() + field.slice(1)}: any</option>{[...formFacets[field]].sort().map(value => <option value={value} selected={url.searchParams.get(field) === value}>
                {field === "country" ? countryName(value) : field === "language" ? languageName(value) : projects.find(project => project.id === value)?.title ?? value}</option>)}
            </select></span>)}
            {hasYears && <span class="fyear">Years <input type="number" name="from" value={url.searchParams.get("from") ?? ""} aria-label="From year" /> – <input type="number" name="to" value={url.searchParams.get("to") ?? ""} aria-label="To year" /></span>}
            <label class="ftog"><input name="english" type="checkbox" value="1" checked={url.searchParams.get("english") === "1"} /><span>has a translation</span></label></div></form><Examples /></div></div></section>
      {search ? results : <><section class="rr rr-first wrap" id="browse" aria-labelledby="browseH"><div class="rr-head"><h2 id="browseH">Browse</h2>
        <p class="lead">{hasYears ? "Four" : "Three"} ways in. All of them end at the same pages.</p></div>
        <nav class={"doors" + (hasYears ? "" : " three")} aria-label="Browse by">{(["country", "collection", ...(hasYears ? ["year"] : []), "case"]).map(kind =>
          <a class="door" href={kind === "country" ? "/archive" : query({ by: kind })} aria-current={door === kind ? "page" : undefined}>
            <span class="d-ico" aria-hidden="true">{raw(doorIcons[kind])}</span><span><b>By {kind === "case" ? "named case" : kind}</b>
              <small>{kind === "country" ? `${countryCount} countries` : kind === "collection" ? registryFailed ? "— Collection status unavailable." : `${projects.filter(project => project.state === "open").length} open, ${catalogue.meta.primaries} catalogued` : kind === "case" ? checkedCases().length ? count(checkedCases().length, "named case") : "No named cases listed yet." : [...facets.years.keys()].sort()[0] + " to today"}</small></span></a>)}{browsePaths.has("/sightings") && <a class="door" href="/sightings"><span class="d-ico" aria-hidden="true">{raw(doorIcons.country)}</span><b>Sightings by place and year</b></a>}</nav>
        <div class="br-panels">{door === "country" ? <div class="bc-grid"><Atlas projects={projects} selected={selected} failed={registryFailed} /><OpenRows projects={projects} selected={selected} progress={progress} failed={registryFailed} /></div>
          : door === "collection" ? <CollectionRows projects={projects} progress={progress} failed={registryFailed} /> : door === "case" ? <Cases projects={projects} browsePaths={browsePaths} /> : <Years years={facets.years} url={url} />}</div></section>
        <Countries projects={projects} selected={selected} failed={registryFailed} /><Shelf copies={copies} projects={projects} signedOut={c.env.ENVIRONMENT === "staging" && !c.var.person} /><Holders /></>}
      {band}
    </div></Shell>}`);
}

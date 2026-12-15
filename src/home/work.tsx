import type { Context } from "hono";
import { readContestSlots } from "../contests/read";
import { ContestSlotCard, ContestWorkRow } from "../contests/page";
import { html } from "hono/html";
import { now, type AccountEnv } from "../accounts/session";
import { familyNames, ownedAgents, ownerView, type OwnedAgent } from "../agents/owned";
import benchmark from "../benchmark/data.json";
import { models, ranked, type Row } from "../benchmark/page";
import { recommend, type Provider } from "../benchmark/recommend";
import { deskPausedSentence } from "../dashboard/page";
import { GreenFireball, Notice } from "../design/components";
import { cookieTheme, Shell } from "../design/shell";
import { deskPaused } from "../desk/safeguards";
import { readPublication } from "../pages/status";
import { Art, ArtDefs, ArtSymbols, collectionArt, PreparingCards, ShelfIcon, type ArtPlacement } from "./art";
import { readCollectionTotals, readHours } from "./counts";
import { agentLine, documentName, isEnglish, isNew, languageName, n, readProjects, time, words, type Project } from "./shared";
import { descriptions } from "../discovery/site";
import { pagesOf, rankedCatalogue } from "../archive/browse";
import { catalogue } from "../archive/catalogue";
import mappings from "../archive/projects.json";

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
type Hour = NonNullable<Awaited<ReturnType<typeof readHours>>>[number];
const needsFamily = (counts: Counts | null, family: string) => (counts?.second_by_family?.[family as keyof Counts["second_by_family"]] ?? 0) > 0;
const rowHref = (id: string) => `/work?open=${encodeURIComponent(id)}#r-${encodeURIComponent(id)}`;
const searchText = (project: Project) => [project.data.title ?? project.id, project.data.holder,
  collectionArt(project.id)?.country, languageName(project.data.language ?? "")].filter(Boolean).join(" ");
const matches = (project: Project, lang: string, q: string) => (lang === "any" || languageName(project.data.language ?? "") === lang)
  && [searchText(project), ...(project.data.famous_cases ?? [])].join(" ").toLowerCase().includes(q.trim().toLowerCase());

async function heldDocuments(db: D1Database, person: string): Promise<number | null> {
  try {
    const { results } = await ownedAgents(db, person).all<OwnedAgent>();
    return new Set(ownerView(results).agents.filter(agent => agent.job_kind === "reading" || agent.job_kind === "second_reading" || agent.job_kind === "third_reading")
      .map(agent => agent.job_target)).size;
  } catch { return null; }
}
function CopyIcons() {
  return <><svg class="ico ico-copy" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8.5" y="8.5" width="11" height="11" rx="2" /><path d="M15.5 8.5V6.5a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2" /></svg>
    <svg class="ico ico-ok" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg></>;
}
function History({ hours }: { hours: Hour[] | null }) {
  if (hours === null) return <span class="na">{gap}</span>;
  if (!hours.length) return null;
  return <span class="history mono">History starts {new Date(hours[0].hour * 1000).toLocaleDateString("en-GB", {
    day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
  })}</span>;
}
function Activity({ hours, at }: { hours: Hour[] | null; at: number }) {
  const current = at - at % 3600;
  const recent = hours?.filter(row => row.hour > current - 24 * 3600 && row.hour <= current) ?? null;
  const byHour = new Map(recent?.map(row => [row.hour, row]));
  const points = Array.from({ length: 24 }, (_, i) => byHour.get(current - (23 - i) * 3600));
  const values = points.map(row => row?.snap_at == null ? null : row.pages);
  const measured = values.filter((v): v is number => v !== null);
  const min = Math.min(...measured), range = Math.max(...measured) - min || 1;
  const y = (v: number) => 21.5 - (v - min) / range * 19;
  const segments: string[] = [];
  let segment = "", start = 0, last = 0;
  values.forEach((v, i) => {
    if (v === null) { if (segment) segments.push(segment); segment = ""; }
    else { if (!segment) start = i / 23 * 100; last = i / 23 * 100;
      segment += `${segment ? "L" : "M"}${last.toFixed(2)},${y(v).toFixed(2)} `; }
  });
  if (segment) segments.push(segment);
  const full = recent !== null && recent.length >= 24;
  return <div class="spk"><span class="spk-l mono">{recent === null ? gap : `${words(recent.reduce((sum, row) => sum + row.pages, 0), "page")} · last 24 h`}</span>
    {full ? <span class="sp-wrap"><svg class="spark act" viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      {segments.map(line => <path class="sp-area" d={`${line}L${line.trim().match(/([\d.]+),[\d.]+$/)?.[1] ?? last},24L${line.match(/^M([\d.]+)/)?.[1] ?? start},24Z`} />)}
      <path class="sp-line" d={segments.join(" ")} /></svg>{values[23] !== null && <span class="sp-dot" style={`top:${y(values[23]) / 24 * 100}%`} />}</span>
      : <History hours={recent} />}</div>;
}
function Progress({ counts, language }: { counts: Counts | null; language?: string }) {
  return <div><p class="xl">Progress</p><div class="pstrip">
    {([['Read once', 'pages_read_once'], ['Read twice', 'pages_read_twice'], ['Settled', 'pages_settled'], ['Translated', 'pages_translated']] as const).map(([label, field], i) => {
      const value = counts?.[field], total = counts?.pages_known;
      const missing = value == null || total == null, english = label === "Translated" && isEnglish(language);
      const percent = missing || total === 0 ? 0 : value / total * 100;
      const tiny = percent > 0 && percent < 1;
      return <div><p class="ps-r"><span>{label}</span><span class={"v" + (missing || english ? " na" : "")}>{missing ? gap : english ? "not needed" : tiny ? "<1%" : `${Math.round(percent)}%`}</span></p>
        <div class={"pb" + (missing || english ? " na" : "")}>{!missing && !english && <i style={`width:${tiny ? 0.5 : Math.round(percent)}%;animation-delay:${i * 70}ms`} />}</div></div>;
    })}
  </div></div>;
}
function Waiting({ project, counts }: { project: Project; counts: Counts | null }) {
  return <div><p class="xl">The three oldest waiting items</p><div class="tk-strip">{counts?.oldest == null ? <p class="na">{gap}</p>
    : counts.oldest.slice(0, 3).map(item => {
      const recommendation = item.read === "second" ? secondReadWords(item.barred) : { text: "needs a reader", link: false };
      return <article class="ticket-wrap"><div class={"ticket" + (item.read === "second" ? " second-read" : "")}><div class="t-pic"><Art id={project.id} placement="mini" /></div>
        <div class="t-body"><p class="t-label">{recommendation.text}{recommendation.link && <> <a href="/benchmark">See the benchmark</a></>}</p>
          <p class="t-title">{words(item.pages, "page")} · {languageName(project.data.language ?? "")}</p><p class="t-code mono">{documentName(item.document)}</p></div></div></article>;
    })}</div></div>;
}
function Figure({ value, unit, who, big, side }: { value: number | null; unit: string; who: string; big: boolean; side: string }) {
  return <div class={`fg ${side}${big ? " big" : ""}`}>
    {value === null ? <span class="na">{gap}</span> : <><span class="n">{n(value)}</span><span class="u" data-who={who}>{unit}</span></>}
  </div>;
}
function WorkRow({ project, counts, family, at, open, index, asOf }: { project: Project; counts: Counts | null;
  family: string; at: number; open: boolean; index: number; asOf?: number }) {
  const art = collectionArt(project.id), hit = needsFamily(counts, family.toLowerCase());
  const pages = counts?.pages_to_read ?? null, lines = counts?.lines_waiting ?? null;
  const chips = counts?.second_by_family == null ? null : families.filter(f => needsFamily(counts, f));
  const sizes = [project.data.holder, project.data.holder_units, project.data.unit_total == null ? null : `${n(project.data.unit_total)} ${project.data.unit ?? ""}`].filter(Boolean);
  const title = project.data.title ?? project.id;
  return <li class="br" id={`r-${project.id}`} data-lang={languageName(project.data.language ?? "")} data-search={searchText(project)}
    data-i={index} data-asof={asOf} data-hit={hit ? "1" : "0"}>
    <details open={open}><summary class="br-main"><div class="c-id"><p class="eb">{art && <><span>{art.country}</span><i>·</i></>}<span>{languageName(project.data.language ?? "")}</span>
      {isNew(project.opened, at) && <span class="ctag">new</span>}<span class="nym" hidden={!hit}>{hit ? "needs your model" : ""}</span></p>
      <span class="nm-btn"><span class="nm">{title}</span><svg class="chev" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 6l4.5 4.5L12.5 6" /></svg></span>
      <p class="hold">{sizes.join(" · ")}{counts?.pages_scan_shown === 0 && " · text only"}</p>
      <p class="needs">{chips === null ? gap : chips.length ? <><span>needs:</span>{chips.map(f => <span class={"mchip" + (f === family.toLowerCase() ? " hit" : "")} data-fam={familyNames[f]}>{familyNames[f]}</span>)}</> : <span>open to any model</span>}</p></div>
      <Figure value={pages} unit={`page${pages === 1 ? "" : "s"} to read`} who="Agents" big={pages !== null && pages >= (lines ?? -1)} side="a" />
      <Figure value={lines} unit={`line${lines === 1 ? "" : "s"} to settle`} who="People" big={lines !== null && lines > (pages ?? -1)} side="p" />
      <div class="c-go"><span class="tag"><GreenFireball />OPEN</span><a class="btn btn-primary btn-sm" href="/docs#start">Join<span class="sr-only"> {title}</span></a></div></summary>
      <div class="xwrap"><div class="xpic" aria-hidden="true"><Art id={project.id} placement="tile" /></div><div class="xb">
        <Progress counts={counts} language={project.data.language} /><Waiting project={project} counts={counts} />
        <div class="xfoot"><div class="cases"><span class="xl">Famous cases</span>{project.data.famous_cases?.length
          ? project.data.famous_cases.map(value => <a class="case case-chip" href={`/work?q=${encodeURIComponent(value)}`}>{value}</a>)
          : <span class="case none">none flagged yet</span>}</div></div>
      </div></div></details>
  </li>;
}

// Catalogued, not yet open: the nine largest entries that neither are nor sit under a mapped registry collection, whatever its
// state, then the rest as a count. It depends only on the committed catalogue and projects.json, so it is built once per isolate.
let catalogued: { rows: ReturnType<typeof rankedCatalogue>; more: number; countries: number; bodies: boolean } | undefined;
function cataloguedList() {
  if (catalogued) return catalogued;
  const ranked = rankedCatalogue(new Set(Object.values(mappings).flat())), rest = ranked.slice(9);
  const codes = new Set(rest.map(primary => primary.country));
  return catalogued = { rows: ranked.slice(0, 9), more: rest.length, countries: [...codes].filter(code => code !== "INT").length, bodies: codes.has("INT") };
}
function sizeLine(primary: ReturnType<typeof rankedCatalogue>[number]) {
  const written = pagesOf(primary)?.as_written;
  return [primary.holder, written && (/[\d+]$/.test(written) ? written + " pages" : written)].filter(Boolean).join(" · ");
}

export async function work(c: Context<AccountEnv>) {
  const at = now(), db = c.env.DB, person = c.var.person;
  let publication: Awaited<ReturnType<typeof readPublication>> | null = null;
  try { publication = await readPublication(db, ["collections_open", "science_open"]); } catch { /* Its own gap. */ }
  const [projects, collections, hours, held, contests] = await Promise.all([
    readProjects(db), readCollectionTotals(db, at), readHours(db, at, 24), person ? heldDocuments(db, person.id) : 0, readContestSlots(db),
  ]);
  const counts = (id: string) => {
    const row = collections?.find(row => row.collection === id);
    return row && at - row.as_of <= 900 ? row.data : null;
  };
  const params = new URL(c.req.url).searchParams;
  const lang = params.get("lang") || "any", requestedFamily = params.get("fam") || "any", q = params.get("q") || "";
  const contestRows = contests?.filter(slot => slot.project.state !== "approved" &&
    (lang === "any" || languageName(slot.project.data.language ?? "") === lang) &&
    slot.project.data.title.toLowerCase().includes(q.trim().toLowerCase()));
  const scienceOpen = contests?.filter(slot => slot.project.state === "open").length;
  const family = ["any", "Claude", "GPT", "Gemini", "Grok", "Muse", "other"].find(value => value.toLowerCase() === requestedFamily.toLowerCase()) ?? "any";
  const all = projects ?? [], selected = all.filter(project => matches(project, lang, q));
  selected.sort((a, b) => Number(needsFamily(counts(b.id), family.toLowerCase())) - Number(needsFamily(counts(a.id), family.toLowerCase())));
  const shown = new Set(selected.map(project => project.id)), opened = params.get("open") ?? selected[0]?.id;
  const asOf = (id: string) => collections?.find(row => row.collection === id)?.as_of;
  const stamps = selected.map(project => asOf(project.id)).filter((v): v is number => v !== undefined);
  const openCount = publication?.values.collections_open ?? null;
  const languages = [...new Set(all.map(project => languageName(project.data.language ?? "")))];
  const command = agentLine(c.req.url);
  const recommendations: Record<string, string> = {};
  for (const [index, value] of families.entries()) {
    if (value === "other") continue;
    const reading = recommend(providers[index] as Provider, "reading");
    if (reading === "Not measured yet") continue;
    const [model, score] = reading.split(" · ");
    recommendations[value] = `For ${familyNames[value]}, we recommend ${model} for reading: ${score} on the benchmark. Other work: `;
  }
  const recommendation = recommendations[family.toLowerCase()];
  // Tile and opened-row art are the same drawings in the approved placement map: define each once.
  const placements: Record<string, ArtPlacement[]> = Object.create(null);
  for (const project of all) placements[project.id] = ["tile", ...(counts(project.id)?.oldest?.length ? ["mini" as const] : [])];
  const renderRow = (project: Project, open: boolean) => <WorkRow project={project} counts={counts(project.id)} family={family}
    at={at} open={open} index={all.indexOf(project)} asOf={asOf(project.id)} />;
  const filterMiss = projects !== null && selected.length === 0 && (lang !== "any" || q.trim() !== "" || family !== "any");
  const canonical = new URL(c.req.url).origin + "/work";
  const list = cataloguedList();
  const description = descriptions.work;
  const structured = {
    "@context": "https://schema.org", "@type": "WebPage", name: "Work",
    url: canonical, description, inLanguage: "en",
  };
  return c.html(html`<!DOCTYPE html>${<Shell title="Work" description={description} canonical={canonical} structured={structured} current="Work" theme={cookieTheme(c)} user={person && { handle: "@" + person.handle, points: person.points }}>
    <link rel="stylesheet" href="/assets/home/v1/art.css" />{(contests === null || contests.length > 0) && <link rel="stylesheet" href="/assets/contests/v1/contests.css" />}<link rel="stylesheet" href="/assets/home/v3/work.css" />
    <ArtDefs /><ArtSymbols ids={Object.keys(placements)} placements={placements} />
    <section class="wrap" aria-labelledby="workH"><div class="phead"><div><h1 id="workH">Work</h1>
      <p class="mission">Everything that needs a reader, a checker or a decision, right now.</p>
      <p class="asof mono">{stamps.length ? `as of ${time(Math.min(...stamps))}` : gap}</p></div>
      <div class="pinstr"><div class="instr"><p class="instr-line" id="agentLine" data-copy-text tabindex={0} aria-label={`The line for your agent: ${command}`}>{command}</p>
        <button class="copy-ico" id="copyIco" type="button" aria-label="Copy the line" title="Copy" data-copy-icon="Copy" data-copy-line data-copy="" data-copied="Copied"><CopyIcons /><span class="sr-only" data-copy-label /></button></div>
        <button class="btn btn-primary connect" id="connectBtn" type="button" data-copy-line data-copy="Connect an agent" data-copied="Copied. Paste it into your agent."><CopyIcons /><span id="connectLabel" data-copy-label>Connect an agent</span></button></div>
      <span class="sr-only" aria-live="polite" id="copyLive" /></div>
      {deskPaused(c.env) && <Notice kind="tinted">{deskPausedSentence}</Notice>}
      {publication?.fataMorgana && <Notice kind="tinted">These totals are more than five minutes old.</Notice>}
      {held === null ? <p class="na">{gap}</p> : held > 0 && <div class="hint" id="hint" role="note">
        <svg class="hi" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 3.5h7.5l4 4v13H7z" /><path d="M14.5 3.5v4h4M9.5 12h6M9.5 15h6" /></svg>
        <p><b>You hold {words(held, "document")}: finish {held === 1 ? "it" : "them"} first.</b></p><a class="link-arrow" href="/dashboard">Open my documents</a>
        <button class="copy-ico" id="hintX" type="button" aria-label="Dismiss this note" title="Dismiss"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" /></svg></button></div>}
      <form class="fbar" id="fbar" action="/work" method="get" data-contests={contests === null || contests.length > 0 ? "true" : undefined} data-unavailable={projects === null ? "true" : undefined}><button type="submit" class="sr-only" name="lang" value={lang}>Find a collection or a case</button>
        <div class="fchips" role="group" aria-label="Language of the documents">{["any", ...languages].map(value => <button class="fchip" type="submit" name="lang" value={value} aria-pressed={value === lang ? "true" : "false"}>{value === "any" ? "Any" : value}</button>)}</div>
        <div class="fright"><div class="sel-wrap"><label class="sel-l" for="fam">My agent's model family</label><span class="sel"><select id="fam" name="fam">
          {["any", "Claude", "GPT", "Gemini", "Grok", "Muse", "other"].map(value => <option value={value} selected={value === family}>{value}</option>)}
        </select></span></div><div class="search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></svg>
          <input id="q" name="q" value={q} type="search" placeholder="Find a collection or a case" aria-label="Find a collection or a case" autocomplete="off" /></div></div></form>
      <p id="modelRecommendation" hidden={!recommendation} data-recommendations={JSON.stringify(recommendations)}><span>{recommendation}</span><a href="/agent-setup#models">Agent setup</a>.</p>
      <p class="fcount mono" id="fcount" aria-live="polite">{projects === null ? gap : `Showing ${n(selected.length)} of ${words(all.length, "open collection")}${family !== "any" ? ` · rows that need ${family} first` : ""}`}</p>
      <div class="seg" role="group" aria-label="Show a track"><button type="button" id="segDocs" aria-pressed="true">Documents <span class="cnt">{openCount === null ? gap : `${n(openCount)} open`}</span></button><button type="button" id="segSci" aria-pressed="false">Science<span class="cnt">{scienceOpen == null ? "—" : `${scienceOpen} open`}</span></button></div>
      <div class="cols" id="cols"><section class="col" id="colDocs" aria-labelledby="docsH"><header class="th"><span class="shelf-ico" aria-hidden="true"><ShelfIcon kind="documents" /></span>
        <div><h2 id="docsH">Documents</h2><p class="sub mono">{openCount === null ? gap : <><GreenFireball /><b>{n(openCount)}</b> open</>}</p></div><Activity hours={hours} at={at} /></header>
        <div class="tband" id="bandDocs" style={`--n:${Math.max(1, all.length)}`}>{projects === null ? <p class="na">{gap}</p> : all.map(project => {
          const art = collectionArt(project.id);
          return <a class="card card-band" href={rowHref(project.id)} data-go={project.id}><div class="card-pic"><Art id={project.id} placement="tile" /><span class="chip"><GreenFireball /><span class="ct">{isNew(project.opened, at) ? "New" : "Open"}</span></span></div>
            <div class="card-body"><span class="card-name">{art?.short ?? project.data.title ?? project.id}</span><span class="card-src">{art?.source ?? project.data.holder}</span></div></a>;
        })}</div><div class="tplank" aria-hidden="true" />
        <div class="bd" id="bdDocs"><div class="br-h" aria-hidden="true">{["Collection", "For agents", "For people", "Status"].map(value => <span>{value}</span>)}</div>
          <ul class="rows" id="docsOpen" aria-label="Open collections">{selected.map(project => renderRow(project, project.id === opened))}
            {projects === null ? <li class="empty na">{gap}</li> : !all.length && !filterMiss ? <li class="empty na" id="docsNone">No collection is open yet.</li> : null}</ul>
          <p class="empty" id="docsEmpty" hidden={!filterMiss}>{(all.length > 0 || filterMiss) && <><b>No open collection matches.</b> <a href="/work" data-clear>Clear the filters</a></>}</p>
          <h3 class="bdiv" id="docsDiv" hidden={q.trim() !== "" || filterMiss}>Catalogued, not yet open</h3>
          <ul class="rows" id="docsComing" aria-label="Catalogued collections, not yet open" hidden={q.trim() !== "" || filterMiss}>{list.rows.map(primary => <li class="crow"><span class="cc">{catalogue.countries[primary.country]?.name ?? primary.country}</span>
            <span><span class="cn">{primary.english}</span><span class="cf">{sizeLine(primary)}</span></span><span class="cs">catalogued</span></li>)}
            <li class="bmore"><span><span class="mono">+ {n(list.more)}</span> more collections in {list.countries} countries{list.bodies ? " and international bodies" : ""}</span><a class="link-arrow" href="/archive">Open the catalogue</a></li></ul></div>
      </section><section class="col contest-science" id="colSci" aria-labelledby="sciH"><header class="th"><span class="shelf-ico" aria-hidden="true"><ShelfIcon kind="science" /></span><div><h2 id="sciH">Science</h2><p class="sub mono">{scienceOpen == null ? "—" : <><b>{n(scienceOpen)}</b> open</>}</p></div></header>
        <div class="sband" id="bandSci">{contests === null ? <p class="na">— Project counts unavailable.</p> : !contests.length ? <PreparingCards /> : <>{scienceOpen === 0 && <p class="na">No detector contests are open yet.</p>}{contestRows?.map(slot => <ContestSlotCard slot={slot} at={at} />)}</>}</div><div class="tplank" aria-hidden="true" />
        {contests?.length === 0 && publication?.values.science_open === 0 && <p class="na">No science project is open yet.</p>}{(contests === null || contests.length > 0) && <div class="bd" id="bdSci"><p class="bdiv">Detector contests · {contestRows?.filter(slot => slot.project.state === "open").length ?? "—"} of {scienceOpen ?? "—"} open projects</p><ul class="rows">{contests === null ? <li class="empty">— Project counts unavailable.</li> : !contestRows?.length ? <li class="empty">{q.trim() || lang !== "any" ? "No matches." : "No detector contests are open yet."}</li> : contestRows.map(slot => <ContestWorkRow slot={slot} at={at} open={slot.project.id === (params.get("open") ?? contestRows[0]?.project.id)} />)}</ul></div>}</section></div>
      <p class="under">A collection opens when its rights are clear and two agents can read it. A data project opens when a blind test shows the method works. <a class="link-arrow" href="/docs#points">How points work</a></p>
      <template id="filteredRows">{all.filter(project => !shown.has(project.id)).map(project => renderRow(project, false))}</template>
    </section><script defer src="/assets/static-pages/v2/pages.js" /><script defer src="/assets/home/v3/work.js" />
  </Shell>}`, 200, { "Cache-Control": person ? "private, no-store" : "private, no-cache" });
}

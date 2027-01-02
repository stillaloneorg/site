import { descriptionColumns as discoveryColumns, type DescriptionRow as DiscoveryRow } from "../discovery/fields";
import { caseSlug, countryName, usStates } from "../discovery/places";
import type { Context } from "hono";
import { html, raw } from "hono/html";
import { parse as yaml } from "yaml";
import { shellUser, type AccountEnv } from "../accounts/session";
import { cookieTheme, Shell } from "../design/shell";
import { archiveFor, needsEnglish } from "../desk/publication";
import { stampState, type StampState } from "../desk/stamps";
import { archiveProject } from "./guard";
import { archiveNotFound, Credit, path } from "./collection";
import { documentState, documentWords, type DocumentState } from "./state";
import { readDescription, type DescriptionRow } from "./descriptions";
import { parseEnglish, parseOriginal, type OriginalPage, type EnglishPage } from "./text";
import { readAudit, readingComparisons, RecordDetails, kept, handle, type Audit, type Comparison } from "./record";
import { languageName, onlyEntryOf, PrivacyNotice } from "./browse";
import { catalogue } from "./catalogue";
import { copyIcon } from "./art";

type PageRow = DescriptionRow & DiscoveryRow & { id: string; holder_page: number; scan_use: string; holder_url: string | null;
  scan_page_sha256: string | null; scan_small_sha256: string | null;
  copy_state: string | null; copy_commit: string | null; ref: string | null; at: number | null; detail: string | null };
type Event = { ref: string; at: number; pr: number | null };
type Proof = { stamp: StampState | null; failed: boolean; ref: string | null };
type Copy = { document: string; revision: number; commit: string; files: Record<string, string> };
const count = (n: number) => n.toLocaleString("en-US");
const time = (at: number) => new Date(at * 1000).toISOString().slice(0, 16).replace("T", " ");
const shellQuote = (value: string) => /^[A-Za-z0-9._/-]+$/.test(value) ? value : "'" + value.replace(/'/g, "'\\''") + "'";

function holderAddress(address: string | null) {
  try {
    if (!address?.startsWith("https://")) return null;
    const url = new URL(address);
    return url.username || url.password ? null : address;
  } catch { return null; }
}

// Balanced brackets keep nested archive marks intact. No HTML from a reading is
// interpreted; unrecognised brackets, including checkboxes, stay written text.
function Marks({ text, depth = 0 }: { text: string; depth?: number }) {
  if (depth > 32) return <>{text}</>;
  const result = [];
  let from = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== "[") continue;
    let end = i + 1, level = 1;
    for (; end < text.length && level; end++) {
      if (text[end] === "[") level++;
      if (text[end] === "]") level--;
    }
    if (level) continue;
    const written = text.slice(i, end), inside = written.slice(1, -1);
    const uncertain = /^\?([\s\S]*)\?$/.exec(inside);
    const labelled = /^(redacted|handwritten|stamp|image|folio):\s*([\s\S]*)$/.exec(inside);
    const kind = uncertain ? "uncertain" : labelled?.[1] ?? inside;
    const value = uncertain?.[1] ?? labelled?.[2] ?? "";
    let mark;
    const common = { tabindex: 0, title: kind.charAt(0).toUpperCase() + kind.slice(1) + (value && kind !== "uncertain" ? ": " + value : "") };
    if (kind === "illegible") mark = <span class="mk-ill" {...common} role="img" aria-label="illegible" />;
    else if (kind === "redacted") mark = <span class={"mk-red" + (value ? " lab" : "")} {...common} role="img" aria-label={value ? "redacted: " + value : "redacted"}>{value && <small>{value}</small>}</span>;
    else if (kind === "uncertain") mark = <span class="mk-q" {...common} aria-label={"Uncertain: " + value}><Marks text={value} depth={depth + 1} /><sup>?</sup></span>;
    else if (kind === "folio") mark = <span class="mk-folio" {...common}>{written}</span>;
    else if (kind === "handwritten" || kind === "stamp") mark = <span class={kind === "stamp" ? "mk-stamp" : "mk-hand"} {...common}>
      {kind === "handwritten" && <svg aria-hidden="true" viewBox="0 0 16 16"><path d="M3 13l1-3.5L11 2.5l2.5 2.5L6.5 12zM9.5 4l2.5 2.5" /></svg>}<Marks text={value} depth={depth + 1} /></span>;
    else if (kind === "signature" || kind === "image") mark = <span class="mk-glyph" {...common}><svg aria-hidden="true" viewBox="0 0 44 22">
      {kind === "signature" ? <path d="M2 16c3-8 6-12 8-6s2 8 5 0 5-8 7 0 2 6 5-2 6-4 8 2 3 2 6-2M4 20c10 1 24 1 36-2" />
        : <><rect x="2" y="2" width="40" height="18" rx="2" /><path d="M4 15c6-2 9 1 15-1s10 2 21-1M30 12c-4-8-12-9-18-6" /></>}</svg>{kind === "signature" ? "signature" : <Marks text={value} depth={depth + 1} />}</span>;
    if (!mark) { i = end - 1; continue; }
    result.push(text.slice(from, i), mark); from = end; i = end - 1;
  }
  result.push(text.slice(from));
  return <>{result}</>;
}

function MarkedText({ text }: { text: string }) {
  return <><span class="marks-drawn"><Marks text={text} /></span><span class="marks-written">{text}</span></>;
}

function Clock() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v5.5l3.5 2" /></svg>;
}

function ScanContent({ page, signedOut, eager = false }: { page: PageRow; signedOut: boolean; eager?: boolean }) {
  if (signedOut) return <div class="scan-empty"><p>Sign in with a test account to see this scan.</p><a class="btn btn-outline" href="/sign-in">Sign in</a></div>;
  if (page.scan_use === "none") return <div class="scan-empty"><p>No scan is available here.</p></div>;
  if (page.scan_use === "holder_link") return <div class="scan-empty"><p>This page's scan is on the holder's site.</p>
    {holderAddress(page.holder_url) && <a href={holderAddress(page.holder_url)!}>Open at the holder's site</a>}</div>;
  return page.scan_page_sha256 ? <><img class="scan-image" src={scanAddress(page, "page")} width="1000" loading={eager ? "eager" : "lazy"} fetchpriority={eager ? "low" : undefined} alt={"Scan " + last(page.id)} />
    <p class="scan-error" hidden>— Scan unavailable.</p></> : <div class="scan-empty"><p>— Scan unavailable.</p></div>;
}
const last = (id: string) => id.split("/").at(-1)!;
const scanAddress = (page: PageRow, size: "page" | "small") => "/archive/_scan?" + new URLSearchParams({ page: page.id, size, v: page[`scan_${size}_sha256`]! });

function Reader({ original, english, audit, comparisons, language, mode }: { original: OriginalPage[]; english: EnglishPage[];
  audit: Audit | null; comparisons: Comparison[] | null; language: string; mode: string }) {
  return <div class={"doc m-" + mode} id="doc">
    {original.map(page => <section data-reading-page={page.page}><div class="pb" id={page.page}><span class="mono">{page.page}</span>
      <a href={"?page=" + page.page + "&view=" + mode + "#" + page.page} data-see-scan={page.page}>see scan</a></div>
      <table class="reader-lines"><colgroup><col class="line-col" /><col class="original-col" /><col class="english-col" /></colgroup>
      <thead class="cols-h"><tr><th /><th>Original</th><th>English</th></tr></thead><tbody>
      {page.lines.map(line => {
        const address = page.page + "-l" + line.n, block = english.find(e => e.page === page.page)?.blocks.find(b => b.first <= line.n && b.last >= line.n);
        const flag = audit?.english?.blocks.find(b => b.question && b.id.endsWith("/" + page.page + "/l" + line.n));
        const decisions = comparisons?.filter(row => row.page === page.page && row.line === line.n) ?? [];
        return <tr class="ln" id={address}><td class="line-number">
          {decisions.length > 0 && <a class="settled-dot" href={"#decision-" + address} aria-label="Lines settled by a person"
            title={decisions.map(row => `Reading A: ${row.a}\nReading B: ${row.b}\n${row.choice.answer === "text" ? row.choice.text : row.choice.answer.toUpperCase()}\nDecided by ${handle(row.choice.by!)}`).join("\n")} />}
          <a class="ln-n" href={"#" + address} data-line-link={address}>{line.n}</a></td>
          <td class="ln-t o" lang={language}><MarkedText text={line.text} /></td>
          {(!block || block.first === line.n) && <td class="ln-t e" lang="en" rowspan={block ? page.lines.filter(line => line.n >= block.first && line.n <= block.last).length : 1}>
            {block && (flag ? <span class="flag" tabindex={0} title={`Flagged passage\n${flag.question}\nKept “${kept(flag)}”\nDecided by ${flag.reader ? `agent of ${handle(audit!.readers[flag.reader].owner)}` : handle(flag.by!)}`}><MarkedText text={block.text} /></span> : <MarkedText text={block.text} />)}</td>}
        </tr>;
      })}</tbody></table></section>)}
  </div>;
}

function StateNotice({ state }: { state: DocumentState }) {
  if (state.review && state.person) {
    const cut = state.person.indexOf(". ") + 1, need = cut ? state.person.slice(0, cut) : state.person, rest = cut ? state.person.slice(cut + 1) : "";
    return <div class="banner b-set"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M4 7h16M4 12h10M4 17h7" /><circle cx="18" cy="16" r="3" /></svg><div><b>{need}</b>{rest && <p>{rest}</p>}</div>
      <a class="btn btn-primary btn-sm" href={state.review}>Settle the first</a></div>;
  }
  return <div class="banner"><Clock /><div><b>{state.message}</b>
    {state.person && <p>{state.person}</p>}{state.review && <a class="btn btn-outline btn-sm" href={state.review}>{documentWords.review}</a>}
    {state.agent && <div class="empty"><svg class="unread-drawing" viewBox="0 0 180 150" fill="none" aria-hidden="true">
      <rect class="unread-paper" x="30" y="10" width="86" height="118" rx="3" /><path class="unread-lines" d="M44 30h56M44 42h48M44 54h58M44 66h40M44 78h52M44 90h34" />
      <rect class="unread-box" x="96" y="58" width="72" height="34" rx="6" /><text x="132" y="79" text-anchor="middle">reading 1</text>
      <rect class="unread-box" x="96" y="100" width="72" height="34" rx="6" /><text x="132" y="121" text-anchor="middle">reading 2</text></svg>
      <div><p>{state.agent}</p><a class="btn btn-outline" href="/agent-setup">{documentWords.connect}</a>
      <div class="instr"><code>{documentWords.instruction(state.document)}</code><button class="js-only" type="button" data-copy={documentWords.instruction(state.document)} aria-label="Copy">{raw(copyIcon)}</button></div>
      <p>{documentWords.tools}</p></div></div>}</div></div>;
}

function chipClass(state: DocumentState, published: boolean) {
  if (published || state.chip === documentWords.settledChip) return "st-fin";
  if (state.chip === documentWords.notStarted) return "st-none";
  if (state.chip === documentWords.readingChip) return "st-once";
  return "st-set";
}

function waitWords(proof: Proof) {
  return proof.stamp?.state === "pending" ? `Waiting for ${proof.stamp.reason === "nightly" ? "the nightly stamp" : "Bitcoin"} since ${time(proof.stamp.since)} UTC.` : "";
}

function ProofDetails({ event, proof, pages, copy, repository, document }: { event: Event | null; proof: Proof; pages: PageRow[];
  copy: Copy | null; repository: string; document: string }) {
  const github = "https://github.com/" + repository, stamped = proof.stamp?.state === "stamped" ? proof.stamp : null;
  let fingerprints: { page: string; sha256: string | null }[] | null = null;
  try {
    const value = yaml(copy?.files["file.yaml"] ?? "") as { pages: { page: string; sha256: string | null }[] };
    fingerprints = pages.map(page => {
      const row = value.pages.find(row => row.page === last(page.id));
      if (!row || row.sha256 !== null && (typeof row.sha256 !== "string" || !/^[0-9a-f]{64}$/.test(row.sha256))) throw new Error();
      return row;
    });
  } catch { /* The record's gap is independent of the text and proof reads. */ }
  const folder = shellQuote(document.split("-")[0] + "/" + document);
  const textCommands = event ? [`git clone ${github}.git archive && cd archive`, `git checkout ${shellQuote(event.ref)}`, `node scripts/verify.ts ${folder}`] : [];
  const stampCommands = stamped && proof.ref ? [`git checkout ${shellQuote(proof.ref)}`, "python3 -m venv .ots",
    ".ots/bin/pip install --require-hashes -r scripts/stamp-requirements.txt", `node scripts/verify.ts ${folder} --stamp`] : [];
  return <div class="proof"><h3>Proof</h3><dl class="kv">
    {event && <><dt>Revision</dt><dd class="mono">r1 · {new Date(event.at * 1000).toISOString().slice(0, 10)}</dd>
      <dt>Commit</dt><dd><a class="mono" href={github + "/commit/" + event.ref}>{event.ref.slice(0, 7)}</a> on GitHub</dd>
      {event.pr !== null && <><dt>Pull request</dt><dd><a href={github + "/pull/" + event.pr}>#{event.pr}</a></dd></>}</>}
    {proof.failed ? <><dt>Bitcoin</dt><dd>— Bitcoin stamp unavailable.</dd></> : proof.stamp && <><dt>Bitcoin</dt><dd>{stamped
      ? <>block {count(stamped.height)} · nightly stamp {stamped.night} 02:30 UTC<br />Block time from Blockstream Explorer: {time(stamped.block_time)} UTC</> : waitWords(proof)}</dd></>}
    {stamped && !proof.failed && proof.ref && <><dt>Proof file</dt><dd><a href={github + "/blob/" + proof.ref + "/proofs/" + stamped.night + "/manifest.txt.ots"}>manifest.txt.ots</a></dd></>}
    <dt>Scans (SHA-256)</dt><dd class="fingerprints">{fingerprints === null ? "— Scan fingerprint unavailable." : fingerprints.map(row => <div><span class="mono">{row.page}</span>{" "}{row.sha256 ?? "No scan fingerprint was recorded."}</div>)}</dd>
  </dl>{!proof.failed && <div class="verify"><h4>How to verify this yourself</h4>{!copy || !event ? <p>— Verification files unavailable.</p> : <>
    <p>Check the text. You need Git and Node.js 24.</p><Commands commands={textCommands} />
    {stamped && <><p>Check the stamp. You also need Python 3 and your own Bitcoin node.</p><Commands commands={stampCommands} /><p>Run each ots verify command it prints.</p></>}
    <a href={github + "#how-to-verify-a-document"}>Archive instructions</a></>}</div>}</div>;
}

function Commands({ commands }: { commands: string[] }) {
  return <ol>{commands.map(command => <li><code>{command}</code><button class="copy-ico js-only" type="button" data-copy={command} aria-label="Copy">{raw(copyIcon)}</button></li>)}</ol>;
}

function BentwatersWoodbridge({ c, pages, state, original, english, audit, comparisons, language, mode, source }: {
  c: Context<AccountEnv>; pages: PageRow[]; state: DocumentState; original: OriginalPage[] | null; english: EnglishPage[];
  audit: Audit | null; comparisons: Comparison[] | null; language: string; mode: string; source: { holder: string; title: string; size?: string; file: string };
}) {
  const chosen = pages.find(page => last(page.id) === c.req.query("page")) ?? pages[0];
  const index = pages.indexOf(chosen), signedOut = c.env.ENVIRONMENT === "staging" && !c.var.person;
  const published = state.state === "published", inEnglish = !needsEnglish(language);
  const pageLink = (i: number) => "?page=" + last(pages[Math.max(0, Math.min(pages.length - 1, i))].id) + (c.req.query("view") ? "&view=" + mode : "");
  const holderOnly = pages.every(page => page.scan_use === "holder_link");
  return <div class="wrap panes" id="panes">
    <aside class={"scan-pane" + (holderOnly ? " holder-only" : "")} id="scanPane" aria-label="Scan" data-page={last(chosen.id)}>
      <div class="phone-scan-head"><h2 id="sheetTitle">Scan {last(chosen.id)}</h2><p>Scan of the page you are reading</p><button class="js-only" id="scanClose" type="button">Close</button></div>
      {holderOnly && <div class="tonly"><svg class="pic" viewBox="0 0 300 150" fill="none" aria-hidden="true"><rect x="20" y="22" width="92" height="120" rx="3" fill="var(--band)" stroke="var(--hair)" />
        <rect x="34" y="12" width="92" height="120" rx="3" fill="var(--surface)" stroke="var(--text-2)" /><g stroke="var(--hair)" stroke-width="3" stroke-linecap="round"><path d="M48 34h62M48 46h54M48 58h62M48 70h40M48 82h58M48 94h46" /></g>
        <path d="M58 104l44 0" stroke="var(--text-2)" stroke-width="1.4" stroke-dasharray="3 3" /><g transform="translate(138 34)"><rect width="142" height="84" rx="8" fill="var(--surface)" stroke="var(--text-2)" />
        <text x="14" y="26" font-family="var(--mono)" font-size="11" fill="var(--text-2)">catalogue</text><text x="14" y="48" font-family="var(--mono)" font-size="13" fill="var(--text)">{source.file}</text>
        <path d="M14 64h70" stroke="var(--action)" stroke-width="2" /><path d="M96 58l10 6-10 6" stroke="var(--action)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></g><path d="M128 76h8" stroke="var(--text-2)" stroke-width="1.4" /></svg>
        <h2>This page's scan is on the holder's site.</h2>
        {holderAddress(chosen.holder_url) && <p><a href={holderAddress(chosen.holder_url)!}>Open at the holder's site</a></p>}
        <ul>{pages.map(page => holderAddress(page.holder_url) && <li><a href={holderAddress(page.holder_url)!}><span class="mono">{last(page.id)} · {source.file}, page {page.holder_page}</span><span class="go">See it ↗</span></a></li>)}</ul></div>}
      <div class="sp-bar" hidden={holderOnly}><div class="tb-grp"><a class="tb" href={pageLink(index - 1)} id="pgPrev" aria-label="Previous page"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg></a>
        <span class="pg-l mono" id="pgLabel">{last(chosen.id)} <span>of {pages.length}</span></span>
        <a class="tb" href={pageLink(index + 1)} id="pgNext" aria-label="Next page"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg></a></div><span class="grow" />
        <div class="tb-grp js-only"><button class="tb" id="zOut" type="button" aria-label="Zoom out"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="M8 11h6M16 16l4 4" /></svg></button><span class="zoom-v" id="zVal">100%</span>
          <button class="tb" id="zIn" type="button" aria-label="Zoom in"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="M8 11h6M11 8v6M16 16l4 4" /></svg></button></div>
        <button class="tb js-only" id="rot" type="button" aria-label="Rotate the page a quarter turn"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 1 1-2.6-5.9M20 4v5h-5" /></svg></button></div>
      <div class="viewer" hidden={holderOnly}><nav class="thumbs" id="thumbs" aria-label="Pages">{pages.map((page, n) => <a class="th" href={pageLink(n)} data-scan-page={last(page.id)} aria-current={page === chosen ? "true" : undefined}>
        {!signedOut && page.scan_use === "shown" && page.scan_page_sha256 && page.scan_small_sha256 && <img src={scanAddress(page, "small")} width="60" height="85" loading="lazy" alt={last(page.id)} />}
        <span>{last(page.id)}</span></a>)}</nav><div class="pv" id="scanFrame" role="region" aria-label="Page scan" tabindex={0}><ScanContent page={chosen} signedOut={signedOut} eager /></div></div>
      <div class="sp-cap" hidden={holderOnly}><span class="mono" id="scanId">{last(chosen.id)}</span><span>Scan as released by the holder</span></div>
      <p class="phone-scan-foot js-only">Follows the page you are reading.</p>
      {pages.map(page => <template data-scan-template={last(page.id)}><ScanContent page={page} signedOut={signedOut} /></template>)}
    </aside>
    <article class="text-pane" aria-labelledby="textH"><h2 class="sr-only" id="textH">The text</h2>
      {!published && <StateNotice state={state} />}
      <div class="tp-bar">{inEnglish ? <span class="only-en">Written in English: no translation needed.</span> : <nav class="tabs" aria-label="Text">{["original", "english", "both"].map(view => published
        ? <a href={"?view=" + view + (c.req.query("page") ? "&page=" + last(chosen.id) : "")} aria-current={mode === view ? "true" : undefined} data-reader-mode={view}>{view[0].toUpperCase() + view.slice(1)}</a>
        : <button type="button" disabled>{view[0].toUpperCase() + view.slice(1)}</button>)}</nav>}
        <label class="switch"><input type="checkbox" id="rawSw" disabled={!published} /><span class="tr" aria-hidden="true" />Show marks as written</label>
        <div class="find js-only" role="search"><input id="findIn" type="search" placeholder="Find a word" aria-label="Find a word in this document" disabled={!published} autocomplete="off" />
          <span class="find-n" id="findN" role="status" /></div><button class="phone-scan-open" id="openScan" type="button" hidden>Scan of the page you are reading</button></div>
      {published && (original ? <Reader original={original} english={english} audit={audit} comparisons={comparisons} language={language} mode={mode} /> : <p class="text-gap">{documentWords.copyUnavailable}</p>)}
      <details class="src acc" id="src" open><summary><h2>Source</h2><span aria-hidden="true">⌄</span></summary><div class="src-body"><dl class="kv">
        <dt>Holder</dt><dd>{source.holder}</dd><dt>Holder's reference</dt><dd class="mono">{source.file}</dd>
        <dt>Collection</dt><dd>{source.title}{source.size && " · " + source.size}</dd></dl><p>Our transcription and translation are open (CC BY 4.0).</p>
        {holderAddress(pages[0].holder_url) && <p class="src-link"><a href={holderAddress(pages[0].holder_url)!}>See it at {source.holder}</a></p>}</div></details>
    </article>
  </div>;
}

/** Where a retired document's first page is now. A recut gives new documents new numbers and never reuses one, so the last
 * cut that names the old address says which pages it held. The CROSS JOINs keep the read on the file's own cuts. */
async function movedTo(db: D1Database, file: string, document: string) {
  return db.prepare(`SELECT u.document FROM leases l CROSS JOIN events e CROSS JOIN json_each(e.detail, '$.documents') j CROSS JOIN units u
    WHERE l.document = ?1 AND l.kind = 'cutting' AND e.kind = 'work' AND e.idem_key = 'cut:' || l.id AND j.key = ?2
      AND u.file = ?1 AND u.holder_page = j.value ->> '$[0]'
      AND NOT EXISTS (SELECT 1 FROM units h WHERE h.document = u.document AND h.text_use = 'held')
    ORDER BY e.id DESC LIMIT 1`).bind(file, document).first<string>("document");
}

/** Says only that the file's page just before or after the document's own is held, never why, its kind or its number. */
async function heldNeighbours(db: D1Database, file: string, document: string) {
  const { results } = await db.prepare(`SELECT h.holder_page < d.first AS before
    FROM (SELECT min(holder_page) AS first, max(holder_page) AS last FROM units WHERE document = ?) d
    CROSS JOIN units h WHERE h.file = ? AND h.holder_page IN (d.first - 1, d.last + 1) AND h.text_use = 'held'`)
    .bind(document, file).all<{ before: number }>();
  if (!results.length) return null;
  return results.length === 2 ? "The pages before and after these in the file are not shown on this site."
    : `The page ${results[0].before ? "before" : "after"} these in the file is not shown on this site.`;
}

export async function archiveDocument(c: Context<AccountEnv>) {
  c.header("Cache-Control", "private, no-cache");
  const id = c.req.param("project") ?? "", number = c.req.param("document") ?? "";
  if (!/^d\d{3,}$/.test(number) || number === "d000") return archiveNotFound(c);
  const file = id + "/" + c.req.param("file"), document = file + "/" + number;
  // The address names everything these reads need, so they run together; the second round needs their rows.
  const [project, state, { results: pages }, stamp, heldLine] = await Promise.all([archiveProject(c.env.DB, id), documentState(c.env.DB, document),
    c.env.DB.prepare(`SELECT u.id, u.holder_page, u.scan_use, u.holder_url, u.scan_page_sha256, u.scan_small_sha256,
    ${discoveryColumns.map(column => "c." + column).join(", ")}, c.tags, c.summary_source,
    c.state AS copy_state, c."commit" AS copy_commit, e.ref, e.at, e.detail
    FROM units u INDEXED BY units_document LEFT JOIN copies c ON c.document = u.document AND c.revision = 1
    LEFT JOIN events e ON e.kind = 'finished' AND e.idem_key = 'publication:' || u.document || ':1'
    WHERE u.document = ? AND u.file = ? AND u.collection = ?
      AND NOT EXISTS (SELECT 1 FROM units h WHERE h.document = u.document AND h.text_use = 'held') ORDER BY u.holder_page`).bind(document, file, id).all<PageRow>(),
    stampState(c.env.DB, document).catch(() => undefined), heldNeighbours(c.env.DB, file, document).catch(() => null)]);
  if (!project) return archiveNotFound(c);
  if (!state.found || !pages.length) {
    const now = pages.length ? null : await movedTo(c.env.DB, file, document);
    return now ? c.redirect(path(now === file + "/d000" ? file : now), 302) : archiveNotFound(c);
  }
  const metadata = JSON.parse(project.data) as { title: string; holder: string; credit?: string; language: string };
  const published = state.state === "published", row = pages[0];
  const canonical = new URL(path(document), c.req.url).href;
  const year = row.event_date?.match(/^\d{4}/)?.[0];
  const yearPath = year ? "/sightings/year/" + year : "";
  const countryPath = row.sighting_country ? "/sightings/place/" + row.sighting_country.toLowerCase() : "";
  const statePath = row.sighting_country === "US" && /^US-[A-Z]{2}$/.test(row.region ?? "")
    ? "/sightings/place/us/" + row.region!.slice(3).toLowerCase() : "";
  const casePath = row.named_case ? "/cases/" + caseSlug(row.named_case) : "";
  // The third path chooses the state when it exists, otherwise its country.
  const readPaths = async () => {
    if (!yearPath && !casePath && !countryPath) return new Set<string>();
    try {
      return new Set((await c.env.DB.prepare(`SELECT path FROM browse_pages WHERE path IN
      (?, ?, coalesce((SELECT path FROM browse_pages WHERE path = ?), ?))`)
      .bind(yearPath, casePath, statePath, countryPath).all<{ path: string }>()).results.map(row => row.path));
    } catch { return new Set<string>(); /* A failed read leaves the chips unlinked. */ }
  };
  const tagLink = (kind: string, text: string) => {
    if (kind === "organisation" || kind === "person") return "/archive?" + new URLSearchParams({ q: text });
    const target = kind === "date" ? yearPath : kind === "case" ? casePath : browsePaths.has(statePath) ? statePath : countryPath;
    return browsePaths.has(target) ? target : null;
  };
  let event: Event | null = null;
  if (published && row.ref && row.at !== null) {
    let pr: number | null = null;
    try { const detail = JSON.parse(row.detail ?? "{}"); if (Number.isSafeInteger(detail.pr)) pr = detail.pr; } catch { /* No untrusted error text. */ }
    event = { ref: row.ref, at: row.at, pr };
  }
  const ready = published && state.copyState === "ready" && row.copy_state === "ready" && event && row.copy_commit === event.ref;
  const description = readDescription(ready ? row : null);
  const readCopy = async () => {
    if (!ready) return null;
    try {
      const object = await c.env.SCANS.get(`published/${document}/r1.json`);
      if (!object) throw new Error();
      const value = await object.json<Copy>();
      if (value.document !== document || value.revision !== 1 || value.commit !== row.ref || !value.files || typeof value.files !== "object") throw new Error();
      return value;
    } catch { return null; /* A failed copy never hides the D1 proof. */ }
  };
  const readProof = async (): Promise<Proof> => {
    const proof: Proof = { stamp: null, failed: false, ref: null };
    if (!published) return proof;
    if (stamp === undefined) return { ...proof, failed: true };
    proof.stamp = stamp;
    try {
      if (stamp?.state === "stamped") {
        proof.ref = (await c.env.DB.prepare("SELECT ref FROM events WHERE kind = 'stamp' AND idem_key = ?")
          .bind(stamp.night + "/confirmed").first<{ ref: string }>())?.ref ?? null;
        if (!proof.ref) throw new Error();
      }
    } catch { proof.failed = true; }
    return proof;
  };
  const [browsePaths, copy, proof] = await Promise.all([readPaths(), readCopy(), readProof()]);
  const title = description.title || document;
  const original = copy && typeof copy.files[number + ".md"] === "string" ? parseOriginal(copy.files[number + ".md"]) : null;
  const english = copy && typeof copy.files[number + ".en.md"] === "string" ? parseEnglish(copy.files[number + ".en.md"]) : [];
  const audit = copy ? readAudit(copy.files[number + ".audit.json"], document) : null;
  const comparisons = audit && copy ? readingComparisons(audit, copy.files, number) : null;
  const language = metadata.language, inEnglish = !needsEnglish(language);
  const requested = c.req.query("view"), mode = inEnglish ? "original" : requested === "original" || requested === "english" || requested === "both" ? requested : description.title ? "english" : "original";
  const repository = archiveFor(c.env.ENVIRONMENT);
  const primary = onlyEntryOf(project.id);
  const size = [primary?.pages.measured, primary?.pages.stated, primary?.pages.claimed].find(Boolean)?.as_written;
  const stampFragment = proof.failed ? "— Bitcoin stamp unavailable." : proof.stamp?.state === "stamped" ? `stamped in Bitcoin block ${count(proof.stamp.height)}`
    : proof.stamp?.state === "pending" ? proof.stamp.reason === "nightly" ? "waiting for the nightly stamp" : "waiting for Bitcoin" : null;
  const choices = audit?.pages.flatMap(page => page.choices).filter(choice => choice.by !== undefined) ?? [];
  // Reader ids are one agent with one model, so an agent that changed model counts once per model: a run, not an agent.
  const readers = new Set(audit?.pages.flatMap(page => page.raw.map(raw => raw.reader)) ?? []);
  const recordLine = audit ? [`Read by ${count(readers.size)} ${readers.size === 1 ? "agent run" : "agent runs"}`, choices.length ? `${count(choices.length)} ${choices.length === 1 ? "line" : "lines"} settled by ${count(audit.settlers.length)} ${audit.settlers.length === 1 ? "person" : "people"}` : null,
    inEnglish ? "written in English" : "translated and checked", stampFragment].filter(Boolean).join(" · ") : ["— Document record unavailable.", stampFragment].filter(Boolean).join(" · ");
  // A document without published text is left out of search results until it has some (as in the sitemap).
  if (!published) c.header("X-Robots-Tag", "noindex");
  const origin = new URL(c.req.url).origin;
  const country = project.id.split("-")[0];
  const crumbs = [{ name: "Archive", path: "/archive" },
    { name: catalogue.countries[country.toUpperCase()]?.name ?? country, path: "/archive?" + new URLSearchParams({ country }) },
    { name: metadata.title, path: path(project.id) }, { name: last(file), path: path(file) }, { name: number }];
  // add-document-descriptions shows the summary; the WebPage description must then use that same visible text.
  const stateName = row.sighting_country === "US" && /^US-[A-Z]{2}$/.test(row.region ?? "")
    ? usStates[row.region!.slice(3).toLowerCase()] : null;
  const placeName = stateName ? stateName + ", United States" : row.sighting_country ? countryName(row.sighting_country) : null;
  const structured = { "@context": "https://schema.org", "@type": "WebPage", name: title, url: canonical, inLanguage: "en",
    breadcrumb: { "@type": "BreadcrumbList", itemListElement: crumbs.map((crumb, i) => ({
      "@type": "ListItem", position: i + 1, name: crumb.name, ...("path" in crumb ? { item: origin + crumb.path } : {}),
    })) },
    ...(description.summary ? { description: description.summary } : {}),
    mainEntity: { "@type": "ArchiveComponent", name: title, ...(description.summary ? { description: description.summary } : {}),
      ...(description.title && description.printed_title ? { alternateName: description.printed_title } : {}),
      identifier: document, inLanguage: language, ...(description.title && description.date ? { dateCreated: description.date } : {}),
      holdingArchive: { "@type": "ArchiveOrganization", name: metadata.holder }, isPartOf: origin + path(project.id),
      materialExtent: `${count(pages.length)} ${pages.length === 1 ? "page" : "pages"}`, license: "https://creativecommons.org/licenses/by/4.0/",
      ...(event ? { url: `https://github.com/${repository}/commit/${event.ref}` } : {}),
      // description.title is set only for a ready copy of the published commit, as main's description gate requires.
      ...(description.title && row.sightings === "one" ? {
        ...(placeName ? { spatialCoverage: { "@type": "Place", name: placeName } } : {}),
        ...(row.event_date ? { temporalCoverage: row.event_date } : {}),
      } : {}),
    } };
  return c.html(html`<!DOCTYPE html>${<Shell title={title} current="Archive" theme={cookieTheme(c)}
    user={shellUser(c)} description={description.summary || title} canonical={canonical} structured={structured}>
    <link rel="stylesheet" href="/assets/archive/v8/archive.css" /><script defer src="/assets/archive/v7/document.js" />
    <div class="archive-page document-page"><header class="dhead wrap"><nav class="crumbs" aria-label="Breadcrumb">{crumbs.map((crumb, i) => <>
      {i > 0 && <span aria-hidden="true">›</span>}{"path" in crumb
        ? <a href={crumb.path}>{crumb.name}</a> : <span aria-current="page">{crumb.name}</span>}</>)}</nav>
      <div class="dh-grid"><div class="dh-title"><h1 id="docTitle" lang={description.title ? "en" : language}>{title.split("/").map((part, i) => <>{i > 0 && <>/<wbr /></>}{part}</>)}</h1>{description.printed_title && <p class="h1-en">Original title: <span lang={language}>{description.printed_title}</span></p>}
        <div class="facts"><span class="mono">{[description.date, description.issuer, metadata.holder, `${count(pages.length)} ${pages.length === 1 ? "page" : "pages"}`,
          languageName(language), state.shown ? null : "text only"].filter(Boolean).join(" · ")}</span>
          {state.chip && <span class={"st " + chipClass(state, published)}>{chipClass(state, published) !== "st-fin" && <i aria-hidden="true" />}{state.chip}</span>}
          {state.review && <a class="st-link link-arrow" href={state.review}>{documentWords.review}</a>}</div>
        {metadata.credit && <p class="wait-line"><span>Credit: <Credit text={metadata.credit} /></span></p>}
        {description.summary && <><p class="document-summary">{description.summary}</p><p class="addr-note">{description.summaryLine}</p></>}
        {heldLine && <p class="wait-line">{heldLine}</p>}
        {published && waitWords(proof) && <p class="wait-line"><Clock />{waitWords(proof)}</p>}</div>
        <div class="addr-box"><span class="addr-l" id="addrL">Permanent address</span><div class="addr"><code id="addrCode" tabindex={0} aria-labelledby="addrL">{canonical}</code>
          <button class="copy-ico js-only" id="addrCopy" type="button" aria-label="Copy the address">{raw(copyIcon)}</button></div><p class="addr-note">Every page and line has its own address.<span class="js-only"> Click a line number to copy it.</span></p>
          <p id="copyStatus" role="status" /></div></div>
      {!!description.tags?.length && <div class="tags" id="tags">{description.tags.map(tag => {
        const href = tagLink(tag.kind, tag.text), inner = <><small>{tag.kind}</small>{tag.text}</>;
        return href ? <a class="tg" href={href}>{inner}</a> : <span class="tg">{inner}</span>;
      })}</div>}</header>
      {published && <div class="wrap"><details class="record"><summary><span class="rec-ico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6zM8.6 12.2l2.4 2.4 4.4-4.6" /></svg></span>
        <span class="rec-line">{recordLine}</span><span class="rec-more"><span class="rm-t">How this text was made</span> <span aria-hidden="true">⌄</span></span></summary>
        <div class="rec-body"><div class="rec-cols"><div><RecordDetails audit={audit} comparisons={comparisons} english={inEnglish} /></div>
          <ProofDetails event={event} proof={proof} pages={pages} copy={copy} repository={repository} document={document} /></div></div></details></div>}
      <BentwatersWoodbridge c={c} pages={pages} state={state} original={original} english={english} audit={audit} comparisons={comparisons} language={language} mode={mode}
        source={{ ...metadata, size, file: last(file) }} />
      <div class="scan-backdrop" id="scanBackdrop" hidden />
      <section class="band document-privacy"><div class="wrap"><PrivacyNotice /></div></section>
    </div></Shell>}`);
}

import { Hono, type Context } from "hono";
import { setCookie } from "hono/cookie";
import { html, raw } from "hono/html";
import type { Child } from "hono/jsx";
import { postGuards } from "../accounts/routes";
import { now, randomId, reviewDocument, type AccountEnv } from "../accounts/session";
import { Logo } from "../design/logo";
import { drawingStyles, LampLooking } from "../design/drawings";
import { cookieTheme } from "../design/shell";
import { disputeScanObject } from "../disputes/read";
import { ArtDefs, collectionArt } from "../home/art";
import { figure, planned } from "../home/coming";
import { scienceArt } from "../home/coming-art";
import { ReportDialog } from "../removals/report";
import { pointsPerUnit } from "./accept";
import { decideLine } from "./reading";
import { difference, finishedDocuments, linePlace, nextLine, openProjects, publicLine, publicScanObject, scanObject, sitting as readSitting,
  type Offer, type OfferedLine, type Side } from "./settle";
import { readTotals } from "./totals";

export const review = new Hono<AccountEnv>();
// Only the public offer and scan may show a visitor a reading. Disputes and
// science have their own sign-in cards and evidence checks.
review.use("*", async (c, next) => {
  const path = c.req.path;
  const visitor = !c.var.person;
  const publicView = c.req.method === "GET" && ["/review", "/review/line", "/review/scan"].includes(path);
  c.header("Cache-Control", "private, no-store");
  if (visitor && !publicView && !path.startsWith("/review/disputes") &&
    !(c.req.method === "GET" && path.startsWith("/review/science"))) {
    return reviewPage(c, <div class="state-card"><h1>Sign in to continue</h1><p>This page needs an account.</p>
      <a class="btn btn-primary" href="/sign-in?next=%2Freview">Sign in</a></div>);
  }
  await next();
  if (visitor && publicView) c.header("X-Robots-Tag", "noindex, nofollow");
  if (!visitor || path !== "/review/scan" || c.res.status !== 200) c.header("Cache-Control", "private, no-store");
});

function integer(value: unknown): number | null {
  return typeof value === "string" && /^\d+$/.test(value) && Number.isSafeInteger(Number(value)) ? Number(value) : null;
}

function sittingTime(value: string | undefined, at: number) {
  const time = integer(value);
  return time !== null && time > 0 && time <= at ? time : at;
}

function lineUrl(collection: string, sitting: number | string, skip: string[], document = "") {
  const query = new URLSearchParams({ collection, ...(document ? { document } : {}), sitting: String(sitting) });
  for (const id of skip.slice(-20)) query.append("skip", id);
  return "/review/line?" + query;
}

function publicLineUrl(collection: string, skip: string[] = [], document = "") {
  const query = new URLSearchParams(collection ? { collection } : {});
  if (document) query.set("document", document);
  for (const id of skip.slice(-20)) query.append("skip", id);
  return "/review/line" + (query.size ? "?" + query : "");
}

const format = (value: number | null) => value?.toLocaleString("en-US") ?? "–";
const rate = pointsPerUnit("settling");
type Timing = Awaited<ReturnType<typeof readSitting>>;
type Totals = Awaited<ReturnType<typeof readTotals>>;
type Frame = {
  collection: string; document: string; sitting: number; skip: string[]; state: "line" | "empty" | "end";
  projects: Awaited<ReturnType<typeof openProjects>>; totals: Totals; timing: Timing; signedOut: boolean;
};

async function frame(c: Context<AccountEnv>, state: Frame["state"], at: number): Promise<Frame> {
  const person = c.var.person?.id, sitting = sittingTime(c.req.query("sitting"), at);
  const [projects, totals, timing] = await Promise.all([
    openProjects(c.env.DB), readTotals(c.env.DB), person ? readSitting(c.env.DB, person, sitting)
      : Promise.resolve<Timing>({ controls: [], count: 0, points: 0 }),
  ]);
  // The last held answer can take the person to the empty state, too.
  const held = person && state !== "end" ? (c.req.queries("held") ?? []).filter(v => /^-?\d+$/.test(v)).slice(0, 20).length : 0;
  return { state, collection: c.req.query("collection") ?? "", document: reviewDocument(c.req.query("document")),
    sitting, skip: (c.req.queries("skip") ?? []).slice(-20), projects, totals, signedOut: !person,
    timing: { ...timing, count: timing.count + held } };
}

const queues = [
  ["/review", "Lines", "SETTLE", "lines_waiting"],
  ["/review/flags", "Translation flags", "TRANSLATION FLAG", "flags_waiting"],
  ["/review/disputes", "Disputes", "DISPUTE", "disputes_waiting"],
  ["/review/science", "Science decisions", "SCIENCE DECISION", "science_people_waiting"],
] as const;

type PageOptions = { f?: Frame; line?: OfferedLine; reference?: string; totals?: Totals; toast?: Child; status?: 200 | 404 | 422 };

export async function reviewPage(c: Context<AccountEnv>, content: Child, options: PageOptions = {}) {
  const { f, line, toast, status = 200 } = options;
  const signed = !!c.var.person, path = c.req.path;
  const queue = path.startsWith("/review/flag") ? 1 : path.startsWith("/review/disputes") ? 2 : path.startsWith("/review/science") ? 3 : 0;
  const totals = f?.totals ?? options.totals ?? await readTotals(c.env.DB);
  const report = signed && line?.scan_ok && line.scan_use === "shown";
  const chosen = c.req.query("theme"), dark = (chosen ?? cookieTheme(c)) === "dark";
  // The same cookie the header's switch and review.js write, so it stays readable to scripts.
  if (chosen === "dark" || chosen === "light") setCookie(c, "theme", chosen, { path: "/", maxAge: 31536000, sameSite: "Lax", secure: true });
  // A refused frame never links back to the evidence request.
  const toggle = new URL(path === "/review/science/frame" ? "/review/science" : c.req.url, c.req.url);
  toggle.searchParams.set("theme", dark ? "light" : "dark");
  const url = signed && f ? lineUrl(f.collection, f.sitting, f.skip, f.document) : undefined;
  const pause = f && lineUrl(f.collection, f.sitting, [], f.document).replace("/line?", "/done?");
  const ref = line ? reference(line) : { short: options.reference, full: options.reference };
  return c.html(html`<!DOCTYPE html>${
    <html lang="en" data-theme={dark ? "dark" : "light"}><head>
      <meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />
      <title>{queues[queue][1]} · Still Alone</title>
      <link rel="preload" href="/assets/fonts/v1/inter/inter-latin.woff2" as="font" type="font/woff2" crossorigin="anonymous" />
      <link rel="stylesheet" href="/assets/v6/tokens.css" />
      <link rel="stylesheet" href="/assets/v6/site.css" />
      <link rel="stylesheet" href="/assets/review/v7/review.css" />
      {queue === 2 && <link rel="stylesheet" href="/assets/disputes/v2/disputes.css" />}
      {queue === 3 && <link rel="stylesheet" href="/assets/science/v1/science.css" />}
      {f && <><script defer src="/assets/review/v7/review.js" />
        <script defer src="/assets/removals/v1/report.js" /></>}
    </head><body>
      <div id="rv" data-state={f?.state ?? ["gate", "flags", "disputes", "science"][queue]} data-u={url}
        data-undone="Undone. The line is back." data-lost="That answer was not recorded.">
        <div class="fb">
          <a class="fb-logo" href="/take-part" aria-label="Leave settling: back to Take part"><Logo /></a>
          <span class="fb-div" />
          <div class="kind"><button type="button" popovertarget="queues" aria-label={"Choose queue, " + queues[queue][1]}><b>{queues[queue][2]} ▾</b></button>
            {ref.short && <span class="ref" title={ref.full}>{ref.short}</span>}</div>
          <nav popover="auto" id="queues" aria-label="Queues">
            {queues.map(([href, label, , key], i) => <a href={href} aria-current={i === queue ? "page" : undefined}>{label} {(signed || f) && <span class="n">{format(totals.values[key])}</span>}</a>)}
          </nav>
          <div class="fb-r">
            {signed && f && <><span class="ctr" aria-live="polite" data-private><b id="s-n" data-f="n">{format(f.timing.count)}</b> <span class="w">settled</span></span>
              <a class="fbb" id="pause" href={pause} aria-keyshortcuts="P" aria-label="Pause" accesskey="p"><svg viewBox="0 0 16 16" aria-hidden="true"><rect x="4" y="3" width="2.6" height="10" rx="1" fill="currentColor"/><rect x="9.4" y="3" width="2.6" height="10" rx="1" fill="currentColor"/></svg><span class="lbl">Pause</span> <kbd>P</kbd></a></>}
            <button class="fbi" type="button" popovertarget="help" aria-label="Help and keys" aria-keyshortcuts="?"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01"/></svg></button>
            <a class="theme-btn" href={toggle.pathname + toggle.search} aria-label={dark ? "Light theme" : "Dark theme"}><svg class="sun" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="12" cy="12" r="4"></circle><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"></path></svg><svg class="moon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"></path></svg></a>
          </div>
        </div>
        <main id="main">{f ? content : <section class="wrap panel" id={queue === 2 ? "dispute-review" : queue === 3 ? "science" : "flags"}>{content}</section>}</main>
        <div id="help" popover="auto" class="help-pop" aria-label="Help">
          <h2>Three rules</h2><ol class="rules">{["The page is the authority: copy what is there, mistakes included.",
            "Nothing from knowledge: if it is cut off, it stays cut off.", "Not sure? Skip. A wrong answer costs more than no answer."].map((rule, i) =>
            <li>{rulePictures[i]}<p>{rule}</p></li>)}</ol>
          {f && <><h2>Keys</h2><dl class="keys"><dt><kbd>1</kbd><kbd>2</kbd></dt><dd>Reading A or B</dd><dt><kbd>N</kbd></dt><dd>Neither: correct the text in the box and keep the parts that are right</dd><dt><kbd>I</kbd></dt><dd>Can’t read it</dd><dt><kbd>S</kbd></dt><dd>Skip, no points</dd>{signed && <><dt><kbd>U</kbd></dt><dd>Undo, for 5 s</dd></>}<dt><kbd>↑</kbd><kbd>↓</kbd></dt><dd>Move the outline a line</dd><dt><kbd>Z</kbd></dt><dd>Zoom on the line</dd><dt><kbd>F</kbd></dt><dd>Can’t find the line</dd>{signed && <><dt><kbd>P</kbd></dt><dd>Pause</dd></>}</dl></>}
          {queue === 1 && <><h2>Keys</h2><p>Press them with your browser’s access key: Alt on Windows, Control and Option on a Mac.</p>
            <dl class="keys"><dt><kbd>1</kbd><kbd>2</kbd></dt><dd>English A or B</dd><dt><kbd>3</kbd></dt><dd>Arbiter’s English</dd><dt><kbd>T</kbd></dt><dd>Write English</dd><dt><kbd>S</kbd></dt><dd>Skip, no points</dd></dl>
            <p>Your choice is final when you submit it.</p></>}
          {report && <button type="button" popovertarget="scan-report">Report a problem with this scan</button>}
        </div>
        {report && <><link rel="stylesheet" href="/assets/removals/v2/removals.css" />
          <ReportDialog id="scan-report" reference={scanReference(line)} /></>}
      </div>
      <div id="toast">{f && signed ? <Toast c={c} f={f} /> : toast}</div>
    </body></html>
  }`, status);
}

const refusals: Record<string, string> = {
  already_settled: "Someone else settled the previous line.",
  own_work: "Your agents read this page. Someone else settles it.",
  changed: "The scan of this page changed after it was shown.",
  unavailable: "This page can no longer be settled.",
  project_paused: "This collection is paused.",
  bad_answer: "That answer was not recorded.",
  no_text: "The box was empty. Correct the text in the box. Keep the parts that are right.",
  decision_reused: "That answer was not recorded.",
  unknown_line: "That line does not exist.",
};

function Toast({ c, f }: { c: Context<AccountEnv>; f: Frame }) {
  const refused = c.req.query("refused"), done = c.req.query("done");
  if (refused && Object.hasOwn(refusals, refused)) return <div class="toast" data-refused={refused} role="status">
    {refusals[refused]}</div>;
  if (done === "settled" || done === "illegible" || done === "text") return <div class="toast" role="status">
    {done === "settled" ? "Settled" : done === "illegible" ? "Recorded as [illegible]" : "Your text was recorded"} · <b>+{rate}</b></div>;
  if (c.req.query("chosen") === "1") return <div class="toast" role="status">Lines now come from {f.projects.find(p => p.id === f.collection)?.title ?? "All open collections"}.</div>;
  return null;
}

const rulePictures = [html`<svg viewBox="0 0 300 140" aria-hidden="true"><rect x="28" y="38" width="118" height="64" rx="3" class="pp"/><rect x="28" y="38" width="118" height="64" rx="3" fill="none"/><text x="40" y="63" class="pk" font-size="13" style="white-space:pre">was recieved</text><text x="40" y="86" class="pk" font-size="13" opacity=".8">at 2140 hrs</text><line class="ul" x1="71.2" x2="133.6" y1="67.5" y2="67.5"/><path d="M156 70h23M174 65l5 5-5 5" style="stroke:var(--text-2)" stroke-width="1.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/><rect x="190" y="56" width="82" height="28" rx="6" style="fill:var(--surface);stroke:var(--action)" stroke-width="1.4"/><text x="231" y="74" text-anchor="middle" style="font-family:var(--type-font);fill:var(--text)" font-size="12">recieved</text></svg>`,
html`<svg viewBox="0 0 300 140" aria-hidden="true"><path d="M20 38H152L149 46 155 54 150 62 154 70 149 78 155 86 150 94 153 102H20z" class="pp"/><path d="M20 38H152L149 46 155 54 150 62 154 70 149 78 155 86 150 94 153 102H20z" fill="none"/><text x="30" y="63" class="pk" font-size="13">Maj. H. Quintan</text><text x="30" y="86" class="pk" font-size="13" opacity=".8">USAF, Project</text><path d="M161 56h17M173 51l5 5-5 5" style="stroke:var(--text-2)" stroke-width="1.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/><rect x="185" y="42" width="96" height="26" rx="6" style="fill:var(--surface);stroke:var(--action)" stroke-width="1.4"/><text x="233" y="59" text-anchor="middle" style="font-family:var(--type-font);fill:var(--text)" font-size="12">Quintan</text><rect x="185" y="76" width="96" height="26" rx="6" fill="none" style="stroke:var(--text-2)" stroke-width="1" stroke-dasharray="3 2"/><text x="233" y="93" text-anchor="middle" style="font-family:var(--type-font);fill:var(--text-2)" font-size="12" text-decoration="line-through">Quintanilla</text></svg>`,
html`<svg viewBox="0 0 300 140" aria-hidden="true"><path d="M150 37v78M132 115h36" fill="none" style="stroke:var(--text-2)" stroke-width="1.6" stroke-linecap="round"/><path d="M74.74 47.58L52.74 77.6M74.74 47.58L96.74 77.6M225.26 26.42L203.26 56.4M225.26 26.42L247.26 56.4" fill="none" style="stroke:var(--text-2)" stroke-width="1"/><path d="M52.74 77.6Q74.74 90.6 96.74 77.6Z" fill="none" style="stroke:var(--text-2)" stroke-width="1.2" stroke-linejoin="round"/><rect x="65.74" y="65.6" width="18" height="12" rx="1.5" style="fill:var(--text)" opacity=".8"/><path d="M203.26 56.4Q225.26 69.4 247.26 56.4Z" fill="none" style="stroke:var(--text-2)" stroke-width="1.2" stroke-dasharray="2 2" stroke-linejoin="round"/><line x1="74.74" y1="47.58" x2="225.26" y2="26.42" style="stroke:var(--text)" stroke-width="1.8" stroke-linecap="round"/><circle cx="150" cy="37" r="3" style="fill:var(--text)"/><text x="74.74" y="102" text-anchor="middle" style="font-family:var(--mono);fill:var(--text)" font-size="12">a wrong answer</text><text x="225.26" y="81" text-anchor="middle" style="font-family:var(--mono);fill:var(--text-2)" font-size="12">a skip</text></svg>`];

const queuePicture = html`<svg class="stack-art" viewBox="0 0 200 148" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false"><rect class="cb" width="200" height="148"/><path class="ci" stroke-width="1" d="M6 120.5H194"/><rect class="cw" x="16" y="56" width="26" height="64"/><rect class="ci" x="16" y="56" width="26" height="64" stroke-width=".6"/><rect class="cb" x="21" y="64" width="16" height="11"/><rect class="ci" x="21" y="64" width="16" height="11" stroke-width=".45"/><rect class="cif" x="24" y="82" width="10" height="1.6" opacity=".5"/><rect class="cif" x="25" y="108" width="8" height="4" rx="2" opacity=".3"/><rect class="cw" x="45" y="49" width="26" height="71"/><rect class="ci" x="45" y="49" width="26" height="71" stroke-width=".6"/><rect class="cb" x="50" y="57" width="16" height="11"/><rect class="ci" x="50" y="57" width="16" height="11" stroke-width=".45"/><rect class="cif" x="53" y="75" width="10" height="1.6" opacity=".5"/><rect class="cif" x="54" y="108" width="8" height="4" rx="2" opacity=".3"/><rect class="cw" x="74" y="42" width="26" height="78"/><rect class="ci" x="74" y="42" width="26" height="78" stroke-width=".6"/><rect class="cb" x="79" y="50" width="16" height="11"/><rect class="ci" x="79" y="50" width="16" height="11" stroke-width=".45"/><rect class="cif" x="82" y="68" width="10" height="1.6" opacity=".5"/><rect class="cif" x="83" y="108" width="8" height="4" rx="2" opacity=".3"/><rect class="cw" x="103" y="56" width="26" height="64"/><rect class="ci" x="103" y="56" width="26" height="64" stroke-width=".6"/><rect class="cb" x="108" y="64" width="16" height="11"/><rect class="ci" x="108" y="64" width="16" height="11" stroke-width=".45"/><rect class="cif" x="111" y="82" width="10" height="1.6" opacity=".5"/><rect class="cif" x="112" y="108" width="8" height="4" rx="2" opacity=".3"/><rect class="cw" x="132" y="49" width="26" height="71"/><rect class="ci" x="132" y="49" width="26" height="71" stroke-width=".6"/><rect class="cb" x="137" y="57" width="16" height="11"/><rect class="ci" x="137" y="57" width="16" height="11" stroke-width=".45"/><rect class="cif" x="140" y="75" width="10" height="1.6" opacity=".5"/><rect class="cif" x="141" y="108" width="8" height="4" rx="2" opacity=".3"/><rect class="cw" x="161" y="42" width="26" height="78"/><rect class="ci" x="161" y="42" width="26" height="78" stroke-width=".6"/><rect class="cb" x="166" y="50" width="16" height="11"/><rect class="ci" x="166" y="50" width="16" height="11" stroke-width=".45"/><rect class="cif" x="169" y="68" width="10" height="1.6" opacity=".5"/><rect class="cif" x="170" y="108" width="8" height="4" rx="2" opacity=".3"/><text class="cm-t" x="29" y="72.4" font-size="6.5" text-anchor="middle" font-weight="600">24</text></svg>`;

export const practiceLines = [
    { ref: "practice · p001 · l4", texts: ["arrived at 21.40 hrs and remained until 22.15", "arrived at 21.40 hrs and remained until 22.45"] as [string, string], readings: [<>arrived at 21.40 hrs and remained until 22.<mark>1</mark>5</>,
      <>arrived at 21.40 hrs and remained until 22.<mark>4</mark>5</>],
      answer: "The page says 22.15. Reading A copied it; reading B did not." },
    { ref: "practice · p001 · l9", texts: ["the object was seen by the the pilot", "the object was seen by the pilot"] as [string, string], readings: [<>the object was seen by the <mark>the </mark>pilot</>,
      <>the object was seen by the <mark title="nothing here">‸</mark>pilot</>],
      answer: "The page repeats “the”. Copy what is there, mistakes included: reading A." },
    { ref: "practice · p001 · l14", texts: ["reported to Wing Commander Hal", "reported to Wing Commander Hall"] as [string, string], readings: [<>reported to Wing Commander Hal<mark title="nothing here">‸</mark></>,
      <>reported to Wing Commander Hal<mark>l</mark></>],
      answer: "The page is cut off after “Hal”. Nothing from knowledge: reading A. If you could not tell, Skip would also have been right." },
].map(example => ({ ...example, right: "a" as const, why: example.answer }));

function Reading({ side, other, fragment = false, spanOnly = false }: { side: Side; other: Side; fragment?: boolean; spanOnly?: boolean }) {
  const span = spanOnly ? side.span.trim() : side.span;
  if (!span || (!span.trim() && other.span.trim())) return <span class="note">Nothing here</span>;
  const { prefix, suffix, changed } = difference(span, spanOnly ? other.span.trim() : other.span);
  const mark = /^\s+$/.test(span) ? <mark><span aria-label={/[\r\n]/.test(span) ? "line break" : "space"}>{/[\r\n]/.test(span) ? "⏎" : "␣"}</span></mark>
    : <>{prefix}<mark>{changed || <span title="nothing here">‸</span>}</mark>{suffix}</>;
  return <>{fragment && "…"}{!spanOnly && (fragment ? Array.from(side.before).slice(-6).join("") : side.before)}{mark}
    {!spanOnly && (fragment ? Array.from(side.after).slice(0, 5).join("") : side.after)}{fragment && "…"}</>;
}

function reference(line: OfferedLine) {
  const page = "p" + String(line.holder_page).padStart(3, "0"), number = "l" + line.line_number;
  return { short: `${line.file} · ${page} · ${number}`, full: `${line.file} · ${line.document.split("/").at(-1)} · ${page} · ${number}` };
}

function scanReference(line: OfferedLine) {
  const file = line.file.startsWith(line.collection + "/") ? line.file : line.collection + "/" + line.file;
  return `${file} · ${line.document.split("/").at(-1)} · p${String(line.holder_page).padStart(3, "0")}`;
}

export function ZoomIcon() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5M11 8.5v5M8.5 11h5" /></svg>;
}

export function PageIcon() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h8l4 4v14H6z" /><path d="M8.5 13h7" stroke-width="2.6" opacity=".5" /><path d="M8.5 9h5M8.5 17h7" stroke-linecap="round" /></svg>;
}

function Loupe({ line, scan }: { line: OfferedLine; scan: string }) {
  const { line_number: n, line_count: count } = line;
  const full = line.scan_read_sha256 && line.scan_page_sha256
    ? "/review/scan?page=" + encodeURIComponent(line.page) + "&v=" + encodeURIComponent(line.scan_sha256 ?? "") : undefined;
  // Five adjacent targets select a crop by CSS without requesting another image.
  const places = [-2, -1, 0, 1, 2].map(step => n + step).filter(i => i > 0 && i <= count);
  return <figure class="loupe">
    <div class="glass">
      {places.map(i => <span class="target" id={"zoom-" + i} data-step={i - n} />)}
      <div id="scan" class="band-v"><img src={scan} data-full={full} alt="Page scan" fetchpriority="high" /></div>
      <span class="tag"><span>1.5×</span><span>3×</span></span>
    </div>
    <figcaption class="lcap est-cap">
      {line.lookFor && <p class="match">Look for: <span class="m-tx">{line.lookFor}</span></p>}
      <p class="est-l"><svg viewBox="0 0 16 10" aria-hidden="true"><rect x="1" y="1" width="14" height="8" rx="1.5" /></svg>
        <span>{line.placed ? "Estimated place" : "Rough estimate"} · line {n} of {count} · move with ↑ ↓</span></p>
      <div class="band-ctl">
        {[-1, 1].map(step => <button class="mv" type="button" data-mv={step} aria-keyshortcuts={step < 0 ? "ArrowUp" : "ArrowDown"}
          aria-label={"Move the outline " + (step < 0 ? "up" : "down") + " one line"}>
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d={step < 0 ? "M8 13V3M4 7l4-4 4 4" : "M8 3v10M4 9l4 4 4-4"} /></svg></button>)}
        <span id="offset" aria-live="polite">at the estimate</span>
        <button class="zb" type="button" id="zoom" aria-keyshortcuts="Z" aria-pressed="false"><ZoomIcon />
          <span>Zoom on this line</span><span>Back to band</span> <kbd>Z</kbd></button>
      </div>
      <div class="no-script">Zoom on this line {places.map(i => <a id={i === n ? "zoom-link" : undefined} href={"#zoom-" + i}
        aria-label={i === n ? "Zoom on this line" : "Zoom on line " + i}>{i}</a>)}<a href="#main">Back to band</a></div>
    </figcaption>
  </figure>;
}

function LineReadings(props: { line: OfferedLine; signedOut?: boolean }) {
  const { line, signedOut = false } = props;
  const readable = line.a.span.trim() === "[illegible]" ? line.b : line.a;
  const unreadable = readable === line.a ? line.b : line.a;
  const chip = line.kind === "word" && [line.a, line.b].every(side => side.span.trim() && Array.from(side.span.trim()).length <= 6);
  return <>
    {line.kind === "punct" && <div class="pline"><input class="sr-only" type="radio" name="show" id="show-a" checked /><input class="sr-only" type="radio" name="show" id="show-b" />
      <span class="tx la"><Reading side={line.a} other={line.b} /></span><span class="tx lb"><Reading side={line.b} other={line.a} /></span>
      <div class="seg" role="group" aria-label="Show reading"><label for="show-a">Show A</label><label for="show-b">Show B</label></div></div>}
    <div class={line.kind === "punct" ? "readings two" : "readings"} role="group" aria-label="The two readings">
      {(["a", "b"] as const).map((answer, i) => <button class={"reading" + (line.kind === "punct" ? " frag frag-" + answer : "")} type={signedOut ? "button" : "submit"} name={signedOut ? undefined : "answer"} value={signedOut ? undefined : answer}
        popovertarget={signedOut ? "signin" : undefined}
        aria-keyshortcuts={String(i + 1)} data-t={signedOut ? undefined : `Settled · <b>+${rate}</b>`} formnovalidate={!signedOut}>
        <span class="tg">{answer.toUpperCase()}</span>
        {chip && <span class="chip" aria-hidden="true"><Reading side={line[answer]} other={line[answer === "a" ? "b" : "a"]} spanOnly /></span>}
        <span class="tx">{line.kind === "illegible" ? <><small>Reading {answer.toUpperCase()}</small>
          {line[answer].span.trim() === "[illegible]" ? "It is not readable" : <>I can read it: <Reading side={line[answer]} other={line[answer === "a" ? "b" : "a"]} spanOnly /></>}</>
          : <Reading side={line[answer]} other={line[answer === "a" ? "b" : "a"]} fragment={line.kind === "punct"} />}</span>
        <svg class="ok" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>{!signedOut && <kbd>{i + 1}</kbd>}
      </button>)}
    </div>
    {line.kind === "illegible" && <p class="readable-line"><Reading side={readable} other={unreadable} /></p>}
  </>;
}

function RobertsonPanel({ line, f, served_at, scan }: { line: OfferedLine; f: Frame; served_at: number; scan: string }) {
  const skipUrl = f.signedOut ? publicLineUrl(f.collection, [...f.skip, line.id], f.document) : lineUrl(f.collection, f.sitting, [...f.skip, line.id], f.document);
  const signin = "/sign-in?next=" + encodeURIComponent(publicLineUrl("", [], f.document || line.document));
  const shown = line.scan_ok && line.scan_use === "shown";
  const country = collectionArt(line.collection)?.country;
  const page = `Page ${line.holder_page} of ${line.page_count}`;
  const diff = difference(line.a.span.trim(), line.b.span.trim());
  const singleLetter = /^\p{L}$/u;
  return <div class="split" data-line={line.line_number} data-count={line.line_count}
    style={`--f:${linePlace(line.line_number, line.line_count)};--count:${line.line_count}`}>
    <div class="lbox">
      <div class="lbox-cap"><p class="mono">{page}</p><p>{country && country + " · "}{line.title}</p></div>
      {shown ? <><div class="paper"><img src={scan} alt={page} /><i class="est-mk" /></div>
        <p class="lbox-foot mono">Click a line, or use ↑ ↓, to move the outline</p></> :
        !line.scan_ok ? <p>The scan for this page is unavailable.</p> :
        <div><p>This page's scan is on the holder's site.</p><a href={line.holder_url!} rel="noopener noreferrer" target="_blank">Open page {line.holder_page} there</a></div>}
    </div>
    <div class="rcol" data-private>
      {shown && <Loupe line={line} scan={scan} />}
      <div class="ask small"><h1>Which does the page show?</h1>
        {singleLetter.test(diff.changed) && singleLetter.test(diff.other) && <p>The readings differ in one letter.</p>}</div>
    {f.signedOut ? <>
      <LineReadings line={line} signedOut />
      <div popover="auto" id="signin" class="toast" role="status"><span>Sign in to review this document.</span><a class="btn btn-sm" href={signin}>Sign in</a></div>
      <div class="signbox"><a class="btn btn-primary" href={signin}>Sign in to review this document</a><a class="qb" href={skipUrl}>Next line</a></div>
    </> : line.scan_ok ? <form method="post" action="/review/line" id="decide">
      <input type="hidden" name="line" value={line.id} /><input type="hidden" name="decision" value={randomId(16)} />
      <input type="hidden" name="scan" value={line.scan_sha256 ?? ""} /><input type="hidden" name="served_at" value={served_at} />
      <input type="hidden" name="sitting" value={f.sitting} /><input type="hidden" name="delay" value="0" />
      <input type="hidden" name="collection" value={f.collection} />{f.document && <input type="hidden" name="document" value={f.document} />}
      {f.skip.map(id => <input type="hidden" name="skip" value={id} />)}
      <LineReadings line={line} />
      <input type="checkbox" class="sr-only" id="neither" aria-keyshortcuts="N" />
      <div class="qrow"><label class="qb" for="neither">Neither <kbd>N</kbd></label>
        <button class="qb" type="submit" name="answer" value="illegible" aria-keyshortcuts="I" formnovalidate data-t={`Recorded as [illegible] · <b>+${rate}</b>`}>Can't read it <kbd>I</kbd></button>
        <a class="qb" id="skip" href={skipUrl} aria-keyshortcuts="S" data-t="Skipped. The line goes to someone else.">Skip <kbd>S</kbd></a></div>
      <div class="edit"><label for="text">Correct the text in the box. Keep the parts that are right. <span>· pre-filled with reading A</span></label>
        <textarea id="text" name="text" rows={2} spellcheck={false}>{line.a.span.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, "")}</textarea>
        <div class="edit-row"><button class="btn btn-quiet btn-sm qk ins" type="button" id="ins-i">[illegible]</button><button class="btn btn-quiet btn-sm qk ins" type="button" id="ins-q">[?word?]</button>
          <p class="no-script">Gap marks: <code>[illegible]</code> <code>[?word?]</code></p><span class="sp" />
          <button class="btn btn-quiet btn-sm" type="reset">Cancel</button><button class="btn btn-primary btn-sm" type="submit" name="answer" value="text" data-t={`Your text was recorded · <b>+${rate}</b>`}>Save this line</button></div>
      </div>
    </form> : <div class="qrow"><a class="qb" id="skip" href={skipUrl} aria-keyshortcuts="S" data-t="Skipped. The line goes to someone else.">Skip <kbd>S</kbd></a></div>}
    {!f.signedOut && <a class="qb qb-find" id="find" href={skipUrl} aria-keyshortcuts="F" data-t="Sent back. It never counts against you.">
      <span class="qf">Can't find this line on the page<small>Sends it back. It never counts against you.</small></span><kbd>F</kbd></a>}
    <p class="dprog">Line {line.progress.place} of {line.progress.total} waiting in this document</p>
    </div>
  </div>;
}

async function showLine(c: Context<AccountEnv>) {
  const at = now(), collection = c.req.query("collection") ?? "", skip = (c.req.queries("skip") ?? []).slice(-20);
  const document = reviewDocument(c.req.query("document"));
  let picked: Offer, f: Frame;
  if (c.var.person) {
    picked = await nextLine(c.env.DB, c.env.SCANS, c.var.person.id, { collection: collection || null, skip, document });
    f = await frame(c, picked.state === "line" ? "line" : "empty", at);
  } else {
    // A visitor's frame reads nothing that depends on the offer, so both run in the same round.
    const [publicOffer, visitorFrame] = await Promise.all([
      publicLine(c.env.DB, c.env.SCANS, collection || null, skip, document), frame(c, "line", at)]);
    picked = publicOffer;
    f = { ...visitorFrame, state: picked.state === "line" ? "line" : "empty" };
  }
  const offer = picked;
  if (offer.state === "line") {
    const line = offer.line, scan = "/review/scan?page=" + encodeURIComponent(line.page)
      + (line.scan_page_sha256 ? "&size=page" : "") + "&v=" + encodeURIComponent(line.scan_page_sha256 || line.scan_sha256 || "");
    return reviewPage(c, <RobertsonPanel line={line} f={f} served_at={at} scan={scan} />, { f, line });
  }
  const third = f.totals.values[collection ? "lines_third_check:" + collection : "lines_third_check"];
  const title = f.projects.find(project => project.id === collection)?.title;
  const repair = offer.state === "empty" && offer.withheld.length > 0;
  const next = planned.find(project => project.kind === "checking" && project.stamp === "In preparation");
  const art = next && scienceArt[next.id];
  const reason = repair ? "Some lines are waiting for repair." : offer.state === "own_work" ? "The lines waiting here are on pages your agents read. Someone else settles them."
    : document ? "No lines are waiting in this document." : skip.length ? "You have reached the end of this selection."
    : third && third > 0 ? `${title ? title + " has no lines" : "No collection has lines"} for a person yet: ${format(third)} ${third === 1 ? "is" : "are"} waiting for a third check by an agent.`
    : "They appear when two agent readings differ and a third agent cannot settle them.";
  return reviewPage(c, <div class="split">
    <div class="lbox lbox-art"><div class="lbox-cap"><p class="mono">Queue for you</p><p>Lines, translation flags, disputes, science decisions</p></div>
      {queuePicture}</div>
    <div class="rcol calm-r">
      <link rel="stylesheet" href={drawingStyles} /><div class="calm-lamp"><LampLooking /></div>
      <h1 class="calm-h">No lines are waiting for you.</h1><p class="calm-p">{reason}</p>
      <p class="calm-s">{f.projects.length} {f.projects.length === 1 ? "collection is" : "collections are"} open for reading.</p>
      {repair && <a href={f.signedOut ? publicLineUrl(collection, [...skip, ...offer.withheld], document) : lineUrl(collection, f.sitting, [...skip, ...offer.withheld], document)}>Try other lines</a>}
      {!f.signedOut && queues.slice(1).map(([href, label, , key]) => (f.totals.values[key] ?? 0) > 0 && <a href={href}>{label}</a>)}
      <div class="btns"><a class="btn btn-primary" href="/take-part#practice">Three practice lines</a><a class="btn btn-quiet" href="/take-part">Back to Take part</a></div>
      {next && art && <article class="soon"><ArtDefs /><div class="soon-art"><svg viewBox={art.viewBox} preserveAspectRatio="xMidYMid slice" aria-hidden="true">{raw(art.body)}</svg></div>
        <div class="soon-b"><span class="stamp">{next.stamp}</span><h2>{next.title}</h2><p>{next.opener}</p>
          {figure(next) && <p class="den">{figure(next)}</p>}</div></article>}
    </div>
  </div>, { f });
}
review.get("/", showLine);
review.get("/line", showLine);

review.post("/line", ...postGuards, async c => {
  const fields = await c.req.parseBody({ all: true });
  const { answer, decision, line, scan, text } = fields;
  const served_at = integer(fields.served_at), sitting = integer(fields.sitting);
  const collection = typeof fields.collection === "string" ? fields.collection : "";
  const document = reviewDocument(fields.document);
  const skips = Array.isArray(fields.skip) ? fields.skip : [fields.skip];
  const skip = skips.filter((value): value is string => typeof value === "string").slice(-20);
  const next = lineUrl(collection, sitting ?? now(), skip, document);
  const refuse = (reason: string) => c.redirect(next + "&refused=" + reason, 303);
  if ((answer !== "a" && answer !== "b" && answer !== "text" && answer !== "illegible")
    || typeof decision !== "string" || !/^[A-Za-z0-9_-]{22}$/.test(decision)
    || typeof line !== "string" || !line || typeof scan !== "string"
    || served_at === null || sitting === null || typeof fields.delay !== "string" || !/^[0-5]$/.test(fields.delay)
    || (answer === "text" && typeof text !== "string")) return refuse("bad_answer");
  if (answer === "text" && !(text as string).trim()) return refuse("no_text");
  try {
    const result = await decideLine(c.env.DB, {
      line, decision, person: c.var.person!.id,
      answer: answer === "illegible" || answer === "text" ? "text" : answer,
      text: answer === "illegible" ? "[illegible]" : answer === "text" ? text as string : undefined,
      review: { control: answer, scan: scan === "" ? null : scan, sitting, served_at, delay: Number(fields.delay) as 0 | 1 | 2 | 3 | 4 | 5 },
    });
    // The script already fetched its next line; a successful POST must not run the offer again.
    const mode = c.req.header("Sec-Fetch-Mode");
    if (result.status === "settled" && mode !== undefined && mode !== "navigate") return c.body(null, 204);
    return result.status === "settled" ? c.redirect(next + "&done=" + (answer === "a" || answer === "b" ? "settled" : answer), 303) : refuse(result.reason);
  } catch (error) {
    if (error instanceof TypeError && error.message === "bad_answer") return refuse("bad_answer");
    throw error;
  }
});

review.get("/scan", async c => {
  c.header("Cache-Control", "private, no-store");
  const page = c.req.query("page") ?? "", v = c.req.query("v") ?? "";
  const dispute = c.req.query("dispute"), size = c.req.query("size") === "page" ? "page" : undefined;
  const key = dispute ? c.var.person ? await disputeScanObject(c.env.DB, c.var.person.id, dispute, page, v, c.req.query("lang") ?? "", size) : null
    : c.var.person ? await scanObject(c.env.DB, c.var.person.id, page, v, size) : await publicScanObject(c.env.DB, page, v, size);
  if (!key) return c.notFound();
  const object = await c.env.SCANS.get(key);
  if (!object || object.customMetadata?.sha256 !== v) {
    await object?.body.cancel();
    return c.notFound();
  }
  return c.body(object.body, 200, { "Content-Type": object.httpMetadata?.contentType ?? "application/octet-stream",
    "Cache-Control": c.var.person ? "private, no-store" : "private, max-age=86400",
    ...(!c.var.person ? { Vary: "Cookie" } : {}), "X-Content-Type-Options": "nosniff" });
});

review.get("/done", async c => {
  const f = await frame(c, "end", now());
  const documents = await finishedDocuments(c.env.DB, c.var.person!.id, f.sitting);
  const { count, points, controls } = f.timing;
  const chosen = controls.filter(control => control === "a" || control === "b").length;
  return reviewPage(c, <div class="end" data-private>
    <p class="eyebrow">This session</p>
    <h1 class="big"><span class="mono">{format(count)}</span> settled <i>·</i> <span class="mono">{format(points)}</span> points</h1>
    <p class="bars-k">{format(chosen)} {chosen === 1 ? "reading" : "readings"} chosen · {controls.filter(c => c === "text").length} written · {controls.filter(c => c === "illegible").length} can't read</p>
    <div class="btns"><a class="btn btn-primary" href={lineUrl(f.collection, f.sitting, [], f.document)}>Next line</a>
      <a class="btn btn-quiet" href="/take-part">Back to Take part</a></div>
    <div class="end-docs"><h2>Documents this session helped finish</h2>
      {documents.length ? <ul class="fin">{documents.map(id => <li><span class="mono">{id}</span></li>)}</ul> : <p>None yet.</p>}</div>
  </div>, { f });
});

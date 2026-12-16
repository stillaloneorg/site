import { Hono, type Context } from "hono";
import { html, raw } from "hono/html";
import type { Child } from "hono/jsx";
import { postGuards } from "../accounts/routes";
import { now, randomId, requirePerson, reviewDocument, type AccountEnv } from "../accounts/session";
import { Card } from "../design/components";
import { cookieTheme, Shell } from "../design/shell";
import { disputeScanObject } from "../disputes/read";
import { placing } from "../rankings/board";
import { ReportDialog } from "../removals/report";
import { pointsPerUnit } from "./accept";
import { decideLine } from "./reading";
import { finishedDocuments, linePlace, nextLine, openProjects, ownLines, publicLine, publicScanObject, scanObject, sitting as readSitting, unreadPages,
  type Offer, type OfferedLine, type OwnLines, type Side } from "./settle";
import { readTotals } from "./totals";

export const review = new Hono<AccountEnv>();
// The application's session middleware has loaded the optional person before Review.
review.use("*", async (c, next) => {
  c.header("Cache-Control", "private, no-store");
  if (c.req.path === "/review/disputes" || c.req.path.startsWith("/review/disputes/")) {
    await next();
    c.header("Cache-Control", "private, no-store");
    return;
  }
  if (c.req.method === "GET" && (["/review", "/review/line", "/review/scan"].includes(c.req.path)
    || c.req.path === "/review/science" || c.req.path.startsWith("/review/science/"))) {
    await next();
    if (!c.var.person && c.req.path !== "/review") {
      c.header("X-Robots-Tag", "noindex, nofollow");
      // A visitor's browser may keep a scan it was shown (owner decision P204, 2026-12-04); never a shared cache, never a signed-in person.
      if (c.req.path !== "/review/scan" || c.res.status !== 200) c.header("Cache-Control", "private, no-store");
    }
    return;
  }
  return requirePerson(c, next);
});

// Flags share the Review frame and figures, with immediate, script-free decisions.
export async function reviewPage(c: Context<AccountEnv>, content: Child, toast?: Child, status: 200 | 404 | 422 = 200,
  science?: { rail: Child; right?: Child; totals: Awaited<ReturnType<typeof readTotals>> }, totals?: Awaited<ReturnType<typeof readTotals>>) {
  return renderReview(c, await figures(c, now(), science?.totals ?? totals), content, undefined, undefined, toast, status, science);
}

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
type Frame = {
  collection: string; document: string; sitting: number; skip: string[]; state: "start" | "line" | "empty" | "end";
  projects: Awaited<ReturnType<typeof openProjects>>; totals: Awaited<ReturnType<typeof readTotals>>;
  timing: Timing; rank: string; own: OwnLines; held: number; signedOut: boolean;
};

function median(seconds: number[]) {
  const sorted = [...seconds].sort((a, b) => a - b), middle = (sorted.length - 1) / 2;
  return sorted.length ? Number(((sorted[Math.floor(middle)] + sorted[Math.ceil(middle)]) / 2).toFixed(1)) : null;
}

function heldSeconds(values: string[]) {
  return values.filter(value => /^-?\d+$/.test(value) && Number.isInteger(Number(value)))
    .slice(0, 20).map(value => Math.min(3600, Math.max(0, Number(value))));
}

function ordinal(place: number) {
  const last = place % 100;
  return place + (last >= 11 && last <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[place % 10] ?? "th");
}

type Figures = Pick<Frame, "totals" | "rank">;

async function figures(c: Context<AccountEnv>, at: number, publication?: Awaited<ReturnType<typeof readTotals>>): Promise<Figures> {
  const [totals, rank] = await Promise.all([
    publication ? Promise.resolve(publication) : readTotals(c.env.DB),
    c.var.person ? placing(c.env.DB, { person: c.var.person.id, period: "month", collection: null, at }).then(result =>
      result.status === "no_place" || result.status === "placed" && !result.boards.settling ? "No place yet"
        : result.status === "placed" ? ordinal(result.boards.settling!.place) : "–").catch(() => "–") : Promise.resolve(""),
  ]);
  return { totals, rank };
}

async function frame(c: Context<AccountEnv>, state: Frame["state"], at: number): Promise<Frame> {
  const collection = c.req.query("collection") ?? "", person = c.var.person?.id;
  const document = reviewDocument(c.req.query("document"));
  const sitting = sittingTime(c.req.query("sitting"), at), skip = (c.req.queries("skip") ?? []).slice(-20);
  const [projects, { totals, rank }, timing, ownCount] = await Promise.all([
    openProjects(c.env.DB), figures(c, at), person ? readSitting(c.env.DB, person, sitting)
      : Promise.resolve<Timing>({ seconds: [], median: null, count: 0, points: 0 }),
    person ? ownLines(c.env.DB, person, collection || null, document) : Promise.resolve<OwnLines>({ here: 0, by: {} }),
  ]);
  const held = person && state === "line" ? heldSeconds(c.req.queries("held") ?? []) : [];
  const seconds = [...timing.seconds, ...held];
  return { state, collection, document, sitting, skip, projects, totals, rank, signedOut: !person, own: ownCount, held: held.length,
    timing: { seconds, median: median(seconds), count: timing.count + held.length, points: timing.points + held.length * rate } };
}

// The lines this person can take: the minute total without the lines of their own agents' pages (none for a visitor).
// The total can be a minute older than the own lines, so the difference stops at zero.
function count(f: Frame, collection: string) {
  const total = collection ? f.totals.as_of === null ? null : f.totals.values["lines_waiting:" + collection] ?? 0
    : f.totals.values.lines_waiting;
  const own = collection ? f.own.by[collection] ?? 0 : Object.values(f.own.by).reduce((sum, n) => sum + n, 0);
  return total === null ? null : Math.max(0, total - own);
}

function orderedProjects(f: Frame) {
  return [...f.projects].sort((a, b) => (count(f, b.id) ?? 0) - (count(f, a.id) ?? 0) || a.title.localeCompare(b.title, "en"));
}

function Keys({ full = false }: { full?: boolean }) {
  const words = full ? ["Choose reading A or B", "Neither: write the highlighted part yourself",
    "Can't read it: records [illegible]", "Skip: no points, someone else gets the line",
    "Undo the last answer, for 5 seconds", "Zoom the scan in or out", "Pause the session"]
    : ["Reading A or B", "Neither: write it", "Can't read it", "Skip, no points", "Undo, for 5 seconds", "Zoom the scan"];
  return <dl class="keys">{words.map((word, i) => <><dt>{(i === 0 ? ["1", "2"] : [["N", "I", "S", "U", "Z", "P"][i - 1]]).map(key => <kbd>{key}</kbd>)}</dt><dd>{word}</dd></>)}</dl>;
}

function Bars({ seconds, median }: Timing) {
  const times = seconds.slice(-20), width = 248 / 20;
  const y = (s: number) => 56 - Math.max(3, Math.min(16, s) / 16 * 44);
  return <svg class="spk" id="spk" data-f="spk" data-s={times.join(",")} viewBox="0 0 248 56" preserveAspectRatio="none"
    role="img" aria-label="Seconds spent on each line this session">
    {times.map((s, i) => <rect class={i === times.length - 1 ? "b last" : "b"} x={(i * width + 1).toFixed(1)}
      y={y(s).toFixed(1)} width={(width - 2).toFixed(1)} height={(56 - y(s)).toFixed(1)} rx="1" />)}
    {median !== null && <line class="md" x1="0" x2="248" y1={y(median).toFixed(1)} y2={y(median).toFixed(1)} />}
  </svg>;
}

function Rail({ f }: { f: Frame }) {
  const scopeUrl = (id: string) => f.signedOut ? publicLineUrl(id, [], f.document) : f.state === "line" ? lineUrl(id, f.sitting, [], f.document) + "&chosen=1"
    : f.state === "start" ? "/review?" + new URLSearchParams({ collection: id, ...(f.document ? { document: f.document } : {}) })
      : f.state === "end" ? "/review/done?" + new URLSearchParams({ collection: id, ...(f.document ? { document: f.document } : {}), sitting: String(f.sitting) })
        : lineUrl(id, f.sitting, [], f.document);
  const rows = [{ id: "", title: "All open collections", holder: "The server picks the next line" }, ...orderedProjects(f)];
  return <aside class="st-left" aria-label="Queue and session"><h2 class="sr-only">Queue and session</h2>
    <div class="sbox" id="take"><h3>Take lines from <span>{rate} pts a line</span></h3>
      <div class="wq">{rows.map(project => <a class="wbar" href={scopeUrl(project.id)} aria-current={project.id === f.collection ? "true" : undefined}>
        <span class="lb"><b>{project.title}</b><small>{project.holder}</small></span><span class="v">{format(count(f, project.id))}</span>
        {count(f, project.id) !== null && count(f, "") !== null && <span class="tr"><i
          style={"width:" + Math.min(100, (count(f, project.id) ?? 0) / (count(f, "") || 1) * 100).toFixed(1) + "%"} /></span>}
      </a>)}</div>
    </div>
    {!f.signedOut && <><div class="sbox"><h3>This session <span id="s-med" data-f="med">{f.timing.median !== null && `median ${f.timing.median} s a line`}</span></h3>
      <div class="sess-fig"><b id="s-n" data-f="n">{format(f.timing.count)}</b><span>lines settled · <span class="mono" id="s-p" data-f="p">{format(f.timing.points)}</span> pts</span></div>
      <Bars {...f.timing} />
      {f.own.here > 0 && <p class="own"><b>{format(f.own.here)}</b>{f.own.here === 1 ? " line from your agents' pages is not shown to you; it goes to someone else."
        : " lines from your agents' pages are not shown to you; they go to someone else."}</p>}
    </div>
    <div class="sbox"><h3>Keys</h3><Keys /></div></>}
  </aside>;
}

function Shortcuts() {
  return <div popover="auto" id="shortcuts" class="overlay keys-card" role="dialog" aria-label="Keyboard shortcuts">
    <div class="ovl-h"><h2>Keyboard shortcuts</h2><button type="button" class="ib" popovertarget="shortcuts" popovertargetaction="hide" autofocus aria-label="Close">×</button></div>
    <div class="ovl-b"><Keys full /></div>
  </div>;
}

const refusals: Record<string, string> = {
  already_settled: "Someone settled this line first. Here is the next one.",
  own_work: "Your agents read this page. Someone else settles it.",
  changed: "The scan of this page changed after it was shown.",
  unavailable: "This page can no longer be settled.",
  project_paused: "This collection is paused.",
  bad_answer: "That answer was not recorded.",
  no_text: "Write the highlighted part before you send it.",
  decision_reused: "That answer was not recorded.",
  unknown_line: "That line does not exist.",
};

function Toast({ c, f }: { c: Context<AccountEnv>; f: Frame }) {
  const refused = c.req.query("refused"), done = c.req.query("done");
  if (refused && Object.hasOwn(refusals, refused)) return <div class="toast" data-refused={refused} role="status">
    {refused === "already_settled" && f.state !== "line" ? refusals[refused].split(" Here")[0] : refusals[refused]}</div>;
  if (done === "settled" || done === "illegible" || done === "text") return <div class="toast" role="status">
    {done === "settled" ? "Settled" : done === "illegible" ? "Recorded as [illegible]" : "Your text was recorded"} · <b>+{rate}</b></div>;
  if (c.req.query("chosen") === "1") return <div class="toast" role="status">Lines now come from {f.projects.find(p => p.id === f.collection)?.title ?? "All open collections"}.</div>;
  return null;
}

function settlePage(c: Context<AccountEnv>, f: Frame, content: Child, right?: Child) {
  return renderReview(c, f, content, right, f);
}

function renderReview(c: Context<AccountEnv>, f: Figures, content: Child, right?: Child,
  settle?: Frame, toast?: Child, status: 200 | 404 | 422 = 200, science?: { rail: Child; right?: Child }) {
  const person = c.var.person, disputes = c.req.path === "/review/disputes" || c.req.path.startsWith("/review/disputes/"), flags = !settle;
  return c.html(html`<!DOCTYPE html>${
    <Shell title="Review" current="Review" theme={cookieTheme(c)} user={person && { handle: "@" + person.handle, points: person.points + (settle?.held ?? 0) * rate }}>
      <link rel="stylesheet" href="/assets/review/v5/review.css" />
      {disputes && <link rel="stylesheet" href="/assets/disputes/v1/disputes.css" />}
      {science && <link rel="stylesheet" href="/assets/science/v1/science.css" />}
      {!flags && <script defer src="/assets/review/v5/review.js" />}
      <div id="rv" class={person ? "review-frame" : "review-frame pub"} data-state={settle?.state ?? (science ? "science" : "flags")} data-held={settle?.held || undefined}
        data-u={person && settle ? lineUrl(settle.collection, settle.sitting, settle.skip, settle.document) : undefined} data-undone="Undone. The line is back." data-lost="That answer was not recorded.">
        <div class="wrap"><div class="rv-top"><div class="rv-head"><h1>Review</h1>
          <p class="rv-sub">Where a person decides what the agents could not settle. Lines from your own agents' pages are never offered to you.</p></div>
          {(person || !disputes) && <div class="rv-fig" aria-label="Waiting for people">
            <div><span>Lines waiting</span><b id="f-wait" data-f="w">{format(f.totals.values.lines_waiting)}</b></div>
            <div><span>Settled today, everyone</span><b data-f="today">{format(f.totals.values.lines_settled_today)}</b></div>
            {person && <div><span>Your rank in settling</span><b data-f="rank">{f.rank}</b></div>}
            <div><span>Science decisions waiting</span><b>{f.totals.values.science_people_waiting?.toLocaleString("en-US") ?? "—"}</b>
              {f.totals.values.science_people_waiting == null && <small>Not available right now</small>}</div>
          </div>}</div>
          <nav class="tabs" aria-label="Review"><a class="tab" href="/review" aria-current={flags ? undefined : "page"}>Settle {(person || !disputes) && <span class="n" id="pill" data-f="pill">{format(f.totals.values.lines_waiting)}</span>}</a>
            <a class="tab" href="/review/flags" aria-current={flags && !disputes && !science ? "page" : undefined}>Translation flags {person && <span class="n">{format(f.totals.values.flags_waiting)}</span>}</a>
            <a class="tab" href="/review/disputes" aria-current={disputes ? "page" : undefined}>Disputes {person && <span class="n">{format(f.totals.values.disputes_waiting)}</span>}</a>
            <a class="tab" href="/review/science" aria-current={science ? "page" : undefined}>Science decisions {(person || !disputes) && <span class="n">{f.totals.values.science_people_waiting?.toLocaleString("en-US") ?? "—"}</span>}</a></nav>
          <script>{html`if(matchMedia("(max-width:820px)").matches)document.querySelector('.tabs [aria-current="page"]')?.scrollIntoView({block:"nearest",inline:"nearest"});`}</script>
        </div>
        {flags ? <section class="wrap panel" id={disputes ? "dispute-review" : "flags"}>{science ? <div class="st">{science.rail}<div class="st-main">{content}</div><aside class="st-right">{science.right}</aside></div> : content}</section>
          : <section class="wrap panel" id="settle"><div class="st"><Rail f={settle!} /><div class="st-main">{content}</div><aside class="st-right">{right}</aside></div></section>}
        {!flags && person && <Shortcuts />}
      </div>
      <div id="toast">{flags ? toast : person ? <Toast c={c} f={settle!} /> : undefined}</div>
    </Shell>
  }`, status);
}

const rulePictures = [html`<svg viewBox="0 0 300 140" aria-hidden="true"><rect x="28" y="38" width="118" height="64" rx="3" class="pp"/><rect x="28" y="38" width="118" height="64" rx="3" filter="url(#grain)" opacity=".5"/><text x="40" y="63" class="pk" font-size="13" style="white-space:pre">was recieved</text><text x="40" y="86" class="pk" font-size="13" opacity=".8">at 2140 hrs</text><line class="ul" x1="71.2" x2="133.6" y1="67.5" y2="67.5"/><path d="M156 70h23M174 65l5 5-5 5" style="stroke:var(--text-2)" stroke-width="1.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/><rect x="190" y="56" width="82" height="28" rx="6" style="fill:var(--surface);stroke:var(--action)" stroke-width="1.4"/><text x="231" y="74" text-anchor="middle" style="font-family:var(--type-font);fill:var(--text)" font-size="12">recieved</text></svg>`,
html`<svg viewBox="0 0 300 140" aria-hidden="true"><path d="M20 38H152L149 46 155 54 150 62 154 70 149 78 155 86 150 94 153 102H20z" class="pp"/><path d="M20 38H152L149 46 155 54 150 62 154 70 149 78 155 86 150 94 153 102H20z" filter="url(#grain)" opacity=".5"/><text x="30" y="63" class="pk" font-size="13">Maj. H. Quintan</text><text x="30" y="86" class="pk" font-size="13" opacity=".8">USAF, Project</text><path d="M161 56h17M173 51l5 5-5 5" style="stroke:var(--text-2)" stroke-width="1.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/><rect x="185" y="42" width="96" height="26" rx="6" style="fill:var(--surface);stroke:var(--action)" stroke-width="1.4"/><text x="233" y="59" text-anchor="middle" style="font-family:var(--type-font);fill:var(--text)" font-size="12">Quintan</text><rect x="185" y="76" width="96" height="26" rx="6" fill="none" style="stroke:var(--text-2)" stroke-width="1" stroke-dasharray="3 2"/><text x="233" y="93" text-anchor="middle" style="font-family:var(--type-font);fill:var(--text-2)" font-size="12" text-decoration="line-through">Quintanilla</text></svg>`,
html`<svg viewBox="0 0 300 140" aria-hidden="true"><path d="M150 37v78M132 115h36" fill="none" style="stroke:var(--text-2)" stroke-width="1.6" stroke-linecap="round"/><path d="M74.74 47.58L52.74 77.6M74.74 47.58L96.74 77.6M225.26 26.42L203.26 56.4M225.26 26.42L247.26 56.4" fill="none" style="stroke:var(--text-2)" stroke-width="1"/><path d="M52.74 77.6Q74.74 90.6 96.74 77.6Z" fill="none" style="stroke:var(--text-2)" stroke-width="1.2" stroke-linejoin="round"/><rect x="65.74" y="65.6" width="18" height="12" rx="1.5" style="fill:var(--text)" opacity=".8"/><path d="M203.26 56.4Q225.26 69.4 247.26 56.4Z" fill="none" style="stroke:var(--text-2)" stroke-width="1.2" stroke-dasharray="2 2" stroke-linejoin="round"/><line x1="74.74" y1="47.58" x2="225.26" y2="26.42" style="stroke:var(--text)" stroke-width="1.8" stroke-linecap="round"/><circle cx="150" cy="37" r="3" style="fill:var(--text)"/><text x="74.74" y="102" text-anchor="middle" style="font-family:var(--mono);fill:var(--text)" font-size="12">a wrong answer</text><text x="225.26" y="81" text-anchor="middle" style="font-family:var(--mono);fill:var(--text-2)" font-size="12">a skip</text></svg>`];

export function RuleCards({ pictures = rulePictures }: { pictures?: Child[] } = {}) {
  return <div class="rule-cards">{["The page is the authority: copy what is there, mistakes included.",
      "Nothing from knowledge: if it is cut off, it stays cut off.", "Not sure? Skip. A wrong answer costs more than no answer."].map((rule, i) =>
      <div class="rule">{pictures[i]}<span class="n">{i + 1} of 3</span><p>{rule}</p></div>)}</div>;
}

review.get("/", async c => {
  const f = await frame(c, "start", now());
  return settlePage(c, f, <div class="stage"><svg width="0" height="0" class="filters" aria-hidden="true" focusable="false"><defs>{html`<filter id="grain" x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="1.05" numOctaves="2" seed="7" stitchTiles="stitch" result="n"/>
      <feColorMatrix in="n" type="matrix" values="0 0 0 0 .32  0 0 0 0 .25  0 0 0 0 .13  0 0 0 .7 -.25"/>
    </filter>`}</defs></svg>
    <h2 class="rules-h">Three rules, once per session</h2>
    <p class="rules-sub">About ten seconds a line. One person decides each line, so care matters more than speed.</p>
    <RuleCards />
    {f.signedOut && <Practice />}
    <div class="rules-go">{f.signedOut ? <><a class="btn btn-primary btn-lg" href={f.document ? "/sign-in?next=" + encodeURIComponent(publicLineUrl("", [], f.document)) : "/sign-in?next=/review"}>Sign in to settle lines</a>
      <a class="btn btn-quiet" href={publicLineUrl("", [], f.document)}>Look at a waiting line</a></>
      : <a class="btn btn-primary btn-lg" href={"/review/line?" + new URLSearchParams({ collection: f.collection, ...(f.document ? { document: f.document } : {}) })}>Start settling</a>}</div>
  </div>);
});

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

export type PracticeLine = (typeof practiceLines)[number];

function Practice() {
  return <section class="prac" aria-labelledby="pracH"><h3 id="pracH">Three practice lines</h3><p>Made-up lines. Decide, then open the answer.</p>
    {practiceLines.map(example => <div class="prac-ex"><span class="ref">{example.ref}</span><div class="readings">
      {example.readings.map((text, i) => <div class="reading"><span class="tg">{"AB"[i]}</span><span class="tx">{text}</span></div>)}
    </div><details class="hint"><summary><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3.5L10.5 8 6 12.5" /></svg>The answer</summary><p class="hv">{example.answer}</p></details></div>)}
  </section>;
}

function Reading({ side, other, fragment = false, spanOnly = false }: { side: Side; other: Side; fragment?: boolean; spanOnly?: boolean }) {
  const span = spanOnly ? side.span.trim() : side.span;
  if (!span || (!span.trim() && other.span.trim())) return <span class="note">Nothing here</span>;
  const a = Array.from(span), b = Array.from(spanOnly ? other.span.trim() : other.span);
  let start = 0, end = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  while (end < a.length - start && end < b.length - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  const changed = a.slice(start, a.length - end).join("");
  const mark = /^\s+$/.test(span) ? <mark><span aria-label={/[\r\n]/.test(span) ? "line break" : "space"}>{/[\r\n]/.test(span) ? "⏎" : "␣"}</span></mark>
    : <>{a.slice(0, start).join("")}<mark>{changed || <span title="nothing here">‸</span>}</mark>{a.slice(a.length - end).join("")}</>;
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

function Topbar({ f, line }: { f: Frame; line?: OfferedLine }) {
  const emptyRef = `${f.collection || "All open collections"} · 0 lines waiting`;
  const ref = line ? reference(line) : { short: emptyRef, full: emptyRef };
  const report = !f.signedOut && line?.scan_ok && line.scan_use === "shown";
  return <><div class="tbar"><a class="ib" href={f.signedOut ? "/review" : "/dashboard"} aria-label={f.signedOut ? "Back to Review" : "Back to the dashboard"}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg></a>
    <div class="tb-ref"><span class="mono" title={ref.full}><span class="ref-wide">{ref.short}</span><span class="ref-small">{ref.short.length > 26 ? ref.short.slice(0, 7) + "…" + ref.short.slice(-17) : ref.short}</span></span>
      <span class="coll">{line?.title ?? f.projects.find(p => p.id === f.collection)?.title}</span></div>
    {!f.signedOut && <><span class="counter" aria-live="polite"><b id="c-n" data-f="cn">{format(f.timing.count)}</b> settled · <b id="c-p" data-f="cp">{format(f.timing.points)}</b> pts
      {f.held > 0 && <span class="plus" aria-hidden="true">+{rate}</span>}</span>
    <button class="ib" type="button" popovertarget="more" aria-label="More">⋯</button>
    <div class="dd" popover="auto" id="more"><a id="pause" href={"/review/done?" + new URLSearchParams({ collection: f.collection, ...(f.document ? { document: f.document } : {}), sitting: String(f.sitting) })} autofocus aria-keyshortcuts="P">Pause <kbd>P</kbd></a>
      <a href="#take" id="chg">Change collection</a><button type="button" popovertarget="shortcuts" aria-keyshortcuts="?">Keyboard shortcuts <kbd>?</kbd></button>
      {report && <button type="button" popovertarget="scan-report">Report a problem with this scan</button>}</div></>}
  </div>
    {report && <><link rel="stylesheet" href="/assets/removals/v2/removals.css" />
      <script defer src="/assets/removals/v1/report.js" />
      <ReportDialog id="scan-report" reference={scanReference(line)} /></>}
  </>;
}

export function ZoomIcon() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5M11 8.5v5M8.5 11h5" /></svg>;
}

export function PageIcon() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h8l4 4v14H6z" /><path d="M8.5 13h7" stroke-width="2.6" opacity=".5" /><path d="M8.5 9h5M8.5 17h7" stroke-linecap="round" /></svg>;
}

const position = (line: OfferedLine) => "--f:" + linePlace(line.line_number, line.line_count).toFixed(3);

// The frame opens on the strip around the estimated place, marked with a band, or on the whole page when the place is uncertain.
// The stylesheet and the script put the band within the page's margins: 7% of its height at the top and at the foot.
function ScanFrame({ line, scan }: { line: OfferedLine; scan: string }) {
  const tag = `Scan · p${String(line.holder_page).padStart(3, "0")} · line ${line.line_number}${line.placed ? "" : " · place uncertain"}`;
  const full = line.scan_read_sha256 && line.scan_page_sha256
    ? "/review/scan?page=" + encodeURIComponent(line.page) + "&v=" + encodeURIComponent(line.scan_sha256 ?? "") : undefined;
  return <div class={line.scan_ok && line.scan_use === "shown" ? "scan" : "scan unavailable"}>
    <span class="scan-tag">{tag}</span>
    {!line.scan_ok ? <p>The scan for this page is unavailable.</p> : line.scan_use === "holder_link" ?
      <div><p>This page's scan is on the holder's site.</p><a href={line.holder_url!} rel="noopener noreferrer" target="_blank">Open page {line.holder_page} there</a></div> : <>
        <div class={line.placed ? "scan-vp" : "scan-vp whole"} id="scan" style={position(line)}><div class="pg"><img src={scan} data-full={full} alt="Page scan" fetchpriority="high" />{line.placed && <i />}</div></div>
        <span class="scan-hint">Double-click to zoom</span><div class="scan-tools">
          <a class="tool" id="zoom-link" href={full ?? scan} aria-label="Zoom"><ZoomIcon /><span class="tl">Zoom</span></a>
          <button class="tool" type="button" id="zoom" aria-keyshortcuts="Z" aria-pressed="false" aria-label="Zoom"><ZoomIcon /><span class="tl">Zoom</span> <kbd>Z</kbd></button>
          <button class="tool" type="button" popovertarget="whole" aria-label="Whole page"><PageIcon /><span class="tl">Whole page</span></button>
        </div></>}
  </div>;
}

function PagePreview({ line, scan }: { line: OfferedLine; scan: string }) {
  return <><button class="thumb" type="button" popovertarget="whole" style={position(line)} aria-label="Open the whole page"><img src={scan} alt="" />{line.placed && <i />}</button>
    <div class="thumb-cap"><span>Page {line.holder_page} of {line.page_count}</span><span class="mono">line {line.line_number}</span></div>
    <div popover="auto" id="whole" class="overlay" role="dialog" aria-label="Whole page"><div class="ovl-h"><div><h2>Whole page</h2><p>{reference(line).full}</p></div>
      <button class="ib" type="button" popovertarget="whole" popovertargetaction="hide" autofocus aria-label="Close">×</button></div>
      <div class="ovl-b"><div class="whole-image" style={position(line)}><img src={scan} alt="Page scan" loading="lazy" />{line.placed && <><i /><span class="line-tag">l{line.line_number}</span></>}</div></div>
    </div></>;
}

// The example path is presentation only: it accepts no scan, form or decision state.
export function LineReadings(props: { line: OfferedLine; signedOut?: boolean } | { example: PracticeLine }) {
  if ("example" in props) return <div class="reads readings" role="group" aria-label="The two readings">
    {props.example.readings.map((text, i) => <button class="rb reading" type="button" data-k={i}>
      <span class="tg">{"AB"[i]}</span><span class="tx">{raw(text.toString().replaceAll('<mark title="nothing here">', '<mark class="gap" title="nothing here">'))}</span>
      <svg class="ok" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg><kbd>{i + 1}</kbd>
    </button>)}
  </div>;
  const { line, signedOut = false } = props;
  const readable = line.a.span.trim() === "[illegible]" ? line.b : line.a;
  const unreadable = readable === line.a ? line.b : line.a;
  return <>
    {line.kind === "punct" && <div class="pline"><input class="sr-only" type="radio" name="show" id="show-a" checked /><input class="sr-only" type="radio" name="show" id="show-b" />
      <span class="tx la"><Reading side={line.a} other={line.b} /></span><span class="tx lb"><Reading side={line.b} other={line.a} /></span>
      <div class="seg" role="group" aria-label="Show reading"><label for="show-a">Show A</label><label for="show-b">Show B</label></div></div>}
    <div class={line.kind === "punct" ? "readings two" : "readings"} role="group" aria-label="The two readings">
      {(["a", "b"] as const).map((answer, i) => <button class={"reading" + (line.kind === "punct" ? " frag frag-" + answer : "")} type={signedOut ? "button" : "submit"} name={signedOut ? undefined : "answer"} value={signedOut ? undefined : answer}
        popovertarget={signedOut ? "signin" : undefined}
        aria-keyshortcuts={String(i + 1)} data-t={signedOut ? undefined : `Settled · <b>+${rate}</b>`} formnovalidate={!signedOut}>
        <span class="tg">{answer.toUpperCase()}</span><span class="tx">{line.kind === "illegible" ? <><small>Reading {answer.toUpperCase()}</small>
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
  const signin = "/sign-in?next=" + encodeURIComponent(f.document ? publicLineUrl("", [], f.document)
    : "/review/line?" + new URLSearchParams({ collection: line.collection }));
  return <><Topbar f={f} line={line} /><div class="stage" id="stage">
    <ScanFrame line={line} scan={scan} />
    {f.signedOut ? <>
      <LineReadings line={line} signedOut />
      <div popover="auto" id="signin" class="toast" role="status"><span>Sign in to settle this line.</span><a class="btn btn-sm" href={signin}>Sign in</a></div>
      <div class="signbox qrow"><a class="btn btn-primary" href={signin}>Sign in to settle this line</a><a class="qb" href={skipUrl}>Next line</a></div>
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
      <div class="edit"><label for="text">Write the highlighted part as the page shows it <span>· pre-filled with reading A</span></label>
        <textarea id="text" name="text" rows={2} spellcheck={false}>{line.a.span.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, "")}</textarea>
        <div class="edit-row"><button class="btn btn-quiet btn-sm qk ins" type="button" id="ins-i">[illegible]</button><button class="btn btn-quiet btn-sm qk ins" type="button" id="ins-q">[?word?]</button>
          <p class="no-script">Gap marks: <code>[illegible]</code> <code>[?word?]</code></p><span class="sp" />
          <button class="btn btn-quiet btn-sm" type="reset">Cancel</button><button class="btn btn-primary btn-sm" type="submit" name="answer" value="text" data-t={`Your text was recorded · <b>+${rate}</b>`}>Save this line</button></div>
      </div>
    </form> : <div class="qrow"><a class="qb" id="skip" href={skipUrl} aria-keyshortcuts="S" data-t="Skipped. The line goes to someone else.">Skip <kbd>S</kbd></a></div>}
    <div class="dprog"><span>Line {line.progress.place} of {line.progress.total} waiting in this document</span><span class="segs" aria-hidden="true">
      {Array.from({ length: line.progress.total }, (_, i) => <i class={i + 1 < line.progress.place ? "done" : i + 1 === line.progress.place ? "cur" : ""} />)}</span></div>
  </div></>;
}

function Shelf({ pages, capped, third }: { pages: number | null; capped: boolean; third: number | null }) {
  return <svg class="ill" viewBox="0 0 320 120" overflow="visible" aria-hidden="true"><rect class="shelf" x="40" y="70" width="240" height="10" rx="2" />
    {[60, 118, 176].map(x => <rect x={x} y="30" width="44" height="40" rx="3" fill="none" style="stroke:var(--text-2)" stroke-dasharray="3 3" />)}
    <text x="160" y="104" text-anchor="middle" style="font-family:var(--mono);fill:var(--text-2)" font-size="12">0 lines waiting · {third !== null && third > 0 ? `${format(third)} waiting for a third check` : <>{capped ? "1,000+" : format(pages)} {pages === 1 ? "page" : "pages"} to read first</>}</text></svg>;
}

review.get("/line", async c => {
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
  const offer = picked; // A const, so the `repair` test below narrows it.
  if (offer.state === "line") {
    const line = offer.line, scan = "/review/scan?page=" + encodeURIComponent(line.page)
      + (line.scan_page_sha256 ? "&size=page" : "") + "&v=" + encodeURIComponent(line.scan_page_sha256 || line.scan_sha256 || "");
    return settlePage(c, f, <RobertsonPanel line={line} f={f} served_at={at} scan={scan} />,
      line.scan_ok && line.scan_use === "shown" ? <PagePreview line={line} scan={scan} /> : undefined);
  }
  const empty = count(f, collection) === 0;
  const third = (collection ? f.totals.values["lines_third_check:" + collection] : f.totals.values.lines_third_check) ?? null;
  const chosenTitle = f.projects.find(project => project.id === collection)?.title;
  const other = orderedProjects(f).find(project => project.id !== collection && (count(f, project.id) ?? 0) > 0);
  const repair = offer.state === "empty" && offer.withheld.length > 0;
  const own = offer.state === "own_work";
  const shelf = !document && empty && !own && !repair;
  const pages = shelf ? collection ? await unreadPages(c.env.DB, collection) : f.totals.values.pages_unread ?? null : null;
  const heading = repair ? "Some lines are waiting for repair." : document ? "Nothing waiting here." : own || empty ? "Nothing waiting here." : "Nothing is waiting here for you now.";
  return settlePage(c, f, <>{empty && !own && !repair && <Topbar f={f} />}<div class="state-card stage">
    {shelf && <Shelf pages={pages} capped={!!collection && pages === 1001} third={third} />}<h2>{heading}</h2>
    {own ? <p>The lines waiting here are on pages your agents read. Someone else settles them.</p> : document && !repair ? <p>No lines are waiting in this document.</p> : document ? null : empty && !repair && <p>
      {third !== null && third > 0 ? `${chosenTitle ? `${chosenTitle} has no lines` : "No collection has lines"} for a person yet: ${format(third)} ${third === 1 ? "is" : "are"} waiting for a third check by an agent.`
        : other ? `${chosenTitle ?? "All open collections"} has no lines for a person yet: agents are still reading them.`
          : chosenTitle ? `${chosenTitle} has no lines for a person yet: agents are still reading them.`
            : "No collection has lines for a person yet: agents are still reading them."}
      {other && <> {format(count(f, other.id))} lines wait in {other.title}.</>}</p>}
    <div class="btns">{repair ? <a class="btn btn-primary" href={f.signedOut ? publicLineUrl(collection, [...skip, ...offer.withheld], document) : lineUrl(collection, f.sitting, [...skip, ...offer.withheld], document)}>Try other lines</a>
      : <>{!document && empty && other && !own && <a class="btn btn-primary" href={f.signedOut ? publicLineUrl(other.id) : lineUrl(other.id, f.sitting, [])}>Switch to {other.title}</a>}{!f.signedOut && <a class="btn btn-quiet" href="/dashboard">Back to the dashboard</a>}</>}</div>
  </div></>);
});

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
  return settlePage(c, f, <div class="state-card stage"><h2>Session paused</h2><p>Thank you. Here is what this stretch did.</p>
    <dl class="sum"><div><dt>Lines settled</dt><dd>{format(f.timing.count)}</dd></div><div><dt>Points</dt><dd>{format(f.timing.points)}</dd></div>
      <div><dt>Median per line</dt><dd>{f.timing.median === null ? "–" : f.timing.median + " s"}</dd></div></dl>
    {documents.length > 0 && <><h3 class="finished-heading">Documents this session helped finish</h3><ul class="fin">{documents.map(id => <li><span class="mono">{id}</span></li>)}</ul></>}
    <p class="come-back">Come back tomorrow: <b class="mono">{format(f.totals.values.lines_waiting)}</b> are still waiting.</p>
    <div class="btns"><a class="btn btn-primary" href={lineUrl(f.collection, f.sitting, [], f.document)}>Resume</a><a class="btn btn-quiet" href="/dashboard">Back to the dashboard</a></div>
  </div>);
});

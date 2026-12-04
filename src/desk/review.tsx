import { Hono, type Context } from "hono";
import { html } from "hono/html";
import type { Child } from "hono/jsx";
import { postGuards } from "../accounts/routes";
import { now, randomId, requirePerson, type AccountEnv } from "../accounts/session";
import { Card, Notice, Readout } from "../design/components";
import { cookieTheme, Shell } from "../design/shell";
import { pointsPerUnit } from "./accept";
import { decideLine } from "./reading";
import { nextLine, openProjects, scanObject, sitting as readSitting, type OfferedLine, type Side } from "./settle";
import { readTotals } from "./totals";

export const review = new Hono<AccountEnv>();
review.use("*", requirePerson);

export function reviewPage(c: Context<AccountEnv>, content: Child, script = false) {
  const person = c.var.person!;
  return c.html(html`<!DOCTYPE html>${
    <Shell title="Review" current="Review" theme={cookieTheme(c)} user={{ handle: "@" + person.handle, points: person.points }}>
      <link rel="stylesheet" href="/assets/review/v1/review.css" />
      {script && <script defer src="/assets/review/v1/review.js" />}
      <div class="wrap review-page"><h1>Review</h1>{content}</div>
    </Shell>
  }`);
}

function sittingTime(value: string | undefined, at: number) {
  const time = integer(value);
  return time !== null && time > 0 && time <= at ? time : at;
}

function integer(value: unknown): number | null {
  return typeof value === "string" && /^\d+$/.test(value) && Number.isSafeInteger(Number(value)) ? Number(value) : null;
}

function lineUrl(collection: string, sitting: number | string, skip: string[]) {
  const query = new URLSearchParams({ collection, sitting: String(sitting) });
  for (const id of skip.slice(-20)) query.append("skip", id);
  return "/review/line?" + query;
}

function Timing({ median, count }: Awaited<ReturnType<typeof readSitting>>) {
  return <Readout label="Timing" value={median === null ? "No lines settled in this sitting"
    : `This sitting: median ${median} s a line, ${count} ${count === 1 ? "line" : "lines"}`} detail="" />;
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

async function waiting(db: D1Database) {
  const { values } = await readTotals(db, ["lines_waiting"]);
  return <Readout label="Lines waiting" value={values.lines_waiting?.toLocaleString("en-US") ?? "–"} detail="Across all collections." />;
}

review.get("/", async c => {
  const projects = await openProjects(c.env.DB);
  const { values } = await readTotals(c.env.DB, ["lines_waiting", "flags_waiting"]);
  return reviewPage(c, <>
    <div class="rule-cards">
      <div class="rule"><p>The page is the authority: copy what is there, mistakes included.</p></div>
      <div class="rule"><p>Nothing from knowledge: if it is cut off, it stays cut off.</p></div>
      <div class="rule"><p>Not sure? Skip. A wrong answer costs more than no answer.</p></div>
    </div>
    <Readout label="Lines waiting" value={values.lines_waiting?.toLocaleString("en-US") ?? "–"} detail="Across all collections." />
    <p>Translation flags waiting: {values.flags_waiting?.toLocaleString("en-US") ?? "–"} <a href="/review/flags">Decide translation flags</a></p>
    <form method="get" action="/review/line" class="review-start">
      <label for="collection">Collection</label>
      <select name="collection" id="collection">
        <option value="">All open collections</option>
        {projects.map(project => <option value={project.id}>{project.title}</option>)}
      </select>
      <button class="btn btn-primary" type="submit">Start settling</button>
    </form>
  </>);
});

function Reading({ side }: { side: Side }) {
  return <>{side.before}<mark>{!side.span ? <span aria-label="nothing here">^ nothing here</span>
    : /^\s+$/.test(side.span) ? /[\r\n]/.test(side.span) ? <span aria-label="line break">⏎</span>
      : <span aria-label="space">␣</span> : side.span}</mark>{side.after}</>;
}

function RobertsonPanel({ line, collection, sitting, served_at, skip, timing }: {
  line: OfferedLine; collection: string; sitting: number; served_at: number; skip: string[];
  timing: Awaited<ReturnType<typeof readSitting>>;
}) {
  const scan = "/review/scan?page=" + encodeURIComponent(line.page) + "&v=" + encodeURIComponent(line.scan_sha256 ?? "");
  const skipUrl = lineUrl(collection, sitting, [...skip, line.id]);
  return <>
    <div class="review-bar">
      <div class="review-reference"><b>{line.title}</b><span>{line.page}</span><span>{line.document}</span>
        <span>line {line.line_number} of reading A</span></div>
      <Timing {...timing} />
    </div>
    {line.scan_ok ? <>
      {line.scan_use === "shown" ? <>
        <div class="scan" id="scan"><img src={scan} alt="Page scan" /></div>
        <div class="quiet-row"><a id="zoom-link" href={scan}>Zoom</a><button type="button" id="zoom" hidden>Zoom</button></div>
      </> : <p><a href={line.holder_url!} rel="noopener noreferrer" target="_blank">Holder page {line.holder_page}</a></p>}
      <form method="post" action="/review/line" id="decide">
        <input type="hidden" name="line" value={line.id} />
        <input type="hidden" name="decision" value={randomId(16)} />
        <input type="hidden" name="scan" value={line.scan_sha256 ?? ""} />
        <input type="hidden" name="served_at" value={served_at} />
        <input type="hidden" name="sitting" value={sitting} />
        <input type="hidden" name="delay" id="delay" value="0" />
        <input type="hidden" name="collection" value={collection} />
        {skip.map(id => <input type="hidden" name="skip" value={id} />)}
        <input type="hidden" name="answer" id="held" disabled />
        <div class="readings">
          <button class="reading" type="submit" name="answer" value="a" id="answer-a" data-name="Reading A" formnovalidate><span class="reading-tag">A</span>
            <span class="reading-text"><small>Reading A</small><Reading side={line.a} /></span></button>
          <button class="reading" type="submit" name="answer" value="b" id="answer-b" data-name="Reading B" formnovalidate><span class="reading-tag">B</span>
            <span class="reading-text"><small>Reading B</small><Reading side={line.b} /></span></button>
        </div>
        <p>Choose the reading that matches the page; the highlighted part is where they differ.</p>
        <div class="quiet-row">
          <details class="neither" id="neither"><summary>Neither</summary>
            <div class="editor"><label for="text">Write the highlighted part as the page shows it <span>· pre-filled with reading A</span></label>
              <textarea name="text" id="text" required>{line.a.span.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, "")}</textarea>
              <p>Gap marks: <code>[illegible]</code> <code>[?word?]</code></p>
              <p id="inserts" hidden><button class="btn btn-quiet btn-sm" type="button" id="ins-i">[illegible]</button> <button class="btn btn-quiet btn-sm" type="button" id="ins-q">[?…?]</button></p>
              <button class="btn btn-primary" type="submit" name="answer" value="text" data-name="your text">Record text</button>
            </div>
          </details>
          <button type="submit" name="answer" value="illegible" id="answer-i" data-name="[illegible]" formnovalidate>Can't read it</button>
          <a id="skip" href={skipUrl}>Skip</a>
        </div>
        <ul class="review-prompts">
          <li>Choose reading A or B</li>
          <li>Neither: write the highlighted part yourself</li>
          <li>Can't read it: records [illegible]</li>
          <li>Skip: no points, someone else gets the line</li>
        </ul>
        <dl class="keys" id="keys" hidden>
          <dt><kbd>1</kbd><kbd>2</kbd></dt><dd>Reading A or B</dd>
          <dt><kbd>N</kbd></dt><dd>Neither: write it</dd>
          <dt><kbd>I</kbd></dt><dd>Can't read it</dd>
          <dt><kbd>S</kbd></dt><dd>Skip, no points</dd>
          <dt><kbd>U</kbd></dt><dd>Undo, for 5 seconds</dd>
          <dt><kbd>Z</kbd></dt><dd>Zoom the scan</dd>
        </dl>
        <div id="undo" hidden role="status"><Notice kind="tinted">Sending <span id="held-name"></span> in 5 s. <button type="button" id="undo-button">Undo</button></Notice></div>
      </form>
    </> : <><Notice kind="quiet">The scan for this page is unavailable.</Notice><a id="skip" href={skipUrl}>Skip</a></>}
    <p class="review-stop"><a id="stop" href={"/review/done?" + new URLSearchParams({ collection, sitting: String(sitting) })}>Stop for now</a></p>
  </>;
}

review.get("/line", async c => {
  const at = now(), sitting = sittingTime(c.req.query("sitting"), at);
  const collection = c.req.query("collection") ?? "", skip = (c.req.queries("skip") ?? []).slice(-20);
  const offer = await nextLine(c.env.DB, c.env.SCANS, c.var.person!.id, { collection: collection || null, skip });
  const done = c.req.query("done"), refused = c.req.query("refused");
  const notice = refused && Object.hasOwn(refusals, refused) ? refusals[refused] : null;
  return reviewPage(c, <>
    {notice ? <Notice kind="quiet">{refused === "already_settled" && offer.state !== "line" ? notice.split(" Here")[0] : notice}</Notice>
      : done === "settled" && <Notice kind="tinted">Recorded. +{pointsPerUnit("settling")}</Notice>}
    {offer.state === "line" ? <RobertsonPanel line={offer.line} collection={collection} sitting={sitting}
      served_at={at} skip={skip} timing={await readSitting(c.env.DB, c.var.person!.id, sitting)} />
      : offer.state === "own_work" ? <Card title="The lines waiting here are on pages your agents read. Someone else settles them."
        text="" href="/review" action="Back to Review" />
        : <>{offer.withheld.length ? <Card title="Some lines are waiting for repair." text=""
          href={lineUrl(collection, sitting, [...skip, ...offer.withheld])} action="Try other lines" />
          : <Card title="Nothing is waiting here for you now." text="" href="/review" action="Back to Review" />}{await waiting(c.env.DB)}</>}
  </>, offer.state === "line");
});

review.post("/line", ...postGuards, async c => {
  const fields = await c.req.parseBody({ all: true });
  const { answer, decision, line, scan, text } = fields;
  const served_at = integer(fields.served_at), sitting = integer(fields.sitting);
  const collection = typeof fields.collection === "string" ? fields.collection : "";
  const skips = Array.isArray(fields.skip) ? fields.skip : [fields.skip];
  const skip = skips.filter((value): value is string => typeof value === "string").slice(-20);
  const next = lineUrl(collection, sitting ?? now(), skip);
  const refuse = (reason: string) => c.redirect(next + "&refused=" + reason, 303);
  if ((answer !== "a" && answer !== "b" && answer !== "text" && answer !== "illegible")
    || typeof decision !== "string" || !/^[A-Za-z0-9_-]{22}$/.test(decision)
    || typeof line !== "string" || !line || typeof scan !== "string"
    || served_at === null || sitting === null || (fields.delay !== "0" && fields.delay !== "5")
    || (answer === "text" && typeof text !== "string")) return refuse("bad_answer");
  if (answer === "text" && !(text as string).trim()) return refuse("no_text");
  try {
    const result = await decideLine(c.env.DB, {
      line, decision, person: c.var.person!.id,
      answer: answer === "illegible" || answer === "text" ? "text" : answer,
      text: answer === "illegible" ? "[illegible]" : answer === "text" ? text as string : undefined,
      review: { control: answer, scan: scan === "" ? null : scan, sitting, served_at, delay: fields.delay === "5" ? 5 : 0 },
    });
    // The script already fetched its next line; a successful POST must not run the offer again.
    const mode = c.req.header("Sec-Fetch-Mode");
    if (result.status === "settled" && mode !== undefined && mode !== "navigate") return c.body(null, 204);
    return result.status === "settled" ? c.redirect(next + "&done=settled", 303) : refuse(result.reason);
  } catch (error) {
    if (error instanceof TypeError && error.message === "bad_answer") return refuse("bad_answer");
    throw error;
  }
});

review.get("/scan", async c => {
  c.header("Cache-Control", "private, no-store");
  const page = c.req.query("page") ?? "", v = c.req.query("v") ?? "";
  const key = await scanObject(c.env.DB, c.var.person!.id, page, v);
  if (!key) return c.notFound();
  const object = await c.env.SCANS.get(key);
  if (!object || object.customMetadata?.sha256 !== v) {
    await object?.body.cancel();
    return c.notFound();
  }
  return c.body(object.body, 200, { "Content-Type": object.httpMetadata?.contentType ?? "application/octet-stream",
    "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" });
});

review.get("/done", async c => {
  const sitting = sittingTime(c.req.query("sitting"), now());
  const collection = c.req.query("collection") ?? "";
  const timing = await readSitting(c.env.DB, c.var.person!.id, sitting);
  return reviewPage(c, <>
    <h2>Stop for now</h2><Timing {...timing} /><p>{timing.points} points</p>
    <p><a href={lineUrl(collection, sitting, [])}>Resume</a></p><p><a href="/dashboard">Back to the dashboard</a></p>
  </>);
});

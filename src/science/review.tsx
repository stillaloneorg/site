import type { Context, Hono } from "hono";
import type { Child } from "hono/jsx";
import { postGuards } from "../accounts/routes";
import { hash, now, readCookie, type AccountEnv } from "../accounts/session";
import { pointsPerUnit } from "../desk/accept";
import { languages } from "../desk/flags";
import { reviewPage } from "../desk/review";
import { readTotals } from "../desk/totals";
import { write } from "../desk/write";
import type { ScienceBatch, ScienceFrame, ScienceImage } from "./batch";
import { folded } from "./desk";

type Packet = Pick<ScienceBatch, "question" | "results" | "tests" | "source"> & {
  ref: string; date: string; text?: string; context?: string; image?: ScienceImage;
  frames?: ScienceFrame[]; known_objects?: string[];
};
type Item = {
  project: string; id: string; batch: string; path: "text" | "signal"; packet: string; title: string;
  project_state: string; language: string; state: string; person_label: "different" | "cannot_tell" | "audit_differs" | "lead_unconfirmed";
  a_class: string | null; b_class: string | null; c_class: string | null; d_class: string | null;
  a_event: number | null; b_event: number | null; c_event: number | null; d_event: number | null;
  owned: number; final: string | null; closed_event: number | null; closed_at: number | null;
  decider: string | null; points: number; published_at: number | null;
};
type Project = { id: string; title: string; state: string };
const labels = { different: "Different judgements", cannot_tell: "The third agent could not tell", audit_differs: "Audit differs from the agreed entry", lead_unconfirmed: "The lead was not confirmed" };
const ownWords = "You cannot decide work by your own agents.";
const unavailable = "This item is unavailable.";
const rate = pointsPerUnit("science_decision");
const format = (value: number | null | undefined) => value?.toLocaleString("en-US") ?? "—";
// Stored owners and present ownership both matter. Removed agents remain in this lookup.
const owned = `(?1 IN (i.a_owner, i.b_owner, i.c_owner, i.d_owner) OR EXISTS (
  SELECT 1 FROM events checked JOIN agents a ON a.id = checked.agent
  WHERE checked.id IN (i.a_event, i.b_event, i.c_event, i.d_event) AND a.owner = ?1))`;
const independent = `NOT coalesce(${owned}, 0)`;

function queueUrl(project = "", skip: string[] = []) {
  const q = new URLSearchParams(project ? { project } : {});
  for (const id of skip.slice(-20)) q.append("skip", id);
  return "/review/science" + (q.size ? "?" + q : "");
}
function itemUrl(project: string, id: string, skip: string[] = []) {
  const q = new URLSearchParams();
  for (const omitted of skip.slice(-20)) q.append("skip", omitted);
  return "/review/science/" + encodeURIComponent(project) + "/" + encodeURIComponent(id) + (q.size ? "?" + q : "");
}
function frameUrl(item: Item, n: number) {
  return "/review/science/frame?" + new URLSearchParams({ item: item.project + "/" + item.id, n: String(n) });
}
async function readItem(db: D1Database, person: string | null, project: string, id: string) {
  return db.prepare(`SELECT i.*, j.data ->> '$.title' AS title, j.data ->> '$.language' AS language, j.state AS project_state, coalesce(${owned}, 0) AS owned,
      e.person AS decider, coalesce((SELECT sum(l.points) FROM ledger l WHERE l.source = e.id AND l.work = 'science_decision'), 0) AS points,
      b.published_at
    FROM science_items i JOIN projects j ON j.id = i.project AND j.kind = 'checking'
    JOIN science_batches b ON b.project = i.project AND b.batch = i.batch
    LEFT JOIN events e ON e.id = i.closed_event
    WHERE i.project = ?2 AND i.id = ?3`).bind(person, project, id).first<Item>();
}
function allowed(item: Item | null) {
  return item !== null && item.project_state === "open" && item.state === "person" && !item.owned;
}
async function rail(c: Context<AccountEnv>, totals: Awaited<ReturnType<typeof readTotals>>) {
  const projects = await c.env.DB.prepare("SELECT id, data ->> '$.title' AS title, state FROM projects WHERE kind = 'checking' AND state IN ('open', 'paused') ORDER BY title, id").all<Project>();
  const selected = c.req.param("project") ?? c.req.query("project") ?? "";
  const rows = [{ id: "", title: "All open checking projects", state: "open" }, ...projects.results];
  return <aside class="st-left" aria-label="Queue"><div class="sbox" id="science-queue">
    <h3>Take science work from <span>{rate} pts a decision</span></h3>
    {totals.values.science_people_waiting == null ? <><p>Not available right now</p><p>Science decisions waiting · <b>—</b></p></>
      : <>{c.var.person && <p class="sci-pick">Pick a project or take the next item.</p>}<div class="wq">{rows.map(project => {
        const count = totals.values[project.id ? "science_people:" + project.id : "science_people_waiting"];
        const contents = <><span class="lb">{project.title}{count == null && <small>Not available right now</small>}{project.state === "paused" && <small class="pz">This project is paused.</small>}</span>
          <span class="v">{format(count)} waiting</span>{count != null && <span class="tr"><i style={"width:" + Math.min(100, count / (totals.values.science_people_waiting || 1) * 100) + "%"} /></span>}</>;
        return c.var.person && project.state === "open" ? <a class="wbar" href={queueUrl(project.id)} aria-current={selected === project.id ? "true" : undefined}>{contents}</a>
          : <div class="wbar" aria-disabled="true">{contents}</div>;
      })}</div></>}
  </div></aside>;
}
async function page(c: Context<AccountEnv>, content: Child, right?: Child, status: 200 | 422 = 200, totals?: Awaited<ReturnType<typeof readTotals>>) {
  totals ??= await readTotals(c.env.DB);
  c.header("Cache-Control", "private, no-store");
  return reviewPage(c, <div data-private>{content}</div>, undefined, status, { rail: await rail(c, totals), right, totals });
}
function state(words: string, extra?: Child) {
  return <div class="stage"><div class="state-card"><h2>{words}</h2>{extra}</div></div>;
}
function signIn() {
  return state("Science decisions", <><p>Pick a project or take the next item.</p><div class="btns"><a class="btn btn-primary" href="/sign-in?next=/review/science">Sign in to decide</a></div></>);
}
function refusal(c: Context<AccountEnv>, words: string) {
  return page(c, state(words, <div class="btns"><a class="btn btn-primary" href="/review/science">Back to Review</a></div>));
}
function images(packet: Packet): ScienceImage[] {
  return packet.frames ?? (packet.image ? [packet.image] : []);
}
function thumb(item: Item, packet: Packet) {
  const frames = images(packet), n = packet.frames?.findIndex(frame => frame.role === "marked") ?? 0;
  const image = frames[Math.max(0, n)];
  return image && <div data-private><div class="thumb"><img src={frameUrl(item, Math.max(0, n))} alt={image.caption} width="200" height="150" loading="lazy" /></div>
    <div class="thumb-cap"><span>{item.path === "text" ? "Ship-day entry" : "Marked candidate"}</span><span class="mono">{packet.date}</span></div></div>;
}
export function markedRemark(text: string, quotes: string[]): Child {
  // Map folded UTF-16 offsets back to whole original graphemes, preserving the remark's spelling and spacing.
  const positions: { start: number; end: number }[] = [];
  let previousSpace = false;
  for (const { segment, index } of new Intl.Segmenter().segment(text)) {
    const part = folded(segment), end = index + segment.length;
    for (let n = 0; n < part.length; n++) {
      if (part[n] === " " && previousSpace) positions[positions.length - 1].end = end;
      else positions.push({ start: index, end });
      previousSpace = part[n] === " ";
    }
  }
  const source = folded(text), ranges: { start: number; end: number }[] = [];
  for (const quote of quotes) {
    const needle = folded(quote);
    if (!needle) continue;
    for (let at = source.indexOf(needle); at !== -1; at = source.indexOf(needle, at + 1)) {
      ranges.push({ start: positions[at].start, end: positions[at + needle.length - 1].end });
    }
  }
  const merged: typeof ranges = [];
  for (const range of ranges.sort((a, b) => a.start - b.start)) {
    const last = merged[merged.length - 1];
    if (last && range.start <= last.end) last.end = Math.max(last.end, range.end);
    else merged.push({ ...range });
  }
  const parts: Child[] = [];
  let end = 0;
  for (const range of merged) {
    parts.push(text.slice(end, range.start), <mark>{text.slice(range.start, range.end)}</mark>);
    end = range.end;
  }
  return <>{parts}{text.slice(end)}</>;
}
export function MarkedCandidateIcon(): Child {
  return <svg viewBox="0 0 14 14" aria-hidden="true"><path fill="none" stroke="var(--action)" stroke-width="1.4" stroke-linecap="round" d="M2 5V2h3M9 2h3v3M12 9v3H9M5 12H2V9" /><circle cx="7" cy="7" r="1.6" fill="currentColor" stroke="var(--text)" stroke-width=".6" /></svg>;
}
export function KnownObjectsIcon(): Child {
  return <svg viewBox="0 0 14 14" aria-hidden="true"><circle cx="7" cy="7" r="4.6" fill="none" stroke="var(--text-2)" stroke-width="1.1" stroke-dasharray="2 1.6" /><circle cx="7" cy="7" r="1.2" fill="var(--text-2)" /></svg>;
}
function evidence(item: Item, packet: Packet, quotes: string[]) {
  const frame = (image: ScienceImage, n: number) => <figure><img src={frameUrl(item, n)} alt={image.caption}
    width={item.path === "text" ? 600 : 400} height={item.path === "text" ? 316 : 300} loading={n ? "lazy" : "eager"} />
    <figcaption>{image.caption}</figcaption></figure>;
  return <div class="orig">
    {packet.image && <div class="orig-strip">{frame(packet.image, 0)}</div>}
    {packet.frames && <div class="orig-strip two"><div class="marked-frames">{packet.frames.map((image, n) => image.role === "marked" && frame(image, n))}</div>
      <div class="comparison-frames">{packet.frames.map((image, n) => image.role === "comparison" && frame(image, n))}</div></div>}
    <div class="orig-b"><div class="lbl">{item.path === "text" ? "Source and context" : <>Marked candidate <span>Comparison · Known objects</span></>}</div>
      {item.path === "text" ? <><p class="otext">{markedRemark(packet.text ?? "", quotes)}</p><p class="ctx">{packet.date} · {packet.context}</p></>
        : <><p class="ctx">{packet.ref} · {packet.date}</p><p class="evkey"><span><MarkedCandidateIcon />Marked candidate</span>
          <span><KnownObjectsIcon />Known objects</span>{packet.known_objects?.map(object => <span>{object}</span>)}</p>
          <div class="tests"><span class="lbl">Tests to apply</span>{packet.tests.map(test => <span class="t">{test}</span>)}</div></>}
      <a class="link-arrow src-l" href={packet.source.url}>Source at the holder</a>
    </div></div>;
}
const classLabel = (value: string | null) => {
  if (value === "none_fits") return "None fits";
  if (value === "cannot_tell") return "Could not tell";
  const label = (value ?? "").replaceAll("_", " ");
  return label.charAt(0).toUpperCase() + label.slice(1);
};
const languageName = (code: string) => code === "en" || code.startsWith("en-") ? "English" : languages[code] ?? code;
type Fields = { choice: string; reason: string; result: string; checks: string };
type Errors = { choice?: string; reason?: string };
function decisionForm(item: Item, packet: Packet, skip: string[], fields?: Fields, errors: Errors = {}) {
  const option = (choice: string, label: string, extra?: Child) => <label class="opt"><input type="radio" name="choice" value={choice} checked={fields?.choice === choice} /><b>{label}</b>{extra}</label>;
  return <form class="sci-form" method="post" action={itemUrl(item.project, item.id)} data-private novalidate>
    {skip.map(id => <input type="hidden" name="skip" value={id} />)}
    <p class="sci-instr">Choose a result and cite the evidence.</p>
    <fieldset aria-invalid={errors.choice ? "true" : undefined} aria-describedby={errors.choice ? "result-error" : undefined}><legend>Result</legend><div class="dv-ans">
      {(["a", "b", "c", "d"] as const).map(slot => packet.results.includes(item[`${slot}_class`] ?? "") && option(slot, "Use judgement " + slot.toUpperCase(), <span>{classLabel(item[`${slot}_class`])}</span>))}
      {option("other", "Record another result", <select name="result" aria-label="Record another result">{packet.results.map(result => <option value={result} selected={fields?.result === result}>{classLabel(result)}</option>)}</select>)}
      <div class="none-choice">{option("none_fits", "None fits")}<div class="checks"><label><input type="radio" name="checks" value="completed" checked={fields?.checks === "completed"} /> Checks completed</label>
        <label><input type="radio" name="checks" value="needed" checked={fields?.checks === "needed"} /> Checks still needed</label></div></div>
    </div>{errors.choice && <p class="ferr" id="result-error"><ErrorIcon />{errors.choice}</p>}</fieldset>
    <div class="why"><label for="science-reason">Reason</label><textarea class="field ta" id="science-reason" name="reason" required rows={3}
      aria-invalid={errors.reason ? "true" : undefined} aria-describedby={errors.reason ? "reason-error" : undefined}>{fields?.reason ?? ""}</textarea>
      {errors.reason && <p class="ferr" id="reason-error"><ErrorIcon />{errors.reason}</p>}</div>
    <div class="sci-act"><button class="btn btn-primary" type="submit">Save decision</button>
      <button class="qb" type="submit" name="choice" value="skip" formnovalidate>Skip</button><a class="back" href="/review/science">Back to Review</a></div>
  </form>;
}
function ErrorIcon() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7.5v5.5M12 16.5h.01" /></svg>;
}
function ItemBar({ item, packet }: { item: Item; packet: Packet }) {
  return <div class="tbar"><a class="ib" href="/dashboard" aria-label="Back to the dashboard">‹</a><div class="tb-ref"><span class="mono">{packet.ref}</span><span class="coll">{item.title}</span></div></div>;
}
function ItemHead({ item, packet }: { item: Item; packet: Packet }) {
  return <><div class="dv-top"><h3>{item.path === "text" ? "Entry decision" : "Candidate decision"}</h3></div>
      <p class="sci-meta"><b>{item.title}</b><span>Source {packet.ref}</span>{item.path === "text" && <span>Language: {languageName(item.language)}</span>}</p>
      <span class="rcat"><i aria-hidden="true" />{labels[item.person_label]}</span></>;
}
async function itemPage(c: Context<AccountEnv>, item: Item, skip: string[], fields?: Fields, errors?: Errors) {
  const packet: Packet = JSON.parse(item.packet);
  const checks = await c.env.DB.prepare("SELECT id, detail FROM events WHERE id IN (?1, ?2, ?3, ?4)")
    .bind(item.a_event, item.b_event, item.c_event, item.d_event).all<{ id: number; detail: string }>();
  const judgements = checks.results.map(check => ({ ...check, detail: JSON.parse(check.detail) as { reason: string; evidence: { quotes?: string[] } } }));
  const quotes = judgements.flatMap(check => check.detail.evidence.quotes ?? []);
  return page(c, <><ItemBar item={item} packet={packet} />
    <div class="stage in sci-card"><ItemHead item={item} packet={packet} /><p class="sci-q">{packet.question}</p>
      {evidence(item, packet, quotes)}<div class={item.b_event ? "dv-cmp" : "dv-cmp one"}>{(["a", "b", "c", "d"] as const).map(slot => {
        const check = judgements.find(check => check.id === item[`${slot}_event`]);
        if (!check) return null;
        const detail = check.detail;
        return <div class={(slot === "c" || slot === "d") ? "judgement-third" : undefined}><div class="lbl">Judgement {slot.toUpperCase()}</div><p class="jres">{classLabel(item[`${slot}_class`])}</p><p class="jwhy">{detail.reason}</p>
          {detail.evidence.quotes?.map(quote => <p class="jcite">“{quote}”</p>)}</div>;
      })}</div>{decisionForm(item, packet, skip, fields, errors)}</div></>, thumb(item, packet), errors ? 422 : 200);
}
function receipt(c: Context<AccountEnv>, item: Item, skip: string[]) {
  const time = new Date(item.closed_at! * 1000).toISOString().slice(0, 16).replace("T", " ");
  const packet: Packet = JSON.parse(item.packet);
  return page(c, <><ItemBar item={item} packet={packet} /><div class="stage in sci-card"><ItemHead item={item} packet={packet} /><div class="dv-done"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg><div class="sci-done"><b>Decision saved.</b>
    {item.final === "more_evidence" && <span>More evidence needed</span>}
    {item.published_at === null ? <span>Waiting for publication</span> : <a href={"/work/" + encodeURIComponent(item.project) + "#" + encodeURIComponent(item.id)}>View published result</a>}
    <span class="mono">SD-{String(item.closed_event).padStart(4, "0")} · {time} UTC · {item.points} points</span></div>
    <a class="link-arrow" href={queueUrl(item.project, skip)}>Review next item</a></div></div></>, thumb(item, packet));
}

function closedPost(c: Context<AccountEnv>, item: Item, skip: string[]) {
  if (item.decider === c.var.person!.id) return c.redirect(itemUrl(item.project, item.id, skip), 303);
  // The drawing keeps the item's header and label above the notice; evidence is no longer served.
  const packet: Packet = JSON.parse(item.packet);
  return page(c, <><ItemBar item={item} packet={packet} /><div class="stage in sci-card"><ItemHead item={item} packet={packet} />
    <div class="state-card"><h2>Someone else has already decided this item.</h2><div class="btns"><a class="btn btn-primary" href="/review/science">Back to Review</a></div></div></div></>);
}

// CASE forces a failed guard to abort the whole D1 batch, including the ledger and close.
async function decide(c: Context<AccountEnv>, item: Item, fields: Fields, final: string, lead: boolean) {
  const person = c.var.person!.id, key = "science:" + item.project + "/" + item.id;
  const kind = final === "more_evidence" ? "items" : "decision";
  const sessionHash = await hash(readCookie(c, "sa_session") ?? "");
  const detail = JSON.stringify({ choice: fields.choice, final, lead, reason: fields.reason });
  const db = c.env.DB;
  try {
    await write(db, kind, key, [
      db.prepare(`INSERT INTO events (at, kind, action, idem_key, person, team, collection, document, item, detail)
        SELECT unixepoch(), ?4, ?5, CASE WHEN i.state = 'person' AND j.state = 'open'
          AND p.deleted_at IS NULL AND ${independent}
          AND EXISTS (SELECT 1 FROM sessions s WHERE s.person = p.id AND s.id_hash = ?7 AND s.last_seen > unixepoch() - 2592000)
          THEN ?6 END, p.id, p.team, i.project, 'science/' || i.project || '/' || i.id, i.id, ?8
        FROM science_items i JOIN projects j ON j.id = i.project AND j.kind = 'checking'
        JOIN people p ON p.id = ?1 WHERE i.project = ?2 AND i.id = ?3 RETURNING id, at`)
        .bind(person, item.project, item.id, kind, final === "more_evidence" ? "science_more_evidence" : "science_decided", key, sessionHash, detail),
      db.prepare(`INSERT INTO ledger (event, source, person, team, work, collection, unit, points, month, at, status)
        SELECT e.id, e.id, p.id, e.team, 'science_decision', e.collection, e.document, ?4,
          strftime('%Y-%m', e.at, 'unixepoch'), e.at, 'counted'
        FROM events e JOIN people p ON p.id = e.person WHERE e.kind = 'decision' AND e.idem_key = ?1
          AND e.person = ?2 AND p.project = 0 AND ?3 = 'decision'`)
        .bind(key, person, kind, rate),
      db.prepare(`UPDATE science_items SET final = ?4, lead = ?5, closed_event = e.id, closed_at = e.at, state = 'closed'
        FROM events e WHERE e.kind = ?1 AND e.idem_key = ?2 AND e.person = ?3
          AND science_items.project = e.collection AND science_items.id = e.item AND science_items.state = 'person'`)
        .bind(kind, key, person, final, lead ? 1 : 0),
    ]);
  } catch (error) {
    // A concurrent decision or ownership/state change is reported from fresh state below.
    const fresh = await readItem(db, person, item.project, item.id);
    const active = await db.prepare(`SELECT p.id FROM people p JOIN sessions s ON s.person = p.id
      WHERE p.id = ?1 AND p.deleted_at IS NULL AND s.id_hash = ?2 AND s.last_seen > unixepoch() - 2592000`)
      .bind(person, sessionHash).first();
    if (allowed(fresh) && active) throw error;
  }
}

export function scienceReviewRoutes(review: Hono<AccountEnv>) {
  review.get("/science", async c => {
    if (!c.var.person) return page(c, signIn());
    const project = c.req.query("project") ?? "", skip = (c.req.queries("skip") ?? []).slice(-20);
    const totals = await readTotals(c.env.DB);
    const count = totals.values[project ? "science_people:" + project : "science_people_waiting"];
    if (count == null) return page(c, state("Not available right now"));
    const offer = await c.env.DB.prepare(`SELECT i.project, i.id FROM science_items i INDEXED BY science_items_person
      JOIN projects j ON j.id = i.project WHERE i.state = 'person' AND j.kind = 'checking' AND j.state = 'open'
        AND (?2 = '' OR i.project = ?2) AND ${independent}
        AND i.id NOT IN (SELECT value FROM json_each(?3)) ORDER BY i.opened_at, i.id, i.project LIMIT 1`)
      .bind(c.var.person.id, project, JSON.stringify(skip)).first<{ project: string; id: string }>();
    let content: Child;
    if (offer) {
      const item = (await readItem(c.env.DB, c.var.person.id, offer.project, offer.id))!;
      content = state(item.title, <><div class="sci-facts">{item.path === "text" && <span>Language: {languageName(item.language)}</span>}<span class="rcat"><i aria-hidden="true" />{labels[item.person_label]}</span><span class="mono">{format(count)} waiting</span></div>
        <div class="btns"><a class="btn btn-primary" href={itemUrl(item.project, item.id, skip)}>Review next item</a></div></>);
    } else {
      const waiting = await c.env.DB.prepare(`SELECT count(*) AS total, count(*) FILTER (WHERE ${independent}) AS eligible
        FROM science_items i JOIN projects j ON j.id = i.project WHERE i.state = 'person' AND j.kind = 'checking'
          AND j.state = 'open' AND (?2 = '' OR i.project = ?2)`).bind(c.var.person.id, project).first<{ total: number; eligible: number }>();
      const incomplete = await c.env.DB.prepare(`SELECT 1 FROM science_items i JOIN projects j ON j.id = i.project
        WHERE (i.state IN ('a', 'b', 'c', 'd') OR (j.state = 'paused' AND i.state = 'person')) AND j.kind = 'checking' AND j.state IN ('open', 'paused') AND (?1 = '' OR i.project = ?1) LIMIT 1`).bind(project).first();
      content = waiting?.total && !waiting.eligible ? state("These items need someone else.", <p>{ownWords}</p>)
        : skip.length ? state("No more items for this choice.", <><p>Thanks for checking.</p><div class="btns"><a class="btn btn-quiet" href="#science-queue">Choose another project</a></div></>)
          : incomplete ? state("Waiting for independent checks") : state("No science decisions waiting.");
    }
    return page(c, <>{totals.as_of !== null && now() - totals.as_of > 300 && <p class="science-old">These totals are more than five minutes old.</p>}{content}</>, undefined, 200, totals);
  });

  // Register before the parameter route; the frame serves only evidence, never a public scan.
  review.get("/science/frame", async c => {
    if (!c.var.person) return page(c, signIn());
    const [project, id, extra] = (c.req.query("item") ?? "").split("/");
    const item = !extra && project && id ? await readItem(c.env.DB, c.var.person.id, project, id) : null;
    if (item?.owned) return refusal(c, ownWords);
    if (!allowed(item) && !(item?.state === "closed" && item.decider === c.var.person.id)) return refusal(c, unavailable);
    const n = c.req.query("n") ?? "";
    if (!/^\d+$/.test(n) || !Number.isSafeInteger(Number(n))) return c.notFound();
    const image = images(JSON.parse(item!.packet))[Number(n)];
    if (!image) return c.notFound();
    const object = await c.env.SCANS.get("science/" + item!.project + "/" + image.sha256);
    if (!object || object.customMetadata?.sha256 !== image.sha256) { await object?.body.cancel(); return c.notFound(); }
    return c.body(object.body, 200, { "Content-Type": object.httpMetadata?.contentType ?? "application/octet-stream",
      "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" });
  });

  review.get("/science/:project/:item", async c => {
    if (!c.var.person) return page(c, signIn());
    const item = await readItem(c.env.DB, c.var.person.id, c.req.param("project"), c.req.param("item"));
    const skip = (c.req.queries("skip") ?? []).slice(-20);
    if (item?.owned) return refusal(c, ownWords);
    if (item?.state === "closed" && item.decider === c.var.person.id) return receipt(c, item, skip);
    if (!allowed(item)) return refusal(c, unavailable);
    return itemPage(c, item!, skip);
  });

  review.post("/science/:project/:item", ...postGuards, async c => {
    const person = c.var.person!.id, project = c.req.param("project"), id = c.req.param("item");
    let item = await readItem(c.env.DB, person, project, id);
    const body = await c.req.parseBody({ all: true });
    const skips = Array.isArray(body.skip) ? body.skip : [body.skip], skip = skips.filter((id): id is string => typeof id === "string").slice(-20);
    if (item?.owned) return refusal(c, ownWords);
    if (item?.state === "closed") return closedPost(c, item, skip);
    if (!allowed(item)) return refusal(c, unavailable);
    // A submit button and a selected radio can both be successful native form controls.
    if (body.choice === "skip" || Array.isArray(body.choice) && body.choice.includes("skip")) return c.redirect(queueUrl(project, [...skip, id]), 303);
    const fields: Fields = { choice: typeof body.choice === "string" ? body.choice : "", reason: typeof body.reason === "string" ? body.reason : "",
      result: typeof body.result === "string" ? body.result : "", checks: typeof body.checks === "string" ? body.checks : "" };
    const packet: Packet = JSON.parse(item!.packet), errors: Errors = {};
    let final = "", lead = false;
    if (fields.choice === "a" || fields.choice === "b" || fields.choice === "c" || fields.choice === "d") final = item![`${fields.choice}_class`] ?? "";
    else if (fields.choice === "other") final = fields.result;
    else if (fields.choice === "none_fits" && ["completed", "needed"].includes(fields.checks)) {
      final = fields.checks === "needed" ? "more_evidence" : "none_fits"; lead = fields.checks === "completed";
    }
    if (!fields.choice || !final) errors.choice = "Choose a result.";
    else if (!(fields.choice === "none_fits" && (final === "none_fits" || final === "more_evidence")) && !packet.results.includes(final)) errors.choice = "That result is not allowed for this project.";
    if (!fields.reason.trim() || new TextEncoder().encode(fields.reason).length > 4096) errors.reason = "Give a reason from the source.";
    if (errors.choice || errors.reason) return itemPage(c, item!, skip, fields, errors);
    await decide(c, item!, fields, final, lead);
    item = await readItem(c.env.DB, person, project, id);
    if (item?.owned) return refusal(c, ownWords);
    if (item?.state === "closed") return closedPost(c, item, skip);
    return refusal(c, unavailable);
  });
}

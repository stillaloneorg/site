import type { Context, Hono } from "hono";
import type { Child } from "hono/jsx";
import { postGuards } from "../accounts/routes";
import { randomId, type AccountEnv } from "../accounts/session";
import { languages } from "../desk/flags";
import { PageIcon, reviewPage, ZoomIcon } from "../desk/review";
import { readTotals } from "../desk/totals";
import { AnonymousAnswer, ComparedWording, DecisionCard, DisputeChip, DisputeError, DisputeIcon, type Draft } from "./components";
import { additions, answers, kinds, outcomes, passageRef, queue, queueUrl, report, sourceLanguages, sourcePage, utc, type Claim, type Report } from "./read";
import { parseRef, reportRef } from "./ref";
import { decideDispute } from "./review";

type Ctx = Context<AccountEnv>;
type Totals = Awaited<ReturnType<typeof readTotals>>;
const languageName = (lang: string) => Object.hasOwn(languages, lang) ? languages[lang] : lang;
const format = (value: number | null | undefined) => value?.toLocaleString("en-US") ?? "–";
function visit(c: Ctx) {
  return { lang: (c.req.query("lang") ?? "").toLowerCase(), skip: (c.req.queries("skip") ?? []).filter(id => /^[1-9]\d*$/.test(id)).slice(-20).map(Number).filter(Number.isSafeInteger) };
}
function Ends({ totals }: { totals: Totals }) {
  const count = totals.values.disputes_last;
  const ending = ["accepted", "kept", "uncertain", "overtaken"];
  const complete = ending.every(outcome => totals.values["disputes_last_" + outcome] !== null);
  return <div class="ends"><div class="lbl">How the last {count === 1 ? "one" : format(count || 50)} ended</div>
    {count === 0 ? <p class="ends-none">No decisions yet</p> : <>
      {count !== null && count > 0 && complete && <div class="ends-bar" aria-hidden="true">{ending.map(outcome => <i class={"e-" + outcome} style={"width:" + (totals.values["disputes_last_" + outcome]! / count * 100).toFixed(2) + "%"} />)}</div>}
      <div class="ends-key">{ending.map(outcome => <span><i class={"e-" + outcome} />{outcomes[outcome]} <b>{format(totals.values["disputes_last_" + outcome])}</b></span>)}</div>
    </>}</div>;
}
function List({ rows, totals, lang, skip, selected, unavailable }: { rows: Report[]; totals: Totals; lang: string; skip: number[]; selected?: number; unavailable: boolean }) {
  return <aside class="dl" aria-label="Open disputes"><div class="dl-h"><span>Open disputes</span><span>{format(totals.values.disputes_waiting)} open</span></div>
    {rows.slice(0, 20).map(r => {
      const content = <><span class="ref">{passageRef(r)}</span><span class="age">{r.side === "english" ? "English" : "Original"}</span>
        <span class="kind">Filed {utc(r.filed_at)}</span><span class="by"><span class={"who-tag" + (r.filer_agent ? " agent" : "")}><DisputeIcon kind={r.filer_agent ? "agent" : "person"} />{r.filer_agent ? "Agent" : "Person"}</span></span>
        {r.lock ? <span class="lockwhy"><DisputeIcon kind="lock" /><span>{r.lock} Someone else will review this one.</span></span> : <span class="st2">Waiting for third review</span>}</>;
      return r.lock ? <div class="dr locked" aria-disabled="true">{content}</div> : <a class="dr" href={queueUrl(lang, skip, r.id)} aria-current={selected === r.id ? "true" : undefined}>{content}</a>;
    })}
    {!rows.length && <p class="dl-more">{unavailable ? "Not available right now." : lang ? "Nothing waiting in your language." : "No disputes waiting"}</p>}
    {rows.length > 20 && <p class="dl-more"><a href={queueUrl(lang, skip, undefined, rows[19])}>More reports</a></p>}
  </aside>;
}
async function languageGate(c: Ctx, r: Report | null, lang: string, skip: number[]) {
  const available = await sourceLanguages(c.env.DB);
  return <div class="dc-slot dv-quiet"><DisputeIcon kind="info" /><div>{r && <p>This report needs a reviewer who reads {languageName(r.language ?? "")}.</p>}
    <form method="get" action={r ? "/review/disputes/" + reportRef(r.id) : "/review/disputes"} class="dv-lang"><label for="dispute-language">Which source language do you read?</label>
      <select class="field" name="lang" id="dispute-language" aria-label="Language"><option value="">Language</option>{available.map(value => <option value={value} selected={value === lang}>{languageName(value)}</option>)}</select>
      {skip.map(id => <input type="hidden" name="skip" value={id} />)}<div class="dv-act"><button class="btn btn-primary" type="submit">Use this language</button><a class="btn btn-quiet" href={queueUrl(lang, r ? [...skip, r.id] : skip)}>Skip</a></div>
    </form></div></div>;
}
function DetailHead({ r, outcome }: { r: Report; outcome?: string }) {
  const claim: Claim = JSON.parse(r.detail);
  return <div class="dv-head"><div class="dv-top"><h1>Is the change right?</h1><p>{passageRef(r)} <span class="dispute-phone-stage">{outcome ? <DisputeChip outcome={outcome} /> : "· Waiting for third review"}</span></p></div>
    <div class="dv-kv"><span>Page <b class="mono">p{String(r.holder_page).padStart(3, "0")}</b></span><span>Lines <b class="mono">{r.first.slice(1)}{r.first !== r.last && " to " + r.last.slice(1)}</b></span><span>{r.side === "english" ? "English" : "Original"}</span><span>Kind <b>{kinds[claim.kind] ?? "—"}</b></span></div></div>;
}
async function Evidence(c: Ctx, r: Report, lang: string) {
  const claim: Claim = JSON.parse(r.detail);
  const [previous, source, joined] = await Promise.all([answers(c.env.DB, r, false), sourcePage(c.env.DB, c.env.SCANS, r), additions(c.env.DB, r)]);
  const scan = "/review/scan?" + new URLSearchParams({ dispute: reportRef(r.id), page: r.page,
    ...(r.scan_page_sha256 ? { size: "page" } : {}), v: r.scan_page_sha256 || r.scan_sha256 || "", lang });
  return <div class="dv-evid" data-private><div class="scan">
    {r.scan_use !== "shown" ? <div class="dv-hold"><p>This page's scan is on the holder's site.</p>{r.holder_url && <a href={r.holder_url} rel="noopener noreferrer" target="_blank">Open page {r.holder_page} there</a>}</div>
      : <><input type="checkbox" id="dispute-zoom" class="sr-only dispute-zoom" aria-label="Zoom" /><span class="scan-tag">Scan crop</span><div class="scan-vp" style={"--f:" + ((Number(r.first.slice(1)) - .5) / source.count).toFixed(3)}><img src={scan} alt="Page scan" fetchpriority="high" /></div>
        <div class="scan-tools"><label class="tool" for="dispute-zoom"><ZoomIcon /><span class="tl">Zoom</span></label><button type="button" class="tool" popovertarget="dispute-whole" aria-label="Whole page"><PageIcon /><span class="tl">Whole page</span></button></div>
        <div popover="auto" id="dispute-whole" class="overlay" role="dialog" aria-label="Whole page"><div class="ovl-h"><div><h2>Whole page</h2><p>{passageRef(r)}</p></div>
          <button type="button" class="ib" popovertarget="dispute-whole" popovertargetaction="hide" aria-label="Close">×</button></div>
          <div class="ovl-b"><img class="dispute-whole-image" src={scan} alt="Page scan" loading="lazy" /></div></div></>}
    </div>
    {r.side === "english" && <div class="dv-cmp single"><div><h2 class="lbl">Source text</h2><p class="tx" lang={r.language ?? undefined}>{source.source}</p></div></div>}
    <div class="dv-cmp"><div class="now"><h2 class="lbl">What it says now</h2><p class="tx"><ComparedWording text={claim.before} other={claim.proposal ?? ""} /></p></div><div><h2 class="lbl">{claim.remove ? "Remove this text" : "What the report says it should say"}</h2><p class="tx">{claim.remove ? <s>{claim.before}</s> : <ComparedWording text={claim.proposal ?? ""} other={claim.before} />}</p></div></div>
    <h2 class="dv-h4">Reason for the report</h2><div class="reason"><q>{claim.reason}</q></div><h2 class="dv-h4">Evidence</h2><p class="dv-ev">{claim.evidence ?? "—"}</p>
    {joined.map(entry => { const added = JSON.parse(entry.detail) as { reason: string; evidence: string | null }; return <div class="dv-ev"><q>{added.reason}</q>{added.evidence && <p>{added.evidence}</p>}</div>; })}
    <div class="dv-prev">{previous.slice(0, 2).map((answer, n) => <AnonymousAnswer label={["First answer", "Second answer"][n]} answer={answer} before={claim.before} proposal={claim.proposal} />)}</div>
  </div>;
}
async function render(c: Ctx, options: { draft?: Draft; error?: string; uncertain?: boolean; outcome?: string; status?: 200 | 404 | 422 } = {}) {
  c.header("Cache-Control", "private, no-store");
  if (!c.var.person) return reviewPage(c, <div class="state-card dp-gate"><h1>This page needs an account.</h1><div class="btns"><a class="btn btn-primary" href="/sign-in?next=/review/disputes">Sign in</a></div></div>);
  const { lang, skip } = visit(c), ref = c.req.param("ref");
  const totals = await readTotals(c.env.DB);
  let unavailable = false, hasHead = false;
  let rows: Report[] = [], selected: Report | null = null, content: Child, status = options.status ?? 200;
  try {
    const since = c.req.query("since"), after = c.req.query("after");
    const cursor = since && /^\d+$/.test(since) && after && /^[1-9]\d*$/.test(after) ? { since: Number(since), id: Number(after) } : undefined;
    rows = await queue(c.env.DB, c.var.person.id, lang, skip, cursor);
    const next = rows.slice(0, 20).find(row => !row.lock);
    // Skip changes only the visit's address; a failed read uses the same drawn gap state.
    if (c.req.method === "GET" && !ref && skip.length && !cursor && next) return c.redirect(queueUrl(lang, skip, next.id), 303);
    const selectedRef = ref ?? (next ? reportRef(next.id) : undefined);
    selected = selectedRef ? await report(c.env.DB, selectedRef, c.var.person.id) : null;
    if (!ref && c.req.query("lang") === "") content = await languageGate(c, null, lang, skip);
    else if (ref && (!selected || selected.state === "open" && (selected.third === null || selected.vote_3 !== null))) {
      content = <div class="dv-quiet"><DisputeIcon kind="info" /><div><p>Report not found.</p></div></div>; status = 404;
    } else if (selected?.lock && selected.state === "open" && !options.outcome) content = <div class="dv-quiet"><DisputeIcon kind="info" /><div>{options.error && <DisputeError message={options.error} />}<p>{selected.lock} Someone else will review this one.</p></div></div>;
    else if (selected) {
      const r = selected, claim: Claim = JSON.parse(r.detail), outcome = options.outcome ?? (r.state === "closed" ? r.outcome ?? undefined : undefined);
      let card: Child, evidence: Child = undefined;
      if (options.uncertain && options.draft) {
        card = <DecisionCard draft={options.draft} action={queueUrl(lang, skip, r.id)} lang={lang} skip={queueUrl(lang, skip)} error={options.error} uncertain />;
      } else if (outcome || options.error === "This report has closed.") {
        card = <div class="dc-slot dv-quiet ok"><DisputeIcon kind="check" /><div>{options.error && <DisputeError message={options.error} />}<p>{outcomes[outcome ?? r.outcome ?? ""]}</p><p class="lk"><a class="link-arrow" href={"/disputes/" + reportRef(r.id)}>View decision</a><a class="link-arrow" href={queueUrl(lang, skip)}>Next dispute</a></p></div></div>;
      } else if (r.side === "english" && r.language?.toLowerCase() !== lang) card = await languageGate(c, r, lang, skip);
      else {
        const draft = options.draft ?? { decision: randomId(16), third: String(r.third), choice: "", wording: claim.remove ? claim.before : claim.proposal ?? "", reason: "" };
        card = <DecisionCard draft={draft} action={queueUrl(lang, skip, r.id)} lang={lang} skip={queueUrl(lang, [...skip, r.id])} error={options.error} uncertain={options.uncertain} />;
        evidence = await Evidence(c, r, lang);
      }
      hasHead = true;
      content = <><a class="dv-back link-arrow" href={queueUrl(lang, skip)}>Back to disputes</a><div class="dv-body decb"><DetailHead r={r} outcome={outcome} />{card}{evidence}</div></>;
    } else content = undefined;
  } catch {
    unavailable = true;
    content = options.uncertain && options.draft
      ? <DecisionCard draft={options.draft} action={queueUrl(lang, skip, ref ? parseRef(ref) ?? undefined : undefined)} lang={lang} skip={queueUrl(lang, skip)} error={options.error} uncertain />
      : <div class="dv-quiet"><DisputeIcon kind="info" /><div><p>Not available right now.</p><p>—</p></div></div>;
  }
  const body = <>{!hasHead && <h1>Disputes</h1>}<div class={"disputes-review " + (ref ? "dispute-detail" : "dispute-list")}>
    <div class="dp-head"><p>Someone says a settled line is wrong. Agents review it first; here are the reports they could not settle. Two reviewers decide; a third breaks a split. There is no time limit. 10 points a review.</p><Ends totals={totals} /></div>
    {lang && <p class="dispute-language">{languageName(lang)} · <a href="/review/disputes?lang=">Change language</a></p>}
    {rows.length > 0 && rows.slice(0, 20).every(row => row.lock) && <p class="dispute-all-locked">No disputes you can review right now.</p>}
    <div class="dp-grid"><List rows={rows} totals={totals} lang={lang} skip={skip} selected={selected?.id} unavailable={unavailable} /><div class="dv" data-private>{content}</div></div></div></>;
  return reviewPage(c, body, { status, totals, reference: hasHead && selected ? reportRef(selected.id) : undefined });
}
export function disputeReviewRoutes(review: Hono<AccountEnv>) {
  review.get("/disputes", c => render(c));
  review.get("/disputes/:ref", c => render(c));
  review.post("/disputes/:ref", ...postGuards, async c => {
    if (!c.var.person) return render(c);
    const fields = await c.req.parseBody();
    const value = (name: string) => typeof fields[name] === "string" ? fields[name] as string : "";
    const draft: Draft = { decision: value("decision"), third: value("third"), choice: value("choice"), wording: value("wording"), reason: value("reason") };
    const lang = value("lang").toLowerCase();
    const invalid = (error: string) => render(c, { draft, error, status: 422 });
    if (!["accept", "keep", "uncertain"].includes(draft.choice)) return invalid("Choose a decision.");
    if (!draft.reason.trim() || [...draft.reason].length > 140) return invalid("Give a reason for your decision.");
    if (!/^[A-Za-z0-9_-]{22}$/.test(draft.decision) || !/^[1-9]\d*$/.test(draft.third) || parseRef(c.req.param("ref")) === null) return invalid("This report has closed.");
    try {
      const result = await decideDispute(c.env.DB, { report: c.req.param("ref"), third: Number(draft.third), decision: draft.decision,
        person: c.var.person.id, choice: draft.choice, ...(draft.choice === "uncertain" ? { wording: draft.wording } : {}), reason: draft.reason, lang });
      if (result.status === "closed") return render(c, { outcome: result.outcome });
      if (result.status === "already_closed") return invalid("This report has closed.");
      if (result.status === "bad_submission") return invalid(result.field === "wording" ? "Show the wording with the uncertain part marked." : result.field === "reason" ? "Give a reason for your decision." : "Choose a decision.");
      return invalid(result.reason === "barred" ? "We could not verify who worked on this passage." : result.reason === "language" ? "Nothing waiting in your language." : "Report not found.");
    } catch {
      return render(c, { draft, error: "We could not confirm your decision was recorded.", uncertain: true, status: 422 });
    }
  });
}

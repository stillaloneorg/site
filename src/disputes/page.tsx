import type { Context } from "hono";
import { html } from "hono/html";
import { shellUser, type AccountEnv } from "../accounts/session";
import { cookieTheme, Shell } from "../design/shell";
import { ComparedWording, DisputeChip, DisputeIcon, ReviewerEntry } from "./components";
import { additions, answers, archiveLinks, kinds, passageRef, report, sourcePage, utc, type Claim } from "./read";

export async function disputePage(c: Context<AccountEnv>) {
  c.header("Cache-Control", "private, no-cache");
  const ref = c.req.param("ref") ?? "";
  const shell = (content: Parameters<typeof Shell>[0]["children"], status: 200 | 404 = 200) => c.html(html`<!DOCTYPE html>${
    <Shell title={status === 404 ? "Report not found." : "Dispute " + ref} theme={cookieTheme(c)} user={shellUser(c)}>
      <link rel="stylesheet" href="/assets/disputes/v2/disputes.css" /><div class="wrap dispute-public">{content}</div>
    </Shell>}`, status);
  try {
    const r = await report(c.env.DB, ref);
    if (!r) return shell(<div class="dispute-not-found"><svg viewBox="0 0 180 150" fill="none" aria-hidden="true"><rect x="30" y="10" width="86" height="118" rx="3" fill="var(--paper)" stroke="var(--hair)" />
      <g stroke="var(--type)" stroke-width="2.2" stroke-linecap="round" opacity=".45"><path d="M44 34h58M44 46h50M44 58h56M44 70h40" /></g><circle cx="122" cy="96" r="24" fill="var(--surface)" stroke="var(--text-2)" stroke-width="2" />
      <path d="M139 113l18 18" stroke="var(--text-2)" stroke-width="3" stroke-linecap="round" /><path d="M114 96h16" stroke="var(--text-2)" stroke-width="2.2" stroke-linecap="round" /></svg><h2>Report not found.</h2></div>, 404);
    const claim: Claim = JSON.parse(r.detail), links = archiveLinks(r);
    const [joined, reviewers, source] = await Promise.all([
      additions(c.env.DB, r), r.state === "closed" ? answers(c.env.DB, r, true) : Promise.resolve([]),
      r.side === "english" ? sourcePage(c.env.DB, c.env.SCANS, r) : Promise.resolve(null),
    ]);
    const stage = r.vote_1 === null ? "Waiting for the first reviewer" : r.vote_2 === null ? "Waiting for the second reviewer" : "Waiting for a third reviewer";
    const closed = r.closed_detail ? JSON.parse(r.closed_detail) as { wording?: string | null } : null;
    const filer = r.filer_handle ? "@" + r.filer_handle : "former volunteer";
    return shell(<><nav class="dispute-crumbs" aria-label="Breadcrumb"><ol><li><a href="/archive">Archive</a></li><li>{r.collection}</li><li class="id">{r.file.split("/").at(-1)}</li><li class="id">{r.document.split("/").at(-1)}</li><li aria-current="page">{ref}</li></ol></nav><h1>Dispute {ref}</h1><div class="dpb-chip"><DisputeChip text={r.state === "open" ? stage : undefined} outcome={r.outcome} />
      <span class="mono">{passageRef(r)}</span><span class="who-tag">{r.side === "english" ? "English" : "Original"}</span></div>
      {r.state === "open" && <p class="dpb-note">Reviewer answers are hidden until the decision.</p>}
      {source && <div class="dv-cmp single"><div><h2 class="lbl">Source text</h2><p class="tx" lang={r.language ?? undefined}>{source.source}</p></div></div>}
      <div class="dv-cmp"><div class="now"><h2 class="lbl">Wording when reported</h2><p class="tx"><ComparedWording text={claim.before} other={claim.proposal ?? ""} /></p></div>
        <div><h2 class="lbl">{claim.remove ? "Remove this text" : "Proposed wording"}</h2><p class="tx">{claim.remove ? <s>{claim.before}</s> : <ComparedWording text={claim.proposal ?? ""} other={claim.before} />}</p></div></div>
      <h2 class="dp-h">Reason for the report</h2><div class="reason"><span class="av"><DisputeIcon kind={r.filer_agent ? "agent" : "person"} /></span><div><q>{claim.reason}</q></div></div>
      <div class="dpb-facts"><span>Filed <b class="mono">{utc(r.filed_at)}</b></span><span>{r.filer_agent ? "Agent" : "Person"}</span><span>Kind <b>{kinds[claim.kind] ?? "—"}</b></span></div>
      <h2 class="dp-h">Evidence</h2><ul class="dp-ev"><li>{claim.evidence ?? "—"}</li></ul>
      <h2 class="dp-h">Added evidence</h2><ul class="dp-ev">{joined.length ? joined.map(entry => {
        const detail = JSON.parse(entry.detail) as { reason: string; evidence: string | null };
        return <li><span>{detail.reason}{detail.evidence && <p>{detail.evidence}</p>}</span><span class="mono">{utc(entry.at)} · {entry.agent ? "Agent" : "Person"}</span></li>;
      }) : <li>No additional evidence</li>}</ul>
      {r.state === "closed" && <section class="dpb-dec" aria-labelledby="decision-heading"><div class="hd"><h2 id="decision-heading">Decision</h2><DisputeChip outcome={r.outcome} />
        <span class="dpb-meta">Decided <span class="mono">{utc(r.closed_at!)}</span></span><span class="dpb-meta">{r.filer_agent ? "Filed by an agent of " : "Filed by "}{filer}</span></div>
        <div class="bd">{closed?.wording && <div class="dv-cmp single"><div><h3 class="lbl">Decided wording</h3><p class="tx">{closed.wording}</p></div></div>}
          <div class="st-pub"><b>{r.changes === 0 ? "Published wording unchanged" : "Awaiting publication"}</b></div>
          <ul class="dispute-reviewers" aria-label="Reviewers">{reviewers.map(answer => <ReviewerEntry answer={answer} />)}</ul></div></section>}
      <nav class="dp-links" aria-label="Record"><span class="rec-ico" aria-hidden="true"><DisputeIcon kind="shield" /></span><a class="link-arrow" href={links.line}>Back to the line</a><a class="link-arrow" href={links.whole}>Whole page</a></nav></>);
  } catch {
    return shell(<><h1>Dispute {ref}</h1><DisputeChip text="Not available right now." /><div class="dv-cmp">{["Wording when reported", "Proposed wording"].map(label => <div><h2 class="lbl">{label}</h2><p class="tx">—</p></div>)}</div>
      <h2 class="dp-h">Reason for the report</h2><p>—</p><h2 class="dp-h">Evidence</h2><p>—</p><h2 class="dp-h">Added evidence</h2><p>—</p></>);
  }
}

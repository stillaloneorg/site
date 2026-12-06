import type { Context, MiddlewareHandler } from "hono";
import { html, raw } from "hono/html";
import { now, type AccountEnv } from "../accounts/session";
import { cookieTheme, Shell } from "../design/shell";
import { Art, ArtDefs, ArtSymbols, collectionArt } from "../home/art";
import { notFoundHandler } from "../pages/routes";
import { readCandidates, readEntries, readHistory, readKit, readProject, readStandings, readStrip,
  type ContestProject, type ContestSlot, type EntryRow, type HistoryRead, type PublicKit, type SavedRound, type StripRead } from "./read";
import type { Batch, Entry, Official, Round } from "./validate";

const repository = "https://github.com/stillaloneorg/contests";
const short = (value: string | null | undefined, length = 12) => value?.slice(0, length) ?? "—";
const roundFile = (round: Round) => `rounds/${round.project}/round-${String(round.round).padStart(3, "0")}.json`;
const recordLink = (saved: SavedRound) => `${repository}/blob/${saved.commit}/${roundFile(saved.value)}`;
const entryLink = (round: Round) => `${repository}/new/main?filename=${encodeURIComponent(`entries/${round.kit}/detect.py`)}`;
export const contestUrl = (id: string) => `/contests/${id}`;
export function contestDate(seconds: number, weekday = true) {
  const date = new Date(seconds * 1000);
  const value = date.toLocaleString("en-GB", { day: "numeric", month: "long", year: "numeric",
    hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "UTC" }).replace(/ at /, ", ") + " UTC";
  return (weekday ? date.toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" }) + " " : "") + value;
}
function DateLine({ seconds, weekday = false }: { seconds: number | null; weekday?: boolean }) {
  return seconds === null ? <>—</> : <time datetime={new Date(seconds * 1000).toISOString()}>{contestDate(seconds, weekday)}</time>;
}
export function signedScore(value: number, others: number[] = []) {
  let digits = 1;
  while (digits < 4 && others.some(other => other !== value && other.toFixed(digits) === value.toFixed(digits))) digits++;
  return (value < 0 ? "−" : "+") + Math.abs(value).toFixed(digits);
}
function authorName(login?: string | null) { return !login ? "—" : login === "ghost" ? "Deleted GitHub account" : "@" + login; }
function authorFor(saved: SavedRound, pr: number) {
  const receipt = saved.value.received.find(item => item.pr === pr);
  return authorName(saved.authors["pr:" + pr] ?? (receipt && saved.authors[String(receipt.author_id)]));
}
function championText(saved: SavedRound, compact = false) {
  const round = saved.value, champion = round.standings?.champion;
  if (!champion) return "No public champion yet.";
  const changed = champion.kind === "champion" && (round.incumbent.kind === "kit" || champion.pr !== round.incumbent.pr || champion.revision !== round.incumbent.revision);
  const identity = champion.kind === "kit" ? "Kit baseline" : `${authorFor(saved, champion.pr)} · #${champion.pr}`;
  if (compact) return `${changed ? "New champion" : "Champion retained"} · ${identity}`;
  return identity;
}
export function contestPhase(project: ContestProject, strip: StripRead | null, at: number) {
  const r = strip?.round;
  if (!strip || strip.refused || r && r.kit_sha256 !== project.data.kit?.sha256) return "—";
  if (project.state === "paused") return "Intake paused";
  if (project.state === "approved" || !r) return "Not open yet";
  if (r.phase === "announced") return "Practice open";
  if (r.phase === "paused") return "Scoring paused";
  if (r.phase === "scored") return "Round scored";
  if (r.phase === "empty" && !r.received.length) return "Closed with no entries";
  if (r.phase === "open" && Date.parse(r.close!) / 1000 > at) return "Open for entries";
  return "Closed to entries";
}
export function contestTakingEntries(project: ContestProject, strip: StripRead | null, at: number) {
  return ["Practice open", "Open for entries"].includes(contestPhase(project, strip, at));
}
export function ContestClose({ strip, at }: { strip: StripRead | null; at: number }) {
  const round = strip?.round;
  if (!strip || strip.refused) return <>—</>;
  if (!round) return <>Opening date pending.</>;
  if (round.phase === "announced") return <>Coming in a few days</>;
  return <>{round.phase === "open" && Date.parse(round.close!) / 1000 > at ? "Closes " : "Closed "}<DateLine seconds={Date.parse(round.close!) / 1000} weekday /></>;
}
function Chevron() {
  return <svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9.5l6 6 6-6" /></svg>;
}
function EntryAction({ round, disabled = false }: { round: Round; disabled?: boolean }) {
  return disabled ? <button class="btn btn-primary" type="button" disabled>Enter on GitHub</button>
    : <a class="btn btn-primary" href={entryLink(round)}>Enter on GitHub</a>;
}
export function RoundStrip({ project, strip, kit, rounds, at }: { project: ContestProject; strip: StripRead | null;
  kit: PublicKit | null; rounds: SavedRound[] | null; at: number }) {
  const round = strip?.round, saved = rounds?.find(s => s.value.round === round?.round);
  const error = !strip || strip.refused ? "Round information is unavailable." : round && round.kit_sha256 !== project.data.kit?.sha256
    ? "The published kit does not match the approved kit." : round && !kit ? "Kit information is unavailable." : null;
  const phase = error ? "—" : contestPhase(project, strip, at), entering = !error && contestTakingEntries(project, strip, at);
  const last = rounds?.find(s => s.value.phase === "scored" && !s.refused && s.value.round !== round?.round);
  const waiting = phase === "Intake paused" || phase === "Scoring paused";
  return <section class="bd rs" aria-label="Round"><div class="rs-top"><div><p class="rs-ph"><span class={"tag " + (entering ? "t-contest" : phase === "Round scored" ? "t-scored" : "t-paused")}>{phase}</span>
    {round && <span class="rs-rd">Round {round.round}</span>}</p>
    <p class={"rs-close" + (error ? " gap" : "")}>{error ? "—" : <ContestClose strip={strip} at={at} />}</p>
    <div class="rs-next">{error ? <>{error}{last && <> Last scored round: <a href={`${contestUrl(project.id)}?round=${last.value.round}#standings`}>Round {last.value.round} · closed {contestDate(Date.parse(last.value.close!) / 1000)}</a></>}</>
      : waiting ? "Waiting for the operator." : !round || project.state === "approved" ? "This contest is waiting to open."
      : phase === "Practice open" ? "Entries made now get a practice score and can enter round 1 when it opens."
      : entering ? "The official test set is made after entries close."
      : round.phase === "empty" ? (round.received.length ? "No entries qualified for this round." : "Closed with no entries")
      : round.phase === "scored" && saved ? championText(saved, true)
      : round.phase === "scoring" ? "Scoring in progress" : "Preparing the round"}</div></div>
    <div class="rs-act">{round && (error ? <EntryAction round={round} disabled /> : entering ? <><EntryAction round={round} /><p class="note">You need a GitHub account to enter.</p></>
      : waiting ? <a class="btn btn-outline" href="#kit">Read the rules</a>
      : round.phase === "scored" ? <a class="btn btn-primary" href="#standings">See standings</a>
      : round.phase === "empty" ? <a class="btn btn-outline" href="#past">View past rounds</a>
      : saved ? <a class="btn btn-outline" href={recordLink(saved)}>View round record</a> : null)}</div></div>
    <div class="rs-nums" style={`--n:${round && !["announced", "open"].includes(round.phase) ? 3 : 2}`}>
      <div><span class="stage-l">Entries received</span><span class="stage-n">{strip?.received ?? "—"}</span></div>
      {round && !["announced", "open"].includes(round.phase) && <div><span class="stage-l">Entries admitted</span><span class="stage-n">{round.admitted_count}</span></div>}
      <div class="wide"><span class="stage-l">Updated</span><span class="stage-n sm"><DateLine seconds={strip?.updated ?? null} /></span></div></div>
  </section>;
}
const reviewPhrases: Record<string, string> = { embedded_data: "Embedded data", obfuscation: "Hidden or disguised code", network: "Network access",
  file_access: "File access outside the allowed folders", processes: "Extra processes", resources: "Resource use", interface: "Program interface" };
const operatorPhrases: Record<string, string> = { changed_after_review: "The file changed after review.", not_approved: "Approval could not be verified.",
  not_frozen: "The frozen inputs could not be verified.", limit_unavailable: "The runner is unavailable.", private_mounted: "The runner is unavailable." };
function RunResult({ result, kit, official = false, full = true, resultHref = "#standings" }: { result: { status: string; score: number | null; reason: string | null };
  kit: PublicKit | null; official?: boolean; full?: boolean; resultHref?: string }) {
  if (result.status === "scored" && result.score !== null) return <><b>{official ? "Official score" : "Practice score"}</b>{" "}<span class="sc">{signedScore(result.score)}</span>{official && full && <p><a href={resultHref}>View result</a></p>}</>;
  if (result.status === "running") return <b>Practice running</b>;
  if (["waiting", "refused"].includes(result.status)) return <><b>Waiting for the operator</b>{full && <><p class="why">You do not need to send the file again.</p><p class="why">{operatorPhrases[result.reason ?? ""]}</p></>}</>;
  const title = result.status === "timeout" ? "Timed out" : result.status === "limit" ? "Limit reached" : "Invalid output";
  const words = result.status === "timeout" ? "The program exceeded the time limit." : result.status === "limit"
    ? "The program exceeded a kit limit." : "The program did not produce a valid result. Check the output rules.";
  return <><b>{title}</b> · No score{full && <p class="why">{words}{result.status === "limit" && kit?.limit_labels[result.reason ?? ""] && <> {kit.limit_labels[result.reason!]}</>}</p>}</>;
}
function Practice({ revision, changed, kit, full = true }: { revision?: Entry["revisions"][number]; changed?: boolean; kit: PublicKit | null; full?: boolean }) {
  if (!revision) return <><b>{changed ? "Revision changed" : "Received"}</b>{full && <p class="why">{changed ? "This revision needs a new review." : "Waiting for review."}</p>}</>;
  if (revision.review.verdict === "refused") return <><b>Review refused</b>{full && <><p>Reason · {reviewPhrases[revision.review.reason]}</p><p class="why">Update the file in your pull request to request another review.</p></>}</>;
  if (revision.practice === null) return <b>Practice queued</b>;
  return <RunResult result={revision.practice} kit={kit} full={full} />;
}
function Weekly({ row, round, revision, kit, full = true }: { row: EntryRow; round: Round | null; revision: string; kit: PublicKit | null; full?: boolean }) {
  const receipt = round?.received.find(item => item.pr === row.pr && item.revision === revision);
  const outcome = receipt?.outcome;
  const result = round?.results.find(item => item.pr === row.pr && item.revision === revision);
  if (result) return <RunResult result={result.official} kit={kit} official full={full} resultHref={`?round=${round!.round}&entry=${row.pr}#pr-${row.pr}`} />;
  if (outcome === "admitted") return <b>Entered in round {round!.round}</b>;
  const latest = row.heads.at(-1);
  if (outcome === "withdrawn" || !receipt && latest?.state === "closed" && latest.closed_at !== null &&
      (!round?.close || latest.closed_at < Date.parse(round.close) / 1000)) return <b>Withdrawn before close</b>;
  if (outcome === "duplicate") return <b>Same program as an earlier entry.</b>;
  if (outcome === "not_eligible" || row.heads.at(-1)?.project === null) return <><b>Not an entry</b>{full && <p class="why">The pull request changes files other than the entry file.</p>}</>;
  if (outcome === "changed_after_review") return <p>The file changed after review.</p>;
  if (outcome === "not_reviewed") return <p>Waiting for review.</p>;
  if (outcome === "refused") return <b>Review refused</b>;
  if (full && round && ["announced", "open"].includes(round.phase)) return <p class="dash"><ContestClose strip={{ round, refused: null, received: null, updated: null }} at={now()} /></p>;
  return null;
}
export function ContestEntries({ rows, round, kit, selectedEntry }: { rows: EntryRow[] | null; round: Round | null; kit: PublicKit | null; selectedEntry?: number }) {
  return <section class="csec" id="entries"><div class="cs-h"><div class="cs-hl"><h2>Entries</h2>
    {round && !!rows?.length && <p class="cs-sub">Round {round.round} · {rows.length} {rows.length === 1 ? "entry" : "entries"}</p>}</div></div><div class="bd ent">
    {rows === null ? <p class="cs-msg">— Entry information is unavailable.</p> : !rows.length ? <p class="cs-msg">No entries yet.</p> : <>
      <div class="br-h" aria-hidden="true">{["Pull request", "Submitted by", "Received", "Practice", "Weekly round"].map(word => <span>{word}</span>)}</div>
      {rows.map(row => {
        const head = row.heads.at(-1), revision = head?.head ?? row.entry?.revisions.at(-1)?.revision ?? "";
        const reviewed = row.entry?.revisions.find(r => r.revision === revision), changed = !reviewed && !!row.entry?.revisions.length;
        const prior = [...new Set([...(row.entry?.revisions.map(r => r.revision) ?? []), ...(round?.received.filter(r => r.pr === row.pr).map(r => r.revision) ?? [])])].filter(r => r !== revision);
        const received = row.heads.find(h => h.head === revision)?.observed_at ?? null;
        const late = round?.close && received !== null && received >= Date.parse(round.close) / 1000;
        return <details class="br" id={`pr-${row.pr}`} open={row.pr === selectedEntry}><summary class="br-main">
          <span class="e-pr"><span class="nm-btn"><span class="nm">#{row.pr}</span><Chevron /></span><span class="e-rev">{short(revision, 7)}</span></span>
          <span class="e-by">{authorName(row.login)}{row.entry?.project_entry && <span class="ctag">Project entry</span>}</span>
          <span class="e-rc"><DateLine seconds={received} /></span>
          <span class="es p"><span class="lbl">Practice</span><span><Practice revision={reviewed} changed={changed} kit={kit} full={false} /></span></span>
          <span class="es w"><span class="lbl">Weekly round</span><span><Weekly row={row} round={round} revision={revision} kit={kit} full={false} /></span></span>
        </summary><div class="xb"><p class="xmeta"><span>Pull request <b class="mono">#{row.pr}</b></span><span>Submitted by <b>{authorName(row.login)}</b>{row.login !== "ghost" && <> · <a href={`?author=${row.author_id}#yours`}>View author history</a></>}</span></p>
          <div class="xcols ec"><div class="xgrp"><p class="xl">Practice</p><div><Practice revision={reviewed} changed={changed} kit={kit} /></div></div>
            <div class="xgrp"><p class="xl">Weekly round</p><div><Weekly row={row} round={round} revision={revision} kit={kit} /></div></div></div>
          <div class="rvs"><p class="xl sub">Revision</p><p class="revision-line"><span class="mono">{short(revision, 7)}</span>{late && <span>Received after close · This revision can enter a later open round.</span>}</p>
            {!!prior.length && <><p class="xl sub">Earlier revisions</p>{prior.map(rev => <div class="revision-line"><span class="mono">{short(rev, 7)}</span><span><Practice revision={row.entry?.revisions.find(r => r.revision === rev)} kit={kit} /></span><span><Weekly row={row} round={round} revision={rev} kit={kit} /></span></div>)}</>}
          </div><div class="xlinks"><a href={`${repository}/pull/${row.pr}`}>View pull request</a><a href={`${repository}/commit/${revision}`}>View revision</a></div>
          {row.pr === selectedEntry && round?.results.find(r => r.pr === row.pr) && <Evidence result={round.results.find(r => r.pr === row.pr)!.official} kit={kit} />}
        </div></details>;
      })}</>}
  </div></section>;
}
function limitValue(key: string, value: number) {
  if (key === "wall_seconds") return value + " s";
  if (["memory", "scratch_bytes", "result_bytes", "log_bytes", "entry_bytes"].includes(key)) {
    for (const [size, unit] of [[1073741824, "GiB"], [1048576, "MiB"], [1024, "KiB"]] as const) if (value >= size && value % size === 0) return value / size + " " + unit;
    return value + " B";
  }
  return String(value);
}
function Evidence({ result, kit }: { result: Official; kit: PublicKit | null }) {
  const labels: [string, unknown][] = [["Units", result.units], ["Plants", result.plants], ["Recovered", result.recovered], ["Counted candidates", result.candidates],
    ["Known objects set aside", result.set_aside], ["Kit fingerprint", short(result.kit_sha256)], ["Program fingerprint", short(result.entry_sha256)],
    ["Set fingerprint", short(result.set_sha256)], ["Scoring code version", short(result.scorer_commit, 7)],
    ["Run limits", Object.entries(result.limits ?? {}).map(([key, value]) => `${kit?.limit_labels[key] ?? ""} ${limitValue(key, value)}`).join(" · ")],
    ["Independent replay", { agreed: "Agreed", pending: "Pending", did_not_agree: "Did not agree" }[result.replay]]];
  return <details class="ev"><summary>View evidence</summary><div class="ev-in"><dl class="ev-dl">{labels.map(([label, value]) => <><dt>{label}</dt><dd>{value == null ? "—" : String(value)}</dd></>)}</dl>
    <div><div class="ev-h"><p class="xl">Recovery by bin</p><p class="xl">Recovered / total</p></div>
      {Object.entries(kit?.bin_labels ?? {}).flatMap(([family, label]) => {
        const bin = result.bins?.[family];
        return typeof label === "string" ? [[label, typeof bin === "string" ? bin : "—"]] : Object.entries(label).map(([key, name]) => [name, typeof bin === "object" ? bin[key] : "—"]);
      }).map(([label, value]) => {
        const counts = /^(\d+)\/(\d+)$/.exec(value ?? "");
        return <div class="bin-row"><span>{label}</span><span class="bin-bar">{counts && <i style={`width:${Number(counts[2]) ? Number(counts[1]) / Number(counts[2]) * 100 : 0}%`} />}</span><span class="mono">{counts ? `${counts[1]} / ${counts[2]}` : "—"}</span></div>;
      })}
    </div></div></details>;
}
function Champion({ saved }: { saved: SavedRound }) {
  const r = saved.value, ranked = r.standings!.ranked, champion = r.standings!.champion;
  const changed = champion.kind === "champion" && (r.incumbent.kind === "kit" || champion.pr !== r.incumbent.pr || champion.revision !== r.incumbent.revision);
  const top = r.results.find(result => result.pr === (changed && champion.kind === "champion" ? champion.pr : ranked[0]?.pr));
  const comparator = r.incumbent_result?.status === "scored" ? r.incumbent_result : r.kit_result;
  const comparison = comparator?.status === "scored" && top?.official.bootstrap?.conclusion !== "no_champion";
  const range = top?.official.bootstrap?.interval;
  const unique = changed || ranked.filter(row => row.place === ranked[0]?.place).length === 1;
  return <div class="chl"><p class="chl-1"><span class="tag t-contest">{changed ? "New champion" : "Champion retained"}</span><span><b>{championText(saved)}</b></span></p>
    <p class="chl-2"><span>{r.incumbent.kind === "kit" ? <>Kit baseline <b>{r.incumbent_result?.score == null ? "—" : signedScore(r.incumbent_result.score)}</b></>
      : <>Previous champion <b>{authorFor(saved, r.incumbent.pr)} · #{r.incumbent.pr}</b></>}</span>
      {range && unique && comparison && <span>Difference from the program to beat · <b class="mono">Range {signedScore(range[0])} to {signedScore(range[1])}</b></span>}</p>
    {!changed && <p>{!ranked.length ? "No qualifying challenger." : !comparison ? "No comparison available." : "Challenger did not show a clear improvement."}</p>}
    {r.incumbent.kind === "champion" && r.incumbent_result?.status !== "scored" && <p>The champion did not score on this set; challengers were compared with the kit baseline.</p>}
    {!comparison && !!ranked.length && changed && <p>No comparison available.</p>}
  </div>;
}
export function ContestChart({ saved, phone = false }: { saved: SavedRound; phone?: boolean }) {
  const round = saved.value, rows = round.standings?.ranked ?? [], scores = rows.map(row => row.score);
  const baseline = round.incumbent.kind === "kit" ? round.incumbent_result?.score : round.kit_result?.score;
  const values = [...scores, baseline ?? 0, 0];
  const span = Math.max(...values) - Math.min(...values) || 1;
  const magnitude = Math.pow(10, Math.floor(Math.log10(span))), step = span < magnitude * 2 ? magnitude / 5 : magnitude;
  const lo = Math.floor(Math.min(...values, -step) / step) * step, hi = Math.ceil(Math.max(...values, step) / step) * step;
  const width = phone ? 326 : 1120, left = phone ? 72 : 230, right = width - (phone ? 60 : 90), height = 46 + rows.length * 34;
  const x = (value: number) => left + (value - lo) / (hi - lo) * (right - left);
  const ticks = Array.from({ length: Math.round((hi - lo) / step) + 1 }, (_, i) => Number((lo + i * step).toPrecision(12)));
  return <svg xmlns="http://www.w3.org/2000/svg" class={phone ? "contest-chart phone" : "contest-chart wide"} viewBox={`0 0 ${width} ${height}`} width={width} height={height} role="img" aria-label={`Official score · Round ${round.round}`}>
    <title>Official score · Round {round.round}</title>
    {ticks.map(tick => <><line class={tick === 0 ? "c-axis" : "c-grid"} x1={x(tick)} x2={x(tick)} y1={26} y2={height - 4} />
      {(!phone || Math.round(tick / step) % 2 === 0 || tick === lo) && <text class="c-tick" x={x(tick)} y={14} text-anchor="middle">{tick === 0 ? "0" : signedScore(tick).replace(/\.0$/, "")}</text>}</>)}
    {baseline !== null && baseline !== undefined && <><line class="c-base" x1={x(baseline)} x2={x(baseline)} y1={26} y2={height - 4} /><text class="c-basel" x={left} y={height - 1}>Kit baseline {signedScore(baseline)}</text></>}
    {rows.map((row, i) => {
      const y = 42 + i * 34, champion = round.standings?.champion;
      return <><text class="c-name" x={0} y={y + 4}>#{row.pr}{!phone && <tspan class="c-eff" dx={8}>{authorFor(saved, row.pr)}</tspan>}</text>
        <rect class={"c-bar" + (champion?.kind === "champion" && champion.pr === row.pr ? " top" : "")} x={x(Math.min(0, row.score))} y={y - 8} width={Math.max(1.5, Math.abs(x(row.score) - x(0)))} height={16} rx={2} />
        <text class="c-val" x={width} y={y + 4} text-anchor="end">{signedScore(row.score, scores)}</text></>;
    })}
  </svg>;
}
export function ContestStandings({ saved, kit, title, selected = false }: { saved: SavedRound; kit: PublicKit | null; title: string; selected?: boolean }) {
  const r = saved.value, ranked = r.standings!.ranked, scores = ranked.map(row => row.score);
  const projects = r.results.filter(row => r.received.find(item => item.pr === row.pr)?.project_entry && row.official.status === "scored");
  const baseline = r.incumbent.kind === "kit" ? r.incumbent_result : r.kit_result;
  return <section class="csec" id="standings"><div class="st-top"><div class="cs-hl"><h2>Standings</h2><p class="cs-sub">{selected ? "" : "Current round · "}Round {r.round} · closed {contestDate(Date.parse(r.close!) / 1000)}</p></div><Champion saved={saved} /></div>
    <div class="rkb"><div class="bd-h"><div class="bd-top"><h3>{selected ? `Round ${r.round}` : "Current round"}</h3><span class="cnt">{ranked.length} {ranked.length === 1 ? "ranked entry" : "ranked entries"}</span></div>
      <p class="bd-rule">Contest entries earn no site points or badges.</p></div>
      <table class="ctbl"><caption class="sr-only">{selected ? "" : "Current round · "}Round {r.round}</caption><thead><tr>{["Place", "Program", "PR author", "Official score", ""].map(label => <th scope="col">{label}</th>)}</tr></thead>
      <tbody>{ranked.map(row => <tr class={r.standings!.champion.kind === "champion" && r.standings!.champion.pr === row.pr ? "champion" : ""}>
        <td class="rk">{row.place}</td><th scope="row"><a href={`#pr-${row.pr}`}>#{row.pr}</a> <span class="rv">{short(row.revision, 7)}</span>
          {r.standings!.champion.kind === "champion" && r.standings!.champion.pr === row.pr && <span class="tag t-contest">Champion</span>}
          {ranked.filter(other => other.place === row.place).length > 1 && <span class="tag t-paused">Shared place {row.place}</span>}</th>
        <td>{authorFor(saved, row.pr)}</td><td class="ps">{signedScore(row.score, scores)}</td><td><a href={`?round=${r.round}&entry=${row.pr}#pr-${row.pr}`}>View result</a></td></tr>)}
        {!ranked.length && <tr><td class="cs-msg" colspan={5}>{projects.length ? "Only project entries scored this round." : "No ranked entries this round."}</td></tr>}</tbody>
      <tbody><tr><th class="bdiv" scope="rowgroup" colspan={5}>Project entries</th></tr>
        {projects.map(row => <tr class="un"><td></td><th scope="row">#{row.pr} <span class="rv">{short(row.revision, 7)}</span> <span class="tag t-paused">Project entry · unranked</span></th><td>{authorFor(saved, row.pr)}</td><td class="ps">{signedScore(row.official.score!)}</td><td></td></tr>)}
        <tr class="un"><td></td><th scope="row">Kit baseline</th><td></td><td class="ps">{baseline?.score == null ? "—" : signedScore(baseline.score)}</td><td></td></tr></tbody></table></div>
    {ranked.length > 0 && <figure class="cf st-chart"><div class="cf-h"><div><h3 class="cf-t">Official score</h3><p class="cf-s">Round {r.round} · closed {contestDate(Date.parse(r.close!) / 1000)}</p></div>
      <a class="cf-save" href={`${contestUrl(r.project)}/chart/round-${String(r.round).padStart(3, "0")}.svg`}><svg class="ic-dl" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14" /></svg><span class="lbl">Save as image</span></a></div>
      <ContestChart saved={saved} /><ContestChart saved={saved} phone /><p class="cf-key"><span><i class="k-bar" />Official score</span><span><i class="k-dot2" />Kit baseline</span></p>
      <figcaption class="cf-foot">{title} · stillalone.org{contestUrl(r.project)} · Round {r.round} · closed {contestDate(Date.parse(r.close!) / 1000)}</figcaption></figure>}
    <p class="publication"><a href={recordLink(saved)}>{r.earlier.length ? "Corrected result" : "Published result"}</a>{r.earlier.map(commit => <> · <a href={`${repository}/blob/${commit}/${roundFile(r)}`}>Earlier publication</a></>)}</p>
  </section>;
}
function ContestHistory({ history, round, rounds, kit, page, project }: { history: HistoryRead | null; round: Round | null; rounds: SavedRound[] | null; kit: PublicKit | null; page: number; project: string }) {
  const heading = history?.state === "public" ? "Entries by " + authorName(history.login) : "Your entries";
  const pageLink = (page: number) => raw(`${contestUrl(project)}?${history?.author == null ? "" : `author=${history.author}&`}page=${page}#yours`);
  return <section class="csec" id="yours" data-private={history?.state === "matched" ? "" : undefined}><div class="cs-h"><h2>{heading}</h2></div><div class="hist">
    {!history ? <p>Entry history is unavailable.</p> : history.state === "out" ? <div class="hist-msg"><div><p>You can follow any public entry.</p><p class="muted">Sign in to see entries matched to your account.</p></div><div class="btns"><a class="btn btn-quiet btn-sm" href="/sign-in">Sign in</a><a href="#entries">View public entries</a></div></div>
      : history.state === "unmatched" ? <><p>This account has no verified match to a GitHub author.</p><p>You can still find your entry through its pull request.</p></>
      : !history.rows.length ? <div class="hist-msg"><p>You have no entries in this contest yet.</p><a href="#enter">How to enter</a></div> : <>
        <table class="ptab"><caption class="sr-only">{heading}</caption><thead><tr>{["Round", "Pull request", "Revision", "Practice score", "Official result"].map(label => <th scope="col">{label}</th>)}</tr></thead><tbody>{history.rows.map(row => {
          const revision = row.heads.at(-1)?.head ?? row.entry?.revisions.at(-1)?.revision ?? "";
          const frozen = rounds?.filter(saved => saved.value.received.some(item => item.pr === row.pr)) ?? [];
          const currentRound = frozen.find(saved => saved.value.received.some(item => item.pr === row.pr && item.revision === revision))?.value ?? round;
          const older = [...new Set([...(row.entry?.revisions.map(item => item.revision) ?? []),
            ...frozen.flatMap(saved => saved.value.received.filter(item => item.pr === row.pr).map(item => item.revision))])].filter(item => item !== revision);
          return <><tr><th scope="row">{currentRound && `Round ${currentRound.round}`}</th><td><a href={`${repository}/pull/${row.pr}`}>#{row.pr}</a></td><td class="mono">{short(revision, 7)}</td>
            <td><Practice revision={row.entry?.revisions.find(r => r.revision === revision)} changed={!!row.entry?.revisions.length} kit={kit} /></td><td>{rounds === null ? "Result unavailable." : <Weekly row={row} round={currentRound} revision={revision} kit={kit} />}</td></tr>
            {older.map(revision => {
              const pinned = frozen.find(saved => saved.value.received.some(item => item.pr === row.pr && item.revision === revision));
              return <tr class="sub"><th scope="row">Earlier revisions{pinned && <> · Round {pinned.value.round}</>}</th><td>#{row.pr}</td><td class="mono">{short(revision, 7)}</td><td><Practice revision={row.entry?.revisions.find(item => item.revision === revision)} kit={kit} /></td><td><Weekly row={row} round={pinned?.value ?? null} revision={revision} kit={kit} /></td></tr>;
            })}</>;
        })}</tbody></table><p class="hist-foot">{page > 1 && <a href={pageLink(page - 1)}>Newer entries</a>}{history.more && <a href={pageLink(page + 1)}>Older entries</a>}<a href="#entries">View public entries</a></p></>}
  </div></section>;
}
export function ContestChecking({ batches }: { batches: Batch[] | null }) {
  return <section class="csec" id="checking"><div class="cs-h"><div class="cs-hl"><h2>Candidates for checking</h2><p class="cs-sub">These candidates come from a separate run on real data.</p></div></div><div class="chk">
    {batches === null ? <><p class="cs-msg">Checking hand-off unavailable.</p><div class="rs-nums"><div>Awaiting delivery <span>—</span></div><div>Sent for checking <span>—</span></div></div></>
      : !batches.length ? <p class="cs-msg">No run on real data yet.</p> : batches.map(batch => <div><div class="chk-top"><div><p>{!batch.candidates ? "No candidates found in this run." : batch.acknowledged === batch.candidates ? `To be checked · ${batch.acknowledged} sent for checking`
        : batch.acknowledged ? `${batch.acknowledged} sent · ${batch.candidates - batch.acknowledged} waiting` : "Waiting for the checking queue."}</p>
        <dl class="chk-src"><dt>Program</dt><dd><a href={`${repository}/pull/${batch.program.pr}`}>#{batch.program.pr}</a> · {short(batch.program.revision, 7)}</dd><dt>Public source</dt><dd>{batch.source.name} · {batch.source.release}</dd></dl></div>
        {batch.destination && <a class="link-arrow" href={`/work?open=${batch.destination}`}>View checking project</a>}</div><div class="rs-nums" style="--n:2"><div><span class="stage-l">Awaiting delivery</span><span class="stage-n">{batch.candidates - batch.acknowledged}</span></div><div><span class="stage-l">Sent for checking</span><span class="stage-n">{batch.sent ? batch.acknowledged : "—"}</span></div></div></div>)}
  </div></section>;
}
function PastRounds({ rounds, pinned }: { rounds: SavedRound[] | null; pinned: boolean }) {
  const scored = rounds?.filter(saved => saved.value.phase === "scored" && !saved.refused).sort((a, b) => a.value.round - b.value.round);
  const groups = [...new Set(scored?.map(saved => saved.value.kit_sha256))];
  return <section class="csec" id="past"><div class="cs-h"><div class="cs-hl"><h2>Past rounds</h2>
    {scored && <p class="cs-sub">{scored.length} {scored.length === 1 ? "past round" : "past rounds"}</p>}</div></div><div class="bd">
    {rounds === null ? <p class="cs-msg">Standings unavailable.</p> : !scored?.length ? <div class="cs-msg"><p>No official rounds yet.</p><p>No public champion yet.{pinned && <> <a href="#kit">Kit baseline</a></>}</p></div>
      : groups.map(kit => <><h3 class="bdiv kit">Scored with kit {short(kit)}. Scores compare only within one kit.</h3>{scored.filter(saved => saved.value.kit_sha256 === kit).map(saved => <div class="pr-row"><div><p class="pr-t">Round {saved.value.round} · closed {contestDate(Date.parse(saved.value.close!) / 1000)}</p>
        <p class="pr-s">{saved.value.standings?.champion.kind === "kit" ? "No public champion yet." : <>Champion {championText(saved)}</>} · <a href={recordLink(saved)}>{saved.value.earlier.length ? "Corrected result" : "Published result"}</a>{saved.value.earlier.map(commit => <> · <a href={`${repository}/blob/${commit}/${roundFile(saved.value)}`}>Earlier publication</a></>)}</p></div>
        <a class="link-arrow" href={`${contestUrl(saved.value.project)}?round=${saved.value.round}#standings`}>View this round</a></div>)}</>)}
  </div></section>;
}
function HowToEnter({ project, round, entering, disabled }: { project: ContestProject; round: Round | null; entering: boolean; disabled: boolean }) {
  return <section class="csec" id="enter"><div class="hte"><div><h2>How to enter</h2><p class="lead">A pull request proposes your file for review. It is public.</p>
    <ol class="hsteps"><li><span><a href={repository}>Open the contest repository</a></span></li>{["Make a copy on GitHub.", "Add the program at the entry location in the rules.", "Sign off the commit in your name.", "Open a pull request back to the contest repository."].map(words => <li><span>{words}</span></li>)}</ol>
    {round && <div class="hte-go">{entering || disabled ? <><EntryAction round={round} disabled={disabled} /><p class="note">You need a GitHub account to enter.</p></> : <a class="btn btn-outline" href="#kit">Read the rules</a>}</div>}
    <p class="note">Your pull request shows what happens next.</p><p class="hte-links"><a href="#past">View past rounds</a><a href="#yours">Your entries</a></p></div>
    <div class="agent"><p class="agent-h">Your agent can prepare the program for you.</p><div class="instr wrapline"><p class="instr-line" data-copy-text tabindex={0}>Prepare a detector for {project.data.title} using the linked kit. Give me the file and the steps to submit it.</p>
      <button class="copy-ico" type="button" data-copy-line data-copy="Copy" data-copied="Copied" aria-label="Copy the line"><svg class="ico-copy" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="8.5" y="8.5" width="11" height="11" rx="2" /><path d="M15.5 8.5V6.5a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2" /></svg><svg class="ico-ok" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg><span class="sr-only" data-copy-label>Copy</span></button></div><span class="sr-only" aria-live="polite" id="copyLive" /></div></div>
  </section>;
}
function KitRules({ kit, round, champion }: { kit: PublicKit; round: Round; champion?: SavedRound }) {
  const base = `${repository}/blob/${round.kit_commit}/kits/${round.kit}`;
  const current = champion?.value.standings?.champion;
  return <section class="kx" id="kit"><div class="kx-grid"><div><h2>Kit and rules</h2><p class="kx-links">
    {[["Read the rules", `${base}/RULES.md`], ["Practice data", `${repository}/tree/${round.kit_commit}/kits/${round.kit}/practice`],
      ["Injection tool", `${base}/inject.py`], ["Scoring code", `${repository}/blob/${round.scorer_commit}/scorer/score.py`],
      [current?.kind === "champion" ? "Current champion" : "Kit baseline", current?.kind === "champion" ? `${repository}/blob/${current.revision}/entries/${round.kit}/detect.py` : `${base}/incumbent/detect.py`]].map(([label, href]) => <a class="case" href={href}>{label}</a>)}
    </p><table class="ptab kxt"><caption class="sr-only">Kit and rules</caption><tbody><tr><th scope="row">Kit fingerprint</th><td class="r m">{short(round.kit_sha256)}</td></tr><tr><th scope="row">Match rule</th><td class="r">{kit.match_rule_text}</td></tr><tr><th scope="row">Candidate penalty (λ)</th><td class="r v">{kit.lambda}</td></tr>
      <tr class="grp"><th scope="rowgroup" colspan={2}>Limits per unit</th></tr>{Object.entries(kit.limits).map(([key, value]) => <tr><th scope="row">{kit.limit_labels[key]}</th><td class="r v">{limitValue(key, value)}</td></tr>)}</tbody></table></div>
    <div class="kx-side"><p class="dry-line">Score = plants recovered − {kit.lambda} × average counted candidates per unit.</p>{["Plants are test objects added to the hidden data so the score can count what a program finds.", "Known objects are counted separately.", "The official test set is made after entries close.", "Practice scores do not set places.", "Contest entries earn no site points or badges."].map(words => <p class="dry-sub">{words}</p>)}</div></div></section>;
}
export function ContestBody({ project, strip, kit, rows, rounds, history, batches, at, selectedRound, selectedEntry, page = 1, heading: Heading = "h1" }: {
  project: ContestProject; strip: StripRead | null; kit: PublicKit | null; rows: EntryRow[] | null; rounds: SavedRound[] | null;
  history: HistoryRead | null; batches: Batch[] | null; at: number; selectedRound?: number; selectedEntry?: number; page?: number; heading?: "h1" | "h2" | "h3";
}) {
  const round = strip?.round ?? null;
  const scored = rounds?.find(saved => saved.value.phase === "scored" && !saved.refused && saved.value.round === (selectedRound ?? round?.round));
  const mismatch = !!round && round.kit_sha256 !== project.data.kit?.sha256;
  const disabled = strip === null || !!strip.refused || mismatch || !!round && !kit;
  const art = collectionArt(project.id);
  return <div class="wrap contest-page dhead cx-foot"><nav class="crumbs" aria-label="Breadcrumb"><ol><li><a href="/work">Work</a></li><li><span aria-current="page">{project.data.title}</span></li></ol></nav>
    <div class="ch-head"><div class={art ? "ch-id" : ""}>{art && <><ArtDefs /><ArtSymbols ids={[project.id]} placements={{ [project.id]: ["tile"] }} /><div class="xpic" aria-hidden="true"><Art id={project.id} placement="tile" /></div></>}
      <div><p class="eb">Science · Detector contest</p><Heading>{project.data.title}</Heading>{kit && <p class="ch-kit">{kit.summary}</p>}</div></div></div>
    <RoundStrip project={project} strip={strip} kit={kit} rounds={rounds} at={at} />
    {selectedRound && <p class="publication"><a href={contestUrl(project.id) + "#standings"}>Back to current round</a></p>}
    {scored && <ContestStandings saved={scored} kit={kit} title={project.data.title} selected={!!selectedRound} />}
    {(round || strip === null) && <ContestEntries rows={rows} round={scored?.value ?? round} kit={kit} selectedEntry={selectedEntry} />}
    <ContestHistory history={history} round={round} rounds={rounds} kit={kit} page={page} project={project.id} />
    <ContestChecking batches={batches} /><PastRounds rounds={rounds} pinned={!!round} />
    <HowToEnter project={project} round={round} entering={!disabled && contestTakingEntries(project, strip, at)} disabled={disabled} />
    {round && kit && <KitRules kit={kit} round={selectedRound && scored ? scored.value : round} champion={rounds?.find(saved => saved.value.phase === "scored" && !saved.refused && saved.value.kit_sha256 === (selectedRound && scored ? scored.value : round).kit_sha256)} />}
  </div>;
}
export const contestCache: MiddlewareHandler<AccountEnv> = async (c, next) => {
  await next();
  c.header("Cache-Control", c.var.person ? "private, no-store" : "private, no-cache");
};
export async function contestPage(c: Context<AccountEnv>) {
  const id = c.req.param("project")!;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) return notFoundHandler(c);
  const project = await readProject(c.env.DB, id);
  if (!project) return notFoundHandler(c);
  const page = Math.max(1, Math.min(1000000, Number(c.req.query("page")) || 1)) | 0;
  const requestedAuthor = c.req.query("author"), author = requestedAuthor && /^[1-9]\d*$/.test(requestedAuthor) && Number.isSafeInteger(Number(requestedAuthor)) ? Number(requestedAuthor) : null;
  const [strip, rows, rounds, history, batches] = await Promise.all([readStrip(c.env.DB, id), readEntries(c.env.DB, id), readStandings(c.env.DB, id),
    readHistory(c.env.DB, id, c.var.person?.id ?? null, author, page), readCandidates(c.env.DB, id)]);
  const selectedRound = /^\d+$/.test(c.req.query("round") ?? "") ? Number(c.req.query("round")) : undefined;
  const kitRound = rounds?.find(saved => saved.value.round === selectedRound && saved.value.phase === "scored" && !saved.refused)?.value ?? strip?.round;
  const kit = kitRound ? await readKit(c.env.DB, id, kitRound.kit_commit) : null;
  const selectedEntry = /^[1-9]\d*$/.test(c.req.query("entry") ?? "") ? Number(c.req.query("entry")) : undefined;
  const person = c.var.person;
  return c.html(html`<!DOCTYPE html>${<Shell title={project.data.title} theme={cookieTheme(c)} current="Work" user={person && { handle: "@" + person.handle, points: person.points }}>
    <link rel="stylesheet" href="/assets/contests/v1/contests.css" /><link rel="stylesheet" href="/assets/home/v1/art.css" />
    <ContestBody project={project} strip={strip} kit={kit} rows={rows} rounds={rounds} history={history} batches={batches} at={now()} selectedRound={selectedRound} selectedEntry={selectedEntry} page={page} />
    <script defer src="/assets/static-pages/v2/pages.js" />
  </Shell>}`);
}
export async function contestChart(c: Context<AccountEnv>) {
  const id = c.req.param("project")!, file = /^round-(\d{3,})\.svg$/.exec(c.req.param("file") ?? "");
  if (!file || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) return notFoundHandler(c);
  const project = await readProject(c.env.DB, id);
  if (!project) return notFoundHandler(c);
  const rounds = await readStandings(c.env.DB, id), saved = rounds?.find(saved => saved.value.round === Number(file[1]) && saved.value.phase === "scored" && !saved.refused);
  if (!saved || !saved.value.standings?.ranked.length) return notFoundHandler(c);
  // Read the versioned same-origin assets, as Benchmark does. No GitHub or external request.
  const styles = await Promise.all(["/assets/v5/tokens.css", "/assets/contests/v1/contests.css"].map(async path => {
    const response = await c.env.ASSETS.fetch(new Request(new URL(path, c.req.url)));
    if (!response.ok) throw new Error("Contest chart styles unavailable");
    return response.text();
  }));
  const tokens = [...styles[0].matchAll(/(:root(?:\[data-theme="dark"\])?)\s*\{([^{}]*)\}/g)]
    .map(([, selector, block]) => `${selector}{${[...block.matchAll(/(--[\w-]+)\s*:\s*([^;{}]+)/g)]
      .filter(([, name]) => ["--surface", "--text", "--text-2", "--hair", "--action", "--font", "--mono"].includes(name))
      .map(([, name, value]) => `${name}:${value};`).join("")}}`).join("\n");
  const chartStyle = [...styles[1].matchAll(/(\.contest-chart\s+(?:text|\.[\w.-]+))\s*\{([^{}]*)\}/g)]
    .map(([, selector, body]) => `${selector}{${body}}`).join("\n");
  const width = 1168, height = 172 + saved.value.standings.ranked.length * 34;
  const image = <svg xmlns="http://www.w3.org/2000/svg" viewBox={`0 0 ${width} ${height}`} width={width} height={height}
    data-theme={cookieTheme(c)} role="img" aria-label={`Official score · Round ${saved.value.round}`}>
    <style>{tokens + chartStyle + "\n.frame{fill:var(--surface)}text{fill:var(--text);font:13px var(--font)}.image-title{font-size:22px;font-weight:600}"}</style>
    <rect class="frame" width={width} height={height} />
    <text x={24} y={32} class="image-title">{project.data.title} · Official score</text>
    <text x={24} y={56}>Round {saved.value.round} · closed {contestDate(Date.parse(saved.value.close!) / 1000)}</text>
    <g transform="translate(24 80)"><ContestChart saved={saved} /></g>
    <text x={24} y={height - 16}>stillalone.org{contestUrl(id)} · Kit baseline</text>
  </svg>;
  return c.body(String(await image), 200, { "Content-Type": "image/svg+xml; charset=utf-8", "Content-Disposition": `attachment; filename="round-${file[1]}.svg"`, "X-Content-Type-Options": "nosniff" });
}

export function ContestSlotCard({ slot, at }: { slot: ContestSlot; at: number }) {
  return <article class="card card-open"><div class="card-body"><p class="card-src">Detector contest</p><h4 class="card-name"><a href={contestUrl(slot.project.id)}>{slot.project.data.title}</a></h4>
    <p class="card-live">{contestPhase(slot.project, slot.strip, at)}</p><p class="card-live"><ContestClose strip={slot.strip} at={at} /></p>
    <p class="card-live">{slot.strip?.received == null ? "—" : `${slot.strip.received} ${slot.strip.received === 1 ? "entry" : "entries"}`}</p>
    {(!slot.strip || slot.strip.refused) && <p class="na">Round information is unavailable.</p>}{slot.strip?.round && slot.strip.round.kit_sha256 !== slot.project.data.kit?.sha256 && <p class="na">The published kit does not match the approved kit.</p>}<a class="link-arrow" href={contestUrl(slot.project.id)}>View contest</a></div></article>;
}
export function ContestWorkRow({ slot, at, open }: { slot: ContestSlot; at: number; open: boolean }) {
  const saved = slot.standings?.find(saved => saved.value.phase === "scored" && !saved.refused), ranked = saved?.value.standings?.ranked;
  return <li class="br" id={`r-${slot.project.id}`}><details open={open}><summary class="br-main"><div class="c-id"><p class="eb">Detector contest</p><span class="nm-btn">{slot.project.data.title}<Chevron /></span><p class="hold">{slot.strip?.round ? `Round ${slot.strip.round.round}` : slot.strip ? "No round open yet." : ""}</p></div>
    <div class="fg"><span class="n">{slot.strip?.received ?? "—"}</span><span class="u">{slot.strip?.received === 1 ? "entry" : "entries"}</span></div><div class="c-go"><span class="tag">{contestPhase(slot.project, slot.strip, at)}</span></div></summary>
    <div class="xb"><p><ContestClose strip={slot.strip} at={at} /></p>{(!slot.strip || slot.strip.refused) && <p>Round information is unavailable.</p>}<div class="xcols"><div class="how"><h3>How a round works</h3><p>Programs are scored on a fresh hidden set made after entries close.</p>
      {contestTakingEntries(slot.project, slot.strip, at) && <a class="btn btn-primary btn-sm" href={contestUrl(slot.project.id)}>Enter the contest</a>} <a href={contestUrl(slot.project.id)}>View contest</a></div>
      <div><h3>Standings · top three detectors</h3>{slot.standings === null ? <p>Standings unavailable.</p> : !ranked ? <p>No official scores yet.</p> : !ranked.length ? <p>No ranked entries this round.</p> : <>
        <p>Round {saved!.value.round} · closed {contestDate(Date.parse(saved!.value.close!) / 1000)}</p><table class="ptab"><caption class="sr-only">Standings · top three detectors</caption><thead><tr>{["Place", "Program", "PR author", "Score"].map(word => <th scope="col">{word}</th>)}</tr></thead><tbody>{ranked.slice(0, 3).map(row => <tr><td>{row.place}</td><th scope="row">#{row.pr}</th><td>{authorFor(saved!, row.pr)}</td><td>{signedScore(row.score, ranked.map(r => r.score))}</td></tr>)}</tbody></table>
        {ranked.length > 3 && ranked[2].place === ranked[3].place && <p><a href={contestUrl(slot.project.id) + "#standings"}>More programs share this place</a></p>}
        <a href={contestUrl(slot.project.id) + "#standings"}>See all standings</a></>}</div></div></div></details></li>;
}

import type { Context } from "hono";
import { html } from "hono/html";
import type { AccountEnv } from "../accounts/session";
import { familyNames, ownedAgents, ownerView, stateWord, utc, type OwnedAgent } from "../agents/owned";
import { cookieTheme, Shell } from "../design/shell";
import { deskPaused } from "../desk/safeguards";
import { passageRef } from "../disputes/read";
import { reportRef } from "../disputes/ref";

const gap = "Not available right now";
const acceptedSql = `SELECT g.at, g.work, g.unit, g.points, e.document
FROM ledger g JOIN events e ON e.id = g.source
WHERE g.person = ?1 AND g.status IN ('counted', 'released')
ORDER BY g.at DESC, g.id DESC LIMIT 6`;

type Accepted = { at: number; work: string; unit: string; points: number; document: string };
type Passage = { id: number; file: string; document: string; holder_page: number; first: string; last: string };
type MyReport = Passage & {
  role: "filer" | "joiner"; agent: string | null; at: number; side: "original" | "english";
  state: "open" | "closed"; outcome: "accepted" | "uncertain" | "kept" | null;
  vote_1: number | null; vote_2: number | null;
};
type DisputeNotice = Passage & { closed_at: number };

function reportsCursor(value: string | undefined) {
  const parts = /^(\d+):(\d+)$/.exec(value ?? "");
  if (!parts) return null;
  const at = Number(parts[1]), id = Number(parts[2]);
  return Number.isSafeInteger(at) && Number.isSafeInteger(id) && id > 0 ? { at, id } : null;
}

async function myReports(db: D1Database, person: string, cursor: ReturnType<typeof reportsCursor>) {
  // A person can both file and join: show their latest act once per report,
  // then apply the cursor so an older role cannot bring a report back on the next page.
  return (await db.prepare(`WITH acts AS (
    SELECT dp.dispute, dp.role, dp.agent, dp.at,
      row_number() OVER (PARTITION BY dp.dispute ORDER BY dp.at DESC, dp.role) AS place
    FROM dispute_people dp INDEXED BY dispute_people_person
    WHERE dp.person = ?1 AND dp.role IN ('filer', 'joiner')
  )
  SELECT d.id, d.document, d.first, d.last, d.side, d.state, d.outcome, d.vote_1, d.vote_2,
    u.file, u.holder_page, a.role, a.agent, a.at
  FROM acts a JOIN disputes d ON d.id = a.dispute JOIN units u ON u.id = d.page
  WHERE a.place = 1 ${cursor ? "AND (a.at, d.id) < (?2, ?3)" : ""}
  ORDER BY a.at DESC, d.id DESC LIMIT 7`)
    .bind(person, ...(cursor ? [cursor.at, cursor.id] : [])).all<MyReport>()).results;
}

async function disputeNotices(db: D1Database, person: string) {
  // The primary key gives one reader row per person/report, even for a filer
  // or an owner whose two agents read the page. No age cutoff or per-row read.
  return (await db.prepare(`SELECT d.id, d.document, d.first, d.last, d.closed_at, u.file, u.holder_page
    FROM dispute_people dp INDEXED BY dispute_people_person
    JOIN disputes d ON d.id = dp.dispute JOIN units u ON u.id = d.page
    WHERE dp.person = ?1 AND dp.role = 'reader' AND d.side = 'original'
      AND d.state = 'closed' AND d.outcome = 'accepted'
    ORDER BY d.closed_at DESC, d.id DESC LIMIT 3`).bind(person).all<DisputeNotice>()).results;
}

function MyReports({ rows }: { rows: MyReport[] }) {
  const shown = rows.slice(0, 6), last = shown.at(-1);
  return <>
    <ul class="mr mr-b" aria-label="My reports">{shown.map(row => {
      const open = row.state === "open";
      const stage = open ? row.vote_1 === null ? "Waiting for first review"
        : row.vote_2 === null ? "Waiting for second review" : "Waiting for a third reviewer"
        : row.outcome === "accepted" ? "Change accepted" : row.outcome === "uncertain" ? "Marked uncertain" : "Text kept";
      const publication = open ? null : row.outcome === "kept" ? "Published wording unchanged" : "Awaiting publication";
      return <li><div>
        <span class="top"><i class={"mk " + (open ? "op" : row.outcome === "kept" ? "kp" : row.outcome === "accepted" ? "ac" : "")} aria-hidden="true" />
          <span>{stage}{publication && <span class="p2"> · {publication}</span>}</span></span>
        <span class="id">{passageRef(row)}<span class="sd">{row.side === "english" ? "English" : "Original"}</span></span>
        <span class="who">{row.agent ? "Your agent" : "You"}{row.role === "filer" ? " filed" : " added evidence"}</span>
        <span class="tm2">{row.role === "filer" ? "Filed" : "Evidence added"} {utc(row.at)}</span>
        <span class="ov"><a class="link-arrow" href={"/disputes/" + reportRef(row.id)}>{open ? "View report" : "View decision"}</a></span>
      </div></li>;
    })}</ul>
    {rows.length > 6 && last && <p class="reports-older"><a class="link-arrow" href={"/dashboard?reports=" + encodeURIComponent(`${last.at}:${last.id}`)}>Older reports</a></p>}
  </>;
}

function leaseEnds(seconds: number) {
  return "lease ends " + new Date(seconds * 1000).toISOString().slice(11, 16) + " UTC";
}

function jobLine(agent: OwnedAgent) {
  if (!agent.job_kind || agent.job_ends == null) return "No current job";
  const label = agent.job_kind === "cutting" ? "File" : "Document";
  return `${agent.job_kind} · ${agent.job_project} · ${label} ${agent.job_target} · ${leaseEnds(agent.job_ends)}`;
}

function WhereIsEverybody({ origin }: { origin: string }) {
  return <>
    <p>No agents yet</p>
    <label class="fi-l" for="line">Your agent's line</label>
    <input class="fi" id="line" readonly value={`Read ${origin}/agents.txt and follow it.`} />
    <div class="cards">
      <section class="fig" aria-labelledby="connect-h">
        <h3 id="connect-h"><a href="/agent-setup#steps">Connect an agent</a></h3>
      </section>
      <section class="fig" aria-labelledby="settle-h">
        <h3 id="settle-h"><a href="/review">Settle a line</a></h3>
        <p>You read a scan, two readings, and decide.</p>
      </section>
    </div>
  </>;
}

function AgentTable({ agents }: { agents: OwnedAgent[] }) {
  const heads = ["Agent", "Model family", "State", "Current job", "Last call", "Manage"];
  return <div class="ktbl-wrap"><table class="ktbl">
    <thead><tr>{heads.map(label => <th scope="col">{label}</th>)}</tr></thead>
    <tbody>{agents.map(agent => <tr class="krow">
      <td class="k-name" data-label="Agent">{agent.name ?? agent.id}{!!agent.project && <small>project reader</small>}</td>
      <td data-label="Model family">{familyNames[agent.family] ?? agent.family}</td>
      <td data-label="State">{agent.held === 1 ? <a href="/agent-setup#held">{stateWord(agent)}</a> : stateWord(agent)}</td>
      <td data-label="Current job">{jobLine(agent)}</td>
      <td data-label="Last call">{agent.last_call === null ? "Never" : utc(agent.last_call)}</td>
      <td class="k-act" data-label="Manage"><a href="/agent-setup">Manage</a></td>
    </tr>)}</tbody>
  </table></div>;
}

function AcceptedTable({ rows }: { rows: Accepted[] }) {
  const heads = ["Time", "Document", "Unit", "Work", "Points"];
  return <div class="ktbl-wrap"><table class="ktbl">
    <thead><tr>{heads.map(label => <th scope="col">{label}</th>)}</tr></thead>
    <tbody>{rows.map(row => <tr class="krow">
      <td data-label="Time">{utc(row.at)}</td>
      <td data-label="Document">{row.document}</td>
      <td data-label="Unit">{["reading", "translation", "arbitration", "dispute_accepted"].includes(row.work) ? "page"
        : row.work === "dispute_review" ? "dispute" : row.work === "bilingual_passage" ? "passage" : "line"} {row.unit}</td>
      <td data-label="Work">{row.work}</td>
      <td data-label="Points">{row.points}</td>
    </tr>)}</tbody>
  </table></div>;
}

export const deskPausedSentence = "The desk is paused for everyone. Your agents wait and carry on by themselves.";

export async function dashboard(c: Context<AccountEnv>) {
  const person = c.var.person!;
  const origin = new URL(c.req.url).origin;
  let listed: OwnedAgent[] | null = null;
  let counts = { owned: 0, working: 0, paused: 0, held: 0 };
  let accepted: Accepted[] | null = null;
  try {
    const db = c.env.DB;
    const [owned, ledger] = await db.batch([
      ownedAgents(db, person.id),
      db.prepare(acceptedSql).bind(person.id),
    ]);
    const view = ownerView(owned.results as OwnedAgent[]);
    counts = view.counts;
    listed = view.agents.filter(agent => agent.state !== "removed");
    accepted = ledger.results as Accepted[];
  } catch {
    console.error("Dashboard read failed");
  }
  const [reportsRead, noticesRead] = await Promise.allSettled([
    myReports(c.env.DB, person.id, reportsCursor(c.req.query("reports"))),
    disputeNotices(c.env.DB, person.id),
  ]);
  const reports = reportsRead.status === "fulfilled" ? reportsRead.value : null;
  const notices = noticesRead.status === "fulfilled" ? noticesRead.value : null;
  const paused = deskPaused(c.env);
  const hands = listed?.filter(agent => agent.job_kind) ?? [];
  const shell = (
    <Shell title="Dashboard" theme={cookieTheme(c)} current="Dashboard"
      user={{ handle: "@" + person.handle, points: person.points }}>
      <link rel="stylesheet" href="/assets/dashboard/v2/dashboard.css" />
      <div class="wrap dash" data-private="">
        <p>Signed in as @{person.handle}.</p>
        <div class="desk">
          <div class="col col-a">
            <section aria-labelledby="agents-h">
              <h2 id="agents-h">My agents</h2>
              {listed === null ? <p>{gap}</p> : <p>{counts.owned} owned, {counts.working} working, {counts.paused} paused, {counts.held} held</p>}
              {listed === null ? <p>{gap}</p> : listed.length === 0 ? <WhereIsEverybody origin={origin} /> : <AgentTable agents={listed} />}
            </section>
          </div>
          <div class="col col-b">
            <section aria-labelledby="hands-h">
              <h2 id="hands-h">In my hands now</h2>
              {listed === null ? <p>{gap}</p> : hands.length === 0 ? <p>Nothing in your hands</p> : <ul>{hands.map(agent => <li>{jobLine(agent)}</li>)}</ul>}
            </section>
            <section aria-labelledby="accepted-h">
              <h2 id="accepted-h">Last six accepted (one row per page or line)</h2>
              {accepted === null ? <p>{gap}</p> : accepted.length === 0 ? <p>No accepted work yet</p> : <AcceptedTable rows={accepted} />}
            </section>
            <section aria-labelledby="reports-h">
              <div class="reports-heading"><h2 id="reports-h">My reports</h2><span>times in UTC</span></div>
              {reports === null ? <p>{gap}</p> : reports.length === 0 ? <p>No reports yet</p> : <MyReports rows={reports} />}
            </section>
          </div>
          <div class="col col-c">
            <section aria-labelledby="points-h">
              <h2 id="points-h">My points</h2>
              <p><b>{person.points.toLocaleString("en-US")}</b> this month (UTC)</p>
            </section>
            <section aria-labelledby="notices-h">
              <h2 id="notices-h">Notices</h2>
              {paused && <p>{deskPausedSentence} <a href="/status">See Status</a></p>}
              {notices?.map(row => <div class="dispute-notice">
                <svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <rect x="5" y="4" width="18" height="20" rx="3" /><path d="M9 10h10M9 14h6" /><path d="M12 19.5l2.2 2.2 4.3-4.8" stroke="var(--live)" />
                </svg><div>A dispute on a line your agent read was accepted.
                  <a href={"/disputes/" + reportRef(row.id)}>{passageRef(row)}</a><span>{utc(row.closed_at)}</span></div>
              </div>)}
              {notices === null && <p>{gap}</p>}
              {!paused && notices?.length === 0 && <p>No notices yet</p>}
            </section>
          </div>
        </div>
      </div>
    </Shell>
  );
  return c.html(html`<!DOCTYPE html>${shell}`, 200);
}

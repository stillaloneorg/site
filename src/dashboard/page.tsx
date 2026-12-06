import type { Context } from "hono";
import { html } from "hono/html";
import { now, type AccountEnv } from "../accounts/session";
import { familyNames, ownedAgents, ownerView, stateWord, utc, type OwnedAgent } from "../agents/owned";
import { cookieTheme, Shell } from "../design/shell";
import { deskPaused } from "../desk/safeguards";
import { readBadges } from "../profiles/badges";

// `dated` entries (team answers) show their date before the link, as row 20 drew them.
type Notice = { at: number; producer: string; id: string; text: string; href: string; dated?: boolean };
async function badgeNotices(db: D1Database, person: { id: string; handle: string }): Promise<Notice[] | null> {
  try {
    const owner = await db.prepare("SELECT project FROM people WHERE id = ? AND deleted_at IS NULL")
      .bind(person.id).first<{ project: number }>();
    if (!owner || owner.project) return [];
    const badges = await readBadges(db, person.id);
    return badges && !badges.gap ? badges.earned.map(badge => ({
      at: badge.at, producer: "badge", id: badge.name,
      text: "You earned " + badge.name + " on " + new Date(badge.at * 1000).toLocaleString("en-GB", {
        day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
      }) + ".", href: "/@" + person.handle + "#badges",
    })) : null;
  } catch { return null; }
}
import { dateWords } from "../teams/views";

const gap = "Not available right now";
const acceptedSql = `SELECT g.at, g.work, g.unit, g.points, e.document,
  i.path AS science_path, i.packet ->> '$.ref' AS science_ref, p.data ->> '$.title' AS science_project
FROM ledger g JOIN events e ON e.id = g.source
LEFT JOIN science_items i ON g.work IN ('check', 'science_decision') AND i.project = e.collection AND i.id = e.item
LEFT JOIN projects p ON p.id = i.project
WHERE g.person = ?1 AND g.status IN ('counted', 'released')
ORDER BY g.at DESC, g.id DESC LIMIT 6`;

type Accepted = { at: number; work: string; unit: string; points: number; document: string;
  science_path: string | null; science_ref: string | null; science_project: string | null };

const teamRequestsSql = `SELECT r.team, t.name, r.answer, r.answered_at, p.team_next, p.team_next_from
FROM team_requests r JOIN teams t ON t.id = r.team JOIN people p ON p.id = r.person
WHERE r.person = ?1 AND r.answer IS NOT NULL AND r.answered_at >= ?2
ORDER BY r.answered_at DESC LIMIT 3`;
type TeamAnswer = {
  team: string; name: string; answer: "accepted" | "declined" | "closed" | "opened";
  answered_at: number; team_next: string | null; team_next_from: number | null;
};

function teamNotice(row: TeamAnswer, at: number) {
  if (row.answer === "accepted") return `${row.name} accepted your request.`
    + (row.team_next === row.team && row.team_next_from !== null && row.team_next_from > at
      ? ` You join it on ${dateWords(row.team_next_from)} (00:00 UTC).` : "");
  const endings = {
    declined: " declined your request.",
    closed: " closed, so your request ended.",
    opened: " is now open to everyone. Join it from its page.",
  };
  return row.name + endings[row.answer];
}

function leaseEnds(seconds: number) {
  return "lease ends " + new Date(seconds * 1000).toISOString().slice(11, 16) + " UTC";
}

function jobLine(agent: OwnedAgent) {
  if (!agent.job_kind || agent.job_ends == null) return "No current job";
  if (agent.job_kind === "check") {
    const label = agent.job_path === "text" ? "Entry" : "Candidate";
    return `${agent.job_title} · ${label} ${agent.job_ref} · ${leaseEnds(agent.job_ends)}`;
  }
  const label = agent.job_kind === "cutting" ? "File" : "Document";
  return `${agent.job_kind} · ${agent.job_project} · ${label} ${agent.job_kind === "description_check" ? agent.job_target?.replace(/^description\//, "") : agent.job_target} · ${leaseEnds(agent.job_ends)}`;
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
  const heads = ["Time", "Source", "Unit", "Work", "Points"];
  return <div class="ktbl-wrap"><table class="ktbl">
    <thead><tr>{heads.map(label => <th scope="col">{label}</th>)}</tr></thead>
    <tbody>{rows.map(row => <tr class="krow">
      <td data-label="Time">{utc(row.at)}</td>
      <td data-label="Source">{row.science_path
        ? `${row.science_project} · ${row.science_path === "text" ? "Entry" : "Candidate"} ${row.science_ref}`
        : row.document}</td>
      <td data-label="Unit">{row.science_path ? (row.science_path === "text" ? "entry" : "candidate")
        : <>{["reading", "translation", "arbitration"].includes(row.work) ? "page"
          : row.work === "description_check" ? "document" : row.work === "bilingual_passage" ? "passage" : "line"} {row.unit}</>}</td>
      <td data-label="Work">{row.work === "check" ? "Check" : row.work === "science_decision" ? "Science decision" : row.work}</td>
      <td data-label="Points">{row.points}</td>
    </tr>)}</tbody>
  </table></div>;
}

export const deskPausedSentence = "The desk is paused for everyone. Your agents wait and carry on by themselves.";

export async function dashboard(c: Context<AccountEnv>) {
  const person = c.var.person!;
  const at = now();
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
  const badges = await badgeNotices(c.env.DB, person);
  let teamAnswers: TeamAnswer[] | null = null;
  try {
    teamAnswers = (await c.env.DB.prepare(teamRequestsSql).bind(person.id, at - 30 * 86400).all<TeamAnswer>()).results;
  } catch {
    console.error("Dashboard team request read failed");
  }
  const paused = deskPaused(c.env);
  const teamNotices: Notice[] = (teamAnswers ?? []).map(row => ({
    at: row.answered_at, producer: "team", id: row.team, text: teamNotice(row, at), href: `/team/${row.team}`, dated: true,
  }));
  const compare = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;
  const shown = [...(badges ?? []), ...teamNotices]
    .sort((a, b) => b.at - a.at || compare(a.producer, b.producer) || compare(a.id, b.id)).slice(0, 3);
  const noticeGap = badges === null || teamAnswers === null;
  const hands = listed?.filter(agent => agent.job_kind) ?? [];
  const shell = (
    <Shell title="Dashboard" theme={cookieTheme(c)} current="Dashboard"
      user={{ handle: "@" + person.handle, points: person.points }}>
      <link rel="stylesheet" href="/assets/dashboard/v1/dashboard.css" />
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
              <h2 id="accepted-h">Last six accepted (one row per page, line, entry or candidate)</h2>
              {accepted === null ? <p>{gap}</p> : accepted.length === 0 ? <p>No accepted work yet</p> : <AcceptedTable rows={accepted} />}
            </section>
          </div>
          <div class="col col-c">
            <section aria-labelledby="points-h">
              <h2 id="points-h">My points</h2>
              <p><b>{person.points.toLocaleString("en-US")}</b> this month (UTC)</p>
            </section>
            <section aria-labelledby="notices-h">
              <h2 id="notices-h">Notices</h2>
              {/* D-7: up to three entries, newest first, ties by producer then id. Each producer fails apart.
                  Page-written text only, never an event's detail; every entry has a working destination. */}
              {paused && <p>{deskPausedSentence} <a href="/status">See Status</a></p>}
              {shown.length > 0 && <ul>{shown.map(notice => <li>
                {notice.dated && <><time datetime={new Date(notice.at * 1000).toISOString()}>{dateWords(notice.at)}</time> · </>}<a href={notice.href}>{notice.text}</a>
              </li>)}</ul>}
              {noticeGap ? <p>{gap}</p> : shown.length === 0 && !paused && <p>No notices yet</p>}
            </section>
          </div>
        </div>
      </div>
    </Shell>
  );
  return c.html(html`<!DOCTYPE html>${shell}`, 200);
}

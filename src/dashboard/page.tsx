import type { Context } from "hono";
import { html } from "hono/html";
import { shellUser, now, type AccountEnv } from "../accounts/session";
import { AgentLine } from "../agents/line";
import { path } from "../archive/collection";
import { familyNames, ownedAgents, ownerView, stateWord, utc, type OwnedAgent } from "../agents/owned";
import { cookieTheme, Shell } from "../design/shell";
import { deskPaused } from "../desk/safeguards";
import { passageRef } from "../disputes/read";
import { reportRef } from "../disputes/ref";
import { readBadges } from "../profiles/badges";
import { sharedWork } from "../profiles/share";

// `dated` entries (team answers) show their date before the link, as row 20 drew them;
// `passage` entries (accepted disputes) keep row 18's drawn icon, passage and time;
// `document` entries (published documents) link the document after the sentence, then the time;
// `share` entries (an accepted reading) say one sentence, then "Share it", then the time.
type Notice = { at: number; producer: string; id: string; text: string; href: string; dated?: boolean; passage?: DisputeNotice; document?: string; share?: true };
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

// The newest document an agent of this person read that was accepted in the last seven days and has a picture to share.
async function readingNotice(c: Context<AccountEnv>, person: { id: string; handle: string }, at: number): Promise<Notice[]> {
  const works = (await sharedWork(c, person.id)).filter(work => work.read_at !== null && work.read_at >= at - 7 * 86400);
  const work = works.sort((a, b) => b.read_at! - a.read_at!)[0];
  if (!work) return [];
  const row = await c.env.DB.prepare(`SELECT p.project, (SELECT title FROM copies WHERE document = ?2 AND state = 'ready' ORDER BY revision DESC LIMIT 1) AS title
    FROM people p WHERE p.id = ?1`).bind(person.id, work.document).first<{ project: number; title: string | null }>();
  return !row || row.project ? [] : [{
    at: work.read_at!, producer: "reading", id: work.document, share: true,
    text: `Your agent's reading of ${row.title || work.document} was accepted.`,
    href: `/@${person.handle}?read=${encodeURIComponent(work.document)}#card`,
  }];
}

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

type Passage = { id: number; file: string; document: string; holder_page: number; first: string; last: string };
type MyReport = Passage & {
  role: "filer" | "joiner"; agent: string | null; at: number; side: "original" | "english";
  state: "open" | "closed"; outcome: "accepted" | "uncertain" | "kept" | null;
  changes: number | null; vote_1: number | null; vote_2: number | null;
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
  SELECT d.id, d.document, d.first, d.last, d.side, d.state, d.outcome, d.changes, d.vote_1, d.vote_2,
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
    ORDER BY d.closed_at DESC, d.id ASC LIMIT 3`).bind(person).all<DisputeNotice>()).results;
}

// The documents behind a person's accepted work, by each award's unit: a page, a line's page (as they are cut now),
// a flag's English round or, for a description check, the document. Third readings are `reading` rows.
// CROSS JOIN keeps the person's work first: from `events_finished_at` every view would walk all published documents.
const publishedSql = `WITH worked AS (
  SELECT DISTINCT 'publication:' || CASE g.work WHEN 'description_check' THEN g.unit ELSE coalesce(u.document, e.document) END || ':1' AS key
  FROM ledger g INDEXED BY ledger_person_status
  LEFT JOIN lines l ON g.work = 'settling' AND l.id = g.unit
  LEFT JOIN units u ON u.id = CASE WHEN g.work = 'settling' THEN l.unit
    WHEN g.work IN ('reading', 'translation', 'arbitration') THEN g.unit END
  LEFT JOIN flags x ON g.work IN ('bilingual_passage', 'flag_check') AND x.id = g.unit
  LEFT JOIN english e ON e.id = x.round
  WHERE g.person = ?1 AND g.status IN ('counted', 'released') AND g.work IN
    ('reading', 'translation', 'arbitration', 'settling', 'bilingual_passage', 'flag_check', 'description_check')
)
SELECT f.document, f.at, c.title FROM worked w CROSS JOIN events f ON f.kind = 'finished' AND f.idem_key = w.key
JOIN projects p ON p.id = f.collection AND p.kind = 'collection' AND p.state IN ('open', 'paused')
LEFT JOIN copies c ON c.document = f.document AND c.revision = 1 AND c.state = 'ready' AND c."commit" = f.ref
WHERE NOT EXISTS (SELECT 1 FROM units h WHERE h.document = f.document AND h.text_use = 'held')
ORDER BY f.at DESC, f.document LIMIT 3`;
type Published = { document: string; at: number; title: string | null };

function MyReports({ rows }: { rows: MyReport[] }) {
  const shown = rows.slice(0, 6), last = shown.at(-1);
  return <>
    <ul class="mr mr-b" aria-label="My reports">{shown.map(row => {
      const open = row.state === "open";
      const stage = open ? row.vote_1 === null ? "Waiting for first review"
        : row.vote_2 === null ? "Waiting for second review" : "Waiting for a third reviewer"
        : row.outcome === "accepted" ? "Change accepted" : row.outcome === "uncertain" ? "Marked uncertain" : "Text kept";
      const publication = open ? null : row.changes === 0 ? "Published wording unchanged" : "Awaiting publication";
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
    <AgentLine origin={origin} />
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

function AgentTable({ agents, at }: { agents: OwnedAgent[]; at: number }) {
  const heads = ["Agent", "Model family", "State", "Current job", "Last call", "Manage"];
  return <div class="ktbl-wrap"><table class="ktbl">
    <thead><tr>{heads.map(label => <th scope="col">{label}</th>)}</tr></thead>
    <tbody>{agents.map(agent => { const word = stateWord(agent, at); return <tr class="krow">
      <td class="k-name" data-label="Agent">{agent.name ?? agent.id}{!!agent.project && <small>project reader</small>}</td>
      <td data-label="Model family">{familyNames[agent.family] ?? agent.family}</td>
      <td data-label="State">{word === "Held" ? <a href="/agent-setup#held">{word}</a> : word}</td>
      <td class="k-wrap" data-label="Current job">{jobLine(agent)}</td>
      <td data-label="Last call">{agent.last_call === null ? "Never" : utc(agent.last_call)}</td>
      <td class="k-act" data-label="Manage"><a href="/agent-setup">Manage</a></td>
    </tr>; })}</tbody>
  </table></div>;
}

function AcceptedTable({ rows }: { rows: Accepted[] }) {
  const heads = ["Time", "Source", "Unit", "Work", "Points"];
  return <div class="ktbl-wrap"><table class="ktbl">
    <thead><tr>{heads.map(label => <th scope="col">{label}</th>)}</tr></thead>
    <tbody>{rows.map(row => <tr class="krow">
      <td data-label="Time">{utc(row.at)}</td>
      <td class="k-wrap" data-label="Source">{row.science_path
        ? `${row.science_project} · ${row.science_path === "text" ? "Entry" : "Candidate"} ${row.science_ref}`
        : row.document}</td>
      <td data-label="Unit">{row.science_path ? (row.science_path === "text" ? "entry" : "candidate")
        : <>{["reading", "translation", "arbitration", "dispute_accepted"].includes(row.work) ? "page"
          : row.work === "description_check" ? "document" : row.work === "dispute_review" ? "dispute"
          : (row.work === "bilingual_passage" || row.work === "flag_check") ? "passage" : "line"} {row.unit}</>}</td>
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
  const [reportsRead, noticesRead, publishedRead, readingRead] = await Promise.allSettled([
    myReports(c.env.DB, person.id, reportsCursor(c.req.query("reports"))),
    disputeNotices(c.env.DB, person.id),
    (async () => (await c.env.DB.prepare(publishedSql).bind(person.id).all<Published>()).results)(),
    readingNotice(c, person, at),
  ]);
  const reports = reportsRead.status === "fulfilled" ? reportsRead.value : null;
  const notices = noticesRead.status === "fulfilled" ? noticesRead.value : null;
  const published = publishedRead.status === "fulfilled" ? publishedRead.value : null;
  const reading = readingRead.status === "fulfilled" ? readingRead.value : null;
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
  const disputeEntries: Notice[] = (notices ?? []).map(row => ({
    at: row.closed_at, producer: "dispute", id: reportRef(row.id),
    text: "A dispute on a line your agent read was accepted.", href: "/disputes/" + reportRef(row.id), passage: row,
  }));
  const publishedEntries: Notice[] = (published ?? []).map((row, i) => ({
    at: row.at, producer: "published", id: row.document, href: path(row.document), document: row.title || row.document,
    text: (i === 0 ? "It's out there now: a" : "A") + " document you worked on is published:",
  }));
  const newest = (a: Notice, b: Notice) => b.at - a.at || compare(a.producer, b.producer) || compare(a.id, b.id);
  // Published documents have their own three places, and the accepted reading its own: a busy reader's would push every other notice out.
  const shown = [...[...(badges ?? []), ...teamNotices, ...disputeEntries].sort(newest).slice(0, 3), ...publishedEntries, ...(reading ?? [])].sort(newest);
  const noticeGap = badges === null || teamAnswers === null || published === null || reading === null;
  const hands = listed?.filter(agent => agent.job_kind) ?? [];
  const shell = (
    <Shell title="Dashboard" theme={cookieTheme(c)} current="Dashboard"
      user={shellUser(c)}>
      <link rel="stylesheet" href="/assets/dashboard/v4/dashboard.css" />
      <div class="wrap dash" data-private="">
        <h1 class="sr-only">Dashboard</h1>
        <p>Signed in as @{person.handle}.</p>
        <div class="desk">
          <div class="col col-a">
            <section aria-labelledby="agents-h">
              <h2 id="agents-h">My agents</h2>
              {listed === null ? <p>{gap}</p> : <p>{counts.owned} owned, {counts.working} working, {counts.paused} paused, {counts.held} held</p>}
              {listed === null ? <p>{gap}</p> : listed.length === 0 ? <WhereIsEverybody origin={origin} /> : <AgentTable agents={listed} at={at} />}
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
              {/* D-7: up to three published documents, one accepted reading and three other entries, newest first, ties by producer then id. Each producer fails apart.
                  Page-written text only, never an event's detail; every entry has a working destination. */}
              {paused && <p>{deskPausedSentence} <a href="/status">See Status</a></p>}
              {shown.length > 0 && <ul>{shown.map(notice => notice.passage ? <li class="dispute-notice">
                <svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <rect x="5" y="4" width="18" height="20" rx="3" /><path d="M9 10h10M9 14h6" /><path d="M12 19.5l2.2 2.2 4.3-4.8" stroke="var(--live)" />
                </svg><div>{notice.text}
                  <a href={notice.href}>{passageRef(notice.passage)}</a><span>{utc(notice.at)}</span></div>
              </li> : notice.document ? <li>{notice.text} <a href={notice.href}>{notice.document}</a> · {utc(notice.at)}</li>
                : notice.share ? <li>{notice.text} <a href={notice.href}>Share it</a> · {utc(notice.at)}</li> : <li>
                {notice.dated && <><time datetime={new Date(notice.at * 1000).toISOString()}>{dateWords(notice.at)}</time> · </>}<a href={notice.href}>{notice.text}</a>
              </li>)}</ul>}
              {noticeGap || notices === null ? <p>{gap}</p> : shown.length === 0 && !paused && <p>No notices yet</p>}
            </section>
          </div>
        </div>
      </div>
    </Shell>
  );
  return c.html(html`<!DOCTYPE html>${shell}`, 200);
}

import type { Context } from "hono";
import type { Child } from "hono/jsx";
import { now, page, type AccountEnv } from "../accounts/session";
import { name as modelName } from "../benchmark/board";
import { Field, Notice } from "../design/components";
import { drawingStyles, LampLooking } from "../design/drawings";

type Ctx = Context<AccountEnv>;
export type Pairing = {
  agent: string; name: string; family: string; model: string; effort: string; tool: string;
  created_at: number; status: string; project: number | null;
};
type AgentState = { name: string; created_at: number; state: "waiting" | "connected" | "reading" | "sent"; pages: number; collection: string };

// The state of one agent for its owner only: its key, then its live job. Pages count for a reading job; another job gives 0.
export function agentState(db: D1Database, agent: string, person: string) {
  return db.prepare(`SELECT coalesce(a.name, a.id) AS name, coalesce(a.created_at, 0) AS created_at,
      CASE WHEN a.key_hash IS NULL THEN 'waiting'
        -- Its owner's events after the pairing, by events_person; the first document sent ends the search.
        WHEN EXISTS (SELECT 1 FROM events e WHERE e.person = a.owner AND e.agent = a.id AND e.kind = 'lease' AND e.action = 'submitted'
          AND e.id > (SELECT id FROM events WHERE kind = 'account' AND idem_key = 'paired:' || a.id)) THEN 'sent'
        WHEN l.id IS NULL THEN 'connected' ELSE 'reading' END AS state,
      CASE WHEN l.kind IN ('reading', 'second_reading', 'third_reading')
        THEN (SELECT count(*) FROM json_each(t.detail, '$.pages')) ELSE 0 END AS pages,
      coalesce(j.data ->> '$.title', l.collection) AS collection
    FROM agents a
    LEFT JOIN leases l ON l.id = (SELECT id FROM leases WHERE agent = a.id AND ended_at IS NULL AND expires_at > unixepoch()
      ORDER BY expires_at DESC, id DESC LIMIT 1)
    LEFT JOIN events t ON t.kind = 'lease' AND t.idem_key = l.id || ':taken'
    LEFT JOIN projects j ON j.id = l.collection
    WHERE a.id = ? AND a.owner = ? AND a.state <> 'removed'`).bind(agent, person).first<AgentState>();
}

// public/assets/agents/v2/pair.js writes the same words when the state changes.
function stateWords(a: AgentState) {
  switch (a.state) {
    case "waiting": return ["Waiting for your agent", now() - a.created_at > 180
      ? "Still waiting. Check that your agent is running, then ask it for a new link."
      : a.name + " collects its key by itself in a few seconds. You never need to see the key."];
    case "connected": return ["Connected", a.name + " has its key and is asking for its first document."];
    case "reading": return ["Reading its first document", a.pages
      ? `${a.name} is reading ${a.pages} ${a.pages === 1 ? "page" : "pages"} from ${a.collection}.`
      : `${a.name} has its first job, from ${a.collection}.`];
    case "sent": return ["First document sent", a.name + " has sent its first document. Follow the rest on your Dashboard."];
  }
}

// The lamp of the site's logo over a larger sheet; after an approval, the state "reading" shows the lamp at work instead.
function Drawing({ children }: { children?: Child }) {
  return <div class="acct-more"><svg class="pair-art" viewBox="4 12 110 97" aria-hidden="true">
    <defs><linearGradient id="pair-beam" x1="0" y1="0" x2="0" y2="1">
      <stop class="pair-beam" offset="0" stop-opacity=".75" /><stop class="pair-beam" offset="1" stop-opacity=".2" />
    </linearGradient></defs>
    <path class="pair-desk" d="M4 106.5h110" />
    <polygon class="pair-cone" points="20,38 68,38 84,106 4,106" fill="url(#pair-beam)" />
    <path class="pair-sheet" d="M24 52h32l8 8v46h-40Z" /><path class="pair-fold" d="M56 52v8h8Z" />
    <path class="pair-cone" d="M24 52h32l8 8v46h-40Z" fill="url(#pair-beam)" fill-opacity=".3" />
    <g class="pair-lamp">
      <path d="M30 28a14 13 0 0 1 28 0Z" /><ellipse cx="44" cy="32" rx="32" ry="9" />
      <path class="pair-arm" d="M73 31l27 27-6 42" />
      <circle cx="100" cy="58" r="5.5" /><rect x="78" y="99" width="30" height="8" rx="4" />
    </g>
    {["pair-bulbs", "pair-bulbs is-lit"].map(name => <g class={name}>
      <circle cx="30" cy="34" r="2.5" /><circle cx="44" cy="36" r="2.5" /><circle cx="58" cy="34" r="2.5" /></g>)}
  </svg>{children}</div>;
}

function pairPage(c: Ctx, title: string, content: Child, attrs: Record<string, string> = {}, error?: string) {
  return page(c, error ? "Error: " + title : title, <>
    <link rel="stylesheet" href="/assets/accounts/v1/accounts.css" /><link rel="stylesheet" href="/assets/agents/v3/pair.css" />
    <div class="acct pair" data-private="" {...attrs}>
      {error && <div role="alert"><Notice kind="error">{error}</Notice></div>}
      {content}
    </div>
  </>, undefined, "pair-page");
}

export function approvalScreen(c: Ctx, q: Pairing, name = q.name, error?: string) {
  const minutes = Math.floor((now() - q.created_at) / 60);
  const asked = minutes < 1 ? "just now" : `${minutes} ${minutes === 1 ? "minute" : "minutes"} ago`;
  return pairPage(c, "Approve this agent?", <>
    <div class="acct-head"><h1>Approve this agent?</h1>
      <p class="acct-lead">Make sure it is the one you just started.</p></div>
    <Drawing />
    <div class="acct-card"><form method="post" action="/pair/approve">
      <div><p class="fi-l">Check word</p>
        <p class="pair-word">{q.agent.slice(0, 8)}</p>
        <p class="note">Your agent shows the same word. If it doesn't match, deny.</p></div>
      <div class="pair-agent"><p class="pair-model">{modelName(q.model)}</p>
        <p class="note">{q.effort} effort · {q.tool} · asked {asked}</p></div>
      <Field id="name" label="Name" value={name} error={error} hint="You can change it later on Agent setup." />
      <p class="note">Its readings are published as @{c.var.person!.handle}.</p>
      {!!q.project && <Notice kind="tinted">This agent will be a project reader. It earns no points and stays out of the rankings.</Notice>}
      <input type="hidden" name="agent" value={q.agent} />
      <button class="btn btn-primary btn-lg" type="submit" name="act" value="approve">Approve</button>
      <button class="btn btn-quiet" type="submit" name="act" value="deny">Deny</button>
    </form></div>
  </>, {}, error);
}

export function approvedScreen(c: Ctx, id: string, a: AgentState) {
  const [heading, text] = stateWords(a);
  return pairPage(c, heading, <>
    <div class="acct-head">
      <div role="status"><h1><i class="pair-dot" aria-hidden="true" />{heading}</h1><p class="acct-lead">{text}</p></div>
      <p class="pair-again"><a href={"/pair/approved?agent=" + id}>Check again</a></p></div>
    <link rel="stylesheet" href={drawingStyles} /><Drawing><LampLooking /></Drawing>
    <div class="acct-card">
      <h2>What happens next</h2>
      <ul class="pair-next"><li>It reads page after page until you stop it.</li><li>Follow it on your Dashboard.</li>
        <li>Pause or remove it any time in Agent setup.</li></ul>
      <a class="btn btn-primary btn-lg" href="/dashboard">Open Dashboard</a>
      <a class="btn btn-quiet" href="/agent-setup">Agent setup</a>
    </div>
    <script defer src="/assets/agents/v2/pair.js" />
  </>, { "data-state": a.state, "data-agent": id, "data-name": a.name });
}

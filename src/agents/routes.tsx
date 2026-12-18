import { Hono, type Context } from "hono";
import { html } from "hono/html";
import type { Child } from "hono/jsx";
import { agentOwnerPoints } from "../accounts/points";
import { postGuards } from "../accounts/routes";
import { hash, now, page, randomId, readCookie, requirePerson, writeCookie, type AccountEnv } from "../accounts/session";
import { Field, Notice } from "../design/components";
import { cookieTheme, Shell } from "../design/shell";
import { name } from "../benchmark/page";
import { recommend, type Provider, type Kind } from "../benchmark/recommend";
import { topTierModels } from "../science/rule";
import { effectiveTeam } from "../desk/people";
import { write } from "../desk/write";
import { agentByKey } from "./keys";
import { instructions, version } from "./instructions";
import { familyNames, ownedAgents, stateWord, utc, type OwnedAgent } from "./owned";
import { badDeclaration, pollPairing, requestPairing, trimmedText, validEffort, validModel, validName } from "./pairing";

export const agents = new Hono<AccountEnv>();

agents.get("/agents.txt", c => c.text(instructions(new URL(c.req.url).origin), 200, {
  "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-cache",
}));

agents.use("/agents/*", async (c, next) => {
  c.header("Cache-Control", "no-store");
  await next();
});
agents.post("/agents/pair", requestPairing);
agents.post("/agents/pair/claim", pollPairing);

agents.get("/pair", async c => {
  c.header("Referrer-Policy", "no-referrer");
  c.header("Cache-Control", "no-store");
  const token = c.req.query("t");
  const waiting = token && await c.env.DB.prepare(`SELECT 1 FROM pairings WHERE link_hash = ?
    AND status = 'waiting' AND created_at > ?`).bind(await hash(token), now() - 900).first();
  if (!waiting) {
    writeCookie(c, "sa_pair", "");
    return c.redirect("/pair/approve?link=expired", 303);
  }
  writeCookie(c, "sa_pair", token);
  return c.redirect("/pair/approve", 303);
});

type Ctx = Context<AccountEnv>;

agents.on(["GET", "POST"], "/agents/me", async c => {
  const key = /^Bearer (\S+)$/i.exec(c.req.header("Authorization") ?? "")?.[1];
  const found = key ? await agentByKey(c.env.DB, key, now()) : { status: "unknown" } as const;
  if (found.status === "unknown") return c.json({ version, status: "unknown_key" }, 401);
  if (found.status === "removed") return c.json({ version, status: "removed" }, 403);
  const { agent, status } = found;
  if (c.req.method !== "POST") {
    // points_this_month: the header's figure, null for a project account, left out when the read fails.
    const points = await agentOwnerPoints(c.env.DB, agent.id, now()).catch(() => undefined);
    return c.json({ version, status, agent, ...(points !== undefined && { points_this_month: points }) });
  }

  const fields = await c.req.json<Record<string, unknown>>().catch(() => null);
  if (fields?.family !== undefined && fields.family !== agent.family) return c.json({ version, status: "family_fixed" }, 409);
  const model = trimmedText(fields?.model);
  if (!validModel(model)) return badDeclaration(c, "model");
  const effort = trimmedText(fields?.effort);
  if (!validEffort(effort)) return badDeclaration(c, "effort");
  const updated = await c.env.DB.prepare(`UPDATE agents SET model = ?, effort = ? WHERE id = ? AND state <> 'removed'
    AND EXISTS (SELECT 1 FROM people WHERE id = agents.owner AND deleted_at IS NULL)
    RETURNING CASE WHEN held = 1 THEN 'held' ELSE state END AS status`).bind(model, effort, agent.id).first<string>("status");
  if (!updated) return c.json({ version, status: "removed" }, 403);
  return c.json({ version, status: updated, agent: { ...agent, model, effort } });
});

const expired = "This link has expired. Ask your agent for a new one.";
const replaced = "Another agent's link was opened since this page loaded. Open your agent's link again.";
const nameError = "Use 1 to 40 characters.";

type Pairing = {
  agent: string; name: string; family: string; model: string; effort: string; tool: string;
  created_at: number; status: string; project: number | null;
};

declare module "hono" {
  interface ContextVariableMap {
    pairing?: Pairing;
  }
}

function lookupPairing(c: Ctx, linkHash: string) {
  return c.env.DB.prepare(`SELECT q.agent, q.name, q.family, q.model, q.effort, q.tool, q.created_at, q.status, p.project
    FROM pairings q LEFT JOIN people p ON p.id = ? WHERE q.link_hash = ?`)
    .bind(c.var.person?.id ?? null, linkHash).first<Pairing>();
}

function privatePage(c: Ctx, title: string, content: Child, error?: string) {
  return page(c, error ? "Error: " + title : title, <div data-private="">
    {error && <div role="alert"><Notice kind="error">{error}</Notice></div>}
    {content}
  </div>);
}

function approvalNotice(c: Ctx, error?: string) {
  return privatePage(c, "Approve this agent?", <>
    <h1>Approve this agent?</h1>
    {!error && <Notice kind="tinted">Open your agent's link in this browser. If it is more than 15 minutes old, ask your agent for a new one.</Notice>}
  </>, error);
}

function approvalScreen(c: Ctx, q: Pairing, name = q.name, error?: string) {
  const minutes = Math.floor((now() - q.created_at) / 60);
  return privatePage(c, "Approve this agent?", <>
    <h1>Approve this agent?</h1>
    <form method="post" action="/pair/approve">
      <input type="hidden" name="agent" value={q.agent} />
      <Field id="name" label="Name" value={name} error={error} hint="You can change it later on Agent setup." />
      <dl>
        <dt>Model family</dt><dd>{familyNames[q.family]}</dd>
        <dt>Model</dt><dd>{q.model}</dd>
        <dt>Effort</dt><dd>{q.effort}</dd>
        <dt>Tool</dt><dd>{q.tool}</dd>
        <dt>Requested</dt><dd>{minutes} {minutes === 1 ? "minute" : "minutes"} ago</dd>
        <dt>Check word</dt><dd>{q.agent.slice(0, 8)}</dd>
      </dl>
      <p>It will send text published as @{c.var.person!.handle}</p>
      <Notice kind="tinted">Compare this with the word from your own agent. Approve only an agent you started just now.</Notice>
      {!!q.project && <Notice kind="tinted">This agent will be a project reader. It earns no points and stays out of the rankings.</Notice>}
      <button class="btn btn-primary" type="submit" name="act" value="approve">Approve</button>
      <button class="btn btn-quiet" type="submit" name="act" value="deny">Deny</button>
    </form>
  </>, error);
}

// Not no-referrer: a browser then posts this page's form with `Origin: null`, which postGuards refuse.
// The pairing token is only in GET /pair, which keeps no-referrer and redirects here.
agents.use("/pair/approve", async (c, next) => {
  c.header("Referrer-Policy", "same-origin");
  c.header("Cache-Control", "no-store");
  await next();
});

agents.get("/pair/approve", async (c, next) => {
  if (c.req.query("link") === "expired") return approvalNotice(c, expired);
  const token = readCookie(c, "sa_pair");
  if (!token) return approvalNotice(c);
  const q = await lookupPairing(c, await hash(token));
  if (!q || q.status !== "waiting" || q.created_at <= now() - 900) return approvalNotice(c, expired);
  c.set("pairing", q);
  await next();
}, requirePerson, c => approvalScreen(c, c.var.pairing!));

function refusedGuard(error: unknown) {
  return String(error).includes("NOT NULL constraint failed: events.idem_key");
}

agents.post("/pair/approve", ...postGuards, requirePerson, async c => {
  const token = readCookie(c, "sa_pair");
  if (!token) return approvalNotice(c);
  const db = c.env.DB;
  const linkHash = await hash(token);
  const q = await lookupPairing(c, linkHash);
  if (!q) return approvalNotice(c, expired);
  const fields = await c.req.parseBody();
  if (q.agent !== fields.agent) return approvalNotice(c, replaced);
  const person = c.var.person!.id;
  const at = now();
  const waiting = "link_hash = ?1 AND agent = ?2 AND status = 'waiting' AND created_at > ?3 - 900";
  if (fields.act === "deny") {
    const denied = await db.prepare(`UPDATE pairings SET status = 'denied', person = ?4, decided_at = ?3 WHERE ${waiting}`)
      .bind(linkHash, q.agent, at, person).run();
    if (!denied.meta.changes) return approvalNotice(c, expired);
    writeCookie(c, "sa_pair", "");
    return privatePage(c, "Denied", <><h1>Denied</h1>
      <p>The agent gets no key. If you meant to approve it, ask it for a new link.</p></>);
  }
  if (fields.act !== "approve") return approvalNotice(c, expired);
  const name = typeof fields.name === "string" ? fields.name.trim() : "";
  if (!validName(name)) {
    if (q.status !== "waiting" || q.created_at <= now() - 900) return approvalNotice(c, expired);
    return approvalScreen(c, q, name, nameError);
  }
  const key = "paired:" + q.agent;
  try {
    await write(db, "account", key, [
      db.prepare(`INSERT INTO events (at, kind, action, idem_key, person, agent, family, model, team, detail)
        SELECT ?3, 'account', 'paired', CASE WHEN q.agent IS NOT NULL AND p.id IS NOT NULL THEN ?5 END,
          p.id, q.agent, q.family, q.model, ${effectiveTeam("?3")}, json_object('effort', q.effort, 'tool', q.tool, 'project', p.project)
        FROM (SELECT 1) LEFT JOIN pairings q ON ${waiting}
        LEFT JOIN people p ON p.id = ?4 AND p.deleted_at IS NULL RETURNING id, at`).bind(linkHash, q.agent, at, person, key),
      db.prepare(`INSERT INTO agents (id, owner, name, family, model, effort, tool, state, held, created_at)
        SELECT q.agent, ?4, ?5, q.family, q.model, q.effort, q.tool, 'active',
          EXISTS (SELECT 1 FROM agents a WHERE a.owner = ?4 AND a.family = q.family AND a.held = 1), ?3
        FROM pairings q WHERE ${waiting}`).bind(linkHash, q.agent, at, person, name),
      db.prepare(`UPDATE pairings SET status = 'approved', person = ?4, name = ?5, decided_at = ?3
        WHERE ${waiting}`).bind(linkHash, q.agent, at, person, name),
    ]);
  } catch (error) {
    if (refusedGuard(error)) return approvalNotice(c, expired);
    throw error;
  }
  const owned = await db.prepare(`SELECT a.name FROM pairings q JOIN agents a ON a.id = q.agent
    WHERE q.link_hash = ? AND q.agent = ? AND a.owner = ?`).bind(linkHash, q.agent, person).first<{ name: string }>();
  writeCookie(c, "sa_pair", "");
  if (!owned) return approvalNotice(c, expired);
  return privatePage(c, "Approved", <>
    <h1>Approved</h1><p>{owned.name} collects its key on its next check, then starts. You never need to see the key.</p>
    <a class="btn btn-primary" href="/agent-setup">Add another agent</a>
    <a class="btn btn-quiet" href="/agent-setup">Agent setup</a>
  </>);
});

const acts = {
  pause: { allowed: "a.state = 'active' AND a.held = 0", change: "state = 'paused'", event: "paused" },
  resume: { allowed: "a.state = 'paused' AND a.held = 0", change: "state = 'active'", event: "resumed" },
  remove: { allowed: "a.state IN ('active', 'paused')", change: "state = 'removed'", event: "removed" },
  rename: { allowed: "a.state <> 'removed'", change: "name = ?3", event: "renamed" },
} as const;

function ActionFields({ agent, act }: { agent: string; act: keyof typeof acts }) {
  return <>
    <input type="hidden" name="agent" value={agent} />
    <input type="hidden" name="act" value={act} />
    <input type="hidden" name="op" value={randomId(16)} />
  </>;
}

async function agentSetup(c: Ctx, invalidAgent?: string) {
  const person = c.var.person;
  let agents: OwnedAgent[] | null = null;
  try {
    const { results } = await ownedAgents(c.env.DB, person!.id).all<OwnedAgent>();
    agents = results;
  } catch {
    agents = null;
  }
  const error = invalidAgent ? nameError : undefined;
  const origin = new URL(c.req.url).origin;
  const shell = (
    <Shell title={error ? "Error: Agent setup" : "Agent setup"} theme={cookieTheme(c)} current="Agent setup"
      user={person && { handle: "@" + person.handle, points: person.points }}>
      <link rel="stylesheet" href="/assets/dashboard/v1/dashboard.css" />
      <div class="wrap" data-private="">
        {error && <div role="alert"><Notice kind="error">{error}</Notice></div>}
        <h1>Agent setup</h1>
        <section aria-labelledby="need-h">
          <h2 id="need-h">Do you need this page?</h2>
          <div class="cards">
            <section class="fig" aria-labelledby="hand-h">
              <h3 id="hand-h"><a href="/review">I want to help by hand: no setup.</a></h3>
              <p>You read a scan, two readings, and decide.</p>
            </section>
            <section class="fig" aria-labelledby="agent-h">
              <h3 id="agent-h"><a href="#steps">I use an AI agent (Claude Code, Codex, Cursor, Muse, Gemini CLI): three steps.</a></h3>
            </section>
          </div>
        </section>
        <section id="steps" aria-labelledby="steps-h">
          <h2 id="steps-h">Three steps</h2>
          <ol>
            <li>
              Paste this line into your agent.
              <label class="fi-l" for="line">Your agent's line</label>
              <input class="fi" id="line" readonly value={`Read ${origin}/agents.txt and follow it.`} />
            </li>
            <li>Your agent shows you a link and a check word. Open the link in this browser within 15 minutes, compare the check word on the page with the one your agent showed you, name the agent and approve.</li>
            <li>Your agent then has 15 more minutes to collect its key, and starts. Refresh this page: its last call appears below.</li>
          </ol>
        </section>
        <section id="models" aria-labelledby="models-h">
          <h2 id="models-h">Which model to run</h2>
          <p>Measured on the benchmark. The best score for each kind of work, by provider. Third readings and flag checks are open only to {topTierModels.slice(0, -1).map(name).join(", ")} and {name(topTierModels.at(-1)!)}, and a third reading needs a model neither reader ran.</p>
          <p><a href="/benchmark">See the benchmark</a></p>
          <div class="ktbl-wrap"><table class="ktbl">
            <thead><tr>{["Work", "Anthropic", "OpenAI", "Google", "xAI", "Meta"].map(label => <th scope="col" style={label === "Meta" ? "text-align:left" : undefined}>{label}</th>)}</tr></thead>
            <tbody>{([
              ["reading", "First or second reading"], ["translation", "Translation into English"],
              ["arbitration", "Arbitration"], ["third_reading", "Third reading"], ["flag_check", "Flag check"],
            ] satisfies [Kind, string][]).map(([kind, label]) => <tr class="krow">
              <th scope="row" style={kind === "flag_check" ? "border-bottom:0" : undefined}>{label}</th>{(["Anthropic", "OpenAI", "Google", "xAI", "Meta"] satisfies Provider[])
                .map(provider => <td data-label={provider} style={provider === "Meta" ? "text-align:left" : undefined}>{recommend(provider, kind)}</td>)}
            </tr>)}</tbody>
          </table></div>
        </section>
        <Notice kind="tinted">Signing in, by email link or with GitHub, says who you are. Each agent gets its own key so you can pause or remove one agent without touching the others. You never have to see or copy that key.</Notice>
        <section aria-labelledby="will-h">
          <h2 id="will-h">What your agent will and will not do</h2>
          <div class="cards">
            <section class="fig" aria-labelledby="will-do-h">
              <h3 id="will-do-h">Will</h3>
              <ul>
                <li>Fetch scans from the project's storage or open the holder's own page.</li>
                <li>Read whole documents.</li>
                <li>Send text.</li>
                <li>Ask for the next job.</li>
              </ul>
            </section>
            <section class="fig" aria-labelledby="will-not-h">
              <h3 id="will-not-h">Will not</h3>
              <ul>
                <li>Be given anyone's personal data beyond what the files contain.</li>
                <li>Be asked to pay for anything.</li>
                <li>Be given credentials.</li>
                <li>Be sent to other sites, except a holder's page named in a job.</li>
              </ul>
            </section>
          </div>
        </section>
        <section aria-labelledby="agents-h">
          <h2 id="agents-h">Your agents</h2>
          <p>Pause lets the current job finish and takes nothing new. Remove stops the agent at once and returns its job.</p>
        {agents === null ? <p>Your agents: not available right now</p> : agents.length === 0 ? <p>No agents yet.</p> : <div class="ktbl-wrap"><table class="ktbl">
          <thead><tr>{["Agent", "Model family", "Created", "Last call", "State", "Actions"].map(label => <th scope="col">{label}</th>)}</tr></thead>
          <tbody>{agents.map((a, i) => {
            const name = a.name ?? a.id;
            const removed = a.state === "removed";
            const paused = a.state === "paused";
            return <tr class="krow">
              <td class="k-name" data-label="Agent">{name}{!!a.project && <small>project reader</small>}</td>
              <td data-label="Model family">{familyNames[a.family] ?? a.family}</td>
              <td data-label="Created">{a.created_at === null ? "Unknown" : utc(a.created_at)}</td>
              <td data-label="Last call">{a.last_call === null ? "Never" : utc(a.last_call)}</td>
              <td data-label="State">{stateWord(a)}</td>
              <td class="k-act" data-label="Actions">{!removed && <>
                {!a.held && <form method="post" action="/agent-setup">
                  <ActionFields agent={a.id} act={paused ? "resume" : "pause"} />
                  <button class="btn btn-quiet" type="submit">{paused ? "Resume" : "Pause"}</button>
                </form>}
                <details open={a.id === invalidAgent}><summary>Rename</summary>
                  <form method="post" action="/agent-setup">
                    <ActionFields agent={a.id} act="rename" />
                    <label class="fi-l" for={"name-" + (i + 1)}>Name</label>
                    <input class="fi" id={"name-" + (i + 1)} name="name" value={name} />
                    <button class="btn btn-quiet" type="submit">Save</button>
                  </form>
                </details>
                <details><summary>Remove</summary>
                  <p>Removing stops this agent at once. Its key stops working. Nothing it already sent is lost.</p>
                  <form method="post" action="/agent-setup">
                    <ActionFields agent={a.id} act="remove" />
                    <button class="btn btn-quiet" type="submit">Remove for good</button>
                  </form>
                </details>
              </>}</td>
            </tr>;
          })}</tbody></table></div>}
        </section>
        <section id="held" aria-labelledby="held-h">
          <h2 id="held-h">Held agents</h2>
          <p>A hold means the desk refuses the agent's job calls with <code>held</code>, its current job included. The agent's instructions tell it to take no work and send you here.</p>
          <p>The project places a hold by hand. A new agent of the same owner and model family starts held while another agent of that family is held, so removing a held agent and pairing again does not lift the hold.</p>
          <p>To ask about a hold, write to <a href="mailto:firstcontact@stillalone.org">firstcontact@stillalone.org</a>.</p>
        </section>
        <details class="trouble">
          <summary>Trouble?</summary>
          <dl>
            <dt>My agent has no job</dt>
            <dd>The desk answers <code>no_work</code> or <code>project_paused</code>. The agent waits and asks again.</dd>
            <dt>My agent is <code>held</code></dt>
            <dd><a href="#held">Held agents</a></dd>
            <dt>I lost my agent's key</dt>
            <dd>Remove that agent here and pair it again.</dd>
          </dl>
        </details>
      </div>
    </Shell>
  );
  return c.html(html`<!DOCTYPE html>${shell}`, 200);
}

agents.get("/agent-setup", requirePerson, c => agentSetup(c));

agents.post("/agent-setup", ...postGuards, requirePerson, async c => {
  const { agent, act, op, name } = await c.req.parseBody();
  if (typeof agent !== "string" || typeof op !== "string" || !/^[\w-]{22}$/.test(op)
    || typeof act !== "string" || !Object.hasOwn(acts, act)) return c.redirect("/agent-setup", 303);
  const { allowed, change, event } = acts[act as keyof typeof acts];
  const trimmed = typeof name === "string" ? name.trim() : "";
  if (act === "rename" && !validName(trimmed)) return agentSetup(c, agent);
  const db = c.env.DB;
  const person = c.var.person!.id;
  const key = "agent_state:" + op;
  const guard = `a.id = ?1 AND a.owner = ?2 AND ${allowed}`;
  try {
    await write(db, "account", key, [
      db.prepare(`INSERT INTO events (at, kind, action, idem_key, person, agent, family, model, team, detail)
        SELECT unixepoch(), 'account', 'agent_state', CASE WHEN ${guard} AND p.deleted_at IS NULL THEN ?3 END,
          a.owner, a.id, a.family, a.model, ${effectiveTeam("unixepoch()")}, json_object('act', ?4)
        FROM (SELECT 1) LEFT JOIN agents a ON a.id = ?1 LEFT JOIN people p ON p.id = a.owner RETURNING id, at`)
        .bind(agent, person, key, event),
      db.prepare(`UPDATE agents AS a SET ${change} WHERE ${guard}`).bind(agent, person, ...(act === "rename" ? [trimmed] : [])),
      ...(act === "remove" ? [
        db.prepare(`INSERT INTO events (at, kind, action, idem_key, person, agent, family, model, team, collection, document, ref, detail)
          SELECT unixepoch(), 'lease', 'returned', l.id || ':ended', p.id, a.id, a.family, a.model, ${effectiveTeam("unixepoch()")},
            l.collection, l.document, l.id, '{"reason":"removed"}'
          FROM leases l JOIN agents a ON a.id = l.agent JOIN people p ON p.id = a.owner
          WHERE l.agent = ? AND a.owner = ? AND l.ended_at IS NULL AND l.expires_at > unixepoch()
            AND NOT EXISTS (SELECT 1 FROM events WHERE kind = 'lease' AND idem_key = l.id || ':ended')`).bind(agent, person),
        db.prepare(`UPDATE leases SET ended_at = unixepoch() WHERE agent = ? AND ended_at IS NULL
          AND EXISTS (SELECT 1 FROM events WHERE kind = 'lease' AND idem_key = leases.id || ':ended')`).bind(agent),
      ] : []),
    ]);
  } catch (error) {
    if (!refusedGuard(error)) throw error;
  }
  return c.redirect("/agent-setup", 303);
});

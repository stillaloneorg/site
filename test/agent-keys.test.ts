import { formatWithOptions } from "node:util";
import { beforeEach, expect, it, vi } from "vitest";
import { hash, randomId } from "../src/accounts/session";
import { deleteAccount } from "../src/desk/people";
import { app } from "../src/index";
import { ageLinks, device, hidden, origin, redirect, sendLink, signedInPerson, testEnv, type Device } from "./helpers/sign-in";

let env: ReturnType<typeof testEnv>;
let browser: Device;
let person: string;

beforeEach(async () => {
  env = testEnv();
  browser = device(env);
  ({ person } = await signedInPerson(env, {}, browser));
});

function json(path: string, fields?: object, key?: string) {
  const headers = new Headers();
  if (key) headers.set("Authorization", "Bearer " + key);
  if (fields) headers.set("Content-Type", "application/json");
  return app.request(origin + path, {
    method: fields ? "POST" : "GET", headers, body: JSON.stringify(fields),
  }, env);
}

async function pending(family = "claude") {
  const response = await json("/agents/pair", { name: "desk", family, model: "reader", effort: "medium", tool: "local" });
  expect(response.status).toBe(201);
  const { link, claim } = await response.json<{ link: string; claim: string }>();
  const location = redirect(await browser.get(link), "/pair/approve");
  const screen = await (await browser.get(location)).text();
  return { screen, id: hidden(screen, "agent"), link, claim };
}

async function pair(request: Awaited<ReturnType<typeof pending>>) {
  const approval = await browser.post("/pair/approve", { agent: request.id, name: "desk", act: "approve" });
  const approved = await (await browser.get(redirect(approval, "/pair/approved?agent=" + request.id))).text();
  expect(approved).toContain("Waiting for your agent</h1>");
  await env.DB.prepare("UPDATE pairings SET polled_at = unixepoch() - 5 WHERE claim_hash = ?")
    .bind(await hash(request.claim)).run();
  const response = await json("/agents/pair/claim", { claim: request.claim });
  expect(response.status).toBe(200);
  const reply = await response.json<{ status: string; key: string }>();
  expect(reply.status).toBe("approved");
  expect(/^sa_[A-Za-z0-9_-]{43}$/.test(reply.key)).toBe(true);
  return { key: reply.key, id: request.id, approved };
}

async function expectStatus(key: string, http: number, status: string, fields?: object) {
  const response = await json("/agents/me", fields, key);
  expect(response.status).toBe(http);
  const reply = await response.json<{ version: number; status: string; field?: string; agent?: Record<string, string> }>();
  expect(reply.status).toBe(status);
  expect(reply.version).toEqual(expect.any(Number));
  return reply;
}

async function actionForm(agent: string, act: string) {
  const list = await (await browser.get("/agent-setup")).text();
  const form = list.match(/<form\b[^>]*action="\/agent-setup"[^>]*>[\s\S]*?<\/form>/gi)
    ?.find(form => hidden(form, "agent") === agent && hidden(form, "act") === act);
  if (!form) throw new Error("Missing agent action: " + act);
  const op = hidden(form, "op");
  expect(op).toMatch(/^[A-Za-z0-9_-]{22}$/);
  return { agent, act, op };
}

async function act(agent: string, action: string) {
  const form = await actionForm(agent, action);
  const response = await browser.post("/agent-setup", form);
  expect(response.status).toBe(303);
  redirect(response, "/agent-setup");
  return form;
}

function stateEvents(agent: string) {
  return env.DB.prepare("SELECT json_extract(detail, '$.act') AS act FROM events WHERE kind = 'account' AND action = 'agent_state' AND agent = ? ORDER BY id")
    .bind(agent).all().then(rows => rows.results);
}

it("An unknown key is told apart from a removed one", async () => {
  const { id, key } = await pair(await pending());
  await act(id, "remove");
  const unknown = "sa_" + randomId(32);
  for (const fields of [undefined, { model: "new", effort: "high" }]) {
    await expectStatus(key, 403, "removed", fields);
    await expectStatus(unknown, 401, "unknown_key", fields);
  }
});

it("Sign out everywhere also ends a sign-in link opened elsewhere and not used yet", async () => {
  const other = device(env);
  await ageLinks(env.DB, "marta@example.org");
  await sendLink(other, "marta@example.org");
  const confirm = redirect(await other.get(env.EMAIL.lastLink()), "/sign-in/confirm");
  const email = hidden(await (await other.get(confirm)).text(), "email");
  redirect(await browser.post("/sign-out-everywhere"), "/sign-in?signed_out=everywhere");
  await other.post("/sign-in/confirm", { email });
  expect(() => other.cookie("__Host-sa_session")).toThrow("Missing cookie");
  expect(await env.DB.prepare("SELECT count(*) AS n FROM sessions").first("n")).toBe(0);
});

it("A key still works after sign out everywhere", async () => {
  const { key, id } = await pair(await pending());
  redirect(await browser.post("/sign-out-everywhere"), "/sign-in?signed_out=everywhere");
  await expectStatus(key, 200, "active");
  const lastCall = () => env.DB.prepare("SELECT last_call FROM agents WHERE id = ?").bind(id).first<number>("last_call");
  const first = await lastCall();
  expect(first).toBeGreaterThan(0);
  await env.DB.prepare("UPDATE agents SET last_call = last_call - 30 WHERE id = ?").bind(id).run();
  await expectStatus(key, 200, "active");
  expect(await lastCall()).toBe(first! - 30);
  await env.DB.prepare("UPDATE agents SET last_call = last_call - 31 WHERE id = ?").bind(id).run();
  await expectStatus(key, 200, "active");
  expect(await lastCall()).toBeGreaterThanOrEqual(first!);
});

it("A deleted owner's key answers removed", async () => {
  const { key } = await pair(await pending());
  await deleteAccount(env.DB, { person });
  await expectStatus(key, 403, "removed");
});

it("A paused key gets paused", async () => {
  const { id, key } = await pair(await pending());
  const form = await act(id, "pause");
  redirect(await browser.post("/agent-setup", form), "/agent-setup");
  await expectStatus(key, 200, "paused");
  expect(await stateEvents(id)).toEqual([{ act: "paused" }]);
});

it("A resumed agent is active again", async () => {
  const { id, key } = await pair(await pending());
  await act(id, "pause");
  await act(id, "resume");
  await expectStatus(key, 200, "active");
});

it("Acts follow the agent's state", async () => {
  const { id } = await pair(await pending());
  const hold = (held: number) => env.DB.prepare("UPDATE agents SET held = ? WHERE id = ?").bind(held, id).run();
  async function refused(act: string, state: string) {
    const before = await stateEvents(id);
    redirect(await browser.post("/agent-setup", { agent: id, act, op: randomId(16) }), "/agent-setup");
    expect(await env.DB.prepare("SELECT state FROM agents WHERE id = ?").bind(id).first("state")).toBe(state);
    expect(await stateEvents(id)).toEqual(before);
  }
  await refused("resume", "active");
  await hold(1);
  await refused("pause", "active");
  await hold(0);
  await act(id, "pause");
  await hold(1);
  await refused("resume", "paused");
  await hold(0);
  await act(id, "resume");
  await act(id, "remove");
  await refused("remove", "removed");
  expect(await stateEvents(id)).toEqual([{ act: "paused" }, { act: "resumed" }, { act: "removed" }]);
});

it("A removed key gets removed", async () => {
  const { id, key } = await pair(await pending());
  await act(id, "remove");
  await expectStatus(key, 403, "removed");
  const list = await (await browser.get("/agent-setup")).text();
  const row = list.match(/<tr\b[^>]*>[\s\S]*?<\/tr>/g)?.find(row => row.includes(">desk<"));
  expect(row?.includes(">Removed<")).toBe(true);
  expect(row?.includes("<form")).toBe(false);
});

it("A rename is recorded", async () => {
  const { id } = await pair(await pending());
  const first = await actionForm(id, "rename");
  const second = await actionForm(id, "rename");
  expect(first.op).not.toBe(second.op);
  redirect(await browser.post("/agent-setup", { ...first, name: "desk-3" }), "/agent-setup");
  redirect(await browser.post("/agent-setup", { ...second, name: "desk-4" }), "/agent-setup");
  redirect(await browser.post("/agent-setup", { ...first, name: "desk-3" }), "/agent-setup");
  expect((await (await browser.get("/agent-setup")).text()).includes(">desk-4<")).toBe(true);
  expect(await stateEvents(id)).toEqual([{ act: "renamed" }, { act: "renamed" }]);
});

it("Forms refuse a signed-out or cross-origin post", async () => {
  const { id } = await pair(await pending());
  const waiting = await pending();
  const signedOut = device(env);
  redirect(await signedOut.get(waiting.link), "/pair/approve");
  const decision = { agent: waiting.id, act: "approve", name: "desk" };
  const pause = await actionForm(id, "pause");
  const count = () => env.DB.prepare("SELECT count(*) AS n FROM events").first("n");
  const before = await count();
  for (const [path, fields] of [["/pair/approve", decision], ["/agent-setup", pause]] as const) {
    const card = await signedOut.post(path, fields);
    expect(card.status).toBe(200);
    expect((await card.text()).includes("Sign in to continue")).toBe(true);
    const response = await app.request(origin + path, {
      method: "POST", headers: {
        Origin: "https://foreign.test", Cookie: browser.cookie("__Host-sa_session") + "; " + browser.cookie("__Host-sa_pair"),
      }, body: new URLSearchParams(fields),
    }, env);
    expect(response.status).toBe(403);
  }
  expect(await env.DB.prepare("SELECT status FROM pairings WHERE agent = ?").bind(waiting.id).first("status")).toBe("waiting");
  expect((await env.DB.prepare("SELECT id, state FROM agents").all()).results).toEqual([{ id, state: "active" }]);
  expect(await count()).toBe(before);
});

it("Another person's agent is out of reach", async () => {
  const { id, key } = await pair(await pending());
  const form = await actionForm(id, "pause");
  const other = device(env);
  await signedInPerson(env, { handle: "reader_b", email: "b@example.org" }, other);
  const count = await env.DB.prepare("SELECT count(*) AS n FROM events").first("n");
  await other.post("/agent-setup", form);
  await expectStatus(key, 200, "active");
  expect(await env.DB.prepare("SELECT count(*) AS n FROM events").first("n")).toBe(count);
});

it("A request to change the family is refused", async () => {
  const { key } = await pair(await pending("claude"));
  await expectStatus(key, 409, "family_fixed", { family: "gpt", model: "new", effort: "high" });
  expect((await expectStatus(key, 200, "active")).agent).toMatchObject({ family: "claude", model: "reader", effort: "medium" });
});

it("Model and effort are updated", async () => {
  const { id, key } = await pair(await pending());
  for (const field of ["model", "effort"]) {
    const reply = await expectStatus(key, 400, "bad_declaration", { model: "new", effort: "high", [field]: "" });
    expect(reply.field).toBe(field);
  }
  for (const effort of ["default", "Default", "\u200B", "default\u200B", "ｄｅｆａｕｌｔ"]) {
    expect((await expectStatus(key, 400, "bad_declaration", { model: "new", effort })).field).toBe("effort");
  }
  expect((await expectStatus(key, 200, "active", { model: "new", effort: "medium" })).agent).toMatchObject({ effort: "medium" });
  const declaration = { id, name: "desk", family: "claude", model: "new", effort: "high", tool: "local" };
  expect((await expectStatus(key, 200, "active", { model: "new", effort: "high" })).agent).toEqual(declaration);
  expect((await expectStatus(key, 200, "active")).agent).toEqual(declaration);
});

it("A second agent of the same owner and family inherits a hold", async () => {
  const first = await pair(await pending("claude"));
  await env.DB.prepare("UPDATE agents SET held = 1 WHERE id = ?").bind(first.id).run();
  await act(first.id, "remove");
  const second = await pair(await pending("claude"));
  await expectStatus(second.key, 200, "held");
  const other = await pair(await pending("gpt"));
  await expectStatus(other.key, 200, "active");
});

it("A project agent pairs with the mark", async () => {
  await env.DB.prepare("UPDATE people SET project = 1 WHERE id = ?").bind(person).run();
  const request = await pending();
  expect(request.screen.includes("This agent will be a project reader. It earns no points and stays out of the rankings.")).toBe(true);
  const { id } = await pair(request);
  expect(await env.DB.prepare("SELECT json_extract(detail, '$.project') AS project FROM events WHERE kind = 'account' AND action = 'paired' AND agent = ?")
    .bind(id).first("project")).toBe(1);
  const list = await (await browser.get("/agent-setup")).text();
  expect(list.match(/<td\b[^>]*>[\s\S]*?<\/td>/g)?.some(cell => cell.includes("desk") && cell.includes("project reader"))).toBe(true);
});

it("Agent setup puts no agent id in an attribute", async () => {
  const agents = [await pair(await pending()), await pair(await pending())];
  await env.DB.prepare("UPDATE agents SET name = NULL WHERE id = ?").bind(agents[0].id).run();
  const html = await (await browser.get("/agent-setup")).text();
  const tags = [...html.matchAll(/<[a-z][^>]*>/gi)].map(([tag]) => ({
    tag, attrs: Object.fromEntries([...tag.matchAll(/\s([^\s=]+)="([^"]*)"/g)]
      .map(([, name, value]) => [name, value])),
  }));
  for (const { id } of agents) {
    expect(tags.some(({ attrs }) => attrs.value?.includes(id))).toBe(true);
    for (const { attrs } of tags) {
      for (const [name, value] of Object.entries(attrs)) {
        if (name !== "value") expect(value).not.toContain(id);
      }
    }
  }
  const labels: string[] = [];
  await new HTMLRewriter().on("table.ktbl label", {
    element(label) { labels.push(label.getAttribute("for")!); },
  }).transform(new Response(html)).text();
  expect(labels).toHaveLength(2);
  for (const id of labels) {
    const targets = tags.filter(({ attrs }) => attrs.id === id);
    expect(targets).toHaveLength(1);
    expect(targets[0].tag).toMatch(/^<input\b/i);
    expect(targets[0].attrs.name).toBe("name");
  }
});

it("Pages render no key, claim or token", async () => {
  const request = await pending();
  const { key, approved } = await pair(request);
  const other = await pending();
  const denied = await (await browser.post("/pair/approve", { agent: other.id, act: "deny" })).text();
  expect(denied.includes("<h1>Denied</h1>")).toBe(true);
  const list = await (await browser.get("/agent-setup")).text();
  const scripts = (html: string) => html.match(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi) ?? [];
  const shell = scripts(await (await browser.get("/sign-in")).text());
  expect(shell.length).toBe(1);
  const secrets = [key, ...[request, other].flatMap(r => [r.claim, new URL(r.link).searchParams.get("t")!])];
  for (const [html, selector] of [[request.screen, 'form[action="/pair/approve"]'], [list, 'section[aria-labelledby="agents-h"] table.ktbl'], [approved, "h1"], [denied, "h1"]]) {
    for (const secret of secrets) {
      expect(html.includes(secret)).toBe(false);
    }
    let masked = 0;
    await new HTMLRewriter().on("main [data-private] " + selector, {
      element() { masked++; },
    }).transform(new Response(html)).text();
    expect(masked).toBe(1);
    const own = html === approved ? ['<script defer="" src="/assets/agents/v2/pair.js"></script>']
      : html === list ? ['<script defer="" src="/assets/static-pages/v1/pages.js"></script>'] : [];
    expect(scripts(html)).toEqual([...own, ...shell]);
  }
});

it("Handlers log no key, claim or token", async () => {
  const lines: string[] = [];
  const spies = (["log", "info", "debug", "warn", "error", "trace", "dir", "table"] as const).map(method =>
    vi.spyOn(console, method).mockImplementation((...args: unknown[]) => { lines.push(formatWithOptions({ depth: null }, ...args)); }));
  try {
    const request = await pending();
    const { key } = await pair(request);
    await expectStatus(key, 200, "active");
    await browser.get("/agent-setup");
    for (const secret of [key, request.claim, new URL(request.link).searchParams.get("t")!]) {
      expect(lines.some(line => line.includes(secret))).toBe(false);
    }
  } finally {
    for (const spy of spies) spy.mockRestore();
  }
});

// Decision AT1a: /agents/me carries the owner's points this month, read like the header's.
async function award(label: string, points: number, { status = "counted", month = "strftime('%Y-%m', 'now')", owner = person } = {}) {
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO events (at, kind, action, idem_key, person, collection, document, item)
      VALUES (unixepoch(), 'work', 'reading', ?1, ?2, 'archive', 'file/d001', ?1)`).bind("me-points-" + label, owner),
    env.DB.prepare(`INSERT INTO ledger (event, source, person, work, collection, unit, points, month, at, status)
      SELECT id, id, person, 'reading', collection, item, ?, ${month}, unixepoch(), ? FROM events WHERE idem_key = ?`)
      .bind(points, status, "me-points-" + label),
  ]);
}

async function headerPoints() {
  const page = await (await browser.get("/dashboard")).text();
  const figure = /id="hp"[^>]*><b>([\d,]+)<\/b> points this month/.exec(page)?.[1];
  expect(figure).toBeDefined();
  return Number(figure!.replace(/,/g, ""));
}

it("/agents/me gives the owner's points this month, as the header shows them", async () => {
  const { key } = await pair(await pending());
  await award("a", 10);
  await award("b", 25);
  await award("held", 5, { status: "held" });
  await award("last-month", 100, { month: "strftime('%Y-%m', 'now', 'start of month', '-1 day')" });
  // Another owner's awards this month count only for them.
  const { person: other } = await signedInPerson(env, { handle: "other_owner", email: "other@example.org" }, device(env));
  await award("other", 1000, { owner: other });
  const reply = await expectStatus(key, 200, "active") as unknown as { points_this_month: number } & Record<string, unknown>;
  expect(reply.points_this_month).toBe(35);
  expect(reply.points_this_month).toBe(await headerPoints());
  // The reply is exactly these keys and names no owner.
  expect(Object.keys(reply).sort()).toEqual(["agent", "points_this_month", "status", "version"]);
  expect(Object.keys(reply.agent as object).sort()).toEqual(["effort", "family", "id", "model", "name", "tool"]);
  expect(JSON.stringify(reply)).not.toContain(person);
  expect(JSON.stringify(reply)).not.toContain(other);
});

it("POST /agents/me leaves the points out", async () => {
  const { key } = await pair(await pending());
  await award("post", 10);
  const reply = await expectStatus(key, 200, "active", { model: "reader-2", effort: "high" }) as unknown as Record<string, unknown>;
  expect(Object.keys(reply).sort()).toEqual(["agent", "status", "version"]);
  expect(reply).toMatchObject({ agent: { model: "reader-2", effort: "high" } });
});

it("/agents/me gives null points for a project account", async () => {
  await env.DB.prepare("UPDATE people SET project = 1 WHERE id = ?").bind(person).run();
  const { key } = await pair(await pending());
  await award("project", 10);
  const reply = await expectStatus(key, 200, "active") as unknown as Record<string, unknown>;
  expect(reply).toHaveProperty("points_this_month", null);
});

it("/agents/me leaves the points out when their read fails", async () => {
  const { key, id } = await pair(await pending());
  await award("unread", 10);
  const failing = new Proxy(env.DB, {
    get(target, property) {
      if (property !== "prepare") {
        const value = Reflect.get(target, property, target);
        return typeof value === "function" ? value.bind(target) : value;
      }
      return (sql: string) => {
        if (!sql.includes("award_totals")) return target.prepare(sql);
        const fail = async () => { throw new Error("D1 unavailable"); };
        const statement: Record<string, unknown> = { first: fail, all: fail, run: fail, raw: fail };
        statement.bind = () => statement;
        return statement;
      };
    },
  });
  const response = await app.request(origin + "/agents/me", { headers: { Authorization: "Bearer " + key } }, { ...env, DB: failing });
  expect(response.status).toBe(200);
  const reply = await response.json<Record<string, unknown>>();
  expect(reply).toMatchObject({ status: "active", agent: { id } });
  expect(reply).not.toHaveProperty("points_this_month");
});

import { env as bindings } from "cloudflare:test";
import { expect, it } from "vitest";
import { postGuards } from "../src/accounts/routes";
import { hash, now, randomId } from "../src/accounts/session";
import { compare, type Item } from "../src/desk/compare";
import { ask, send } from "../src/desk/leases";
import { deleteAccount } from "../src/desk/people";
import { recordReading } from "../src/desk/reading";
import { fileReport } from "../src/disputes/file";
import { app } from "../src/index";
import { topTierModels } from "../src/science/rule";
import { crashTestDummy, fileRow, fooFighter, thirdChecked } from "./desk-fixtures";
import { published } from "./dispute-fixtures";
import { readers, translationFixtures } from "./translation-fixtures";
import { intake } from "./science-fixtures";
import {
  acceptTerms, device, expectError, hidden, origin, pendingForm, redirect, sendLink, signedInPerson, testEnv, type Device,
} from "./helpers/sign-in";

const env = bindings as Cloudflare.StagingEnv;
const { DB } = env;
const declaration = { name: "desk", family: "other", model: "reader", effort: "medium", tool: "local" };

function post(path: string, body: object) {
  return app.request(new Request(origin + path, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  }), undefined, env);
}

function poll(claim: string) {
  return post("/agents/pair/claim", { claim });
}

async function allowPoll(claim: string) {
  await DB.prepare("UPDATE pairings SET polled_at = unixepoch() - 5 WHERE claim_hash = ?").bind(await hash(claim)).run();
}

async function approvedPairing() {
  const id = randomId(16);
  const owner = "reader-a";
  const claim = "sc_" + randomId(32);
  await crashTestDummy(owner);
  await DB.batch([
    DB.prepare(`INSERT INTO agents (id, owner, name, family, model, effort, tool, state, created_at)
      VALUES (?, ?, 'desk', 'other', 'reader', 'default', 'local', 'active', unixepoch())`).bind(id, owner),
    DB.prepare(`INSERT INTO pairings (link_hash, claim_hash, agent, name, family, model, effort, tool,
      status, person, created_at, decided_at, polled_at)
      VALUES (?, ?, ?, 'desk', 'other', 'reader', 'default', 'local', 'approved', ?, unixepoch() - 10, unixepoch(), unixepoch() - 10)`)
      .bind(await hash(randomId(32)), await hash(claim), id, owner),
  ]);
  return { id, owner, claim };
}

async function expectExpired(claim: string, id: string) {
  const response = await poll(claim);
  expect(response.status).toBe(410);
  expect(await response.json()).toEqual({ version: expect.any(Number), status: "expired" });
  expect(await DB.prepare(`SELECT agents.key_hash, pairings.status FROM agents JOIN pairings ON pairings.agent = agents.id
    WHERE agents.id = ?`).bind(id).first()).toEqual({ key_hash: null, status: "approved" });
}

it("A second poll after delivery gets used", async () => {
  const { id, claim } = await approvedPairing();
  // Approval was within the original link window and starts a fresh collection window.
  await DB.prepare("UPDATE pairings SET created_at = unixepoch() - 905, decided_at = unixepoch() - 10 WHERE agent = ?")
    .bind(id).run();
  const first = await poll(claim);
  expect(first.status).toBe(200);
  const reply = await first.json<{ status: string; key: string; agent: { id: string; name: string } }>();
  expect(reply.status).toBe("approved");
  expect(reply.agent).toEqual({ id, name: "desk" });
  expect(/^sa_[A-Za-z0-9_-]{43}$/.test(reply.key)).toBe(true);
  const keyHash = await hash(reply.key);
  await allowPoll(claim);
  const second = await poll(claim);
  expect(second.status).toBe(410);
  expect(await second.json()).toEqual({ version: expect.any(Number), status: "used" });
  expect(await DB.prepare("SELECT key_hash FROM agents WHERE id = ?").bind(id).first("key_hash")).toBe(keyHash);
});

it("A pairing reply carries the file's version", async () => {
  const file = await app.request(new Request(origin + "/agents.txt"), undefined, env);
  const versionLine = (await file.text()).split("\n")[1];
  const response = await post("/agents/pair", declaration);
  expect(response.status).toBe(201);
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(response.headers.get("Retry-After")).toBe("5");
  const reply = await response.json<{ version: number; status: string; link: string; claim: string; check_word: string; retry_after: number }>();
  expect(Object.keys(reply).sort()).toEqual(["check_word", "claim", "link", "retry_after", "status", "version"]);
  expect(versionLine).toBe("Version: " + reply.version);
  expect(reply.status).toBe("waiting");
  expect(reply.retry_after).toBe(5);
  expect(/^sc_[A-Za-z0-9_-]{43}$/.test(reply.claim)).toBe(true);
  const link = new URL(reply.link);
  expect(link.origin + link.pathname).toBe(origin + "/pair");
  const token = link.searchParams.get("t") ?? "";
  expect(/^[A-Za-z0-9_-]{43}$/.test(token)).toBe(true);
  const id = await DB.prepare("SELECT agent FROM pairings WHERE link_hash = ? AND claim_hash = ?")
    .bind(await hash(token), await hash(reply.claim)).first<string>("agent");
  expect(id).toMatch(/^[A-Za-z0-9_-]{22}$/);
  expect(reply.check_word).toBe(id?.slice(0, 8));
});

it("A bad declaration is refused", async () => {
  const response = await post("/agents/pair", { ...declaration, family: "vendorx" });
  expect(response.status).toBe(400);
  expect(await response.json()).toEqual({ version: expect.any(Number), status: "bad_declaration", field: "family" });
  const badTool = await post("/agents/pair", { ...declaration, tool: "lo\u0000cal" });
  expect(await badTool.json()).toEqual({ version: expect.any(Number), status: "bad_declaration", field: "tool" });
  for (const effort of ["default", "Default", " DEFAULT ", "", "\u200B", "default\u200B", "ｄｅｆａｕｌｔ"]) {
    const response = await post("/agents/pair", { ...declaration, effort });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ version: expect.any(Number), status: "bad_declaration", field: "effort" });
  }
  expect(await DB.prepare("SELECT count(*) AS n FROM pairings").first("n")).toBe(0);
  expect((await post("/agents/pair", { ...declaration, effort: "medium" })).status).toBe(201);
});

it("Opening the link sets a cookie and redirects", async () => {
  const created = await post("/agents/pair", declaration);
  const { link } = await created.json<{ link: string }>();
  const token = new URL(link).searchParams.get("t")!;
  const response = await app.request(new Request(link), undefined, env);
  expect(response.status).toBe(303);
  expect(response.headers.get("Location")).toBe("/pair/approve");
  expect(response.headers.get("Referrer-Policy")).toBe("no-referrer");
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  const cookie = response.headers.get("Set-Cookie")?.split("; ");
  expect(cookie?.[0] === "__Host-sa_pair=" + token).toBe(true);
  for (const attribute of ["HttpOnly", "Secure", "SameSite=Lax", "Max-Age=900", "Path=/"]) {
    expect(cookie?.includes(attribute)).toBe(true);
  }
  expect(await DB.prepare("SELECT status FROM pairings WHERE link_hash = ?").bind(await hash(token)).first("status")).toBe("waiting");
});

it("A key not collected within 15 minutes of approval expires", async () => {
  const { id, claim } = await approvedPairing();
  await DB.prepare("UPDATE pairings SET created_at = created_at - 901, decided_at = decided_at - 901 WHERE agent = ?")
    .bind(id).run();
  await expectExpired(claim, id);
});

// mutation: drop the pairings DELETE from deleteAccount in src/desk/people.ts
it("An owner deleted before collection leaves the agent keyless", async () => {
  const { id, owner, claim } = await approvedPairing();
  await deleteAccount(DB, { person: owner });
  const response = await poll(claim);
  expect(response.status).toBe(410);
  expect(await response.json()).toEqual({ version: expect.any(Number), status: "expired" });
  expect(await DB.prepare("SELECT key_hash FROM agents WHERE id = ?").bind(id).first()).toEqual({ key_hash: null });
  expect(await DB.prepare("SELECT count(*) AS n FROM pairings WHERE agent = ?").bind(id).first("n")).toBe(0);
});

it("A removed agent's pairing gives no key", async () => {
  const { browser } = await owner();
  const { link, claim } = await startPairing();
  const id = hidden(await openScreen(browser, link), "agent");
  await decide(browser, id);
  await DB.prepare("UPDATE agents SET state = 'removed' WHERE id = ?").bind(id).run();
  await allowPoll(claim);
  await expectExpired(claim, id);
});

it("A poll with an unknown claim gets expired", async () => {
  const response = await poll("sc_" + randomId(32));
  expect(response.status).toBe(410);
  expect(await response.json()).toEqual({ version: expect.any(Number), status: "expired" });
});

it("The first poll sent too early gets retry-after", async () => {
  const { claim } = await startPairing();
  const response = await poll(claim);
  expect(response.status).toBe(429);
  expect(response.headers.get("Retry-After")).toMatch(/^[1-5]$/);
});

it("A poll sent too early gets retry-after", async () => {
  const response = await post("/agents/pair", declaration);
  const { claim } = await response.json<{ claim: string }>();
  await allowPoll(claim);
  const waiting = await poll(claim);
  expect(waiting.status).toBe(200);
  expect(waiting.headers.get("Retry-After")).toBe("5");
  expect(await waiting.json()).toEqual({ version: expect.any(Number), status: "waiting", retry_after: 5 });
  const early = await poll(claim);
  expect(early.status).toBe(429);
  const reply = await early.json<{ status: string; retry_after: number }>();
  expect(reply.status).toBe("too_early");
  expect(reply.retry_after).toBeGreaterThanOrEqual(1);
  expect(reply.retry_after).toBeLessThanOrEqual(5);
  expect(early.headers.get("Retry-After")).toBe(String(reply.retry_after));
});

async function startPairing(fields: object = declaration) {
  const response = await post("/agents/pair", fields);
  expect(response.status).toBe(201);
  return response.json<{ link: string; claim: string; check_word: string }>();
}

async function openScreen(browser: Device, link: string) {
  const location = redirect(await browser.get(link), "/pair/approve");
  return (await browser.get(location)).text();
}

async function owner(handle = "marta_r") {
  const mail = testEnv();
  const browser = device(mail);
  const { person, cookie } = await signedInPerson(mail, { handle, email: handle + "@example.org" }, browser);
  return { browser, person, cookie };
}

function decide(browser: Device, agent: string, act = "approve", name = declaration.name) {
  return browser.post("/pair/approve", { agent, act, name });
}

function approvedPage(agent: string) {
  return "/pair/approved?agent=" + agent;
}

async function collect(claim: string) {
  await allowPoll(claim);
  const response = await poll(claim);
  expect(response.status).toBe(200);
  return response.json<{ status: string; key: string; agent: { id: string; name: string } }>();
}

function pairedEvents(agent: string) {
  return DB.prepare("SELECT count(*) AS n FROM events WHERE kind = 'account' AND action = 'paired' AND agent = ?")
    .bind(agent).first<number>("n");
}

const expired = "This link has expired. Ask your agent for a new one.";

it("An agent pairs end to end and gets its key once", async () => {
  const { browser, person } = await owner();
  const { link, claim } = await startPairing();
  const agent = hidden(await openScreen(browser, link), "agent");
  const location = redirect(await decide(browser, agent), approvedPage(agent));
  const approved = await (await browser.get(location)).text();
  expect(approved).toContain("Waiting for your agent</h1>");
  expect(approved).toMatch(/<svg class="lamp"[^>]*aria-hidden="true"><use href="\/assets\/drawings\/v1\/lamp\.svg#/);
  for (const sheet of ["agents/v3/pair.css", "drawings/v1/drawings.css"]) expect(approved).toContain(`href="/assets/${sheet}"`);
  expect(await DB.prepare("SELECT key_hash IS NULL AS keyless FROM agents WHERE id = ?").bind(agent).first("keyless")).toBe(1);
  const reply = await collect(claim);
  expect(reply.status).toBe("approved");
  expect(reply.agent).toEqual({ id: agent, name: declaration.name });
  expect(/^sa_[A-Za-z0-9_-]{43}$/.test(reply.key)).toBe(true);
  const agents = await DB.prepare("SELECT id, key_hash FROM agents WHERE owner = ? AND family = ?")
    .bind(person, declaration.family).all<{ id: string; key_hash: string }>();
  expect(agents.results.length).toBe(1);
  expect(agents.results[0].id).toBe(agent);
  expect(agents.results[0].key_hash === await hash(reply.key)).toBe(true);
  expect(await pairedEvents(agent)).toBe(1);
  const token = new URL(link).searchParams.get("t")!;
  const row = await DB.prepare("SELECT * FROM pairings WHERE agent = ?").bind(agent).first();
  expect(row?.link_hash === await hash(token)).toBe(true);
  expect(row?.claim_hash === await hash(claim)).toBe(true);
  for (const value of [token, claim, reply.key]) expect(JSON.stringify(row).includes(value)).toBe(false);
  await allowPoll(claim);
  const second = await poll(claim);
  expect(second.status).toBe(410);
  const used = await second.json<{ status: string; key?: string }>();
  expect(used.status).toBe("used");
  expect("key" in used).toBe(false);
});

it("The person compares the check word before approving", async () => {
  const mail = testEnv();
  const browser = device(mail);
  const first = await startPairing();
  const second = await startPairing();
  redirect(await browser.get(first.link), "/pair/approve");
  expect((await (await browser.get("/pair/approve")).text()).includes("Sign in to continue")).toBe(true);
  await signedInPerson(mail, {}, browser);
  const screen = await openScreen(browser, second.link);
  expect(hidden(screen, "agent").slice(0, 8)).toBe(second.check_word);
  expect(second.check_word).not.toBe(first.check_word);
  expect(screen.includes(">" + second.check_word + "<")).toBe(true);
  expect(screen.includes(first.check_word)).toBe(false);
  expect(screen).toContain("Make sure it is the one you just started.");
  expect(screen.replaceAll("&#39;", "'")).toContain("Your agent shows the same word. If it doesn't match, deny.");
  expect(screen).toContain("Its readings are published as @marta_r.");
  const list = await (await browser.get("/agent-setup")).text();
  const line = list.match(/<input\b[^>]*\breadonly\b[^>]*>/i)?.[0];
  expect(line?.includes('value="Read ' + origin + '/agents.txt and follow it."')).toBe(true);
  expect(await DB.prepare("SELECT count(*) AS n FROM pairings WHERE status = 'waiting'").first("n")).toBe(2);
});

it("A signed-out person signs up and lands back on the screen", async () => {
  const mail = testEnv();
  const browser = device(mail);
  const { link } = await startPairing();
  const card = await openScreen(browser, link);
  const signIn = card.match(/href="(\/sign-in\?next=[^"]+)"/)?.[1];
  expect(signIn).toBe("/sign-in?next=%2Fpair%2Fapprove");
  const form = await pendingForm(mail, browser, "reader@example.org", await (await browser.get(signIn!)).text());
  const location = redirect(await acceptTerms(browser, form, { handle: "new_hand" }), "/pair/approve");
  const screen = await (await browser.get(location)).text();
  for (const text of ['value="desk"', ">reader<", "medium effort · local · asked just now", "Make sure it is the one you just started."]) {
    expect(screen.includes(text)).toBe(true);
  }
});

it("The person edits the name", async () => {
  const { browser } = await owner();
  const { link, claim } = await startPairing();
  const agent = hidden(await openScreen(browser, link), "agent");
  const invalid = await decide(browser, agent, "approve", " ");
  expectError(await invalid.text(), "Use 1 to 40 characters.");
  await decide(browser, agent, "approve", "desk-2");
  expect((await collect(claim)).agent.name).toBe("desk-2");
  expect((await (await browser.get("/agent-setup")).text()).includes(">desk-2<")).toBe(true);
});

it("The approval screen names a known model and keeps an unknown id as sent", async () => {
  const { browser } = await owner();
  for (const [model, label] of [["claude-opus-5-6", "Opus 5.6"], ["mystery-9", "mystery-9"]]) {
    const { link, claim } = await startPairing({ ...declaration, model, tool: "Claude Code" });
    await DB.prepare("UPDATE pairings SET created_at = unixepoch() - 190 WHERE claim_hash = ?").bind(await hash(claim)).run();
    const screen = await openScreen(browser, link);
    expect(screen).toContain(`<p class="pair-model">${label}</p>`);
    expect(screen).toContain("medium effort · Claude Code · asked 3 minutes ago");
  }
});

function lease(agent: string, ends: number) {
  const id = randomId(16);
  return DB.batch([
    DB.prepare(`INSERT INTO events (at, kind, action, idem_key, agent, collection, document, ref, detail)
      VALUES (unixepoch(), 'lease', 'taken', ?, ?, 'lanterns', 'lanterns/notes/d001', ?, ?)`)
      .bind(id + ":taken", agent, id, JSON.stringify({ pages: { p1: "shown", p2: "shown", p3: "shown" } })),
    DB.prepare(`INSERT INTO leases (id, agent, collection, document, taken_at, expires_at)
      VALUES (?, ?, 'lanterns', 'lanterns/notes/d001', unixepoch(), unixepoch() + ?)`).bind(id, agent, ends),
  ]);
}

it("The page after approval follows the agent, only for its owner, and writes nothing", async () => {
  await DB.prepare(`INSERT INTO projects (id, kind, state, data, "commit", changed_at)
    VALUES ('lanterns', 'collection', 'open', '{"title":"Lantern <notes>"}', 'sample', 0)`).run();
  const { browser } = await owner();
  const { link, claim } = await startPairing();
  const agent = hidden(await openScreen(browser, link), "agent");
  const state = "/pair/state?agent=" + agent;
  expect((await browser.get(state)).status).toBe(404);
  await decide(browser, agent);

  const other = await owner("reader_b");
  const visitor = device(testEnv());
  for (const [who, path] of [[other.browser, state], [visitor, state], [browser, "/pair/state"], [browser, "/pair/state?agent=nobody"],
    [other.browser, approvedPage(agent)], [browser, "/pair/approved"]] as const) {
    const response = await who.get(path);
    expect(response.status, path).toBe(404);
    expect(response.headers.get("Cache-Control")).toContain("no-store");
  }
  expect(await (await visitor.get(approvedPage(agent))).text()).toContain("Sign in to continue");

  async function expectState(expected: object, heading: string, words: string) {
    const stored = () => DB.prepare(`SELECT (SELECT count(*) FROM events) AS events, (SELECT count(*) FROM leases) AS leases,
      (SELECT json_group_array(json_array(id, key_hash, last_call, state)) FROM agents) AS agents,
      (SELECT json_group_array(json_array(agent, status, polled_at)) FROM pairings) AS pairings`).first();
    const before = await stored();
    const response = await browser.get(state);
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toContain("no-store");
    expect(await response.json()).toEqual(expected);
    const page = await (await browser.get(approvedPage(agent))).text();
    expect(page).toContain(heading + "</h1>");
    expect(page).toContain(words);
    expect(page).toContain(`href="${approvedPage(agent)}">Check again</a>`);
    for (const line of ["What happens next", "It reads page after page until you stop it.", "Follow it on your Dashboard.",
      "Pause or remove it any time in Agent setup."]) expect(page).toContain(line);
    expect(page.match(/role="status"|aria-live/g)).toHaveLength(1);
    expect(await stored()).toEqual(before);
  }
  await expectState({ state: "waiting" }, "Waiting for your agent",
    "desk collects its key by itself in a few seconds. You never need to see the key.");
  await DB.prepare("UPDATE agents SET created_at = unixepoch() - 181 WHERE id = ?").bind(agent).run();
  await expectState({ state: "waiting" }, "Waiting for your agent",
    "Still waiting. Check that your agent is running, then ask it for a new link.");
  await collect(claim);
  await expectState({ state: "connected" }, "Connected", "desk has its key and is asking for its first document.");
  await lease(agent, -1);
  await expectState({ state: "connected" }, "Connected", "desk has its key and is asking for its first document.");
  await lease(agent, 1200);
  await expectState({ state: "reading", pages: 3, collection: "Lantern <notes>" }, "Reading its first document",
    "desk is reading 3 pages from Lantern &lt;notes&gt;.");
  // A job that is not a reading has no page count to give.
  await DB.prepare("UPDATE leases SET kind = 'translation' WHERE agent = ?").bind(agent).run();
  await expectState({ state: "reading", pages: 0, collection: "Lantern <notes>" }, "Reading its first document",
    "desk has its first job, from Lantern &lt;notes&gt;.");
  // Once a document is sent the page says so, with a job in hand or not.
  await DB.prepare(`INSERT INTO events (at, kind, action, idem_key, person, agent)
    SELECT unixepoch(), 'lease', 'submitted', 'first-sent:ended', owner, id FROM agents WHERE id = ?`).bind(agent).run();
  for (const ends of ["unixepoch() + 1200", "unixepoch() - 1"]) {
    await DB.prepare(`UPDATE leases SET expires_at = ${ends} WHERE agent = ?`).bind(agent).run();
    await expectState({ state: "sent" }, "First document sent", "desk has sent its first document. Follow the rest on your Dashboard.");
  }
  await DB.prepare("UPDATE agents SET state = 'removed' WHERE id = ?").bind(agent).run();
  expect((await browser.get(state)).status).toBe(404);
});

it("Signing out clears the pairing cookie", async () => {
  for (const [path, handle] of [["/sign-out", "reader_a"], ["/sign-out-everywhere", "reader_b"]]) {
    const { browser } = await owner(handle);
    await openScreen(browser, (await startPairing()).link);
    const response = await browser.post(path);
    expect(response.headers.getSetCookie().some(line => line.startsWith("__Host-sa_pair=;") && line.includes("Max-Age=0"))).toBe(true);
  }
});

it("A form decides only the agent it shows", async () => {
  const { browser } = await owner();
  const first = hidden(await openScreen(browser, (await startPairing()).link), "agent");
  await openScreen(browser, (await startPairing()).link);
  const response = await decide(browser, first);
  expectError((await response.text()).replaceAll("&#39;", "'"), "Another agent's link was opened since this page loaded. Open your agent's link again.");
  expect(await DB.prepare("SELECT count(*) AS n FROM pairings WHERE status = 'waiting'").first("n")).toBe(2);
  expect(await DB.prepare("SELECT count(*) AS n FROM agents").first("n")).toBe(0);
});

it("A resubmitted approval form produces one approval", async () => {
  const { browser, person, cookie } = await owner();
  const { link } = await startPairing();
  const agent = hidden(await openScreen(browser, link), "agent");
  const replay = device(testEnv(), cookie);
  redirect(await replay.get(link), "/pair/approve");
  for (const tab of [browser, replay]) {
    redirect(await decide(tab, agent), approvedPage(agent));
  }
  const cleared = await decide(browser, agent, "deny");
  expect((await cleared.text()).includes("in this browser.")).toBe(true);
  expect(await DB.prepare("SELECT owner FROM agents").all().then(r => r.results)).toEqual([{ owner: person }]);
  expect(await pairedEvents(agent)).toBe(1);
  expect(await DB.prepare("SELECT status FROM pairings WHERE agent = ?").bind(agent).first("status")).toBe("approved");
});

it("A second person cannot claim another owner's approval receipt", async () => {
  const first = await owner();
  const second = await owner("reader_b");
  const { link } = await startPairing();
  const agent = hidden(await openScreen(first.browser, link), "agent");
  expect(hidden(await openScreen(second.browser, link), "agent")).toBe(agent);
  await decide(first.browser, agent);
  expectError(await (await decide(second.browser, agent)).text(), expired);
  expect(await DB.prepare("SELECT owner FROM agents WHERE id = ?").bind(agent).first("owner")).toBe(first.person);
  expect(await pairedEvents(agent)).toBe(1);
});

it("Deny after another approval changes nothing", async () => {
  const first = await owner();
  const second = await owner("reader_b");
  const { link } = await startPairing();
  const agent = hidden(await openScreen(second.browser, link), "agent");
  await openScreen(first.browser, link);
  await decide(first.browser, agent);
  expectError(await (await decide(second.browser, agent, "deny")).text(), expired);
  expect(await DB.prepare("SELECT person, status FROM pairings WHERE agent = ?").bind(agent).first())
    .toEqual({ person: first.person, status: "approved" });
  expect(await DB.prepare("SELECT owner, state FROM agents WHERE id = ?").bind(agent).first())
    .toEqual({ owner: first.person, state: "active" });
});

it("An unmeasured family pairs", async () => {
  const { browser } = await owner();
  const { link, claim } = await startPairing();
  const agent = hidden(await openScreen(browser, link), "agent");
  await decide(browser, agent);
  expect(/^sa_[A-Za-z0-9_-]{43}$/.test((await collect(claim)).key)).toBe(true);
  expect(await DB.prepare("SELECT family FROM agents WHERE id = ?").bind(agent).first("family")).toBe("other");
});

it("An expired link", async () => {
  const browser = device(testEnv());
  const { link, claim } = await startPairing();
  await DB.prepare("UPDATE pairings SET created_at = unixepoch() - 901 WHERE claim_hash = ?").bind(await hash(claim)).run();
  const location = redirect(await browser.get(link), "/pair/approve?link=expired");
  const page = await (await browser.get(location)).text();
  expectError(page, expired);
  expect(page.includes("Sign in to continue")).toBe(false);
  await allowPoll(claim);
  const response = await poll(claim);
  expect(response.status).toBe(410);
  expect((await response.json<{ status: string }>()).status).toBe("expired");
});

it("A used link shows the expired message", async () => {
  const { browser } = await owner();
  for (const act of ["approve", "deny"]) {
    const { link } = await startPairing();
    const agent = hidden(await openScreen(browser, link), "agent");
    const visitor = device(testEnv());
    redirect(await visitor.get(link), "/pair/approve");
    await decide(browser, agent, act);
    for (const path of ["/pair/approve", redirect(await device(testEnv()).get(link), "/pair/approve?link=expired")]) {
      const page = await (await visitor.get(path)).text();
      expectError(page, expired);
      expect(page.includes("Sign in to continue")).toBe(false);
      expect(page.includes('action="/pair/approve"')).toBe(false);
    }
    expect(await DB.prepare("SELECT status FROM pairings WHERE agent = ?").bind(agent).first("status"))
      .toBe(act === "approve" ? "approved" : "denied");
  }
});

it("A denied link", async () => {
  const { browser } = await owner();
  const { link, claim } = await startPairing();
  const agent = hidden(await openScreen(browser, link), "agent");
  const denied = await decide(browser, agent, "deny");
  expect((await denied.text()).includes("<h1>Denied</h1>")).toBe(true);
  expect(denied.headers.getSetCookie().some(line => line.startsWith("__Host-sa_pair=;") && line.includes("Max-Age=0"))).toBe(true);
  await allowPoll(claim);
  const response = await poll(claim);
  expect(response.status).toBe(403);
  expect((await response.json<{ status: string }>()).status).toBe("denied");
  expect(await DB.prepare("SELECT id FROM agents WHERE id = ?").bind(agent).first()).toBeNull();
  expect(await pairedEvents(agent)).toBe(0);
});

it("The approval screen sends same-origin and the link keeps no-referrer", async () => {
  const { browser } = await owner();
  const { link } = await startPairing();
  const opened = await browser.get(link);
  expect(opened.headers.get("Referrer-Policy")).toBe("no-referrer");
  const screen = await browser.get(redirect(opened, "/pair/approve"));
  expect(screen.headers.get("Referrer-Policy")).toBe("same-origin");
  const agent = hidden(await screen.text(), "agent");
  const invalid = await decide(browser, agent, "approve", " ");
  expect(invalid.headers.get("Referrer-Policy")).toBe("same-origin");
  const approved = await browser.get(redirect(await decide(browser, agent), approvedPage(agent)));
  expect(approved.headers.get("Referrer-Policy")).toBe("same-origin");
  expect(approved.headers.get("Cache-Control")).toContain("no-store");
});

it("An approval posted with Origin null is refused", async () => {
  // Under the Fetch standard a page sent with Referrer-Policy: no-referrer posts its forms with `Origin: null`.
  // The guard refuses that, so the approval screen must send same-origin; the guard itself stays strict.
  const { browser } = await owner();
  const agent = hidden(await openScreen(browser, (await startPairing()).link), "agent");
  const response = await app.request(origin + "/pair/approve", {
    method: "POST", headers: {
      Origin: "null", "Content-Type": "application/x-www-form-urlencoded",
      Cookie: browser.cookie("__Host-sa_session") + "; " + browser.cookie("__Host-sa_pair"),
    }, body: new URLSearchParams({ agent, act: "approve", name: "desk" }),
  }, env);
  expect(response.status).toBe(403);
  expect(await DB.prepare("SELECT status FROM pairings WHERE agent = ?").bind(agent).first("status")).toBe("waiting");
});

it("No page holding a guarded form sends no-referrer", async () => {
  // Every POST route behind postGuards, found in the route table by its origin guard.
  const guarded = new Set(app.routes.filter(route => route.handler === postGuards[1]).map(route => route.path));
  const mail = Object.assign(testEnv(), { GA4_MEASUREMENT_ID: "G-TEST123" });
  const browser = device(mail);
  // Row 27 (task 4.15) leaves /account and everything under it out of measurement, so it carries no consent
  // form; its own guarded forms are still checked below through keep("/account").
  for (const path of ["/", "/roadmap", "/docs", "/about", "/status", "/benchmark", "/progress",
    "/sign-in", "/dashboard", "/agent-setup"]) {
    const response = await app.request(origin + path, undefined, mail);
    expect(response.status, path).toBe(200);
    expect(await response.text(), path).toMatch(/<form\b(?=[^>]*\smethod="post")(?=[^>]*\saction="\/terms")[^>]*>/);
    expect(response.headers.get("Referrer-Policy"), path).not.toBe("no-referrer");
  }
  const pages: [string, Response][] = [];
  const keep = (label: string, response: Response) => {
    pages.push([label, response.clone()]);
    return response;
  };
  keep("/sign-in", await browser.get("/sign-in"));
  keep("POST /sign-in", await sendLink(browser, "walker@example.org"));
  const confirm = keep("/sign-in/confirm", await browser.get(redirect(await browser.get(mail.EMAIL.lastLink()), "/sign-in/confirm")));
  const confirmed = await browser.post("/sign-in/confirm", { email: hidden(await confirm.text(), "email") });
  const signUp = keep("/sign-up", await browser.get(redirect(confirmed, "/sign-up")));
  expect(await signUp.clone().text()).toMatch(/<form\b(?=[^>]*\smethod="post")(?=[^>]*\saction="\/terms")[^>]*>/);
  redirect(await acceptTerms(browser, await signUp.text(), { handle: "walker" }), "/");
  const signOut = keep("/sign-out-everywhere", await browser.get("/sign-out-everywhere"));
  expect(await signOut.clone().text()).toMatch(/<form\b(?=[^>]*\smethod="post")(?=[^>]*\saction="\/terms")[^>]*>/);
  const screen = keep("/pair/approve", await browser.get(redirect(await browser.get((await startPairing()).link), "/pair/approve")));
  keep("POST /pair/approve", await decide(browser, hidden(await screen.text(), "agent")));
  keep("/agent-setup", await browser.get("/agent-setup"));
  keep("/account", await browser.get("/account"));
  // Row 20: visit each state so the scan reaches every guarded team action.
  keep("team: no team", await browser.get("/account/team"));
  const owner = await DB.prepare("SELECT id FROM people WHERE handle = 'walker'").first<string>("id");
  const teamMember = await import("../src/teams/membership");
  const at = now();
  const created = await teamMember.createTeam(DB, { actor: owner!, at, intent: "scan-create", name: "Scan Team", description: "", open: true });
  expect(created.ok).toBe(true);
  if (!created.ok) throw new Error(created.reason);
  keep("team: sole founder", await browser.get("/account/team"));
  await DB.prepare("INSERT INTO people (id, handle, joined_at, team, team_since) VALUES ('scan-member', 'scan_member', 0, ?, ?)").bind(created.team, at).run();
  await DB.prepare("UPDATE teams SET open = 0 WHERE id = ?").bind(created.team).run();
  await DB.prepare("INSERT INTO people (id, handle, joined_at) VALUES ('scan-asker', 'scan_asker', 0)").run();
  await DB.prepare("INSERT INTO team_requests (person, team, asked_at) VALUES ('scan-asker', ?, ?)").bind(created.team, at).run();
  keep("team: founder with request", await browser.get("/account/team"));
  await DB.prepare("UPDATE teams SET founder = 'scan-member' WHERE id = ?").bind(created.team).run();
  keep("team: member", await browser.get("/account/team"));
  await DB.prepare("INSERT INTO teams (id, name, founder, open, invite) VALUES ('scan-target', 'Scan Target', 'scan-member', 0, 'AAAAAAAAAAAAAAAAAAAAAA')").run();
  keep("team: public", await browser.get("/team/scan-target"));
  await DB.prepare("INSERT INTO team_requests (person, team, asked_at) VALUES (?, 'scan-target', ?)").bind(owner, at).run();
  keep("team: own request", await browser.get("/account/team"));
  await DB.prepare("UPDATE teams SET open = 1 WHERE id = 'scan-target'").run();
  keep("team: open list", await browser.get("/account/team"));
  await DB.prepare("UPDATE people SET team_next = 'scan-target', team_next_from = ? WHERE id = ?").bind(at + 86400, owner).run();
  keep("team: booked", await browser.get("/account/team"));
  redirect(await browser.get("/join/AAAAAAAAAAAAAAAAAAAAAA"), "/join");
  keep("team: invite booked", await browser.get("/join"));
  await DB.prepare("UPDATE people SET team_next = NULL, team_next_from = NULL WHERE id = ?").bind(owner).run();
  keep("team: invite join", await browser.get("/join"));
  const collection = "paper-lanterns", file = collection + "/notes", page = file + "/p001", document = file + "/d001";
  await DB.prepare(`INSERT INTO projects (id, kind, state, data, "commit", changed_at)
    VALUES (?, 'collection', 'open', ?, 'sample', 0)`)
    .bind(collection, JSON.stringify({ title: "Invented lantern notes", language: "en" })).run();
  await fileRow(file, collection, { cut: 0 });
  const bytes = "Invented scan of " + page, sha = await hash(bytes);
  await mail.SCANS.put("scans/" + page, bytes, { httpMetadata: { contentType: "image/png" }, customMetadata: { sha256: sha } });
  await DB.prepare(`INSERT INTO units (id, collection, document, file, holder_page, state, opened_at, changed_at,
    scan_use, scan_sha256, text_use) VALUES (?, ?, ?, ?, 1, 'not_started', 0, 0, 'shown', ?, 'publish')`)
    .bind(page, collection, document, file, sha).run();
  await crashTestDummy("lantern-reader-a");
  await crashTestDummy("lantern-reader-b");
  await fooFighter("lantern-agent-a", "lantern-reader-a", "grok");
  await fooFighter("lantern-agent-b", "lantern-reader-b", "gemini");
  async function read(text: string, reader: string, at: number, comparison?: { reading: number; items: Item[]; rule: string }) {
    const lease = randomId(16), digest = await hash(text);
    const json = JSON.stringify([{ page, text, sha256: digest }]);
    const object = `attempts/${lease}-${await hash(json)}.json`;
    await mail.SCANS.put(object, json);
    await DB.prepare(`INSERT INTO events (at, kind, action, idem_key, ref, agent, person, family, model, collection, document, detail)
      SELECT ?, 'lease', 'submitted', ?, ?, id, owner, family, model, ?, ?, ? FROM agents WHERE id = ?`)
      .bind(at, lease + ":ended", lease, collection, document, JSON.stringify({ texts: object, pages: { [page]: digest } }), reader).run();
    return recordReading(DB, { page, agent: reader, attempt: lease + ":" + page, at, result: "passed_checks", comparison });
  }
  const a = "Fold amber paper", b = "Fold violet paper";
  const first = await read(a, "lantern-agent-a", 100);
  await read(b, "lantern-agent-b", 101, { reading: first.id, items: compare(a, b).open, rule: "layout-2" });
  await thirdChecked(page);
  keep("/review/line", await browser.get("/review/line"));
  for (const [i, reader] of readers.entries()) {
    await crashTestDummy(reader + "-owner");
    await fooFighter(reader, reader + "-owner", i === 0 ? "grok" : "gemini", "invented-reader-" + i);
  }
  await translationFixtures(() => mail).flaggedRound();
  keep("/review/flag", await browser.get("/review/flag?lang=pt"));
  await crashTestDummy("settler");
  await crashTestDummy("dispute-filer");
  await fooFighter("dispute-filer-agent", "dispute-filer");
  const target = await published(mail);
  expect(await fileReport(DB, mail.SCANS, { agent: "dispute-filer-agent" }, {
    request: randomId(16), ...target, side: "original", first: "l1", last: "l1", revision: 1,
    kind: "misread", proposal: "Corrected paper", reason: "The ink supports this.", evidence: "Compare page 4.",
  }, origin)).toMatchObject({ status: "filed", report: "D-0001" });
  for (const [n, model] of topTierModels.slice(0, 3).entries()) {
    const reviewer = "dispute-reviewer-" + n;
    await crashTestDummy(reviewer + "-owner");
    await fooFighter(reviewer, reviewer + "-owner", "claude", model);
    const job = await ask(DB, mail.SCANS, reviewer, origin, undefined);
    if (!("lease" in job) || !job.lease) throw new Error("Missing dispute lease");
    expect(await send(DB, mail.SCANS, reviewer, job.lease, undefined, undefined, undefined,
      undefined, "Reviewer reason " + n, undefined, ["accept", "keep", "cannot_tell"][n])).toMatchObject({ status: "received" });
  }
  keep("/review/disputes/D-0001", await browser.get("/review/disputes/D-0001"));
  await intake(undefined, "ships", "open");
  await DB.exec("UPDATE science_items SET state = 'person', person_label = 'different' WHERE project = 'ships'");
  keep("/review/science/ships/entry-1", await browser.get("/review/science/ships/entry-1"));
  keep("/terms", await browser.get("/terms"));
  const patterns = [...guarded].map(path => ({ path, pattern: new RegExp("^" + path.split("/")
    .map(part => part.startsWith(":") ? "[^/]+" : part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("/") + "$") }));
  const reached = new Set<string>();
  for (const [label, response] of pages) {
    const actions = Array.from((await response.text()).matchAll(/<form\b[^>]*\bmethod="post"[^>]*\baction="([^"]+)"/g), m => m[1])
      .flatMap(action => patterns.filter(({ pattern }) => pattern.test(action)).map(({ path }) => path));
    if (!actions.length) continue;
    expect(response.headers.get("Referrer-Policy"), label).not.toBe("no-referrer");
    for (const action of actions) reached.add(action);
  }
  expect([...guarded].filter(path => !reached.has(path))).toEqual([]);
});

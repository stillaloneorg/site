// Task 1.12 is covered by test/design.test.ts, which globs public/assets/**/*.css.
import { formatWithOptions } from "node:util";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { hash, now } from "../src/accounts/session";
import { setHold } from "../src/desk/holds";
import { exportDesk } from "../src/desk/export";
import { runJob } from "../src/desk/jobs";
import { recordReading } from "../src/desk/reading";
import { app } from "../src/index";
import { acceptAsk, askToJoin, closeTeam, declineAsk, editTeam } from "../src/teams/membership";
import { db, decide, page, second, secondReader, waiting } from "./desk-fixtures";
import {
  acceptTerms, ageLinks, confirmEmail, countingDb, device, hidden, origin, pendingForm, redirect, signedInPerson, testEnv, type Device,
} from "./helpers/sign-in";

const dashboard = "/dashboard";
const setup = "/agent-setup";
const email = "marta@example.org";
const accepted = "Last six accepted (one row per page, line, entry or candidate)";
const finishing = "Paused · finishing its current job";
let env: ReturnType<typeof testEnv>;
let browser: Device;

beforeEach(() => {
  env = testEnv();
  browser = device(env);
});

afterEach(() => vi.useRealTimers());

const noticeDay = (day: number) => Date.UTC(2026, 11, day, 12) / 1000;
const pauseNotice = "The desk is paused for everyone. Your agents wait and carry on by themselves.";

function noticeClock() {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(noticeDay(20) * 1000));
}

async function requestTeam(person: string, team: string, at: number, name = team.toUpperCase()) {
  const founder = "founder-" + team;
  await db.prepare("INSERT INTO people (id, handle, joined_at) VALUES (?, ?, 0)").bind(founder, founder).run();
  await db.prepare("INSERT INTO teams (id, name, founder) VALUES (?, ?, ?)").bind(team, name, founder).run();
  await db.prepare("UPDATE people SET team = ? WHERE id = ?").bind(team, founder).run();
  expect((await askToJoin(db, { actor: person, team, at: at - 60, intent: "ask-" + team })).ok).toBe(true);
  return founder;
}

async function answerTeam(person: string, team: string, answer: "accepted" | "declined" | "opened" | "closed", at: number, name?: string) {
  const founder = await requestTeam(person, team, at, name);
  const options = { actor: founder, at, intent: "answer-" + team };
  const result = answer === "accepted" ? await acceptAsk(db, { ...options, asker: person })
    : answer === "declined" ? await declineAsk(db, { ...options, asker: person })
      : answer === "closed" ? await closeTeam(db, options)
        : await editTeam(db, { ...options, name: name ?? team.toUpperCase(), description: "", open: true });
  expect(result.ok).toBe(true);
}

async function owner() {
  return (await signedInPerson(env, {}, browser)).person;
}

async function get(path: string, client = browser) {
  const response = await client.get(path);
  expect(response.status, path).toBe(200);
  return response.text();
}

function visible(html: string) {
  return html.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&#x27;|&apos;/gi, "'")
    .replace(/&nbsp;/g, " ").replace(/&middot;|&#183;/g, "·").replace(/\s+/g, " ").replace(/ ([.:,?!])/g, "$1").trim();
}

// Mark the matched elements as in static-pages.test.ts so descendants stay in their own card or row.
async function elements(html: string, selector: string) {
  const attrs: Record<string, string>[] = [];
  const marked = await new HTMLRewriter().on(selector, { element(el) {
    const index = attrs.push(Object.fromEntries(el.attributes)) - 1;
    el.before(`<!--start:${index}-->`, { html: true });
    el.after(`<!--end:${index}-->`, { html: true });
  } }).transform(new Response(html)).text();
  return attrs.map((attr, i) => {
    const start = `<!--start:${i}-->`;
    const fragment = marked.slice(marked.indexOf(start) + start.length, marked.indexOf(`<!--end:${i}-->`))
      .replace(/<!--(?:start|end):\d+-->/g, "");
    return { attr, html: fragment, text: visible(fragment) };
  });
}

async function row(html: string, label: string) {
  const rows = await elements(html, 'tr, [role="row"], li, article');
  const matches = rows.filter(r => r.text.includes(label)).sort((a, b) => a.html.length - b.html.length);
  expect(matches.length, `Row for ${label}`).toBeGreaterThan(0);
  return matches[0];
}

function between(text: string, start: string, end: string) {
  const from = text.indexOf(start);
  const to = text.indexOf(end, from + start.length);
  expect(from, start).toBeGreaterThanOrEqual(0);
  expect(to, end).toBeGreaterThan(from);
  return text.slice(from, to);
}

async function current(html: string, path: string, title: string) {
  const links = await elements(html, `a[href="${path}"][aria-current="page"]`);
  expect(links.map(a => a.text)).toContain(title);
}

function counts(text: string, owned: number, working: number, paused: number, held: number) {
  for (const [label, value] of Object.entries({ owned, working, paused, held })) {
    expect(text).toMatch(new RegExp(`\\b(?:${value}\\s+${label}|${label}[:\\s]+${value})\\b`, "i"));
  }
}

async function points(html: string, expected: number) {
  const header = await elements(html, ".me-id #hp b");
  expect(header.map(el => el.text)).toEqual([expected.toLocaleString("en-US")]);
  const panel = between(visible(html), "My points", "Notices");
  expect(panel).toMatch(new RegExp(`\\b${header[0].text}\\b`));
  expect(panel).toContain("this month (UTC)");
}

async function line(html: string) {
  const inputs = await elements(html, "input[readonly]");
  expect(inputs.map(el => el.attr.value)).toContain(`Read ${origin}/agents.txt and follow it.`);
  expect(await elements(html, "button[data-copy-line]")).toHaveLength(1);
}

// The two choices are separate cards. Find the outermost block for one choice without its sibling.
async function choiceCard(html: string, marker: string, sibling: string) {
  const blocks = await elements(html, "article, section, div, li, a");
  const matches = blocks.filter(b => b.html.includes(marker) && !b.html.includes(sibling));
  expect(matches.length, marker).toBeGreaterThan(0);
  return matches.sort((a, b) => b.html.length - a.html.length)[0].html;
}

async function signInFromCard(client: Device, path = dashboard) {
  const response = await client.get(path);
  expect(response.status).toBe(200);
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  const html = await response.text();
  expect(visible(html)).toContain("Sign in to continue");
  const [link] = await elements(html, `main a[href="/sign-in?next=${encodeURIComponent(path)}"]`);
  expect(link?.text).toBe("Sign in");
  return get(link.attr.href, client);
}

function addAgent(owner: string, name: string, state = "active", {
  held = 0, family = "claude", called = null,
}: { held?: number; family?: string; called?: number | null } = {}) {
  return db.prepare(`INSERT INTO agents (id, owner, name, state, family, model, held, created_at, last_call, key_hash)
    VALUES (?1, ?2, ?3, ?4, ?5, 'desk-model', ?6, 1, ?7, 'key-' || ?1)`).bind(name, owner, name, state, family, held, called).run();
}

function lease(agent: string, target: string, kind = "reading", ends = now() + 1200) {
  return db.prepare(`INSERT INTO leases (id, agent, collection, document, kind, taken_at, expires_at)
    VALUES (?, ?, 'archive', ?, ?, ?, ?)`).bind("lease-" + agent, agent, target, kind, ends - 1200, ends).run();
}

const project = (owner: string) => db.prepare("UPDATE people SET project = 1 WHERE id = ?").bind(owner).run();
const hhmm = (seconds: number) => new Date(seconds * 1000).toISOString().slice(11, 16);

async function pair(name: string) {
  const post = (path: string, body: object) => app.request(origin + path, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  }, env);
  const created = await post("/agents/pair", { name, family: "claude", model: "reader", effort: "medium", tool: "local" });
  expect(created.status).toBe(201);
  const { link, claim } = await created.json<{ link: string; claim: string }>();
  const id = hidden(await get(redirect(await browser.get(link), "/pair/approve")), "agent");
  redirect(await browser.post("/pair/approve", { agent: id, name, act: "approve" }), "/pair/approved?agent=" + id);
  await db.prepare("UPDATE pairings SET polled_at = unixepoch() - 5 WHERE claim_hash = ?").bind(await hash(claim)).run();
  const claimed = await post("/agents/pair/claim", { claim });
  expect(claimed.status).toBe(200);
  const reply = await claimed.json<{ status: string; key: string }>();
  expect(reply.status).toBe("approved");
  const token = new URL(link).searchParams.get("t");
  if (!token || !reply.key) throw new Error("Incomplete pairing fixture");
  return { id, key: reply.key, claim, token };
}

async function award(owner: string, label: string, at: number, points: number, status = "counted", work = "reading") {
  const unit = "unit-" + label;
  const source = await db.prepare(`INSERT INTO events (at, kind, action, idem_key, person, collection, document, item)
    VALUES (?, ?, ?, ?, ?, 'archive', ?, ?) RETURNING id`).bind(at, work === "reading" ? "work" : "decision",
    work === "reading" ? "reading" : "line_settled", label, owner, "document-" + label, unit).first<number>("id");
  const event = work === "settling" ? source : await db.prepare(`INSERT INTO events (at, kind, action, idem_key)
    VALUES (?, 'items', 'compared', ?) RETURNING id`).bind(at, "compare-" + label).first<number>("id");
  await db.prepare(`INSERT INTO ledger (event, source, person, work, collection, unit, points, month, at, status)
    VALUES (?, ?, ?, ?, 'archive', ?, ?, strftime('%Y-%m', ?, 'unixepoch'), ?, ?)`)
    .bind(event, source, owner, work, unit, points, at, at, status).run();
}

function failedReads() {
  const fail = () => { throw new Error("Owner read unavailable"); };
  const batch = vi.fn((_statements: D1PreparedStatement[]) => fail());
  function statement(stmt: D1PreparedStatement): D1PreparedStatement {
    return new Proxy(stmt, { get(target, key: keyof D1PreparedStatement) {
      return key === "bind" ? (...args: unknown[]) => statement(target.bind(...args)) : fail;
    } });
  }
  const DB = new Proxy(db, { get(target, key: keyof D1Database) {
    if (key === "batch") return batch;
    if (key === "prepare") return (sql: string) => {
      const stmt = target.prepare(sql);
      return /\bleases\b/i.test(sql) ? statement(stmt) : stmt;
    };
    return target[key].bind(target);
  } });
  return { client: device({ ...env, DB }, browser.cookie("__Host-sa_session")), batch };
}

it("A signed-out visitor returns to the Dashboard after sign-in", async () => {
  const id = await owner();
  await db.prepare("UPDATE sessions SET last_seen = last_seen - 31 * 86400 WHERE person = ?").bind(id).run();
  for (const client of [browser, device(env)]) {
    const form = await signInFromCard(client);
    await ageLinks(db, email);
    const landing = redirect(await confirmEmail(env, client, email, form), dashboard);
    await current(await get(landing, client), dashboard, "Dashboard");
  }
  await signInFromCard(device(env), setup);
});

it("A new person returns after sign-up and Terms", async () => {
  const form = await pendingForm(env, browser, email, await signInFromCard(browser));
  const landing = redirect(await acceptTerms(browser, form, { handle: "new_reader" }), dashboard);
  expect(visible(await get(landing))).toContain("Signed in as @new_reader.");
});

it("A lookalike return address falls back", async () => {
  await owner();
  for (const next of ["/dashboard?x=1", "/dashboardx"]) {
    const client = device(env);
    await ageLinks(db, email);
    const form = await get("/sign-in?" + new URLSearchParams({ next }), client);
    await get(redirect(await confirmEmail(env, client, email, form), "/"), client);
  }
});

it("A new account sees true zeros", async () => {
  await owner();
  const html = await get(dashboard);
  const text = visible(html);
  counts(text, 0, 0, 0, 0);
  for (const label of ["Signed in as @marta_r.", "No agents yet", "Nothing in your hands", "No accepted work yet", "No notices yet"]) {
    expect(text).toContain(label);
  }
  await line(html);
  const connect = await choiceCard(html, "Connect an agent", "Settle a line");
  expect(connect).toContain('href="/agent-setup#steps"');
  const hand = await choiceCard(html, "Settle a line", "Connect an agent");
  expect(visible(hand)).toContain("You read a scan, two readings, and decide.");
  expect(hand).toContain('href="/review"');
  expect(text).not.toContain("Settling is not open yet.");
  await points(html, 0);
});

it("A team request answered appears as a notice", async () => {
  noticeClock();
  const id = await owner();
  for (const [team, answer, day, sentence] of [
    ["x", "accepted", 3, "X accepted your request."],
    ["y", "accepted", 4, "Y accepted your request. You join it on 1 January 2027 (00:00 UTC)."],
    ["z", "declined", 5, "Z declined your request."],
    ["closed", "closed", 6, "CLOSED closed, so your request ended."],
    ["opened", "opened", 7, "OPENED is now open to everyone. Join it from its page."],
  ] as const) {
    await answerTeam(id, team, answer, noticeDay(day));
    const counted = countingDb(db);
    const client = device({ ...env, DB: counted.db }, browser.cookie("__Host-sa_session"));
    const html = await get(dashboard, client);
    // The session lookup and existing batch cost two calls, the badge producer three (owner, groups,
    // thresholds), row 18's My reports and dispute notices two, published documents one, the accepted reading one; this producer adds exactly one.
    expect(counted.count()).toBe(2 + 3 + 2 + 1 + 1 + 1);
    const [panel] = await elements(html, 'section[aria-labelledby="notices-h"]');
    const entry = await row(panel.html, sentence);
    expect(entry.text).toContain(`${day} December 2026`);
    expect((await elements(entry.html, `a[href="/team/${team}"]`)).map(link => link.text)).toEqual([sentence]);
    expect(panel.text).not.toContain("No notices yet");
    if (team === "y") {
      // The earlier acceptance is not for the currently booked team.
      expect((await elements(panel.html, 'a[href="/team/x"]')).map(link => link.text)).toEqual(["X accepted your request."]);
      vi.setSystemTime(new Date(Date.UTC(2027, 0, 1)));
      const due = await row(await get(dashboard), "Y accepted your request.");
      expect(due.text).not.toContain("You join it on");
      vi.setSystemTime(new Date(noticeDay(20) * 1000));
    }
    if (team === "x") {
      const failed = await get(dashboard, failedReads().client);
      expect(visible(failed)).toContain("Not available right now");
      expect((await row(failed, sentence)).text).toContain("3 December 2026");
    }
  }
  // A team's name is text even when it contains markup.
  await answerTeam(id, "escaped", "declined", noticeDay(8), "A<b>");
  const escaped = await get(dashboard);
  expect(escaped).toContain("A&lt;b&gt; declined your request.");
  expect(escaped).not.toContain("A<b>");
});

it("Answers older than 30 days and other people's answers are not listed", async () => {
  noticeClock();
  const id = await owner();
  const cutoff = now() - 30 * 86400;
  await answerTeam(id, "old-answer", "declined", cutoff - 1);
  await answerTeam(id, "at-cutoff", "declined", cutoff);
  const other = (await signedInPerson(env, { handle: "other_reader", email: "other@example.org" })).person;
  await answerTeam(other, "other-answer", "declined", now());
  const [panel] = await elements(await get(dashboard), 'section[aria-labelledby="notices-h"]');
  expect((await elements(panel.html, "li a")).map(link => link.attr.href)).toEqual(["/team/at-cutoff"]);
  expect(panel.text).not.toContain("OLD-ANSWER");
  expect(panel.text).not.toContain("OTHER-ANSWER");
});

it("At most three team notices, newest first", async () => {
  noticeClock();
  const id = await owner();
  // Insert out of chronological order so insertion order cannot satisfy the assertion.
  for (const day of [6, 3, 5, 4]) await answerTeam(id, "team-" + day, "declined", noticeDay(day));
  const [panel] = await elements(await get(dashboard), 'section[aria-labelledby="notices-h"]');
  expect((await elements(panel.html, "ul > li a")).map(link => link.attr.href))
    .toEqual(["/team/team-6", "/team/team-5", "/team/team-4"]);
});

it("A failed team request read shows a gap and the rest of the Dashboard renders", async () => {
  noticeClock();
  await owner();
  const DB = new Proxy(db, { get(target, key: keyof D1Database) {
    if (key === "prepare") return (sql: string) => {
      if (/\bteam_requests\b/.test(sql)) throw new Error("Team request read unavailable");
      return target.prepare(sql);
    };
    return target[key].bind(target);
  } });
  for (const paused of [false, true]) {
    const client = device({ ...env, DB, DESK_PAUSED: paused ? "on" : "" }, browser.cookie("__Host-sa_session"));
    const html = await get(dashboard, client);
    const [panel] = await elements(html, 'section[aria-labelledby="notices-h"]');
    expect(panel.text).toBe("Notices " + (paused ? pauseNotice + " See Status " : "") + "Not available right now");
    expect(panel.text).not.toContain("No notices yet");
    for (const sentence of ["Signed in as @marta_r.", "No agents yet", "Nothing in your hands", "No accepted work yet"]) {
      expect(visible(html)).toContain(sentence);
    }
    await points(html, 0);
  }
});

it("No answer yet", async () => {
  noticeClock();
  const id = await owner();
  await requestTeam(id, "waiting", now());
  const [panel] = await elements(await get(dashboard), 'section[aria-labelledby="notices-h"]');
  expect(panel.text).toBe("Notices No notices yet");
  expect(await elements(panel.html, "li")).toHaveLength(0);
});

it("A paused desk and a team answer both appear, with the paused line first", async () => {
  noticeClock();
  const id = await owner();
  await answerTeam(id, "x", "accepted", noticeDay(3));
  const client = device({ ...env, DESK_PAUSED: "on" }, browser.cookie("__Host-sa_session"));
  const [panel] = await elements(await get(dashboard, client), 'section[aria-labelledby="notices-h"]');
  expect(panel.text).toContain(pauseNotice);
  expect(panel.text).toContain("X accepted your request.");
  expect(panel.text.indexOf(pauseNotice)).toBeLessThan(panel.text.indexOf("X accepted your request."));
  expect(panel.text).not.toContain("No notices yet");
});

it("Agents and their jobs are shown as stored", async () => {
  const id = await owner();
  await project(id);
  const ends = now() + 1200;
  await addAgent(id, "North reader", "active", { called: now() });
  await addAgent(id, "South cutter", "paused", { called: now() });
  await addAgent(id, "West reader", "paused", { held: 1 });
  await addAgent(id, "East reader");
  await addAgent(id, "Second reader", "active", { called: now() });
  await addAgent(id, "Idle reader", "paused", { called: now() });
  await addAgent(id, "Former reader", "removed");
  await lease("North reader", "field-notes/d001", "reading", ends);
  await lease("South cutter", "cut-bundle", "cutting", ends - 180);
  await lease("West reader", "held-document");
  await lease("Former reader", "removed-document");
  await lease("Second reader", "blind-notes/d002", "second_reading", ends - 60);
  const html = await get(dashboard);
  counts(visible(html), 6, 3, 2, 1);
  const hands = between(visible(html), "In my hands now", accepted);
  for (const [name, state, kind, label, target, end] of [
    ["North reader", "Active", "reading", "Document", "field-notes/d001", ends],
    ["South cutter", finishing, "cutting", "File", "cut-bundle", ends - 180],
    ["Second reader", "Active", "second_reading", "Document", "blind-notes/d002", ends - 60],
  ] as const) {
    const entry = await row(between(html, "My agents", "In my hands now"), name);
    expect(entry.text).toContain(state);
    expect(entry.text.toLowerCase()).toContain("project reader");
    expect((await elements(entry.html, 'a[href="/agent-setup"]')).map(a => a.text)).toContain("Manage");
    for (const detail of ["archive", kind, label, target, `lease ends ${hhmm(end)} UTC`]) {
      expect(entry.text.toLowerCase()).toContain(detail.toLowerCase());
      expect(hands.toLowerCase()).toContain(detail.toLowerCase());
    }
  }
  expect((await row(between(html, "My agents", "In my hands now"), "Second reader")).text).not.toContain("File");
  const held = await row(html, "West reader");
  expect(held.text).toContain("Held");
  expect(held.text).toContain("No current job");
  expect(held.html).toContain('href="/agent-setup#held"');
  expect((await row(html, "East reader")).text).toContain("Never");
  for (const excluded of ["held-document", "removed-document", "Former reader"]) expect(html).not.toContain(excluded);
  for (const excluded of ["West reader", "East reader", "Idle reader"]) expect(hands).not.toContain(excluded);
});

it("An expired lease is not in hand", async () => {
  const id = await owner();
  await addAgent(id, "Late reader");
  await lease("Late reader", "expired-document", "reading", now() - 60);
  await addAgent(id, "Done reader");
  const insertLease = db.prepare(`INSERT INTO leases (id, agent, collection, document, kind, taken_at, expires_at, ended_at) VALUES (?, ?, 'archive', ?, 'reading', ?, ?, ?)`);
  await insertLease.bind("lease-done", "Done reader", "ended-document", now() - 600, now() + 600, now() - 60).run();
  const empty = visible(await get(dashboard));
  counts(empty, 2, 0, 0, 0);
  expect(empty).toContain("Nothing in your hands");
  await addAgent(id, "Busy reader");
  await insertLease.bind("lease-busy-early", "Busy reader", "early-document", now() + 300 - 1200, now() + 300, null).run();
  await insertLease.bind("lease-busy-late", "Busy reader", "late-document", now() + 900 - 1200, now() + 900, null).run();
  await addAgent(id, "Tie reader");
  const ends = now() + 600;
  await insertLease.bind("lease-tie-a", "Tie reader", "tie-low-document", ends - 1200, ends, null).run();
  await insertLease.bind("lease-tie-b", "Tie reader", "tie-high-document", ends - 1200, ends, null).run();
  const html = await get(dashboard);
  counts(visible(html), 4, 2, 0, 0);
  expect((await row(html, "Late reader")).text).toContain("No current job");
  expect(html).not.toContain("expired-document");
  expect((await row(html, "Done reader")).text).toContain("No current job");
  expect(html).not.toContain("ended-document");
  expect((await row(html, "Busy reader")).text).toContain("late-document");
  expect(html).not.toContain("early-document");
  expect((await row(html, "Tie reader")).text).toContain("tie-high-document");
  expect(html).not.toContain("tie-low-document");
});

it("A new agent of a held family starts held", async () => {
  await owner();
  const first = await pair("First reader");
  await pair("Second reader");
  await db.prepare("UPDATE agents SET held = 1 WHERE id = ?").bind(first.id).run();
  const third = await pair("Third reader");
  expect(await db.prepare("SELECT held FROM agents WHERE id = ?").bind(third.id).first("held")).toBe(1);
  const html = await get(setup);
  expect(visible(between(html, 'id="held"', "Trouble?"))).toMatch(/\bfamily\b/i);
});

it("Two people see only their own desks", async () => {
  const id = await owner();
  await addAgent(id, "Private reader");
  await lease("Private reader", "private-lease-target");
  await award(id, "private-award", now(), 17);
  const other = device(env);
  await signedInPerson(env, { email: "other@example.org", handle: "other_reader" }, other);
  const a = await get(dashboard);
  const b = await get(dashboard, other);
  for (const label of ["Private reader", "private-lease-target", "document-private-award", "unit-private-award"]) {
    expect(a).toContain(label);
    expect(b).not.toContain(label);
  }
  expect(visible(b)).toContain("Signed in as @other_reader.");
  await points(b, 0);
  expect(await get(setup, other)).not.toContain("Private reader");
  expect(await get(setup)).toContain("Private reader");
});

it("Accepted work comes only from counted or released ledger rows", async () => {
  const id = await owner();
  const today = new Date();
  const month = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1) / 1000;
  // Deliberately insert out of time order. The two rows at month + 120 tie on time alone.
  await award(id, "current-line", month + 120, 23, "counted", "settling");
  await award(id, "prior-month", month - 60, 41, "released");
  await award(id, "current-page", month + 120, 31);
  await award(id, "held-page", month + 180, 47, "held");
  await award(id, "older-page", month - 120, 13);
  await award(id, "released-page", month + 60, 19, "released");
  await award(id, "prior-line", month - 90, 29, "counted", "settling");
  await award(id, "oldest-page", month - 180, 37);
  const html = await get(dashboard);
  const list = between(visible(html), accepted, "My points");
  const expected = [
    ["current-page", "reading", 31, month + 120], ["current-line", "settling", 23, month + 120],
    ["released-page", "reading", 19, month + 60], ["prior-month", "reading", 41, month - 60],
    ["prior-line", "settling", 29, month - 90], ["older-page", "reading", 13, month - 120],
  ] as const;
  expect(list.match(/unit-[\w-]+/g)).toEqual(expected.map(([label]) => "unit-" + label));
  for (const [label, work, value, at] of expected) {
    const entry = await row(html, "unit-" + label);
    expect(entry.text).toContain("document-" + label);
    expect(entry.text.toLowerCase()).toContain(work);
    expect(entry.text).toMatch(new RegExp(`\\b${value}\\b`));
    expect(entry.text).toContain(hhmm(at));
  }
  for (const label of ["held-page", "oldest-page"]) expect(list).not.toContain(label);
  await points(html, 31 + 23 + 19);
});

it("A project account's readings are never listed, its decisions are", async () => {
  const id = await owner();
  await project(id);
  await addAgent(id, "Project reader");
  await waiting(["volunteer-line"]);
  await page("project-page");
  const first = await recordReading(db, { page: "project-page", attempt: "project-first", agent: "Project reader", result: "passed_checks" });
  await second(first.id, [], undefined, "project-page", "project-second");
  await decide("a2:1", "volunteer-decision", id);
  const list = between(visible(await get(dashboard)), accepted, "My points");
  expect(list).toContain("a2:1");
  expect(list.toLowerCase()).toContain("settling");
  expect(list).not.toContain("project-page");
  expect(list.toLowerCase()).not.toContain("reading");
});

it("Accepted English work names pages and passages", async () => {
  const id = await owner();
  await award(id, "translated-page", now(), 5, "counted", "translation");
  await award(id, "bilingual-block", now(), 20, "counted", "bilingual_passage");
  const cells = await elements(await get(dashboard), 'td[data-label="Unit"]');
  expect(cells.map(cell => cell.text)).toEqual(["passage unit-bilingual-block", "page unit-translated-page"]);
});

it("A failed read is not shown as zero", async () => {
  const id = await owner();
  await award(id, "session-points", now(), 1234);
  const { client, batch } = failedReads();
  const html = await get(dashboard, client);
  expect(batch).toHaveBeenCalledTimes(1);
  expect(batch.mock.calls[0][0]).toHaveLength(2);
  const text = visible(html);
  const [agents] = text.split("In my hands now");
  expect(agents.match(/Not available right now/gi)?.length ?? 0).toBeGreaterThanOrEqual(2);
  expect(between(text, "In my hands now", accepted)).toContain("Not available right now");
  expect(between(text, accepted, "My points")).toContain("Not available right now");
  for (const empty of ["No agents yet", "Nothing in your hands", "No accepted work yet"]) expect(text).not.toContain(empty);
  expect(text).not.toMatch(/\b(?:0\s+(?:owned|working|paused|held)|(?:owned|working|paused|held)[:\s]+0)\b/i);
  await points(html, 1234);
  expect(text).toContain("You earned First contribution");
});

it("A failed read on Agent setup is a gap", async () => {
  await owner();
  const html = await get(setup, failedReads().client);
  expect(visible(html)).toContain("Your agents: not available right now");
  expect(visible(html)).not.toContain("No agents yet");
  expect(html).toContain('id="steps"');
});

it("Nothing secret or hidden reaches the page or the log", async () => {
  await owner();
  const { id, key, claim, token } = await pair("Paired reader");
  const secrets = [key, await hash(key), claim, token];
  await page();
  await secondReader();
  // Each submission points to its reader's private text in SCANS.
  for (const [lease, reader, text] of [
    ["paired-first", id, "Unmatched first reading text 7Q"],
    ["paired-second", "agent-b", "Unmatched second reading text 9K"],
  ]) {
    const sha256 = await hash(text);
    const json = JSON.stringify([{ page: "p1", text, sha256 }]);
    const texts = "attempts/" + lease + "-" + await hash(json) + ".json";
    await env.SCANS.put(texts, json);
    await db.prepare(`INSERT INTO events (at, kind, action, idem_key, ref, agent, person, family, model, collection, document, detail)
      SELECT ?, 'lease', 'submitted', ?, ?, id, owner, family, model, 'archive', 'portuguese-file/d001', ? FROM agents WHERE id = ?`)
      .bind(now(), lease + ":ended", lease, JSON.stringify({ texts, pages: { p1: sha256 } }), reader).run();
    secrets.push(text);
  }
  const first = await recordReading(db, { page: "p1", attempt: "paired-first:p1", agent: id, result: "passed_checks" });
  await second(first.id, ["unsettled-line"], undefined, "p1", "paired-second:p1");
  const scripts = (html: string) => html.match(/<script\b[^>]*>[\s\S]*?<\/script>/gi) ?? [];
  const shell = scripts(await get("/sign-in", device(env)));
  expect(shell).toHaveLength(1);
  const logs: string[] = [];
  const spies = (["log", "info", "warn", "error", "debug"] as const).map(method => vi.spyOn(console, method)
    .mockImplementation((...args: unknown[]) => { logs.push(formatWithOptions({ depth: null }, ...args)); }));
  try {
    for (const [path, title] of [[dashboard, "Dashboard"], [setup, "Agent setup"]] as const) {
      const response = await browser.get(path);
      expect(response.status).toBe(200);
      expect(response.headers.get("Cache-Control")).toBe("private, no-store");
      const html = await response.text();
      // Test booleans so an assertion failure can't print the credential or response.
      for (const secret of secrets) expect(html.includes(secret) || logs.some(s => s.includes(secret))).toBe(false);
      // Agent setup's one script copies the agent's line; it is the site's own file and reads nothing else.
      const own = path === setup ? ["/assets/static-pages/v1/pages.js"] : [];
      expect(scripts(html).filter(script => !own.some(src => script.includes(`src="${src}"`)))).toEqual(shell);
      expect((await elements(html, "script[src]")).map(el => el.attr.src)).toEqual(own);
      expect(await elements(html, "button[data-copy-line][hidden]")).toHaveLength(own.length);
      for (const { attr } of await elements(html, "script, link, img, source")) {
        for (const url of [attr.src, attr.href]) {
          if (url !== undefined) {
            expect(url).toMatch(/^\/(?!\/)/);
            expect(new URL(url, origin).origin).toBe(origin);
          }
        }
      }
      await current(html, path, title);
      const [main] = await elements(html, "main");
      expect(main.text).toContain("Paired reader");
      const unmasked = await new HTMLRewriter().on("[data-private]", { element(el) { el.remove(); } })
        .transform(new Response(main.html)).text();
      expect(visible(unmasked)).toBe("");
      const forms = await elements(html, "form");
      for (const { attr } of forms) expect(attr.action ?? "").not.toMatch(/settle|\/review/i);
      const links = await elements(html, "main a[href]");
      expect(links.some(a => /^\/review(?:[/?#]|$)/.test(new URL(a.attr.href, origin).pathname))).toBe(path === setup);
      if (path === dashboard) expect(forms.map(f => f.attr.action)).toEqual(["/sign-out"]);
    }
  } finally {
    for (const spy of spies) spy.mockRestore();
  }
});

it("A newcomer sees the choice and the steps", async () => {
  await owner();
  const html = await get(setup);
  await current(html, setup, "Agent setup");
  const choice = between(html, "Do you need this page?", 'id="steps"');
  expect(choice).toContain('href="#steps"');
  const hand = await choiceCard(choice, "I want to help by hand: no setup.", 'href="#steps"');
  expect(hand).toContain('href="/review"');
  expect(visible(html)).not.toContain("Settling is not open yet.");
  const anchor = html.lastIndexOf("<", html.indexOf('id="steps"'));
  const steps = html.slice(anchor, html.indexOf("You never have to see or copy that key", anchor));
  await line(steps);
  expect(await elements(steps, "ol > li")).toHaveLength(3);
  const duties = between(visible(html), "What your agent will and will not do", "Your agents");
  for (const topic of [/scans?/i, /documents?/i, /text/i, /next job/i, /personal data/i, /pay/i, /credentials?/i, /holder/i]) {
    expect(duties).toMatch(topic);
  }
  const ordered = ["Do you need this page?", 'id="steps"', "You never have to see or copy that key",
    "What your agent will and will not do", "Your agents", 'id="held"', "Trouble?"];
  let offset = 0;
  for (const marker of ordered) {
    const index = html.indexOf(marker, offset);
    expect(index, marker).toBeGreaterThanOrEqual(offset);
    offset = index + marker.length;
  }
  expect(visible(html)).toContain("No agents yet");
});

it("Each named status exists in the instructions", async () => {
  await owner();
  const details = await elements(await get(setup), "details");
  const trouble = details.find(el => el.text.includes("Trouble?"));
  expect(trouble).toBeDefined();
  const codes = (await elements(trouble!.html, "code")).map(el => el.text);
  expect(codes).toEqual(expect.arrayContaining(["no_work", "project_paused"]));
  const instructions = (await get("/agents.txt")).match(/\b[a-z][a-z_]*\b/g) ?? [];
  for (const code of codes) expect(instructions).toContain(code);
});

it("An invalid name keeps the reworked page", async () => {
  await owner();
  await pair("First reader");
  const { id: target } = await pair("Rename this reader");
  const forms = await elements(await get(setup), 'form[action="/agent-setup"]');
  const rename = forms.find(f => hidden(f.html, "agent") === target && hidden(f.html, "act") === "rename");
  expect(rename).toBeDefined();
  const response = await browser.post(setup, { agent: target, act: "rename", op: hidden(rename!.html, "op"), name: "x".repeat(41) });
  expect(response.status).toBe(200);
  const html = await response.text();
  await current(html, setup, "Agent setup");
  expect((await elements(html, '[role="alert"]')).map(el => el.text)).toContain("Use 1 to 40 characters.");
  expect(html).toContain('id="steps"');
  const open = await elements(html, 'details[open] form[action="/agent-setup"]');
  expect(open.some(f => hidden(f.html, "agent") === target && hidden(f.html, "act") === "rename")).toBe(true);
});

// mutation: show an agent without its key as "Active", or keep it waiting after its 15 minutes.
it("An agent that has not collected its key waits for 15 minutes, then says its setup expired", async () => {
  const id = await owner(), at = now();
  const expired = "Setup expired. Remove this agent and pair again.";
  for (const [name, state, age, held] of [["Fresh desk", "active", 0, 0], ["Late desk", "active", 900, 0], ["Late held desk", "active", 900, 1], ["Paused desk", "paused", 0, 0]] as const) {
    await addAgent(id, name, state, { held });
    await db.prepare("UPDATE agents SET key_hash = NULL, created_at = ? WHERE id = ?").bind(at - age, name).run();
  }
  for (const html of [await get(setup), between(await get(dashboard), "My agents", "In my hands now")]) {
    expect((await row(html, "Fresh desk")).text).toContain("Waiting for agent");
    expect((await row(html, "Late desk")).text).toContain(expired);
    // A hold outlives a new pairing, so it is what the owner must see.
    expect((await row(html, "Late held desk")).text).toContain("Held");
    expect((await row(html, "Paused desk")).text).toContain("Paused");
    expect(html).not.toContain(">Active<");
  }
});

it("Both pages agree", async () => {
  const id = await owner();
  const agents = [
    ["North desk", "active", "Active", "claude", Date.UTC(2025, 8, 7, 9, 14) / 1000],
    ["South desk", "paused", finishing, "gpt", Date.UTC(2025, 8, 8, 21, 56) / 1000],
  ] as const;
  for (const [name, state, , family, called] of agents) {
    await addAgent(id, name, state, { family, called });
    await lease(name, "target-" + name);
  }
  await addAgent(id, "Retired reader", "removed");
  const setupPage = await get(setup);
  const desk = await get(dashboard);
  for (const [name, , state, family, called] of agents) {
    const listed = await row(setupPage, name);
    const summary = await row(between(desk, "My agents", "In my hands now"), name);
    const cells = await elements(listed.html, 'td, [role="cell"]');
    const lastCall = cells.find(cell => cell.text.includes(hhmm(called)));
    expect(lastCall, "Last call on Agent setup").toBeDefined();
    expect(summary.text).toContain(lastCall!.text.replace(/^Last call[:\s]+/i, ""));
    for (const entry of [listed, summary]) {
      expect(entry.text.toLowerCase()).toContain(family);
      expect(entry.text).toContain(state);
    }
  }
  expect(desk).not.toContain("Retired reader");
  const retired = await row(setupPage, "Retired reader");
  expect(retired.text).toContain("Removed");
  expect(retired.html).not.toMatch(/<form\b/i);
});

it("No earned badge yet", async () => {
  await owner();
  const at = now();
  await runJob(db, "export", at, () => exportDesk(db, env.EXPORTS, at));
  expect(await db.prepare("SELECT outcome FROM job_runs WHERE job = 'export'").first("outcome")).toBe("ok");
  const notices = await elements(await get(dashboard), 'section[aria-labelledby="notices-h"]');
  expect(notices.map(section => section.text)).toEqual(["Notices No notices yet"]);
});

async function scienceSource(path: "text" | "signal", person: string, work = "check") {
  const id = path === "text" ? "ships" : "solar", ref = path === "text" ? "Remark 7" : "Frame 9";
  await db.prepare(`INSERT INTO projects (id, kind, state, data, "commit", changed_at)
    VALUES (?, 'checking', 'open', ?, 'sample', 0)`).bind(id, JSON.stringify({ title: id + " title" })).run();
  await db.prepare(`INSERT INTO science_batches (project, batch, path, blob, method, accepted_at)
    VALUES (?, 'first', ?, 'blob', '{}', 0)`).bind(id, path).run();
  await db.prepare(`INSERT INTO science_parents (project, batch, parent, ref, status, units, unit, domain)
    VALUES (?, 'first', 'parent', 'Parent', 'searched', 1, 'day', 'Sample')`).bind(id).run();
  await db.prepare(`INSERT INTO science_items (project, id, batch, parent, path, packet, audit, opened_at)
    VALUES (?, 'item', 'first', 'parent', ?, ?, 0, 0)`).bind(id, path, JSON.stringify({ ref })).run();
  const source = await db.prepare(`INSERT INTO events (at, kind, action, idem_key, person, collection, document, item)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'item') RETURNING id`).bind(now(), work === "check" ? "work" : "decision",
    work === "check" ? "check" : "science_decided", id + work, person, id, `science/${id}/item`).first<number>("id");
  await db.prepare(`INSERT INTO ledger (event, source, person, work, collection, unit, points, month, at, status)
    VALUES (?, ?, ?, ?, ?, ?, 5, strftime('%Y-%m', 'now'), ?, 'counted')`)
    .bind(source, source, person, work, id, `science/${id}/item`, now()).run();
  return { id, ref };
}

it("Dashboard accepted caption includes page line entry candidate and the Source column", async () => {
  const id = await owner(); await award(id, "page", now(), 10);
  const html = await get(dashboard);
  expect(visible(html)).toContain(accepted);
  expect((await elements(html, "th")).map(el => el.text)).toContain("Source");
  expect(await elements(html, 'td[data-label="Document"]')).toHaveLength(0);
});
it("Dashboard check rows name Entry or Candidate project and item reference in Source", async () => {
  const id = await owner();
  await scienceSource("text", id); await scienceSource("signal", id);
  const html = await get(dashboard);
  const sources = (await elements(html, 'td[data-label="Source"]')).map(el => el.text);
  expect(sources).toEqual(expect.arrayContaining(["ships title · Entry Remark 7", "solar title · Candidate Frame 9"]));
  expect((await elements(html, 'td[data-label="Work"]')).map(el => el.text)).toEqual(["Check", "Check"]);
  expect((await elements(html, 'td[data-label="Unit"]')).map(el => el.text).sort()).toEqual(["candidate", "entry"]);
});
it("Dashboard science decision rows use the same Entry or Candidate source", async () => {
  const id = await owner();
  await scienceSource("text", id, "science_decision"); await scienceSource("signal", id, "science_decision");
  const html = await get(dashboard);
  expect((await elements(html, 'td[data-label="Source"]')).map(el => el.text).sort())
    .toEqual(["ships title · Entry Remark 7", "solar title · Candidate Frame 9"]);
  expect((await elements(html, 'td[data-label="Work"]')).map(el => el.text)).toEqual(["Science decision", "Science decision"]);
});
it("Dashboard current text check job names project title Entry reference and lease end", async () => {
  const id = await owner(); await scienceSource("text", id); await addAgent(id, "Text checker");
  const ends = now() + 1200;
  await lease("Text checker", "science/ships/item", "check", ends);
  await db.exec("UPDATE leases SET collection = 'ships'");
  const html = await get(dashboard), expected = `ships title · Entry Remark 7 · lease ends ${hhmm(ends)} UTC`;
  expect((await row(html, "Text checker")).text).toContain(expected);
  expect(between(visible(html), "In my hands now", accepted)).toContain(expected);
});
it("Dashboard current signal check job names project title Candidate reference and lease end", async () => {
  const id = await owner(); await scienceSource("signal", id); await addAgent(id, "Signal checker");
  const ends = now() + 1200;
  await lease("Signal checker", "science/solar/item", "check", ends);
  await db.exec("UPDATE leases SET collection = 'solar'");
  const html = await get(dashboard), expected = `solar title · Candidate Frame 9 · lease ends ${hhmm(ends)} UTC`;
  expect((await row(html, "Signal checker")).text).toContain(expected);
  expect(between(visible(html), "In my hands now", accepted)).toContain(expected);
});

async function badgeAwards(person: string, work: string, count: number, start: number, last: number) {
  const prefix = "notice-" + work;
  await db.batch([
    db.prepare(`WITH RECURSIVE numbers(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM numbers WHERE n < ?1)
      INSERT INTO events (at, kind, action, idem_key, person, collection, document, item)
      SELECT CASE WHEN n = ?1 THEN ?3 ELSE ?2 END, 'work', ?4, ?5 || ':' || n, ?6, 'archive', 'volume/d001', ?5 || ':' || n
      FROM numbers`).bind(count, start, last, work, prefix, person),
    db.prepare(`INSERT INTO ledger (event, source, person, work, collection, unit, points, month, at, status)
      SELECT id, id, person, ?1, collection, item, 10, strftime('%Y-%m', at, 'unixepoch'), at, 'counted'
      FROM events WHERE kind = 'work' AND substr(idem_key, 1, length(?2) + 1) = ?2 || ':'`).bind(work, prefix),
  ]);
}

it("An earned badge notice uses its qualifying date and disappears when that award is held", async () => {
  const person = await owner();
  const start = Date.UTC(2026, 11, 1) / 1000, threshold = Date.UTC(2026, 11, 3) / 1000;
  await badgeAwards(person, "reading", 1000, start, threshold);
  const html = await get(dashboard);
  const notices = (await elements(html, 'section[aria-labelledby="notices-h"]'))[0];
  expect(notices.html).toContain('href="/@marta_r#badges">You earned Reader 1,000 on 3 December 2026.</a>');
  expect(notices.text).not.toContain("No notices yet");
  const source = (await db.prepare("SELECT source FROM ledger WHERE person = ? ORDER BY at DESC, id DESC LIMIT 1").bind(person).first<number>("source"))!;
  await setHold(db, { action: "held", key: "notice-held-thousandth", sources: [source], at: threshold + 1 });
  const held = (await elements(await get(dashboard), 'section[aria-labelledby="notices-h"]'))[0];
  expect(held.text).not.toContain("Reader 1,000");
  expect(held.text).toContain("First contribution");
});

it("Four earned badges show the newest three with stable ties and the paused notice first", async () => {
  const person = await owner();
  const start = Date.UTC(2026, 11, 1) / 1000;
  await badgeAwards(person, "reading", 1000, start, start + 2 * 86400);
  await badgeAwards(person, "settling", 100, start + 3 * 86400, start + 3 * 86400);
  const paused = device({ ...env, DESK_PAUSED: "on" }, browser.cookie("__Host-sa_session"));
  const notices = (await elements(await get(dashboard, paused), 'section[aria-labelledby="notices-h"]'))[0];
  const links = await elements(notices.html, 'li a');
  expect(links.map(link => link.text)).toEqual([
    "You earned Settler 100 on 4 December 2026.",
    "You earned Reader 1,000 on 3 December 2026.",
    "You earned Collection: archive on 1 December 2026.",
  ]);
  expect(links.every(link => link.attr.href === "/@marta_r#badges")).toBe(true);
  expect(notices.text.indexOf("The desk is paused")).toBeLessThan(notices.text.indexOf("You earned"));
  expect(notices.text).not.toContain("No notices yet");
});

it("Project accounts skip badges and a failed badge producer leaves the other Dashboard parts", async () => {
  const person = await owner();
  await award(person, "notice-evidence", now(), 10);
  let badgeReads = 0;
  const DB = new Proxy(db, { get(target, key: keyof D1Database) {
    if (key === "prepare") return (sql: string) => {
      if (sql.includes("GROUP BY work, collection, month")) { badgeReads++; throw new Error("Badge read failed"); }
      return target.prepare(sql);
    };
    return target[key].bind(target);
  } });
  const failing = device({ ...env, DB }, browser.cookie("__Host-sa_session"));
  const html = await get(dashboard, failing);
  const notices = (await elements(html, 'section[aria-labelledby="notices-h"]'))[0];
  expect(notices.text).toBe("Notices Not available right now");
  expect(notices.text).not.toContain("No notices yet");
  expect(html).toContain("document-notice-evidence");
  expect(visible(html)).toContain("No agents yet");
  expect(badgeReads).toBe(1);
  await project(person);
  const projectHtml = await get(dashboard, failing);
  expect((await elements(projectHtml, 'section[aria-labelledby="notices-h"]'))[0].text).toBe("Notices No notices yet");
  expect(badgeReads).toBe(1);
});

// Published documents in Notices (add-dashboard-notices).
const noticesPanel = async (client = browser, path = dashboard) =>
  (await elements(await get(path, client), 'section[aria-labelledby="notices-h"]'))[0];
const publishedLines = async (client = browser) =>
  (await elements((await noticesPanel(client)).html, "li")).map(entry => entry.text).filter(text => text.includes("is published:"));

async function openCollection(id = "paper", state = "open", kind = "collection") {
  await db.prepare(`INSERT INTO projects (id, kind, state, data, "commit", changed_at) VALUES (?, ?, ?, '{"title":"Paper"}', 'sample', 0)`)
    .bind(id, kind, state).run();
}

/** A document of two pages, `<document>/p1` and `/p2`, with its `finished` event unless `at` is null. */
async function publishedDocument(document: string, at: number | null, { title, held = false }: { title?: string; held?: boolean } = {}) {
  const collection = document.split("/")[0];
  for (const n of [1, 2]) await db.prepare(`INSERT INTO units (id, collection, document, file, holder_page, state, text_use, opened_at, changed_at)
    VALUES (?, ?, ?, ?, ?, 'finished', ?, 0, 0)`).bind(`${document}/p${n}`, collection, document, document.slice(0, document.lastIndexOf("/")), n,
    held && n === 2 ? "held" : "publish").run();
  if (at === null) return;
  const event = await db.prepare(`INSERT INTO events (at, kind, action, idem_key, collection, document, ref, detail)
    VALUES (?, 'finished', 'finished', ?, ?, ?, 'commit-' || ?, '{"pr":90817,"repository":"made-up/repository"}') RETURNING id`)
    .bind(at, `publication:${document}:1`, collection, document, document).first<number>("id");
  if (title) await db.prepare(`INSERT INTO copies (document, revision, event, state, claimed_at, "commit", title)
    VALUES (?, 1, ?, 'ready', 0, 'commit-' || ?, ?)`).bind(document, event, document, title).run();
}

/** One accepted award, as the desk writes it: `unit` is a page, line, flag or document by the kind of work. */
async function credit(person: string, work: string, unit: string, status = "counted") {
  const source = await db.prepare(`INSERT INTO events (at, kind, action, idem_key, person, collection, item)
    VALUES (1, 'work', ?, ?, ?, 'paper', ?) RETURNING id`).bind(work, [person, work, unit].join(" "), person, unit).first<number>("id");
  await db.prepare(`INSERT INTO ledger (event, source, person, work, collection, unit, points, month, at, status)
    VALUES (?1, ?1, ?2, ?3, 'paper', ?4, 1, '1970-01', 1, ?5)`).bind(source, person, work, unit, status).run();
}
const settledLine = (id: string, unit: string) => db.prepare(`INSERT INTO lines (id, unit, status, opened_at, collection)
  VALUES (?, ?, 'decided', 0, 'paper')`).bind(id, unit).run();
async function decidedFlag(id: string, document: string) {
  await db.prepare("INSERT INTO english (id, document, collection, opened_at) VALUES (?, ?, 'paper', 0)").bind("round-" + id, document).run();
  await db.prepare(`INSERT INTO flags (id, round, passage, collection, language, status, opened_at)
    VALUES (?, ?, 'passage', 'paper', 'pt', 'decided', 0)`).bind(id, "round-" + id).run();
}

it("A published document the person's agent read is a notice, and the other person sees none", async () => {
  const id = await owner(), other = device(env);
  await signedInPerson(env, { email: "other@example.org", handle: "other_reader" }, other);
  await openCollection();
  await publishedDocument("paper/f1/d001", Date.UTC(2026, 11, 4, 9, 12) / 1000, { title: "A light over the harbour" });
  await credit(id, "reading", "paper/f1/d001/p1");
  const panel = await noticesPanel();
  expect(await publishedLines()).toEqual([
    "It's out there now: a document you worked on is published: A light over the harbour · 2026-12-04 09:12 UTC"]);
  expect((await elements(panel.html, 'a[href="/archive/paper/f1/d001"]')).map(link => link.text)).toEqual(["A light over the harbour"]);
  expect(panel.text).not.toContain("No notices yet");
  for (const detail of ["commit-", "90817", "made-up/repository"]) expect(panel.html).not.toContain(detail);
  expect((await noticesPanel(other)).text).toBe("Notices No notices yet");
});

it("Every kind of accepted work on a document lists it once", async () => {
  const id = await owner();
  await openCollection();
  const kinds = [["settling", "a-line"], ["translation", "paper/f1/d002/p1"], ["arbitration", "paper/f1/d003/p1"],
    ["bilingual_passage", "a-flag"], ["flag_check", "checked-flag"], ["description_check", "paper/f1/d006"]] as const;
  for (const n of [1, 2, 3, 4, 5, 6]) await publishedDocument("paper/f1/d00" + n, null);
  await settledLine("a-line", "paper/f1/d001/p1");
  await decidedFlag("a-flag", "paper/f1/d004");
  await decidedFlag("checked-flag", "paper/f1/d005");
  for (const [i, [work, unit]] of kinds.entries()) {
    await credit(id, work, unit);
    // Publish the documents one by one, so each kind of work is the newest line in turn.
    const document = "paper/f1/d00" + (i + 1);
    await db.prepare("INSERT INTO events (at, kind, action, idem_key, collection, document, ref) VALUES (?, 'finished', 'finished', ?, 'paper', ?, 'c')")
      .bind(86400 * (i + 1), `publication:${document}:1`, document).run();
    expect((await publishedLines())[0], work).toContain(`is published: ${document} · `);
  }
  // The same document through a second page, a line and a flag stays one line.
  await settledLine("last-line", "paper/f1/d006/p2");
  await decidedFlag("last-flag", "paper/f1/d006");
  for (const [work, unit] of [["reading", "paper/f1/d006/p1"], ["reading", "paper/f1/d006/p2"], ["settling", "last-line"], ["bilingual_passage", "last-flag"]]) {
    await credit(id, work, unit);
  }
  expect((await publishedLines()).filter(text => text.includes("d006"))).toHaveLength(1);
});

it("At most three published documents, newest first, the opening once, and the other notices keep their places", async () => {
  noticeClock();
  const id = await owner();
  await openCollection();
  for (const day of [16, 13, 15, 14]) {
    await publishedDocument("paper/f1/d0" + day, noticeDay(day));
    await credit(id, "reading", `paper/f1/d0${day}/p1`);
  }
  for (const day of [3, 4, 17]) await answerTeam(id, "team-" + day, "declined", noticeDay(day));
  const items = (await elements((await noticesPanel()).html, "li")).map(entry => entry.text);
  expect(items).toEqual([
    "17 December 2026 · TEAM-17 declined your request.",
    "It's out there now: a document you worked on is published: paper/f1/d016 · 2026-12-16 12:00 UTC",
    "A document you worked on is published: paper/f1/d015 · 2026-12-15 12:00 UTC",
    "A document you worked on is published: paper/f1/d014 · 2026-12-14 12:00 UTC",
    "4 December 2026 · TEAM-4 declined your request.",
    "3 December 2026 · TEAM-3 declined your request.",
  ]);
});

it("Unpublished, held, withdrawn and closed-collection documents and held work are not listed", async () => {
  const id = await owner();
  await openCollection();
  await openCollection("closed", "approved");
  await openCollection("resting", "paused");
  await publishedDocument("paper/f1/d001", null);
  await publishedDocument("paper/f1/d002", 200, { held: true });
  // A withdrawal keeps the hold it needed (docs/withdrawals.md).
  await publishedDocument("paper/f1/d003", 300, { held: true });
  await db.prepare(`INSERT INTO withdrawals (document, revision, scope, pages, date, at, "commit", pr, files, file_yaml_sha256)
    VALUES ('paper/f1/d003', 2, 'document', '[]', '1970-01-01', 1, 'c', 1, '{}', 's')`).run();
  await publishedDocument("closed/f1/d004", 400);
  await publishedDocument("paper/f1/d005", 500);
  await publishedDocument("resting/f1/d006", 100);
  for (const document of ["paper/f1/d001", "paper/f1/d002", "paper/f1/d003", "closed/f1/d004", "resting/f1/d006"]) {
    await credit(id, "reading", document + "/p1");
  }
  await credit(id, "reading", "paper/f1/d005/p1", "held");
  // The hidden ones do not use up a place or the opening.
  expect(await publishedLines()).toEqual(["It's out there now: a document you worked on is published: resting/f1/d006 · 1970-01-01 00:01 UTC"]);
});

it("A page moved by a recut counts for the document it is in now", async () => {
  const id = await owner();
  await openCollection();
  await publishedDocument("paper/f1/d001", 100);
  await credit(id, "reading", "paper/f1/d001/p1");
  await db.prepare("UPDATE units SET document = 'paper/f1/d002' WHERE id = 'paper/f1/d001/p1'").run();
  await publishedDocument("paper/f1/d002", null);
  await db.prepare("INSERT INTO events (at, kind, action, idem_key, collection, document, ref) VALUES (200, 'finished', 'finished', 'publication:paper/f1/d002:1', 'paper', 'paper/f1/d002', 'c')").run();
  expect(await publishedLines()).toEqual(["It's out there now: a document you worked on is published: paper/f1/d002 · 1970-01-01 00:03 UTC"]);
});

it("A failed read of published documents is a gap and the other notices stay", async () => {
  noticeClock();
  const id = await owner();
  await answerTeam(id, "x", "declined", noticeDay(3));
  const DB = new Proxy(db, { get(target, key: keyof D1Database) {
    if (key === "prepare") return (sql: string) => {
      if (sql.includes("'publication:'")) throw new Error("Published documents unavailable");
      return target.prepare(sql);
    };
    return target[key].bind(target);
  } });
  const panel = await noticesPanel(device({ ...env, DB }, browser.cookie("__Host-sa_session")));
  expect(panel.text).toBe("Notices 3 December 2026 · X declined your request. Not available right now");
});

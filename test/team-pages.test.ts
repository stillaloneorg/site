import { afterEach, beforeEach, expect, it, vi } from "vitest";
import teamsCss from "../public/assets/teams/v1/teams.css?raw";
import { app } from "../src/index";
import { safeNext } from "../src/accounts/session";
import { buildBoards, clearKept, placing, readBoards } from "../src/rankings/board";
import { createTeam, expectOf, joinTeam, leaveTeam, removeMember, type Done } from "../src/teams/membership";
import {
  ageLinks, confirmEmail, device, fakeGitHub, githubCallbackUrl, hidden, origin, redirect,
  signedInPerson, testEnv, type Device,
} from "./helpers/sign-in";

const at = Date.UTC(2026, 11, 12, 12) / 1000;
const next = Date.UTC(2027, 0, 1) / 1000;
let env: ReturnType<typeof testEnv>;
beforeEach(() => {
  clearKept();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(at * 1000));
  env = testEnv();
});
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); clearKept(); });

function text(html: string) {
  return html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "").replace(/<[^>]+>/g, " ")
    .replace(/&#39;|&#x27;|&apos;/gi, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ")
    .replace(/ ([.,;:!?])/g, "$1").trim();
}
async function get(path: string, browser = device(env)) {
  const response = await browser.get(path);
  expect(response.status, path).toBe(200);
  return response.text();
}
async function person(handle: string) {
  const browser = device(env);
  const account = await signedInPerson(env, { handle, email: `${handle}@example.org` }, browser);
  return { ...account, browser };
}
async function team(name = "Southern Cross", open = true, handle = "founder") {
  const owner = await person(handle);
  const result = await createTeam(env.DB, { actor: owner.person, at, intent: `create-${handle}`, name, description: "Reads the files.", open });
  expect(result.ok).toBe(true);
  const id = (result as Done).team;
  const invite = await env.DB.prepare("SELECT invite FROM teams WHERE id = ?").bind(id).first<string>("invite");
  return { ...owner, id, invite: invite! };
}
async function member(account: Awaited<ReturnType<typeof person>>, id: string) {
  expect((await joinTeam(env.DB, { actor: account.person, at, intent: `join-${id}`, team: id,
    expect: await expectOf(env.DB, account.person, at) })).ok).toBe(true);
}
function fields(html: string, action: string, extra: Record<string, string> = {}) {
  const form = [...html.matchAll(/<form\b[^>]*action="([^"]+)"[^>]*>([\s\S]*?)<\/form>/g)]
    .find(match => match[1] === action);
  if (!form) throw new Error("Missing form " + action);
  const values: Record<string, string> = {};
  for (const name of ["intent", "expect", "back", "team", "member", "asker", "name", "description", "open"])
    if (form[2].includes(`type="hidden" name="${name}"`)) {
      values[name] = hidden(form[2], name);
      // A browser decodes the quotes around team ids in the JSON expectation.
      if (name === "expect") values[name] = values[name].replaceAll("&quot;", '"');
    }
  return { ...values, ...extra };
}
async function submit(browser: Device, page: string, action: string, extra: Record<string, string> = {}) {
  const response = await browser.post(action, fields(await get(page, browser), action, extra));
  expect(response.status).toBe(303);
  return get(redirect(response), browser);
}
async function events() { return (await env.DB.prepare("SELECT * FROM events ORDER BY id").all()).results; }
function failing(pattern: RegExp) {
  return new Proxy(env.DB, { get(db, key: keyof D1Database) {
    if (key === "prepare") return (sql: string) => {
      if (pattern.test(sql)) throw new Error("Invented read failure");
      return db.prepare(sql);
    };
    return typeof db[key] === "function" ? db[key].bind(db) : db[key];
  } });
}
async function failedPage(path: string, pattern: RegExp) {
  clearKept();
  const response = await app.request(origin + path, undefined, { ...env, DB: failing(pattern) });
  return { response, html: await response.text() };
}

it("Empty launch, zero awards, no place and failed reads render distinctly", async () => {
  const newcomer = await person("newcomer");
  const empty = await get("/account/team", newcomer.browser);
  expect(text(empty)).toContain("You have no team.");
  expect(empty).toContain('action="/account/team/create"');
  expect(empty).toContain('placeholder="Search teams"');
  expect(empty).not.toContain('<li class="team-row"');
  expect(empty).not.toContain('class="tmeta"');
  expect(empty).not.toContain("Your requests");
  expect(text(await get("/join"))).toContain("Open your invite link again.");
  const X = await team();
  const html = await get(`/team/${X.id}`);
  expect(text(html)).toContain("@founder");
  expect(text(html).match(/No place yet/g)).toHaveLength(2);
  expect(text(html)).toContain("No points yet");
  expect(html.match(/<b>0<\/b>/g)).toHaveLength(2);
  const boardFailure = await failedPage(`/team/${X.id}`, /FROM award_totals a/);
  expect(text(boardFailure.html)).toContain("Not available right now");
  expect(boardFailure.html).not.toMatch(/>0</);
  const rosterFailure = await failedPage(`/team/${X.id}`, /ORDER BY since, id LIMIT 201/);
  expect(text(rosterFailure.html)).toContain("Not available right now");
  expect(text(rosterFailure.html)).not.toContain("No current members");
  expect((await device(env).get("/team/missing")).status).toBe(404);
  expect((await failedPage(`/team/${X.id}`, /SELECT \* FROM teams WHERE id/)).response.status).toBe(500);
  await env.DB.prepare("INSERT INTO teams (id, name) VALUES ('empty-team', 'Empty Team')").run();
  expect(text(await get("/team/empty-team"))).toContain("No current members");
  await env.DB.batch(Array.from({ length: 201 }, (_, i) => {
    const id = `capped-${String(i).padStart(3, "0")}`;
    return env.DB.prepare("INSERT INTO people (id, handle, joined_at, team, team_since) VALUES (?, ?, 0, ?, 0)")
      .bind(id, id, X.id);
  }));
  const capped = await get(`/team/${X.id}`);
  expect(text(capped)).toContain("and more members");
  expect(capped).toContain("@capped-199"); expect(capped).not.toContain("@capped-200");
  await env.DB.batch(Array.from({ length: 22 }, (_, i) => env.DB.prepare(
    "INSERT INTO teams (id, name, name_key, open) VALUES (?, ?, ?, 1)",
  ).bind(`group-${i}`, `Group ${i}`, `group ${i}`)));
  await env.DB.prepare("INSERT INTO teams (id, name, name_key, open) VALUES ('percent-team', 'Percent % Team', 'percent % team', 1)").run();
  const search = await get("/account/team?q=group", newcomer.browser);
  expect((search.match(/class="team-row"/g) ?? []).length).toBe(20);
  const literal = await get("/account/team?q=%25", newcomer.browser);
  expect((literal.match(/class="team-row"/g) ?? []).length).toBe(1);
  expect(text(await get("/account/team?q=missing", newcomer.browser))).toContain("No team by that name. You can create one.");
});

it("Departures this month use the same no-team note without reading events", async () => {
  const X = await team();
  const left = await person("left_reader");
  const removed = await person("removed_reader");
  await member(left, X.id);
  await member(removed, X.id);
  expect((await leaveTeam(env.DB, { actor: left.person, at, intent: "leave" })).ok).toBe(true);
  expect((await removeMember(env.DB, { actor: X.person, member: removed.person, at, intent: "remove" })).ok).toBe(true);
  const eventRead = vi.fn();
  const DB = new Proxy(env.DB, { get(db, key: keyof D1Database) {
    if (key === "prepare") return (sql: string) => {
      if (/\bFROM events\b/i.test(sql)) {
        eventRead();
        throw new Error("Event read unavailable");
      }
      return db.prepare(sql);
    };
    return typeof db[key] === "function" ? db[key].bind(db) : db[key];
  } });
  for (const account of [left, removed]) {
    const client = device({ ...env, DB }, account.browser.cookie("__Host-sa_session"));
    const html = await get("/account/team", client);
    expect(text(html)).toContain("You are no longer in Southern Cross (since 12 December).");
    expect(text(html)).not.toContain("You left Southern Cross.");
  }
  expect(eventRead).not.toHaveBeenCalled();
});

it("Both periods match row 19 after a move, deletion, late settlement or project award", async () => {
  const A = await team("Alpha");
  const B = await team("Beta", true, "second_founder");
  const deleted = await person("past_reader");
  const project = await person("project_reader");
  await member(deleted, A.id); await member(project, A.id);
  await env.DB.prepare("UPDATE people SET team = ?, deleted_at = ?, handle = NULL WHERE id = ?")
    .bind(B.id, at, deleted.person).run();
  await env.DB.prepare("UPDATE people SET project = 1 WHERE id = ?").bind(project.person).run();
  // Beta's prior-month credit makes Alpha's place and ranked-team count differ between periods.
  // Accepted ledger fixtures also include a late settlement and an excluded project award.
  for (const [who, team, month, points, work] of [[deleted.person, A.id, "2026-11", 30, "reading"],
    [deleted.person, A.id, "2026-12", 5, "settling"], [project.person, A.id, "2026-12", 90, "reading"],
    [B.person, B.id, "2026-11", 50, "reading"], [B.person, B.id, "2026-12", 3, "reading"]] as const) {
    const event = await env.DB.prepare(`INSERT INTO events (at, kind, action, idem_key, person)
      VALUES (?, 'account', 'fixture', ?, ?) RETURNING id`).bind(at, `${who}:${month}`, who).first<number>("id");
    await env.DB.prepare(`INSERT INTO ledger (event, source, person, team, work, unit, collection, points, status, month, at)
      VALUES (?, ?, ?, ?, ?, ?, 'archive', ?, 'counted', ?, ?)`).bind(event, event, who, team, work, who, points, month, at).run();
  }
  const kept = (await readBoards(env.DB, at))!;
  const html = await get(`/team/${A.id}`);
  for (const period of ["month", "all"] as const) {
    const rank = buildBoards(kept, { view: "teams", period, collection: null })[0].ranking;
    const p = await placing(env.DB, { team: A.id, period, collection: null, at, kept });
    expect(html).toContain(`${p.boards.overall!.place} of ${rank.length}`);
    expect(html).toContain(`<b>${p.boards.overall!.points}</b>`);
  }
  expect(html).not.toContain("@past_reader");
  const otherPage = await get(`/team/${B.id}`);
  expect(otherPage).not.toContain("@past_reader");
  expect(otherPage.match(/class="mr"/g)).toHaveLength(1);
  // A member's points are the month's: Beta's 3 December points count, its November award stays out.
  expect(otherPage.match(/<div class="mr"[^>]*>[\s\S]*?<\/div>/)![0]).toContain('<span class="mono">3</span>');
  expect(text(await get("/account/team", A.browser))).toContain("The team's points include work by former members.");
  expect(text(html)).toContain("@project_reader");
  const boards = await get("/progress?view=teams");
  expect(boards).toContain(`<a href="/team/${A.id}">Alpha</a>`);
  const projectRow = [...html.matchAll(/<div class="mr"[^>]*>[\s\S]*?<\/div>/g)].find(match => match[0].includes("@project_reader"))?.[0] ?? "";
  expect(projectRow).toContain("project account, not ranked");
  expect(projectRow).not.toContain('class="pv"');
});

it("Signed-out, reset and closed invites give the right landing without a write", async () => {
  const X = await team();
  const before = await events();
  const signedOut = device(env);
  const response = await signedOut.get(`/join/${X.invite}`);
  redirect(response, "/join");
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(response.headers.get("Referrer-Policy")).toBe("no-referrer");
  expect(response.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
  expect(response.headers.get("Set-Cookie")).toMatch(/__Host-sa_invite=.*Max-Age=2700/);
  expect(response.headers.get("Set-Cookie")).toMatch(/HttpOnly/);
  const landing = await get("/join", signedOut);
  expect(text(landing)).toContain("Sign in to join Southern Cross");
  expect(landing).toContain('/sign-in?next=/join');
  expect(landing).not.toContain(X.invite);
  // Both sign-ins for an existing account preserve /join, never the capability.
  for (const github of [false, true]) {
    const account = await person(github ? "github_reader" : "email_reader");
    const browser = device(env);
    await browser.get(`/join/${X.invite}`);
    const signIn = await get("/sign-in?next=/join", browser);
    expect(hidden(signIn, "next")).toBe("/join");
    expect(signIn).not.toContain(X.invite);
    if (github) {
      fakeGitHub({ id: 123, emails: [{ email: "github_reader@example.org", primary: true, verified: true, visibility: null }] });
      const auth = new URL(redirect(await browser.get("/auth/github?next=/join")));
      expect(auth.href).not.toContain(X.invite);
      const state = auth.searchParams.get("state")!;
      const stored = browser.cookie("__Host-sa_oauth");
      expect(decodeURIComponent(stored)).toContain("/join");
      expect(stored).not.toContain(X.invite);
      redirect(await browser.get(githubCallbackUrl({ state, code: "code" })), "/join");
      vi.restoreAllMocks();
    } else {
      await ageLinks(env.DB, "email_reader@example.org");
      const result = await confirmEmail(env, browser, "email_reader@example.org", signIn);
      expect(env.EMAIL.lastLink()).not.toContain(X.invite);
      const stored = await env.DB.prepare("SELECT next FROM sign_in_links WHERE email = ? ORDER BY created_at DESC LIMIT 1")
        .bind("email_reader@example.org").first<string>("next");
      expect(stored).toBe("/join");
      redirect(result, "/join");
    }
    expect(text(await get("/join", browser))).toContain("Join Southern Cross");
    const inviteEvents = (await events()).filter(e => String(e.action).startsWith("team_"));
    expect(inviteEvents).toEqual(before.filter(e => String(e.action).startsWith("team_")));
    expect(account.person).toBeTruthy();
  }
  const reader = await person("invited_reader");
  await reader.browser.get(`/join/${X.invite}`);
  const old = fields(await get("/join", reader.browser), "/join");
  await submit(X.browser, "/account/team", "/account/team/invite");
  const refusedJoin = await reader.browser.post("/join", old);
  // A refused invite join keeps the invite cookie and says the reason once.
  expect(refusedJoin.headers.getSetCookie().some(line => line.startsWith("__Host-sa_invite="))).toBe(false);
  const refusedText = text(await get(redirect(refusedJoin), reader.browser));
  expect(refusedText.split("This invite link no longer works. Ask the team's founder for a new one.")).toHaveLength(2);
  expect(refusedText).not.toContain("Open your invite link again.");
  await reader.browser.get(`/join/${X.invite}`);
  expect(text(await get("/join", reader.browser))).toContain("This invite link no longer works.");
  const fresh = await env.DB.prepare("SELECT invite FROM teams WHERE id = ?").bind(X.id).first<string>("invite");
  await reader.browser.get(`/join/${fresh}`);
  await submit(X.browser, "/account/team", "/account/team/close");
  expect(text(await get("/join", reader.browser))).toContain("This invite link no longer works.");
  expect((await signedOut.get("/join/not-a-token")).status).toBe(404);
  // Remaining landing states, each observed without a team write.
  const Y = await team("Night Shift", true, "night_founder");
  const Z = await team("Plate Readers", true, "plate_founder");
  const visitor = await person("visitor");
  await visitor.browser.get(`/join/${Y.invite}`);
  expect(text(await get("/join", visitor.browser))).toContain("Join Night Shift");
  await env.DB.prepare("UPDATE people SET left_team = ?, left_at = ? WHERE id = ?").bind(Z.id, at, visitor.person).run();
  expect(text(await get("/join", visitor.browser))).toContain("Join Night Shift on 1 January 2027");
  await env.DB.prepare("UPDATE people SET team = ?, left_at = NULL WHERE id = ?").bind(Z.id, visitor.person).run();
  expect(text(await get("/join", visitor.browser))).toContain("Switch to Night Shift on 1 January 2027");
  await env.DB.prepare("UPDATE people SET team_next = ?, team_next_from = ? WHERE id = ?").bind(Y.id, next, visitor.person).run();
  expect(text(await get("/join", visitor.browser))).toContain("Moving to Night Shift on 1 January 2027 (00:00 UTC)");
  await visitor.browser.get(`/join/${Z.invite}`);
  expect(text(await get("/join", visitor.browser))).toContain("You are in Plate Readers.");
  await env.DB.prepare("UPDATE people SET team = NULL WHERE id = ?").bind(visitor.person).run();
  expect(text(await get("/join", visitor.browser))).toContain("Join Plate Readers instead on 1 January 2027");
  await Z.browser.get(`/join/${Y.invite}`);
  expect(text(await get("/join", Z.browser))).toContain("Close your team first");
  await env.DB.prepare("UPDATE people SET team = ?, team_next = NULL, team_next_from = NULL WHERE id = ?").bind(Z.id, visitor.person).run();
  expect(text(await get("/join", Z.browser))).toContain("Pass the founder role or remove the other members first.");
  const direct = await person("direct_reader");
  const unchanged = await events();
  await direct.browser.get(`/join/${Y.invite}`);
  const directForm = fields(await get("/join", direct.browser), "/join");
  expect(await events()).toEqual(unchanged);
  expect(JSON.stringify(directForm)).not.toContain(Y.invite);
  const joined = await direct.browser.post("/join", directForm);
  expect(joined.headers.getSetCookie().some(line => line.startsWith("__Host-sa_invite=") && line.includes("Max-Age=0"))).toBe(true);
  // A successful invite join lands on the Team tab, never on the emptied invite landing.
  expect(redirect(joined)).toMatch(/^\/account\/team\?done=joined&/);
  const joinedText = text(await get(redirect(joined), direct.browser));
  expect(joinedText).toContain("You joined Night Shift.");
  expect(joinedText).not.toContain("Open your invite link again.");
  expect(await env.DB.prepare("SELECT team FROM people WHERE id = ?").bind(direct.person).first<string>("team")).toBe(Y.id);
  expect((await events()).length).toBe(unchanged.length + 1);
  expect(text(await get("/join", direct.browser))).toContain("Open your invite link again.");
  await direct.browser.get("/join/AAAAAAAAAAAAAAAAAAAAAA");
  expect(text(await get("/join", direct.browser))).toContain("This invite link no longer works.");
  expect(text(await get(`/team/${X.id}`))).toContain("This team is closed. Its page and past points stay.");
  const production = Object.assign({}, env, { ENVIRONMENT: "production" as const });
  for (const path of [`/join/${Y.invite}`, "/join"]) {
    const response = await app.request(origin + path, undefined, production);
    expect(response.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
  }
  const signedInLink = await Y.browser.get(`/join/${Y.invite}`);
  expect(signedInLink.headers.get("Cache-Control")).toBe("no-store");
  expect(signedInLink.headers.get("Referrer-Policy")).toBe("no-referrer");
});

it("No email, booking, join date or language on the public page", async () => {
  const X = await team();
  const reader = await person("public_reader"); await member(reader, X.id);
  const Y = await team("Other Team", true, "other_founder");
  await env.DB.prepare("UPDATE people SET team_next = ?, team_next_from = ?, team_since = ? WHERE id = ?")
    .bind(Y.id, next, Date.UTC(2026, 8, 19) / 1000, reader.person).run();
  await env.DB.prepare("UPDATE teams SET name = ?, description = ? WHERE id = ?")
    .bind('<script>name</script>', '<script>description</script>', X.id).run();
  await env.DB.prepare(`INSERT INTO events (at, kind, action, idem_key, person, detail)
    VALUES (?, 'account', 'fixture', 'declared-language', ?, '{"language":"Portuguese"}')`).bind(at, reader.person).run();
  const publicResponse = await device(env).get(`/team/${X.id}`);
  expect(publicResponse.headers.get("Cache-Control")).toBe("private, no-cache");
  const html = await publicResponse.text();
  for (const secret of ["public_reader@example.org", "2026-09-19", "Other Team", "team_next", "Portuguese"])
    expect(html).not.toContain(secret);
  expect(html).toContain("&lt;script&gt;name&lt;/script&gt;");
  expect(html).toContain("&lt;script&gt;description&lt;/script&gt;");
  const scripts = (value: string) => value.match(/<script\b[\s\S]*?<\/script>/g) ?? [];
  const shell = scripts(await get("/status"));
  for (const path of [`/team/${X.id}`, "/account/team", "/join"]) {
    if (path === "/join") await reader.browser.get(`/join/${X.invite}`);
    const response = await reader.browser.get(path);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(response.headers.get("Referrer-Policy")).not.toBe("no-referrer");
    if (path === "/join") {
      expect(response.headers.get("Referrer-Policy")).toBe("same-origin");
      expect(response.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
    }
    expect(scripts(await response.text()).filter(script => !script.includes("application/ld+json"))).toEqual(shell);
  }
});

it("Asker and founder see each request state", async () => {
  const X = await team("Night Shift", false);
  const asker = await person("asker");
  expect(text(await get(`/team/${X.id}`))).toContain("Sign in to ask to join");
  let html = await submit(asker.browser, `/team/${X.id}`, "/account/team/ask");
  expect(text(html)).toContain("You asked to join Night Shift. Its founder accepts or declines; the answer appears on your Dashboard. If they accept, you join at once.");
  expect(text(html)).toContain("Asked on 12 December · Cancel request");
  expect(text(await get("/account/team", asker.browser))).toContain("Your requests");
  html = await get("/account/team", X.browser);
  expect(text(html)).toContain("1 waiting"); expect(html).toContain('aria-label="Accept @asker"');
  expect(html).toContain('aria-label="Decline @asker"');
  await submit(asker.browser, `/team/${X.id}`, "/account/team/unask");
  expect(text(await get("/account/team", X.browser))).toContain("No one is waiting.");
  expect(text(await get("/account/team", X.browser))).toContain("none waiting");
  await submit(asker.browser, `/team/${X.id}`, "/account/team/ask");
  await submit(X.browser, "/account/team", "/account/team/accept");
  expect(text(await get(`/team/${X.id}`, asker.browser))).toContain("Your team");
  expect(text(await get("/account/team", asker.browser))).not.toContain("Your requests");
  for (const action of ["accept", "decline"]) expect(await get("/account/team", asker.browser)).not.toContain(`action="/account/team/${action}"`);
  expect(await get(`/team/${X.id}`)).not.toContain("Asked to join");
  const other = await person("other_asker");
  for (let i = 0; i < 3; i++) {
    const t = i === 0 ? X : await team(`Invite Group ${i}`, false, `founder_${i}`);
    await submit(other.browser, `/team/${t.id}`, "/account/team/ask");
    const requests = await get("/account/team", other.browser);
    expect((requests.match(/class="request-row"/g) ?? []).length).toBe(i + 1);
  }
  const fourth = await team("Fourth Group", false, "fourth_founder");
  expect(text(await get(`/team/${fourth.id}`, other.browser))).toContain("You have asked three teams. Cancel a request to ask another.");
  await submit(X.browser, "/account/team", "/account/team/decline");
  expect(text(await get(`/team/${X.id}`, other.browser))).toContain("Declined · you can ask again from 1 January 2027");
  // Fifty-one live requests give a bounded oldest-first waiting list.
  for (let i = 0; i < 51; i++) {
    const id = `waiting-${String(i).padStart(2, "0")}`;
    await env.DB.prepare("INSERT INTO people (id, handle, joined_at) VALUES (?, ?, 0)").bind(id, id).run();
    await env.DB.prepare("INSERT INTO team_requests (person, team, asked_at) VALUES (?, ?, ?)").bind(id, X.id, at - 1000 + i).run();
  }
  html = await get("/account/team", X.browser);
  expect(text(html)).toContain("more than 50 waiting"); expect(text(html)).toContain("and more waiting");
  expect(html.indexOf("@waiting-00")).toBeLessThan(html.indexOf("@waiting-01"));
  expect(html).not.toContain("@waiting-50");
  const failed = await app.request(origin + "/account/team", { headers: { Cookie: X.cookie } },
    { ...env, DB: failing(/ORDER BY r.asked_at, r.person LIMIT 51/) });
  expect(text(await failed.text())).toContain("Not available right now");
});

it("Private controls, unsafe returns and cross-origin writes are refused", async () => {
  const X = await team(); const reader = await person("reader"); await member(reader, X.id);
  const snapshot = await events();
  const before = (await env.DB.prepare("SELECT id, team, team_next FROM people ORDER BY id").all()).results;
  for (const action of ["remove", "accept", "decline", "leave"]) {
    if (action !== "leave") {
      const response = await reader.browser.post(`/account/team/${action}`, {
        intent: "a".repeat(22), member: X.person, asker: X.person, back: "//evil.test/", team: X.id,
      });
      expect(redirect(response)).toMatch(/^\/account\/team\?why=/);
    }
    const anonymous = await device(env).post(`/account/team/${action}`, { intent: "b".repeat(22) });
    expect(text(await anonymous.text())).toContain("Sign in to continue");
    expect((await app.request(origin + `/account/team/${action}`, { method: "POST",
      headers: { Cookie: X.cookie, Origin: "https://evil.test", "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ intent: "c".repeat(22), member: reader.person, asker: reader.person }),
    }, env)).status).toBe(403);
  }
  expect(await events()).toEqual(snapshot);
  expect((await env.DB.prepare("SELECT id, team, team_next FROM people ORDER BY id").all()).results).toEqual(before);
  for (const path of ["/account/team", "/join", "/team/southern-cross"]) expect(safeNext(path, origin)).toBe(path);
  for (const path of ["/team/southern-cross/x", "/team/southern-cross?x=1", "/team/a%2Fb", "/team/-a",
    "//evil.test/team/a", "/join/AAAAAAAAAAAAAAAAAAAAAA", "/account/teams", "/team/a\n"]) expect(safeNext(path, origin)).toBe("/");
  const anonymous = await get("/account/team");
  expect(anonymous).toContain("next=%2Faccount%2Fteam");
});

it("Founder departure", async () => {
  const X = await team(); const a = await person("member_a"); const b = await person("member_b");
  await member(a, X.id); await member(b, X.id);
  const html = await get("/account/team", X.browser);
  expect(html.slice(0, html.indexOf("<h3"))).toMatch(/<h2\b[^>]*>Southern Cross<\/h2>/);
  expect(text(html)).not.toContain("Switch team"); expect(text(html)).not.toContain("Leave team");
  expect(html).toMatch(/<button[^>]*disabled[^>]*>Close the team<\/button>/);
  expect(text(html)).toContain("Pass the founder role or remove the other members first.");
  await submit(X.browser, "/account/team", "/account/team/founder", { member: a.person });
  const memberView = text(await get("/account/team", X.browser));
  expect(memberView).toContain("Leave team"); expect(memberView).toContain("Switch team");
});

it("A retried create opens founder view once", async () => {
  const creator = await person("creator");
  const form = fields(await get("/account/team", creator.browser), "/account/team/create", {
    name: "Southern Cross", description: "Reads at night.", open: "1",
  });
  for (let i = 0; i < 2; i++) {
    const destination = redirect(await creator.browser.post("/account/team/create", form));
    expect(destination).toContain("done=created");
    const html = await get(destination, creator.browser);
    expect(html).toContain('aria-label="Invite link"'); expect(html).toContain('readonly');
    expect(text(html)).toContain("Founder");
  }
  expect(await env.DB.prepare("SELECT count(*) AS n FROM teams").first<number>("n")).toBe(1);
  expect(await env.DB.prepare("SELECT count(*) AS n FROM events WHERE action = 'team_created'").first<number>("n")).toBe(1);
});

it("An invalid create keeps the input", async () => {
  await team(); const creator = await person("creator");
  const response = await creator.browser.post("/account/team/create", fields(await get("/account/team", creator.browser),
    "/account/team/create", { name: "Southern Cross", description: "My typed description", open: "0" }));
  expect(response.status).toBe(200);
  const html = await response.text();
  expect(html).toContain('value="Southern Cross"'); expect(html).toContain('value="My typed description"');
  expect(html).toContain('<title>Error: '); expect(html.match(/role="alert"/g)).toHaveLength(1);
  expect(text(html)).toContain("That name is taken.");
});

it("Done and refusal codes render their sentences from database identities", async () => {
  const X = await team(); const reader = await person("reader");
  const done: Record<string, string> = {
    created: "You founded Southern Cross. Send this link to the people you want in it.", joined: "You joined Southern Cross.",
    booked: "Joining Southern Cross on 1 January 2027 (00:00 UTC).", cancelled: "Move cancelled.",
    left: "You left Southern Cross. Your past points stay with the team for the months you were in it.", removed: "Removed @reader.",
    founder: "@reader is now the founder. You are a member.", edited: "Saved.", reset: "New link made. The old one stopped working.",
    closed: "You closed Southern Cross. Its page and past points stay.",
    asked: "You asked to join Southern Cross. Its founder accepts or declines; the answer appears on your Dashboard. If they accept, you join at once.",
    unasked: "Request cancelled.", accepted: "Accepted @reader. They are in Southern Cross now.", declined: "Declined @reader.",
  };
  const why: Record<string, string> = {
    name_taken: "That name is taken.", name_reserved: "That name is reserved.", name_invalid: "A team name has 2 to 30 characters, on one line.",
    description_invalid: "The line about the team has at most 100 characters.", stale: "This page was out of date, so nothing changed. It now shows where things stand.",
    has_team: "You are already in a team or moving to one.", left_this_month: "You can create a team from 1 January 2027.",
    founder_with_members: "Pass the founder role or remove the other members first.", sole_founder: "Close your team first.",
    closed: "That team is closed.", not_open: "That team takes new members by invite link or by request.", no_founder: "That team is not taking members.",
    invite_invalid: "This invite link no longer works. Ask the team's founder for a new one.", unknown_team: "There is no such team.",
    not_founder: "Only the team's founder can do that.", not_member: "That person is not in the team now.",
    has_booking: "That person is moving to another team, so they cannot be made founder.", no_booking: "There is no move to cancel.",
    already_member: "You are already in that team.", not_live: "That account no longer exists.", request_exists: "You have already asked that team.",
    request_limit: "You have asked three teams. Cancel a request to ask another.", declined_this_month: "You can ask again from 1 January 2027.",
    no_request: "That request is no longer open.", asker_cannot_join: "@reader cannot join now. Their request stays until they cancel it or you decline it.",
    no_team: "You are not in a team.", unavailable: "Not available right now. Nothing changed.",
  };
  for (const [kind, table] of [["done", done], ["why", why]] as const) for (const [code, sentence] of Object.entries(table)) {
    const html = await get(`/account/team?${kind}=${code}&team=${X.id}&person=${reader.person}`, reader.browser);
    expect(text(html), code).toContain(sentence);
    expect(html.match(new RegExp(`role="${kind === "done" ? "status" : "alert"}"`, "g")), code).toHaveLength(1);
  }
  const Y = await team("Plate Readers", true, "plate_founder");
  expect(text(await get(`/account/team?done=joined&team=${X.id}&move=${Y.id}`, reader.browser)))
    .toContain("You joined Southern Cross. Your move to Plate Readers is cancelled.");
  await member(reader, Y.id);
  expect(text(await get(`/account/team?done=booked&team=${X.id}`, reader.browser)))
    .toContain("Moving to Southern Cross on 1 January 2027 (00:00 UTC).");
  expect(text(await get(`/account/team?done=accepted&team=${X.id}&person=${reader.person}&scheduled=1`, reader.browser)))
    .toContain("Accepted @reader. They join Southern Cross on 1 January 2027 (00:00 UTC), as anyone changing team mid-month does.");
  await env.DB.prepare("UPDATE people SET team_next = ?, team_next_from = ? WHERE id = ?").bind(X.id, next, reader.person).run();
  expect(text(await get(`/account/team?done=asked&team=${Y.id}`, reader.browser)))
    .toContain("If they accept, you join on the first day of the month after they answer. Your move to Southern Cross is then cancelled.");
  vi.setSystemTime(new Date(Date.UTC(2027, 0, 4)));
  expect(text(await get("/account/team?why=left_this_month", reader.browser))).toContain("1 February 2027");
});

it("An invite form joins only the team it shows, even after another invite link replaced the cookie", async () => {
  const A = await team("Southern Cross", true, "a_founder");
  const B = await team("Night Shift", true, "b_founder");
  const reader = await person("two_tabs");
  await reader.browser.get(`/join/${A.invite}`);
  const formA = fields(await get("/join", reader.browser), "/join");
  expect(formA.team).toBe(A.id);
  await reader.browser.get(`/join/${B.invite}`);
  const before = await events();
  const response = await reader.browser.post("/join", formA);
  expect(redirect(response)).toMatch(/^\/join\?why=invite_invalid/);
  expect(await events()).toEqual(before);
  expect(await env.DB.prepare("SELECT team, team_next FROM people WHERE id = ?").bind(reader.person).first())
    .toEqual({ team: null, team_next: null });
  // The cookie still holds B's invite, so the landing offers B.
  expect(text(await get("/join", reader.browser))).toContain("Join Night Shift");
});

it("Saving a description and join setting from an older tab preserves a newer team name", async () => {
  const X = await team("Southern Cross", true);
  const old = await get("/account/team", X.browser);
  const edit = "/account/team/edit";
  const line = fields(old.slice(old.indexOf('class="ed tdesc"')), edit, { description: "Reads at night." });
  const joining = fields(old.slice(old.indexOf("Who can join")), edit, { open: "0" });
  await submit(X.browser, "/account/team", edit, { name: "Southern Cross Two" });
  redirect(await X.browser.post(edit, line), `/account/team?done=edited&team=${X.id}`);
  const settings = () => env.DB.prepare("SELECT name, description, open FROM teams WHERE id = ?").bind(X.id).first();
  expect(await settings()).toEqual({ name: "Southern Cross Two", description: "Reads at night.", open: 1 });
  redirect(await X.browser.post(edit, joining), `/account/team?done=edited&team=${X.id}`);
  expect(await settings()).toEqual({ name: "Southern Cross Two", description: "Reads at night.", open: 0 });
});

it("A name or line saved from an older page keeps who can join as it is now", async () => {
  const X = await team("Southern Cross", true);
  const old = await get("/account/team", X.browser);
  const nameForm = fields(old, "/account/team/edit", { name: "Southern Cross Two" });
  expect(nameForm).not.toHaveProperty("open");
  await X.browser.post("/account/team/edit", { ...fields(old, "/account/team/edit"), intent: "invite-only-intent-001", open: "0", name: "Southern Cross" });
  expect(await env.DB.prepare("SELECT open FROM teams WHERE id = ?").bind(X.id).first<number>("open")).toBe(0);
  const asker = await person("late_asker");
  await submit(asker.browser, `/team/${X.id}`, "/account/team/ask");
  redirect(await X.browser.post("/account/team/edit", nameForm), `/account/team?done=edited&team=${X.id}`);
  expect(await env.DB.prepare("SELECT name, open FROM teams WHERE id = ?").bind(X.id).first())
    .toEqual({ name: "Southern Cross Two", open: 0 });
  expect(await env.DB.prepare("SELECT answer FROM team_requests WHERE person = ?").bind(asker.person).first<string | null>("answer")).toBeNull();
});

it("The Team tab follows the drawing: own-row count only, no note on the founder view, no ranking beside the no-team cards", async () => {
  const X = await team("Southern Cross"); const Y = await team("Night Shift", true, "night_founder");
  const reader = await person("drawn_reader"); await member(reader, X.id);
  const newcomer = await person("drawn_newcomer");
  for (const [n, id, who] of [[9001, X.id, reader.person], [9002, Y.id, Y.person]] as const) {
    await env.DB.prepare("INSERT INTO events (id, at, kind, action, idem_key, person) VALUES (?, ?, 'work', 'seed', ?, ?)").bind(n, at, "seed-" + id, who).run();
    await env.DB.prepare(`INSERT INTO ledger (event, source, person, team, work, collection, unit, points, month, at, status)
      VALUES (?, ?, ?, ?, 'reading', 'archive', ?, 100, '2026-12', ?, 'counted')`).bind(n, n, who, id, "u-" + id, at).run();
  }
  const sql: string[] = [];
  const recording = new Proxy(env.DB, { get(db, key: keyof D1Database) {
    if (key === "prepare") return (query: string) => { sql.push(query); return db.prepare(query); };
    return typeof db[key] === "function" ? db[key].bind(db) : db[key];
  } });
  clearKept();
  const founderPage = await (await app.request(origin + "/account/team", { headers: { Cookie: X.cookie } }, { ...env, DB: recording })).text();
  // The roster gives the member count; no count of people is read for a team of at most 200.
  expect(sql.filter(query => /count\(\*\)[\s\S]*FROM people/i.test(query))).toEqual([]);
  const board = text(founderPage.slice(founderPage.indexOf("Team ranking"), founderPage.indexOf("Close the team")));
  expect(board).toContain("Southern Cross 2 members · you");
  expect(board.match(/members?\b/g)).toHaveLength(1);
  expect(text(founderPage)).not.toContain("Team pages list current members' handles.");
  expect(text(await get("/account/team", reader.browser))).toContain("Team pages list current members' handles.");
  const lonely = await get("/account/team", newcomer.browser);
  expect(text(lonely)).toContain("Join a team");
  expect(lonely).not.toContain("Team ranking");
  expect(lonely).not.toContain("<aside");
});

it("Roster handles link to profiles and the Profile, Team and Account tabs link both pages (rows 20 and 21)", async () => {
  const X = await team("Southern Cross");
  const reader = await person("linked_reader"); await member(reader, X.id);
  await env.DB.prepare("UPDATE people SET project = 1 WHERE id = ?").bind(X.person).run();
  const roster = await get(`/team/${X.id}`);
  expect(roster).toContain('<a href="/@linked_reader">@linked_reader</a>');
  // A project account has no public profile (it answers 404), so its handle stays text.
  expect(roster).toContain("@founder");
  expect(roster).not.toContain('href="/@founder"');
  const tab = await get("/account/team", reader.browser);
  expect(tab).toContain('<a class="tab" href="/account">Profile</a>');
  expect(tab).toContain('<a class="tab" href="/account#account">Account</a>');
  expect(await get("/account", reader.browser)).toContain('<a href="/account/team">Team</a>');
  expect(await get("/@linked_reader")).toContain(`<a class="pc-team-name" href="/team/${X.id}">Southern Cross</a>`);
});

it("The Team stylesheet stays within its byte budget", () => {
  expect(new TextEncoder().encode(teamsCss).length).toBeLessThanOrEqual(6400);
});

it("A team page stays out of search until the team has accepted work", async () => {
  const founder = await team();
  const robots = async () => {
    clearKept();
    const response = await app.request("https://stillalone.org/team/" + founder.id, undefined, { ...env, ENVIRONMENT: "production" });
    expect(response.status).toBe(200);
    return response.headers.get("X-Robots-Tag");
  };
  expect(await robots()).toBe("noindex");
  const event = await env.DB.prepare(`INSERT INTO events (at, kind, action, idem_key, person)
    VALUES (?, 'account', 'fixture', 'team-work', ?) RETURNING id`).bind(at, founder.person).first<number>("id");
  await env.DB.prepare(`INSERT INTO ledger (event, source, person, team, work, unit, collection, points, status, month, at)
    VALUES (?, ?, ?, ?, 'reading', 'one', 'archive', 10, 'counted', '2026-11', ?)`).bind(event, event, founder.person, founder.id, at).run();
  expect(await robots()).toBeNull();
});
it("A team page links back to its board", async () => {
  const path = "/team/" + (await team()).id;
  for (const query of ["", "?period=all"]) {
    const html = await get(path + query);
    expect(html).not.toMatch(/<a [^>]*title="Progress"[^>]*>See the Teams board/);
    const links = [...html.matchAll(/href="([^"]+)">See the Teams board/g)].map(m => m[1]);
    expect(links).toEqual([query ? "/progress?view=teams&amp;period=all#people" : "/progress?view=teams#people"]);
  }
});

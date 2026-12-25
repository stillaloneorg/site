import { createExecutionContext, createScheduledController, waitOnExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import worker from "../src/index";
import { deleteAccount } from "../src/desk/people";
import { decideLine } from "../src/desk/reading";
import {
  acceptAsk, askToJoin, cancelAsk, cancelMove, closeTeam, createTeam, currentTeam, declineAsk,
  editTeam, expectOf, foundedTeamWithMembers, joinTeam, leaveTeam, makeFounder, removeMember,
  resetInvite, roster, type Done, type Refusal, type Result,
} from "../src/teams/membership";
import { crashTestDummy, db, first, fooFighter, page, rows, second, thirdChecked } from "./desk-fixtures";

const day = (date: number) => Date.UTC(2026, 11, date) / 1000;
const M = Date.UTC(2027, 0, 1) / 1000;
const at = day(10);
type WriteOptions = { actor: string; at: number; intent: string };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  // Requests stamped before midnight may commit after it. Writers must use their `at`.
  vi.setSystemTime(new Date((M + 10) * 1000));
});
afterEach(() => vi.useRealTimers());

async function state() {
  const result: Record<string, Record<string, unknown>[]> = {};
  for (const table of ["teams", "people", "team_requests", "events", "ledger", "sessions", "agents"])
    result[table] = await rows(`SELECT * FROM ${table} ORDER BY 1`);
  return result;
}

async function refused(run: () => Promise<Result>, reason: Refusal) {
  const before = await state();
  expect(await run()).toEqual({ ok: false, reason });
  expect(await state()).toEqual(before);
}

async function committed(o: WriteOptions, action: string, run: () => Promise<Result>,
  team?: string, n = o.at, ref: string | null = null): Promise<Done> {
  const before = await rows("SELECT * FROM events ORDER BY id");
  const credit = await rows("SELECT * FROM ledger ORDER BY id");
  const privateBefore = [...await rows("SELECT name, description, invite FROM teams"), ...await rows("SELECT email FROM people")];
  const result = await run();
  expect(result.ok).toBe(true);
  if (!result.ok) throw new Error(result.reason);
  expect(result).toEqual({ ok: true, action, receipt: { id: expect.any(Number), at: o.at }, team: team ?? result.team, n });
  const after = await rows("SELECT * FROM events ORDER BY id");
  expect(after.slice(0, -1)).toEqual(before);
  expect(after.at(-1)).toMatchObject({
    id: result.receipt.id, at: o.at, kind: "account", action, idem_key: `team:${o.actor}:${o.intent}`,
    person: o.actor, team: result.team, ref, n,
  });
  const detail = after.at(-1)!.detail;
  if (detail !== null) {
    expect(typeof detail).toBe("string");
    const privateValues = [...privateBefore, ...await rows("SELECT name, description, invite FROM teams")];
    privateValues.push(...await rows("SELECT email FROM people"));
    for (const value of privateValues.flatMap(row => Object.values(row)))
      if (typeof value === "string" && value.length) expect(String(detail)).not.toContain(value);
  }
  expect(await rows("SELECT * FROM ledger ORDER BY id")).toEqual(credit);
  return result;
}

async function person(id: string) {
  await crashTestDummy(id);
  await db.prepare("UPDATE people SET handle = ?, email = ? WHERE id = ?")
    .bind(id, `${id.replaceAll(" ", "-")}@example.org`, id).run();
}

async function create(actor: string, name: string, open = true, time = at, intent = `create-${actor}`) {
  const o = { actor, at: time, intent, name, description: "", open };
  return (await committed(o, "team_created", () => createTeam(db, o))).team;
}

async function team(name: string, open = true) {
  const founder = `founder-${name}`;
  await person(founder);
  return { id: await create(founder, name, open), founder };
}

async function join(actor: string, target: string, time = at, intent = `join-${target}-${time}`, invite?: string,
  action = "team_joined", n = time) {
  const o = { actor, team: target, at: time, intent, expect: await expectOf(db, actor, time), ...(invite && { invite }) };
  return committed(o, action, () => joinTeam(db, o), target, n);
}

async function ask(actor: string, target: string, time = at, intent = `ask-${target}-${time}`) {
  const o = { actor, team: target, at: time, intent };
  return committed(o, "team_asked", () => askToJoin(db, o), target);
}

async function leave(actor: string, target: string, time = day(12), intent = `leave-${time}`) {
  const o = { actor, at: time, intent };
  return committed(o, "team_left", () => leaveTeam(db, o), target);
}

async function remove(actor: string, member: string, target: string, time = day(12)) {
  const o = { actor, member, at: time, intent: `remove-${member}-${time}` };
  return committed(o, "team_removed", () => removeMember(db, o), target, time, member);
}

async function accept(actor: string, asker: string, target: string, time = day(20), n = time) {
  const o = { actor, asker, at: time, intent: `accept-${asker}-${time}` };
  return committed(o, "team_ask_accepted", () => acceptAsk(db, o), target, n, asker);
}

async function membership(id: string) {
  return db.prepare(`SELECT team, team_since, team_next, team_next_from, left_team, left_at
    FROM people WHERE id = ?`).bind(id).first();
}

async function invite(id: string) {
  const token = await db.prepare("SELECT invite FROM teams WHERE id = ?").bind(id).first<string>("invite");
  expect(token).toMatch(/^[A-Za-z0-9_-]{22}$/);
  return token!;
}

async function memberIds(id: string, time: number) {
  return (await roster(db, id, time)).map((p: { id: string }) => p.id);
}

// Only accepted work earns credit; the two independent readers never settle their own lines.
async function awardReaders() {
  await person("reader-a");
  await person("reader-b");
  await fooFighter("agent-a", "reader-a");
  await fooFighter("agent-b", "reader-b", "gpt", "gpt-6.2-astra", "high");
}

async function readingAward(unit: string, time: number) {
  await page(unit);
  const a = await first(time, unit, `first-${unit}`);
  await second(a.id, [], time, unit, `second-${unit}`);
  expect(await rows("SELECT person, team FROM ledger WHERE unit = ? ORDER BY person", unit))
    .toHaveLength(2);
}

it("Invite joins after leave or removal and team creation respect the switch date", async () => {
  const A = await team("Alpha");
  const B = await team("Beta");
  const C = await team("Gamma", false);
  await person("member");
  await join("member", A.id);
  expect(await membership("member")).toMatchObject({ team: A.id, team_since: at });
  await refused(() => createTeam(db, {
    actor: "member", at, intent: "already-teamed", name: "Other", description: "", open: true,
  }), "has_team");

  await person("invited");
  const list = { actor: "invited", team: C.id, at, intent: "from-list", expect: await expectOf(db, "invited", at) };
  await refused(() => joinTeam(db, list), "not_open");
  await refused(() => joinTeam(db, { ...list, intent: "bad-token", invite: "wrong" }), "invite_invalid");
  const oldToken = await invite(C.id);
  const reset = { actor: C.founder, at: at + 1, intent: "reset" };
  await committed(reset, "team_invite_reset", () => resetInvite(db, reset), C.id);
  expect(await invite(C.id)).not.toBe(oldToken);
  await refused(() => joinTeam(db, { ...list, at: at + 2, intent: "reset-token", invite: oldToken }), "invite_invalid");
  await join("invited", C.id, at + 3, "valid-token", await invite(C.id));
  await person("open-invited");
  await join("open-invited", A.id, at + 4, "open-team-invite", await invite(A.id));

  await join("member", B.id, day(20), "switch", undefined, "team_booked", M);
  expect(await membership("member")).toMatchObject({ team: A.id, team_next: B.id, team_next_from: M });
  expect(await memberIds(A.id, M - 1)).toContain("member");
  expect(await memberIds(B.id, M - 1)).not.toContain("member");
  expect(await memberIds(B.id, M)).toContain("member");
  expect(await memberIds(A.id, M)).not.toContain("member");
  const staleCancel = { actor: "member", at: day(22), intent: "old-cancel", expect: await expectOf(db, "member", day(21)) };
  await join("member", C.id, day(21), "replace", await invite(C.id), "team_booked", M);
  expect(await membership("member")).toMatchObject({ team_next: C.id, team_next_from: M });
  await refused(() => cancelMove(db, staleCancel), "stale");
  const cancel = { ...staleCancel, intent: "cancel", expect: await expectOf(db, "member", day(22)) };
  await committed(cancel, "team_cancelled", () => cancelMove(db, cancel), C.id);
  expect(await membership("member")).toMatchObject({ team_next: null, team_next_from: null });
  const emptyCancel = { ...cancel, intent: "cancel-empty", expect: await expectOf(db, "member", day(22)) };
  await refused(() => cancelMove(db, emptyCancel), "no_booking");

  await join("member", B.id, day(23), "book-before-leave", undefined, "team_booked", M);
  await leave("member", A.id, day(24));
  expect(await membership("member")).toMatchObject({ team: null, left_team: A.id, left_at: day(24), team_next: B.id, team_next_from: M });
  await join("member", C.id, day(25), "after-leave", await invite(C.id), "team_booked", M);
  await join("member", A.id, day(26), "return");
  expect(await membership("member")).toMatchObject({ team: A.id, team_since: day(26), team_next: null, team_next_from: null });
  await join("member", B.id, day(26) + 1, "book-before-removal", undefined, "team_booked", M);
  await remove(A.founder, "member", A.id, day(27));
  expect(await membership("member")).toMatchObject({ team: null, left_team: A.id, left_at: day(27), team_next: B.id, team_next_from: M });
  await join("member", C.id, day(28), "after-removal", await invite(C.id), "team_booked", M);
  await join("member", A.id, day(29), "return-after-removal");
  expect(await membership("member")).toMatchObject({ team_since: day(29), team_next: null, team_next_from: null });

  await person("departed");
  await join("departed", A.id);
  await leave("departed", A.id);
  const creation = { actor: "departed", at: day(14), intent: "after-departure", name: "New Group", description: "", open: true };
  await refused(() => createTeam(db, creation), "left_this_month");
  await create("departed", "New Group", true, M);
  await person("booked-only");
  await join("booked-only", A.id);
  await leave("booked-only", A.id);
  await join("booked-only", B.id, day(14), "book-only", undefined, "team_booked", M);
  await refused(() => createTeam(db, { ...creation, actor: "booked-only", intent: "booked-create" }), "has_team");

  await person("stale-member");
  const stale = { actor: "stale-member", team: B.id, at, intent: "stale-join", expect: await expectOf(db, "stale-member", at) };
  await join("stale-member", A.id);
  await refused(() => joinTeam(db, stale), "stale");

  for (const action of ["remove", "founder"] as const) {
    const member = `due-${action}`;
    await person(member);
    await join(member, B.id);
    await join(member, A.id, day(20), `due-book-${action}`, undefined, "team_booked", M);
    const o = { actor: A.founder, member, at: M + 20, intent: `due-${action}` };
    if (action === "remove") {
      await committed(o, "team_removed", () => removeMember(db, o), A.id, o.at, member);
      expect(await membership(member)).toMatchObject({ team: null, team_since: M, team_next: null, team_next_from: null, left_team: A.id, left_at: o.at });
    } else {
      await committed(o, "team_founder", () => makeFounder(db, o), A.id, o.at, member);
      expect(await membership(member)).toMatchObject({ team: A.id, team_since: M, team_next: null, team_next_from: null });
    }
  }
  const founder = "due-founder";
  const booking = { actor: founder, member: "member", at: M + 30, intent: "founder-booked-member" };
  await join("member", B.id, M + 21, "february-booking", undefined, "team_booked", Date.UTC(2027, 1, 1) / 1000);
  await refused(() => makeFounder(db, booking), "has_booking");

  const closed = await team("Closed");
  const closing = { actor: closed.founder, at, intent: "close" };
  await committed(closing, "team_closed", () => closeTeam(db, closing), closed.id);
  await person("visitor");
  const visit = { actor: "visitor", team: closed.id, at, intent: "visit", expect: await expectOf(db, "visitor", at) };
  await refused(() => joinTeam(db, visit), "closed");
  await db.exec("INSERT INTO teams (id, name) VALUES ('legacy', 'Legacy')");
  expect(await rows("SELECT name_key, founder, invite, created_at, open FROM teams WHERE id = 'legacy'"))
    .toEqual([{ name_key: null, founder: null, invite: null, created_at: null, open: 0 }]);
  await refused(() => joinTeam(db, { ...visit, team: "legacy", intent: "legacy" }), "no_founder");
  await refused(() => joinTeam(db, { ...visit, team: "missing", intent: "missing" }), "unknown_team");
  await deleteAccount(db, { person: "visitor", at });
  await refused(() => joinTeam(db, { ...visit, team: B.id, intent: "deleted" }), "not_live");

  const capped = await team("Roster");
  await db.batch(Array.from({ length: 203 }, (_, index) => {
    const id = `roster-${String(index).padStart(3, "0")}`;
    return db.prepare(`INSERT INTO people (id, handle, joined_at, team, team_since, project)
      VALUES (?, ?, 0, ?, ?, ?)`).bind(id, index === 0 ? null : id, capped.id,
      index === 0 ? null : at + Math.floor(index / 2), index === 0 ? 1 : 0);
  }));
  await db.prepare("UPDATE people SET deleted_at = ? WHERE id = 'roster-001'").bind(at).run();
  const people = await roster(db, capped.id, at);
  expect(people.map((p: { id: string }) => p.id)).toEqual([
    "roster-000", capped.founder,
    ...Array.from({ length: 199 }, (_, i) => `roster-${String(i + 2).padStart(3, "0")}`),
  ]);
  expect(people).toHaveLength(201);
  expect(people[0]).toEqual({ id: "roster-000", handle: null, project: 1, since: null });
  expect(people.map((p: { id: string }) => p.id)).not.toContain("roster-001");
});

it("First join, leave, and join elsewhere", async () => {
  const A = await team("Alpha");
  const B = await team("Beta");
  await awardReaders();
  for (const [member, removed] of [["reader-a", false], ["reader-b", true]] as const) {
    await join(member, A.id, day(10));
    if (removed) await remove(A.founder, member, A.id, day(12));
    else await leave(member, A.id, day(12));
    expect(await currentTeam(db, member, day(13))).toEqual({ status: "none" });
  }
  await readingAward("personal", day(13));
  expect(await rows("SELECT team FROM ledger WHERE unit = 'personal'")).toEqual([{ team: null }, { team: null }]);
  for (const member of ["reader-a", "reader-b"]) {
    await join(member, B.id, day(14), "join-elsewhere", undefined, "team_booked", M);
    expect(await membership(member)).toMatchObject({ team: null, left_team: A.id, left_at: day(12), team_next: B.id, team_next_from: M });
  }
  await readingAward("january", M + 30);
  expect(await rows("SELECT team FROM ledger WHERE unit = 'january'")).toEqual([{ team: B.id }, { team: B.id }]);
});

it("Switch is booked and effective at midnight", async () => {
  const A = await team("Alpha");
  const B = await team("Beta");
  await awardReaders();
  await person("settler");
  for (const member of ["reader-a", "settler"]) {
    await join(member, A.id);
    await join(member, B.id, day(20), "switch", undefined, "team_booked", M);
  }
  const before = await membership("reader-a");
  expect(await roster(db, B.id, M + 10)).toContainEqual({ id: "reader-a", handle: "reader-a", project: 0, since: M });
  expect(await memberIds(A.id, M + 10)).not.toContain("reader-a");
  expect(await currentTeam(db, "reader-a", M + 10)).toEqual({ status: "member", id: B.id, name: "Beta", url: `/team/${B.id}` });
  expect(await membership("reader-a")).toEqual(before);
  await readingAward("last-second", M - 1);
  expect(await rows("SELECT team FROM ledger WHERE unit = 'last-second' AND person = 'reader-a'"))
    .toEqual([{ team: A.id }]);
  // The independent human writer must use the same request-time rule.
  await page("settled-line");
  const firstRead = await first(M - 2, "settled-line", "line-first");
  await second(firstRead.id, ["line"], M - 1, "settled-line", "line-second");
  await thirdChecked("settled-line");
  await decideLine(db, { line: "line-second:1", decision: "late-decision", person: "settler", answer: "a", at: M - 1 });
  expect(await rows("SELECT team FROM ledger WHERE person = 'settler' AND work = 'settling'"))
    .toEqual([{ team: A.id }]);
  expect(await membership("reader-a")).toEqual(before);

  // A refused cancel has no side effects, including no copy of a due booking.
  const cancel = { actor: "reader-a", at: M + 601, intent: "due-cancel", expect: await expectOf(db, "reader-a", M + 601) };
  await refused(() => cancelMove(db, cancel), "no_booking");
  await leave("reader-a", B.id, M + 602);
  expect(await membership("reader-a")).toMatchObject({ team: null, team_since: M, team_next: null, team_next_from: null, left_team: B.id, left_at: M + 602 });
  await join("reader-a", B.id, M + 603, "return-after-copy");
  expect(await membership("reader-a")).toMatchObject({ team: B.id, team_since: M + 603, team_next: null, team_next_from: null });
});

it("A move is effective at midnight with no scheduled job", async () => {
  const A = await team("Alpha");
  const B = await team("Beta");
  await person("member");
  await join("member", A.id);
  await join("member", B.id, day(20), "switch", undefined, "team_booked", M);
  const before = await membership("member");
  const history = await rows("SELECT * FROM events ORDER BY id");
  const ctx = createExecutionContext();
  worker.scheduled(createScheduledController({ cron: "* * * * *", scheduledTime: (M + 10) * 1000 }),
    { ...(env as Cloudflare.StagingEnv), GITHUB_APP_KEY: "" }, ctx);
  await waitOnExecutionContext(ctx);
  expect(await membership("member")).toEqual(before);
  expect(await rows("SELECT * FROM events ORDER BY id")).toEqual(history);
  expect(await memberIds(B.id, M + 10)).toContain("member");
  expect(await memberIds(A.id, M + 10)).not.toContain("member");
  // Executed after the tick, but stamped before midnight: this is still a December cancel.
  const cancel = { actor: "member", at: M - 1, intent: "late-commit", expect: await expectOf(db, "member", M - 1) };
  await committed(cancel, "team_cancelled", () => cancelMove(db, cancel), B.id);
  expect(await membership("member")).toMatchObject({ team: A.id, team_since: at, team_next: null, team_next_from: null });
});

it("Concurrent or replayed writes keep the rule", async () => {
  const A = await team("Alpha");
  const B = await team("Beta");
  await person("member");
  const expectState = await expectOf(db, "member", at);
  const forms = [A, B].map((t, index) => ({ actor: "member", team: t.id, at, intent: `tab-${index}`, expect: expectState }));
  const before = await rows("SELECT * FROM events ORDER BY id");
  const results: Result[] = await Promise.all(forms.map(o => joinTeam(db, o)));
  expect(results.filter(r => r.ok)).toHaveLength(1);
  expect(results.filter(r => !r.ok)).toEqual([{ ok: false, reason: "stale" }]);
  const winner = results.findIndex(r => r.ok);
  const accepted = results[winner];
  expect(accepted).toMatchObject({ action: "team_joined", team: forms[winner].team, n: at });
  const after = await rows("SELECT * FROM events ORDER BY id");
  expect(after.slice(0, -1)).toEqual(before);
  expect(after.at(-1)).toMatchObject({ kind: "account", action: "team_joined", idem_key: `team:member:${forms[winner].intent}`, person: "member", team: forms[winner].team, ref: null, n: at });
  expect(await membership("member")).toMatchObject({ team: forms[winner].team, team_since: at, team_next: null, team_next_from: null });
  const saved = await state();
  expect(await joinTeam(db, forms[winner])).toEqual(accepted);
  expect(await state()).toEqual(saved);
});

it("A retried create opens founder view once and concurrent names stay unique", async () => {
  // Scenarios: A retried create makes one team; Names stay unique.
  await person("founder");
  const o = { actor: "founder", at, intent: "create", name: "  Southern   Cross  ", description: "A one-line description", open: false };
  const firstCreate = await committed(o, "team_created", () => createTeam(db, o), "southern-cross");
  const saved = await state();
  expect(await createTeam(db, { ...o, name: "!", at: at + 1 })).toEqual(firstCreate);
  expect(await state()).toEqual(saved);
  expect(await rows("SELECT id, name, name_key, description, founder, open, created_at, closed_at FROM teams"))
    .toEqual([{ id: "southern-cross", name: "Southern Cross", name_key: "southern cross", description: o.description, founder: "founder", open: 0, created_at: at, closed_at: null }]);
  expect(await invite("southern-cross")).toMatch(/^[A-Za-z0-9_-]{22}$/);
  expect(await membership("founder")).toMatchObject({ team: "southern-cross", team_since: at });

  await person("one");
  await person("two");
  const before = await rows("SELECT * FROM events ORDER BY id");
  const concurrent: Result[] = await Promise.all(["Night Shift", "night  shift"].map((name, i) =>
    createTeam(db, { actor: i ? "two" : "one", at, intent: "same-name", name, description: "", open: true })));
  expect(concurrent.filter(r => r.ok)).toHaveLength(1);
  expect(concurrent.filter(r => !r.ok)).toEqual([{ ok: false, reason: "name_taken" }]);
  const after = await rows("SELECT * FROM events ORDER BY id");
  expect(after.slice(0, -1)).toEqual(before);
  expect(after.at(-1)).toMatchObject({ kind: "account", action: "team_created", n: at, ref: null });
  expect(await rows("SELECT name_key FROM teams WHERE name_key = 'night shift'")).toHaveLength(1);

  await person("candidate");
  const candidate = { actor: "candidate", at, intent: "invalid", name: "", description: "", open: true };
  for (const name of ["Still Alone", "Former-Volunteer", "Ad_min", "STAFF", "Mode rator"])
    await refused(() => createTeam(db, { ...candidate, name, intent: `reserved-${name}` }), "name_reserved");
  for (const name of ["", "a", "a".repeat(31), "ab\u0001", "ab\u200b"])
    await refused(() => createTeam(db, { ...candidate, name, intent: `invalid-${name.length}` }), "name_invalid");
  for (const description of ["a".repeat(101), "line one\nline two", "line one\rline two"])
    await refused(() => createTeam(db, { ...candidate, name: "Valid Name", description }), "description_invalid");
  await create("candidate", "Archive");
  for (const [actor, name, key] of [
    ["full-width", "Ｓｏｕｔｈ Ｓｔａｒ", "south star"],
    ["accented", "Équipe Nuit", "équipe nuit"],
    ["non-ascii", "夜班", "夜班"],
  ]) {
    await person(actor);
    const id = await create(actor, name);
    expect(await rows("SELECT name_key FROM teams WHERE id = ?", id)).toEqual([{ name_key: key }]);
    if (actor === "non-ascii") expect(id).toMatch(/^team-[a-z0-9]{4}$/);
  }
  // Different keys with the same slug must coexist with a stable, unique fallback id.
  const collision = await team("Southern-Cross");
  expect(collision.id).toMatch(/^southern-cross-[a-z0-9]{4}$/);
  expect(collision.id).not.toBe("southern-cross");
  await person("slug-one");
  await person("slug-two");
  const slugBefore = await rows("SELECT * FROM events ORDER BY id");
  const slugResults: Result[] = await Promise.all(["Dawn-Watch", "Dawn Watch"].map((name, i) =>
    createTeam(db, { actor: i ? "slug-two" : "slug-one", at, intent: "slug-race", name, description: "", open: true })));
  expect(slugResults.every(r => r.ok)).toBe(true);
  const slugIds = slugResults.map(r => r.ok ? r.team : "");
  expect(new Set(slugIds).size).toBe(2);
  expect(slugIds).toContain("dawn-watch");
  expect(slugIds.find(id => id !== "dawn-watch")).toMatch(/^dawn-watch-[a-z0-9]{4}$/);
  const slugAfter = await rows("SELECT * FROM events ORDER BY id");
  expect(slugAfter.slice(0, -2)).toEqual(slugBefore);
  expect(slugAfter.slice(-2).map(e => e.action)).toEqual(["team_created", "team_created"]);
  const edit = { actor: "founder", at: at + 1, intent: "rename", name: "Renamed Group", description: "a".repeat(100), open: false };
  await committed(edit, "team_edited", () => editTeam(db, edit), "southern-cross");
  expect(await rows("SELECT id, name_key, description FROM teams WHERE id = 'southern-cross'"))
    .toEqual([{ id: "southern-cross", name_key: "renamed group", description: "a".repeat(100) }]);
  const closing = { actor: "founder", at: at + 2, intent: "close" };
  await committed(closing, "team_closed", () => closeTeam(db, closing), "southern-cross");
  await person("later");
  await refused(() => createTeam(db, { ...candidate, actor: "later", name: "renamed  GROUP", intent: "closed-key" }), "name_taken");
});

it("Other members block founder departure and deletion. A sole founder's departure closes joins and keeps past credit", async () => {
  const A = await team("Alpha");
  const B = await team("Beta");
  await awardReaders();
  await join("reader-a", A.id);
  await readingAward("past-credit", at);
  const credit = await rows("SELECT * FROM ledger ORDER BY id");
  expect(await foundedTeamWithMembers(db, A.founder, at)).toEqual({ id: A.id, name: "Alpha" });
  expect(await foundedTeamWithMembers(db, B.founder, at)).toBeNull();
  const founder = { actor: A.founder, at: day(11), intent: "blocked" };
  await refused(() => leaveTeam(db, founder), "founder_with_members");
  const switchForm = { ...founder, team: B.id, expect: await expectOf(db, A.founder, day(11)) };
  await refused(() => joinTeam(db, switchForm), "founder_with_members");
  await refused(() => closeTeam(db, founder), "founder_with_members");
  const saved = await state();
  await expect(deleteAccount(db, { person: A.founder, at: day(11) })).rejects.toThrow(/^founder_with_members$/);
  expect(await state()).toEqual(saved);
  const pass = { actor: A.founder, member: "reader-a", at: day(11), intent: "pass" };
  await committed(pass, "team_founder", () => makeFounder(db, pass), A.id, day(11), "reader-a");
  await leave(A.founder, A.id);
  expect(await foundedTeamWithMembers(db, "reader-a", day(12))).toBeNull();
  const soleSwitch = { actor: "reader-a", team: B.id, at: day(13), intent: "sole-switch-current", expect: await expectOf(db, "reader-a", day(13)) };
  await refused(() => joinTeam(db, soleSwitch), "sole_founder");
  await person("booker");
  await join("booker", B.id);
  await join("booker", A.id, day(13), "book-in", undefined, "team_booked", M);
  const close = { actor: "reader-a", at: day(14), intent: "close" };
  await committed(close, "team_closed", () => closeTeam(db, close), A.id);
  expect(await rows("SELECT closed_at, invite FROM teams WHERE id = ?", A.id)).toEqual([{ closed_at: day(14), invite: null }]);
  expect(await membership("reader-a")).toMatchObject({ team: null, left_team: A.id, left_at: day(14) });
  expect(await membership("booker")).toMatchObject({ team: B.id, team_next: null, team_next_from: null });
  const rejoin = { actor: A.founder, team: A.id, at: day(15), intent: "closed-rejoin", expect: await expectOf(db, A.founder, day(15)) };
  await refused(() => joinTeam(db, rejoin), "closed");
  expect(await rows("SELECT * FROM ledger ORDER BY id")).toEqual(credit);
  expect(await currentTeam(db, "reader-a", day(15))).toEqual({ status: "none" });
  expect(await currentTeam(db, "booker", day(15))).toEqual({ status: "member", id: B.id, name: "Beta", url: `/team/${B.id}` });
  const failing = new Proxy(db, {
    get(target, key) {
      if (key === "prepare") return () => { throw new Error("Read failed"); };
      return Reflect.get(target, key, target);
    },
  });
  expect(await currentTeam(failing, "booker", day(15))).toEqual({ status: "unavailable" });
  const sole = await team("Sole Departure");
  const departure = { actor: sole.founder, at: day(16), intent: "sole-leave" };
  await committed(departure, "team_closed", () => leaveTeam(db, departure), sole.id);
  expect(await rows("SELECT closed_at, invite FROM teams WHERE id = ?", sole.id))
    .toEqual([{ closed_at: day(16), invite: null }]);
  expect(await membership(sole.founder)).toMatchObject({ team: null, left_team: sole.id, left_at: day(16) });
});

it("Private controls, unsafe returns and cross-origin writes are refused", async () => {
  // Data-level authorization only; route origin and return-path coverage belongs to the HTTP task.
  const X = await team("Private", false);
  await person("member");
  await join("member", X.id, at, "invite", await invite(X.id));
  await person("asker");
  await ask("asker", X.id);
  const o = { actor: "member", at: day(11), intent: "unauthorized" };
  const actions = [
    () => removeMember(db, { ...o, member: X.founder }),
    () => makeFounder(db, { ...o, member: "member" }),
    () => closeTeam(db, o),
    () => editTeam(db, { ...o, name: "Changed", description: "Changed", open: true }),
    () => resetInvite(db, o),
    () => acceptAsk(db, { ...o, asker: "asker" }),
    () => declineAsk(db, { ...o, asker: "asker" }),
  ];
  for (const run of actions) await refused(run, "not_founder");
});

it("A removed member cannot come back with the old invite link", async () => {
  const X = await team("Closed door", false);
  await person("guest");
  const link = await invite(X.id);
  await join("guest", X.id, day(11), "guest-in", link);
  await remove(X.founder, "guest", X.id);
  await refused(async () => joinTeam(db, { actor: "guest", team: X.id, at: day(13), intent: "guest-back",
    expect: await expectOf(db, "guest", day(13)), invite: link }), "invite_invalid");
  await join("guest", X.id, day(14), "guest-invited-again", await invite(X.id));
});

it("An accepted request is a join under the timing rule", async () => {
  // Scenario: Ask, cancel and accept at once.
  const X = await team("Private", false);
  await person("asker");
  await ask("asker", X.id);
  expect(await rows("SELECT * FROM team_requests WHERE person = 'asker'"))
    .toEqual([{ person: "asker", team: X.id, asked_at: at, answer: null, answered_at: null }]);
  const cancel = { actor: "asker", team: X.id, at: day(11), intent: "cancel-ask" };
  await committed(cancel, "team_ask_cancelled", () => cancelAsk(db, cancel), X.id);
  expect(await rows("SELECT * FROM team_requests WHERE person = 'asker'")).toEqual([]);
  await ask("asker", X.id, day(12));
  const accepted = await accept(X.founder, "asker", X.id, day(13));
  expect(await membership("asker")).toMatchObject({ team: X.id, team_since: day(13), team_next: null, team_next_from: null });
  expect(await rows("SELECT answer, answered_at FROM team_requests WHERE person = 'asker'"))
    .toEqual([{ answer: "accepted", answered_at: day(13) }]);
  const saved = await state();
  expect(await acceptAsk(db, { actor: X.founder, asker: "asker", at: day(14), intent: `accept-asker-${day(13)}` })).toEqual(accepted);
  expect(await state()).toEqual(saved);

  await person("declined");
  await ask("declined", X.id);
  const decline = { actor: X.founder, asker: "declined", at: day(14), intent: "decline" };
  const declined = await committed(decline, "team_ask_declined", () => declineAsk(db, decline), X.id, day(14), "declined");
  const after = await state();
  expect(await declineAsk(db, { ...decline, at: day(15) })).toEqual(declined);
  expect(await state()).toEqual(after);
});

it("An accepted switch waits for the first of next month", async () => {
  const X = await team("Private", false);
  const Y = await team("Original");
  const Z = await team("Elsewhere");
  await person("switcher");
  await join("switcher", Y.id);
  await ask("switcher", X.id, day(19));
  await accept(X.founder, "switcher", X.id, day(20), M);
  expect(await membership("switcher")).toMatchObject({ team: Y.id, team_since: at, team_next: X.id, team_next_from: M });
  expect(await memberIds(Y.id, M - 1)).toContain("switcher");
  expect(await memberIds(X.id, M)).toContain("switcher");

  for (const mode of ["left", "removed", "return", "replace"] as const) {
    await person(mode);
    const original = mode === "return" ? X : Y;
    await join(mode, original.id, at, "initial", original === X ? await invite(X.id) : undefined);
    if (mode === "removed") await remove(Y.founder, mode, Y.id);
    else if (mode !== "replace") await leave(mode, original.id);
    if (mode === "replace" || mode === "return") await join(mode, Z.id, day(13), "earlier-booking", undefined, "team_booked", M);
    await ask(mode, X.id, day(14));
    await accept(X.founder, mode, X.id, day(20), mode === "return" ? day(20) : M);
    expect(await membership(mode)).toMatchObject(mode === "return"
      ? { team: X.id, team_since: day(20), team_next: null, team_next_from: null }
      : { team: mode === "replace" ? Y.id : null, team_next: X.id, team_next_from: M });
  }

  await person("due-asker");
  await join("due-asker", Y.id);
  await join("due-asker", Z.id, day(20), "due-booking", undefined, "team_booked", M);
  await ask("due-asker", X.id, day(21));
  const february = Date.UTC(2027, 1, 1) / 1000;
  await accept(X.founder, "due-asker", X.id, M + 20, february);
  expect(await membership("due-asker")).toMatchObject({ team: Z.id, team_since: M, team_next: X.id, team_next_from: february });

  // Role transfer does not withdraw requests, but acceptance rechecks the asker's new role.
  const F = await team("Future Founder");
  await person("promoted");
  await join("promoted", F.id);
  await ask("promoted", X.id, day(11));
  const promote = { actor: F.founder, member: "promoted", at: day(12), intent: "promote" };
  await committed(promote, "team_founder", () => makeFounder(db, promote), F.id, day(12), "promoted");
  await refused(() => acceptAsk(db, { actor: X.founder, asker: "promoted", at: day(20), intent: "cannot-accept" }), "asker_cannot_join");
  expect(await rows("SELECT answer FROM team_requests WHERE person = 'promoted' AND team = ?", X.id)).toEqual([{ answer: null }]);
});

it("Limits stop flooding", async () => {
  const teams: { id: string; founder: string }[] = [];
  for (const name of ["First", "Second", "Third", "Fourth"]) teams.push(await team(name, false));
  await person("asker");
  const firstAsk = await ask("asker", teams[0].id);
  const firstForm = { actor: "asker", team: teams[0].id, at, intent: `ask-${teams[0].id}-${at}` };
  const saved = await state();
  expect(await askToJoin(db, firstForm)).toEqual(firstAsk);
  expect(await state()).toEqual(saved);
  await refused(() => askToJoin(db, { ...firstForm, intent: "second-form" }), "request_exists");
  for (const t of teams.slice(1, 3)) await ask("asker", t.id);
  await refused(() => askToJoin(db, { ...firstForm, team: teams[3].id, intent: "fourth" }), "request_limit");
  const decline = { actor: teams[0].founder, asker: "asker", at: day(11), intent: "decline" };
  await committed(decline, "team_ask_declined", () => declineAsk(db, decline), teams[0].id, day(11), "asker");
  expect(await rows("SELECT answer, answered_at FROM team_requests WHERE person = 'asker' AND team = ?", teams[0].id))
    .toEqual([{ answer: "declined", answered_at: day(11) }]);
  await refused(() => askToJoin(db, { ...firstForm, at: M - 1, intent: "declined-again" }), "declined_this_month");
  await ask("asker", teams[0].id, M, "new-month");
  expect(await rows("SELECT answer, answered_at, asked_at FROM team_requests WHERE person = 'asker' AND team = ?", teams[0].id))
    .toEqual([{ answer: null, answered_at: null, asked_at: M }]);
  // A different, unconstrained person isolates the team's eligibility guards from the request limit.
  await person("visitor");
  const open = await team("Open");
  const closed = await team("Closed", false);
  const close = { actor: closed.founder, at, intent: "close" };
  await committed(close, "team_closed", () => closeTeam(db, close), closed.id);
  await db.exec("INSERT INTO teams (id, name) VALUES ('legacy', 'Legacy')");
  for (const [target, reason] of [[open.id, "not_open"], [closed.id, "closed"], ["legacy", "no_founder"]] as const)
    await refused(() => askToJoin(db, { actor: "visitor", team: target, at, intent: `ask-${target}` }), reason);
});

it("Requests end with the team or with another join", async () => {
  const X = await team("Private X", false);
  const Z = await team("Private Z", false);
  const W = await team("Public W");
  await person("asker");
  await ask("asker", X.id);
  await ask("asker", Z.id);
  const edit = { actor: X.founder, at: day(11), intent: "open", name: "Private X", description: "Now open", open: true };
  await committed(edit, "team_edited", () => editTeam(db, edit), X.id);
  expect(await rows("SELECT team, answer, answered_at FROM team_requests WHERE person = 'asker' ORDER BY team"))
    .toEqual([
      { team: X.id, answer: "opened", answered_at: day(11) },
      { team: Z.id, answer: null, answered_at: null },
    ]);
  await join("asker", W.id, day(12));
  expect(await rows("SELECT team, answer FROM team_requests WHERE person = 'asker'"))
    .toEqual([{ team: X.id, answer: "opened" }]);
  await person("waiting");
  await ask("waiting", Z.id);
  const close = { actor: Z.founder, at: day(13), intent: "close" };
  await committed(close, "team_closed", () => closeTeam(db, close), Z.id);
  expect(await rows("SELECT answer, answered_at FROM team_requests WHERE person = 'waiting'"))
    .toEqual([{ answer: "closed", answered_at: day(13) }]);
  await person("deleted-asker");
  const D = await team("Deletion Requests", false);
  await ask("deleted-asker", D.id);
  const before = await rows("SELECT * FROM events ORDER BY id");
  await deleteAccount(db, { person: "deleted-asker", at: day(14) });
  const after = await rows("SELECT * FROM events ORDER BY id");
  expect(after.slice(0, -1)).toEqual(before);
  expect(after.at(-1)).toMatchObject({ kind: "account", action: "deleted", person: "deleted-asker" });
  expect(await rows("SELECT * FROM team_requests WHERE person = 'deleted-asker'")).toEqual([]);
  const saved = await state();
  const result = await acceptAsk(db, { actor: D.founder, asker: "deleted-asker", at: day(15), intent: "late-accept" });
  expect(result.ok).toBe(false);
  if (!result.ok) expect(["no_request", "not_live"]).toContain(result.reason);
  expect(await state()).toEqual(saved);
});

it("Requests end with the team, the founder's change or another join", async () => {
  const X = await team("Waiting X", false);
  const Z = await team("Waiting Z", false);
  const D = await team("Answered", false);
  const publicTeam = await team("Public");
  const privateTeam = await team("Invited", false);
  const original = await team("Original");
  for (const mode of ["create", "join", "switch", "invite", "accept"] as const) {
    const actor = `request-${mode}`;
    await person(actor);
    if (mode === "switch") await join(actor, original.id);
    await ask(actor, D.id);
    const decline = { actor: D.founder, asker: actor, at: day(11), intent: `decline-${actor}` };
    await committed(decline, "team_ask_declined", () => declineAsk(db, decline), D.id, day(11), actor);
    await ask(actor, X.id, day(12));
    await ask(actor, Z.id, day(12));
    const answered = await rows("SELECT * FROM team_requests WHERE person = ? AND answer IS NOT NULL", actor);
    if (mode === "create") await create(actor, "New Team", true, day(13));
    if (mode === "join") await join(actor, publicTeam.id, day(13));
    if (mode === "switch") await join(actor, publicTeam.id, day(13), "switch-clears", undefined, "team_booked", M);
    if (mode === "invite") await join(actor, privateTeam.id, day(13), "invite-clears", await invite(privateTeam.id));
    if (mode === "accept") {
      await ask(actor, privateTeam.id, day(12));
      await accept(privateTeam.founder, actor, privateTeam.id, day(13));
      expect(await rows("SELECT answer FROM team_requests WHERE person = ? AND team = ?", actor, privateTeam.id))
        .toEqual([{ answer: "accepted" }]);
    }
    expect(await rows("SELECT * FROM team_requests WHERE person = ? AND answer IS NULL", actor)).toEqual([]);
    expect(await rows("SELECT * FROM team_requests WHERE person = ? AND team = ?", actor, D.id)).toEqual(answered);
  }

  // Handing on the role keeps requests with the team and keeps the new founder's requests elsewhere.
  const managed = await team("Managed", false);
  await person("new-founder");
  await join("new-founder", managed.id, at, "invite", await invite(managed.id));
  await ask("new-founder", X.id, day(11));
  await person("waiting-member");
  await ask("waiting-member", managed.id, day(11));
  const requests = await rows("SELECT * FROM team_requests ORDER BY person, team");
  const pass = { actor: managed.founder, member: "new-founder", at: day(12), intent: "pass-role" };
  await committed(pass, "team_founder", () => makeFounder(db, pass), managed.id, day(12), "new-founder");
  expect(await rows("SELECT * FROM team_requests ORDER BY person, team")).toEqual(requests);
  // Only the new founder can answer the inherited waiting list.
  await refused(() => acceptAsk(db, { actor: managed.founder, asker: "waiting-member", at: day(13), intent: "old-founder" }), "not_founder");
  await accept("new-founder", "waiting-member", managed.id, day(13));

  for (const mode of ["leave", "remove"] as const) {
    const member = `keep-${mode}`;
    await person(member);
    await join(member, original.id);
    await ask(member, X.id, day(11));
    const before = await rows("SELECT * FROM team_requests WHERE person = ?", member);
    if (mode === "leave") await leave(member, original.id);
    else await remove(original.founder, member, original.id);
    expect(await rows("SELECT * FROM team_requests WHERE person = ?", member)).toEqual(before);
  }

  const sole = await team("Deleted Founder", false);
  await person("waiting-for-deleted");
  await ask("waiting-for-deleted", sole.id);
  const before = await rows("SELECT * FROM events ORDER BY id");
  await deleteAccount(db, { person: sole.founder, at: day(14) });
  const after = await rows("SELECT * FROM events ORDER BY id");
  expect(after.slice(0, -1)).toEqual(before);
  expect(after.at(-1)).toMatchObject({ kind: "account", action: "deleted", person: sole.founder });
  expect(await rows("SELECT answer, answered_at FROM team_requests WHERE team = ?", sole.id))
    .toEqual([{ answer: "closed", answered_at: day(14) }]);
});

it("Only the founder answers", async () => {
  const X = await team("Private", false);
  await person("member");
  await join("member", X.id, at, "invite", await invite(X.id));
  await person("asker");
  await ask("asker", X.id);
  const o = { actor: "member", asker: "asker", at: day(11), intent: "answer" };
  await refused(() => acceptAsk(db, o), "not_founder");
  await refused(() => declineAsk(db, o), "not_founder");
});

it("Deleting a sole founder", async () => {
  const requests = await team("Requests", false);
  await awardReaders();
  await ask("reader-a", requests.id);
  const decline = { actor: requests.founder, asker: "reader-a", at: at + 1, intent: "decline" };
  await committed(decline, "team_ask_declined", () => declineAsk(db, decline), requests.id, at + 1, "reader-a");
  const founded = await create("reader-a", "Past Credit", false, at + 2);
  await readingAward("past", at + 3);
  const credit = await rows("SELECT * FROM ledger ORDER BY id");
  await person("waiting");
  await ask("waiting", founded, at + 4);
  const holding = await team("Holding");
  await join("reader-b", holding.id, at + 4);
  await join("reader-b", founded, at + 5, "incoming", await invite(founded), "team_booked", M);
  const before = await rows("SELECT * FROM events ORDER BY id");
  const deletion = await deleteAccount(db, { person: "reader-a", at: day(12) });
  const after = await rows("SELECT * FROM events ORDER BY id");
  expect(after.slice(0, -1)).toEqual(before);
  expect(after.at(-1)).toMatchObject({ id: deletion.id, at: day(12), kind: "account", action: "deleted", idem_key: "delete:reader-a", person: "reader-a", team: founded });
  expect(await rows("SELECT closed_at, invite FROM teams WHERE id = ?", founded)).toEqual([{ closed_at: day(12), invite: null }]);
  expect(await rows("SELECT answer, answered_at FROM team_requests WHERE person = 'waiting'"))
    .toEqual([{ answer: "closed", answered_at: day(12) }]);
  expect(await rows("SELECT * FROM ledger ORDER BY id")).toEqual(credit);
  expect(credit).toContainEqual(expect.objectContaining({ person: "reader-a", team: founded }));
  expect(await roster(db, founded, day(13))).toEqual([]);
  expect(await membership("reader-b")).toMatchObject({ team: holding.id, team_next: null, team_next_from: null });
  expect(await membership("reader-a")).toEqual({ team: null, team_next: null, team_next_from: null, team_since: null, left_team: null, left_at: null });
  expect(await rows("SELECT * FROM team_requests WHERE person = 'reader-a'")).toEqual([]);
  const saved = await state();
  expect(await deleteAccount(db, { person: "reader-a", at: day(14) })).toEqual(deletion);
  expect(await state()).toEqual(saved);

  // Deletion must clear populated departure and booking fields as well as a live membership.
  const A = await team("Alpha");
  const B = await team("Beta");
  await person("departed");
  await join("departed", A.id);
  await leave("departed", A.id);
  await join("departed", B.id, day(13), "book-after-leave", undefined, "team_booked", M);
  await ask("departed", requests.id, day(14));
  await deleteAccount(db, { person: "departed", at: day(15) });
  expect(await membership("departed")).toEqual({ team: null, team_next: null, team_next_from: null, team_since: null, left_team: null, left_at: null });
  expect(await rows("SELECT * FROM team_requests WHERE person = 'departed'")).toEqual([]);

  // Both transaction orders of deletion versus Join and Accept, without assuming a scheduler order.
  for (const operation of ["join", "accept"] as const) {
    for (const deleteFirst of [true, false]) {
      const actor = `${operation}-${deleteFirst ? "deleted-first" : "joined-first"}`;
      await person(actor);
      if (operation === "accept") await ask(actor, requests.id, day(16));
      const form = { actor, team: A.id, at: day(17), intent: "race", expect: await expectOf(db, actor, day(17)) };
      const answer = { actor: requests.founder, asker: actor, at: day(17), intent: `race-${actor}` };
      const run = () => operation === "join" ? joinTeam(db, form) : acceptAsk(db, answer);
      if (deleteFirst) {
        const receipt = await deleteAccount(db, { person: actor, at: day(17) });
        const before = await state();
        const result = await run();
        expect(result.ok).toBe(false);
        if (!result.ok) expect(operation === "join" ? ["not_live"] : ["not_live", "no_request"]).toContain(result.reason);
        expect(await state()).toEqual(before);
        expect(await deleteAccount(db, { person: actor, at: day(18) })).toEqual(receipt);
        expect(await state()).toEqual(before);
      } else {
        const firstReceipt = await committed(operation === "join" ? form : answer,
          operation === "join" ? "team_joined" : "team_ask_accepted", run,
          operation === "join" ? A.id : requests.id, day(17), operation === "join" ? null : actor);
        const receipt = await deleteAccount(db, { person: actor, at: day(18) });
        const before = await state();
        expect(await deleteAccount(db, { person: actor, at: day(19) })).toEqual(receipt);
        expect(await state()).toEqual(before);
        // An already committed intent still returns its original receipt after deletion.
        expect(await run()).toEqual(firstReceipt);
        expect(await state()).toEqual(before);
      }
      expect(await membership(actor)).toEqual({ team: null, team_next: null, team_next_from: null, team_since: null, left_team: null, left_at: null });
      expect(await rows("SELECT * FROM team_requests WHERE person = ?", actor)).toEqual([]);
      expect(await memberIds(operation === "join" ? A.id : requests.id, day(19))).not.toContain(actor);
    }
  }
});

it("Team reads use the people team indexes when most people have no team, after ANALYZE", async () => {
  const A = await team("Index Check");
  await db.batch(Array.from({ length: 6 }, (_, i) => db.prepare("INSERT INTO people (id, joined_at, team, team_since) VALUES (?, 0, ?, ?)")
    .bind(`member-${i}`, A.id, at)));
  await db.batch(Array.from({ length: 400 }, (_, i) => db.prepare("INSERT INTO people (id, joined_at) VALUES (?, 0)").bind(`loner-${i}`)));
  await db.exec("ANALYZE");
  const reads: { query: string; values: unknown[] }[] = [];
  const prepare = db.prepare.bind(db);
  const spy = vi.spyOn(db, "prepare").mockImplementation((query: string) => {
    const statement = prepare(query), bind = statement.bind.bind(statement), read = { query, values: [] as unknown[] };
    reads.push(read);
    statement.bind = (...values: unknown[]) => { read.values = values; return bind(...values); };
    return statement;
  });
  try {
    expect(await memberIds(A.id, at)).toHaveLength(7);
    expect(await foundedTeamWithMembers(db, A.founder, at)).toMatchObject({ id: A.id });
  } finally { spy.mockRestore(); }
  expect(reads.length).toBeGreaterThanOrEqual(2);
  for (const { query, values } of reads) {
    const plan = (await db.prepare(`EXPLAIN QUERY PLAN ${query}`).bind(...values).all()).results.map(row => String(row.detail));
    expect(plan.filter(detail => /^SCAN (people|other|p)\b/.test(detail)), plan.join("\n")).toEqual([]);
    expect(plan.some(detail => detail.includes("people_team"))).toBe(true);
  }
});

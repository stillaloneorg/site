import { reservedHandles } from "../accounts/handle";
import { randomId } from "../accounts/session";
import { effectiveTeam } from "../desk/people";
import { write } from "../desk/write";

export { foundedTeamWithMembers } from "../desk/people";

export type Refusal = "not_live" | "unknown_team" | "closed" | "no_founder" | "not_open"
  | "invite_invalid" | "stale" | "has_team" | "left_this_month" | "no_booking"
  | "no_team" | "already_member" | "has_booking" | "not_member" | "not_founder"
  | "founder_with_members" | "sole_founder" | "name_invalid" | "name_reserved"
  | "description_invalid" | "name_taken" | "request_exists" | "request_limit"
  | "declined_this_month" | "no_request" | "asker_cannot_join" | "unavailable";
export type Done = {
  ok: true; action: string; receipt: { id: number; at: number }; team: string; n: number;
};
export type Result = Done | { ok: false; reason: Refusal };
type Options = { actor: string; at: number; intent: string };
type TeamOptions = Options & { team: string };
type NameOptions = Options & { name: string; description: string; open: boolean };
type Rule = { condition: Sql; reason: Refusal };

// Fragments contain only SQL written here; all request values remain bound parameters.
type Sql = { text: string; values: (string | number | null)[] };
const raw = (text: string): Sql => ({ text, values: [] });
function sql(parts: TemplateStringsArray, ...values: (Sql | string | number | null)[]): Sql {
  const result = raw(parts[0]);
  values.forEach((value, index) => {
    const fragment = typeof value === "object" && value !== null ? value : { text: "?", values: [value] };
    result.text += fragment.text + parts[index + 1];
    result.values.push(...fragment.values);
  });
  return result;
}
function prepare(db: D1Database, query: Sql) {
  // Repeated values share a numbered parameter, keeping even the full guard small.
  const values: Sql["values"] = [];
  let index = 0;
  const text = query.text.replace(/\?/g, () => {
    const value = query.values[index++];
    let position = values.indexOf(value);
    if (position === -1) position = values.push(value) - 1;
    return `?${position + 1}`;
  });
  return db.prepare(text).bind(...values);
}
function all(conditions: Sql[]) {
  return conditions.reduce((left, right) => sql`${left} AND (${right})`, raw("1"));
}
const rule = (reason: Refusal, condition: Sql): Rule => ({ reason, condition });
function month(at: number, offset = 0) {
  const date = new Date(at * 1000);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + offset, 1) / 1000;
}
function effective(alias: string, at: number) {
  return { text: effectiveTeam("?").replaceAll("p.", `${alias}.`), values: [at] };
}
function booking(alias: string, at: number) {
  return sql`COALESCE(${raw(alias)}.team_next_from > ${at}, 0)`;
}
function expectation(at: number) {
  // JSON arrays distinguish nulls and arbitrary legacy ids without delimiter collisions.
  return sql`json_array(${effective("p", at)},
    CASE WHEN ${booking("p", at)} THEN p.team_next END,
    CASE WHEN ${booking("p", at)} THEN p.team_next_from END)`;
}
export async function expectOf(db: D1Database, person: string, at: number): Promise<string> {
  const row = await prepare(db, sql`SELECT ${expectation(at)} AS value FROM people p WHERE p.id = ${person}`)
    .first<{ value: string }>();
  return row?.value ?? "[null,null,null]";
}

function members(team: Sql, person: Sql, at: number) {
  return sql`EXISTS (SELECT 1 FROM people AS other WHERE other.deleted_at IS NULL
    AND other.id != ${person} AND ((other.team = ${team}
      AND (other.team_next_from IS NULL OR other.team_next_from > ${at}))
      OR (other.team_next = ${team} AND other.team_next_from <= ${at})))`;
}
export async function roster(db: D1Database, team: string, at: number) {
  const { results } = await prepare(db, sql`SELECT id, handle, project,
    CASE WHEN team_next = ${team} AND team_next_from <= ${at} THEN team_next_from ELSE team_since END AS since
    FROM people WHERE deleted_at IS NULL
      AND ((team = ${team} AND (team_next_from IS NULL OR team_next_from > ${at}))
        OR (team_next = ${team} AND team_next_from <= ${at}))
    ORDER BY since, id LIMIT 201`).all<{ id: string; handle: string | null; project: number; since: number | null }>();
  return results;
}
export async function currentTeam(db: D1Database, person: string, at = Math.floor(Date.now() / 1000)): Promise<
  { status: "none" | "unavailable" } | { status: "member"; id: string; name: string; url: string }
> {
  try {
    const team = await prepare(db, sql`SELECT t.id, t.name FROM people p
      JOIN teams t ON t.id = ${effective("p", at)} WHERE p.id = ${person} AND p.deleted_at IS NULL`)
      .first<{ id: string; name: string }>();
    return team ? { status: "member", ...team, url: `/team/${team.id}` } : { status: "none" };
  } catch {
    return { status: "unavailable" };
  }
}

function context(o: Options, target: Sql, other: string | null = null) {
  return sql`FROM (SELECT 1) AS one LEFT JOIN people p ON p.id = ${o.actor}
    LEFT JOIN teams t ON t.id = ${target}
    LEFT JOIN people m ON m.id = ${other}
    LEFT JOIN team_requests r ON r.person = ${other ?? o.actor} AND r.team = t.id`;
}
const live = (alias = "p") => rule("not_live", sql`${raw(alias)}.id IS NOT NULL AND ${raw(alias)}.deleted_at IS NULL`);
function teamRules() {
  return [rule("unknown_team", raw("t.id IS NOT NULL")), rule("closed", raw("t.closed_at IS NULL")),
    rule("no_founder", raw("t.founder IS NOT NULL"))];
}
function founderRules() {
  return [live(), rule("not_founder", raw("t.founder = p.id")), rule("closed", raw("t.closed_at IS NULL"))];
}
function returning(alias: string, at: number) {
  return sql`${effective(alias, at)} IS NULL AND ${raw(alias)}.left_at >= ${month(at)}
    AND ${raw(alias)}.left_team = t.id`;
}
function joinable(alias: string, at: number, asking = false): Rule[] {
  const person = raw(alias);
  const current = effective(alias, at);
  const founder = sql`EXISTS (SELECT 1 FROM teams own WHERE own.id = ${current}
    AND own.founder = ${person}.id AND own.closed_at IS NULL)`;
  return [rule("already_member", sql`${current} IS NOT t.id`),
    rule("has_booking", sql`NOT ${booking(alias, at)} OR (
      (${person}.team_next IS NOT t.id OR ${asking ? raw("0") : returning(alias, at)})
      AND (${current} IS NOT NULL OR ${person}.left_at >= ${month(at)}))`),
    rule("founder_with_members", sql`NOT (${founder} AND ${members(current, sql`${person}.id`, at)})`),
    rule("sole_founder", sql`NOT ${founder}`)];
}
function immediate(alias: string, at: number) {
  return sql`${effective(alias, at)} IS NULL AND (
    (NOT ${booking(alias, at)} AND (${raw(alias)}.left_at IS NULL OR ${raw(alias)}.left_at < ${month(at)}))
    OR (${returning(alias, at)}))`;
}
function eventExists(key: string) {
  return sql`EXISTS (SELECT 1 FROM events WHERE kind = 'account' AND idem_key = ${key})`;
}
async function earlier(db: D1Database, key: string): Promise<Done | null> {
  const event = await prepare(db, sql`SELECT id, at, action, team, n FROM events
    WHERE kind = 'account' AND idem_key = ${key}`)
    .first<{ id: number; at: number; action: string; team: string; n: number }>();
  return event ? { ok: true, action: event.action, team: event.team, n: event.n,
    receipt: { id: event.id, at: event.at } } : null;
}

type Change = {
  from: Sql; rules: Rule[]; team: Sql; action: Sql; n?: Sql; other?: string;
  changes: (exists: Sql) => Sql[];
};
async function commit(db: D1Database, o: Options, change: Change, collision?: () => Promise<Result>): Promise<Result> {
  const key = `team:${o.actor}:${o.intent}`;
  const exists = eventExists(key);
  // Copy due bookings only after the event guard succeeds, for everyone this write touches.
  const copy = sql`UPDATE people SET team = team_next, team_since = team_next_from,
    team_next = NULL, team_next_from = NULL
    WHERE id IN (${o.actor}, ${change.other ?? o.actor}) AND team_next_from <= ${o.at} AND ${exists}`;
  try {
    await write(db, "account", key, [
      prepare(db, sql`INSERT INTO events (at, kind, action, idem_key, person, team, ref, n)
        SELECT ${o.at}, 'account', ${change.action},
          (SELECT ${key} WHERE ${all(change.rules.map(r => r.condition))}),
          ${o.actor}, ${change.team}, ${change.other ?? null}, ${change.n ?? sql`${o.at}`}
        ${change.from} RETURNING id, at`),
      prepare(db, copy),
      ...change.changes(exists).map(query => prepare(db, query)),
    ]);
    return (await earlier(db, key))!;
  } catch {
    const retried = await earlier(db, key);
    if (retried) return retried;
    // The same ordered predicates explain a failed guard, with no SQL error text exposed.
    const cases = change.rules.reduce((query, r) => sql`${query}
      WHEN NOT COALESCE((${r.condition}), 0) THEN ${r.reason}`, raw("CASE"));
    const reason = await prepare(db, sql`SELECT ${cases} ELSE NULL END AS reason ${change.from}`)
      .first<string | null>("reason");
    if (reason) return { ok: false, reason: reason as Refusal };
    if (collision) return collision();
    return { ok: false, reason: "unavailable" };
  }
}

function teamName(name: string): { name: string; key: string } | Refusal {
  if (/[\p{Cc}\p{Cf}]/u.test(name)) return "name_invalid";
  const trimmed = name.trim().replace(/\s+/gu, " ");
  if ([...trimmed].length < 2 || [...trimmed].length > 30) return "name_invalid";
  const key = trimmed.normalize("NFKC").toLowerCase().replace(/\s+/gu, " ").trim();
  const impersonation = reservedHandles.filter(handle =>
    ["admin", "staff", "moderator", "stillalone", "formervolunteer"].includes(handle.replaceAll("_", "")));
  if (impersonation.some(handle => handle.replaceAll("_", "") === key.replace(/[ _-]/g, ""))) return "name_reserved";
  return { name: trimmed, key };
}
function validDescription(description: string) {
  return [...description].length <= 100 && !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(description);
}
function randomTeamId(slug = "team") {
  const alphabet = "abcdefghijklmnopqrstuvwxyz0123456789";
  // Rejection sampling avoids bias from reducing an arbitrary byte modulo 36.
  let suffix = "";
  while (suffix.length < 4) {
    const bytes = crypto.getRandomValues(new Uint8Array(4));
    for (const byte of bytes) if (byte < 252 && suffix.length < 4) suffix += alphabet[byte % 36];
  }
  return slug + "-" + suffix;
}
async function nameTaken(db: D1Database, key: string, except: string | null = null) {
  return !!await prepare(db, sql`SELECT id FROM teams WHERE name_key = ${key} AND id IS NOT ${except} LIMIT 1`).first();
}
function clearRequests(person: string, exists: Sql) {
  return sql`DELETE FROM team_requests WHERE person = ${person} AND answer IS NULL AND ${exists}`;
}
export async function createTeam(db: D1Database, o: NameOptions): Promise<Result> {
  const saved = await earlier(db, `team:${o.actor}:${o.intent}`);
  if (saved) return saved;
  const input = teamName(o.name);
  if (typeof input === "string") return { ok: false, reason: input };
  if (!validDescription(o.description)) return { ok: false, reason: "description_invalid" };
  const slug = input.key.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30).replace(/-$/, "");
  const occupied = slug && await prepare(db, sql`SELECT id FROM teams WHERE id = ${slug}`).first();
  const id = !slug || occupied ? randomTeamId(slug || "team") : slug;
  const attempt = (id: string, retry: boolean): Promise<Result> => commit(db, o, {
    from: context(o, sql`${id}`), team: sql`${id}`, action: raw("'team_created'"),
    rules: [live(), rule("has_team", sql`${effective("p", o.at)} IS NULL AND NOT ${booking("p", o.at)}`),
      rule("left_this_month", sql`p.left_at IS NULL OR p.left_at < ${month(o.at)}`)],
    changes: exists => [
      sql`INSERT INTO teams (id, name, name_key, description, founder, open, invite, created_at)
        SELECT ${id}, ${input.name}, ${input.key}, ${o.description.trim()}, ${o.actor}, ${o.open ? 1 : 0}, ${randomId(16)}, ${o.at}
        WHERE ${exists}`,
      sql`UPDATE people SET team = ${id}, team_since = ${o.at}, team_next = NULL, team_next_from = NULL
        WHERE id = ${o.actor} AND ${exists}`,
      clearRequests(o.actor, exists),
    ],
  }, async () => {
    if (await nameTaken(db, input.key)) return { ok: false, reason: "name_taken" };
    if (retry && await prepare(db, sql`SELECT id FROM teams WHERE id = ${id}`).first()) return attempt(randomTeamId(slug || "team"), false);
    return { ok: false, reason: "unavailable" };
  });
  return attempt(id, true);
}

function joinChange(person: string, at: number, exists: Sql, key: string) {
  // The event keeps the decision made before copying a due booking.
  const now = sql`(SELECT n = ${at} FROM events WHERE kind = 'account' AND idem_key = ${key})`;
  const team = sql`(SELECT team FROM events WHERE kind = 'account' AND idem_key = ${key})`;
  return sql`UPDATE people SET team = CASE WHEN ${now} THEN ${team} ELSE team END,
    team_since = CASE WHEN ${now} THEN ${at} ELSE team_since END,
    team_next = CASE WHEN ${now} THEN NULL ELSE ${team} END,
    team_next_from = CASE WHEN ${now} THEN NULL ELSE ${month(at, 1)} END
    WHERE id = ${person} AND ${exists}`;
}
export function joinTeam(db: D1Database, o: TeamOptions & { expect: string; invite?: string }): Promise<Result> {
  return commit(db, o, {
    from: context(o, sql`${o.team}`), team: raw("t.id"),
    action: sql`CASE WHEN ${immediate("p", o.at)} THEN 'team_joined' ELSE 'team_booked' END`,
    n: sql`CASE WHEN ${immediate("p", o.at)} THEN ${o.at} ELSE ${month(o.at, 1)} END`,
    rules: [live(), ...teamRules(),
      rule(o.invite === undefined ? "not_open" : "invite_invalid", o.invite === undefined ? raw("t.open = 1") : sql`t.invite = ${o.invite}`),
      rule("stale", sql`${expectation(o.at)} = ${o.expect}`), ...joinable("p", o.at)],
    changes: exists => [joinChange(o.actor, o.at, exists, `team:${o.actor}:${o.intent}`), clearRequests(o.actor, exists)],
  });
}
export function cancelMove(db: D1Database, o: Options & { expect: string }): Promise<Result> {
  return commit(db, o, {
    from: context(o, raw("p.team_next")), team: raw("t.id"), action: raw("'team_cancelled'"),
    rules: [live(), rule("stale", sql`${expectation(o.at)} = ${o.expect}`), rule("no_booking", booking("p", o.at))],
    changes: exists => [sql`UPDATE people SET team_next = NULL, team_next_from = NULL WHERE id = ${o.actor} AND ${exists}`],
  });
}
function depart(person: string, team: Sql, at: number, exists: Sql) {
  return sql`UPDATE people SET team = NULL, left_team = ${team}, left_at = ${at}
    WHERE id = ${person} AND ${exists}`;
}
function closeChanges(o: Options, exists: Sql) {
  const team = sql`(SELECT team FROM events WHERE kind = 'account' AND idem_key = ${`team:${o.actor}:${o.intent}`})`;
  return [sql`UPDATE teams SET closed_at = ${o.at}, invite = NULL WHERE id = ${team} AND ${exists}`,
    sql`UPDATE people SET team_next = NULL, team_next_from = NULL
      WHERE team_next = ${team} AND team_next_from > ${o.at} AND ${exists}`,
    depart(o.actor, team, o.at, exists),
    sql`UPDATE team_requests SET answer = 'closed', answered_at = ${o.at}
      WHERE team = ${team} AND answer IS NULL AND ${exists}`];
}
export function closeTeam(db: D1Database, o: Options): Promise<Result> {
  return commit(db, o, { from: context(o, effective("p", o.at)), team: raw("t.id"), action: raw("'team_closed'"),
    rules: [...founderRules(), rule("founder_with_members", sql`NOT ${members(raw("t.id"), raw("p.id"), o.at)}`)],
    changes: exists => closeChanges(o, exists) });
}
export async function leaveTeam(db: D1Database, o: Options): Promise<Result> {
  // Select the sole-founder variant in SQL; its guard and closure stay in one batch.
  const key = `team:${o.actor}:${o.intent}`;
  const team = sql`(SELECT team FROM events WHERE kind = 'account' AND idem_key = ${key})`;
  const closed = sql`EXISTS (SELECT 1 FROM events WHERE kind = 'account' AND idem_key = ${key} AND action = 'team_closed')`;
  return commit(db, o, { from: context(o, effective("p", o.at)), team: raw("t.id"),
    action: raw("CASE WHEN t.founder = p.id THEN 'team_closed' ELSE 'team_left' END"),
    rules: [live(), rule("no_team", raw("t.id IS NOT NULL")), rule("closed", raw("t.closed_at IS NULL")),
      rule("founder_with_members", sql`t.founder IS NOT p.id OR NOT ${members(raw("t.id"), raw("p.id"), o.at)}`)],
    changes: exists => [
      sql`UPDATE teams SET closed_at = ${o.at}, invite = NULL WHERE id = ${team} AND ${exists} AND ${closed}`,
      sql`UPDATE people SET team_next = NULL, team_next_from = NULL
        WHERE team_next = ${team} AND team_next_from > ${o.at} AND ${exists} AND ${closed}`,
      depart(o.actor, team, o.at, exists),
      sql`UPDATE team_requests SET answer = 'closed', answered_at = ${o.at}
        WHERE team = ${team} AND answer IS NULL AND ${exists} AND ${closed}`,
    ],
  });
}
export function removeMember(db: D1Database, o: Options & { member: string }): Promise<Result> {
  const team = sql`(SELECT team FROM events WHERE kind = 'account' AND idem_key = ${`team:${o.actor}:${o.intent}`})`;
  return commit(db, o, { from: context(o, effective("p", o.at), o.member), team: raw("t.id"), other: o.member,
    action: raw("'team_removed'"), rules: [...founderRules(), live("m"),
      rule("not_member", sql`${effective("m", o.at)} = t.id AND m.id != t.founder`)],
    // A new invite too: the removed member may hold the old link, and it would let them back in at once.
    changes: exists => [depart(o.member, team, o.at, exists),
      sql`UPDATE teams SET invite = ${randomId(16)} WHERE id = ${team} AND ${exists}`] });
}
export function makeFounder(db: D1Database, o: Options & { member: string }): Promise<Result> {
  return commit(db, o, { from: context(o, effective("p", o.at), o.member), team: raw("t.id"), other: o.member,
    action: raw("'team_founder'"), rules: [...founderRules(), live("m"),
      rule("not_member", sql`${effective("m", o.at)} = t.id AND m.id != t.founder`),
      rule("has_booking", sql`NOT ${booking("m", o.at)}`)],
    changes: exists => [sql`UPDATE teams SET founder = ${o.member}
      WHERE id = (SELECT team FROM events WHERE kind = 'account' AND idem_key = ${`team:${o.actor}:${o.intent}`}) AND ${exists}`] });
}
export async function editTeam(db: D1Database, o: Options & Partial<NameOptions>): Promise<Result> {
  const saved = await earlier(db, `team:${o.actor}:${o.intent}`);
  if (saved) return saved;
  const input = o.name === undefined ? null : teamName(o.name);
  if (typeof input === "string") return { ok: false, reason: input };
  if (o.description !== undefined && !validDescription(o.description)) return { ok: false, reason: "description_invalid" };
  const team = sql`(SELECT team FROM events WHERE kind = 'account' AND idem_key = ${`team:${o.actor}:${o.intent}`})`;
  return commit(db, o, { from: context(o, effective("p", o.at)), team: raw("t.id"), action: raw("'team_edited'"), rules: founderRules(),
    changes: exists => [sql`UPDATE teams SET name = COALESCE(${input?.name ?? null}, name),
      name_key = COALESCE(${input?.key ?? null}, name_key), description = COALESCE(${o.description?.trim() ?? null}, description),
      open = COALESCE(${o.open === undefined ? null : o.open ? 1 : 0}, open)
      WHERE id = ${team} AND ${exists}`,
    sql`UPDATE team_requests SET answer = 'opened', answered_at = ${o.at}
      WHERE team = ${team} AND answer IS NULL AND ${o.open === true ? 1 : 0} = 1 AND ${exists}`],
  }, async () => {
    const current = await currentTeam(db, o.actor, o.at);
    return { ok: false, reason: input && await nameTaken(db, input.key, current.status === "member" ? current.id : null) ? "name_taken" : "unavailable" };
  });
}
export function resetInvite(db: D1Database, o: Options): Promise<Result> {
  return commit(db, o, { from: context(o, effective("p", o.at)), team: raw("t.id"), action: raw("'team_invite_reset'"), rules: founderRules(),
    changes: exists => [sql`UPDATE teams SET invite = ${randomId(16)}
      WHERE id = (SELECT team FROM events WHERE kind = 'account' AND idem_key = ${`team:${o.actor}:${o.intent}`}) AND ${exists}`] });
}

export function askToJoin(db: D1Database, o: TeamOptions): Promise<Result> {
  return commit(db, o, { from: context(o, sql`${o.team}`), team: raw("t.id"), action: raw("'team_asked'"),
    rules: [live(), ...teamRules(), rule("not_open", raw("t.open = 0")), ...joinable("p", o.at, true),
      rule("request_exists", raw("r.person IS NULL OR r.answer IS NOT NULL")),
      rule("declined_this_month", sql`r.answer IS NOT 'declined' OR r.answered_at < ${month(o.at)}`),
      rule("request_limit", sql`(SELECT COUNT(*) FROM (SELECT 1 FROM team_requests
        WHERE person = ${o.actor} AND answer IS NULL LIMIT 3)) < 3`)],
    changes: exists => [sql`INSERT INTO team_requests (person, team, asked_at, answer, answered_at)
      SELECT ${o.actor}, ${o.team}, ${o.at}, NULL, NULL WHERE ${exists}
      ON CONFLICT(person, team) DO UPDATE SET asked_at = excluded.asked_at, answer = NULL, answered_at = NULL`],
  });
}
export function cancelAsk(db: D1Database, o: TeamOptions): Promise<Result> {
  return commit(db, o, { from: context(o, sql`${o.team}`), team: raw("t.id"), action: raw("'team_ask_cancelled'"),
    rules: [live(), rule("no_request", raw("r.person IS NOT NULL AND r.answer IS NULL"))],
    changes: exists => [sql`DELETE FROM team_requests WHERE person = ${o.actor} AND team = ${o.team} AND answer IS NULL AND ${exists}`] });
}
export function acceptAsk(db: D1Database, o: Options & { asker: string }): Promise<Result> {
  return commit(db, o, { from: context(o, effective("p", o.at), o.asker), team: raw("t.id"), other: o.asker,
    action: raw("'team_ask_accepted'"), n: sql`CASE WHEN ${immediate("m", o.at)} THEN ${o.at} ELSE ${month(o.at, 1)} END`,
    rules: [...founderRules(), live("m"), rule("no_request", raw("r.person IS NOT NULL AND r.answer IS NULL")),
      ...joinable("m", o.at).map(r => ({ ...r, reason: "asker_cannot_join" as const }))],
    changes: exists => [joinChange(o.asker, o.at, exists, `team:${o.actor}:${o.intent}`),
      sql`UPDATE team_requests SET answer = 'accepted', answered_at = ${o.at}
        WHERE person = ${o.asker} AND team = (SELECT team FROM events WHERE kind = 'account' AND idem_key = ${`team:${o.actor}:${o.intent}`})
          AND answer IS NULL AND ${exists}`,
      clearRequests(o.asker, exists)],
  });
}
export function declineAsk(db: D1Database, o: Options & { asker: string }): Promise<Result> {
  return commit(db, o, { from: context(o, effective("p", o.at), o.asker), team: raw("t.id"), other: o.asker,
    action: raw("'team_ask_declined'"), rules: [...founderRules(), live("m"), rule("no_request", raw("r.person IS NOT NULL AND r.answer IS NULL"))],
    changes: exists => [sql`UPDATE team_requests SET answer = 'declined', answered_at = ${o.at}
      WHERE person = ${o.asker} AND team = (SELECT team FROM events WHERE kind = 'account' AND idem_key = ${`team:${o.actor}:${o.intent}`})
        AND answer IS NULL AND ${exists}`] });
}

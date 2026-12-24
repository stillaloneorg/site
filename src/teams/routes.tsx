import { Hono, type Context } from "hono";
import { html } from "hono/html";
import type { Child } from "hono/jsx";
import { postGuards } from "../accounts/routes";
import { shellUser, now, readCookie, requirePerson, writeCookie, type AccountEnv } from "../accounts/session";
import { cookieTheme, Shell } from "../design/shell";
import { effectiveTeam } from "../desk/people";
import { notFoundHandler } from "../pages/routes";
import { indexWithWork } from "../discovery/indexing";
import { buildBoards, placing, readBoards } from "../rankings/board";
import {
  acceptAsk, askToJoin, cancelAsk, cancelMove, closeTeam, createTeam, currentTeam, declineAsk, editTeam,
  expectOf, foundedTeamWithMembers, joinTeam, leaveTeam, makeFounder, removeMember, resetInvite, roster,
  type Refusal, type Result,
} from "./membership";
import {
  dateWords, gap, Invite, monthStart, PublicTeam, TeamTab, validTeam, validToken,
  type PersonState, type RequestRow, type Team, type TeamModel, type Waiting,
} from "./views";

type Ctx = Context<AccountEnv>;
export const teams = new Hono<AccountEnv>();

async function optional<T>(read: () => Promise<T>): Promise<T | null> {
  try { return await read(); } catch { return null; }
}
function teamRow(db: D1Database, id: string) {
  return db.prepare("SELECT * FROM teams WHERE id = ?").bind(id).first<Team>();
}
async function personState(c: Ctx, at: number) {
  if (!c.var.person) return null;
  return c.env.DB.prepare(`SELECT id, ${effectiveTeam("?2")} AS effective,
    team_next, team_next_from, left_team, left_at FROM people p WHERE id = ?1 AND deleted_at IS NULL`)
    .bind(c.var.person.id, at).first<PersonState>();
}
function backTo(value: string) {
  return value === "/account/team" || value === "/join" || (value.startsWith("/team/") && validTeam(value.slice(6)))
    ? value : "/account/team";
}
async function load(c: Ctx, target?: Team | null): Promise<TeamModel> {
  const db = c.env.DB, at = now(), sessionPerson = c.var.person;
  const person = await optional(() => personState(c, at));
  const ownTeam = sessionPerson ? await currentTeam(db, sessionPerson.id, at) : { status: "none" as const };
  const own = ownTeam.status === "member" ? await teamRow(db, ownTeam.id) : null;
  const team = target === undefined ? own : target;
  const kept = await readBoards(db, at);
  const month = kept ? buildBoards(kept, { view: "teams", period: "month", collection: null })[0].ranking : null;
  const all = kept ? buildBoards(kept, { view: "teams", period: "all", collection: null })[0].ranking : null;
  const places = team ? {
    month: await placing(db, { team: team.id, period: "month", collection: null, at, kept }),
    all: await placing(db, { team: team.id, period: "all", collection: null, at, kept }),
  } : null;
  const members = team ? await optional(() => roster(db, team.id, at)) : null;
  const founderWithMembers = own?.founder === person?.id ? await optional(async () => !!await foundedTeamWithMembers(db, person!.id, at)) : false;
  const requests = sessionPerson ? await optional(async () => (await db.prepare(`SELECT r.team, t.name, r.asked_at, r.answer, r.answered_at
    FROM team_requests r JOIN teams t ON t.id = r.team WHERE r.person = ?1 AND (r.answer IS NULL OR (r.answer = 'declined' AND r.answered_at >= ?2)) ORDER BY r.asked_at, r.team`)
    .bind(sessionPerson.id, monthStart(at)).all<RequestRow>()).results) : [];
  const waiting = team && team.founder === person?.id && !team.open && c.req.path.startsWith("/account/team")
    ? await optional(async () => (await db.prepare(`SELECT p.id, p.handle, r.asked_at FROM team_requests r
      JOIN people p ON p.id = r.person WHERE r.team = ? AND r.answer IS NULL AND p.deleted_at IS NULL
      ORDER BY r.asked_at, r.person LIMIT 51`).bind(team.id).all<Waiting>()).results) : [];
  const qRaw = c.req.query("q");
  const validSearch = qRaw === undefined || ([...qRaw].length <= 100 && !/[\p{Cc}\p{Cf}]/u.test(qRaw));
  const q = qRaw !== undefined && validSearch
    ? qRaw.normalize("NFKC").toLowerCase().replace(/\s+/gu, " ").trim() : "";
  let suggestions: Team[] | null = [], total: number | null = null;
  if (c.req.path.startsWith("/account/team")) {
    total = await optional(() => db.prepare("SELECT count(*) AS n FROM teams WHERE closed_at IS NULL").first<number>("n"));
    if (qRaw !== undefined) {
      suggestions = validSearch ? await optional(async () => (await db.prepare(`SELECT * FROM teams
        WHERE closed_at IS NULL AND instr(name_key, ?) > 0 ORDER BY name_key, id LIMIT 20`).bind(q).all<Team>()).results) : [];
    } else {
      // Filter closed teams before choosing the five board leaders. Bound ids come from the kept read.
      const ranked = month?.map(entry => entry.id) ?? [];
      const candidates = await optional(async () => (await db.prepare(`SELECT t.* FROM json_each(?) r
        JOIN teams t ON t.id = r.value WHERE t.closed_at IS NULL ORDER BY CAST(r.key AS INTEGER) LIMIT 5`)
        .bind(JSON.stringify(ranked)).all<Team>()).results);
      const newest = await optional(async () => (await db.prepare(`SELECT * FROM teams WHERE closed_at IS NULL AND open = 1
        ORDER BY created_at DESC, id LIMIT 5`).all<Team>()).results);
      suggestions = candidates && newest ? [...candidates,
        ...newest.filter(row => !candidates.some(item => item.id === row.id)),
      ].slice(0, 5) : null;
    }
  }
  // The roster already holds up to 201 members; only a larger team needs its own count.
  const memberCount = !members ? null : members.length <= 200 ? members.length : !c.req.path.startsWith("/account/team") ? null
    : await optional(() => db.prepare(`SELECT count(*) AS n FROM people p WHERE p.deleted_at IS NULL
      AND ((p.team = ?2 AND (p.team_next_from IS NULL OR p.team_next_from > ?1)) OR (p.team_next = ?2 AND p.team_next_from <= ?1))`)
      .bind(at, team!.id).first<number>("n"));
  const bookingName = person?.team_next_from != null && person.team_next_from > at && person.team_next
    ? (await optional(() => db.prepare("SELECT name FROM teams WHERE id = ?").bind(person.team_next).first<string>("name"))) : null;
  let departure: TeamModel["departure"] = null;
  if (person?.left_team && person.left_at != null && person.left_at >= monthStart(at) && !person.effective) {
    departure = await optional(async () => {
      const name = await db.prepare("SELECT name FROM teams WHERE id = ?").bind(person.left_team).first<string>("name");
      return { name: name ?? gap };
    });
  }
  const expectation = sessionPerson ? await optional(() => expectOf(db, sessionPerson.id, at)) : "[null,null,null]";
  const model: TeamModel = {
    at, origin: new URL(c.req.url).origin, back: backTo(c.req.path), person,
    stateFailed: !!sessionPerson && (!person || ownTeam.status === "unavailable" || (ownTeam.status === "member" && !own) || expectation === null),
    expect: expectation ?? "", own, founderWithMembers, team, kept, month, all, places, members,
    requests, waiting, suggestions, total, memberCount, q, searching: qRaw !== undefined, bookingName, departure,
  };
  model.notice = await notice(c, model);
  return model;
}

const refusals: Record<Refusal, string> = {
  name_taken: "That name is taken.", name_reserved: "That name is reserved.",
  name_invalid: "A team name has 2 to 30 characters, on one line.", description_invalid: "The line about the team has at most 100 characters.",
  stale: "This page was out of date, so nothing changed. It now shows where things stand.", has_team: "You are already in a team or moving to one.",
  left_this_month: "", founder_with_members: "Pass the founder role or remove the other members first.", sole_founder: "Close your team first.",
  closed: "That team is closed.", not_open: "That team takes new members by invite link or by request.", no_founder: "That team is not taking members.",
  invite_invalid: "This invite link no longer works. Ask the team's founder for a new one.", unknown_team: "There is no such team.",
  not_founder: "Only the team's founder can do that.", not_member: "That person is not in the team now.",
  has_booking: "That person is moving to another team, so they cannot be made founder.", no_booking: "There is no move to cancel.",
  already_member: "You are already in that team.", not_live: "That account no longer exists.", request_exists: "You have already asked that team.",
  request_limit: "You have asked three teams. Cancel a request to ask another.", declined_this_month: "", no_request: "That request is no longer open.",
  asker_cannot_join: "", no_team: "You are not in a team.", unavailable: "Not available right now. Nothing changed.",
};
async function notice(c: Ctx, model: TeamModel): Promise<TeamModel["notice"]> {
  const why = c.req.query("why"), done = c.req.query("done"), db = c.env.DB;
  const date = dateWords(monthStart(model.at, 1));
  const team = c.req.query("team"), person = c.req.query("person"), move = c.req.query("move");
  const name = async (id: string | undefined) => id && validTeam(id)
    ? await db.prepare("SELECT name FROM teams WHERE id = ?").bind(id).first<string>("name") : null;
  try {
    if (why && Object.hasOwn(refusals, why)) {
      let sentence = refusals[why as Refusal];
      if (why === "left_this_month") sentence = `You can create a team from ${date}.`;
      if (why === "declined_this_month") sentence = `You can ask again from ${date}.`;
      if (why === "asker_cannot_join") {
        const handle = person ? await db.prepare("SELECT handle FROM people WHERE id = ? AND deleted_at IS NULL").bind(person).first<string>("handle") : null;
        sentence = handle ? `@${handle} cannot join now. Their request stays until they cancel it or you decline it.` : gap;
      }
      return { role: "alert", text: sentence };
    }
    if (!done) return undefined;
    let sentence: string | undefined;
    const simple: Record<string, string> = { cancelled: "Move cancelled.", edited: "Saved.", reset: "New link made. The old one stopped working.", unasked: "Request cancelled." };
    if (Object.hasOwn(simple, done)) sentence = simple[done];
    else {
      const X = await name(team);
      const handle = person ? await db.prepare("SELECT handle FROM people WHERE id = ? AND deleted_at IS NULL").bind(person).first<string>("handle") : null;
      const who = handle ? "@" + handle : null;
      const booked = model.person?.team_next_from != null && model.person.team_next_from > model.at;
      const immediate = !model.person?.effective && ((!booked && (model.person?.left_at == null || model.person.left_at < monthStart(model.at))) || model.person?.left_team === team);
      switch (done) {
        case "created": sentence = X ? `You founded ${X}. Send this link to the people you want in it.` : gap; break;
        case "joined": {
          const B = await name(move);
          sentence = X ? `You joined ${X}.` + (B ? ` Your move to ${B} is cancelled.` : "") : gap; break;
        }
        case "booked": sentence = X ? `${model.person?.effective ? "Moving to" : "Joining"} ${X} on ${date} (00:00 UTC).` : gap; break;
        case "left": sentence = X ? `You left ${X}. Your past points stay with the team for the months you were in it.` : gap; break;
        case "removed": sentence = who ? `Removed ${who}.` : gap; break;
        case "founder": sentence = who ? `${who} is now the founder. You are a member.` : gap; break;
        case "closed": sentence = X ? `You closed ${X}. Its page and past points stay.` : gap; break;
        case "asked": sentence = X ? `You asked to join ${X}. Its founder accepts or declines; the answer appears on your Dashboard.`
          + (immediate ? " If they accept, you join at once." : " If they accept, you join on the first day of the month after they answer.")
          + (booked && model.bookingName ? ` Your move to ${model.bookingName} is then cancelled.` : "") : gap; break;
        case "accepted": sentence = who && X ? c.req.query("scheduled") === "1"
          ? `Accepted ${who}. They join ${X} on ${date} (00:00 UTC), as anyone changing team mid-month does.`
          : `Accepted ${who}. They are in ${X} now.` : gap; break;
        case "declined": sentence = who ? `Declined ${who}.` : gap; break;
      }
    }
    return sentence ? { role: "status", text: sentence } : undefined;
  } catch { return { role: why ? "alert" : "status", text: gap }; }
}
function render(c: Ctx, title: string, child: Child, account = false, error = false, head: { description?: string; canonical?: string; structured?: object } = {}) {
  return c.html(html`<!DOCTYPE html>${<Shell title={(error ? "Error: " : "") + title} theme={cookieTheme(c)}
    current={account ? "Profile and team" : undefined} user={shellUser(c)} {...head}>
    <link rel="stylesheet" href="/assets/teams/v1/teams.css" />{child}
  </Shell>}`);
}

teams.get("/account/team", async (c, next) => {
  await next();
  c.header("Cache-Control", "private, no-store");
  c.header("Referrer-Policy", "same-origin");
}, requirePerson, async c => {
  const model = await load(c);
  return render(c, "Profile and team", <TeamTab model={model} />, true);
});
teams.get("/team/:id", async c => {
  c.header("Cache-Control", c.var.person ? "private, no-store" : "private, no-cache");
  c.header("Referrer-Policy", "same-origin");
  const id = c.req.param("id");
  if (!validTeam(id)) return notFoundHandler(c);
  const team = await teamRow(c.env.DB, id);
  if (!team) return notFoundHandler(c);
  const model = await load(c, team);
  indexWithWork(c, model.places?.all.status);
  const canonical = new URL(c.req.url).origin + "/team/" + team.id;
  const description = `${team.name}, a team on Still Alone: its members and the points of their accepted work.`;
  return render(c, team.name, <PublicTeam model={model} period={c.req.query("period") === "all" ? "all" : "month"} />, false, false, {
    description, canonical,
    structured: { "@context": "https://schema.org", "@type": "WebPage", name: team.name, url: canonical, description, inLanguage: "en" },
  });
});
teams.get("/join/:token", c => {
  c.header("Cache-Control", "no-store");
  c.header("Referrer-Policy", "no-referrer");
  c.header("X-Robots-Tag", "noindex, nofollow");
  const token = c.req.param("token");
  if (!validToken(token)) return notFoundHandler(c);
  writeCookie(c, "sa_invite", token);
  return c.redirect("/join", 303);
});
teams.get("/join", async c => {
  c.header("Cache-Control", "private, no-store");
  c.header("Referrer-Policy", "same-origin");
  c.header("X-Robots-Tag", "noindex, nofollow");
  const token = readCookie(c, "sa_invite");
  const team = token && validToken(token) ? await c.env.DB.prepare("SELECT * FROM teams WHERE invite = ? AND closed_at IS NULL AND founder IS NOT NULL").bind(token).first<Team>() : null;
  const model = await load(c, team);
  return render(c, team?.name ?? "Invite link", <Invite model={model} missing={!token} />);
});

const actionCodes: Record<string, string> = {
  team_created: "created", team_joined: "joined", team_booked: "booked", team_cancelled: "cancelled", team_left: "left",
  team_removed: "removed", team_founder: "founder", team_edited: "edited", team_invite_reset: "reset", team_closed: "closed",
  team_asked: "asked", team_ask_cancelled: "unasked", team_ask_accepted: "accepted", team_ask_declined: "declined",
};
async function post(c: Ctx, action: string) {
  const body = await c.req.parseBody();
  const value = (name: string) => typeof body[name] === "string" ? body[name] as string : "";
  const back = backTo(value("back")), db = c.env.DB, at = now(), actor = c.var.person!.id;
  const base = { actor, at, intent: value("intent") };
  const before = await optional(() => personState(c, at));
  let result: Result = { ok: false, reason: "stale" };
  if (validToken(base.intent)) {
    try {
      switch (action) {
        case "create": result = await createTeam(db, { ...base, name: value("name"), description: value("description"), open: value("open") === "1" }); break;
        case "join": case "ask": case "unask": {
          if (!validTeam(value("team"))) { result = { ok: false, reason: "unknown_team" }; break; }
          const o = { ...base, team: value("team") };
          result = action === "join" ? await joinTeam(db, { ...o, expect: value("expect") }) : action === "ask" ? await askToJoin(db, o) : await cancelAsk(db, o); break;
        }
        case "invite-join": {
          // The form names the team it shows; the cookie's token must still be that team's at commit.
          const invite = readCookie(c, "sa_invite");
          result = invite && validToken(invite) && validTeam(value("team"))
            ? await joinTeam(db, { ...base, team: value("team"), expect: value("expect"), invite }) : { ok: false, reason: "invite_invalid" }; break;
        }
        case "leave": result = await leaveTeam(db, base); break;
        case "cancel": result = await cancelMove(db, { ...base, expect: value("expect") }); break;
        case "edit":
          if (typeof body.open === "string") result = await editTeam(db, { ...base, open: body.open === "1" });
          else if (typeof body.name === "string" && body.description === undefined) result = await editTeam(db, { ...base, name: body.name });
          else if (typeof body.description === "string" && body.name === undefined) result = await editTeam(db, { ...base, description: body.description });
          break;
        case "invite": result = await resetInvite(db, base); break;
        case "remove": result = await removeMember(db, { ...base, member: value("member") }); break;
        case "founder": result = await makeFounder(db, { ...base, member: value("member") }); break;
        case "close": result = await closeTeam(db, base); break;
        case "accept": result = await acceptAsk(db, { ...base, asker: value("asker") }); break;
        case "decline": result = await declineAsk(db, { ...base, asker: value("asker") }); break;
      }
    } catch { result = { ok: false, reason: "unavailable" }; }
  }
  if (!result.ok && (action === "create" || action === "edit") && ["name_taken", "name_reserved", "name_invalid", "description_invalid"].includes(result.reason)) {
    const model = await load(c);
    model.back = "/account/team";
    model.input = { name: typeof body.name === "string" ? body.name : model.team?.name ?? "",
      description: typeof body.description === "string" ? body.description : model.team?.description ?? "", open: value("open") === "1" };
    model.notice = { role: "alert", text: refusals[result.reason] };
    c.header("Cache-Control", "private, no-store");
    c.header("Referrer-Policy", "same-origin");
    return render(c, "Profile and team", <TeamTab model={model} />, true, true);
  }
  const query = new URLSearchParams();
  let target = back;
  if (result.ok && action === "invite-join") {
    // The invite is used: the newcomer lands on their Team tab, not on the emptied invite landing.
    writeCookie(c, "sa_invite", "");
    target = "/account/team";
  }
  if (result.ok) {
    query.set("done", actionCodes[result.action]); query.set("team", result.team);
    const ref = await optional(() => db.prepare("SELECT ref FROM events WHERE id = ? AND person = ?").bind(result.receipt.id, actor).first<string>("ref"));
    if (ref) query.set("person", ref);
    if (result.n > result.receipt.at) query.set("scheduled", "1");
    if (result.action === "team_joined" && before?.team_next && before.team_next_from! > at) query.set("move", before.team_next);
  } else {
    query.set("why", result.reason);
    if (result.reason === "asker_cannot_join") query.set("person", value("asker"));
  }
  return c.redirect(target + "?" + query, 303);
}
for (const action of ["create", "join", "leave", "cancel", "edit", "invite", "remove", "founder", "close", "ask", "unask", "accept", "decline"]) {
  teams.post(`/account/team/${action}`, requirePerson, ...postGuards, c => post(c, action));
}
teams.post("/join", requirePerson, ...postGuards, c => post(c, "invite-join"));

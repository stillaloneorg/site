import type { Child } from "hono/jsx";
import { randomId } from "../accounts/session";
import { openedKinds, rankingsUrl, type Entry, type Kept, type Placing } from "../rankings/board";
import type { roster } from "./membership";

export const gap = "Not available right now";
export const membershipNotice = "Team pages list current members' handles. Your profile's team switch hides only the chip on your profile.";
export const teamId = /^[a-z0-9](?:[a-z0-9-]{0,33}[a-z0-9])?$/;
export const inviteToken = /^[A-Za-z0-9_-]{22}$/;
export const validTeam = (id: string) => teamId.exec(id)?.[0] === id;
export const validToken = (token: string) => token.length === 22 && inviteToken.test(token);
const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export function monthStart(at: number, offset = 0) {
  const date = new Date(at * 1000);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + offset, 1) / 1000;
}
export function dateWords(at: number, year = true) {
  const date = new Date(at * 1000);
  return `${date.getUTCDate()} ${months[date.getUTCMonth()]}${year ? " " + date.getUTCFullYear() : ""}`;
}
export function monthWords(at: number) {
  const date = new Date(at * 1000);
  return `${months[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}
const isoDate = (at: number) => new Date(at * 1000).toISOString().slice(0, 10);
const number = (n: number) => n.toLocaleString("en-US");
const initials = (handle: string | null) => (handle ?? "").split(/[_-]/).map(word => word[0] ?? "").join("").slice(0, 2).toUpperCase();
const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : n % 10 === 1 ? "st" : n % 10 === 2 ? "nd" : n % 10 === 3 ? "rd" : "th"}`;
export type Team = { id: string; name: string; description: string | null; founder: string | null;
  open: number; invite: string | null; created_at: number | null; closed_at: number | null };
export type PersonState = { id: string; effective: string | null; team_next: string | null; team_next_from: number | null;
  left_team: string | null; left_at: number | null };
export type RequestRow = { team: string; name: string; asked_at: number; answer: string | null; answered_at: number | null };
export type Waiting = { id: string; handle: string; asked_at: number };
export type TeamModel = {
  at: number; origin: string; back: string; person: PersonState | null; stateFailed: boolean; expect: string;
  own: Team | null; founderWithMembers: boolean | null; team: Team | null;
  kept: Kept | null; month: Entry[] | null; all: Entry[] | null; places: { month: Placing; all: Placing } | null;
  members: Awaited<ReturnType<typeof roster>> | null;
  requests: RequestRow[] | null; waiting: Waiting[] | null; suggestions: Team[] | null;
  total: number | null; memberCount: number | null; q: string; searching: boolean;
  bookingName: string | null; departure: { name: string } | null;
  notice?: { role: "alert" | "status"; text: string }; input?: { name: string; description: string; open: boolean };
};
export function Form({ model, action, fields = {}, children, class: className }: {
  model: TeamModel; action: string; fields?: Record<string, string>; children: Child; class?: string;
}) {
  return <form method="post" action={action} class={className}>
    <input type="hidden" name="intent" value={randomId(16)} />
    <input type="hidden" name="expect" value={model.expect} />
    <input type="hidden" name="back" value={model.back} />
    {Object.entries(fields).map(([name, value]) => <input type="hidden" name={name} value={value} />)}
    {children}
  </form>;
}
function ButtonForm({ model, action, label, fields, quiet = false, outline = false, small = true, aria }: {
  model: TeamModel; action: string; label: string; fields?: Record<string, string>; quiet?: boolean; outline?: boolean; small?: boolean; aria?: string;
}) {
  return <Form model={model} action={action} fields={fields} class="button-form">
    <button type="submit" class={`btn ${quiet ? "btn-quiet" : outline ? "btn-outline" : "btn-primary"}${small ? " btn-sm" : ""}`} aria-label={aria}>{label}</button>
  </Form>;
}
const stars = [[12, 4, 2], [12, 20, 2], [4, 13, 2], [19, 10, 1.6]];
function Emblem() {
  return <svg class="em" viewBox="0 0 24 24" aria-hidden="true">{stars.map(([x, y, r]) => <circle cx={x} cy={y} r={r} fill="currentColor" />)}</svg>;
}
function Picture() {
  return <svg viewBox="0 0 220 150" class="picture" aria-hidden="true">
    <rect x=".5" y=".5" width="219" height="149" rx="8" class="sk-frame" />
    {Array.from({ length: 21 }, (_, i) => (i + 1) * 10).map(x => <path d={`M${x} 1v${x % 50 ? 4 : 8}M${x} 149v-${x % 50 ? 4 : 8}`} />)}
    {Array.from({ length: 14 }, (_, i) => (i + 1) * 10).map(y => <path d={`M1 ${y}h${y % 50 ? 4 : 8}M219 ${y}h-${y % 50 ? 4 : 8}`} />)}
    {stars.map(([x, y, r]) => <circle cx={30 + x * 6.5} cy={10 + y * 5.5} r={r * 1.7} />)}
  </svg>;
}
function Pen({ label }: { label: string }) {
  return <svg class="pen" viewBox="0 0 24 24" width="14" height="14" role="img" aria-label={label} fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 20l1-4L16.5 4.5a2 2 0 0 1 3 3L8 19zM14.5 6.5l3 3" /></svg>;
}
function Magnifier() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4.2-4.2" /></svg>;
}
function Lock() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>;
}
function NoticeLine({ model }: { model: TeamModel }) {
  return model.notice && <p role={model.notice.role} class="teamnote">{model.notice.text}</p>;
}
function isBooked(model: TeamModel) {
  return !!model.person?.team_next_from && model.person.team_next_from > model.at;
}
function departed(model: TeamModel) {
  return model.person?.left_at != null && model.person.left_at >= monthStart(model.at);
}
function immediate(model: TeamModel, team: Team) {
  return !model.person?.effective && ((!isBooked(model) && !departed(model)) || (departed(model) && model.person?.left_team === team.id));
}
export function Booking({ model }: { model: TeamModel }) {
  if (!isBooked(model)) return null;
  return <div class="pend" role="status"><span>{model.person?.effective ? "Moving to " : "Joining "}<b>{model.bookingName ?? gap}</b>{" on " + dateWords(monthStart(model.at, 1)) + " (00:00 UTC) · "}</span>
    <Form model={model} action="/account/team/cancel"><button type="submit" class="lnk">Cancel</button></Form>
  </div>;
}
function Edit({ model, description = false }: { model: TeamModel; description?: boolean }) {
  const team = model.team!;
  const input = model.input ?? { name: team.name, description: team.description ?? "", open: !!team.open };
  const field = description ? "description" : "name";
  return <details class={description ? "ed tdesc" : "ed"} open={!!model.input}>
    <summary>{description ? team.description : <span class="tnm">{team.name}</span>} <Pen label={description ? "Edit team description" : "Edit team name"} /></summary>
    <Form model={model} action="/account/team/edit" fields={{ [description ? "name" : "description"]: description ? input.name : input.description }}>
      <label class="lbl" for={`edit-${field}`}>{description ? "One line about it" : "Team name"}</label>
      <input class="fi" id={`edit-${field}`} name={field} maxlength={description ? 100 : 30} value={input[field]} />
      <button class="btn btn-primary btn-sm" type="submit">Save</button>
    </Form>
  </details>;
}
function Figures({ model, publicView }: { model: TeamModel; publicView: boolean }) {
  const team = model.team!;
  const available = model.places && model.month && model.all && model.places.month.status !== "unavailable"
    && model.places.all.status !== "unavailable";
  return <div class="tmeta">
    {!available ? <p>{gap}</p> : publicView ? <>
      {(["month", "all"] as const).map(period => {
        const entry = model.places![period].boards.overall;
        const total = model[period]!.length;
        return <div><span>{period === "month" ? "This month" : "All time"}</span><b>{number(entry?.points ?? 0)}</b>
          <span>{entry ? `${entry.place} of ${total}` : "No place yet"}</span></div>;
      })}
      {!model.places!.month.boards.overall && !model.places!.all.boards.overall && <p>No points yet</p>}
    </> : <>
      <div><b>{model.places!.month.boards.overall ? <>{model.places!.month.boards.overall.place} <span>of {model.month!.length}</span></> : "No place yet"}</b><span>rank, {monthWords(model.at)}</span></div>
      <div><b>{number(model.places!.month.boards.overall?.points ?? 0)}</b><span>points this month</span></div>
    </>}
    {publicView ? team.created_at != null && <p>Founded {dateWords(team.created_at)}</p>
      : <div><b>{model.memberCount ?? gap}</b>
        <span>{model.memberCount === 1 ? "member" : "members"}{team.created_at != null ? " · since " + isoDate(team.created_at) : ""}</span></div>}
  </div>;
}
function Confirmation({ model, action, label, children, fields, keep = "Keep", small = true }: {
  model: TeamModel; action: string; label: string; children: Child; fields?: Record<string, string>; keep?: string; small?: boolean;
}) {
  return <details><summary class={`btn btn-quiet${small ? " btn-sm" : ""}`}>{label}</summary><div class={keep === "Keep" ? "confirm mq" : "confirm"}>
    <p>{children}</p><div class="row"><ButtonForm model={model} action={action} label={label} fields={fields} />
      <a class="btn btn-quiet btn-sm" href="/account/team">{keep}</a></div>
  </div></details>;
}
function Close({ model }: { model: TeamModel }) {
  return <Confirmation model={model} action="/account/team/close" label="Close the team" keep="Stay">
    Leave <b>{model.team!.name}</b>? Your past points stay with the team for the months you were in it.
  </Confirmation>;
}
function Card({ model, publicView = false, controls = false, children }: { model: TeamModel; publicView?: boolean; controls?: boolean; children?: Child }) {
  const founder = model.person?.id === model.team?.founder;
  return <div class="tcard">
    {controls && <Booking model={model} />}
    <div class="thead"><Picture /><div>
      {controls && founder ? <><h2 class="sr-only">{model.team!.name}</h2><Edit model={model} /><Edit model={model} description /></> : <><h2 class="tnm">{model.team!.name}</h2><p class="tdesc">{model.team!.description}</p></>}
      <Figures model={model} publicView={publicView} />
    </div></div>{children}
    {controls && (!founder ? <div class="tfoot">
      <details open={model.searching}><summary class="btn btn-outline">Switch team</summary><div class="swpanel">
        <div class="sw-h"><h4>Switch team</h4><a class="lnk" href="/account/team">Close</a></div>
        <TeamList model={model} switching /><Rules />
      </div></details>
      <Confirmation model={model} action="/account/team/leave" label="Leave team" keep="Stay" small={false}>Leave <b>{model.team!.name}</b>? Your past points stay with the team for the months you were in it.</Confirmation>
      <span class="hint tf-note">A switch starts on the first of next month.</span>
    </div> : model.founderWithMembers === false ? <div class="tfoot"><Close model={model} /></div>
      : model.founderWithMembers === null && <p class="teamnote">{gap}</p>)}
  </div>;
}
function Rules() {
  return <ul class="rules"><li><b>1</b><span>You are in one team at a time.</span></li>
    <li><b>2</b><span>A switch takes effect on the first day of next month (00:00 UTC), so a month's ranking never moves mid-season.</span></li>
    <li><b>3</b><span>Points stay with the team you were in when you earned them.</span></li></ul>;
}
function RequestControl({ model, team, list = false }: { model: TeamModel; team: Team; list?: boolean }) {
  if (!model.requests) return <p>{gap}</p>;
  const request = model.requests.find(row => row.team === team.id);
  if (request?.answer === null) return <div class="request-note">Asked on {dateWords(request.asked_at, new Date(request.asked_at * 1000).getUTCFullYear() !== new Date(model.at * 1000).getUTCFullYear())} · <ButtonForm model={model} action="/account/team/unask" fields={{ team: team.id }} label="Cancel request" quiet /></div>;
  if (request?.answer === "declined" && request.answered_at! >= monthStart(model.at)) return <p>Declined · you can ask again from {dateWords(monthStart(model.at, 1))}</p>;
  if (model.requests.filter(row => row.answer === null).length >= 3) return <p>You have asked three teams. Cancel a request to ask another.</p>;
  return <ButtonForm model={model} action="/account/team/ask" fields={{ team: team.id }} label="Ask to join" outline={list} />;
}
function Action({ model, team, invite = false, list = false }: { model: TeamModel; team: Team; invite?: boolean; list?: boolean }) {
  const date = dateWords(monthStart(model.at, 1));
  if (team.closed_at != null) return null;
  if (!team.founder) return <p>Not taking members</p>;
  if (model.stateFailed) return <p>{gap}</p>;
  if (!model.person) return <a class="btn btn-primary" href={invite ? "/sign-in?next=/join" : `/sign-in?next=/team/${team.id}`}>
    {invite ? `Sign in to join ${team.name}` : team.open ? "Sign in to join" : "Sign in to ask to join"}
  </a>;
  if (model.person.effective === team.id) return list ? <span class="yours">Current</span> : <p>{invite ? `You are in ${team.name}.` : "Your team"}</p>;
  if (isBooked(model) && model.person.team_next === team.id) return invite ? <Booking model={model} /> : <p>Moving here on {date}</p>;
  if (model.own?.founder === model.person.id) return <p>{model.founderWithMembers === null ? gap : model.founderWithMembers
    ? (invite ? "Pass the founder role or remove the other members first." : "Pass the founder role first") : "Close your team first"}</p>;
  if (!invite && !team.open) return <RequestControl model={model} team={team} list={list} />;
  let label = !list && invite ? `Join ${team.name}` : "Join";
  if (invite && isBooked(model)) label = `Join ${team.name} instead on ${date}`;
  else if (invite && model.person.effective) label = `Switch to ${team.name} on ${date}`;
  else if (!immediate(model, team)) label += ` on ${date}`;
  return <>
    {invite && isBooked(model) && <p>Moving to {model.bookingName ?? gap} on {date}</p>}
    <ButtonForm model={model} action={invite ? "/join" : "/account/team/join"} fields={{ team: team.id }} label={label} outline={list} small={!invite} />
  </>;
}
function TeamList({ model, switching = false }: { model: TeamModel; switching?: boolean }) {
  return <>
    {!switching && !model.q && model.total !== null && model.total > 0 && <p class="sub">The five largest this month. Search finds all {model.total}.</p>}
    {model.total === null && <p>{gap}</p>}
    <form method="get" action="/account/team" class="search"><label class="sr-only" for="team-search">Search teams</label><Magnifier />
      <input class="fi" type="search" id="team-search" name="q" value={model.q} maxlength={100}
        placeholder={model.total ? `Search ${model.total} teams` : "Search teams"} />
    </form>
    {switching && !model.q && <p class="sw-l">The five largest this month</p>}
    {!model.suggestions ? <p>{gap}</p> : <>
      <ul class="tlist">{model.suggestions.map(team => {
        const entry = model.month?.find(row => row.id === team.id);
        return <li class="team-row"><Emblem /><div class="bn"><a href={`/team/${team.id}`}>{team.name}</a>
          <span>{model.month ? `${number(entry?.points ?? 0)} points · ${entry ? ordinal(entry.place) : "No place yet"}` : gap}
            {team.id === model.person?.effective ? " · your team" : !team.open ? " · invite only" : ""}</span>
        </div><Action model={model} team={team} list /></li>;
      })}</ul>
      {model.searching && !model.suggestions.length && <p class="hint">{switching ? "No team by that name." : "No team by that name. You can create one."}</p>}
    </>}
  </>;
}
function YourRequests({ model }: { model: TeamModel }) {
  if (!model.requests) return <p>{gap}</p>;
  const requests = model.requests.filter(row => row.answer === null);
  if (!requests.length) return null;
  return <section class="requests"><div class="blk-h"><h3>Your requests</h3></div><ul>{requests.map(row => <li class="request-row">
    <a href={`/team/${row.team}`}>{row.name}</a> · asked {dateWords(row.asked_at, new Date(row.asked_at * 1000).getUTCFullYear() !== new Date(model.at * 1000).getUTCFullYear())}
    {" "}<ButtonForm model={model} action="/account/team/unask" fields={{ team: row.team }} label="Cancel request" quiet />
  </li>)}</ul></section>;
}
function WaitingList({ model }: { model: TeamModel }) {
  return <section class="asked"><div class="blk-h"><h3>Asked to join</h3><p>{model.waiting === null ? gap : model.waiting.length > 50 ? "more than 50 waiting" : model.waiting.length ? `${model.waiting.length} waiting` : "none waiting"}</p></div>
    {model.waiting === null ? null : !model.waiting.length ? <p>No one is waiting.</p> : <>
      <ul class="work asklist">{model.waiting.slice(0, 50).map(row => <li><div class="aw"><span class="av" aria-hidden="true">{initials(row.handle)}</span><div><b>@{row.handle}</b>
        <span class="mono">asked {dateWords(row.asked_at, new Date(row.asked_at * 1000).getUTCFullYear() !== new Date(model.at * 1000).getUTCFullYear())}</span></div></div>
        <div class="ab"><ButtonForm model={model} action="/account/team/accept" fields={{ asker: row.id }} label="Accept" aria={`Accept @${row.handle}`} />
          <ButtonForm model={model} action="/account/team/decline" fields={{ asker: row.id }} label="Decline" quiet aria={`Decline @${row.handle}`} /></div>
      </li>)}</ul>{model.waiting.length > 50 && <p>and more waiting</p>}
    </>}
  </section>;
}
function memberPoints(model: TeamModel, person: string) {
  return model.kept?.rows.filter(row => row.team === model.team!.id && row.person === person && row.this_month
    && (openedKinds as readonly string[]).includes(row.work)).reduce((sum, row) => sum + row.points, 0) ?? null;
}
function Members({ model, publicView = false }: { model: TeamModel; publicView?: boolean }) {
  const founder = !publicView && model.person?.id === model.team!.founder;
  const top = Math.max(1, ...model.members?.filter(row => !row.project).map(row => memberPoints(model, row.id) ?? 0) ?? []);
  const total = model.members?.filter(row => !row.project).reduce((sum, row) => sum + (memberPoints(model, row.id) ?? 0), 0);
  return <section class="members"><div class="blk-h"><h3>Members</h3><p>Points this month</p></div>
    {model.members === null ? <p>{gap}</p> : !model.members.length ? <p>No current members</p> : <>
      <div class="work"><div class="mh"><span>Member</span><span>Role</span><span>This month</span>{!publicView && <span class="jh">Joined</span>}{founder && <span />}</div>
        {model.members.slice(0, 200).map(row => {
          const points = memberPoints(model, row.id);
          return <div class="mr"><span class="who"><span class="av" aria-hidden="true">{initials(row.handle)}</span>{row.handle && (row.project ? "@" + row.handle : <a href={"/@" + row.handle}>@{row.handle}</a>)}
            {!publicView && row.id === model.person?.id && <span class="you">you</span>}</span>
            <span class={row.id === model.team!.founder ? "role f" : "role"}>{row.id === model.team!.founder ? "Founder" : "Member"}</span>
            {row.project ? <span>project account, not ranked</span> : <span class="pv">
              {!publicView && points !== null && <span class="bar" aria-hidden="true"><i style={`width:${points / top * 100}%`} /></span>}
              <span class="mono">{points === null ? "—" : number(points)}</span></span>}
            {!publicView && <span class="jn">{row.since == null ? "" : isoDate(row.since)}</span>}
            {founder && row.id !== model.team!.founder && <span class="act">
              <Confirmation model={model} action="/account/team/remove" fields={{ member: row.id }} label="Remove">Remove <b>@{row.handle}</b> from the team? Their points stay with the team for the months they were in it.</Confirmation>
              <Confirmation model={model} action="/account/team/founder" fields={{ member: row.id }} label="Make founder">Make <b>@{row.handle}</b> the founder? You become a member and can no longer edit the team.</Confirmation>
            </span>}
          </div>;
        })}
      </div>{model.members.length > 200 && <p>and more members</p>}
    </>}
    {!publicView && model.kept && model.members && model.members.length <= 200 && total !== model.places?.month.boards.overall?.points && (model.places?.month.boards.overall?.points ?? 0) > 0 && <p class="hint former-points">The team's points include work by former members.</p>}
  </section>;
}
function Ranking({ model }: { model: TeamModel }) {
  const ranking = model.month;
  const top = ranking?.[0]?.points ?? 1;
  return <section><div class="blk-h"><h3>Team ranking</h3><p class="mono">{monthWords(model.at)}</p></div>
    {!ranking ? <p>{gap}</p> : !ranking.length ? <p>No team has accepted work this month yet.</p> : <>
      <div class="board">{ranking.slice(0, 5).map(row => <div class={row.id === model.person?.effective ? "brow me" : "brow"}>
        <Emblem /><div class="bn"><a href={`/team/${row.id}`}>{row.place} · {row.name}</a>
          {row.id === model.person?.effective && <span>{model.memberCount === null ? gap : `${model.memberCount} ${model.memberCount === 1 ? "member" : "members"}`} · you</span>}</div>
        <span class="bv">{number(row.points)}</span><div class="bt" aria-hidden="true"><i style={`width:${row.points / top * 100}%`} /></div>
      </div>)}</div>
      {ranking.length > 5 && <><div class="board-more" aria-hidden="true">{ranking.slice(5, 25).map(row => <i style={`height:${row.points / top * 100}%`} />)}</div><p class="board-note">and {ranking.length - 5} more teams</p></>}
    </>}
  </section>;
}
function FounderTools({ model }: { model: TeamModel }) {
  const team = model.team!;
  return <>
    <section class="rsec"><h3>Who can join</h3>
      <Form model={model} action="/account/team/edit" fields={{ name: team.name, description: team.description ?? "" }}>
        <div class="seg seg-w"><button type="submit" name="open" value="1" aria-pressed={!!team.open}>Anyone</button>
          <button type="submit" name="open" value="0" aria-pressed={!team.open}>By invite link only</button></div>
      </Form><p class="sub">{team.open ? "Anyone can join with one click from the team list. The invite link works too." : "People must ask to join, and you accept or decline. Anyone with the invite link joins directly."}</p>
      <h3>Invite link</h3><div class="invite"><input class="fi" readonly aria-label="Invite link" value={team.invite ? `${model.origin}/join/${team.invite}` : ""} /></div>
      <ButtonForm model={model} action="/account/team/invite" label="Reset link" quiet /><p class="hint">A new link stops the old one.</p>
    </section>
  </>;
}
function Create({ model }: { model: TeamModel }) {
  const input = model.input ?? { name: "", description: "", open: true };
  return <section class="pcardx"><h2>Create a team</h2><p class="sub">A team is a name, one line and an invite link. Its ranking is the sum of its members' points.</p>
    {departed(model) ? <p>You can create a team from {dateWords(monthStart(model.at, 1))}.</p> : <Form model={model} action="/account/team/create">
      <label class="lbl" for="create-name">Team name</label><input class="fi" id="create-name" name="name" maxlength={30} value={input.name} placeholder="Southern Cross" />
      <label class="lbl" for="create-description">One line about it</label><input class="fi" id="create-description" name="description" maxlength={100} value={input.description} placeholder="What the team reads, and when" />
      <span class="lbl" id="create-open">Who can join</span><div class="seg seg-w" role="group" aria-labelledby="create-open">
        <label><input class="sr-only" type="radio" name="open" value="1" checked={input.open} /><span>Anyone</span></label><label><input class="sr-only" type="radio" name="open" value="0" checked={!input.open} /><span>By invite link only</span></label>
      </div><button type="submit" class="btn btn-primary">Create team</button>
    </Form>}
  </section>;
}
export function TeamTab({ model }: { model: TeamModel }) {
  const founder = model.team && model.person?.id === model.team.founder;
  return <div class="wrap teams-page"><div class="pghead"><h1>Profile and team</h1></div>
    <div class="tabs" aria-label="Profile, team, account"><a class="tab" href="/account">Profile</a><span class="tab" id="tab-team" aria-current="page">Team{model.team && <small>{model.team.name}</small>}</span><a class="tab" href="/account#account">Account</a></div>
    <section class="panel" aria-labelledby="tab-team" data-private data-founder={founder ? "true" : undefined}>
      <NoticeLine model={model} />
      {model.stateFailed ? <p>{gap}</p> : <>
        <YourRequests model={model} />
        {!founder && <p class="hint membership-note">{membershipNotice}</p>}
        <div class={model.team ? "team-grid" : "team-grid solo"}><div class="tmain">
          {model.team ? <>
            <Card model={model} controls />
            {founder && !model.team.open && <WaitingList model={model} />}
            <Members model={model} />
          </> : <>
            {model.departure && <p class="teamnote">{`You are no longer in ${model.departure.name} (since ${dateWords(model.person!.left_at!, false)}).`}</p>}
            {!model.departure && model.person?.left_team && departed(model) && <p class="teamnote">{gap}</p>}
            {isBooked(model) ? <Booking model={model} /> : <><h2>You have no team.</h2><div class="pair"><Create model={model} /><section class="pcardx"><h2>Join a team</h2><TeamList model={model} /><Rules /></section></div></>}
          </>}
        </div>{model.team && <aside>
          {founder && <FounderTools model={model} />}<Ranking model={model} />
          {founder && <section class="rsec close"><h3>Close the team</h3>{model.founderWithMembers === false ? <Close model={model} /> : <>
            <button class="btn btn-quiet btn-sm" disabled>Close the team</button><p class="why">{model.founderWithMembers === null ? gap : <><Lock /><span>Pass the founder role or remove the other members first.</span></>}</p>
          </>}</section>}
        </aside>}</div>
      </>}
    </section>
  </div>;
}
export function Moonwatch({ model, period }: { model: TeamModel; period: "month" | "all" }) {
  return <div class="wrap teams-page public"><NoticeLine model={model} /><Card model={model} publicView>
    <p class="hint season-note">{monthWords(model.at)}, closes 00:00 UTC on {dateWords(monthStart(model.at, 1), false)} · {model.kept ? "as of " + new Date(model.kept.asOf * 1000).toISOString().slice(11, 16) + " UTC" : gap} · <a title="Progress" href={rankingsUrl({ view: "teams", period, collection: null })}>See the Teams board</a></p>
    </Card>
    {model.team!.closed_at != null && <p>This team is closed. Its page and past points stay.</p>}
    {model.team!.closed_at == null && <><p class="hint membership-note">{membershipNotice}</p><Action model={model} team={model.team!} /></>}
    <Members model={model} publicView />
  </div>;
}
export const PublicTeam = Moonwatch;

export function Invite({ model, missing }: { model: TeamModel; missing?: boolean }) {
  return <div class="wrap teams-page public"><NoticeLine model={model} />
    {!model.team ? !model.notice && <p>{missing ? "Open your invite link again." : "This invite link no longer works. Ask the team's founder for a new one."}</p> : <>
      <Card model={model} publicView /><p class="hint membership-note">{membershipNotice}</p><Action model={model} team={model.team} invite />
    </>}
  </div>;
}

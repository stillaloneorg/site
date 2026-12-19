import type { Child } from "hono/jsx";
import { familyNames } from "../agents/owned";
import { Stamp } from "../design/stamps";
import { boards, openedKinds, type Kind, type Placing } from "../rankings/board";
import { kindMeta } from "../rankings/page";
import { catalogue } from "./badges";
import { number, ProfileCard, profileName, type CardValues, type CardEditor } from "./card";
import type { Documents, Weeks } from "./reads";

export type ProfileValues = CardValues & {
  line: string | null;
  all: Placing;
  activity: Weeks | null | undefined;
  agents: { name: string | null; family: string }[] | null | undefined;
  documents: Documents | null;
  more: boolean;
  earlier: boolean;
  origin: string;
};
const day = (at: number) => new Date(at * 1000).toISOString().slice(0, 10);
function units(count: number, unit: string) {
  return number(count) + " " + unit + (count === 1 ? "" : "s");
}
// Plain words for kinds that are not open yet; internal kind names stay out of the page.
const notYet: Partial<Record<Kind, string>> = {
  check: "sky checks", science_decision: "science decisions", dispute_review: "dispute reviews", dispute_accepted: "accepted disputes",
};
function Points({ month, all }: Pick<ProfileValues, "month" | "all">) {
  const total = month.boards.overall?.points ?? 0;
  const kinds = openedKinds.filter(kind => (month.kinds[kind]?.points ?? 0) > 0);
  const closed = boards[0].kinds.filter(kind => !openedKinds.includes(kind));
  return <section class="pf-block">
    <h3>Points by kind of work</h3>
    <p class="pf-sub">Segment widths are points booked this month. Counts are printed in their own units.</p>
    {month.status === "unavailable" ? <p>Not available right now</p> : total === 0 ? <p>0 points this month</p> : <>
      <div class="pf-bar" aria-hidden="true">{kinds.map(kind => {
        const points = month.kinds[kind]?.points ?? 0;
        return points > 0 && <span class={"pf-seg pf-k-" + kind} style={{ width: points / total * 100 + "%" }} />;
      })}</div>
      <svg class="pf-leaders" viewBox="0 0 1000 36" preserveAspectRatio="none" aria-hidden="true">{kinds.map((kind, index) => {
        const before = kinds.slice(0, index).reduce((sum, key) => sum + (month.kinds[key]?.points ?? 0), 0);
        const centre = (before + (month.kinds[kind]?.points ?? 0) / 2) / total * 1000;
        const label = index / kinds.length * 1000;
        const height = 8 + index * 5;
        return (month.kinds[kind]?.points ?? 0) > 0 && <path d={`M${centre} 0V${height}H${label}V36`} />;
      })}</svg>
      <div class="pf-ls" style={{ "--columns": String(kinds.length) }}>{kinds.map(kind => <div class={"pf-l pf-k-" + kind}>
        <span>{kindMeta[kind].name}</span><b>{number(month.kinds[kind]?.points ?? 0)} points</b>
        <small>{units(month.kinds[kind]?.units ?? 0, kindMeta[kind].unit)}{kind === "reading" ? " read" : kind === "settling" ? " settled" : ""}</small>
      </div>)}</div>
    </>}
    <p class="pf-note">All time: {all.status === "unavailable" ? "Not available right now" : number(all.boards.overall?.points ?? 0) + " points"}</p>
    {closed.length > 0 && <p class="pf-note">Not open yet: {closed.map(kind => notYet[kind] ?? kindMeta[kind].many).join(", ")}.</p>}
  </section>;
}
const week = 604800;
const monthOf = (at: number) => new Date(at * 1000).toISOString().slice(0, 7);
function Activity({ activity, joined, months, editor = false }: { activity: Weeks | null; joined: number; months: string[]; editor?: boolean }) {
  const cells = activity?.cells ?? [];
  const largest = Math.max(0, ...cells.map(cell => cell.points));
  const end = cells.at(-1)?.start;
  // Weeks that ended before the person joined are drawn as outlines; the marker sits on the joining week.
  const first = cells.findIndex(cell => cell.start + week > joined);
  const counted = new Set(months);
  return <section class="pf-block pf-act">
    <h3>{activity?.sinceLaunch ? "Activity since launch" : "Activity, last 52 weeks"}</h3>
    {activity === null ? <p>Not available right now</p> : largest === 0 ? <p>No activity yet</p> : <>
      <p class="pf-sub">One cell per week, ending Monday {end === undefined ? "" : new Date(end * 1000).toLocaleString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}. Darker means more points booked.</p>
      <div class="pf-sw">
        <div class="pf-strip" style={{ gridTemplateColumns: `repeat(${cells.length},minmax(0,1fr))` }} aria-hidden="true">
          {cells.map((cell, index) => <span class={"wk w" + (cell.points <= 0 || largest === 0 ? 0 : Math.min(4, Math.ceil(cell.points / largest * 4))) + (index < first ? " pre" : "")} />)}
        </div>
        {first > 0 && <p class={first < cells.length / 4 ? "pf-join r" : "pf-join"} style={{ left: `calc(${first} / ${cells.length} * 100% - 1.5px)` }}>Joined {new Date(joined * 1000).toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })}</p>}
      </div>
      <div class="pf-ms" aria-hidden="true">{cells.map((cell, index) => {
        const date = new Date(cell.start * 1000);
        const month = date.getUTCMonth();
        if (index > 0 && new Date(cells[index - 1].start * 1000).getUTCMonth() === month) return null;
        // The drawing keeps the initial on narrow screens.
        return <span class={counted.has(monthOf(cell.start)) ? "pf-m c" : "pf-m"} style={{ left: index / cells.length * 100 + "%" }}>{date.toLocaleString("en-US", { month: "short", timeZone: "UTC" }).slice(0, 1)}<span class="pf-long">{date.toLocaleString("en-US", { month: "short", timeZone: "UTC" }).slice(1)}</span></span>;
      })}</div>
      {editor
        ? <div class="pf-key"><span class="pf-scale" aria-hidden="true"><span>fewer</span><i class="w1" /><i class="w2" /><i class="w3" /><i class="w4" /><span>more points</span></span><span class="pf-tk"><i aria-hidden="true" />month counted for Three seasons</span></div>
        : <div class="pf-key"><span class="pf-tk"><i aria-hidden="true" />A month with points booked counts toward Three seasons</span></div>}
      <table class="sr-only"><caption>Activity by week</caption><thead><tr><th scope="col">Week starting</th><th scope="col">Points</th></tr></thead>
        <tbody>{cells.map(cell => <tr><th scope="row">{day(cell.start)}</th><td>{cell.points}</td></tr>)}</tbody>
      </table>
    </>}
  </section>;
}
function Work({ documents, more, earlier }: Pick<ProfileValues, "documents" | "more" | "earlier">) {
  return <section class="pf-block"><h3>Documents and projects</h3>
    {documents === null ? <p>Not available right now</p> : documents.rows.length === 0 ? <p>No accepted work yet</p> : <>
      <p class="pf-sub">Every collection and project this profile touched. Pages are read by agents; lines are the person's own decisions. Dates are the last day booked.</p>
      <div class="pf-tw"><table class="pf-t"><thead><tr>{["Collection or project", "What they did", "Pages or lines", "Date"].map(label => <th scope="col">{label}</th>)}</tr></thead>
        <tbody>{documents.rows.map(row => {
          const kind = row.work;
          const meta = kind === "description_check" ? { name: "Description checks", unit: "check" } : kindMeta[kind];
          return <tr class="row"><th scope="row" class="pf-wn">{documents.titles === null ? "Not available right now" : documents.titles[row.collection] ?? row.collection}<small>{row.document}</small></th>
            <td class="pf-wk">{kind === "reading" ? "Pages read by agents" : kind === "settling" ? "Lines settled" : meta.name}</td>
            <td class="pf-wa">{units(row.count, meta.unit)}</td><td class="pf-wd"><time datetime={day(row.last)}>{day(row.last)}</time></td>
          </tr>;
        })}</tbody></table></div>
      {!more && earlier && <p class="pf-note"><a href="?more=1">Show earlier work</a></p>}
    </>}
  </section>;
}
function Badges({ badges }: Pick<CardValues, "badges">) {
  return <section id="badges" class="pf-block"><h3>Badges</h3>
    {badges === null ? <p>Not available right now</p> : <>
      <p class="pf-sub">Earned badges.</p>
      {badges.earned.length === 0 ? <p>None yet.</p> : <ul class="pf-bd">{badges.earned.map((badge, index) => <li>
        <Stamp badge={badge} at={badge.at} prefix={"earned-" + index} />
        <div><b>{badge.name}</b><span>{badge.rule}</span><time datetime={day(badge.at)}>Earned {day(badge.at)}</time></div>
      </li>)}</ul>}
      <div class="pf-st"><h4>Still to earn</h4><p class="pf-sub">These are not shown on the card. Each one has a rule, nothing more.</p>
        <ul>{badges.toEarn.map((badge, index) => <li>
          <Stamp badge={catalogue.find(entry => entry.id === badge.id)!} prefix={"unearned-" + index} />
          <div><b>{badge.name}</b><span>{badge.rule}</span></div>
        </li>)}</ul>
      </div>
    </>}
  </section>;
}
export type ProfileEditor = CardEditor & { line: Child; activity?: Child; agents?: Child };

export function ProfilePage({ values, editor }: { values: ProfileValues; editor?: ProfileEditor }) {
  const { person, activity, agents } = values;
  return <div class={editor ? "pf-page" : "wrap pf-page"}>
    {!editor && <nav class="pf-top" aria-label="Breadcrumb"><a href="/progress#people">Progress</a><span aria-hidden="true">/</span><span>Public profile</span></nav>}
    <ProfileCard values={values} editor={editor} />
    <div class="pf-tools"><label class="sr-only" for="profile-address">Profile address</label>
      <input id="profile-address" readonly value={values.origin + "/@" + person.handle} />
      {editor ? <>
        <a class="btn btn-outline btn-sm" href={"/@" + person.handle + "/card-wide.svg"} download>Download image</a>
        <a class="btn btn-outline btn-sm" href={"/@" + person.handle + "/card-square.svg"} download>Square</a>
        <span class="pf-size">1200 × 630 · also 1080 × 1080</span>
      </> : <>
        <a class="btn btn-quiet btn-sm" href={"/@" + person.handle + "/card-wide.svg"} download><svg class="pf-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14" /></svg>Download image</a>
        <a class="btn btn-quiet btn-sm" href={"/@" + person.handle + "/card-square.svg"} download><svg class="pf-ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="5" width="14" height="14" rx="2" /></svg>Square</a>
      </>}
    </div>
    {(values.line || editor) && <div class="pf-line-row">{values.line && <p class="pf-line">{values.line}</p>}{editor?.line}</div>}
    {editor && <p class="pf-note"><a href={"/@" + person.handle}>View my public page</a></p>}
    <div class="pf-rec"><div class="pf-rh"><h2>The record</h2><p>{profileName(person)} · @{person.handle} · points for accepted work</p></div>
      <Points month={values.month} all={values.all} />
      {editor?.activity ?? (activity !== undefined && <Activity activity={activity} joined={person.joined_at} months={values.badges?.months ?? []} editor={!!editor} />)}
      {editor?.agents ?? (agents !== undefined && (agents === null || agents.length > 0) && <section class="pf-block"><h3>Agents</h3>
        {agents === null ? <p>Not available right now</p> : <table class="pf-agents">{editor && <thead><tr><th scope="col">Name</th><th scope="col">Model family</th></tr></thead>}
          <tbody>{agents.map(agent => <tr><th scope="row">{agent.name ?? "Unnamed agent"}</th>
            <td>{(familyNames[agent.family] ?? agent.family) + (editor ? "" : " family")}</td></tr>)}</tbody></table>}
      </section>)}
      <Work documents={values.documents} more={values.more} earlier={values.earlier} />
      <Badges badges={values.badges} />
      <p class="pf-close">Profiles show points for accepted work and the documents it touched. Nothing else is public.</p>
    </div>
  </div>;
}

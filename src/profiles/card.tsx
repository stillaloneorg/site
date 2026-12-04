import { Logo } from "../design/logo";
import { Stamp } from "../design/stamps";
import { boards, type Placing } from "../rankings/board";
import { ordinal } from "../rankings/page";
import type { Badges } from "./badges";
import { bestPlace, placeWords, type ProfilePerson } from "./reads";

export type CardValues = {
  person: Pick<ProfilePerson, "handle" | "display_name" | "joined_at" | "links">;
  month: Placing;
  badges: Badges | null;
  team: { name: string } | undefined | null;
};
const linkKinds = new Set(["Website", "X", "GitHub", "Other"]);
function links(raw: string | null): { kind: string; url: string; host: string }[] {
  try {
    const parsed: unknown = JSON.parse(raw ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, 5).flatMap(entry => {
      if (!entry || typeof entry.url !== "string" || !linkKinds.has(entry.kind)) return [];
      try {
        const url = new URL(entry.url);
        return url.protocol === "https:" && !url.username && !url.password
          ? [{ kind: entry.kind as string, url: url.href, host: url.host }] : [];
      } catch { return []; }
    });
  } catch { return []; }
}
export const number = (value: number) => value.toLocaleString("en-US");
export const profileName = (person: CardValues["person"]) => person.display_name || person.handle;

export function ProfileCard({ values, download = false, square = false }: {
  values: CardValues; download?: boolean; square?: boolean;
}) {
  const { person, month, badges, team } = values;
  const best = bestPlace(month, boards);
  const words = placeWords(best, month.season);
  const place = best ? ordinal(best.place) : "";
  const label = words?.slice(place.length + 1).split(", ");
  const name = profileName(person);
  return <div id="card" class={"pf-card" + (square ? " pc-sq" : "")}>
    <div class="pc-in"><div class="pc-main">
      <div class="pc-info">
        <div class="pc-logo"><Logo /></div>
        <div class="pc-id">
          <h1 class="pc-n">{name}</h1>
          <div class="pc-h">@{person.handle}{team && <><span aria-hidden="true">·</span><span class="pc-team">Team {team.name}</span></>}{team === null && <span>Not available right now</span>}</div>
          <div class="pc-m"><span class="pc-links">{links(person.links).map(link => download
            ? <span class="pc-host">{link.host}</span>
            : <a class="pc-link" href={link.url} rel="nofollow ugc noopener" aria-label={link.kind + ": " + link.host}>
              <svg viewBox="0 0 20 20" aria-hidden="true"><path d={link.kind === "X" ? "M4 4l12 12M16 4L4 16" : link.kind === "GitHub" ? "M6 16v-3M14 16v-3M5 7L4 3l4 2h4l4-2-1 4c4 7-14 7-10 0Z" : link.kind === "Website" ? "M10 2a8 8 0 1 0 0 16 8 8 0 0 0 0-16ZM2 10h16M10 2c-5 5-5 11 0 16 5-5 5-11 0-16Z" : "M8 12l4-4M7 11l-2 2a3 3 0 0 0 4 4l3-3M8 6l3-3a3 3 0 0 1 4 4l-2 2"} /></svg>
            </a>)}</span>
            <p class="pc-s">Volunteer since {new Date(person.joined_at * 1000).toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })}</p>
          </div>
        </div>
        <div class="pc-r">
          {month.status === "unavailable" ? <p class="pc-place">Not available right now</p> : best && <>
            <div class="pc-place"><b>{place}</b><span>{label?.slice(0, -1).join(", ")}<i>{label?.at(-1)}</i></span></div>
            <p class="pc-asof">as of {new Date(month.asOf! * 1000).toISOString().slice(11, 16)} UTC · {download ? <span>See on Rankings</span> : <a href={month.url}>See on Rankings</a>}</p>
          </>}
          {month.status === "unavailable" ? <p class="pc-pts">Not available right now</p>
            : <p class="pc-pts"><b>{number(month.boards.overall?.points ?? 0)}</b> <span>points this month</span></p>}
        </div>
        <div class="pc-st">{badges === null ? <p>Not available right now</p> : <>
          {badges.earned.slice(0, 6).map((badge, index) => <Stamp badge={badge} at={badge.at} prefix={"card-" + index} />)}
          {badges.earned.length > 6 && (download ? <span class="pc-more">+{badges.earned.length - 6}</span> : <a class="pc-more" href="#badges">+{badges.earned.length - 6}</a>)}
        </>}</div>
      </div>
      <div class="pc-pic"><p>No finished work to show yet.</p></div>
    </div><div class="pc-foot"><b>stillalone.org/@{person.handle}</b><span>points for accepted work</span></div></div>
  </div>;
}

import type { Child } from "hono/jsx";
import { Logo } from "../design/logo";
import { Stamp } from "../design/stamps";
import { boards, rankingsUrl, type Placing } from "../rankings/board";
import { ordinal } from "../rankings/page";
import type { Badges } from "./badges";
import { bestPlace, placeWords, type ProfilePerson } from "./reads";
import { shapes, type Share } from "./share";

export type CardValues = {
  person: Pick<ProfilePerson, "handle" | "display_name" | "joined_at" | "links">;
  month: Placing;
  badges: Badges | null;
  team: { id: string; name: string } | undefined | null;
  share: Share | undefined | null;
  origin: string;
};
const linkKinds = new Set(["Website", "X", "GitHub", "Other"]);
// Invariant 6: no profile shows an address of this site or its staging host (sign-in or pairing links included).
export const siteHost = (host: string, own = "") => {
  const name = host.toLowerCase().replace(/\.$/, "");
  return name === own.toLowerCase().replace(/\.$/, "") || /(?:^|\.)stillalone\.org$/.test(name);
};
// The same rule for free text: a sign-in or pairing path on this site or the request's own host.
export function sitePrivatePath(text: string, own = "") {
  return Array.from(text.matchAll(/([a-z0-9.-]+)(?::\d*)?[\/\\]+(?:l[\/\\]|pair)/gi)).some(match => siteHost(match[1], own));
}
// An agent key or a pairing claim (src/agents/pairing.ts), also one cut short by a field's length limit.
export const holdsKey = (text: string) => /s[ac]_[\w-]{43}|(?<![A-Za-z0-9])s[ac]_[\w-]{20,}/.test(text);
export function profileLinks(raw: string | null): { kind: string; url: string; host: string }[] {
  try {
    const parsed: unknown = JSON.parse(raw ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, 5).flatMap(entry => {
      if (!entry || typeof entry.url !== "string" || !linkKinds.has(entry.kind)) return [];
      try {
        const url = new URL(entry.url);
        return url.protocol === "https:" && !url.username && !url.password && !siteHost(url.hostname)
          ? [{ kind: entry.kind as string, url: url.href, host: url.host }] : [];
      } catch { return []; }
    });
  } catch { return []; }
}
export const number = (value: number) => value.toLocaleString("en-US");
export const profileName = (person: CardValues["person"]) => person.display_name || person.handle;

export type CardEditor = { name: Child; handle: Child; links: Child; team?: Child };

const icon = (d: string) => <svg class="pf-ic" viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;
// Copy link and Share need the script; the rest are plain links.
function CardTools({ handle, share, origin }: { handle: string; share: Share | undefined | null; origin: string }) {
  const read = share ? "?read=" + encodeURIComponent(share.document) : "", link = origin + "/@" + handle + read;
  const picture = (file: string) => "/@" + handle + "/" + file + read;
  return <div class="pf-tools" data-card-link={link} data-text={share?.text}>
    {share && <a class="btn btn-sm pf-post" rel="noopener" href={"https://x.com/intent/post?" + new URLSearchParams({ text: share.text, url: link })}>Post on X</a>}
    {share && <button class="btn btn-quiet btn-sm" type="button" data-share={picture(shapes.tall.file)} data-name={"stillalone-" + handle + ".png"} hidden>{icon("M12 15V4M8 8l4-4 4 4M5 13v6h14v-6")}Share</button>}
    {share && <span class="pf-save"><a class="btn btn-quiet btn-sm" href={picture(shapes.wide.file) + "&save=1"} download>{icon("M12 4v11M8 11l4 4 4-4M5 19h14")}Save picture</a>
      <a class="pf-tall" href={picture(shapes.tall.file) + "&save=1"} download aria-label="Save the tall picture">Tall</a></span>}
    <button class="btn btn-quiet btn-sm" type="button" data-copy hidden>Copy link</button>
    <span class="pf-said" role="status"></span>
    <script type="module" src="/assets/profiles/v3/card.js" />
  </div>;
}

export function ProfileCard({ values, editor }: { values: CardValues; editor?: CardEditor }) {
  const { person, month, badges, team, share } = values;
  const best = bestPlace(month, boards);
  const words = placeWords(best, month.season);
  const place = best ? ordinal(best.place) : "";
  const label = words?.slice(place.length + 1).split(", ");
  const name = profileName(person);
  const links = profileLinks(person.links);
  return <div id="card" class={"pf-card" + (share === undefined ? " pc-solo" : "")}>
    <div class="pc-in"><div class="pc-main">
      <div class="pc-info">
        <div class="pc-logo"><Logo /></div>
        <div class="pc-id">
          <div class="pc-name-row">{editor ? <h2 class="pc-n">{name}</h2> : <h1 class="pc-n">{name}</h1>}{editor?.name}</div>
          <div class="pc-h">@{person.handle}{editor?.team}{team && <span class="pc-team-group"><span aria-hidden="true">·</span><span class="pc-team">Team <a class="pc-team-name" href={`/team/${team.id}`}>{team.name}</a></span></span>}{team === null && <span>Not available right now</span>}</div>
          {editor?.handle}
          <div class="pc-m">{links.length > 0 && <span class="pc-links">{links.map(link => <a class="pc-link" href={link.url} rel="nofollow ugc noopener" aria-label={link.kind + ": " + link.host}>
              <svg viewBox="0 0 24 24" aria-hidden="true">{(link.kind === "Website" || link.kind === "Other") && <circle cx="12" cy="12" r="9" />}<path d={link.kind === "X" ? "M5 5l14 14M19 5L5 19" : link.kind === "GitHub" ? "M8 8l-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14" : "M3 12h18M12 3c2.6 2.6 4 5.7 4 9s-1.4 6.4-4 9c-2.6-2.6-4-5.7-4-9s1.4-6.4 4-9z"} /></svg>
            </a>)}</span>}
            {editor?.links}<p class="pc-s">Volunteer since {new Date(person.joined_at * 1000).toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })}</p>
          </div>
        </div>
        <div class="pc-r">
          {month.status === "unavailable" ? <p class="pc-place">Not available right now</p> : best && <>
            <div class="pc-place"><b>{place}</b><span>{label?.slice(0, -1).join(", ")}<i>{label?.at(-1)}</i></span></div>
            <p class="pc-asof">as of {new Date(month.asOf! * 1000).toISOString().slice(11, 16)} UTC · <a href={rankingsUrl({ view: "people", period: "month", collection: null }, person.handle)}>See on Progress</a></p>
          </>}
          {month.status === "unavailable" ? <p class="pc-pts">Not available right now</p>
            : <p class="pc-pts"><b>{number(month.boards.overall?.points ?? 0)}</b> <span>points this month</span></p>}
        </div>
        <div class="pc-st">{badges === null ? <p>Not available right now</p> : <>
          {badges.earned.slice(0, 6).map((badge, index) => <Stamp badge={badge} at={badge.at} prefix={"card-" + index} />)}
          {badges.earned.length > 6 && <a class="pc-more" href="#badges">+{badges.earned.length - 6}</a>}
        </>}</div>
        {!share && <CardTools handle={person.handle} share={share} origin={values.origin} />}
      </div>
      {share === null && <div class="pc-pic"><p>Not available right now</p></div>}
      {share && <div class="pc-pic">
        <img src={`/@${person.handle}/${shapes.wide.file}?read=${encodeURIComponent(share.document)}`} width={shapes.wide.width} height={shapes.wide.height}
          alt={`${share.title} @${person.handle}, ${share.count}.`} />
        <CardTools handle={person.handle} share={share} origin={values.origin} />
      </div>}
    </div><div class="pc-foot"><b>stillalone.org/@{person.handle}</b><span>points for accepted work</span></div></div>
  </div>;
}

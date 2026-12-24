import type { Context } from "hono";
import { shellUser, now, type AccountEnv } from "../accounts/session";
import { cookieTheme, Shell } from "../design/shell";
import { indexWithWork } from "../discovery/indexing";
import { errorHandler } from "../pages/routes";
import { readBadges } from "./badges";
import { profileName, sitePrivatePath, type CardValues } from "./card";
import { profileSvg } from "./images";
import { ProfilePage, type ProfileValues } from "./page";
import { documents, placings, profilePerson, publicAgents, teamName, weeks, type ProfilePerson } from "./reads";

const unavailable = "Not available right now. Try again in a minute.";
async function cardValues(c: Context<AccountEnv>, handle: string, at: number): Promise<CardValues | null | undefined> {
  const person = await profilePerson(c.env.DB, handle);
  if (!person) return person;
  const [places, badges, team] = await Promise.all([
    placings(c.env.DB, person.id, at), readBadges(c.env.DB, person.id),
    person.show_team ? teamName(c.env.DB, person, at) : undefined,
  ]);
  if (places.month.status === "unknown" || places.all.status === "unknown") return undefined;
  return { person, month: places.month, badges, team };
}

export async function readProfileValues(c: Context<AccountEnv>, person: ProfilePerson, at: number): Promise<ProfileValues> {
  const more = c.req.query("more") === "1";
  const [places, badges, activity, work, agents, team] = await Promise.all([
    placings(c.env.DB, person.id, at), readBadges(c.env.DB, person.id),
    person.show_activity ? weeks(c.env.DB, person.id, at) : undefined,
    // One sentinel row answers whether the eight-row view has earlier work.
    documents(c.env.DB, person.id, more ? 200 : 9),
    person.show_agents ? publicAgents(c.env.DB, person.id) : undefined,
    person.show_team ? teamName(c.env.DB, person, at) : undefined,
  ]);
  return {
    person, month: places.month, all: places.all, badges, activity, agents, team,
    line: person.line && !sitePrivatePath(person.line, new URL(c.req.url).hostname) ? person.line : null, documents: work && { ...work, rows: more ? work.rows : work.rows.slice(0, 8) },
    more, earlier: !more && (work?.rows.length ?? 0) > 8, origin: new URL(c.req.url).origin,
  };
}

export async function publicProfile(c: Context<AccountEnv, "/:handle">) {
  const at = now();
  const handle = c.req.param("handle").slice(1);
  const person = await profilePerson(c.env.DB, handle);
  if (person === undefined) return c.notFound();
  if (person === null) return errorHandler(new Error("Profile unavailable"), c);
  const values = await readProfileValues(c, person, at);
  if (values.month.status === "unknown" || values.all.status === "unknown") return c.notFound();
  c.header("Cache-Control", "private, no-cache");
  indexWithWork(c, values.all.status);
  const canonical = values.origin + "/@" + person.handle, name = profileName(person);
  const description = `${name} (@${person.handle}) on Still Alone: points for accepted work, badges and the documents their agents read.`;
  const html = (<Shell title={name + " (@" + person.handle + ")"} theme={cookieTheme(c)}
    user={shellUser(c)} description={description} canonical={canonical} structured={{
      "@context": "https://schema.org", "@type": "ProfilePage", url: canonical, inLanguage: "en",
      mainEntity: { "@type": "Person", name, alternateName: "@" + person.handle, identifier: person.handle, url: canonical },
    }}>
    <link rel="stylesheet" href="/assets/profiles/v2/profiles.css" />
    <ProfilePage values={values} />
  </Shell>).toString();
  return c.html("<!doctype html>" + html);
}

export async function profileCard(c: Context<AccountEnv, "/:handle">) {
  const values = await cardValues(c, c.req.param("handle").slice(1), now());
  if (values === undefined) return c.notFound();
  c.header("Cache-Control", "private, no-cache");
  // D-6: a failed team or collection-title read answers 503, never an image with a gap.
  if (values === null || values.badges === null || values.badges.gap || values.team === null
    || values.month.status === "unavailable") return c.text(unavailable, 503);
  const square = c.req.path.endsWith("/card-square.svg");
  try {
    async function sheet(path: string) {
      const response = await c.env.ASSETS.fetch(new Request(new URL(path, c.req.url)));
      if (!response.ok) throw new Error("Image style unavailable");
      return response.text();
    }
    const [tokens, card] = await Promise.all([
      sheet("/assets/v4/tokens.css"), sheet("/assets/profiles/v1/card.css"),
    ]);
    const svg = profileSvg(values, square, cookieTheme(c), { tokens, card });
    return c.body(svg, 200, {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": `attachment; filename="stillalone-${values.person.handle}-${square ? "square" : "wide"}.svg"`,
    });
  } catch {
    return c.text(unavailable, 503);
  }
}

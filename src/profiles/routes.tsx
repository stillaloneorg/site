import type { Context } from "hono";
import { encodeBase64 } from "hono/utils/encode";
import { shellUser, now, type AccountEnv } from "../accounts/session";
import { cookieTheme, Shell } from "../design/shell";
import { indexWithWork } from "../discovery/indexing";
import { errorHandler } from "../pages/routes";
import { ordinal } from "../rankings/page";
import { readBadges } from "./badges";
import { profileName, sitePrivatePath } from "./card";
import { cardStamps, cardSvg, imageAspect } from "./images";
import { ProfilePage, type ProfileValues } from "./page";
import { documents, placings, profilePerson, publicAgents, teamName, weeks, type ProfilePerson } from "./reads";
import { draw, png, renderer, sheet } from "./render";
import { readShare, sharedWork, shapes, shareWords, type Shape } from "./share";

export async function readProfileValues(c: Context<AccountEnv>, person: ProfilePerson, at: number): Promise<ProfileValues> {
  const more = c.req.query("more") === "1";
  const [places, badges, activity, work, agents, team, share] = await Promise.all([
    placings(c.env.DB, person.id, at), readBadges(c.env.DB, person.id),
    person.show_activity ? weeks(c.env.DB, person.id, at) : undefined,
    // One sentinel row answers whether the eight-row view has earlier work.
    documents(c.env.DB, person.id, more ? 200 : 9),
    person.show_agents ? publicAgents(c.env.DB, person.id) : undefined,
    person.show_team ? teamName(c.env.DB, person, at) : undefined,
    readShare(c, person, at),
  ]);
  return {
    share, person, month: places.month, all: places.all, badges, activity, agents, team,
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
  const { share } = values;
  const preview = share ? {
    title: `@${person.handle} is reading the UFO files`, description: share.description, alt: share.title + " @" + person.handle + ", " + share.count + ".",
    image: canonical + "/" + shapes.wide.file + "?read=" + encodeURIComponent(share.document), width: shapes.wide.width, height: shapes.wide.height,
  } : undefined;
  const html = (<Shell title={name + " (@" + person.handle + ")"} theme={cookieTheme(c)}
    user={shellUser(c)} description={description} canonical={canonical} preview={preview} structured={{
      "@context": "https://schema.org", "@type": "ProfilePage", url: canonical, inLanguage: "en",
      mainEntity: { "@type": "Person", name, alternateName: "@" + person.handle, identifier: person.handle, url: canonical },
    }}>
    <link rel="stylesheet" href="/assets/profiles/v3/profiles.css" />
    <ProfilePage values={values} />
  </Shell>).toString();
  return c.html("<!doctype html>" + html);
}

// Raise it when the drawing changes: finished pictures are kept under a key of everything drawn.
const drawing = 1;

export const profileCard = (shape: Shape) => async (c: Context<AccountEnv, "/:handle">) => {
  c.header("Cache-Control", "private, no-cache");
  try {
    const at = now(), person = await profilePerson(c.env.DB, c.req.param("handle").slice(1));
    if (person === undefined) return c.notFound();
    if (person === null) throw new Error("Profile unavailable");
    const [works, places, badges] = await Promise.all([
      sharedWork(c, person.id, c.req.query("read") ?? null), placings(c.env.DB, person.id, at), readBadges(c.env.DB, person.id),
    ]);
    // A failed read answers 503, never a picture with a gap.
    if (badges === null || badges.gap || places.month.status === "unavailable") throw new Error("Profile unavailable");
    for (const work of works) {
      const scan = await c.env.SCANS.get(work.object + ".page");
      if (!scan || scan.customMetadata?.sha256 !== work.page) {
        await scan?.body.cancel();
        continue;
      }
      const { read, count } = shareWords(work), place = places.month.boards.overall?.place;
      const card = { handle: person.handle, read, count, place: place && place <= 100 ? ordinal(place) + " this month" : null, stamps: cardStamps(badges.earned) };
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify([drawing, shape, work.page, card])));
      const key = new URL(c.req.url).origin + "/_card/" + encodeBase64(digest).replaceAll("/", "_").replaceAll("+", "-");
      const kept = await caches.default.match(key);
      let picture: BodyInit;
      if (kept) {
        await scan.body.cancel();
        picture = kept.body!;
      } else {
        picture = await makePicture(c, card, shape, new Uint8Array(await scan.arrayBuffer()));
        await caches.default.put(key, new Response(picture, { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=86400" } }));
      }
      return new Response(picture, { headers: {
        "Content-Type": "image/png", "X-Content-Type-Options": "nosniff",
        // Staging shows scans to signed-in people only, so no shared cache may keep its pictures.
        "Cache-Control": (c.env.ENVIRONMENT === "staging" ? "private" : "public") + ", max-age=300",
        "Content-Disposition": c.req.query("save") === "1" ? `attachment; filename="stillalone-${person.handle}.png"` : "inline",
      } });
    }
    return c.notFound();
  } catch (error) {
    console.error("Profile picture failed", error instanceof Error ? error.message : "");
    return c.text("Not available right now. Try again in a minute.", 503);
  }
};

async function makePicture(c: Context<AccountEnv>, card: Parameters<typeof cardSvg>[0], shape: Shape, scan: Uint8Array<ArrayBuffer>) {
  const { origin } = new URL(c.req.url);
  const [tokens, style, made] = await Promise.all([...["/assets/v6/tokens.css", "/assets/profiles/card/v1/card.css"].map(async path => {
    const response = await c.env.ASSETS.fetch(new Request(origin + path));
    if (!response.ok) throw new Error("Image style unavailable");
    return response.text();
  }), renderer(c.env.ASSETS, origin)] as [Promise<string>, Promise<string>, ReturnType<typeof renderer>]);
  const page = await png(sheet(await made.decode(scan.buffer), imageAspect(shape), shape === "tall" ? 1000 : 780));
  return draw(made, cardSvg(card, shape, "data:image/png;base64," + encodeBase64(page.buffer), { tokens, card: style }));
}

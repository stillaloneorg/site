import type { Context } from "hono";

const directives = "User-agent: *\nDisallow: /archive/_scan\nDisallow: /sightings*decade=\nDisallow: /sightings*conclusion=\nDisallow: /sightings*place=\n";

export function robots(c: Context<{ Bindings: { ENVIRONMENT: string } }>) {
  const sitemap = c.env.ENVIRONMENT === "production"
    ? "\nSitemap: " + new URL(c.req.url).origin + "/sitemap.xml\n" : "";
  return c.text(directives + sitemap, 200, { "Content-Type": "text/plain; charset=utf-8" });
}

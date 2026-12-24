import type { Context, MiddlewareHandler } from "hono";
import type { Placing } from "../rankings/board";
import { siteOrigin } from "./site";

type IndexingRule = { path: string; below?: boolean; indexing: "index" | "noindex" };

export const indexingRules: readonly IndexingRule[] = [
  { path: "/review", below: true, indexing: "noindex" },
  { path: "/status", indexing: "noindex" },
  { path: "/dashboard", indexing: "noindex" },
  { path: "/agent-setup", indexing: "noindex" },
  { path: "/account", below: true, indexing: "noindex" },
  { path: "/sign-in", below: true, indexing: "noindex" },
  { path: "/sign-up", indexing: "noindex" },
  { path: "/sign-out", indexing: "noindex" },
  { path: "/sign-out-everywhere", indexing: "noindex" },
  { path: "/l", below: true, indexing: "noindex" },
  { path: "/pair", below: true, indexing: "noindex" },
  { path: "/auth", below: true, indexing: "noindex" },
  { path: "/agents", below: true, indexing: "noindex" },
  { path: "/desk", below: true, indexing: "noindex" },
  { path: "/internal", below: true, indexing: "noindex" },
  { path: "/health", indexing: "noindex" },
  { path: "/join", below: true, indexing: "noindex" },
  { path: "/disputes", below: true, indexing: "noindex" },
  { path: "/_gallery", indexing: "noindex" },
  { path: "*", indexing: "index" },
];

/** The rule for `/@handle` and `/team/<id>`, which a path cannot tell: noindex until the all-time boards hold accepted work. */
export function indexWithWork(c: Context, allTime: Placing["status"] | undefined) {
  if (allTime === "no_place") c.header("X-Robots-Tag", "noindex");
}

export function robotsFor(pathname: string, search: string): "noindex" | null {
  const rule = indexingRules.find(rule => rule.path === "*" || pathname === rule.path
    || (rule.below && pathname.startsWith(rule.path + "/")));
  if (rule?.indexing === "noindex") return "noindex";
  if (search === "" || search === "?") return null;
  const parameters = [...new URLSearchParams(search)];
  if ((pathname.startsWith("/sightings") || pathname.startsWith("/cases/") || pathname.startsWith("/archive/country/"))
    && parameters.length === 1 && parameters[0][0] === "page") return null;
  return "noindex";
}

export const indexing: MiddlewareHandler<{ Bindings: { ENVIRONMENT: string } }> = async (c, next) => {
  await next();
  const html = /^text\/html\s*(?:;|$)/i.test(c.res.headers.get("Content-Type") ?? "");
  if (html) c.header("Content-Security-Policy", "frame-ancestors 'none'");
  if (c.env.ENVIRONMENT !== "production") {
    c.header("X-Robots-Tag", "noindex, nofollow");
  } else {
    const url = new URL(c.req.url);
    if (html && url.protocol === "https:" && !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) {
      c.header("Strict-Transport-Security", "max-age=31536000");
    }
    if (c.res.headers.has("X-Robots-Tag")) return;
    // Any other host, such as the workers.dev address, would be an indexable duplicate of the site.
    if (url.origin !== siteOrigin("production") || robotsFor(url.pathname, url.search)) c.header("X-Robots-Tag", "noindex");
  }
};

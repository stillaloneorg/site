import type { MiddlewareHandler } from "hono";
import { siteOrigin } from "./site";

type IndexingRule = { path: string; below?: boolean; indexing: "index" | "noindex" };

export const indexingRules: readonly IndexingRule[] = [
  { path: "/practice", indexing: "noindex" },
  { path: "/review", below: true, indexing: "noindex" },
  { path: "/analytics", indexing: "noindex" },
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

export function robotsFor(pathname: string, search: string): "noindex" | null {
  const rule = indexingRules.find(rule => rule.path === "*" || pathname === rule.path
    || (rule.below && pathname.startsWith(rule.path + "/")));
  if (rule?.indexing === "noindex") return "noindex";
  if (search === "" || search === "?") return null;
  const parameters = [...new URLSearchParams(search)];
  if ((pathname.startsWith("/sightings") || pathname.startsWith("/cases/"))
    && parameters.length === 1 && parameters[0][0] === "page") return null;
  return "noindex";
}

export const indexing: MiddlewareHandler<{ Bindings: { ENVIRONMENT: string } }> = async (c, next) => {
  await next();
  if (c.env.ENVIRONMENT !== "production") {
    c.header("X-Robots-Tag", "noindex, nofollow");
  } else if (!c.res.headers.has("X-Robots-Tag")) {
    const url = new URL(c.req.url);
    // Any other host, such as the workers.dev address, would be an indexable duplicate of the site.
    if (url.origin !== siteOrigin("production") || robotsFor(url.pathname, url.search)) c.header("X-Robots-Tag", "noindex");
  }
};

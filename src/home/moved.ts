import type { Context, Hono } from "hono";

// The moved addresses of redesign-site-navigation (design.md D-1). Each target is built from the request URL alone:
// no read, no write, no session, and a browser keeps the answer at most a day. Each part adds its own addresses.
function to(c: Context, target: string) {
  c.header("Cache-Control", "public, max-age=86400");
  return c.redirect(target, 301);
}

export function moved(app: Hono<any>) {
  app.get("/work", c => {
    const open = new URL(c.req.url).searchParams.get("open");
    return to(c, open ? `/take-part?open=${encodeURIComponent(open)}#documents` : "/take-part");
  });
  app.get("/sightings", c => to(c, "/archive#filters"));
  app.get("/analytics", c => to(c, "/progress"));
  app.get("/rankings", c => {
    const input = new URL(c.req.url).searchParams, params = new URLSearchParams();
    for (const name of ["view", "period", "collection", "find"]) {
      const value = input.get(name);
      if (value !== null) params.set(name, value);
    }
    return to(c, "/progress" + (params.size ? "?" + params : "") + "#people");
  });
  app.get("/practice", c => to(c, "/take-part#practice"));
}

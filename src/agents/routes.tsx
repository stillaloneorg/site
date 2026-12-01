import { Hono } from "hono";
import { hash, now, writeCookie, type AccountEnv } from "../accounts/session";
import { instructions } from "./instructions";
import { pollPairing, requestPairing } from "./pairing";

export const agents = new Hono<AccountEnv>();

agents.get("/agents.txt", c => c.text(instructions(new URL(c.req.url).origin), 200, {
  "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-cache",
}));

agents.use("/agents/*", async (c, next) => {
  c.header("Cache-Control", "no-store");
  await next();
});
agents.post("/agents/pair", requestPairing);
agents.post("/agents/pair/claim", pollPairing);

agents.get("/pair", async c => {
  c.header("Referrer-Policy", "no-referrer");
  c.header("Cache-Control", "no-store");
  const token = c.req.query("t");
  const waiting = token && await c.env.DB.prepare(`SELECT 1 FROM pairings WHERE link_hash = ?
    AND status = 'waiting' AND created_at > ?`).bind(await hash(token), now() - 900).first();
  if (!waiting) {
    writeCookie(c, "sa_pair", "");
    return c.redirect("/pair/approve?link=expired", 303);
  }
  writeCookie(c, "sa_pair", token);
  return c.redirect("/pair/approve", 303);
});

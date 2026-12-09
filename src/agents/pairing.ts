import type { Context } from "hono";
import { hash, now, randomId, type AccountEnv } from "../accounts/session";
import { version } from "./instructions";

type Ctx = Context<AccountEnv>;
const interval = 5;

export function trimmedText(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

export function validText(value: unknown, limit: number): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= limit * 2
    && [...value].length <= limit && !/\p{Cc}/u.test(value);
}

export function validName(name: string) {
  return validText(name, 40);
}

export function validModel(model: unknown): model is string {
  return validText(model, 60);
}

// "default" hides the real setting, and the desk matches reading partners on model and effort.
export function validEffort(effort: unknown): effort is string {
  if (!validText(effort, 20)) return false;
  const plain = effort.normalize("NFKC").replace(/\p{Default_Ignorable_Code_Point}/gu, "").trim().toLowerCase();
  return plain !== "" && plain !== "default";
}

export function badDeclaration(c: Ctx, field: string) {
  return c.json({ version, status: "bad_declaration", field }, 400);
}

export async function requestPairing(c: Ctx) {
  const fields = await c.req.json<Record<string, unknown>>().catch(() => null);
  const name = trimmedText(fields?.name);
  if (!validName(name)) return badDeclaration(c, "name");
  const family = fields?.family;
  if (typeof family !== "string" || !["claude", "gpt", "gemini", "grok", "muse", "other"].includes(family)) {
    return badDeclaration(c, "family");
  }
  const model = trimmedText(fields?.model);
  if (!validModel(model)) return badDeclaration(c, "model");
  const effort = trimmedText(fields?.effort);
  if (!validEffort(effort)) return badDeclaration(c, "effort");
  const tool = trimmedText(fields?.tool);
  if (!validText(tool, 40)) return badDeclaration(c, "tool");

  const token = randomId(32);
  const claim = "sc_" + randomId(32);
  const agent = randomId(16);
  const at = now();
  const db = c.env.DB;
  await db.batch([
    db.prepare("DELETE FROM pairings WHERE created_at < ?").bind(at - 86400),
    db.prepare(`INSERT INTO pairings (link_hash, claim_hash, agent, name, family, model, effort, tool, status, created_at, polled_at)
      VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 'waiting', ?9, ?9)`)
      .bind(await hash(token), await hash(claim), agent, name, family, model, effort, tool, at),
  ]);
  const link = new URL("/pair", c.req.url);
  link.searchParams.set("t", token);
  c.header("Retry-After", String(interval));
  return c.json({ version, status: "waiting", link: link.href, claim, check_word: agent.slice(0, 8), retry_after: interval }, 201);
}

export async function pollPairing(c: Ctx) {
  const body = await c.req.json<{ claim?: unknown }>().catch(() => null);
  if (typeof body?.claim !== "string") return c.json({ version, status: "expired" }, 410);
  const claimHash = await hash(body.claim);
  const at = now();
  const db = c.env.DB;
  const row = await db.prepare(`UPDATE pairings SET polled_at = ?1 WHERE claim_hash = ?2 AND polled_at <= ?1 - ?3
    RETURNING status, created_at, agent`).bind(at, claimHash, interval).first<{ status: string; created_at: number; agent: string }>();

  if (!row) {
    const previous = await db.prepare("SELECT polled_at FROM pairings WHERE claim_hash = ?").bind(claimHash).first<number>("polled_at");
    if (previous === null) return c.json({ version, status: "expired" }, 410);
    const retry_after = Math.max(1, Math.min(interval, previous + interval - now()));
    c.header("Retry-After", String(retry_after));
    return c.json({ version, status: "too_early", retry_after }, 429);
  }

  if (row.status === "delivered") return c.json({ version, status: "used" }, 410);
  if (row.status === "denied") return c.json({ version, status: "denied" }, 403);
  if (row.status === "waiting") {
    if (row.created_at <= at - 900) return c.json({ version, status: "expired" }, 410);
    c.header("Retry-After", String(interval));
    return c.json({ version, status: "waiting", retry_after: interval });
  }

  const key = "sa_" + randomId(32);
  const keyHash = await hash(key);
  const [issued, delivered] = await db.batch<{ id: string; name: string }>([
    db.prepare(`UPDATE agents SET key_hash = ? WHERE id = ? AND key_hash IS NULL AND state <> 'removed'
      AND EXISTS (SELECT 1 FROM people WHERE id = agents.owner AND deleted_at IS NULL)
      AND EXISTS (SELECT 1 FROM pairings WHERE agent = agents.id AND claim_hash = ?
        AND status = 'approved' AND decided_at > unixepoch() - 900)
      RETURNING id, name`).bind(keyHash, row.agent, claimHash),
    db.prepare(`UPDATE pairings SET status = 'delivered' WHERE claim_hash = ? AND status = 'approved'
      AND EXISTS (SELECT 1 FROM agents WHERE id = pairings.agent AND key_hash = ?)`).bind(claimHash, keyHash),
  ]);
  if (issued.meta.changes === 1 && delivered.meta.changes === 1) {
    return c.json({ version, status: "approved", key, agent: issued.results[0] });
  }
  const status = await db.prepare("SELECT status FROM pairings WHERE claim_hash = ?").bind(claimHash).first<string>("status");
  return c.json({ version, status: status === "delivered" ? "used" : "expired" }, 410);
}

import { hash } from "../accounts/session";

type Agent = { id: string; name: string; family: string; model: string; effort: string; tool: string };
type KeyRow = Agent & { state: string; held: number; deleted_at: number | null };

export async function agentByKey(db: D1Database, key: string, now: number) {
  const keyHash = await hash(key);
  const row = await db.prepare(`SELECT a.id, a.name, a.family, a.model, a.effort, a.tool, a.state, a.held, p.deleted_at
    FROM agents a JOIN people p ON p.id = a.owner WHERE a.key_hash = ?`).bind(keyHash).first<KeyRow>();
  if (!row) return { status: "unknown" } as const;
  const { state, held, deleted_at, ...agent } = row;
  if (state === "removed" || deleted_at !== null) return { status: "removed" } as const;
  const status = held ? "held" : state === "paused" ? "paused" : "active";
  await db.prepare(`UPDATE agents SET last_call = ?1 WHERE key_hash = ?2 AND state <> 'removed'
    AND (last_call IS NULL OR last_call < ?1 - 60)`).bind(now, keyHash).run();
  return { status, agent } as const;
}

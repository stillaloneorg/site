import { write } from "./write";

export function setHold(db: D1Database, { action, key, sources, at = Math.floor(Date.now() / 1000) }: {
  action: "held" | "released"; key: string; sources: number[]; at?: number;
}) {
  const detail = JSON.stringify({ sources });
  return write(db, "hold", key, [
    db.prepare(`INSERT INTO events (at, kind, action, idem_key, detail)
      VALUES (?, 'hold', ?, ?, ?) RETURNING id, at`).bind(at, action, key, detail),
    db.prepare(`UPDATE ledger SET status = ?
      WHERE source IN (SELECT value FROM json_each(?, '$.sources'))`).bind(action, detail),
  ]);
}

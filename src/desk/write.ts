type Receipt = { id: number; at: number };

// The first statement inserts the event with RETURNING id, at.
export async function write(db: D1Database, kind: string, key: string, statements: D1PreparedStatement[]): Promise<Receipt> {
  const lookup = db.prepare("SELECT id, at FROM events WHERE kind = ? AND idem_key = ?").bind(kind, key);
  const existing = await lookup.first<Receipt>();
  if (existing) return existing;

  try {
    const [insert] = await db.batch<Receipt>(statements);
    return insert.results[0];
  } catch (error) {
    const committed = await lookup.first<Receipt>();
    if (committed) return committed;
    throw error;
  }
}

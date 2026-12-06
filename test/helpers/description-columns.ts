// Stand-in for add-document-descriptions' migration, which is not built yet. Delete this file when that migration is on main.
import { descriptionColumns } from "../../src/discovery/fields";

export async function addDescriptionColumns(db: D1Database) {
  // Idempotent: a test may set the schema up again on a database that already has them.
  const existing = new Set((await db.prepare("SELECT name FROM pragma_table_info('copies')").all<{ name: string }>()).results.map(row => row.name));
  for (const column of descriptionColumns) {
    // Row 16 already owns these four columns.
    if (["title", "title_en", "date", "issuer"].includes(column) || existing.has(column)) continue;
    const type = column === "summary_reported_at" ? "INTEGER" : "TEXT";
    await db.prepare(`ALTER TABLE copies ADD COLUMN ${column} ${type}`).run();
  }
}

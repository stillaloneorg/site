// Stand-in for add-document-descriptions' migration, which is not built yet. Delete this file when that migration is on main.
import { descriptionColumns } from "../../src/discovery/fields";

export async function addDescriptionColumns(db: D1Database) {
  for (const column of descriptionColumns) {
    // Row 16 already owns these four columns.
    if (["title", "title_en", "date", "issuer"].includes(column)) continue;
    const type = column === "summary_reported_at" ? "INTEGER" : "TEXT";
    await db.prepare(`ALTER TABLE copies ADD COLUMN ${column} ${type}`).run();
  }
}

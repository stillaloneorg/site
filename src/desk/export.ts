// Each table comes before the tables its declared foreign keys reference.
export const tables = ["contest_rounds", "contest_kits", "contest_entries", "contest_batches", "contest_heads", "contest_authors", "contest_prs", "contest_cursor", "science_items", "science_parents", "science_batches", "stamp_files", "publications", "dispute_people", "disputes", "ledger", "lines", "units", "files", "leases", "agents", "team_requests", "people", "handles", "teams", "flags", "english", "description_checks", "events", "job_runs", "totals"];
const pageSize = 10_000;

export async function exportDesk(db: D1Database, bucket: R2Bucket, at: number) {
  const prefix = `exports/${new Date(at * 1000).toISOString().slice(0, 10)}/`;
  const manifest = prefix + "manifest.json";

  const counts: Record<string, number> = {};
  let exported = 0;
  for (const table of tables) {
    counts[table] = 0;
    let cursor: number | undefined;
    for (let part = 1; ; part++) {
      const query = db.prepare(`SELECT rowid AS export_rowid, * FROM ${table}
        ${cursor === undefined ? "" : "WHERE rowid > ?"} ORDER BY rowid LIMIT ${pageSize}`);
      const { results } = await (cursor === undefined ? query : query.bind(cursor)).all<{ export_rowid: number }>();
      if (results.length === 0) break;
      cursor = results[results.length - 1].export_rowid;

      // One D1 page per object bounds the compressed buffer and gives R2 a known upload length.
      const encoder = new TextEncoder();
      let index = 0;
      const lines = new ReadableStream<Uint8Array>({
        pull(controller) {
          const { export_rowid, ...row } = results[index++];
          controller.enqueue(encoder.encode(JSON.stringify(row) + "\n"));
          if (index === results.length) controller.close();
        },
      });
      const gzip = lines.pipeThrough(new CompressionStream("gzip"));
      const key = prefix + table + "-" + String(part).padStart(4, "0") + ".ndjson.gz";
      await bucket.put(key, await new Response(gzip).arrayBuffer());
      counts[table] += results.length;
      exported += results.length;
      if (results.length < pageSize) break;
    }
  }
  await bucket.put(manifest, JSON.stringify({ tables: counts }));
  return exported;
}

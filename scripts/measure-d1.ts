import { applyD1Migrations, reset, type D1Migration } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { expect, it } from "vitest";
import { exportDesk } from "../src/desk/export";
import { runJob } from "../src/desk/jobs";
import { decideLine, recordReading } from "../src/desk/reading";
import { publishTotals } from "../src/desk/totals";

const bindings = env as Cloudflare.StagingEnv & { TEST_MIGRATIONS: D1Migration[] };
const pages = 50;
const at = Date.UTC(2026, 11, 1, 2) / 1000;

// Wrap only the D1 calls used by the measured paths. first() normally discards
// meta, so issue the same SELECT with all() and return its first row.
function meter(db: D1Database) {
  const stats = { queries: 0, rows_read: 0, rows_written: 0 };
  function count<T>(result: D1Result<T>) {
    stats.queries++;
    stats.rows_read += result.meta.rows_read;
    stats.rows_written += result.meta.rows_written;
    return result;
  }

  const originals = new WeakMap<D1PreparedStatement, D1PreparedStatement>();
  function wrap(stmt: D1PreparedStatement): D1PreparedStatement {
    const wrapped: D1PreparedStatement = {
      bind: (...values) => wrap(stmt.bind(...values)),
      all: async <T>() => count(await stmt.all<T>()),
      run: async <T>() => count(await stmt.run<T>()),
      first: async <T>(column?: string) => {
        const row = count(await stmt.all()).results[0];
        const value = column === undefined ? row : row?.[column];
        return (value ?? null) as T | null;
      },
      raw: stmt.raw.bind(stmt),
    };
    originals.set(wrapped, stmt);
    return wrapped;
  }
  const measured = {
    prepare: (sql: string) => wrap(db.prepare(sql)),
    batch: async <T>(statements: D1PreparedStatement[]) =>
      (await db.batch<T>(statements.map(s => originals.get(s)!))).map(count),
  } as D1Database;
  return { db: measured, stats };
}

async function size() {
  return (await bindings.DB.prepare("SELECT 1").all()).meta.size_after ?? null;
}

async function load(disagreements: boolean) {
  const empty_bytes = await size();
  const ingest = meter(bindings.DB);
  const db = ingest.db;
  await db.batch([
    db.prepare("INSERT INTO people (id, joined_at) VALUES ('owner-a', ?1), ('owner-b', ?1), ('settler', ?1)").bind(at),
    db.prepare(`INSERT INTO agents (id, owner, family, model, state) VALUES
      ('a', 'owner-a', 'alpha', 'model-a', 'active'), ('b', 'owner-b', 'beta', 'model-b', 'active')`),
  ]);
  let settled_lines = 0;
  for (let i = 0; i < pages; i++) {
    const page = `archive/d001/p${i}`;
    await db.prepare(`INSERT INTO units (id, collection, document, state, opened_at, changed_at)
      VALUES (?, 'archive', 'archive/d001', 'not_started', ?2, ?2)`).bind(page, at).run();
    const first = await recordReading(db, { page, agent: "a", attempt: page + "-a", result: "passed_checks", at });
    // Seven pages in ten have nine disagreements, the rest have eight.
    const lines = Array.from({ length: disagreements ? 8 + Number(i % 10 < 7) : 0 }, (_, j) => page + "-l" + j);
    await recordReading(db, {
      page, agent: "b", attempt: page + "-b", result: "passed_checks", comparison: { reading: first.id, lines }, at,
    });
    for (const line of lines) await decideLine(db, { line, decision: line, person: "settler", answer: "a", at });
    settled_lines += lines.length;
  }
  const size_bytes = await size();
  const check = await bindings.DB.prepare(`SELECT
    (SELECT count(*) FROM units WHERE settled_at IS NOT NULL) AS accepted,
    (SELECT count(*) FROM events WHERE kind = 'items' AND action = 'compared') AS comparisons,
    (SELECT count(*) FROM lines WHERE status = 'decided') AS decided`).first();
  expect(check).toEqual({ accepted: pages, comparisons: pages, decided: settled_lines });

  const minute = meter(bindings.DB);
  const startMinute = performance.now();
  await runJob(minute.db, "totals", at, () => publishTotals(minute.db, at));
  const minute_ms = performance.now() - startMinute;
  const nightly = meter(bindings.DB);
  const startExport = performance.now();
  await runJob(nightly.db, "export", at, () => exportDesk(nightly.db, bindings.EXPORTS, at));
  const export_ms = performance.now() - startExport;
  const manifest = await bindings.EXPORTS.get("exports/2026-12-01/manifest.json");
  expect(manifest).toBeTruthy();
  return {
    pages, settled_lines, empty_bytes, size_bytes,
    rows_read: ingest.stats.rows_read, rows_written: ingest.stats.rows_written,
    minute: { ...minute.stats, elapsed_ms: minute_ms },
    export: { ...nightly.stats, elapsed_ms: export_ms, peak_memory_bytes: null },
  };
}

it("measures agreement and settled disagreements on fresh databases", async () => {
  const A = await load(false); // The shared setup reset storage and applied the migrations.
  await reset();
  await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS);
  const B = await load(true);
  console.log(JSON.stringify({ A, B }));
});

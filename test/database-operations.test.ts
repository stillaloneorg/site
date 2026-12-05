import {
  applyD1Migrations, createExecutionContext, createScheduledController, waitOnExecutionContext, type D1Migration,
} from "cloudflare:test";
import { env } from "cloudflare:workers";
import { expect, it } from "vitest";
import worker from "../src/index";
import { tables } from "../src/desk/export";
import { readTotals } from "../src/desk/totals";
import { counts, db, decide, fileRow, first, firstReader, crashTestDummy, rows, second, secondReader } from "./desk-fixtures";

const bindings = env as Cloudflare.StagingEnv & { TEST_MIGRATIONS: D1Migration[] };
const scheduledTime = Date.parse("2026-12-01T02:00:00Z");

async function tick(cron: string) {
  const ctx = createExecutionContext();
  worker.scheduled(createScheduledController({ cron, scheduledTime }), { ...bindings, GITHUB_APP_KEY: "" }, ctx);
  await waitOnExecutionContext(ctx);
}

it("The export reads each table before the tables it references", async () => {
  for (const table of tables) {
    const { results } = await db.prepare('SELECT "table" FROM pragma_foreign_key_list(?)').bind(table).all<{ table: string }>();
    for (const { table: referenced } of results) {
      if (tables.includes(referenced)) expect(tables.indexOf(table)).toBeLessThan(tables.indexOf(referenced));
    }
  }
});

it("The export can be read back into an empty database", async () => {
  await db.exec("INSERT INTO teams (id, name) VALUES ('old', 'Old')");
  await db.exec("INSERT INTO handles (handle) VALUES ('retired_handle')");
  await firstReader("old");
  await secondReader();
  const a = await first();
  await second(a.id, ["l1"]);
  await crashTestDummy("settler");
  await decide("a2:1", "d1", "settler");
  await tick("* * * * *");
  await db.exec("INSERT INTO leases (id, agent, collection, document, taken_at, expires_at, ended_at) VALUES ('lease-a', 'agent-a', 'archive', 'portuguese-file/d001', 10, 1210, 30)");

  // Seed a cut file so the export must restore both timestamps.
  await fileRow("portuguese-file", "archive", { opened: 5, cut: 10 });
  await db.prepare(`INSERT INTO english (id, document, collection, opened_at, translation_a)
    VALUES ('export-round', 'portuguese-file/d001', 'archive', 30, ?)`).bind(a.id).run();
  await db.prepare(`INSERT INTO flags (id, round, passage, collection, language, status, opened_at, decision)
    VALUES ('export-round:p1/l1', 'export-round', 'p1/l1', 'archive', 'pt', 'open', 40, NULL)`).run();
  await db.prepare(`INSERT INTO publications (document, revision, file, repository, state, reason, opened_at)
    VALUES ('portuguese-file/d001', 1, 'portuguese-file', 'stillaloneorg/archive-staging', 'failed', 'evidence', 40)`).run();
  await db.prepare("INSERT INTO stamp_files (night, path, sha256) VALUES (?, ?, ?)")
    .bind("2026-12-01", "br/br-test/INVENTED.0.0.2/d001.md", "a".repeat(64)).run();
  const filed = await db.prepare(`INSERT INTO events (at, kind, action, idem_key, person, document, item, detail)
    VALUES (45, 'dispute', 'filed', 'report:export-fixture', 'settler', 'portuguese-file/d001', '1', '{}') RETURNING id`)
    .first<number>("id");
  await db.prepare(`INSERT INTO disputes (id, filed, collection, document, page, side, first, last, revision, since, state)
    VALUES (1, ?, 'archive', 'portuguese-file/d001', 'p1', 'original', 'l1', 'l1', 1, 45, 'open')`).bind(filed).run();
  await db.exec("INSERT INTO dispute_people (dispute, person, role, at) VALUES (1, 'settler', 'filer', 45)");
  await db.prepare("UPDATE english SET correction = ? WHERE id = 'export-round'").bind(filed).run();
  const tables = ["stamp_files", "publications", "teams", "people", "handles", "agents", "leases", "events", "disputes", "dispute_people", "english", "flags", "files", "units", "lines", "ledger", "job_runs", "totals"];
  const original: Record<string, Record<string, unknown>[]> = {};
  for (const table of tables) original[table] = await rows(`SELECT * FROM ${table} ORDER BY 1`);
  // R8 records the export attempt before it reads job_runs and success after the manifest.
  original.job_runs.push({
    job: "export", last_attempt: scheduledTime / 1000, last_success: null,
    outcome: null, items_changed: null, note: null,
  });
  original.job_runs.sort((a, b) => String(a.job).localeCompare(String(b.job)));
  await tick("0 2 * * *");
  const prefix = "exports/2026-12-01/";
  const manifest = await bindings.EXPORTS.get(prefix + "manifest.json");
  const tableCounts = Object.fromEntries(tables.map(t => [t, original[t].length]));
  expect(await manifest?.json()).toEqual({ tables: tableCounts });
  expect(await rows("SELECT outcome, items_changed FROM job_runs WHERE job = 'export'")).toEqual([{
    outcome: "ok", items_changed: Object.values(tableCounts).reduce((sum, n) => sum + n, 0),
  }]);

  for (const table of [...tables, "projects", "registry_files", "registry_cursor", "collection_totals", "hours"].reverse()) await db.exec(`DROP TABLE ${table}`);
  // Drop the temporary sign-in tables too so the migrations can run again.
  for (const table of ["sessions", "sign_in_links", "pending_sign_ups", "pairings"]) await db.exec(`DROP TABLE ${table}`);
  await db.exec("DROP TABLE d1_migrations");
  await applyD1Migrations(db, bindings.TEST_MIGRATIONS);
  for (const table of tables) {
    expect(await rows(`SELECT * FROM ${table}`)).toEqual([]);
    const object = await bindings.EXPORTS.get(prefix + table + "-0001.ndjson.gz");
    expect(object).toBeTruthy();
    const ndjson = await new Response(object!.body.pipeThrough(new DecompressionStream("gzip"))).text();
    for (const line of ndjson.trimEnd().split("\n")) {
      const row = JSON.parse(line);
      const columns = Object.keys(row);
      await db.prepare(`INSERT INTO ${table} (${columns.join(",")}) VALUES (${columns.map(() => "?")})`)
        .bind(...Object.values(row)).run();
    }
    expect(await rows(`SELECT * FROM ${table} ORDER BY 1`)).toEqual(original[table]);
  }
});

it("The minute job on an empty migrated database gives 0 and null", async () => {
  await tick("* * * * *");
  expect(await counts()).toEqual({
    events: 0, units: 0, lines: 0, people: 0, agents: 0, teams: 0, ledger: 0, job_runs: 6, totals: 1,
  });
  expect(await rows("SELECT outcome FROM job_runs WHERE job = 'registry'")).toEqual([{ outcome: "failed" }]);
  expect(await rows("SELECT outcome, items_changed, note FROM job_runs WHERE job = 'publication'")).toEqual([{
    outcome: "ok", items_changed: 0, note: null,
  }]);
  expect(await rows("SELECT outcome, items_changed, note FROM job_runs WHERE job = 'hours'")).toEqual([{
    outcome: "ok", items_changed: 0, note: null,
  }]);
  expect(await rows("SELECT outcome, items_changed, note FROM job_runs WHERE job = 'collections'")).toEqual([{
    outcome: "ok", items_changed: 0, note: null,
  }]);
  expect(await readTotals(db)).toEqual({ as_of: scheduledTime / 1000, values: {
    disputes_open: 0, disputes_waiting: 0, disputes_last: 0, disputes_last_accepted: 0,
    disputes_last_kept: 0, disputes_last_uncertain: 0, disputes_last_overtaken: 0,
    agents_24h: 0, documents_known: 0, collections_open: 0, science_open: 0,
    pages_known: 0, pages_read_once: 0, pages_read_twice: 0, pages_unread: 0, lines_waiting: 0, lines_settled_today: 0,
    english_waiting: 0, english_oldest_wait: null, flags_waiting: 0, flags_oldest_wait: null,
    documents_finished: 0, volunteers: 0, project_readers_last_seen: null, first_event_at: null,
    ...Object.fromEntries(["claude", "gpt", "gemini", "grok", "muse", "other"].flatMap(f => [
      ["second_waiting_" + f, 0], ["second_oldest_wait_" + f, null], ["second_mean_wait_" + f, null]])),
    second_waiting_day: 0,
  } });
});

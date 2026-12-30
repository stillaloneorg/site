import {
  applyD1Migrations, createExecutionContext, createScheduledController, waitOnExecutionContext, type D1Migration,
} from "cloudflare:test";
import { env } from "cloudflare:workers";
import { expect, it, vi } from "vitest";
import worker from "../src/index";
import { exportDesk, tables } from "../src/desk/export";
import { clearKept, placing, readBoards } from "../src/rankings/board";
import { askToJoin, createTeam, currentTeam, declineAsk, expectOf, joinTeam, roster } from "../src/teams/membership";
import { readTotals } from "../src/desk/totals";
import { decideLine } from "../src/desk/reading";
import { runJob } from "../src/desk/jobs";
import { awardTotalsDiffer, collectionCountsDiffer, counts, documentTotalsDiffer, db, decide, fileRow, first, firstReader, crashTestDummy, fooFighter, page, rows, second, secondReader, thirdChecked } from "./desk-fixtures";

const bindings = env as Cloudflare.StagingEnv & { TEST_MIGRATIONS: D1Migration[] };
const scheduledTime = Date.parse("2026-12-01T02:00:00Z");
const contestTables = ["contest_rounds", "contest_kits", "contest_entries", "contest_batches", "contest_heads",
  "contest_authors", "contest_prs", "contest_cursor"];

async function tick(cron: string) {
  const ctx = createExecutionContext();
  worker.scheduled(createScheduledController({ cron, scheduledTime }), { ...bindings, GITHUB_APP_KEY: "" }, ctx);
  await waitOnExecutionContext(ctx);
}

// mutation: remove contest_heads from the exported table list.
it("The export reads each table before the tables it references", async () => {
  for (const table of contestTables) expect(tables).toContain(table);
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
  await db.exec("INSERT INTO team_requests (person, team, asked_at) VALUES ('reader-a', 'old', 1)");
  await secondReader();
  const a = await first();
  await second(a.id, ["l1"]);
  await crashTestDummy("settler");
  await thirdChecked();
  await decide("a2:1", "d1", "settler");
  await tick("* * * * *");
  await db.exec("INSERT INTO leases (id, agent, collection, document, taken_at, expires_at, ended_at) VALUES ('lease-a', 'agent-a', 'archive', 'portuguese-file/d001', 10, 1210, 30)");

  // Seed a cut file so the export must restore both timestamps.
  await fileRow("portuguese-file", "archive", { opened: 5, cut: 10 });
  await db.exec("INSERT INTO recuts (document, file, event) VALUES ('portuguese-file/d001', 'portuguese-file', 1)");
  await db.prepare(`INSERT INTO english (id, document, collection, opened_at, translation_a)
    VALUES ('export-round', 'portuguese-file/d001', 'archive', 30, ?)`).bind(a.id).run();
  await db.prepare(`INSERT INTO flags (id, round, passage, collection, language, status, opened_at, decision)
    VALUES ('export-round:p1/l1', 'export-round', 'p1/l1', 'archive', 'pt', 'open', 40, NULL)`).run();
  await db.prepare(`INSERT INTO publications (document, revision, file, repository, state, reason, opened_at)
    VALUES ('portuguese-file/d001', 1, 'portuguese-file', 'stillaloneorg/archive-staging', 'failed', 'evidence', 40)`).run();
  await db.prepare("INSERT INTO stamp_files (night, path, sha256) VALUES (?, ?, ?)")
    .bind("2026-12-01", "br/br-test/INVENTED.0.0.2/d001.md", "a".repeat(64)).run();
  // Invented mirror data exercises all eight contest tables in the export and restore.
  await db.prepare("INSERT INTO contest_authors (author_id, login, seen_at) VALUES (80001, 'invented-export-author', 40)").run();
  await db.prepare("INSERT INTO contest_kits (project, kit_commit, data) VALUES ('export-contest', ?, '{}')").bind("b".repeat(40)).run();
  await db.prepare(`INSERT INTO contest_rounds (project, round, phase, close, kit_sha256, data, "commit", imported_at)
    VALUES ('export-contest', 1, 'announced', NULL, ?, '{}', ?, 40)`).bind("a".repeat(64), "c".repeat(40)).run();
  await db.prepare(`INSERT INTO contest_entries (project, pr, data, "commit") VALUES ('export-contest', 1, '{}', ?)`)
    .bind("c".repeat(40)).run();
  await db.prepare(`INSERT INTO contest_batches (project, batch, data, "commit") VALUES ('export-contest', 1, '{}', ?)`)
    .bind("c".repeat(40)).run();
  await db.prepare(`INSERT INTO contest_heads (pr, head, base, state, closed_at, project, kit, author_id, observed_at)
    VALUES (1, ?, ?, 'open', NULL, 'export-contest', 'radio-m072', 80001, 40)`)
    .bind("d".repeat(40), "c".repeat(40)).run();
  await db.prepare("INSERT INTO contest_prs (pr, project, author_id) VALUES (1, 'export-contest', 80001)").run();
  await db.prepare(`INSERT INTO contest_cursor (id, "commit", observed_at, pulls_seen_at, pulls_started_at, newest_updated_at)
    VALUES (1, ?, 40, 40, 39, '2026-12-01T00:00:00Z') ON CONFLICT(id) DO UPDATE SET "commit" = excluded."commit",
    observed_at = 40, pulls_seen_at = 40, pulls_started_at = 39, newest_updated_at = excluded.newest_updated_at`)
    .bind("c".repeat(40)).run();
  await db.prepare(`INSERT INTO description_checks (document, collection, opened_at, pins, a_event, b_event, "check", ready_at)
    VALUES ('portuguese-file/d001', 'archive', 40, '{"p1":30}', ?, ?, ?, 50)`).bind(a.id, a.id, a.id).run();
  await db.prepare(`INSERT INTO science_batches (project, batch, path, blob, method, accepted_at, branch, files, pr, head, pub_state, published_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind("ships", "first", "text", "accepted-blob", "{}", 10, "science/ships/first", "{}", 12, "head-blob", "merged", 50).run();
  await db.prepare(`INSERT INTO science_parents (project, batch, parent, ref, status, units, usable, total, unit, domain)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind("ships", "first", "log-1", "Log 1", "searched", 1, 8, 10, "entries", "Sea").run();
  await db.prepare(`INSERT INTO science_items (project, id, batch, parent, path, packet, audit, opened_at,
    a_event, a_owner, a_family, a_model, a_class, state, final, lead, closed_event, closed_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind("ships", "entry-1", "first", "log-1", "text", "{}", 1, 10, a.id, "reader-a", "claude", "claude-opus-5-5",
      "weather", "closed", "weather", 0, a.id, 40).run();
  const filed = await db.prepare(`INSERT INTO events (at, kind, action, idem_key, person, document, item, detail)
    VALUES (45, 'dispute', 'filed', 'report:export-fixture', 'settler', 'portuguese-file/d001', '1', '{}') RETURNING id`)
    .first<number>("id");
  await db.prepare(`INSERT INTO disputes (id, filed, collection, document, page, side, first, last, revision, since, state)
    VALUES (1, ?, 'archive', 'portuguese-file/d001', 'p1', 'original', 'l1', 'l1', 1, 45, 'open')`).bind(filed).run();
  await db.exec("INSERT INTO dispute_people (dispute, person, role, at) VALUES (1, 'settler', 'filer', 45)");
  await db.prepare("UPDATE english SET correction = ? WHERE id = 'export-round'").bind(filed).run();
  // One held award: reading the export back must fill the award totals without it.
  await db.exec("UPDATE ledger SET status = 'held' WHERE id = (SELECT min(id) FROM ledger)");
  const tables = ["contest_authors", "contest_cursor", "contest_kits", "contest_rounds", "contest_entries", "contest_batches",
    "contest_prs", "contest_heads", "description_checks", "stamp_files", "publications", "teams", "people", "team_requests", "handles", "agents", "leases", "events",
    "science_batches", "science_parents", "science_items", "disputes", "dispute_people", "english", "flags", "recuts", "files", "units", "lines", "ledger", "job_runs", "totals"];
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

  // Copies and passages are derived; dropping the virtual table also drops its shadow tables.
  for (const table of [...tables, "projects", "registry_files", "registry_cursor", "copies", "passages", "browse_pages", "browse_lists", "collection_totals", "file_titles", "hours", "award_totals", "document_totals", "collection_counts", "withdrawals", "deletion_links", "account_exports"].reverse()) await db.exec(`DROP TABLE ${table}`);
  // Drop the temporary sign-in tables too so the migrations can run again.
  for (const table of ["sessions", "sign_in_links", "pending_sign_ups", "pairings"]) await db.exec(`DROP TABLE ${table}`);
  await db.exec("DROP TABLE d1_migrations");
  await applyD1Migrations(db, bindings.TEST_MIGRATIONS);
  // A migration may initialise the singleton cursor before its exported row is restored.
  await db.prepare("DELETE FROM contest_cursor").run();
  for (const table of tables) {
    expect(await rows(`SELECT * FROM ${table}`)).toEqual([]);
    const object = await bindings.EXPORTS.get(prefix + table + "-0001.ndjson.gz");
    expect(object).toBeTruthy();
    const ndjson = await new Response(object!.body.pipeThrough(new DecompressionStream("gzip"))).text();
    for (const line of ndjson.trimEnd().split("\n")) {
      const row = JSON.parse(line);
      const columns = Object.keys(row);
      await db.prepare(`INSERT INTO ${table} (${columns.map(column => '"' + column + '"').join(",")}) VALUES (${columns.map(() => "?")})`)
        .bind(...Object.values(row)).run();
    }
    expect(await rows(`SELECT * FROM ${table} ORDER BY 1`)).toEqual(original[table]);
  }
  expect(await rows("SELECT count(*) AS held FROM ledger WHERE status = 'held'")).toEqual([{ held: 1 }]);
  expect(await rows("SELECT count(*) AS n FROM award_totals WHERE awards > 0")).not.toEqual([{ n: 0 }]);
  expect(await awardTotalsDiffer()).toEqual([]);
  expect(await rows("SELECT count(*) AS n FROM document_totals")).not.toEqual([{ n: 0 }]);
  expect(await documentTotalsDiffer()).toEqual([]);
  expect(await rows("SELECT count(*) AS n FROM collection_counts")).not.toEqual([{ n: 0 }]);
  expect(await collectionCountsDiffer()).toEqual([]);
});

// R2 answered one of about 870 puts with a 500 in rehearsal C8; the export puts each object at most 3 times.
function flakyExports(failures: number) {
  const attempts: string[] = [];
  const bucket = {
    put(key: string, value: ArrayBuffer | string) {
      attempts.push(key);
      if (key.endsWith(".ndjson.gz") && failures-- > 0) return Promise.reject(new Error("put: We encountered an internal error. Please try again. (10001)"));
      return bindings.EXPORTS.put(key, value);
    },
  } as unknown as R2Bucket;
  return { bucket, attempts };
}

it("The export puts a part again after a transient R2 failure", { timeout: 10_000 }, async () => {
  const at = Date.parse("2026-12-02T02:00:00Z") / 1000;
  const { bucket, attempts } = flakyExports(1);
  await runJob(db, "export", at, () => exportDesk(db, bucket, at));
  expect(attempts[0]).toBe(attempts[1]);
  expect(await rows("SELECT outcome FROM job_runs WHERE job = 'export'")).toEqual([{ outcome: "ok" }]);
  expect(await bindings.EXPORTS.get(attempts[0])).toBeTruthy();
  expect(await bindings.EXPORTS.get("exports/2026-12-02/manifest.json")).toBeTruthy();
});

it.each([1, 100, 200, 250])("The export writes each of %i rows once and in order", async count => {
  const saved = Array.from({ length: count }, (_, i) => ({ export_rowid: i + 1, id: i + 1, detail: "é".repeat(i % 7) }));
  const one = { prepare: (sql: string) => ({ all: async () => ({ results: sql.includes("FROM events") ? saved : [] }) }) } as unknown as D1Database;
  expect(await exportDesk(one, bindings.EXPORTS, Date.parse("2026-12-04T02:00:00Z") / 1000)).toBe(count);
  const object = await bindings.EXPORTS.get("exports/2026-12-04/events-0001.ndjson.gz");
  const text = await new Response(object!.body.pipeThrough(new DecompressionStream("gzip"))).text();
  expect(text).toBe(saved.map(({ export_rowid, ...row }) => JSON.stringify(row) + "\n").join(""));
});

it("The export fails after three failed puts of one part", { timeout: 15_000 }, async () => {
  const at = Date.parse("2026-12-03T02:00:00Z") / 1000;
  const { bucket, attempts } = flakyExports(3);
  await expect(runJob(db, "export", at, () => exportDesk(db, bucket, at))).rejects.toThrow("internal error");
  expect(attempts).toHaveLength(3);
  expect(new Set(attempts).size).toBe(1);
  expect(await rows("SELECT outcome, note FROM job_runs WHERE job = 'export'")).toEqual([{
    outcome: "failed", note: "put: We encountered an internal error. Please try again. (10001)",
  }]);
  expect(await bindings.EXPORTS.get("exports/2026-12-03/manifest.json")).toBeNull();
});

it("Restoring the desk preserves teams, moves, requests and credit", async () => {
  const at = Date.UTC(2026, 11, 20) / 1000;
  const M = Date.UTC(2027, 0, 1) / 1000;
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(at * 1000));
  clearKept();
  try {
    for (const id of ["founder-a", "founder-b", "reader-a", "reader-b", "asker"])
      await crashTestDummy(id);
    for (const [actor, name, open] of [["founder-a", "Alpha", true], ["founder-b", "Beta", false]] as const) {
      expect(await createTeam(db, { actor, at: at - 100, intent: "create", name, description: `${name} description`, open }))
        .toMatchObject({ ok: true, team: name.toLowerCase(), action: "team_created" });
    }
    const join = async (actor: string, team: string, time: number, intent: string) => {
      const result = await joinTeam(db, { actor, team, at: time, intent, expect: await expectOf(db, actor, time) });
      expect(result.ok).toBe(true);
      return result;
    };
    await join("reader-a", "alpha", at - 90, "initial");
    await fooFighter("agent-a", "reader-a");
    await fooFighter("agent-b", "reader-b", "gpt", "gpt-6.2-astra", "high");
    await page("restore-award");
    const a = await first(at - 80, "restore-award", "restore-first");
    await second(a.id, ["line"], at - 80, "restore-award", "restore-second");
    await thirdChecked("restore-award");
    await decideLine(db, { line: "restore-second:1", decision: "restore-decision", person: "founder-b", answer: "a", at: at - 80 });
    expect(await rows("SELECT team FROM ledger WHERE person = 'reader-a'"))
      .toEqual([{ team: "alpha" }]);
    const token = await db.prepare("SELECT invite FROM teams WHERE id = 'beta'").first<string>("invite");
    expect(token).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(await joinTeam(db, {
      actor: "reader-a", team: "beta", at: at - 70, intent: "switch", invite: token!,
      expect: await expectOf(db, "reader-a", at - 70),
    })).toMatchObject({ ok: true, action: "team_booked", n: M });
    expect(await askToJoin(db, { actor: "reader-b", team: "beta", at: at - 60, intent: "answered" }))
      .toMatchObject({ ok: true, action: "team_asked" });
    expect(await declineAsk(db, { actor: "founder-b", asker: "reader-b", at: at - 50, intent: "decline" }))
      .toMatchObject({ ok: true, action: "team_ask_declined" });
    expect(await askToJoin(db, { actor: "asker", team: "beta", at: at - 40, intent: "open" }))
      .toMatchObject({ ok: true, action: "team_asked" });

    // Read both request-time states and bypass the isolate cache on either side of the restore.
    async function views() {
      clearKept();
      const kept = await readBoards(db, at);
      expect(kept).not.toBeNull();
      return {
        teams: await rows("SELECT * FROM teams ORDER BY id"),
        people: await rows("SELECT * FROM people ORDER BY id"),
        credit: await rows("SELECT * FROM ledger ORDER BY id"),
        rosters: await Promise.all(["alpha", "beta"].flatMap(id => [roster(db, id, at), roster(db, id, M + 10)])),
        current: await Promise.all([currentTeam(db, "reader-a", at), currentTeam(db, "reader-a", M + 10)]),
        placings: await Promise.all(["alpha", "beta"].flatMap(team => (["month", "all"] as const).map(period =>
          placing(db, { team, period, collection: null, at, kept })))),
        waiting: await rows(`SELECT person, team, asked_at FROM team_requests
          WHERE team = ? AND answer IS NULL ORDER BY asked_at, person`, "beta"),
        answered: await rows(`SELECT team, answer, answered_at FROM team_requests
          WHERE person = ? AND answer IS NOT NULL ORDER BY answered_at DESC`, "reader-b"),
      };
    }
    const before = await views();
    expect(before.waiting).toEqual([{ person: "asker", team: "beta", asked_at: at - 40 }]);
    expect(before.answered).toEqual([{ team: "beta", answer: "declined", answered_at: at - 50 }]);
    expect(before.current).toEqual([
      { status: "member", id: "alpha", name: "Alpha", url: "/team/alpha" },
      { status: "member", id: "beta", name: "Beta", url: "/team/beta" },
    ]);
    expect(before.placings.slice(0, 2)).toEqual([
      expect.objectContaining({ status: "placed", boards: expect.objectContaining({ reading: { place: 1, points: 10 } }) }),
      expect.objectContaining({ status: "placed", boards: expect.objectContaining({ reading: { place: 1, points: 10 } }) }),
    ]);
    expect(before.placings.slice(2)).toEqual([
      expect.objectContaining({ status: "placed", boards: expect.objectContaining({ settling: { place: 1, points: 10 } }) }),
      expect.objectContaining({ status: "placed", boards: expect.objectContaining({ settling: { place: 1, points: 10 } }) }),
    ]);
    expect(tables).toContain("team_requests");
    expect(tables.indexOf("team_requests")).toBeLessThan(tables.indexOf("people"));
    await exportDesk(db, bindings.EXPORTS, at);
    const prefix = "exports/2026-12-20/";
    const manifest = await bindings.EXPORTS.get(prefix + "manifest.json");
    const saved = await manifest!.json<{ tables: Record<string, number> }>();
    expect(saved.tables.team_requests).toBe(2);

    // Drop children first, then rerun the same migrations as the shared test setup; copies and passages are row 16's derived tables.
    // Row 27's tables are not exported and reference people, so they go first.
    for (const table of ["withdrawals", "deletion_links", "account_exports", "copies", "passages", ...tables, "projects", "registry_files",
      "registry_cursor", "browse_pages", "browse_lists", "collection_totals", "file_titles", "hours", "award_totals", "collection_counts", "document_totals", "sessions", "sign_in_links", "pending_sign_ups", "pairings", "d1_migrations"])
      await db.exec(`DROP TABLE ${table}`);
    await applyD1Migrations(db, bindings.TEST_MIGRATIONS);
    await db.prepare("DELETE FROM contest_cursor").run();
    for (const table of [...tables].reverse()) {
      expect(await rows(`SELECT * FROM ${table}`)).toEqual([]);
      // Empty tables have no object. Populated tables in this fixture fit in one part.
      if (!saved.tables[table]) continue;
      const object = await bindings.EXPORTS.get(prefix + table + "-0001.ndjson.gz");
      expect(object).toBeTruthy();
      const ndjson = await new Response(object!.body.pipeThrough(new DecompressionStream("gzip"))).text();
      for (const line of ndjson.trimEnd().split("\n")) {
        const row = JSON.parse(line);
        const columns = Object.keys(row);
        await db.prepare(`INSERT INTO ${table} (${columns.map(column => '"' + column + '"').join(",")}) VALUES (${columns.map(() => "?")})`)
          .bind(...Object.values(row)).run();
      }
      expect(await rows(`SELECT * FROM ${table}`)).toHaveLength(saved.tables[table]);
    }
    expect(await views()).toEqual(before);
  } finally {
    clearKept();
    vi.useRealTimers();
  }
});

it("The minute job on an empty migrated database gives 0 and null", async () => {
  await tick("* * * * *");
  expect(await counts()).toEqual({
    events: 0, units: 0, lines: 0, people: 0, agents: 0, teams: 0, ledger: 0, job_runs: 9, totals: 1,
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
  expect(await rows("SELECT outcome, items_changed, note FROM job_runs WHERE job = 'copies'")).toEqual([{
    outcome: "ok", items_changed: 0, note: null,
  }]);
  expect(await readTotals(db)).toEqual({ as_of: scheduledTime / 1000, values: {
    disputes_open: 0, disputes_waiting: 0, disputes_last: 0, disputes_last_accepted: 0,
    disputes_last_kept: 0, disputes_last_uncertain: 0, disputes_last_overtaken: 0,
    agents_24h: 0, documents_known: 0, collections_open: 0, science_open: 0,
    pages_known: 0, pages_read_once: 0, pages_read_twice: 0, pages_unread: 0, lines_waiting: 0, lines_third_check: 0, lines_settled_today: 0,
    english_waiting: 0, english_oldest_wait: null, flags_waiting: 0, flags_oldest_wait: null, science_people_waiting: 0,
    documents_finished: 0, pages_finished: 0, volunteers: 0, project_readers_last_seen: null, first_event_at: null, ledger_rows: 0,
    ...Object.fromEntries(["claude", "gpt", "gemini", "grok", "muse", "other"].flatMap(f => [
      ["second_waiting_" + f, 0], ["second_oldest_wait_" + f, null], ["second_mean_wait_" + f, null]])),
    second_waiting_day: 0,
  } });
});

import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { registerHooks } from "node:module";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath, URL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import wrangler from "wrangler";

const siteConfig = fileURLToPath(new URL("../wrangler.jsonc", import.meta.url));
const configPath = fileURLToPath(new URL("./wrangler.staging-run.jsonc", import.meta.url));

function dbBinding(config: string, env?: string) {
  return wrangler.unstable_readConfig({ config, env }).d1_databases.find(db => db.binding === "DB");
}

function confirmStaging() {
  const staging = dbBinding(siteConfig, "staging")?.database_id;
  const production = dbBinding(siteConfig, "production")?.database_id;
  const target = dbBinding(configPath);
  if (typeof staging !== "string" || !staging || typeof production !== "string" || !production ||
      staging.toLowerCase() === production.toLowerCase() || process.env.STAGING_RUN_CONFIRM !== staging ||
      target?.database_id !== staging || target.remote !== true || target.preview_database_id !== undefined) {
    throw new Error("Staging DB confirmation failed. Check STAGING_RUN_CONFIRM and both Wrangler configs.");
  }
}

// The Worker bundler resolves these extensionless imports. Node 24 needs their .ts suffix.
const desk = new URL("../src/desk/", import.meta.url).href;
registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.startsWith(desk) && /^\.\/[\w-]+$/.test(specifier)) specifier += ".ts";
    return next(specifier, context);
  },
});

function step<T>(step: string, result: T): T {
  console.log(JSON.stringify({ step, result }));
  return result;
}

function check(check: string, expected: unknown, actual: unknown, pass = isDeepStrictEqual(expected, actual)) {
  console.log(JSON.stringify({ check, expected, actual, pass }));
  if (!pass) process.exitCode = 1;
}

// Independent evidence from the deployed database, even if the proxy bindings change.
function remoteRows(sql: string): Record<string, string | number | null>[] {
  const cli = fileURLToPath(new URL("../node_modules/wrangler/bin/wrangler.js", import.meta.url));
  const output = execFileSync(process.execPath, [cli, "d1", "execute", "DB", "--config", siteConfig,
    "--env", "staging", "--remote", "--json", "--command", sql], { encoding: "utf8" });
  const [query] = JSON.parse(output);
  if (!query.success || !Array.isArray(query.results)) throw new Error("Remote verification query failed.");
  return query.results;
}

async function run(db: D1Database) {
  const { write } = await import("../src/desk/write.ts");
  const { recordReading, readingStatements, decideLine } = await import("../src/desk/reading.ts");
  const prefix = `stagingrun-${randomUUID()}-`;
  const page = prefix + "page", line = prefix + "second:1", collection = prefix + "collection";
  const ownerA = prefix + "owner-a", ownerB = prefix + "owner-b", settler = prefix + "settler";
  const agentA = prefix + "agent-a", agentB = prefix + "agent-b";
  const setupKey = prefix + "fixtures";
  const at = Math.floor(Date.now() / 1000);

  // No desk constructors exist for these fixtures. Attach them to one repeat-safe setup event.
  step("fixtures", await write(db, "note", setupKey, [
    db.prepare("INSERT INTO events (at, kind, action, idem_key, collection) VALUES (?, 'note', 'fixtures', ?, ?) RETURNING id, at")
      .bind(at, setupKey, collection),
    ...[ownerA, ownerB, settler].map(id =>
      db.prepare("INSERT INTO people (id, handle, joined_at, project) VALUES (?, ?, ?, 0)").bind(id, id, at)),
    db.prepare(`INSERT INTO agents (id, owner, family, model, state) VALUES
      (?, ?, 'claude', 'claude-test', 'active'), (?, ?, 'gpt', 'gpt-test', 'active')`).bind(agentA, ownerA, agentB, ownerB),
    db.prepare(`INSERT INTO units (id, collection, document, state, opened_at, changed_at)
      VALUES (?, ?, ?, 'not_started', ?, ?)`).bind(page, collection, prefix + "document", at, at),
  ]));

  const reading = { page, attempt: prefix + "first", agent: agentA, result: "passed_checks" } as const;
  const first = step("first_reading", await recordReading(db, reading));
  const retry = step("repeat_first_reading", await recordReading(db, reading));
  const secondAttempt = prefix + "second";
  const secondStatements = readingStatements(db, {
    ...reading, attempt: secondAttempt, agent: agentB,
    comparison: { reading: first.id, items: [{ a_start: 0, a_end: 0, b_start: 0, b_end: 0 }] },
  });
  const thirdKey = prefix + "third-fixture";
  const second = step("second_reading", await write(db, secondStatements.kind, secondStatements.key, [
    ...secondStatements.statements,
    db.prepare(`INSERT INTO events (at, kind, action, idem_key, collection, document, item, n, detail)
      SELECT ?, 'items', 'third_compared', ?, collection, document, id, 0,
        json_object('rule', (SELECT c.detail ->> '$.rule' FROM events c WHERE c.kind = 'items' AND c.action = 'compared'
            AND c.item = units.id), 'a', reading_a, 'b', reading_b, 'c', NULL,
          'settled', json('{}'), 'open', json_array(?)) FROM units WHERE id = ?`).bind(at, thirdKey, line, page),
    db.prepare(`UPDATE lines SET third = (SELECT id FROM events WHERE kind = 'items' AND idem_key = ?)
      WHERE id = ?`).bind(thirdKey, line),
  ]));

  const awards = `SELECT event, source, person, work, unit, points, status FROM ledger
    WHERE collection = '${collection}' OR source IN (${first.id}, ${second.id}) ORDER BY source`;
  const before = remoteRows(awards);
  const decision = prefix + "decision";
  const settled = step("settle_line", await decideLine(db, { line, decision, person: settler, answer: "a" }));

  check("retry_receipt", first, retry);
  check("events", [
    { kind: "note", action: "fixtures", idem_key: setupKey, n: null },
    { kind: "work", action: "reading", idem_key: "attempt:" + reading.attempt, n: null },
    { kind: "work", action: "reading", idem_key: "attempt:" + secondAttempt, n: null },
    { kind: "items", action: "compared", idem_key: `comparison:${page}:${secondAttempt}`, n: 1 },
    { kind: "items", action: "third_compared", idem_key: thirdKey, n: 0 },
    { kind: "decision", action: "line_settled", idem_key: "decision:" + decision, n: null },
  ], remoteRows(`SELECT kind, action, idem_key, n FROM events WHERE collection = '${collection}' ORDER BY id`));
  check("ledger_before_settlement", [], before);
  const award = { event: settled.id, points: 10, status: "counted" };
  check("ledger_after_settlement", [
    { ...award, source: first.id, person: ownerA, work: "reading", unit: page },
    { ...award, source: second.id, person: ownerB, work: "reading", unit: page },
    { ...award, source: settled.id, person: settler, work: "settling", unit: line },
  ], remoteRows(awards));
  check("page_settled", [{ state: "read_twice", reading_a: first.id, reading_b: second.id,
    settled_at: settled.at, line_status: "decided" }], remoteRows(`SELECT u.state, u.reading_a, u.reading_b,
      u.settled_at, l.status AS line_status FROM units u JOIN lines l ON l.unit = u.id WHERE u.id = '${page}'`));

  // C1 is shared with other staging work. Compare the published figures with live records.
  const deadline = settled.at + 60;
  let totals;
  do {
    [totals] = remoteRows(`SELECT as_of, json_extract(data, '$.pages_read_twice') AS pages,
      json_extract(data, '$.volunteers') AS volunteers, expected_pages, expected_volunteers FROM
      (SELECT count(*) AS expected_pages FROM units WHERE state IN ('read_twice', 'waiting', 'finished'))
      CROSS JOIN (SELECT count(DISTINCT person) AS expected_volunteers FROM ledger WHERE status IN ('counted', 'released'))
      LEFT JOIN totals ON totals.id = 1`);
    if (Number(totals.as_of) >= settled.at && totals.pages === totals.expected_pages &&
        totals.volunteers === totals.expected_volunteers) break;
    if (Date.now() >= deadline * 1000) break;
    await sleep(Math.min(5000, deadline * 1000 - Date.now()));
  } while (true);
  const asOf = totals.as_of;
  check("totals_within_minute", { min: settled.at, max: deadline }, asOf,
    typeof asOf === "number" && asOf >= settled.at && asOf <= deadline);
  check("published_totals", { pages: totals.expected_pages, volunteers: totals.expected_volunteers },
    { pages: totals.pages, volunteers: totals.volunteers });
}

try {
  confirmStaging();
  const proxy = await wrangler.getPlatformProxy<{ DB: D1Database }>({ configPath, persist: false, remoteBindings: true });
  try {
    await run(proxy.env.DB);
  } finally {
    await proxy.dispose();
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}

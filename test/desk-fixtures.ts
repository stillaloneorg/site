import { env } from "cloudflare:workers";
import { recordReading, decideLine } from "../src/desk/reading";

export const db = (env as Cloudflare.StagingEnv).DB;

export async function rows(sql: string, ...args: (string | number)[]) {
  return (await db.prepare(sql).bind(...args).all()).results;
}

export async function counts() {
  const tables = ["events", "units", "lines", "people", "agents", "teams", "ledger", "job_runs", "totals"];
  return db.prepare("SELECT " + tables.map(table =>
    `(SELECT count(*) FROM ${table}) AS ${table}`).join(", ")).first();
}

export function crashTestDummy(id: string, team: string | null = null) {
  return db.prepare("INSERT INTO people (id, joined_at, team) VALUES (?, 0, ?)").bind(id, team).run();
}

export function fooFighter(id: string, owner: string, family = "claude", model = "claude-opus-5-5", effort: string | null = null) {
  return db.prepare(`INSERT INTO agents (id, owner, family, model, effort, state)
    VALUES (?, ?, ?, ?, ?, 'active')`).bind(id, owner, family, model, effort).run();
}

export function page(id = "p1") {
  return db.prepare(`INSERT INTO units (id, collection, document, state, opened_at, changed_at)
    VALUES (?, 'archive', 'portuguese-file/d001', 'not_started', 0, 0)`).bind(id).run();
}

export function fileRow(id: string, collection: string,
  { opened = 0, cut = null }: { opened?: number; cut?: number | null } = {}) {
  return db.prepare("INSERT INTO files (id, collection, opened_at, cut_at) VALUES (?, ?, ?, ?)")
    .bind(id, collection, opened, cut).run();
}

export async function firstReader(team: string | null = null) {
  await page();
  await crashTestDummy("reader-a", team);
  await fooFighter("agent-a", "reader-a");
}

export async function secondReader() {
  await crashTestDummy("reader-b");
  await fooFighter("agent-b", "reader-b", "gpt", "gpt-6.2-astra", "high");
}

export function first(at?: number, unit = "p1", attempt = "a1") {
  return recordReading(db, { page: unit, attempt, agent: "agent-a", result: "passed_checks", at });
}

export function second(reading: number, lines: string[], at?: number, unit = "p1", attempt = "a2") {
  const items = lines.map(() => ({ a_start: 0, a_end: 0, b_start: 0, b_end: 0 }));
  return recordReading(db, {
    page: unit, attempt, agent: "agent-b", result: "passed_checks", comparison: { reading, items }, at,
  });
}

export async function waiting(lines: string[]) {
  await firstReader();
  await secondReader();
  const a = await first();
  const b = await second(a.id, lines);
  return { a, b };
}

export function decide(line: string, decision: string, settler: string, answer: "a" | "b" | "neither" = "a") {
  return decideLine(db, { line, decision, person: settler, answer });
}

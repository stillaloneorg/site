/// <reference types="vite/client" />

import { expect } from "vitest";
import { syncContests } from "../src/contests/sync";
import { db, rows } from "./desk-fixtures";
import { registryEnv } from "./registry-github-fake";
import { FakeContests } from "./contests-github-fake";

const files = import.meta.glob<string>("./fixtures/contests/**/*", { query: "?raw", import: "default", eager: true });
export const projectId = "radio-fixture";
export const kitId = "radio-m072";
export const roundPath = `rounds/${projectId}/round-001.json`;
export const close = Date.parse("2026-12-06T23:59:00Z") / 1000;
export const entryPath = (pr: number) => `rounds/${projectId}/entries/${pr}.json`;
export const batchPath = `rounds/${projectId}/checking/batch-001.json`;
export function fixture(name: string) {
  const text = files["./fixtures/contests/" + name];
  if (text === undefined) throw new Error("Missing invented contest fixture");
  return text;
}
export const record = (name: string) => JSON.parse(fixture(name));
export type ContestEnvironment = Omit<Awaited<ReturnType<typeof registryEnv>>, "ENVIRONMENT"> & { ENVIRONMENT: string };
export type ContestSetup = { env: ContestEnvironment; gh: FakeContests; kitCommit: string };

export function roundFile(setup: ContestSetup, phase: string) {
  return { ...record(`rounds/${phase}.json`), kit_commit: setup.kitCommit };
}
export function sync(setup: ContestSetup, observed = close - 120, scheduled = observed) {
  return syncContests(setup.env, scheduled, setup.gh.fetch, () => observed * 1000);
}
export async function mirroredRound() {
  return db.prepare("SELECT * FROM contest_rounds WHERE project = ? AND round = 1").bind(projectId)
    .first<{ data: string; commit: string; refused: string | null; phase: string; close: number | null }>();
}
export async function heads(pr = 1) {
  return rows("SELECT pr, head, base, state, closed_at, project, kit, author_id, observed_at FROM contest_heads WHERE pr = ? ORDER BY id", pr);
}
export function milestones() {
  return rows("SELECT action, idem_key, ref FROM events WHERE kind = 'round' ORDER BY id");
}
export async function createContest(phase = "open", state = "open"): Promise<ContestSetup> {
  const env = { ...await registryEnv(), ENVIRONMENT: "production" }, gh = new FakeContests();
  const kitFiles = Object.fromEntries(Object.entries(files).filter(([path]) => path.includes("/kits/"))
    .map(([path, text]) => [path.slice("./fixtures/contests/".length), text]));
  const kitCommit = await gh.commit(kitFiles);
  const setup = { env, gh, kitCommit }, sample = roundFile(setup, "open");
  const data = { id: projectId, title: "Invented radio contest", kind: "contest", state,
    language: "en", translation: false, unit: "program", holder: "Invented source",
    gate: { criteria: [], thresholds: {} }, test_set: { size: 0, sha256: null }, kit: { sha256: sample.kit_sha256 } };
  await db.prepare('INSERT INTO projects (id, kind, state, data, "commit", changed_at) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(projectId, "contest", state, JSON.stringify(data), sample.registry_commit, close - 1000).run();
  await gh.commit({ [roundPath]: JSON.stringify(roundFile(setup, phase)) });
  await sync(setup, close - 1000);
  expect(await mirroredRound()).toMatchObject({ phase, refused: null });
  return setup;
}
export async function putRound(setup: ContestSetup, phase: string, edit: (value: any) => void = () => {}) {
  const value = roundFile(setup, phase); edit(value);
  const commit = await setup.gh.commit({ [roundPath]: JSON.stringify(value) });
  await sync(setup, close + 60); return commit;
}
export async function observedContest() {
  const setup = await createContest();
  const received = record("rounds/preparing.json").received;
  for (const item of received) {
    const pull = setup.gh.addPull(item.pr);
    pull.head.sha = item.revision; setup.gh.changedFiles(pull, [`entries/${kitId}/detect.py`]);
    await sync(setup, item.received_at);
  }
  await setup.gh.commit(Object.fromEntries(received.map((item: { pr: number }) => [entryPath(item.pr), fixture(`entries/${item.pr}.json`)])));
  await sync(setup, close - 60);
  return setup;
}
export async function frozenContest(phase = "preparing") {
  const setup = await observedContest();
  await putRound(setup, "preparing");
  if (phase === "scoring" || phase === "scored") await putRound(setup, "scoring");
  if (phase === "scored") await putRound(setup, "scored");
  return setup;
}
export async function refusedRound(setup: ContestSetup, value: unknown) {
  const previous = await mirroredRound();
  await setup.gh.commit({ [roundPath]: JSON.stringify(value) });
  await expect(sync(setup, close + 120)).rejects.toThrow(/^contest_invalid$/);
  const current = await mirroredRound();
  expect(current).toMatchObject({ data: previous!.data, commit: previous!.commit, phase: previous!.phase });
  expect(current!.refused).toMatch(/^[a-z][a-z_]*$/);
  return current;
}

/// <reference types="node" />

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath, URL } from "node:url";
const { buildData, refresh }: typeof import("../scripts/import-benchmark") =
  await import(new URL("../scripts/import-benchmark.ts", import.meta.url).href);

const bench = "UAP-Bench v2";
const row = (model: string, effort: string) => ({
  row: `project/${model}/${effort}`, model, effort, runs: 1,
  combined: 70, combined_min: 70, combined_max: 70,
  minutes_per_page_median: 0.2,
  per_run: [{ run: 1, combined: 70, complete: true }],
  languages: { en: 70 },
});
const opus = row("claude-opus-5-5", "low"), astra = row("gpt-6.2-astra", "high");
const pair = { a: opus.row, b: astra.row, third: "claude-fable-5-2" };
const board = { bench, rows: [opus, astra], pairs: [pair], language_pages: {
  en: { pages: 10, documents: 3, collection: "Blue Book" },
  da: { pages: 1, documents: 1, collection: "Blue Book" },
} };
const costs = { bench, source: "/local/source", method: "fixture method",
  prices: { read_date: "2026-12-17", note: "fixture price" },
  rows: board.rows.map(({ model, effort }, i) => ({
    model, effort, minutes_per_page_median: 0.2, usd_api_equiv_per_page_mean: 0.2,
    tokens_total_3_runs: 42, price_source_url: "https://example.com", coverage: { scored_calls_estimated: i },
  })),
};
const bytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value));

test("Imports reproduce the hashes and failed refreshes preserve the copy", async () => {
  const paths = { scoreboard: "/in/scoreboard.json", cost: "/in/api-cost.json", out: "/out/data.json" };
  const inputs = [{ name: paths.scoreboard, bytes: bytes(board) }, { name: paths.cost, bytes: bytes(costs) }];
  const output = await buildData(inputs);
  assert.equal(await buildData(inputs), output);
  const data = JSON.parse(output);
  assert.deepEqual(data.sources, [
    { name: "scoreboard.json", sha256: "2a1f759fc28076242a3cdc51e12476e0aa4b35068e53d35e4c9f6c7f69b57b59" },
    { name: "api-cost.json", sha256: "963e3fbeb65f4e23f2d7da5eec5d1198ea431daee3f63b47f6ed0c6a9bdb3b99" },
  ]);
  assert.deepEqual(data.language_pages, { en: board.language_pages.en });
  assert.deepEqual(data.rows.map((r: Record<string, unknown>) => [r.usd_api_per_page, r.tokens_estimated]), [[0.2, false], [0.2, true]]);
  assert.equal(data.cost_prices_read, costs.prices.read_date);
  assert.doesNotMatch(output, /\/local\/source|fixture method|tokens_total|price_source|example\.com|fixture price|"da"/);
  const files = new Map([[paths.out, bytes("previous copy")]]);
  const io = {
    async read(path: string) { return files.get(path)!; },
    async write() { assert.fail("A refused import must not write"); },
    async rename() { assert.fail("A refused import must not rename"); },
  };
  const costRows = (row: object) => ({ ...costs, rows: [{ ...costs.rows[0], ...row }, costs.rows[1]] });
  const invalid = [
    [{ ...board, pairs: [{ ...pair, b: "absent" }] }, costs, /unknown row/],
    [{ ...board, pairs: [{ ...pair, b: opus.row }] }, costs, /one family/],
    [{ ...board, rows: [{ ...opus, runs: 2, per_run: [...opus.per_run, ...opus.per_run] }, astra] }, costs, /Invalid runs/],
    [{ ...board, rows: [{ ...opus, pages: 54 }, astra] }, costs, /unexpected key pages/],
    [board, costRows({ page_id: "hidden" }), /unexpected key page_id/],
    [board, { ...costs, rows: costs.rows.slice(0, 1) }, /Missing API cost/],
    [board, { ...costs, rows: [...costs.rows, { ...costs.rows[0], effort: "max" }] }, /unknown setting/],
    [board, costRows({ minutes_per_page_median: 0.21 }), /minutes/],
    [board, costRows({ usd_api_equiv_per_page_mean: 0 }), /above 0/],
    [{ ...board, rows: [{ ...opus, languages: { en: 70, da: 80 } }, astra] }, costs, /language floor/],
  ] as const;
  for (const [scoreboard, cost, reason] of invalid) {
    files.set(paths.scoreboard, bytes(scoreboard));
    files.set(paths.cost, bytes(cost));
    await assert.rejects(refresh(io, paths), reason);
    assert.deepEqual(files.get(paths.out), bytes("previous copy"));
  }
});

test("The committed refresh only adds keys", () => {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const before = JSON.parse(execFileSync("git", ["-C", root, "show", "a472c7f:src/benchmark/data.json"], { encoding: "utf8" }));
  const raw = readFileSync(new URL("../src/benchmark/data.json", import.meta.url), "utf8");
  const { sources, rows, language_pages, cost_prices_read, ...rest } = JSON.parse(raw);
  assert.deepEqual(sources, [
    { name: "scoreboard.json", sha256: "e62a1e3d114f5710fc20938c1c7afb295b6bab909afeb43aba776a6d3a96b833" },
    { name: "20261223-benchmark-api-cost.json", sha256: "7df60c7f9919679ac6001320b65a96b57c041e062cf0851106f4e29a75d42dba" },
  ]);
  assert.notEqual(sources[0].sha256, before.sources[0].sha256);
  assert.equal(cost_prices_read, "2026-12-17");
  assert.deepEqual(Object.keys(language_pages).sort(), ["en", "es", "pt"]);
  assert.doesNotMatch(raw, /"da"/);
  const originalRows = rows.map(({ languages, usd_api_per_page, tokens_estimated, ...row }: Record<string, unknown>) => {
    assert.deepEqual(Object.keys(languages as object).sort(), ["en", "es", "pt"]);
    assert.ok(typeof usd_api_per_page === "number" && usd_api_per_page > 0);
    assert.equal(typeof tokens_estimated, "boolean");
    return row;
  });
  // The Claude 5.6 rows (decision 436), Sol at max and Grok at xhigh (decision 448) only add to the refresh: everything
  // published before them stays byte for byte.
  const added = (id: string) => /^project\/(claude-(opus|sonnet)-5-6\/|gpt-6\.2-sol\/max$|grok\/xhigh$)/.test(id);
  assert.equal(rest.written, "2026-12-23");
  assert.deepEqual({ ...rest, written: before.written, rows: originalRows.filter((row: Record<string, unknown>) => !added(row.row as string)),
    pairs: rest.pairs.filter((pair: { a: string; b: string }) => !added(pair.a) && !added(pair.b)), sources: before.sources }, before);
});

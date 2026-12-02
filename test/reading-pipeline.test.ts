import { describe, expect, it } from "vitest";
import { rule, type Item } from "../src/desk/compare";
import { digest, family, key, pairs, partners, projectWinners } from "../src/desk/pairs";
import { readingStatements, recordReading } from "../src/desk/reading";
import { agent, db, decide, first, firstReader, page, person, rows, second, secondReader } from "./desk-fixtures";
import raw from "./fixtures/pairs.json?raw";

it("Another account in the same family and another family on the same account cannot fill B", async () => {
  // Later sections exercise these guards through desk offers and sends.
  await firstReader();
  const a = await first(100);
  expect(await rows("SELECT a_family, a_pair, a_at FROM units WHERE id = 'p1'"))
    .toEqual([{ a_family: "claude", a_pair: null, a_at: 100 }]);
  const [event] = await rows("SELECT detail FROM events WHERE id = ?", a.id);
  expect(JSON.parse(String(event.detail))).toEqual({ result: "passed_checks", effort: null });

  await person("reader-c");
  await agent("same-family", "reader-c");
  await agent("same-owner", "reader-a", "gpt", "gpt-6.2-astra", "high");
  for (const caller of ["same-family", "same-owner"]) {
    await expect(recordReading(db, {
      page: "p1", attempt: caller, agent: caller, result: "passed_checks", at: 120,
      comparison: { reading: a.id, items: [] },
    })).rejects.toThrow();
    expect(await rows("SELECT reading_b FROM units WHERE id = 'p1'")).toEqual([{ reading_b: null }]);
  }

  await secondReader();
  const b = await second(a.id, [], 145);
  expect(await rows("SELECT reading_b, b_family, b_wait FROM units WHERE id = 'p1'"))
    .toEqual([{ reading_b: b.id, b_family: "gpt", b_wait: 45 }]);
});

it("A neither decision opens a replacement and keeps the passage waiting", async () => {
  await page();
  await person("reader-a");
  await agent("agent-a", "reader-a", "claude", "claude-opus-5-5", "medium");
  await secondReader();
  const a = await first(100);
  expect(await rows("SELECT a_pair FROM units WHERE id = 'p1'"))
    .toEqual([{ a_pair: JSON.stringify(["claude-opus-5-5", "medium"]) }]);
  const item: Item = { a_start: 3, a_end: 8, b_start: 5, b_end: 9 };
  const { statements } = readingStatements(db, {
    page: "p1", attempt: "a2", agent: "agent-b", at: 145, result: "passed_checks",
    comparison: { reading: a.id, items: [item] },
  });
  await db.batch(statements);
  const [b] = await rows("SELECT id, detail FROM events WHERE kind = 'work' AND action = 'reading' AND idem_key = 'attempt:a2'");
  expect(JSON.parse(String(b.detail))).toEqual({ result: "passed_checks", effort: "high" });
  const [e4] = await rows(`SELECT id, n, detail FROM events
    WHERE kind = 'items' AND action = 'compared' AND idem_key = 'comparison:p1:a2'`);
  expect(e4.n).toBe(1);
  expect(rule).toBe("layout-2");
  expect(JSON.parse(String(e4.detail))).toEqual({ rule, a: a.id, b: b.id });

  const lines = "SELECT id, status, unit, collection, comparison, a_start, a_end, b_start, b_end FROM lines ORDER BY status";
  const passage = { unit: "p1", collection: "archive", comparison: e4.id, ...item };
  expect(await rows(lines)).toEqual([{ id: "a2:1", status: "open", ...passage }]);
  await person("settler");
  const decision = await decide("a2:1", "d1", "settler", "neither");
  const [e5] = await rows(`SELECT json_extract(detail, '$.replacement_line') AS replacement FROM events
    WHERE id = ? AND kind = 'decision' AND action = 'line_settled' AND item = 'a2:1'`, decision.id);
  expect(e5.replacement).toEqual(expect.any(String));
  expect(await rows(lines)).toEqual([
    { id: e5.replacement, status: "open", ...passage },
    { id: "a2:1", status: "returned", ...passage },
  ]);
  expect(await rows("SELECT state, settled_at FROM units WHERE id = 'p1'")).toEqual([{ state: "waiting", settled_at: null }]);
  expect(await rows("SELECT id FROM ledger WHERE unit = 'p1' AND work = 'reading'")).toEqual([]);
});

describe("pairs.ts", () => {
  it("Every measured key matches SQLite's json_array", async () => {
    const measured = new Set<string>();
    for (const [a, effortA, b, effortB] of pairs) {
      for (const [model, effort] of [[a, effortA], [b, effortB]]) {
        const tuple = JSON.stringify([model, effort]);
        if (measured.has(tuple)) continue;
        measured.add(tuple);
        expect(family(model)).toBe(model.split("-")[0]);
        const sqlKey = await db.prepare("SELECT json_array(?, ?) AS k").bind(model, effort).first<string>("k");
        expect(key(model, effort)).toBe(sqlKey);
      }
    }
  });

  it("The pinned digest matches the benchmark bytes", async () => {
    const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
    const hex = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
    expect(digest).toBe("6bd478718ebb06190ffa7bd287e0ec9ed4bb45c5d95d80b2bb46c54ebac32c38");
    expect(digest).toBe(hex);
  });

  it("The table contains the 297 cross-family project pairs with their benchmark rates", () => {
    type BenchmarkPair = { a: string; b: string; mean_over_run_pairs: { both_wrong_same: number } };
    const benchmark: { pairs: BenchmarkPair[] } = JSON.parse(raw);
    const expected = [];
    for (const row of benchmark.pairs) {
      const [sourceA, a, effortA] = row.a.split("/");
      const [sourceB, b, effortB] = row.b.split("/");
      if (sourceA !== "project" || sourceB !== "project") continue;
      const familyA = a.split("-")[0];
      const familyB = b.split("-")[0];
      if (familyA !== familyB) expected.push([a, effortA, b, effortB, row.mean_over_run_pairs.both_wrong_same]);
    }
    expect(expected).toHaveLength(297);
    expect(pairs).toHaveLength(expected.length);
    expect(pairs).toEqual(expect.arrayContaining(expected));
  });

  it("Astra high's partners start with both tied Opus keys in key order", () => {
    expect(partners("gpt-6.2-astra", "high").slice(0, 2)).toEqual([
      { k: key("claude-opus-5-5", "high"), r: 0.0081 },
      { k: key("claude-opus-5-5", "medium"), r: 0.0081 },
    ]);
  });

  it("Unmeasured efforts and unknown models have no partners", () => {
    for (const effort of ["default", "xhigh", "max"]) expect(partners("gpt-6.2-astra", effort)).toEqual([]);
    expect(family("unknown-model")).toBe("other");
    expect(partners("unknown-model", "high")).toEqual([]);
  });

  it("Project winners include each tied key once and exclude higher rates", () => {
    const opusHigh = { model: "claude-opus-5-5", effort: "high" };
    const opusMedium = { model: "claude-opus-5-5", effort: "medium" };
    const astraHigh = { model: "gpt-6.2-astra", effort: "high" };
    const aKey = key(astraHigh.model, astraHigh.effort);
    const high = key(opusHigh.model, opusHigh.effort);
    const medium = key(opusMedium.model, opusMedium.effort);
    expect(projectWinners(aKey, [opusMedium, opusHigh, opusHigh, astraHigh]).sort()).toEqual([high, medium]);
    expect(projectWinners(key("grok", "high"), [opusHigh, astraHigh])).toEqual([aKey]);
    expect(projectWinners(aKey, [astraHigh, { model: opusHigh.model, effort: null }])).toEqual([]);
  });
});

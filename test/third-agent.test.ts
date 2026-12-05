import { describe, expect, it } from "vitest";
import { compare, script, thirdOutcome, tokens, type Item } from "../src/desk/compare";
import { topTier, topTierModels, topTierSql } from "../src/science/rule";
import { db } from "./desk-fixtures";

describe("topTier", () => {
  it("Accepts exactly the three declared model ids in any case at any effort", () => {
    expect(topTierModels).toEqual(["claude-fable-5-2", "claude-opus-5-5", "gpt-6.2-astra"]);
    for (const model of topTierModels) {
      for (const declared of [model, model.toUpperCase(), model.replace(/[a-z]/g, (c, i) => i % 2 ? c : c.toUpperCase())]) {
        expect(topTier(declared), declared).toBe(true);
      }
    }
    // Effort is separate declaration data, never part of the model id.
    for (const model of ["gpt-6.2-sol", "claude-sonnet-5-5", "", null,
      " claude-opus-5-5", "claude-opus-5-5 ", "gpt-6.2-astra-high"]) {
      expect(topTier(model), String(model)).toBe(false);
    }
  });

  it("The SQL rule evaluated in D1 agrees with topTier for the same declarations", async () => {
    expect(topTierSql("a.model")).toBe("lower(a.model) IN ('claude-fable-5-2','claude-opus-5-5','gpt-6.2-astra')");
    const models = [...topTierModels, ...topTierModels.map(model => model.toUpperCase()),
      "gpt-6.2-sol", "claude-sonnet-5-5", "", null, "claude-opus-5-5 "];
    const { results } = await db.prepare(`SELECT a.model, ${topTierSql("a.model")} AS eligible
      FROM (SELECT value AS model FROM json_each(?)) AS a`).bind(JSON.stringify(models))
      .all<{ model: string | null; eligible: number | null }>();
    expect(results).toHaveLength(models.length);
    for (const row of results) expect(Boolean(row.eligible), String(row.model)).toBe(topTier(row.model));
  });
});

describe("third-agent migration", () => {
  it("The pool migrations add three nullable event references and both waiting indexes", async () => {
    for (const [table, column] of [["units", "reading_c"], ["lines", "third"], ["flags", "third"]]) {
      const info = await db.prepare(`PRAGMA table_info(${table})`).all();
      expect(info.results).toContainEqual(expect.objectContaining({ name: column, type: "INTEGER", notnull: 0, dflt_value: null }));
      const references = await db.prepare(`PRAGMA foreign_key_list(${table})`).all();
      expect(references.results).toContainEqual(expect.objectContaining({ from: column, table: "events", to: "id" }));
    }
    const { results } = await db.prepare(`SELECT name, tbl_name, sql FROM sqlite_master
      WHERE type = 'index' AND name IN ('lines_third_waiting', 'flags_third_waiting') ORDER BY name`)
      .all<{ name: string; tbl_name: string; sql: string }>();
    expect(results.map(row => ({ ...row, sql: row.sql.replace(/\s+/g, " ") }))).toEqual([
      { name: "flags_third_waiting", tbl_name: "flags", sql: "CREATE INDEX flags_third_waiting ON flags(opened_at, id) WHERE status = 'open' AND third IS NULL" },
      { name: "lines_third_waiting", tbl_name: "lines", sql: "CREATE INDEX lines_third_waiting ON lines(collection, opened_at) WHERE status = 'open' AND third IS NULL" },
    ]);
  });
});

describe("thirdOutcome", () => {
  it("Agrees with A only", () => {
    const a = "red end", b = "blue end extra";
    const lines = compare(a, b).open;
    expect(lines).toHaveLength(1);
    expect(thirdOutcome(a, b, a, lines)).toEqual(["a"]);
  });

  it("Agrees with B only", () => {
    const a = "red end extra", b = "blue end";
    const lines = compare(a, b).open;
    expect(lines).toHaveLength(1);
    expect(thirdOutcome(a, b, b, lines)).toEqual(["b"]);
  });

  it("Agrees with neither", () => {
    const a = "red end extra", b = "blue end extra", c = "green end";
    expect(thirdOutcome(a, b, c, compare(a, b).open)).toEqual([null]);
  });

  it("Agrees with both over identical spans despite a difference on another line", () => {
    const a = "same\nred", b = "same\nblue";
    const line: Item = { a_start: 0, a_end: 4, b_start: 0, b_end: 4 };
    expect(thirdOutcome(a, b, a, [line])).toEqual([null]);
  });

  it("Agreement at another place", () => {
    const a = "red\nred\nred", b = "red\nred\nblue", c = "red\nblue\ngreen";
    const lines = compare(a, b).open;
    expect(lines).toEqual([{ a_start: 8, a_end: 11, b_start: 8, b_end: 12 }]);
    expect(thirdOutcome(a, b, c, lines)).toEqual([null]);
    // Isolate adjacency with matching C ranges: green still prevents agreement with B.
    expect(thirdOutcome(a, b, "red\nred\nblue green", lines)).toEqual([null]);
  });

  it("Agreement with one reading at a different place in C stays open", () => {
    const a = "red", b = "blue red", c = "blue";
    const lines = compare(a, b).open;
    expect(lines).toEqual([{ a_start: 0, a_end: 0, b_start: 0, b_end: 5 }]);
    expect(thirdOutcome(a, b, c, lines)).toEqual([null]);
  });

  it("An illegible mark in C settles with A when A wrote the same mark", () => {
    const a = "[illegible] end", b = "word end extra";
    expect(thirdOutcome(a, b, a, compare(a, b).open)).toEqual(["a"]);
  });

  it("An illegible mark in C goes to a person when neither reader wrote it", () => {
    const a = "red end extra", b = "blue end extra", c = "[illegible] end";
    expect(thirdOutcome(a, b, c, compare(a, b).open)).toEqual([null]);
  });

  it("A null script for either pair sends every line to a person", () => {
    // 708 disjoint words per side exceed W, even with the shared middle break.
    const half = (word: string) => Array<string>(354).fill(word).join(" ");
    const a = half("a") + "\n" + half("a"), b = half("b") + "\n" + half("b");
    const lines = compare(a, b).open;
    expect(lines).toHaveLength(2);
    expect(script(tokens(a), tokens(b))).toBeNull();
    expect(script(tokens(b), tokens(a))).toBeNull();
    expect(thirdOutcome(a, b, a, lines)).toEqual([null, null]);
    expect(thirdOutcome(a, b, b, lines)).toEqual([null, null]);
  });

  it("An insertion in B settles with empty A only when C has nothing there", () => {
    const a = "red car", b = "red fast car";
    const lines = compare(a, b).open;
    expect(lines).toEqual([{ a_start: 3, a_end: 4, b_start: 3, b_end: 9 }]);
    expect(thirdOutcome(a, b, a, lines)).toEqual(["a"]);
    expect(thirdOutcome(a, b, b, lines)).toEqual(["b"]);
    expect(thirdOutcome(a, b, "red slow car", lines)).toEqual([null]);
  });

  it("Token ranges use UTF-8 bytes rather than string offsets", () => {
    const a = "é 🛸 red end", b = "é 🛸 blue end extra";
    const lines = compare(a, b).open;
    expect(lines).toEqual([{ a_start: 7, a_end: 15, b_start: 7, b_end: 22 }]);
    expect(thirdOutcome(a, b, a, lines)).toEqual(["a"]);
  });

  it("A simple replacement copied by C settles with that reading", () => {
    const a = "red", b = "blue";
    expect(script(tokens(b), tokens(a))).toEqual(["-", "+"]);
    const lines = compare(a, b).open;
    expect(lines).toHaveLength(1);
    expect(thirdOutcome(a, b, a, lines)).toEqual(["a"]);
    expect(thirdOutcome(a, b, b, lines)).toEqual(["b"]);
  });

  it("C adds a word next to B's replacement", () => {
    const a = "red", b = "blue", c = "blue green";
    expect(thirdOutcome(a, b, c, compare(a, b).open)).toEqual([null]);
  });

  it("An empty range overlaps an open item at its end", () => {
    const a = "red car", b = "red fast car", c = "blue car";
    const lines = compare(a, b).open;
    expect(thirdOutcome(a, b, c, lines)).toEqual([null]);
  });

  it("An empty range overlaps an open item at its start", () => {
    const a = "red car", b = "red fast car", c = "red bus";
    expect(thirdOutcome(a, b, c, compare(a, b).open)).toEqual([null]);
  });

  it("C insertions at the start of a range belong to it", () => {
    // The extra punctuation is tolerated by layout-2, so placement decides.
    const a = "red end", b = "blue end extra", c = ". red end";
    expect(thirdOutcome(a, b, c, compare(a, b).open)).toEqual(["a"]);
    // An empty source range at the start includes all C tokens inserted there.
    const empty = "car", inserted = "fast car";
    const lines = compare(empty, inserted).open;
    expect(lines).toEqual([{ a_start: 0, a_end: 0, b_start: 0, b_end: 5 }]);
    expect(thirdOutcome(empty, inserted, inserted, lines)).toEqual(["b"]);
  });

  it("C insertions at the end of a range belong to it", () => {
    const a = "red car", b = "blue . car", c = "red . car";
    const lines = compare(a, b).open;
    expect(lines).toEqual([{ a_start: 0, a_end: 4, b_start: 0, b_end: 7 }]);
    expect(thirdOutcome(a, b, c, lines)).toEqual(["a"]);
  });

  it("Trailing C insertions after the last source token belong to the last range", () => {
    const a = "red end", b = "blue end . extra", c = "red end .";
    expect(thirdOutcome(a, b, c, compare(a, b).open)).toEqual(["a"]);
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import { compare, script, tokens, type Item } from "../src/desk/compare";
import { topTier, topTierModels, topTierSql } from "../src/science/rule";
import { beforeLooks, counts, crashTestDummy, db, fooFighter, rows, thirdChecked } from "./desk-fixtures";
import { hash, now, randomId } from "../src/accounts/session";
import { ask, firstReadLimit, keep, moonDust, returnLease, scan, send } from "../src/desk/leases";
import { decideLine, eligible, recordReading } from "../src/desk/reading";
import { nextLine, personLines, publicLine, publicScanObject, scanObject, settledPage, settledText } from "../src/desk/settle";
import { bundle } from "../src/desk/publication";
import { readAudit, readingComparisons } from "../src/archive/record";
import * as layout2 from "../src/desk/compare";
import * as layout3 from "../src/desk/layout-3";
import * as layout4 from "../src/desk/layout-4";
import * as layout5 from "../src/desk/layout-5";
import danishA from "./fixtures/forms/dk-del-1-p003.a.txt?raw";
import danishB from "./fixtures/forms/dk-del-1-p003.b.txt?raw";
import danishC from "./fixtures/forms/dk-del-1-p003.c.txt?raw";
import { inline, seedSet, type Query, type Store } from "../src/desk/pool";
import { acceptance, pointsPerUnit } from "../src/desk/accept";
import { decideFlag, englishDocument, readSource } from "../src/desk/translation";
import { repositoryFor } from "../src/registry/github";
import { flagCheckChoiceSql, flagCheckTaken, type FlagCheckChoice } from "../src/desk/flag-check";
import { thirdChoiceSql, thirdTaken, thirdOutcome } from "../src/desk/third";
import { write } from "../src/desk/write";
import { app } from "../src/index";
import { device, origin, signedInPerson, testEnv } from "./helpers/sign-in";
import { translationFixtures } from "./translation-fixtures";
import { publishTotals, readTotals } from "../src/desk/totals";
import { forgetKept, readCollectionTotals, recordHours, writeCollectionTotals } from "../src/home/counts";
import { clearHomeKept } from "../src/home/page";
import { clearKept } from "../src/rankings/board";
import benchmark from "../src/benchmark/data.json";
import { type Row } from "../src/benchmark/page";
import { recommend, type Provider, type Kind } from "../src/benchmark/recommend";
import { secondReadWords } from "../src/home/take-part";
import { batch, intake } from "./science-fixtures";

afterEach(() => { vi.restoreAllMocks(); });

describe("topTier", () => {
  it("Accepts exactly the four declared model ids in any case at any effort", () => {
    expect(topTierModels).toEqual(["claude-fable-5-2", "claude-opus-5-5", "claude-opus-5-6", "gpt-6.2-astra", "gpt-6.3-astra"]);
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
    expect(topTierSql("a.model")).toBe("lower(a.model) IN ('claude-fable-5-2','claude-opus-5-5','claude-opus-5-6','gpt-6.2-astra','gpt-6.3-astra')");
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
      { name: "lines_third_waiting", tbl_name: "lines", sql: "CREATE INDEX lines_third_waiting ON lines(collection, opened_at, id) WHERE status = 'open' AND third IS NULL" },
    ]);
    // The index gives the offer's order, so lines opened together are not sorted: only the outer ORDER BY sorts.
    const plan = (await db.prepare("EXPLAIN QUERY PLAN " + thirdChoiceSql).bind(1, null, "agent").all<{ detail: string }>()).results;
    expect(plan.map(row => row.detail)).toContain("SEARCH waiting USING INDEX lines_third_waiting (collection=?)");
    expect(plan.filter(row => row.detail.includes("USE TEMP B-TREE"))).toHaveLength(1);
  });
});

describe("thirdOutcome", () => {
  // Independently walk the other side's edit script, including insertions
  // on both edges of the entire run of whitespace around the span.
  function check(a: string, b: string, c: string) {
    const lines = layout5.compare(a, b).open, outcomes = thirdOutcome(a, b, c, lines);
    const third = layout5.tokens(c);
    for (const [i, answer] of outcomes.entries()) {
      if (!answer) continue;
      const line = lines[i], chosen = layout5.tokens(answer === "a" ? a : b);
      const [from, to] = answer === "a" ? [line.a_start, line.a_end] : [line.b_start, line.b_end];
      if (chosen.some(t => !t.brk && t.start < to && t.end > from)) continue;
      const other = layout5.tokens(answer === "a" ? b : a);
      const start = answer === "a" ? line.b_start : line.a_start, end = answer === "a" ? line.b_end : line.a_end;
      let lo = 0;
      for (const [j, token] of other.entries()) if (!token.brk && token.end <= start) lo = j + 1;
      const next = other.findIndex(t => !t.brk && t.start >= end), hi = next < 0 ? other.length : next;
      let x = 0, y = 0;
      for (const edit of layout5.script(other, third)!) {
        if (edit !== "-") {
          if (lo <= x && (x < hi || (x === hi && edit === "+"))) expect(third[y].brk).toBe(true);
          y++;
        }
        if (edit !== "+") x++;
      }
    }
    return outcomes;
  }

  it("A field omitted or filled beside or below its label needs agreement at that field, in either order", () => {
    for (const wrap of [(s: string) => s, (s: string) => "[handwritten: " + s + "]"]) {
      for (const gap of ["\n", "\n\n", "\n\n\n", "\r\n", " \t\r\n \t\r\n\t\r\n "]) {
        for (const [prefix, suffix] of [["Alpha beta:", gap + "Next field:"], ["Ø 🛸" + gap + "Alpha beta:", ""],
          ["", gap + "Next field:"]]) {
          const space = gap === "\n" ? " " : gap === "\n\n" ? "\t" : " \t";
          const empty = prefix + suffix, beside = prefix + space + wrap("Nej") + suffix;
          const below = prefix + gap + wrap("Nej") + suffix, different = prefix + gap + wrap("Ja") + suffix;
          for (const [a, b, c, side] of [
            [empty, beside, different, null], [empty, below, prefix + " " + wrap("Ja") + suffix, null],
            [empty, beside, below, "b"], [empty, below, beside, "b"], [empty, beside, empty, "a"],
            [different, beside, different, "a"], [different, beside, beside, "b"],
          ] as const) {
            for (const [left, right, expected] of [[a, b, side], [b, a, side === "a" ? "b" : side === "b" ? "a" : null]] as const) {
              const result = check(left, right, c);
              // A moved answer can open two lines. Its wordless half cannot borrow the answer.
              expect(result.filter(answer => answer !== null), JSON.stringify([left, right, c])).toEqual(expected ? [expected] : []);
              if (expected) expect(result.filter(answer => answer === null).length).toBeLessThanOrEqual(1);
              else expect(result).toEqual([null]);
            }
          }
        }
      }
    }
  });

  it("A repeated label alone does not veto agreement at the mapped occurrence", () => {
    for (const [a, b, c, expected] of [
      ["Alpha beta:\nAlpha beta:", "Alpha beta: Nej\nAlpha beta:", "Alpha beta:\nAlpha beta: Nej", [null]],
      ["Alpha beta:\nAlpha beta:", "Alpha beta:\nAlpha beta: Nej", "Alpha beta:\nAlpha beta: Nej", ["b"]],
      ["Alpha beta: Ja\nAlpha beta: Nej", "Alpha beta: Nej\nAlpha beta: Ja", "Alpha beta: Ja\nAlpha beta: Nej", ["a", "a"]],
      ["Alpha beta: [handwritten: Ja]\nAlpha beta: Other", "Alpha beta: [handwritten: Nej]\nAlpha beta: Other",
        "Alpha beta: [handwritten: Ja]\nAlpha beta: Other", ["a"]],
      ["Alpha beta:\nOther\nAlpha beta:\n[handwritten: Ja]", "Alpha beta:\nOther\nAlpha beta:\n[handwritten: Nej]",
        "Alpha beta:\nOther\nAlpha beta:\n[handwritten: Ja]", ["a"]],
      ["Alpha beta: Ja", "Alpha beta: Nej", "Alpha beta: Ja\r\nAlpha\tbeta: Nej", [null]],
      ["Label Label", "Label", "Label Label", ["a"]],
      ["One Alpha beta Alpha beta Last", "One Alpha beta Last", "One Alpha beta Last", ["b"]],
      ["Name Ja\nName Other", "Name Nej\nName Other", "Name Ja\nName Other", ["a"]],
      ["Alpha beta Ja\nAlpha beta Other", "Alpha beta Nej\nAlpha beta Other", "Alpha beta Ja\nAlpha beta Other", ["a"]],
      ["Alpha beta [handwritten: Ja]\nAlpha beta Other", "Alpha beta [handwritten: Nej]\nAlpha beta Other",
        "Alpha beta [handwritten: Ja]\nAlpha beta Other", ["a"]],
      ["Header\nAlpha beta: Ja\nAlpha beta: Nej\nNext:", "Header\nNext:", "Header\nNext:", ["b"]],
    ] as const) {
      expect(check(a, b, c)).toEqual(expected);
      expect(check(b, a, c)).toEqual(expected.map(side => side === "a" ? "b" : side === "b" ? "a" : null));
    }
  });

  it("Spaces or tabs alone in A still cover the whole run of breaks around C's answer", () => {
    for (const gap of [" ", "\t", " \t  "]) {
      const a = "Æ 🛸 Alpha beta:" + gap + "Next:", b = "Æ 🛸 Alpha beta: Nej" + gap + "Next:";
      const c = "Æ 🛸 Alpha beta:\r\n \t\r\nJa\r\nNext:";
      expect(check(a, b, c)).toEqual([null]);
      expect(check(b, a, c)).toEqual([null]);
      expect(check(a, b, c.replace("Ja", "Nej"))).toEqual(["b"]);
      expect(check(a, b, a)).toEqual(["a"]);
    }
  });

  it("A repeated label leaves the decision at a separate field alone", () => {
    const a = "Alpha beta: Ja\nAlpha beta: Other\nNext: green", b = "Alpha beta: Nej\nAlpha beta: Other\nNext: red";
    expect(check(a, b, a)).toEqual(["a", "a"]);
    const blank = "Alpha beta:\nAlpha beta:\nNext: ";
    expect(check(blank + "green", blank + "red", blank + "red")).toEqual(["b"]);
  });

  it("Invalid byte spans cannot give agreement", () => {
    const a = "Ø", b = "No", [line] = layout5.compare(a, b).open;
    expect(thirdOutcome(a, b, a, [{ ...line, a_start: 1 }, { ...line, b_end: 3 },
      { ...line, b_end: 0 }])).toEqual([null, null, null]);
  });

  it("A repeated article elsewhere in a sentence does not obscure a unique location", () => {
    const a = "The bird came down in the morning", b = "The plane came down in the morning";
    expect(check(a, b, a)).toEqual(["a"]);
    expect(check(a, b, b)).toEqual(["b"]);
  });

  it("A wordless choice cannot discard even a sign that layout-5 tolerates", () => {
    const a = "Alpha beta:\nNext:", b = "Alpha beta: Nej\nNext:", c = "Alpha beta:\n-\nNext:";
    expect(layout5.compare(a, c).open).toEqual([]);
    expect(check(a, b, c)).toEqual([null]);
    expect(check(b, a, c)).toEqual([null]);
  });

  const markedB = danishB.replaceAll("[handwritten: ./.]", "[mark: no answer]");
  const markedC = danishC.replaceAll("[handwritten: %]", "[mark: no answer]");

  it("Danish p003 opens 15 lines and leaves only 3 through 6 when B and C agree on the marks", () => {
    expect(layout5.compare(danishA, danishB).open).toHaveLength(15);
    expect(check(danishA, danishB, danishC)).toEqual([
      "a", "b", null, null, null, null, "b", "b", "b", null, null, null, "b", null, null,
    ]);
    expect(check(danishA, markedB, markedC)).toEqual([
      "a", "b", null, null, null, null, "b", "b", "b", "b", "b", "b", "b", "b", "b",
    ]);
  });

  it("No wordless choice drops a word in the other side's mapped range in any order of the fixture readings", () => {
    for (const [a, b, c] of [[danishA, danishB, danishC], [danishA, markedB, markedC],
      ["Pin copper\nFlap amber", "Pin silver\nFlap teal", "Pin silver\nFlap gold"]]) {
      for (const [x, y, z] of [[a, b, c], [b, c, a], [c, a, b]]) {
        check(x, y, z);
        check(y, x, z);
      }
    }
  });

  it("Form. 3622 in three places leaves both possible locations open", () => {
    const a = "Start\nForm. 3622\nAlpha one\nBeta two\nGamma three\nEnd";
    const b = "Start\nAlpha one\nBeta two\nForm. 3622\nGamma three\nEnd";
    const c = "Start\nAlpha one\nBeta two\nGamma three\nEnd\nForm. 3622";
    expect(check(a, b, c)).toEqual([null, null]);
    expect(check(b, a, c)).toEqual([null, null]);
    expect(check(a, b, a)).toEqual(["a", "a"]);
    expect(check(a, b, b)).toEqual(["b", "b"]);
  });

  it("An answer two readers wrote stays open when a printed row separates its places", () => {
    for (const [a, b, c] of [
      ["Klokkeslet: (nøjagtigt?)\nIagttaget fra:", "Klokkeslet: (nøjagtigt?)\n[handwritten: 2300]\nIagttaget fra:",
        "Klokkeslet: [handwritten: 2350] (nøjagtigt?)\nIagttaget fra:"],
      ["Udseende:\n(Tegn, om muligt)\nRetning:", "Udseende:\n[handwritten: rund]\n(Tegn, om muligt)\nRetning:",
        "Udseende:\n(Tegn, om muligt)\n[handwritten: oval]\nRetning:"],
      ["Form. 3622\nAlpha one\nBeta two\nEnd", "Alpha one\nBeta two\nEnd", "Alpha one\nBeta two\nEnd\nForm. 3622"],
    ] as const) {
      expect(check(a, b, c).every(side => side === null), JSON.stringify([a, b, c])).toBe(true);
      expect(check(b, a, c).every(side => side === null), JSON.stringify([b, a, c])).toBe(true);
    }
  });

  it("A lone visual mark needs a person when C omits it", () => {
    for (const mark of ["[illegible]", "[image: drawing]", "[mark: no answer]", "[x]"]) {
      const empty = "Start\nEnd", marked = "Start\n" + mark + "\nEnd";
      expect(check(empty, marked, empty)).toEqual([null]);
      expect(check(marked, empty, empty)).toEqual([null]);
      expect(check(empty, marked, marked)).toEqual(["b"]);
    }
  });

  it("A replacement can lose a word even if the chosen side is as long", () => {
    for (const [moved, other] of [["word", "other"]]) {
      const [a, b, c] = [0, 1, 2].map(i => [
        "Start", i === 0 ? moved : other, "Alpha one", i === 1 ? moved : other, "Beta two", i === 2 ? moved : "", "End",
      ].join("\n"));
      expect(check(a, b, c)).toEqual([null, null]);
      expect(check(b, a, c)).toEqual([null, null]);
    }
  });

  it("Every shared word and mark can still reach its minimum count across the three readings", () => {
    // Enumerate the actual possible texts independently of the rule's counting method.
    function count(text: string, word: string) {
      if (word.includes(" ")) return text.split(word).length - 1;
      return layout5.tokens(text).filter(t => !t.brk && t.text === word).length;
    }
    for (const moved of ["Ø Ø", "[illegible]", "[mark: no answer]", "Form. 3622"]) {
      const pages = [0, 1, 2, 3].map(position => {
        const rows = ["Start", moved, "First", "Second", "Third", "End"];
        rows.splice(2 + position, 0, moved);
        return rows.join("\r\n");
      });
      for (const a of pages) for (const b of pages) for (const c of pages) {
        const { open, fromB } = layout5.compare(a, b), answers = check(a, b, c);
        let choices: layout5.Choice[][] = [fromB.map(span => ({ span, side: "B" }))];
        for (const [i, span] of open.entries()) {
          if (answers[i] === "a") continue;
          const takeB = choices.map(list => [...list, { span, side: "B" } as const]);
          choices = answers[i] === "b" ? takeB : choices.concat(takeB);
        }
        const texts = choices.map(list => layout5.agreedText(a, b, list));
        const words = new Set(layout5.tokens(a).filter(t => !t.brk).map(t => t.text));
        if (moved.startsWith("[")) words.add(moved);
        for (const word of words) {
          const required = Math.min(count(a, word), count(b, word), count(c, word));
          expect(Math.max(...texts.map(text => count(text, word)))).toBeGreaterThanOrEqual(required);
        }
      }
    }
  });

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
    expect(thirdOutcome(a, b, a, lines, layout2)).toEqual([null, null]);
    expect(thirdOutcome(a, b, b, lines, layout2)).toEqual([null, null]);
    // A to B overflowed, even though both scripts to C fit.
    const c = half("a") + "\n" + half("b");
    expect(script(tokens(a), tokens(c)) !== null && script(tokens(b), tokens(c)) !== null).toBe(true);
    expect(thirdOutcome(a, b, c, lines, layout2)).toEqual([null, null]);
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

const env = testEnv(), fixtures = translationFixtures(() => env);
const aText = "Markeramber copper", bText = "Markerblue silver";

async function setup(language = "en") {
  for (const owner of ["owner-a", "owner-b", "owner-c", "person"]) await crashTestDummy(owner);
  const a = await fixtures.agent("reader-a", "owner-a", "gpt", "gpt-6.2-astra");
  const b = await fixtures.agent("reader-b", "owner-b", "claude", "claude-fable-5-2");
  const c = await fixtures.agent("reader-c", "owner-c", "claude", "claude-opus-5-5");
  const source = await fixtures.project("third-slips", language);
  return { a, b, c, source };
}

async function readPage(s: Awaited<ReturnType<typeof setup>>, n = 1, texts = [aText, bText]) {
  const doc = await fixtures.document(s.source, n, 1);
  for (const [key, text] of [[s.a, texts[0]], [s.b, texts[1]]]) {
    const job = await fixtures.deskReply(key, "ask", { project: s.source.collection });
    await fixtures.deskReply(key, "send", { lease: job.lease,
      pages: job.pages!.map(p => ({ ...p, text })) }, 200, "received");
  }
  const page = doc.pages[0];
  const lines = await rows("SELECT id FROM lines WHERE unit = ? ORDER BY a_start, id", page.page);
  expect(lines.length).toBeGreaterThan(0);
  return { ...doc, page, lines: lines.map(l => String(l.id)) };
}

async function take() {
  const s = await setup(), doc = await readPage(s);
  const job = await fixtures.deskReply(s.c, "ask", {}, 201, "leased");
  expect(job.kind).toBe("third_reading");
  return { s, doc, job };
}

// A look answers its places; every other reading, and a third reading taken before looks, sends the page's text.
function submission(job: { pages?: { page: string; scan_sha256: string; places?: number }[] }, answer: string | (string | null)[] = bText) {
  return job.pages!.map(p => p.places === undefined || typeof answer === "string" && p.places !== 1 ? { ...p, text: answer }
    : { page: p.page, scan_sha256: p.scan_sha256, places: typeof answer === "string" ? [answer] : answer });
}
const wholePage = (job: { lease: string; pages?: { page: string; scan_sha256: string }[] }, text = bText) =>
  job.pages!.map(({ page, scan_sha256 }) => ({ page, scan_sha256, text }));

async function unchanged(job: { lease: string }, pages: unknown, status: string, page?: string) {
  const before = await counts();
  const tables = ["events", "ledger", "units", "lines", "leases"];
  const snapshot = await Promise.all(tables.map(table => rows(`SELECT * FROM ${table} ORDER BY 1`)));
  expect(await send(db, env.SCANS, "reader-c", job.lease, pages)).toEqual({ status, ...(page && { page }) });
  expect(await counts()).toEqual(before);
  expect(await Promise.all(tables.map(table => rows(`SELECT * FROM ${table} ORDER BY 1`)))).toEqual(snapshot);
  expect(await rows("SELECT ended_at FROM leases WHERE id = ?", job.lease)).toEqual([{ ended_at: null }]);
}

async function changeModel(key: string, model: string) {
  const response = await app.request(origin + "/agents/me", { method: "POST",
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
    body: JSON.stringify({ model, effort: "high" }) }, env);
  expect(response.status).toBe(200);
}

describe("third reading", () => {
  it("A text of only whitespace is refused on all three readings, and an accepted one still gets its receipt", async () => {
    const s = await setup(), doc = await fixtures.document(s.source, 1, 1), page = doc.pages[0].page;
    for (const [key, blank, text] of [[s.a, "\t ", aText], [s.b, "\n ", bText], [s.c, " \r\n", bText]]) {
      const asked = await fixtures.deskReply(key), job = key === s.c ? await beforeLooks(asked) : asked;
      expect(await fixtures.deskReply(key, "send", { lease: job.lease, pages: wholePage(job, blank) }, 400, "bad_submission"))
        .toMatchObject({ field: "text" });
      await fixtures.deskReply(key, "send", { lease: job.lease, pages: wholePage(job, text) }, 200, "received");
    }
    expect(await rows("SELECT settled_at FROM units WHERE id = ?", page)).toEqual([{ settled_at: expect.any(Number) }]);
    // A send accepted before this rule.
    await fixtures.document(s.source, 2, 1);
    const job = await fixtures.deskReply(s.a), sent = job.pages![0].page;
    await db.prepare(`INSERT INTO events (at, kind, action, idem_key, ref, agent, person, family, model, collection, document, detail)
      SELECT unixepoch(), 'lease', 'submitted', ?, ?, id, owner, family, model, ?, ?, ? FROM agents WHERE id = 'reader-a'`)
      .bind(job.lease + ":ended", job.lease, job.project, job.document,
        JSON.stringify({ texts: "attempts/old", pages: { [sent]: await hash(" ") } })).run();
    const { id } = await recordReading(db, { page: sent, attempt: job.lease + ":" + sent, agent: "reader-a", result: "passed_checks" });
    expect(await fixtures.deskReply(s.a, "send", { lease: job.lease, pages: submission(job, " ") }, 200, "received"))
      .toMatchObject({ receipts: [{ page: sent, receipt: id }] });
  });

  it("A storage failure on an earlier text answers a server error, and the same send then succeeds", async ({ onTestFinished }) => {
    const s = await setup();
    await fixtures.document(s.source, 1, 1);
    const first = await fixtures.deskReply(s.a);
    await fixtures.deskReply(s.a, "send", { lease: first.lease, pages: submission(first, aText) }, 200, "received");
    const get = vi.spyOn(env.SCANS, "get"), failed = async () => { throw new Error("Storage failed"); };
    vi.spyOn(console, "error").mockImplementation(() => {});
    onTestFinished(() => get.mockRestore());
    for (const [key, kind] of [[s.b, "second_reading"], [s.c, "third_reading"]]) {
      const job = await fixtures.deskReply(key), body = { lease: job.lease, pages: submission(job) };
      expect(job.kind).toBe(kind);
      get.mockImplementationOnce(failed);
      await fixtures.deskReply(key, "send", body, 500, "server_error");
      // The object is found and its bytes fail on the way.
      get.mockImplementationOnce(async () => ({ json: failed, text: failed }) as unknown as R2ObjectBody);
      await fixtures.deskReply(key, "send", body, 500, "server_error");
      expect(await rows("SELECT ended_at FROM leases WHERE id = ?", job.lease)).toEqual([{ ended_at: null }]);
      await fixtures.deskReply(key, "send", body, 200, "received");
    }
  });

  it("A science C check older than a waiting third reading is offered first, and a younger one after it", async () => {
    const s = await setup(), doc = await readPage(s);
    await db.prepare("UPDATE lines SET opened_at = 200 WHERE unit = ?").bind(doc.page.page).run();
    const value = batch();
    value.items = ["older", "younger"].map(id => ({ ...value.items[0], id }));
    await intake(value, "ships", "open");
    for (const item of ["older", "younger"]) {
      for (const [key, result] of [[s.a, "weather"], [s.b, "instrument"]]) {
        const job = await fixtures.deskReply(key, "ask", { project: "ships" });
        expect(job.kind).toBe("check");
        await fixtures.deskReply(key, "send", { lease: job.lease, result,
          reason: "Observed in the supplied packet", evidence: { quotes: ["Light"] } }, 200, "received");
      }
      // Keep events append-only. A recorded B check, rather than item creation, starts C's wait.
      const recorded = await db.prepare(`INSERT INTO events (at, kind, action, idem_key, person, agent, family, model, ref, detail)
        SELECT ?, kind, action, ?, person, agent, family, model, ref, detail FROM events
        WHERE id = (SELECT b_event FROM science_items WHERE project = 'ships' AND id = ?) RETURNING id`)
        .bind(item === "older" ? 100 : 300, "science-order:" + item, item).first<number>("id");
      await db.prepare("UPDATE science_items SET b_event = ?, opened_at = 50 WHERE project = 'ships' AND id = ?")
        .bind(recorded, item).run();
    }
    const older = await fixtures.deskReply(s.c);
    expect(older).toMatchObject({ kind: "check", item: "older" });
    await fixtures.deskReply(s.c, "send", { lease: older.lease, result: "weather",
      reason: "Observed in the supplied packet", evidence: { quotes: ["Light"] } }, 200, "received");
    const third = await fixtures.deskReply(s.c);
    expect(third).toMatchObject({ kind: "third_reading", document: doc.document });
    await fixtures.deskReply(s.c, "send", { lease: third.lease, pages: submission(third) }, 200, "received");
    expect(await fixtures.deskReply(s.c)).toMatchObject({ kind: "check", item: "younger" });
  });

  it("A model outside the list asks", async () => {
    const s = await setup(); await readPage(s);
    await changeModel(s.c, "gpt-6.2-sol");
    const prepare = vi.spyOn(db, "prepare");
    try {
      expect(await ask(db, env.SCANS, "reader-c", origin, undefined)).toEqual({ status: "no_work" });
      expect(prepare.mock.calls.some(([sql]) => sql === thirdChoiceSql)).toBe(false);
    } finally { prepare.mockRestore(); }
  });

  it("The model changes during the lease", async () => {
    const { s, doc, job } = await take();
    await changeModel(s.c, "gpt-6.2-astra");
    await unchanged(job, submission(job), "model_not_eligible", doc.page.page);
    expect(await returnLease(db, "reader-c", job.lease, "other")).toEqual({ status: "returned" });
  });

  it("A paused agent may send its current third-reading job", async () => {
    const { s, job } = await take();
    await db.prepare("UPDATE agents SET state = 'paused' WHERE id = 'reader-c'").run();
    await fixtures.deskReply(s.c, "send", { lease: job.lease, pages: submission(job) }, 200, "received");
    expect(await rows("SELECT ended_at FROM leases WHERE id = ?", job.lease))
      .toEqual([{ ended_at: expect.any(Number) }]);
  });

  it("A current model outside the list cannot send", async () => {
    const { s, doc, job } = await take(); await changeModel(s.c, "gpt-6.2-sol");
    await unchanged(job, submission(job), "model_not_eligible", doc.page.page);
  });

  it("An owner of an earlier reader", async () => {
    const s = await setup(), doc = await readPage(s);
    await fooFighter("same-owner", "owner-a", "claude", "claude-opus-5-5");
    expect(await ask(db, env.SCANS, "same-owner", origin, undefined)).toEqual({ status: "no_work" });
    const job = await fixtures.deskReply(s.c);
    await db.prepare("UPDATE agents SET owner = 'owner-a' WHERE id = 'reader-c'").run();
    await unchanged(job, submission(job), "same_owner", doc.page.page);
  });

  it("The project's own people gave both readings", async () => {
    const s = await setup(), doc = await readPage(s);
    const key = await fixtures.agent("own-agent", "owner-a", "claude", "claude-opus-5-5");
    await db.prepare("UPDATE people SET project = 1 WHERE id = 'owner-a'").run();
    // One of the two readers is still a volunteer's agent.
    expect(await ask(db, env.SCANS, "own-agent", origin, undefined)).toEqual({ status: "no_work" });
    await db.prepare("UPDATE people SET github_id = 2853530 WHERE id = 'owner-b'").run();
    await changeModel(key, "gpt-6.2-astra");
    expect(await ask(db, env.SCANS, "own-agent", origin, undefined)).toEqual({ status: "no_work" });
    await changeModel(key, "claude-opus-5-5");
    const job = await fixtures.deskReply(key);
    expect(job).toMatchObject({ kind: "third_reading", document: doc.document });
    for (const word of ["Markeramber", "Markerblue", "owner-a", "owner-b"]) expect(JSON.stringify(job)).not.toContain(word);
    await fixtures.deskReply(key, "send", { lease: job.lease, pages: submission(job) }, 200, "received");
    expect(await rows("SELECT status FROM lines WHERE unit = ?", doc.page.page)).toEqual([{ status: "decided" }]);
  });

  it("A page the comparison gave up on", async () => {
    const s = await setup();
    const texts = (n: number) => ["left", "right"].map(side => Array.from({ length: n }, (_, i) => `${side}${i} shared${i}`).join("\n"));
    const over = await readPage(s, 1, texts(201));
    expect(over.lines).toHaveLength(201);
    expect(await ask(db, env.SCANS, "reader-c", origin, undefined)).toEqual({ status: "no_work" });
    const most = await readPage(s, 2, texts(200));
    expect(most.lines).toHaveLength(200);
    expect(await fixtures.deskReply(s.c)).toMatchObject({ kind: "third_reading", document: most.document });
  });

  it("A recorded reader model is excluded even after that reader changes model", async () => {
    const s = await setup(), doc = await readPage(s);
    await changeModel(s.a, "invented-current-model");
    await changeModel(s.c, "GPT-6.2-ASTRA");
    expect(await ask(db, env.SCANS, "reader-c", origin, undefined)).toEqual({ status: "no_work" });
    await changeModel(s.c, "claude-opus-5-5"); const job = await fixtures.deskReply(s.c);
    await changeModel(s.c, "GPT-6.2-ASTRA");
    await unchanged(job, submission(job), "model_not_eligible", doc.page.page);
  });

  it("The packet of a third reading", async () => {
    const { doc, job } = await take();
    expect(job).toMatchObject({ kind: "third_reading", document: doc.document,
      project: "third-slips", language: "en", pages: [{ page: doc.page.page, scan_sha256: doc.page.sha }] });
    const packet = JSON.stringify(job);
    for (const privateWord of ["Markeramber", "Markerblue", ...doc.lines, "owner-a", "owner-b", "reader-a", "reader-b",
      "gpt-6.2-astra", "claude-fable-5-2", "family", "model", "handle", "pins"]) expect(packet).not.toContain(privateWord);
    expect(await scan(db, "reader-c", doc.page.page)).toMatchObject({ scan_sha256: doc.page.sha });
  });

  it("Agrees with B only", async () => {
    const { doc, job } = await take();
    await send(db, env.SCANS, "reader-c", job.lease, submission(job));
    expect(await rows("SELECT status, third, closed_at FROM lines WHERE unit = ?", doc.page.page))
      .toEqual([{ status: "decided", third: expect.any(Number), closed_at: expect.any(Number) }]);
    const [event] = await rows("SELECT detail, n FROM events WHERE action = 'third_compared'");
    expect(JSON.parse(String(event.detail)).settled).toEqual({ [doc.lines[0]]: "b" });
    expect(event.n).toBe(1);
  });

  it("Agrees with neither", async () => {
    const { doc, job } = await take();
    await send(db, env.SCANS, "reader-c", job.lease, submission(job, [null]));
    expect(await rows("SELECT status, third FROM lines WHERE unit = ?", doc.page.page))
      .toEqual([{ status: "open", third: expect.any(Number) }]);
    expect(await nextLine(db, env.SCANS, "person", { collection: "third-slips", skip: [] })).toMatchObject({ state: "line" });
  });

  it("The last line settles the page", async () => {
    const s = await setup("pt"), doc = await readPage(s), job = await fixtures.deskReply(s.c);
    await send(db, env.SCANS, "reader-c", job.lease, submission(job));
    expect(await rows("SELECT settled_at, reading_c FROM units WHERE id = ?", doc.page.page))
      .toEqual([{ settled_at: expect.any(Number), reading_c: expect.any(Number) }]);
    expect(await rows("SELECT person, points FROM ledger WHERE work = 'reading' ORDER BY person"))
      .toEqual(["owner-a", "owner-b", "owner-c"].map(person => ({ person, points: 10 })));
    expect(await rows("SELECT document FROM english")).toEqual([{ document: doc.document }]);
  });

  it("A mixed page pays all three readers only after the person decides the remaining line", async () => {
    const s = await setup(), doc = await readPage(s, 1, ["Pin copper\nFlap amber", "Pin silver\nFlap teal"]);
    expect(doc.lines).toHaveLength(2);
    const job = await fixtures.deskReply(s.c);
    await send(db, env.SCANS, "reader-c", job.lease, submission(job, ["silver", null]));
    expect(await rows("SELECT status FROM lines WHERE unit = ? ORDER BY a_start", doc.page.page))
      .toEqual([{ status: "decided" }, { status: "open" }]);
    expect(await rows("SELECT id FROM ledger")).toEqual([]);
    expect(await rows("SELECT settled_at FROM units WHERE id = ?", doc.page.page)).toEqual([{ settled_at: null }]);
    await decideLine(db, { line: doc.lines[1], decision: "mixed-person", person: "person", answer: "a" });
    expect(await rows("SELECT person, points FROM ledger WHERE work = 'reading' ORDER BY person"))
      .toEqual(["owner-a", "owner-b", "owner-c"].map(person => ({ person, points: 10 })));
  });

  it("A held page is never offered for a third reading", async () => {
    const s = await setup(), doc = await readPage(s);
    await db.prepare("UPDATE units SET text_use = 'held' WHERE id = ?").bind(doc.page.page).run();
    expect(await ask(db, env.SCANS, "reader-c", origin, undefined)).toEqual({ status: "no_work" });
  });

  it("The oldest waiting line chooses the document", async () => {
    const s = await setup(), first = await readPage(s), second = await readPage(s, 2);
    await db.prepare("UPDATE lines SET opened_at = CASE WHEN unit = ? THEN 20 ELSE 10 END").bind(first.page.page).run();
    expect(await ask(db, env.SCANS, "reader-c", origin, undefined)).toMatchObject({ kind: "third_reading", document: second.document });
  });

  it("The second eligible line in an older collection precedes another collection's first line", async () => {
    const s = await setup();
    const own = await fixtures.agent("own-reader", "owner-c", "gpt", "gpt-6.2-astra");
    const oldest = await readPage({ ...s, a: own });
    const second = await readPage(s, 2);
    const other = await readPage({ ...s, source: await fixtures.project("other-slips", "en") });
    await db.prepare("UPDATE lines SET opened_at = CASE unit WHEN ? THEN 10 WHEN ? THEN 20 ELSE 30 END")
      .bind(oldest.page.page, second.page.page).run();
    expect(await ask(db, env.SCANS, "reader-c", origin, undefined))
      .toMatchObject({ kind: "third_reading", document: second.document });
    expect(other.document).not.toBe(second.document);
  });

  it("English rounds precede third readings and third readings precede first reads", async () => {
    const s = await setup("pt"), doc = await readPage(s);
    await fixtures.settled(s.source, 2);
    await fixtures.document(s.source, 3, 1);
    const english = await fixtures.deskReply(s.c);
    expect(english.kind).toBe("translation");
    await returnLease(db, "reader-c", english.lease, "other");
    expect(await ask(db, env.SCANS, "reader-c", origin, undefined)).toMatchObject({ kind: "third_reading", document: doc.document });
  });

  it("A returned third reading is not offered again to that agent", async () => {
    const { s, job } = await take();
    await returnLease(db, "reader-c", job.lease, "other");
    expect(await ask(db, env.SCANS, "reader-c", origin, undefined)).toEqual({ status: "no_work" });
    // The choice itself skips the returned document, so younger waiting work is still offered.
    const younger = await readPage(s, 2);
    // Line ids start with a random lease id, so equal ages would break the tie by chance.
    await db.prepare("UPDATE lines SET opened_at = opened_at + 1 WHERE unit = ?").bind(younger.page.page).run();
    expect(await ask(db, env.SCANS, "reader-c", origin, undefined)).toMatchObject({ kind: "third_reading", document: younger.document });
  });

  it("Boundary return is refused for a third reading", async () => {
    const { job } = await take(), before = await counts();
    expect(await returnLease(db, "reader-c", job.lease, "boundary")).toEqual({ status: "bad_submission", field: "reason" });
    expect(await counts()).toEqual(before);
  });

  it("An identical third send returns the first receipt", async () => {
    const { job } = await take(), body = submission(job);
    const first = await send(db, env.SCANS, "reader-c", job.lease, body), before = await counts();
    expect(first).toMatchObject({ status: "received", receipts: [{ page: job.pages![0].page, receipt: expect.any(Number) }] });
    expect(await send(db, env.SCANS, "reader-c", job.lease, body)).toEqual(first);
    expect(await counts()).toEqual(before);
  });

  it("A changed B pin refuses the whole send", async () => {
    const { doc, job } = await take();
    await db.prepare("UPDATE units SET reading_b = reading_a WHERE id = ?").bind(doc.page.page).run();
    await unchanged(job, submission(job), "slot_taken", doc.page.page);
  });

  it("A later page refusal rolls back the earlier page's reading, decisions and points", async () => {
    const s = await setup(), doc = await fixtures.document(s.source, 1, 2);
    for (const [key, text] of [[s.a, aText], [s.b, bText]]) {
      const job = await fixtures.deskReply(key);
      await fixtures.deskReply(key, "send", { lease: job.lease, pages: submission(job, text) }, 200, "received");
    }
    const job = await fixtures.deskReply(s.c);
    expect(job.pages).toHaveLength(2);
    await db.prepare("UPDATE units SET reading_b = reading_a WHERE id = ?").bind(doc.pages[1].page).run();
    await unchanged(job, submission(job), "slot_taken", doc.pages[1].page);
    expect(await rows("SELECT reading_c, settled_at FROM units ORDER BY holder_page"))
      .toEqual([{ reading_c: null, settled_at: null }, { reading_c: null, settled_at: null }]);
    expect(await rows("SELECT id FROM ledger")).toEqual([]);
  });

  it("A third reading serves holder links and accepts their texts without a scan fingerprint", async () => {
    const s = await setup(), doc = await readPage(s);
    await db.prepare("UPDATE units SET scan_use = 'holder_link', holder_url = 'https://holder.test/scan' WHERE id = ?")
      .bind(doc.page.page).run();
    const job = await fixtures.deskReply(s.c);
    expect(job.pages).toEqual([{ page: doc.page.page, holder_page: 11, holder_link: "https://holder.test/scan", text: "⟦1⟧", places: 1 }]);
    expect(await send(db, env.SCANS, "reader-c", job.lease, [{ page: doc.page.page, places: [bText] }]))
      .toMatchObject({ status: "received" });
  });

  it("A stale form", async () => {
    const s = await setup(), doc = await readPage(s), before = await counts();
    await expect(decideLine(db, { line: doc.lines[0], decision: "direct-stale", person: "person", answer: "a" })).rejects.toThrow();
    expect(await counts()).toEqual(before);
    const browser = device(env), owner = await signedInPerson(env, { handle: "third_reviewer", email: "third-reviewer@example.org" }, browser);
    const snapshot = await counts();
    const response = await device(env, owner.cookie).post("/review/line", {
      line: doc.lines[0], decision: randomId(16), answer: "a", collection: "third-slips",
      scan: doc.page.sha, sitting: String(now()), served_at: String(now()), delay: "0",
    });
    expect(response.status).toBe(303);
    expect(response.headers.get("Location")).toContain("refused=unavailable");
    expect(await counts()).toEqual(snapshot);
    expect((await rows("SELECT id FROM events WHERE kind = 'decision'")).length).toBe(0);
    expect(before).toMatchObject({ ledger: 0 });
  });

  it("Neither keeps the third check on the replacement", async () => {
    const { doc, job } = await take();
    await send(db, env.SCANS, "reader-c", job.lease, submission(job, [null]));
    const [original] = await rows("SELECT third FROM lines WHERE id = ?", doc.lines[0]);
    await decideLine(db, { line: doc.lines[0], decision: "neither", person: "person", answer: "neither" });
    expect(await rows("SELECT third FROM lines WHERE status = 'open'")).toEqual([original]);
  });

  it("A third reader's owner cannot decide their own work", async () => {
    const { doc, job } = await take();
    await send(db, env.SCANS, "reader-c", job.lease, submission(job, [null]));
    expect(await db.prepare(`SELECT ${eligible} AS allowed FROM units u WHERE u.id = ?2`)
      .bind("owner-c", doc.page.page).first("allowed")).toBe(0);
    const before = await counts();
    expect(await decideLine(db, { line: doc.lines[0], decision: "own", person: "owner-c", answer: "a",
      review: { control: "a", scan: doc.page.sha, sitting: now(), served_at: now(), delay: 0 } }))
      .toEqual({ status: "refused", reason: "own_work" });
    expect(await counts()).toEqual(before);
  });

  it("model_not_eligible maps to HTTP 409", async () => {
    const { s, job } = await take(); await changeModel(s.c, "gpt-6.2-sol");
    await fixtures.deskReply(s.c, "send", { lease: job.lease, pages: submission(job) }, 409, "model_not_eligible");
  });

  it("Missing pair evidence withholds the whole page", async () => {
    const s = await setup(), doc = await readPage(s, 1, ["Pin copper\nFlap amber", "Pin silver\nFlap teal"]);
    await db.prepare("UPDATE lines SET a_start = NULL WHERE id = ?").bind(doc.lines[1]).run();
    expect(await ask(db, env.SCANS, "reader-c", origin, undefined)).toEqual({ status: "no_work" });
  });

  it("A changed scan refuses a third send without ending the lease", async () => {
    const { doc, job } = await take();
    await db.prepare("UPDATE units SET scan_sha256 = ? WHERE id = ?").bind("0".repeat(64), doc.page.page).run();
    await unchanged(job, submission(job), "scan_changed", doc.page.page);
  });

  it("Missing pinned raw text refuses a third send", async () => {
    const { doc, job } = await take();
    const [pin] = await rows("SELECT detail ->> '$.pins' AS pins FROM events WHERE idem_key = ?", job.lease + ":taken");
    const pins = JSON.parse(String(pin.pins));
    await env.SCANS.delete(pins[doc.page.page].b_object);
    await unchanged(job, submission(job), "reading_missing", doc.page.page);
  });

  it("A pinned text with the wrong digest refuses a third send", async () => {
    const { doc, job } = await take();
    const [taken] = await rows("SELECT detail FROM events WHERE idem_key = ?", job.lease + ":taken");
    const pin = JSON.parse(String(taken.detail)).pins[doc.page.page];
    await env.SCANS.put(pin.a_object, JSON.stringify([{ page: doc.page.page, text: "altered text", sha256: pin.a_sha256 }]));
    await unchanged(job, submission(job), "reading_missing", doc.page.page);
  });

  it("The take rechecks the current model and leaves no lease when refused", async () => {
    const s = await setup(), doc = await readPage(s);
    await changeModel(s.c, "gpt-6.2-astra");
    const before = await counts();
    await expect(write(db, "lease", "stale-take:taken",
      thirdTaken(db, "reader-c", s.source.collection, doc.document, "stale-take"))).rejects.toThrow();
    expect(await counts()).toEqual(before);
  });

  it("A third take pins both raw objects, hashes and event ids", async () => {
    const { doc, job } = await take();
    const [taken] = await rows("SELECT detail FROM events WHERE idem_key = ?", job.lease + ":taken");
    const [page] = await rows("SELECT reading_a, reading_b FROM units WHERE id = ?", doc.page.page);
    const [line] = await rows("SELECT comparison FROM lines WHERE id = ?", doc.lines[0]);
    expect(JSON.parse(String(taken.detail))).toMatchObject({ kind: "third_reading", pages: { [doc.page.page]: "shown" },
      pins: { [doc.page.page]: { a: page.reading_a, b: page.reading_b, comparison: line.comparison,
        a_object: expect.stringMatching(/^attempts\//), a_sha256: expect.stringMatching(/^[a-f0-9]{64}$/),
        b_object: expect.stringMatching(/^attempts\//), b_sha256: expect.stringMatching(/^[a-f0-9]{64}$/) } } });
  });

  it("A third submission validates every offered page, text and scan fingerprint", async () => {
    const job = await beforeLooks((await take()).job), good = wholePage(job)[0], before = await counts();
    for (const [pages, field] of [[null, "pages"], [[], "pages"], [[{ ...good, page: "unknown" }], "page"],
      [[{ ...good, text: "" }], "text"], [[{ ...good, text: "é".repeat(32769) }], "text"],
      [[{ ...good, scan_sha256: undefined }], "scan_sha256"]] as const) {
      expect(await send(db, env.SCANS, "reader-c", job.lease, pages)).toEqual({ status: "bad_submission", field });
      expect(await counts()).toEqual(before);
    }
  });

  it("A removed earlier agent still identifies its owner", async () => {
    const s = await setup(); await readPage(s);
    await db.prepare("UPDATE agents SET state = 'removed' WHERE id = 'reader-a'").run();
    await fooFighter("same-owner", "owner-a", "claude", "claude-opus-5-5");
    expect(await ask(db, env.SCANS, "same-owner", origin, undefined)).toEqual({ status: "no_work" });
  });

  it("A third send refuses a changed comparison pin", async () => {
    const { doc, job } = await take();
    await db.prepare("UPDATE lines SET comparison = (SELECT reading_a FROM units WHERE id = ?) WHERE id = ?")
      .bind(doc.page.page, doc.lines[0]).run();
    await unchanged(job, submission(job), "slot_taken", doc.page.page);
  });

  it("A page already third-read refuses another send", async () => {
    const { doc, job } = await take();
    await db.prepare("UPDATE units SET reading_c = reading_a WHERE id = ?").bind(doc.page.page).run();
    await unchanged(job, submission(job), "slot_taken", doc.page.page);
  });

  it("A paused collection refuses a third send without ending the lease", async () => {
    const { doc, job } = await take();
    await db.prepare("UPDATE projects SET state = 'paused' WHERE id = ?").bind(doc.page.collection).run();
    await unchanged(job, submission(job), "project_paused");
  });

  it("An agent cannot submit another agent's third lease", async () => {
    const { job } = await take(), before = await counts();
    expect(await send(db, env.SCANS, "reader-a", job.lease, submission(job))).toEqual({ status: "not_your_lease" });
    expect(await counts()).toEqual(before);
  });

  it("A changed open-line set refuses a third send atomically", async () => {
    const { doc, job } = await take();
    // Change the line set after comparison, at the R2 write boundary.
    const bucket = new Proxy(env.SCANS, { get(target, property: keyof R2Bucket) {
      if (property === "put") return async (...args: Parameters<R2Bucket["put"]>) => {
        await db.prepare("UPDATE lines SET id = id || '-changed' WHERE id = ?").bind(doc.lines[0]).run();
        return target.put(...args);
      };
      const value = target[property]; return typeof value === "function" ? value.bind(target) : value;
    } });
    const before = await counts();
    expect(await send(db, bucket, "reader-c", job.lease, submission(job))).toEqual({ status: "slot_taken", page: doc.page.page });
    expect(await counts()).toEqual(before);
  });

  it("Third reading keep and expiry use the existing lease lifecycle", async () => {
    const { job } = await take();
    expect(await keep(db, "reader-c", job.lease)).toMatchObject({ status: "kept" });
    expect(await moonDust(db, job.expires_at + 1)).toBe(1);
    expect(await send(db, env.SCANS, "reader-c", job.lease, submission(job))).toEqual({ status: "lease_expired" });
  });
});


const mixedA = "Pin copper\nFlap amber", mixedB = "Pin silver\nFlap teal", mixedC = '["silver",null]';

async function mixedDocument(language = "en", count = 1, neither = false) {
  const s = await setup(language), doc = await fixtures.document(s.source, 1, count);
  for (const [key, text] of [[s.a, mixedA], [s.b, mixedB]]) {
    const job = await fixtures.deskReply(key, "ask", { project: s.source.collection });
    await fixtures.deskReply(key, "send", { lease: job.lease,
      pages: job.pages!.map((p, i) => ({ ...p, text: i === 0 ? text : "Same paper" })) }, 200, "received");
  }
  const job = await fixtures.deskReply(s.c);
  expect(job.kind).toBe("third_reading");
  expect(job.pages!.map(p => p.page)).toEqual([doc.pages[0].page]);
  await fixtures.deskReply(s.c, "send", { lease: job.lease, pages: submission(job, JSON.parse(mixedC)) }, 200, "received");
  const lines = await rows("SELECT id, a_start, a_end, b_start, b_end, status, third FROM lines WHERE unit = ? ORDER BY a_start, id", doc.pages[0].page);
  expect(lines.map(l => l.status)).toEqual(["decided", "open"]);
  let remaining = String(lines[1].id);
  if (neither) {
    await crashTestDummy("returner");
    await decideLine(db, { line: remaining, decision: "mixed-neither", person: "returner", answer: "neither" });
    remaining = String((await rows("SELECT id FROM lines WHERE unit = ? AND status = 'open'", doc.pages[0].page))[0].id);
  }
  const decision = await decideLine(db, { line: remaining, decision: "mixed-final", person: "person", answer: "a" });
  return { s, doc, lines, decision };
}

async function publicationMetadata(s: Awaited<ReturnType<typeof setup>>, doc: { document: string; pages: { page: string }[] }) {
  for (const id of ["owner-a", "owner-b", "owner-c", "person"]) {
    await db.prepare("UPDATE people SET handle = ? WHERE id = ?").bind(id.replaceAll("-", "_") + "_handle", id).run();
  }
  await db.prepare(`INSERT INTO leases (id, agent, collection, document, taken_at, expires_at, ended_at, kind)
    VALUES ('evidence-cut', 'reader-a', ?, ?, 1, 1201, 10, 'cutting')`).bind(s.source.collection, s.source.file).run();
  const positions = await rows("SELECT holder_page FROM units WHERE document = ? ORDER BY holder_page", doc.document);
  await db.prepare(`INSERT INTO events (at, kind, action, idem_key, collection, item, detail)
    VALUES (10, 'work', 'cutting', 'cut:evidence-cut', ?, ?, ?)`)
    .bind(s.source.collection, s.source.file, JSON.stringify({ documents: {
      [doc.document]: [positions[0].holder_page, positions.at(-1)!.holder_page],
    }, retired: [] })).run();
  await db.prepare('INSERT INTO registry_files (path, blob, "commit") VALUES (?, ?, ?)')
    .bind("projects/" + s.source.file + ".yaml", "b".repeat(40), "c".repeat(40)).run();
}

async function published(document: string) {
  const result = await bundle(env, document);
  expect(result).not.toHaveProperty("refused");
  if ("refused" in result || "waiting" in result) throw new Error("Fixture publication refused");
  const files = Object.fromEntries(result.files.map(f => [f.path.slice(f.path.lastIndexOf("/") + 1), new TextDecoder().decode(f.bytes)]));
  return { result, files, audit: JSON.parse(files["d001.audit.json"]) };
}

async function legacyDocument() {
  const s = await setup(), doc = await fixtures.document(s.source, 1, 1);
  await fixtures.addPage(doc.pages[0], ["red", "blue"], 1, 100);
  const [line] = await rows("SELECT id FROM lines WHERE unit = ?", doc.pages[0].page);
  const decision = await decideLine(db, { line: String(line.id), decision: "legacy-final", person: "person", answer: "b", at: 110 });
  return { s, doc, decision };
}

describe("settled text and publication", () => {
  it("A mixed page keeps its final text, revision, three raw readings and reader or person choices", async () => {
    const { doc, lines, decision } = await mixedDocument();
    const page = doc.pages[0].page, result = await settledPage(db, env.SCANS, page);
    const expected = settledText(mixedA, mixedB, "layout-2", compare(mixedA, mixedB).open.map((span, i) => ({
      ...span, status: "decided", answer: i === 0 ? "b" : "a", text: null,
    })));
    expect(result).toMatchObject({ text: expected.text, revision: Math.max(Number(lines[0].third), decision.id),
      passages: expected.passages.map(p => ({ id: page + "/l" + p.line, text: p.text })) });
    const [unit] = await rows("SELECT reading_a, reading_b, reading_c FROM units WHERE id = ?", page);
    expect(result!.evidence.raw).toEqual(await Promise.all([mixedA, mixedB, mixedC].map(async (text, i) => ({
      side: ["a", "b", "c"][i], event: unit[["reading_a", "reading_b", "reading_c"][i]],
      object: expect.stringMatching(/^attempts\//), sha256: await hash(text), text,
    }))));
    expect(result!.evidence.look).toBe("look-2");
    expect(result!.evidence.choices).toEqual(compare(mixedA, mixedB).open.map((span, i) => ({
      a: [span.a_start, span.a_end], b: [span.b_start, span.b_end], answer: i === 0 ? "b" : "a", text: null,
      ...(i === 0 ? { reader: unit.reading_c } : { person: "person" }),
    })));
    expect(result!.evidence.settlers).toEqual(["person"]);
  });

  it("A wholly third-settled page uses third_compared as its revision", async () => {
    const { doc, job } = await take();
    await send(db, env.SCANS, "reader-c", job.lease, submission(job));
    const [line] = await rows("SELECT third FROM lines WHERE id = ?", doc.lines[0]);
    expect((await settledPage(db, env.SCANS, doc.page.page))!.revision).toBe(line.third);
  });

  it("A third-settled choice with its third_compared entry missing throws", async () => {
    const { doc, lines } = await mixedDocument();
    const replacement = await db.prepare(`INSERT INTO events (at, kind, action, idem_key, item, detail)
      SELECT at, kind, action, 'missing-settled-entry', item, json_set(detail, '$.settled', json('{}'))
      FROM events WHERE id = ? RETURNING id`).bind(Number(lines[0].third)).first<number>("id");
    await db.prepare("UPDATE lines SET third = ? WHERE id = ?").bind(replacement, String(lines[0].id)).run();
    await expect(settledPage(db, env.SCANS, doc.pages[0].page)).rejects.toThrow("line decision missing");
  });

  it("A decided line with both third and person choices throws", async () => {
    const { doc, lines } = await mixedDocument();
    await db.batch([
      db.prepare(`INSERT INTO events (at, kind, action, idem_key, person, collection, item, detail)
        SELECT 100, 'decision', 'line_settled', 'duplicate-final', 'person', collection, id, '{"answer":"a"}'
        FROM lines WHERE id = ?`).bind(String(lines[0].id)),
      db.prepare(`INSERT INTO ledger (event, source, person, work, collection, unit, points, month, at, status)
        SELECT id, id, person, 'settling', collection, item, 10, strftime('%Y-%m', at, 'unixepoch'), at, 'counted'
        FROM events WHERE kind = 'decision' AND idem_key = 'duplicate-final'`),
    ]);
    await expect(settledPage(db, env.SCANS, doc.pages[0].page)).rejects.toThrow("line decision missing");
  });

  it("A missing C text refuses settled evidence", async () => {
    const { doc } = await mixedDocument(), page = doc.pages[0].page;
    const result = await settledPage(db, env.SCANS, page);
    await env.SCANS.delete(result!.evidence.raw[2].object);
    await expect(settledPage(db, env.SCANS, page)).rejects.toThrow("reading text missing or hash differs");
  });

  it("A mismatched C text refuses settled evidence", async () => {
    const { doc } = await mixedDocument(), page = doc.pages[0].page;
    const result = await settledPage(db, env.SCANS, page), raw = result!.evidence.raw[2];
    await env.SCANS.put(raw.object, JSON.stringify([{ page, text: "Changed text", sha256: raw.sha256 }]));
    await expect(settledPage(db, env.SCANS, page)).rejects.toThrow("reading text missing or hash differs");
  });

  it("A Neither copy keeps the third check and only persons enter settlers", async () => {
    const { doc } = await mixedDocument("en", 1, true);
    const result = await settledPage(db, env.SCANS, doc.pages[0].page);
    expect(result!.text).toBe("Pin silver\nFlap amber");
    expect(result!.evidence.choices).toHaveLength(2);
    expect(result!.evidence.settlers).toEqual(["person", "returner"]);
  });

  it("English preparation through ask accepts a third-settled page", async () => {
    const { s, doc } = await mixedDocument("pt");
    const key = await fixtures.translator("english-reader", "gpt");
    const job = await fixtures.deskReply(key, "ask", { project: s.source.collection });
    expect(job.kind).toBe("translation");
    expect(job.passages).toEqual([expect.objectContaining({ text: "Pin silver\nFlap amber" })]);
    const [round] = await rows("SELECT source FROM english WHERE document = ?", doc.document);
    const source = await readSource(env.SCANS, String(round.source));
    expect(source!.pages[0].revision).toBe((await settledPage(db, env.SCANS, doc.pages[0].page))!.revision);
  });

  it("Publication includes raw-3 only for checked pages and names the reader or person", async () => {
    const { s, doc } = await mixedDocument("en", 2);
    await publicationMetadata(s, doc);
    const { result, files, audit } = await published(doc.document);
    expect(files["d001.raw-3.md"]).toBe("=== p011 ===\n" + mixedC + "\n");
    const thirdFile = result.files.find(f => f.path.endsWith(".raw-3.md"))!;
    expect(thirdFile.bytes).toEqual(new TextEncoder().encode(files["d001.raw-3.md"]));
    expect(thirdFile.sha256).toBe(await hash(files["d001.raw-3.md"]));
    expect(audit.format).toBe(1);
    expect(audit.pages.map((p: { raw: unknown[] }) => p.raw.length)).toEqual([3, 2]);
    expect(audit.pages[0].raw[2]).toEqual({ reader: "r3", bytes: new TextEncoder().encode(mixedC).length, sha256: await hash(mixedC) });
    expect(audit.pages[0].choices).toEqual(compare(mixedA, mixedB).open.map((span, i) => ({
      a: [span.a_start, span.a_end], b: [span.b_start, span.b_end], answer: i === 0 ? "b" : "a",
      ...(i === 0 ? { reader: "r3" } : { by: "person_handle" }),
    })));
    expect(audit.settlers).toEqual(["person_handle"]);
    expect(audit.deciders).toEqual([]);
    expect(audit.readers.r3).toMatchObject({ owner: "owner_c_handle", model: "claude-opus-5-5" });
    for (const text of Object.values(files)) {
      expect(text).not.toMatch(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
      expect(text).not.toContain("/" + "Users/");
    }
  });

  it("One agent working under two models in one document gets two reader ids", async () => {
    const s = await setup(), doc = await fixtures.document(s.source, 1, 2);
    // Independent pages let the same first reader declare a new model between work events.
    await fixtures.addPage(doc.pages[0], ["First paper", "First paper"]);
    await changeModel(s.a, "invented-new-model");
    await fixtures.addPage(doc.pages[1], ["Second paper", "Second paper"]);
    await publicationMetadata(s, doc);
    const { audit } = await published(doc.document);
    expect(Object.keys(audit.readers)).toEqual(["r1", "r2", "r3"]);
    expect(audit.pages[0].raw.map((r: { reader: string }) => r.reader)).toEqual(["r1", "r2"]);
    expect(audit.pages[1].raw.map((r: { reader: string }) => r.reader)).toEqual(["r3", "r2"]);
    expect(audit.readers.r1.model).toBe("gpt-6.2-astra");
    expect(audit.readers.r3.model).toBe("invented-new-model");
  });

  it("A page with no third reading and its published files are byte-identical to the old format", async () => {
    const { s, doc, decision } = await legacyDocument(), page = doc.pages[0].page;
    const [unit] = await rows("SELECT reading_a, reading_b FROM units WHERE id = ?", page);
    const raw = await Promise.all(["red", "blue"].map(async (text, i) => {
      const event = Number(i === 0 ? unit.reading_a : unit.reading_b);
      const [submission] = await rows(`SELECT e.detail FROM events w JOIN events e ON e.kind = 'lease' AND e.idem_key =
        substr(w.idem_key, length('attempt:') + 1, length(w.idem_key) - length('attempt::' || w.item)) || ':ended'
        WHERE w.id = ?`, event);
      return { side: ["a", "b"][i], event, object: JSON.parse(String(submission.detail)).texts, sha256: await hash(text), text };
    }));
    const expected = { page, document: doc.document, revision: decision.id, rule: "layout-2", text: "blue",
      passages: [{ id: page + "/l1", text: "blue" }], evidence: { settled_at: 110, raw,
        choices: [{ a: [0, 3], b: [0, 4], answer: "b", text: null, person: "person" }], settlers: ["person"] } };
    expect(await settledPage(db, env.SCANS, page)).toEqual(expected);
    await publicationMetadata(s, doc);
    const { files } = await published(doc.document);
    const json = (value: unknown) => JSON.stringify(value, null, 1) + "\n";
    expect(files).toEqual({
      "file.yaml": json({ file: s.source.file, registry: { repository: repositoryFor(env.ENVIRONMENT),
        path: "projects/" + s.source.file + ".yaml", commit: "c".repeat(40), blob: "b".repeat(40) },
        pages: [{ page: "p011", position: 11, scan: "shown", address: "scans/" + page, sha256: doc.pages[0].sha, text: "publish" }],
        cut: [{ document: "d001", first: 11, last: 11 }], retired: [] }),
      "d001.md": "=== p011 ===\nblue  <!-- l1 -->\n",
      "d001.raw-1.md": "=== p011 ===\nred\n", "d001.raw-2.md": "=== p011 ===\nblue\n",
      "d001.audit.json": json({ format: 1, document: doc.document, revision: 1, language: "en", readers: {
        r1: { owner: "owner_a_handle", family: "gpt", model: "gpt-6.2-astra", effort: null, project: false },
        r2: { owner: "owner_b_handle", family: "claude", model: "claude-fable-5-2", effort: null, project: false },
      }, pages: [{ page: "p011", settled_at: 110, rule: "layout-2", raw: [
        { reader: "r1", bytes: 3, sha256: await hash("red") }, { reader: "r2", bytes: 4, sha256: await hash("blue") },
      ], choices: [{ a: [0, 3], b: [0, 4], answer: "b", by: "person_handle" }] }], settlers: ["person_handle"], deciders: [] }),
    });
  });
});

async function flagSetup(text = "Papel cobre", takeCheck = true) {
  const s = await setup();
  const round = await fixtures.flaggedRound({ collection: "flag-check-slips", text, checked: false,
    owners: ["owner-a", "owner-b", "person"], models: ["gpt-6.2-astra", "claude-fable-5-2", "gpt-6.2-astra"] });
  const job = takeCheck ? await fixtures.deskReply(s.c) : null;
  if (job) expect(job.kind).toBe("flag_check");
  return { s, ...round, check: job };
}

function flagAnswers(ids: string[], answer = "arbiter", reason?: string) {
  return ids.map(id => ({ id, answer, ...(reason === undefined ? {} : { reason }) }));
}
async function sendFlags(lease: string, flags: unknown) {
  return send(db, env.SCANS, "reader-c", lease, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, flags);
}
async function flagUnchanged(lease: string, flags: unknown, expected: object) {
  const tables = ["events", "ledger", "flags", "english", "leases"];
  const before = await Promise.all(tables.map(table => rows(`SELECT * FROM ${table} ORDER BY 1`)));
  expect(await sendFlags(lease, flags)).toEqual(expected);
  expect(await Promise.all(tables.map(table => rows(`SELECT * FROM ${table} ORDER BY 1`)))).toEqual(before);
  expect(await rows("SELECT ended_at FROM leases WHERE id = ?", lease)).toEqual([{ ended_at: null }]);
}

describe("flag check", () => {
  it("Cannot tell records the check, pays 3 and then pays the person 20", async () => {
    const { flags, check, job } = await flagSetup();
    const result = await sendFlags(check!.lease, flagAnswers(flags, "cannot_tell", "Meaning is ambiguous."));
    expect(result.status).toBe("received");
    const [event] = await rows("SELECT detail FROM events WHERE kind = 'work' AND action = 'flag_check'");
    expect(JSON.parse(String(event.detail))).toEqual({ result: "passed_checks", answer: "cannot_tell", reason: "Meaning is ambiguous.", effort: null });
    expect(await rows("SELECT status, decision, third FROM flags WHERE id = ?", flags[0]))
      .toEqual([{ status: "open", decision: null, third: expect.any(Number) }]);
    expect(await rows("SELECT person, work, unit, points FROM ledger WHERE work = 'flag_check'"))
      .toEqual([{ person: "owner-c", work: "flag_check", unit: flags[0], points: 3 }]);
    expect(await rows("SELECT ready_at FROM english WHERE id = ?", job.round)).toEqual([{ ready_at: null }]);
    const person = await signedInPerson(env), browser = device(env, person.cookie);
    expect(await (await browser.get("/review/flag?lang=pt")).text()).toContain('name="flag" value="' + flags[0] + '"');
    expect(await decideFlag(db, { flag: flags[0], person: person.person, decision: randomId(16), lang: "pt", answer: "b" }))
      .toMatchObject({ status: "decided" });
    expect(await rows("SELECT person, points FROM ledger WHERE work = 'bilingual_passage'"))
      .toEqual([{ person: person.person, points: 20 }]);
  });

  it("A flag check decides", async () => {
    const { flags, check, doc, job, s } = await flagSetup();
    await fixtures.deskReply(s.c, "send", { lease: check!.lease, flags: flagAnswers(flags) }, 200, "received");
    expect(await rows("SELECT status, decision = third AS same, closed_at IS NOT NULL AS closed FROM flags WHERE id = ?", flags[0]))
      .toEqual([{ status: "decided", same: 1, closed: 1 }]);
    expect(await rows("SELECT points FROM ledger WHERE work = 'flag_check'")).toEqual([{ points: 3 }]);
    expect(await rows("SELECT ready_at IS NOT NULL AS ready FROM english WHERE id = ?", job.round)).toEqual([{ ready: 1 }]);
    expect((await englishDocument(db, env.SCANS, doc.document))![0].english).toBe("Papel cobre English");
  });

  it("A project account's flag check earns no ledger row", async () => {
    const { flags, check } = await flagSetup();
    await db.prepare("UPDATE people SET project = 1 WHERE id = 'owner-c'").run();
    expect((await sendFlags(check!.lease, flagAnswers(flags))).status).toBe("received");
    expect(await rows("SELECT status FROM flags WHERE id = ?", flags[0])).toEqual([{ status: "decided" }]);
    expect(await rows("SELECT id FROM ledger WHERE work = 'flag_check'")).toEqual([]);
  });

  it("Each of A and B decides with that translation and reader evidence", async () => {
    const { flags, check, doc } = await flagSetup("Papel cobre\n\nPapel prata");
    expect((await sendFlags(check!.lease, flags.map((id, n) => ({ id, answer: n ? "b" : "a" })))).status).toBe("received");
    const english = (await englishDocument(db, env.SCANS, doc.document))!;
    expect(english.map(b => b.english)).toEqual(["Papel cobre A", "Papel prata B"]);
    expect(english.map(b => b.evidence.decision)).toEqual(flags.map((id, n) => ({
      event: expect.any(Number), person: "owner-c", agent: "reader-c", model: "claude-opus-5-5",
      answer: n ? "b" : "a", text: null,
    })));
  });

  it("A flag left out", async () => {
    const { flags, check } = await flagSetup("Um\n\nDois\n\nTrês");
    expect(flags).toHaveLength(3);
    await flagUnchanged(check!.lease, flagAnswers(flags.slice(0, 2)), { status: "bad_submission", field: "flags" });
  });
  it("An extra or repeated flag id is refused", async () => {
    const { flags, check } = await flagSetup("Um\n\nDois");
    for (const input of [null, [...flagAnswers(flags), { id: "extra", answer: "a" }],
      [flagAnswers(flags)[0], flagAnswers(flags)[0]]]) {
      await flagUnchanged(check!.lease, input, { status: "bad_submission", field: "flags" });
    }
  });
  it("Cannot tell without a reason", async () => {
    const { flags, check } = await flagSetup();
    for (const reason of [undefined, "", "  ", 42]) await flagUnchanged(check!.lease,
      flags.map(id => ({ id, answer: "cannot_tell", ...(reason === undefined ? {} : { reason }) })),
      { status: "bad_submission", field: "reason" });
  });
  it("A reason sent with A is refused", async () => {
    const { flags, check } = await flagSetup();
    await flagUnchanged(check!.lease, flagAnswers(flags, "a", "Explanation"), { status: "bad_submission", field: "reason" });
  });
  it("A 501-character reason is refused and 500 characters are accepted", async () => {
    const { flags, check } = await flagSetup();
    await flagUnchanged(check!.lease, flagAnswers(flags, "cannot_tell", "x".repeat(501)), { status: "bad_submission", field: "reason" });
    expect((await sendFlags(check!.lease, flagAnswers(flags, "cannot_tell", "x".repeat(500)))).status).toBe("received");
  });
  it("The Document page reads a check reason's length in code points, as the sender counts it", () => {
    const audit = (reason: string) => JSON.stringify({ format: 1, document: "d", revision: 1, settlers: [], deciders: ["p"],
      readers: { r1: { owner: "o", family: "f", model: "m" } }, pages: [],
      english: { blocks: [{ id: "x", lines: [1, 1], question: "Q?", answer: "a", a: "A", by: "p",
        check: { reader: "r1", answer: "cannot_tell", reason } }] } });
    expect(readAudit(audit("😀".repeat(500)), "d")).not.toBeNull();
    expect(readAudit(audit("😀".repeat(501)), "d")).toBeNull();
  });
  it("An unknown answer is refused", async () => {
    const { flags, check } = await flagSetup();
    await flagUnchanged(check!.lease, flagAnswers(flags, "text"), { status: "bad_submission", field: "answer" });
  });
  it("The flag packet contains only the original, three English texts and question", async () => {
    const { flags, check, doc, job, s } = await flagSetup();
    const response = await app.request(origin + "/desk/ask", { method: "POST",
      headers: { Authorization: "Bearer " + s.c }, body: "{}" }, env);
    const packet = await response.json();
    expect(packet).toEqual({ version: expect.any(Number), status: "lease_held", kind: "flag_check", lease: check!.lease,
      expires_at: expect.any(Number), document: doc.document, project: job.project, language: "pt", round: job.round,
      flags: [{ id: flags[0], passage: job.passages[0].id, original: "Papel cobre", a: "Papel cobre A",
        b: "Papel cobre B", arbiter: "Papel cobre English", question: "Which paper colour is written?" }] });
    for (const marker of ["owner-a", "owner-b", "owner-c", "invented-translator", "claude-opus-5-5", "flag-agent-", "event", "family", "model", "handle"])
      expect(JSON.stringify(packet)).not.toContain(marker);
    expect(await rows("SELECT expires_at - taken_at AS duration, kind FROM leases WHERE id = ?", check!.lease))
      .toEqual([{ duration: 1200, kind: "flag_check" }]);
  });
  it("Owners of any earlier agent cannot take a flag check", async () => {
    const { job } = await flagSetup("Papel", false);
    for (const [n, owner] of ["owner-a", "owner-b", "person"].entries()) {
      const key = await fixtures.agent("own-check-" + n, owner, "other", "claude-opus-5-5");
      await fixtures.deskReply(key, "ask", { project: job.project }, 200, "no_work");
    }
  });
  it("Recorded models and non-top-tier models cannot take a flag check", async () => {
    const { s, job } = await flagSetup("Papel", false);
    for (let n = 0; n < 3; n++) {
      const models = ["invented-a", "invented-b", "invented-arbiter"];
      models[n] = "claude-opus-5-5";
      const round = await fixtures.flaggedRound({ collection: "model-flag-" + n, checked: false, models,
        owners: ["owner-a", "owner-b", "person"] });
      // The models on the earlier agents can change, but the work-event models remain authoritative.
      await db.prepare("UPDATE agents SET model = 'changed-live-model' WHERE id LIKE ?")
        .bind("flag-agent-model-flag-" + n + "%").run();
      await fixtures.deskReply(s.c, "ask", { project: round.job.project }, 200, "no_work");
    }
    await changeModel(s.c, "gpt-6.2-sol");
    await fixtures.deskReply(s.c, "ask", { project: job.project }, 200, "no_work");
  });
  it("The model changes during the flag lease", async () => {
    const { s, flags, check } = await flagSetup();
    await changeModel(s.c, "gpt-6.2-astra");
    await flagUnchanged(check!.lease, flagAnswers(flags), { status: "model_not_eligible" });
    expect(await returnLease(db, "reader-c", check!.lease, "other")).toEqual({ status: "returned" });
  });
  it("A new earlier owner at send is refused", async () => {
    const { flags, check } = await flagSetup();
    await db.prepare("UPDATE agents SET owner = 'owner-c' WHERE id = 'flag-agent-flag-check-slips0'").run();
    await flagUnchanged(check!.lease, flagAnswers(flags), { status: "same_owner" });
  });
  it("A source changed between take and send is refused", async () => {
    const { flags, check, doc, s } = await flagSetup();
    await db.prepare("UPDATE units SET settled_at = settled_at + 1 WHERE document = ?").bind(doc.document).run();
    await flagUnchanged(check!.lease, flagAnswers(flags), { status: "source_changed" });
    await fixtures.deskReply(s.c, "ask", {}, 409, "source_changed");
  });
  it("A paused collection or translation switched off refuses the packet and send", async () => {
    const { flags, check, job, s } = await flagSetup();
    for (const sql of ["UPDATE projects SET state = 'paused' WHERE id = ?",
      "UPDATE projects SET state = 'open', data = json_set(data, '$.translation', 0) WHERE id = ?"]) {
      await db.prepare(sql).bind(job.project).run();
      await flagUnchanged(check!.lease, flagAnswers(flags), { status: "project_paused" });
      await fixtures.deskReply(s.c, "ask", {}, 409, "project_paused");
    }
  });
  it("A pinned flag already checked refuses the whole write", async () => {
    const { flags, check, job } = await flagSetup("Um\n\nDois");
    await db.prepare("UPDATE flags SET third = (SELECT arbitration FROM english WHERE id = ?) WHERE id = ?")
      .bind(job.round, flags[1]).run();
    await flagUnchanged(check!.lease, flagAnswers(flags), { status: "slot_taken" });
  });
  it("Flag choice skips held documents, changed sources and disabled translation", async () => {
    const { job, doc } = await flagSetup("Papel", false);
    const choice = () => db.prepare(flagCheckChoiceSql).bind(now(), job.project, "reader-c", "[]").first<FlagCheckChoice>();
    expect(await choice()).toMatchObject({ round: job.round, document: doc.document });
    await db.prepare("UPDATE units SET text_use = 'held' WHERE document = ?").bind(doc.document).run();
    expect(await choice()).toBeNull();
    await db.prepare("UPDATE units SET text_use = 'publish', settled_at = settled_at + 1 WHERE document = ?").bind(doc.document).run();
    expect(await choice()).toBeNull();
    await db.prepare("UPDATE units SET settled_at = settled_at - 1 WHERE document = ?").bind(doc.document).run();
    await db.prepare("UPDATE projects SET data = json_set(data, '$.translation', 0) WHERE id = ?").bind(job.project).run();
    expect(await choice()).toBeNull();
  });
  it("A flag check whose texts cannot be read is skipped before any lease", async () => {
    const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { s, job } = await flagSetup("Papel", false), doc = await readPage(s);
    await db.prepare("UPDATE flags SET opened_at = 1 WHERE round = ?").bind(job.round).run();
    const [{ source }] = await rows("SELECT source FROM english WHERE id = ?", job.round);
    await env.SCANS.delete(String(source));
    expect(await fixtures.deskReply(s.c)).toMatchObject({ kind: "third_reading", document: doc.document });
    expect(warning.mock.calls).toEqual([[job.round]]);
    expect(await rows("SELECT id FROM leases WHERE kind = 'flag_check'")).toEqual([]);
  });
  it("The flag take rechecks eligibility and a competing document lease", async () => {
    const { job, s } = await flagSetup("Papel", false);
    const choice = (await db.prepare(flagCheckChoiceSql).bind(now(), job.project, "reader-c", "[]").first<FlagCheckChoice>())!;
    const take = () => write(db, "lease", "guarded-check:taken", flagCheckTaken(db, "reader-c", choice, "guarded-check"));
    await changeModel(s.c, "gpt-6.2-sol");
    const before = await counts();
    await expect(take()).rejects.toThrow("NOT NULL constraint failed: events.idem_key");
    expect(await counts()).toEqual(before);
    await db.prepare("UPDATE agents SET model = 'claude-opus-5-5' WHERE id = 'reader-c'").run();
    await db.prepare(`INSERT INTO leases (id, agent, collection, document, taken_at, expires_at, kind)
      VALUES ('competing-check', 'reader-a', ?, ?, unixepoch(), unixepoch() + 1200, 'flag_check')`)
      .bind(choice.collection, choice.document).run();
    expect(await db.prepare(flagCheckChoiceSql).bind(now(), job.project, "reader-c", "[]").first()).toBeNull();
    const snapshot = await counts();
    await expect(take()).rejects.toThrow("NOT NULL constraint failed: events.idem_key");
    expect(await counts()).toEqual(snapshot);
    expect(await rows("SELECT id FROM leases WHERE id = 'guarded-check'")).toEqual([]);
  });
  it("A flag send rechecks its source and arbitration pins", async () => {
    const { flags, check, job } = await flagSetup();
    const [pin] = await rows("SELECT source, arbitration, translation_a FROM english WHERE id = ?", job.round);
    await db.prepare("UPDATE english SET source = 'changed-source' WHERE id = ?").bind(job.round).run();
    await flagUnchanged(check!.lease, flagAnswers(flags), { status: "source_changed" });
    await db.prepare("UPDATE english SET source = ?, arbitration = translation_a WHERE id = ?").bind(pin.source, job.round).run();
    await flagUnchanged(check!.lease, flagAnswers(flags), { status: "source_changed" });
  });
  it("Older work first", async () => {
    const { s, job } = await flagSetup("Papel", false);
    const doc = await readPage(s);
    await db.prepare("UPDATE lines SET opened_at = 32400 WHERE unit = ?").bind(doc.page.page).run();
    await db.prepare("UPDATE flags SET opened_at = 36000 WHERE round = ?").bind(job.round).run();
    const read = await fixtures.deskReply(s.c);
    expect(read.kind).toBe("third_reading");
    await returnLease(db, "reader-c", read.lease, "other");
    // A new eligible agent has not returned this document; equal ages favour a third reading.
    const key = await fixtures.agent("tie-check", "owner-c", "claude", "claude-opus-5-5");
    await db.prepare("UPDATE flags SET opened_at = 32400 WHERE round = ?").bind(job.round).run();
    const tied = await fixtures.deskReply(key);
    expect(tied.kind).toBe("third_reading");
    await returnLease(db, "tie-check", tied.lease, "other");
    const reverse = await fixtures.agent("older-check", "owner-c", "claude", "claude-opus-5-5");
    await db.prepare("UPDATE flags SET opened_at = 30000 WHERE round = ?").bind(job.round).run();
    expect((await fixtures.deskReply(reverse)).kind).toBe("flag_check");
  });
  it("A person cannot decide a flag waiting for its third check", async () => {
    const { flags } = await flagSetup("Papel", false);
    const before = await counts();
    expect(await decideFlag(db, { flag: flags[0], decision: randomId(16), person: "owner-c", lang: "pt", answer: "a" }))
      .toEqual({ status: "refused", reason: "changed" });
    expect(await counts()).toEqual(before);
    const p = await signedInPerson(env), browser = device(env, p.cookie);
    expect(await (await browser.get("/review/flag?lang=pt")).text()).not.toContain('name="flag"');
  });
  it("A direct post on own flag check is refused and the queue excludes its owner", async () => {
    const { flags, check } = await flagSetup();
    await sendFlags(check!.lease, flagAnswers(flags, "cannot_tell", "Private check reason"));
    const p = await signedInPerson(env), browser = device(env, p.cookie);
    await db.prepare("UPDATE agents SET owner = ? WHERE id = 'reader-c'").bind(p.person).run();
    const before = await counts();
    expect(await decideFlag(db, { flag: flags[0], decision: randomId(16), person: p.person, lang: "pt", answer: "a" }))
      .toEqual({ status: "refused", reason: "own_work" });
    expect(await counts()).toEqual(before);
    const html = await (await browser.get("/review/flag?lang=pt")).text();
    expect(html).not.toContain('name="flag"');
    expect(html).toContain("These flags are on work your agents did.");
  });
  it("The flag card never shows the third answer or reason", async () => {
    const { flags, check } = await flagSetup();
    await sendFlags(check!.lease, flagAnswers(flags, "cannot_tell", "Private check reason"));
    const p = await signedInPerson(env), browser = device(env, p.cookie);
    const html = await (await browser.get("/review/flag?lang=pt")).text();
    expect(html).toContain('name="flag" value="' + flags[0] + '"');
    expect(html).not.toContain("Private check reason");
    expect(html.toLowerCase()).not.toMatch(/cannot[_ ]tell|could not tell/);
  });
  it("An identical flag retry returns the first per-flag receipts", async () => {
    const { flags, check } = await flagSetup("Um\n\nDois");
    const input = flagAnswers(flags);
    const first = await sendFlags(check!.lease, input), before = await counts();
    expect(first).toEqual({ status: "received", lease: check!.lease, receipts: flags.map(id => ({ flag: id, receipt: expect.any(Number) })) });
    expect(await sendFlags(check!.lease, [...input].reverse())).toEqual(first);
    expect(await sendFlags(check!.lease, flagAnswers(flags, "a"))).toEqual({ status: "bad_submission", field: "flags" });
    expect(await counts()).toEqual(before);
  });
  it("A flag check cannot be returned for boundary and a returned round is not offered again", async () => {
    const { check, s } = await flagSetup();
    expect(await returnLease(db, "reader-c", check!.lease, "boundary")).toEqual({ status: "bad_submission", field: "reason" });
    expect(await returnLease(db, "reader-c", check!.lease, "other")).toEqual({ status: "returned" });
    await fixtures.deskReply(s.c, "ask", {}, 200, "no_work");
  });
  it("Flag checks use the single rate and accept only passing work events", () => {
    expect(pointsPerUnit("flag_check")).toBe(3);
    expect(acceptance("flag_check", { kind: "work", action: "flag_check", result: "passed_checks" })).toBe("now");
    for (const event of [{ kind: "decision", action: "flag_check", result: "passed_checks" },
      { kind: "work", action: "arbitration", result: "passed_checks" }, { kind: "work", action: "flag_check" },
      { kind: "work", action: "flag_check", result: "failed_checks" }]) expect(acceptance("flag_check", event)).toBe("none");
  });
  it("English and Git preserve check readers and a person's cannot-tell check exactly", async () => {
    const { flags, check, doc, s, source } = await flagSetup("Papel cobre\n\nPapel prata");
    await sendFlags(check!.lease, [{ id: flags[0], answer: "arbiter" },
      { id: flags[1], answer: "cannot_tell", reason: "Meaning remains ambiguous." }]);
    // A separate person decides after the checker could not tell.
    await crashTestDummy("flag-decider");
    expect(await decideFlag(db, { flag: flags[1], decision: randomId(16), person: "flag-decider", lang: "pt",
      answer: "text", text: "Silver paper written" })).toMatchObject({ status: "decided" });
    await db.prepare("UPDATE people SET handle = 'flag_decider' WHERE id = 'flag-decider'").run();
    await publicationMetadata({ ...s, source }, doc);
    const english = (await englishDocument(db, env.SCANS, doc.document))!;
    expect(english[0].evidence.decision).toMatchObject({ agent: "reader-c", model: "claude-opus-5-5", answer: "arbiter" });
    expect(english[1].evidence.decision).toMatchObject({ person: "flag-decider", answer: "text", text: "Silver paper written", check: {
      event: expect.any(Number), agent: "reader-c", model: "claude-opus-5-5", answer: "cannot_tell", reason: "Meaning remains ambiguous.",
    } });
    const packed = await bundle(env, doc.document);
    expect(packed).not.toHaveProperty("refused");
    if ("refused" in packed) throw new Error(packed.refused);
    if ("waiting" in packed) throw new Error("Fixture publication waiting");
    const audit = JSON.parse(new TextDecoder().decode(packed.files.find(f => f.path.endsWith(".audit.json"))!.bytes));
    const checker = Object.keys(audit.readers).find(id => audit.readers[id].model === "claude-opus-5-5")!;
    const blocks = audit.english.blocks;
    const expected = english.map((block, n) => ({ id: block.id, lines: block.lines, sha256: block.sha256,
      a: ["Papel cobre A", "Papel prata A"][n], a_receipt: block.evidence.a.passage_sha256,
      b: ["Papel cobre B", "Papel prata B"][n], b_receipt: block.evidence.b.passage_sha256,
      arbiter: ["Papel cobre English", "Papel prata English"][n], arbiter_receipt: block.evidence.arbiter.passage_sha256,
      question: "Which paper colour is written?", lang: "pt",
      ...(n === 0 ? { answer: "arbiter", reader: checker } : { answer: "text", text: "Silver paper written", by: "flag_decider",
        check: { reader: checker, answer: "cannot_tell", reason: "Meaning remains ambiguous." } }),
    }));
    expect(blocks).toEqual(expected);
    expect(audit.deciders).toEqual(["flag_decider"]);
    expect(audit.readers[checker].owner).toBe("owner_c_handle");
    expect(audit.readers[checker].family).toBe("claude");
  });
});


function peopleText(html: string) {
  return html.replace(/<[^>]*>/g, " ").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();
}
async function peoplePage(path: string, cookie?: string, bindings = env) {
  const response = await app.request(origin + path, cookie ? { headers: { Cookie: cookie } } : {}, bindings);
  expect(response.status).toBe(200);
  return response.text();
}
async function peopleTotals() {
  await publishTotals(db, now());
  clearKept();
  clearHomeKept();
  forgetKept();
}
async function leftOpen() {
  const { s, doc, job } = await take();
  await fixtures.deskReply(s.c, "send", { lease: job.lease,
    pages: submission(job, "[stamp: Privateviolet thirdmarker") }, 200, "received");
  return { s, doc };
}

describe("what people see", () => {
  it("A line waiting for a third check", async () => {
    const s = await setup(), doc = await readPage(s);
    const other = await fixtures.project("other-slips", "en");
    const d = await fixtures.document(other, 1, 1);
    await fixtures.addPage(d.pages[0], [aText, bText], 1);
    await peopleTotals();
    const p = await signedInPerson(env);
    expect(await nextLine(db, env.SCANS, p.person, { collection: s.source.collection, skip: [] }))
      .toEqual({ state: "empty", withheld: [] });
    expect(await personLines(db, "owner-a", s.source.collection)).toEqual({ own: 0, by: { "other-slips": 0 } });
    const page = await peoplePage("/review/line?collection=" + s.source.collection, p.cookie);
    expect(page).toContain("No lines are waiting for you.");
    const html = peopleText(page);
    expect(html).toContain("No lines are waiting for you.");
    expect(html).toContain("Painted paper slips has no lines for a person yet: 1 is waiting for a third check by an agent.");
    expect(html).not.toContain(aText);
    expect((await readTotals(db)).values["lines_waiting:" + s.source.collection]).toBe(0);
    expect(await rows("SELECT status, third FROM lines WHERE id = ?", doc.lines[0])).toEqual([{ status: "open", third: null }]);
  });

  it("All collections waiting for a third check use the same empty state signed in and out", async () => {
    const s = await setup();
    await readPage(s);
    await peopleTotals();
    const p = await signedInPerson(env);
    for (const cookie of [p.cookie, undefined]) {
      const text = peopleText(await peoplePage("/review/line", cookie));
      expect(text).toContain("No collection has lines for a person yet: 1 is waiting for a third check by an agent.");
      expect(text).toContain("No lines are waiting for you.");
    }
  });

  it("Two lines waiting for a third check use the plural", async () => {
    const s = await setup();
    await readPage(s, 1, ["Pin copper\nFlap amber", "Pin silver\nFlap teal"]);
    await peopleTotals();
    const text = peopleText(await peoplePage("/review/line"));
    expect(text).toContain("No collection has lines for a person yet: 2 are waiting for a third check by an agent.");
  });

  it("The drawn empty sentence stays when no third check waits", async () => {
    await setup();
    await peopleTotals();
    const text = peopleText(await peoplePage("/review/line"));
    expect(text).toContain("They appear when two agent readings differ and a third agent cannot settle them.");
    expect(text).toContain("Three practice lines");
    expect(text).not.toContain("waiting for a third check");
  });

  it("A failed totals read leaves a gap on the empty Review shelf", async () => {
    const s = await setup();
    await readPage(s);
    await peopleTotals();
    const prepare = db.prepare.bind(db);
    const failed = vi.spyOn(db, "prepare").mockImplementation(sql => {
      if (sql === "SELECT as_of, data FROM totals WHERE id = 1") throw new Error("fixture totals failure");
      return prepare(sql);
    });
    try {
      const text = peopleText(await peoplePage("/review/line"));
      expect(text).toContain("Lines –");
      expect(text).not.toContain("0 lines waiting");
      expect(text).not.toContain("0 are waiting for a third check");
    } finally { failed.mockRestore(); }
  });

  it("The card a person sees", async () => {
    const { doc } = await leftOpen();
    await peopleTotals();
    const p = await signedInPerson(env);
    const html = await peoplePage("/review/line", p.cookie);
    expect(html).toContain('name="line" value="' + doc.lines[0] + '"');
    expect(html).toContain('aria-label="The two readings"');
    expect(html.replace(/<[^>]*>/g, "")).toContain(aText);
    expect(html.replace(/<[^>]*>/g, "")).toContain(bText);
    expect(await nextLine(db, env.SCANS, p.person, { collection: null, skip: [] }))
      .toMatchObject({ state: "line", line: { a: { span: aText }, b: { span: bText } } });
    expect(html).not.toContain("Privateviolet");
    expect(html).not.toContain("thirdmarker");
  });

  it("A direct post on own work", async () => {
    const { doc } = await leftOpen();
    const p = await signedInPerson(env), browser = device(env, p.cookie);
    await db.prepare("UPDATE agents SET owner = ? WHERE id = 'reader-c'").bind(p.person).run();
    await peopleTotals();
    const before = await counts(), line = doc.lines[0];
    expect(await personLines(db, p.person, null)).toEqual({ own: 1, by: { "third-slips": 0 } });
    expect(await (await browser.get("/review/line")).text()).not.toContain('name="line"');
    expect((await browser.get("/review/scan?" + new URLSearchParams({ page: doc.page.page, v: doc.page.sha }))).status).toBe(404);
    const response = await browser.post("/review/line", { line, decision: randomId(16), answer: "a", scan: doc.page.sha,
      served_at: String(now()), sitting: String(now()), delay: "0" });
    expect(response.status).toBe(303);
    expect(response.headers.get("Location")).toContain("refused=own_work");
    expect(await counts()).toEqual(before);
  });

  it("An own cannot-tell flag is not offered or writable and its card hides the check", async () => {
    const { flags, check } = await flagSetup();
    await sendFlags(check!.lease, flagAnswers(flags, "cannot_tell", "Privateviolet flagmarker"));
    const p = await signedInPerson(env), browser = device(env, p.cookie);
    const card = await peoplePage("/review/flag?lang=pt", p.cookie);
    expect(card).toContain('name="flag"');
    expect(card).not.toMatch(/Privateviolet|flagmarker|cannot_tell/);
    await db.prepare("UPDATE agents SET owner = ? WHERE id = 'reader-c'").bind(p.person).run();
    const before = await counts();
    expect(await (await browser.get("/review/flag?lang=pt")).text()).not.toContain('name="flag"');
    const response = await browser.post("/review/flag", { flag: flags[0], decision: randomId(16), lang: "pt", answer: "a" });
    expect(response.status).toBe(303);
    expect(response.headers.get("Location")).toContain("refused=own_work");
    expect(await counts()).toEqual(before);
  });

  it("Signed-out lines and scans exclude a page still waiting for its third check", async () => {
    const s = await setup(), doc = await readPage(s);
    expect(await publicLine(db, env.SCANS, null, [])).toEqual({ state: "empty", withheld: [] });
    expect(await publicScanObject(db, doc.page.page, doc.page.sha)).toBeNull();
    expect(await scanObject(db, "person", doc.page.page, doc.page.sha)).toBeNull();
    const visitor = device(env);
    expect((await visitor.get("/review/scan?" + new URLSearchParams({ page: doc.page.page, v: doc.page.sha }))).status).toBe(404);
    expect(await (await visitor.get("/review/line")).text()).not.toContain('aria-label="The two readings"');
  });

  it("Document progress excludes third-settled lines and keeps person-decided lines", async () => {
    const s = await setup(), doc = await fixtures.document(s.source, 1, 1);
    for (const [key, text] of [[s.a, "Pin copper\nFlap amber\nEnd red"], [s.b, "Pin silver\nFlap teal\nEnd blue"]]) {
      const job = await fixtures.deskReply(key);
      await fixtures.deskReply(key, "send", { lease: job.lease, pages: submission(job, text) }, 200, "received");
    }
    const job = await fixtures.deskReply(s.c);
    await fixtures.deskReply(s.c, "send", { lease: job.lease,
      pages: submission(job, ["silver", null, null]) }, 200, "received");
    const open = await rows("SELECT id FROM lines WHERE status = 'open' ORDER BY a_start");
    expect(open).toHaveLength(2);
    await decideLine(db, { line: String(open[0].id), decision: randomId(16), person: "person", answer: "a" });
    const offer = await nextLine(db, env.SCANS, "person", { collection: null, skip: [] });
    expect(offer).toMatchObject({ state: "line", line: { page: doc.pages[0].page, progress: { place: 2, total: 2 } } });
  });

  it("Line totals split paired third checks from person lines and exclude held and unpaired work", async () => {
    const s = await setup(), waiting = await readPage(s, 1), person = await readPage(s, 2), held = await readPage(s, 3);
    await thirdChecked(person.page.page);
    await thirdChecked(held.page.page);
    await db.prepare("UPDATE units SET text_use = 'held' WHERE id = ?").bind(held.page.page).run();
    await db.prepare(`INSERT INTO lines (id, unit, collection, status, opened_at)
      VALUES ('unpaired-person', ?, ?, 'open', 0), ('unpaired-third', ?, ?, 'open', 0)`)
      .bind(person.page.page, s.source.collection, waiting.page.page, s.source.collection).run();
    await db.prepare("UPDATE lines SET third = (SELECT third FROM lines WHERE id = ?) WHERE id = 'unpaired-person'")
      .bind(person.lines[0]).run();
    await peopleTotals();
    const values = (await readTotals(db)).values;
    expect(values.lines_waiting).toBe(2);
    expect(values["lines_waiting:" + s.source.collection]).toBe(2);
    expect(values.lines_third_check).toBe(1);
    expect(values["lines_third_check:" + s.source.collection]).toBe(1);
    const [reading] = await rows("SELECT reading_a FROM units WHERE id = ?", waiting.page.page);
    await db.prepare("UPDATE units SET reading_a = NULL WHERE id = ?").bind(waiting.page.page).run();
    await peopleTotals();
    expect((await readTotals(db)).values.lines_third_check).toBe(0);
    expect((await readTotals(db)).values["lines_third_check:" + s.source.collection]).toBe(0);
    await db.prepare("UPDATE units SET reading_a = ? WHERE id = ?").bind(reading.reading_a, waiting.page.page).run();
    // Holding the unchecked page removes it from both global and scoped check counts.
    await db.prepare("UPDATE units SET text_use = 'held' WHERE id = ?").bind(waiting.page.page).run();
    await peopleTotals();
    expect((await readTotals(db)).values.lines_third_check).toBe(0);
    expect((await readTotals(db)).values["lines_third_check:" + s.source.collection]).toBe(0);
  });

  it("Settled today includes third-settled and person-settled lines", async () => {
    await mixedDocument();
    await peopleTotals();
    expect((await readTotals(db)).values.lines_settled_today).toBe(2);
    const html = peopleText(await peoplePage("/review"));
    expect(html).not.toContain("Settled today, everyone");
  });

  it("Flag totals count only checked not-held flags and keep their oldest wait", async () => {
    const { check, flags, doc } = await flagSetup("Um\n\nDois");
    await sendFlags(check!.lease, flagAnswers(flags, "cannot_tell", "Unclear"));
    await db.prepare("UPDATE flags SET third = NULL, opened_at = 10 WHERE id = ?").bind(flags[0]).run();
    await db.prepare("UPDATE flags SET opened_at = 20 WHERE id = ?").bind(flags[1]).run();
    await peopleTotals();
    let values = (await readTotals(db)).values;
    expect(values.flags_waiting).toBe(1);
    expect(values.flags_oldest_wait).toBe(now() - 20);
    await db.prepare("UPDATE units SET text_use = 'held' WHERE document = ?").bind(doc.document).run();
    await peopleTotals();
    values = (await readTotals(db)).values;
    expect(values.flags_waiting).toBe(0);
    expect(values.flags_oldest_wait).toBeNull();
  });

  it("Collection totals and Home Take part Analytics use person lines while the hourly snapshot keeps the same source", async () => {
    const s = await setup(), doc = await readPage(s, 1);
    await readPage(s, 2);
    await thirdChecked(doc.page.page);
    await peopleTotals();
    await writeCollectionTotals(db, now());
    const collection = (await readCollectionTotals(db, now()))![0];
    expect(collection.data).toMatchObject({ lines_open: 2, lines_waiting: 1 });
    await recordHours(db, now());
    expect(await rows("SELECT lines_waiting FROM hours WHERE hour = ?", now() - now() % 3600)).toEqual([{ lines_waiting: 1 }]);
    const home = peopleText(await peoplePage("/")), work = await peoplePage("/take-part"), progress = peopleText(await peoplePage("/progress"));
    expect(home).toContain("1 line waiting");
    expect(work).toMatch(/<b class="mono">1<\/b> line to settle/);
    expect(progress).toContain("Lines waiting for a person");
    expect(progress).toContain("Lines waiting for a person 1 line");
    expect(progress).not.toContain("Lines waiting for a person 2");
  });

  it("Lines waiting for a third reading leave first reads open until they wait for a person", async () => {
    const s = await setup(), doc = await readPage(s);
    // More lines than the limit on the read page, each still waiting for its third reading.
    await db.prepare(`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i <= ?3)
      INSERT INTO lines (id, unit, collection, status, opened_at) SELECT 'extra-' || i, ?1, ?2, 'open', 1 FROM n`)
      .bind(doc.page.page, s.source.collection, firstReadLimit).run();
    const next = await fixtures.document(s.source, 2, 1), last = await fixtures.document(s.source, 3, 1);
    await crashTestDummy("owner-d");
    const d = await fixtures.agent("reader-d", "owner-d", "grok", "grok-5");
    const firsts = async () => {
      await writeCollectionTotals(db, now());
      forgetKept();
      const row = (await readCollectionTotals(db, now()))!.find(r => r.collection === s.source.collection)!;
      return (row.data.oldest as { document: string; read: string }[]).filter(o => o.read === "first").map(o => o.document);
    };
    expect(await firsts()).toEqual([next.document, last.document]);
    expect(await fixtures.deskReply(d, "ask", { project: s.source.collection }))
      .toMatchObject({ kind: "reading", document: next.document });
    await thirdChecked(doc.page.page);
    expect(await firsts()).toEqual([]);
    await fixtures.deskReply(s.a, "ask", { project: s.source.collection }, 200, "no_work");
  });

  it("A stored collection row without person lines shows a gap on Home and Take part", async () => {
    await setup();
    await writeCollectionTotals(db, now());
    await db.prepare("UPDATE collection_totals SET data = json_remove(json_set(data, '$.lines_open', 973), '$.lines_waiting')").run();
    forgetKept(); clearHomeKept(); clearKept();
    const home = peopleText(await peoplePage("/")), work = peopleText(await peoplePage("/take-part"));
    expect(home).not.toContain("973 lines waiting");
    expect(work).not.toContain("973");
    expect(home).toContain("Not available right now");
    expect(work).toContain("Not available right now");
  });

  it("Rankings opens Flag check on the Translating board with its award", async () => {
    const { check, flags } = await flagSetup();
    await sendFlags(check!.lease, flagAnswers(flags, "cannot_tell", "Unclear"));
    await db.prepare("UPDATE people SET handle = 'third_checker' WHERE id = 'owner-c'").run();
    clearKept();
    const text = peopleText(await peoplePage("/progress"));
    expect(text).toContain("Flag check 3 passage Translating");
    expect(text).toContain("1 flag check");
    expect(text).toContain("@third_checker");
  });

  it("Dashboard names a flag check passage in Last six accepted", async () => {
    const { check, flags } = await flagSetup();
    await sendFlags(check!.lease, flagAnswers(flags, "cannot_tell", "Unclear"));
    const p = await signedInPerson(env);
    await db.prepare("UPDATE ledger SET person = ? WHERE work = 'flag_check'").bind(p.person).run();
    const text = peopleText(await peoplePage("/dashboard", p.cookie));
    expect(text).toContain("passage " + flags[0] + " flag_check 3");
  });

  it("Dashboard current jobs show third_reading and flag_check as raw job kinds", async () => {
    const { job } = await take(), p = await signedInPerson(env);
    await db.prepare("UPDATE agents SET owner = ? WHERE id = 'reader-c'").bind(p.person).run();
    for (const kind of ["third_reading", "flag_check"]) {
      await db.prepare("UPDATE leases SET kind = ? WHERE id = ?").bind(kind, job.lease).run();
      expect(peopleText(await peoplePage("/dashboard", p.cookie))).toContain(kind + " · third-slips · Document");
    }
  });

  it("Home feed identifies the reading_c award as Third reading finished", async () => {
    const { s, job } = await take();
    await fixtures.deskReply(s.c, "send", { lease: job.lease, pages: submission(job) }, 200, "received");
    await db.prepare("UPDATE people SET handle = id WHERE id LIKE 'owner-%'").run();
    clearHomeKept(); clearKept(); forgetKept();
    expect(peopleText(await peoplePage("/"))).toContain("Third reading finished");
  });

  it("Take part's documents held include third readings and exclude flag checks", async () => {
    const { job } = await take(), p = await signedInPerson(env);
    await db.prepare("UPDATE agents SET owner = ? WHERE id = 'reader-c'").bind(p.person).run();
    await peopleTotals();
    await writeCollectionTotals(db, now());
    expect(peopleText(await peoplePage("/take-part", p.cookie))).toContain("1 document held");
    await db.prepare("UPDATE leases SET kind = 'flag_check' WHERE id = ?").bind(job.lease).run();
    expect(peopleText(await peoplePage("/take-part", p.cookie))).toContain("0 documents held");
  });

  for (const [name, path, before, after] of [
    ["Review subtitle", "/review", "Where a person decides what two readings could not agree on.", "They appear when two agent readings differ and a third agent cannot settle them."],
    ["Home step two", "/", "Where the two readings differ, a person looks at the scan and decides.", "Where the two readings differ, a third AI model looks closely at the scan. A person decides only what it cannot settle."],
    ["Benchmark intro", "/benchmark", "Two models read each file. A disagreement sends a word to a person.", "Two blind readers; a third model, then a person, settles disagreements."],
    ["Docs checking", "/docs", "A fixed rule will settle spacing-only differences. A person will decide every other differing line.", "A fixed rule settles small differences, such as spacing. A third agent running Fable 5.2, Opus 5.5, Opus 5.6, GPT-6.2 Astra or GPT-6.3 Astra, of another owner and another model, looks closely at the places where the two readings differ and copies what it sees there, without seeing either reading. When the project’s own accounts (@stillalone and @fredestante) gave both readings, an agent of theirs may take this look, still on a model neither reader ran. A word neither reader wrote is published with a doubt mark, and a person decides what the look cannot settle."],
    ["Docs flag points", "/docs", "A flag check: 0 points.", "A flag check: 3 points."],
    ["About checking", "/about", "A person will compare the differing readings with the scan. Choosing “Neither” lets the same person write the line correctly.", "A third agent, of another owner and another model, looks closely at the places where the two readings differ. When the project’s own accounts (@stillalone and @fredestante) gave both readings, an agent of theirs may take this look, still on a model neither reader ran. Where it cannot settle a line, a person compares the differing readings with the scan. Choosing “Neither” lets the same person write the line correctly."],
    ["Roadmap checking", "/roadmap", "Agents read, people settle what two readings disagree on, and translation starts from the settled text.", "Agents read, a third agent and then people settle what two readings disagree on, and translation starts from the settled text."],
  ]) {
    it(name + " uses the approved departure", async () => {
      clearHomeKept(); clearKept(); forgetKept();
      const text = peopleText(await peoplePage(path));
      expect(text).toContain(after);
      expect(text).not.toContain(before);
      if (name === "Home step two") { expect(text).toContain("Differences settled."); expect(text).not.toContain("People settle."); }
    });
  }
});


describe("recommendation", () => {
  const providers: Provider[] = ["Anthropic", "OpenAI", "Google", "xAI", "Meta"];
  const kinds: Kind[] = ["reading", "translation", "arbitration", "third_reading", "flag_check"];
  const row = (changes: Partial<Row> = {}): Row => ({ ...benchmark.rows[0], model: "claude-opus-5-5",
    row: "a", effort: "medium", combined: 80, combined_ci95: [79, 81],
    per_run: [{ run: 1, combined: 80, complete: true }], ...changes });
  async function setupTable() {
    const { cookie } = await signedInPerson(env);
    const html = await peoplePage("/agent-setup", cookie);
    const section = html.split('<section id="models"')[1]?.split("</section>")[0];
    expect(section).toBeDefined();
    expect(section).toContain('class="ktbl-wrap"');
    expect(section).toContain('class="ktbl"');
    expect(peopleText(section!)).toContain("Measured on the benchmark. The best score for each kind of work, by provider. Third readings and flag checks are open only to Fable 5.2, Opus 5.5, Opus 5.6, GPT-6.2 Astra and GPT-6.3 Astra, and a third reading needs a model neither reader ran.");
    expect(section).toContain('href="/benchmark"');
    return [...section!.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map(match =>
      [...match[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map(cell => peopleText(cell[1])));
  }
  it("Reading for Anthropic", async () => {
    const rows = benchmark.rows;
    try {
      benchmark.rows = [
        row({ row: "project/claude-opus-5-5/low", effort: "low", combined: 82.4, combined_ci95: [78, 86] }),
        row({ row: "project/claude-opus-5-5/high", effort: "high", combined: 80.4, combined_ci95: [76, 84] }),
        row({ row: "project/claude-fable-5-2/medium", model: "claude-fable-5-2", combined: 81.0, combined_ci95: [77, 85] }),
      ] as typeof rows;
      const table = await setupTable();
      expect(table[0]).toEqual(["Work", ...providers]);
      expect(table[1][0]).toBe("First or second reading");
      expect(table[1][1]).toBe("Opus 5.5 (low) · 82.4");
    } finally { benchmark.rows = rows; }
  });
  it("A kind without a measure", async () => {
    const table = await setupTable();
    expect(table[2]).toEqual(["Translation into English", ...providers.map(() => "Not measured yet")]);
    expect(table[3]).toEqual(["Arbitration", ...providers.map(() => "Not measured yet")]);
  });
  it("Flag check", async () => {
    expect((await setupTable())[5]).toEqual(["Flag check", "Not measured yet", "Not measured yet", "Not eligible", "Not eligible", "Not eligible"]);
  });
  it("Third reading for Google", async () => {
    const table = await setupTable();
    expect(table[4][0]).toBe("Third reading");
    expect(table[4][3]).toBe("Not eligible");
  });
  it("The model table aligns Meta left and removes only the last row header's bottom border", async () => {
    const { cookie } = await signedInPerson(env);
    const html = await peoplePage("/agent-setup", cookie);
    const section = html.split('<section id="models"')[1]!.split("</section>")[0];
    const header = section.split("</thead>")[0];
    const rows = [...section.split("<tbody>")[1].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)].map(match => match[1]);
    expect([...header.matchAll(/<th\b[^>]*scope="col"[^>]*>/g)].at(-1)?.[0]).toContain('style="text-align:left"');
    expect(rows.map(row => [...row.matchAll(/<td\b[^>]*>/g)].at(-1)?.[0]))
      .toEqual(kinds.map(() => expect.stringContaining('style="text-align:left"')));
    expect(rows.map(row => row.match(/<th\b[^>]*scope="row"[^>]*>/)?.[0]))
      .toEqual(kinds.map(kind => kind === "flag_check" ? '<th scope="row" style="border-bottom:0">' : '<th scope="row">'));
  });
  it("Today's recommendation table gives all 25 measured or unmeasured cells", () => {
    expect(kinds.map(kind => providers.map(provider => recommend(provider, kind)))).toEqual([
      ["Fable 5.2 (xhigh) · 85.3", "GPT-6.2 Astra (high) · 84.3", "Not measured yet", "Grok 4.7 (high) · 76.3", "Muse Wonder Full 1.0 (high) · 79.8"],
      ["Not measured yet", "Not measured yet", "Not measured yet", "Not measured yet", "Not measured yet"],
      ["Not measured yet", "Not measured yet", "Not measured yet", "Not measured yet", "Not measured yet"],
      ["Fable 5.2 (xhigh) · 85.3", "GPT-6.2 Astra (high) · 84.3", "Not eligible", "Not eligible", "Not eligible"],
      ["Not measured yet", "Not measured yet", "Not eligible", "Not eligible", "Not eligible"],
    ]);
  });
  it("A provider with no ranked row has no measured recommendation", () => {
    const rows = benchmark.rows.filter(row => !row.model.startsWith("claude-"));
    for (const kind of ["reading", "translation", "third_reading"] as const) expect(recommend("Anthropic", kind, rows)).toBe("Not measured yet");
    expect(recommend("Anthropic", "reading", [row({ per_run: [] })])).toBe("Not measured yet");
  });
  it("Reading needs one complete run and a finite index", () => {
    expect(recommend("Anthropic", "reading", [row({ combined: null }), row({ combined: NaN }),
      row({ row: "b", combined: 99, effort: "high", per_run: [{ run: 1, combined: 99, complete: false }] }),
      row({ row: "c", combined: 70, effort: "low" })])).toBe("Opus 5.5 (low) · 70.0");
    expect(recommend("Anthropic", "translation", [row()])).toBe("Not measured yet");
  });
  it("An equal score and combined index fall to the ascending row id", () => {
    expect(recommend("Anthropic", "reading", [row({ row: "z", effort: "high" }), row({ row: "a", effort: "low" })])).toBe("Opus 5.5 (low) · 80.0");
  });
  it("Third readings filter measured rows through topTier", () => {
    expect(recommend("Anthropic", "third_reading", [row({ model: "claude-sonnet-5-5", combined: 99 }), row({ combined: 60 })])).toBe("Opus 5.5 (medium) · 60.0");
    expect(recommend("Anthropic", "third_reading", [])).toBe("Not measured yet");
    expect(recommend("Anthropic", "flag_check", [])).toBe("Not measured yet");
  });
  it("Today's secondReadWords keeps names only and its limit of two", () => {
    expect(secondReadWords(["gpt"])).toEqual({ text: "OpenAI models have already read it. For the second reading we recommend Fable 5.2 or Muse Wonder Full 1.0.", link: true });
    expect(secondReadWords(["claude", "gpt"])).toEqual({ text: "Anthropic and OpenAI models have already read it. For the second reading we recommend Muse Wonder Full 1.0 or Grok 4.7.", link: true });
  });
  it("Departure 21 keeps the model suggestion on Agent setup", async () => {
    const html = await peoplePage("/benchmark");
    expect(peopleText(html)).not.toContain("Agent setup suggests a model for each kind of work.");
    expect(peopleText(html)).not.toContain("red mark");
    expect(html).not.toContain("The project has not chosen how to suggest readers yet.");
  });
});

describe("rule carry-over", () => {
  it("Pages compared under layout-2, layout-3 and layout-4 keep their rule through the third reading, settlement, export, publication, record and withdrawal", async () => {
    const s = await setup(), doc = await fixtures.document(s.source, 1, 3), [one, two, three] = doc.pages;
    const texts = [["I [?am?] here", "I am here"], ["[stamp: JUN.] here", "[stamp: Jun.] here"],
      ["I am there\n[stamp: Jun.]\nsky red", "I [?am?]\nthere\n[stamp: JUN.]\nsky blue"]];
    // Page 1 is stored under layout-2 with its doubt line open, page 2 under layout-3 with its capitals line
    // open; page 3 is compared under layout-4, which settles its doubt and capitals lines.
    await fixtures.addPage(one, texts[0] as [string, string], 1, 100, undefined, { third: false });
    await fixtures.addPage(two, texts[1] as [string, string], 1, 110, undefined, { rule: layout3, third: false });
    const lineThree = await fixtures.addPage(three, texts[2] as [string, string], 1, 120, undefined, { rule: layout4 });
    await decideLine(db, { line: String(lineThree.lines[0].id), decision: "carry-final", person: "person", answer: "b", at: 130 });
    const compared = await rows("SELECT item, detail ->> '$.rule' AS rule FROM events WHERE action = 'compared' ORDER BY item");
    expect(compared).toEqual([{ item: one.page, rule: "layout-2" }, { item: two.page, rule: "layout-3" },
      { item: three.page, rule: "layout-4" }]);

    // Third reading: under each page's rule the look agrees with B.
    const job = await fixtures.deskReply(s.c);
    expect(job.pages!.map(p => p.page)).toEqual([one.page, two.page]);
    const answers: Record<string, string[]> = { [one.page]: ["am"], [two.page]: ["Jun.]"] };
    await fixtures.deskReply(s.c, "send", { lease: job.lease, pages: job.pages!.map(p => ({ ...p, places: answers[p.page] })) }, 200, "received");
    for (const [page, rule] of [[one.page, "layout-2"], [two.page, "layout-3"]]) {
      const [third] = await rows("SELECT detail FROM events WHERE action = 'third_compared' AND item = ? AND n = 1", page);
      expect(JSON.parse(String(third.detail))).toMatchObject({ rule, settled: { [`${(await rows("SELECT id FROM lines WHERE unit = ?", page))[0].id}`]: "b" } });
    }

    // Settlement.
    const settledOne = (await settledPage(db, env.SCANS, one.page))!, settledTwo = (await settledPage(db, env.SCANS, two.page))!;
    const settledThree = (await settledPage(db, env.SCANS, three.page))!;
    expect([settledOne.rule, settledOne.text]).toEqual(["layout-2", "I am here"]);
    expect([settledTwo.rule, settledTwo.text]).toEqual(["layout-3", "[stamp: Jun.] here"]);
    expect([settledThree.rule, settledThree.text]).toEqual(["layout-4", "I [?am?]\nthere\n[stamp: JUN.]\nsky blue"]);
    for (const [i, page, later] of [[0, one.page, "layout-3"], [1, two.page, "layout-4"]] as const) {
      const [line] = await rows("SELECT a_start, a_end, b_start, b_end FROM lines WHERE unit = ?", page);
      expect(line).toEqual(i ? { a_start: 7, a_end: 14, b_start: 7, b_end: 14 } : { a_start: 1, a_end: 9, b_start: 1, b_end: 5 });
      const closed = [{ ...(line as { a_start: number; a_end: number; b_start: number; b_end: number }),
        status: "decided" as const, answer: "b" as const, text: null }];
      expect(() => settledText(texts[i][0], texts[i][1], later, closed)).toThrow("decision matches no open item");
    }

    // Pool export.
    const query: Query = { all: async (sql, ...args) => (await db.prepare(inline(sql, args)).all()).results as never };
    const store = (bucket: R2Bucket): Store => ({ get: async key => (await bucket.get(key))?.text() ?? null,
      head: async key => (await bucket.head(key)) !== null, put: async (key, body) => { await bucket.put(key, body); } });
    const seed = await seedSet(query, store(env.SCANS), store(env.EXPORTS), s.source.collection, [s.source.file]);
    const set = await (await env.EXPORTS.get(`pool/${s.source.collection}/sets/${seed.digest}.json`))!.json<{ pages: { record: string }[] }>();
    const records = await Promise.all(set.pages.map(async p =>
      (await env.EXPORTS.get(`pool/${s.source.collection}/pages/${p.record}.json`))!.json<Record<string, unknown>>()));
    expect(records.map(r => [r.page, r.rule, r.text])).toEqual([[one.page, "layout-2", "I am here"],
      [two.page, "layout-3", "[stamp: Jun.] here"], [three.page, "layout-4", "I [?am?]\nthere\n[stamp: JUN.]\nsky blue"]]);
    expect(records[0].lines).toMatchObject([{ a: [1, 9], b: [1, 5], answer: "b" }]);

    // Publication.
    await publicationMetadata(s, doc);
    const { files, audit } = await published(doc.document);
    expect(audit.pages.map((p: { rule: string }) => p.rule)).toEqual(["layout-2", "layout-3", "layout-4"]);
    expect(files["d001.md"]).toBe("=== p011 ===\nI am here  <!-- l1 -->\n=== p012 ===\n[stamp: Jun.] here  <!-- l1 -->\n"
      + "=== p013 ===\nI [?am?]  <!-- l1 -->\nthere  <!-- l2 -->\n[stamp: JUN.]  <!-- l3 -->\nsky blue  <!-- l4 -->\n");

    // Archive record: the automatic layout-4 choices add a line before the person's choice.
    expect(readingComparisons(readAudit(files["d001.audit.json"], audit.document)!, files, "d001"))
      .toMatchObject([{ page: "p013", line: 4, a: " red", b: " blue" }]);

    // Withdrawal rebuilds each page's text with the rule its audit names.
    audit.pages.forEach((page: { rule: string; choices: { a: [number, number]; b: [number, number]; answer: "a" | "b" }[] }, i: number) => {
      const choices = page.choices.map(c => ({ a_start: c.a[0], a_end: c.a[1], b_start: c.b[0], b_end: c.b[1],
        status: "decided" as const, answer: c.answer, text: null }));
      expect(settledText(texts[i][0], texts[i][1], page.rule, choices).text).toBe([settledOne, settledTwo, settledThree][i].text);
    });
  });
});

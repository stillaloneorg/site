import { describe, expect, it } from "vitest";
import { clause, compare } from "../src/desk/compare";

// Proof for fix-nested-marks: each case gives the number of open items the comparison should leave.
const cases: [name: string, a: string, b: string, open: number][] = [
  ["case after an inner mark inside a stamp", "[stamp: [illegible] FILE COPY]", "[stamp: [illegible] file COPY]", 1],
  ["punctuation after an inner mark inside a stamp", "[stamp: [illegible] FILE, COPY]", "[stamp: [illegible] FILE COPY]", 1],
  ["case in a stamp without nesting", "[stamp: FILE COPY]", "[stamp: file COPY]", 1],
  ["punctuation in a stamp without nesting", "[stamp: FILE, COPY]", "[stamp: FILE COPY]", 1],
  ["case before an inner mark inside a stamp", "[stamp: FILE [illegible] COPY]", "[stamp: file [illegible] COPY]", 1],
  ["case after a stray closing bracket in ordinary text", "see note] Received here", "see note] received here", 0],
  ["case in a mark after a stray closing bracket", "note] [stamp: FILE COPY]", "note] [stamp: file COPY]", 1],
  ["case after a stray opening bracket on the same line", "see [note Received here", "see [note received here", 1],
  ["case on the line after a stray opening bracket", "see [note\nReceived here", "see [note\nreceived here", 0],
  ["case between two marks side by side", "[folio: 12] Received [stamp: FILE]", "[folio: 12] received [stamp: FILE]", 0],
  ["case in the second of two marks side by side", "[stamp: X] [stamp: FILE COPY]", "[stamp: X] [stamp: file COPY]", 1],
  ["case after two closings of a mark in a mark in a mark", "[stamp: [note: [illegible] smudged] FILE COPY]", "[stamp: [note: [illegible] smudged] file COPY]", 1],
  ["case between the inner closings of a mark in a mark in a mark", "[stamp: [note: [illegible] Smudged] FILE]", "[stamp: [note: [illegible] smudged] FILE]", 1],
  ["case on the line after a CR inside a mark", "[stamp: [x] B\rReceived here", "[stamp: [x] B\rreceived here", 0],
];

describe("Nested marks (proof)", () => {
  for (const [name, a, b, open] of cases) {
    it(name, () => {
      expect(compare(a, b).open.length, JSON.stringify([a, b])).toBe(open);
    });
  }

  it("clause calls the words after an inner mark a mark line", () => {
    expect(clause("[stamp: [illegible] FILE COPY]", 19, 25)).toBe("mark");
    expect(clause("see note] Received here", 9, 19)).toBeNull();
  });
});

import { expect, it } from "vitest";
import { compare } from "../src/desk/compare";

const body = "MINISTRY OF NOTHING\nA light was seen at night.\nSigned.\n";
const kept = "[folio: 12]\nMINISTRY OF NOTHING\nA light was seen at night.\nSigned.\n[stamp: RECEIVED 12 MAR 1979]";

it("Kept marks at the fixed place leave no line of their own", () => {
  const A = kept, B = kept.replace("night", "nigth");
  expect(compare(A, B)).toEqual({
    open: [{ a_start: 51, a_end: 58, b_start: 51, b_end: 58 }], fromB: [],
  });
  for (const text of [A, B]) {
    const firstEnd = text.indexOf("\n");
    const thirdStart = text.indexOf("\n", firstEnd + 1) + 1;
    const thirdEnd = text.indexOf("\n", thirdStart);
    expect(51).toBeGreaterThanOrEqual(thirdStart);
    expect(58).toBeLessThanOrEqual(thirdEnd);
    expect(51).toBeGreaterThan(firstEnd);
    expect(58).toBeLessThan(text.lastIndexOf("\n") + 1);
  }
});

it("A stamp with words of position or appearance opens a line", () => {
  const A = kept;
  const B = kept.replace("[stamp: RECEIVED 12 MAR 1979]", "[stamp: RECEIVED 12 MAR 1979, left margin, round]");
  const result = compare(A, B);
  expect(result.open).toHaveLength(1);
  expect(result.fromB).toEqual([]);
  const span = result.open[0];
  expect(span.a_start).toBeGreaterThanOrEqual(A.lastIndexOf("\n") + 1);
  expect(span.a_end).toBeLessThanOrEqual(A.length);
  expect(span.b_start).toBeGreaterThanOrEqual(B.lastIndexOf("\n") + 1);
  expect(span.b_end).toBeLessThanOrEqual(B.length);
  expect(span.a_end).toBeGreaterThan(span.a_start);
  expect(span.b_end).toBeGreaterThan(span.b_start);
});

it("A mark written by one reader only still goes to a person", () => {
  const A = "[folio: 4]\n" + body, B = body;
  expect(compare(A, B)).toEqual({
    open: [{ a_start: 0, a_end: 11, b_start: 0, b_end: 0 }], fromB: [],
  });
  expect(A.slice(0, 11)).toBe("[folio: 4]\n");
});

it("A sheet number copied differently opens a line", () => {
  const A = "[folio: 4/20]\n" + body, B = "[folio: 4/26]\n" + body;
  expect(compare(A, B)).toEqual({
    open: [{ a_start: 7, a_end: 13, b_start: 7, b_end: 13 }], fromB: [],
  });
  expect(13).toBeLessThanOrEqual(A.indexOf("\n"));
  expect(13).toBeLessThanOrEqual(B.indexOf("\n"));
});

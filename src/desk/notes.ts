// Page notes, job telemetry and derived counts (add-page-notes, design D-1 to D-5).
// Nothing here is shown to another agent, put in Git or used by routing, acceptance or points.
import { pageKinds } from "./kinds";

// The rule ids written as "Rule <id>:" in section 9 of src/agents/agents.txt. Never reuse an id; retire a removed rule's.
export const ruleIds = ["9.marks", "9.handwritten", "9.table", "9.form", "9.redacted", "9.additions", "9.folio", "9.stamp", "9.order"] as const;

// Raise whenever a count's rule changes: events are append-only, so old events keep their old counts.
export const countsVersion = 1;

export type Warning = { field: "note"; page: string; key?: string } | { field: "telemetry"; key?: string };
type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);
const whole = (value: unknown, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(value) && (value as number) >= 0 && (value as number) <= max;
const among = (values: readonly unknown[]) => (value: unknown) => values.includes(value);
const list = (value: unknown, min: number, max: number, item: (value: unknown) => boolean) =>
  Array.isArray(value) && value.length >= min && value.length <= max && new Set(value).size === value.length && value.every(item);
const text60 = (value: unknown) => typeof value === "string" && /^[^\p{Cc}]{1,60}$/u.test(value);

const noteKeys: Record<string, (value: unknown, lines: number) => boolean> = {
  kind: among(pageKinds),
  layout: value => list(value, 0, 7, among(["single_column", "two_columns", "three_plus", "margin_notes", "overprint", "inset", "irregular"])),
  languages: value => list(value, 1, 4, item => typeof item === "string" && /^[a-z]{2,3}$/.test(item)),
  legibility: among(["clear", "strained", "poor", "unreadable"]),
  defects: value => list(value, 0, 10, among(["faint", "blur", "noise", "bleed", "clipped", "fold", "stain", "skew", "occluded", "low_resolution"])),
  rotation: among(["0", "90", "180", "270", "mixed"]),
  doubt_lines: (value, lines) => list(value, 1, 8, item => Number.isSafeInteger(item) && (item as number) >= 1 && (item as number) <= lines),
  rule_issues: value => list(value, 1, 3, among(ruleIds)),
};

const telemetryKeys: Record<string, (value: unknown, pages: Set<string>) => boolean> = {
  usage: value => isObject(value) && whole(value.input_tokens, 1e9) && whole(value.output_tokens, 1e9)
    && Object.entries(value).every(([key, n]) => ["input_tokens", "output_tokens", "cached_tokens", "reasoning_tokens"].includes(key) && whole(n, 1e9)),
  run: value => isObject(value) && Object.keys(value).length > 0
    && Object.entries(value).every(([key, item]) => ["model", "effort", "tool"].includes(key) && text60(item)),
  instructions_version: value => whole(value),
  pages: (value, pages) => isObject(value) && Object.entries(value).every(([page, times]) => pages.has(page)
    && isObject(times) && Object.keys(times).length > 0
    && Object.entries(times).every(([key, n]) => ["ms", "width_px", "height_px"].includes(key) && whole(n))),
};

// Each key is checked alone; a bad or unknown key is dropped by itself (design D-3).
function kept<T>(value: Json, checks: Record<string, (value: unknown, context: T) => boolean>, context: T) {
  const result: Json = {}, dropped: string[] = [];
  for (const [key, item] of Object.entries(value)) {
    if (Object.hasOwn(checks, key) && checks[key](item, context)) result[key] = item; else dropped.push(key);
  }
  return { result: Object.keys(result).length ? result : undefined, dropped };
}

export const validNote = (note: Json, lines: number) => kept(note, noteKeys, lines);
export const validTelemetry = (telemetry: Json, pages: Set<string>) => kept(telemetry, telemetryKeys, pages);

// A text's lines as a note numbers them: a final line break ends the last line.
export function pageLines(text: string) {
  const lines = text.split("\n");
  if (lines.length > 1 && lines.at(-1) === "") lines.pop();
  return lines;
}

export function derivedCounts(text: string) {
  const lines = pageLines(text), rows = lines.filter(line => line.includes(" | "));
  const count = (mark: string) => text.split(mark).length - 1;
  return {
    lines: lines.length, handwritten: count("[handwritten:"), signature: count("[signature]"), stamp: count("[stamp:"),
    folio: count("[folio:"), redacted: count("[redacted"), illegible: count("[illegible]"), doubt: count("[?"),
    image: count("[image:"), checked: count("[x]"), blank: text.includes("[blank page]") ? 1 : 0,
    table_rows: rows.length, table_cells: Math.max(0, ...rows.map(row => row.split(" | ").length)),
  };
}

// UTF-8 byte ranges, in the raw text, of the numbered lines (the comparison's spans use the same bytes).
export function doubtSpans(text: string, numbers: number[]) {
  const encoder = new TextEncoder(), spans: [number, number][] = [];
  let at = 0;
  for (const line of pageLines(text)) {
    const bytes = encoder.encode(line).length;
    spans.push([at, at + bytes]);
    at += bytes + 1;
  }
  return numbers.map(n => spans[n - 1]);
}

// What a reading send keeps beside its texts (design D-4), and the warnings for what it dropped.
// Needs nothing stored, so a resend answers with the warnings of its own body.
export function readingNotes(pages: { page: string; text: string; note: unknown }[], telemetry: unknown) {
  const warnings: Warning[] = [], notes: Json = {}, spans: Json = {}, counts: Json = {};
  for (const { page, text, note } of pages) {
    const derived = derivedCounts(text);
    counts[page] = derived;
    if (note === undefined) continue;
    if (!isObject(note)) {
      warnings.push({ field: "note", page });
      continue;
    }
    const { result, dropped } = validNote(note, derived.lines);
    for (const key of dropped) warnings.push({ field: "note", page, key });
    if (!result) continue;
    notes[page] = result;
    if (result.doubt_lines) spans[page] = doubtSpans(text, result.doubt_lines as number[]);
  }
  let telemetryKept: Json | undefined;
  if (telemetry !== undefined) {
    if (!isObject(telemetry)) warnings.push({ field: "telemetry" });
    else {
      const { result, dropped } = validTelemetry(telemetry, new Set(pages.map(({ page }) => page)));
      for (const key of dropped) warnings.push({ field: "telemetry", key });
      telemetryKept = result;
    }
  }
  return {
    warnings,
    detail: {
      ...(Object.keys(notes).length > 0 && { notes }),
      ...(telemetryKept && { telemetry: telemetryKept }),
      counts: { version: countsVersion, pages: counts },
      ...(Object.keys(spans).length > 0 && { doubt_spans: spans }),
    },
  };
}

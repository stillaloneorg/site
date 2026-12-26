// Page notes, job telemetry, derived counts and the private notes report (add-page-notes, design D-1 to D-7).
// Nothing here is shown to another agent, put in Git or used by routing, acceptance or points.
import { pageKinds } from "./kinds";
import type { Query } from "./pool";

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

// ISO 639-1's assigned codes, with und (undetermined) and zxx (no linguistic content).
const languageCodes = `aa ab ae af ak am an ar as av ay az ba be bg bi bm bn bo br bs ca ce ch co cr cs cu cv cy da de dv dz ee el en eo es et
  eu fa ff fi fj fo fr fy ga gd gl gn gu gv ha he hi ho hr ht hu hy hz ia id ie ig ii ik io is it iu ja jv ka kg ki kj kk kl km kn ko kr ks
  ku kv kw ky la lb lg li ln lo lt lu lv mg mh mi mk ml mn mr ms mt my na nb nd ne ng nl nn no nr nv ny oc oj om or os pa pi pl ps pt qu rm
  rn ro ru rw sa sc sd se sg si sk sl sm sn so sq sr ss st su sv sw ta te tg th ti tk tl tn to tr ts tt tw ty ug uk ur uz ve vi vo wa wo xh
  yi yo za zh zu und zxx`.split(/\s+/);

const noteKeys: Record<string, (value: unknown, lines: number) => boolean> = {
  kind: among(pageKinds),
  layout: value => list(value, 0, 7, among(["single_column", "two_columns", "three_plus", "margin_notes", "overprint", "inset", "irregular"])),
  languages: value => list(value, 1, 4, among(languageCodes)),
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

// A text's lines as a note numbers them, split at CRLF, CR or LF as the comparison and Review do: a final break ends the last line.
export function pageLines(text: string) {
  const lines = text.split(/\r\n|\r|\n/);
  if (lines.length > 1 && lines.at(-1) === "") lines.pop();
  return lines;
}

// Only complete marks as section 9 of agents.txt writes them, each within one line: brackets balanced (a mark may hold
// whole nested marks) and content, the captured group, neither blank nor only `?`.
const inner = String.raw`(?:[^\r\n\[\]]|\[[^\r\n\[\]]*\])`;
const content = (label: string) => new RegExp(String.raw`\[${label}: (${inner}+)\]`, "g");
const marks = {
  handwritten: content("handwritten"), signature: /\[signature\]/g, stamp: content("stamp"),
  folio: content("folio"), redacted: new RegExp(String.raw`\[redacted(?:: (${inner}+))?\]`, "g"), illegible: /\[illegible\]/g,
  doubt: new RegExp(String.raw`\[\?(${inner}*?)\?\]`, "g"), image: content("image"), checked: /\[x\]/g,
};

export function derivedCounts(text: string) {
  const lines = pageLines(text), rows = lines.filter(line => line.includes(" | "));
  const count = (mark: RegExp) => [...text.matchAll(mark)].filter(([, filled]) => filled === undefined || /[^\s?]/.test(filled)).length;
  return {
    lines: lines.length, handwritten: count(marks.handwritten), signature: count(marks.signature), stamp: count(marks.stamp),
    folio: count(marks.folio), redacted: count(marks.redacted), illegible: count(marks.illegible), doubt: count(marks.doubt),
    image: count(marks.image), checked: count(marks.checked), blank: text.includes("[blank page]") ? 1 : 0,
    table_rows: rows.length, table_cells: rows.reduce((most, row) => Math.max(most, row.split(" | ").length), 0),
  };
}

// UTF-8 byte ranges, in the raw text, of the numbered lines (the comparison's spans use the same bytes).
// Each break keeps its own width: CRLF is two bytes, CR or LF one.
export function doubtSpans(text: string, numbers: number[]) {
  const encoder = new TextEncoder(), spans: [number, number][] = [], parts = text.split(/(\r\n|\r|\n)/);
  let at = 0;
  for (let i = 0; i < parts.length; i += 2) {
    const bytes = encoder.encode(parts[i]).length;
    spans.push([at, at + bytes]);
    at += bytes + (parts[i + 1]?.length ?? 0);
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

// --- The report (design D-7). Reads D1 through `query`, R2 only for pages with a typed answer, and stores nothing.

const floor = 20;
const z = 1.96;

function wilson(k: number, n: number) {
  if (n < floor) return { low95: null, high95: null };
  const p = k / n, d = 1 + z * z / n, centre = (p + z * z / (2 * n)) / d;
  const half = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d;
  return { low95: Math.max(0, centre - half), high95: Math.min(1, centre + half) };
}

function mean(values: number[]) {
  const n = values.length;
  if (!n) return { mean: null, n, low95: null, high95: null };
  const m = values.reduce((sum, value) => sum + value, 0) / n;
  if (n < floor) return { mean: m, n, low95: null, high95: null };
  const se = Math.sqrt(values.reduce((sum, value) => sum + (value - m) ** 2, 0) / (n - 1) / n);
  return { mean: m, n, low95: m - z * se, high95: m + z * se };
}

const lease = (work: string) => `substr(${work}.idem_key, 9, length(${work}.idem_key) - 9 - length(u.id))`;
const side = (s: "a" | "b") => `w${s}.model AS ${s}_model, w${s}.detail ->> '$.effort' AS ${s}_effort,
  s${s}.detail -> '$.notes' -> u.id AS ${s}_note, s${s}.detail -> '$.doubt_spans' -> u.id AS ${s}_spans,
  s${s}.detail ->> '$.instructions' AS ${s}_instructions, s${s}.detail ->> '$.telemetry.instructions_version' AS ${s}_declared,
  s${s}.detail ->> '$.texts' AS ${s}_object, s${s}.detail -> '$.pages' ->> u.id AS ${s}_digest`;

// Each page's actual pair: reading_a, reading_b and the comparison reading_b opened, found by its key as settledPage does.
const pairColumns = `u.id AS page, u.settled_at, c.id AS comparison, c.at AS compared_at, ta.detail ->> '$.routing' AS routing,
  ${side("a")}, ${side("b")}`;
const actualComparison = `c.kind = 'items' AND c.action = 'compared'
  AND c.idem_key = 'comparison:' || u.id || ':' || substr(wb.idem_key, length('attempt:') + 1)`;
const pairJoins = `JOIN events wa ON wa.id = u.reading_a
LEFT JOIN events sa ON sa.kind = 'lease' AND sa.action = 'submitted' AND sa.idem_key = ${lease("wa")} || ':ended'
LEFT JOIN events sb ON sb.kind = 'lease' AND sb.action = 'submitted' AND sb.idem_key = ${lease("wb")} || ':ended'
LEFT JOIN events ta ON ta.kind = 'lease' AND ta.action = 'taken' AND ta.idem_key = ${lease("wa")} || ':taken'`;

// Bounded batches: ?3 is the last key of the previous batch, ?4 the batch size.
// Pages settled in the period, by page id.
const settledSql = `SELECT ${pairColumns}
FROM units u JOIN events wb ON wb.id = u.reading_b JOIN events c ON ${actualComparison}
${pairJoins}
WHERE u.id > ?3 AND u.settled_at >= ?1 AND u.settled_at < ?2 ORDER BY u.id LIMIT ?4`;

// Actual pairs compared in the period, by comparison event.
const comparedSql = `SELECT ${pairColumns}
FROM events c INDEXED BY events_kind_id JOIN units u ON u.id = c.item JOIN events wb ON wb.id = u.reading_b
${pairJoins}
WHERE c.id > ?3 AND c.at >= ?1 AND c.at < ?2 AND ${actualComparison} ORDER BY c.id LIMIT ?4`;

// Decided items of a batch's pages (?1, a JSON list): a returned line is followed by its replacement, which carries
// the same comparison and spans. A person's decision is found through its ledger row, as settledPage does.
const itemSql = `SELECT l.unit AS page, l.comparison, l.a_start, l.a_end, l.b_start, l.b_end,
  (SELECT value FROM json_each(t.detail, '$.settled') WHERE key = l.id) AS third_answer,
  d.detail ->> '$.answer' AS answer, coalesce((SELECT value FROM json_each(t.detail, '$.texts') WHERE key = l.id), d.detail ->> '$.text') AS text
FROM lines l INDEXED BY lines_unit_status
LEFT JOIN events t ON t.id = l.third AND t.kind = 'items' AND t.action = 'third_compared'
LEFT JOIN ledger g ON g.unit = l.id AND g.work = 'settling'
LEFT JOIN events d ON d.id = g.event AND d.kind = 'decision' AND d.action = 'line_settled' AND d.item = l.id
WHERE l.unit IN (SELECT value FROM json_each(?1)) AND l.status = 'decided' ORDER BY l.unit, l.a_start, l.id`;

// Reading sends of the period that carry this change's stamps (`counts`), first, second and third readings, by event id.
const jobSql = `SELECT s.id, s.ref AS lease, s.at, s.agent, s.model, s.detail,
  (SELECT w.detail ->> '$.effort' FROM events w WHERE w.kind = 'work'
    AND w.idem_key = 'attempt:' || s.ref || ':' || (SELECT key FROM json_each(s.detail, '$.pages') ORDER BY key LIMIT 1)) AS effort
FROM events s INDEXED BY events_kind_id WHERE s.kind = 'lease' AND s.id > ?3 AND s.action = 'submitted' AND s.at >= ?1 AND s.at < ?2
  AND json_type(s.detail, '$.counts') = 'object' ORDER BY s.id LIMIT ?4`;

// 200 page ids keep a decided-item statement far under D1's 100 KB, and a batch's details far under the CLI's buffer.
const batch = 200;

type Side = { model: string | null; effort: string | null; note: string | null; spans: string | null;
  instructions: number | null; declared: number | null; object: string | null; digest: string | null };
type PairRow = { page: string; settled_at: number | null; comparison: number; compared_at: number; routing: string | null }
  & { [K in keyof Side as `a_${K}` | `b_${K}`]: Side[K] };
type ItemRow = { page: string; comparison: number; a_start: number; a_end: number; b_start: number; b_end: number;
  third_answer: string | null; answer: string | null; text: string | null };
type JobRow = { id: number; lease: string; at: number; agent: string; model: string | null; detail: string; effort: string | null };

const name = (value: unknown) => value === null || value === undefined ? "unknown" : String(value);
// languages and doubt_lines are ordered (dominant first, most doubtful first); only these lists are sets.
const unordered = new Set(["layout", "defects", "rule_issues"]);
const same = (field: string, x: unknown, y: unknown) => {
  const norm = (value: unknown) => JSON.stringify(unordered.has(field) && Array.isArray(value) ? [...value].sort() : value);
  return norm(x) === norm(y);
};
const sha256 = async (text: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))),
  byte => byte.toString(16).padStart(2, "0")).join("");

function group<T extends Json>(rows: Map<string, T>, key: Json, start: () => T) {
  const id = JSON.stringify(key);
  let row = rows.get(id);
  if (!row) rows.set(id, row = { ...key, ...start() });
  return row;
}

export async function notesReport(query: Query, texts: (object: string) => Promise<string | null>, { start, end }: { start: number; end: number }) {
  async function batches<T>(sql: string, first: string | number, after: (row: T) => string | number, each: (rows: T[]) => Promise<void> | void) {
    for (let cursor = first; ;) {
      const rows = await query.all<T>(sql, start, end, cursor, batch);
      await each(rows);
      if (rows.length < batch) return;
      cursor = after(rows[rows.length - 1]);
    }
  }

  const agreement = new Map<string, Json & { both: number; agree: number }>();
  let unsettled = 0;
  await batches<PairRow>(comparedSql, 0, row => row.comparison, rows => {
    for (const pair of rows) {
      if (pair.settled_at === null) unsettled++;
      const noteA = pair.a_note ? JSON.parse(pair.a_note) as Json : {}, noteB = pair.b_note ? JSON.parse(pair.b_note) as Json : {};
      for (const field of Object.keys(noteKeys)) {
        if (!(field in noteA) || !(field in noteB)) continue;
        const row = group(agreement, { field }, () => ({ both: 0, agree: 0 }));
        row.both++;
        if (same(field, noteA[field], noteB[field])) row.agree++;
      }
    }
  });

  const readers = new Map<string, Json & { pages: number; pages_exact: number; items: number; items_against: number; doubt_lines: number; doubt_hits: number }>();
  await batches<PairRow>(settledSql, "", row => row.page, async rows => {
    const decided = new Map<string, ItemRow[]>();
    if (rows.length) {
      for (const item of await query.all<ItemRow>(itemSql, JSON.stringify(rows.map(row => row.page)))) {
        const key = item.page + "\n" + item.comparison;
        if (!decided.has(key)) decided.set(key, []);
        decided.get(key)!.push(item);
      }
    }
    // A typed answer is matched against the reader's raw text, which must be the one entry for the page and match its digest.
    const objects = new Map<string, Promise<unknown>>();
    async function span(object: string | null, digest: string | null, page: string, from: number, to: number) {
      if (object && digest) {
        if (!objects.has(object)) objects.set(object, texts(object).then(body => body === null ? null : JSON.parse(body)).catch(() => null));
        const entries = await objects.get(object);
        const matches = Array.isArray(entries) ? entries.filter(entry => entry?.page === page) : [];
        const text: unknown = matches[0]?.text;
        if (matches.length === 1 && typeof text === "string" && await sha256(text) === digest) {
          return new TextDecoder().decode(new TextEncoder().encode(text).subarray(from, to));
        }
      }
      throw new Error(page + ": reading text missing or hash differs");
    }
    for (const pair of rows) {
      const noteA = pair.a_note ? JSON.parse(pair.a_note) as Json : {}, noteB = pair.b_note ? JSON.parse(pair.b_note) as Json : {};
      // TODO(route-pages-by-kind): prefer the cutter's units.page_kind (migration 0025) over the readers' notes.
      const kind = noteA.kind !== undefined && noteA.kind === noteB.kind ? String(noteA.kind) : "unknown";
      const items = decided.get(pair.page + "\n" + pair.comparison) ?? [];
      const won: { a: boolean; b: boolean }[] = [];
      for (const item of items) {
        const answer = item.third_answer ?? item.answer;
        if (answer === "a" || answer === "b") won.push({ a: answer === "a", b: answer === "b" });
        else if (answer === "text" && typeof item.text === "string") won.push({
          a: await span(pair.a_object, pair.a_digest, pair.page, item.a_start, item.a_end) === item.text,
          b: await span(pair.b_object, pair.b_digest, pair.page, item.b_start, item.b_end) === item.text,
        });
        else throw new Error(pair.page + ": line decision missing");
      }
      for (const s of ["a", "b"] as const) {
        const row = group(readers, {
          model: name(pair[`${s}_model`]), effort: name(pair[`${s}_effort`]), kind,
          instructions: name(pair[`${s}_instructions`]), instructions_version: name(pair[`${s}_declared`]), routing: pair.routing ?? "none",
        }, () => ({ pages: 0, pages_exact: 0, items: 0, items_against: 0, doubt_lines: 0, doubt_hits: 0 }));
        const lost = items.filter((_, i) => !won[i][s]);
        row.pages++;
        if (!lost.length) row.pages_exact++;
        row.items += items.length;
        row.items_against += lost.length;
        const spans: [number, number][] = pair[`${s}_spans`] ? JSON.parse(pair[`${s}_spans`]!) : [];
        row.doubt_lines += spans.length;
        row.doubt_hits += spans.filter(([from, to]) => lost.some(item => {
          const [i, j] = s === "a" ? [item.a_start, item.a_end] : [item.b_start, item.b_end];
          return i === j ? from <= i && i <= to : Math.max(from, i) < Math.min(to, j);
        })).length;
      }
    }
  });

  const jobRows: Json[] = [], costs = new Map<string, Json & { jobs: number; pages: number; output: number[]; ms: number[] }>();
  const noteCounts = new Map<string, Json & { notes: number }>(), rules = new Map<string, Json & { issues: number; agents: Set<string>; models: Set<string> }>();
  const derived = new Map<string, Json>();
  await batches<JobRow>(jobSql, 0, row => row.id, rows => { for (const job of rows) {
    const detail = JSON.parse(job.detail) as { pages: Json; notes?: Record<string, Json>; telemetry?: Json; counts: { version: number; pages: Record<string, Record<string, number>> }; tool?: string; instructions?: number };
    const pages = Object.keys(detail.pages), notes = detail.notes ?? {}, telemetry = detail.telemetry ?? {};
    const model = name(job.model), effort = name(job.effort);
    const kinds = pages.map(page => name(notes[page]?.kind));
    for (const note of Object.values(notes)) {
      for (const [field, value] of Object.entries(note)) {
        for (const item of Array.isArray(value) ? value : [value]) {
          group(noteCounts, { model, effort, field, value: String(item) }, () => ({ notes: 0 })).notes++;
          if (field === "rule_issues") {
            const row = group(rules, { rule: item, instructions: name(detail.instructions), instructions_version: name(telemetry.instructions_version) },
              () => ({ issues: 0, agents: new Set<string>(), models: new Set<string>() }));
            row.issues++;
            row.agents.add(job.agent);
            row.models.add(model);
          }
        }
      }
    }
    for (const [i, page] of pages.entries()) {
      const counts = detail.counts.pages[page];
      if (!counts) continue;
      const row = group(derived, { model, effort, kind: kinds[i], counts_version: detail.counts.version }, (): Json => ({ pages: 0 }));
      row.pages = (row.pages as number) + 1;
      for (const [key, n] of Object.entries(counts)) row[key] = ((row[key] as number | undefined) ?? 0) + n;
    }
    const usage = telemetry.usage as Record<string, number> | undefined;
    const times = (telemetry.pages ?? {}) as Record<string, { ms?: number }>;
    const ms = pages.flatMap(page => times[page]?.ms === undefined ? [] : [times[page].ms!]);
    // Image sizes alone are no usage or time: a job needs usage or one reported ms.
    if (!usage && !ms.length) continue;
    jobRows.push({
      lease: job.lease, at: job.at, model, effort, run: telemetry.run ? JSON.stringify(telemetry.run) : null, tool: detail.tool ?? null,
      instructions: name(detail.instructions), instructions_version: name(telemetry.instructions_version),
      pages: pages.length, kinds: [...new Set(kinds)].sort().join(","),
      input_tokens: usage?.input_tokens ?? null, output_tokens: usage?.output_tokens ?? null,
      cached_tokens: usage?.cached_tokens ?? null, reasoning_tokens: usage?.reasoning_tokens ?? null,
      ms: ms.length ? ms.reduce((sum, n) => sum + n, 0) : null, ms_pages: ms.length,
    });
    if (new Set(kinds).size !== 1) continue;
    const row = group(costs, { model, effort, kind: kinds[0] }, () => ({ jobs: 0, pages: 0, output: [] as number[], ms: [] as number[] }));
    row.jobs++;
    row.pages += pages.length;
    if (usage) row.output.push(usage.output_tokens / pages.length);
    row.ms.push(...ms);
  } });

  return {
    unsettled,
    reader_rows: [...readers.values()].map(row => {
      const exact = wilson(row.pages_exact, row.pages), against = wilson(row.items_against, row.items);
      return {
        ...row, exact_share: row.pages_exact / row.pages, exact_low95: exact.low95, exact_high95: exact.high95,
        // Approximate: items cluster by page, document and agent, so the true range is wider.
        against_per_100: row.items ? 100 * row.items_against / row.items : null,
        against_low95: against.low95 === null ? null : 100 * against.low95, against_high95: against.high95 === null ? null : 100 * against.high95,
      };
    }),
    job_rows: jobRows,
    cost_rows: [...costs.values()].map(({ output, ms, ...row }) => {
      const o = mean(output), t = mean(ms);
      return { ...row, output_per_page: o.mean, output_n: o.n, output_low95: o.low95, output_high95: o.high95,
        ms_per_page: t.mean, ms_n: t.n, ms_low95: t.low95, ms_high95: t.high95 };
    }),
    note_rows: [...noteCounts.values()],
    agreement_rows: [...agreement.values()].map(row => ({ ...row, share: row.agree / row.both, ...wilson(row.agree, row.both) })),
    rule_rows: [...rules.values()].map(({ agents, models, ...row }) => ({ ...row, readers: agents.size, models: [...models].sort().join(",") })),
    derived_rows: [...derived.values()],
  };
}

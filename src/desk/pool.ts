// clause() reads only boxes and marks, which no rule folds, so layout-2's serves every page.
import { clause, type Closed, type Item } from "./compare";
import { ruleOf } from "./rules";

export type Query = { all<T = Record<string, unknown>>(sql: string, ...args: unknown[]): Promise<T[]> };
export type Store = {
  get(key: string): Promise<string | null>;
  head(key: string): Promise<boolean>;
  put(key: string, body: string): Promise<void>;
};

export function canonical(value: unknown): string {
  if (value === null) return "null";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(item => canonical(item)).join(",")}]`;
  if (typeof value === "object") {
    const body = Object.keys(value).sort()
      .map(key => `${JSON.stringify(key)}:${canonical((value as Record<string, unknown>)[key])}`);
    return `{${body.join(",")}}`;
  }
  return "null";
}

export async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

export function literal(value: string | number | null): string {
  if (value === null) return "NULL";
  if (typeof value === "number") {
    if (!Number.isSafeInteger(value)) throw new Error("number must be a safe integer");
    return String(value);
  }
  if (value.includes("\0")) throw new Error("string contains NUL");
  return `'${value.replaceAll("'", "''")}'`;
}

function bind(value: unknown) {
  if (typeof value !== "string" && typeof value !== "number" && value !== null) throw new Error("query argument type");
  return literal(value);
}

// ?1 is one argument even when it repeats; each bare ? takes the next argument.
export function inline(sql: string, args: unknown[]): string {
  let bare = 0;
  let numbered = false;
  const used = new Set<number>();
  const text = sql.replace(/\?(\d+)?/g, (_match, digits: string | undefined) => {
    if (digits === undefined) {
      if (numbered || bare >= args.length) throw new Error("query placeholder mismatch");
      return bind(args[bare++]);
    }
    if (bare !== 0) throw new Error("query placeholder mismatch");
    numbered = true;
    const n = Number(digits);
    if (n < 1 || n > args.length) throw new Error("query placeholder mismatch");
    used.add(n);
    return bind(args[n - 1]);
  });
  if (numbered ? used.size !== args.length : bare !== args.length) throw new Error("query placeholder mismatch");
  return text;
}

export function lineKind(a: string, b: string, span: Item): "same" | "checkbox" | "mark" | "text" {
  const encode = new TextEncoder();
  const left = encode.encode(a).subarray(span.a_start, span.a_end);
  const right = encode.encode(b).subarray(span.b_start, span.b_end);
  if (left.length === right.length && left.every((byte, index) => byte === right[index])) return "same";
  const kindA = clause(a, span.a_start, span.a_end);
  const kindB = clause(b, span.b_start, span.b_end);
  if (kindA === "checkbox" || kindB === "checkbox") return "checkbox";
  if (kindA === "mark" || kindB === "mark") return "mark";
  return "text";
}

type UnitRow = {
  id: string;
  file: string;
  document: string;
  scan_use: string;
  scan_sha256: string | null;
  text_use: string;
  settled_at: number | null;
  reading_a: number | null;
  reading_b: number | null;
};

type ReadingRow = {
  event: number;
  at: number;
  agent: string;
  owner: string | null;
  family: string | null;
  model: string | null;
  effort: string | null;
  object: string | null;
  digest: string | null;
};

type LineRow = Closed & {
  id: string;
  decision: number | null;
  third_answer: string | null;
  third_text: string | null;
  control: string | null;
  decider: string | null;
  at: number | null;
  replacement: string | null;
};

type ScanEntry = { page: string; text: string };

function refuse(name: string, reason: string): never {
  throw new Error(`${name}: ${reason}`);
}

// Recover the E1 idem_key the same way firstTexts does: drop attempt: and :<page>, then add :ended.
const readingSql = `SELECT e.id AS event, e.at AS at, e.agent AS agent, e.person AS owner,
  e.family AS family, e.model AS model, e.detail ->> '$.effort' AS effort,
  lease.detail ->> '$.texts' AS object, lease.detail -> '$.pages' ->> ?1 AS digest
  FROM events e
  LEFT JOIN events lease ON lease.kind = 'lease' AND lease.action = 'submitted'
    AND lease.idem_key = substr(e.idem_key, length('attempt:') + 1,
      length(e.idem_key) - length('attempt::' || ?1)) || ':ended'
  WHERE e.id = ?2 AND e.item = ?1 AND e.kind = 'work' AND e.action = 'reading'`;

async function scanEntries(scans: Store, cache: Map<string, ScanEntry[]>, object: string, page: string): Promise<ScanEntry[]> {
  const cached = cache.get(object);
  if (cached) return cached;
  const body = await scans.get(object);
  if (body == null) refuse(page, "reading text missing");
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    refuse(page, "reading text unreadable");
  }
  if (!Array.isArray(parsed) || parsed.some(entry => !entry || typeof entry.page !== "string" || typeof entry.text !== "string")) {
    refuse(page, "reading text unreadable");
  }
  const entries = parsed as ScanEntry[];
  cache.set(object, entries);
  return entries;
}

async function readingOf(query: Query, scans: Store, cache: Map<string, ScanEntry[]>, page: string, slot: "a" | "b", eventId: number | null) {
  if (eventId == null) refuse(page, "reading missing");
  const [row] = await query.all<ReadingRow>(readingSql, page, eventId);
  if (!row) refuse(page, "reading missing");
  if (!row.object || !row.digest) refuse(page, "submission missing");
  const matches = (await scanEntries(scans, cache, row.object, page)).filter(entry => entry.page === page);
  if (matches.length !== 1) refuse(page, "reading text missing");
  if (await sha256(matches[0].text) !== row.digest) refuse(page, "reading text differs");
  return {
    slot, event: row.event, agent: row.agent, owner: row.owner, family: row.family, model: row.model,
    effort: row.effort ?? null, at: row.at, sha256: row.digest, text: matches[0].text,
  };
}

export async function seedSet(query: Query, scans: Store, output: Store, project: string, files: string[]): Promise<{ pages: number; skipped: number; digest: string; bytes: number }> {
  const chosen = [...new Set(files)].sort();
  const projects = await query.all<{ language: string | null }>(
    "SELECT data ->> '$.language' AS language FROM projects WHERE id = ?", project);
  if (projects.length === 0) refuse(project, "project missing");
  const language = projects[0].language;
  if (language == null || language === "") refuse(project, "language missing");

  const cache = new Map<string, ScanEntry[]>();
  const records: { page: string; body: string; digest: string }[] = [];
  let skipped = 0;
  for (const file of chosen) {
    const units = await query.all<UnitRow>(`SELECT id, file, document, scan_use, scan_sha256, text_use, settled_at, reading_a, reading_b
      FROM units WHERE file = ? AND collection = ? ORDER BY id`, file, project);
    if (units.length === 0) refuse(file, "no unit");
    for (const unit of units) {
      if (unit.settled_at == null || unit.text_use !== "publish") {
        skipped++;
        continue;
      }
      const page = unit.id;
      const slotA = await readingOf(query, scans, cache, page, "a", unit.reading_a);
      const slotB = await readingOf(query, scans, cache, page, "b", unit.reading_b);
      const compared = await query.all<{ id: number; rule: string | null }>(`SELECT id, detail ->> '$.rule' AS rule FROM events
        WHERE kind = 'items' AND action = 'compared' AND item = ?1
          AND detail ->> '$.b' = ?2 AND detail ->> '$.a' = ?3`, page, unit.reading_b, unit.reading_a);
      const use = ruleOf(compared[0]?.rule);
      if (compared.length !== 1 || !use) refuse(page, compared.length === 0 ? "comparison missing" : "comparison rule");
      const rule = use.rule;
      const decisions = await query.all<LineRow>(`SELECT l.id, l.status, l.a_start, l.a_end, l.b_start, l.b_end,
        d.id AS decision, d.detail ->> '$.answer' AS answer, d.person AS decider, d.at AS at,
        (SELECT value FROM json_each(t.detail, '$.settled') WHERE key = l.id) AS third_answer,
        (SELECT value FROM json_each(t.detail, '$.texts') WHERE key = l.id) AS third_text,
        d.detail ->> '$.text' AS text, d.detail ->> '$.control' AS control,
        d.detail ->> '$.replacement_line' AS replacement
        FROM lines l
        LEFT JOIN events d ON d.kind = 'decision' AND d.action = 'line_settled' AND d.item = l.id
        LEFT JOIN events t ON t.id = l.third AND t.kind = 'items' AND t.action = 'third_compared' AND t.item = l.unit
        WHERE l.unit = ? AND l.comparison = ?
        ORDER BY l.a_start, l.opened_at, l.id`, page, compared[0].id);
      const lineRows = decisions.map(line => {
        if (line.third_answer !== null) {
          if (line.decision !== null || line.status !== "decided" || !["a", "b", "text"].includes(line.third_answer)
            || (line.third_answer === "text") !== (line.third_text !== null)) {
            refuse(page, "line decision missing");
          }
          return { ...line, answer: line.third_answer as "a" | "b" | "text", text: line.third_text };
        }
        if (line.decision === null) refuse(page, "line decision missing");
        return line;
      });
      const lines = lineRows.map(line => ({
        line: line.id,
        a: [line.a_start, line.a_end],
        b: [line.b_start, line.b_end],
        kind: lineKind(slotA.text, slotB.text, line),
        status: line.status,
        answer: line.answer,
        text: line.text ?? null,
        control: line.control ?? null,
        decider: line.decider,
        at: line.at,
        replacement: line.replacement ?? null,
      }));
      const body = canonical({
        page, file: unit.file, document: unit.document, scan_use: unit.scan_use,
        scan_sha256: unit.scan_sha256 ?? null, rule, settled_at: unit.settled_at,
        text: use.settledText(slotA.text, slotB.text, rule, lineRows).text,
        readings: [slotA, slotB], lines,
      });
      records.push({ page, body, digest: await sha256(body) });
    }
  }

  records.sort((left, right) => left.page < right.page ? -1 : left.page > right.page ? 1 : 0);
  const revision = canonical({
    project, language, files: chosen,
    pages: records.map(({ page, digest }) => ({ page, record: digest })),
  });
  const digest = await sha256(revision);
  let bytes = 0;
  const written = async (key: string, body: string) => {
    bytes += new TextEncoder().encode(body).length;
    if (await output.head(key)) return;
    await output.put(key, body);
  };
  for (const record of records) await written(`pool/${project}/pages/${record.digest}.json`, record.body);
  await written(`pool/${project}/sets/${digest}.json`, revision);
  return { pages: records.length, skipped, digest, bytes };
}

export async function verifySet(store: Store, project: string, digest: string): Promise<{ pages: number; digest: string }> {
  const body = await store.get(`pool/${project}/sets/${digest}.json`);
  if (body === null) refuse(project, "set missing");
  if (await sha256(body) !== digest) refuse(project, "set hash differs");
  let parsed: { project?: unknown; pages?: { page?: unknown; record?: unknown }[] };
  try {
    parsed = JSON.parse(body);
  } catch {
    refuse(project, "set unreadable");
  }
  if (canonical(parsed) !== body) refuse(project, "set not canonical");
  if (parsed.project !== project) refuse(project, "set project differs");
  if (!Array.isArray(parsed.pages)) refuse(project, "set pages missing");
  let previousPage: string | undefined;
  for (const [index, entry] of parsed.pages.entries()) {
    const name = `entry ${index}`;
    if (!entry || typeof entry.page !== "string" || typeof entry.record !== "string") refuse(name, "set entry invalid");
    if (previousPage !== undefined && entry.page <= previousPage) refuse(name, "set pages not in order");
    previousPage = entry.page;
    if (!/^[0-9a-f]{64}$/.test(entry.record)) refuse(name, "record reference invalid");
    const recordBody = await store.get(`pool/${project}/pages/${entry.record}.json`);
    if (recordBody === null) refuse(name, "record missing");
    if (await sha256(recordBody) !== entry.record) refuse(name, "record hash differs");
    let record: { page?: unknown };
    try {
      record = JSON.parse(recordBody);
    } catch {
      refuse(name, "record unreadable");
    }
    if (canonical(record) !== recordBody) refuse(name, "record not canonical");
    if (record?.page !== entry.page) refuse(name, "record page differs");
    if (!["page", "file", "document", "scan_use", "scan_sha256", "rule", "settled_at", "text", "readings", "lines"]
      .every(key => key in record)) refuse(name, "record fields missing");
  }
  return { pages: parsed.pages.length, digest };
}

export type Hold = {
  action: "held" | "released";
  owner: string;
  family: string;
  command: string;
  at: number;
  note?: string | null;
};

export function holdStatements(hold: Hold): string[] {
  if (typeof hold.owner !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(hold.owner)) refuse("owner", "must match [A-Za-z0-9_-]{1,64}");
  if (typeof hold.family !== "string" || !["claude", "gpt", "gemini", "grok", "muse", "other"].includes(hold.family)) {
    refuse("family", "must be claude, gpt, gemini, grok, muse, or other");
  }
  if (typeof hold.command !== "string" || !/^[A-Za-z0-9-]{1,64}$/.test(hold.command)) refuse("command", "must match [A-Za-z0-9-]{1,64}");
  if (!Number.isSafeInteger(hold.at)) refuse("at", "must be a safe integer");
  if (hold.action !== "held" && hold.action !== "released") refuse("action", "must be held or released");
  if (hold.note != null && (typeof hold.note !== "string" || [...hold.note].length > 200 || /\p{Cc}/u.test(hold.note))) {
    refuse("note", "must be at most 200 characters without control characters");
  }
  const at = literal(hold.at);
  const action = literal(hold.action);
  const key = literal(`manual:${hold.command}`);
  const owner = literal(hold.owner);
  const family = literal(hold.family);
  const note = literal(hold.note ?? null);
  const latest = `SELECT action FROM events WHERE kind = 'hold' AND person = ${owner} AND family = ${family}
    AND detail ->> '$.reason' = 'manual' ORDER BY id DESC LIMIT 1`;
  return [
    `INSERT INTO events (at, kind, action, idem_key, person, family, detail)
SELECT ${at}, 'hold', ${action}, ${key}, ${owner}, ${family},
  json_object('reason', 'manual', 'note', ${note}, 'sources', json('[]'))
WHERE NOT EXISTS (SELECT 1 FROM events WHERE kind = 'hold' AND idem_key = ${key})
  AND EXISTS (SELECT 1 FROM agents WHERE owner = ${owner} AND family = ${family})
  AND coalesce((${latest}), 'released') <> ${action}`,
    `UPDATE agents SET held = coalesce((SELECT action = 'held' FROM events WHERE kind = 'hold' AND person = ${owner}
  AND family = ${family} AND detail ->> '$.reason' = 'manual' ORDER BY id DESC LIMIT 1), 0)
WHERE owner = ${owner} AND family = ${family}`,
  ];
}

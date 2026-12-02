type Source = { name: string; bytes: Uint8Array };
type Io = {
  read(path: string): Promise<Uint8Array>;
  write(path: string, text: string): Promise<void>;
  rename(from: string, to: string): Promise<void>;
};
type Fields = Record<string, unknown>;
type Run = Fields & { run: number; translation?: Fields; cost?: Fields };
type Row = Fields & { row: string; model: string; effort: string; runs: number; per_run: Run[]; parts?: Fields };
type Pair = Fields & { a: string; b: string; run1?: Fields };

function pick(source: Fields | undefined, ...keys: string[]) {
  return source == null ? null : Object.fromEntries(keys.map(key => [key, source[key] ?? null]));
}

function compare(a: string, b: string) {
  return a < b ? -1 : a > b ? 1 : 0;
}

function completeStatuses(text: string) {
  const lines = text.split(/\r?\n/);
  const header = lines.findIndex(line => /^\|\s*Model\s*\|\s*Effort\s*\|\s*Run\s*\|/.test(line));
  if (header < 0 || !/^\|(?:\s*-{3,}\s*\|){6}\s*$/.test(lines[header + 1] ?? "")) {
    throw new Error("Missing status table header or separator");
  }

  const complete = new Set<string>();
  let index = header + 2;
  for (; lines[index]?.startsWith("|"); index++) {
    const cells = /^\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|\s*(\d+)\s*\|\s*(\d+) of (\d+)\s*\|\s*(\d+) of (\d+)\s*\|\s*(\d+)\s*\|\s*$/.exec(lines[index]);
    if (!cells || !cells[1].trim() || !cells[2].trim()) throw new Error(`Invalid status line ${index + 1}`);
    const [run, x, y, u, v, empty] = cells.slice(3).map(Number);
    if (x === y && y > 0 && u === v && v > 0 && empty === 0) {
      complete.add(JSON.stringify([cells[1].trim(), cells[2].trim(), run]));
    }
  }
  if (index === header + 2) throw new Error("Empty status table");
  return complete;
}

export async function buildData(sources: Source[]): Promise<string> {
  const decoder = new TextDecoder();
  const [rowSource, pairSource, statusSource] = sources;
  const scoreboard = JSON.parse(decoder.decode(rowSource.bytes));
  const comparison = JSON.parse(decoder.decode(pairSource.bytes));
  const rows: Row[] = scoreboard.rows;
  const pairs: Pair[] = comparison.pairs;
  if (typeof scoreboard.bench !== "string" || comparison.bench !== scoreboard.bench) throw new Error("Mismatched bench");
  if (!Array.isArray(rows) || !Array.isArray(pairs)) throw new Error("Missing rows or pairs");

  const rowNames = new Set<string>();
  for (const row of rows) {
    if (row?.bench !== scoreboard.bench || typeof row.row !== "string") throw new Error("Invalid row name or bench");
    rowNames.add(row.row);
    if (!row.row.startsWith("project/")) continue;
    if (typeof row.model !== "string" || !row.model || typeof row.effort !== "string" || !row.effort) {
      throw new Error(`Missing model or effort for ${row.row}`);
    }
    if (!Array.isArray(row.per_run) || row.per_run.length !== row.runs ||
        !row.per_run.every(run => Number.isInteger(run?.run)) ||
        new Set(row.per_run.map(run => run.run)).size !== row.runs) {
      throw new Error(`Invalid runs for ${row.row}`);
    }
  }
  for (const pair of pairs) {
    if (!rowNames.has(pair?.a) || !rowNames.has(pair.b)) throw new Error("Pair references unknown row");
  }
  const complete = completeStatuses(decoder.decode(statusSource.bytes));

  const project = rows.filter(row => row.row.startsWith("project/")).sort((a, b) => compare(a.row, b.row));
  const models = new Map(project.map(row => [row.row, row.model]));
  const data = {
    bench: scoreboard.bench,
    sources: await Promise.all(sources.map(async ({ name, bytes }) => {
      const digest = await crypto.subtle.digest("SHA-256", bytes);
      const sha256 = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
      return { name: name.split(/[\\/]/).pop(), sha256 };
    })),
    ...pick(scoreboard, "weights", "zero_cer", "zero_fail"),
    ...pick(comparison, "basis"),
    rows: project.map(row => ({
      ...pick(row, "row", "model", "effort", "runs", "combined", "combined_ci95", "combined_min", "combined_max"),
      parts: pick(row.parts, "reading_real", "reading_generated", "faithfulness", "translation", "tags", "form_order"),
      ...pick(row, "invents_text", "trap_failures_by_kind", "usd_list_price_per_run", "usd_reported_per_run", "minutes_per_page_median"),
      per_run: row.per_run.sort((a, b) => a.run - b.run).map(run => ({
        ...pick(run, "run", "combined", "missing_parts"),
        complete: complete.has(JSON.stringify([row.model, row.effort, run.run])) &&
          Array.isArray(run.missing_parts) && run.missing_parts.length === 0 && typeof run.combined === "number",
        translation: pick(run.translation, "fact_pass_rate_by_lang"),
        cost: pick(run.cost, "price_source"),
      })),
    })),
    pairs: pairs.filter(({ a, b }) => models.has(a) && models.has(b) && models.get(a) !== models.get(b))
      .sort((p, q) => compare(p.a, q.a) || compare(p.b, q.b))
      .map(pair => ({
        ...pick(pair, "a", "b"),
        run1: pick(pair.run1, "disagree", "both_wrong_same", "positions", "documents"),
        ...pick(pair, "mean_over_run_pairs", "range_over_run_pairs", "run_pairs"),
      })),
  };
  return JSON.stringify(data, null, 2) + "\n";
}

export async function refresh(io: Io, { scoreboard, status, out }: { scoreboard: string; status: string; out: string }) {
  const paths = [`${scoreboard}/rows.json`, `${scoreboard}/pairs.json`, status];
  const sources = await Promise.all(paths.map(async name => ({ name, bytes: await io.read(name) })));
  const data = await buildData(sources);
  await io.write(`${out}.tmp`, data);
  await io.rename(`${out}.tmp`, out);
  return data;
}

const argv = globalThis.process?.argv;
if (argv?.[1] && import.meta.url.startsWith("file:") && (await import("node:url")).pathToFileURL(argv[1]).href === import.meta.url) {
  const [, , scoreboard, status] = argv;
  if (!scoreboard || !status) throw new Error("Usage: node scripts/import-benchmark.ts <scoreboard dir> <status.md>");
  const fs = await import("node:fs/promises");
  const { fileURLToPath, URL } = await import("node:url");
  const out = fileURLToPath(new URL("../src/benchmark/data.json", import.meta.url));
  const data = await refresh({
    read: fs.readFile,
    async write(path, text) {
      await fs.mkdir(new URL("../src/benchmark/", import.meta.url), { recursive: true });
      await fs.writeFile(path, text);
    },
    rename: fs.rename,
  }, { scoreboard, status, out });
  for (const { name, sha256 } of JSON.parse(data).sources) console.log(name, sha256);
}

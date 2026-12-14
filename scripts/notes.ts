// node scripts/notes.ts report <staging|production> [--from <YYYY-MM-DD> [--to <YYYY-MM-DD>]]
// Prints the private notes report (add-page-notes design D-7). Reads D1, and R2 only for typed answers; stores nothing.
import { execFileSync } from "node:child_process";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
// NOTES_WRANGLER exists for scripts/notes-test.ts.
const wranglerBin = process.env.NOTES_WRANGLER ?? fileURLToPath(new URL("../node_modules/wrangler/bin/wrangler.js", import.meta.url));
const targets = {
  staging: { database: "stillalone-staging", scans: "stillalone-scans-staging" },
  production: { database: "stillalone-production", scans: "stillalone-scans-production" },
} as const;
const usage = "usage: node scripts/notes.ts report <staging|production> [--from <YYYY-MM-DD> [--to <YYYY-MM-DD>]]";

const desk = new URL("../src/desk/", import.meta.url).href;
registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.startsWith(desk) && /^\.\/[\w-]+$/.test(specifier)) specifier += ".ts";
    return next(specifier, context);
  },
});

function wrangler(args: string[], failure: string) {
  try {
    return execFileSync(process.execPath, [wranglerBin, ...args], {
      cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 256 * 1024 * 1024,
      env: { ...process.env, WRANGLER_WRITE_LOGS: "false" },
    });
  } catch {
    throw new Error(failure);
  }
}

function cell(value: unknown) {
  if (value === null || value === undefined) return "-";
  if (typeof value === "number" && !Number.isInteger(value)) return value.toFixed(3);
  return String(value);
}

function table(name: string, rows: Record<string, unknown>[], note = "") {
  console.log("");
  console.log(name + note);
  if (!rows.length) {
    console.log("(none)");
    return;
  }
  const lines = [Object.keys(rows[0]), ...rows.map(row => Object.values(row).map(cell))];
  // Widths without spreading every row into one call: a launch-wide period has hundreds of thousands of rows.
  const widths = lines[0].map(() => 0);
  for (const line of lines) line.forEach((text, column) => { widths[column] = Math.max(widths[column], text.length); });
  for (const line of lines) console.log(line.map((text, column) => text.padEnd(widths[column])).join("  ").trimEnd());
}

async function run() {
  const [command, env, ...args] = process.argv.slice(2);
  if (command !== "report" || (env !== "staging" && env !== "production")) throw new Error(usage);
  const { period } = await import("../src/desk/agreement.ts");
  let bounds: { start: number; end: number };
  try {
    bounds = period(args, Math.floor(Date.now() / 1000));
  } catch (error) {
    throw new Error(`${error instanceof Error ? error.message : String(error)}\n${usage}`);
  }
  const { inline } = await import("../src/desk/pool.ts");
  const { notesReport } = await import("../src/desk/notes.ts");
  const { database, scans } = targets[env];
  const query = {
    async all<T>(sql: string, ...values: unknown[]): Promise<T[]> {
      const output = wrangler(["d1", "execute", database, "--env", env, "--remote", "--json", "--command", inline(sql, values)], "D1 query failed");
      const results = (JSON.parse(output) as { results?: unknown }[])[0]?.results;
      if (!Array.isArray(results)) throw new Error("D1 query failed");
      return results as T[];
    },
  };
  const texts = async (object: string) => wrangler(["r2", "object", "get", `${scans}/${object}`, "--remote", "--pipe"], "R2 read failed");
  const report = await notesReport(query, texts, bounds);
  const utc = (at: number) => new Date(at * 1000).toISOString().slice(0, 19).replace("T", " ") + " UTC";
  console.log(`Notes report, ${env}`);
  console.log(`From ${utc(bounds.start)} to ${utc(bounds.end)} (excluded)`);
  console.log(`Pages compared in the period and not yet settled: ${report.unsettled}`);
  console.log("Ranges are 95%, shown only from 20 observations.");
  table("reader_rows", report.reader_rows, " (against_per_100's range is approximate: items cluster by page, document and agent)");
  for (const name of ["job_rows", "cost_rows", "note_rows", "agreement_rows", "rule_rows", "derived_rows"] as const) table(name, report[name]);
}

try {
  await run();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}

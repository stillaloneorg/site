// node scripts/load-titles.ts <staging|production> <catalogue.tsv> <agent.tsv> [--apply|--counts]
// --counts only writes the local chart data. Otherwise check every file before the first write.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const wrangler = process.env.LOAD_TITLES_WRANGLER ?? root + "node_modules/wrangler/bin/wrangler.js";
type Row = { file: string; collection: string; title: string; source: "catalogue" | "agent"; state: string | null; year: number | null };

// Spellings in the holder's catalogue. A two-letter word need not be a postal abbreviation.
const names = new Map<string, string>();
for (const entry of [
  "AL Alabama Ala", "AK Alaska", "AZ Arizona Ariz", "AR Arkansas Ark",
  "CA California Calif Cal", "CO Colorado Colo", "CT Connecticut Conn", "DE Delaware Del",
  "DC District_of_Columbia D.C D_C DC", "FL Florida Fla", "GA Georgia Ga", "HI Hawaii",
  "ID Idaho Ida", "IL Illinois Ill", "IN Indiana Ind", "IA Iowa Ia",
  "KS Kansas Kans Kan", "KY Kentucky Ky", "LA Louisiana La", "ME Maine Me",
  "MD Maryland Md", "MA Massachusetts Mass", "MI Michigan Mich", "MN Minnesota Minn",
  "MS Mississippi Miss", "MO Missouri Mo", "MT Montana Mont", "NE Nebraska Nebr Neb",
  "NV Nevada Nev", "NH New_Hampshire N.H NH", "NJ New_Jersey N.J NJ", "NM New_Mexico N.M NM N.Mex New_Mex",
  "NY New_York N.Y NY", "NC North_Carolina N.C NC", "ND North_Dakota N.D N.Dak ND", "OH Ohio",
  "OK Oklahoma Okla", "OR Oregon Ore Oreg", "PA Pennsylvania Pa Penn Penna", "RI Rhode_Island R.I RI",
  "SC South_Carolina S.C SC", "SD South_Dakota S.D S.Dak SD", "TN Tennessee Tenn", "TX Texas Tex",
  "UT Utah", "VT Vermont Vt", "VA Virginia Va", "WA Washington Wash",
  "WV West_Virginia W.Va W.V WV", "WI Wisconsin Wis Wisc", "WY Wyoming Wyo",
]) {
  const [code, ...aliases] = entry.split(" ");
  for (const alias of aliases) names.set(alias.toLowerCase().replaceAll("_", " "), code);
}

// A month starts a field: "March AFB" and "Augusta" are places.
const dateStart = /(?:^|, *)(?:January|February|March|April|May|June|July|August|September|October|November|December)(?= *(?:,|-|\d|\[|$))|\b19\d\d/;
function stateOf(title: string) {
  const head = title.split(dateStart, 1)[0].split("[ILLEGIBLE]", 1)[0];
  for (const part of head.split(",").reverse()) {
    const code = names.get(part.trim().replace(/\.+$/, "").toLowerCase().replaceAll(". ", "."));
    if (code) return code;
  }
  return null;
}

function read(path: string, source: Row["source"], rows: Map<string, Row>) {
  const [header, ...lines] = readFileSync(path, "utf8").trimEnd().split(/\r?\n/);
  const columns = header.split("\t");
  const titleAt = columns.indexOf("title");
  if (columns[0] !== "collection" || columns[1] !== "file" || titleAt < 2) throw new Error("Bad header in " + path);
  for (const [i, line] of lines.entries()) {
    const fields = line.split("\t");
    const [collection, name] = fields;
    if (!collection || !name || (source === "agent" && !fields[titleAt]?.trim())) throw new Error(`${path}:${i + 2}: missing field`);
    const blue = collection === "us-bluebook";
    const file = collection + "/" + name;
    if ((!blue && source === "catalogue") || rows.has(file)) continue;
    const title = fields[titleAt]?.trim().replace(/^"(.*)"$/, (_, value: string) => value.replaceAll('""', '"'));
    if (!title) continue;
    // Keep a legible state even when the town is missing.
    const place = title.split(dateStart, 1)[0].split(/Fall | - Incident Number/, 1)[0];
    // One catalogue row closes [Blank} with a brace.
    if (/^(?:\[(?:illegible|blank)[\]}][,\s]*)+$/i.test(place)) continue;
    rows.set(file, { file, collection, source, title: title.replace(/\[(?:illegible|blank)\]/gi, mark => mark.toLowerCase()),
      state: blue ? stateOf(title) : null, year: blue ? Number(title.match(/\b19[4-6]\d\b/)?.[0]) || null : null });
  }
}

// Stay below D1's 100 KB statement limit, including quoting and multibyte characters.
function* batches(rows: Iterable<Row>, write: boolean) {
  let items: string[] = [], bytes = 0;
  for (const row of rows) {
    const item = JSON.stringify(write ? row : row.file).replaceAll("'", "''");
    const size = Buffer.byteLength(item) + 1;
    if (size > 90_000) throw new Error("Oversized title for " + row.file);
    if (bytes + size > 90_000) {
      yield "'[" + items.join(",") + "]'";
      items = [];
      bytes = 0;
    }
    items.push(item);
    bytes += size;
  }
  if (items.length) yield "'[" + items.join(",") + "]'";
}

function main() {
  const [env, catalogue, agent, mode, ...extra] = process.argv.slice(2);
  if (!["staging", "production"].includes(env) || !agent || extra.length || (mode && !["--apply", "--counts"].includes(mode))) {
    throw new Error("usage: node scripts/load-titles.ts <staging|production> <catalogue.tsv> <agent.tsv> [--apply|--counts]");
  }
  const rows = new Map<string, Row>();
  read(catalogue, "catalogue", rows);
  if (mode === "--counts") {
    const states: Record<string, number> = {}, years: Record<string, number> = {};
    for (const { state, year } of rows.values()) {
      if (state) states[state] = (states[state] ?? 0) + 1;
      if (year) years[year] = (years[year] ?? 0) + 1;
    }
    writeFileSync(root + "src/archive/bluebook-places.json", JSON.stringify({ states: Object.fromEntries(Object.entries(states).sort()), years }, null, 2) + "\n");
    console.log(rows.size + " Blue Book catalogue titles");
    return;
  }
  read(agent, "agent", rows);
  function d1(sql: string) {
    try {
      const output = execFileSync(process.execPath, [wrangler, "d1", "execute", "stillalone-" + env, "--env", env, "--remote", "--json", "--command", sql],
        { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, WRANGLER_WRITE_LOGS: "false" } });
      return JSON.parse(output)[0].results;
    } catch { throw new Error("wrangler failed on " + env); }
  }
  const writes = [...batches(rows.values(), true)];
  for (const ids of batches(rows.values(), false)) {
    const missing = d1(`SELECT value AS file FROM json_each(${ids}) WHERE NOT EXISTS (SELECT 1 FROM files WHERE id = value)`);
    if (missing.length) throw new Error("Unknown files, nothing written:\n" + missing.map((row: Row) => row.file).join("\n"));
  }
  console.log(`${mode === "--apply" ? "Loading" : "Dry run:"} ${rows.size} titles on ${env}`);
  if (mode !== "--apply") return;
  for (const batch of writes) {
    d1(`INSERT INTO file_titles (file, collection, title, source, state, year)
      SELECT value ->> '$.file', value ->> '$.collection', value ->> '$.title', value ->> '$.source',
        value ->> '$.state', value ->> '$.year' FROM json_each(${batch}) WHERE true
      ON CONFLICT(file) DO UPDATE SET title = excluded.title, source = excluded.source, state = excluded.state, year = excluded.year
      WHERE excluded.source = 'catalogue' OR file_titles.source = 'agent'`);
  }
}

try { main(); } catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}

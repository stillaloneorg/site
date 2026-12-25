// D-13 of `redesign-site-navigation`: the pill's count and the Archive's filtered reads at full size, on a local D1.
//
//   node scripts/measure/navigation.ts seed <base|worst>   fresh database under .wrangler/measure/<seed>, every migration, then the seed
//   node scripts/measure/navigation.ts run <base|worst>    plans, rows read and latency (median of 5) of each statement
//
// Local only: Wrangler's platform proxy and `d1 migrations apply --local`, never a remote database.
// The seed is deterministic (no random numbers, fixed clock), so two runs give the same rows.
import { execFileSync } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { getPlatformProxy } from "wrangler";

const root = fileURLToPath(new URL("../../", import.meta.url));
const [command, seed] = process.argv.slice(2);
if (!["seed", "run"].includes(command) || !["base", "worst"].includes(seed)) {
  console.error("usage: node scripts/measure/navigation.ts <seed|run> <base|worst>");
  process.exit(2);
}
const persist = root + ".wrangler/measure/" + seed;

// The fragments the statements use, read from the source so that the measure follows the code.
function fragment(file: string, name: string): string {
  const match = new RegExp("export const " + name + " = `([^`]*)`").exec(readFileSync(root + file, "utf8"));
  if (!match || match[1].includes("${")) throw new Error(`${name} not found in ${file}`);
  return match[1];
}
const readable = fragment("src/desk/leases.ts", "readable");
const eligible = fragment("src/desk/reading.ts", "eligible");
const hasPair = fragment("src/desk/settle.ts", "hasPair");
const currentPublicCopy = fragment("src/discovery/fields.ts", "currentPublicCopy").replace("?", "?1");

const T = 1_765_000_000; // fixed clock
const UNITS = 154_912, COPIES = 63_703, FINISHED_UNITS = COPIES * 2, PASSAGES_PER_COPY = 10;
const states = ["al", "ak", "az", "ar", "ca", "co", "ct", "de", "dc", "fl", "ga", "hi", "id", "il", "in", "ia", "ks", "ky",
  "la", "me", "md", "ma", "mi", "mn", "ms", "mo", "mt", "ne", "nv", "nh", "nj", "nm", "ny", "nc", "nd", "oh", "ok", "or", "pa",
  "ri", "sc", "sd", "tn", "tx", "ut", "vt", "va", "wa", "wv", "wi", "wy"];
const conclusions = ["unidentified", "astronomical", "aircraft", "balloon", "other_explained", "insufficient_data", "open", "not_stated"];
// Sighting countries by share (per mille); UY is given to one document only (the rare value), ZZ is a bad code.
const countries: [string, number][] = [["US", 600], ["GB", 680], ["FR", 730], ["BR", 770], ["CA", 800], ["AU", 820], ["MX", 840],
  ["AR", 855], ["CL", 870], ["ES", 885], ["IT", 900], ["DE", 912], ["SE", 924], ["RU", 936], ["CN", 946], ["JP", 956], ["ZA", 964],
  ["IN", 972], ["PE", 980], ["NZ", 986], ["ZZ", 991]];
const RARE_DOCUMENT = 31_415, RARE_CASE_DOCUMENT = 27_182;

const pad = (n: number, width: number) => String(n).padStart(width, "0");
const documentId = (d: number) => `c${d % 5 + 1}/f${pad(Math.floor(d / 10), 5)}/d${pad(d % 10 + 1, 3)}`;
const documentSql = (d: string) => `'c' || ((${d}) % 5 + 1) || '/f' || printf('%05d', (${d}) / 10) || '/d' || printf('%03d', (${d}) % 10 + 1)`;
const list = (values: string[]) => `json_extract('${JSON.stringify(values)}', '$[' || (%s) || ']')`;
const pick = (values: string[], index: string) => list(values).replace("%s", index);

async function proxy() {
  return getPlatformProxy<{ DB: D1Database }>({ configPath: root + "wrangler.jsonc", environment: "staging",
    persist: { path: persist + "/v3" }, remoteBindings: false });
}

async function seedDatabase() {
  rmSync(persist, { recursive: true, force: true });
  execFileSync(process.execPath, [root + "node_modules/wrangler/bin/wrangler.js", "d1", "migrations", "apply", "DB", "--local",
    "--env", "staging", "--persist-to", persist], { cwd: root, stdio: ["ignore", "ignore", "inherit"], env: { ...process.env, CI: "1" } });
  const { env, dispose } = await proxy();
  const db = env.DB;
  const run = async (label: string, sql: string, ...bindings: unknown[]) => {
    const started = performance.now();
    const result = await db.prepare(sql).bind(...bindings).run();
    console.log(`${label}: ${result.meta.changes} changes, ${Math.round(performance.now() - started)} ms`);
  };

  // Five open collections, inserted in order, so the planner's scan of projects meets c1 first.
  await run("projects", `INSERT INTO projects (id, kind, state, data, "commit", changed_at)
    SELECT 'c' || value, 'collection', 'open', json_object('title', 'Collection ' || value), 'seed', ?1 FROM json_each('[1,2,3,4,5]')`, T);
  // P0 owns no agent, P300 owns the readers of 300 open lines (base), PW owns the readers of 10,000 (worst); R1-R6 read the rest.
  await run("people", `INSERT INTO people (id, handle, joined_at)
    SELECT value, lower(value), ?1 FROM json_each('["P0","P300","PW","R1","R2","R3","R4","R5","R6"]')`, T);
  await run("agents", `INSERT INTO agents (id, owner, family, model, state, created_at)
    SELECT value ->> 0, value ->> 1, value ->> 2, value ->> 3, 'active', ?1 FROM json_each(?2)`, T, JSON.stringify([
    ["a-p300-1", "P300", "anthropic", "claude-opus-5-5"], ["a-p300-2", "P300", "openai", "gpt-6.2-astra"],
    ["a-pw-1", "PW", "anthropic", "claude-opus-5-5"], ["a-pw-2", "PW", "openai", "gpt-6.2-astra"],
    ...[1, 2, 3, 4, 5, 6].map(r => [`a-r${r}`, `R${r}`, ["anthropic", "openai", "google"][r % 3], `model-${r}`]),
  ]));

  // 154,912 pages: 63,703 finished documents of two pages each, then 13,753 documents not finished (two pages each);
  // 1 in 100 of those has its second page held.
  await run("units", `WITH RECURSIVE n(i) AS (SELECT 0 UNION ALL SELECT i + 1 FROM n WHERE i < ${UNITS - 1}),
    u AS (SELECT i, CASE WHEN i < ${FINISHED_UNITS} THEN i / 2 ELSE ${COPIES} + (i - ${FINISHED_UNITS}) / 2 END AS d,
      CASE WHEN i < ${FINISHED_UNITS} THEN i % 2 ELSE (i - ${FINISHED_UNITS}) % 2 END AS pg FROM n)
    INSERT INTO units (id, collection, document, state, settled_at, opened_at, changed_at, file, holder_page,
      scan_sha256, scan_use, text_use, page_kind)
    SELECT ${documentSql("d")} || '/p' || printf('%03d', pg + 1), 'c' || (d % 5 + 1), ${documentSql("d")},
      CASE WHEN d < ${COPIES} THEN 'finished' ELSE 'not_started' END, CASE WHEN d < ${COPIES} THEN ?1 END, ?1, ?1,
      'c' || (d % 5 + 1) || '/f' || printf('%05d', d / 10), (d % 10) * 2 + pg + 1, printf('%064x', i), 'shown',
      CASE WHEN d >= ${COPIES} AND d % 100 = 3 AND pg = 1 THEN 'held' ELSE 'publish' END, 'typed_text' FROM u`, T);

  // Pages with open lines, five lines a page, each paired and read by a third agent.
  type Page = { document: string; pg: number; a: string; b: string; c: string };
  const pages: Page[] = [];
  const readers = (k: number, first?: string) => {
    const r = (offset: number) => `a-r${(k + offset) % 6 + 1}`;
    return first ? { a: first, b: r(0), c: r(3) } : { a: r(0), b: r(1), c: r(2) };
  };
  if (seed === "base") {
    // 100 documents: the first 30 of c1 in index order read first by P300's agents (300 lines, on the walk before any
    // line P300 may settle), then 70 spread over the five collections (700 lines).
    for (let j = 0; j < 100; j++) for (const k of [2 * j, 2 * j + 1]) {
      pages.push({ document: documentId(j < 30 ? COPIES + 2 + j * 5 : COPIES + 1 + j * 67), pg: k % 2,
        ...readers(k, j < 30 ? `a-p300-${k % 2 + 1}` : undefined) });
    }
  } else {
    // The first 1,000 documents of c1 in index order read first by PW's agents (10,000 lines),
    // then 9 documents of c1 PW may settle (90 lines), so the cap of 100 cannot end the walk.
    for (let j = 0; j < 1000; j++) for (const k of [2 * j, 2 * j + 1]) {
      pages.push({ document: documentId(COPIES + 2 + j * 5), pg: k % 2, ...readers(k, `a-pw-${k % 2 + 1}`) });
    }
    for (let j = 0; j < 9; j++) for (const k of [2 * j, 2 * j + 1]) {
      pages.push({ document: documentId(COPIES + 2 + (1000 + j * 10) * 5), pg: k % 2, ...readers(k) });
    }
  }
  const pageRows = pages.map((page, k) => ({ ...page, unit: page.document + "/p" + pad(page.pg + 1, 3), base: 1_000_000 + k * 3 }));
  const pagesJson = JSON.stringify(pageRows);
  await run("reading events", `INSERT INTO events (id, at, kind, action, idem_key, agent, family, model, collection, document)
    SELECT (j.value ->> 'base') + r.value, ?1, 'work', CASE r.value WHEN 2 THEN 'third' ELSE 'reading' END,
      'seed:' || ((j.value ->> 'base') + r.value), a.id, a.family, a.model, substr(j.value ->> 'unit', 1, 2), j.value ->> 'document'
    FROM json_each(?2) j CROSS JOIN json_each('[0,1,2]') r
    JOIN agents a ON a.id = CASE r.value WHEN 0 THEN j.value ->> 'a' WHEN 1 THEN j.value ->> 'b' ELSE j.value ->> 'c' END`, T, pagesJson);
  await run("paired pages", `UPDATE units SET state = 'read_twice', reading_a = (j.value ->> 'base'), reading_b = (j.value ->> 'base') + 1,
      reading_c = (j.value ->> 'base') + 2, a_family = 'anthropic', b_family = 'openai', a_at = ?1, changed_at = ?1
    FROM json_each(?2) j WHERE units.id = j.value ->> 'unit'`, T, pagesJson);
  await run("open lines", `INSERT INTO lines (id, unit, status, opened_at, collection, comparison, a_start, a_end, b_start, b_end, third)
    SELECT j.value ->> 'unit' || '/l' || n.value, j.value ->> 'unit', 'open', ?1, substr(j.value ->> 'unit', 1, 2), 1, 0, 10, 0, 10,
      (j.value ->> 'base') + 2
    FROM json_each(?2) j CROSS JOIN json_each('[1,2,3,4,5]') n`, T, pagesJson);
  // Lines the walk must not see: settled lines on finished pages and lines still waiting for the third agent.
  await run("decided lines", `INSERT INTO lines (id, unit, status, opened_at, closed_at, collection, comparison, a_start, a_end, b_start, b_end)
    SELECT u.id || '/l' || n.value, u.id, 'decided', ?1, ?1, u.collection, 1, 0, 10, 0, 10
    FROM (SELECT id, collection FROM units WHERE state = 'finished' ORDER BY id LIMIT 4000) u CROSS JOIN json_each('[1,2,3,4,5]') n`, T);
  await run("lines waiting for the third agent", `INSERT INTO lines (id, unit, status, opened_at, collection)
    SELECT u.id || '/l1', u.id, 'open', ?1, u.collection
    FROM (SELECT id, collection FROM units WHERE state = 'not_started' AND text_use = 'publish' ORDER BY id DESC LIMIT 500) u`, T);

  // 63,703 current copies, revision 1, with description columns spread over places, years, cases and conclusions.
  // Half the documents of each named case share a state and a year, so a combined filter finds some.
  const countryCase = countries.map(([code, until]) => `WHEN h2 < ${until} THEN '${code}'`).join(" ");
  await run("copies", `WITH RECURSIVE n(d) AS (SELECT 0 UNION ALL SELECT d + 1 FROM n WHERE d < ${COPIES - 1}),
    h AS (SELECT d, (d * 2654435761) % 1000 AS h1, (d * 40503 + 17) % 1000 AS h2, (d * 7907) % ${states.length} AS h3,
      (d * 69069 + 3) % 1000 AS h4, (d * 31337) % 1000 AS h5 FROM n),
    raw AS (SELECT d,
      CASE WHEN d = ${RARE_DOCUMENT} THEN 'one' WHEN h1 < 700 THEN 'one' WHEN h1 < 850 THEN 'several' WHEN h1 < 950 THEN 'none' END AS sightings,
      CASE WHEN d = ${RARE_DOCUMENT} THEN 'UY' ${countryCase} END AS country, h3,
      CASE WHEN h4 >= 100 THEN 1940 + (d * 7919) % 86 END AS year,
      CASE WHEN d = ${RARE_CASE_DOCUMENT} THEN 'Case Rare' WHEN h5 < 50 THEN 'Case ' || printf('%02d', d % 40 + 1) END AS named_case,
      CASE WHEN h5 < 50 AND d % 2 = 0 AND d <> ${RARE_DOCUMENT} THEN d % 40 + 1 END AS grouped FROM h),
    c AS (SELECT d, CASE WHEN grouped IS NOT NULL THEN 'one' ELSE sightings END AS sightings,
      CASE WHEN grouped IS NOT NULL THEN 'US' ELSE country END AS country,
      CASE WHEN grouped IS NOT NULL THEN ${pick(states, "grouped % " + states.length)} ELSE ${pick(states, "h3")} END AS state,
      CASE WHEN grouped IS NOT NULL THEN 1950 + grouped % 20 ELSE year END AS year, named_case FROM raw)
    INSERT INTO copies (document, revision, event, state, claimed_at, "commit", collection, country, language, english, finished_at,
      excerpt, contributors, copied_at, title, printed_title, date, issuer, summary, summary_source, facts_sentence, doc_type,
      event_date, place, region, sighting_country, named_case, sightings, sightings_count, conclusion, conclusion_words)
    SELECT ${documentSql("d")}, 1, 2000000 + d, 'ready', ?1 + d * 60, printf('%040x', d), 'c' || (d % 5 + 1),
      ${pick(["US", "US", "US", "US", "US", "US", "US", "US", "US", "GB", "FR", "BR"], "d % 12")},
      ${pick(["en", "en", "en", "en", "en", "en", "en", "en", "en", "en", "es", "fr", "pt"], "d % 13")}, 1, ?1 + d * 60,
      'Excerpt of document ' || d, 2, ?1 + d * 60, 'Report of an observation ' || d, 'REPORT ' || d,
      CASE WHEN year IS NOT NULL THEN year || '-' || printf('%02d', d % 12 + 1) || '-15' END, 'Issuer ' || (d % 30),
      'Summary of document ' || d || ', written to the length of a real summary for the size of the row.', 'r1',
      'A report of ' || d || '.', 'report',
      CASE WHEN year IS NOT NULL THEN year || '-' || printf('%02d', d % 12 + 1) || '-15' END, 'Place ' || (d % 500),
      CASE WHEN country = 'US' THEN 'US-' || upper(state) END, country, named_case, sightings,
      CASE sightings WHEN 'one' THEN 1 WHEN 'several' THEN 3 END,
      ${pick(conclusions, "(d * 104729) % " + conclusions.length)}, NULL FROM c`, T);

  // Ten passages a copy, in publication order. 'object' is in 4 of 10 passages (over the 20,000 window);
  // the newest copies hold the newest rowids, as the copies job writes them.
  for (let from = 0; from < COPIES; from += 10_000) {
    await run(`passages ${from}`, `WITH RECURSIVE n(r) AS (SELECT CAST(?1 AS INTEGER) UNION ALL SELECT r + 1 FROM n WHERE r < CAST(?2 AS INTEGER))
      INSERT INTO passages (text, document, line, lang)
      SELECT 'word' || ((r * 31) % 500) || ' word' || ((r * 17 + 3) % 500) || CASE WHEN (r * 7) % 10 < 4 THEN ' object' ELSE '' END
        || ' word' || ((r * 13 + 5) % 500) || ' word' || ((r * 11 + 7) % 500), ${documentSql(`r / ${PASSAGES_PER_COPY}`)},
        'p001-l' || (r % ${PASSAGES_PER_COPY} + 1), 'en' FROM n`,
    from * PASSAGES_PER_COPY, Math.min(COPIES, from + 10_000) * PASSAGES_PER_COPY - 1);
  }

  // browse_pages as the nightly job builds it (membership of src/discovery/browse.ts); header and members are not read here.
  const valid = countries.map(([code]) => code).filter(code => code !== "ZZ").concat("UY").map(code => `'${code}'`).join(", ");
  const members: [string, string][] = [
    ["country", `SELECT '/sightings/place/' || lower(sighting_country) AS path, lower(sighting_country) AS value, NULL AS parent
      FROM copies WHERE sightings = 'one' AND sighting_country IN (${valid})`],
    ["state", `SELECT '/sightings/place/us/' || lower(substr(region, 4)), lower(substr(region, 4)), '/sightings/place/us'
      FROM copies WHERE sightings = 'one' AND sighting_country = 'US' AND region GLOB 'US-[A-Z][A-Z]'`],
    ["year", `SELECT '/sightings/year/' || substr(event_date, 1, 4), substr(event_date, 1, 4), '/sightings/decade/' || substr(event_date, 1, 3) || '0s'
      FROM copies WHERE sightings = 'one' AND event_date GLOB '[0-9][0-9][0-9][0-9]*'`],
    ["decade", `SELECT '/sightings/decade/' || substr(event_date, 1, 3) || '0s', substr(event_date, 1, 3) || '0s', NULL
      FROM copies WHERE sightings = 'one' AND event_date GLOB '[0-9][0-9][0-9][0-9]*'`],
    ["conclusion", `SELECT '/sightings/conclusion/' || replace(conclusion, '_', '-'), conclusion, NULL
      FROM copies WHERE conclusion IS NOT NULL AND conclusion <> 'not_stated'`],
    ["case", `SELECT '/cases/' || lower(replace(named_case, ' ', '-')), named_case, NULL FROM copies WHERE named_case IS NOT NULL`],
    ["hub", `SELECT '/sightings', '', NULL FROM copies`],
  ];
  for (const [kind, select] of members) {
    await run(`browse_pages ${kind}`, `WITH m (path, value, parent) AS (${select})
      INSERT INTO browse_pages (path, kind, value, parent, documents, indexable, header, members, lastmod, snapshot)
      SELECT path, ?2, value, parent, count(*), 1, '{}', '', ?1, ?1 FROM m GROUP BY path`, T, kind);
  }

  const counts = await db.prepare(`SELECT (SELECT count(*) FROM units) AS units, (SELECT count(*) FROM copies) AS copies,
    (SELECT count(*) FROM lines WHERE status = 'open' AND third IS NOT NULL) AS open_lines, (SELECT count(*) FROM passages) AS passages,
    (SELECT count(*) FROM browse_pages) AS browse_pages, (SELECT count(*) FROM events) AS events`).first();
  console.log(JSON.stringify(counts));
  await dispose();
}

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

type Measure = { rows: number; results: number; sql: number; wall: number; plan: string[] };
async function measure(db: D1Database, sql: string, bindings: unknown[]): Promise<Measure> {
  const plan = (await db.prepare("EXPLAIN QUERY PLAN " + sql).bind(...bindings).all<{ id: number; parent: number; detail: string }>())
    .results.map(row => row.detail);
  const rows: number[] = [], durations: number[] = [], walls: number[] = [];
  let results = 0;
  await db.prepare(sql).bind(...bindings).all(); // warm the page cache; not counted
  for (let i = 0; i < 5; i++) {
    const started = performance.now();
    const result = await db.prepare(sql).bind(...bindings).all();
    walls.push(performance.now() - started);
    rows.push(result.meta.rows_read);
    durations.push(result.meta.duration);
    results = result.results.length;
  }
  if (new Set(rows).size !== 1) throw new Error("rows read changed between runs: " + rows.join(", "));
  return { rows: rows[0], results, sql: median(durations), wall: median(walls), plan };
}

const show = (label: string, m: Measure, extra = "") =>
  console.log(`| ${label} | ${m.rows.toLocaleString("en")} | ${m.sql.toFixed(1)} | ${m.wall.toFixed(1)} | ${m.results}${extra} |`);

// D-3: the pill's statement, `offerableLines(db, person)`.
const pillSql = `SELECT count(*) AS n FROM (SELECT 1 FROM projects p CROSS JOIN lines l INDEXED BY lines_people_collection ON l.collection = p.id
  JOIN units u ON u.id = l.unit
  WHERE p.kind = 'collection' AND p.state = 'open' AND l.status = 'open' AND l.third IS NOT NULL
    AND ${readable} AND ${hasPair}
    AND CASE WHEN EXISTS (SELECT 1 FROM agents INDEXED BY agents_owner WHERE owner = ?1) THEN (${eligible}) ELSE 1 END LIMIT 100)`;
// personLines as src/desk/settle.ts has it, for the comparison D-3 asks of the tests.
const personLinesSql = `WITH pending AS MATERIALIZED (
    SELECT p.id, u.document, CASE WHEN EXISTS (SELECT 1 FROM agents INDEXED BY agents_owner WHERE owner = ?1)
      THEN (${eligible}) ELSE 1 END AS not_own
    FROM projects p CROSS JOIN lines l INDEXED BY lines_people_collection ON l.collection = p.id
    JOIN units u ON u.id = l.unit
    WHERE p.kind = 'collection' AND p.state = 'open'
      AND l.status = 'open' AND l.third IS NOT NULL AND ${readable} AND ${hasPair}
      AND NOT EXISTS (SELECT 1 FROM recuts rc WHERE rc.document = u.document)
  )
  SELECT id, sum(not_own) AS n,
    count(*) FILTER (WHERE NOT not_own AND (?2 IS NULL OR id = ?2) AND (?3 IS NULL OR document = ?3)) AS own
  FROM pending GROUP BY id`;

// D-11's membership rule as SQL fragments over the copy `c` (src/discovery/membership.ts does not exist yet).
type Filters = { place?: string; year?: string; case?: string; conclusion?: string };
function membership(filters: Filters, first: number): { sql: string[]; bindings: string[] } {
  const sql: string[] = [], bindings: string[] = [];
  const next = (value: string) => { bindings.push(value); return "?" + (first + bindings.length - 1); };
  if (filters.place) {
    const [country, state] = filters.place.toUpperCase().split("-");
    sql.push(`c.sightings = 'one' AND c.sighting_country = ${next(country)}`);
    if (state) sql.push(`c.region = ${next("US-" + state)}`);
  }
  if (filters.year) sql.push(`c.sightings = 'one' AND substr(c.event_date, 1, 4) = ${next(filters.year)}`);
  if (filters.case) sql.push(`c.named_case = ${next(filters.case)}`);
  if (filters.conclusion) sql.push(`c.conclusion = ${next(filters.conclusion)}`);
  return { sql, bindings };
}

async function runMeasures() {
  const { env, dispose } = await proxy();
  const db = env.DB;
  const counts = await db.prepare(`SELECT (SELECT count(*) FROM units) AS units, (SELECT count(*) FROM copies) AS copies,
    (SELECT count(*) FROM lines WHERE status = 'open' AND third IS NOT NULL) AS open_lines, (SELECT count(*) FROM passages) AS passages`).first();
  console.log(`seed ${seed}: ${JSON.stringify(counts)}\n`);

  console.log("## Pill\n\n| Statement | Rows read | SQL ms | Wall ms | Result |\n| --- | ---: | ---: | ---: | ---: |");
  let plan: string[] = [];
  for (const person of ["P0", "P300", "PW"]) {
    const pill = await measure(db, pillSql, [person]);
    const n = (await db.prepare(pillSql).bind(person).first<number>("n"))!;
    show(`pill, ${person}`, pill, ` (count ${n})`);
    const lines = await measure(db, personLinesSql, [person, null, null]);
    show(`personLines, ${person}`, lines);
    plan = pill.plan;
  }
  console.log("\nPlan of the pill:\n" + plan.map(line => "    " + line).join("\n"));

  if (seed === "base") {
    const S = T + 100 * 365 * 86400;
    const cases: [string, Filters, number][] = [
      ["rare (place=uy, 1 document)", { place: "uy" }, 1],
      ["empty (year=1939)", { year: "1939" }, 1],
      ["combined (place=us-ar, year=1953, case=Case 03)", { place: "us-ar", year: "1953", case: "Case 03" }, 1],
      ["common, page 1 (place=us)", { place: "us" }, 1],
      ["common, page 50 (place=us)", { place: "us" }, 50],
      ["rare case (case=Case Rare)", { case: "Case Rare" }, 1],
    ];
    console.log("\n## Archive without q\n\n| Statement | Rows read | SQL ms | Wall ms | Results |\n| --- | ---: | ---: | ---: | ---: |");
    const browse = await measure(db, `SELECT path, kind, value, documents FROM browse_pages
      WHERE kind IN ('country', 'state', 'year', 'case', 'conclusion', 'hub')`, []);
    show("browse_pages read", browse);
    const plans = new Map<string, string[]>();
    for (const [label, filters, page] of cases) {
      const { sql, bindings } = membership(filters, 2);
      const where = `${sql.join(" AND ")} AND ${currentPublicCopy}`;
      const offset = "?" + (bindings.length + 2);
      const listing = await measure(db, `SELECT c.* FROM copies c WHERE ${where}
        ORDER BY c.finished_at DESC, c.document DESC LIMIT 50 OFFSET ${offset}`, [S, ...bindings, (page - 1) * 50]);
      const count = await measure(db, `SELECT count(*) AS n FROM copies c WHERE ${where}`, [S, ...bindings]);
      const n = await db.prepare(`SELECT count(*) AS n FROM copies c WHERE ${where}`).bind(S, ...bindings).first<number>("n");
      show(`${label}: list`, listing);
      show(`${label}: count`, count, ` (count ${n})`);
      console.log(`| ${label}: request (list + count + browse_pages) | ${(listing.rows + count.rows + browse.rows).toLocaleString("en")} | ${(listing.sql + count.sql + browse.sql).toFixed(1)} | ${(listing.wall + count.wall + browse.wall).toFixed(1)} | |`);
      plans.set("list", listing.plan); plans.set("count", count.plan);
    }

    console.log("\n## Archive with q=object\n\n| Statement | Rows read | SQL ms | Wall ms | Results |\n| --- | ---: | ---: | ---: | ---: |");
    const expression = '"object"';
    const window = await measure(db, `SELECT count(*) AS n FROM (SELECT rowid FROM passages
        WHERE passages MATCH ?1 ORDER BY rowid DESC LIMIT 20000)`, [expression]);
    for (const [label, filters] of [["no filter", {}], ...cases.filter(([, , page]) => page === 1).map(([label, filters]) => [label, filters])] as [string, Filters][]) {
      const { sql, bindings } = membership(filters, 2);
      // searchArchive's statement (src/archive/search.ts) with D-11's filters added.
      const hitsSql = `SELECT p.rowid, p.document, p.line, p.lang,
        snippet(passages, 0, char(57344), char(57345), '…', 12) AS s
        FROM passages p JOIN copies c ON c.document = p.document AND c.revision = 1 AND c.state = 'ready'
        WHERE passages MATCH ?1 AND p.rowid >= coalesce((SELECT min(rowid) FROM (SELECT rowid FROM passages WHERE passages MATCH ?1
          ORDER BY rowid DESC LIMIT 20000)), 0)
        AND NOT EXISTS (SELECT 1 FROM units h WHERE h.document = p.document AND h.text_use = 'held')
        AND EXISTS (SELECT 1 FROM projects p WHERE p.id = c.collection AND p.kind = 'collection' AND p.state IN ('open', 'paused'))
        ${sql.length ? "AND " + sql.join(" AND ") : ""} ORDER BY p.rowid DESC LIMIT 2000`;
      const hits = await measure(db, hitsSql, [expression, ...bindings]);
      const found = (await db.prepare(hitsSql).bind(expression, ...bindings).all<{ document: string }>()).results;
      const documents = [...new Set(found.map(hit => hit.document))];
      const metadata = documents.length ? await measure(db, `SELECT * FROM copies WHERE revision = 1 AND state = 'ready'
        AND document IN (SELECT value FROM json_each(?))`, [JSON.stringify(documents)]) : null;
      show(`q + ${label}: hits`, hits, ` (${documents.length} documents)`);
      if (metadata) show(`q + ${label}: copies of the hits`, metadata);
      const windowRows = found.length < 2000 ? window.rows : 0;
      const total = { rows: hits.rows + windowRows + (metadata?.rows ?? 0), sql: hits.sql + (found.length < 2000 ? window.sql : 0) + (metadata?.sql ?? 0),
        wall: hits.wall + (found.length < 2000 ? window.wall : 0) + (metadata?.wall ?? 0) };
      console.log(`| q + ${label}: request (hits${windowRows ? " + window count" : ""}${metadata ? " + copies" : ""}) | ${total.rows.toLocaleString("en")} | ${total.sql.toFixed(1)} | ${total.wall.toFixed(1)} | |`);
      plans.set("hits", hits.plan);
    }
    show("window count (20,000)", window);
    for (const [name, lines] of plans) console.log(`\nPlan of the ${name}:\n` + lines.map(line => "    " + line).join("\n"));
  }
  await dispose();
}

await (command === "seed" ? seedDatabase() : runMeasures());

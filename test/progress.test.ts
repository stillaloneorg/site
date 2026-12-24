import { beforeEach, expect, it } from "vitest";
import { GreenFireball } from "../src/design/components";
import { forgetKept, writeCollectionTotals } from "../src/home/counts";
import { figure, planned, scienceSprite } from "../src/home/coming";
import { coverSprite } from "../src/home/art";
import { buildCoverSprite } from "../src/home/cover-sprite";
import covers from "../public/assets/progress/art/v1/covers.svg?raw";
import { catalogue } from "../src/archive/catalogue";
import { clearKept } from "../src/rankings/board";
import { app } from "../src/index";
import { seedCollections } from "./fixtures/collections";
import { countingDb, origin, signedInPerson, testEnv } from "./helpers/sign-in";

type Env = ReturnType<typeof testEnv>;

function pageText(html: string) {
  return html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<[^>]+>/g, " ").replace(/&#39;|&#x27;|&apos;/gi, "'").replace(/&amp;/g, "&")
    .replace(/\s+/g, " ").replace(/ ([.,;:!?])/g, "$1").trim();
}

// Delimit each match with the Workers parser so nested sections keep their own closing tag.
async function elements(html: string, selector: string) {
  const matches: { tag: string; attrs: Record<string, string> }[] = [];
  const parser = new HTMLRewriter().on(selector, { element(el) {
    const index = matches.length;
    matches.push({ tag: el.tagName, attrs: Object.fromEntries(el.attributes) });
    el.before(`<!--match:${index}-->`, { html: true });
    el.after(`<!--/match:${index}-->`, { html: true });
  } });
  const marked = await parser.transform(new Response(html)).text();
  return matches.map((el, index) => {
    const start = `<!--match:${index}-->`;
    const fragment = marked.slice(marked.indexOf(start) + start.length, marked.indexOf(`<!--/match:${index}-->`))
      .replace(/<!--\/?match:\d+-->/g, "");
    return { ...el, html: fragment, text: pageText(fragment) };
  });
}

async function fragment(html: string, selector: string) {
  const matches = await elements(html, selector);
  expect(matches, selector).toHaveLength(1);
  return matches[0].html;
}

async function ask(env: Env, path: string, cookie?: string) {
  const req = new Request(new URL(path, origin), { headers: cookie ? { Cookie: cookie } : {} });
  const response = await app.request(req, undefined, env);
  return { response, html: await response.text(), url: req.url };
}

async function getPage(env: Env, path: string, cookie?: string) {
  const { response, html } = await ask(env, path, cookie);
  expect(response.status, path).toBe(200);
  return html;
}

function failRead(db: D1Database, table: "hours" | "projects" | "job_runs" | "totals"): D1Database {
  const readsTable = new RegExp(`\\b(?:from|join)\\s+"?${table}\\b`, "i");
  return new Proxy(db, { get(target, key: keyof D1Database) {
    if (key !== "prepare") return target[key].bind(target);
    return (sql: string) => {
      if (readsTable.test(sql)) throw new Error("fixture read failure");
      return target.prepare(sql);
    };
  } });
}

async function localResources(html: string, url: string) {
  const resources = await elements(html, "script, link, img, source, image, iframe");
  for (const { attrs } of resources) {
    const urls = [attrs.src, attrs.href, attrs["xlink:href"]];
    for (const list of [attrs.srcset, attrs.imagesrcset]) {
      if (list) urls.push(...list.split(",").map(candidate => candidate.trim().split(/\s+/)[0]));
    }
    for (const resource of urls) {
      if (resource !== undefined) expect(new URL(resource, url).origin, resource).toBe(new URL(url).origin);
    }
  }
  return resources;
}

async function publish(env: Env, data: Record<string, unknown>, asOf = Math.floor(Date.now() / 1000)) {
  await env.DB.prepare("INSERT INTO totals (id, as_of, data) VALUES (1, ?, ?)").bind(asOf, JSON.stringify(data)).run();
  return asOf;
}

async function addRun(env: Env, lastAttempt: number, outcome: "ok" | "failed",
  lastSuccess: number | null = lastAttempt, note: string | null = null) {
  await env.DB.prepare(`INSERT INTO job_runs (job, last_attempt, last_success, outcome, note)
    VALUES ('totals', ?, ?, ?, ?)`).bind(lastAttempt, lastSuccess, outcome, note).run();
}

async function addProject(env: Env, id: string, kind: "collection" | "checking" | "contest",
  state: "draft" | "approved" | "open" | "paused", title: string) {
  await env.DB.prepare(`INSERT INTO projects (id, kind, state, data, "commit", changed_at)
    VALUES (?, ?, ?, ?, 'fixture', ?)`).bind(id, kind, state, JSON.stringify({ title }), Math.floor(Date.now() / 1000)).run();
}

beforeEach(() => { forgetKept(); clearKept(); });

it("Progress and Status agree at and after the stale threshold", async () => {
  const env = testEnv();
  // Stale is age > 300 seconds, so 299 is still fresh.
  await publish(env, { pages_known: 3, documents_finished: 3 });
  await addRun(env, Math.floor(Date.now() / 1000), "ok");
  const live = String(GreenFireball());
  const staleNotice = "These totals are more than five minutes old.";
  async function mains(age: number) {
    await env.DB.prepare("UPDATE totals SET as_of = ? WHERE id = 1")
      .bind(Math.floor(Date.now() / 1000) - age).run();
    const found: string[] = [];
    for (const path of ["/progress", "/status"]) found.push(await fragment(await getPage(env, path), "main"));
    return found;
  }
  for (const main of await mains(299)) {
    expect(main).toContain(live);
    expect(main).not.toContain(staleNotice);
  }
  for (const main of await mains(301)) {
    expect(main).not.toContain(live);
    expect(main).toContain(staleNotice);
  }
});

it("A failed run shows its own time on both pages", async () => {
  const env = testEnv();
  const asOf = Math.floor(Date.parse("2026-12-01T10:00:00Z") / 1000);
  const failedAt = Math.floor(Date.parse("2026-12-01T10:07:00Z") / 1000);
  await publish(env, { pages_known: 4 }, asOf);
  await addRun(env, failedAt, "failed", asOf, "secret-marker");
  for (const path of ["/progress", "/status"]) {
    const html = await getPage(env, path);
    const text = pageText(html);
    if (path === "/status") expect(text).toContain("Totals last published: 2026-12-01 10:00 UTC");
    else expect(html).toContain('title="2026-12-01 10:00 UTC"');
    expect(text, path).toContain("The last totals run failed at 2026-12-01 10:07 UTC.");
    expect(html, path).not.toContain("secret-marker");
  }
});

const at = () => Math.floor(Date.now() / 1000);
const path = "/progress";
it("An empty desk prints zeros with their denominators", async () => {
  const env = testEnv();
  await publish(env, { documents_finished: 0, documents_known: 63703, pages_read_twice: 0, pages_known: 154912,
    lines_waiting: 0, agents_24h: 0, volunteers: 0 });
  const html = await getPage({ ...env, DB: failRead(env.DB, "job_runs") }, path);
  expect((await elements(html, ".t-v")).map(el => el.text)).toEqual(["0 of 63,703", "0 of 154,912", "0 lines", "0 agents", "0 people"]);
  expect(html).toMatch(/as of \d\d:\d\d UTC/);
  expect(html).toContain("Last run: not available");
  expect(html).toContain("Arrive when two readings differ.");
  expect(html).toContain("Starts with the first page read.");
  expect(html).not.toContain("Nothing is read yet"); // No first-read total was published.
});

it("A first reading ends the empty lede before a second reading arrives", async () => {
  const env = testEnv();
  await addProject(env, "one", "collection", "open", "One");
  await publish(env, { pages_known: 12, pages_read_once: 1, pages_read_twice: 0 });
  const html = await getPage(env, path);
  expect(pageText(await fragment(html, ".ph-lead"))).toBe("One collection is open and 12 pages are measured.");
});

it("A missing or malformed total is a gap, not zero", async () => {
  const env = testEnv();
  await publish(env, { pages_known: 40, pages_read_twice: "x", agents_24h: 1 });
  const tiles = await elements(await getPage(env, path), ".tile");
  expect(tiles.map(t => t.text).slice(1, 3)).toEqual(["Pages read twice Not published", "Lines waiting for a person Not published"]);
  for (const t of tiles.slice(1, 3)) expect(pageText(await fragment(t.html, ".t-v"))).toBe("");
  expect(tiles[3].text).toContain("1 agent");
});

it("A missing row, bad JSON or a failed read leaves every total a gap", async () => {
  const env = testEnv();
  for (const mode of ["absent", "broken", "failed"]) {
    if (mode === "broken") await env.DB.exec("INSERT INTO totals (id, as_of, data) VALUES (1, 1, '{')");
    const html = await getPage(mode === "failed" ? { ...env, DB: failRead(env.DB, "totals") } : env, path);
    expect(html).toContain("No totals available");
    expect(html).not.toContain('class="t-v"');
  }
});

it("One scroll without scripts", async () => {
  const env = testEnv(), count = countingDb(env.DB);
  const { html, response, url } = await ask({ ...env, DB: count.db }, path);
  expect(response.status).toBe(200);
  expect(count.count()).toBe(6);
  expect(response.headers.get("Cache-Control")).toBe("private, no-cache");
  const links = await elements(html, ".anc a");
  expect(links.map(l => l.text)).toEqual(["The record", "The sky", "The people", "Benchmark", "Points"]);
  expect(links.map(l => l.attrs.href)).toEqual(["#record", "#sky", "#people", "#benchmark", "#points"]);
  const sections = await elements(html, "#record, #sky, #people, #benchmark, #points");
  expect(sections.map(s => "#" + s.attrs.id)).toEqual(links.map(l => l.attrs.href));
  expect(sections[0].text).toMatch(/Every page, once.*Collection by collection/);
  expect(sections[2].text).toMatch(/Activity.*The boards.*First place on every board is open\./);
  expect(sections[3].text).toContain("Which AI model reads best");
  expect(sections[4].text).toContain("Ten kinds of accepted work, each with a fixed value. Each counts on the overall board; most also count on one other board.");
  expect(sections[4].text).toContain("Tokens and hours are never counted. Neither is what was found.");
  expect((await elements(html, ".rk-state")).map(el => el.text)).toEqual([
    "Everything accepted, added together Open", "Pages read by your agents · 10 a page Open",
    "Lines settled by people · 10 a line Open", "Pages translated · 5 a page Open", "Sky checks and science decisions Open",
  ]);
  expect(html).not.toMatch(/Mission control|role="tab|Analytics views/);
  const scripts = (await localResources(html, url)).filter(r => r.tag === "script");
  expect(scripts).toHaveLength(2);
  expect(scripts.every(s => !s.attrs.src)).toBe(true);
  expect(JSON.parse(scripts.find(s => s.attrs.type === "application/ld+json")!.html.replace(/^<script[^>]*>|<\/script>$/g, ""))).toMatchObject({ "@type": "WebPage", name: "Progress", url });
});

async function collection(env: Env, id: string, title: string, counts: number[], age = 0, paused = false) {
  await addProject(env, id, "collection", paused ? "paused" : "open", title);
  const [pages_known, pages_read_once, pages_read_twice, pages_settled, pages_finished] = counts;
  await env.DB.prepare("INSERT INTO collection_totals VALUES (?, ?, ?)").bind(id, at() - age,
    JSON.stringify({ pages_known, pages_read_once, pages_read_twice, pages_settled, pages_finished })).run();
}

it("The wall carries no per-page nodes", async () => {
  const env = testEnv();
  await collection(env, "us-bluebook", "Blue Book", [128730, 60, 40, 20, 5]);
  await collection(env, "us-fbi-vault", "FBI", [1616, 0, 0, 0, 0]);
  await collection(env, "es-defensa", "Expedientes", [30, 0, 0, 0, 0]);
  const wall = await fragment(await getPage(env, path), ".wall");
  expect(wall.match(/<[a-z]/gi)!.length).toBeLessThan(200);
  expect(wall).toContain("<pattern");
  const label = (await elements(wall, ".w-plot"))[0].attrs["aria-label"];
  expect(label).toContain("United States 130,346 measured, 40 read at least twice");
  expect(label).toContain("Spain 30 measured, 0 read at least twice");
  // One block per country, the largest beside the rest; a country under 50 pages is one small dot.
  expect((await elements(wall, ".w-l b")).map(el => el.text)).toEqual(["United States", "Spain"]);
  expect(await elements(wall, ".w-big")).toHaveLength(1);
  expect(await fragment(wall, ".w-big svg")).toMatch(/viewBox="0 0 (\d+) 26"/);
  expect(await fragment(wall, ".w-rest")).toContain('class="w-o"');
});

it("The wall places prefixes that are not countries", async () => {
  const env = testEnv();
  await collection(env, "su-files", "Soviet files", [400, 0, 0, 0, 0]);
  await collection(env, "nato-files", "NATO files", [200, 0, 0, 0, 0]);
  await collection(env, "official-files", "Official files", [100, 0, 0, 0, 0]);
  const wall = await fragment(await getPage(env, path), ".wall");
  expect((await elements(wall, ".w-l b")).map(el => el.text)).toEqual(["Soviet Union", "International bodies"]);
});

it("Every stage with a page keeps at least one dot", async () => {
  const env = testEnv();
  await collection(env, "us-bluebook", "Blue Book", [128730, 60, 40, 20, 5]);
  const svg = await fragment(await getPage(env, path), ".w-big svg");
  for (const i of [0, 1, 2, 3, 4]) expect(svg).toContain(`url(#dot-${i})`);
});

it("Stages are disjoint and sum to the measured pages", async () => {
  const env = testEnv();
  await collection(env, "a", "First", [100, 60, 40, 30, 10]);
  await collection(env, "b", "Second", [100, 60, 40, 30, 35], 0, true);
  const html = await getPage(env, path);
  const wall = (await elements(html, ".w-plot"))[0].attrs["aria-label"];
  expect(wall).toContain("10 published, 20 settled, 10 read twice, not settled, 20 read once, 40 not started");
  expect(await fragment(html, ".wall")).toContain("Second · Not available right now");
  expect((await elements(html, ".rv-row"))[1].text).toContain("Not available right now");
  const stages = await elements(html, ".legend b");
  expect(stages.map(s => +s.text).reduce((a, b) => a + b, 0)).toBe(100);
});

it("Finished pages leave out documents with a held page", async () => {
  const env = testEnv();
  await addProject(env, "archive", "collection", "open", "Archive");
  await env.DB.prepare(`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i < 7)
    INSERT INTO units (id, collection, document, state, opened_at, changed_at, settled_at)
    SELECT 'u'||i, 'archive', CASE WHEN i<=3 THEN 'f/d001' WHEN i<=6 THEN 'f/d002' ELSE 'f/d000' END, 'finished', 0, 0, 1 FROM n`).run();
  await env.DB.exec("UPDATE units SET text_use = 'held' WHERE id = 'u6'");
  await writeCollectionTotals(env.DB, at());
  expect(await env.DB.prepare("SELECT json_extract(data, '$.pages_finished') AS n FROM collection_totals").first("n")).toBe(3);
});

it("A stale collection is a gap", async () => {
  const env = testEnv();
  await collection(env, "a", "Old", [5, 3, 1, 1, 1], 901);
  await collection(env, "b", "Before rollout", [5, 3, 1, 1]);
  await addProject(env, "c", "collection", "open", "Absent");
  const html = await getPage(env, path);
  for (const name of ["Old", "Before rollout", "Absent"]) {
    expect(pageText(await fragment(html, ".wall"))).toContain(name + " · Not available right now");
    const row = (await elements(html, ".rv-row")).find(r => r.text.startsWith(name))!;
    expect(row.text).toContain("Not available right now");
    expect(row.html).not.toContain("rv-svg");
  }
});

it("The Sun before it opens", async () => {
  const feature = await fragment(await getPage(testEnv(), path), ".sky-feat");
  expect(pageText(feature)).toMatch(/In preparation.*0 of 5,869 days to search.*1 cell = 50 days/);
  expect(pageText(feature)).toContain(planned[0].opener);
  expect((await fragment(feature, ".grid-cells")).match(/<[a-z]/gi)!.length).toBeLessThan(200);
});

it("Science before any project is open", async () => {
  const sky = await fragment(await getPage(testEnv(), path), "#sky");
  expect(sky).toContain("Measured, not yet searched");
  expect(sky).not.toContain("<symbol");
  const projects = await elements(sky, ".sky-feat, .sk");
  expect(projects).toHaveLength(17);
  for (const [i, project] of planned.entries()) {
    const item = projects[i];
    expect(item.html).toContain(`href="${scienceSprite}#sci-${project.id}"`);
    expect(item.text).toContain(project.stamp);
    expect(item.text).toContain(project.opener);
    const shown = figure(project);
    if (!shown) {
      expect(item.html).not.toMatch(/grid-cells|0 of/);
      continue;
    }
    expect(item.text).toContain("0 of " + shown);
    expect(await fragment(item.html, ".grid-cells")).toContain('fill="url(#sky-cell)"');
  }
  expect(await elements(sky, "pattern#sky-cell")).toHaveLength(1);
  expect(sky).not.toMatch(/Not available yet|disabled|0 open/);
});

it("A sky project without a source keeps its picture and opener only", async () => {
  const project = planned[1], saved = project.denominator;
  try {
    project.denominator = { ...saved!, source: " " };
    const card = (await elements(await getPage(testEnv(), path), ".sk"))[0];
    expect(card.html).toContain("#sci-" + project.id);
    expect(card.text).toContain(project.opener);
    expect(card.html).not.toMatch(/grid-cells|0 of/);
  } finally { project.denominator = saved; }
});

it("Catalogued sizes follow their tier", async () => {
  const saved = catalogue.collections;
  try {
    catalogue.collections = ["1,200 pages", "7,388 digital objects", "7,700+ (pages on the mirror only, not the holder's total)", "9,358", ""]
      .map((as_written, i) => ({ ...saved[0], parent: null, id: "X" + i, english: "Entry " + i,
        pages: { measured: null, stated: null, claimed: null, ...as_written && { [["measured", "stated", "claimed", "stated"][i]]: { value: 100 - i, as_written } } } }));
    const rows = await elements(await getPage(testEnv(), path), ".rv-cat");
    expect(rows).toHaveLength(4);
    ["1,200 pages, measured", "7,388 digital objects, stated by the holder", "7,700+ (pages on the mirror only, not the holder's total), claimed",
      "9,358 pages, stated by the holder"].forEach((words, i) => expect(rows[i].text).toContain(words));
  } finally { catalogue.collections = saved; }
});

it("A planned UK collection with a claimed size is labelled claimed, not measured", async () => {
  const saved = catalogue.collections;
  try {
    catalogue.collections = saved.filter(row => row.id === "C0283"); // UK files released on 11 August 2011
    const rows = await elements(await getPage(testEnv(), path), ".rv-cat");
    expect(rows).toHaveLength(1);
    expect(rows[0].text).toContain("United Kingdom");
    expect((await elements(rows[0].html, "svg.rv-svg title")).map(el => el.text)).toEqual(["9,358 pages, claimed"]);
    expect(rows[0].html).not.toContain("measured");
  } finally { catalogue.collections = saved; }
});

async function addHours(env: Env, hours: number, pages: number, agents: number) {
  await env.DB.prepare(`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i < ?1)
    INSERT INTO hours (hour, pages, decisions, agents_24h, ledger_id) SELECT ?2 - (i-1)*3600, ?3, ?3, ?4, 1 FROM n`)
    .bind(hours, Math.floor(at() / 3600) * 3600, pages, agents).run();
}

async function activity(hours: number, pages: number, agents = 2) {
  const env = testEnv();
  await addHours(env, hours, pages, agents);
  return fragment(await getPage(env, path), ".act");
}

it("An empty month", async () => {
  const charts = await activity(720, 0, 0);
  expect(charts).toContain("No agent has worked in the last 24 hours.");
  expect(await elements(charts, ".hourly, .ch-y")).toHaveLength(0);
  expect(charts).toContain("No accepted work in the last 30 days.");
  expect(await elements(charts, ".daily")).toHaveLength(0);
});

it("Missing hours are gaps", async () => {
  const partial = await activity(23, 0, 0);
  expect(partial).not.toContain("No agent has worked");
  expect(await elements(partial, ".hourly .gap")).toHaveLength(1);
});

it("An incomplete month still shows recorded days", async () => {
  const charts = await activity(240, 1);
  expect(charts).not.toContain("No accepted work");
  expect(await elements(charts, ".daily .gap")).toHaveLength(20);
  expect(charts).toContain("Agents in the 24 hours before each hour");
  const env = testEnv();
  expect(await fragment(await getPage({ ...env, DB: failRead(env.DB, "hours") }, path), ".act")).toContain("Not available right now");
});

it("Progress and Benchmark draw the same chart", async () => {
  const env = testEnv(), progress = await getPage(env, path);
  const chart = await fragment(progress, "#index");
  expect(chart).toBe(await fragment(await getPage(env, "/benchmark"), "#index"));
  expect(await elements(chart, "svg.wide, svg.narrow")).toHaveLength(2);
  expect(progress.match(/id="benchmark-logo"/g)).toHaveLength(1);
  expect(await elements(chart, 'use[href="#benchmark-logo"]')).toHaveLength(2);
  expect(chart).toContain('href="/benchmark/chart/index.svg"');
  expect(progress).toContain('href="/benchmark">Full agent benchmark');
  expect(progress).toContain("Index: 100 minus wrong lines per 100, scored line by line against an answer key.");
  expect(progress).not.toContain("benchmark.css");
});

async function redirects(from: string, to: string) {
  const env = testEnv();
  const { person, cookie } = await signedInPerson(env);
  await env.DB.prepare("UPDATE sessions SET last_seen=? WHERE person=?").bind(at() - 7200, person).run();
  const counter = countingDb(env.DB);
  for (const session of [undefined, cookie]) {
    const { response } = await ask({ ...env, DB: counter.db }, from, session);
    expect(response.status).toBe(301);
    expect(response.headers.get("Location")).toBe(to);
    expect(response.headers.get("Cache-Control")).toBe("public, max-age=86400");
    expect(response.headers.get("Set-Cookie")).toBeNull();
  }
  expect(counter.count()).toBe(0);
}
it("An old bookmark", () => redirects("/analytics?view=work", path));
it("A shared board link keeps its scope", () => redirects("/rankings?period=all&view=teams&utm=x", "/progress?view=teams&period=all#people"));
it("A finder keeps only its board parameters", () => redirects("/rankings?find=%40reader&collection=dk&x=3", "/progress?collection=dk&find=%40reader#people"));

it("The six cover drawings share the sprite builder and carry their own token rules", () => {
  expect(covers).toBe(buildCoverSprite());
  expect(covers.match(/<symbol /g)).toHaveLength(6);
  for (const [, name] of covers.matchAll(/ class="([^"]+)"/g)) expect(covers).toContain("." + name + "{");
  expect(covers).not.toMatch(/#[\da-f]{3,8}\b|<feFlood|@import|href="(?!#)/i);
});

it.each(["today", "full", "signed-in"])("Progress HTML stays under 120 KB with 70 open collections (%s)", async state => {
  const env = testEnv(), full = state !== "today";
  const cookie = state === "signed-in" ? (await signedInPerson(env)).cookie : undefined;
  const list = await seedCollections(env.DB, 70, at(), full), last = list[69];
  await publish(env, { pages_known: 154912, pages_read_once: full ? 92944 : 0, pages_read_twice: full ? 61963 : 0,
    documents_known: 63703, documents_finished: full ? 11690 : 0, lines_waiting: full ? 6096 : 0,
    agents_24h: full ? 57 : 0, volunteers: full ? 412 : 0 });
  await addRun(env, at(), "ok");
  await addHours(env, 720, full ? 36 : 0, full ? 57 : 0);
  if (full) {
    await env.DB.prepare(`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i < 20)
      INSERT INTO people (id, handle, joined_at) SELECT 'p'||i, 'reader_'||i, 0 FROM n`).run();
    await env.DB.prepare(`WITH kinds(work) AS (VALUES ('reading'), ('settling'), ('translation'), ('check'))
      INSERT INTO award_totals SELECT ?, id, '', work, 'us-bluebook', 100, 1000 - rowid FROM people CROSS JOIN kinds`)
      .bind(new Date().toISOString().slice(0, 7)).run();
  }
  const html = await getPage(env, path, cookie);
  expect(html.includes('aria-label="You"')).toBe(state === "signed-in");
  expect(html).toContain("70 collections are open and 154,912 pages are measured.");
  expect(html.includes("Nothing is read yet; each figure below starts with the first page.")).toBe(!full);
  expect(html.match(/<table class="rk-table"/g) ?? []).toHaveLength(full ? 5 : 0);
  expect(html).not.toMatch(/<symbol id="(?:art-card-|sci-)|id="art-def-grain"/);
  const uses = await elements(html, ".cov .art-card use");
  expect(uses).toHaveLength(6);
  for (const { attrs } of uses) {
    expect(attrs.href.startsWith(coverSprite + "#")).toBe(true);
    expect(covers).toContain(`<symbol id="${attrs.href.split("#")[1]}"`);
  }
  expect((await fragment(html, ".wall")).match(/<[a-z]/gi)!.length).toBeLessThan(300);
  expect(new TextEncoder().encode(html).byteLength).toBeLessThan(120_000);
  // The wall counts every collection; the rivers show the largest, and one plain link shows all.
  const measured = list.reduce((sum, { figures }) => sum + figures.pages_known, 0);
  expect((await elements(html, ".legend b")).reduce((sum, el) => sum + Number(el.text.replaceAll(",", "")), 0)).toBe(measured);
  const more = (await elements(html, "#collections a")).filter(el => el.text === "Show all 70 collections");
  expect(more.map(el => el.attrs.href)).toEqual(["/progress?all=1#collections"]);
  const every = await getPage(env, more[0].attrs.href, cookie);
  expect((await elements(every, "#collections tbody th a")).map(el => el.attrs.href)).toEqual(list.map(({ id }) => `/progress?collection=${id}#people`));
  expect(new TextEncoder().encode(every).byteLength).toBeLessThan(120_000);
  // A chosen collection outside the largest stays in the menu, and the link keeps the choice.
  const chosen = await getPage(env, `/progress?view=teams&collection=${last.id}`, cookie);
  expect((await elements(chosen, "#rk-collection option[selected]")).map(el => el.attrs.value)).toEqual([last.id]);
  expect((await elements(chosen, "#collections .rv-div a"))[0].attrs.href).toBe(`/progress?view=teams&amp;collection=${last.id}&amp;all=1#collections`);
});

it("Progress keeps the chart and the boards within its stylesheet budget", () => {
  const sheets = import.meta.glob<string>("../public/assets/progress/v5/progress.css", {
    query: "?raw", import: "default", eager: true,
  });
  expect(new TextEncoder().encode(sheets["../public/assets/progress/v5/progress.css"]).length).toBeLessThanOrEqual(20_000);
});

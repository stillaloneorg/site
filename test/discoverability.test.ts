import { Hono } from "hono";
import { createExecutionContext, createScheduledController, waitOnExecutionContext } from "cloudflare:test";
import { beforeEach, describe, expect, it, vi } from "vitest";
import data from "../src/benchmark/data.json";
import archiveCases from "../src/archive/cases.json";
import { csvField, type Row } from "../src/benchmark/page";
import { indexing, indexingRules, robotsFor } from "../src/discovery/indexing";
import { descriptions } from "../src/discovery/site";
import worker, { app } from "../src/index";
import { rebuildBrowsePages } from "../src/discovery/browse";
import { runDiscovery } from "../src/discovery/job";
import { caseSlug, conclusionPath, countryName, usStates } from "../src/discovery/places";
import type { DescriptionRow } from "../src/discovery/fields";
import { runJob } from "../src/desk/jobs";
import { db, rows } from "./desk-fixtures";
import wranglerSource from "../wrangler.jsonc?raw";
import { origin, testEnv } from "./helpers/sign-in";

function decodeHtml(value: string): string {
  const entities: Record<string, string> = { "&#39;": "'", "&quot;": '"', "&amp;": "&", "&lt;": "<", "&gt;": ">" };
  return value.replace(/&#39;|&quot;|&amp;|&lt;|&gt;/g, entity => entities[entity]);
}

async function elements(html: string, selector: string) {
  const matches: { attrs: Record<string, string>; text: string }[] = [];
  await new HTMLRewriter().on(selector, {
    element(el) { matches.push({ attrs: Object.fromEntries(el.attributes), text: "" }); },
    text(chunk) { matches[matches.length - 1].text += chunk.text; },
  }).transform(new Response(html)).text();
  return matches.map(({ attrs, text }) => ({
    attrs: Object.fromEntries(Object.entries(attrs).map(([name, value]) => [name, decodeHtml(value)])),
    text: decodeHtml(text),
  }));
}

function structured(html: string) {
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  expect(blocks).toHaveLength(1);
  return JSON.parse(blocks[0][1]);
}

const officialAccounts = [
  "https://github.com/stillaloneorg", "https://x.com/stillaloneorg", "https://www.youtube.com/@stillaloneorg",
  "https://www.patreon.com/cw/stillaloneorg", "https://buymeacoffee.com/stillaloneorg",
];

describe("Site discoverability", () => {
  // Mutation: src/discovery/indexing.ts robotsFor returns null for a noindex rule or accepts a second query parameter.
  it("Production headers follow the indexing table and query rules", async () => {
    const env = { ...testEnv(), ENVIRONMENT: "production" as const };
    for (const path of ["/review", "/dashboard", "/l/abc", "/pair/approve", "/desk/jobs", "/agents/x", "/disputes/r1", "/status", "/practice",
      "/work?q=Levelland", "/archive?q=x"]) {
      const response = await app.request(origin + path, undefined, env);
      expect(response.headers.get("X-Robots-Tag"), path).toBe("noindex");
    }
    for (const path of ["/", "/about", "/docs", "/work", "/rankings", "/benchmark", "/logo.svg", "/archive"]) {
      const response = await app.request(origin + path, undefined, env);
      expect(response.headers.get("X-Robots-Tag"), path).toBeNull();
    }
    const privatePaths = ["/practice", "/review", "/analytics", "/status", "/dashboard", "/agent-setup", "/account", "/sign-in",
      "/sign-up", "/sign-out", "/sign-out-everywhere", "/l", "/pair", "/auth", "/agents", "/desk", "/health", "/join", "/disputes", "/_gallery"];
    expect(indexingRules.filter(rule => rule.indexing === "noindex").map(rule => rule.path)).toEqual(privatePaths);
    for (const path of privatePaths) expect(robotsFor(path, ""), path).toBe("noindex");
    for (const path of ["/review", "/account", "/sign-in", "/l", "/pair", "/auth", "/agents", "/desk", "/join", "/disputes"]) {
      expect(robotsFor(path + "/child", ""), path).toBe("noindex");
      expect(robotsFor(path + "-help", ""), path).toBeNull();
      expect(robotsFor(path, "?page=2"), path).toBe("noindex");
    }
    for (const path of ["/sightings/place/us", "/cases/example"]) {
      expect(robotsFor(path, "?page=2")).toBeNull();
      for (const query of ["?decade=1950s", "?page=2&decade=1950s", "?page=2&page=3"]) {
        expect(robotsFor(path, query), path + query).toBe("noindex");
      }
    }
    for (const path of ["/pairing-help", "/reviewer", "/sightings", "/team/example", "/logo.svg", "/new-public-page"]) {
      expect(robotsFor(path, ""), path).toBeNull();
      expect(robotsFor(path, "?"), path).toBeNull();
    }
    expect(robotsFor("/rankings", "?find=x")).toBe("noindex");
    expect(robotsFor("/work", "?page=2")).toBe("noindex");
  });

  // Mutation: src/discovery/indexing.ts indexing drops the staging header or replaces it with noindex alone.
  it("Staging keeps noindex and nofollow on pages and missing routes", async () => {
    for (const path of ["/", "/about", "/missing-discovery-page", "/robots.txt"]) {
      const response = await app.request(origin + path, undefined, testEnv());
      expect(response.headers.get("X-Robots-Tag"), path).toBe("noindex, nofollow");
      expect(response.status).toBe(path === "/missing-discovery-page" ? 404 : 200);
    }
  });

  // Mutation: src/discovery/indexing.ts indexing removes the check for an existing X-Robots-Tag header.
  it("A handler indexing header wins in production", async () => {
    const probe = new Hono<{ Bindings: { ENVIRONMENT: string } }>();
    probe.use("*", indexing);
    for (const path of ["/review", "/sightings/place/us"]) {
      probe.get(path, c => c.text("page", 200, { "X-Robots-Tag": "noindex, noarchive" }));
    }
    probe.get("/dashboard", c => c.text("page"));
    for (const path of ["/review", "/sightings/place/us"]) {
      const response = await probe.request(origin + path, undefined, { ENVIRONMENT: "production" });
      expect(response.status).toBe(200);
      expect(response.headers.get("X-Robots-Tag")).toBe("noindex, noarchive");
    }
    const response = await probe.request(origin + "/dashboard", undefined, { ENVIRONMENT: "production" });
    expect(response.status).toBe(200);
    expect(response.headers.get("X-Robots-Tag")).toBe("noindex");
  });

  // Mutation: src/discovery/robots.ts robots emits a sitemap on staging or disallows page parameters.
  it("Robots directives block only scans and filters and use the production origin", async () => {
    const directives = "User-agent: *\nDisallow: /archive/_scan\nDisallow: /sightings*decade=\nDisallow: /sightings*conclusion=\nDisallow: /sightings*place=\n";
    for (const requestOrigin of [origin, "https://another.test"]) {
      for (const ENVIRONMENT of ["staging", "production"] as const) {
        const response = await app.request(requestOrigin + "/robots.txt", undefined, { ...testEnv(), ENVIRONMENT });
        expect(response.status).toBe(200);
        expect(response.headers.get("Content-Type")).toBe("text/plain; charset=utf-8");
        const body = await response.text();
        expect(body).toBe(directives + (ENVIRONMENT === "production" ? "\nSitemap: " + requestOrigin + "/sitemap.xml\n" : ""));
        expect(body).not.toMatch(/^Disallow: \/$/m);
        expect(body).not.toContain("page=");
      }
    }
  });

  // Mutation: src/discovery/site.ts webSite omits its ResearchProject publisher or changes an official account URL.
  it("Home identifies the website and research project with its description and canonical", async () => {
    for (const requestOrigin of [origin, "https://another.test"]) {
      const response = await app.request(requestOrigin + "/", undefined, testEnv());
      expect(response.status).toBe(200);
      const html = await response.text();
      const block = structured(html);
      expect(block).toEqual({
        "@context": "https://schema.org", "@type": "WebSite", name: "Still Alone", alternateName: "stillalone.org", url: requestOrigin + "/",
        publisher: {
          "@type": "ResearchProject", "@id": requestOrigin + "/#project", name: "Still Alone", url: requestOrigin + "/",
          logo: requestOrigin + "/logo.svg", description: descriptions.home, sameAs: officialAccounts,
        },
      });
      expect((await elements(html, 'meta[name="description"]')).map(el => el.attrs.content)).toEqual([descriptions.home]);
      expect((await elements(html, 'link[rel="canonical"]')).map(el => el.attrs.href)).toEqual([requestOrigin + "/"]);
      expect((await elements(html, "head > title")).map(el => el.text)).toEqual(["Open science on UAP · Still Alone"]);
    }
  });

  // Mutation: src/pages/page.tsx staticPage omits a head option, or src/benchmark/page.tsx benchmarkPage uses the query in its canonical.
  it("Public page heads have matching descriptions canonical addresses and structured types", async () => {
    const titles = { about: "About", docs: "Docs", roadmap: "Roadmap", terms: "Terms and privacy", work: "Work", rankings: "Rankings", benchmark: "Benchmark" };
    for (const requestOrigin of [origin, "https://another.test"]) {
      for (const key of ["about", "docs", "roadmap", "terms", "work", "rankings", "benchmark"] as const) {
        for (const query of ["", "?x=1"]) {
          const response = await app.request(requestOrigin + "/" + key + query, undefined, testEnv());
          expect(response.status, key).toBe(200);
          const html = await response.text();
          expect((await elements(html, 'meta[name="description"]')).map(el => el.attrs.content)).toEqual([descriptions[key]]);
          expect((await elements(html, 'link[rel="canonical"]')).map(el => el.attrs.href)).toEqual([requestOrigin + "/" + key]);
          expect((await elements(html, "head > title")).map(el => el.text)).toEqual([`${titles[key]} · Still Alone`]);
          const block = structured(html);
          expect(block["@context"]).toBe("https://schema.org");
          expect(block["@type"]).toBe(key === "about" ? "AboutPage" : key === "benchmark" ? "Dataset" : "WebPage");
          expect(block.description).toBe(descriptions[key]);
          expect(block.url).toBe(requestOrigin + "/" + key);
          expect(block.inLanguage).toBe("en");
          const headings = await elements(html, "h1");
          expect(headings).toHaveLength(1);
          expect(block.name).toBe(headings[0].text);
          if (key === "about") expect(block.about).toEqual({ "@id": requestOrigin + "/#project" });
          if (key === "benchmark") {
            expect(block.description.length).toBeGreaterThanOrEqual(50);
            expect(block.description.length).toBeLessThanOrEqual(5000);
            expect(block.creator).toEqual({ "@id": requestOrigin + "/#project" });
            expect(block.measurementTechnique).toBe(data.bench + ": " + data.basis);
            expect(block.variableMeasured).toEqual([...Object.keys(data.weights), "combined"]);
            expect(block.distribution).toEqual([{
              "@type": "DataDownload", encodingFormat: "text/csv", contentUrl: requestOrigin + "/benchmark/scoreboard.csv",
            }]);
          }
        }
      }
    }
  });

  // Mutation: src/benchmark/page.tsx scoreboardCsv swaps columns, or csvField stops doubling quotes and quoting delimiters.
  it("The scoreboard CSV preserves every row and quotes special fields", async () => {
    const response = await app.request(origin + "/benchmark/scoreboard.csv", undefined, testEnv());
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/csv; charset=utf-8");
    expect(response.headers.get("Cache-Control")).toBe("public, max-age=3600");
    const body = await response.text();
    expect(body.charCodeAt(0)).not.toBe(0xfeff);
    const lines = body.split("\r\n");
    expect(lines).toHaveLength(data.rows.length + 1);
    expect(lines[0]).toBe("row,model,effort,runs,combined,combined_ci95_low,combined_ci95_high,reading_real,reading_generated,faithfulness,translation,tags,form_order,invents_text,usd_reported_per_run,minutes_per_page_median");
    for (const [index, row] of (data.rows as Row[]).entries()) {
      const fields = lines[index + 1].split(",");
      expect(fields).toHaveLength(16);
      const expected = [row.row, row.model, row.effort, row.runs, row.combined,
        row.combined_ci95?.[0], row.combined_ci95?.[1], row.parts?.reading_real, row.parts?.reading_generated,
        row.parts?.faithfulness, row.parts?.translation, row.parts?.tags, row.parts?.form_order,
        row.invents_text, row.usd_reported_per_run, row.minutes_per_page_median];
      expect(fields).toEqual(expected.map(value => value == null ? "" : String(value)));
    }
    for (const [input, expected] of [["a,b", '"a,b"'], ['say "x"', '"say ""x"""'], ["line\nbreak", '"line\nbreak"'], ["line\rbreak", '"line\rbreak"']]) {
      const encoded = csvField(input);
      expect(encoded).toBe(expected);
      expect(encoded.slice(1, -1).replaceAll('""', '"')).toBe(input);
    }
    for (const value of [null, undefined]) expect(csvField(value)).toBe("");
    expect(csvField(true)).toBe("true");
    expect(csvField(false)).toBe("false");
    expect(csvField(0)).toBe("0");
    expect(csvField("plain")).toBe("plain");
  });

  // Mutation: src/index.tsx /logo.svg fetches a missing asset or drops the SVG content type or cache header.
  it("The public logo serves the existing SVG with a daily cache", async () => {
    const response = await app.request(origin + "/logo.svg", undefined, testEnv());
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("image/svg+xml");
    expect(response.headers.get("Cache-Control")).toBe("public, max-age=86400");
    expect(await response.text()).toMatch(/^(?:<svg|<\?xml)/);
  });

  // Mutation: src/design/shell.tsx main moves Sightings away from Archive or paths points it elsewhere.
  it("The main and compact menus link Sightings immediately after Archive", async () => {
    const response = await app.request(origin + "/about", undefined, testEnv());
    expect(response.status).toBe(200);
    const html = await response.text();
    for (const selector of ["nav.nav a", 'nav[aria-label="Main (compact)"] a']) {
      const links = await elements(html, selector);
      expect(links.slice(0, 3).map(el => [el.text, el.attrs.href])).toEqual([
        ["Archive", "/archive"], ["Sightings", "/sightings"], ["Work", "/work"],
      ]);
    }
  });
});

describe("Nightly browse summaries", () => {
  const S = 1_800_000_000;
  type CopyOptions = Partial<DescriptionRow> & {
    collection?: string; revision?: number; state?: "copying" | "ready" | "failed"; finished_at?: number;
  };
  type BrowseRow = {
    path: string; kind: string; value: string; parent: string | null; documents: number;
    indexable: number; header: string; members: string; lastmod: number; snapshot: number;
  };
  type Header = {
    documents: number; first: number | null; last: number | null; unidentified: number;
    places: string[]; facets: Record<string, Record<string, number>>; undetermined?: number;
  };
  async function collection(id: string, state = "open", kind = "collection") {
    await db.prepare(`INSERT INTO projects (id, kind, state, data, "commit", changed_at)
      VALUES (?, ?, ?, ?, ?, ?)`)
      .bind(id, kind, state, JSON.stringify({ title: "Invented records", language: "en" }), "invented", 0).run();
  }
  async function copy(document: string, options: CopyOptions = {}) {
    const values = { collection: "first-collection", revision: 1, state: "ready", finished_at: S,
      event_date: "1952", region: "US-NM", sighting_country: "US", conclusion: "unidentified",
      named_case: null, sightings: "one", place: null, summary: null, ...options };
    await db.prepare(`INSERT INTO copies (document, revision, event, state, claimed_at, collection, country, finished_at,
      event_date, region, sighting_country, conclusion, named_case, sightings, place, summary)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(document, values.revision, values.revision, values.state, S - 1, values.collection, "US", values.finished_at,
        values.event_date, values.region, values.sighting_country, values.conclusion,
        values.named_case, values.sightings, values.place, values.summary).run();
  }
  async function browse(path: string) {
    const row = await db.prepare("SELECT * FROM browse_pages WHERE path = ?").bind(path).first<BrowseRow>();
    expect(row, path).not.toBeNull();
    return { ...row!, header: JSON.parse(row!.header) as Header };
  }
  const run = (at = S, database = db) => runJob(database, "discovery", at, () => runDiscovery({ DB: database }, at));
  beforeEach(async () => {
    await collection("first-collection");
    await collection("second-collection");
  });

  // Mutation: runJob treats a zero-row discovery rebuild as failed or records a nonzero item count.
  it("An empty database records a successful discovery run without browse rows", async () => {
    await db.prepare("DELETE FROM projects").run();
    await run();
    expect(await rows("SELECT * FROM browse_pages")).toEqual([]);
    expect(await rows("SELECT * FROM job_runs WHERE job = ?", "discovery")).toEqual([{
      job: "discovery", last_attempt: S, last_success: S, outcome: "ok", items_changed: 0, note: null,
    }]);
  });

  // Mutation: rebuildBrowsePages admits several sightings to place or year pages, omits a dimension, or counts a hub member twice.
  it("Membership spans collections and counts each document once on its eligible pages", async () => {
    await copy("a-nm", { event_date: "1952" });
    await copy("b-nm", { event_date: "1957-10", conclusion: "aircraft" });
    await copy("c-nm", { collection: "second-collection", event_date: "1964-05-01", conclusion: "balloon" });
    await copy("d-tx", { region: "US-TX", event_date: "1957", conclusion: "aircraft" });
    await copy("e-br", { collection: "second-collection", region: null, sighting_country: "BR", event_date: "1957", conclusion: "aircraft" });
    await copy("f-several", { sightings: "several", event_date: "1988", conclusion: "aircraft", named_case: "Levelland (1957)" });
    await copy("g-unknown", { sighting_country: "", region: null, event_date: "1957", conclusion: null });
    await copy("h-undated", { sightings: "none", event_date: "", conclusion: "open" });
    expect(await rebuildBrowsePages(db, S)).toBe(15);
    const expected = [
      ["/sightings", 8, 1], ["/sightings/place/us", 4, 1], ["/sightings/place/us/nm", 3, 1],
      ["/sightings/place/us/tx", 1, 0], ["/sightings/place/br", 1, 0],
      ["/sightings/year/1952", 1, 0], ["/sightings/year/1957", 4, 1], ["/sightings/year/1964", 1, 0],
      ["/sightings/decade/1950s", 5, 1], ["/sightings/decade/1960s", 1, 0],
      ["/sightings/conclusion/unidentified", 1, 0], ["/sightings/conclusion/aircraft", 4, 1],
      ["/sightings/conclusion/balloon", 1, 0], ["/sightings/conclusion/open", 1, 0],
      ["/cases/levelland-1957", 1, 1],
    ];
    // There are fifteen distinct addresses, including the hub.
    expect(await rows("SELECT path, documents, indexable FROM browse_pages ORDER BY path"))
      .toEqual(expected.sort(([a], [b]) => String(a).localeCompare(String(b))).map(([path, documents, indexable]) => ({ path, documents, indexable })));
    expect(await browse("/sightings/place/us/nm")).toMatchObject({ kind: "state", value: "nm", parent: "/sightings/place/us", snapshot: S });
    expect(await browse("/sightings/year/1957")).toMatchObject({ kind: "year", value: "1957", parent: "/sightings/decade/1950s" });
    expect(await browse("/cases/levelland-1957")).toMatchObject({ kind: "case", value: "Levelland (1957)", parent: null });
    expect(await browse("/sightings")).toMatchObject({ kind: "hub", value: "", parent: null, header: { undetermined: 1, facets: {} } });
  });

  // Mutation: rebuildBrowsePages removes the equal-parent test or applies it to a country without a comparable parent.
  it("A state and year identical to their parents stay out of the index", async () => {
    for (const document of ["a", "b", "c"]) await copy(document, { event_date: "1957" });
    await rebuildBrowsePages(db, S);
    expect(await browse("/sightings/place/us")).toMatchObject({ documents: 3, indexable: 1 });
    expect(await browse("/sightings/place/us/nm")).toMatchObject({ documents: 3, indexable: 0 });
    expect(await browse("/sightings/decade/1950s")).toMatchObject({ documents: 3, indexable: 1 });
    expect(await browse("/sightings/year/1957")).toMatchObject({ documents: 3, indexable: 0 });
  });

  // Mutation: currentPublicCopy drops a ready, held, collection, snapshot or highest-ready-revision guard.
  it("Only current ready public revisions at the snapshot enter the summaries", async () => {
    await collection("approved-collection", "approved");
    await collection("paused-collection", "paused");
    await collection("checking-project", "open", "checking");
    await copy("held", { event_date: "1901" });
    for (const [id, textUse] of [["held-page", "held"], ["public-page", "publish"]]) {
      await db.prepare(`INSERT INTO units (id, collection, document, state, text_use, opened_at, changed_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)`)
        .bind(id, "first-collection", "held", "finished", textUse, 0, 0).run();
    }
    await copy("copying", { state: "copying", event_date: "1902" });
    await copy("failed", { state: "failed", event_date: "1903" });
    await copy("future", { finished_at: S + 1, event_date: "1904" });
    await copy("approved", { collection: "approved-collection", event_date: "1905" });
    await copy("checking", { collection: "checking-project", event_date: "1906" });
    await copy("revised", { event_date: "1940" });
    await copy("revised", { revision: 2, event_date: "1960" });
    await copy("paused", { collection: "paused-collection", event_date: "1970" });
    await copy("pending-revision", { event_date: "1980" });
    await copy("pending-revision", { revision: 2, state: "copying", event_date: "1981" });
    await copy("future-revision", { event_date: "1990" });
    await copy("future-revision", { revision: 2, finished_at: S + 1, event_date: "1991" });
    await rebuildBrowsePages(db, S);
    expect((await browse("/sightings")).documents).toBe(3);
    expect(await rows("SELECT value, documents FROM browse_pages WHERE kind = ? ORDER BY value", "year"))
      .toEqual([{ value: "1960", documents: 1 }, { value: "1970", documents: 1 }, { value: "1980", documents: 1 }]);
  });

  // Mutation: rebuildBrowsePages uses unchecked place/summary text, fails the state-name fallback, or counts the wrong header facets.
  it("Headers use coded places year ranges and stored facet counts with alphabetical ties", async () => {
    const sentinel = "Unpublished witness and quoted words sentinel";
    for (const [id, region, year, conclusion] of [
      ["a", "US-NM", "1952", "unidentified"], ["b", "US-NM", "1964", "aircraft"],
      ["c", "US-TX", "1957", "unidentified"], ["d", "US-TX", "1964", "aircraft"],
    ]) await copy(id, { region, event_date: year, conclusion, named_case: "Invented case (1964)", place: sentinel, summary: sentinel });
    await rebuildBrowsePages(db, S);
    expect((await browse("/sightings/place/us")).header).toEqual({
      documents: 4, first: 1952, last: 1964, unidentified: 2, places: ["New Mexico", "Texas"],
      facets: { decade: { "1950s": 2, "1960s": 2 }, conclusion: { aircraft: 2, unidentified: 2 } },
    });
    expect((await browse("/sightings/place/us/nm")).header).toEqual({
      documents: 2, first: 1952, last: 1964, unidentified: 1, places: [],
      facets: { decade: { "1950s": 1, "1960s": 1 }, conclusion: { aircraft: 1, unidentified: 1 } },
    });
    expect((await browse("/sightings/year/1964")).header).toEqual({
      documents: 2, first: 1964, last: 1964, unidentified: 0, places: ["New Mexico", "Texas"],
      facets: { conclusion: { aircraft: 2 }, place: { "us-nm": 1, "us-tx": 1 } },
    });
    expect((await browse("/cases/invented-case-1964")).header).toMatchObject({ places: ["New Mexico", "Texas"], facets: {} });
    for (const code of ["BR", "CA", "AR"]) await copy("country-" + code, { sighting_country: code, region: null, event_date: "1964", conclusion: "aircraft" });
    await copy("us-no-state", { region: null, event_date: "1964", conclusion: "aircraft" });
    await copy("multiple", { sightings: "several", event_date: "2001", conclusion: "aircraft", sighting_country: null });
    await rebuildBrowsePages(db, S);
    expect((await browse("/sightings/conclusion/aircraft")).header).toEqual({
      documents: 7, first: 1964, last: 2001, unidentified: 0, places: ["United States", "Argentina", "Brazil"],
      facets: { decade: { "1960s": 6 }, place: { us: 1, "us-nm": 1, "us-tx": 1, ar: 1, br: 1, ca: 1 } },
    });
    expect((await browse("/sightings/place/br")).header.places).toEqual([]);
    expect((await browse("/sightings/decade/1960s")).header.facets).toEqual({
      conclusion: { aircraft: 6 }, place: { ar: 1, br: 1, ca: 1, us: 1, "us-nm": 1, "us-tx": 1 },
    });
    expect(JSON.stringify(await rows("SELECT * FROM browse_pages"))).not.toContain(sentinel);
  });

  // Mutation: facets returns all counts, reverses count priority, or chooses tied keys in descending order.
  it("Each facet keeps its twelve largest keys with ties ordered by key", async () => {
    const codes = ["AR", "AU", "BE", "BG", "BR", "CA", "CH", "CL", "CN", "CR", "CZ", "DE", "DK", "DZ", "EE"];
    for (const code of codes) await copy("country-" + code, { sighting_country: code, region: null, event_date: "1957", conclusion: "aircraft" });
    for (let n = 0; n < 15; n++) await copy("decade-" + n, { event_date: String(1800 + n * 10), conclusion: "aircraft" });
    await rebuildBrowsePages(db, S);
    const header = (await browse("/sightings/conclusion/aircraft")).header;
    expect(Object.entries(header.facets.place)).toEqual([["us-nm", 15], ...codes.slice(0, 11).map(code => [code.toLowerCase(), 1])]);
    expect(Object.entries(header.facets.decade)).toEqual([["1950s", 15], ...Array.from({ length: 11 }, (_, n) => [String(1800 + n * 10) + "s", 1])]);
    expect(Object.keys((await browse("/sightings/place/us")).header.facets.decade)).toHaveLength(12);
    // Ties among the three places shown sort by the name shown (DZ is Algeria).
    expect(header.places).toEqual(["United States", "Algeria", "Argentina"]);
  });

  // Mutation: membership accepts unknown countries, territories or malformed years, or creates a not_stated conclusion page.
  it("Unknown countries invalid subdivisions undated copies and unstated conclusions leave no invented pages", async () => {
    await copy("empty", { sighting_country: "", region: null, event_date: "", conclusion: "not_stated" });
    await copy("null", { sighting_country: null, region: null, event_date: null, conclusion: null });
    await copy("unknown", { sighting_country: "ZZ", region: null, event_date: "no year", conclusion: "" });
    await copy("international", { sighting_country: "INT", region: null, event_date: "", conclusion: "not_stated" });
    await copy("territory", { region: "US-PR", event_date: "", conclusion: "not_stated" });
    await copy("wrong-country", { sighting_country: "BR", region: "US-NM", event_date: "", conclusion: "not_stated" });
    await copy("district", { region: "US-DC", event_date: "", conclusion: "not_stated" });
    await rebuildBrowsePages(db, S);
    expect(await rows("SELECT path FROM browse_pages ORDER BY path")).toEqual([
      { path: "/sightings" }, { path: "/sightings/place/br" }, { path: "/sightings/place/us" }, { path: "/sightings/place/us/dc" },
    ]);
    expect((await browse("/sightings")).header).toEqual({
      documents: 3, first: null, last: null, unidentified: 0, places: [], facets: {}, undetermined: 4,
    });
  });

  // Mutation: lastmod always takes S, never advances, or a hash depends on insertion order instead of document order.
  it("Unchanged member chains keep lastmod and adding a document advances only affected pages", async () => {
    await copy("b");
    await copy("a");
    await rebuildBrowsePages(db, S);
    const first = await browse("/sightings/place/us");
    expect(first.members).toMatch(/^[a-f0-9]{64}$/);
    let hash = "";
    for (const id of ["a", "b"]) {
      const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(hash + "\n" + id));
      hash = Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, "0")).join("");
    }
    expect(first.members).toBe(hash);
    await rebuildBrowsePages(db, S + 10);
    expect(await browse("/sightings/place/us")).toMatchObject({ members: first.members, lastmod: S, snapshot: S + 10 });
    await copy("c", { region: "US-TX", finished_at: S + 20 });
    await rebuildBrowsePages(db, S + 20);
    expect(await browse("/sightings/place/us")).toMatchObject({ documents: 3, lastmod: S + 20, snapshot: S + 20 });
    expect((await browse("/sightings/place/us")).members).not.toBe(first.members);
    expect(await browse("/sightings/place/us/nm")).toMatchObject({ documents: 2, lastmod: S, snapshot: S + 20 });
  });

  // Mutation: caseSlug keeps accents or parentheses, or conclusionPath leaves underscores or admits not_stated.
  it("Case slugs and place codes use fixed normalized names", () => {
    expect(caseSlug("Levelland (1957)")).toBe("levelland-1957");
    expect(caseSlug("Operação Prato (1977)")).toBe("operacao-prato-1977");
    expect(caseSlug("Washington (1952)")).toBe("washington-1952");
    expect(caseSlug("  Operação---Prato (1977)! ")).toBe("operacao-prato-1977");
    expect(conclusionPath("other_explained")).toBe("other-explained");
    expect(conclusionPath("insufficient_data")).toBe("insufficient-data");
    for (const value of [null, "", "not_stated"]) expect(conclusionPath(value)).toBeNull();
    expect(Object.keys(usStates)).toHaveLength(51);
    expect(usStates.nm).toBe("New Mexico");
    expect(usStates.dc).toBe("District of Columbia");
    expect(usStates.pr).toBeUndefined();
    expect(countryName("BR")).toBe("Brazil");
    expect(countryName("us")).toBe("United States");
    expect(countryName("ZZ")).toBeNull();
  });

  // Mutation: rebuildBrowsePages deletes outside its swap batch or runDiscovery swallows the failed step.
  it("A failed swap preserves yesterday's rows and records the failed browse step", async () => {
    await copy("a");
    await run();
    const yesterday = await rows("SELECT * FROM browse_pages ORDER BY path");
    await copy("b");
    let swaps = 0;
    const failed = new Proxy(db, { get(target, key) {
      if (key === "batch") return async () => { swaps++; throw new Error("Invented swap failure"); };
      const value = Reflect.get(target, key);
      return typeof value === "function" ? value.bind(target) : value;
    } });
    await expect(run(S + 10, failed)).rejects.toThrow("browse_pages: Invented swap failure");
    expect(swaps).toBe(1);
    expect(await rows("SELECT * FROM browse_pages ORDER BY path")).toEqual(yesterday);
    expect(await rows("SELECT last_attempt, last_success, outcome, items_changed, note FROM job_runs WHERE job = ?", "discovery"))
      .toEqual([{ last_attempt: S + 10, last_success: S, outcome: "failed", items_changed: null, note: "browse_pages: Invented swap failure" }]);
  });

  // Mutation: rebuildBrowsePages writes DELETE and INSERT in separate transactions so a later CHECK failure loses yesterday's rows.
  it("A rejected insert rolls back the entire browse replacement", async () => {
    await copy("a");
    await run();
    const yesterday = await rows("SELECT * FROM browse_pages ORDER BY path");
    await copy("b");
    const failed = new Proxy(db, { get(target, key) {
      if (key === "batch") return (statements: D1PreparedStatement[]) => target.batch([
        ...statements,
        target.prepare(`INSERT INTO browse_pages (path, kind, value, documents, indexable, header, members, lastmod, snapshot)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind("/invalid", "invalid", "", 1, 1, "{}", "", S, S),
      ]);
      const value = Reflect.get(target, key);
      return typeof value === "function" ? value.bind(target) : value;
    } });
    await expect(run(S + 10, failed)).rejects.toThrow("browse_pages");
    expect(await rows("SELECT * FROM browse_pages ORDER BY path")).toEqual(yesterday);
    expect(await rows("SELECT outcome FROM job_runs WHERE job = ?", "discovery")).toEqual([{ outcome: "failed" }]);
  });

  // Mutation: rebuildBrowsePages keeps a page after its last public member is held.
  it("Holding the last document removes all empty pages on the next run", async () => {
    await copy("a");
    await rebuildBrowsePages(db, S);
    await db.prepare(`INSERT INTO units (id, collection, document, state, text_use, opened_at, changed_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)`).bind("held-page", "first-collection", "a", "finished", "held", S, S).run();
    expect(await rebuildBrowsePages(db, S + 10)).toBe(0);
    expect(await rows("SELECT * FROM browse_pages")).toEqual([]);
  });

  // Mutation: rebuildBrowsePages stops at 5000, uses OFFSET, or selects transcription/free-text columns instead of the seven inputs.
  it("Keyset reads continue after five thousand documents and select only summary inputs", async () => {
    const inputs: { document: string; event_date: null; region: null; sighting_country: null;
      conclusion: null; named_case: string | null; sightings: string }[] = Array.from({ length: 5000 }, (_, n) => ({
        document: "document-" + String(n).padStart(5, "0"), event_date: null, region: null,
        sighting_country: null, conclusion: null, named_case: null, sightings: "none",
      }));
    const tail = { ...inputs[0], document: "document-05000", named_case: "Last case (1957)" };
    const reads: { sql: string; bound: unknown[] }[] = [];
    const paged = new Proxy(db, { get(target, key) {
      if (key === "prepare") return (sql: string) => {
        if (!sql.includes("FROM copies c")) return target.prepare(sql);
        return { bind(...bound: unknown[]) {
          reads.push({ sql, bound });
          return { all: async () => ({ results: reads.length === 1 ? inputs : [tail] }) };
        } } as unknown as D1PreparedStatement;
      };
      const value = Reflect.get(target, key);
      return typeof value === "function" ? value.bind(target) : value;
    } });
    expect(await rebuildBrowsePages(paged, S)).toBe(2);
    expect(reads.map(read => read.bound)).toEqual([[S, "", 5000], [S, "document-04999", 5000]]);
    for (const { sql } of reads) {
      expect(sql).not.toMatch(/\bOFFSET\b/i);
      expect(sql.split("FROM copies c")[0].replace(/\s+/g, " ").trim()).toBe(
        "SELECT c.document, c.event_date, c.region, c.sighting_country, c.conclusion, c.named_case, c.sightings");
      expect(sql).toContain("ORDER BY c.document LIMIT ?");
    }
    expect(await browse("/cases/last-case-1957")).toMatchObject({ documents: 1, indexable: 1 });
    expect((await browse("/sightings")).documents).toBe(1);
  });

  // Mutation: scheduled omits the discovery case, shares it with the minute cron, or wrangler drops an existing cron.
  it("The separate discovery cron records its run and preserves the two existing crons", async () => {
    await copy("a");
    const ctx = createExecutionContext();
    worker.scheduled(createScheduledController({ cron: "30 2 * * *", scheduledTime: S * 1000 }), testEnv(), ctx);
    await waitOnExecutionContext(ctx);
    const count = await db.prepare("SELECT count(*) AS n FROM browse_pages").first<number>("n");
    expect(count).toBe(6);
    expect(await rows("SELECT job, outcome, last_success, items_changed FROM job_runs"))
      .toEqual([{ job: "discovery", outcome: "ok", last_success: S, items_changed: count }]);
    const crons = JSON.parse(wranglerSource.match(/"crons":\s*(\[[^\]]*\])/)![1]);
    expect(crons).toEqual(["* * * * *", "0 2 * * *", "30 2 * * *"]);
  });
});

describe("Sightings pages and their incoming links", () => {
  const S = 1_800_000_000;
  const collection = "us-records", file = collection + "/reports";
  const countryPath = "/sightings/place/us", statePath = countryPath + "/nm";
  type PageOptions = { kind?: string; value?: string; documents?: number; indexable?: number;
    first?: number | null; last?: number | null; unidentified?: number; places?: string[];
    facets?: Record<string, Record<string, number>>; undetermined?: number };
  async function page(path = countryPath, options: PageOptions = {}) {
    const { kind = "country", value = "us", documents = 1, indexable = 1, first = 1952, last = 1952,
      unidentified = documents, places = [], facets = {}, undetermined = 0 } = options;
    await db.prepare(`INSERT INTO browse_pages
      (path, kind, value, documents, indexable, header, members, lastmod, snapshot)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(path, kind, value, documents, indexable, JSON.stringify({ documents, first, last, unidentified, places, facets, undetermined }), "fixture", S, S).run();
  }
  async function copy(n: number, options: Partial<DescriptionRow> & { language?: string; revision?: number; finished_at?: number; state?: string } = {}) {
    const document = file + "/d" + String(n).padStart(3, "0");
    const values = { title: "Report " + n, date: "1952-07-01", issuer: "Records office", language: "en",
      event_date: "1952-07-01", sighting_country: "US", region: "US-NM", sightings: "one", named_case: "Levelland (1957)",
      conclusion: "unidentified", summary: "A reported light.", facts_sentence: "A checked facts sentence.", summary_reported_at: null,
      revision: 1, finished_at: S, state: "ready", ...options };
    await db.prepare(`INSERT INTO copies (document, revision, event, state, claimed_at, collection, language, finished_at,
      title, date, issuer, event_date, sighting_country, region, sightings, named_case, conclusion, summary, facts_sentence, summary_reported_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(document, values.revision, n, values.state, S, collection, values.language, values.finished_at,
        values.title, values.date, values.issuer, values.event_date, values.sighting_country, values.region, values.sightings,
        values.named_case, values.conclusion, values.summary, values.facts_sentence, values.summary_reported_at).run();
    if (values.revision === 1) await db.prepare(`INSERT INTO units
      (id, collection, file, document, holder_page, state, text_use, scan_use, opened_at, changed_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(file + "/p" + String(n).padStart(3, "0"), collection, file, document, n, "not_started", "publish", "none", 0, 0).run();
    return document;
  }
  const get = (path: string, production = true) => app.request(origin + path, undefined,
    { ...testEnv(), ENVIRONMENT: production ? "production" as const : "staging" as const });
  const body = async (path: string) => { const response = await get(path); expect(response.status, path).toBe(200); return response.text(); };
  const links = async (html: string, selector: string) => (await elements(html, selector)).map(el => el.attrs.href);
  beforeEach(async () => {
    await db.prepare(`INSERT INTO projects (id, kind, state, data, "commit", changed_at) VALUES (?, ?, ?, ?, ?, ?)`)
      .bind(collection, "collection", "open", JSON.stringify({ title: "Public records", holder: "Public office", language: "en" }), "fixture", 0).run();
    await db.prepare("INSERT INTO files (id, collection, opened_at, cut_at) VALUES (?, ?, ?, ?)").bind(file, collection, 0, 1).run();
  });

  // Mutation: browsePage renders without an exact row lookup or sightingsHub invents chips for missing rows.
  it("Missing and differently spelled browse addresses are the site 404 and have no hub chip", async () => {
    await page("/sightings", { kind: "hub", value: "" });
    await page();
    for (const path of [statePath, "/sightings/year/1952", "/cases/missing", "/sightings/place/US", "/sightings/place/%75s"]) {
      const response = await get(path);
      expect(response.status, path).toBe(404);
      expect(await response.text()).toContain("Page not found");
    }
    expect(await links(await body("/sightings"), ".sg-chips a")).toEqual([countryPath]);
  });

  // Mutation: browsePage keeps page=1 in canonical, drops page=2, changes LIMIT/OFFSET, or reverses the date/id ordering.
  it("Fifty one documents have fifty cards then one with clean and self canonical addresses and the drawn pager", async () => {
    await page(countryPath, { documents: 51 });
    for (let n = 51; n >= 1; n--) await copy(n, { event_date: n === 51 ? null : "1952" });
    const first = await body(countryPath + "?page=1"), second = await body(countryPath + "?page=2");
    expect((await elements(first, 'link[rel="canonical"]'))[0].attrs.href).toBe(origin + countryPath);
    expect((await elements(second, 'link[rel="canonical"]'))[0].attrs.href).toBe(origin + countryPath + "?page=2");
    const firstCards = await links(first, ".rs-card h3 a"), secondCards = await links(second, ".rs-card h3 a");
    expect(firstCards).toEqual(Array.from({ length: 50 }, (_, i) => "/archive/" + file + "/d" + String(i + 1).padStart(3, "0")));
    expect(secondCards).toEqual(["/archive/" + file + "/d051"]);
    expect((await elements(first, ".sg-of"))[0].text).toBe("Page 1 of 2");
    expect((await elements(second, ".sg-of"))[0].text).toBe("Page 2 of 2");
    expect((await elements(first, '.sg-off[aria-disabled="true"]'))[0].text).toBe("Previous");
    expect((await elements(second, '.sg-off[aria-disabled="true"]'))[0].text).toBe("Next");
    expect(await links(first, 'a[rel="next"]')).toEqual([countryPath + "?page=2"]);
    expect(await links(second, 'a[rel="prev"]')).toEqual([countryPath]);
    expect(structured(second).mainEntity.itemListElement[0].position).toBe(51);
  });

  // Mutation: browsePage coerces page strings with Number before validating their exact whole-number spelling and range.
  it("Zero nonnumeric fractional duplicate padded and past the last page values return 404", async () => {
    await page(countryPath, { documents: 51 });
    for (const query of ["page=0", "page=x", "page=3", "page=-1", "page=1.5", "page=01", "page=", "page=2e0", "page=2&page=1"]) {
      expect((await get(countryPath + "?" + query)).status, query).toBe(404);
    }
    expect((await get(countryPath)).status).toBe(200);
  });

  // Mutation: Pager shows all page numbers above seven or omits the current page's neighbours.
  it("Long pagers show the ends and current neighbours with gaps", async () => {
    await page(countryPath, { documents: 600 });
    const html = await body(countryPath + "?page=6");
    expect((await elements(html, ".sg-pp a")).map(el => el.text)).toEqual(["Previous", "1", "5", "6", "7", "12", "Next"]);
    expect((await elements(html, ".sg-pp span")).map(el => el.text)).toEqual(["…", "…"]);
    expect((await elements(html, '.sg-pp [aria-current="page"]'))[0].text).toBe("6");
  });

  // Mutation: browsePage ignores indexable or sets a production-only header on staging.
  it("Row eligibility sets production noindex and preserves the staging header", async () => {
    await page(countryPath, { indexable: 0 });
    expect((await get(countryPath)).headers.get("X-Robots-Tag")).toBe("noindex");
    expect((await get(countryPath, false)).headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
    await db.prepare("UPDATE browse_pages SET indexable = ? WHERE path = ?").bind(1, countryPath).run();
    const response = await get(countryPath);
    expect(response.headers.get("X-Robots-Tag")).toBeNull();
    expect(response.headers.get("Cache-Control")).toBe("private, no-cache");
  });

  // Mutation: browsePage uses the row count for filtered paging, canonicalizes to the filter, or removes nofollow from rail links.
  it("One filter narrows cards and paging while the canonical stays on unfiltered page one", async () => {
    await page(countryPath, { documents: 100, facets: { decade: { "1950s": 51, "1960s": 49 }, conclusion: { unidentified: 51 } } });
    for (let n = 1; n <= 52; n++) await copy(n, { event_date: n === 52 ? "1964" : "1952" });
    const html = await body(countryPath + "?decade=1950s&page=2");
    expect((await elements(html, 'link[rel="canonical"]'))[0].attrs.href).toBe(origin + countryPath);
    expect(await links(html, ".rs-card h3 a")).toEqual(["/archive/" + file + "/d051"]);
    expect((await elements(html, ".sg-of"))[0].text).toBe("Page 2 of 2");
    expect((await get(countryPath + "?decade=1950s")).headers.get("X-Robots-Tag")).toBe("noindex");
    const rail = await elements(html, "aside.rail a.rk");
    expect(rail).toHaveLength(3);
    expect(rail.every(el => el.attrs.rel === "nofollow")).toBe(true);
    expect(rail.find(el => el.attrs["aria-current"] === "true")?.attrs.href).toBe(countryPath);
    expect(await links(html, 'a[rel="prev"]')).toEqual([countryPath + "?decade=1950s"]);
    expect((await get(countryPath + "?decade=1950s&page=3")).status).toBe(404);
  });

  // Mutation: filterCondition matches place against holder country or compares a state code without its US prefix.
  it("Conclusion country and state filters use their description fields and approved labels", async () => {
    await page("/sightings/year/1952", { kind: "year", value: "1952", documents: 3, facets: { conclusion: { aircraft: 1 }, place: { br: 1, "us-nm": 1 } } });
    const br = await copy(1, { sighting_country: "BR", region: null, conclusion: "aircraft" });
    const nm = await copy(2);
    await copy(3, { region: "US-TX" });
    for (const [query, document, label] of [["place=br", br, "Brazil"], ["place=us-nm", nm, "New Mexico"], ["conclusion=aircraft", br, "Explained as aircraft"]]) {
      const html = await body("/sightings/year/1952?" + query);
      expect(await links(html, ".rs-card h3 a")).toEqual(["/archive/" + document]);
      expect((await elements(html, 'a.rk[aria-current="true"] .t'))[0].text).toBe(label);
    }
  });

  // Mutation: browsePage accepts unknown or multiple filters or allows a filter on a case page or the hub.
  it("Unknown repeated and combined filters and all case and hub filters return 404", async () => {
    await page(countryPath, { facets: { decade: { "1950s": 1 }, conclusion: { unidentified: 1 } } });
    await page("/cases/levelland-1957", { kind: "case", value: "Levelland (1957)" });
    for (const query of ["decade=1940s", "decade=1950s&conclusion=unidentified", "decade=1950s&decade=1950s", "place=zz"]) {
      expect((await get(countryPath + "?" + query)).status).toBe(404);
    }
    for (const field of ["decade", "conclusion", "place"]) for (const path of ["/cases/levelland-1957", "/sightings"]) {
      expect((await get(path + "?" + field + "=1950s")).status).toBe(404);
    }
    const html = await body("/cases/levelland-1957");
    expect(await elements(html, "aside.rail")).toHaveLength(0);
    expect(await elements(html, ".rs-grid.sg-full")).toHaveLength(1);
    expect(await elements(html, ".sg-pager")).toHaveLength(0);
  });

  // Mutation: browsePage drops the shared held or latest-ready predicate or the snapshot bound.
  it("Live cards drop held withdrawn superseded and newer documents while the nightly count stays", async () => {
    await page(countryPath, { documents: 4 });
    const held = await copy(1), withdrawn = await copy(2);
    await copy(3);
    await copy(3, { revision: 2, sighting_country: "BR" });
    const kept = await copy(4);
    await copy(5, { finished_at: S + 1 });
    await db.prepare("UPDATE units SET text_use = ? WHERE document = ?").bind("held", held).run();
    await db.prepare("UPDATE copies SET state = ? WHERE document = ?").bind("failed", withdrawn).run();
    const html = await body(countryPath);
    expect(await links(html, ".rs-card h3 a")).toEqual(["/archive/" + kept]);
    expect((await elements(html, ".sg-head"))[0].text).toBe("4 documents · 1952 · 100% unidentified");
  });

  // Mutation: membership forgets sightings=one on place/year/decade pages or case pages compare the slug instead of the stored name.
  it("Each browse dimension uses the nightly membership rule and cases use the stored name", async () => {
    const paths: [string, PageOptions][] = [[countryPath, {}], [statePath, { kind: "state", value: "nm" }],
      ["/sightings/year/1952", { kind: "year", value: "1952" }], ["/sightings/decade/1950s", { kind: "decade", value: "1950s" }],
      ["/sightings/conclusion/unidentified", { kind: "conclusion", value: "unidentified" }], ["/cases/levelland-1957", { kind: "case", value: "Levelland (1957)" }]];
    const one = await copy(1), several = await copy(2, { sightings: "several" });
    await copy(3, { sightings: "none", conclusion: "open", named_case: null });
    for (const [path, options] of paths) {
      await page(path, options);
      expect(await links(await body(path), ".rs-card h3 a")).toEqual((options.kind === "case" || options.kind === "conclusion" ? [one, several] : [one]).map(id => "/archive/" + id));
    }
  });

  // Mutation: title/scope/headerLine changes any approved title, breadcrumb, range, percentage or meta-description form.
  it("Every page kind has the approved title header crumbs and description", async () => {
    const cases: [string, PageOptions, string, string, string[]][] = [
      [countryPath, {}, "UFO sighting records in United States", "in United States", ["Sightings", "United States"]],
      [statePath, { kind: "state", value: "nm" }, "UFO sighting records in New Mexico, United States", "in New Mexico, United States", ["Sightings", "United States", "New Mexico"]],
      ["/sightings/year/1952", { kind: "year", value: "1952" }, "UFO sighting records from 1952", "from 1952", ["Sightings", "1950s", "1952"]],
      ["/sightings/decade/1950s", { kind: "decade", value: "1950s" }, "UFO sighting records from the 1950s", "from the 1950s", ["Sightings", "1950s"]],
      ["/cases/levelland-1957", { kind: "case", value: "Levelland (1957)" }, "Levelland (1957): UFO sighting records", "in the Levelland (1957) case", ["Sightings", "Levelland (1957)"]],
    ];
    for (const [value, tail] of [["unidentified", "left unidentified"], ["astronomical", "explained as astronomical objects"], ["aircraft", "explained as aircraft"], ["balloon", "explained as balloons"], ["other_explained", "with other explanations"], ["insufficient_data", "closed for insufficient data"], ["open", "still open"]]) {
      cases.push(["/sightings/conclusion/" + value.replaceAll("_", "-"), { kind: "conclusion", value }, "UFO sighting records " + tail, tail, ["Sightings", tail[0].toUpperCase() + tail.slice(1)]]);
    }
    for (const [path, options, title, scope, crumbs] of cases) {
      await page(path, { ...options, documents: 1204, first: 1947, last: 1969, unidentified: 470, places: ["New Mexico", "Texas"] });
      const html = await body(path);
      expect((await elements(html, "h1"))[0].text).toBe(title);
      expect((await elements(html, "title"))[0].text).toBe(title + " · Still Alone");
      expect((await elements(html, ".sg-head"))[0].text).toBe("1,204 documents · 1947 to 1969 · 39% unidentified · most in New Mexico, Texas");
      expect((await elements(html, 'meta[name="description"]'))[0].attrs.content).toBe(`1,204 published documents on UFO sightings ${scope}${options.kind === "year" ? "" : ", 1947 to 1969"}, each transcribed and checked by independent readers.`);
      expect((await elements(html, ".crumbs a, .crumbs [aria-current]")).map(el => el.text)).toEqual(crumbs);
      expect((await elements(html, '.crumbs [aria-current="page"]'))[0].text).toBe(crumbs.at(-1));
    }
  });

  // Mutation: headerLine emits a null date or a zero-document percentage, or the description always uses plurals and date ranges.
  it("Singular empty and equal-year headers leave absent parts out", async () => {
    await page();
    let html = await body(countryPath);
    expect((await elements(html, ".sg-head"))[0].text).toBe("1 document · 1952 · 100% unidentified");
    expect((await elements(html, 'meta[name="description"]'))[0].attrs.content).toBe("1 published document on UFO sightings in United States, each transcribed and checked by independent readers.");
    await db.prepare("UPDATE browse_pages SET documents = ?, header = ? WHERE path = ?")
      .bind(0, JSON.stringify({ first: null, last: null, unidentified: 0, places: [], facets: {} }), countryPath).run();
    html = await body(countryPath);
    expect((await elements(html, ".sg-head"))[0].text).toBe("0 documents");
  });

  // Mutation: browsePage uses summary after a report, omits the collection/page subquery, or structured data stops matching cards and crumbs.
  it("Cards use the shown summary and facts and structured data describes exactly the rendered list", async () => {
    await page(statePath, { kind: "state", value: "nm" });
    const document = await copy(1, { summary_reported_at: S, language: "pt" });
    const html = await body(statePath), json = structured(html);
    expect((await elements(html, ".sg-sum"))[0].text).toBe("A checked facts sentence.");
    expect((await elements(html, ".rs-facts"))[0].text).toBe("1952-07-01 · Records office · Portuguese · " + document);
    expect((await elements(html, ".rs-cfoot span"))[0].text).toBe("Public records · 1 page");
    expect(json).toMatchObject({ "@context": "https://schema.org", "@type": "CollectionPage", inLanguage: "en", url: origin + statePath,
      isPartOf: { "@type": "WebSite", name: "Still Alone", url: origin + "/" } });
    expect(json.name).toBe((await elements(html, "h1"))[0].text);
    expect(json.description).toBe((await elements(html, 'meta[name="description"]'))[0].attrs.content);
    expect(json.mainEntity.numberOfItems).toBe(1);
    expect(json.mainEntity.itemListElement.map((item: { url: string }) => item.url)).toEqual((await links(html, ".rs-card h3 a")).map(path => origin + path));
    expect(json.breadcrumb.itemListElement.map((item: { name: string }) => item.name)).toEqual((await elements(html, ".crumbs a, .crumbs [aria-current]")).map(el => el.text));
    expect(json.breadcrumb.itemListElement.at(-1)).not.toHaveProperty("item");
    expect(json.breadcrumb.itemListElement.slice(0, -1).map((item: { item: string }) => item.item)).toEqual([origin + "/sightings", origin + countryPath]);
    await db.prepare("UPDATE copies SET summary_reported_at = ?, summary = ? WHERE document = ?").bind(null, "", document).run();
    expect(await elements(await body(statePath), ".sg-sum")).toHaveLength(0);
    await db.prepare("UPDATE copies SET summary = ? WHERE document = ?").bind("A reported light.", document).run();
    expect((await elements(await body(statePath), ".sg-sum"))[0].text).toBe("A reported light.");
  });

  // Mutation: sightingsHub changes category sorting, invents a missing chip, drops the undetermined line, or builds JSON-LD from a different list.
  it("The hub shows existing categories in the approved order with sorted chips and matching structured data", async () => {
    await page("/sightings", { kind: "hub", value: "", undetermined: 1 });
    for (const [path, options] of [
      [countryPath, { documents: 4 }], ["/sightings/place/br", { value: "br", documents: 4 }], ["/sightings/place/ca", { value: "ca", documents: 8 }],
      [statePath, { kind: "state", value: "nm" }], [countryPath + "/az", { kind: "state", value: "az" }],
      ["/sightings/decade/1960s", { kind: "decade", value: "1960s" }], ["/sightings/decade/1950s", { kind: "decade", value: "1950s" }],
      ["/sightings/year/1957", { kind: "year", value: "1957" }], ["/sightings/year/1952", { kind: "year", value: "1952" }],
      ["/sightings/conclusion/open", { kind: "conclusion", value: "open" }], ["/sightings/conclusion/aircraft", { kind: "conclusion", value: "aircraft" }],
      ["/cases/socorro-1964", { kind: "case", value: "Socorro (1964)" }], ["/cases/levelland-1957", { kind: "case", value: "Levelland (1957)" }],
    ] as [string, PageOptions][]) await page(path, options);
    const html = await body("/sightings");
    expect((await elements(html, ".rr h2")).map(el => el.text)).toEqual(["By place", "By year", "By conclusion", "By named case"]);
    expect(await links(html, ".sg-first > .sg-chips a")).toEqual(["/sightings/place/ca", "/sightings/place/br", countryPath]);
    expect(await links(html, ".sg-sub .sg-chips a")).toEqual([countryPath + "/az", statePath]);
    expect(await links(html, ".sg-wall h3 a")).toEqual(["/sightings/decade/1950s", "/sightings/decade/1960s"]);
    expect(await links(html, ".sg-wall li a")).toEqual(["/sightings/year/1952", "/sightings/year/1957"]);
    expect(await links(html, 'section[aria-labelledby="hConc"] li a')).toEqual(["/sightings/conclusion/aircraft", "/sightings/conclusion/open"]);
    expect(await links(html, ".sg-last li a")).toEqual(["/cases/levelland-1957", "/cases/socorro-1964"]);
    expect((await elements(html, ".sg-none"))[0].text).toBe("Location undetermined: 1 document");
    const json = structured(html);
    expect(json.name).toBe((await elements(html, "h1"))[0].text);
    expect(json.description).toBe((await elements(html, "p.lead"))[0].text);
    const shown = await elements(html, ".sg-chips a, .sg-wall a");
    expect(json.mainEntity.itemListElement.map((item: { url: string }) => item.url)).toEqual(shown.map(el => origin + el.attrs.href));
    expect(json.mainEntity.itemListElement.map((item: { name: string }) => item.name)).toEqual(shown.map(el => el.text.trim().replace(/\s+[\d,]+$/, "")));
    expect((await elements(html, 'link[rel="canonical"]'))[0].attrs.href).toBe(origin + "/sightings");
  });

  // Mutation: sightingsHub treats a missing hub as 404, emits JSON-LD/empty sections, or removes its production noindex.
  it("The empty hub keeps its approved words and menu link without categories or structured data", async () => {
    const response = await get("/sightings"), html = await response.text();
    expect(response.status).toBe(200);
    expect(response.headers.get("X-Robots-Tag")).toBe("noindex");
    expect((await elements(html, "h1"))[0].text).toBe("UFO sighting records by place, year and conclusion");
    expect((await elements(html, ".pg .lead"))[0].text).toBe("Where and when the sightings in published documents happened. Counts are of documents: three memos on one event count three.");
    expect((await elements(html, ".sg-uap"))[0].text).toBe("The files say UFO, and so do most searches. Governments now say UAP, unidentified anomalous phenomena; so does the rest of this site.");
    expect(html).toContain("No documents finished yet.");
    expect(await elements(html, '.archive-page .rr, script[type="application/ld+json"]')).toHaveLength(0);
    expect(await links(html, '.nav a[aria-current="page"], .menu-panel a[aria-current="page"]')).toEqual(["/sightings", "/sightings"]);
  });

  // Mutation: archiveBrowse shows the Sightings door without a hub or Cases always links to a checked search.
  it("Archive adds the hub door only when present and checked cases prefer an existing case page", async () => {
    const item = { name: "Levelland", year: "1957", query: "Levelland", collections: [collection], checked: "2026-12-04" };
    const mutable = archiveCases as typeof item[];
    mutable.push(item);
    try {
      let html = await body("/archive?by=case");
      expect(await links(html, 'a.door[href="/sightings"]')).toEqual([]);
      expect(await links(html, ".wall a.case")).toContain("/archive?q=Levelland");
      await page("/sightings", { kind: "hub", value: "" });
      await page("/cases/levelland-1957", { kind: "case", value: "Levelland (1957)" });
      html = await body("/archive?by=case");
      expect((await elements(html, 'a.door[href="/sightings"] b'))[0].text).toBe("Sightings by place and year");
      expect(await elements(html, 'a.door[href="/sightings"] small')).toHaveLength(0);
      expect(await links(html, ".wall a.case")).toContain("/cases/levelland-1957");
      expect((await elements(html, ".nav a")).map(el => el.text).slice(0, 3)).toEqual(["Archive", "Sightings", "Work"]);
    } finally { mutable.splice(mutable.indexOf(item), 1); }
  });

  // Mutation: archiveDocument keeps search links on date/place/case chips, links absent rows, or fails to fall back from state to country.
  it("Document chips link only existing year place and case rows while person and organisation keep search", async () => {
    const document = await copy(1);
    const tags = ["date", "place", "case", "organisation", "person"].map(kind => ({ kind, text: "Label " + kind }));
    await db.prepare("UPDATE copies SET tags = ? WHERE document = ?").bind(JSON.stringify(tags), document).run();
    let html = await body("/archive/" + document);
    expect(await elements(html, "span.tg")).toHaveLength(3);
    expect(await links(html, "a.tg")).toEqual(["/archive?q=Label+organisation", "/archive?q=Label+person"]);
    await page("/sightings/year/1952", { kind: "year", value: "1952" });
    await page();
    await page("/cases/levelland-1957", { kind: "case", value: "Levelland (1957)" });
    html = await body("/archive/" + document);
    expect(await links(html, "a.tg")).toEqual(["/sightings/year/1952", countryPath, "/cases/levelland-1957", "/archive?q=Label+organisation", "/archive?q=Label+person"]);
    await page(statePath, { kind: "state", value: "nm" });
    expect((await links(await body("/archive/" + document), "a.tg"))[1]).toBe(statePath);
    await db.prepare("DELETE FROM browse_pages WHERE path = ?").bind(countryPath).run();
    expect((await links(await body("/archive/" + document), "a.tg"))[1]).toBe(statePath);
    await db.prepare("DELETE FROM browse_pages").run();
    html = await body("/archive/" + document);
    expect((await elements(html, "span.tg")).map(el => el.text)).toEqual(["dateLabel date", "placeLabel place", "caseLabel case"]);
  });

  // Mutation: browsePage reads cards or collection titles per document instead of in one bounded query each.
  it("A browse view reads one summary row and one bounded card query with one registry title query", async () => {
    await page(countryPath, { documents: 2 });
    await copy(1); await copy(2);
    const statements: string[] = [], prepare = db.prepare.bind(db);
    const spy = vi.spyOn(db, "prepare").mockImplementation(sql => { statements.push(sql); return prepare(sql); });
    try {
      await body(countryPath);
      expect(statements.filter(sql => sql.includes("FROM browse_pages"))).toHaveLength(1);
      const cards = statements.filter(sql => sql.includes("FROM copies c"));
      expect(cards).toHaveLength(1);
      expect(cards[0]).toContain("LIMIT ? OFFSET ?");
      expect(cards[0]).toContain("(SELECT count(*) FROM units WHERE document = c.document) AS pages");
      expect(statements.filter(sql => sql.startsWith("SELECT id, data FROM projects"))).toHaveLength(1);
    } finally { spy.mockRestore(); }
  });

});

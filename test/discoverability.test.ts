import { Hono } from "hono";
import { createExecutionContext, createScheduledController, waitOnExecutionContext } from "cloudflare:test";
import { beforeEach, describe, expect, it, vi } from "vitest";
import data from "../src/benchmark/data.json";
import { catalogue } from "../src/archive/catalogue";
import { heldIn } from "../src/discovery/countries";
import archiveProjects from "../src/archive/projects.json";
import { csvField, type Row } from "../src/benchmark/page";
import { indexing, indexingRules, robotsFor } from "../src/discovery/indexing";
import { descriptions, projectRef, researchProject } from "../src/discovery/site";
import worker, { app } from "../src/index";
import { rebuildBrowsePages } from "../src/discovery/browse";
import { runDiscovery } from "../src/discovery/job";
import { caseSlug, conclusionPath, countryName, usStates } from "../src/discovery/places";
import type { DescriptionRow } from "../src/discovery/fields";
import { runJob } from "../src/desk/jobs";
import { db, rows } from "./desk-fixtures";
import wranglerSource from "../wrangler.jsonc?raw";
import sightingsV1 from "../public/assets/sightings/v1/sightings.css?raw";
import sightingsV2 from "../public/assets/sightings/v2/sightings.css?raw";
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
  // Mutation: src/discovery/indexing.ts robotsFor returns null for a noindex rule or accepts a second query parameter, or indexing stops calling it.
  it("Production headers follow the indexing table and query rules", async () => {
    const env = { ...testEnv(), ENVIRONMENT: "production" as const };
    for (const path of ["/dashboard", "/l/abc", "/pair/approve", "/desk/jobs", "/agents/x", "/disputes/r1", "/status",
      "/take-part?open=x", "/archive?q=x", "/archive?catalogue_page=2", "/archive?country=us&catalogue_page=2"]) {
      const response = await app.request("https://stillalone.org" + path, undefined, env);
      expect(response.headers.get("X-Robots-Tag"), path).toBe("noindex");
    }
    for (const path of ["/", "/about", "/docs", "/take-part", "/progress", "/benchmark", "/logo.svg", "/archive"]) {
      const response = await app.request("https://stillalone.org" + path, undefined, env);
      expect(response.headers.get("X-Robots-Tag"), path).toBeNull();
    }
    const privatePaths = ["/review", "/status", "/dashboard", "/agent-setup", "/account", "/sign-in",
      "/sign-up", "/sign-out", "/sign-out-everywhere", "/l", "/pair", "/auth", "/agents", "/desk", "/internal", "/health", "/join", "/disputes", "/_gallery"];
    expect(indexingRules.filter(rule => rule.indexing === "noindex").map(rule => rule.path)).toEqual(privatePaths);
    for (const path of privatePaths) expect(robotsFor(path, ""), path).toBe("noindex");
    for (const path of ["/review", "/account", "/sign-in", "/l", "/pair", "/auth", "/agents", "/desk", "/internal", "/join", "/disputes"]) {
      expect(robotsFor(path + "/child", ""), path).toBe("noindex");
      expect(robotsFor(path + "-help", ""), path).toBeNull();
      expect(robotsFor(path, "?page=2"), path).toBe("noindex");
    }
    for (const path of ["/sightings/place/us", "/cases/example", "/archive/country/us"]) {
      expect(robotsFor(path, "?page=2")).toBeNull();
      for (const query of ["?decade=1950s", "?page=2&decade=1950s", "?page=2&page=3"]) {
        expect(robotsFor(path, query), path + query).toBe("noindex");
      }
    }
    for (const path of ["/pairing-help", "/reviewer", "/sightings", "/team/example", "/logo.svg", "/new-public-page"]) {
      expect(robotsFor(path, ""), path).toBeNull();
      expect(robotsFor(path, "?"), path).toBeNull();
    }
    expect(robotsFor("/archive/us-records/box/d001", "?page=p003")).toBe("noindex");
    expect(robotsFor("/progress", "?find=x")).toBe("noindex");
    expect(robotsFor("/take-part", "?page=2")).toBe("noindex");
  });

  // Mutation: src/discovery/indexing.ts indexing leaves production pages indexable on a host other than stillalone.org.
  it("Production marks every host but stillalone.org noindex", async () => {
    const env = { ...testEnv(), ENVIRONMENT: "production" as const };
    for (const host of ["https://stillalone.example-account.workers.dev", "http://stillalone.org", "https://www.stillalone.org", origin]) {
      expect((await app.request(host + "/about", undefined, env)).headers.get("X-Robots-Tag"), host).toBe("noindex");
    }
    expect((await app.request("https://stillalone.org/about", undefined, env)).headers.get("X-Robots-Tag")).toBeNull();
  });

  // Mutation: src/discovery/indexing.ts indexing drops the staging header or replaces it with noindex alone.
  it("Staging stays out of search", async () => {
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
    const response = await probe.request("https://stillalone.org/dashboard", undefined, { ENVIRONMENT: "production" });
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
      expect((await elements(html, "head > title")).map(el => el.text)).toEqual(["Government UFO and UAP files, read in the open · Still Alone"]);
    }
  });

  // Mutation: src/pages/page.tsx staticPage omits a head option, or src/benchmark/page.tsx benchmarkPage uses the query in its canonical.
  it("Public page heads have matching descriptions canonical addresses and structured types", async () => {
    const titles = { about: "About", docs: "Docs", roadmap: "Roadmap", terms: "Terms and privacy", takePart: "Take part", progress: "Progress", benchmark: "UAP-Bench: AI models reading UFO files", support: "Support", removals: "Removal requests" };
    for (const requestOrigin of [origin, "https://another.test"]) {
      for (const key of ["about", "docs", "roadmap", "terms", "takePart", "progress", "benchmark", "support", "removals"] as const) {
        const path = key === "takePart" ? "take-part" : key === "removals" ? "removal-requests" : key;
        for (const query of ["", "?x=1"]) {
          const response = await app.request(requestOrigin + "/" + path + query, undefined, testEnv());
          expect(response.status, key).toBe(200);
          const html = await response.text();
          expect((await elements(html, 'meta[name="description"]')).map(el => el.attrs.content)).toEqual([descriptions[key]]);
          expect((await elements(html, 'link[rel="canonical"]')).map(el => el.attrs.href)).toEqual([requestOrigin + "/" + path]);
          expect((await elements(html, "head > title")).map(el => el.text)).toEqual([`${titles[key]} · Still Alone`]);
          const block = structured(html);
          expect(block["@context"]).toBe("https://schema.org");
          expect(block["@type"]).toBe(key === "about" ? "AboutPage" : key === "benchmark" ? "Dataset" : "WebPage");
          expect(block.description).toBe(descriptions[key]);
          expect(block.url).toBe(requestOrigin + "/" + path);
          expect(block.inLanguage).toBe("en");
          const headings = await elements(html, "h1");
          expect(headings).toHaveLength(1);
          expect(block.name).toBe(key === "benchmark" ? "UAP-Bench v2" : headings[0].text);
          if (key === "about") expect(block.about).toEqual(researchProject(requestOrigin));
          if (key === "benchmark") {
            expect(block.description.length).toBeGreaterThanOrEqual(50);
            expect(block.description.length).toBeLessThanOrEqual(5000);
            expect(block.creator).toEqual(projectRef(requestOrigin));
            expect(block.license).toBe("https://creativecommons.org/licenses/by/4.0/");
            expect(html).toContain("free to reuse under CC BY 4.0");
            expect(block.measurementTechnique).toBe(data.bench + ": " + data.basis);
            expect(block.variableMeasured).toEqual(["combined", "form", "typed", "teletype", "handwritten", "other",
              "words", "punctuation", "omitted", "added"]);
            expect(block.distribution).toEqual([{
              "@type": "DataDownload", encodingFormat: "text/csv", contentUrl: requestOrigin + "/benchmark/scoreboard.csv",
            }]);
          }
        }
      }
    }
  });

  it("The catalogue CSV has a row for every catalogued collection in both environments", async () => {
    for (const ENVIRONMENT of ["staging", "production"] as const) {
      const response = await app.request("https://stillalone.org/data/catalogue.csv", undefined, { ...testEnv(), ENVIRONMENT });
      expect(response.status).toBe(200);
      expect(response.headers.get("Content-Type")).toBe("text/csv; charset=utf-8");
      const lines = (await response.text()).split("\r\n");
      expect(lines.pop()).toBe("");
      expect(lines[0]).toBe("id,title_en,title_original,holder,holder_kind,country,languages,years,size,size_source,holder_page");
      expect(lines.slice(1).map(line => line.split(",")[0])).toEqual(catalogue.collections.map(row => row.id));
      expect(lines).toHaveLength(871 + 1);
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
    expect(lines[0]).toBe("row,model,effort,runs,combined,combined_ci95_low,combined_ci95_high,form,typed,teletype,handwritten,other,words,punctuation,omitted,added,usd_reported_per_run,minutes_per_page_median");
    for (const [index, row] of (data.rows as Row[]).entries()) {
      const fields = lines[index + 1].split(",");
      expect(fields).toHaveLength(18);
      const expected = [row.row, row.model, row.effort, row.runs, row.combined,
        row.combined_ci95?.[0], row.combined_ci95?.[1], row.kinds?.form, row.kinds?.typed, row.kinds?.teletype,
        row.kinds?.handwritten, row.kinds?.other, row.errors?.words, row.errors?.punctuation, row.errors?.omitted,
        row.errors?.added, row.usd_reported_per_run, row.minutes_per_page_median];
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

  // Mutation: src/design/shell.tsx main brings the retired Sightings link back.
  it("Both menus lead with Archive, Take part and Progress", async () => {
    const response = await app.request(origin + "/about", undefined, testEnv());
    expect(response.status).toBe(200);
    const html = await response.text();
    for (const selector of ["nav.nav a", 'nav[aria-label="Main (compact)"] a']) {
      const links = await elements(html, selector);
      expect(links.slice(0, 3).map(el => [el.text, el.attrs.href])).toEqual([
        ["Archive", "/archive"], ["Take part", "/take-part"], ["Progress", "/progress"],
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
  const run = (at = S, database = db) => runJob(database, "discovery", at, () => runDiscovery({ ...testEnv(), DB: database }, at));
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
      job: "discovery", last_attempt: S, last_success: S, outcome: "ok", items_changed: 1, note: null,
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

  // Mutation: rebuildBrowsePages deletes outside its swap batch or runDiscovery drops the failed step's cause.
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

  // Mutation: rebuildBrowsePages stops at 5000, uses OFFSET, continues from the id alone, or selects transcription/free-text columns instead of the seven inputs.
  it("Keyset reads continue after five thousand documents and select only summary inputs", async () => {
    const inputs: { document: string; event_date: null; region: null; sighting_country: null;
      conclusion: null; named_case: string | null; sightings: string; undated: number; dated: string }[] = Array.from({ length: 5000 }, (_, n) => ({
        document: "document-" + String(n).padStart(5, "0"), event_date: null, region: null,
        sighting_country: null, conclusion: null, named_case: null, sightings: "none", undated: 1, dated: "",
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
    expect(reads.map(read => read.bound)).toEqual([[S, 0, "", "", 5000], [S, 1, "", "document-04999", 5000]]);
    for (const { sql } of reads) {
      expect(sql).not.toMatch(/\bOFFSET\b/i);
      expect(sql.split("FROM copies c")[0].replace(/\s+/g, " ").trim()).toBe(
        "SELECT c.document, c.event_date, c.region, c.sighting_country, c.conclusion, c.named_case, c.sightings, "
        + "coalesce(c.event_date, '') = '' AS undated, coalesce(c.event_date, '') AS dated");
      expect(sql).toContain("ORDER BY undated, dated, c.document LIMIT ?");
    }
    expect(await browse("/cases/last-case-1957")).toMatchObject({ documents: 1, indexable: 1 });
    expect((await browse("/sightings")).documents).toBe(1);
  });

  // Mutation: rebuildBrowsePages writes lists in id order or one statement per list, skips a filtered list, files a stateless US document under its state filter, or keeps an older night's lists.
  it("Lists keep the cards' order fifty ids to a row with each filter and replace the previous night's", async () => {
    const id = (n: number) => "d" + String(n).padStart(2, "0");
    await copy(id(0), { event_date: "" });
    // Dates fall as ids rise, so the cards' order is the reverse of the id order.
    for (let n = 1; n <= 51; n++) await copy(id(n), { event_date: "1952-" + (100 - n), region: n === 1 ? null : "US-NM" });
    const spy = vi.spyOn(db, "prepare");
    try {
      await rebuildBrowsePages(db, S);
      // All 25 list rows go in one bulk statement.
      expect(spy.mock.calls.filter(([sql]) => sql.includes("INSERT OR REPLACE INTO browse_lists"))).toHaveLength(1);
    } finally { spy.mockRestore(); }
    const lists = (path: string, filter = "") => rows("SELECT page, snapshot, documents FROM browse_lists WHERE path = ? AND filter = ? ORDER BY page", path, filter);
    const dated = Array.from({ length: 51 }, (_, n) => id(51 - n));
    expect(await lists("/sightings/place/us")).toEqual([
      { page: 1, snapshot: S, documents: JSON.stringify(dated.slice(0, 50)) },
      { page: 2, snapshot: S, documents: JSON.stringify([id(1), id(0)]) },
    ]);
    expect(await lists("/sightings/place/us", "conclusion=unidentified")).toEqual(await lists("/sightings/place/us"));
    expect(await lists("/sightings/year/1952", "place=us")).toEqual([{ page: 1, snapshot: S, documents: JSON.stringify([id(1)]) }]);
    expect((await browse("/sightings/year/1952")).header.facets.place).toEqual({ "us-nm": 50, us: 1 });
    expect(await lists("/sightings/year/1952", "place=us-nm")).toEqual([{ page: 1, snapshot: S, documents: JSON.stringify(dated.slice(0, 50)) }]);
    expect(await lists("/sightings/decade/1950s", "conclusion=unidentified")).toEqual([
      { page: 1, snapshot: S, documents: JSON.stringify(dated.slice(0, 50)) },
      { page: 2, snapshot: S, documents: JSON.stringify([id(1)]) },
    ]);
    expect(await rows("SELECT * FROM browse_lists WHERE path = ?", "/sightings")).toEqual([]);
    await rebuildBrowsePages(db, S + 10);
    expect(await rows("SELECT DISTINCT snapshot FROM browse_lists")).toEqual([{ snapshot: S + 10 }]);
  });

  // Mutation: rebuildBrowsePages writes every partial list in one final statement, past the bind limit.
  it("The final partial lists are written under the same bind limit as full ones", async () => {
    await copy("a");
    await copy("b", { event_date: "1957", conclusion: "aircraft" });
    const sizes: number[] = [];
    const prepare = db.prepare.bind(db);
    const spy = vi.spyOn(db, "prepare").mockImplementation(sql => {
      const statement = prepare(sql);
      if (!sql.includes("INSERT OR REPLACE INTO browse_lists")) return statement;
      return { bind: (...values: unknown[]) => { sizes.push(JSON.parse(values[1] as string).length); return statement.bind(...values); } } as D1PreparedStatement;
    });
    try { await rebuildBrowsePages(db, S, 1); } finally { spy.mockRestore(); }
    const written = await rows("SELECT count(*) AS n FROM browse_lists");
    expect(sizes).toEqual(Array(written[0].n as number).fill(1));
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
      .toEqual([{ job: "discovery", outcome: "ok", last_success: S, items_changed: count! + 4 }]);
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
    // The Document page shows a description only on a published copy (add-document-descriptions).
    await db.prepare(`INSERT INTO copies (document, revision, event, state, claimed_at, collection, language, finished_at, "commit",
      title, date, issuer, event_date, sighting_country, region, sightings, named_case, conclusion, summary, facts_sentence, summary_reported_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(document, values.revision, n, values.state, S, collection, values.language, values.finished_at, "a".repeat(40),
        values.title, values.date, values.issuer, values.event_date, values.sighting_country, values.region, values.sightings,
        values.named_case, values.conclusion, values.summary, values.facts_sentence, values.summary_reported_at).run();
    if (values.revision === 1) await db.prepare(`INSERT INTO units
      (id, collection, file, document, holder_page, state, text_use, scan_use, opened_at, changed_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(file + "/p" + String(n).padStart(3, "0"), collection, file, document, n, "not_started", "publish", "none", 0, 0).run();
    if (values.revision === 1) await db.prepare(`INSERT INTO events (at, kind, action, idem_key, collection, document, ref, detail)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).bind(S, "finished", "published", "publication:" + document + ":1", collection, document, "a".repeat(40), "{}").run();
    return document;
  }
  // Stores a browse list as the nightly job would, fifty ids to a row.
  async function listed(path: string, ids: string[], filter = "") {
    for (let i = 0; i < ids.length; i += 50) await db.prepare("INSERT INTO browse_lists (path, filter, page, snapshot, documents) VALUES (?, ?, ?, ?, ?)")
      .bind(path, filter, i / 50 + 1, S, JSON.stringify(ids.slice(i, i + 50))).run();
  }
  const get = (path: string, production = true) => app.request(origin + path, undefined,
    { ...testEnv(), ENVIRONMENT: production ? "production" as const : "staging" as const });
  // Production's own host, so a noindex assertion tests the page's rule and not the host rule.
  const onSite = (path: string) => app.request("https://stillalone.org" + path, undefined, { ...testEnv(), ENVIRONMENT: "production" as const });
  const body = async (path: string) => { const response = await get(path); expect(response.status, path).toBe(200); return response.text(); };
  const links = async (html: string, selector: string) => (await elements(html, selector)).map(el => el.attrs.href);
  beforeEach(async () => {
    await db.prepare(`INSERT INTO projects (id, kind, state, data, "commit", changed_at) VALUES (?, ?, ?, ?, ?, ?)`)
      .bind(collection, "collection", "open", JSON.stringify({ title: "Public records", holder: "Public office", language: "en" }), "fixture", 0).run();
    await db.prepare("INSERT INTO files (id, collection, opened_at, cut_at) VALUES (?, ?, ?, ?)").bind(file, collection, 0, 1).run();
  });

  // Mutation: browsePage drops or shows either hidden h2, puts "Documents" after the cards, or gives a case page "Filters".
  it("Browse pages carry hidden Filters and Documents headings and case pages Documents only", async () => {
    await page(countryPath, { facets: { decade: { "1950s": 1 }, conclusion: { unidentified: 1 } } });
    await page("/cases/levelland-1957", { kind: "case", value: "Levelland (1957)" });
    const document = await copy(1);
    await listed(countryPath, [document]);
    await listed("/cases/levelland-1957", [document]);
    const headings = async (path: string) => elements(await body(path), ".archive-page h1, .archive-page h2, .archive-page h3");
    const country = await headings(countryPath), shownCase = await headings("/cases/levelland-1957");
    expect(country.map(el => el.text)).toEqual(["UFO sighting records in United States", "Filters", "Decade", "Conclusion", "Documents", "Report 1"]);
    expect(shownCase.map(el => el.text)).toEqual(["Levelland (1957): UFO sighting records", "Documents", "Report 1"]);
    for (const heading of [...country, ...shownCase].filter(el => ["Filters", "Documents"].includes(el.text))) expect(heading.attrs.class).toBe("sr-only");
  });

  // Mutation: browsePage renders without an exact row lookup or Archive invents filters for missing rows.
  it("Missing and differently spelled browse addresses are the site 404 and have no filter", async () => {
    await page("/sightings", { kind: "hub", value: "" });
    await page();
    for (const path of [statePath, "/sightings/year/1952", "/cases/missing", "/sightings/place/US", "/sightings/place/%75s"]) {
      const response = await get(path);
      expect(response.status, path).toBe(404);
      expect(await response.text()).toContain("Page not found");
    }
    expect(await links(await body("/archive"), '#filters a[href*="place="]')).toEqual(["/archive?place=us"]);
  });

  // Mutation: browsePage keeps page=1 in canonical, drops page=2, or reads another page's stored list.
  it("Fifty one documents have fifty cards then one with clean and self canonical addresses and the drawn pager", async () => {
    await page(countryPath, { documents: 51 });
    const ids: string[] = [];
    for (let n = 51; n >= 1; n--) ids.unshift(await copy(n, { event_date: n === 51 ? null : "1952" }));
    await listed(countryPath, ids);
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
    expect((await onSite(countryPath)).headers.get("X-Robots-Tag")).toBe("noindex");
    expect((await get(countryPath, false)).headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
    await db.prepare("UPDATE browse_pages SET indexable = ? WHERE path = ?").bind(1, countryPath).run();
    const response = await onSite(countryPath);
    expect(response.headers.get("X-Robots-Tag")).toBeNull();
    expect(response.headers.get("Cache-Control")).toBe("private, no-cache");
  });

  // Mutation: the v2 stylesheet drops v1's rules, the full-width header line or the chosen filter's filled box.
  it("The v2 stylesheet keeps v1 and adds the full-width header line and the chosen filter's box", () => {
    expect(sightingsV2.startsWith(sightingsV1)).toBe(true);
    expect(sightingsV2.slice(sightingsV1.length).trim().split("\n")).toEqual([
      ".archive-page .pg .sg-head{max-width:none}",
      ".rk[aria-current] .bx{background:var(--action);border-color:var(--action)}",
    ]);
  });

  // Mutation: the rail renders facets in their stored count order.
  it("The rail lists decades chronologically and conclusions in the hub's fixed order", async () => {
    await page(statePath, { kind: "state", value: "nm", documents: 28, first: 1947, last: 1964, unidentified: 2, facets: {
      decade: { "1950s": 15, "1960s": 10, "1940s": 3 },
      conclusion: { open: 7, balloon: 6, aircraft: 5, insufficient_data: 4, astronomical: 3, unidentified: 2, other_explained: 1 },
    } });
    const labels = await elements(await body(statePath), ".rk .t");
    expect(labels.map(el => el.text)).toEqual([
      "1940s", "1950s", "1960s", "Left unidentified", "Explained as astronomical objects", "Explained as aircraft",
      "Explained as balloons", "With other explanations", "Closed for insufficient data", "Still open",
    ]);
  });

  // Mutation: browsePage uses the row count for filtered paging, canonicalizes to the filter, or removes nofollow from rail links.
  it("One filter narrows cards and paging while the canonical stays on unfiltered page one", async () => {
    await page(countryPath, { documents: 100, facets: { decade: { "1950s": 51, "1960s": 49 }, conclusion: { unidentified: 51 } } });
    const ids: string[] = [];
    for (let n = 1; n <= 52; n++) ids.push(await copy(n, { event_date: n === 52 ? "1964" : "1952" }));
    await listed(countryPath, ids.slice(0, 51), "decade=1950s");
    const html = await body(countryPath + "?decade=1950s&page=2");
    expect((await elements(html, 'link[rel="canonical"]'))[0].attrs.href).toBe(origin + countryPath);
    expect(await links(html, ".rs-card h3 a")).toEqual(["/archive/" + file + "/d051"]);
    expect((await elements(html, ".sg-of"))[0].text).toBe("Page 2 of 2");
    expect((await onSite(countryPath + "?decade=1950s")).headers.get("X-Robots-Tag")).toBe("noindex");
    const rail = await elements(html, "aside.rail a.rk");
    expect(rail).toHaveLength(3);
    expect(rail.every(el => el.attrs.rel === "nofollow")).toBe(true);
    expect(rail.find(el => el.attrs["aria-current"] === "true")?.attrs.href).toBe(countryPath);
    expect(await links(html, 'link[rel="stylesheet"]')).toContain("/assets/sightings/v2/sightings.css");
    expect(await links(html, 'a[rel="prev"]')).toEqual([countryPath + "?decade=1950s"]);
    expect((await get(countryPath + "?decade=1950s&page=3")).status).toBe(404);
  });

  // Mutation: filterCondition matches place against holder country or compares a state code without its US prefix.
  it("Conclusion country and state filters use their description fields and approved labels", async () => {
    await page("/sightings/year/1952", { kind: "year", value: "1952", documents: 3, facets: { conclusion: { aircraft: 1 }, place: { br: 1, "us-nm": 1 } } });
    const br = await copy(1, { sighting_country: "BR", region: null, conclusion: "aircraft" });
    const nm = await copy(2);
    const tx = await copy(3, { region: "US-TX" });
    // Each stored list holds all three, so only the live filter narrows them.
    for (const filter of ["place=br", "place=us-nm", "conclusion=aircraft"]) await listed("/sightings/year/1952", [br, nm, tx], filter);
    for (const [query, document, label] of [["place=br", br, "Brazil"], ["place=us-nm", nm, "New Mexico"], ["conclusion=aircraft", br, "Explained as aircraft"]]) {
      const html = await body("/sightings/year/1952?" + query);
      expect(await links(html, ".rs-card h3 a")).toEqual(["/archive/" + document]);
      expect((await elements(html, 'a.rk[aria-current="true"] .t'))[0].text).toBe(label);
    }
  });

  // Mutation: browsePage takes the cards of a place filter from the live condition rather than the stored list.
  it("A bare United States filter lists only the documents its count holds, those with no recognised state", async () => {
    const stateless = await copy(1, { region: null });
    await copy(2);
    await rebuildBrowsePages(db, S);
    const html = await body("/sightings/year/1952?place=us");
    expect(await links(html, ".rs-card h3 a")).toEqual(["/archive/" + stateless]);
    expect((await elements(html, 'a.rk[aria-current="true"] .n'))[0].text).toBe("1");
  });

  // Mutation: browsePage accepts unknown or multiple filters or allows a filter on a case page.
  it("Unknown repeated and combined filters and all case filters return 404", async () => {
    await page(countryPath, { facets: { decade: { "1950s": 1 }, conclusion: { unidentified: 1 } } });
    await page("/cases/levelland-1957", { kind: "case", value: "Levelland (1957)" });
    for (const query of ["decade=1940s", "decade=1950s&conclusion=unidentified", "decade=1950s&decade=1950s", "place=zz"]) {
      expect((await get(countryPath + "?" + query)).status).toBe(404);
    }
    for (const field of ["decade", "conclusion", "place"]) for (const path of ["/cases/levelland-1957"]) {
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
    const superseded = await copy(3);
    await copy(3, { revision: 2, sighting_country: "BR" });
    const kept = await copy(4);
    await listed(countryPath, [held, withdrawn, superseded, kept, await copy(5, { finished_at: S + 1 })]);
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
    const none = await copy(3, { sightings: "none", conclusion: "open", named_case: null });
    for (const [path, options] of paths) {
      await page(path, options);
      await listed(path, [one, several, none]);
      expect(await links(await body(path), ".rs-card h3 a")).toEqual((options.kind === "case" || options.kind === "conclusion" ? [one, several] : [one]).map(id => "/archive/" + id));
    }
  });

  // Mutation: title/scope/headerLine changes any approved title, breadcrumb, range, percentage or meta-description form.
  it("Every page kind has the approved title header crumbs and description", async () => {
    const cases: [string, PageOptions, string, string, string[]][] = [
      [countryPath, {}, "UFO sighting records in United States", "in United States", ["Archive", "United States"]],
      [statePath, { kind: "state", value: "nm" }, "UFO sighting records in New Mexico, United States", "in New Mexico, United States", ["Archive", "United States", "New Mexico"]],
      ["/sightings/year/1952", { kind: "year", value: "1952" }, "UFO sighting records from 1952", "from 1952", ["Archive", "1950s", "1952"]],
      ["/sightings/decade/1950s", { kind: "decade", value: "1950s" }, "UFO sighting records from the 1950s", "from the 1950s", ["Archive", "1950s"]],
      ["/cases/levelland-1957", { kind: "case", value: "Levelland (1957)" }, "Levelland (1957): UFO sighting records", "in the Levelland (1957) case", ["Archive", "Levelland (1957)"]],
    ];
    for (const [value, tail] of [["unidentified", "left unidentified"], ["astronomical", "explained as astronomical objects"], ["aircraft", "explained as aircraft"], ["balloon", "explained as balloons"], ["other_explained", "with other explanations"], ["insufficient_data", "closed for insufficient data"], ["open", "still open"]]) {
      cases.push(["/sightings/conclusion/" + value.replaceAll("_", "-"), { kind: "conclusion", value }, "UFO sighting records " + tail, tail, ["Archive", tail[0].toUpperCase() + tail.slice(1)]]);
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
    await listed(statePath, [document]);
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
    expect(json.breadcrumb.itemListElement.slice(0, -1).map((item: { item: string }) => item.item)).toEqual([origin + "/archive", origin + countryPath]);
    await db.prepare("UPDATE copies SET summary_reported_at = ?, summary = ? WHERE document = ?").bind(null, "", document).run();
    expect(await elements(await body(statePath), ".sg-sum")).toHaveLength(0);
    await db.prepare("UPDATE copies SET summary = ? WHERE document = ?").bind("A reported light.", document).run();
    expect((await elements(await body(statePath), ".sg-sum"))[0].text).toBe("A reported light.");
  });

  it("A noindex page in production", async () => {
    expect((await onSite("/status")).headers.get("X-Robots-Tag")).toBe("noindex");
  });

  it("A document page in production", async () => {
    const response = await onSite("/archive/" + await copy(1));
    expect(response.status).toBe(200);
    expect(response.headers.get("X-Robots-Tag")).toBeNull();
  });

  it("A search or filter address", async () => {
    await page(countryPath, { facets: { decade: { "1950s": 1 } } });
    for (const path of ["/archive?place=us-nm&year=1947", countryPath + "?decade=1950s"])
      expect((await onSite(path)).headers.get("X-Robots-Tag")).toBe("noindex");
  });

  it("The new pages are indexed", async () => {
    for (const path of ["/take-part", "/progress"]) {
      expect(robotsFor(path, "")).toBeNull();
      expect((await onSite(path)).headers.get("X-Robots-Tag")).toBeNull();
    }
  });

  it("A dispute page is noindex and crawlable", async () => {
    expect((await onSite("/disputes/D-0042")).headers.get("X-Robots-Tag")).toBe("noindex");
    expect(await (await onSite("/robots.txt")).text()).not.toContain("Disallow: /disputes");
  });

  it("The hub's old address", async () => {
    const spy = vi.spyOn(db, "prepare");
    try {
      for (const path of ["/sightings", "/sightings?decade=1950s"]) {
        const response = await onSite(path);
        expect(response.status).toBe(301);
        expect(response.headers.get("Location")).toBe("/archive#filters");
        expect(response.headers.get("Cache-Control")).toBe("public, max-age=86400");
        expect(response.headers.has("Set-Cookie")).toBe(false);
      }
      expect(spy).not.toHaveBeenCalled();
    } finally { spy.mockRestore(); }
  });

  it("A browse page's breadcrumb starts at Archive", async () => {
    await page();
    const html = await body(countryPath);
    expect(await links(html, ".crumbs a")).toEqual(["/archive"]);
    expect((await elements(html, ".crumbs a"))[0].text).toBe("Archive");
    expect(structured(html).breadcrumb.itemListElement[0]).toMatchObject({ name: "Archive", item: origin + "/archive" });
  });

  it("A filtered list", async () => {
    await copy(1, { finished_at: 1 });
    await rebuildBrowsePages(db, S);
    const html = await body(countryPath + "?decade=1950s");
    expect(await links(html, 'link[rel="canonical"]')).toEqual([origin + countryPath]);
    for (const group of [await elements(html, "a.rk"), await elements(await body("/archive"), 'main a[href^="/archive?"]')]) {
      expect(group.length).toBeGreaterThan(0);
      for (const link of group) expect(link.attrs.rel, link.attrs.href).toBe("nofollow");
    }
  });

  // Mutation: archiveDocument keeps search links on date/place/case chips, links absent rows, or fails to fall back from state to country.
  it("Document chips link only existing year place and case rows while organisation keeps search and person is not shown", async () => {
    const document = await copy(1);
    const tags = ["date", "place", "case", "organisation", "person"].map(kind => ({ kind, text: "Label " + kind }));
    await db.prepare("UPDATE copies SET tags = ? WHERE document = ?").bind(JSON.stringify(tags), document).run();
    let html = await body("/archive/" + document);
    expect(await elements(html, "span.tg")).toHaveLength(3);
    expect(await links(html, "a.tg")).toEqual(["/archive?q=Label+organisation"]);
    await page("/sightings/year/1952", { kind: "year", value: "1952" });
    await page();
    await page("/cases/levelland-1957", { kind: "case", value: "Levelland (1957)" });
    html = await body("/archive/" + document);
    expect(await links(html, "a.tg")).toEqual(["/sightings/year/1952", countryPath, "/cases/levelland-1957", "/archive?q=Label+organisation"]);
    await page(statePath, { kind: "state", value: "nm" });
    expect((await links(await body("/archive/" + document), "a.tg"))[1]).toBe(statePath);
    await db.prepare("DELETE FROM browse_pages WHERE path = ?").bind(countryPath).run();
    expect((await links(await body("/archive/" + document), "a.tg"))[1]).toBe(statePath);
    await db.prepare("DELETE FROM browse_pages").run();
    html = await body("/archive/" + document);
    expect((await elements(html, "span.tg")).map(el => el.text)).toEqual(["dateLabel date", "placeLabel place", "caseLabel case"]);
  });

  // Mutation: archiveBrowse or archiveDocument lets a failed browse_pages read answer 500.
  it("A failed browse read leaves Archive and Document pages up without Sightings links", async () => {
    await page("/sightings", { kind: "hub", value: "" });
    await page("/sightings/year/1952", { kind: "year", value: "1952" });
    const prepare = db.prepare.bind(db);
    const failing = () => vi.spyOn(db, "prepare").mockImplementation(sql => !sql.includes("FROM browse_pages") ? prepare(sql)
      : { bind: () => ({ all: async () => { throw new Error("Invented read failure"); } }) } as unknown as D1PreparedStatement);
    // Archive first: this suite's copies carry no holder country, which the Archive shelf needs.
    let spy = failing();
    try { expect(await body("/archive")).toContain("— Sighting filters unavailable."); } finally { spy.mockRestore(); }
    const document = await copy(1);
    await db.prepare("UPDATE copies SET tags = ? WHERE document = ?").bind(JSON.stringify([{ kind: "date", text: "Label date" }]), document).run();
    spy = failing();
    try {
      const html = await body("/archive/" + document);
      expect(await links(html, "a.tg")).toEqual([]);
      expect((await elements(html, "span.tg")).map(el => el.text)).toEqual(["dateLabel date"]);
    } finally { spy.mockRestore(); }
  });

  // Mutation: browsePage orders cards itself, reads documents outside the stored list, or reads cards or collection titles per document.
  it("A browse view reads one summary row and one stored list then only its documents in the stored order", async () => {
    await page(countryPath, { documents: 3 });
    const [first, second] = [await copy(1), await copy(2)];
    await copy(3);
    await listed(countryPath, [second, first]);
    const statements: string[] = [], prepare = db.prepare.bind(db);
    const spy = vi.spyOn(db, "prepare").mockImplementation(sql => { statements.push(sql); return prepare(sql); });
    try {
      expect(await links(await body(countryPath), ".rs-card h3 a")).toEqual([second, first].map(id => "/archive/" + id));
      expect(statements.filter(sql => sql.includes("FROM browse_pages"))).toHaveLength(1);
      expect(statements.filter(sql => sql.includes("FROM browse_lists"))).toHaveLength(1);
      const cards = statements.filter(sql => sql.includes("FROM copies c"));
      expect(cards).toHaveLength(1);
      expect(cards[0]).toContain("c.document IN (SELECT value FROM json_each(?))");
      expect(cards[0]).not.toMatch(/\b(ORDER BY|LIMIT|OFFSET)\b/);
      expect(cards[0]).toContain("(SELECT count(*) FROM units WHERE document = c.document) AS pages");
      expect(statements.filter(sql => sql.startsWith("SELECT id, data FROM projects"))).toHaveLength(1);
    } finally { spy.mockRestore(); }
  });

});

describe("Archive page structured data", () => {
  const project = "us-records", file = project + "/reports";
  const license = "https://creativecommons.org/licenses/by/4.0/";
  const environment = () => ({ ...testEnv(), ENVIRONMENT: "production" as const });
  const seconds = () => Math.floor(Date.now() / 1000);
  const document = (n: number, collection = project) => collection + "/reports/d" + String(n).padStart(3, "0");
  async function collection(id = project, language = "en", state = "open") {
    await db.prepare(`INSERT INTO projects (id, kind, state, data, "commit", changed_at) VALUES (?, ?, ?, ?, ?, ?)`)
      .bind(id, "collection", state, JSON.stringify({ title: "Public records", holder: "Public office", language }), "fixture", 0).run();
    await db.prepare("INSERT INTO files (id, collection, opened_at, cut_at) VALUES (?, ?, ?, ?)")
      .bind(id + "/reports", id, 0, 1).run();
  }
  async function copy(n: number, options: Partial<DescriptionRow> & {
    collection?: string; revision?: number; state?: string; held?: boolean; published?: boolean; finished_at?: number;
  } = {}) {
    const row = { collection: project, revision: 1, state: "ready", held: false, published: true,
      finished_at: seconds() - 1, title: "Report " + n, printed_title: null, date: "1952-07-01", summary: "Stored but not shown.",
      event_date: "1952-07-01", sighting_country: "US", region: "US-NM", sightings: "one", ...options };
    const id = document(n, row.collection);
    const language = await db.prepare("SELECT data ->> '$.language' AS language FROM projects WHERE id = ?")
      .bind(row.collection).first<string>("language");
    if (row.revision === 1) {
      await db.prepare(`INSERT INTO units
        (id, collection, file, document, holder_page, state, text_use, scan_use, opened_at, changed_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .bind(id + "/page", row.collection, row.collection + "/reports", id, n, "not_started", row.held ? "held" : "publish", "none", 0, 0).run();
      if (row.published) await db.prepare(`INSERT INTO events (at, kind, action, idem_key, collection, document, ref, detail)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
        .bind(seconds() - 1, "finished", "published", "publication:" + id + ":1", row.collection, id, "a".repeat(40), "{}").run();
    }
    await db.prepare(`INSERT INTO copies (document, revision, event, state, claimed_at, collection, country, language, finished_at, "commit",
      title, printed_title, date, summary, event_date, sighting_country, region, sightings)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(id, row.revision, n, row.state, seconds(), row.collection, row.collection.split("-")[0], language, row.finished_at, "a".repeat(40),
        row.title, row.printed_title, row.date, row.summary, row.event_date, row.sighting_country, row.region, row.sightings).run();
    return id;
  }
  async function progress(documents: number | undefined, collection = project, age = 0) {
    await db.prepare("INSERT OR REPLACE INTO collection_totals (collection, as_of, data) VALUES (?, ?, ?)")
      .bind(collection, seconds() - age, JSON.stringify({ documents_finished: documents, documents_known: documents ?? 4 })).run();
  }
  async function body(path: string, requestOrigin = origin, exports = testEnv().EXPORTS) {
    const response = await app.request(requestOrigin + path, undefined, { ...environment(), EXPORTS: exports });
    expect(response.status, path).toBe(200);
    return response.text();
  }
  async function checkCrumbs(html: string, block: ReturnType<typeof structured>, requestOrigin = origin) {
    const shown = await elements(html, '.crumbs a, .crumbs [aria-current="page"]');
    expect(block.breadcrumb).toEqual({ "@type": "BreadcrumbList", itemListElement: shown.map((crumb, i) => ({
      "@type": "ListItem", position: i + 1, name: crumb.text,
      ...(crumb.attrs.href ? { item: requestOrigin + crumb.attrs.href } : {}),
    })) });
  }
  beforeEach(async () => { await collection(); });

  // Mutation: archiveBrowse lists every open project, drops paused collections, or changes its canonical on a search.
  it("Archive datasets name exactly the open and paused collections with ready public documents", async () => {
    await copy(1);
    await collection("br-records", "pt", "paused"); await copy(2, { collection: "br-records" });
    await collection("us-empty");
    await collection("us-held"); await copy(3, { collection: "us-held", held: true });
    await collection("us-unready"); await copy(4, { collection: "us-unready", state: "failed" });
    await collection("us-draft", "en", "draft"); await copy(5, { collection: "us-draft" });
    await progress(1); await progress(1, "br-records"); await progress(1, "us-draft");
    await progress(0, "us-empty"); await progress(0, "us-held"); await progress(0, "us-unready");
    for (const requestOrigin of [origin, "https://another.test"]) {
      for (const query of ["", "?q=Report"]) {
        const html = await body("/archive" + query, requestOrigin), block = structured(html);
        const description = (await elements(html, 'meta[name="description"]'))[0].attrs.content;
        expect(block).toEqual({ "@context": "https://schema.org", "@type": ["CollectionPage", "DataCatalog"], name: "Archive",
          url: requestOrigin + "/archive", description, inLanguage: "en",
          publisher: projectRef(requestOrigin),
          dataset: [{ "@type": "Dataset", "@id": requestOrigin + "/archive#catalogue", name: "Catalogue of government UFO and UAP collections",
            description: "871 collections in 63 countries and international bodies, with holder, languages, years and size.",
            url: requestOrigin + "/archive", creator: projectRef(requestOrigin), dateModified: catalogue.meta.made, isAccessibleForFree: true, license: "https://creativecommons.org/licenses/by/4.0/",
            distribution: [{ "@type": "DataDownload", encodingFormat: "text/csv", contentUrl: requestOrigin + "/data/catalogue.csv" }] }],
        });
        expect(description).toBe("871 collections of government UFO and UAP files from 63 countries and international bodies: who holds them, which are open for reading, and the text published so far.");
        expect((await elements(html, 'link[rel="canonical"]'))[0].attrs.href).toBe(requestOrigin + "/archive");
      }
    }
  });

  // Mutation: collectionPage recounts copies, changes or misplaces the approved paragraph, omits singular grammar, or translates English collections.
  it("Collection Dataset descriptions match the approved visible paragraph for singular plural and original languages", async () => {
    await copy(1);
    for (const language of ["en", "en-US", "pt"]) {
      await db.prepare("UPDATE projects SET data = json_set(data, '$.language', ?) WHERE id = ?").bind(language, project).run();
      for (const n of [1, 2345]) {
        await progress(n);
        const html = await body("/archive/" + project), block = structured(html);
        const expected = `Still Alone's transcriptions of the ${n === 1 ? "one published document" : "2,345 published documents"} from this collection${language === "pt" ? ", with checked English translations" : ""}. Each page was read by two independent agents of different owners; a third agent or a person settled the lines they disagreed on. Our transcriptions and descriptions are free to reuse under CC BY 4.0.`;
        expect((await elements(html, ".cp-head > div > p.cp-data")).map(el => el.text)).toEqual([expected]);
        expect(await elements(html, ".cp-head > div > dl.cp-facts")).toHaveLength(1);
        expect(html.indexOf('class="cp-data"')).toBeGreaterThan(html.indexOf('class="cp-facts"'));
        expect(block["@type"]).toBe("CollectionPage"); expect(block.inLanguage).toBe("en");
        expect(block.name).toBe((await elements(html, "h1"))[0].text);
        expect(block.mainEntity).toMatchObject({ "@type": "Dataset", "@id": origin + "/archive/" + project + "#dataset",
          name: block.name, description: expected, license, creator: { "@id": origin + "/#project" },
          url: "https://github.com/stillaloneorg/archive/tree/main/us/us-records" });
        expect(block.mainEntity.description.length).toBeGreaterThanOrEqual(50);
        expect(block.mainEntity.description.length).toBeLessThanOrEqual(5000);
        expect(block.about).toMatchObject({ "@type": ["Collection", "ArchiveComponent"], inLanguage: language });
        // Not mapped to one catalogue entry, so no single holder is claimed.
        expect(block.about).not.toHaveProperty("holdingArchive"); expect(block.about).not.toHaveProperty("sameAs");
        expect(block.about).not.toHaveProperty("license");
        expect(block.mainEntity).not.toHaveProperty("isBasedOn");
        await checkCrumbs(html, block);
      }
    }
  });

  // Mutation: publicCollections uses all revisions, held or failed copies, future publications, or sighting dates in its year range, or collectionPage reads copies for it.
  it("Collection coverage is the nightly year range of current public document dates stored on the CSV", async () => {
    await progress(2);
    await copy(1, { date: "1800" }); await copy(1, { revision: 2, date: "1955-01" });
    await copy(2, { date: "1977-10-12" }); await copy(3, { date: "1900", held: true });
    await copy(4, { date: "2010", state: "failed" }); await copy(5, { date: "2099", finished_at: seconds() + 86400 });
    await copy(6, { date: "not a date" });
    await collection("br-other", "pt"); await copy(7, { collection: "br-other", date: "1700" });
    const nightly = () => writeCsvs(db, testEnv().EXPORTS, seconds(), "production", []);
    await nightly();
    const spy = vi.spyOn(db, "prepare");
    try {
      expect(structured(await body("/archive/" + project)).mainEntity.temporalCoverage).toBe("1955/1977");
      expect(spy.mock.calls.map(([sql]) => sql).filter(sql => sql.includes("c.date"))).toEqual([]);
    } finally { spy.mockRestore(); }
    await db.prepare("UPDATE copies SET date = ? WHERE collection = ?").bind("1952", project).run();
    expect(structured(await body("/archive/" + project)).mainEntity.temporalCoverage).toBe("1955/1977");
    await nightly();
    expect(structured(await body("/archive/" + project)).mainEntity.temporalCoverage).toBe("1952");
    await db.prepare("UPDATE copies SET date = ? WHERE collection = ?").bind(null, project).run();
    await nightly();
    expect(structured(await body("/archive/" + project)).mainEntity).not.toHaveProperty("temporalCoverage");
  });

  // Mutation: collectionPage guesses the holder landing address, omits a known landing, or uses the production Git archive on staging.
  it("Collection Dataset provenance uses the catalogue landing and the environment archive folder", async () => {
    await collection("br-an", "pt"); await progress(1, "br-an"); await copy(1, { collection: "br-an" });
    const primary = catalogue.collections.find(item => item.id === archiveProjects["br-an"])!;
    for (const ENVIRONMENT of ["staging", "production"] as const) {
      const response = await app.request("https://another.test/archive/br-an?dir=desc", undefined, { ...testEnv(), ENVIRONMENT });
      expect(response.status).toBe(200);
      const html = await response.text(), block = structured(html);
      expect(block.url).toBe("https://another.test/archive/br-an");
      expect(block.mainEntity["@id"]).toBe("https://another.test/archive/br-an#dataset");
      expect(block.mainEntity.creator).toEqual(projectRef("https://another.test"));
      expect(block.mainEntity.isBasedOn).toBe(primary.landing);
      expect(block.about).toMatchObject({ sameAs: primary.landing, holdingArchive: { "@type": "ArchiveOrganization", name: "Public office" } });
      expect(block.mainEntity.url).toBe(`https://github.com/stillaloneorg/archive${ENVIRONMENT === "staging" ? "-staging" : ""}/tree/main/br/br-an`);
      await checkCrumbs(html, block, "https://another.test");
    }
  });

  // Mutation: collectionPage links a missing or stale CSV, puts it before the paragraph, omits a fresh distribution, or fetches the body instead of one head.
  it("Collection CSV links and distributions share one head lookup and the public route freshness boundary", async () => {
    await progress(1); await copy(1);
    const bucket = testEnv().EXPORTS;
    const object = await bucket.put("site/data/us-records.csv", "id\r\n");
    const clock = Date.now(), spy = vi.spyOn(Date, "now").mockReturnValue(clock);
    try {
      for (const age of [null, 47 * 3600 * 1000, 48 * 3600 * 1000, 48 * 3600 * 1000 + 1]) {
        const head = vi.fn(async (_key: string) => age === null ? null : { ...object, uploaded: new Date(clock - age) });
        const get = vi.fn(async (key: string) => {
          const stored = await bucket.get(key);
          return age === null || !stored ? null : { ...stored, body: stored.body, uploaded: new Date(clock - age) };
        });
        const wrapped = new Proxy(bucket, { get(target, key) {
          if (key === "head") return head;
          if (key === "get") return get;
          const value = Reflect.get(target, key); return typeof value === "function" ? value.bind(target) : value;
        } });
        const html = await body("/archive/" + project, "https://another.test", wrapped), block = structured(html);
        const fresh = age !== null && age <= 48 * 3600 * 1000;
        expect(head.mock.calls).toEqual([["site/data/us-records.csv"]]); expect(get).not.toHaveBeenCalled();
        expect(await elements(html, ".cp-data")).toHaveLength(1);
        const links = await elements(html, ".cp-csv a");
        expect(links).toEqual(fresh ? [{ attrs: { href: "/data/us-records.csv" }, text: "Download the document list (CSV)" }] : []);
        if (fresh) {
          expect(html.indexOf('class="cp-csv"')).toBeGreaterThan(html.indexOf('class="cp-data"'));
          expect(block.mainEntity.distribution).toEqual([{ "@type": "DataDownload", encodingFormat: "text/csv",
            contentUrl: "https://another.test/data/us-records.csv" }]);
        }
        else expect(block.mainEntity).not.toHaveProperty("distribution");
        const download = await app.request(origin + "/data/us-records.csv", undefined, { ...environment(), EXPORTS: wrapped });
        expect(download.status).toBe(fresh ? 200 : 404);
      }
    } finally { spy.mockRestore(); }
  });

  // Mutation: collectionPage falls back to a copy count or emits Dataset and CSV markup for missing stale zero or invalid totals.
  it("Missing stale zero and invalid collection totals leave the Dataset paragraph and CSV absent", async () => {
    await copy(1); await testEnv().EXPORTS.put("site/data/us-records.csv", "id\r\n");
    const head = vi.spyOn(testEnv().EXPORTS, "head");
    try {
      for (const value of ["missing", "zero", "gap", "stale", "invalid"]) {
        if (value !== "missing") await progress(value === "zero" ? 0 : value === "gap" ? undefined : 1, project, value === "stale" ? 901 : 0);
        if (value === "invalid") await db.prepare("UPDATE collection_totals SET data = ? WHERE collection = ?").bind("not json", project).run();
        const html = await body("/archive/" + project), block = structured(html);
        expect(await elements(html, ".cp-data, .cp-csv")).toEqual([]);
        expect(block).not.toHaveProperty("mainEntity");
        expect(block["@type"]).toBe("CollectionPage");
      }
      expect(head).not.toHaveBeenCalled();
    } finally { head.mockRestore(); }
  });

  // Mutation: archiveFile lists held documents, reorders or invents document URLs, or makes breadcrumbs differ from their visible trail.
  it("File ItemList addresses and breadcrumb names match the documents and crumbs shown", async () => {
    await copy(1); await copy(2); await copy(3, { held: true });
    const html = await body("/archive/" + file, "https://another.test"), block = structured(html);
    const links = await elements(html, ".ft tbody a");
    expect(links.map(el => el.attrs.href)).toEqual([1, 2].map(n => "/archive/" + document(n)));
    expect(block).toMatchObject({ "@type": "CollectionPage", name: (await elements(html, "h1"))[0].text,
      url: "https://another.test/archive/" + file, inLanguage: "en",
      about: { "@type": "ArchiveComponent", name: (await elements(html, "h1"))[0].text, identifier: file,
        holdingArchive: { "@type": "ArchiveOrganization", name: "Public office" }, isPartOf: "https://another.test/archive/" + project } });
    expect(block.mainEntity).toEqual({ "@type": "ItemList", numberOfItems: 2, itemListElement: links.map((el, i) => ({
      "@type": "ListItem", position: i + 1, url: "https://another.test" + el.attrs.href,
    })) });
    await checkCrumbs(html, block, "https://another.test");
    expect(block).not.toHaveProperty("hasPart");
  });

  it("A 300-document Blue Book file stays under budget and lists the same 50 documents in HTML and JSON-LD", async () => {
    const id = "us-bluebook/28921348", path = "/archive/" + id, site = "https://stillalone.org";
    await collection("us-bluebook");
    await db.prepare("UPDATE files SET id = ? WHERE collection = 'us-bluebook'").bind(id).run();
    await db.prepare(`INSERT INTO units (id, collection, file, document, holder_page, state, text_use, scan_use, opened_at, changed_at)
      WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 300)
      SELECT ?1 || printf('/p%03d', i), 'us-bluebook', ?1, ?1 || printf('/d%03d', i), i,
        'not_started', 'publish', 'shown', 1, 2 FROM n`).bind(id).run();
    await db.prepare("INSERT INTO collection_totals (collection, as_of, data) VALUES ('us-bluebook', ?, ?)")
      .bind(seconds(), JSON.stringify({ documents_finished: 0, documents_known: 300 })).run();
    const address = (n: number) => path + (n === 1 ? "" : "?page=" + n);
    for (let page = 1; page <= 6; page++) {
      const response = await app.request(site + address(page), undefined, environment());
      expect(response.status).toBe(200);
      expect(response.headers.get("X-Robots-Tag")).toBe("noindex"); // Nothing in this file is published.
      const html = await response.text();
      expect(new TextEncoder().encode(html).byteLength).toBeLessThan(120_000);
      expect(html).toContain('rel="canonical" href="' + site + path + '"');
      expect(html).toContain("0 of 300 documents");
      const expected = Array.from({ length: 50 }, (_, i) => path + "/d" + String((page - 1) * 50 + i + 1).padStart(3, "0"));
      expect((await elements(html, ".ft tbody a")).map(el => el.attrs.href)).toEqual(expected);
      const block = structured(html);
      expect(block.about).toMatchObject({ "@type": "ArchiveComponent", identifier: id });
      expect(block.mainEntity).toEqual({ "@type": "ItemList", numberOfItems: 50,
        itemListElement: expected.map((url, i) => ({ "@type": "ListItem", position: i + 1, url: site + url })) });
      expect((await elements(html, ".file-paging a")).map(el => [el.text, el.attrs.href])).toEqual([
        ...(page > 1 ? [["Previous", address(page - 1)]] : []),
        ...(page < 6 ? [["Next", address(page + 1)]] : []),
      ]);
    }
    expect((await app.request(site + path + "/d001", undefined, environment())).headers.get("X-Robots-Tag")).toBe("noindex");
    const past = await app.request(site + address(7), undefined, environment());
    expect(past.status).toBe(404);
    expect(past.headers.get("Cache-Control")).toBe("private, no-cache");
    const line = await app.request(site + path + "/p300/l1", undefined, environment());
    expect(line.status).toBe(302);
    expect(line.headers.get("Location")).toBe(path + "/d300#p300-l1");
    expect((await app.request(site + path + "/d300", undefined, environment())).status).toBe(200);
  });

  it("File pages exclude d000, keep held rows unlinked and reject invalid page numbers", async () => {
    await db.prepare(`INSERT INTO units (id, collection, file, document, holder_page, state, text_use, opened_at, changed_at)
      WITH RECURSIVE n(i) AS (SELECT 0 UNION ALL SELECT i + 1 FROM n WHERE i < 52)
      SELECT ?1 || printf('/p%03d', i + 1), ?2, ?1, ?1 || printf('/d%03d', i), i + 1,
        'not_started', CASE WHEN i = 51 THEN 'held' ELSE 'publish' END, 1, 2 FROM n`).bind(file, project).run();
    const path = "/archive/" + file;
    const html = await body(path + "?page=2");
    expect(await elements(html, ".ft tbody tr")).toHaveLength(2);
    expect(html).toContain("Held back: not shown on this site");
    expect(html).not.toContain(document(51));
    expect(structured(html).mainEntity).toEqual({ "@type": "ItemList", numberOfItems: 1,
      itemListElement: [{ "@type": "ListItem", position: 1, url: origin + path + "/d052" }] });
    expect((await elements(html, ".file-paging a")).map(el => el.attrs.href)).toEqual([path]);
    for (const value of ["0", "01", "1.5", "1&page=2", "9007199254740992"]) {
      expect((await app.request(origin + path + "?page=" + value, undefined, environment())).status, value).toBe(404);
    }
  });

  // Mutation: archiveDocument keeps ArchiveComponent at the root, uses the page language for the original, or publishes an unseen summary.
  it("Document WebPage and archive component match the visible title facts printed title and breadcrumbs", async () => {
    await db.prepare("UPDATE projects SET data = json_set(data, '$.language', ?) WHERE id = ?").bind("pt", project).run();
    const id = await copy(1, { printed_title: "Printed title" });
    const html = await body("/archive/" + id + "?view=both&page=p001", "https://another.test"), block = structured(html);
    expect(block).toMatchObject({ "@context": "https://schema.org", "@type": "WebPage", name: (await elements(html, "h1"))[0].text,
      url: "https://another.test/archive/" + id, inLanguage: "en",
      mainEntity: { "@type": "ArchiveComponent", name: (await elements(html, "h1"))[0].text, alternateName: "Printed title",
        identifier: id, inLanguage: "pt", dateCreated: "1952-07-01", materialExtent: "1 page", license,
        holdingArchive: { "@type": "ArchiveOrganization", name: "Public office" }, isPartOf: "https://another.test/archive/" + project,
        url: "https://github.com/stillaloneorg/archive/commit/" + "a".repeat(40),
        spatialCoverage: { "@type": "Place", name: "New Mexico, United States" }, temporalCoverage: "1952-07-01" } });
    expect(block).not.toHaveProperty("description");
    expect(await elements(html, ".summary")).toEqual([]); expect(html).not.toContain("Stored but not shown.");
    expect((await elements(html, ".h1-en"))[0].text).toBe("Original title: " + block.mainEntity.alternateName);
    expect((await elements(html, 'meta[name="description"]'))[0].attrs.content).toBe("Report 1");
    expect((await elements(html, 'link[rel="canonical"]'))[0].attrs.href).toBe(block.url);
    await checkCrumbs(html, block, "https://another.test");
  });

  // Mutation: archiveDocument uses free text or unknown place codes, or keeps spatial and temporal coverage for multiple or unspecified sightings.
  it("Document sighting coverage uses known codes only and requires exactly one sighting", async () => {
    const fixtures = [
      { sightings: "one", sighting_country: "US", region: "US-XX", name: "United States", event_date: "1952" },
      { sightings: "one", sighting_country: "BR", region: "US-NM", name: "Brazil", event_date: "1952" },
      { sightings: "one", sighting_country: "XX", region: "US-NM", name: null, event_date: "1952" },
      { sightings: "one", sighting_country: null, region: null, name: null, event_date: null },
      { sightings: "multiple", sighting_country: "US", region: "US-NM", name: null, event_date: "1952" },
      { sightings: null, sighting_country: "US", region: "US-NM", name: null, event_date: "1952" },
    ];
    for (const [i, fixture] of fixtures.entries()) {
      const { name, ...fields } = fixture;
      const id = await copy(i + 1, fields), entity = structured(await body("/archive/" + id)).mainEntity;
      if (name) expect(entity.spatialCoverage).toEqual({ "@type": "Place", name });
      else expect(entity).not.toHaveProperty("spatialCoverage");
      if (fields.sightings === "one" && fields.event_date) expect(entity.temporalCoverage).toBe(fields.event_date);
      else expect(entity).not.toHaveProperty("temporalCoverage");
    }
  });

  // Mutation: archiveDocument emits alternateName dateCreated or a commit URL when the corresponding visible value is absent or unpublished.
  it("Documents omit an absent printed title invalid date and unpublished commit", async () => {
    const id = await copy(1, { printed_title: null, date: "invalid date", published: false });
    const block = structured(await body("/archive/" + id));
    for (const field of ["alternateName", "dateCreated", "url", "spatialCoverage", "temporalCoverage"]) expect(block.mainEntity).not.toHaveProperty(field);
  });

  // Mutation: a row 16 structured block bypasses Shell JSON escaping or a page keeps the old stylesheet URL.
  it("All four Archive page blocks escape closing script titles and use the new stylesheet with Sightings", async () => {
    const title = "Report </script><b> & title";
    await db.prepare("UPDATE projects SET data = json_set(data, '$.title', ?) WHERE id = ?").bind(title, project).run();
    const id = await copy(1, { title, printed_title: title }); await progress(1);
    await rebuildBrowsePages(db, seconds());
    for (const path of ["/archive", "/archive/" + project, "/archive/" + file, "/archive/" + id, "/sightings/place/us"]) {
      const html = await body(path), block = structured(html);
      const encoded = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)![1];
      expect(encoded).not.toMatch(/<\/script/i); expect(encoded).not.toMatch(/[<>&]/);
      expect(html).not.toContain("</script><b>");
      if (path.startsWith("/archive/")) {
        // A file page is named by its file; the title still reaches its breadcrumb, escaped.
        expect(block.name).toBe(path === "/archive/" + file ? file.slice(project.length + 1) : title);
        expect(encoded).toContain("\\u003c/script");
      }
      expect((await elements(html, 'link[rel="stylesheet"]')).map(el => el.attrs.href)).toContain(path === "/archive" ? "/assets/archive/v5/archive.css" : "/assets/archive/v8/archive.css");
    }
  });
});

// Nightly public objects use only EXPORTS/site; every IndexNow request below is injected.
import { csvHeader, csvPartSize, csvPutSize, writeCsv, writeCsvs } from "../src/discovery/csv";
import { indexNowBatchSize, indexNowDifference, postIndexNow } from "../src/discovery/indexnow";
import { writeLlms } from "../src/discovery/llms";
import { pageAddresses, sitemapShardSize, writeSitemap, urlset } from "../src/discovery/sitemap";
import { siteOrigin } from "../src/discovery/site";

describe("Nightly public exports", () => {
  const S = 1_800_000_000, project = "us-records", file = project + "/reports";
  const publicOrigin = "https://stillalone.org", publicKey = "0123456789abcdef0123456789abcdef";
  const document = (n: number) => file + "/d" + String(n).padStart(3, "0");
  const address = (n: number) => publicOrigin + "/archive/" + document(n);
  const bucket = () => testEnv().EXPORTS;
  const fakeFetch = () => vi.fn(async (_input: string, _init: RequestInit) => new Response(null, { status: 200 }));
  function proxyBucket(overrides: Record<string, unknown>, base = bucket()): R2Bucket {
    return new Proxy(base, { get(target, key) {
      if (typeof key === "string" && key in overrides) return overrides[key];
      const value = Reflect.get(target, key);
      return typeof value === "function" ? value.bind(target) : value;
    } });
  }
  function environment(production = true, exports = bucket(), database = db) {
    return { ...testEnv(), DB: database, EXPORTS: exports,
      ENVIRONMENT: production ? "production" : "staging", INDEXNOW_KEY: publicKey };
  }
  async function collection(id = project, state = "open") {
    await db.prepare(`INSERT INTO projects (id, kind, state, data, "commit", changed_at) VALUES (?, ?, ?, ?, ?, ?)`)
      .bind(id, "collection", state === "closed" ? "draft" : state, JSON.stringify({ title: id === project ? "Public records" : id,
        holder: "Public office", language: "en" }), "fixture", 0).run();
    await db.prepare("INSERT INTO files (id, collection, opened_at, cut_at) VALUES (?, ?, ?, ?)")
      .bind(id + "/reports", id, 0, 1).run();
  }
  async function copy(n: number, options: Partial<DescriptionRow> & {
    collection?: string; revision?: number; finished_at?: number; state?: string;
  } = {}) {
    const row = { collection: project, revision: 1, finished_at: S, state: "ready", title: "Report " + n,
      summary: "Checked summary.", facts_sentence: "Checked facts.", summary_reported_at: null,
      doc_type: "report", date: "1952-07-01", sightings: "one", event_date: "1952-07-01",
      place: "Socorro", region: "US-NM", sighting_country: "US", conclusion: "unidentified", named_case: null, ...options };
    const id = row.collection + "/reports/d" + String(n).padStart(3, "0");
    await db.prepare(`INSERT INTO copies (document, revision, event, state, claimed_at, collection, finished_at,
      "commit", title, summary, facts_sentence, summary_reported_at, doc_type, date, sightings, event_date,
      place, region, sighting_country, conclusion, named_case, excerpt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(id, row.revision, n, row.state, S, row.collection, row.finished_at, "commit-" + n,
        row.title, row.summary, row.facts_sentence, row.summary_reported_at, row.doc_type, row.date,
        row.sightings, row.event_date, row.place, row.region, row.sighting_country, row.conclusion, row.named_case, "PRIVATE TRANSCRIPTION SENTINEL").run();
    if (row.revision === 1) {
      await db.prepare(`INSERT INTO units (id, collection, file, document, state, text_use, opened_at, changed_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
        .bind(id + "/page", row.collection, row.collection + "/reports", id, "finished", "publish", S, S).run();
    }
    const original = "us/" + row.collection + "/reports/" + id.split("/").at(-1) + ".md";
    await db.prepare(`INSERT INTO publications (document, revision, file, repository, branch, files, state, opened_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(id, row.revision, row.collection + "/reports", "stillaloneorg/archive", "publish/fixture-" + n,
        JSON.stringify({ [original]: { blob: "blob", sha256: "digest" } }), "merged", S).run();
    await testEnv().SCANS.put(`published/${id}/r${row.revision}.json`, JSON.stringify({ text: "PRIVATE TRANSCRIPTION SENTINEL" }));
    return id;
  }
  async function text(key: string) {
    const object = await bucket().get("site/" + key);
    expect(object, key).not.toBeNull();
    return object!.text();
  }
  const run = (exports = bucket(), options = {}, production = true, at = S) =>
    runDiscovery(environment(production, exports), at, { fetch: fakeFetch(), ...options });
  const get = (path: string, production = true, exports = bucket()) =>
    app.request(origin + path, undefined, environment(production, exports));
  beforeEach(async () => { await collection(); });

  // Mutation: runDiscovery counts only browse rows or counts IndexNow requests as written objects.
  it("A successful job returns the browse row count plus every written public object", async () => {
    await copy(1);
    const changed = await run();
    const count = await db.prepare("SELECT count(*) AS n FROM browse_pages").first<number>("n");
    expect(changed).toBe(count! + 6); // CSV, country pictures, pages, documents, index and llms.txt
    expect((await bucket().list({ prefix: "site/" })).objects).toHaveLength(6);
  });

  // Mutation: writeCsvs leaves the CSV of a collection whose last public document is held, or deletes another collection's.
  it("A collection whose last public document is held loses its CSV on the next run", async () => {
    const held = await copy(1);
    await collection("br-records"); await copy(2, { collection: "br-records" });
    await run();
    expect((await get("/data/us-records.csv")).status).toBe(200);
    await db.prepare("UPDATE units SET text_use = ? WHERE document = ?").bind("held", held).run();
    await run(bucket(), {}, true, S + 10);
    expect((await get("/data/us-records.csv")).status).toBe(404);
    expect(await bucket().head("site/data/us-records.csv")).toBeNull();
    expect((await get("/data/br-records.csv")).status).toBe(200);
  });

  // Mutation: writeCsvs stops deleting stale CSVs at the first failed delete.
  it("One failed CSV delete leaves the other stale CSVs deleted", async () => {
    await copy(1);
    for (const key of ["site/data/a-gone.csv", "site/data/b-gone.csv"]) await bucket().put(key, "stale");
    const notes: string[] = [], real = bucket();
    const wrapped = proxyBucket({ delete: async (key: string) => {
      if (key === "site/data/a-gone.csv") throw new Error("delete failed");
      return real.delete(key);
    } });
    await writeCsvs(db, wrapped, S, "production", notes);
    expect(await bucket().head("site/data/b-gone.csv")).toBeNull();
    expect(notes).toEqual(["csv cleanup failed"]);
  });

  // Mutation: csvRows selects old revisions, exposes excerpt, drops a listed column, or reconstructs the archive path.
  it("CSV has the exact header and one ordered row per current public copy", async () => {
    await copy(2); await copy(1); await copy(1, { revision: 2, title: "Revised report" });
    await db.prepare("UPDATE publications SET files = ? WHERE document = ? AND revision = ?")
      .bind(JSON.stringify({ "us/us-records/recorded-folder/d001.md": { blob: "blob", sha256: "digest" } }), document(1), 2).run();
    await run();
    expect(await text("data/us-records.csv")).toBe(csvHeader
      + `${document(1)},Revised report,Checked summary.,report,1952-07-01,one,1952-07-01,Socorro,US-NM,US,unidentified,,${address(1)},us/us-records/recorded-folder/d001.md\r\n`
      + `${document(2)},Report 2,Checked summary.,report,1952-07-01,one,1952-07-01,Socorro,US-NM,US,unidentified,,${address(2)},us/us-records/reports/d002.md\r\n`);
  });

  // Mutation: CSV field quoting omits commas, doubled quotes, line breaks, or the reported-summary switch.
  it("CSV quotes commas quotes and line breaks and substitutes reported summaries", async () => {
    await copy(1, { summary: 'A light, called "bright".\nSecond line.' });
    await copy(2, { summary: "Reported summary must disappear", summary_reported_at: S });
    await copy(3, { summary: "Line one\r\nline two" });
    await run();
    const csv = await text("data/us-records.csv");
    expect(csv).toContain(',"A light, called ""bright"".\nSecond line.",report,');
    expect(csv).toContain(`${document(2)},Report 2,Checked facts.,`);
    // A line break alone also forces quoting (RFC 4180).
    expect(csv).toContain(',"Line one\r\nline two",report,');
    expect(csv).not.toContain("Reported summary must disappear");
    expect(csv.charCodeAt(0)).not.toBe(0xfeff);
    expect(csv.endsWith("\r\n")).toBe(true);
  });

  // Mutation: an export omits currentPublicCopy, reads SCANS, or includes copies.excerpt.
  it("Held closed future and failed copies and transcription sentinels stay out of every public object and ping", async () => {
    await copy(1); await run();
    await copy(2);
    const held = await copy(3);
    await db.prepare("UPDATE units SET text_use = ? WHERE document = ?").bind("held", held).run();
    await collection("closed-records", "closed"); await copy(4, { collection: "closed-records" });
    await copy(5, { finished_at: S + 1 }); await copy(6, { state: "failed" });
    await collection("paused-records", "paused"); await copy(7, { collection: "paused-records" });
    const send = fakeFetch();
    await run(bucket(), { fetch: send });
    const objects = await bucket().list({ prefix: "site/" });
    const output = (await Promise.all(objects.objects.map(async object => (await bucket().get(object.key))!.text()))).join("\n")
      + JSON.stringify(send.mock.calls);
    expect(output).not.toContain("PRIVATE TRANSCRIPTION SENTINEL");
    for (const id of [document(3), "closed-records/reports/d004", document(5), document(6)]) expect(output).not.toContain(id);
    expect(await bucket().head("site/data/closed-records.csv")).toBeNull();
    expect(await text("data/paused-records.csv")).toContain("paused-records/reports/d007");
    expect(output).toContain("Socorro"); // place is deliberately a listed checked field.
  });

  // Mutation: csvRows stops at the first 5000 rows or replaces keyset pagination with OFFSET.
  it("CSV reads five thousand rows per keyset page and continues at the last id", async () => {
    const reads: { sql: string; bound: unknown[] }[] = [];
    const base = { title: "Report", summary: null, summary_reported_at: null, facts_sentence: null,
      doc_type: null, date: null, sightings: null, event_date: null, place: null, region: null,
      sighting_country: null, conclusion: null, named_case: null, files: null };
    const first = Array.from({ length: 5000 }, (_, n) => ({ ...base, document: "doc-" + String(n).padStart(5, "0") }));
    const database = new Proxy(db, { get(target, key) {
      if (key === "prepare") return (sql: string) => {
        if (sql.includes("count(*) AS documents")) return { bind: () => ({ all: async () => ({ results: [{ id: project }] }) }) };
        if (sql.includes("AS files")) return { bind: (...bound: unknown[]) => {
          reads.push({ sql, bound });
          return { all: async () => ({ results: reads.length === 1 ? first : [{ ...base, document: "doc-05000" }] }) };
        } };
        return target.prepare(sql);
      };
      const value = Reflect.get(target, key); return typeof value === "function" ? value.bind(target) : value;
    } });
    await writeCsvs(database, bucket(), S, "staging", []);
    expect(reads.map(row => row.bound)).toEqual([[S, project, "", 5000], [S, project, "doc-04999", 5000]]);
    expect(reads.every(row => !/\bOFFSET\b|c\.excerpt|c\.\*/i.test(row.sql))).toBe(true);
    expect((await text("data/us-records.csv")).split("\r\n")).toHaveLength(5003);
  });

  // Mutation: writeCsv accumulates the whole file, emits unequal non-final parts, or never completes multipart.
  it("CSV multipart uses fixed five MiB nonfinal parts and preserves UTF eight bytes", async () => {
    // Five MiB is R2's documented non-final minimum; only the PUT threshold is tiny.
    const size = 5 * 1024 * 1024, lengths: number[] = [];
    const real = bucket();
    const wrapped = proxyBucket({ createMultipartUpload: async (key: string) => {
      const upload = await real.createMultipartUpload(key);
      return new Proxy(upload, { get(target, key) {
        if (key === "uploadPart") return (number: number, bytes: Uint8Array) => {
          lengths.push(bytes.byteLength); return target.uploadPart(number, bytes);
        };
        const value = Reflect.get(target, key); return typeof value === "function" ? value.bind(target) : value;
      } });
    } });
    async function* body() { for (let n = 0; n < 10240; n++) yield "é" + "x".repeat(1022); yield "tail\r\n"; }
    await writeCsv(wrapped, "site/data/multipart.csv", body(), 16, size);
    expect(lengths).toEqual([size, size, 6]);
    const object = (await real.get("site/data/multipart.csv"))!;
    expect(object.size).toBe(2 * size + 6);
    expect((await object.text()).endsWith("tail\r\n")).toBe(true);
    expect(csvPutSize).toBe(size); expect(csvPartSize).toBe(2 * size);
  });

  // Mutation: each CSV allocates its own ten MiB buffer, or a short CSV keeps the end of the longer one before it.
  it("Every CSV of a night shares one buffer", async () => {
    await copy(1, { title: "A much longer title than the next collection has" });
    await collection("zz-records"); await copy(2, { collection: "zz-records", title: "Short" });
    const real = bucket(), buffers = new Set<ArrayBufferLike>();
    const wrapped = proxyBucket({ put: async (key: string, value: Uint8Array, options?: R2PutOptions) => {
      buffers.add(value.buffer); return real.put(key, value, options);
    } });
    const { written } = await writeCsvs(db, wrapped, S, "staging", []);
    expect(written).toBe(2); expect(buffers.size).toBe(1);
    expect((await text("data/us-records.csv")).split("\r\n")).toHaveLength(3);
    const last = await text("data/zz-records.csv");
    expect(last.split("\r\n")).toHaveLength(3); expect(last).toContain("Short"); expect(last).not.toContain("much longer");
  });

  // Mutation: writeCsv leaves an unfinished upload on failure or overwrites an object before complete.
  it("A failed multipart upload aborts and preserves the previous object", async () => {
    await bucket().put("site/data/failed.csv", "previous");
    const abort = vi.fn(async () => {});
    const wrapped = proxyBucket({ createMultipartUpload: async () => ({ uploadPart: async () => { throw new Error("part failed"); }, abort }) });
    async function* body() { yield "01234567890123456789"; }
    await expect(writeCsv(wrapped, "site/data/failed.csv", body(), 4, 8)).rejects.toThrow("part failed");
    expect(abort).toHaveBeenCalledTimes(1);
    expect(await text("data/failed.csv")).toBe("previous");
  });

  // Mutation: a failed CSV stops other collections, deletes the old object, or advertises a missing CSV in llms.txt.
  it("CSV failures keep previous objects name the collection in job runs and link only existing downloads", async () => {
    await copy(1); await collection("missing-records"); await copy(2, { collection: "missing-records" });
    await collection("other-records"); await copy(3, { collection: "other-records" });
    await bucket().put("site/data/us-records.csv", "previous");
    const real = bucket();
    const wrapped = proxyBucket({ put: async (key: string, value: string) => {
      if (key === "site/data/us-records.csv" || key === "site/data/missing-records.csv") throw new Error("put failed");
      return real.put(key, value);
    } });
    await expect(runJob(db, "discovery", S, () => run(wrapped))).rejects.toThrow("csv missing-records failed");
    expect((await rows("SELECT note FROM job_runs WHERE job = ?", "discovery"))[0].note).toContain("csv us-records failed");
    expect(await text("data/us-records.csv")).toBe("previous");
    const llms = await text("llms.txt");
    expect(llms).toContain("/data/us-records.csv"); expect(llms).toContain("/data/other-records.csv");
    expect(llms).not.toContain("/data/missing-records.csv");
    expect(await bucket().head("site/data/other-records.csv")).not.toBeNull();
  });

  // Mutation: writeLlms links a CSV fallback whose public route already refuses it as stale.
  it("Llms text omits a stale CSV fallback while retaining the published collection", async () => {
    await copy(1); await bucket().put("site/data/us-records.csv", "previous");
    const real = bucket();
    const wrapped = proxyBucket({
      put: async (key: string, value: string) => {
        if (key === "site/data/us-records.csv") throw new Error("write failed");
        return real.put(key, value);
      },
      head: async (key: string) => {
        const object = await real.head(key);
        return object && { ...object, uploaded: new Date(Date.now() - 49 * 3600 * 1000) };
      },
    });
    await expect(run(wrapped)).rejects.toThrow("csv us-records failed");
    expect(await text("llms.txt")).toContain("1 published document");
    expect(await text("llms.txt")).not.toContain("/data/us-records.csv");
  });

  // Mutation: writeSitemap includes noindex browse rows, reorders documents, writes the index first, keeps excess shards, or leaves out a static page.
  it("Production sitemap splits documents by id writes the index last and removes excess shards", async () => {
    for (const n of [3, 1, 2]) await copy(n);
    await rebuildBrowsePages(db, S);
    await bucket().put("site/sitemap-documents-8.xml", "stale");
    const writes: string[] = [], real = bucket();
    const wrapped = proxyBucket({ put: async (key: string, value: string) => { writes.push(key); return real.put(key, value); } });
    await writeSitemap(db, wrapped, S, "production", [], 2);
    expect(writes).toEqual(["site/sitemap-pages.xml", "site/sitemap-documents-1.xml", "site/sitemap-documents-2.xml", "site/sitemap.xml"]);
    expect(await text("sitemap-documents-1.xml")).toBe(urlset([
      { address: address(1), lastmod: "2027-01-15" }, { address: address(2), lastmod: "2027-01-15" },
    ]));
    expect(await text("sitemap-documents-2.xml")).toContain(address(3));
    const pages = await text("sitemap-pages.xml");
    expect(pages).toContain(publicOrigin + "/archive/us-records/reports");
    expect(pages).toContain(publicOrigin + "/archive/us-records");
    expect(pages).not.toContain(publicOrigin + "/sightings</loc>");
    expect(pages).not.toContain("/sightings/year/1952"); // same membership as its decade
    for (const p of ["/", "/progress", "/take-part", "/docs", "/about", "/roadmap", "/terms", "/support", "/removal-requests"])
      expect(pages).toContain(`<url><loc>${publicOrigin}${p}</loc></url>`);
    // A collection's date is its record's change or its newest document; Archive takes the newest, Benchmark its data's date.
    for (const [p, date] of [["/archive", "2027-01-15"], ["/archive/us-records", "2027-01-15"], ["/benchmark", data.written]])
      expect(pages).toContain(`<url><loc>${publicOrigin}${p}</loc><lastmod>${date}</lastmod></url>`);
    expect(await text("sitemap.xml")).toContain("/sitemap-documents-2.xml</loc><lastmod>2027-01-15</lastmod></sitemap>");
    expect(await bucket().head("site/sitemap-documents-8.xml")).toBeNull();
    expect(await text("sitemap.xml")).not.toContain("documents-8.xml");
    expect(sitemapShardSize).toBe(50_000);
  });

  // Mutation: the files' addresses are looked up from every file of the site, which overloaded D1 on 29 December 2026.
  it("The sitemap finds the files of published documents without reading the files that have none", async () => {
    for (const n of [1, 2, 1000]) await copy(n);
    await db.prepare(`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 2000)
      INSERT INTO files (id, collection, opened_at) SELECT ? || '/waiting-' || i, ?, 0 FROM n`).bind(project, project).run();
    const prepared = vi.spyOn(db, "prepare");
    const addresses = (await pageAddresses(db, S, "production")).map(row => row.address);
    const statements = prepared.mock.calls.map(([sql]) => sql).filter(sql => sql.includes("copies c")); prepared.mockRestore();
    expect(addresses.filter(address => address.startsWith(publicOrigin + "/archive/us-records/"))).toEqual([publicOrigin + "/archive/us-records/reports"]);
    expect(statements).toHaveLength(2);
    for (const sql of statements) expect((await db.prepare(sql).bind(S).all()).meta.rows_read).toBeLessThan(200);
  });

  // Mutation: a shard failure lists a missing shard, omits an existing fallback, or aborts the index write.
  it("The sitemap index lists successful shards and existing fallbacks only", async () => {
    for (const n of [1, 2, 3]) await copy(n);
    await bucket().put("site/sitemap-documents-1.xml", "previous");
    const real = bucket(), notes: string[] = [];
    const wrapped = proxyBucket({ put: async (key: string, value: string) => {
      if (/documents-[12]\.xml$/.test(key)) throw new Error("write failed");
      return real.put(key, value);
    } });
    const result = await writeSitemap(db, wrapped, S, "production", notes, 1);
    expect(result.indexWritten).toBe(true);
    expect(notes).toHaveLength(2);
    const index = await text("sitemap.xml");
    expect(index).toContain("documents-1.xml"); expect(index).toContain("documents-3.xml");
    expect(index).not.toContain("documents-2.xml");
    expect(await text("sitemap-documents-1.xml")).toBe("previous");
  });

  // Mutation: urlset interpolates addresses without XML escaping.
  it("Sitemap addresses escape every XML delimiter", () => {
    expect(urlset([{ address: 'https://stillalone.org/a?b=<c>&d="e\'', lastmod: "" }]))
      .toContain('<loc>https://stillalone.org/a?b=&lt;c&gt;&amp;d=&quot;e&apos;</loc>');
  });

  // Mutation: runDiscovery reads a previous sitemap on staging, or the sitemap route serves a staging object.
  it("Staging never reads nor serves sitemap objects already in its bucket", async () => {
    await copy(1);
    // Reading this index would fail the job: its address is not the staging origin.
    await bucket().put("site/sitemap.xml", "<sitemapindex><sitemap><loc>https://elsewhere.test/sitemap-pages.xml</loc></sitemap></sitemapindex>");
    await bucket().put("site/sitemap-pages.xml", "<urlset><url><loc>https://staging.stillalone.org/old</loc></url></urlset>");
    const send = fakeFetch();
    await runDiscovery(environment(false), S, { fetch: send });
    expect(send).not.toHaveBeenCalled();
    for (const path of ["/sitemap.xml", "/sitemap-pages.xml"]) expect((await get(path, false)).status, path).toBe(404);
  });

  // Mutation: the staging job writes sitemap objects, pings IndexNow, or uses a production origin in its other exports.
  it("Staging writes its own CSV and llms addresses but never writes serves or pings a sitemap", async () => {
    await copy(1); const send = fakeFetch();
    await run(bucket(), { fetch: send }, false);
    expect((await bucket().list({ prefix: "site/sitemap" })).objects).toEqual([]);
    expect((await get("/sitemap.xml", false)).status).toBe(404);
    expect((await get("/sitemap-documents-1.xml", false)).status).toBe(404);
    expect(send).not.toHaveBeenCalled();
    expect(await text("data/us-records.csv")).toContain("https://staging.stillalone.org/archive/");
    expect(await text("llms.txt")).toContain("https://staging.stillalone.org/");
    expect(siteOrigin("unknown")).toBe("https://staging.stillalone.org");
  });

  // Mutation: writeLlms changes approved copy, links missing collections, includes work routes, or picks an older citation.
  it("Llms text matches the approved snapshot with existing collection browse data and citation links", async () => {
    await copy(1); await copy(2, { finished_at: S - 86400 }); await collection("empty-records");
    await run();
    expect(await text("llms.txt")).toBe(`# Still Alone

> ${descriptions.home}

How a document is read: two AI agents of different owners read each scanned page, and neither sees the other's reading. A third agent or a person settles the lines where they differ. The checked text goes into a public Git archive with both readings and every decision, and the archive's changes are stamped in Bitcoin every night.

2 documents are published; 2 collections are open or paused. Our transcriptions, translations and descriptions are free to reuse under CC BY 4.0; scans keep their holders' terms.

## Start here

- [Home](https://stillalone.org/): what is open for reading now
- [About](https://stillalone.org/about): who runs the project, how a page becomes text, and what it does not claim
- [Docs](https://stillalone.org/docs): how reading, checking and settling work
- [Archive](https://stillalone.org/archive): the catalogue of government UFO and UAP collections, by country and holder
- [Benchmark](https://stillalone.org/benchmark): UAP-Bench v2, how well AI models transcribe scanned UFO files
- [Progress](https://stillalone.org/progress): pages read, checked and published
- [Take part](https://stillalone.org/take-part): how a person or their agent can help
- [How to verify a document](https://stillalone.org/about#verify): check the text and its Bitcoin stamp yourself

## Collections

- [empty-records](https://stillalone.org/archive/empty-records): Public office, open for reading, none published yet
- [Public records](https://stillalone.org/archive/us-records): Public office, 2 published documents

## Countries

- [Government UFO and UAP files by country](https://stillalone.org/archive/country): every catalogued collection, open here or not
${heldIn.map(([code, country]) => `- [${country.name}](https://stillalone.org/archive/country/${code.toLowerCase()}): ${country.collections} collection${country.collections === 1 ? "" : "s"}`).join("\n")}

## Browse

- [UFO sighting records by place, year and named case](https://stillalone.org/archive)

## Data

- [Public records (CSV)](https://stillalone.org/data/us-records.csv)
- [Catalogue of government UFO and UAP collections (CSV)](https://stillalone.org/data/catalogue.csv)
- [Benchmark scores (CSV)](https://stillalone.org/benchmark/scoreboard.csv)
- [Git archive](https://github.com/stillaloneorg/archive)
- [Licence: CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

## How to cite

Still Alone, us-records/reports/d001, commit commit-1, https://stillalone.org/archive/us-records/reports/d001, CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/)
`);
    expect(await text("llms.txt")).not.toMatch(/\/(review|desk|dashboard|agents|work)(?:[\s/)]|$)/);
    await db.prepare("UPDATE copies SET state = ?").bind("failed").run();
    await rebuildBrowsePages(db, S);
    await writeLlms(db, bucket(), S, "production", new Set());
    expect(await text("llms.txt")).not.toMatch(/## (Browse|How to cite)/);
    expect(await text("llms.txt")).toContain("No document is published yet; 2 collections are open or paused.");
    await db.prepare("UPDATE copies SET state = ? WHERE document = ?").bind("ready", document(1)).run();
    await writeLlms(db, bucket(), S, "production", new Set());
    expect(await text("llms.txt")).toContain("1 published document\n");
  });

  it("A collection with nothing published", async () => {
    await collection("br-paused", "paused"); await collection("us-draft", "draft");
    await writeLlms(db, bucket(), S, "production", new Set());
    const llms = await text("llms.txt");
    expect(llms).toContain(`/archive/${project}): Public office, open for reading, none published yet`);
    expect(llms).toContain("/archive/br-paused): Public office, paused, none published yet");
    expect(llms).not.toContain("us-draft");
  });

  it("Files and documents stay out of search results until they have published text", async () => {
    const file = "/archive/" + project + "/reports", state = async (path: string) =>
      (await app.request("https://stillalone.org" + path, undefined, { ...testEnv(), ENVIRONMENT: "production" as const })).headers.get("X-Robots-Tag");
    expect(await state(file)).toBe("noindex");
    await copy(1, { finished_at: 1 });
    expect(await state(file)).toBeNull();
  });

  it("Browsing points at Archive", async () => {
    await copy(1); await run();
    const llms = await text("llms.txt");
    expect(llms).toContain("## Browse\n\n- [UFO sighting records by place, year and named case](" + publicOrigin + "/archive)");
    expect(llms).not.toContain("/sightings)");
  });

  it("The sitemap holds the list of countries and one page for each", async () => {
    await run();
    const pages = await text("sitemap-pages.xml");
    const entries = [...pages.matchAll(/<loc>[^<]*(\/archive\/country[^<]*)<\/loc><lastmod>([^<]*)</g)];
    expect(entries.map(entry => entry[1])).toEqual(["/archive/country",
      ...Object.keys(catalogue.countries).map(code => "/archive/country/" + code.toLowerCase()).sort()]);
    expect(entries).toHaveLength(65);
    for (const entry of entries) expect(entry[2]).toBe(catalogue.meta.made);
  });

  it("A noindex browse page", async () => {
    await copy(1); await run();
    expect(await text("sitemap-pages.xml")).not.toContain("/sightings/");
  });

  it("Moved pages leave the sitemap", async () => {
    for (const n of [1, 2, 3]) await copy(n, { named_case: "Levelland (1957)" });
    const send = fakeFetch();
    expect(await indexNowDifference(db, bucket(), S, "production")).toBeNull();
    await run(bucket(), { fetch: send });
    expect(send).not.toHaveBeenCalled();
    const pages = await text("sitemap-pages.xml");
    // Part B owns the static Rankings → Progress entry and can land independently.
    const progress = app.routes.some(route => route.path === "/progress");
    const added = ["/take-part", ...(progress ? ["/progress"] : [])];
    const removed = ["/work", "/sightings", ...(progress ? ["/rankings"] : [])];
    for (const path of [...added, "/sightings/place/us", "/cases/levelland-1957"])
      expect(pages).toContain(publicOrigin + path + "</loc>");
    for (const path of [...removed, "/analytics", "/practice"]) expect(pages).not.toContain(publicOrigin + path + "</loc>");
    let previous = pages;
    for (const path of added) previous = previous.replace(new RegExp(`<url><loc>${publicOrigin}${path}</loc>(?:<lastmod>[^<]*</lastmod>)?</url>`), "");
    await bucket().put("site/sitemap-pages.xml", previous.replace("</urlset>",
      removed.map(path => `<url><loc>${publicOrigin}${path}</loc></url>`).join("") + "</urlset>"));
    const diff = await indexNowDifference(db, bucket(), S, "production");
    expect(diff?.sort()).toEqual([...added, ...removed].map(path => publicOrigin + path).sort());
    expect(await text("llms.txt")).toContain(publicOrigin + "/archive)");
  });

  // Mutation: the first-night IndexNow guard posts the full sitemap without a previous index.
  it("IndexNow posts nothing on the first night", async () => {
    await copy(1); const send = fakeFetch(); await run(bucket(), { fetch: send });
    expect(send).not.toHaveBeenCalled();
    expect(await bucket().head("site/sitemap.xml")).not.toBeNull();
  });

  // Mutation: the diff compares shards separately, ignores lastmod, or reads yesterday after overwriting it.
  it("IndexNow posts exactly added changed and removed addresses across moved shard boundaries", async () => {
    for (const n of [2, 3, 4]) await copy(n, { finished_at: S - 86400 });
    await run(bucket(), { shardSize: 2 });
    await copy(1, { finished_at: S });
    await copy(2, { revision: 2, finished_at: S });
    await db.prepare("UPDATE copies SET state = ? WHERE document = ?").bind("failed", document(4)).run();
    // Keep browse lastmod out of this focused comparison; membership is tested by the job elsewhere.
    const before = await indexNowDifference(db, bucket(), S, "production");
    // A newly published document also changes its collection page and Archive.
    const changed = [address(1), address(2), address(4), publicOrigin + "/archive", publicOrigin + "/archive/us-records"];
    expect(before!.sort()).toEqual([...changed].sort());
    const send = fakeFetch();
    await run(bucket(), { fetch: send, shardSize: 1 }, true, S + 86400);
    const bodies = send.mock.calls.map(([, init]) => JSON.parse(init.body as string) as { urlList: string[] });
    const urls = bodies.flatMap(body => body.urlList);
    expect(urls.sort()).toEqual([...changed,
      publicOrigin + "/sightings/place/us",
      publicOrigin + "/sightings/decade/1950s", publicOrigin + "/sightings/conclusion/unidentified"].sort());
    expect(urls.length).toBe(new Set(urls).size);
    const next = fakeFetch(); await run(bucket(), { fetch: next, shardSize: 2 }, true, S + 2 * 86400);
    expect(next).not.toHaveBeenCalled();
  });

  // Mutation: postIndexNow truncates at one batch, exceeds 10000, skips the second engine, notes a batch it took, or leaks a thrown error into the note.
  it("IndexNow sends all twenty five thousand addresses in three batches and offers a refused one once to a second engine", async () => {
    const urls = Array.from({ length: 25_000 }, (_, n) => `${publicOrigin}/archive/record-${n}`);
    const send = vi.fn(async (_input: string, _init: RequestInit) => {
      if (send.mock.calls.length === 2) return new Response(null, { status: 429 }); // batch 2, taken by the second engine
      if (send.mock.calls.length === 4) return new Response(null, { status: 429 }); // batch 3, refused by both
      if (send.mock.calls.length === 5) throw new Error("private fetch diagnostics");
      return new Response(null, { status: 200 });
    });
    const notes: string[] = [];
    await postIndexNow(urls, "production", publicKey, notes, send);
    const first = "https://api.indexnow.org/indexnow", second = "https://yandex.com/indexnow";
    expect(send.mock.calls.map(([input]) => input)).toEqual([first, first, second, first, second]);
    expect(indexNowBatchSize).toBe(10_000);
    const requests = send.mock.calls.map(([, init]) => {
      expect(init.headers).toEqual({ "Content-Type": "application/json; charset=utf-8" });
      expect(init.method).toBe("POST");
      const body = JSON.parse(init.body as string);
      expect(body).toMatchObject({ host: "stillalone.org", key: publicKey, keyLocation: `${publicOrigin}/${publicKey}.txt` });
      return body.urlList as string[];
    });
    expect(requests.map(batch => batch.length)).toEqual([10_000, 10_000, 10_000, 5000, 5000]);
    expect([requests[0], requests[2], requests[4]].flat()).toEqual(urls);
    expect(requests[1]).toEqual(requests[2]); expect(requests[3]).toEqual(requests[4]);
    expect(notes).toEqual(["indexnow batch 3 of 3 failed: 429, fetch"]);
  });

  // Mutation: a failed ping is swallowed by runDiscovery or retained for a later retry.
  it("A failed IndexNow batch is recorded in job runs and the next night uses the new sitemap baseline", async () => {
    await copy(1); await run(); await copy(2);
    const send = vi.fn(async (_input: string, _init: RequestInit) => new Response(null, { status: 422 }));
    await expect(runJob(db, "discovery", S, () => run(bucket(), { fetch: send }))).rejects.toThrow("indexnow batch 1 of 1 failed: 422, 422");
    expect((await rows("SELECT note FROM job_runs WHERE job = ?", "discovery"))[0].note).toBe("indexnow batch 1 of 1 failed: 422, 422");
    const next = fakeFetch(); await run(bucket(), { fetch: next });
    expect(next).not.toHaveBeenCalled(); expect(send).toHaveBeenCalledTimes(2);
  });

  // Mutation: IndexNow sends for staging or for a malformed public key.
  it("IndexNow ignores staging and invalid keys", async () => {
    const send = fakeFetch();
    for (const key of ["", "x".repeat(32), publicKey.toUpperCase(), publicKey + "0"])
      await postIndexNow([address(1)], "production", key, [], send);
    await postIndexNow([address(1)], "staging", publicKey, [], send);
    expect(send).not.toHaveBeenCalled();
  });

  // Mutation: serve uses the wrong R2 key or MIME type, omits freshness/cache checks, or measurement rewrites non-HTML bodies.
  it("Public object routes serve exact fresh keys with their content types and no measurement loader", async () => {
    const pairs = [["sitemap.xml", "application/xml"], ["sitemap-pages.xml", "application/xml"],
      ["sitemap-documents-12.xml", "application/xml"], ["llms.txt", "text/plain"], ["data/us-records.csv", "text/csv"]];
    for (const [key, type] of pairs) {
      await bucket().put("site/" + key, "body for " + key);
      const measuredEnv = Object.assign(environment(), { GA4_MEASUREMENT_ID: "G-TEST123", CLARITY_PROJECT_ID: "clarity-test" });
      const response = await app.request(origin + "/" + key,
        { headers: { Cookie: "__Host-sa_analytics=granted; __Host-sa_recordings=granted" } }, measuredEnv);
      expect(response.status, key).toBe(200);
      expect(response.headers.get("Content-Type")).toBe(type + "; charset=utf-8");
      expect(response.headers.get("Cache-Control")).toBe("public, max-age=3600");
      expect(await response.text()).toBe("body for " + key);
      if (type !== "application/xml") {
        const staging = await get("/" + key, false);
        expect(staging.status).toBe(200);
        expect(await staging.text()).toBe("body for " + key);
        expect(staging.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
      }
      const real = bucket();
      const old = proxyBucket({ get: async (name: string) => {
        const object = await real.get(name);
        return object && { ...object, body: object.body, uploaded: new Date(Date.now() - 48 * 3600 * 1000 - 1000) };
      } });
      const stale = await get("/" + key, true, old);
      expect(stale.status, key).toBe(404); expect(await stale.text()).toContain("Page not found");
      await bucket().delete("site/" + key);
      expect((await get("/" + key)).status, key).toBe(404);
    }
  });

  // Mutation: collectionCsv allows unknown or closed ids, traversal, or an arbitrary EXPORTS key.
  it("CSV and sitemap route validation never sends traversal or private object names to R2", async () => {
    await collection("closed-records", "closed");
    const read = vi.fn(async (_key: string) => null), wrapped = proxyBucket({ get: read });
    for (const path of ["/data/x.csv", "/data/closed-records.csv", "/data/../pool/private.csv", "/data/%2e%2e.csv",
      "/data/us-records%2fprivate.csv", "/data/pool/private.csv", "/pool/private.csv", "/exports/private.csv",
      "/sitemap-documents-0.xml", "/sitemap-documents-01.xml", "/sitemap-private.xml"]) {
      expect((await get(path, true, wrapped)).status, path).toBe(404);
    }
    expect(read).not.toHaveBeenCalled();
  });

  // Mutation: indexNowKey serves a different key, serves staging, or omits its plain text/cache contract.
  it("The public key route answers only the configured production key", async () => {
    const response = await get("/" + publicKey + ".txt");
    expect(response.status).toBe(200); expect(await response.text()).toBe(publicKey);
    expect(response.headers.get("Content-Type")).toBe("text/plain; charset=utf-8");
    expect(response.headers.get("Cache-Control")).toBe("public, max-age=3600");
    expect((await get("/" + publicKey + ".txt", false)).status).toBe(404);
    expect((await get("/" + "f".repeat(32) + ".txt")).status).toBe(404);
  });

  // Mutation: runDiscovery drops the browse failure's cause, executes dependent steps or skips independent CSVs.
  it("A failed browse swap still writes CSVs but preserves sitemap and llms and never pings", async () => {
    await copy(1); await run();
    const real = bucket(), beforeIndex = await text("sitemap.xml"), beforeLlms = await text("llms.txt");
    const writes: string[] = [], reads: string[] = [];
    const wrapped = proxyBucket({
      put: async (key: string, value: string) => { writes.push(key); return real.put(key, value); },
      get: async (key: string) => { reads.push(key); return real.get(key); },
    });
    const database = new Proxy(db, { get(target, key) {
      if (key === "batch") return async () => { throw new Error("swap failed"); };
      const value = Reflect.get(target, key); return typeof value === "function" ? value.bind(target) : value;
    } });
    const send = fakeFetch();
    await expect(runDiscovery(environment(true, wrapped, database), S, { fetch: send })).rejects.toThrow("browse_pages: swap failed");
    expect(writes).toEqual(["site/data/us-records.csv", "site/pictures/us.json"]);
    expect(reads).toEqual([]); expect(send).not.toHaveBeenCalled();
    expect(await text("sitemap.xml")).toBe(beforeIndex); expect(await text("llms.txt")).toBe(beforeLlms);
  });

  // Mutation: runDiscovery pings before llms, overwrites shards before the diff, or pings without a written index.
  it("The job reads its old baseline first writes CSV shards index and llms in order and pings last", async () => {
    await copy(1); await run(); await copy(2);
    const events: string[] = [], real = bucket();
    const wrapped = proxyBucket({
      get: async (key: string) => { events.push("read " + key); return real.get(key); },
      put: async (key: string, value: string) => { events.push("write " + key); return real.put(key, value); },
    });
    const send = vi.fn(async (_input: string, _init: RequestInit) => { events.push("ping"); return new Response(null, { status: 200 }); });
    await run(wrapped, { fetch: send });
    const firstWrite = events.findIndex(event => event.startsWith("write "));
    expect(events.slice(0, firstWrite)).toEqual(["read site/sitemap.xml", "read site/sitemap-pages.xml", "read site/sitemap-documents-1.xml"]);
    expect(events.slice(firstWrite)).toEqual(["write site/data/us-records.csv", "write site/pictures/us.json", "write site/sitemap-pages.xml",
      "write site/sitemap-documents-1.xml", "write site/sitemap.xml", "write site/llms.txt", "ping"]);
    await copy(3);
    const failed = proxyBucket({ put: async (key: string, value: string) => {
      if (key === "site/sitemap.xml") throw new Error("index failed");
      return real.put(key, value);
    } });
    const skipped = fakeFetch();
    await expect(run(failed, { fetch: skipped })).rejects.toThrow("sitemap failed");
    expect(skipped).not.toHaveBeenCalled();
  });
});

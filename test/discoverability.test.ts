import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import data from "../src/benchmark/data.json";
import { csvField, type Row } from "../src/benchmark/page";
import { indexing, indexingRules, robotsFor } from "../src/discovery/indexing";
import { descriptions } from "../src/discovery/site";
import { app } from "../src/index";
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

/// <reference types="vite/client" />

import { exports } from "cloudflare:workers";
import { jsx } from "hono/jsx";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as settle from "../src/desk/settle";
import { app } from "../src/index";
import { catalogue } from "../src/archive/catalogue";
import archiveCases from "../src/archive/cases.json";
import { Field } from "../src/design/components";
import { jsonLd, Shell } from "../src/design/shell";
import { descriptions, researchProject } from "../src/discovery/site";
import { device, signedInPerson, testEnv } from "./helpers/sign-in";

const origin = "https://site.test";
// name -> files where it may appear (regexes over "../<path>"). The pull request that first uses a name adds its row.
const css = /^\.\.\/public\/assets\/.*\.css$/, design = /^\.\.\/src\/design\//, tests = /^\.\.\/test\/.*\.ts$/;
const status = /^\.\.\/src\/pages\/status\.tsx$/, progress = /^\.\.\/src\/progress\/page\.tsx$/;
const index = /^\.\.\/src\/index\.tsx$/, hiddenTests = /^\.\.\/test\/hidden-tests\.test\.ts$/;
const translationTests = /^\.\.\/test\/translation-pipeline\.test\.ts$/;
const stamps = /^\.\.\/src\/design\/stamps\.tsx$/;
const eggs: Record<string, RegExp[]> = {
  "Moonwatch": [/^\.\.\/src\/teams\/views\.tsx$/],
  "mcminnville-flyby": [/^\.\.\/public\/assets\/home\/.*\.css$/, /^\.\.\/src\/home\/page\.tsx$/, /^\.\.\/test\/home-and-work\.test\.ts$/],
  "missing-time": [/^\.\.\/src\/desk\/stamps\.ts$/],
  "golden-record": [/^\.\.\/test\/git-publication\.test\.ts$/],
  "venus": [css, design], "lgm-1": [css, design], "angel-hair": [css, design],
  "font-blue-book": [css, design], "motion-go-fast": [css, design], "ice-crystal-halo": [css, design],
  "twinkle": [css, design], "saucer-skip": [css, design], "setka": [css, design],
  "green-fireball": [css, design, status, progress, /^\.\.\/src\/home\/page\.tsx$/, /^\.\.\/src\/home\/take-part\.tsx$/, /^\.\.\/test\/(?:static-pages|progress)\.test\.ts$/],
  "crash-test-dummy": [tests], "foo-fighter": [tests],
  "washington-1952": [/^\.\.\/test\/design\.test\.ts$/, /^\.\.\/test\/desk-safeguards\.test\.ts$/, /^\.\.\/test\/home-and-work\.test\.ts$/, /^\.\.\/test\/discoverability\.test\.ts$/],
  "moon-dust": [/^\.\.\/src\/desk\/leases\.ts$/, index, hiddenTests, translationTests, /^\.\.\/test\/third-agent\.test\.ts$/, /^\.\.\/test\/collection-onboarding\.test\.ts$/, /^\.\.\/test\/checking-engine\.test\.ts$/, /^\.\.\/test\/document-descriptions\.test\.ts$/, /^\.\.\/test\/dispute-review\.test\.ts$/],
  "fata-morgana": [status, progress, /^\.\.\/src\/archive\/browse\.tsx$/, /^\.\.\/src\/home\/page\.tsx$/, /^\.\.\/src\/home\/take-part\.tsx$/],
  "great-silence": [/^\.\.\/src\/archive\/browse\.tsx$/],
  "bentwaters-woodbridge": [/^\.\.\/src\/archive\/document\.tsx$/],
  "flap-detector": [/^\.\.\/src\/desk\/safeguards\.ts$/, /^\.\.\/src\/desk\/routes\.ts$/, /^\.\.\/src\/accounts\/routes\.tsx$/],
  "x-twining": [index],
  "mj12": [hiddenTests],
  "tic-tac": [/^\.\.\/public\/assets\/rankings\/.*\.css$/, /^\.\.\/public\/assets\/progress\/v[1-5]\/progress\.css$/, progress],
  "where-is-everybody": [/^\.\.\/src\/dashboard\/page\.tsx$/],
  "sky-lantern": [/^\.\.\/public\/assets\/review\/v(?:2|5|6)\/review\.css$/],
  "robertson-panel": [/^\.\.\/src\/desk\/review\.tsx$/],
  "motif-teletype": [stamps], "motif-radar": [stamps], "motif-balloon": [stamps],
};
// Registry data written by whoever maintains the registry is outside the rule where invariant 11 lists it.
// P270 permits registry case names in their own page identity and links. Decision 410 also permits the Archive case filter.
async function caseRegistryData(html: string, requestPath?: string) {
  const rows = (await testEnv().DB.prepare("SELECT path, value FROM browse_pages WHERE kind = ?")
    .bind("case").all<{ path: string; value: string }>()).results;
  const canonical = (await elements(html, 'link[rel="canonical"]'))[0]?.attrs.href;
  const paths = [canonical, requestPath].filter((path): path is string => !!path)
    .map(path => new URL(path, origin).pathname).filter(path => /^\/cases\/[^/]+$/.test(path));
  const page = rows.find(row => paths.includes(row.path));
  const reader = new HTMLRewriter().on('a[href^="/cases/"]', {
    element(el) { el.removeAttribute("href"); },
    text(chunk) {
      chunk.replace(rows.reduce((text, row) => text.replaceAll(row.value, "")
        .replaceAll(row.value.replace(/\s*\(\d{4}\)$/, ""), ""), chunk.text));
    },
  });
  if (requestPath?.split("?")[0] === "/archive") {
    const slugs = new Set(rows.map(row => row.path.slice("/cases/".length)));
    reader.on('a[href^="/archive?"]', { element(el) {
      const url = new URL(el.getAttribute("href")!, origin);
      if (slugs.has(url.searchParams.get("case") ?? "")) url.searchParams.delete("case");
      el.setAttribute("href", url.href);
    } }).on('input[name="case"], option.case-name', { element(el) {
      if (slugs.has(el.getAttribute("value") ?? "")) el.removeAttribute("value");
    } }).on(".case-slug", { text(chunk) {
      if (slugs.has(chunk.text)) chunk.remove();
    } }).on(".case-name", { text(chunk) {
      chunk.replace(rows.reduce((text, row) => text.replaceAll(row.value, ""), chunk.text));
    } });
  }
  if (page) {
    const strip = (text: string) => text.replaceAll(page.value, "");
    reader.on("h1, title, .sg-head, .crumbs", { text(chunk) { chunk.replace(strip(chunk.text)); } })
      .on('link[rel="canonical"]', { element(el) {
        if (new URL(el.getAttribute("href") ?? "", origin).pathname === page.path) el.removeAttribute("href");
      } })
      .on('meta[name="description"], meta[property="og:title"], meta[property="og:description"]', { element(el) { el.setAttribute("content", strip(el.getAttribute("content") ?? "")); } })
      .on('meta[property="og:url"]', { element(el) {
        if (new URL(el.getAttribute("content") ?? "", origin).pathname === page.path) el.removeAttribute("content");
      } });
  }
  let structuredData = "";
  reader.on('script[type="application/ld+json"]', {
    element() { structuredData = ""; },
    text(chunk) {
      structuredData += chunk.text;
      if (!chunk.lastInTextNode) { chunk.remove(); return; }
      const text = JSON.stringify(JSON.parse(structuredData, (_key, value) => {
        if (value && typeof value === "object") for (const row of rows) {
          const address = new RegExp(`^(?:[a-zA-Z][a-zA-Z\\d+.-]*://[^/?#]+)?${row.path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`);
          const links = ["url", "item"].filter(key => typeof value[key] === "string" && address.test(value[key]));
          if (JSON.stringify(value.name) === JSON.stringify(row.value) && links.length) {
            delete value.name;
            for (const key of links) delete value[key];
          }
        }
        return value;
      }));
      chunk.replace(page ? text.replaceAll(page.value, "").replaceAll(page.path, "") : text);
    },
  });
  return reader.transform(new Response(html)).text();
}
const squash = (text: string) => text.toLowerCase().replace(/[-_\s()]/g, "");

function namesInText(text: string) {
  const squashed = squash(text);
  return Object.keys(eggs).filter(name => squashed.includes(squash(name)));
}

const menu = ["Archive", "Take part", "Progress", "Roadmap", "Support"]
  .map(label => [label, `/${label.toLowerCase().replace(" ", "-")}`]);
const account = [
  ["Dashboard", "/dashboard"], ["Review", "/review"],
  ["Profile and team", "/account"], ["Agent setup", "/agent-setup"], ["Account", "/account#account"],
];
const footer = [
  ["About", "/about"], ["Method", "/about#method"], ["How to verify a document", "/about#verify"],
  ["Roadmap", "/roadmap"], ["Support", "/support"], ["Status", "/status"],
  ["Archive", "/archive"], ["Take part", "/take-part"], ["Progress", "/progress"],
  ["Benchmark", "/benchmark"], ["Docs", "/docs"], ["GitHub", "https://github.com/stillaloneorg"],
  ["X", "https://x.com/stillaloneorg"], ["YouTube", "https://www.youtube.com/@stillaloneorg"],
  ["firstcontact@stillalone.org", "mailto:firstcontact@stillalone.org"],
  ["Removal requests", "/removal-requests"], ["Terms", "/terms"], ["Privacy", "/terms#privacy"],
  ["Cookie choices", "/terms#cookie-choices"],
];

// Use the Workers HTML parser.
async function elements(html: string, selector: string) {
  const matches: { tag: string; attrs: Record<string, string>; text: string }[] = [];
  const reader = new HTMLRewriter()
    .on(selector, {
      element(el) {
        matches.push({ tag: el.tagName, attrs: Object.fromEntries(el.attributes), text: "" });
      },
      text(chunk) { matches[matches.length - 1].text += chunk.text; },
    });
  await reader.transform(new Response(html)).text();
  return matches;
}

type Match = Awaited<ReturnType<typeof elements>>[number];

async function eggsInPage(html: string, svg = false, catalogueNames = false, requestPath?: string) {
  html = await caseRegistryData(html, requestPath);
  // Holders’ own catalogue names are not project-chosen eggs.
  if (catalogueNames) for (const primary of catalogue.collections) for (const name of [primary.english, primary.original, primary.holder]) {
    if (name) html = html.replaceAll(name.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;"), "");
  }
  const findings: string[] = [];
  const text = (await elements(svg ? `<html>${html}</html>` : html, "html")).map(el => el.text).join("");
  findings.push(...namesInText(text).map(name => `text: ${name}`));
  for (const { tag, attrs } of await elements(html, "*")) {
    for (const [attribute, value] of Object.entries(attrs)) {
      if (attribute !== "class") findings.push(...namesInText(value).map(name => `${tag}[${attribute}]: ${name}`));
    }
  }
  for (const { tag, attrs } of await elements(html, svg ? "*" : "svg, svg *, figure, figure *")) {
    findings.push(...namesInText(attrs.class ?? "").map(name => `${tag}[class]: ${name}`));
  }
  return findings;
}

function linkPair(link: Match) {
  return [link.text.trim(), link.attrs.href];
}

async function checkResources(html: string) {
  expect(html).not.toMatch(/fonts\.(?:googleapis|gstatic)\.com/i);
  const resources = await elements(html, "script, link, img, source");
  const scripts = resources.filter(el => el.tag === "script");
  expect(scripts).toHaveLength(1);
  expect(scripts[0].attrs.src).toBeUndefined();
  expect(new TextEncoder().encode(scripts[0].text).byteLength).toBeLessThanOrEqual(1024);

  const sheets = await elements(html, 'link[rel~="stylesheet"]');
  expect(sheets.map(el => el.attrs.href)).toEqual(expect.arrayContaining([
    "/assets/v6/tokens.css", "/assets/v8/site.css",
  ]));
  expect(sheets.map(el => el.attrs.href)).not.toContain("/assets/v2/site.css");
  const preloads = await elements(html, 'link[rel~="preload"][as="font"]');
  expect(preloads.length).toBeLessThanOrEqual(1);
  for (const { attrs } of preloads) {
    expect(attrs.href).toBe("/assets/fonts/v1/inter/inter-latin.woff2");
    expect(attrs.crossorigin).toBeDefined();
  }
  for (const { attrs } of resources) {
    const urls = [attrs.src, attrs.href];
    for (const list of [attrs.srcset, attrs.imagesrcset]) {
      for (const candidate of (list ?? "").split(",")) {
        if (candidate.trim()) urls.push(candidate.trim().split(/\s+/)[0]);
      }
    }
    for (const url of urls) {
      if (url !== undefined) expect(new URL(url, origin).origin, url).toBe(origin);
    }
  }
}

it("renders the Field email type, the handle attributes and the default text input", async () => {
  const email = await jsx(Field, { id: "email", label: "Email", type: "email", hint: "Email hint" }).toString();
  const handle = await jsx(Field, {
    id: "handle", label: "Handle", value: "marta_r", pattern: "[a-z0-9_]{3,20}",
    minlength: 3, maxlength: 20, autocapitalize: "none", error: "Handle error",
  }).toString();
  const plain = await jsx(Field, { id: "name", label: "Name" }).toString();
  for (const [id, html, type] of [["email", email, "email"], ["handle", handle, "text"], ["name", plain, "text"]]) {
    expect((await elements(html, "label"))[0].attrs.for).toBe(id);
    expect((await elements(html, "input"))[0].attrs).toMatchObject({ id, name: id, type });
  }
  expect((await elements(handle, "input"))[0].attrs).toMatchObject({
    pattern: "[a-z0-9_]{3,20}", minlength: "3", maxlength: "20", autocapitalize: "none",
    value: "marta_r", "aria-invalid": "true",
  });
  for (const [html, message] of [[email, "Email hint"], [handle, "Handle error"]]) {
    const id = (await elements(html, "input"))[0].attrs["aria-describedby"];
    expect(id).toBeTruthy();
    expect((await elements(html, `[id="${id}"]`))[0].text).toBe(message);
  }
});

const preview = (title: string, description: string, address: string) =>
  '<meta property="og:type" content="website"/><meta property="og:site_name" content="Still Alone"/>'
  + `<meta property="og:title" content="${title}"/><meta property="og:description" content="${description}"/><meta property="og:url" content="${address}"/>`
  + `<meta property="og:image" content="${new URL(address).origin}/social.png"/><meta property="og:image:width" content="1200"/><meta property="og:image:height" content="630"/>`
  + '<meta property="og:image:alt" content="Are we still alone? Open science on UAP."/><meta name="twitter:card" content="summary_large_image"/><meta name="twitter:site" content="@stillaloneorg"/>';

describe("shell render", () => {
  it("A page without a canonical address has no link preview", async () => {
    expect(await Shell({ title: "Sign in", theme: "light" }).toString()).not.toMatch(/og:|twitter:/);
  });
  it("The link preview image is a PNG of the size the pages declare", async () => {
    const response = await app.request(origin + "/social.png", undefined, testEnv());
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("image/png");
    const view = new DataView(await response.arrayBuffer());
    expect([view.getUint32(16), view.getUint32(20)]).toEqual([1200, 630]);
  });
  afterEach(() => { vi.restoreAllMocks(); });
  it("writes optional description, canonical and one safely escaped JSON-LD block after the title", async () => {
    const structured = { name: '</script><script>alert(1)</script>&<>\u2028\u2029' };
    const encoded = '{"name":"\\u003c/script\\u003e\\u003cscript\\u003ealert(1)\\u003c/script\\u003e\\u0026\\u003c\\u003e\\u2028\\u2029"}';
    expect(jsonLd(structured)).toBe(encoded);
    const html = await Shell({
      title: "Archive", theme: "light", description: 'Published text & "proofs" <checked>',
      canonical: "https://site.test/archive", structured,
    }).toString();
    const head = html.match(/<head>[\s\S]*?<\/head>/)?.[0];
    expect(head).toContain('<title>Archive · Still Alone</title><meta name="description" content="Published text &amp; &quot;proofs&quot; &lt;checked&gt;"/><link rel="canonical" href="https://site.test/archive"/>'
      + preview("Archive", "Published text &amp; &quot;proofs&quot; &lt;checked&gt;", "https://site.test/archive") + '<script type="application/ld+json">' + encoded + '</script>');
    expect(await elements(html, 'meta[name="description"]')).toHaveLength(1);
    expect((await elements(html, 'link[rel="canonical"]')).map(el => el.attrs.href))
      .toEqual(["https://site.test/archive"]);
    const scripts = await elements(html, "head script");
    expect(scripts).toHaveLength(1);
    expect(scripts[0].attrs.type).toBe("application/ld+json");
    expect(scripts[0].text).toBe(encoded);
    expect(JSON.parse(scripts[0].text)).toEqual(structured);
    expect(await elements(html, "script")).toHaveLength(2);
  });

  it("keeps the About and Progress base heads and adds their discovery properties", async () => {
    const env = testEnv();
    // Keep the existing head bytes around the new discovery properties.
    for (const [path, title] of [["/about", "About"], ["/progress", "Progress"]]) {
      const response = await app.request(origin + path, undefined, env);
      expect(response.status, path).toBe(200);
      const html = await response.text();
      const description = path === "/about" ? descriptions.about : descriptions.progress;
      const structured = {
        "@context": "https://schema.org", "@type": path === "/about" ? "AboutPage" : "WebPage", name: title,
        url: origin + path, description, inLanguage: "en", ...(path === "/about" ? { about: researchProject(origin) } : {}),
      };
      expect(html.match(/<head>[\s\S]*?<\/head>/)?.[0], path).toBe(
        '<head><meta charset="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/>' +
        `<title>${title} · Still Alone</title>` +
        `<meta name="description" content="${description.replaceAll("'", "&#39;")}"/>` +
        `<link rel="canonical" href="${origin + path}"/>${preview(title, description.replaceAll("'", "&#39;"), origin + path)}<script type="application/ld+json">${jsonLd(structured)}</script>` +
        '<link rel="preload" href="/assets/fonts/v1/inter/inter-latin.woff2" as="font" type="font/woff2" crossorigin="anonymous"/>' +
        '<link rel="stylesheet" href="/assets/v6/tokens.css"/><link rel="stylesheet" href="/assets/v8/site.css"/></head>',
      );
    }
  });

  it("The footer matches the approved mockup", async () => {
    const html = await Shell({ title: "Home", theme: "light" }).toString();
    expect((await elements(html, "footer .foot-brand"))[0].text).toContain("Open science on UAP");
    expect((await elements(html, "footer h2")).map(el => el.text)).toEqual(["The project", "The work", "Elsewhere", "Contact"]);
    for (const [i, links] of [footer.slice(0, 6), footer.slice(6, 11), footer.slice(11, 14), footer.slice(14)].entries()) {
      expect((await elements(html, `footer .foot-grid > div:nth-child(${i + 2}) a`)).map(linkPair)).toEqual(links);
    }
    expect(html).not.toContain("Mockup");
    expect((await elements(html, "footer .small-print"))[0]?.text)
      .toBe("Scans as released by their holders. Text and translations are open.");
  });

  it("Footer links reach the agreed paths and About anchors", async () => {
    const env = testEnv();
    const html = await Shell({ title: "Home", theme: "light" }).toString();
    expect((await elements(html, "footer a")).map(linkPair)).toEqual(footer);
    for (const [path, ids] of [["/about", ["method", "verify"]], ["/terms", ["privacy", "cookie-choices"]]] as const) {
      const response = await app.request(origin + path, undefined, env);
      expect(response.status, path).toBe(200);
      const page = await response.text();
      for (const id of ids) expect(await elements(page, `[id="${id}"]`)).toHaveLength(1);
    }
  });

  it("The signed-out shell", async () => {
    const html = await Shell({ title: "Home", theme: "light" }).toString();
    expect((await elements(html, 'a[href="#main"]')).map(linkPair)).toContainEqual(["Skip to content", "#main"]);
    expect(await elements(html, 'main[id="main"]')).toHaveLength(1);
    expect((await elements(html, 'header .brand[href="/"]'))[0].text).toContain("Still Alone");
    expect((await elements(html, "header .brand-desc"))[0].text).toBe("Open science on UAP");
    expect(await elements(html, 'header button[aria-label="Dark theme"]')).toHaveLength(1);
    expect((await elements(html, "header .signin")).map(linkPair)).toEqual([["Sign in", "/sign-in"]]);
    expect((await elements(html, ".nav a")).map(linkPair)).toEqual(menu);
    expect((await elements(html, ".menu-panel a")).map(linkPair)).toEqual([...menu, ["Sign in", "/sign-in"]]);
  });

  it("The current page is marked", async () => {
    for (const [label, path] of menu) {
      const response = await app.request(origin + path, undefined, testEnv());
      expect(response.status, path).toBe(200);
      const html = await response.text();
      for (const selector of [".nav", ".menu-panel"]) {
        expect((await elements(html, selector + ' a[aria-current="page"]')).map(linkPair)).toEqual([[label, path]]);
      }
      expect(await elements(html, "header.site-header [aria-current]")).toHaveLength(2);
    }
    expect(cssFiles[sitePath]).toContain('.nav a[aria-current="page"],.menu-panel a[aria-current="page"]{color:var(--action);text-decoration:underline;text-decoration-thickness:2px');
  });

  it("A page outside the menu marks nothing", async () => {
    for (const path of ["/benchmark", "/docs"]) {
      const response = await app.request(origin + path, undefined, testEnv());
      expect(response.status, path).toBe(200);
      expect(await elements(await response.text(), "header.site-header [aria-current]")).toHaveLength(0);
    }
  });

  it("No placeholder or redirected links", async () => {
    for (const user of [undefined, { handle: "@marta_r", points: 48210, lines: 14 }]) {
      const html = await Shell({ title: "Take part", theme: "light", current: "Take part", user }).toString();
      expect(html).not.toContain("Docs for agents");
      for (const { attrs } of await elements(html, "header a, footer a")) {
        expect(["", "#", "/work", "/practice", "/analytics", "/rankings", "/sightings"]).not.toContain(attrs.href.trim().split("?")[0]);
      }
      await checkResources(html);
    }
  });

  it("The signed-in shell with the current page marked", async () => {
    const env = testEnv();
    const { person, cookie } = await signedInPerson(env);
    await env.DB.batch([
      env.DB.prepare("INSERT INTO events (at, kind, action, idem_key, person) VALUES (unixepoch(), 'work', 'reading', 'shell', ?)").bind(person),
      env.DB.prepare(`INSERT INTO ledger (event, source, person, work, collection, unit, points, month, at, status)
        SELECT id, id, person, 'reading', 'archive', 'page', 48210, strftime('%Y-%m','now'), unixepoch(), 'counted'
        FROM events WHERE idem_key = 'shell'`),
    ]);
    const browser = device(env, cookie);
    const lines = vi.spyOn(settle, "personLines").mockResolvedValue({ own: 30, by: { a: 10, b: 4 } });
    const html = await (await browser.get("/agent-setup")).text();
    expect(await elements(html, 'header a[href="/sign-in"], header .for-you, header .pts, .subnav, nav[aria-label="Your account"]')).toHaveLength(0);
    expect((await elements(html, 'details.me[data-private] summary[aria-label="Account menu"] .hd'))[0].text).toBe("@marta_r");
    expect((await elements(html, ".me-id[data-private]"))[0].text).toContain("48,210 points this month");
    expect((await elements(html, ".me-menu a")).map(linkPair)).toEqual(account);
    expect((await elements(html, 'header [aria-current="page"]')).map(linkPair)).toEqual([account[3]]);
    const take = await (await browser.get("/take-part")).text();
    expect((await elements(take, "header .for-you[data-private]")).map(linkPair)).toEqual([["14 lines for you", "/review"]]);
    expect(lines).toHaveBeenCalledTimes(1);
  });

  it("The project account menu has no public profile link", async () => {
    const env = testEnv();
    const { person, cookie } = await signedInPerson(env);
    await env.DB.prepare("UPDATE people SET project = 1 WHERE id = ?").bind(person).run();
    const html = await (await device(env, cookie).get("/account")).text();
    expect((await elements(html, ".me-menu a")).map(linkPair)).toEqual(account);
    expect((await elements(html, 'header [aria-current="page"]')).map(linkPair)).toEqual([account[2]]);
    expect(await elements(html, "#account")).toHaveLength(1);
  });

  it("The pill is absent at zero and on a failed count", async () => {
    const env = testEnv(), { cookie } = await signedInPerson(env);
    const lines = vi.spyOn(settle, "personLines").mockResolvedValueOnce({ own: 3, by: { a: 0 } }).mockRejectedValueOnce(new Error("count"));
    for (const failed of [false, true]) {
      const response = await device(env, cookie).get("/take-part");
      expect(response.status).toBe(200);
      const html = await response.text();
      expect((await elements(html, "header .hd"))[0].text).toBe("@marta_r");
      expect(await elements(html, "header .for-you")).toHaveLength(0);
      expect((await elements(html, "header.site-header"))[0].text).not.toContain("0 lines for you");
      expect((await elements(html, ".me-id"))[0].text).toContain("0 points this month");
      expect((await elements(html, ".status"))[0].text).toContain(failed ? "Not available right now" : "0 lines for you");
    }
    expect(lines).toHaveBeenCalledTimes(2);
  });

  it("The pill shows only on Home and Take part", async () => {
    const env = testEnv(), { cookie } = await signedInPerson(env);
    const lines = vi.spyOn(settle, "personLines").mockResolvedValue({ own: 30, by: { a: 1, b: 2 } });
    for (const path of ["/roadmap", "/progress", "/archive", "/dashboard", "/", "/take-part"]) {
      lines.mockClear();
      const response = await device(env, cookie).get(path);
      expect(response.status, path).toBe(200);
      const html = await response.text(), shows = path === "/" || path === "/take-part";
      expect((await elements(html, "header .for-you")).map(linkPair), path).toEqual(shows ? [["3 lines for you", "/review"]] : []);
      expect(lines, path).toHaveBeenCalledTimes(shows ? 1 : 0);
    }
  });
});

describe("gallery", () => {
  it("renders the staging theme from query, cookie or default and returns 404 in production", async () => {
    for (const [query, cookie, theme] of [
      ["", "", "light"], ["", "theme=dark", "dark"], ["", "theme=purple", "light"],
      ["?theme=dark", "theme=light", "dark"],
    ]) {
      const response = await exports.default.fetch(`${origin}/_gallery${query}`, {
        headers: cookie ? { Cookie: cookie } : {},
      });
      expect(response.status).toBe(200);
      expect(response.headers.get("Content-Type")).toContain("text/html");
      const html = await response.text();
      const [root] = await elements(html, "html");
      expect(root?.attrs["data-theme"], `query=${query} cookie=${cookie}`).toBe(theme);

      const controls = await elements(html, "input, select, textarea");
      const labels = await elements(html, "label");
      expect(controls.length).toBeGreaterThan(0);
      expect(controls.every(control => control.attrs.id)).toBe(true);
      expect(labels.map(label => label.attrs.for)).toEqual(controls.map(control => control.attrs.id));

      const invalid = await elements(html, '[aria-invalid="true"]');
      const hints = await elements(html, ".field-error[id]");
      expect(invalid.length).toBeGreaterThan(0);
      expect(hints.every(hint => hint.attrs.id && hint.text.trim())).toBe(true);
      expect(invalid.map(control => control.attrs["aria-describedby"])).toEqual(hints.map(hint => hint.attrs.id));
    }
    expect((await app.request("/_gallery", {}, { ENVIRONMENT: "production" })).status).toBe(404);
  });

  it("The rendered gallery carries no egg", async () => {
    const findings: string[] = [];
    for (const theme of ["light", "dark"]) {
      const response = await exports.default.fetch(`${origin}/_gallery?theme=${theme}`);
      expect(response.status, theme).toBe(200);
      findings.push(...(await eggsInPage(await response.text())).map(finding => `${theme}: ${finding}`));
    }
    expect(findings).toEqual([]);
  });
});

it("Rendered pages and their headers carry no egg", async () => {
  const env = testEnv();
  const browser = device(env);
  await signedInPerson(env, {}, browser);
  await env.DB.prepare(`INSERT INTO projects (id, kind, state, data, "commit", changed_at)
    VALUES (?, ?, ?, ?, 'fixture', 0)`)
    .bind("public-records", "collection", "open", JSON.stringify({
      id: "public-records", kind: "collection", state: "open", title: "Public records",
      holder: "Public Archive", language: "en", translation: false, unit: "pages",
      famous_cases: ["Washington 1952"], gate: { criteria: [], thresholds: {} },
      test_set: { sha256: null, size: 0 },
    })).run();
  await env.DB.prepare("INSERT INTO people (id, handle, joined_at) VALUES ('profile-visitor', 'profile_reader', 0)").run();
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO events (at, kind, action, idem_key, person, collection, document, item)
      VALUES (1, 'work', 'reading', 'profile-page-credit', 'profile-visitor', 'public-records', 'file/d001', 'profile-page-credit')`),
    env.DB.prepare(`INSERT INTO ledger (event, source, person, work, collection, unit, points, month, at, status)
      SELECT id, id, person, 'reading', collection, item, 10, '1970-01', 1, 'counted'
      FROM events WHERE idem_key = 'profile-page-credit'`),
  ]);
  await env.DB.prepare(`INSERT INTO browse_pages (path, kind, value, documents, indexable, header, members, lastmod, snapshot)
    VALUES ('/cases/washington-1952', 'case', 'Washington (1952)', 1, 1, '{}', 'fixture', 1, 1)`).run();
  const findings: string[] = [];
  for (const path of [
    "/archive?case=washington-1952",
    "/@profile_reader", "/@profile_reader/card-wide.svg", "/@profile_reader/card-square.svg",
    "/", "/take-part", "/roadmap", "/docs", "/about", "/terms", "/status", "/benchmark", "/benchmark/chart/pairs.svg",
    "/archive", "/progress", "/dashboard", "/review", "/support", "/support?gift=thanks", "/missing", "/health",
  ]) {
    const response = path === "/dashboard" || path === "/review" ? await browser.get(path) : await exports.default.fetch(origin + path);
    expect(response.status, path).toBe(path === "/missing" ? 404 : 200);
    if (path !== "/health") {
      const html = await response.text();
      if (path.startsWith("/archive?case=")) expect(html).toContain('name="case" value="washington-1952"');
      findings.push(...(await eggsInPage(html, path.endsWith(".svg"), path.startsWith("/archive"), path))
        .map(finding => `${path}: ${finding}`));
    }
    for (const [header, value] of response.headers) {
      if (path === "/health" && header.toLowerCase() === "x-twining") continue;
      findings.push(...namesInText(header + " " + value).map(name => `${path} header ${header}: ${name}`));
    }
  }
  expect(findings).toEqual([]);
});

it("Health carries its extra header", async () => {
  const response = await exports.default.fetch(`${origin}/health`);
  expect(response.status).toBe(200);
  expect(response.headers.get("X-Twining")).toBe("real-and-not-visionary");
  expect(await response.json()).toEqual({ ok: true, environment: "staging" });
});

it("The egg check also catches a name written with spaces", async () => {
  expect(await eggsInPage("<html><body><p>Angel hair</p></body></html>")).toEqual(["text: angel-hair"]);
});

const repositoryText = import.meta.glob<string>([
  "../{src,test,scripts,migrations,docs,openspec,.github}/**/*",
  "../public/**/*.{css,txt,md,js,svg}", "../public/**/_headers",
  "../*.md", "../{LICENSE,NOTICE}", "../{package.json,wrangler.jsonc,tsconfig.json,vitest.config.ts}",
  "!../**/{node_modules,.wrangler}/**", "!../**/.dev.vars*", "!../**/worker-configuration.d.ts",
], { query: "?raw", import: "default", eager: true, exhaustive: true });
const publicFiles = import.meta.glob("../public/**/*", { exhaustive: true });

function checkRepositoryText() {
  expect(Object.keys(repositoryText)).toEqual(expect.arrayContaining([
    "../src/index.tsx", "../wrangler.jsonc", "../docs/decisions.md", "../.github/workflows/ci.yml",
  ]));
}

it("keeps agent keys, pairing claims, PEM private keys, local paths and the local user name out of repository text", () => {
  checkRepositoryText();
  const agentSecret = /(?<![A-Za-z0-9_-])s[ac]_[A-Za-z0-9_-]{43}(?![A-Za-z0-9_-])/;
  const privateKey = /-----BEGIN (?:[A-Z0-9-]+ )*PRIVATE KEY-----\s*(?:[A-Za-z0-9+/]\s*){40}/;
  const localPath = "/" + "Users" + "/";
  const localUserName = ["dmc", "88"].join("");
  for (const [path, source] of Object.entries(repositoryText)) {
    expect(agentSecret.test(source), `${path} contains an agent key or pairing claim`).toBe(false);
    expect(privateKey.test(source), `${path} contains PEM private key material`).toBe(false);
    expect(source.includes(localPath) || source.toLowerCase().includes(localUserName),
      `${path} contains a local path or the local user name`).toBe(false);
  }
});

it("Eggs live only in the files the table lists", async () => {
  checkRepositoryText();
  const repositoryPath = (key: string) => key.startsWith("./") ? "../test/" + key.slice(2) : key;
  const knowledge = /^\.\.\/(?:(?:openspec|docs)\/|(?:CLAUDE|AGENTS|README)\.md$)/;
  const findings: string[] = [];
  for (const [key, source] of Object.entries(repositoryText)) {
    const path = repositoryPath(key);
    if (knowledge.test(path) || path === "../test/design.test.ts") continue;
    // The third-party catalogue uses holders' real file names, not project-chosen eggs.
    if (path === "../src/archive/catalogue.json") continue;
    for (const name of new Set([...namesInText(source), ...namesInText(path)])) {
      if (!eggs[name].some(pattern => pattern.test(path))) findings.push(`${path}: ${name}`);
    }
  }
  const paths = Object.keys(publicFiles);
  expect(paths).toContain("../public/assets/fonts/v1/inter/inter-latin.woff2");
  expect(paths).toContain("../public/assets/archive/v1/archive.css");
  expect(paths).toContain("../public/assets/archive/v1/archive.js");
  for (const path of paths) {
    findings.push(...namesInText(path).map(name => `${path}: ${name}`));
  }
  for (const [name, patterns] of Object.entries(eggs)) {
    const used = Object.entries(repositoryText).some(([key, source]) => {
      const path = repositoryPath(key);
      return path !== "../test/design.test.ts"
        && patterns.some(pattern => pattern.test(path)) && squash(source).includes(squash(name));
    });
    if (!used) findings.push(`unused row: ${name}`);
  }
  expect(findings).toEqual([]);
  const html = await Shell({ title: "Home", theme: "light" }).toString();
  const [grid] = await elements(html, "footer > .wrap > .foot-grid");
  expect(grid?.attrs.class.split(/\s+/)).toContain("setka");
  const [container] = await elements(html, "footer > *");
  expect(container?.attrs.class.split(/\s+/)).toContain("wrap");
});

const cssFiles = import.meta.glob<string>("../public/assets/**/*.css", {
  query: "?raw", import: "default", eager: true,
});
const tokensPath = "../public/assets/v6/tokens.css";
const sitePath = "../public/assets/v8/site.css";

function checkFiles() {
  expect(Object.keys(cssFiles)).toEqual(expect.arrayContaining(["../public/assets/v1/tokens.css", "../public/assets/v2/tokens.css", "../public/assets/v3/tokens.css", "../public/assets/v4/tokens.css", "../public/assets/v5/tokens.css", tokensPath, sitePath, "../public/assets/disputes/v1/disputes.css", "../public/assets/v2/site.css", "../public/assets/review/v2/review.css", "../public/assets/review/v5/review.css", "../public/assets/review/v6/review.css", "../public/assets/accounts/v1/accounts.css", "../public/assets/archive/v1/archive.css"]));
  expect(cssFiles[tokensPath], tokensPath).toContain(":root");
  expect(cssFiles[sitePath], sitePath).toContain("@font-face");
  // The glob feeds every sheet into the existing literal-colour and same-origin resource checks.
  expect(cssFiles["../public/assets/contests/v1/contests.css"]).toBeDefined();
}

it("the shared stylesheet leaves the profile badge class .stamp alone", () => {
  // profiles/v2/profiles.css styles the badge as .stamp; a shared .stamp rule would pull badges out of their layout (#239 review).
  expect(stripComments(cssFiles[sitePath]!)).not.toMatch(/\.stamp(?![\w-])/);
  expect(cssFiles["../public/assets/profiles/v2/profiles.css"]).toMatch(/\.stamp\{/);
});

function stripComments(css: string) {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

function declarations(block: string): Record<string, string> {
  return Object.fromEntries(Array.from(block.matchAll(/([\w-]+)\s*:\s*([^;{}]+)/g),
    ([, name, value]) => [name, value.trim()]));
}

function compact(value: string) {
  return value.replace(/\s+/g, "").toLowerCase();
}

// Approved light/dark pairs from docs/mockups/home.html lines 11–37, with D-3 names.
const palette = {
  "--page": ["#F7F5F0", "#0E1116"], "--surface": ["#FFFFFF", "#161B22"],
  "--band": ["#EFECE4", "#12161C"], "--text": ["#14171C", "#ECEEF1"],
  "--text-2": ["#5B6470", "#96A0AD"], "--angel-hair": ["#DEDAD0", "#27303B"],
  "--action": ["#0B6B74", "#4FC3CC"], "--action-hover": ["#095A62", "#79D4DB"],
  "--action-press": ["#074A51", "#3AAAB3"], "--on-action": ["#FFFFFF", "#0B1216"],
  "--lgm-1": ["#1E8E5A", "#3FCF8E"], "--venus": ["#F2C230", "#F2C230"],
  "--tint": ["rgba(11,107,116,.08)", "rgba(79,195,204,.10)"],
  "--tint-2": ["rgba(11,107,116,.04)", "rgba(79,195,204,.05)"],
  "--tint-solid": ["#E7F0F0", "#1B3337"], "--shadow": ["rgba(20,23,28,.07)", "rgba(0,0,0,.35)"],
  "--shadow-2": ["rgba(20,23,28,.12)", "rgba(0,0,0,.5)"],
  "--error": ["#B42318", "#F97066"], // P20
};

function colour(value: string) {
  const css = compact(value);
  if (/^#[\da-f]{6}$/.test(css)) {
    return [1, 3, 5].map(i => parseInt(css.slice(i, i + 2), 16)).concat(1);
  }
  const rgba = /^rgba\((\d+),(\d+),(\d+),([\d.]+)\)$/.exec(css);
  if (!rgba) throw new Error(`Unsupported token colour: ${value}`);
  return rgba.slice(1).map(Number);
}

function luminance([r, g, b]: number[]) {
  function linear(channel: number) {
    const s = channel / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

function checkContrast(tokens: Record<string, string>, theme: string) {
  const page = colour(tokens["--page"]);
  function check(fg: string, bg: string) {
    const [r, g, b, alpha] = colour(tokens[bg]);
    const blended = [r, g, b].map((channel, i) => channel * alpha + page[i] * (1 - alpha));
    const a = luminance(colour(tokens[fg]));
    const bkg = luminance(blended);
    const ratio = (Math.max(a, bkg) + 0.05) / (Math.min(a, bkg) + 0.05);
    expect(ratio, `${theme}: ${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
  }
  for (const fg of ["--text", "--text-2", "--action", "--action-hover", "--error"]) {
    for (const bg of ["--page", "--surface", "--band", "--tint"]) check(fg, bg);
  }
  for (const bg of ["--action", "--action-hover", "--action-press"]) check("--on-action", bg);
  for (const bg of ["--page", "--surface"]) check("--finished-text", bg);
}

function checkFonts(site: string) {
  const faces = Array.from(site.matchAll(/@font-face\s*\{([^{}]*)\}/gi), m => declarations(m[1]));
  const families = faces.map(face => face["font-family"].replace(/["']/g, ""));
  for (const family of ["Inter", "JetBrains Mono", "Courier Prime", "Fraunces"]) {
    expect(families).toContain(family);
    expect(families).toContain(`${family} Fallback`);
  }
  for (const face of faces) {
    const family = face["font-family"].replace(/["']/g, "");
    if (family.endsWith(" Fallback")) continue;
    expect(face["font-display"], family).toBe("swap");
    expect(face["unicode-range"], family).toBeTruthy();
    const urls = Array.from(face.src.matchAll(/url\(\s*["']?([^'")\s]+)["']?\s*\)/gi), m => new URL(m[1], origin));
    expect(urls.length, family).toBeGreaterThan(0);
    for (const url of urls) {
      expect(url.origin, family).toBe(origin);
      expect(url.pathname, family).toMatch(/\.woff2$/i);
    }
  }
}

describe("tokens and contrast", () => {
  it("matches the approved palette, spacing and font faces and keeps all text pairs at 4.5:1", () => {
    checkFiles();
    const css = stripComments(cssFiles[tokensPath]);
    const media = /@media\s*\(\s*max-width\s*:\s*(\d+)px\s*\)\s*\{\s*:root\s*\{([^{}]*)\}\s*\}/gi;
    const gutters = Object.fromEntries(Array.from(css.matchAll(media), m => [m[1], declarations(m[2])["--gutter"]]));
    expect(gutters).toMatchObject({ "1100": "32px", "820": "16px" });
    const light = declarations(css.replace(media, "").match(/:root\s*\{([^{}]*)\}/)?.[1] ?? "");
    const dark = declarations(css.match(/:root\[data-theme\s*=\s*["']?dark["']?\]\s*\{([^{}]*)\}/)?.[1] ?? "");
    expect(light["--gutter"]).toBe("64px");
    [4, 8, 12, 16, 24, 32, 48, 72, 112].forEach((px, i) => {
      expect(light[`--space-${i + 1}`]).toBe(`${px}px`);
    });
    for (const [i, block] of [light, dark].entries()) {
      for (const [key, values] of Object.entries(palette)) {
        expect(compact(block[key] ?? ""), key).toBe(compact(values[i]));
      }
      const tokens = { ...light, ...block };
      expect(compact(tokens["--shadow-btn"] ?? "")).toBe("rgba(0,0,0,.06)");
      for (const [token, family] of Object.entries({
        "--font": "Inter", "--mono": "JetBrains Mono", "--font-blue-book": "Courier Prime", "--font-logo": "Fraunces",
      })) {
        expect(tokens[token]?.split(",").slice(0, 2).map(s => s.trim().replace(/["']/g, ""))).toEqual([family, `${family} Fallback`]);
      }
      checkContrast(tokens, i === 0 ? "light" : "dark");
    }
    for (const [file, raw] of Object.entries(cssFiles)) {
      expect(raw, file).not.toMatch(/fonts\.(?:googleapis|gstatic)\.com/i);
      for (const match of stripComments(raw).matchAll(/url\(\s*["']?([^'")]+?)["']?\s*\)/gi)) {
        expect(match[1], file).toMatch(/^\//);
        expect(new URL(match[1], origin).origin, file).toBe(origin);
      }
    }
    checkFonts(stripComments(cssFiles[sitePath]));
  });
});

it("keeps the Accepted dispute chip's 13 px text at 4.5:1 on its tint in both themes (P291)", () => {
  const css = stripComments(cssFiles[tokensPath]);
  const light = declarations(css.match(/:root\s*\{([^{}]*)\}/)?.[1] ?? "");
  const dark = { ...light, ...declarations(css.match(/:root\[data-theme\s*=\s*["']?dark["']?\]\s*\{([^{}]*)\}/)?.[1] ?? "") };
  const chip = declarations(stripComments(cssFiles["../public/assets/disputes/v1/disputes.css"]).match(/\.dispute-chip\.accepted\{([^{}]*)\}/)?.[1] ?? "");
  expect(stripComments(cssFiles["../public/assets/disputes/v1/disputes.css"])).toMatch(/\.dispute-chip\{[^}]*font-size:13px/);
  const text = /^var\((--[\w-]+)\)$/.exec(chip.color ?? "")?.[1];
  const tint = /^color-mix\(in srgb,var\((--[\w-]+)\) (\d+)%,transparent\)$/.exec(chip.background ?? "");
  expect(text).toBeDefined(); expect(tint).not.toBeNull();
  for (const [theme, tokens] of [["light", light], ["dark", dark]] as const) {
    for (const under of ["--page", "--surface"]) {
      const base = colour(tokens[under]), share = Number(tint![2]) / 100;
      const bg = colour(tokens[tint![1]]).slice(0, 3).map((channel, i) => channel * share + base[i] * (1 - share));
      const [a, b] = [luminance(colour(tokens[text!])), luminance(bg)];
      expect((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05), `${theme}: ${text} on the chip over ${under}`).toBeGreaterThanOrEqual(4.5);
    }
  }
});

it("underlines links inside paragraphs of the main content", () => {
  expect(cssFiles[sitePath]).toContain("main p a,.film figcaption a{text-decoration:underline;text-underline-offset:3px}");
});

const namedColours = new Set(`
  aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood
  cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray
  darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen
  darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue
  firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew
  hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan
  lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray
  lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid
  mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream
  mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen
  paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue
  saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen
  steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen
`.trim().split(/\s+/));

function rawColours(file: string, css: string) {
  const literal = /^(?:#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})|(?:rgba?|hsla?|hwb|oklch|oklab|lab|lch|color)\()$/i;
  const rules = stripComments(css)
    .replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, "")
    .replace(/\burl\([^)]*\)/gi, "");
  const values = rules.matchAll(/[{;]\s*[\w-]+\s*:\s*([^;{}]+)(?=[;}])/g);
  const found: string[] = [];
  for (const [, value] of values) {
    for (const token of value.match(/#?[\w-]+\(?/g) ?? []) {
      if (literal.test(token) || namedColours.has(token.toLowerCase())) found.push(`${file}: ${token}`);
    }
  }
  return found;
}

describe("raw colour", () => {
  it("reports literals outside tokens.css and ignores comments, variables and ID selectors", () => {
    const sample = `/* red #abc */ #abc.red:hover { color:var(--red); fill:currentColor; background:transparent }
      a { color:inherit; content:"red"; background-image:url(/red.svg); border:1px solid RebeccaPurple }
      p { color:#fff; box-shadow:0 0 0 rgba(0,0,0,.1) }`;
    expect(rawColours("sample.css", sample)).toEqual(["sample.css: RebeccaPurple", "sample.css: #fff", "sample.css: rgba("]);
    for (const fn of ["oklch", "oklab", "lab", "lch", "color"]) {
      expect(rawColours("sample.css", `a{color:${fn}(0 0 0)}`)).toEqual([`sample.css: ${fn}(`]);
    }
    checkFiles();
    for (const [file, css] of Object.entries(cssFiles)) {
      if (!/\/v[1-6]\/tokens\.css$/.test(file)) expect(rawColours(file, css), file).toEqual([]);
    }
  });
});

// Mutation: caseRegistryData exempts whole pages, non-case identities, hub JSON-LD or card titles, or fails to exempt case identities and links.
it("Case names from data are allowed in page identities and links while card titles are still scanned", async () => {
  const env = testEnv(), db = env.DB, S = 1_800_000_000;
  const name = "Washington (1952)", path = "/cases/washington-1952";
  const collection = "us-records", file = collection + "/reports", document = file + "/d001";
  await db.prepare(`INSERT INTO projects (id, kind, state, data, "commit", changed_at) VALUES (?, ?, ?, ?, ?, ?)`)
    .bind(collection, "collection", "open", JSON.stringify({ title: "Public records", holder: "Public office", language: "en" }), "fixture", 0).run();
  await db.prepare("INSERT INTO files (id, collection, opened_at, cut_at) VALUES (?, ?, ?, ?)").bind(file, collection, 0, 1).run();
  await db.prepare(`INSERT INTO units (id, collection, file, document, holder_page, state, text_use, scan_use, opened_at, changed_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(file + "/p001", collection, file, document, 1, "not_started", "publish", "none", 0, 0).run();
  // The Document page shows a description only on a published copy.
  await db.prepare(`INSERT INTO copies (document, revision, event, state, claimed_at, collection, country, language, finished_at, "commit", title, named_case, tags)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(document, 1, 1, "ready", S, collection, "US", "en", S, "a".repeat(40), "Public report", name, JSON.stringify([{ kind: "case", text: name }])).run();
  await db.prepare(`INSERT INTO events (at, kind, action, idem_key, collection, document, ref, detail) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(S, "finished", "published", "publication:" + document + ":1", collection, document, "a".repeat(40), "{}").run();
  for (const [address, kind, value] of [[path, "case", name], ["/sightings", "hub", ""]]) {
    await db.prepare(`INSERT INTO browse_pages (path, kind, value, documents, indexable, header, members, lastmod, snapshot)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(address, kind, value, 1, 1, JSON.stringify({ first: 1952, last: 1952, unidentified: 1, places: [], facets: {} }), "fixture", S, S).run();
  }
  await db.prepare("INSERT INTO browse_lists (path, filter, page, snapshot, documents) VALUES (?, ?, ?, ?, ?)")
    .bind(path, "", 1, S, JSON.stringify([document])).run();
  const item = { name: "Washington", year: "1952", query: "capital report", collections: [collection], checked: "2026-12-04" };
  const mutable = archiveCases as typeof item[];
  mutable.push(item);
  try {
    for (const address of [path, "/archive?case=washington-1952", "/archive/" + document]) {
      const response = await app.request(origin + address, undefined, env);
      expect(response.status, address).toBe(200);
      const html = await response.text();
      if (address === path) {
        expect((await elements(html, "h1"))[0].text).toBe("Washington (1952): UFO sighting records");
        expect((await elements(html, "title"))[0].text).toBe("Washington (1952): UFO sighting records · Still Alone");
      }
      // The Archive's case filter links are exempt; other names remain scanned.
      expect(await eggsInPage(html, false, address.startsWith("/archive"), address), address)
        .toEqual([]);
    }
    expect(await eggsInPage(await caseRegistryData(`<html><script type="application/ld+json">{"name":${JSON.stringify(name)}}</script></html>`, "/sightings"))).toContain("text: washington-1952");
    await db.prepare("UPDATE copies SET title = ? WHERE document = ?").bind("Washington 1952", document).run();
    const html = await (await app.request(origin + path, undefined, env)).text();
    expect(await eggsInPage(html)).toContain("text: washington-1952");
    await db.prepare("UPDATE copies SET title = ? WHERE document = ?").bind(name, document).run();
    const response = await app.request(origin + "/archive/" + document, undefined, env);
    expect(response.status).toBe(200);
    const documentHtml = await response.text();
    expect((await elements(documentHtml, "h1"))[0].text).toBe(name);
    expect(await eggsInPage(documentHtml)).toContain("text: washington-1952");
    expect(namesInText((await elements(await caseRegistryData(documentHtml), "h1"))[0].text))
      .toContain("washington-1952");
  } finally { mutable.splice(mutable.indexOf(item), 1); }
});

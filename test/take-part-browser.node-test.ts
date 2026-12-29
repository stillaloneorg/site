/// <reference types="node" />

// Take part in headless Chrome: the Worker's own /take-part response (the real app, its measurement middleware and
// stylesheets), served on localhost. A person chooses B then A on the first practice line (scenario "Practice works
// without scripts and sends nothing" of redesign-site-navigation's home-and-work delta), and an open contest's row is
// laid out at desktop and phone widths. The 17 science drawings from the sprite draw as their inline originals did, in
// both themes, at desktop and phone widths (Fred NB1a, decision 418).
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import type { Readable, Writable } from "node:stream";
import { after, before, test } from "node:test";
import { fileURLToPath, URL } from "node:url";
import { inflateSync } from "node:zlib";
import { createViteServer } from "vitest/node";

const root = fileURLToPath(new URL("..", import.meta.url));
const work = mkdtempSync(join(tmpdir(), "take-part-practice-"));
const chrome = [process.env.CHROME_PATH, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser",
].find((path): path is string => !!path && existsSync(path));

// The Worker's HTMLRewriter, for the one use the measurement middleware makes of it: append markup to <body>.
class BodyAppender {
  private handlers: { element(el: { append(markup: string, options: { html: boolean }): void }): void }[] = [];
  on(selector: string, handler: BodyAppender["handlers"][number]) {
    assert.equal(selector, "body", "the shim only appends to <body>");
    this.handlers.push(handler);
    return this;
  }
  transform(response: Response) {
    const added: string[] = [];
    for (const handler of this.handlers) handler.element({ append: markup => { added.push(markup); } });
    const body = new ReadableStream({
      async start(controller) {
        const text = await response.text(), end = text.lastIndexOf("</body>");
        assert.ok(end > 0, "a page with </body>");
        controller.enqueue(new TextEncoder().encode(text.slice(0, end) + added.join("") + text.slice(end)));
        controller.close();
      },
    });
    return new Response(body, response);
  }
}

// A D1 that finds nothing unless a test gives rows for a statement. Take part shows its gaps and empty states;
// practice needs no data.
let rows: (sql: string) => unknown[] = () => [];
const statement = (sql: string): unknown => ({
  bind: () => statement(sql), all: async () => ({ results: rows(sql), success: true, meta: {} }), first: async (column?: string) => {
    const row = rows(sql)[0] as Record<string, unknown> | undefined;
    return (column ? row?.[column] : row) ?? null;
  },
  raw: async () => [], run: async () => ({ results: [], success: true, meta: { changes: 0 } }),
});
const emptyDb = { prepare: (sql: string) => statement(sql), batch: async (list: unknown[]) => list.map(() => ({ results: [], success: true, meta: {} })) };

// One line of Review: two raw readings of one page, for the test that shows a real line.
const readings = ["Pin copper", "Pin silver"].map(text => ({ page: "notes/file/p001", text, sha256: createHash("sha256").update(text).digest("hex") }));
const scans = {
  get: async (key: string) => ({ json: async () => [readings[key === "a" ? 0 : 1]] }),
  head: async () => ({ customMetadata: { sha256: "scan" } }),
};
const reviewRows = (sql: string) => sql.includes("FROM sessions s JOIN people p") ? [{ id: "member", handle: "member", last_seen: Math.floor(Date.now() / 1000), points: 0 }]
  : sql.includes("FROM tally LEFT JOIN picks") ? [{ id: "l1", own_work: 0 }]
  : sql.includes("CROSS JOIN json_each(c.detail) side") ? ["a", "b"].map((object, i) => ({ id: "l1", page: "notes/file/p001", document: "notes/file/d001", collection: "notes",
    file: "notes/file", title: "Notes", holder_page: 1, scan_use: "shown", scan_sha256: "scan", scan_page_sha256: null, scan_read_sha256: null, holder_url: null,
    page_kind: "typed_text", scan_key: "scan", a_start: 4, a_end: 10, b_start: 4, b_end: 10, object, digest: readings[i].sha256 }))
  : [];

const ga = "G-PRACTICE00", clarity = "practice00";
let server: Server, origin = "";
let clearHomeKept: () => void;
let scienceArt: Record<string, { viewBox: string; body: string }> = {}, scienceSprite = "";
let decisionCard = "";
let archiveInline = "", tileSprite = "", tileIds: string[] = [], countryIds: string[] = [];
const served: string[] = [];
const types: Record<string, string> = { ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".webp": "image/webp" };

before(async () => {
  (globalThis as { HTMLRewriter?: unknown }).HTMLRewriter = BodyAppender;
  const vite = await createViteServer({ root, configFile: false, logLevel: "error", appType: "custom",
    cacheDir: join(work, "vite"), server: { middlewareMode: true, ws: false, watch: null }, optimizeDeps: { noDiscovery: true },
    plugins: [{ name: "text", enforce: "pre" as const, load: (id: string) => id.endsWith(".txt") ? `export default ${JSON.stringify(readFileSync(id, "utf8"))};` : undefined }] });
  let app: { fetch: (request: Request, env: object, context: object) => Promise<Response> };
  try {
    app = (await vite.ssrLoadModule("/src/index.tsx")).default;
    ({ clearHomeKept } = await vite.ssrLoadModule("/src/home/page.tsx"));
    ({ scienceArt } = await vite.ssrLoadModule("/src/home/coming-art.ts"));
    ({ scienceSprite } = await vite.ssrLoadModule("/src/home/coming.ts"));
    decisionCard = String((await vite.ssrLoadModule("/src/disputes/components.tsx")).DecisionCard({ skip: "/review/disputes",
      draft: { decision: "d", third: "3", choice: "", wording: "", reason: "" } }));
    const art = await vite.ssrLoadModule("/src/home/art.tsx");
    tileSprite = art.tileSprite;
    tileIds = art.coverIds;
    const { illustrations } = await vite.ssrLoadModule("/src/archive/art.ts");
    countryIds = Object.keys(illustrations);
    const countries = countryIds.map(key =>
      illustrations[key].replace("<svg ", `<symbol id="ca-${key}" `).replace("</svg>", "</symbol>"));
    const fallback = String(art.Art({ id: "", placement: "tile" })).replace("<svg ", '<symbol id="art-tile-fallback" ').replace(/<\/svg>$/, "</symbol>");
    archiveInline = String(art.ArtDefs()) + art.ArtSymbols({ ids: tileIds, placements: ["tile"] })
      + `<svg width="0" height="0" class="drawing-defs"><defs>${countries.join("")}${fallback}</defs></svg>`;
  } finally { await vite.close(); }
  const env = { DB: emptyDb, SCANS: scans, ENVIRONMENT: "staging", GA4_MEASUREMENT_ID: ga, CLARITY_PROJECT_ID: clarity };
  server = createServer(async (request, response) => {
    served.push(request.method + " " + request.url);
    const path = new URL(request.url!, origin).pathname;
    if (path === "/favicon.ico") { response.writeHead(204).end(); return; }
    if (path.startsWith("/assets/")) {
      const file = normalize(join(root, "public", path));
      if (!file.startsWith(join(root, "public", "assets")) || !existsSync(file)) { response.writeHead(404).end(); return; }
      response.writeHead(200, { "Content-Type": types[extname(file)] ?? "application/octet-stream" }).end(readFileSync(file));
      return;
    }
    if (path === "/favicon.ico") { response.writeHead(204).end(); return; }
    const headers = new Headers();
    for (const [name, value] of Object.entries(request.headers)) if (typeof value === "string") headers.set(name, value);
    const answer = await app.fetch(new Request(origin + request.url, { method: request.method, headers }), env,
      { waitUntil() {}, passThroughOnException() {} });
    response.writeHead(answer.status, Object.fromEntries(answer.headers)).end(Buffer.from(await answer.arrayBuffer()));
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  // localhost is a secure context, so the __Host- choice cookies can be set over plain HTTP.
  origin = `http://localhost:${(server.address() as AddressInfo).port}`;
});
after(async () => {
  await new Promise(resolve => server?.close(resolve));
  rmSync(work, { recursive: true, force: true });
});

type Message = { id?: number; method?: string; params?: any; result?: any; error?: { message: string } };
type Page = { evaluate: (expression: string) => Promise<any>; devtools: (method: string, params?: object) => Promise<any>; events: Message[] };

async function browser(width: number, scripts: boolean, cookies: { name: string; value: string }[], run: (page: Page) => Promise<void>, path = "/take-part") {
  assert.ok(chrome, "Chrome not found: set CHROME_PATH");
  const child = spawn(chrome, ["--headless=new", "--use-mock-keychain", "--password-store=basic", "--disable-gpu", "--disable-background-networking", "--no-first-run",
    "--hide-scrollbars", "--remote-debugging-pipe", "--user-data-dir=" + mkdtempSync(join(work, "profile-")),
    ...(process.platform === "linux" ? ["--no-sandbox"] : []), "about:blank"], { stdio: ["ignore", "ignore", "pipe", "pipe", "pipe"] });
  let error = "";
  child.stderr!.on("data", chunk => { error += chunk; });
  const events: Message[] = [];
  const pending = new Map<number, { resolve: (value: any) => void; reject: (error: Error) => void }>();
  let id = 0, buffer = "";
  // A renderer can inherit the pipes and keep "close" from firing after Chrome exits.
  let exited: Error | undefined;
  const done = new Promise<void>(resolve => {
    const finish = (reason: Error) => {
      exited = reason;
      for (const waiter of pending.values()) waiter.reject(reason);
      for (const pipe of child.stdio) pipe?.destroy();
      resolve();
    };
    child.once("exit", (code, signal) => finish(new Error(`Chrome exited (${code ?? signal}) ${error.trim()}`)));
    child.once("error", finish);
  });
  const timeout = setTimeout(() => child.kill("SIGKILL"), 30_000);
  (child.stdio[4] as Readable).setEncoding("utf8").on("data", chunk => {
    buffer += chunk;
    for (let end = buffer.indexOf("\0"); end >= 0; end = buffer.indexOf("\0")) {
      const message: Message = JSON.parse(buffer.slice(0, end));
      buffer = buffer.slice(end + 1);
      const waiter = message.id === undefined ? undefined : pending.get(message.id);
      if (!waiter) events.push(message);
      else {
        pending.delete(message.id!);
        if (message.error) waiter.reject(new Error(message.error.message));
        else waiter.resolve(message.result);
      }
    }
  });
  const send = (method: string, params?: object, sessionId?: string) => new Promise<any>((resolve, reject) => {
    if (exited) return reject(exited);
    const request = ++id;
    pending.set(request, { resolve, reject });
    (child.stdio[3] as Writable).write(JSON.stringify({ id: request, method, params, sessionId }) + "\0", () => {});
  });
  try {
    const { targetInfos } = await send("Target.getTargets");
    const { sessionId } = await send("Target.attachToTarget", { targetId: targetInfos.find((t: { type: string }) => t.type === "page").targetId, flatten: true });
    const devtools = (method: string, params?: object) => send(method, params, sessionId);
    const evaluate = async (expression: string) => {
      const { result, exceptionDetails } = await devtools("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
      assert.ok(!exceptionDetails, result.description);
      return result.value;
    };
    await devtools("Runtime.enable");
    await devtools("Network.enable");
    await devtools("Page.enable");
    // Google's and Microsoft's own files never load in a test: only the site's origin answers.
    await devtools("Network.setBlockedURLs", { urls: ["https://*", "http://*.com/*", "http://*.ms/*"] });
    for (const cookie of cookies) await devtools("Network.setCookie", { ...cookie, url: origin + "/", path: "/", secure: true, sameSite: "Lax" });
    await devtools("Emulation.setDeviceMetricsOverride", { width, height: width === 390 ? 844 : 900, deviceScaleFactor: 1, mobile: width < 600 });
    if (!scripts) await devtools("Emulation.setScriptExecutionDisabled", { value: true });
    const { errorText } = await devtools("Page.navigate", { url: origin + path });
    assert.equal(errorText, undefined);
    for (let i = 0; i < 200 && !events.some(event => event.method === "Page.loadEventFired"); i++) await new Promise(resolve => setTimeout(resolve, 25));
    assert.equal(await evaluate("document.readyState"), "complete");
    await new Promise(resolve => setTimeout(resolve, 400));
    await run({ evaluate, devtools, events });
    assert.deepEqual(events.filter(event => event.method === "Runtime.exceptionThrown"), []);
  } finally {
    const shutdown = setTimeout(() => child.kill("SIGKILL"), 2_000);
    // Chrome may exit before acknowledging Browser.close.
    void send("Browser.close").catch(() => {});
    await done;
    clearTimeout(shutdown);
    clearTimeout(timeout);
  }
}

const shown = (selector: string) => `(() => { const el = document.querySelector(${JSON.stringify(selector)});
  return !!el && getComputedStyle(el).display !== "none" && el.getBoundingClientRect().height > 0; })()`;
const line = ".door-settle fieldset.pl";

// What a choice could leave behind: requests, the address, cookies, storage and the measurement queues.
async function trace(page: Page) {
  const { cookies } = await page.devtools("Network.getCookies", { urls: [origin + "/"] });
  return {
    requests: page.events.filter(event => event.method === "Network.requestWillBeSent").map(event => event.params.request.url),
    served: served.length,
    url: await page.evaluate("location.href"),
    cookies: cookies.map((cookie: { name: string; value: string }) => cookie.name + "=" + cookie.value).sort(),
    storage: await page.evaluate("[localStorage.length, sessionStorage.length]"),
    measured: await page.evaluate("[(window.dataLayer || []).length, ((window.clarity && window.clarity.q) || []).length]"),
  };
}

async function choose(page: Page, value: "a" | "b") {
  const box = await page.evaluate(`(() => { const input = document.querySelector(${JSON.stringify(`${line} input[value=${value}]`)});
    const label = input.closest("label"); label.scrollIntoView({ block: "center", behavior: "instant" });
    const r = label.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  for (const type of ["mousePressed", "mouseReleased"]) await page.devtools("Input.dispatchMouseEvent", { type, ...box, button: "left", clickCount: 1 });
  await new Promise(resolve => setTimeout(resolve, 150));
  assert.equal(await page.evaluate(`document.querySelector(${JSON.stringify(`${line} input[value=${value}]`)}).checked`), true, `${value} is chosen`);
}

async function chooseBThenA(page: Page, width: number) {
  // The phone layout leaves the hint out (take-part.css, 820 px and below).
  assert.equal(await page.evaluate(shown(`${line} .pl-hint`)), width > 820, "the hint shows before a choice on a wide screen");
  assert.equal(await page.evaluate(shown(`${line} .pl-no`)), false);
  assert.equal(await page.evaluate(shown(`${line} .pl-yes`)), false);
  await choose(page, "b");
  assert.equal(await page.evaluate(shown(`${line} .pl-no`)), true, "B shows its answer");
  assert.equal(await page.evaluate(`document.querySelector(${JSON.stringify(`${line} .pl-no`)}).textContent.includes("Not B. The page says 22.15, so reading A is right.")`), true);
  assert.equal(await page.evaluate(shown(`${line} .pl-yes`)), false);
  assert.equal(await page.evaluate(shown(`${line} .pl-hint`)), false);
  await choose(page, "a");
  assert.equal(await page.evaluate(shown(`${line} .pl-yes`)), true, "A shows its answer");
  assert.equal(await page.evaluate(`document.querySelector(${JSON.stringify(`${line} .pl-yes`)}).textContent.includes("Reading A. The page says 22.15; reading B did not copy it.")`), true);
  assert.equal(await page.evaluate(shown(`${line} .pl-no`)), false);
}

test("Practice works without scripts and sends nothing", async () => {
  for (const width of [1440, 390]) await browser(width, false, [], async page => {
    const before = await trace(page);
    assert.deepEqual(before.cookies, []);
    await chooseBThenA(page, width);
    assert.deepEqual(await trace(page), before, "no request, no new address, no cookie and nothing stored");
  });
});

test("Practice works without scripts and sends nothing, with measurement granted", async () => {
  const granted = [{ name: "__Host-sa_analytics", value: "granted" }, { name: "__Host-sa_recordings", value: "granted" }];
  for (const width of [1440, 390]) await browser(width, true, granted, async page => {
    // The measurement loader is the only script added to the page's own Copy script, and it started both tools.
    // The loader puts Google's and Microsoft's tags in <head>; the test blocks them from loading.
    assert.deepEqual(await page.evaluate("[...document.querySelectorAll('script[src]')].map(s => new URL(s.src).pathname).sort()"),
      ["/assets/static-pages/v2/pages.js", "/assets/tracking/v4/measure.js", "/gtag/js", `/tag/${clarity}`]);
    const before = await trace(page);
    assert.ok(before.measured[0] > 0 && before.measured[1] > 0, "both tools were started by the loader");
    await chooseBThenA(page, width);
    // The tools' own page view and recording are allowed; the site fires no event of its own and asks its origin nothing.
    assert.deepEqual(await trace(page), before);
  });
});

test("An open contest's row keeps Work's layout at desktop and phone widths", async () => {
  const round = JSON.parse(readFileSync(join(root, "test/fixtures/contests/rounds/scored.json"), "utf8"));
  const project = { id: round.project, kind: "contest", state: "open", title: "Invented radio contest", language: "en", translation: false,
    unit: "program", holder: "Invented source", kit: { sha256: round.kit_sha256 } };
  rows = sql => /FROM projects WHERE kind = 'contest'/.test(sql) ? [{ id: project.id, state: "open", data: JSON.stringify(project) }]
    : /LEFT JOIN contest_rounds r ON r.project/.test(sql) ? [{ data: JSON.stringify(round), refused: null, updated: 1, received: round.received.length }]
    : /FROM contest_rounds r WHERE r.project/.test(sql) ? [{ data: JSON.stringify(round), commit: round.registry_commit, refused: null, authors: "{}" }]
    : [];
  try {
    for (const width of [1440, 390]) await browser(width, false, [], async page => {
      const layout = await page.evaluate(`(() => {
        const row = document.querySelector("#science .contest-science li.br"), box = document.querySelector("#science .contest-science");
        row.scrollIntoView({ block: "start", behavior: "instant" });
        const style = el => getComputedStyle(el), chev = row.querySelector(".nm-btn .chev").getBoundingClientRect();
        const main = row.querySelector(".br-main"), list = row.parentElement;
        return { open: row.querySelector("details").open, main: style(main).display, columns: style(main).gridTemplateColumns.split(" ").length,
          chev: [Math.round(chev.width), Math.round(chev.height)], list: [style(list).paddingLeft, style(list).listStyleType],
          border: style(box).borderTopStyle, xcols: style(row.querySelector(".xcols")).gridTemplateColumns.split(" ").length,
          table: !!row.querySelector(".ptab tbody tr"), overflow: box.scrollWidth - box.clientWidth,
          inside: [...row.querySelectorAll(".br-main > *, .xb > *")].every(el => { const r = el.getBoundingClientRect(), b = box.getBoundingClientRect();
            return r.width > 0 && r.left >= b.left - 0.5 && r.right <= b.right + 0.5; }) };
      })()`);
      assert.deepEqual(layout, { open: true, main: "grid", columns: width > 820 ? 3 : 2, chev: [16, 16], list: ["0px", "none"], border: "solid",
        xcols: width > 820 ? 2 : 1, table: true, overflow: 0, inside: true }, `at ${width} px`);
      assert.equal(await page.evaluate(`document.querySelector("#science").textContent.includes("Standings · top three detectors")`), true);
    }, "/take-part?open=" + project.id);
  } finally { rows = () => []; }
});

// A returning person (signed in, one agent paired, 14 lines waiting) sees the collapsed doors. Each card keeps its text
// at least 200 px wide and everything inside it from 821 to 1440 px, and the practice lines stay one link away
// (review of #239, round 2).
test("A returning person reaches the practice lines, and the collapsed doors fit at every width", async () => {
  rows = sql => /FROM sessions s JOIN people p/.test(sql) ? [{ id: "p-back", handle: "back_again", last_seen: Math.floor(Date.now() / 1000), points: 0 }]
    : /FROM agents a JOIN people p ON p\.id = a\.owner/.test(sql) ? [{ id: "a-back", name: "back-agent", family: "claude", state: "active", held: 0,
      created_at: 0, last_call: null, project: null, job_kind: null, job_project: null, job_target: null, job_ends: null }]
    : /WITH pending AS MATERIALIZED/.test(sql) ? [{ id: "br-an", n: 14, own: 0 }]
    : [];
  try {
    for (const width of [1440, 1300, 1101, 1100, 960, 821, 390]) await browser(width, false, [{ name: "__Host-sa_session", value: "returning" }], async page => {
      const layout = await page.evaluate(`[...document.querySelectorAll(".doors-c > .dc")].map(card => {
        const box = card.getBoundingClientRect(), text = card.querySelector(".dc-b").getBoundingClientRect(), go = card.querySelector(".dc-go").getBoundingClientRect();
        return { text: text.width >= 200, inside: [...card.querySelectorAll(".dc-pic, .dc-b, .dc-go, .dc-go > *, h2, p")].every(el => {
            const r = el.getBoundingClientRect(); return r.width > 0 && r.left >= box.left - 0.5 && r.right <= box.right + 0.5 && el.scrollWidth <= el.clientWidth + 1; }),
          apart: go.left >= text.right - 0.5 || go.top >= text.bottom - 0.5 };
      })`);
      assert.deepEqual(layout, [{ text: true, inside: true, apart: true }, { text: true, inside: true, apart: true }], `at ${width} px`);
      assert.equal(await page.evaluate(`document.querySelectorAll(".doors-c").length && getComputedStyle(document.querySelector(".doors-c")).gridTemplateColumns.split(" ").length`),
        width > 1100 ? 2 : 1, `cards side by side above 1100 px, at ${width} px`);
      assert.equal(await page.evaluate(`document.querySelector(".door-settle .btn").textContent`), "Settle 14 lines");
      assert.equal(await page.evaluate(shown("#practice fieldset.pl")), false, "the practice lines wait for their link");
      const link = await page.evaluate(`(() => { const a = document.querySelector('.door-settle .dc-go a[href="#practice"]');
        a.scrollIntoView({ block: "center", behavior: "instant" }); const r = a.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
      for (const type of ["mousePressed", "mouseReleased"]) await page.devtools("Input.dispatchMouseEvent", { type, ...link, button: "left", clickCount: 1 });
      // site.css scrolls smoothly to #practice. On CI the scroll was still moving 150 ms after the click, so the label
      // measured below was no longer under the pointer when it clicked (review of #239, round 3): wait for it to stop.
      // The page runs no script here, so the poll reads scrollY from outside.
      let same = 0;
      for (let last = -1, end = Date.now() + 3000; same < 4 && Date.now() < end; await new Promise(resolve => setTimeout(resolve, 50))) {
        const y = await page.evaluate("scrollY");
        same = y === last ? same + 1 : 0;
        last = y;
      }
      assert.equal(same, 4, `the scroll to #practice stops at ${width} px`);
      assert.equal(await page.evaluate("location.hash"), "#practice");
      assert.equal(await page.evaluate(`(() => {
        const top = document.querySelector("#practice").getBoundingClientRect().top;
        return top >= document.querySelector(".site-header").getBoundingClientRect().bottom && top < innerHeight;
      })()`), true, `the practice anchor clears the sticky header at ${width} px`);
      assert.deepEqual(await page.evaluate(`[...document.querySelectorAll("#practice fieldset.pl")].map(el => getComputedStyle(el).display !== "none" && el.getBoundingClientRect().height > 0)`),
        [true, true, true], `the three practice lines show at ${width} px`);
      const choice = await page.evaluate(`(() => { const label = document.querySelector("#practice fieldset.pl input[value=a]").closest("label");
        label.scrollIntoView({ block: "center", behavior: "instant" }); const r = label.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
      for (const type of ["mousePressed", "mouseReleased"]) await page.devtools("Input.dispatchMouseEvent", { type, ...choice, button: "left", clickCount: 1 });
      let answers = false;
      for (const end = Date.now() + 2000; !answers && Date.now() < end; await new Promise(resolve => setTimeout(resolve, 25)))
        answers = await page.evaluate(shown("#practice fieldset.pl .pl-yes"));
      assert.equal(answers, true, `a practice line answers at ${width} px`);
    });
  } finally { rows = () => []; }
});

// An 8-bit RGB or RGBA PNG, as Chrome's screenshots are, decoded to RGBA.
function png(base64: string) {
  const bytes = Buffer.from(base64, "base64"), idat: Buffer[] = [];
  let width = 0, height = 0, channels = 0;
  for (let at = 8; at < bytes.length;) {
    const length = bytes.readUInt32BE(at), type = bytes.toString("latin1", at + 4, at + 8), data = bytes.subarray(at + 8, at + 8 + length);
    if (type === "IHDR") {
      [width, height] = [data.readUInt32BE(0), data.readUInt32BE(4)];
      assert.equal(data[8], 8, "8-bit samples");
      channels = ({ 2: 3, 6: 4 } as Record<number, number>)[data[9]];
      assert.ok(channels && data[12] === 0, "RGB or RGBA, not interlaced");
    } else if (type === "IDAT") idat.push(data);
    at += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(idat)), stride = width * channels, out = Buffer.alloc(width * height * 4);
  let previous = Buffer.alloc(stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)], line = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? line[x - channels] : 0, b = previous[x], c = x >= channels ? previous[x - channels] : 0;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      line[x] = (line[x] + [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][filter]) & 255;
    }
    for (let x = 0; x < width; x++) for (let k = 0; k < 4; k++) out[(y * width + x) * 4 + k] = k < channels ? line[x * channels + k] : 255;
    previous = line;
  }
  return { width, height, data: out };
}

// The largest difference in any channel, how many pixels differ at all and how many by more than 6 levels.
function compare(a: ReturnType<typeof png>, b: ReturnType<typeof png>) {
  assert.deepEqual([a.width, a.height], [b.width, b.height]);
  let max = 0, changed = 0, over = 0;
  for (let i = 0; i < a.data.length; i += 4) {
    const d = Math.max(...[0, 1, 2, 3].map(k => Math.abs(a.data[i + k] - b.data[i + k])));
    if (d) changed++;
    if (d > 6) over++;
    max = Math.max(max, d);
  }
  return { max, changed, over, pixels: a.width * a.height };
}

async function capture(page: Page, selector: string, count: number) {
  const frames: Buffer[] = [];
  for (let i = 0; i < count; i++) {
    const clip = await page.evaluate(`(() => { const svg = document.querySelectorAll("${selector}")[${i}];
      svg.scrollIntoView({ block: "center", behavior: "instant" }); const r = svg.getBoundingClientRect();
      return { x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: r.height, scale: 1 }; })()`);
    await new Promise(resolve => setTimeout(resolve, 60));
    frames.push(Buffer.from((await page.devtools("Page.captureScreenshot", { format: "png", clip })).data, "base64"));
  }
  return frames;
}

const homeSprite = "/assets/home/v5/pictures.svg";
const homeSvg = readFileSync(join(root, "public", homeSprite));

test("The Home sprite matches the generator byte for byte", () => {
  const generated = execFileSync(process.execPath, ["scripts/home-sprite.ts", "--stdout"], { cwd: root });
  assert.deepEqual(generated, homeSvg);
});

const allowance = { exact: { max: 2, over: 0, changed: 0.001 }, mask: { max: 6, over: 0, changed: 1 }, paper: { max: 32, over: 0.02, changed: 1 } } as const;

test("The 17 science drawings match their originals and both sprites follow the theme at 1440 and 390 px", async () => {
  const homeIds = [...homeSvg.toString().matchAll(/<symbol id="([^"]+)"/g)].map(match => match[1]);
  assert.equal(homeIds.length, 14);
  const ids = Object.keys(scienceArt);
  assert.equal(ids.length, 17);
  const inline = `<svg width="0" height="0" class="art-defs" aria-hidden="true" focusable="false"><defs>${ids.map(id =>
    `<symbol id="sci-${id}" viewBox="${scienceArt[id].viewBox}">${scienceArt[id].body}</symbol>`).join("")}</defs></svg>`;
  // src/home/science-sprite.ts moves the colour of five paint servers to the shapes. A drawing that uses none of them
  // draws exactly; a mask rounds to 8 bits (at most 5 levels of 255 measured, none over 6). The two paper drawings,
  // ships and apollo, also draw the page's shadow apart from the page so that it keeps its token colour (invariant 10;
  // drawing them exactly needs the paper tokens as literals in the sprite, decision 418, option a). That
  // shift moves their page edges by up to 20 levels on up to 1.1% of pixels, and Chrome's rasteriser moves it by
  // platform: measured 2026-12-19 on macOS and Linux arm64 at most 19 levels on 0.90%, on Linux x86 (CI) at most 20
  // levels (Apollo, 1440 px, dark) on 1.07% (Ships, 390 px, dark, 223 of 20910 pixels). Their allowance keeps a few
  // levels and about twice that share as headroom; the check after the loop shows it still tells drawings apart.
  // An exact drawing is the same shapes in the same colours, yet Chrome on CI's Linux once moved one channel of one
  // pixel by 1 level (orbit, 1440 px, light, 1 of 26358 pixels), an anti-aliasing difference between two draws, not a
  // drawing change. Exact drawings allow at most 2 levels on at most 0.1% of pixels; the mask and paper rules are unchanged.
  const kind = (id: string) => /url\(#art-def-pageShadow\)/.test(scienceArt[id].body) ? "paper"
    : /url\(#art-def-(?:corona|plateVig|paperVig|grain)\)/.test(scienceArt[id].body) ? "mask" : "exact";
  assert.deepEqual(ids.filter(id => kind(id) === "paper"), ["ships", "apollo"]);
  const shots = process.env.TAKE_PART_SHOTS;
  if (shots) mkdirSync(shots, { recursive: true });
  for (const width of [1440, 390]) {
    const drawn: Record<string, Buffer[]> = {};
    for (const theme of ["light", "dark"]) await browser(width, false, [{ name: "theme", value: theme }], async page => {
      assert.equal(await page.evaluate("document.documentElement.dataset.theme"), theme);
      // The sprite is one same-origin request, answered as SVG; no symbol of it is inline.
      const answers = page.events.filter(event => event.method === "Network.responseReceived" && new URL(event.params.response.url).pathname === scienceSprite);
      assert.deepEqual(answers.map(event => [event.params.response.status, event.params.response.mimeType]), [[200, "image/svg+xml"]]);
      assert.equal(await page.evaluate(`document.querySelectorAll("symbol[id^=sci-]").length`), 0);
      assert.deepEqual(await page.evaluate(`[...document.querySelectorAll("#science .fr-pic use")].map(use => use.getAttribute("href"))`),
        ids.map(id => `${scienceSprite}#sci-${id}`));
      // take-part.css places and sizes the two labels over site.css's .prep-stamp (review of #239, round 3): Catalogued
      // sits tilted at the picture's foot, In preparation is the small label at the frame's corner.
      const labels = (selector: string, keys: string[]) => page.evaluate(`[...new Set([...document.querySelectorAll(${JSON.stringify(selector)})].map(el => {
        const style = getComputedStyle(el); return JSON.stringify([el.textContent, ...${JSON.stringify(keys)}.map(key => style[key])]); }))].map(JSON.parse)`);
      assert.deepEqual(await labels("#coming .cn-pic .prep-stamp", ["bottom", "right", "transform"]),
        [["Catalogued", "10px", "10px", "matrix(0.997564, -0.0697565, 0.0697565, 0.997564, 0, 0)"]], `Catalogued at ${width} px`);
      assert.deepEqual(await labels("#science .fr-prep .prep-stamp", ["top", "right", "fontSize", "padding"]),
        [["In preparation", "8px", "8px", "9.5px", "5px 6px 4px"]], `In preparation at ${width} px`);
      const sprite = await capture(page, "#science .fr-pic svg.art", ids.length);
      // The same frames from the drawings' original inline symbols, against the page's own ArtDefs.
      await page.evaluate(`document.body.insertAdjacentHTML("afterbegin", ${JSON.stringify(inline)});
        for (const use of document.querySelectorAll("#science .fr-pic use")) use.setAttribute("href", "#" + use.getAttribute("href").split("#")[1]); true`);
      await new Promise(resolve => setTimeout(resolve, 300));
      const original = await capture(page, "#science .fr-pic svg.art", ids.length);
      for (const [i, id] of ids.entries()) {
        const { max, changed, over, pixels } = compare(png(sprite[i].toString("base64")), png(original[i].toString("base64")));
        const where = `${id} at ${width} px, ${theme}: a channel moved by ${max} on ${changed} of ${pixels} pixels (${over} by more than 6)`;
        if (process.env.TAKE_PART_SHOTS) console.log(where);
        const rule = allowance[kind(id)];
        assert.ok(max <= rule.max && over <= pixels * rule.over && changed <= pixels * rule.changed, where);
        if (shots) {
          writeFileSync(join(shots, `${width}-${theme}-${id}-sprite.png`), sprite[i]);
          writeFileSync(join(shots, `${width}-${theme}-${id}-inline.png`), original[i]);
        }
      }
      // Every wrong drawing must fail even the paper allowance. Decode each frame just once for all pairs.
      const originals = original.map(frame => png(frame.toString("base64")));
      for (const [i, id] of ids.entries()) {
        const actual = png(sprite[i].toString("base64"));
        for (const [j, other] of ids.entries()) {
          if (i === j) continue;
          const { max, over, pixels } = compare(actual, originals[j]);
          assert.ok(max > allowance.paper.max && over > pixels * allowance.paper.over,
            `${id} against ${other} at ${width} px, ${theme}: ${max} levels, ${over} of ${pixels} pixels over 6`);
        }
      }
      // Home normally shows only the open collections. Exercise every symbol on a fixed background so
      // transparent tickets and the checks overlay cannot pass just because the page changes colour.
      const pictures = homeIds.map(id => `<svg class="home-picture" style="display:block;width:50%;max-width:280px;aspect-ratio:4/3;background:Canvas;color-scheme:light"><use href="${homeSprite}#${id}"/></svg>`).join("");
      await page.evaluate(`document.body.insertAdjacentHTML("beforeend", ${JSON.stringify(pictures)})`);
      drawn[theme] = sprite.concat(await capture(page, ".home-picture", homeIds.length));
    });
    // The tokens reach the sprite's shapes: each drawing changes with the theme.
    for (const [i, id] of [...ids, ...homeIds].entries()) {
      const { changed } = compare(png(drawn.light[i].toString("base64")), png(drawn.dark[i].toString("base64")));
      const { width: w, height: h } = png(drawn.light[i].toString("base64"));
      const minimum = id === "checks" ? 0.02 : homeIds.includes(id) ? 0.2 : 0.5;
      assert.ok(changed > w * h * minimum, `${id} at ${width} px follows the theme (${changed} of ${w * h} pixels change)`);
    }
  }
});

test("Archive tiles match their inline originals in both themes", async () => {
  rows = sql => sql.includes("FROM projects p WHERE p.kind = 'collection'") ? [...tileIds, "unknown"].map(id =>
    ({ id, state: "open", opened: null, data: JSON.stringify({ title: id, holder: "Archive", language: "en" }) })) : [];
  try {
    for (const width of [1440, 390]) for (const theme of ["light", "dark"]) {
      await browser(width, false, [{ name: "theme", value: theme }], async page => {
        assert.equal(await page.evaluate("document.documentElement.dataset.theme"), theme);
        const answers = page.events.filter(event => event.method === "Network.responseReceived" && new URL(event.params.response.url).pathname === tileSprite);
        assert.deepEqual(answers.map(event => [event.params.response.status, event.params.response.mimeType]), [[200, "image/svg+xml"]]);
        // Give every country drawing the same frame as the first catalogued collection.
        await page.evaluate(`(() => {
          const card = document.querySelector(".ccat"), grid = card.parentNode;
          grid.replaceChildren(...${JSON.stringify(countryIds)}.map(key => {
            const copy = card.cloneNode(true);
            copy.querySelector("use").setAttribute("href", "${tileSprite}#ca-" + key);
            return copy;
          }));
        })()`);
        const selector = ".oc-pic svg.art, .cc-pic svg.art";
        const hrefs: string[] = await page.evaluate(`[...document.querySelectorAll("${selector}")].map(svg => svg.querySelector("use").getAttribute("href"))`);
        // A collection without its own drawing shows its country's, here the generic one.
        assert.deepEqual(hrefs, [...tileIds.map(id => `${tileSprite}#art-tile-${id}`), `${tileSprite}#ca-generic`,
          ...countryIds.map(key => `${tileSprite}#ca-${key}`)]);
        const sprite = await capture(page, selector, hrefs.length);
        await page.evaluate(`document.body.insertAdjacentHTML("afterbegin", ${JSON.stringify(archiveInline)});
          for (const svg of document.querySelectorAll("${selector}")) {
            const use = svg.querySelector("use");
            use.setAttribute("href", "#" + use.getAttribute("href").split("#")[1]);
          } true`);
        const original = await capture(page, selector, hrefs.length);
        for (const [i, href] of hrefs.entries()) {
          const { max, changed, over, pixels } = compare(png(sprite[i].toString("base64")), png(original[i].toString("base64")));
          const where = `${href} at ${width} px, ${theme}: ${max} levels, ${changed} of ${pixels} pixels changed, ${over} over 6`;
          if (process.env.TAKE_PART_SHOTS) console.log(where);
          // The same paper shadow and mask rounding as the science drawings above.
          const symbol = archiveInline.split(`<symbol id="${href.split("#")[1]}"`)[1].split("</symbol>")[0];
          const rule = symbol.includes("art-def-pageShadow") ? allowance.paper : allowance.exact;
          assert.ok(max <= rule.max && over <= pixels * rule.over && changed <= pixels * rule.changed, where);
        }
      }, "/archive");
    }
  } finally { rows = () => []; }
});

// Home uses the same real Worker, local assets and isolated Chrome as Take part.
// A content-sized box can collapse again when scrolled out of view. Draw all six groups at once.
test("Home keeps the drawing boxes of v5 in both themes at 1440, 1024 and 390 px", async () => {
  clearHomeKept();
  rows = sql => sql.includes("FROM projects p WHERE p.kind = 'collection'")
    ? ["us-bluebook", "us-fbi-vault", "us-rg615", "us-pursue", "es-defensa"].map(id => ({ id, data: "{}", opened: null }))
    : [];
  try {
    for (const width of [1440, 1024, 390]) for (const theme of ["light", "dark"]) {
      await browser(width, false, [{ name: "theme", value: theme }], async page => {
        assert.equal(await page.evaluate("document.documentElement.dataset.theme"), theme);
        const targets = ".ap-map,.card-pic svg,.cat-stack,.sh-pic,.ba-sci,.door-pic";
        // Keep the card frames in the comparison as well as the SVGs inside the cards.
        const boxes = `.card-pic,${targets}`;
        const counts = await page.evaluate(`"${boxes}".split(",").map(selector => document.querySelectorAll(selector).length)`);
        assert.deepEqual(counts, [5, 1, 5, 1, 17, 1, 3], boxes);
        const layout = `[document.body.scrollHeight, ...[...document.querySelectorAll("${boxes}")].map(box => {
          const r = box.getBoundingClientRect();
          return [r.x, r.y + scrollY, r.width, r.height].map(Math.round);
        })]`;
        const current = await page.evaluate(layout);
        const drawn = await page.evaluate(`(() => {
          const style = document.createElement("style");
          style.textContent = "${targets}{content-visibility:visible !important}";
          document.head.append(style);
          const boxes = ${layout};
          style.remove();
          return boxes;
        })()`);
        assert.deepEqual(drawn, current, `v6 boxes move once drawn at ${width} px, ${theme}`);
        // The page loaded without scripts. Allow the link callbacks and their timeout to run.
        await page.devtools("Emulation.setScriptExecutionDisabled", { value: false });
        await page.evaluate(`new Promise((resolve, reject) => {
          const link = document.querySelector('link[href="/assets/home/v11/home.css"]');
          const timeout = setTimeout(() => reject(new Error("Timed out loading Home v5")), 5000);
          link.onload = () => { clearTimeout(timeout); resolve(true); };
          link.onerror = () => { clearTimeout(timeout); reject(new Error("Failed to load Home v5")); };
          link.href = "/assets/home/v5/home.css";
        })`);
        // v9's funnel band (Fred AW7) is taller than v5's readouts and v11 adds the three steps, so everything below moves down: compare
        // each box's place across and its size, not its height on the page.
        const sizes = (boxes: number[][]) => boxes.slice(1).map(([x, , w, h]) => [x, w, h]);
        assert.deepEqual(sizes(await page.evaluate(layout)), sizes(current), `v6 boxes differ from v5 at ${width} px, ${theme}`);
      }, "/");
    }
  } finally { rows = () => []; }
});

test("Home's first screen fits and its panel opens in place", async () => {
  clearHomeKept();
  rows = sql => {
    if (sql.includes("FROM sessions s JOIN people p")) return [{ id: "reader", handle: "reader", last_seen: Date.now() / 1000, points: 34 }];
    if (sql.includes("FROM agents a JOIN people")) return ["reading", "translation"].map(job_kind => ({ job_kind, job_target: "us-bluebook/file/d001" }));
    if (sql.includes("WITH pending AS MATERIALIZED")) return [{ id: "us-bluebook", n: 14, own: 0 }];
    return [];
  };
  try {
    for (const width of [1440, 390]) for (const signedIn of [false, true]) {
      await browser(width, true, signedIn ? [{ name: "__Host-sa_session", value: "returning" }] : [], async page => {
        const layout = await page.evaluate(`(() => {
          const box = selector => {
            const { top, bottom, height } = document.querySelector(selector).getBoundingClientRect();
            return { selector, top, bottom, height };
          };
          return { width: document.documentElement.scrollWidth, height: innerHeight,
            boxes: ["h1", ".fs-lead", "#joinBtn", ".fs-send", ".fs-film", ".fs-hope", ".fs-crop"${signedIn ? ', ".fs-mine"' : ""}].map(box) };
        })()`);
        assert.equal(layout.width, width);
        for (const box of layout.boxes) assert.ok(box.height > 0 && box.top >= 0 && box.bottom <= layout.height,
          JSON.stringify({ width, signedIn, box }));
        const state = `(() => { const join = document.getElementById("joinBtn"), panel = document.getElementById("joinPanel");
          return [panel.hidden, join.getAttribute("aria-expanded"), document.activeElement === join, location.pathname]; })()`;
        const height = await page.evaluate("document.body.scrollHeight");
        await page.evaluate('document.getElementById("joinBtn").focus()');
        assert.deepEqual(await page.evaluate(state), [true, "false", true, "/"]);
        await press(page, "Enter");
        assert.deepEqual(await page.evaluate(state), [false, "true", true, "/"]);
        assert.equal(await page.evaluate("document.body.scrollHeight"), height, "the panel moves nothing");
        assert.equal(await page.evaluate("document.documentElement.scrollWidth"), width);
        await press(page, "Enter");
        assert.deepEqual(await page.evaluate(state), [true, "false", true, "/"]);
        await press(page, "Enter");
        await page.evaluate(`document.querySelector('#joinPanel a[href="/take-part#practice"]').focus()`);
        await press(page, "Escape");
        assert.deepEqual(await page.evaluate(state), [true, "false", true, "/"]);
        assert.equal(await page.evaluate(`(() => {
          const range = document.querySelector(".ba input");
          range.value = "75";
          range.dispatchEvent(new Event("input"));
          return getComputedStyle(range.closest(".ba")).getPropertyValue("--pos").trim();
        })()`), "75%");
      }, "/");
    }
    // Without the script the button is a plain link to Take part.
    await browser(390, false, [], async page => {
      assert.deepEqual(await page.evaluate(`(() => { const join = document.getElementById("joinBtn");
        return [join.getAttribute("href"), join.getAttribute("role"), document.getElementById("joinPanel").hidden]; })()`), ["/take-part", null, true]);
    }, "/");
  } finally { rows = () => []; }
});

// Exercise the site's native disclosures on the same page, with and without the shell script.
async function press(page: Page, key: "Enter" | "Escape" | "Tab" | "ArrowRight", modifiers = 0) {
  for (const type of ["keyDown", "keyUp"]) await page.devtools("Input.dispatchKeyEvent", {
    type, key, code: key, modifiers, text: key === "Enter" && type === "keyDown" ? "\r" : "", windowsVirtualKeyCode: { Enter: 13, Escape: 27, Tab: 9, ArrowRight: 39 }[key],
  });
}

const memberCookie = [{ name: "__Host-sa_session", value: "returning" }];
const memberRows = (sql: string) => /FROM sessions s JOIN people p/.test(sql)
  ? [{ id: "member", handle: "a_long_handle_123456", last_seen: Math.floor(Date.now() / 1000), points: 48210 }]
  : /WITH pending AS MATERIALIZED/.test(sql) ? [{ id: "collection", n: 100, own: 3 }] : [];

test("The avatar menu", async () => {
  rows = memberRows;
  try {
    for (const width of [1440, 390]) await browser(width, true, memberCookie, async page => {
      await page.evaluate("document.querySelector('.me-btn').focus()");
      await press(page, "Enter");
      assert.equal(await page.evaluate(shown(".me[open] .me-menu")), true);
      assert.deepEqual(await page.evaluate(`[...document.querySelectorAll(".me-menu a")].map(a => [a.innerText, a.getAttribute("href")])`),
        [["Dashboard", "/dashboard"], ["Review", "/review"], ["Profile and team", "/account"], ["Agent setup", "/agent-setup"], ["Account", "/account#account"]]);
      assert.equal(await page.evaluate(`document.querySelector('.me-menu form[method=post][action="/sign-out"] button[type=submit]').innerText`), "Sign out");
      await page.evaluate("document.querySelector('.me-menu a').focus()");
      await press(page, "Escape");
      assert.equal(await page.evaluate("!document.querySelector('.me').open && document.activeElement.matches('.me-btn')"), true);
    });
  } finally { rows = () => []; }
});

test("The compact menu at 390 px opens and closes from the keyboard", async () => {
  for (const scripts of [false, true]) await browser(390, scripts, [], async page => {
    const label = "document.querySelector('.menu-btn').innerText";
    await page.evaluate("document.querySelector('.menu-btn').focus()");
    assert.equal(await page.evaluate(label), "Menu");
    await press(page, "Enter");
    assert.equal(await page.evaluate(label), "Close");
    assert.deepEqual(await page.evaluate(`[...document.querySelectorAll(".menu-panel a")].map(a => a.innerText)`),
      ["Archive", "Take part", "Progress", "Roadmap", "Support", "Sign in"]);
    await press(page, "Enter");
    assert.equal(await page.evaluate(label), "Menu");
    if (scripts) {
      await press(page, "Enter");
      await page.evaluate("document.querySelector('.menu-panel a').focus()");
      await press(page, "Escape");
      assert.equal(await page.evaluate(label), "Menu");
      assert.equal(await page.evaluate("document.activeElement.matches('.menu-btn')"), true);
    }
  });
});

test("Both headers collapse at the same width", async () => {
  rows = memberRows;
  try {
    for (const signedIn of [false, true]) await browser(1200, true, signedIn ? memberCookie : [], async page => {
      for (const width of [1200, 1101, 1100, 821, 390, 320]) {
        await page.devtools("Emulation.setDeviceMetricsOverride", { width, height: 844, deviceScaleFactor: 1, mobile: width < 600 });
        assert.equal(await page.evaluate(shown(".nav")), width > 1100, String(width));
        assert.equal(await page.evaluate(shown(".compact-menu")), width <= 1100);
        assert.equal(await page.evaluate(shown(".for-you")), signedIn);
        assert.equal(await page.evaluate(`document.querySelector(".hdr-actions").getBoundingClientRect().right <= innerWidth`), true, String(width));
        if (width === 390) {
          assert.equal(await page.evaluate(`document.querySelector("footer a[href^='mailto:']").getClientRects().length`), 1);
        }
        if (signedIn && width === 390) {
          await page.evaluate("document.querySelector('.menu-btn').focus()");
          await press(page, "Enter");
          assert.equal(await page.evaluate("document.querySelector('.me-line').innerText"), "@a_long_handle_123456 · 48,210 pts");
          await press(page, "Enter");
        }
      }
    });
  } finally { rows = () => []; }
});

test("On a phone Review's answer bar leaves the measurement notice's buttons free", async () => {
  rows = reviewRows;
  try {
    await browser(375, true, memberCookie, async page => {
      await page.devtools("Emulation.setDeviceMetricsOverride", { width: 375, height: 667, deviceScaleFactor: 1, mobile: true });
      // The element at each control's centre is that control (or a part of it).
      const reached = (selector: string, scroll: boolean) => page.evaluate(`[...document.querySelectorAll(${JSON.stringify(selector)})].map(el => {
        if (${scroll}) el.scrollIntoView({ block: "center", behavior: "instant" });
        const r = el.getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        return el.textContent.trim() + ": " + (!!hit && el.contains(hit)); })`);
      assert.deepEqual(await page.evaluate("[innerWidth, innerHeight, document.documentElement.scrollWidth]"), [375, 667, 375]);
      const notice = ["Save choices: true", "Decline: true"];
      assert.deepEqual(await reached(".consent button", false), notice);
      const answers = await reached(".reading, .qrow .qb, #find", true);
      assert.equal(answers.length, 6);
      for (const answer of answers) assert.match(answer, /: true$/);
      assert.deepEqual(await reached(".consent button", false), notice);
      // Without the notice the bar stays fixed at the bottom.
      assert.equal(await page.evaluate('document.querySelector(".consent").remove(); getComputedStyle(document.querySelector(".qrow")).position'), "fixed");
    }, "/review");
  } finally { rows = () => []; }
});

test("Holding Enter on a focused reading answers one line", async () => {
  rows = reviewRows;
  try {
    await browser(1440, true, memberCookie, async page => {
      await page.evaluate('document.querySelector(".reading").focus()');
      const enter = { key: "Enter", code: "Enter", text: "\r", windowsVirtualKeyCode: 13 };
      for (let i = 0; i < 40; i++) {
        await page.devtools("Input.dispatchKeyEvent", { type: "keyDown", ...enter, autoRepeat: i > 0 });
        await new Promise(resolve => setTimeout(resolve, 40));
      }
      await page.devtools("Input.dispatchKeyEvent", { type: "keyUp", ...enter, text: "" });
      assert.equal(await page.evaluate('document.querySelector("#s-n").textContent'), "1");
    }, "/review");
  } finally { rows = () => []; }
});

// One open collection with three files, and one unread document with a shown scan.
const archiveRows = (sql: string) => sql.includes("FROM sessions s JOIN people p") ? memberRows(sql)
  : sql.includes("SELECT id, state, data FROM projects") ? [{ id: "notes", state: "open", data: JSON.stringify({ title: "Notes", holder: "Office", language: "en" }) }]
  : sql.includes("count(*) AS n FROM files") ? [{ n: 9 }]
  : sql.includes("WITH selected AS") ? [[3, 30], [1, 10], [2, 20]].map(([n, pages]) => ({ id: "notes/file-" + n, documents: n, pages, held: 0, readable: 1, started: 0, settled: 0, published: 0, changed: 1_800_000_000 }))
  : sql.includes("u.scan_small_sha256,") ? [{ id: "notes/file/p001", holder_page: 1, scan_use: "shown", scan_page_sha256: "a".repeat(64), scan_small_sha256: "b".repeat(64), holder_url: null }]
  : sql.includes("AS untouched") ? [{ document: "notes/file/d001", pages: 1, held: 0, shown: 1, settled: 0, once: 0, started: 0, untouched: 1, finished: 0, lines: 0, people: 0, project_state: "open", project_kind: "collection", language: "en", recut: 0 }]
  : [];
const visible = (selector: string) => `[...document.querySelectorAll(${JSON.stringify(selector)})].map(el => el.checkVisibility({ visibilityProperty: true }))`;
const scriptOnly = "#scanClose, #zOut, #zIn, #rot, .find, #addrCopy, .phone-scan-foot, .addr-note .js-only";

test("At 375 px the keyboard reaches and pans an enlarged scan", async () => {
  rows = archiveRows;
  try {
    await browser(375, true, memberCookie, async page => {
      await page.evaluate('document.querySelector("#openScan").click()');
      assert.deepEqual(await page.evaluate(visible(scriptOnly)), Array(8).fill(true));
      await page.evaluate('for (let i = 0; i < 4; i++) document.querySelector("#zIn").click()');
      const focused = () => page.evaluate("document.activeElement.id");
      assert.equal(await focused(), "scanClose");
      await press(page, "Tab", 8);
      assert.equal(await focused(), "scanFrame", "Shift+Tab from Close wraps to the scan");
      await press(page, "ArrowRight");
      await new Promise(resolve => setTimeout(resolve, 400));
      assert.ok(await page.evaluate('document.querySelector("#scanFrame").scrollLeft') > 0);
      await press(page, "Tab");
      assert.equal(await focused(), "scanClose", "Tab from the scan wraps to Close");
      await page.evaluate('document.querySelector(".th").focus()');
      await press(page, "Tab");
      assert.equal(await focused(), "scanFrame", "Tab from the last thumbnail reaches the scan");
      assert.deepEqual(await page.evaluate('["role", "aria-label"].map(name => document.activeElement.getAttribute(name))'), ["region", "Page scan"]);
    }, "/archive/notes/file/d001");
  } finally { rows = () => []; }
});

test("Without scripts a document offers no control that needs them", async () => {
  rows = archiveRows;
  try {
    await browser(375, false, memberCookie, async page => {
      assert.deepEqual(await page.evaluate(visible(scriptOnly)), Array(8).fill(false));
      assert.deepEqual(await page.evaluate(visible("#pgPrev, #pgNext, .th, #scanFrame, #addrCode")), Array(5).fill(true));
    }, "/archive/notes/file/d001");
  } finally { rows = () => []; }
});

test("At 375 px a collection's files sort from a tidy row of headings", async () => {
  rows = archiveRows;
  try {
    await browser(375, true, [], async page => {
      const boxes = await page.evaluate(`[...document.querySelectorAll("#fileTable .sortb")].map(el => { const r = el.getBoundingClientRect(); return [el.textContent, r.left >= 0 && r.right <= innerWidth && r.height >= 44, Math.round(r.top)]; })`);
      assert.deepEqual(boxes.map((box: unknown[]) => box.slice(0, 2)), ["File reference", "Documents", "Pages", "State", "Last change"].map(label => [label, true]));
      assert.ok(new Set(boxes.map((box: unknown[]) => box[2])).size <= 2, "at most two lines");
      assert.equal(await page.evaluate("document.documentElement.scrollWidth"), 375);
      const order = () => page.evaluate('[...document.querySelectorAll("#fileTable .ref")].map(el => el.textContent.slice(-1)).join("")');
      assert.equal(await order(), "312");
      await page.evaluate('document.querySelector("[data-file-sort=\\"2\\"]").focus()');
      await press(page, "Enter");
      assert.equal(await order(), "123");
    }, "/archive/notes");
  } finally { rows = () => []; }
});

test("At 375 px Change language shows its form, and the decision form leaves the measurement notice free", async () => {
  rows = sql => sql.includes("SELECT DISTINCT p.data ->> '$.language'") ? [{ language: "pt" }] : memberRows(sql);
  try {
    await browser(375, true, memberCookie, async page => {
      assert.deepEqual(await page.evaluate(visible("#dispute-language, .dv-lang button")), [true, true]);
      assert.deepEqual(await page.evaluate(visible(".dl")), [false]);
      await page.evaluate(`document.querySelector(".dispute-list").className = "disputes-review dispute-detail"; document.querySelector(".dv").innerHTML = ${JSON.stringify(decisionCard)}`);
      const position = 'getComputedStyle(document.querySelector(".dc")).position';
      assert.equal(await page.evaluate(position), "static");
      assert.deepEqual(await page.evaluate(`[...document.querySelectorAll(".consent button, .dc-act .btn")].map(el => {
        if (el.closest(".dc")) el.scrollIntoView({ block: "center", behavior: "instant" });
        const r = el.getBoundingClientRect(); return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); })`), [true, true, true]);
      assert.equal(await page.evaluate('document.querySelector(".consent").remove(); ' + position), "fixed");
    }, "/review/disputes?lang=");
  } finally { rows = () => []; }
});

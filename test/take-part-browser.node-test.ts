/// <reference types="node" />

// Take part in headless Chrome: the Worker's own /take-part response (the real app, its measurement middleware and
// stylesheets), served on localhost. A person chooses B then A on the first practice line (scenario "Practice works
// without scripts and sends nothing" of redesign-site-navigation's home-and-work delta), and an open contest's row is
// laid out at desktop and phone widths.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import type { Readable, Writable } from "node:stream";
import { after, before, test } from "node:test";
import { fileURLToPath, URL } from "node:url";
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
  bind: () => statement(sql), all: async () => ({ results: rows(sql), success: true, meta: {} }), first: async () => rows(sql)[0] ?? null,
  raw: async () => [], run: async () => ({ results: [], success: true, meta: { changes: 0 } }),
});
const emptyDb = { prepare: (sql: string) => statement(sql), batch: async (list: unknown[]) => list.map(() => ({ results: [], success: true, meta: {} })) };

const ga = "G-PRACTICE00", clarity = "practice00";
let server: Server, origin = "";
const served: string[] = [];
const types: Record<string, string> = { ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".webp": "image/webp" };

before(async () => {
  (globalThis as { HTMLRewriter?: unknown }).HTMLRewriter = BodyAppender;
  const vite = await createViteServer({ root, configFile: false, logLevel: "error", appType: "custom",
    cacheDir: join(work, "vite"), server: { middlewareMode: true, ws: false, watch: null }, optimizeDeps: { noDiscovery: true },
    plugins: [{ name: "text", enforce: "pre" as const, load: (id: string) => id.endsWith(".txt") ? `export default ${JSON.stringify(readFileSync(id, "utf8"))};` : undefined }] });
  let app: { fetch: (request: Request, env: object, context: object) => Promise<Response> };
  try { app = (await vite.ssrLoadModule("/src/index.tsx")).default; } finally { await vite.close(); }
  const env = { DB: emptyDb, ENVIRONMENT: "staging", GA4_MEASUREMENT_ID: ga, CLARITY_PROJECT_ID: clarity };
  server = createServer(async (request, response) => {
    served.push(request.method + " " + request.url);
    const path = new URL(request.url!, origin).pathname;
    if (path.startsWith("/assets/")) {
      const file = normalize(join(root, "public", path));
      if (!file.startsWith(join(root, "public", "assets")) || !existsSync(file)) { response.writeHead(404).end(); return; }
      response.writeHead(200, { "Content-Type": types[extname(file)] ?? "application/octet-stream" }).end(readFileSync(file));
      return;
    }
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
  const child = spawn(chrome, ["--headless=new", "--disable-gpu", "--disable-background-networking", "--no-first-run",
    "--hide-scrollbars", "--remote-debugging-pipe", "--user-data-dir=" + mkdtempSync(join(work, "profile-")),
    ...(process.platform === "linux" ? ["--no-sandbox"] : []), "about:blank"], { stdio: ["ignore", "ignore", "pipe", "pipe", "pipe"] });
  let error = "";
  child.stderr!.on("data", chunk => { error += chunk; });
  const events: Message[] = [];
  const pending = new Map<number, { resolve: (value: any) => void; reject: (error: Error) => void }>();
  let id = 0, buffer = "";
  const done = new Promise<void>(resolve => child.once("close", (code, signal) => {
    for (const waiter of pending.values()) waiter.reject(new Error(`Chrome exited (${code ?? signal}) ${error.trim()}`));
    resolve();
  }));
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
    const request = ++id;
    pending.set(request, { resolve, reject });
    (child.stdio[3] as Writable).write(JSON.stringify({ id: request, method, params, sessionId }) + "\0", () => {});
  });
  try {
    const { targetInfos } = await send("Target.getTargets");
    const { sessionId } = await send("Target.attachToTarget", { targetId: targetInfos.find((t: { type: string }) => t.type === "page").targetId, flatten: true });
    const devtools = (method: string, params?: object) => send(method, params, sessionId);
    const evaluate = async (expression: string) => {
      const { result, exceptionDetails } = await devtools("Runtime.evaluate", { expression, returnByValue: true });
      assert.ok(!exceptionDetails, result.description);
      return result.value;
    };
    await devtools("Runtime.enable");
    await devtools("Network.enable");
    await devtools("Page.enable");
    // Google's and Microsoft's own files never load in a test: only the site's origin answers.
    await devtools("Network.setBlockedURLs", { urls: ["https://*", "http://*.com/*", "http://*.ms/*"] });
    for (const cookie of cookies) await devtools("Network.setCookie", { ...cookie, url: origin + "/", path: "/", secure: true, sameSite: "Lax" });
    await devtools("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: width < 600 });
    if (!scripts) await devtools("Emulation.setScriptExecutionDisabled", { value: true });
    const { errorText } = await devtools("Page.navigate", { url: origin + path });
    assert.equal(errorText, undefined);
    for (let i = 0; i < 200 && !events.some(event => event.method === "Page.loadEventFired"); i++) await new Promise(resolve => setTimeout(resolve, 25));
    assert.equal(await evaluate("document.readyState"), "complete");
    await new Promise(resolve => setTimeout(resolve, 400));
    await run({ evaluate, devtools, events });
    assert.deepEqual(events.filter(event => event.method === "Runtime.exceptionThrown"), []);
  } finally {
    clearTimeout(timeout);
    child.kill("SIGKILL");
    await done;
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

/// <reference types="node" />

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Readable, Writable } from "node:stream";
import { after, before, test } from "node:test";
import { fileURLToPath, pathToFileURL, URL } from "node:url";
import { createViteServer } from "vitest/node";

const root = fileURLToPath(new URL("..", import.meta.url));
const work = mkdtempSync(join(tmpdir(), "benchmark-script-"));
after(() => rmSync(work, { recursive: true, force: true }));
const chrome = [process.env.CHROME_PATH, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser",
].find((path): path is string => !!path && existsSync(path));
const file = join(work, "benchmark.html");

before(async () => {
  const vite = await createViteServer({ root, configFile: false, logLevel: "error", appType: "custom",
    cacheDir: join(work, "vite"), server: { middlewareMode: true, ws: false, watch: null }, optimizeDeps: { noDiscovery: true } });
  try {
    const { BenchmarkContent } = await vite.ssrLoadModule("/src/benchmark/page.tsx");
    const { Shell } = await vite.ssrLoadModule("/src/design/shell.tsx");
    const { default: data } = await vite.ssrLoadModule("/src/benchmark/data.json");
    const html = String(Shell({ title: "Benchmark", theme: "light", current: "Benchmark",
      children: BenchmarkContent({ data, params: new URLSearchParams() }) }));
    writeFileSync(file, "<!doctype html>" + html.replaceAll('"/assets/', '"' + pathToFileURL(join(root, "public/assets")).href + "/"));
  } finally { await vite.close(); }
});

type Message = { id?: number; method?: string; result?: any; error?: { message: string } };

async function browser(width: number, scripts: boolean, run: (page: {
  evaluate: (expression: string) => Promise<any>;
  key: (key: string, code: number) => Promise<void>;
  devtools: (method: string, params?: object) => Promise<any>;
  events: Message[];
}) => Promise<void>) {
  assert.ok(chrome, "Chrome not found: set CHROME_PATH");
  // DevTools uses inherited pipes so the browser needs no debug port or HTTP server.
  const child = spawn(chrome, ["--headless=new", "--use-mock-keychain", "--password-store=basic", "--disable-gpu", "--disable-background-networking", "--no-first-run",
    "--hide-scrollbars", "--allow-file-access-from-files", "--remote-debugging-pipe", "--user-data-dir=" + mkdtempSync(join(work, "profile-")),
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
  function send(method: string, params?: object, sessionId?: string) {
    return new Promise<any>((resolve, reject) => {
      const request = ++id;
      pending.set(request, { resolve, reject });
      (child.stdio[3] as Writable).write(JSON.stringify({ id: request, method, params, sessionId }) + "\0", () => {});
    });
  }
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
    await devtools("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false });
    if (!scripts) await devtools("Emulation.setScriptExecutionDisabled", { value: true });
    const url = pathToFileURL(file).href;
    const { errorText } = await devtools("Page.navigate", { url });
    assert.equal(errorText, undefined);
    for (let i = 0; i < 100 && !events.some(event => event.method === "Page.loadEventFired"); i++) {
      await new Promise(resolve => setTimeout(resolve, 30));
    }
    assert.equal(await evaluate("document.readyState === 'complete' && !!document.querySelector('#results')"), true);
    if (scripts) {
      await devtools("Runtime.evaluate", { expression: "document.fonts.ready.then(() => true)", awaitPromise: true });
      assert.equal(await evaluate("document.querySelectorAll('.benchmark .tip').length"), 7, "the file fixture loaded benchmark.js");
    }
    const key = async (key: string, code: number) => {
      // Native summary activation uses Enter's character event.
      const down = key === "Enter" ? { type: "keyDown", text: "\r", unmodifiedText: "\r" } : { type: "rawKeyDown" };
      await devtools("Input.dispatchKeyEvent", { ...down, key, windowsVirtualKeyCode: code });
      await devtools("Input.dispatchKeyEvent", { type: "keyUp", key, windowsVirtualKeyCode: code });
    };
    await run({ evaluate, key, devtools, events });
    assert.deepEqual(events.filter(event => event.method === "Runtime.exceptionThrown"), []);
  } finally {
    clearTimeout(timeout);
    child.kill("SIGKILL");
    await done;
  }
}

test("Every chart keeps its place and size as it draws", async () => {
  for (const width of [1440, 390]) await browser(width, true, async ({ evaluate, devtools }) => {
    const charts = `document.querySelectorAll('.chart > ${width === 1440 ? ".wide" : ".narrow"}')`;
    const layout = () => evaluate(`({
      height: document.documentElement.scrollHeight,
      boxes: Array.from(${charts}, svg => {
        const box = svg.getBoundingClientRect();
        return [box.left, box.top + scrollY, box.width, box.height];
      })
    })`);
    const drawn = (i: number) => evaluate(`${charts}[${i}].querySelector('text').checkVisibility({contentVisibilityAuto:true})`);
    const before = await layout();
    assert.equal(before.boxes.length, 7);
    assert.equal(await drawn(6), false, "the last chart starts off screen and skipped");
    for (let i = 0; i < before.boxes.length; i++) {
      await evaluate(`${charts}[${i}].scrollIntoView({block:'center', behavior:'instant'})`);
      await devtools("Runtime.evaluate", {
        expression: "new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))", awaitPromise: true,
      });
      assert.equal(await drawn(i), true, `chart ${i} at ${width}px`);
      assert.deepEqual(await layout(), before, `chart ${i} at ${width}px`);
    }
  });
});

test("Hover, pin and Escape in headless Chrome", async () => {
  for (const width of [1440, 390]) await browser(width, true, async ({ evaluate, key, devtools, events }) => {
    const svg = width === 1440 ? ".wide" : ".narrow", cost = "#cost " + svg;
    const model = '[data-m="claude-fable-5-2"]';
    const dot = cost + " .dot.best" + model;
    const requests = () => events.filter(event => event.method === "Network.requestWillBeSent").length;
    const before = requests();
    async function hover(selector: string) {
      const pos = await evaluate(`(() => {
        const mark = document.querySelector(${JSON.stringify(selector)});
        mark.scrollIntoView({ block: 'center', behavior: 'instant' });
        const box = mark.getBoundingClientRect();
        return {x: box.x + box.width / 2, y: box.y + box.height / 2};
      })()`);
      await devtools("Input.dispatchMouseEvent", { type: "mouseMoved", ...pos });
      return pos;
    }
    const attr = (s: string, a: string) => evaluate(`document.querySelector(${JSON.stringify(s)}).getAttribute(${JSON.stringify(a)})`);
    const tip = (id: string) => evaluate(`[...document.querySelectorAll('#${id} .tip > *')].map(e => e.textContent).join('\\n')`);
    const pos = await hover(dot);
    assert.equal(await evaluate("!!document.querySelector('#cost .chart.hl-on')"), true);
    assert.deepEqual(await evaluate("[...new Set([...document.querySelectorAll('#cost .on')].map(el => el.dataset.m))]"), ["claude-fable-5-2"]);
    assert.equal(await tip("cost"), await attr(dot, "aria-label"));
    for (const type of ["mousePressed", "mouseReleased"]) await devtools("Input.dispatchMouseEvent", { type, ...pos, button: "left", clickCount: 1 });
    await devtools("Input.dispatchMouseEvent", { type: "mouseMoved", x: 1, y: 1 });
    assert.equal(await evaluate("!!document.querySelector('#cost .chart.hl-on')"), true);
    await key("Escape", 27);
    assert.equal(await evaluate("!!document.querySelector('#cost .chart.hl-on')"), false);
    for (const [id, selector, attribute] of [
      ["index", `#index ${svg} .bar .bar-fill`, "aria-label"],
      ["pairs", `#pairs ${svg} .dot.front`, "aria-label"],
      ["cost", `${cost} [role="button"]${model} text`, "data-tip"],
    ]) {
      await hover(selector);
      const mark = selector.replace(/ \.bar-fill$| text$/, "");
      assert.equal(await tip(id), await attr(mark, attribute));
    }
    const label = cost + ' [role="button"]' + model;
    await evaluate("document.querySelector('main').focus()");
    const labelFocused = () => evaluate(`document.activeElement.matches(${JSON.stringify(label)})`);
    for (let i = 0; i < 75 && !await labelFocused(); i++) await key("Tab", 9);
    assert.equal(await labelFocused(), true);
    const byX = (selector: string, attr: string) => evaluate(`[...document.querySelectorAll(${JSON.stringify(selector)})]
      .sort((a,b) => a.getBBox().x + a.getBBox().width/2 - b.getBBox().x - b.getBBox().width/2)
      .map(el => el.getAttribute(${JSON.stringify(attr)}))`);
    const active = (attr: string) => evaluate(`document.activeElement.getAttribute(${JSON.stringify(attr)})`);
    const efforts = await byX(cost + " .dot" + model, "data-point");
    for (const [expected, direction, code] of [[efforts[0], "ArrowRight", 39], [efforts[1], "ArrowRight", 39], [efforts[0], "ArrowLeft", 37]]) {
      await key(direction, code);
      assert.equal(await active("data-point"), expected);
      assert.equal(await evaluate(`document.activeElement.closest('svg').matches('${svg}')`), true);
    }
    const pair = `#pairs ${svg} .dot`;
    const pairs = await byX(pair, "data-m");
    const starting = await evaluate(`(() => { const e = document.querySelector('${pair}.front'); e.focus(); return e.dataset.m; })()`);
    await key("ArrowRight", 39);
    assert.equal(await active("data-m"), pairs[Math.min(pairs.indexOf(starting) + 1, pairs.length - 1)]);
    assert.equal(await evaluate(`document.activeElement.closest('svg').matches('${svg}')`), true);
    assert.equal(requests(), before);
  });
});

test("Every plotted figure is reachable without scripts", async () => {
  for (const width of [1440, 390]) await browser(width, false, async ({ evaluate, key, devtools }) => {
    const live = width === 1440 ? ".wide" : ".narrow", hidden = live === ".wide" ? ".narrow" : ".wide";
    assert.equal(await evaluate("document.querySelectorAll('.tip').length"), 0);
    assert.match(await evaluate(`document.querySelector('#cost ${live} .dot.best[data-m="claude-fable-5-2"]').getAttribute('aria-label')`), /Fable 5\.2/);
    assert.equal(await evaluate(`[...document.querySelectorAll('.chart ${hidden}')].every(el => getComputedStyle(el).display === 'none')`), true);
    const { root: documentNode } = await devtools("DOM.getDocument");
    const { nodeIds } = await devtools("DOM.querySelectorAll", { nodeId: documentNode.nodeId, selector: `.chart ${hidden}` });
    const { nodes } = await devtools("Accessibility.getFullAXTree");
    for (const nodeId of nodeIds) {
      const { node } = await devtools("DOM.describeNode", { nodeId });
      assert.ok(nodes.every((entry: { backendDOMNodeId: number; ignored: boolean }) => entry.backendDOMNodeId !== node.backendNodeId || entry.ignored));
    }
    const expected = await evaluate(`document.querySelectorAll('.chart ${live} [tabindex="0"]').length`);
    await evaluate("document.querySelector('main').focus()");
    let marks = 0, summary = false;
    for (let i = 0; i < 100; i++) {
      await key("Tab", 9);
      const state = await evaluate(`(() => {
        const el = document.activeElement;
        return [!!el.closest('main'), !!el.closest('.chart ${live}'), el.matches('#results summary'), !!el.closest('.chart ${hidden}')];
      })()`);
      if (!state[0]) break;
      assert.equal(state[3], false);
      if (state[1]) marks++;
      summary ||= state[2];
    }
    assert.equal(marks, expected);
    assert.equal(summary, true);
    await evaluate("document.querySelector('#results summary').focus()");
    await key("Enter", 13);
    assert.equal(await evaluate("document.querySelector('#results').open"), true);
    const links = [];
    for (let i = 0; i < 100; i++) {
      await key("Tab", 9);
      const href = await evaluate("document.activeElement.closest('main') ? document.activeElement.getAttribute('href') : null");
      if (href?.includes("?sort=")) links.push(href);
      if (!await evaluate("!!document.activeElement.closest('main')")) break;
    }
    assert.equal(new Set(links).size, 16);
    assert.deepEqual(await evaluate(`(() => {
      const rows = [...document.querySelectorAll('#results tr[data-row]')];
      const counts = ['index', 'api', 'minutes'].map(key => {
        const index = document.querySelector('#results th a[href^="/benchmark?sort=' + key + '&"]').parentElement.cellIndex;
        return rows.filter(row => row.cells[index]?.textContent.trim()).length;
      });
      const pairs = [...document.querySelectorAll('#results tr[data-pair]')];
      return [...counts, pairs.filter(row => row.cells[1]?.textContent.trim() && row.cells[2]?.textContent.trim()).length];
    })()`), [76, 76, 76, 77]);
  });
});

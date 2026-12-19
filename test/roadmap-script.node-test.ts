/// <reference types="node" />

// The Roadmap's line in headless Chrome: the real section, stylesheets and script.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath, pathToFileURL, URL } from "node:url";
import { createViteServer } from "vitest/node";

const root = fileURLToPath(new URL("..", import.meta.url));
const asset = (path: string) => readFileSync(join(root, "public/assets", path), "utf8");
const work = mkdtempSync(join(tmpdir(), "roadmap-script-"));
after(() => rmSync(work, { recursive: true, force: true }));

let section = "";
before(async () => {
  const vite = await createViteServer({ root, configFile: false, logLevel: "error", appType: "custom",
    cacheDir: join(work, "vite"), server: { middlewareMode: true, ws: false, watch: null }, optimizeDeps: { noDiscovery: true } });
  try { section = String((await vite.ssrLoadModule("/src/pages/roadmap-thread.tsx")).Thread()); } finally { await vite.close(); }
});

const helpers = `
  const all = s => [...document.querySelectorAll(s)], q = s => document.querySelector(s), log = [];
  const ok = (name, cond) => log.push((cond ? 'PASS ' : 'FAIL ') + name);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const scroll = async (top, ms = 3000) => { scrollTo({ top, behavior: 'instant' }); dispatchEvent(new Event('scroll')); await wait(ms); };
  const reach = (stop, ms) => { const r = stop.querySelector('.knot').getBoundingClientRect(); return scroll(scrollY + r.top + r.height / 2 - innerHeight * .62 + 4, ms); };
  const off = () => all('.stop').filter(s => s.classList.contains('off')).length;
  // How much of the line is drawn, from 0 to 1.
  const drawn = () => { const s = getComputedStyle(q('.th-main')); return 1 - parseFloat(s.strokeDashoffset) / parseFloat(s.strokeDasharray); };
  const ends = '.hl-d,.lift,.rd,.agree,.settled,.tl-guide,.tl-drop,.nd,.cx-halo,.sres,.hit,.ip,.id-parts li,.backs li';
  const ended = () => all(ends).length > 20 && all(ends).every(e => getComputedStyle(e).opacity > .5) && q('.q').textContent === 'control tower';
`;

function scenario(body: string, { script = true, width = 1440 } = {}) {
  const chrome = [process.env.CHROME_PATH,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium", "/usr/bin/chromium-browser",
  ].find((path): path is string => !!path && existsSync(path));
  assert.ok(chrome, "Chrome not found: set CHROME_PATH");
  const css = ["v6/tokens.css", "v7/site.css", "static-pages/v2/pages.css", "roadmap/v2/roadmap.css"].map(asset).join("\n");
  const file = join(work, "scenario.html");
  // --dump-dom paints no frames: timers stand in for them, scroll() and resized() send their own events, and transitions end at once.
  // The reduced-motion setting is a switch the scenario turns: calm(true).
  writeFileSync(file, `<!doctype html><html><head><meta charset="utf-8"><style>${css}
    *{transition:none!important;animation:none!important}</style><script>
    window.requestAnimationFrame = f => setTimeout(f, 16);
    let resized; window.ResizeObserver = class { constructor(f) { resized = f; setTimeout(f); } observe() {} };
    const motion = Object.assign(new EventTarget(), { matches: false }), media = matchMedia.bind(window);
    window.matchMedia = query => query.includes('reduced-motion') ? motion : media(query);
    const calm = on => { motion.matches = on; motion.dispatchEvent(new Event('change')); };
    </script></head><body><div class="wrap roadmap-page"><div style="height:900px"></div>${section}<div style="height:1200px"></div></div>
    <script>${helpers}</script>${script ? `<script>${asset("static-pages/v1/roadmap.js")}</script>` : ""}<script>(async () => {
      try { await wait(300); ${body} } catch (e) { log.push('FAIL exception ' + e.message); }
      const o = document.createElement('pre'); o.id = 'results'; o.textContent = log.join('\\n'); document.body.append(o);
    })();</script></body></html>`);
  const dom = execFileSync(chrome, ["--headless=new", "--use-mock-keychain", "--password-store=basic", "--disable-gpu", "--no-first-run", "--hide-scrollbars",
    `--window-size=${width},900`, "--virtual-time-budget=60000", "--user-data-dir=" + mkdtempSync(join(work, "profile-")),
    ...(process.platform === "linux" ? ["--no-sandbox"] : []), "--dump-dom", pathToFileURL(file).href,
  ], { encoding: "utf8", timeout: 60_000, maxBuffer: 1 << 26, stdio: ["ignore", "pipe", "ignore"] });
  const lines = dom.match(/<pre id="results">([\s\S]*?)<\/pre>/)?.[1].split("\n").filter(Boolean) ?? [];
  assert.ok(lines.length, "No results from Chrome");
  assert.deepEqual(lines.filter(line => !line.startsWith("PASS ")), []);
}

for (const width of [1440, 600]) {
  test(`Scrolling draws the line to each stop and back at ${width} px`, () => scenario(`
    ok('Nothing is drawn above the section', drawn() < .01 && off() === 5);
    let last = 0;
    for (const [i, stop] of all('.stop').entries()) {
      await reach(stop);
      ok('Stop ' + (i + 1) + ' is reached, the next is not: ' + off(), off() === 4 - i);
      ok('The line grew: ' + drawn(), drawn() > last); last = drawn();
    }
    ok('The end states are shown', drawn() > .999 && ended());
    q('.s1').style.paddingBottom = '400px'; resized(); await reach(q('.s5'));
    const knot = q('.s5 .knot').getBoundingClientRect(), path = q('.th-main'), end = path.getPointAtLength(path.getTotalLength()).y;
    ok('After a size change the line still ends on the last stop', off() === 0 && Math.abs(q('.stops').getBoundingClientRect().top + end - knot.top - knot.height / 2) < 1);
    await scroll(0);
    ok('Scrolling up takes it back', drawn() < .01 && off() === 5);`, { width }));
}

test("Reduced motion shows the whole line and finishes the typing at once", () => scenario(`
  await reach(q('.s4'), 0);
  for (let i = 0; i < 400 && !q('.q').textContent; i++) await wait(10);
  ok('The query is part typed: ' + q('.q').textContent, q('.q').textContent.length < 13 && q('.srch').classList.contains('untyped'));
  calm(true);
  ok('The query is whole at once', q('.q').textContent === 'control tower' && !q('.srch').classList.contains('untyped'));
  await wait(3000);
  ok('The whole line is drawn and every stop is in its end state', drawn() === 1 && off() === 0 && ended());`));

test("Without the script every stop shows its end state and no line", () => scenario(`
  ok('End states', off() === 0 && ended());
  ok('No stray line or dots', getComputedStyle(q('.thread-svg')).display === 'none');`, { script: false }));

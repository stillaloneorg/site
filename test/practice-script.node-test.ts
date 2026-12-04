/// <reference types="node" />

/*
 * Practice DOM contract (server-rendered; no generated line screens):
 * - Mockup IDs retained: #goBtn (Start, initially hidden), #tbar (hidden),
 *   #tbRef, #tbColl, #pCount, #moreBtn, #moreMenu [data-m="keys"], #thumb
 *   (initially empty), #thCap, #thLine, #stageWrap and #ovlHost (empty).
 * - #rulesScreen is visible; #practiceSignIn is the no-script Sign in link.
 *   #practiceLine1..3 and #endScreen are hidden. The line sections have class
 *   .practice-line, data-ref and data-right="a" (or "b"/"skip").
 * - Each line scopes the mockup's .scan, .scan-vp > svg, .rb[data-k="0"|"1"]
 *   with .tx and svg.ok, .qb[data-q="neither"|"cant"|"skip"]. Controls use
 *   .zoomBtn, .wholeBtn, .nextBtn and .whyHost (classes replace the mockup's
 *   per-line IDs so all three screens can coexist without duplicate IDs).
 *   .whyHost[hidden] contains .reason[role="status"] > p and .nextBtn.
 *   .page-art[hidden] contains that line's whole-page SVG, copied to #thumb
 *   and the Whole page overlay. #thumb is empty on rules/end, not just hidden.
 * - Start becomes available when the script boots. It hides rules/fallback,
 *   shows line 1 and #tbar. Next line reveals each next pre-rendered section;
 *   after line 3 it shows #endScreen and hides #tbar/the page column.
 * - Answer: .rb.chosen tints the right reading and reveals its svg.ok;
 *   .rb.dim dims only a reading that is neither right nor the visitor's pick.
 *   The picked .tx gains <small>Your answer</small>. A picked .qb gains
 *   aria-pressed="true" (its CSS tint). All answers disable after one choice.
 *   .whyHost becomes visible, .nextBtn takes focus. No score or request.
 * - Zoom toggles .scan.zoomed and .zoomBtn[aria-pressed]. Double-click acts
 *   on .scan-vp. Z acts on the current line only.
 * - Mockup overlay: #ovlHost receives #ovl.ovl, with .ovl-card[role="dialog"]
 *   [aria-modal="true"][aria-labelledby="ovlH"], #ovlH and .ovl-x (Close).
 *   ? or the More menu's keys button opens shortcuts; .wholeBtn or #thumb
 *   opens Whole page. Close, Escape and a click on #ovl itself clear it and
 *   restore focus to the opener. Clicking inside the card keeps it open.
 * - Enter advances only after an answer (native button activation is kept);
 *   1/2/N/I/S answer; editable fields, modifiers and overlays block shortcuts.
 *
 * The fake DOM below models elements/events only. It contains no practice flow,
 * answer marking, key mapping, zoom or overlay behavior; those must come from
 * public/assets/home/v1/practice.js executed with runInNewContext.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { URL } from "node:url";
import { runInNewContext } from "node:vm";

const script = new URL("../public/assets/home/v1/practice.js", import.meta.url);
const refs = ["practice · p001 · l4", "practice · p001 · l9", "practice · p001 · l14"];
const whys = [
  "The page says 22.15. Reading A copied it; reading B did not.",
  "The page repeats “the”. Copy what is there, mistakes included: reading A.",
  "The page is cut off after “Hal”. Nothing from knowledge: reading A. If you could not tell, Skip would also have been right.",
];
type Choice = "0" | "1" | "neither" | "cant" | "skip";
type FakeEvent = {
  type: string; target: FakeNode; currentTarget?: FakeNode; key?: string;
  defaultPrevented: boolean; stopped: boolean; preventDefault(): void; stopPropagation(): void;
  [key: string]: unknown;
};
const escapeText = (s: string) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
const unescapeText = (s: string) => s.replace(/&(?:amp|lt|gt|quot|apos|#39);/g,
  entity => ({ "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&apos;": "'", "&#39;": "'" })[entity]!);

class FakeNode {
  children: FakeNode[] = [];
  parentElement: FakeNode | null = null;
  attributes: Record<string, string> = {};
  listeners = new Map<string, ((event: FakeEvent) => void)[]>();
  style = { visibility: "", overflow: "", setProperty(name: string, value: string) { Reflect.set(this, name, value); } };
  ownText = "";
  scrollLeft = 0;
  scrollTop = 0;
  clientWidth = 720;
  clientHeight = 300;
  readonly tagName: string;
  readonly ownerDocument?: FakeDocument;
  constructor(tagName: string, ownerDocument?: FakeDocument) {
    this.tagName = tagName;
    this.ownerDocument = ownerDocument;
  }
  get id() { return this.getAttribute("id") ?? ""; }
  set id(value: string) { this.setAttribute("id", value); }
  get hidden() { return this.hasAttribute("hidden"); }
  set hidden(value: boolean) { if (value) this.setAttribute("hidden", ""); else this.removeAttribute("hidden"); }
  get disabled() { return this.hasAttribute("disabled"); }
  set disabled(value: boolean) { if (value) this.setAttribute("disabled", ""); else this.removeAttribute("disabled"); }
  get className() { return this.getAttribute("class") ?? ""; }
  set className(value: string) { this.setAttribute("class", value); }
  get title() { return this.getAttribute("title") ?? ""; }
  set title(value: string) { this.setAttribute("title", value); }
  get ariaPressed() { return this.getAttribute("aria-pressed"); }
  set ariaPressed(value: string | null) { if (value === null) this.removeAttribute("aria-pressed"); else this.setAttribute("aria-pressed", value); }
  get dataset(): Record<string, string> {
    const attr = (key: string) => "data-" + key.replace(/[A-Z]/g, char => "-" + char.toLowerCase());
    return new Proxy({} as Record<string, string>, {
      get: (_, key: string) => this.getAttribute(attr(key)) ?? undefined,
      set: (_, key: string, value: string) => { this.setAttribute(attr(key), value); return true; },
    });
  }
  get classList() {
    const node = this;
    return {
      contains(name: string) { return node.className.split(/\s+/).includes(name); },
      add(...names: string[]) { node.className = [...new Set([...node.className.split(/\s+/).filter(Boolean), ...names])].join(" "); },
      remove(...names: string[]) { node.className = node.className.split(/\s+/).filter(name => !names.includes(name)).join(" "); },
      toggle(name: string, force?: boolean) {
        const on = force ?? !this.contains(name);
        if (on) this.add(name); else this.remove(name);
        return on;
      },
    };
  }
  get textContent(): string { return this.ownText + this.children.map(child => child.textContent).join(""); }
  set textContent(value: string) { this.replaceChildren(); this.ownText = String(value); }
  get innerHTML(): string { return escapeText(this.ownText) + this.children.map(child => child.outerHTML).join(""); }
  set innerHTML(value: string) { this.replaceChildren(); parseInto(this, value); }
  get outerHTML(): string {
    if (this.tagName === "#TEXT") return escapeText(this.ownText);
    const attrs = Object.entries(this.attributes).map(([key, value]) => ` ${key}="${escapeText(value)}"`).join("");
    return `<${this.tagName.toLowerCase()}${attrs}>${this.innerHTML}</${this.tagName.toLowerCase()}>`;
  }
  get firstElementChild(): FakeNode | null { return this.children.find(child => child.tagName !== "#TEXT") ?? null; }
  get parentNode() { return this.parentElement; }
  hasAttribute(name: string) { return name in this.attributes; }
  getAttribute(name: string) { return this.attributes[name] ?? null; }
  setAttribute(name: string, value: unknown) { this.attributes[name] = String(value); }
  removeAttribute(name: string) { delete this.attributes[name]; }
  appendChild(child: FakeNode) { child.remove(); this.children.push(child); child.parentElement = this; return child; }
  append(...children: FakeNode[]) { children.forEach(child => this.appendChild(child)); }
  replaceChildren(...children: FakeNode[]) {
    this.children.forEach(child => { child.parentElement = null; });
    this.children = []; this.ownText = ""; this.append(...children);
  }
  remove() {
    if (this.parentElement) this.parentElement.children = this.parentElement.children.filter(child => child !== this);
    this.parentElement = null;
  }
  cloneNode(deep = false) {
    const copy = new FakeNode(this.tagName, this.ownerDocument);
    copy.attributes = { ...this.attributes }; copy.ownText = this.ownText;
    if (deep) copy.append(...this.children.map(child => child.cloneNode(true)));
    return copy;
  }
  insertAdjacentHTML(position: string, html: string) {
    const fragment = new FakeNode("DIV", this.ownerDocument); parseInto(fragment, html);
    const added = [...fragment.children];
    if (position === "beforeend") this.append(...added);
    else if (position === "afterbegin") {
      const previous = [...this.children]; this.replaceChildren(...added, ...previous);
    } else throw new Error("Unsupported insertion: " + position);
  }
  contains(other: FakeNode): boolean { return other === this || this.children.some(child => child.contains(other)); }
  matches(selector: string): boolean {
    return selector.split(",").some(part => {
      let simple = part.trim();
      const excluded = [...simple.matchAll(/:not\(([^)]+)\)/g)].map(match => match[1]);
      simple = simple.replace(/:not\([^)]+\)/g, "");
      if (excluded.some(value => this.matches(value))) return false;
      if (simple.includes(":disabled") && !this.disabled) return false;
      simple = simple.replace(":disabled", "");
      const tag = simple.match(/^[a-z][\w-]*/i)?.[0];
      if (tag && tag.toUpperCase() !== this.tagName) return false;
      for (const [, id] of simple.matchAll(/#([\w-]+)/g)) if (id !== this.id) return false;
      // Strip attributes before matching classes; values can contain dots.
      for (const [, name] of simple.replace(/\[[^\]]*\]/g, "").matchAll(/\.([\w-]+)/g))
        if (!this.classList.contains(name)) return false;
      for (const [, name, value] of simple.matchAll(/\[([\w-]+)(?:=["']?([^\]"']*)["']?)?\]/g))
        if (!this.hasAttribute(name) || value !== undefined && this.getAttribute(name) !== value) return false;
      return this.tagName !== "#TEXT";
    });
  }
  querySelectorAll(selector: string): FakeNode[] {
    const nodes = this.children.flatMap(child => [child, ...child.querySelectorAll("*")]);
    return nodes.filter(node => selector.split(",").some(part => {
      const segments = part.trim().split(/\s+(?![^[]*\])/);
      let current: FakeNode | null = node;
      if (!current.matches(segments.pop()!)) return false;
      while (segments.length) {
        const segment = segments.pop()!;
        if (segment === ">") {
          current = current.parentElement;
          if (!current?.matches(segments.pop()!)) return false;
        } else {
          current = current.parentElement;
          while (current && !current.matches(segment)) current = current.parentElement;
          if (!current) return false;
        }
      }
      return true;
    }));
  }
  querySelector(selector: string): FakeNode | null { return this.querySelectorAll(selector)[0] ?? null; }
  closest(selector: string): FakeNode | null { return this.matches(selector) ? this : this.parentElement?.closest(selector) ?? null; }
  addEventListener(type: string, handler: (event: FakeEvent) => void) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), handler]);
  }
  focus(_options?: unknown) { if (!this.disabled) this.ownerDocument!.activeElement = this; }
  click() { if (!this.disabled) this.fire("click"); }
  fire(type: string, fields: Record<string, unknown> = {}) {
    const event: FakeEvent = { type, target: this, defaultPrevented: false, stopped: false,
      preventDefault() { this.defaultPrevented = true; }, stopPropagation() { this.stopped = true; }, ...fields };
    for (let current: FakeNode | null = this; current; current = current.parentElement) {
      event.currentTarget = current;
      for (const handler of current.listeners.get(type) ?? []) handler(event);
      if (event.stopped) break;
    }
    return event;
  }
  getBoundingClientRect() { return { left: 0, top: 0, width: this.clientWidth, height: this.clientHeight }; }
  scrollTo(x: number, y: number) { this.scrollLeft = x; this.scrollTop = y; }
}
class FakeDocument extends FakeNode {
  activeElement!: FakeNode;
  constructor() { super("DOCUMENT"); }
  get documentElement() { return this.querySelector("html")!; }
  get body() { return this.querySelector("body")!; }
  getElementById(id: string) { return this.querySelector("#" + id); }
  createElement(tag: string) { return new FakeNode(tag.toUpperCase(), this); }
}
function parseInto(parent: FakeNode, html: string) {
  const stack = [parent];
  const doc = parent instanceof FakeDocument ? parent : parent.ownerDocument!;
  for (const token of html.match(/<!--[\s\S]*?-->|<[^>]+>|[^<]+/g) ?? []) {
    if (token.startsWith("<!--")) continue;
    if (token.startsWith("</")) { stack.pop(); continue; }
    if (!token.startsWith("<")) {
      const text = new FakeNode("#TEXT", doc); text.ownText = unescapeText(token); stack.at(-1)!.appendChild(text); continue;
    }
    const tag = token.match(/^<([\w-]+)/)?.[1];
    assert.ok(tag, "valid fake DOM tag");
    const node = doc.createElement(tag);
    const attrs = token.slice(tag.length + 1).replace(/\/?\s*>$/, "");
    for (const [, name, quoted, single, bare] of attrs.matchAll(/([^\s=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s]+)))?/g))
      node.setAttribute(name, unescapeText(quoted ?? single ?? bare ?? ""));
    stack.at(-1)!.appendChild(node);
    if (!/\/>$/.test(token) && !/^(?:input|img|br|hr|meta|link)$/i.test(tag)) stack.push(node);
  }
}

function fixtureLine(i: number) {
  const texts = [
    ['arrived at 21.40 hrs and remained until 22.<mark>1</mark>5', 'arrived at 21.40 hrs and remained until 22.<mark>4</mark>5'],
    ['the object was seen by the <mark>the </mark>pilot', 'the object was seen by the <mark title="nothing here">‸</mark>pilot'],
    ['reported to Wing Commander Hal<mark title="nothing here">‸</mark>', 'reported to Wing Commander Hal<mark>l</mark>'],
  ][i];
  return `<section class="practice-line stage" id="practiceLine${i + 1}" data-ref="${refs[i]}" data-right="a" hidden>
    <div class="scan" data-ux="0.8" data-uy="0.5"><div class="scan-vp"><svg viewBox="0 0 720 300"><text>Crop ${i + 1}</text></svg></div>
      <button class="zoomBtn tool" type="button" aria-pressed="false">Zoom</button>
      <button class="wholeBtn tool" type="button">Whole page</button></div>
    <div class="reads">${texts.map((text, k) => `<button class="rb" type="button" data-k="${k}"><span class="tg">${"AB"[k]}</span><span class="tx">${text}</span><svg class="ok" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"></path></svg><kbd>${k + 1}</kbd></button>`).join("")}</div>
    <div class="qrow"><button class="qb" type="button" data-q="neither">Neither</button><button class="qb" type="button" data-q="cant">Can't read it</button><button class="qb" type="button" data-q="skip">Skip</button></div>
    <div class="whyHost" hidden><div class="reason" role="status"><p>${whys[i]}</p></div><div class="rules-go"><button class="nextBtn" type="button">Next line</button></div></div>
    <div class="page-art" hidden><svg viewBox="0 0 200 283" role="img" aria-label="Example page"><text>Example page · line ${[4, 9, 14][i]}</text><rect class="tl-out" x="15" y="${20 + i * 30}" width="170" height="8"></rect></svg></div>
  </section>`;
}
function practicePage(signedIn = false) {
  const document = new FakeDocument();
  document.innerHTML = `<html><body><main><aside class="st-left"><dl class="keys"></dl></aside>
    <div class="st-main"><div id="tbar" hidden><span id="tbRef">${refs[0]}</span><span id="tbColl">Example page</span><span id="pCount">Practice line 1 of 3</span>
      <button id="moreBtn" type="button" aria-expanded="false">More</button><div id="moreMenu" hidden><button type="button" data-m="keys">Keyboard shortcuts ?</button></div></div>
    <div id="stageWrap"><section id="rulesScreen"><h3>Three rules, once per session</h3><button id="goBtn" type="button" hidden>Start</button><a id="practiceSignIn" href="/sign-in?next=/review">Sign in</a></section>
      ${[0, 1, 2].map(fixtureLine).join("")}
      <section id="endScreen" hidden><h2>That is all there is to it.</h2>${signedIn ? '<a href="/review">Settle a real line</a>' : '<p>Sign in with your email to make it count.</p><a href="/sign-in?next=/review">Sign in</a>'}<a href="/">Back to Home</a></section></div></div>
    <aside class="st-right" style="visibility:hidden"><button id="thumb" type="button"></button><span id="thCap">Page 1 of 1</span><span id="thLine">line 4</span></aside>
    </main><div id="ovlHost"></div></body></html>`;
  document.activeElement = document.body;
  const window = new FakeNode("WINDOW");
  const matchMedia = () => ({ matches: false, addEventListener() {} });
  const effects: string[] = [];
  const forbidden = (operation: string) => () => { effects.push(operation); assert.fail("Practice must not " + operation); };
  const location = { href: "https://site.test/practice", assign: forbidden("navigate"), replace: forbidden("navigate") };
  const timers = new Map<number, () => void>();
  let timerId = 0;
  const setTimeout = (callback: () => void) => { const id = ++timerId; timers.set(id, callback); return id; };
  const clearTimeout = (id: number) => { timers.delete(id); };
  const browser = Object.assign(window, { document, matchMedia, location, scrollY: 0,
    setTimeout, clearTimeout, requestAnimationFrame(callback: () => void) { callback(); return 1; } });
  Object.defineProperty(document, "cookie", { get: () => "", set: forbidden("set a cookie") });
  // Deliberately read inside each test: a missing Practice script fails each case,
  // rather than preventing node:test from registering the suite.
  runInNewContext(readFileSync(script, "utf8"), {
    document, window: browser, matchMedia, location, innerWidth: 1440,
    setTimeout, clearTimeout, requestAnimationFrame: browser.requestAnimationFrame,
    addEventListener: browser.addEventListener.bind(browser),
    fetch: forbidden("fetch"), XMLHttpRequest: forbidden("send a request"),
    navigator: { sendBeacon: forbidden("send a beacon") },
    localStorage: { setItem: forbidden("store a preference") },
    sessionStorage: { setItem: forbidden("store a preference") },
  });
  // Flush visual callbacks without wall-clock time; repeated timers cannot poll forever.
  const flush = () => {
    for (let turn = 0; timers.size; turn++) {
      assert.ok(turn < 20, "Practice must not poll");
      const callbacks = [...timers.values()]; timers.clear(); callbacks.forEach(callback => callback());
    }
    assert.deepEqual(effects, [], "Practice must not request, navigate, set cookies or store preferences");
  };
  flush();
  const get = (selector: string, parent: FakeNode = document) => {
    const node = parent.querySelector(selector); assert.ok(node, "Missing " + selector); return node;
  };
  const line = (i: number) => get(`#practiceLine${i + 1}`);
  const key = (value: string, target = document.body, fields: Record<string, unknown> = {}) => {
    const event = target.fire("keydown", { key: value, ...fields });
    // Native Enter activates a focused button unless the key handler cancelled it.
    if (value === "Enter" && !event.defaultPrevented && target.tagName === "BUTTON") target.click();
    flush(); return event;
  };
  const click = (node: FakeNode) => { node.focus(); node.click(); flush(); };
  const start = () => click(get("#goBtn"));
  const choose = (i: number, choice: Choice) => click(get(choice === "0" || choice === "1" ? `.rb[data-k="${choice}"]` : `.qb[data-q="${choice}"]`, line(i)));
  const next = (i: number) => click(get(".nextBtn", line(i)));
  const reach = (i: number) => { start(); for (let j = 0; j < i; j++) { choose(j, "0"); next(j); } };
  return { document, get, line, key, click, start, choose, next, reach, flush };
}
type Page = ReturnType<typeof practicePage>;
const normalizedText = (node: FakeNode) => node.textContent.replace(/\s+/g, " ").trim();
function visible(node: FakeNode): boolean {
  return !node.hidden && node.style.visibility !== "hidden" && (!node.parentElement || visible(node.parentElement));
}
function assertAnswer(page: Page, i: number, choice: Choice) {
  const section = page.line(i), readings = section.querySelectorAll(".rb"), options = section.querySelectorAll(".qb");
  assert.equal(readings.length, 2);
  for (const [k, reading] of readings.entries()) {
    const right = k === 0, mine = String(k) === choice;
    assert.equal(reading.classList.contains("chosen"), right, "only right reading tinted with check");
    assert.ok(reading.querySelector("svg.ok"), "drawn check icon remains");
    assert.equal(reading.classList.contains("dim"), !right && !mine, "unpicked wrong reading dims");
    const labels = reading.querySelectorAll(".tx small");
    assert.deepEqual(labels.map(normalizedText), mine ? ["Your answer"] : []);
    assert.equal(reading.disabled, true);
  }
  assert.equal(options.length, 3);
  for (const option of options) {
    assert.equal(option.getAttribute("aria-pressed") === "true", option.dataset.q === choice);
    assert.equal(option.disabled, true);
  }
  assert.equal(visible(page.get(".whyHost", section)), true);
  const reason = page.get(".reason", section);
  assert.equal(reason.getAttribute("role"), "status");
  assert.equal(normalizedText(page.get("p", reason)), whys[i]);
  assert.equal(page.document.activeElement, page.get(".nextBtn", section));
  assert.equal(normalizedText(page.get(".nextBtn", section)), "Next line");
}
function assertLine(page: Page, i: number) {
  for (let j = 0; j < 3; j++) assert.equal(visible(page.line(j)), i === j);
  assert.equal(visible(page.get("#rulesScreen")), false);
  assert.equal(visible(page.get("#endScreen")), false);
  assert.equal(visible(page.get("#tbar")), true);
  assert.equal(normalizedText(page.get("#tbRef")), refs[i]);
  assert.equal(normalizedText(page.get("#pCount")), `Practice line ${i + 1} of 3`);
  assert.equal(visible(page.get(".whyHost", page.line(i))), false);
  assert.equal(page.get("#thumb").querySelectorAll("svg").length, 1);
  assert.equal(normalizedText(page.get("#thLine")), `line ${[4, 9, 14][i]}`);
}
function assertOverlay(page: Page, title: string) {
  const overlay = page.get("#ovl"), card = page.get(".ovl-card", overlay);
  assert.equal(card.getAttribute("role"), "dialog");
  assert.equal(card.getAttribute("aria-modal"), "true");
  assert.equal(card.getAttribute("aria-labelledby"), "ovlH");
  assert.equal(normalizedText(page.get("#ovlH", card)), title);
  assert.equal(page.document.activeElement, page.get(".ovl-x", card));
  return overlay;
}

test("Start reveals line 1 and keeps the rules thumbnail empty until then", () => {
  const page = practicePage();
  assert.equal(visible(page.get("#rulesScreen")), true);
  assert.equal(page.get("#thumb").innerHTML, "");
  assert.equal(page.get("#tbar").hidden, true);
  assert.equal(page.get("#goBtn").hidden, false);
  page.start();
  assertLine(page, 0);
  assert.equal(visible(page.get("#practiceSignIn")), false);
});

for (let i = 0; i < 3; i++) for (const choice of ["0", "1", "neither", "cant", "skip"] as const) {
  const name = { "0": "Reading A", "1": "Reading B", neither: "Neither", cant: "Can't read it", skip: "Skip" }[choice];
  test(`Line ${i + 1}: ${name} marks the right reading and visitor pick and focuses Next line`, () => {
    const page = practicePage(); page.reach(i);
    page.choose(i, choice);
    assertAnswer(page, i, choice);
    // Repeated answers cannot replace a pick or add a second Your answer label.
    page.choose(i, choice === "0" ? "1" : "0");
    assertAnswer(page, i, choice);
  });
}

for (const [key, choice] of [["1", "0"], ["2", "1"], ["N", "neither"], ["I", "cant"], ["S", "skip"]] as const) {
  test(`Key ${key} answers the current line without advancing it`, () => {
    const page = practicePage(); page.reach(1);
    assert.equal(page.key(key).defaultPrevented, true);
    assertAnswer(page, 1, choice);
    assert.equal(visible(page.line(1)), true);
    assert.equal(normalizedText(page.get("#pCount")), "Practice line 2 of 3");
  });
}

test("Enter advances only after an answer and resets the next line", () => {
  const page = practicePage(); page.start();
  page.key("Enter"); assertLine(page, 0);
  page.key("2");
  page.key("Enter"); assertLine(page, 1);
  for (const button of page.line(1).querySelectorAll(".rb, .qb")) {
    assert.equal(button.disabled, false);
    assert.equal(button.classList.contains("chosen"), false);
    assert.equal(button.getAttribute("aria-pressed") === "true", false);
  }
  page.key("1"); page.key("Enter", page.document.activeElement); assertLine(page, 2);
});

test("Z toggles zoom and aria-pressed only on the current scan", () => {
  const page = practicePage(); page.reach(1);
  const scan = page.get(".scan", page.line(1)), button = page.get(".zoomBtn", page.line(1));
  assert.equal(page.key("Z").defaultPrevented, true);
  assert.equal(scan.classList.contains("zoomed"), true);
  assert.equal(button.getAttribute("aria-pressed"), "true");
  assert.equal(page.get(".scan", page.line(0)).classList.contains("zoomed"), false);
  page.key("z");
  assert.equal(scan.classList.contains("zoomed"), false);
  assert.equal(button.getAttribute("aria-pressed"), "false");
});

test("Double-click and Zoom button toggle the current scan", () => {
  const page = practicePage(); page.start();
  const scan = page.get(".scan", page.line(0)), button = page.get(".zoomBtn", page.line(0));
  const event = page.get(".scan-vp", page.line(0)).fire("dblclick", { clientX: 360, clientY: 150 }); page.flush();
  assert.equal(event.defaultPrevented, true);
  assert.equal(scan.classList.contains("zoomed"), true);
  assert.equal(button.getAttribute("aria-pressed"), "true");
  page.click(button);
  assert.equal(scan.classList.contains("zoomed"), false);
  assert.equal(button.getAttribute("aria-pressed"), "false");
});

test("Question mark opens shortcuts and Escape closes them and restores focus", () => {
  const page = practicePage(); page.start();
  const opener = page.get('.rb[data-k="1"]', page.line(0)); opener.focus();
  page.key("?", opener);
  assertOverlay(page, "Keyboard shortcuts");
  const keys = page.get("#ovl .keys");
  assert.deepEqual(keys.querySelectorAll("kbd").map(normalizedText), ["1", "2", "N", "I", "S", "Z", "↵"]);
  assert.deepEqual(keys.querySelectorAll("dd").map(normalizedText), ["Choose reading A or B", "Neither", "Can't read it", "Skip", "Zoom the scan in or out", "Next line"]);
  page.key("Escape", page.document.activeElement);
  assert.equal(page.document.querySelector("#ovl"), null);
  assert.equal(page.document.activeElement, opener);
});

test("More opens shortcuts and backdrop closes them while card clicks keep them open", () => {
  const page = practicePage(); page.start();
  page.click(page.get("#moreBtn"));
  assert.equal(page.get("#moreMenu").hidden, false);
  const opener = page.get('#moreMenu [data-m="keys"]'); page.click(opener);
  const overlay = assertOverlay(page, "Keyboard shortcuts");
  assert.equal(page.get("#moreMenu").hidden, true);
  page.click(page.get(".ovl-card", overlay));
  assert.equal(page.document.querySelector("#ovl"), overlay);
  page.click(overlay);
  assert.equal(page.document.querySelector("#ovl"), null);
  // The menu closes before opening: restoring to More keeps the focus target visible.
  assert.ok(page.document.activeElement === opener || page.document.activeElement === page.get("#moreBtn"));
});

for (const source of ["Whole page button", "thumbnail"] as const) {
  test(`${source} opens the current whole page and Close restores focus`, () => {
    const page = practicePage(); page.reach(2);
    const opener = source === "thumbnail" ? page.get("#thumb") : page.get(".wholeBtn", page.line(2));
    page.click(opener);
    const overlay = assertOverlay(page, "Whole page");
    assert.ok(page.get(".ovl-b svg", overlay));
    assert.equal(page.get(".ovl-b", overlay).innerHTML, page.get(".page-art", page.line(2)).innerHTML);
    assert.notEqual(page.get(".ovl-b", overlay).innerHTML, page.get(".page-art", page.line(0)).innerHTML);
    assert.match(normalizedText(overlay), /Example page · line 14/);
    page.click(page.get(".ovl-x", overlay));
    assert.equal(page.document.querySelector("#ovl"), null);
    assert.equal(page.document.activeElement, opener);
  });
}

test("Overlays and editable or modified keys cannot answer, zoom or advance a line", () => {
  const page = practicePage(); page.start();
  const input = page.document.createElement("textarea"); page.document.body.append(input);
  for (const key of ["1", "2", "N", "I", "S", "Z", "Enter"]) {
    for (const modifier of ["ctrlKey", "metaKey", "altKey"]) page.key(key, page.document.body, { [modifier]: true });
    for (const tag of ["input", "textarea", "select"]) {
      const field = page.document.createElement(tag); page.document.body.append(field);
      page.key(key, field);
    }
  }
  page.key("?", page.get(".wholeBtn", page.line(0)));
  assertOverlay(page, "Keyboard shortcuts");
  for (const key of ["1", "2", "N", "I", "S", "Z", "Enter"]) page.key(key, page.document.activeElement);
  page.key("Escape", page.document.activeElement);
  assertLine(page, 0);
  assert.equal(page.get(".scan", page.line(0)).classList.contains("zoomed"), false);
  assert.equal(page.line(0).querySelectorAll(".chosen, .dim, .tx small").length, 0);
  assert.equal(page.get(".rb", page.line(0)).disabled, false);
});

for (const signedIn of [false, true]) test(`After line 3 the end screen appears with an empty thumbnail and no fourth line (${signedIn ? "signed in" : "signed out"})`, () => {
  const page = practicePage(signedIn); page.reach(2);
  page.choose(2, "skip"); assertAnswer(page, 2, "skip"); page.next(2);
  assert.equal(visible(page.get("#endScreen")), true);
  assert.match(normalizedText(page.get("#endScreen")), /That is all there is to it\./);
  if (signedIn) {
    assert.equal(normalizedText(page.get('#endScreen a[href="/review"]')), "Settle a real line");
    assert.doesNotMatch(normalizedText(page.get("#endScreen")), /Sign in/);
    assert.equal(page.get("#endScreen").querySelector('a[href="/sign-in?next=/review"]'), null);
  } else {
    assert.match(normalizedText(page.get("#endScreen")), /Sign in with your email to make it count\./);
    assert.equal(normalizedText(page.get('#endScreen a[href="/sign-in?next=/review"]')), "Sign in");
  }
  for (let i = 0; i < 3; i++) assert.equal(visible(page.line(i)), false);
  assert.equal(visible(page.get("#rulesScreen")), false);
  assert.equal(page.get("#tbar").hidden, true);
  assert.equal(page.get("#thumb").innerHTML, "");
  for (const key of ["1", "2", "N", "I", "S", "Z", "Enter"]) page.key(key);
  assert.equal(visible(page.get("#endScreen")), true);
  assert.equal(page.get("#thumb").innerHTML, "");
});

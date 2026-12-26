import { afterEach, describe, expect, it, vi } from "vitest";
import { Hono } from "hono";
import { fooFighter } from "./desk-fixtures";
import * as settle from "../src/desk/settle";
import { app } from "../src/index";
import { eligiblePath, measurement } from "../src/tracking/consent";
import { countingDb, device, hidden, origin, pendingForm, redirect, sendLink, signedInPerson, testEnv } from "./helpers/sign-in";

function trackingEnv(ga4 = "G-TEST123", clarity = "clarity-test") {
  // The generated binding types make empty vars the literal "", so assign the test IDs.
  return Object.assign(testEnv(), { GA4_MEASUREMENT_ID: ga4, CLARITY_PROJECT_ID: clarity });
}

function lineName(line: string) {
  return line.slice(0, line.indexOf("="));
}

function attributes(line: string) {
  return line.split(";").slice(1).map(part => part.trim());
}

function expectChoice(lines: string[], name: string, value: "granted" | "denied") {
  const found = lines.filter(line => lineName(line) === name);
  expect(found, name).toHaveLength(1);
  const line = found[0];
  expect(line.split(";")[0].trim()).toBe(`${name}=${value}`);
  expect(line).toMatch(/(?:^|;\s*)Max-Age=15552000(?:\s*;|$)/i);
  expect(line).toMatch(/(?:^|;\s*)Secure(?:\s*;|$)/i);
  expect(line).toMatch(/(?:^|;\s*)SameSite=Lax(?:\s*;|$)/i);
  expect(line).toMatch(/(?:^|;\s*)Path=\/(?:\s*;|$)/i);
  expect(line).not.toMatch(/HttpOnly/i);
  expect(attributes(line).some(part => /^Domain=/i.test(part)), name).toBe(false);
}

function expectExpired(lines: string[], name: string) {
  const found = lines.filter(line => lineName(line) === name);
  expect(found, name).not.toHaveLength(0);
  for (const line of found) expect(line, line).toMatch(/(?:^|;\s*)Max-Age=0(?:\s*;|$)/i);
  return found;
}

// Recordings expiry is a host-only line plus a Domain line for this request's host.
function expectHostAndDomain(lines: string[], name: string) {
  const found = expectExpired(lines, name);
  const host = new URL(origin).host;
  expect(found.some(line => !attributes(line).some(part => /^Domain=/i.test(part))), name).toBe(true);
  expect(found.some(line => attributes(line).some(part => part.toLowerCase() === "domain=" + host)), name).toBe(true);
}

function postTerms(env: ReturnType<typeof trackingEnv>, pairs: [string, string][], cookie?: string, from = origin) {
  const headers = new Headers({ Origin: from, "Content-Type": "application/x-www-form-urlencoded" });
  if (cookie) headers.set("Cookie", cookie);
  return app.request(origin + "/terms", {
    method: "POST", headers, body: new URLSearchParams(pairs),
  }, env);
}

function attr(tag: string, name: string) {
  return tag.match(new RegExp(`(?:^|\\s)${name}="([^"]*)"`, "i"))?.[1];
}

async function pieces(html: string, selector: string) {
  const found: { attrs: Record<string, string> }[] = [];
  const parser = new HTMLRewriter().on(selector, { element(el) {
    const index = found.length;
    found.push({ attrs: Object.fromEntries(el.attributes) });
    el.before(`<!--m:${index}-->`, { html: true });
    el.after(`<!--/m:${index}-->`, { html: true });
  } });
  const marked = await parser.transform(new Response(html)).text();
  return found.map((el, index) => {
    const start = `<!--m:${index}-->`;
    const fragment = marked.slice(marked.indexOf(start) + start.length, marked.indexOf(`<!--/m:${index}-->`))
      .replace(/<!--\/?m:\d+-->/g, "");
    return { ...el, html: fragment };
  });
}

function pageText(html: string) {
  return html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<[^>]+>/g, " ").replace(/&#39;|&#x27;|&apos;/gi, "'").replace(/&amp;/g, "&")
    .replace(/\s+/g, " ").replace(/ ([.,;:!?])/g, "$1").trim();
}

const toolFields = {
  analytics: { id: "consent-analytics", label: "Count page views (Google Analytics)" },
  recordings: { id: "consent-recordings", label: "Record clicks and scrolls with all text hidden (Microsoft Clarity)" },
} as const;
type ToolName = keyof typeof toolFields;
const choiceStates = ["absent", "granted", "denied", "maybe"] as const;
type ChoiceState = (typeof choiceStates)[number];
const grantedBoth = "__Host-sa_analytics=granted; __Host-sa_recordings=granted";
const measureSrc = "/assets/tracking/v4/measure.js";
const regionParagraph = "In the European Union, Iceland, Liechtenstein, Norway, the United Kingdom and Switzerland, and wherever the site cannot tell your country, each tool listed below stays off until you allow it. Elsewhere each is on until you decline it here.";

// Review every GET or ALL registration, including repeated middleware.
// A fixed-path page that shows a secret or email address from a cookie or session (like /sign-in/confirm) has no : or *, so this check cannot see it; it must join eligiblePath's left-out paths.
const reviewedRoutes = [
  ["ALL /*", "X-Robots-Tag middleware."],
  ["ALL /*", "Measurement middleware."],
  ["ALL /*", "Session middleware."],
  ["ALL /agents/*", "Agents middleware; JSON or text only."],
  ["ALL /desk/*", "Desk middleware; JSON only."],
  ["ALL /desk/*", "Desk JSON not-found catch-all."],
  ["ALL /review/*", "Review optional-person middleware; signed-out pages serve public counts, made-up practice lines and published readings and scans, with no secret link, key or email. Paths are fixed and GA4 gets only the path. Science evidence needs an independent signed-in person and is excluded from measurement; no secret link or email is served."],
  ["GET /:handle{@[A-Za-z0-9_]+}", "Public profile; no secret link or email."],
  ["GET /:handle{@[A-Za-z0-9_]+}/card-square.svg", "Public profile card's old address; no secret link or email."],
  ["GET /:handle{@[A-Za-z0-9_]+}/card-tall.png", "Public profile card picture; no secret link or email."],
  ["GET /:handle{@[A-Za-z0-9_]+}/card-wide.svg", "Public profile card's old address; no secret link or email."],
  ["GET /:handle{@[A-Za-z0-9_]+}/card.png", "Public profile card picture; no secret link or email."],
  ["GET /:key{[0-9a-f]{32}\\.txt}", "IndexNow key file, public by the protocol; text only."],
  ["GET /:name{sitemap-(?:pages|documents-[1-9][0-9]*)\\.xml}", "Sitemap shard written by the nightly job; XML only, no secret link or email."],
  ["GET /archive/:project", "Public archive collection page; no secret link or email."],
  ["GET /archive/:project/:file", "Public archive file page; no secret link or email."],
  ["GET /archive/:project/:file/:document", "Public document metadata and published text only; no reading, reader or proof before publication and no secret link or email."],
  ["GET /archive/:project/:file/:page/:line", "Public archive line address; no secret link or email."],
  ["GET /archive/_scan", "Page and small display copies of scans the registry lets the site show; signed-in only on staging, with no secret link or email."],
  ["GET /archive/country/:country", "Public list of a country's catalogued collections from the committed catalogue; no secret link or email."],
  ["GET /disputes/:ref", "public dispute report: claim and decision, no secret link or email"],
  ["GET /review/disputes/:ref", "Review › Disputes report for a signed-in person; the reference is public, the card is data-private and GA4 gets only the path."],
  ["GET /benchmark/chart/:file", "An SVG or the HTML 404, which sends no path."],
  ["GET /cases/:slug", "Public case page of published documents; no secret link or email."],
  ["GET /data/:file{[a-z0-9-]+\\.csv}", "Collection CSV written by the nightly job from checked description fields; no secret link or email."],
  ["GET /join/:token", "Only sets the invite cookie and redirects to /join; it renders no page, so no measurement loader runs on it."],
  ["GET /sightings/conclusion/:conclusion", "Public browse page of published documents; no secret link or email."],
  ["GET /sightings/decade/:decade", "Public browse page of published documents; no secret link or email."],
  ["GET /sightings/place/:country", "Public browse page of published documents; no secret link or email."],
  ["GET /sightings/place/us/:state", "Public browse page of published documents; no secret link or email."],
  ["GET /sightings/year/:year", "Public browse page of published documents; no secret link or email."],
  ["GET /team/:id", "Public team page: team name, description, member handles and published points; no secret link, key or email."],
  ["GET /work/:id", "Public checking log; answers appear only after publication. Excluded from measurement by D-12."],
  ["GET /work/:id/frame", "Published permitted checking images, verified against stored SHA metadata. Excluded from measurement."],
  ["GET /review/science/:project/:item", "Stored checking evidence for an independent signed-in person, or a refusal or private receipt. No secret link or email; excluded from measurement."],
];

function routesForReview(routes: { method: string; path: string }[]): string[] {
  return routes.filter(route =>
    (route.method === "GET" || route.method === "ALL") && (/[:*]/.test(route.path) || route.path === "/archive/_scan")
    && eligiblePath(route.path),
  ).map(route => route.method + " " + route.path).sort();
}

// No country means no cf, which the consent rule treats as a consent region.
function requestFrom(path: string, country?: string, cookie?: string) {
  const headers = new Headers();
  if (cookie) headers.set("Cookie", cookie);
  const init = country === undefined ? { headers } : { headers, cf: { country } };
  return new Request(new URL(path, origin).href, init as RequestInit);
}

async function get(path: string, cookie?: string, vars: { ga4?: string; clarity?: string; country?: string } = {}) {
  const env = trackingEnv(vars.ga4 ?? "G-TEST123", vars.clarity ?? "clarity-test");
  return app.request(requestFrom(path, vars.country, cookie), undefined, env);
}

async function elements(html: string, selector: string) {
  const found: { tag: string; attrs: Record<string, string> }[] = [];
  await new HTMLRewriter().on(selector, { element(el) {
    found.push({ tag: el.tagName, attrs: Object.fromEntries(el.attributes) });
  } }).transform(new Response(html)).text();
  return found;
}

function namesOtherOrigin(value: string | undefined) {
  if (value === undefined) return false;
  const url = value.toLowerCase();
  return url.startsWith("http:") || url.startsWith("https:") || url.startsWith("//");
}

async function expectLocalAssets(html: string) {
  const imported = new Set(["stylesheet", "preload", "preconnect", "dns-prefetch"]);
  for (const el of await elements(html, "*")) {
    expect(namesOtherOrigin(el.attrs.src), el.tag + " src").toBe(false);
    if (el.tag !== "link") continue;
    const rels = (el.attrs.rel ?? "").toLowerCase().split(/\s+/);
    if (rels.some(rel => imported.has(rel))) expect(namesOtherOrigin(el.attrs.href), el.attrs.href).toBe(false);
  }
}

function consentNotices(html: string) {
  return pieces(html, "aside.consent");
}

async function consentFollowsMain(html: string) {
  let mainEnded = false;
  let follows = false;
  await new HTMLRewriter()
    .on("main", { element(el) { el.onEndTag(() => { mainEnded = true; }); } })
    .on("aside.consent", { element() { follows = mainEnded; } })
    .transform(new Response(html)).text();
  return follows;
}

async function inputsOf(html: string) {
  const found: { attrs: Record<string, string>; checked: boolean }[] = [];
  await new HTMLRewriter().on("input", { element(el) {
    found.push({ attrs: Object.fromEntries(el.attributes), checked: el.hasAttribute("checked") });
  } }).transform(new Response(html)).text();
  return found;
}

async function measureScripts(html: string) {
  const found: { attrs: Record<string, string>; defer: boolean }[] = [];
  await new HTMLRewriter().on("script", { element(el) {
    if (el.getAttribute("src") !== measureSrc) return;
    found.push({ attrs: Object.fromEntries(el.attributes), defer: el.hasAttribute("defer") });
  } }).transform(new Response(html)).text();
  return found;
}

function labelTags(html: string) {
  return [...html.matchAll(/<label\b([^>]*)>([\s\S]*?)<\/label>/gi)].map(([, attrs, text]) => ({
    forId: attr(attrs, "for"),
    text: text.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim(),
  }));
}

function buttonTags(html: string) {
  return [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/gi)].map(([, attrs, text]) => ({
    attrs,
    text: text.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim(),
  }));
}

async function expectNotice(html: string, offers: readonly ToolName[], back: string) {
  const label = offers.join("+") || "none";
  const found = await consentNotices(html);
  expect(found, label).toHaveLength(1);
  // Home is the placeholder with no main until row 23.
  if (new URL(back, origin).pathname !== "/") expect(await consentFollowsMain(html), label).toBe(true);
  const block = found[0];
  expect(block.attrs.class, label).toBe("consent");
  expect(block.attrs["aria-label"], label).toBe("Visit measurement");
  const noticeText = pageText(block.html);
  expect(noticeText, label).toContain("May this site measure your visit? Tick a box and save to allow that use.");
  expect(noticeText, label).not.toContain("Nothing is sent");
  const details = [...block.html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)].some(([, attrs, text]) =>
    attr(attrs, "href") === "/terms#cookie-choices" && text.replace(/<[^>]+>/g, "").trim() === "Details");
  expect(details, label).toBe(true);
  const forms = await pieces(block.html, "form");
  expect(forms, label).toHaveLength(1);
  expect(forms[0].attrs.method?.toLowerCase(), label).toBe("post");
  expect(forms[0].attrs.action, label).toBe("/terms");
  const inputs = await inputsOf(forms[0].html);
  const hiddenOffers = inputs.filter(input => input.attrs.type === "hidden" && input.attrs.name === "offer");
  expect(hiddenOffers.map(input => input.attrs.value), label).toEqual([...offers]);
  const boxes = inputs.filter(input => input.attrs.type === "checkbox");
  expect(boxes.map(input => input.attrs.name), label).toEqual([...offers]);
  for (const box of boxes) {
    const name = box.attrs.name as ToolName;
    expect(box.checked, name).toBe(false);
    expect(box.attrs.value, name).toBe("granted");
    expect(box.attrs.id, name).toBe(toolFields[name].id);
  }
  const backs = inputs.filter(input => input.attrs.name === "back");
  expect(backs, label).toHaveLength(1);
  expect(backs[0].attrs.type, label).toBe("hidden");
  expect(backs[0].attrs.value, label).toBe(back);
  expect(inputs, label).toHaveLength(offers.length * 2 + 1);
  const labels = labelTags(forms[0].html);
  expect(labels.map(item => item.forId), label).toEqual(offers.map(name => toolFields[name].id));
  for (const name of offers) expect(labels.find(item => item.forId === toolFields[name].id)?.text, name).toBe(toolFields[name].label);
  const buttons = buttonTags(forms[0].html);
  expect(buttons, label).toHaveLength(2);
  expect(buttons.filter(button => button.text === "Save choices"), label).toHaveLength(1);
  const decline = buttons.filter(button => button.text === "Decline");
  expect(decline, label).toHaveLength(1);
  expect(attr(decline[0].attrs, "name"), label).toBe("decline");
  expect(attr(decline[0].attrs, "value"), label).toBe("all");
  for (const button of buttons) {
    expect((attr(button.attrs, "class") ?? "").split(/\s+/), button.text).toEqual(expect.arrayContaining(["btn", "btn-outline", "btn-sm"]));
  }
  expect(await elements(block.html, "style"), label).toHaveLength(1);
}

async function expectLoader(html: string, route: string, ga?: string, clarity?: string, defaultOn = false) {
  const scripts = await measureScripts(html);
  expect(scripts, route).toHaveLength(1);
  expect(html.split('src="' + measureSrc + '"').length - 1, route).toBe(1);
  const [script] = scripts;
  expect(script.defer, route).toBe(true);
  expect(script.attrs.src, route).toBe(measureSrc);
  expect(script.attrs["data-route"], route).toBe(route);
  expect(script.attrs).not.toHaveProperty("data-label");
  expect(script.attrs["data-ga"], route).toBe(ga);
  expect(script.attrs["data-clarity"], route).toBe(clarity);
  expect(script.attrs["data-default"], route).toBe(defaultOn ? "on" : undefined);
  // Home is the placeholder with no main until row 23.
  if (route !== "/") {
    expect(html.lastIndexOf("</main>"), route).toBeGreaterThan(-1);
    expect(html.indexOf('src="' + measureSrc + '"'), route).toBeGreaterThan(html.lastIndexOf("</main>"));
  }
}

async function expectLabelLoader(html: string, label: string, ga: string, defaultOn = false) {
  const scripts = await measureScripts(html);
  expect(scripts, label).toHaveLength(1);
  expect(html.split('src="' + measureSrc + '"').length - 1, label).toBe(1);
  const [script] = scripts;
  expect(script.defer, label).toBe(true);
  expect(script.attrs.src, label).toBe(measureSrc);
  expect(script.attrs["data-label"], label).toBe(label);
  expect(script.attrs["data-ga"], label).toBe(ga);
  expect(script.attrs["data-default"], label).toBe(defaultOn ? "on" : undefined);
  expect(script.attrs).not.toHaveProperty("data-route");
  expect(script.attrs).not.toHaveProperty("data-clarity");
}

function choiceCookie(analytics: ChoiceState, recordings: ChoiceState) {
  const parts = [
    analytics === "absent" ? "" : "__Host-sa_analytics=" + analytics,
    recordings === "absent" ? "" : "__Host-sa_recordings=" + recordings,
  ].filter(part => part !== "");
  return parts.length ? parts.join("; ") : undefined;
}

const stated = [
  ["absent", "absent", "both", "no", "no", "no"],
  ["absent", "granted", "analytics", "yes", "no", "yes"],
  ["absent", "denied", "analytics", "no", "no", "no"],
  ["granted", "absent", "recordings", "yes", "yes", "no"],
  ["granted", "granted", "no notice", "yes", "yes", "yes"],
  ["granted", "denied", "no notice", "yes", "yes", "no"],
  ["denied", "absent", "recordings", "no", "no", "no"],
  ["denied", "granted", "no notice", "yes", "no", "yes"],
  ["denied", "denied", "no notice", "no", "no", "no"],
] as const satisfies readonly (readonly [ChoiceState, ChoiceState, "both" | ToolName | "no notice", "yes" | "no", "yes" | "no", "yes" | "no"])[];

function offersFromLabel(label: (typeof stated)[number][2]): ToolName[] {
  if (label === "both") return ["analytics", "recordings"];
  if (label === "no notice") return [];
  return [label];
}

function wantFromRow(row: (typeof stated)[number]) {
  return { offers: offersFromLabel(row[2]), loader: row[3] === "yes", ga: row[4] === "yes", clarity: row[5] === "yes" };
}

const loadMeasure = import.meta.glob("../public/assets/tracking/v4/measure.js")["../public/assets/tracking/v4/measure.js"];

function fakePage(input: {
  url: string;
  route?: string;
  label?: string;
  ga?: string;
  clarity?: string;
  cookie: string;
  ids?: readonly string[];
  referrer?: string;
  defaultOn?: boolean;
}) {
  const parsed = new URL(input.url);
  const log: string[] = [];
  const writes: string[] = [];
  const appended: any[] = [];
  const frames: Array<(time: number) => void> = [];
  const onWindow: Record<string, Array<(event?: unknown) => void>> = {};
  const onDocument: Record<string, Array<(event?: unknown) => void>> = {};
  let jar = input.cookie;
  const dataset: Record<string, string> = {};
  if (input.route !== undefined) dataset.route = input.route;
  if (input.label !== undefined) dataset.label = input.label;
  if (input.ga !== undefined) dataset.ga = input.ga;
  if (input.clarity !== undefined) dataset.clarity = input.clarity;
  if (input.defaultOn) dataset.default = "on";
  const attrs: Record<string, string> = {};
  let dataLayer: any;
  let clarity: any;
  const location = {
    href: input.url,
    origin: parsed.origin,
    pathname: parsed.pathname,
    search: parsed.search,
    hash: parsed.hash,
    hostname: parsed.hostname,
    reload: vi.fn(),
  };
  const window: any = {
    location,
    history: { state: null, replaceState(_state: unknown, _title: string, url: string) { log.push("replace:" + url); } },
    get self() { return window; },
    addEventListener(type: string, fn: (event?: unknown) => void) { (onWindow[type] ??= []).push(fn); },
    requestAnimationFrame(fn: (time: number) => void) {
      frames.push(fn);
      return frames.length;
    },
  };
  window.top = window;
  Object.defineProperty(window, "dataLayer", {
    configurable: true,
    enumerable: true,
    get() { return dataLayer; },
    set(value: any) {
      if (value && typeof value.push === "function") {
        const push = value.push.bind(value);
        value.push = (...items: any[]) => {
          log.push("push");
          return push(...items);
        };
      }
      dataLayer = value;
    },
  });
  Object.defineProperty(window, "clarity", {
    configurable: true,
    enumerable: true,
    get() { return clarity; },
    set(value: any) {
      if (typeof value === "function" && !value.q) {
        let queued: any;
        Object.defineProperty(value, "q", {
          configurable: true,
          enumerable: true,
          get() { return queued; },
          set(next: any) {
            if (next && typeof next.push === "function") {
              const push = next.push.bind(next);
              next.push = (...items: any[]) => {
                log.push("consent");
                return push(...items);
              };
            }
            queued = next;
          },
        });
      }
      clarity = value;
    },
  });
  const document: any = {
    currentScript: { dataset },
    readyState: "loading",
    prerendering: false,
    visibilityState: "visible",
    referrer: input.referrer ?? "",
    documentElement: {
      setAttribute(name: string, value: string) {
        attrs[name] = value;
        if (name === "data-clarity-mask") log.push("mask");
      },
      getAttribute(name: string) { return name in attrs ? attrs[name] : null; },
    },
    head: {
      appendChild(el: any) {
        appended.push(el);
        log.push("append:" + el.src);
        return el;
      },
    },
    getElementById(id: string) { return (input.ids ?? []).includes(id) ? { id } : null; },
    createElement() { return {}; },
    addEventListener(type: string, fn: (event?: unknown) => void) { (onDocument[type] ??= []).push(fn); },
  };
  Object.defineProperty(document, "cookie", {
    configurable: true,
    get() { return jar; },
    // The script's assignments are recorded. They do not change the jar the test sets.
    set(value: string) { writes.push(String(value)); },
  });
  return {
    window,
    document,
    log,
    writes,
    appended,
    get jar() { return jar; },
    set jar(value: string) { jar = value; },
    fire(type: string, event?: unknown) {
      for (const fn of (onWindow[type] ?? []).slice()) fn(event);
      for (const fn of (onDocument[type] ?? []).slice()) fn(event);
    },
    frame() {
      for (const fn of frames.splice(0)) fn(0);
    },
  };
}

async function runMeasure(page: ReturnType<typeof fakePage>) {
  (globalThis as any).window = page.window;
  (globalThis as any).document = page.document;
  expect(loadMeasure, "../public/assets/tracking/v4/measure.js does not exist").toBeTypeOf("function");
  vi.resetModules();
  await loadMeasure();
}

async function start(page: ReturnType<typeof fakePage>) {
  await runMeasure(page);
  page.fire("load");
  page.frame();
  page.frame();
  return page;
}

function layerRows(dataLayer: any): unknown[][] {
  return Array.from(dataLayer ?? [], (entry: any) => Array.from(entry));
}

function expectGa(page: ReturnType<typeof fakePage>) {
  const entries = layerRows(page.window.dataLayer);
  expect(entries).toEqual([
    ["js", expect.any(Date)],
    ["config", "G-TEST123", {
      page_location: "https://example.test/benchmark",
      page_title: "/benchmark",
      page_referrer: "",
      cookie_domain: "none",
      cookie_expires: 15552000,
      allow_google_signals: true,
      allow_ad_personalization_signals: false,
    }],
  ]);
  const text = JSON.stringify(entries, (_key, value) => value instanceof Date ? null : value);
  for (const needle of ["secret", "model=x", "#top"]) expect(text, needle).not.toContain(needle);
  expect(page.appended).toHaveLength(1);
  const script = page.appended[0];
  expect(String(script.src).startsWith("https://www.googletagmanager.com/gtag/js?id=")).toBe(true);
  expect(script.src).toBe("https://www.googletagmanager.com/gtag/js?id=G-TEST123");
  expect(script.async).toBe(true);
  const pushes = page.log.flatMap((item, index) => item === "push" ? [index] : []);
  const appendAt = page.log.findIndex(item => item.startsWith("append:"));
  expect(appendAt).toBeGreaterThan(pushes[entries.findIndex(entry => entry[0] === "config")]);
}

function expectClarity(page: ReturnType<typeof fakePage>) {
  expect(page.document.documentElement.getAttribute("data-clarity-mask")).toBe("true");
  const queued = (page.window.clarity?.q ?? []).map((entry: any) => Array.from(entry));
  expect(queued).toEqual([["consentv2", { ad_Storage: "denied", analytics_Storage: "granted" }]]);
  expect(page.appended).toHaveLength(1);
  expect(page.appended[0].src).toBe("https://www.clarity.ms/tag/clarity-test");
  expect(String(page.appended[0].src).startsWith("https://www.clarity.ms/tag/")).toBe(true);
  expect(page.appended[0].async).toBe(true);
  const appendAt = page.log.indexOf("append:" + page.appended[0].src);
  const maskAt = page.log.indexOf("mask");
  const consentAt = page.log.indexOf("consent");
  expect(maskAt).toBeGreaterThanOrEqual(0);
  expect(consentAt).toBeGreaterThan(maskAt);
  expect(appendAt).toBeGreaterThan(consentAt);
}

function expectNoClarity(page: ReturnType<typeof fakePage>, label: string) {
  expect(page.appended, label).toHaveLength(0);
  expect(page.document.documentElement.getAttribute("data-clarity-mask"), label).toBeNull();
}

function expectCleared(writes: string[]) {
  const want = ["_clck", "_clsk"].flatMap(name => [
    `${name}=; Max-Age=0; Path=/`,
    `${name}=; Max-Age=0; Path=/; Domain=example.test`,
  ]);
  expect(writes.slice().sort()).toEqual(want.slice().sort());
}

describe("row 33: tracking and consent", () => {
  it("Allowing one tool and returning", async () => {
    const env = trackingEnv();
    const counted = countingDb(env.DB);
    const stored = { ...env, DB: counted.db };
    const response = await postTerms(stored, [
      ["offer", "analytics"], ["offer", "recordings"], ["recordings", "granted"], ["back", "/benchmark?model=x"],
    ]);
    expect(response.status).toBe(303);
    expect(response.headers.get("Location")).toBe("/benchmark?model=x");
    const lines = response.headers.getSetCookie();
    expectChoice(lines, "__Host-sa_recordings", "granted");
    expectChoice(lines, "__Host-sa_analytics", "denied");
    expect(counted.count()).toBe(0);
  });

  it("A tool that was not offered keeps its choice", async () => {
    const env = trackingEnv();
    const response = await postTerms(env, [
      ["offer", "analytics"], ["analytics", "granted"],
    ], "__Host-sa_recordings=granted");
    const lines = response.headers.getSetCookie();
    expectChoice(lines, "__Host-sa_analytics", "granted");
    expect(lines.some(line => lineName(line) === "__Host-sa_recordings")).toBe(false);
  });

  it("Declining clears only the tools' own cookies", async () => {
    const env = trackingEnv("");
    const response = await postTerms(env, [
      ["offer", "analytics"], ["offer", "recordings"], ["analytics", "granted"], ["decline", "all"], ["back", "//other.example/x"],
    ], "_ga=GA1.1.1; _ga_ABC123=GS1.1; _clck=x; _clsk=y; _gat_other=1");
    expect(response.status).toBe(303);
    expect(response.headers.get("Location")).toBe("/terms#cookie-choices");
    const lines = response.headers.getSetCookie();
    expectChoice(lines, "__Host-sa_analytics", "denied");
    expectChoice(lines, "__Host-sa_recordings", "denied");
    const ga = expectExpired(lines, "_ga");
    const gaClient = expectExpired(lines, "_ga_ABC123");
    for (const line of [...ga, ...gaClient]) {
      expect(attributes(line).some(part => /^Domain=/i.test(part)), line).toBe(false);
    }
    expectHostAndDomain(lines, "_clck");
    expectHostAndDomain(lines, "_clsk");
    expect(lines.some(line => lineName(line) === "_gat_other")).toBe(false);

    const noBack = await postTerms(env, [["offer", "recordings"], ["decline", "all"]]);
    expect(noBack.status).toBe(303);
    expect(noBack.headers.get("Location")).toBe("/terms#cookie-choices");
  });

  it("An invalid analytics cookie name does not prevent a decline", async () => {
    const response = await postTerms(trackingEnv(), [
      ["offer", "analytics"], ["offer", "recordings"], ["decline", "all"],
    ], "_ga=GA1.1.1; _ga_a:b=x");
    expect(response.status).toBe(303);
    const lines = response.headers.getSetCookie();
    expectChoice(lines, "__Host-sa_analytics", "denied");
    expectChoice(lines, "__Host-sa_recordings", "denied");
    expectExpired(lines, "_ga");
  });

  it.each([
    { tool: "analytics", names: ["__Host-sa_analytics", "_ga", "_ga_ABC123"] },
    { tool: "recordings", names: ["__Host-sa_recordings", "_clck", "_clsk"] },
  ])("Declining $tool alone clears only its cookies", async ({ tool, names }) => {
    const response = await postTerms(trackingEnv(), [["offer", tool]], "_ga=GA1.1.1; _ga_ABC123=GS1.1; _clck=x; _clsk=y");
    expect(response.status).toBe(303);
    expect(new Set(response.headers.getSetCookie().map(lineName))).toEqual(new Set(names));
  });

  it("A cross-site post or a malformed form changes nothing", async () => {
    const env = trackingEnv();
    const samples: { label: string; from: string; pairs: [string, string][]; status: number }[] = [
      { label: "cross-site", from: "https://evil.test", pairs: [["offer", "analytics"], ["analytics", "granted"]], status: 403 },
      { label: "unknown offer", from: origin, pairs: [["offer", "ads"]], status: 400 },
      { label: "bad value", from: origin, pairs: [["offer", "analytics"], ["analytics", "yes"]], status: 400 },
      { label: "no offer", from: origin, pairs: [["analytics", "granted"]], status: 400 },
    ];
    for (const sample of samples) {
      const response = await postTerms(env, sample.pairs, undefined, sample.from);
      expect(response.status, sample.label).toBe(sample.status);
      expect(response.headers.getSetCookie(), sample.label).toEqual([]);
    }
    const malformed = await app.request(origin + "/terms", {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "multipart/form-data; boundary=x" },
      body: "not multipart",
    }, env);
    expect(malformed.status).toBe(400);
    expect(malformed.headers.getSetCookie()).toEqual([]);
  });

  it("The privacy page shows each saved choice", async () => {
    const env = trackingEnv();
    async function termsPage(cookie: string) {
      const response = await app.request(origin + "/terms", { headers: { Cookie: cookie } }, env);
      expect(response.status).toBe(200);
      expect(response.headers.get("Referrer-Policy")).not.toBe("no-referrer");
      return response.text();
    }
    const declined = await termsPage("__Host-sa_analytics=denied");
    const allowed = await termsPage("__Host-sa_analytics=granted; __Host-sa_recordings=granted");
    expect(pageText(declined)).toContain("Counting page views: declined.");
    expect(pageText(declined)).toContain("Recording visits: you have not chosen.");
    expect(pageText(allowed)).toContain("Counting page views: allowed.");
    expect(pageText(allowed)).toContain("Recording visits: allowed.");
    for (const html of [declined, allowed]) {
      expect(html).toContain('id="cookie-choices"');
      for (const needle of ["__Host-sa_analytics", "__Host-sa_recordings", "_ga", "_clck", "YouTube"]) {
        expect(html).toContain(needle);
      }
      expect(pageText(html)).toContain("The page an emailed sign-in link opens, agent pairing and the desk send nothing to either tool.");
      expect(pageText(html)).toContain("On an error page Google receives “/404” or “/500” as the address, never the address you typed, and nothing is recorded.");
      expect(pageText(html)).not.toContain("this page and error pages send nothing");
      expect(pageText(html)).toContain(regionParagraph);
      for (const sentence of [
        "Set by Google Analytics, only while page counting is on:",
        "Set by Microsoft Clarity, only while recordings are on:",
        "While page counting is on, this site counts page views with Google Analytics 4 (Google).",
        "While recordings are on, Microsoft Clarity records how the page is laid out and where you click, move and scroll.",
      ]) expect(pageText(html)).toContain(sentence);
      expect(pageText(html)).not.toMatch(/if you allow (page counting|recordings)/i);
      const forms = await pieces(html, 'section#privacy form[method="post"][action="/terms"]');
      expect(forms).toHaveLength(2);
      const offers = forms.map(form => {
        const hiddenOffers = [...form.html.matchAll(/<input\b[^>]*>/gi)].map(match => match[0])
          .filter(tag => attr(tag, "type") === "hidden" && attr(tag, "name") === "offer");
        expect(hiddenOffers).toHaveLength(1);
        const offer = attr(hiddenOffers[0], "value");
        const buttons = [...form.html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/gi)];
        expect(buttons.some(([, attrs, text]) => attr(attrs, "name") === offer && attr(attrs, "value") === "granted"
          && text.replace(/<[^>]+>/g, "").trim() === "Allow")).toBe(true);
        expect(buttons.some(([, attrs, text]) => attr(attrs, "name") === "decline" && attr(attrs, "value") === "all"
          && text.replace(/<[^>]+>/g, "").trim() === "Decline")).toBe(true);
        const service = offer === "analytics" ? "counting page views" : "recording visits";
        expect(buttons.map(([, attrs]) => attr(attrs, "aria-label"))).toEqual(["Allow " + service, "Decline " + service]);
        return offer;
      });
      expect(offers.slice().sort()).toEqual(["analytics", "recordings"]);
    }
    expect(declined).not.toContain("measure.js");
    await expectLoader(allowed, "/terms", "G-TEST123", "clarity-test");
    expect(await consentNotices(allowed)).toHaveLength(0);
  });

  it("Pages a person browses carry measurement", async () => {
    const env = trackingEnv();
    const pending = device(env);
    await pendingForm(env, pending, "pending@example.org");
    const { cookie: session } = await signedInPerson(env);
    const requests: { path: string; cookie?: string }[] = [
      ...["/", "/roadmap", "/docs", "/about", "/terms", "/status", "/benchmark", "/progress", "/take-part",
        "/sign-in", "/dashboard", "/agent-setup"].map(path => ({ path })),
      { path: "/sign-up", cookie: pending.cookie("__Host-sa_signup") },
      { path: "/sign-out-everywhere", cookie: session },
    ];
    for (const choice of [grantedBoth, undefined]) {
      for (const { path, cookie } of requests) {
        const cookies = [cookie, choice].filter(Boolean).join("; ");
        const response = await app.request(origin + path, { headers: cookies ? { Cookie: cookies } : {} }, env);
        expect(response.status, path).toBe(200);
        expect(response.headers.get("Referrer-Policy"), path).not.toBe("no-referrer");
        const html = await response.text();
        if (choice) {
          await expectLoader(html, path, "G-TEST123", "clarity-test");
          expect(await consentNotices(html), path).toHaveLength(0);
        } else {
          expect(html, path).not.toContain("measure.js");
          if (path === "/terms") expect(await consentNotices(html), path).toHaveLength(0);
          else await expectNotice(html, ["analytics", "recordings"], path);
        }
      }
    }
    const path = "/sign-in?next=%2Fpair%2Fapprove";
    const response = await get(path);
    expect(response.status).toBe(200);
    expect(response.headers.get("Referrer-Policy")).not.toBe("no-referrer");
    await expectNotice(await response.text(), ["analytics", "recordings"], path);
  });

  // mutation: remove /contests from eligiblePath's named exclusions.
  it("Secret-link pages contests and things that are not pages get nothing", async () => {
    const paths = [
      "/l/abc", "/%6C/abc", "/l/", "/pair?t=abc", "/pair/approve", "/pair/approve?link=expired", "/pair/approved?agent=a", "/pair/state?agent=a", "/agents/me", "/desk/scan",
      "/benchmark/chart/pairs.svg", "/health", "/agents.txt", "/agents-cutting.txt", "/auth/github/callback",
      "/contests", "/contests/radio-fixture?author=80001&page=2", "/contests/radio-fixture/chart/round-001.svg",
    ];
    async function expectNothing(response: Response, label: string) {
      const body = await response.text();
      for (const mark of ["measure.js", 'class="consent"', "G-TEST123", "clarity-test"]) {
        expect(body, label).not.toContain(mark);
      }
      expect(await consentNotices(body), label).toHaveLength(0);
    }
    for (const cookie of [grantedBoth, undefined]) {
      const env = trackingEnv();
      for (const path of paths) await expectNothing(await get(path, cookie), path);
      if (!cookie) {
        for (const path of paths) await expectNothing(await get(path, undefined, { country: "BR" }), path + " BR");
        const { cookie: session } = await signedInPerson(env);
        const account = await app.request(requestFrom("/account", "BR", session), undefined, env);
        expect(account.status).toBe(200);
        await expectNothing(account, "/account BR");
      }

      const browser = device(env);
      if (cookie) {
        // Let this device keep both choices alongside its sign-in link cookie.
        expect((await browser.post("/terms", { offer: "analytics", analytics: "granted" })).status).toBe(303);
        expect((await browser.post("/terms", { offer: "recordings", recordings: "granted" })).status).toBe(303);
      }
      expect((await sendLink(browser, cookie ? "link-granted@example.org" : "link-unset@example.org")).status).toBe(200);
      const confirm = redirect(await browser.get(env.EMAIL.lastLink()), "/sign-in/confirm");
      const response = await browser.get(confirm);
      expect(response.status).toBe(200);
      expect(response.headers.get("Content-Type")).toMatch(/^text\/html\b/i);
      await expectNothing(response, "/sign-in/confirm");
      if (!cookie) {
        const fromBrazil = await app.request(requestFrom(confirm, "BR", browser.cookie("__Host-sa_link")), undefined, env);
        expect(fromBrazil.status).toBe(200);
        await expectNothing(fromBrazil, "/sign-in/confirm BR");
      }

      const pairing = await app.request(origin + "/agents/pair", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "desk", family: "other", model: "reader", effort: "medium", tool: "local" }),
      }, env);
      expect(pairing.status).toBe(201);
      const { link } = await pairing.json<{ link: string }>();
      const pairingBrowser = device(env);
      if (cookie) {
        expect((await pairingBrowser.post("/terms", { offer: "analytics", analytics: "granted" })).status).toBe(303);
        expect((await pairingBrowser.post("/terms", { offer: "recordings", recordings: "granted" })).status).toBe(303);
      }
      const opened = await pairingBrowser.get(link);
      expect(opened.status).toBe(303);
      redirect(opened, "/pair/approve");
      expect(pairingBrowser.cookie("__Host-sa_pair")).toMatch(/^__Host-sa_pair=.+/);
      const approval = await pairingBrowser.get("/%70air/approve");
      expect(approval.status).toBe(200);
      expect(approval.headers.get("Content-Type")).toMatch(/^text\/html\b/i);
      await expectNothing(approval, "/%70air/approve");

      for (const path of ["/sign-in", "/sign-up", "/agent-setup"]) {
        const headers = new Headers({ Origin: origin, "Content-Type": "application/x-www-form-urlencoded" });
        if (cookie) headers.set("Cookie", cookie);
        const posted = await app.request(origin + path, {
          method: "POST", headers, body: new URLSearchParams({ email: "x@example.org" }),
        }, env);
        if (path === "/agent-setup") {
          expect(posted.status).toBe(200);
          expect(posted.headers.get("Content-Type")).toMatch(/^text\/html\b/i);
        }
        await expectNothing(posted, "POST " + path);
        if (!cookie) {
          const fromBrazil = await app.request(new Request(origin + path, {
            method: "POST", headers, body: new URLSearchParams({ email: "x@example.org" }), cf: { country: "BR" },
          } as RequestInit), undefined, env);
          await expectNothing(fromBrazil, "POST " + path + " BR");
        }
      }
    }
  });

  it("Error pages are counted under a fixed label, without the path or a notice", async () => {
    const env = trackingEnv();
    const fail = () => { throw new Error("database down"); };
    const broken = { ...env, DB: { prepare: fail, batch: fail, exec: fail } as unknown as D1Database };
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      for (const cookie of [grantedBoth, "__Host-sa_analytics=granted", "__Host-sa_analytics=granted; __Host-sa_recordings=denied", "__Host-sa_recordings=granted", undefined]) {
        for (const { path, status } of [
          { path: "/no-such-page/zq7mail@example.org?t=zq7token", status: 404 },
          { path: "/status?x=zq7mail", status: 500 },
        ]) {
          const cookies = [status === 500 ? "__Host-sa_session=abc" : undefined, cookie].filter(Boolean).join("; ");
          const response = await app.request(origin + path, {
            headers: cookies ? { Cookie: cookies } : {},
          }, status === 500 ? broken : env);
          expect(response.status, path).toBe(status);
          expect(response.headers.get("Referrer-Policy"), path).toBe("no-referrer");
          expect(response.headers.get("Cache-Control"), path).toBe("private, no-store");
          const body = await response.text();
          if (cookie?.includes("__Host-sa_analytics=granted")) await expectLabelLoader(body, "/" + status, "G-TEST123");
          else expect(body, path).not.toContain("measure.js");
          expect(body, path).not.toContain('class="consent"');
          expect(await consentNotices(body), path).toHaveLength(0);
          for (const needle of ["no-such-page", "zq7mail", "zq7token"]) expect(body, path).not.toContain(needle);
        }
      }
    } finally {
      error.mockRestore();
    }
  });

  it("A page that sends no-referrer never gets the notice", async () => {
    const app = new Hono<any>();
    app.use("*", measurement);
    const pages = [
      ["/about", "no-referrer"],
      ["/docs", "strict-origin, NO-REFERRER"],
      ["/roadmap", "no-referrer-when-downgrade"],
    ];
    for (const [path, policy] of pages) {
      app.get(path, c => {
        c.header("Referrer-Policy", policy);
        return c.html("<!DOCTYPE html><html><body><main><p>x</p></main></body></html>");
      });
    }
    const env = trackingEnv();
    for (const cookie of [undefined, grantedBoth]) {
      for (const [path, policy] of pages) {
        const response = await app.request(origin + path, { headers: cookie ? { Cookie: cookie } : {} }, env);
        expect(response.status, path).toBe(200);
        expect(response.headers.get("Referrer-Policy"), path).toBe(policy);
        const html = await response.text();
        if (!cookie && policy === "no-referrer-when-downgrade") await expectNotice(html, ["analytics", "recordings"], path);
        else expect(await consentNotices(html), path).toHaveLength(0);
        if (cookie) await expectLoader(html, path, "G-TEST123", "clarity-test");
        else expect(html, path).not.toContain("measure.js");
      }
    }
  });

  it("Signed-in pages are eligible and private", async () => {
    const env = trackingEnv();
    const { cookie } = await signedInPerson(env);
    for (const path of ["/dashboard", "/agent-setup", "/roadmap"]) {
      const response = await app.request(origin + path, {
        headers: { Cookie: cookie + "; " + grantedBoth },
      }, env);
      expect(response.status, path).toBe(200);
      const html = await response.text();
      expect(html.split('<script defer src="' + measureSrc + '"').length - 1, path).toBe(1);
      await expectLoader(html, path, "G-TEST123", "clarity-test");
      expect(response.headers.get("Cache-Control"), path).toContain("private, no-store");
    }
  });

  it("Personal figures are masked from recordings", async ({ onTestFinished }) => {
    const env = trackingEnv();
    const { person, cookie } = await signedInPerson(env, { handle: "masked_one" });
    await fooFighter("masked-agent", person);
    const lines = vi.spyOn(settle, "personLines").mockResolvedValue({ own: 2, by: { a: 87 } });
    onTestFinished(() => { lines.mockRestore(); });
    await env.DB.batch([
      env.DB.prepare("INSERT INTO events (at, kind, action, idem_key, person) VALUES (unixepoch(), 'work', 'reading', 'masked', ?)").bind(person),
      env.DB.prepare(`INSERT INTO ledger (event, source, person, work, collection, unit, points, month, at, status)
        SELECT id, id, person, 'reading', 'archive', 'page', 48210, strftime('%Y-%m','now'), unixepoch(), 'counted'
        FROM events WHERE idem_key = 'masked'`),
    ]);
    for (const path of ["/take-part", "/roadmap", "/progress", "/dashboard"]) {
      const html = await (await app.request(origin + path, { headers: { Cookie: cookie + "; " + grantedBoth } }, env)).text();
      await expectLoader(html, path, "G-TEST123", "clarity-test");
      const marked: string[] = [];
      await new HTMLRewriter().on("header .for-you, header details.me, header .me-id, header .me-line, main .status.mono", { element(el) {
        marked.push(el.getAttribute("class") + ":" + el.hasAttribute("data-private"));
      } }).transform(new Response(html)).text();
      const common = ["me:true", "me-id:true", "me-line:true"];
      expect(marked, path).toEqual(path === "/take-part" ? ["for-you:true", ...common, "status mono:true"] : common);
      expect(html).toContain("48,210");
      if (path === "/take-part") expect(html).toContain(">87</");
      const masked = await new HTMLRewriter().on("[data-private]", { element(el) { el.remove(); } })
        .transform(new Response(html)).text();
      const header = masked.match(/<header[\s\S]*?<\/header>/)?.[0];
      expect(header, path).toBeDefined();
      expect(header, path).not.toMatch(/masked_one|48,210|\b87\b| pts</);
      expect(masked, path).not.toContain('class="status mono"');
    }
  });

  it("Signed-out /agent-setup with test IDs is private and keeps no-store", async () => {
    const response = await get("/agent-setup");
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  });

  it("Pages without a cache header become private", async () => {
    const cookies = [undefined, "__Host-sa_analytics=denied; __Host-sa_recordings=denied"];
    for (const cookie of cookies) {
      const label = cookie ?? "no cookie";
      for (const path of ["/", "/benchmark", "/sign-in"]) {
        const response = await get(path, cookie);
        expect(response.status, path + " " + label).toBe(200);
        expect(response.headers.get("Cache-Control"), path + " " + label)
          .toBe(path === "/sign-in" ? "private, no-store" : "private, no-cache");
      }
    }
  });

  it("No IDs, no measurement", async () => {
    for (const cookie of [undefined, grantedBoth]) {
      for (const path of ["/", "/roadmap", "/benchmark", "/sign-in", "/no-such-page"]) {
        const response = await get(path, cookie, { ga4: "", clarity: "" });
        if (path === "/") expect(response.headers.get("Cache-Control")).toBe("private, no-cache");
        const body = await response.text();
        expect(body, path).not.toContain('class="consent"');
        expect(await consentNotices(body), path).toHaveLength(0);
        expect(body, path).not.toContain("measure.js");
      }
    }
  });

  it("A route with a parameter must be left out or reviewed", () => {
    expect(app.routes.some(route => route.method === "GET" && route.path === "/l/:token")).toBe(true);
    expect(eligiblePath("/l/:token")).toBe(false);
    expect(eligiblePath("/archive")).toBe(true);
    expect(routesForReview([{ method: "GET", path: "/archive" }])).toEqual([]);
    expect(routesForReview([{ method: "GET", path: "/l/:token" }])).toEqual([]);
    // D-13 excludes contests by name: author selection and a session's own history must send nothing.
    // Excluded registrations do not enter reviewedRoutes, which lists only measurement-eligible routes.
    const contests = app.routes.filter(route => route.method === "GET" && route.path.startsWith("/contests/:"));
    expect(contests).toHaveLength(2);
    for (const route of contests) expect(eligiblePath(route.path), route.path).toBe(false);
    expect(routesForReview(contests)).toEqual([]);
    const reviewed = reviewedRoutes.filter(([registration]) => eligiblePath(registration.slice(registration.indexOf(" ") + 1))).map(([registration]) => registration).sort();
    expect(routesForReview(app.routes)).toEqual(reviewed);
    for (const extra of [
      new Hono().get("/agents/*", c => c.html("<html><body>x</body></html>")),
      new Hono().get("*", c => c.html("<html><body>x</body></html>")),
      new Hono().get("/x/:token", c => c.html("<html><body>x</body></html>")),
      new Hono().use("*", async (_c, next) => { await next(); }),
    ]) {
      expect(routesForReview([...app.routes, ...extra.routes])).not.toEqual(reviewed);
    }
  });

  it("The form returns to the same page on the site, query included", async () => {
    const env = trackingEnv();
    const samples = [
      ["/sign-in?next=%2Fpair%2Fapprove", "/sign-in?next=%2Fpair%2Fapprove"],
      ["/dashboard?x=1#y", "/dashboard?x=1"],
      ["/", "/"],
      ["/%2F%2Fx", "/%2F%2Fx"],
      ["/%5Cx", "/%5Cx"],
      ["//other.example/x", "/terms#cookie-choices"],
      ["/\\other.example/x", "/terms#cookie-choices"],
      ["/.//other.example", "/terms#cookie-choices"],
      ["//[", "/terms#cookie-choices"],
      ["/a/../x", "/terms#cookie-choices"],
    ];
    for (const [back, location] of samples) {
      const response = await postTerms(env, [["offer", "analytics"], ["analytics", "granted"], ["back", back]]);
      expect(response.status, back).not.toBe(500);
      expect(response.status, back).toBe(303);
      expect(response.headers.get("Location"), back).toBe(location);
    }
    const response = await get("/sign-in?next=%2Fpair%2Fapprove");
    expect(response.status).toBe(200);
    const html = await response.text();
    const forms = await pieces(html, 'form[method="post"][action="/sign-in"]');
    expect(forms).toHaveLength(1);
    expect(hidden(forms[0].html, "next")).toBe("/pair/approve");

    const encoded = await get("/%61bout?x=1");
    expect(encoded.status).toBe(200);
    const notices = await consentNotices(await encoded.text());
    expect(notices).toHaveLength(1);
    const noticeForms = await pieces(notices[0].html, 'form[method="post"][action="/terms"]');
    expect(noticeForms).toHaveLength(1);
    expect(hidden(noticeForms[0].html, "back")).toBe("/%61bout?x=1");
  });

  it("Every combination of the two choices", async () => {
    const plain = await get("/about", undefined, { ga4: "", clarity: "" });
    expect(plain.status).toBe(200);
    const plainLinks = (await elements(await plain.text(), "link")).length;
    const statedWant = new Map(stated.map(row => [row[0] + "/" + row[1], wantFromRow(row)]));
    for (const analytics of choiceStates) {
      for (const recordings of choiceStates) {
        const label = analytics + "/" + recordings;
        const want = statedWant.get(label.replace(/maybe/g, "absent"))!;
        const response = await get("/about", choiceCookie(analytics, recordings));
        expect(response.status, label).toBe(200);
        expect(response.headers.get("Cache-Control"), label).toContain("private");
        const html = await response.text();
        expect((await consentNotices(html)).length, label).toBeLessThanOrEqual(1);
        expect((await measureScripts(html)).length, label).toBeLessThanOrEqual(1);
        if (want.offers.length) await expectNotice(html, want.offers, "/about");
        else expect(await consentNotices(html), label).toHaveLength(0);
        if (want.loader) await expectLoader(html, "/about", want.ga ? "G-TEST123" : undefined, want.clarity ? "clarity-test" : undefined);
        else expect(await measureScripts(html), label).toHaveLength(0);
        expect(html.includes("G-TEST123"), label).toBe(want.ga);
        expect(html.includes("clarity-test"), label).toBe(want.clarity);
        expect((await elements(html, "link")).length, label).toBe(plainLinks);
        await expectLocalAssets(html);
        expect(html, label).not.toContain("googletagmanager.com");
        expect(html, label).not.toContain("clarity.ms");
      }
    }
  });

  it("Only configured tools are offered and loaded", async () => {
    async function about(cookie: string | undefined, ga4: string, clarity: string) {
      const response = await get("/about", cookie, { ga4, clarity });
      expect(response.status).toBe(200);
      return response.text();
    }
    const analyticsOnly = await about(undefined, "G-TEST123", "");
    await expectNotice(analyticsOnly, ["analytics"], "/about");
    expect(await measureScripts(analyticsOnly)).toHaveLength(0);
    const analyticsDenied = await about("__Host-sa_analytics=denied", "G-TEST123", "");
    expect(await consentNotices(analyticsDenied)).toHaveLength(0);
    expect(await measureScripts(analyticsDenied)).toHaveLength(0);
    const analyticsGranted = await about(grantedBoth, "G-TEST123", "");
    expect(await consentNotices(analyticsGranted)).toHaveLength(0);
    await expectLoader(analyticsGranted, "/about", "G-TEST123", undefined);
    const paddedId = await about("__Host-sa_analytics=granted", " G-TEST123 ", "");
    expect(paddedId).toContain('data-ga="G-TEST123"');

    const recordingsOpen = await about(undefined, "", "clarity-test");
    await expectNotice(recordingsOpen, ["recordings"], "/about");
    expect(await measureScripts(recordingsOpen)).toHaveLength(0);
    const recordingsStillOpen = await about("__Host-sa_analytics=denied", "", "clarity-test");
    await expectNotice(recordingsStillOpen, ["recordings"], "/about");
    expect(await measureScripts(recordingsStillOpen)).toHaveLength(0);
    const recordingsGranted = await about(grantedBoth, "", "clarity-test");
    expect(await consentNotices(recordingsGranted)).toHaveLength(0);
    await expectLoader(recordingsGranted, "/about", undefined, "clarity-test");

    const termsGa = await get("/terms", undefined, { ga4: "G-TEST123", clarity: "" });
    expect(termsGa.status).toBe(200);
    const termsHtml = await termsGa.text();
    const forms = await pieces(termsHtml, 'form[action="/terms"]');
    expect(forms).toHaveLength(1);
    const offers = (await inputsOf(forms[0].html)).filter(input => input.attrs.type === "hidden" && input.attrs.name === "offer");
    expect(offers.map(input => input.attrs.value)).toEqual(["analytics"]);
    expect(termsHtml).not.toContain("Recording visits:");

    const termsNone = await get("/terms", undefined, { ga4: "", clarity: "" });
    expect(termsNone.status).toBe(200);
    const noneHtml = await termsNone.text();
    expect(noneHtml).toContain("This site measures no visits now.");
    expect(pageText(noneHtml)).not.toContain(regionParagraph);
    expect(await elements(noneHtml, 'form[action="/terms"]')).toHaveLength(0);
  });

  it("A consenting visitor gets one loader with the path only", async () => {
    const benchmark = await (await get("/benchmark?model=x", grantedBoth)).text();
    await expectLoader(benchmark, "/benchmark", "G-TEST123", "clarity-test");
    expect(benchmark).not.toContain('class="consent"');
    const roadmap = await (await get("/roadmap", grantedBoth)).text();
    expect((await elements(roadmap, "img")).some(img => (img.attrs.src ?? "").startsWith("/"))).toBe(true);
    for (const el of await elements(roadmap, "*")) {
      expect((el.attrs.src ?? "").toLowerCase(), el.tag).not.toContain("youtube");
    }
  });

  it("The measurement loader appears only after consent", async () => {
    const cases: [string | undefined, boolean][] = [
      [undefined, false],
      ["__Host-sa_analytics=denied; __Host-sa_recordings=denied", false],
      [grantedBoth, true],
    ];
    for (const [cookie, loads] of cases) {
      const label = cookie ?? "no choice";
      const html = await (await get("/about", cookie)).text();
      expect(html.includes('<script') && html.includes('src="' + measureSrc + '"'), label).toBe(loads);
      expect(await measureScripts(html), label).toHaveLength(loads ? 1 : 0);
      await expectLocalAssets(html);
    }
  });

  it("A 500 on a left-out path gets nothing", async () => {
    const env = trackingEnv();
    const fail = () => { throw new Error("database down"); };
    const broken = { ...env, DB: { prepare: fail, batch: fail, exec: fail } as unknown as D1Database };
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      for (const cookie of [grantedBoth, undefined]) {
        for (const path of ["/l/abc", "/pair?t=abc", "/pair/approve", "/sign-in/confirm"]) {
          const cookies = ["__Host-sa_session=abc", cookie].filter(Boolean).join("; ");
          const response = await app.request(origin + path, { headers: { Cookie: cookies } }, broken);
          expect(response.status, path).toBe(500);
          expect(response.headers.get("Content-Type"), path).toMatch(/^text\/html\b/i);
          const body = await response.text();
          for (const mark of ["measure.js", "G-TEST123", "clarity-test"]) expect(body, path).not.toContain(mark);
          expect(await consentNotices(body), path).toHaveLength(0);
        }
      }
    } finally {
      error.mockRestore();
    }
  });

  afterEach(() => {
    delete (globalThis as any).window;
    delete (globalThis as any).document;
  });

  it("An error page gives GA4 only its label and starts no recording", async () => {
    for (const label of ["/404", "/500"]) {
      const page = await start(fakePage({
        url: "https://example.test/no-such-page" + label + "/marta@example.org",
        label,
        ga: "G-TEST123",
        clarity: "clarity-test",
        cookie: grantedBoth,
      }));
      const entries = layerRows(page.window.dataLayer);
      expect(entries, label).toEqual([
        ["js", expect.any(Date)],
        ["config", "G-TEST123", {
          page_location: "https://example.test" + label,
          page_title: label,
          page_referrer: "",
          cookie_domain: "none",
          cookie_expires: 15552000,
          allow_google_signals: true,
          allow_ad_personalization_signals: false,
        }],
      ]);
      for (const entry of entries) {
        expect(JSON.stringify(entry), label).not.toContain("no-such-page");
        expect(JSON.stringify(entry), label).not.toContain("marta");
      }
      expect(page.appended, label).toHaveLength(1);
      expect(page.appended[0].src, label).toBe("https://www.googletagmanager.com/gtag/js?id=G-TEST123");
      expect(page.log.filter(step => step.startsWith("replace:") || step.startsWith("append:")), label)
        .toEqual(["replace:" + label, "append:https://www.googletagmanager.com/gtag/js?id=G-TEST123"]);
      expect(page.appended.some(script => String(script.src).startsWith("https://www.clarity.ms/tag/")), label).toBe(false);
      expect(page.document.documentElement.getAttribute("data-clarity-mask"), label).toBeNull();
      expect(page.window.clarity, label).toBeUndefined();
    }
  });

  it("Clarity does not start after a page whose address had a query", async () => {
    for (const referrer of [
      "https://example.test/rankings?find=marta_r",
      "https://example.test/rankings#find",
      "https://example.test/rankings",
    ]) {
      const page = await start(fakePage({
        url: "https://example.test/about",
        route: "/about",
        ga: "G-TEST123",
        clarity: "clarity-test",
        cookie: grantedBoth,
        referrer,
      }));
      expect(layerRows(page.window.dataLayer), referrer).toEqual([
        ["js", expect.any(Date)],
        ["config", "G-TEST123", {
          page_location: "https://example.test/about",
          page_title: "/about",
          page_referrer: "",
          cookie_domain: "none",
          cookie_expires: 15552000,
          allow_google_signals: true,
          allow_ad_personalization_signals: false,
        }],
      ]);
      const recording = { ...page, appended: page.appended.filter(script => String(script.src).startsWith("https://www.clarity.ms/tag/")) };
      if (referrer === "https://example.test/rankings") {
        expect(page.appended.map(script => script.src), referrer).toEqual([
          "https://www.googletagmanager.com/gtag/js?id=G-TEST123",
          "https://www.clarity.ms/tag/clarity-test",
        ]);
        expectClarity(recording);
      } else {
        expect(page.appended.map(script => script.src), referrer).toEqual([
          "https://www.googletagmanager.com/gtag/js?id=G-TEST123",
        ]);
        expectNoClarity(recording, referrer);
        expect(page.window.clarity, referrer).toBeUndefined();
      }
    }
  });

  it("GA4 gets only the fixed route, once, and rechecks its own choice", async () => {
    const benchmark = {
      url: "https://example.test/benchmark?model=x#top",
      route: "/benchmark",
      ga: "G-TEST123",
      referrer: "https://other.test/page?secret=1",
      cookie: "__Host-sa_analytics=granted",
    };
    const page = fakePage(benchmark);
    await runMeasure(page);
    expect(page.window.dataLayer ?? []).toHaveLength(0);
    expect(page.appended).toHaveLength(0);
    page.fire("load");
    page.fire("load");
    page.frame();
    expect(page.appended).toHaveLength(0);
    expect(page.log).not.toContain("push");
    page.frame();
    expectGa(page);

    const denied = fakePage(benchmark);
    await runMeasure(denied);
    denied.fire("load");
    denied.fire("load");
    denied.frame();
    denied.jar = "__Host-sa_analytics=denied; __Host-sa_recordings=granted";
    denied.frame();
    expect(denied.window.dataLayer ?? []).toHaveLength(0);
    expect(denied.appended).toHaveLength(0);
  });

  it("Only GA4 starts when recording consent is withdrawn between frames", async () => {
    const page = fakePage({
      url: "https://example.test/benchmark",
      route: "/benchmark",
      ga: "G-TEST123",
      clarity: "clarity-test",
      cookie: grantedBoth,
    });
    await runMeasure(page);
    page.fire("load");
    page.frame();
    page.jar = "__Host-sa_analytics=granted; __Host-sa_recordings=denied";
    page.frame();
    expectGa(page);
    expect(page.window.clarity).toBeUndefined();
    expect(page.document.documentElement.getAttribute("data-clarity-mask")).toBeNull();
  });

  it("A prerendered page starts only after it is shown", async () => {
    const page = fakePage({
      url: "https://example.test/benchmark?model=x#top",
      route: "/benchmark",
      ga: "G-TEST123",
      referrer: "https://other.test/page?secret=1",
      cookie: "__Host-sa_analytics=granted",
    });
    page.document.prerendering = true;
    await runMeasure(page);
    page.fire("load");
    page.frame();
    page.frame();
    expect(page.appended).toHaveLength(0);
    expect(page.log).not.toContain("push");
    page.document.prerendering = false;
    page.fire("prerenderingchange");
    page.frame();
    page.frame();
    expectGa(page);
  });

  it("Clarity starts masked, only on a clean address", async () => {
    const about = {
      route: "/about",
      clarity: "clarity-test",
      referrer: "",
      cookie: "__Host-sa_recordings=granted",
    };
    expectClarity(await start(fakePage({ ...about, url: "https://example.test/about" })));
    expectClarity(await start(fakePage({
      ...about, url: "https://example.test/about#method", ids: ["method"],
    })));
    const blocked: Array<{ label: string; url: string; cookie?: string; ids?: string[] }> = [
      { label: "query", url: "https://example.test/about?x=1" },
      { label: "empty query", url: "https://example.test/about?" },
      { label: "fragment", url: "https://example.test/about#x", ids: ["method"] },
      { label: "recordings denied", url: "https://example.test/about", cookie: "__Host-sa_recordings=denied; __Host-sa_analytics=granted" },
    ];
    for (const item of blocked) {
      expectNoClarity(await start(fakePage({
        ...about, url: item.url, cookie: item.cookie ?? about.cookie, ids: item.ids,
      })), item.label);
    }
    const other = await start(fakePage({
      ...about, url: "https://example.test/other", ga: "G-TEST123", cookie: grantedBoth,
    }));
    expectNoClarity(other, "/other");
    expect(other.window.clarity).toBeUndefined();
    expect(other.window.dataLayer ?? []).toHaveLength(0);
    expect(other.log.some(item => item === "mask" || item === "consent" || item.startsWith("append:") || item === "push")).toBe(false);
  });

  it("Withdrawal stops a running tool in an open or restored tab", async () => {
    const page = await start(fakePage({
      url: "https://example.test/about",
      route: "/about",
      ga: "G-TEST123",
      clarity: "clarity-test",
      referrer: "",
      cookie: "__Host-sa_analytics=granted; __Host-sa_recordings=granted",
    }));
    expect(page.document.documentElement.getAttribute("data-clarity-mask")).toBe("true");
    expect(page.appended.map(el => el.src)).toContain("https://www.clarity.ms/tag/clarity-test");

    page.jar = "__Host-sa_analytics=denied; __Host-sa_recordings=granted";
    page.document.visibilityState = "visible";
    page.fire("visibilitychange");
    page.fire("pageshow");
    expect(page.window.location.reload).not.toHaveBeenCalled();

    page.jar = "__Host-sa_analytics=granted; __Host-sa_recordings=denied";
    page.document.visibilityState = "visible";
    page.fire("visibilitychange");
    expect(page.window.location.reload).toHaveBeenCalledTimes(1);
    expectCleared(page.writes);
    expect(Array.from(page.window.clarity.q.at(-1))).toEqual(["consentv2", { ad_Storage: "denied", analytics_Storage: "denied" }]);

    page.writes.length = 0;
    page.fire("pageshow", { persisted: true });
    expect(page.window.location.reload).toHaveBeenCalledTimes(2);
    expectCleared(page.writes);

    page.document.visibilityState = "hidden";
    page.fire("visibilitychange");
    expect(page.window.location.reload).toHaveBeenCalledTimes(2);
  });
});

async function scienceMeasurement(path: string) {
  const site = new Hono<any>();
  site.use("*", measurement);
  site.get("*", c => c.html("<!DOCTYPE html><html><body><main>Sample</main></body></html>"));
  return (await site.request(origin + path, { headers: { Cookie: grantedBoth } }, trackingEnv())).text();
}
it("Project page visit", async () => {
  for (const path of ["/work/solar-images", "/work/ships/log"]) {
    expect(eligiblePath(path)).toBe(false);
    const html = await scienceMeasurement(path);
    expect(html).not.toContain(measureSrc);
    expect(await consentNotices(html)).toHaveLength(0);
  }
});
it("Science item and frame pages have no measurement after consent", async () => {
  for (const path of ["/review/science/ships/entry-1", "/review/science/frame?item=entry-1&n=0"]) {
    expect(eligiblePath(new URL(path, origin).pathname)).toBe(false);
    const html = await scienceMeasurement(path);
    expect(html).not.toContain(measureSrc);
    expect(await consentNotices(html)).toHaveLength(0);
  }
});
it("Take part and Science decisions index pages stay measured", async () => {
  for (const path of ["/take-part", "/review/science"]) {
    expect(eligiblePath(path)).toBe(true);
    expect(await scienceMeasurement(path)).toContain(measureSrc);
  }
});

const practiceSources = import.meta.glob<string>(["../public/assets/tracking/v4/measure.js", "../public/assets/static-pages/v2/pages.js"],
  { query: "?raw", import: "default", eager: true });
// The home-and-work suite holds the same scenario without scripts; this is its part with measurement on.
it("Practice works without scripts and sends nothing", async () => {
  const response = await get("/take-part", grantedBoth, { country: "BR" });
  expect(response.status).toBe(200);
  const html = await response.text();
  // The measurement loader is the only script added to the page's own Copy script.
  expect((await elements(html, "script[src]")).map(el => el.attrs.src)).toEqual(["/assets/static-pages/v2/pages.js", measureSrc]);
  expect(await measureScripts(html)).toHaveLength(1);
  // Choosing B then A is a radio change inside a fieldset: no form to submit, no address to change, no handler.
  expect(await elements(html, "main form")).toHaveLength(0);
  const radios = await elements(html, "main fieldset.pl input[type=radio]");
  expect(radios.length).toBeGreaterThan(0);
  for (const radio of radios) for (const name of ["form", "formaction", "onchange", "onclick", "oninput"]) expect(radio.attrs).not.toHaveProperty(name);
  for (const [path, source] of Object.entries(practiceSources)) {
    // Neither script listens to a choice, asks the site's origin, writes storage or fires a custom measurement event.
    expect(source, path).not.toMatch(/addEventListener\(\s*["'](?:change|input|submit)["']|fetch\(|sendBeacon|XMLHttpRequest|localStorage|sessionStorage|["']event["']/);
  }
  // pages.js sets no cookie; measure.js only clears Clarity's own cookies when recordings are withdrawn.
  expect(practiceSources["../public/assets/static-pages/v2/pages.js"]).not.toContain("document.cookie");
});

describe("consent regions", () => {
  afterEach(() => {
    delete (globalThis as any).window;
    delete (globalThis as any).document;
  });

  it("Outside the consent regions both tools start without a notice", async () => {
    for (const country of ["BR", "US", "IN"]) {
      const response = await get("/about", undefined, { country });
      expect(response.status, country).toBe(200);
      expect(response.headers.get("Cache-Control"), country).toBe("private, no-cache");
      expect(response.headers.get("Vary") ?? "", country).not.toMatch(/country/i);
      const html = await response.text();
      expect(await consentNotices(html), country).toHaveLength(0);
      await expectLoader(html, "/about", "G-TEST123", "clarity-test", true);
    }
  });

  it("Consent regions and unknown countries are asked first", async () => {
    // The approved list, spelled out, so dropping a code fails here.
    const consentCountries = [
      "AT", "BE", "BG", "CY", "CZ", "DE", "DK", "EE", "ES", "FI", "FR", "GR", "HR", "HU", "IE", "IT", "LT", "LU", "LV", "MT",
      "NL", "PL", "PT", "RO", "SE", "SI", "SK", "AX", "GF", "GP", "MF", "MQ", "RE", "YT", "IS", "LI", "NO", "GB", "CH", "SJ",
    ];
    for (const country of [...consentCountries, "XX", "T1", "de", undefined]) {
      const label = country ?? "no cf";
      const asked = await (await get("/about", undefined, { country })).text();
      await expectNotice(asked, ["analytics", "recordings"], "/about");
      expect(asked, label).not.toContain("measure.js");
      const granted = await (await get("/about", grantedBoth, { country })).text();
      expect(await consentNotices(granted), label).toHaveLength(0);
      await expectLoader(granted, "/about", "G-TEST123", "clarity-test", false);
    }
  });

  it("A saved choice holds in every country", async () => {
    const page = async (cookie: string) => (await get("/about", cookie, { country: "BR" })).text();
    const analyticsDenied = await page("__Host-sa_analytics=denied");
    expect(await consentNotices(analyticsDenied)).toHaveLength(0);
    await expectLoader(analyticsDenied, "/about", undefined, "clarity-test", true);
    const bothDenied = await page("__Host-sa_analytics=denied; __Host-sa_recordings=denied");
    expect(await consentNotices(bothDenied)).toHaveLength(0);
    expect(bothDenied).not.toContain("measure.js");
    const unknownAndGranted = await page("__Host-sa_analytics=maybe; __Host-sa_recordings=granted");
    expect(await consentNotices(unknownAndGranted)).toHaveLength(0);
    await expectLoader(unknownAndGranted, "/about", "G-TEST123", "clarity-test", true);
  });

  it("Error pages outside the consent regions", async () => {
    const undecided = await get("/no-such-page", undefined, { country: "BR" });
    expect(undecided.status).toBe(404);
    const body = await undecided.text();
    await expectLabelLoader(body, "/404", "G-TEST123", true);
    expect(await consentNotices(body)).toHaveLength(0);
    const declined = await (await get("/no-such-page", "__Host-sa_analytics=denied", { country: "BR" })).text();
    expect(declined).not.toContain("measure.js");
    expect(await consentNotices(declined)).toHaveLength(0);
  });

  it("The privacy page states the default where the visitor is", async () => {
    const brazil = await (await get("/terms", undefined, { country: "BR" })).text();
    expect(pageText(brazil)).toContain("Counting page views: on until you decline.");
    expect(pageText(brazil)).toContain("Recording visits: on until you decline.");
    await expectLoader(brazil, "/terms", "G-TEST123", "clarity-test", true);
    expect(await consentNotices(brazil)).toHaveLength(0);
    const germany = await (await get("/terms", undefined, { country: "DE" })).text();
    expect(pageText(germany)).toContain("Counting page views: you have not chosen.");
    expect(pageText(germany)).toContain("Recording visits: you have not chosen.");
    expect(germany).not.toContain("measure.js");
    expect(await consentNotices(germany)).toHaveLength(0);
    for (const html of [brazil, germany]) expect(pageText(html)).toContain(regionParagraph);
  });

  it("No IDs, no country effect", async () => {
    const home = (await get("/", undefined, { ga4: "", clarity: "" })).headers.get("Cache-Control");
    for (const country of ["BR", "DE"]) {
      for (const path of ["/", "/about"]) {
        const response = await get(path, undefined, { ga4: "", clarity: "", country });
        if (path === "/") expect(response.headers.get("Cache-Control"), country).toBe(home);
        const body = await response.text();
        expect(await consentNotices(body), path + " " + country).toHaveLength(0);
        expect(body, path + " " + country).not.toContain("measure.js");
      }
    }
  });

  const undecidedAbout = {
    url: "https://example.test/about",
    route: "/about",
    ga: "G-TEST123",
    clarity: "clarity-test",
    referrer: "",
    cookie: "",
    defaultOn: true,
  };

  it("Outside the consent regions a tool starts unless declined", async () => {
    const both = await start(fakePage(undecidedAbout));
    expect(layerRows(both.window.dataLayer).filter(row => row[0] === "config")).toHaveLength(1);
    expect(both.appended.map(el => el.src)).toEqual([
      "https://www.googletagmanager.com/gtag/js?id=G-TEST123",
      "https://www.clarity.ms/tag/clarity-test",
    ]);
    expect(both.log.indexOf("mask")).toBeGreaterThanOrEqual(0);
    expect(both.log.indexOf("append:https://www.clarity.ms/tag/clarity-test")).toBeGreaterThan(both.log.indexOf("mask"));

    const analyticsDenied = fakePage(undecidedAbout);
    await runMeasure(analyticsDenied);
    analyticsDenied.fire("load");
    analyticsDenied.frame();
    analyticsDenied.jar = "__Host-sa_analytics=denied";
    analyticsDenied.frame();
    expect(analyticsDenied.window.dataLayer ?? []).toHaveLength(0);
    expectClarity(analyticsDenied);

    for (const page of [
      fakePage({ ...undecidedAbout, cookie: "__Host-sa_analytics=denied; __Host-sa_recordings=denied" }),
      fakePage({ ...undecidedAbout, defaultOn: false }),
    ]) {
      await start(page);
      expect(page.window.dataLayer ?? []).toHaveLength(0);
      expect(page.window.clarity).toBeUndefined();
      expect(page.appended).toHaveLength(0);
      expect(page.log).toEqual([]);
    }
  });

  it("A framed page outside the consent regions starts nothing by default", async () => {
    const framed = fakePage(undecidedAbout);
    framed.window.top = {};
    await start(framed);
    expect(framed.appended).toHaveLength(0);
    expect(framed.log).toEqual([]);
    const granted = fakePage({ ...undecidedAbout, cookie: grantedBoth });
    granted.window.top = {};
    await start(granted);
    expect(granted.appended.map(el => el.src)).toEqual([
      "https://www.googletagmanager.com/gtag/js?id=G-TEST123",
      "https://www.clarity.ms/tag/clarity-test",
    ]);
  });

  it("An undecided tab outside the consent regions is not reloaded", async () => {
    const page = await start(fakePage(undecidedAbout));
    expect(page.appended.map(el => el.src)).toContain("https://www.clarity.ms/tag/clarity-test");
    page.document.visibilityState = "visible";
    page.fire("visibilitychange");
    page.fire("pageshow");
    expect(page.window.location.reload).not.toHaveBeenCalled();
    expect(page.writes).toEqual([]);

    page.jar = "__Host-sa_recordings=denied";
    page.fire("visibilitychange");
    expect(page.window.location.reload).toHaveBeenCalledTimes(1);
    expectCleared(page.writes);
  });
});

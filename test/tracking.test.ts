import { describe, expect, it } from "vitest";
import { app } from "../src/index";
import { countingDb, origin, testEnv } from "./helpers/sign-in";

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

describe("row 33: tracking and consent", () => {
  it("Allowing one tool and returning", async () => {
    const env = trackingEnv();
    const counted = countingDb(env.DB);
    const stored = { ...env, DB: counted.db };
    const response = await postTerms(stored, [
      ["offer", "analytics"], ["offer", "recordings"], ["recordings", "granted"], ["back", "/benchmark?model=x"],
    ]);
    expect(response.status).toBe(303);
    expect(response.headers.get("Location")).toBe("/benchmark");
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
      ["offer", "analytics"], ["offer", "recordings"], ["analytics", "granted"], ["decline", "all"], ["back", "/l/token"],
    ], "_ga=GA1.1.1; _ga_ABC123=GS1.1; _clck=x; _clsk=y; _gat_other=1");
    expect(response.status).toBe(303);
    expect(response.headers.get("Location")).toBe("/terms#cookie-choices");
    const lines = response.headers.getSetCookie();
    expectChoice(lines, "__Host-sa_analytics", "denied");
    expectChoice(lines, "__Host-sa_recordings", "denied");
    expectExpired(lines, "_ga");
    expectExpired(lines, "_ga_ABC123");
    expectHostAndDomain(lines, "_clck");
    expectHostAndDomain(lines, "_clsk");
    expect(lines.some(line => lineName(line) === "_gat_other")).toBe(false);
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
  });

  it("The privacy page shows each saved choice", async () => {
    const env = trackingEnv();
    async function termsPage(cookie: string) {
      const response = await app.request(origin + "/terms", { headers: { Cookie: cookie } }, env);
      expect(response.status).toBe(200);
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
      expect(html).not.toContain("measure.js");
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
        return offer;
      });
      expect(offers.slice().sort()).toEqual(["analytics", "recordings"]);
    }
  });
});

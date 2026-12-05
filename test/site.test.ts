import { exports } from "cloudflare:workers";
import { expect, it } from "vitest";
import { app } from "../src/index";
import { countingDb, origin, signedInPerson, testEnv } from "./helpers/sign-in";

it("serves the placeholder page as HTML", async () => {
  const response = await exports.default.fetch("https://site.test/");
  expect(response.status).toBe(200);
  expect(response.headers.get("Content-Type")).toContain("text/html");
  const html = await response.text();
  expect(html).toContain("<title>Open science on UAP · Still Alone</title>");
  expect(html).toMatch(/<h1\b[^>]*>Are we still alone\?<\/h1>/);
  expect(html).toContain('class="site-header');
  expect(html).toContain("<footer");
});

it("reports the environment as JSON", async () => {
  const response = await exports.default.fetch("https://site.test/health");
  expect(response.status).toBe(200);
  expect(response.headers.get("Content-Type")).toContain("application/json");
  expect(await response.json()).toEqual({ ok: true, environment: "staging" });
});

it("marks staging responses, including missing pages, as noindex", async () => {
  for (const path of ["/", "/health", "/missing"]) {
    const response = await exports.default.fetch(`https://site.test${path}`);
    expect(response.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
  }
});

it("serves the site icon at /favicon.ico", async () => {
  const response = await exports.default.fetch("https://site.test/favicon.ico");
  expect(response.status).toBe(200);
  expect(response.headers.get("Content-Type")).toContain("image/svg+xml");
  expect(response.headers.get("Cache-Control")).toBe("public, max-age=31536000, immutable");
  const body = await response.text();
  expect(body.startsWith("<svg")).toBe(true);
  expect(body).not.toMatch(/#[0-9a-f]{3,8}\b|rgb\(/i);
});

it("serves the site icon for signed-in visitors without D1 calls", async () => {
  const env = testEnv();
  const { cookie } = await signedInPerson(env);
  const { db, count } = countingDb(env.DB);
  const response = await app.request(origin + "/favicon.ico", { headers: { Cookie: cookie } }, { ...env, DB: db });
  expect(response.status).toBe(200);
  expect(response.headers.get("Content-Type")).toContain("image/svg+xml");
  expect(response.headers.get("Cache-Control")).toBe("public, max-age=31536000, immutable");
  expect(response.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
  expect(count()).toBe(0);
});

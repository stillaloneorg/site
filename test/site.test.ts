import { exports } from "cloudflare:workers";
import { expect, it } from "vitest";

it("serves the placeholder page as HTML", async () => {
  const response = await exports.default.fetch("https://site.test/");
  expect(response.status).toBe(200);
  expect(response.headers.get("Content-Type")).toContain("text/html");
  const html = await response.text();
  expect(html).toContain("<title>Still Alone</title>");
  expect(html).toContain("Still Alone is being built.");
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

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

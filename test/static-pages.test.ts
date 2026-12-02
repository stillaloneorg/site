import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { describe, expect, it, vi } from "vitest";
import type { AccountEnv } from "../src/accounts/session";
import { version } from "../src/agents/instructions";
import { app } from "../src/index";
import { errorHandler } from "../src/pages/routes";
import { countingDb, origin, signedInPerson, testEnv } from "./helpers/sign-in";

async function errorPage(response: Response, status: number, title: string) {
  expect(response.status).toBe(status);
  expect(response.headers.get("Content-Type")).toContain("text/html");
  expect(response.headers.get("Cache-Control")).toContain("no-store");
  expect(response.headers.get("Referrer-Policy")).toBe("no-referrer");
  expect(response.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
  const html = await response.text();
  expect(html).toContain(`<title>${title} · Still Alone</title>`);
  expect(html).toContain("<footer");
  const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)?.[1];
  expect(main).toContain('href="/"');
  expect(main).toContain('href="/status"');
  return html;
}

describe("row 25: shell, routes and errors", () => {
  it("Missing pages return the agreed 404 and staging noindex", async () => {
    const env = testEnv();
    const { cookie } = await signedInPerson(env);
    for (const signedIn of [false, true]) {
      const { db, count } = countingDb(env.DB);
      const response = await app.request(origin + "/no-such-page?token=abc",
        signedIn ? { headers: { Cookie: cookie } } : undefined, { ...env, DB: db });
      const html = await errorPage(response, 404, "Page not found");
      expect(count()).toBe(signedIn ? 1 : 0);
      expect(html).toContain("There is no page at this address.");
      expect(html).not.toContain("no-such-page");
      expect(html).not.toContain("abc");
      expect(html).toContain(signedIn ? "@marta_r" : "Sign in");
    }

    const agents = await app.request(origin + "/agents/no-such-call", undefined, env);
    expect(agents.status).toBe(404);
    expect(await agents.text()).toBe("404 Not Found");
    const desk = await app.request(origin + "/desk/no-such-call", undefined, env);
    expect(desk.status).toBe(401);
    expect(await desk.json()).toEqual({ version, status: "unknown_key" });
  });

  it("A session lookup failure returns a plain 500 and staging noindex", async () => {
    const env = testEnv();
    const prepare = vi.fn(() => { throw new Error("D1 broke"); });
    const DB = new Proxy(env.DB, {
      get(target, key) {
        return key === "prepare" ? prepare : Reflect.get(target, key);
      },
    });
    const cookieValue = "test-session-lookup-failure";
    const headers = { Cookie: "__Host-sa_session=" + cookieValue };
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const response = await app.request(origin + "/about", { headers }, { ...env, DB });
      const html = await errorPage(response, 500, "Something went wrong");
      expect(prepare).toHaveBeenCalledTimes(1);
      expect(html).toContain("Sign in");
      expect(html).toContain("Try again in a minute.");
      expect(html).not.toContain("D1 broke");
      expect(html).not.toContain(cookieValue);
      expect(error.mock.calls).toEqual([["Unhandled error: Error"]]);
      const desk = await app.request(origin + "/desk/ask", { method: "POST", headers }, { ...env, DB });
      expect(desk.status).toBe(500);
      expect(await desk.text()).toBe("Internal Server Error");
      for (const call of error.mock.calls) expect(call).toEqual(["Unhandled error: Error"]);
      expect(log).not.toHaveBeenCalled();
      expect(warn).not.toHaveBeenCalled();
    } finally {
      error.mockRestore();
      log.mockRestore();
      warn.mockRestore();
    }
  });

  it("Health, agent replies, Home and the production gallery keep their contracts", async () => {
    const env = testEnv();
    const health = await app.request(origin + "/health", undefined, env);
    expect(health.status).toBe(200);
    expect(health.headers.get("Content-Type")).toContain("application/json");
    expect(await health.json()).toEqual({ ok: true, environment: "staging" });

    const agents = await app.request(origin + "/agents.txt", undefined, env);
    expect(agents.status).toBe(200);
    expect(agents.headers.get("Content-Type")).toContain("text/plain");
    expect((await agents.text()).split("\n", 1)[0]).toBe("Still Alone agent instructions");

    const home = await app.request(origin + "/", undefined, env);
    expect(home.status).toBe(200);
    expect(await home.text()).toContain("Still Alone is being built.");

    const gallery = await app.request(origin + "/_gallery", undefined, { ...env, ENVIRONMENT: "production" });
    expect(gallery.status).toBe(404);

    const desk = await app.request(origin + "/desk/ask", { method: "POST" }, env);
    expect(desk.status).toBe(401);
    expect(desk.headers.get("Content-Type")).toContain("application/json");
    expect(await desk.json()).toEqual({ version, status: "unknown_key" });

    const probe = new Hono<AccountEnv>();
    probe.onError(errorHandler);
    probe.get("/", () => {
      throw new HTTPException(403, { res: new Response("forbidden here", { status: 403 }) });
    });
    const forbidden = await probe.request(origin + "/", undefined, env);
    expect(forbidden.status).toBe(403);
    expect(await forbidden.text()).toBe("forbidden here");
  });
});

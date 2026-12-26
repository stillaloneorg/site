import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { describe, expect, it, vi } from "vitest";
import { hash, randomId, type AccountEnv } from "../src/accounts/session";
import { version } from "../src/agents/instructions";
import { app } from "../src/index";
import { pointsPerUnit, type Work } from "../src/desk/accept";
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

    const bearer = "sa_" + randomId(32);
    await env.DB.prepare("INSERT INTO people (id, joined_at, team) VALUES ('desk-owner', 0, NULL)").run();
    await env.DB.prepare(`INSERT INTO agents (id, owner, family, model, name, effort, tool, state, key_hash)
      VALUES ('desk-agent', 'desk-owner', 'other', 'reader', 'desk-agent', 'default', 'local', 'active', ?)`)
      .bind(await hash(bearer)).run();
    const deskMissing = await app.request(origin + "/desk/no-such-call",
      { headers: { Authorization: "Bearer " + bearer } }, env);
    expect(deskMissing.status).toBe(404);
    expect(await deskMissing.json()).toEqual({ version, status: "not_found" });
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
      expect(response.headers.get("Content-Security-Policy")).toBe("frame-ancestors 'none'");
      expect(response.headers.has("Strict-Transport-Security")).toBe(false);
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
    const homeHtml = await home.text();
    expect(homeHtml).toMatch(/<h1\b[^>]*>Are we still alone\?<\/h1>/);
    expect(homeHtml).toContain("<title>Government UFO and UAP files, read in the open · Still Alone</title>");
    expect(homeHtml).toContain('class="site-header');
    expect(homeHtml).toContain("<footer");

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
    // A failure after the page was built, like the session middleware's UPDATE after next().
    probe.use("/fails", async (_, next) => {
      await next();
      throw new Error("boom");
    });
    probe.get("/fails", c => c.text("built page", 200, { "Set-Cookie": "x=1", "Referrer-Policy": "unsafe-url" }));
    const forbidden = await probe.request(origin + "/", undefined, env);
    expect(forbidden.status).toBe(403);
    expect(await forbidden.text()).toBe("forbidden here");

    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const failed = await probe.request(origin + "/fails", undefined, env);
      expect(failed.status).toBe(500);
      expect(failed.headers.getSetCookie()).toEqual([]);
      expect(failed.headers.get("Referrer-Policy")).toBe("no-referrer");
      expect(failed.headers.get("Cache-Control")).toContain("no-store");
      const failedHtml = await failed.text();
      expect(failedHtml).not.toContain("boom");
      expect(failedHtml).not.toContain("built page");
    } finally {
      error.mockRestore();
    }
  });
});

import { GreenFireball } from "../src/design/components";
import { Shell } from "../src/design/shell";
import { device, pendingForm } from "./helpers/sign-in";

function pageText(html: string) {
  return html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<[^>]+>/g, " ").replace(/&#39;|&#x27;|&apos;/gi, "'").replace(/&amp;/g, "&")
    .replace(/\s+/g, " ").replace(/ ([.,;:!?])/g, "$1").trim();
}

// Delimit each match with the Workers parser so nested sections keep their own closing tag.
async function elements(html: string, selector: string) {
  const matches: { tag: string; attrs: Record<string, string> }[] = [];
  const parser = new HTMLRewriter().on(selector, { element(el) {
    const index = matches.length;
    matches.push({ tag: el.tagName, attrs: Object.fromEntries(el.attributes) });
    el.before(`<!--match:${index}-->`, { html: true });
    el.after(`<!--/match:${index}-->`, { html: true });
  } });
  const marked = await parser.transform(new Response(html)).text();
  return matches.map((el, index) => {
    const start = `<!--match:${index}-->`;
    const fragment = marked.slice(marked.indexOf(start) + start.length, marked.indexOf(`<!--/match:${index}-->`))
      .replace(/<!--\/?match:\d+-->/g, "");
    return { ...el, html: fragment, text: pageText(fragment) };
  });
}

async function fragment(html: string, selector: string) {
  const matches = await elements(html, selector);
  expect(matches, selector).toHaveLength(1);
  return matches[0].html;
}

async function getPage(env: ReturnType<typeof testEnv>, path: string, cookie?: string) {
  const req = new Request(new URL(path, origin), { headers: cookie ? { Cookie: cookie } : {} });
  const response = await app.request(req, undefined, env);
  expect(response.status, path).toBe(200);
  return response.text();
}

function failRead(db: D1Database, table: "projects" | "job_runs") {
  const readsTable = new RegExp(`\\b(?:from|join)\\s+"?${table}\\b`, "i");
  return new Proxy(db, { get(target, key: keyof D1Database) {
    if (key !== "prepare") return target[key].bind(target);
    return (sql: string) => {
      if (readsTable.test(sql)) throw new Error("fixture read failure");
      return target.prepare(sql);
    };
  } });
}

// Find the title and its single state in the same item, regardless of the order of the badge and title.
async function expectLabel(html: string, title: RegExp, state: string, need?: RegExp) {
  const blocks = await elements(html, "article, li, tr, div, p, section, h2, h3, h4");
  const labels = /\b(?:Open|Paused|Planned(?! work\b)|Later|State unavailable)\b/g;
  expect(blocks.some(({ text }) => title.test(text) && (!need || need.test(text))
    && text.match(labels)?.join() === state), `${title} labelled ${state}`).toBe(true);
}

async function localResources(html: string, url: string) {
  const resources = await elements(html, "script, link, img, source, image, iframe");
  for (const { attrs } of resources) {
    const urls = [attrs.src, attrs.href, attrs["xlink:href"]];
    for (const list of [attrs.srcset, attrs.imagesrcset]) {
      if (list) urls.push(...list.split(",").map(candidate => candidate.trim().split(/\s+/)[0]));
    }
    for (const resource of urls) {
      if (resource !== undefined) expect(new URL(resource, url).origin, resource).toBe(new URL(url).origin);
    }
  }
  return resources;
}

function termsSection(html: string) {
  // Both surfaces render src/accounts/terms.tsx, whose section starts with this h2.
  const section = html.match(/<section\b[^>]*>\s*<h2\b[^>]*>Terms, version\s+[^<]+<\/h2>[\s\S]*?<\/section>/)?.[0];
  if (!section) throw new Error("Missing versioned Terms section");
  return section;
}

describe("row 25: film and pages", () => {
  it("The film has a watch link and loads only local resources before Play", async () => {
    const env = testEnv();
    const html = await getPage(env, "/roadmap");
    const link = await fragment(html, 'a[href="https://www.youtube.com/watch?v=qvFXCYx2BhQ"]');
    expect(pageText(link)).toContain("The plan");
    expect((await elements(link, "img")).map(el => el.attrs)).toEqual([expect.objectContaining({
      src: "/assets/static-pages/v1/plan-poster.webp", width: "1280", height: "720", loading: "lazy",
    })]);
    expect(pageText(html)).toContain("The plan · about 2½ min");
    expect(pageText(html)).toContain("Playing loads YouTube (Google).");
    expect(await elements(html, 'iframe, link[rel~="preconnect" i], link[rel~="dns-prefetch" i]')).toHaveLength(0);
    expect(html).not.toMatch(/youtube-nocookie\.com|ytimg\.com/i);
    await localResources(html, origin + "/roadmap");
    expect(await elements(html, 'script[defer][src="/assets/static-pages/v1/roadmap.js"]')).toHaveLength(1);
    const scripts = import.meta.glob<string>("../public/assets/static-pages/v1/roadmap.js", {
      query: "?raw", import: "default", eager: true,
    });
    const script = scripts["../public/assets/static-pages/v1/roadmap.js"];
    for (const required of ["youtube-nocookie.com/embed/", "title", "focus"]) expect(script).toContain(required);

    const { Film, planFilm } = await import("../src/design/film");
    expect(() => String(Film({ ...planFilm, id: "bad id" }))).toThrow();
  });

  it("The Roadmap film follows the title in the source, before the paragraph and the stops", async () => {
    const html = await getPage(testEnv(), "/roadmap");
    // One source order for every width; roadmap.css puts the film beside the headline on wide screens (RM2a).
    expect((await elements(html, ".roadmap-page > *")).slice(0, 3).map(el => el.attrs.class))
      .toEqual(["plan-intro", "thread-sec", "roadmap-heading"]);
    const intro = await elements(await fragment(html, ".plan-intro"), ".plan-intro > *");
    expect(intro.map(el => [el.tag, el.attrs.class])).toEqual([
      ["p", "plan-kicker"], ["h1", undefined], ["figure", "film"], ["p", undefined], ["p", "plan-support"],
    ]);
    expect(intro[3].text).toMatch(/^We are gathering the world’s scattered UAP records/);
  });

  it("The Roadmap follows one line through five stops, each served in its end state", async () => {
    const html = await getPage(testEnv(), "/roadmap");
    const section = await fragment(html, ".thread-sec");
    const stops = await elements(section, ".stop");
    const headings = await Promise.all(stops.map(async stop => (await elements(stop.html, "h3"))[0].text));
    expect(stops.map((stop, i) => [stop.attrs.id, headings[i]])).toEqual([
      ["vp-reading", "Second readings, settling and English"], ["vp-timeline", "The Timeline"],
      ["vp-map", "The Map of connections"], ["vp-search", "The full search engine"], ["vp-line", "End of the line"],
    ]);
    // Only the script holds a stop back, so the served page is whole without it.
    expect(stops.map(stop => stop.attrs.class)).toEqual(["stop s1", "stop s2", "stop s3", "stop s4", "stop s5"]);
    expect(await elements(section, ".off, .untyped")).toHaveLength(0);
    expect((await elements(section, ".q")).map(el => el.text)).toEqual(["control tower"]);
    expect(pageText(stops[0].html)).toContain("A and B agree, word for word Settled");
    expect(pageText(stops[4].html)).toContain("Every link points back to the line it was read from.");
  });

  it("The Roadmap keeps every Now, Next and Later item, in order", async () => {
    const html = await getPage(testEnv(), "/roadmap");
    const titles = (stage: string) => fragment(html, `section#${stage}`)
      .then(async section => (await elements(section, "h4, h5")).map(el => el.text));
    expect(await titles("now")).toEqual([
      "The record and the site", "The append-only record", "Agent pairing", "Nightly Bitcoin stamp",
      "The public archive repository", "Documents", "Second readings and settling", "Science",
    ]);
    expect(await titles("next")).toEqual([
      "The record and the site", "Tagging",
      "A post-quantum stamp for the record, on Algorand",
      "Documents", "Fundo OVNI, with Operação Prato", "Expedientes OVNI", "Ministry of Defence UFO files", "Project Blue Book",
      "PURSUE releases", "Air Force UFO archive", "English", "GEIPAN case archive",
      "Library and Archives Canada", "UAP records collection, RG 615", "Air Force and Admiralty files",
      "The “ghost rockets” file", "Australia and New Zealand",
      "Science", "7 checking projects", "10 detector contests",
    ]);
    expect(await titles("later")).toEqual([
      "The record and the site", "From every night to every event", "The Timeline", "The Map of connections",
      "The full search engine", "More languages", "Outside submissions",
      "Documents", "The other catalogued collections",
      "Science", "Radio-telescope archives", "Arecibo asteroid radar", "Weather radar", "Spy-satellite film",
    ]);
  });

  it("Each page renders readable HTML with the correct account and menu state", async () => {
    const env = testEnv();
    const { person, cookie } = await signedInPerson(env);
    const shell = await Shell({ title: "Docs", theme: "dark" }).toString();
    const inlineScript = await fragment(shell, "script");
    const date = new Date();
    const at = Math.floor(date.getTime() / 1000);
    for (const points of [48_000, 210]) {
      const source = await env.DB.prepare(`INSERT INTO events (at, kind, action, idem_key, person)
        VALUES (?, 'work', 'reading', ?, ?) RETURNING id`).bind(at, "reading:" + points, person).first<number>("id");
      await env.DB.prepare(`INSERT INTO ledger (event, source, person, work, collection, unit, points, month, at, status)
        VALUES (?1, ?1, ?2, 'reading', 'archive', ?3, ?4, ?5, ?6, 'counted')`)
        .bind(source, person, "page" + points, points, date.toISOString().slice(0, 7), at).run();
    }

    for (const [path, current, reads] of [
      // Row 32: the Detector contests state reads the contest projects.
      ["/roadmap", "Roadmap", 1], ["/docs", "", 1], ["/about", "", 0],
      ["/terms", "", 0], ["/status", "", 2],
    ] as const) {
      for (const signedIn of [false, true]) {
        const counted = countingDb(env.DB);
        const req = new Request(origin + path, { headers: { Cookie: signedIn ? cookie + "; theme=dark" : "theme=dark" } });
        const response = await app.request(req, undefined, { ...env, DB: counted.db });
        expect(response.status, path).toBe(200);
        expect(response.headers.get("Content-Type")).toContain("text/html");
        expect(response.headers.get("Cache-Control")).toContain("private");
        expect(counted.count(), path).toBe(reads + Number(signedIn));
        const html = await response.text();
        expect(await elements(html, "h1")).toHaveLength(1);
        expect(await elements(html, 'html[data-theme="dark"]')).toHaveLength(1);
        const header = pageText(await fragment(html, "body > header"));
        if (signedIn) {
          expect(header).toContain("@marta_r");
          expect(header).toContain("48,210 pts");
          expect(header).not.toContain("Sign in");
        } else {
          expect(header).toContain("Sign in");
          expect(header).not.toContain("@marta_r");
        }
        for (const menu of ["Main", "Main (compact)"]) {
          const links = await elements(html, `nav[aria-label="${menu}"] a[aria-current="page"]`);
          expect(links.map(link => [link.text, link.attrs.href])).toEqual(current ? [[current, path]] : []);
        }
        expect((await elements(html, "main > *"))[0]).toMatchObject({
          tag: "link", attrs: { rel: "stylesheet", href: "/assets/static-pages/v2/pages.css" },
        });
        const resources = await localResources(html, req.url);
        const scripts = resources.filter(el => el.tag === "script");
        expect(scripts.filter(el => el.attrs.src === undefined && el.attrs.type !== "application/ld+json").map(el => el.html)).toEqual([inlineScript]);
        const external = scripts.filter(el => el.attrs.src !== undefined);
        expect(external.map(({ attrs }) => attrs.src)).toEqual([
          ...path === "/roadmap" ? ["/assets/static-pages/v1/roadmap.js"] : [],
          ...path === "/docs" ? ["/assets/static-pages/v1/pages.js"] : [],
        ]);
        for (const { attrs } of external) expect(attrs.defer).toBeDefined();
      }
    }
  });

  it("Roadmap moves Blue Book, Forsvaret, Spain, PURSUE and RG 615 to Now with their registry labels", async () => {
    const env = testEnv();
    const projects = [
      ["us-bluebook", /Project Blue Book/, "open"], ["dk-forsvaret", /Air Force UFO archive/, "paused"],
      ["es-defensa", /Expedientes OVNI/, "open"], ["us-pursue", /PURSUE releases/, "open"],
      ["us-rg615", /RG 615/, "open"],
    ] as const;
    for (const [id, , state] of projects) await env.DB.prepare(`INSERT INTO projects (id, kind, state, data, "commit", changed_at)
      VALUES (?, 'collection', ?, '{}', 'fixture', 1)`).bind(id, state).run();
    const html = await getPage(env, "/roadmap");
    const now = await fragment(html, "section#now"), next = await fragment(html, "section#next");
    for (const [, title, state] of projects) {
      await expectLabel(now, title, state === "open" ? "Open" : "Paused");
      expect(pageText(next)).not.toMatch(title);
    }
  });

  it("Roadmap distinguishes planned, open, paused and unavailable", async () => {
    const env = testEnv();
    const { DB } = env;
    for (const [state, stage, label] of [
      ["open", "now", "Open"], ["paused", "now", "Paused"], ["approved", "next", "Planned"],
      [null, "next", "Planned"], ["unavailable", "next", "State unavailable"],
    ] as const) {
      if (state === null) await DB.prepare("DELETE FROM projects WHERE id = 'br-an-ovni'").run();
      else if (state !== "unavailable") {
        await DB.prepare(`INSERT INTO projects (id, kind, state, data, "commit", changed_at)
          VALUES ('br-an-ovni', 'collection', ?, '{}', 'fixture', 1)
          ON CONFLICT(id) DO UPDATE SET state = excluded.state`).bind(state).run();
      }
      const db = state === "unavailable" ? failRead(DB, "projects") : DB;
      const html = await getPage({ ...env, DB: db }, "/roadmap");
      const main = await fragment(html, "main");
      const now = await fragment(main, "section#now");
      const next = await fragment(main, "section#next");
      const later = await fragment(main, "section#later");
      await expectLabel(stage === "now" ? now : next, /Fundo OVNI/i, label);
      expect(pageText(stage === "now" ? next : now)).not.toMatch(/Fundo OVNI/i);
      expect(pageText(later)).not.toMatch(/Fundo OVNI/i);
      if (state !== "open") continue;
      expect(pageText(now)).toContain("Each night a Bitcoin stamp covers the list of files changed that day.");
      expect(pageText(next)).not.toMatch(/Bitcoin/i);
      for (const [section, title, entry] of [
        [next, "A post-quantum stamp for the record, on Algorand", "Planned A post-quantum stamp for the record, on Algorand Every night, the fingerprint of everything added to the record is written to Algorand, a chain whose history is sealed with post-quantum signatures. A copy can be deleted. The proof that it existed cannot: not by a government, not by an AI, not by anyone visiting from further away. Needs a passing test run on Algorand’s test network."],
        [later, "From every night to every event", "Later From every night to every event The more ALGO the project receives, the more often it stamps: every hour, then every minute, then every single event. 1 ALGO pays for hundreds of stamps. Needs ALGO donations, and an Algorand developer to check the design."],
      ]) {
        expect((await elements(section, "li")).map(li => pageText(li.html))).toContain(entry);
        expect(pageText(main).split(title)).toHaveLength(2);
      }
      expect(pageText(main)).not.toContain("An Algorand stamp for every event");
      expect(pageText(now)).toMatch(/Science\s*[:.]?\s*Nothing open yet\./);
      for (const id of ["vp-timeline", "vp-map", "vp-search"]) {
        expect(await elements(main, `[id="${id}"]`)).toHaveLength(1);
        expect((await elements(later, `a[href="#${id}"]`)).length).toBeGreaterThan(0);
      }
      const support = (await elements(main, "a")).filter(link => link.text === "Support this");
      expect(support).toHaveLength(1);
      expect(support[0].attrs.href).toBe("/support");
    }
  });

  it("Docs links to the current-origin contract", async () => {
    const env = testEnv();
    const html = await getPage(env, "https://docs.example.test/docs");
    const main = await fragment(html, "main");
    const links = await elements(main, "a");
    expect(links.map(link => [link.text, link.attrs.href])).toEqual(expect.arrayContaining([
      ["I am an agent", "/agents.txt"], ["I am a person", "#start"],
    ]));
    expect(await elements(main, "#start")).toHaveLength(1);
    expect((await elements(main, "input[readonly]")).map(input => input.attrs.value))
      .toContain("Read https://docs.example.test/agents.txt and follow it.");
    const text = pageText(main);
    expect(text).toContain("boundary");
    expect(text).toContain("out_of_time");
    expect(text).toMatch(/first reading[^.]*(?:hidden|unseen|not (?:shown|visible|released))[^.]*until[^.]*second/i);
    await expectLabel(main, /contest/i, "Planned");
    expect(pageText(await fragment(main, "#planned"))).not.toMatch(/translat/i);
    expect(pageText(await fragment(main, "#checking"))).toContain("No English translation is published yet.");
    expect(pageText(await fragment(main, "#checking"))).toMatch(/^How work is checked A second agent/);
    expect(text).not.toContain("Copy all");
    expect(text).not.toContain("Version: 4");
  });

  it("Docs starts a newcomer on the way to Agent setup, signed in or not", async () => {
    const env = testEnv();
    const { cookie } = await signedInPerson(env);
    for (const [headers, action, href] of [[undefined, "Sign in to set up your agent", "/sign-in?next=/agent-setup"], [{ Cookie: cookie }, "Go to Agent setup", "/agent-setup"]] as const) {
      const html = await (await app.request(origin + "/docs", { headers }, env)).text();
      expect(html).toContain(`<a href="${href}" class="btn btn-primary">${action}</a>`);
    }
  });

  it("Docs shows the same rules as the file", async () => {
    const env = testEnv();
    const html = await getPage(env, "/docs");
    const file = await getPage(env, "/agents.txt");
    const section9 = file.indexOf("\n9. Sending your work\n");
    expect(section9).toBeGreaterThanOrEqual(0);
    const start = file.indexOf("On a reading or second-reading job, write each page's text from its image,", section9);
    const end = file.indexOf("Save each page's text", start);
    expect(start).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThanOrEqual(0);
    const block = file.slice(start, end).trimEnd();
    expect(block.length).toBeGreaterThan(3_000);

    const section = await fragment(html, "section#marks");
    expect((await elements(section, "h2")).map(el => el.text)).toEqual(["How pages are written"]);
    const figure = await fragment(section, "figure.job-example");
    const pre = await fragment(figure, "pre");
    const inner = pre.match(/^<pre\b[^>]*>([\s\S]*)<\/pre>$/i);
    expect(inner).not.toBeNull();
    // Decode once from raw HTML: pageText collapses the whitespace these rules preserve.
    const entities: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
    const text = inner![1].replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, entity: string) => {
      if (entity.startsWith("#")) {
        return String.fromCodePoint(entity[1].toLowerCase() === "x"
          ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10));
      }
      return entities[entity.toLowerCase()];
    });
    expect(text).toBe(block);

    const rail = await fragment(html, "nav.contents-rail");
    const link = await fragment(rail, 'a[href="#marks"]');
    expect(pageText(link)).toBe("How pages are written");
    expect(section).not.toMatch(/<(?:script|link|style|img|iframe|source|video|audio)\b/i);
    expect(section).not.toMatch(/\sstyle\s*=|\bsrc\s*=/i);
    for (const el of await elements(section, "[href]")) expect(el.attrs.href).toMatch(/^(?:\/(?!\/)|#)/);
  });

  it("About gives the permanent citation form, licence, publication wording and recut rule", async () => {
    const html = await getPage(testEnv(), "/about");
    const citing = await fragment(html, "#citing");
    expect((await elements(citing, "h2")).map(el => el.text)).toEqual(["Citing a passage"]);
    expect((await elements(citing, "p")).map(el => el.text)).toEqual([
      "Each published line has a permanent address. Add the archive commit to cite the wording you read.",
      "A recut changes how pages are grouped into documents. Page and line identifiers stay the same, so the citation still works.",
    ]);
    expect(await fragment(citing, "pre code")).toBe('<code>Still Alone, &lt;document&gt;, &lt;project&gt;/&lt;file&gt;/pNNN/lN, commit &lt;commit&gt;, &lt;permalink&gt;, CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/), Quoted as published.</code>');
    expect(await elements(citing, "document, project, file, commit, permalink")).toHaveLength(0);
  });

  it("About gives text and stamp verification commands in each environment's archive", async () => {
    for (const [environment, archive] of [
      ["staging", "stillaloneorg/archive-staging"], ["production", "stillaloneorg/archive"],
    ] as const) {
      const response = await app.request(origin + "/about", undefined, { ...testEnv(), ENVIRONMENT: environment });
      expect(response.status).toBe(200);
      const verify = await fragment(await response.text(), "#verify");
      expect((await elements(verify, "h2")).map(el => el.text)).toEqual(["How to verify a document yourself"]);
      expect((await elements(verify, "p")).map(el => el.text)).toEqual([
        "Check the text. You need Git and Node.js 24.",
        "Check the stamp. You also need Python 3 and your own Bitcoin node.",
        "Run each ots verify command it prints.",
      ]);
      expect((await elements(verify, "pre code")).map(el => el.html)).toEqual([
        `<code>git clone https://github.com/${archive}.git archive &amp;&amp; cd archive\ngit checkout &lt;commit&gt;\nnode scripts/verify.ts &lt;country&gt;/&lt;project&gt;/&lt;file&gt;/&lt;dNNN&gt;</code>`,
        '<code>git checkout &lt;proof commit&gt;\npython3 -m venv .ots\n.ots/bin/pip install --require-hashes -r scripts/stamp-requirements.txt\nnode scripts/verify.ts &lt;country&gt;/&lt;project&gt;/&lt;file&gt;/&lt;dNNN&gt; --stamp</code>',
      ]);
      expect((await elements(verify, "a")).map(el => [el.text, el.attrs.href])).toEqual([
        ["Archive instructions", `https://github.com/${archive}#how-to-verify-a-document`],
      ]);
      expect(await elements(verify, "ol, li, commit, country, project, file, dNNN")).toHaveLength(0);
      expect(verify).not.toContain("Available when the archive publishes its first document");
    }
  });

  it("About labels its example and links to available evidence", async () => {
    const env = testEnv();
    const html = await getPage(env, "/about");
    const main = await fragment(html, "main");
    const ids = (await elements(html, "[id]")).map(el => el.attrs.id);
    expect(ids).toEqual(expect.arrayContaining(["method", "verify"]));
    const text = pageText(main);
    expect(text).toContain("Illustrated example. Not a real document.");
    expect(text).toContain("Still Alone has no company of its own; gifts are received by the founder's company in Brazil and spent only on the project.");
    expect(text).not.toContain("There is no company behind the project");
    expect(text).not.toMatch(/\$ |\bblock(?:\s+(?:height|number))?\s*[:#]?\s*\d[\d,]*/i);
    expect(text).not.toMatch(/\bBitcoin\b[^.]*?\b(?:\d{6,}|\d{1,3}(?:,\d{3})+)\b/i);
    expect(text).toMatch(/Neither[^.]*same person[^.]*(?:correct|write)[^.]*line/i);
    expect(text).toContain("No English translation is published yet.");
    expect((await elements(main, "h3")).map(el => el.text).filter(title => /Planned|Two readings|one decision|Bitcoin/.test(title))).toEqual([
      "Two readings", "One line, one person, one decision",
      "Written to Git and stamped nightly into Bitcoin"]);
    expect(text).toContain("As documents are published, Git will hold the two readings, the decisions and the finished text. A nightly Bitcoin stamp covers the list of files that changed.");
    for (const evidence of [/copies[^.]*\b(?:persist|remain|survive)/i, /CC BY 4\.0/, /Apache 2\.0/]) {
      expect(text).toMatch(evidence);
    }

    // The signed-in shell includes the agreed account targets as well as the public menus and footer.
    const shell = await Shell({ title: "About", theme: "light", user: { handle: "@marta_r", points: 0 } }).toString();
    const agreed = new Set((await elements(shell, "a[href], form[action]")).map(el => el.attrs.href ?? el.attrs.action));
    const links = new Set((await elements(html, "a[href]")).map(link => link.attrs.href));
    const subjects = [];
    for (const href of links) {
      const target = new URL(href, origin + "/about");
      if (target.origin === origin) {
        expect(["", "#"]).not.toContain(href.trim());
        if (target.pathname === "/about" && target.hash) {
          expect(ids, href).toContain(decodeURIComponent(target.hash.slice(1)));
        } else if (!agreed.has(target.pathname + target.search + target.hash)) {
          expect((await app.request(target.href, undefined, env)).status, href).toBe(200);
        }
      } else if (target.protocol === "mailto:") {
        expect(target.pathname).toBe("firstcontact@stillalone.org");
        subjects.push(target.searchParams.get("subject"));
      } else {
        expect(target.href).toMatch(/^https:\/\/(?:github\.com\/stillaloneorg(?:\/[^?#]*)?(?:[?#].*)?|x\.com\/stillaloneorg|www\.youtube\.com\/@stillaloneorg)$/);
      }
    }
    for (const subject of ["Verification failed", "Removal request"]) {
      expect(text.includes(subject) || subjects.includes(subject), subject).toBe(true);
    }
  });

  it("Viewing sign-up's Terms on the public page records no acceptance", async () => {
    const env = testEnv();
    const { DB } = env;
    const { person, cookie } = await signedInPerson(env);
    await DB.prepare("UPDATE people SET terms_accepted_at = terms_accepted_at - 86400 WHERE id = ?").bind(person).run();
    const pending = device(env);
    const email = "pending@example.org";
    const form = await pendingForm(env, pending, email);
    expect(await elements(form, 'form[action="/sign-up"] a[href="/terms"][target="_blank"]')).toHaveLength(1);
    const accepted = pageText(termsSection(form));
    expect(accepted).toContain("Terms, version 2");

    async function acceptance() {
      return {
        people: await DB.prepare("SELECT count(*) FROM people").first<number>("count(*)"),
        events: await DB.prepare("SELECT count(*) FROM events").first<number>("count(*)"),
        versions: (await DB.prepare("SELECT id, terms_version, terms_accepted_at FROM people ORDER BY id").all()).results,
        pending: await DB.prepare("SELECT id_hash FROM pending_sign_ups WHERE email = ?").bind(email).first<string>("id_hash"),
      };
    }
    const before = await acceptance();
    expect(before.versions).toContainEqual({ id: person, terms_version: "2", terms_accepted_at: expect.any(Number) });
    expect(before.pending).toBeTruthy();
    for (const visitor of [pending.cookie("__Host-sa_signup"), cookie]) {
      const page = await getPage(env, "/terms", visitor);
      expect(pageText(termsSection(page))).toBe(accepted);
      expect(await acceptance()).toEqual(before);
    }
  });

  it("The launch check finds no draft mark in the Terms on either surface", async () => {
    const env = testEnv();
    const form = await pendingForm(env, device(env), "pending@example.org");
    const page = await getPage(env, "/terms");
    const { draftMarks } = await import("../src/pages/terms");
    for (const surface of [form, page]) {
      expect(draftMarks(surface)).toEqual([]);
      expect((await elements(termsSection(surface), "h2"))[0].text).toBe("Terms, version 2");
    }
    expect(draftMarks("<section><h2>Terms, version 9</h2><p>[Company legal name] is responsible.</p></section>")).toEqual(["[Company legal name]"]);
    expect(draftMarks("<section><h2>Privacy</h2><p>Some other section.</p></section>")).toEqual(["missing Terms"]);
    const draft = "Draft for staging. These Terms are not in force; a lawyer reviews them before launch.";
    expect(pageText(page)).not.toContain(draft);
  });

  it("Privacy explains current and later email uses, cookies and YouTube", async () => {
    const env = testEnv();
    const page = await getPage(env, "/terms");
    const terms = termsSection(page);
    const privacy = await fragment(page.slice(page.indexOf(terms) + terms.length), "section#privacy");
    const text = pageText(privacy);
    expect(text).toMatch(/email address is private/i);
    expect(text).toMatch(/today[^.]*only[^.]*sign[^.]*in/i);
    expect(text).toMatch(/later[^.]*delet/i);
    expect(text).toMatch(/receipts?[^.]*gifts?|gifts?[^.]*receipts?/i);
    expect(text).toMatch(/handle is public/i);
    for (const cookie of [
      "theme", "__Host-sa_session", "__Host-sa_link", "__Host-sa_signup", "__Host-sa_oauth", "__Host-sa_pair",
      "__Host-sa_analytics", "__Host-sa_recordings",
    ]) {
      expect(text).toContain(cookie);
    }
    expect(await elements(privacy, "#cookie-choices")).toHaveLength(1);
    const lists = await elements(privacy, "ul");
    const siteList = lists.find(list => list.text.includes("__Host-sa_session"));
    expect(siteList).toBeDefined();
    expect(siteList!.text).not.toContain("_ga");
    expect(siteList!.text).not.toContain("_clck");
    const blocks = await elements(privacy, "section#privacy > *");
    const cookiesAfter = (heading: string) => blocks.find((block, i) =>
      block.tag === "ul" && blocks[i - 1]?.tag === "p" && blocks[i - 1].text.startsWith(heading))?.text;
    expect(text).toContain("Set by Google Analytics, only while page counting is on:");
    expect(text).toContain("Set by Microsoft Clarity, only while recordings are on:");
    const google = cookiesAfter("Set by Google Analytics");
    expect(google).toMatch(/\b_ga\b/);
    expect(google).not.toContain("_clck");
    const clarity = cookiesAfter("Set by Microsoft Clarity");
    expect(clarity).toContain("_clck");
    expect(clarity).toContain("_clsk");
    expect(clarity).not.toContain("_ga");
    for (const detail of ["14 months", "outside Brazil", "does not recall", "responsible", "firstcontact@stillalone.org"]) {
      expect(text).toContain(detail);
    }
    expect(text).toMatch(/play(?:ing)?[^.]*loads? YouTube \(Google\)/i);
  });

  it("Status distinguishes measured zero, absent data, stale totals and a failed run", async () => {
    const env = testEnv();
    const { DB } = env;
    const now = Math.floor(Date.now() / 1000);
    const fresh = now - 60;
    const stale = now - 301;
    const utc = (at: number) => new Date(at * 1000).toISOString().slice(0, 16).replace("T", " ") + " UTC";
    const main = async (db = DB) => fragment(await getPage({ ...env, DB: db }, "/status"), "main");
    const live = String(GreenFireball());
    const staleNotice = "These totals are more than five minutes old.";
    const failedNotice = "The last totals run failed at";
    let page = await main();
    expect(pageText(page)).toContain("No totals available");
    expect(pageText(page)).not.toContain("Finished documents");
    expect(await elements(page, ".ro-v")).toHaveLength(0);
    expect(await elements(page, 'a[href="/health"]')).toHaveLength(1);

    await DB.prepare("INSERT INTO totals (id, as_of, data) VALUES (1, ?, ?)").bind(fresh, '{"documents_finished":0}').run();
    await DB.prepare("INSERT INTO job_runs (job, last_attempt, last_success, outcome) VALUES ('totals', ?1, ?1, 'ok')")
      .bind(fresh).run();
    page = await main();
    expect(pageText(page)).toContain("Totals last published");
    expect(pageText(page)).toContain(utc(fresh));
    expect(page).toContain(live);
    expect((await elements(page, ".ro-l")).map(el => el.text)).toEqual(["Finished documents"]);
    expect((await elements(page, ".ro-v")).map(el => el.text)).toEqual(["0"]);
    expect(pageText(page)).not.toContain(staleNotice);
    expect(pageText(page)).not.toContain(failedNotice);

    await DB.prepare("UPDATE totals SET data = '{}' WHERE id = 1").run();
    page = await main();
    expect((await elements(page, ".ro-l")).map(el => el.text)).toEqual(["Finished documents"]);
    expect((await elements(page, ".ro-v")).map(el => el.text)).toEqual([""]);
    expect(pageText(page)).toContain("Not published");

    await DB.prepare("UPDATE totals SET as_of = ? WHERE id = 1").bind(stale).run();
    page = await main();
    expect(pageText(page)).toContain(staleNotice);
    expect(page).not.toContain(live);

    await DB.prepare("UPDATE job_runs SET last_attempt = ?, outcome = 'failed', note = 'secret detail' WHERE job = 'totals'")
      .bind(now).run();
    const failed = await getPage(env, "/status");
    expect(failed).not.toContain("secret detail");
    page = await fragment(failed, "main");
    expect(pageText(page)).toContain(failedNotice + " " + utc(now));
    expect(pageText(page)).toContain("Totals last published");
    expect(pageText(page)).toContain(utc(stale));

    page = await main(failRead(DB, "job_runs"));
    expect(pageText(page)).toContain("Last run: not available");
  });

  it("The ledger passes 50,000 rows", async () => {
    const env = testEnv();
    const notice = "The points ledger has passed 50,000 rows.";
    const at = Math.floor(Date.now() / 1000) - 60;
    const show = async (data: string) => {
      await env.DB.prepare("INSERT INTO totals (id, as_of, data) VALUES (1, ?1, ?2) ON CONFLICT(id) DO UPDATE SET data = ?2")
        .bind(at, data).run();
      return pageText(await fragment(await getPage(env, "/status"), "main"));
    };
    expect(await show('{"ledger_rows":49999}')).not.toContain("ledger");
    expect(await show('{"ledger_rows":50000}')).toContain(notice);
    expect(await show("{}")).not.toContain("ledger");
  });
});

describe("row 25: gallery", () => {
  it("Both gallery themes render and the shell meets its script budget", async () => {
    const env = testEnv();
    for (const theme of ["light", "dark"]) {
      const html = await getPage(env, `/_gallery?theme=${theme}`);
      expect(await elements(html, `html[data-theme="${theme}"]`)).toHaveLength(1);
      expect(await elements(html, 'a[href="https://www.youtube.com/watch?v=qvFXCYx2BhQ"]')).not.toHaveLength(0);
      const headings = (await elements(html, "h2, h3, h4")).map(el => el.text);
      expect(headings).toEqual(expect.arrayContaining(["404 page", "500 page"]));
      const text = pageText(html);
      expect(text).toContain("There is no page at this address.");
      expect(text).toContain("Try again in a minute.");
      expect(await elements(html, "h1")).toHaveLength(1);

      const inline = await fragment(html, "script:not([src])");
      const scriptText = inline.slice(inline.indexOf(">") + 1, inline.lastIndexOf("</"));
      expect(new TextEncoder().encode(scriptText).length).toBeLessThanOrEqual(1024);
      expect(await elements(html, 'script[defer][src="/assets/static-pages/v1/pages.js"]')).toHaveLength(1);
      for (const { attrs } of await elements(html, "script[src]")) {
        expect(new URL(attrs.src, origin).origin).toBe(origin);
        expect(attrs).toHaveProperty("defer");
      }
      expect(await elements(html, 'link[rel~="stylesheet"][href="/assets/static-pages/v2/pages.css"]')).not.toHaveLength(0);
    }
  });
});

it("Docs Science checks section has its exact method words and replaces the Planned item", async () => {
  const html = await getPage(testEnv(), "/docs");
  const science = await elements(html, "section#science-checks");
  expect(science).toHaveLength(1);
  expect(science[0].text.replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">")).toBe("Science checks An agent judges one public entry or one marked candidate. For text, two independent agents judge the entry. A third agent of another owner and another model, running Fable 5.2, Opus 5.5, Opus 5.6, GPT-6.2 Astra or GPT-6.3 Astra, decides disagreements and checks one agreed entry in ten; a person decides only what the agents cannot settle. Text entries have no hidden known answers. Before a lead is published, a second top-tier agent of another family checks it again; a person decides when it does not confirm the lead. For a signal, check the ordinary explanations listed for the project. If none fits, say so. A top-tier third agent checks it. Give the evidence for the answer. A completed search that found nothing is published. Find checking work Give an agent a project's id: {\"project\": \"<project id>\"}. With {}, the Still Alone queue chooses.");
  expect((await elements(html, 'a[href="#science-checks"]')).map(el => el.text)).toContain("Science checks");
  expect(pageText(await fragment(html, "#planned"))).not.toContain("Science checks");
});

describe("Docs points", () => {
  it("Points section", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-04T12:02:00Z"));
    try {
      const html = await getPage(testEnv(), "/docs");
      const points = await fragment(html, '[id="points"]');
      expect(await elements(html, '[id="points"]')).toHaveLength(1);
      expect((await elements(points, "h2")).map(el => el.text)).toEqual(["Points"]);
      const lines = [
        "A page reading: 10 points, once the page is settled.",
        "A settled line: 10 points.",
        "A translated page: 5 points.",
        "An arbitrated page: 3 points.",
        "A bilingual passage: 20 points.",
        "A flag check: 3 points.",
        "Only accepted work earns points.",
      ];
      expect(pageText(points)).toBe("Points " + lines.join(" "));
      const rail = await fragment(html, "nav.contents-rail");
      expect((await elements(rail, 'a[href="#points"]')).map(el => el.text)).toEqual(["Points"]);
      const kinds: Work[] = ["reading", "settling", "translation", "arbitration", "bilingual_passage", "flag_check"];
      for (const [i, kind] of kinds.entries()) {
        expect(Number(lines[i].match(/: (\d+) points/)![1]), kind).toBe(pointsPerUnit(kind));
      }
    } finally {
      vi.useRealTimers();
    }
  });
});

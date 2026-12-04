import { describe, expect, it } from "vitest";
import { GreenFireball } from "../src/design/components";
import { publishTotals, readTotals } from "../src/desk/totals";
import { app } from "../src/index";
import { origin, signedInPerson, testEnv } from "./helpers/sign-in";

type Env = ReturnType<typeof testEnv>;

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

async function ask(env: Env, path: string, cookie?: string) {
  const req = new Request(new URL(path, origin), { headers: cookie ? { Cookie: cookie } : {} });
  const response = await app.request(req, undefined, env);
  return { response, html: await response.text(), url: req.url };
}

async function getPage(env: Env, path: string, cookie?: string) {
  const { response, html } = await ask(env, path, cookie);
  expect(response.status, path).toBe(200);
  return html;
}

function failRead(db: D1Database, table: "projects" | "job_runs" | "totals"): D1Database {
  const readsTable = new RegExp(`\\b(?:from|join)\\s+"?${table}\\b`, "i");
  return new Proxy(db, { get(target, key: keyof D1Database) {
    if (key !== "prepare") return target[key].bind(target);
    return (sql: string) => {
      if (readsTable.test(sql)) throw new Error("fixture read failure");
      return target.prepare(sql);
    };
  } });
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

function utc(seconds: number) {
  return new Date(seconds * 1000).toISOString().slice(0, 16).replace("T", " ") + " UTC";
}

async function publish(env: Env, data: Record<string, unknown>, asOf = Math.floor(Date.now() / 1000)) {
  await env.DB.prepare("INSERT INTO totals (id, as_of, data) VALUES (1, ?, ?)").bind(asOf, JSON.stringify(data)).run();
  return asOf;
}

async function addRun(env: Env, lastAttempt: number, outcome: "ok" | "failed",
  lastSuccess: number | null = lastAttempt, note: string | null = null) {
  await env.DB.prepare(`INSERT INTO job_runs (job, last_attempt, last_success, outcome, note)
    VALUES ('totals', ?, ?, ?, ?)`).bind(lastAttempt, lastSuccess, outcome, note).run();
}

async function addProject(env: Env, id: string, kind: "collection" | "checking" | "contest",
  state: "draft" | "approved" | "open" | "paused", title: string) {
  await env.DB.prepare(`INSERT INTO projects (id, kind, state, data, "commit", changed_at)
    VALUES (?, ?, ?, ?, 'fixture', ?)`).bind(id, kind, state, JSON.stringify({ title }), Math.floor(Date.now() / 1000)).run();
}

const workLabels = ["Measured pages", "Read once", "Read twice", "Lines waiting for a person", "Finished documents"];

async function readout(html: string, label: string) {
  const cards = await elements(html, ".ro");
  const matches: typeof cards = [];
  for (const card of cards) {
    if (pageText(await fragment(card.html, ".ro-l")) === label) matches.push(card);
  }
  expect(matches, label).toHaveLength(1);
  return {
    value: pageText(await fragment(matches[0].html, ".ro-v")),
    detail: pageText(await fragment(matches[0].html, ".ro-m")),
  };
}

async function viewNav(html: string) {
  return fragment(html, 'nav.seg[aria-label="Analytics views"]');
}

// Check only the items in the list following this project heading.
async function listedAfter(main: string, heading: string, title: string, state: string, absent?: string) {
  const blocks = await elements(main, "h3, ul");
  const at = blocks.findIndex(block => block.tag === "h3" && block.text === heading);
  expect(at, heading).toBeGreaterThanOrEqual(0);
  const list = blocks[at + 1];
  expect(list?.tag, heading).toBe("ul");
  const item = (await elements(list.html, "li")).find(block => block.text.includes(title) && block.text.includes(state)
    && (!absent || !block.text.includes(absent)));
  expect(item, `${title} labelled ${state}`).toBeTruthy();
}

describe("row 24: analytics", () => {
  it("Both views render without JavaScript and mark the current view", async () => {
    const env = testEnv();
    const views = [
      ["/analytics", "The archive and the sky", "The work", "/analytics?view=work"],
      ["/analytics?view=work", "The work", "The archive and the sky", "/analytics"],
    ] as const;
    for (const [path, shown, other, href] of views) {
      const { response, html, url } = await ask(env, path, "theme=dark");
      expect(response.status, path).toBe(200);
      expect(response.headers.get("Content-Type"), path).toContain("text/html");
      expect(response.headers.get("Cache-Control"), path).toContain("private");
      const h1 = await elements(html, "h1");
      expect(h1).toHaveLength(1);
      expect(h1[0].text).toBe("Mission control");
      expect(await elements(html, 'html[data-theme="dark"]')).toHaveLength(1);
      for (const menu of ["Main", "Main (compact)"]) {
        const links = await elements(html, `nav[aria-label="${menu}"] a[aria-current="page"]`);
        expect(links.map(link => [link.text, link.attrs.href])).toEqual([["Analytics", "/analytics"]]);
      }
      expect((await elements(html, "a[aria-current]")).map(link => [link.text, link.attrs.href, link.attrs["aria-current"]]))
        .toEqual([["Analytics", "/analytics", "page"], ["Analytics", "/analytics", "page"]]);
      const nav = await viewNav(html);
      expect((await elements(nav, '[aria-current="true"]')).map(el => [el.tag, el.text])).toEqual([["span", shown]]);
      expect((await elements(nav, "a")).map(el => [el.text, el.attrs.href])).toEqual([[other, href]]);
      expect(await elements(html, "script[src]")).toHaveLength(0);
      expect(await elements(html, "script")).toHaveLength(1);
      await localResources(html, url);
      expect(await elements(html, 'link[rel~="stylesheet"][href="/assets/analytics/v1/analytics.css"]')).toHaveLength(1);
    }
  });

  it("A signed-in visitor sees the account header", async () => {
    const env = testEnv();
    const { person, cookie } = await signedInPerson(env);
    const date = new Date();
    const at = Math.floor(date.getTime() / 1000);
    for (const points of [48_000, 210]) {
      const source = await env.DB.prepare(`INSERT INTO events (at, kind, action, idem_key, person)
        VALUES (?, 'work', 'reading', ?, ?) RETURNING id`).bind(at, "reading:" + points, person).first<number>("id");
      await env.DB.prepare(`INSERT INTO ledger (event, source, person, work, collection, unit, points, month, at, status)
        VALUES (?1, ?1, ?2, 'reading', 'archive', ?3, ?4, ?5, ?6, 'counted')`)
        .bind(source, person, "page" + points, points, date.toISOString().slice(0, 7), at).run();
    }
    const { response, html } = await ask(env, "/analytics", cookie);
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toContain("private");
    const header = pageText(await fragment(html, "body > header"));
    expect(header).toContain("@marta_r");
    expect(header).toContain("48,210 pts");
  });

  it("An unknown view falls back to the archive view", async () => {
    const env = testEnv();
    const html = await getPage(env, "/analytics?view=nonsense");
    const nav = await viewNav(html);
    expect((await elements(nav, '[aria-current="true"]')).map(el => [el.tag, el.text]))
      .toEqual([["span", "The archive and the sky"]]);
    const text = pageText(html);
    expect(text).toContain("What exists");
    expect(text).not.toContain("From scans to checked text");
  });

  it("An empty desk prints zeros", async () => {
    const env = testEnv();
    await publishTotals(env.DB, Math.floor(Date.now() / 1000));
    expect((await readTotals(env.DB)).values.pages_unread).toBe(0);
    const html = await getPage(env, "/analytics?view=work");
    expect((await elements(html, ".ro-l")).map(el => el.text)).toEqual(workLabels);
    expect((await elements(html, ".ro-v")).map(el => el.text)).toEqual(["0", "0", "0", "0", "0"]);
    const text = pageText(html);
    expect(text).toContain("No pages measured yet.");
    expect(text).toContain("Read once and read twice count pages whose readings passed their automatic checks. Pages read twice are also counted as read once.");
    expect(text.toLowerCase()).not.toContain("accepted");
  });

  it("A missing or malformed total is a gap, not zero", async () => {
    const env = testEnv();
    await publish(env, { pages_known: 40, pages_read_once: 10, pages_read_twice: "x", documents_finished: 2 });
    const html = await getPage(env, "/analytics?view=work");
    for (const label of ["Read twice", "Lines waiting for a person"]) {
      const gap = await readout(html, label);
      expect(gap.value, label).toBe("");
      expect(gap.detail, label).toContain("Not published");
    }
    expect((await readout(html, "Measured pages")).value).toBe("40");
    expect(pageText(html)).toContain("30 of 40 measured pages are not yet read.");
  });

  it("A missing pages_read_once leaves the unread line a gap", async () => {
    const env = testEnv();
    await publish(env, { pages_known: 40 });
    const text = pageText(await getPage(env, "/analytics?view=work"));
    expect(text).toContain("Unread pages: not published.");
    expect(text).not.toContain("of 40 measured pages");
  });

  it("A missing row, bad JSON or a failed read leaves every total a gap", async () => {
    const env = testEnv();
    async function expectGap(db: D1Database) {
      for (const path of ["/analytics", "/analytics?view=work"]) {
        const html = await getPage({ ...env, DB: db }, path);
        const main = await fragment(html, "main");
        const text = pageText(main);
        expect(text, path).toContain("No totals available");
        expect(await elements(main, ".ro-v"), path).toHaveLength(0);
        expect(text, path).not.toContain("measured pages are not yet read");
        expect(text, path).not.toContain("Unread pages");
        if (path === "/analytics?view=work") {
          expect(text, path).toContain("Read once and read twice count pages whose readings passed their automatic checks. Pages read twice are also counted as read once.");
        }
      }
    }
    await expectGap(env.DB);
    await env.DB.prepare("INSERT INTO totals (id, as_of, data) VALUES (1, ?, 'not json')")
      .bind(Math.floor(Date.now() / 1000)).run();
    await expectGap(env.DB);
    await env.DB.prepare("UPDATE totals SET data = ? WHERE id = 1").bind(JSON.stringify({ pages_known: 5 })).run();
    await expectGap(failRead(env.DB, "totals"));
  });

  it("Both views agree on a shared figure", async () => {
    const env = testEnv();
    const asOf = await publish(env, { pages_known: 1234 }, Math.floor(Date.now() / 1000) - 60);
    const line = "Totals last published: " + utc(asOf);
    for (const path of ["/analytics", "/analytics?view=work"]) {
      const html = await getPage(env, path);
      expect((await readout(html, "Measured pages")).value, path).toBe("1,234");
      expect(pageText(html), path).toContain(line);
    }
  });

  it("Analytics and Status agree at and after the stale threshold", async () => {
    const env = testEnv();
    // Stale is age > 300 seconds, so 299 is still fresh.
    await publish(env, { pages_known: 3, documents_finished: 3 });
    await addRun(env, Math.floor(Date.now() / 1000), "ok");
    const live = String(GreenFireball());
    const staleNotice = "These totals are more than five minutes old.";
    async function mains(age: number) {
      await env.DB.prepare("UPDATE totals SET as_of = ? WHERE id = 1")
        .bind(Math.floor(Date.now() / 1000) - age).run();
      const found: string[] = [];
      for (const path of ["/analytics", "/status"]) found.push(await fragment(await getPage(env, path), "main"));
      return found;
    }
    for (const main of await mains(299)) {
      expect(main).toContain(live);
      expect(main).not.toContain(staleNotice);
    }
    for (const main of await mains(301)) {
      expect(main).not.toContain(live);
      expect(main).toContain(staleNotice);
    }
  });

  it("A failed run shows its own time on both pages", async () => {
    const env = testEnv();
    const asOf = Math.floor(Date.parse("2026-12-01T10:00:00Z") / 1000);
    const failedAt = Math.floor(Date.parse("2026-12-01T10:07:00Z") / 1000);
    await publish(env, { pages_known: 4 }, asOf);
    await addRun(env, failedAt, "failed", asOf, "secret-marker");
    for (const path of ["/analytics", "/status"]) {
      const html = await getPage(env, path);
      const text = pageText(html);
      expect(text, path).toContain("Totals last published: 2026-12-01 10:00 UTC");
      expect(text, path).toContain("The last totals run failed at 2026-12-01 10:07 UTC.");
      expect(html, path).not.toContain("secret-marker");
    }
  });

  it("An unreadable job run does not hide valid totals", async () => {
    const env = testEnv();
    await publish(env, {
      pages_known: 1500, pages_read_once: 400, pages_read_twice: 80, lines_waiting: 7, documents_finished: 3,
    });
    await addRun(env, Math.floor(Date.now() / 1000), "ok");
    const html = await getPage({ ...env, DB: failRead(env.DB, "job_runs") }, "/analytics?view=work");
    expect((await elements(html, ".ro-l")).map(el => el.text)).toEqual(workLabels);
    expect((await elements(html, ".ro-v")).map(el => el.text)).toEqual(["1,500", "400", "80", "7", "3"]);
    expect((await elements(html, ".ro-m")).map(el => el.text)).toEqual(["pages", "pages", "pages", "lines", "documents"]);
    expect(pageText(html)).toContain("Last run: not available");
    expect(pageText(html)).toContain("1,100 of 1,500 measured pages are not yet read.");
  });

  it("Open and paused projects are listed, drafts are not", async () => {
    const env = testEnv();
    await addProject(env, "br-an", "collection", "open", "Fundo OVNI");
    await addProject(env, "solar", "checking", "paused", "Solar transits");
    await addProject(env, "es-mde", "collection", "draft", "Expedientes draft");
    await addProject(env, "x-appr", "contest", "approved", "Approved contest");
    const html = await getPage(env, "/analytics");
    const main = await fragment(html, "main");
    await listedAfter(main, "Collections", "Fundo OVNI", "Open", "Paused");
    await listedAfter(main, "Checking projects", "Solar transits", "Paused");
    const text = pageText(html);
    expect(text).not.toContain("Expedientes draft");
    expect(text).not.toContain("Approved contest");
    expect(text).not.toContain("Detector contests");
  });

  it("A failed project read is not shown as an empty registry", async () => {
    const env = testEnv();
    await publish(env, { pages_known: 5 });
    const html = await getPage({ ...env, DB: failRead(env.DB, "projects") }, "/analytics");
    const text = pageText(html);
    expect(text).toContain("Project list not available.");
    expect(text).not.toContain("No project is open yet.");
    expect((await readout(html, "Measured pages")).value).toBe("5");
  });

  it("Deferred tiles and charts are absent", async () => {
    const env = testEnv();
    await publish(env, { pages_known: 1 });
    const sentence = "More sections open as the work they measure starts.";
    const absent = ["Pages read today", "Lines settled today", "Sky checks today", "Agents working",
      "settled a line in the last hour", "Unexplained", "People online", "Night stamp"];
    for (const path of ["/analytics", "/analytics?view=work"]) {
      const html = await getPage(env, path);
      const text = pageText(html);
      if (path === "/analytics") expect(text, path).toContain("No project is open yet.");
      for (const phrase of absent) expect(text, path).not.toContain(phrase);
      expect(await elements(await fragment(html, "main"), "svg, canvas"), path).toHaveLength(0);
      expect(text.split(sentence), path).toHaveLength(2);
    }
  });
});

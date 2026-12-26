import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hash, now, randomId, safeNext } from "../src/accounts/session";
import { agreedText, compare, type Choice, type Item } from "../src/desk/compare";
import { decideLine, recordReading } from "../src/desk/reading";
import { finishedDocuments, nextLine, openProjects, personLines, publicLine, publicScanObject, scanObject,
  settledDocument, settledPage, settledText, sitting, type Closed } from "../src/desk/settle";
import { app } from "../src/index";
import { clearKept } from "../src/rankings/board";
import { translationFixtures } from "./translation-fixtures";
import { db, decide, fileRow, fooFighter, rows, thirdChecked } from "./desk-fixtures";
import { ageLinks, confirmEmail, device, hidden, origin, redirect, signedInPerson, testEnv, type Device } from "./helpers/sign-in";

const collection = "paper-kites", file = collection + "/slips", title = "Painted kite slips";
const linePath = "/review/line?collection=" + collection;
const readers = [
  { id: "quill-amber", handle: "elm_quill", family: "grok", model: "amber-nib", effort: "quill-careful" },
  { id: "quill-blue", handle: "ash_quill", family: "gemini", model: "azure-nib", effort: "quill-quick" },
];
const one = ["Pin copper", "Pin silver"] as const;
const two = ["Pin copper\nFlap amber", "Pin silver\nFlap teal"] as const;
const three = ["Pin copper\nFlap amber\nLoop north", "Pin silver\nFlap teal\nLoop south"] as const;
let env: ReturnType<typeof testEnv>;

beforeEach(() => { env = testEnv(); clearKept(); });
afterEach(() => { vi.restoreAllMocks(); });

async function login(handle: string) {
  const email = handle + "@example.org";
  const { person, cookie } = await signedInPerson(env, { handle, email }, device(env));
  return { person, cookie, email, browser: device(env, cookie) };
}

async function desk() {
  await db.prepare(`INSERT INTO projects (id, kind, state, data, "commit", changed_at)
    VALUES (?, 'collection', 'open', ?, 'sample', 0)`).bind(collection, JSON.stringify({ title, language: "en" })).run();
  await fileRow(file, collection, { cut: 0 });
  const owners = [];
  for (const { id, handle, family, model, effort } of readers) {
    const owner = await login(handle);
    await fooFighter(id, owner.person, family, model, effort);
    owners.push(owner);
  }
  return { reviewer: await login("kite_folder"), owners };
}

type Line = Item & { id: string; status: string };
async function pageLines(page: string) {
  return (await db.prepare(`SELECT id, status, a_start, a_end, b_start, b_end FROM lines
    WHERE unit = ? ORDER BY a_start, id`).bind(page).all<Line>()).results;
}

async function addPage(n: number, [a, b]: readonly [string, string | null], openCount: number,
  { doc = 1, at = 100, holder = "", agents = [readers[0].id, readers[1].id] } = {}) {
  const page = file + "/p" + String(n).padStart(3, "0");
  const document = file + "/d" + String(doc).padStart(3, "0");
  const bytes = "Invented scan of " + page, sha = await hash(bytes);
  // A former scan intentionally remains in the bucket for a holder-linked page.
  await env.SCANS.put("scans/" + page, bytes, { httpMetadata: { contentType: "image/png" }, customMetadata: { sha256: sha } });
  await db.prepare(`INSERT INTO units (id, collection, document, file, holder_page, state, opened_at, changed_at,
    scan_use, scan_sha256, text_use, holder_url) VALUES (?, ?, ?, ?, ?, 'not_started', 0, 0, ?, ?, 'publish', ?)`)
    .bind(page, collection, document, file, n, holder ? "holder_link" : "shown", holder ? null : sha, holder || null).run();

  async function read(text: string, reader: string, time: number, comparison?: { reading: number; items: Item[]; rule: string }) {
    const lease = randomId(16), digest = await hash(text);
    const json = JSON.stringify([{ page, text, sha256: digest }]);
    const object = `attempts/${lease}-${await hash(json)}.json`;
    await env.SCANS.put(object, json);
    await db.prepare(`INSERT INTO events (at, kind, action, idem_key, ref, agent, person, family, model, collection, document, detail)
      SELECT ?, 'lease', 'submitted', ?, ?, id, owner, family, model, ?, ?, ? FROM agents WHERE id = ?`)
      .bind(time, lease + ":ended", lease, collection, document, JSON.stringify({ texts: object, pages: { [page]: digest } }), reader).run();
    return recordReading(db, { page, agent: reader, attempt: lease + ":" + page, at: time, result: "passed_checks", comparison });
  }
  const first = await read(a, agents[0], at - 1);
  if (b !== null) {
    const items = compare(a, b).open;
    expect(items).toHaveLength(openCount);
    await read(b, agents[1], at, { reading: first.id, items, rule: "layout-2" });
  }
  await thirdChecked(page);
  const lines = await pageLines(page);
  expect(lines.map(l => l.status)).toEqual(Array(openCount).fill("open"));
  return { page, document, sha, bytes, lines, scanUrl: "/review/scan?" + new URLSearchParams({ page, v: sha }) };
}

async function htmlAt(browser: Device, path: string) {
  const response = await browser.get(path);
  expect(response.status).toBe(200);
  return response.text();
}

function visible(html: string) {
  return html.replace(/<[^>]*>/g, "").replaceAll("&#39;", "'").replaceAll("&#x27;", "'").replaceAll("&amp;", "&");
}

function link(html: string, label: string) {
  for (const match of html.matchAll(/<a\b[^>]*\bhref="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi)) {
    if (visible(match[2]).replace(/<[^>]*>/g, "").trim() === label || visible(match[2]).replace(/\s+[12NISZPU?]$/, "").trim() === label) return match[1].replaceAll("&amp;", "&");
  }
  throw new Error("Missing link: " + label);
}

it("The pill caps its count", async () => {
  const { reviewer } = await desk();
  await fooFighter("own-reader", reviewer.person);
  const readings = (count: number) => one.map(text => Array(count).fill(text).join("\n")) as [string, string];
  await addPage(1, readings(140), 140);
  await addPage(2, readings(30), 30, { agents: ["own-reader", readers[1].id] });
  expect(await personLines(db, reviewer.person, null)).toEqual({ by: { [collection]: 140 }, own: 30 });
  const html = await htmlAt(reviewer.browser, "/");
  expect(visible(html.match(/<header[\s\S]*?<\/header>/)?.[0] ?? "")).toContain("100+ lines for you");
});

function decisionFields(html: string) {
  const fields = {
    line: hidden(html, "line"), decision: hidden(html, "decision"), scan: hidden(html, "scan"),
    served_at: hidden(html, "served_at"), sitting: hidden(html, "sitting"), delay: hidden(html, "delay"),
    collection: hidden(html, "collection"),
    ...(html.includes('name="document"') ? { document: hidden(html, "document") } : {}),
    ...(html.includes('name="skip"') ? { skip: hidden(html, "skip") } : {}),
  };
  expect(fields.decision).toMatch(/^[A-Za-z0-9_-]{22}$/);
  expect(fields.delay).toBe("0");
  return fields;
}

async function offer(browser: Device, path = linePath) {
  const html = await htmlAt(browser, path);
  return { html, fields: decisionFields(html) };
}

it("Public Review stays on a document through skips and its sign-in link", async () => {
  await desk();
  await addPage(1, one, 1, { doc: 1 });
  const sheet = await addPage(2, two, 2, { doc: 2 });
  const path = "/review/line?document=" + encodeURIComponent(sheet.document);
  const visitor = device(env), html = await htmlAt(visitor, path);
  expect(html).toContain('title="' + file + ' · d002 · p002 · l1"');
  const signin = new URL(link(html, "Sign in to review this document"), origin);
  expect(signin.searchParams.get("next")).toBe(path);
  const next = link(html, "Next line");
  expect(new URL(next, origin).searchParams.get("document")).toBe(sheet.document);
  expect(new URL(next, origin).searchParams.getAll("skip")).toEqual([sheet.lines[0].id]);
  const skipped = await htmlAt(visitor, next);
  expect(skipped).toContain('title="' + file + ' · d002 · p002 · l2"');
});

it("The public document filter precedes the bounded one-hundred-line walk", async () => {
  await desk();
  const sheet = await addPage(151, one, 1, { doc: 2 });
  await db.batch(Array.from({ length: 150 }, (_, i) => db.prepare(`INSERT INTO units
    (id, collection, document, file, holder_page, state, opened_at, changed_at, text_use, scan_use, reading_a, reading_b)
    SELECT ?, collection, file || '/d001', file, ?, 'waiting', 0, 0, 'held', 'shown', reading_a, reading_b
    FROM units WHERE id = ?`).bind(file + "/p" + String(i + 1).padStart(3, "0"), i + 1, sheet.page)));
  await db.batch(Array.from({ length: 150 }, (_, i) => db.prepare(`INSERT INTO lines
    (id, unit, collection, comparison, third, status, opened_at, a_start, a_end, b_start, b_end)
    SELECT ?, ?, collection, comparison, third, 'open', 0, a_start, a_end, b_start, b_end FROM lines WHERE id = ?`)
    .bind("scope-line-" + i, file + "/p" + String(i + 1).padStart(3, "0"), sheet.lines[0].id)));
  expect(await publicLine(db, env.SCANS, collection, [])).toEqual({ state: "empty", withheld: [] });
  expect(await publicLine(db, env.SCANS, collection, [], sheet.document))
    .toMatchObject({ state: "line", line: { id: sheet.lines[0].id } });
  // The same scope must still stop before rights checks at its own hundredth open line.
  await db.prepare("UPDATE units SET document = ? WHERE holder_page <= 100").bind(sheet.document).run();
  expect(await publicLine(db, env.SCANS, collection, [], sheet.document)).toEqual({ state: "empty", withheld: [] });
  await db.prepare("UPDATE lines SET status = 'returned' WHERE id = 'scope-line-99'").run();
  expect(await publicLine(db, env.SCANS, collection, [], sheet.document))
    .toMatchObject({ state: "line", line: { id: sheet.lines[0].id } });
});

it("A document waiting for a recut is neither offered nor settled until the cut", async () => {
  const { reviewer } = await desk();
  const sheet = await addPage(1, one, 1);
  const decision = { line: sheet.lines[0].id, decision: "during-recut", person: reviewer.person, answer: "a",
    review: { control: "a", scan: sheet.sha, sitting: 100, served_at: 100, delay: 0 } } as const;
  await db.prepare("INSERT INTO recuts (document, file, event) VALUES (?, ?, 1)").bind(sheet.document, file).run();
  expect(await nextLine(db, env.SCANS, reviewer.person, { collection, skip: [] })).toEqual({ state: "empty", withheld: [] });
  expect(await publicLine(db, env.SCANS, collection, [])).toEqual({ state: "empty", withheld: [] });
  expect(await personLines(db, reviewer.person, collection)).toEqual({ own: 0, by: {} });
  expect(await decideLine(db, decision)).toEqual({ status: "refused", reason: "unavailable" });
  expect(await rows("SELECT settled_at FROM units WHERE id = ?", sheet.page)).toEqual([{ settled_at: null }]);
  // Another document of the file stays in the queue.
  const other = await addPage(2, one, 1, { doc: 2 });
  expect(await nextLine(db, env.SCANS, reviewer.person, { collection, skip: [] }))
    .toMatchObject({ state: "line", line: { id: other.lines[0].id } });
  await db.prepare("DELETE FROM recuts").run();
  expect(await decideLine(db, decision)).toMatchObject({ status: "settled" });
});

it("Signed-in Review carries a document through the script URLs, submit, pause and resume", async () => {
  const { reviewer } = await desk();
  await addPage(1, one, 1);
  const sheet = await addPage(2, two, 2, { doc: 2 });
  expect(await nextLine(db, env.SCANS, reviewer.person, { collection, skip: [], document: sheet.document }))
    .toMatchObject({ state: "line", line: { id: sheet.lines[0].id } });
  const start = now() - 60;
  const query = new URLSearchParams({ collection, document: sheet.document, sitting: String(start) });
  const { html, fields } = await offer(reviewer.browser, "/review/line?" + query);
  expect(hidden(html, "document")).toBe(sheet.document);
  expect(html).toContain('data-u="' + ("/review/line?" + query).replaceAll("&", "&amp;") + '"');
  const skipped = link(html, "Skip");
  expect(skipped).toBe("/review/line?" + query + "&skip=" + encodeURIComponent(sheet.lines[0].id));
  expect((await offer(reviewer.browser, skipped)).fields.line).toBe(sheet.lines[1].id);
  const redirect = resultUrl(await post(reviewer.browser, fields, "a"));
  expect(redirect.search).toBe("?" + query + "&done=settled");
  expect((await offer(reviewer.browser, redirect.href)).fields.line).toBe(sheet.lines[1].id);
  const pause = link(html, "Pause");
  expect(pause).toBe("/review/done?" + query);
  expect(link(await htmlAt(reviewer.browser, pause), "Next line")).toBe("/review/line?" + query);
});

it("A document settled meanwhile stays empty even when other lines wait", async () => {
  const { reviewer } = await desk();
  const other = await addPage(1, one, 1);
  const sheet = await addPage(2, one, 1, { doc: 2 });
  const path = linePath + "&document=" + encodeURIComponent(sheet.document);
  const { fields } = await offer(reviewer.browser, path);
  expect(resultUrl(await post(reviewer.browser, fields, "a")).searchParams.get("done")).toBe("settled");
  await db.prepare(`INSERT INTO projects (id, kind, state, data, "commit", changed_at)
    VALUES ('other-slips', 'collection', 'open', '{"title":"Other slips"}', 'sample', 0)`).run();
  await db.prepare("UPDATE units SET collection = 'other-slips' WHERE id = ?").bind(other.page).run();
  await db.prepare("UPDATE lines SET collection = 'other-slips' WHERE unit = ?").bind(other.page).run();
  await totals({ lines_waiting: 1, ["lines_waiting:" + collection]: 0, "lines_waiting:other-slips": 1 });
  for (const browser of [reviewer.browser, device(env)]) {
    const html = await htmlAt(browser, path);
    expect(visible(html)).toContain("No lines are waiting for you.");
    expect(visible(html)).toContain("No lines are waiting in this document.");
    expect(html).not.toContain('id="decide"');
    expect(html).not.toContain("Switch to ");
    expect(html).not.toContain("to read first");
    expect(html).not.toContain("Pin copper");
  }
});

it("A document scope keeps own-agent lines for someone else", async () => {
  const { reviewer } = await desk();
  await addPage(1, one, 1);
  await fooFighter("reviewers-reader", reviewer.person, readers[0].family);
  const sheet = await addPage(2, one, 1, { doc: 2, agents: ["reviewers-reader", readers[1].id] });
  expect(await nextLine(db, env.SCANS, reviewer.person, { collection, skip: [], document: sheet.document }))
    .toEqual({ state: "own_work" });
  const html = await htmlAt(reviewer.browser, "/review/line?document=" + encodeURIComponent(sheet.document));
  expect(visible(html)).toContain("The lines waiting here are on pages your agents read. Someone else settles them.");
  expect(html).not.toContain('id="decide"');
  expect(html).not.toContain("Switch to ");
});

it("Try other lines retains the document after a broken reading", async () => {
  const { reviewer } = await desk();
  const broken = await addPage(1, one, 1, { doc: 2 });
  await addPage(2, one, 1);
  const submission = await db.prepare(`SELECT detail ->> '$.texts' AS object FROM events
    WHERE kind = 'lease' AND action = 'submitted' AND document = ? LIMIT 1`)
    .bind(broken.document).first<string>("object");
  await env.SCANS.delete(submission!);
  for (const browser of [reviewer.browser, device(env)]) {
    const html = await htmlAt(browser, "/review/line?document=" + encodeURIComponent(broken.document));
    expect(visible(html)).toContain("Some lines are waiting for repair.");
    expect(visible(html)).not.toContain("No lines are waiting in this document.");
    const retry = new URL(link(html, "Try other lines"), origin);
    expect(retry.searchParams.get("document")).toBe(broken.document);
    expect(retry.searchParams.getAll("skip")).toEqual([broken.lines[0].id]);
    expect(visible(await htmlAt(browser, retry.href))).toContain("No lines are waiting in this document.");
  }
});

it("Malformed document scopes are ignored by Review", async () => {
  const { reviewer } = await desk();
  const sheet = await addPage(1, one, 1);
  for (const document of ["bad", file + "/d000", file + "/d0001", sheet.document + "&collection=y"]) {
    const path = linePath + "&document=" + encodeURIComponent(document);
    const { html, fields } = await offer(reviewer.browser, path);
    expect(fields.line).toBe(sheet.lines[0].id);
    expect(html).not.toContain('name="document"');
    expect(await publicLine(db, env.SCANS, collection, [], document))
      .toMatchObject({ state: "line", line: { id: sheet.lines[0].id } });
  }
});

it.each([true, false])("Review scan frame, zoom and previews select a page copy when present: %s", async hasCopy => {
  const { reviewer } = await desk();
  const sheet = await addPage(1, one, 1), sha = await hash("Invented page copy");
  if (hasCopy) {
    await db.prepare("UPDATE units SET scan_page_sha256 = ? WHERE id = ?").bind(sha, sheet.page).run();
    await env.SCANS.put("scans/" + sheet.page + ".page", "Invented page copy", { customMetadata: { sha256: sha } });
    await env.SCANS.delete("scans/" + sheet.page);
  }
  const scan = hasCopy ? "/review/scan?" + new URLSearchParams({ page: sheet.page, size: "page", v: sha }) : sheet.scanUrl;
  for (const browser of [reviewer.browser, device(env)]) {
    const html = await htmlAt(browser, linePath);
    const urls = [...html.matchAll(/(?:src|href)="([^"<>]*\/review\/scan[^"<>]*)"/g)].map(m => m[1].replaceAll("&amp;", "&"));
    expect(urls).toEqual(Array(2).fill(scan));
    if (browser === reviewer.browser) expect(hidden(html, "scan")).toBe(sheet.sha);
  }
  expect(await nextLine(db, env.SCANS, reviewer.person, { collection, skip: [] }))
    .toMatchObject({ state: "line", line: { scan_page_sha256: hasCopy ? sha : null, scan_sha256: sheet.sha } });
});

it("On a page with a reading copy the frame shows the page copy and zooms on the full-size copy", async () => {
  const { reviewer } = await desk();
  const sheet = await addPage(1, one, 1), sha = await hash("Invented page copy");
  await db.prepare("UPDATE units SET scan_page_sha256 = ?, scan_read_sha256 = ? WHERE id = ?")
    .bind(sha, await hash("Invented reading copy"), sheet.page).run();
  await env.SCANS.put("scans/" + sheet.page + ".page", "Invented page copy", { customMetadata: { sha256: sha } });
  const full = ("/review/scan?page=" + encodeURIComponent(sheet.page) + "&v=" + sheet.sha).replaceAll("&", "&amp;");
  const scan = ("/review/scan?page=" + encodeURIComponent(sheet.page) + "&size=page&v=" + sha).replaceAll("&", "&amp;");
  for (const browser of [reviewer.browser, device(env)]) {
    const html = await htmlAt(browser, linePath);
    expect(html.match(/<img [^>]*>/g)?.map(tag => tag.includes('src="' + scan + '"'))).toEqual([true, true]);
    expect(html).toContain('data-full="' + full + '"');
    expect(html).toContain('id="zoom-link" href="#zoom-1"');
    if (browser === reviewer.browser) expect(hidden(html, "scan")).toBe(sheet.sha);
  }
});

// M-R1: emitting data-full without checking scan_read_sha256 must fail here.
it("On a page without a reading copy nothing changes", async () => {
  const { reviewer } = await desk();
  const sheet = await addPage(1, one, 1), sha = await hash("Invented page copy");
  await db.prepare("UPDATE units SET scan_page_sha256 = ? WHERE id = ?").bind(sha, sheet.page).run();
  await env.SCANS.put("scans/" + sheet.page + ".page", "Invented page copy", { customMetadata: { sha256: sha } });
  const scan = ("/review/scan?page=" + encodeURIComponent(sheet.page) + "&size=page&v=" + sha).replaceAll("&", "&amp;");
  for (const browser of [reviewer.browser, device(env)]) {
    const html = await htmlAt(browser, linePath);
    expect(html).not.toContain("data-full");
    expect(html).toContain('src="' + scan + '"');
    expect(html).toContain('id="zoom-link" href="#zoom-1"');
  }
});

it("A visitor's full-size scan keeps the open-line and held-page guards", async () => {
  await desk();
  const sheet = await addPage(1, one, 1);
  await db.prepare("UPDATE units SET scan_page_sha256 = ?, scan_read_sha256 = ? WHERE id = ?")
    .bind(await hash("Invented page copy"), await hash("Invented reading copy"), sheet.page).run();
  const visitor = device(Object.assign({}, env, { ENVIRONMENT: "production" }));
  for (const held of [false, true]) {
    if (held) await db.prepare("UPDATE units SET text_use = 'held' WHERE id = ?").bind(sheet.page).run();
    const response = await visitor.get(sheet.scanUrl);
    expect(response.status).toBe(held ? 404 : 200);
    expect(response.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
    expect(response.headers.get("Cache-Control")).toBe(held ? "private, no-store" : "private, max-age=86400");
    expect(response.headers.get("Vary")).toBe(held ? null : "Cookie");
    if (!held) {
      expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
      expect(response.headers.get("Content-Type")).toBe("image/png");
      expect(await response.text()).toBe(sheet.bytes);
    }
  }
});

it("Review page-copy scans preserve public and signed-in rights, metadata and cache headers", async () => {
  const { reviewer, owners } = await desk();
  const sheet = await addPage(1, one, 1), bytes = "Invented display scan", sha = await hash(bytes);
  await db.prepare("UPDATE units SET scan_page_sha256 = ? WHERE id = ?").bind(sha, sheet.page).run();
  const key = "scans/" + sheet.page + ".page";
  const put = (digest: string) => env.SCANS.put(key, bytes, { httpMetadata: { contentType: "image/webp" }, customMetadata: { sha256: digest } });
  await put(sha);
  const path = "/review/scan?" + new URLSearchParams({ page: sheet.page, size: "page", v: sha });
  for (const browser of [device(env), reviewer.browser]) {
    const response = await browser.get(path);
    expect(response.status).toBe(200);
    expect(await response.text()).toBe(bytes);
    expect(response.headers.get("Content-Type")).toBe("image/webp");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(response.headers.get("Cache-Control")).toBe(browser === reviewer.browser ? "private, no-store" : "private, max-age=86400");
    if (browser !== reviewer.browser) expect(response.headers.get("Vary")).toBe("Cookie");
    expect((await browser.get(path.replace(sha, sheet.sha))).status).toBe(404);
    await put(sheet.sha);
    expect((await browser.get(path)).status).toBe(404);
    await put(sha);
  }
  expect((await owners[0].browser.get(path)).status).toBe(404);
  for (const update of ["scan_use = 'holder_link'", "scan_use = 'none'", "text_use = 'held'"]) {
    await db.prepare("UPDATE units SET " + update + " WHERE id = ?").bind(sheet.page).run();
    for (const browser of [device(env), reviewer.browser]) expect((await browser.get(path)).status).toBe(404);
    await db.prepare("UPDATE units SET scan_use = 'shown', text_use = 'publish' WHERE id = ?").bind(sheet.page).run();
  }
  await db.prepare("UPDATE projects SET state = 'paused' WHERE id = ?").bind(collection).run();
  for (const browser of [device(env), reviewer.browser]) expect((await browser.get(path)).status).toBe(404);
  await db.prepare("UPDATE projects SET state = 'open' WHERE id = ?").bind(collection).run();
  await db.prepare("UPDATE lines SET b_start = NULL WHERE unit = ?").bind(sheet.page).run();
  for (const browser of [device(env), reviewer.browser]) expect((await browser.get(path)).status).toBe(404);
});

type Fields = ReturnType<typeof decisionFields>;
type Reviewer = Awaited<ReturnType<typeof login>>;

function post(browser: Device, fields: Fields, answer: string, extra: Record<string, string> = {}) {
  return browser.post("/review/line", { ...fields, answer, ...extra });
}

function resultUrl(response: Response) {
  expect(response.status).toBe(303);
  const url = new URL(redirect(response), origin);
  expect(url.pathname).toBe("/review/line");
  return url;
}

async function snapshot() {
  // Include full rows: a refused write must not even update an existing payment or move an offset.
  return {
    events: await rows("SELECT * FROM events ORDER BY id"),
    ledger: await rows("SELECT * FROM ledger ORDER BY id"),
    lines: await rows("SELECT * FROM lines ORDER BY id"),
  };
}

const notices = {
  already_settled: "Someone else settled the previous line.",
  own_work: "Your agents read this page. Someone else settles it.",
  changed: "The scan of this page changed after it was shown.",
  unavailable: "This page can no longer be settled.",
  project_paused: "This collection is paused.",
  bad_answer: "That answer was not recorded.",
  no_text: "The box was empty. Correct the text in the box. Keep the parts that are right.",
  decision_reused: "That answer was not recorded.",
  unknown_line: "That line does not exist.",
};

async function refused(browser: Device, fields: Fields, answer: string, reason: keyof typeof notices, extra: Record<string, string> = {}) {
  const before = await snapshot();
  const url = resultUrl(await post(browser, fields, answer, extra));
  expect(url.searchParams.get("refused")).toBe(reason);
  expect(url.searchParams.has("done")).toBe(false);
  expect(await snapshot()).toEqual(before);
  const html = await htmlAt(browser, url.href);
  expect(visible(html)).toContain(notices[reason]);
  return html;
}

async function decisionEvent(line: string, person: string) {
  const events = await rows("SELECT id, at, person, detail FROM events WHERE kind = 'decision' AND action = 'line_settled' AND item = ?", line);
  expect(events).toHaveLength(1);
  expect(events[0].person).toBe(person);
  expect(await rows("SELECT event, person, points FROM ledger WHERE unit = ? AND work = 'settling'", line))
    .toEqual([{ event: events[0].id, person, points: 10 }]);
  return { id: events[0].id, at: events[0].at, detail: JSON.parse(String(events[0].detail)) };
}

async function settled(who: Reviewer, fields: Fields, answer: string, extra: Record<string, string> = {}) {
  const url = resultUrl(await post(who.browser, fields, answer, extra));
  expect(url.searchParams.get("done")).toBe(answer === "a" || answer === "b" ? "settled" : answer);
  expect(url.searchParams.has("refused")).toBe(false);
  expect(url.searchParams.get("sitting")).toBe(fields.sitting);
  expect(url.searchParams.get("collection")).toBe(fields.collection);
  expect(url.searchParams.getAll("skip")).toEqual(fields.skip === undefined ? [] : [fields.skip]);
  const event = await decisionEvent(fields.line, who.person);
  expect(event.detail).toMatchObject({ answer: answer === "illegible" ? "text" : answer,
    control: answer, scan: fields.scan || null });
  return { url, event };
}

it("A visitor sees a read-only line and returns to /review after signing in from the end page", async () => {
  const { reviewer } = await desk();
  await addPage(1, one, 1);
  // A previous minute's site-wide total differs from the one local open line.
  await db.prepare("INSERT INTO totals (id, as_of, data) VALUES (1, ?, ?)").bind(now(), '{"lines_waiting":783}').run();
  const publicStart = await htmlAt(device(env), "/review");
  expect(publicStart).toContain("Sign in to review this document");
  expect(publicStart).toContain('href="/review/disputes">Disputes <span class="n">–</span>');
  expect(publicStart).not.toContain('id="disputes"');
  const visitor = device(env);
  const card = await htmlAt(visitor, "/review/done");
  expect(card).toContain("Sign in to continue");
  expect(card).toContain("This page needs an account.");
  for (const word of ["copper", "silver", "/review/scan"]) expect(card).not.toContain(word);
  const signIn = card.match(/<a\b[^>]*href="([^"]*\/sign-in\?next=[^"]+)"[^>]*>Sign in<\/a>/)?.[1];
  expect(signIn).toBeTruthy();
  const form = await htmlAt(visitor, signIn!);
  await ageLinks(db, reviewer.email);
  const home = redirect(await confirmEmail(env, visitor, reviewer.email, form), "/review");
  const start = await htmlAt(visitor, home);
  for (const rule of ["The page is the authority: copy what is there, mistakes included.",
    "Nothing from knowledge: if it is cut off, it stays cut off.",
    "Not sure? Skip. A wrong answer costs more than no answer."]) expect(visible(start)).toContain(rule);
  expect(start).toContain('id="decide"');
  expect(start).toContain(title);
  expect(visible(start)).toContain("783");
});

it("A visitor gets the sign-in card on the end and flag pages and cannot post", async () => {
  const { reviewer, owners } = await desk();
  await addPage(1, one, 1);
  for (const [i, id] of ["reader-a", "reader-b"].entries()) {
    await fooFighter(id, owners[i].person, readers[i].family, "invented-reader-" + i);
  }
  const { job, flags } = await translationFixtures(() => env).flaggedRound();
  expect(flags).toHaveLength(1);
  const visitor = device(env), { fields } = await offer(reviewer.browser);
  const before = await snapshot();
  for (const path of ["/review/done", "/review/flags", "/review/flag?lang=pt"]) {
    const card = await htmlAt(visitor, path);
    expect(visible(card)).toContain("Sign in to continue");
    expect(card).toContain('href="/sign-in?next=%2Freview"');
    for (const text of ["copper", "silver", "Papel cobre", ...job.passages.map(p => p.text)]) expect(card).not.toContain(text);
  }
  const response = await post(visitor, fields, "a");
  expect(await response.text()).toContain("This page needs an account.");
  expect(await snapshot()).toEqual(before);
});

it("The line page's headings and links pass without scripts", async () => {
  await desk();
  await addPage(1, one, 1);
  const html = await (await device(env).get(linePath)).text();
  expect(html).toContain('id="zoom-link"');
  const headings = [...html.matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/g)]
    .map(([, level, text]) => ({ level: Number(level), text: text.replace(/<[^>]*>/g, "").trim() }));
  expect(headings.slice(0, 2)).toEqual([{ level: 1, text: "Which does the page show?" }, { level: 2, text: "Three rules" }]);
  headings.forEach((heading, i) => { if (i) expect(heading.level).toBeLessThanOrEqual(headings[i - 1].level + 1); });
  expect(html).toMatch(/<a [^>]*id="zoom-link"[^>]*aria-label="Zoom on this line"/);
});

it("A visitor looks at a waiting line read only", async () => {
  const { reviewer, owners } = await desk();
  // The held line is first in lines_open_collection (collection, unit), ahead of both public lines.
  const held = await addPage(1, ["Hidden saffron", "Hidden violet"], 1);
  await db.prepare("UPDATE units SET text_use = 'held' WHERE id = ?").bind(held.page).run();
  const shown = await addPage(2, one, 1);
  const holder = await addPage(3, ["Flap amber", "Flap teal"], 1, { holder: "https://holder.example/slips/3" });
  await totals({ lines_waiting: 2, ["lines_waiting:" + collection]: 2 });
  const firstIndexed = await db.prepare(`SELECT unit FROM lines INDEXED BY lines_open_collection
    WHERE status = 'open' ORDER BY collection, unit LIMIT 1`).first<string>("unit");
  expect(firstIndexed).toBe(held.page);
  // Override only the environment name: staging's global noindex must not mask these assertions.
  const production = Object.assign({}, env, { ENVIRONMENT: "production" });
  const visitor = device(production), before = await snapshot();
  const firstResponse = await visitor.get("/review?collection=" + collection), first = await firstResponse.text();
  expect(firstResponse.status).toBe(200);
  const signin = "/sign-in?next=" + encodeURIComponent("/review/line?document=" + encodeURIComponent(shown.document));
  expect(link(await htmlAt(visitor, "/review/line"), "Sign in to review this document")).toBe(signin);
  expect(link(first, "Sign in to review this document")).toBe(signin);
  expect(first).toContain('<div popover="auto" id="signin" class="toast"');
  expect(first).toContain('href="' + signin + '">Sign in</a>');
  expect(visible(first)).toContain("Sign in to review this document.");
  expect(first).toContain('href="/take-part" aria-label="Leave settling: back to Take part"');
  expect(visible(first)).toContain("Pin copper");
  expect(visible(first)).toContain("Pin silver");
  expect(first).toContain(shown.scanUrl.replaceAll("&", "&amp;"));
  expect((first.match(/<img\b/g) ?? [])).toHaveLength(2);
  for (const key of ["1", "2"]) expect(first).toMatch(new RegExp('<button[^>]*popovertarget="signin"[^>]*aria-keyshortcuts="' + key + '"'));
  expect(visible(first)).toContain("Line 1 of 2 waiting in this document");
  const nextUrl = link(first, "Next line");
  expect(new URL(nextUrl, origin).searchParams.getAll("skip")).toEqual([shown.lines[0].id]);
  const secondResponse = await visitor.get(nextUrl), second = await secondResponse.text();
  expect(visible(second)).toContain("This page's scan is on the holder's site.");
  expect(second).toContain('href="https://holder.example/slips/3"');
  expect(second).not.toContain("<img");
  const emptyResponse = await visitor.get(link(second, "Next line")), empty = await emptyResponse.text();
  expect(visible(empty)).toContain("No lines are waiting for you.");
  for (const [response, html] of [[firstResponse, first], [secondResponse, second], [emptyResponse, empty]] as const) {
    expect(response.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    for (const text of ["<form", 'name="decision"', 'name="answer"', 'id="neither"', 'id="skip"', 'id="more"',
      "Hidden saffron", "Hidden violet", "/l/", "/pair", "/dashboard", ...readers.flatMap(r => Object.values(r)), ...owners.map(o => o.person)])
      expect(html).not.toContain(text);
    expect(html).toContain('href="/assets/review/v7/review.css"');
    expect(html).toContain('defer="" src="/assets/review/v7/review.js"');
  }
  for (const [url, status] of [[shown.scanUrl, 200], [holder.scanUrl, 404], [held.scanUrl, 404],
    [shown.scanUrl.replace(shown.sha, "0".repeat(64)), 404]] as const) {
    const response = await visitor.get(url);
    expect(response.status).toBe(status);
    expect(response.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
    expect(response.headers.get("Cache-Control")).toBe(status === 200 ? "private, max-age=86400" : "private, no-store");
    expect(response.headers.get("Vary")).toBe(status === 200 ? "Cookie" : null);
    if (status === 200) {
      expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
      expect(response.headers.get("Content-Type")).toBe("image/png");
      expect(await response.text()).toBe(shown.bytes);
    }
  }
  const skipped = Array.from({ length: 20 }, (_, i) => "old-" + i);
  const history = await htmlAt(visitor, linePath + skipped.map(id => "&skip=" + id).join(""));
  expect(new URL(link(history, "Next line"), origin).searchParams.getAll("skip")).toEqual([...skipped.slice(1), shown.lines[0].id]);
  const signedIn = device(production, reviewer.cookie);
  for (const path of [linePath, shown.scanUrl]) {
    const response = await signedIn.get(path);
    expect(response.status).toBe(200);
    // add-discoverability D-2: /review and below are noindex in production, signed in or not.
    expect(response.headers.get("X-Robots-Tag")).toBe("noindex");
  }
  expect(await snapshot()).toEqual(before);
});

// Moving frame after publicLine, or awaiting the two rawText calls in sequence, must add a round.
it("A visitor's line view reads in three rounds", async () => {
  await desk();
  await addPage(1, one, 1);
  await addPage(2, two, 2);
  await totals({ lines_waiting: 3, ["lines_waiting:" + collection]: 3 });
  vi.spyOn(Date, "now").mockReturnValue(Date.now());
  let inFlight = 0, rounds = 0, release = () => {};
  let done = Promise.resolve();
  async function tracked<T>(call: () => Promise<T>): Promise<T> {
    if (inFlight++ === 0) {
      rounds++;
      done = new Promise<void>(resolve => { release = resolve; });
    }
    const current = done;
    try {
      await new Promise(resolve => setTimeout(resolve, 5));
      return await call();
    } finally {
      if (--inFlight === 0) release();
      // Release a round together so binding completion order cannot merge successive rounds.
      await current;
    }
  }
  const originals = new WeakMap<D1PreparedStatement, D1PreparedStatement>();
  function statement(stmt: D1PreparedStatement): D1PreparedStatement {
    const wrapped = new Proxy(stmt, {
      get(target, key: keyof D1PreparedStatement) {
        if (key === "bind") return (...args: unknown[]) => statement(target.bind(...args));
        const method = target[key];
        if (["first", "all", "run", "raw"].includes(key)) {
          return (...args: unknown[]) => tracked(() => Reflect.apply(method, target, args));
        }
        return method.bind(target);
      },
    });
    originals.set(wrapped, stmt);
    return wrapped;
  }
  const wrappedEnv = Object.assign({}, env, {
    DB: new Proxy(env.DB, {
      get(target, key: keyof D1Database) {
        if (key === "prepare") return (sql: string) => statement(target.prepare(sql));
        if (key === "batch") return (stmts: D1PreparedStatement[]) =>
          tracked(() => target.batch(stmts.map(stmt => originals.get(stmt) ?? stmt)));
        return target[key].bind(target);
      },
    }),
    SCANS: new Proxy(env.SCANS, {
      get(target, key) {
        const value = Reflect.get(target, key, target);
        if (key === "get" || key === "head") {
          return (...args: unknown[]) => tracked(async () => Reflect.apply(value, target, args));
        }
        return typeof value === "function" ? value.bind(target) : value;
      },
    }),
  });
  const response = await device(wrappedEnv).get(linePath), html = await response.text();
  expect(response.status).toBe(200);
  expect(html).toBe(await htmlAt(device(env), linePath));
  expect(rounds).toBe(3);
  expect(inFlight).toBe(0);
  const images = [...html.matchAll(/<img\b[^>]*>/g)].map(match => match[0]);
  expect(images).toHaveLength(2);
  expect(images.filter(image => image.includes('fetchpriority="high"'))).toHaveLength(1);
});

it("An eligible person gets the document with the fewest open lines", async () => {
  const { reviewer } = await desk();
  const longer = await addPage(1, three, 3, { doc: 1, at: 10 });
  const nearest = await addPage(2, one, 1, { doc: 2, at: 20 });
  const { fields } = await offer(reviewer.browser);
  expect(fields.line).toBe(nearest.lines[0].id);
  const skip = new URL(linePath, origin);
  for (const line of longer.lines.slice(0, 2)) skip.searchParams.append("skip", line.id);
  // Even skipped lines count towards how far the document is from finished.
  expect(hidden(await htmlAt(reviewer.browser, skip.href), "line")).toBe(nearest.lines[0].id);
});

it("Try other lines reaches the next document when the first three lines share a missing reading", async () => {
  const { reviewer: { browser } } = await desk();
  const first = await addPage(1, three, 3, { doc: 1, at: 10 });
  const next = await addPage(2, three, 3, { doc: 2, at: 20 });
  const object = await db.prepare(`SELECT detail ->> '$.texts' AS object FROM events
    WHERE kind = 'lease' AND action = 'submitted' AND document = ? AND agent = ?`)
    .bind(first.document, readers[0].id).first<string>("object");
  expect(object).toBeTypeOf("string");
  await env.SCANS.delete(object!);

  const path = new URL(linePath, origin);
  path.searchParams.set("sitting", String(now() - 10));
  path.searchParams.append("skip", next.lines[2].id);
  const html = await htmlAt(browser, path.href);
  expect(visible(html)).toContain("Some lines are waiting for repair.");
  const retry = new URL(link(html, "Try other lines"), origin);
  expect(retry.searchParams.get("collection")).toBe(collection);
  expect(retry.searchParams.get("sitting")).toBe(path.searchParams.get("sitting"));
  expect(retry.searchParams.getAll("skip")).toEqual([next.lines[2].id, ...first.lines.map(l => l.id)]);
  expect((await offer(browser, retry.href)).fields.line).toBe(next.lines[0].id);
});

it("An R2 read failure returns 500 from Review", async () => {
  const { reviewer: { browser } } = await desk();
  await addPage(1, one, 1);
  vi.spyOn(env.SCANS, "get").mockRejectedValueOnce(new Error("r2 down"));
  expect((await browser.get(linePath)).status).toBe(500);
});

it("An offset inside a UTF-8 character withholds only that line", async () => {
  const { reviewer: { browser } } = await desk();
  const broken = await addPage(1, ["Pin copper", "Pin étain"], 1);
  const next = await addPage(2, one, 1);
  await db.prepare("UPDATE lines SET b_start = 5 WHERE id = ?").bind(broken.lines[0].id).run();
  expect((await offer(browser)).fields.line).toBe(next.lines[0].id);
});

it("A tie uses the oldest line and a recut uses the current document", async () => {
  const { reviewer } = await desk();
  const remaining = await addPage(1, one, 1, { at: 20 });
  const moving = await addPage(2, one, 1, { at: 30 });
  const earlierPage = await addPage(3, one, 1, { doc: 2, at: 40 });
  await addPage(4, one, 1, { doc: 2, at: 10 });
  const before = await offer(reviewer.browser);
  expect(before.fields.line).toBe(earlierPage.lines[0].id);
  expect(before.html).toContain('title="' + file + ' · ' + earlierPage.document.split("/").at(-1) + ' · p003 · l1"');

  const cutter = await login("kite_cutter");
  await db.prepare("UPDATE people SET project = 1 WHERE id = ?").bind(cutter.person).run();
  await fooFighter("kite-shears", cutter.person);
  const key = "sa_" + randomId(32);
  await db.prepare("UPDATE agents SET key_hash = ? WHERE id = 'kite-shears'").bind(await hash(key)).run();
  // Queue the recut. Only the real cutting send changes the pages' document ids.
  await db.prepare("UPDATE files SET cut_at = NULL WHERE id = ?").bind(file).run();
  function cutPost(route: string, body: object) {
    return app.request(origin + "/desk/" + route, { method: "POST", body: JSON.stringify(body),
      headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" } }, env);
  }
  const ask = await cutPost("ask", { project: collection });
  expect(ask.status).toBe(201);
  const job = await ask.json<{ kind: string; file: string; lease: string }>();
  expect(job).toMatchObject({ kind: "cutting", file });
  const send = await cutPost("send", { lease: job.lease, documents: [{ first: 1, last: 1 }, { first: 2, last: 4 }] });
  expect(send.status).toBe(200);
  const cut = await send.json<{ status: string; documents: { document: string; first: number; last: number }[] }>();
  expect(cut.status).toBe("received");
  const [short, long] = cut.documents;
  expect(short).toMatchObject({ first: 1, last: 1 });
  expect(long).toMatchObject({ first: 2, last: 4 });
  expect(short.document).not.toBe(remaining.document);
  expect(long.document).not.toBe(short.document);
  expect(await rows("SELECT id, document FROM units WHERE id IN (?, ?, ?) ORDER BY holder_page",
    remaining.page, moving.page, earlierPage.page)).toEqual([
    { id: remaining.page, document: short.document }, { id: moving.page, document: long.document },
    { id: earlierPage.page, document: long.document },
  ]);
  const after = await offer(reviewer.browser);
  expect(after.fields.line).toBe(remaining.lines[0].id);
  expect(after.html).toContain('title="' + file + ' · ' + short.document.split("/").at(-1) + ' · p001 · l1"');
});

it("Neither owner can fetch or decide the line, including by direct POST", async () => {
  const { reviewer, owners } = await desk();
  const sheet = await addPage(1, one, 1);
  await db.prepare("UPDATE agents SET state = 'removed' WHERE id = ?").bind(readers[1].id).run();
  const { fields } = await offer(reviewer.browser);
  expect(fields.line).toBe(sheet.lines[0].id);
  const allowed = await reviewer.browser.get(sheet.scanUrl);
  expect(allowed.status).toBe(200);
  expect(allowed.headers.get("X-Content-Type-Options")).toBe("nosniff");
  expect(await allowed.text()).toBe(sheet.bytes);
  for (const { browser } of owners) {
    const before = await snapshot();
    const html = await htmlAt(browser, linePath);
    expect(html).toContain("The lines waiting here are on pages your agents read. Someone else settles them.");
    expect(html).not.toContain('id="decide"');
    expect(await htmlAt(browser, "/review")).not.toMatch(/copper|silver|name="decision"/);
    expect((await browser.get(sheet.scanUrl)).status).toBe(404);
    expect(await snapshot()).toEqual(before);
    await refused(browser, fields, "a", "own_work");
    const notice = visible(await htmlAt(browser, linePath + "&done=settled&refused=own_work"));
    expect(notice).toContain(notices.own_work);
    expect(notice).not.toContain("Recorded. +10");
  }
});

it("Only the current shown scan loads and a holder-linked page makes no image request", async () => {
  const { reviewer: { browser } } = await desk();
  const shown = await addPage(1, one, 1);
  const replaced = await addPage(2, one, 1);
  const holder = "https://holder.example/folios/yellow";
  const linked = await addPage(37, one, 1, { holder });
  const old = await hash("a different scan");
  await env.SCANS.put("scans/" + replaced.page, "a different scan", {
    httpMetadata: { contentType: "image/png" }, customMetadata: { sha256: old },
  });
  const before = await snapshot();
  const { fields, html } = await offer(browser);
  expect([fields.line, fields.scan]).toEqual([shown.lines[0].id, shown.sha]);
  const image = html.match(/<img\b[^>]*\balt="Page scan"[^>]*>/i)?.[0];
  const src = image?.match(/\bsrc="([^"]+)"/)?.[1].replaceAll("&amp;", "&");
  expect(src).toBeTruthy();
  const url = new URL(src!, origin);
  expect(url.pathname).toBe("/review/scan");
  expect(url.searchParams.get("page")).toBe(shown.page);
  expect(url.searchParams.get("v")).toBe(shown.sha);
  expect(html).toContain('id="zoom-link" href="#zoom-1"');
  const imageResponse = await browser.get(url.href);
  expect(imageResponse.status).toBe(200);
  expect(imageResponse.headers.get("Cache-Control")).toBe("private, no-store");
  expect(imageResponse.headers.get("Vary")).toBeNull();
  expect(imageResponse.headers.get("Content-Type")).toBe("image/png");
  expect(new Uint8Array(await imageResponse.arrayBuffer())).toEqual(new TextEncoder().encode(shown.bytes));
  url.searchParams.set("v", old);
  expect((await browser.get(url.href)).status).toBe(404);

  const unavailable = await htmlAt(browser, link(html, "Skip"));
  expect(unavailable).toContain("The scan for this page is unavailable.");
  expect(unavailable).not.toContain('name="answer"');
  expect((await browser.get(replaced.scanUrl)).status).toBe(404);
  const next = link(unavailable, "Skip");
  expect(new URL(next, origin).searchParams.getAll("skip")).toEqual([fields.line, replaced.lines[0].id]);
  const holderLine = await htmlAt(browser, next);
  expect([hidden(holderLine, "line"), hidden(holderLine, "scan")]).toEqual([linked.lines[0].id, ""]);
  const holderTag = holderLine.match(/<a\b[^>]*>/gi)?.find(a => a.includes('href="' + holder + '"'));
  expect(holderTag).toContain('rel="noopener noreferrer"');
  expect(holderTag).toContain('target="_blank"');
  expect(holderLine.replace(/<[^>]*>/g, " ")).toMatch(/\b37\b/);
  for (const tag of holderLine.match(/<img\b[^>]*>/gi) ?? []) {
    expect(decodeURIComponent(tag)).not.toContain(linked.page);
    expect(tag).not.toContain(holder);
  }
  expect(visible(holderLine)).toContain("This page's scan is on the holder's site.");
  expect(link(holderLine, "Open page 37 there")).toBe(holder);
  expect(holderLine).not.toContain('class="thumb"');
  expect(holderLine).not.toContain('id="whole"');
  expect(holderLine).not.toContain('class="scan-tools"');
  expect(holderLine).not.toMatch(/<img\b/);
  expect((await browser.get(linked.scanUrl)).status).toBe(404);
  expect(await snapshot()).toEqual(before);
});

it("A single reading is hidden and a complete pair has anonymous A and B choices", async () => {
  const { reviewer, owners } = await desk();
  const { browser } = reviewer;
  const privateText = "Unpaired-mothwater";
  await addPage(1, [privateText, null], 0);
  const sheet = await addPage(2, one, 1);
  const { fields, html } = await offer(browser);
  expect(fields.line).toBe(sheet.lines[0].id);
  expect(html).toContain("Pin <mark>copp</mark>er");
  expect(html).toContain("Pin <mark>silv</mark>er");
  for (const label of ["Neither", "Can't read it", "Neither: correct the text in the box and keep the parts that are right"]) expect(visible(html)).toContain(label);
  expect(html).toMatch(/<span class="tg">A<\/span>/);
  expect(html).toMatch(/<span class="tg">B<\/span>/);
  expect(visible(html)).toContain("Correct the text in the box. Keep the parts that are right. · pre-filled with reading A");
  expect(html).toContain('src="/assets/review/v7/review.js"');
  expect(html).toMatch(/<textarea\b[^>]*name="text"[^>]*spellcheck="false"[^>]*>copper<\/textarea>/);
  expect(visible(html)).toContain("Gap marks: [illegible] [?word?]");
  for (const [id, label] of [["ins-i", "[illegible]"], ["ins-q", "[?word?]"]]) {
    expect(html).toContain('id="' + id + '"');
    expect(visible(html)).toContain(label);
  }
  for (const value of ["a", "b", "illegible", "text"]) {
    const button = html.match(/<button\b[^>]*>/gi)?.find(tag =>
      tag.includes('name="answer"') && tag.includes('value="' + value + '"'));
    expect(button).toBeDefined();
    if (value !== "text") expect(button).toMatch(/\bformnovalidate\b/);
  }
  expect(html).not.toContain("median 0 s");
  const skip = link(html, "Skip");
  const empty = await htmlAt(browser, skip);
  expect(empty).toContain("No lines are waiting for you.");
  expect(empty).toContain("–");
  const again = await htmlAt(browser, skip);
  expect(again).toContain("No lines are waiting for you.");
  const { url } = await settled(reviewer, fields, "b");
  const recorded = await htmlAt(browser, url.href);
  expect(visible(recorded)).toContain("Settled · +10");
  const busy = visible(await htmlAt(browser, url.href + "&refused=already_settled"));
  expect(busy).toContain("Someone else settled the previous line.");
  expect((await browser.get(sheet.scanUrl)).status).toBe(404);
  for (const response of [html, empty, again, recorded]) {
    expect(response).not.toContain(privateText);
    for (const value of [...owners.map(o => o.person), ...readers.flatMap(r => Object.values(r))]) {
      expect(response).not.toContain(value);
    }
  }
});

it("Two eligible people post for the same line. The second gets ‘already settled’ and the next line without writing anything", async () => {
  const { reviewer } = await desk();
  const other = await login("silk_folder");
  const sheet = await addPage(1, two, 2);
  const first = await offer(reviewer.browser), second = await offer(other.browser);
  expect([first.fields.line, second.fields.line]).toEqual([sheet.lines[0].id, sheet.lines[0].id]);
  expect(first.fields.decision).not.toBe(second.fields.decision);
  const { url } = await settled(reviewer, first.fields, "a");
  expect(visible(await htmlAt(reviewer.browser, url.href))).toContain("Settled · +10");
  const busy = await refused(other.browser, second.fields, "b", "already_settled");
  expect(hidden(busy, "line")).toBe(sheet.lines[1].id);
  await decisionEvent(first.fields.line, reviewer.person);
});

it("A second eligible person can settle a different open line through Review", async () => {
  const { reviewer } = await desk();
  const other = await login("silk_folder");
  const sheet = await addPage(1, two, 2);
  const first = await offer(reviewer.browser);
  expect(first.fields.line).toBe(sheet.lines[0].id);
  await settled(reviewer, first.fields, "a");
  expect(await rows("SELECT settled_at FROM units WHERE id = ?", sheet.page)).toEqual([{ settled_at: null }]);
  const second = await offer(other.browser);
  expect(second.fields.line).toBe(sheet.lines[1].id);
  const { event } = await settled(other, second.fields, "b");
  expect(await rows("SELECT settled_at FROM units WHERE id = ?", sheet.page)).toEqual([{ settled_at: event.at }]);
  expect((await pageLines(sheet.page)).map(l => l.status)).toEqual(["decided", "decided"]);
});

it("A POST after the pair or rights change writes nothing", async () => {
  const { reviewer } = await desk();
  const sheet = await addPage(1, one, 1);
  const { fields } = await offer(reviewer.browser);
  expect(fields.scan).toBe(sheet.sha);
  await db.prepare("UPDATE lines SET a_start = NULL WHERE id = ?").bind(fields.line).run();
  await refused(reviewer.browser, fields, "a", "unavailable");
  await db.prepare("UPDATE lines SET a_start = ? WHERE id = ?").bind(sheet.lines[0].a_start, fields.line).run();
  const replacement = await hash("replacement painted kite");
  for (const [change, reason] of [
    [db.prepare("UPDATE units SET scan_sha256 = ? WHERE id = ?").bind(replacement, sheet.page), "changed"],
    [db.prepare("UPDATE units SET text_use = 'held' WHERE id = ?").bind(sheet.page), "unavailable"],
    [db.prepare("UPDATE units SET scan_use = 'none' WHERE id = ?").bind(sheet.page), "unavailable"],
    [db.prepare("UPDATE projects SET state = 'paused' WHERE id = ?").bind(collection), "project_paused"],
  ] as const) {
    await change.run();
    await refused(reviewer.browser, fields, "a", reason);
    expect((await reviewer.browser.get(sheet.scanUrl)).status).toBe(404);
    await db.batch([
      db.prepare("UPDATE units SET scan_sha256 = ?, scan_use = 'shown', text_use = 'publish' WHERE id = ?").bind(sheet.sha, sheet.page),
      db.prepare("UPDATE projects SET state = 'open' WHERE id = ?").bind(collection),
    ]);
  }
  // Change the fingerprint after any preflight, just as the writer submits its batch.
  const before = await snapshot();
  const batch = db.batch.bind(db);
  const spy = vi.spyOn(db, "batch").mockImplementationOnce(async <T>(statements: D1PreparedStatement[]) => {
    await db.prepare("UPDATE units SET scan_sha256 = ? WHERE id = ?").bind(replacement, sheet.page).run();
    return batch<T>(statements);
  });
  expect(await decideLine(db, { line: fields.line, decision: fields.decision, person: reviewer.person, answer: "a",
    review: { control: "a", scan: fields.scan, sitting: Number(fields.sitting), served_at: Number(fields.served_at), delay: 0 },
  })).toEqual({ status: "refused", reason: "changed" });
  expect(spy).toHaveBeenCalled();
  expect(await snapshot()).toEqual(before);
});

// Without this a visitor signs in for one document and gets the nearest-to-finished one (decision 150).
it("A visitor who signs in from a line comes back to its document", async () => {
  const { reviewer } = await desk();
  const sheet = await addPage(1, two, 2, { doc: 1 });
  await addPage(2, one, 1, { doc: 2 });
  const visitor = await htmlAt(device(env), "/review");
  expect(visitor).toContain('title="' + file + ' · d001 · p001 · l1"');
  expect(visitor).not.toContain("Undo, for 5 s");
  const back = new URL(link(visitor, "Sign in to review this document"), origin).searchParams.get("next")!;
  expect(safeNext(back, origin)).toBe(back);
  const own = await offer(reviewer.browser, "/review");
  expect(own.html).toContain(" · d002 · ");
  expect(own.html).toContain("Undo, for 5 s");
  expect((await offer(reviewer.browser, back)).fields.line).toBe(sheet.lines[0].id);
});

// The server cannot tell a whole line from a span, so only the words on the page guard against it; this test pins those words and records that the text is stored as typed.
it("A Neither text equal to the whole line is stored as typed", async () => {
  const { reviewer } = await desk();
  const sheet = await addPage(1, one, 1);
  const { fields, html } = await offer(reviewer.browser);
  expect(fields.line).toBe(sheet.lines[0].id);
  expect(html).toContain("Pin <mark>copp</mark>er");
  expect(visible(html)).toContain("Correct the text in the box. Keep the parts that are right. · pre-filled with reading A");
  expect(visible(html)).toContain("Neither: correct the text in the box and keep the parts that are right");
  await settled(reviewer, fields, "text", { text: one[0] });
  const { detail } = await decisionEvent(fields.line, reviewer.person);
  expect(detail.text).toBe(one[0]);
});

it("A corrected text reaches the original and a bare Neither keeps its replacement open", async () => {
  const { reviewer } = await desk();
  const a = "Pin copper\nWrap raincoat here\nInk amber", b = "Pin silver\nWrap rain-\ncoat here\nInk teal";
  const sheet = await addPage(1, [a, b], 2);
  const legacy = await addPage(2, one, 1);
  const { fields } = await offer(reviewer.browser);
  expect(fields.line).toBe(sheet.lines[0].id);
  await refused(reviewer.browser, fields, "neither", "bad_answer");
  for (const text of ["bad\u0085mark", "é".repeat(32769)]) {
    await refused(reviewer.browser, fields, "text", "bad_answer", { text });
  }
  for (const text of ["", "   ", " \n\t "]) {
    await refused(reviewer.browser, fields, "text", "no_text", { text });
  }
  const typed = "faded\tink";
  const first = await settled(reviewer, fields, "text", { text: typed });
  const second = await offer(reviewer.browser, first.url.href);
  expect(second.fields.line).toBe(sheet.lines[1].id);
  const last = await settled(reviewer, second.fields, "illegible");
  expect(first.event.detail).toMatchObject({ answer: "text", control: "text", text: typed });
  expect(last.event.detail).toMatchObject({ answer: "text", control: "illegible", text: "[illegible]" });
  const lines = await pageLines(sheet.page);
  expect(lines.map(l => l.status)).toEqual(["decided", "decided"]);
  const { fromB } = compare(a, b);
  expect(fromB).toHaveLength(1);
  const choices: Choice[] = [
    { span: lines[0], text: first.event.detail.text }, { span: lines[1], text: last.event.detail.text },
    ...fromB.map(span => ({ span, side: "B" as const })),
  ];
  expect(agreedText(a, b, choices)).toBe("Pin faded ink\nWrap rain-\ncoat here\nInk [illegible]");

  const original = legacy.lines[0];
  await decide(original.id, "legacy-return", reviewer.person, "neither");
  const { detail } = await decisionEvent(original.id, reviewer.person);
  expect(detail.replacement_line).not.toBe(original.id);
  const returned = await pageLines(legacy.page);
  expect(returned).toHaveLength(2);
  expect(returned).toContainEqual({ ...original, status: "returned" });
  expect(returned).toContainEqual({ ...original, id: detail.replacement_line, status: "open" });
});

it("A repeated decision returns its receipt and a different answer cannot reuse it", async () => {
  const { reviewer } = await desk();
  const sheet = await addPage(1, three, 3);
  const { fields } = await offer(reviewer.browser);
  const first = await settled(reviewer, fields, "text", { text: "violet" });
  const afterFirst = await snapshot();
  const retry = await settled(reviewer, fields, "text", { text: "violet" });
  expect(retry.event).toEqual(first.event);
  expect(await snapshot()).toEqual(afterFirst);
  await refused(reviewer.browser, fields, "b", "decision_reused");
  await refused(reviewer.browser, fields, "text", "decision_reused", { text: "saffron" });
  const other = await login("silk_folder");
  await refused(other.browser, fields, "text", "decision_reused", { text: "violet" });
  const next = await offer(reviewer.browser, retry.url.href);
  expect(next.fields.line).toBe(sheet.lines[1].id);
  expect(next.fields.decision).not.toBe(fields.decision);
  await refused(reviewer.browser, { ...next.fields, decision: fields.decision }, "text", "decision_reused", { text: "violet" });

  const before = await snapshot();
  const replies = await Promise.all(["a", "b"].map(answer => post(reviewer.browser, next.fields, answer)));
  const urls = replies.map(resultUrl);
  const winner = urls.findIndex(url => url.searchParams.get("done") === "settled");
  expect(winner).toBeGreaterThanOrEqual(0);
  expect(urls[winner].searchParams.has("refused")).toBe(false);
  expect(urls[1 - winner].searchParams.get("refused")).toBe("decision_reused");
  expect(urls[1 - winner].searchParams.has("done")).toBe(false);
  const after = await snapshot();
  expect(after.events.slice(0, -1)).toEqual(before.events);
  expect(after.ledger.slice(0, -1)).toEqual(before.ledger);
  const event = await decisionEvent(next.fields.line, reviewer.person);
  expect(event.detail).toMatchObject({ answer: ["a", "b"][winner], control: ["a", "b"][winner] });
  expect(after.lines).toEqual(before.lines.map(l => l.id === next.fields.line
    ? { ...l, status: "decided", closed_at: event.at } : l));
  expect(visible(await htmlAt(reviewer.browser, urls[1 - winner].href))).toContain(notices.decision_reused);
});

it("Concurrent final lines settle the page and pay each eligible reading once", async () => {
  const { reviewer, owners } = await desk();
  const other = await login("silk_folder");
  const sheet = await addPage(1, two, 2);
  const first = await offer(reviewer.browser);
  const same = await offer(other.browser);
  const second = await offer(other.browser, link(same.html, "Skip"));
  expect([first.fields.line, second.fields.line]).toEqual(sheet.lines.map(l => l.id));

  // Count actual writes, including a second assignment of the very same timestamp.
  await db.batch([
    db.prepare("CREATE TABLE observed_settlements (page TEXT, at INTEGER)"),
    db.prepare(`CREATE TRIGGER observe_settlement AFTER UPDATE OF settled_at ON units WHEN NEW.settled_at IS NOT NULL
      BEGIN INSERT INTO observed_settlements VALUES (NEW.id, NEW.settled_at); END`),
  ]);
  expect(await rows("SELECT settled_at FROM units WHERE id = ?", sheet.page)).toEqual([{ settled_at: null }]);
  expect(await rows("SELECT id FROM ledger WHERE work = 'reading' AND unit = ?", sheet.page)).toEqual([]);
  const results = await Promise.all([
    post(reviewer.browser, first.fields, "a"), post(other.browser, second.fields, "b"),
  ]);
  for (const result of results) expect(resultUrl(result).searchParams.get("done")).toBe("settled");
  await decisionEvent(first.fields.line, reviewer.person);
  await decisionEvent(second.fields.line, other.person);
  const transitions = await rows("SELECT page, at FROM observed_settlements");
  expect(transitions).toEqual([{ page: sheet.page, at: expect.any(Number) }]);
  expect(await rows("SELECT settled_at FROM units WHERE id = ?", sheet.page)).toEqual([{ settled_at: transitions[0].at }]);
  const paid = await rows("SELECT person FROM ledger WHERE work = 'reading' AND unit = ? AND status = 'counted' ORDER BY person",
    sheet.page);
  expect(paid.map(row => row.person)).toEqual(owners.map(o => o.person).sort());
  expect(await rows("SELECT id FROM ledger WHERE work = 'reading' AND unit = ?", sheet.page)).toHaveLength(2);
});

it("Skip writes nothing", async () => {
  const { reviewer: { browser } } = await desk();
  const sheet = await addPage(1, two, 2);
  const first = await offer(browser);
  const before = await snapshot();
  const skip = new URL(link(first.html, "Skip"), origin);
  expect(skip.pathname).toBe("/review/line");
  expect(skip.searchParams.get("sitting")).toBe(first.fields.sitting);
  expect(skip.searchParams.get("collection")).toBe(collection);
  expect(skip.searchParams.getAll("skip")).toEqual([sheet.lines[0].id]);
  const second = await offer(browser, skip.href);
  expect(second.fields.line).toBe(sheet.lines[1].id);
  expect(second.fields.skip).toBe(sheet.lines[0].id);
  expect(await snapshot()).toEqual(before);

  const slips = Array.from({ length: 19 }, (_, i) => "Slip " + i);
  const more = await addPage(2, [slips.map(s => s + " amber").join("\n"), slips.map(s => s + " teal").join("\n")], 19);
  const all = [...sheet.lines, ...more.lines].map(l => l.id);
  const full = new URL(linePath, origin);
  for (const id of all) full.searchParams.append("skip", id);
  const beforeFull = await snapshot();
  const oldest = await htmlAt(browser, full.href);
  expect(hidden(oldest, "line")).toBe(all[0]);
  const skipped = (oldest.match(/<input\b[^>]*\bname="skip"[^>]*>/g) ?? []).map(input => hidden(input, "skip"));
  expect(skipped).toEqual(all.slice(-20));
  expect(await snapshot()).toEqual(beforeFull);
});

it("Without scripts the form posts immediately and commits once", async () => {
  const { reviewer } = await desk();
  await addPage(1, three, 3);
  let page = await offer(reviewer.browser);
  expect(page.html).toMatch(/<form method="post" action="\/review\/line" id="decide">/);
  await refused(reviewer.browser, { ...page.fields, decision: "invalid" }, "a", "bad_answer");
  await refused(reviewer.browser, { ...page.fields, line: "missing-kite-line" }, "a", "unknown_line");
  const before = await snapshot();
  const crossOrigin = await app.request(origin + "/review/line", { method: "POST",
    headers: { Cookie: reviewer.cookie, Origin: "https://elsewhere.example", "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ ...page.fields, answer: "a" }),
  }, env);
  expect(crossOrigin.status).toBe(403);
  expect(await snapshot()).toEqual(before);
  for (const [i, answer] of ["a", "illegible", "text"].entries()) {
    const { url, event } = await settled(reviewer, page.fields, answer, answer === "text" ? { text: "faded" } : {});
    expect(event.detail.delay).toBe(0);
    const html = await htmlAt(reviewer.browser, url.href);
    expect(visible(html)).toContain(["Settled · +10", "Recorded as [illegible] · +10", "Your text was recorded · +10"][i]);
    expect(html).toMatch(/<div id="toast"><div class="toast"/);
    expect(html).not.toContain('id="undo"');
    expect(await rows("SELECT id FROM events WHERE kind = 'decision'")).toHaveLength(i + 1);
    if (i < 2) page = { html, fields: decisionFields(html) };
  }
});

it("The server records seconds since the line was served in E5 detail, including without scripts", async () => {
  const { reviewer } = await desk();
  await addPage(1, two, 2);
  const t = now(), clock = vi.spyOn(Date, "now").mockReturnValue(t * 1000);
  const { fields } = await offer(reviewer.browser);
  expect(fields.served_at).toBe(String(t));
  expect(fields.sitting).toBe(String(t));
  clock.mockReturnValue((t + 12) * 1000);
  const first = await settled(reviewer, fields, "a");
  expect(first.event.detail).toMatchObject({ seconds: 12, delay: 0, served_at: t, sitting: t });
  const second = await offer(reviewer.browser, first.url.href);
  expect(second.fields.served_at).toBe(String(t + 12));
  expect(figure(second.html, "n")).toBe("1");
  clock.mockReturnValue((t + 29) * 1000);
  const last = await settled(reviewer, second.fields, "b", { delay: "5" });
  expect(last.event.detail).toMatchObject({ seconds: 17, delay: 5, served_at: t + 12, sitting: t });
});

it("Early held answers record three seconds of delay and reject out-of-range delays", async () => {
  const { reviewer } = await desk();
  await addPage(1, one, 1);
  const t = now(), clock = vi.spyOn(Date, "now").mockReturnValue(t * 1000);
  const { fields } = await offer(reviewer.browser);
  for (const delay of ["6", "-1", "1.5", "03", ""]) {
    await refused(reviewer.browser, fields, "a", "bad_answer", { delay });
  }
  clock.mockReturnValue((t + 12) * 1000);
  const { event } = await settled(reviewer, fields, "a", { delay: "3" });
  expect(event.detail).toMatchObject({ seconds: 12, delay: 3, served_at: t, sitting: t });
  expect(await sitting(db, reviewer.person, t)).toEqual({ count: 1, points: 10, controls: ["a"] });
});

it("Skipped, undone and repeated decisions do not enter the session count", async () => {
  const { reviewer } = await desk();
  const firstPage = await addPage(1, three, 3);
  const secondPage = await addPage(2, three, 3);
  const t = now(), clock = vi.spyOn(Date, "now").mockReturnValue(t * 1000);
  await decide(firstPage.lines[0].id, "without-timing", reviewer.person);
  const legacy = await decisionEvent(firstPage.lines[0].id, reviewer.person);
  expect(legacy.detail).not.toHaveProperty("sitting");
  // An earlier tab can post after the current sitting starts. Filtering by timestamp alone leaks it in.
  const earlier = await offer(reviewer.browser, linePath + "&sitting=" + (t - 50));
  clock.mockReturnValue((t + 2) * 1000);
  await settled(reviewer, earlier.fields, "b");
  const current = await offer(reviewer.browser, linePath + "&sitting=" + t);
  expect(current.html).not.toContain("median 0 s");
  clock.mockReturnValue((t + 6) * 1000);
  const first = await settled(reviewer, current.fields, "a"); // 4 s
  const next = await offer(reviewer.browser, first.url.href);
  expect(next.fields.line).toBe(secondPage.lines[0].id);
  const second = await offer(reviewer.browser, link(next.html, "Skip"));
  expect(second.fields.line).toBe(secondPage.lines[1].id);
  clock.mockReturnValue((t + 31) * 1000);
  const last = await settled(reviewer, second.fields, "b", { delay: "5" }); // 25 s less 5 s
  const undone = await offer(reviewer.browser, last.url.href);
  expect(undone.fields.line).toBe(secondPage.lines[2].id);
  // An undone choice leaves this form unposted. The Node test exercises the browser timer.
  clock.mockReturnValue((t + 45) * 1000);
  const beforeRetry = await snapshot();
  await settled(reviewer, second.fields, "b", { delay: "5" });
  expect(await snapshot()).toEqual(beforeRetry);

  await htmlAt(reviewer.browser, link(undone.html, "Skip"));
  for (const html of [current.html, next.html, second.html, undone.html]) expect(html).not.toMatch(/median|id="spk"/);
  const stop = new URL(link(undone.html, "Pause"), origin);
  expect(stop.pathname).toBe("/review/done");
  expect(stop.searchParams.get("sitting")).toBe(String(t));
  expect(stop.searchParams.get("collection")).toBe(collection);
  const done = await htmlAt(reviewer.browser, stop.href);
  expect(visible(done)).toContain("2 settled · 20 points");
  expect(done).not.toMatch(/median|id="spk"/i);
  const resume = new URL(link(done, "Next line"), origin);
  expect(resume.pathname).toBe("/review/line");
  expect(resume.searchParams.get("sitting")).toBe(String(t));
  expect(resume.searchParams.get("collection")).toBe(collection);
  expect(resume.searchParams.has("skip")).toBe(false);
  expect(new URL(link(done, "Back to Take part"), origin).pathname).toBe("/take-part");
});

describe("typed text splice", () => {
  it("keeps separators at both edges of a typed span", () => {
    const a = "over the  north field.", b = "over the north feild.";
    const { open } = compare(a, b);
    expect(open).toHaveLength(1);
    expect(a.slice(open[0].a_start, open[0].a_end)).toBe(" field.");
    expect(agreedText(a, b, [{ span: open[0], text: "field." }])).toBe("over the north field.");
    const span = { a_start: 3, a_end: 11, b_start: 0, b_end: 0 };
    expect(agreedText("top\n\told \r\nbottom", "", [{ span, text: "new" }])).toBe("top\nnew\nbottom");
  });

  it("keeps a span made entirely of separators once, before the typed text", () => {
    const span = { a_start: 3, a_end: 7, b_start: 0, b_end: 0 };
    expect(agreedText("top\n\n \tbottom", "", [{ span, text: "new" }])).toBe("top\n\nnew bottom");
  });

  it("splices the very first and very last bytes of the page", () => {
    const first = { a_start: 0, a_end: 3, b_start: 0, b_end: 0 };
    const last = { a_start: 9, a_end: 12, b_start: 0, b_end: 0 };
    expect(agreedText("redmiddleend", "", [{ span: first, text: "blue" }, { span: last, text: "tip" }]))
      .toBe("blue middle tip");
  });
});


it("An open line blocks English and a settled page yields ordered source passage ids", async () => {
  const { reviewer } = await desk();
  const a = "Wrap raincoat here\n\nPin copper\nInk amber\nSeal intact";
  const b = "Wrap rain-\ncoat here\n\nPin silver\nInk teal\nSeal intact";
  const { open, fromB } = compare(a, b);
  expect(fromB).toHaveLength(1);
  expect(open).toHaveLength(2);
  const decisions: Closed[] = [
    { ...open[0], status: "decided", answer: "b", text: null },
    { ...open[1], status: "decided", answer: "text", text: "faded ink" },
  ];
  expect(settledText(a, b, "layout-2", decisions)).toEqual({
    text: "Wrap rain-\ncoat here\n\nPin silver\nInk faded ink\nSeal intact",
    passages: [
      { line: 1, text: "Wrap rain-" }, { line: 2, text: "coat here" },
      { line: 4, text: "Pin silver" }, { line: 5, text: "Ink faded ink" }, { line: 6, text: "Seal intact" },
    ],
  });
  expect(() => settledText(a, b, "layout-2", decisions.slice(0, 1))).toThrow();
  expect(() => settledText(a, b, "layout-2", [...decisions,
    { a_start: 0, a_end: 1, b_start: 0, b_end: 1, status: "decided", answer: "a", text: null },
  ])).toThrow();
  expect(() => settledText(a, b, "older-rule", decisions)).toThrow();
  expect(() => settledText(a, b, "layout-2", [...decisions, decisions[0]])).toThrow();
  expect(() => settledText(a, b, "layout-2", [decisions[0], { ...decisions[1], text: null }])).toThrow();
  const returned: Closed = { ...open[0], status: "returned", answer: "neither", text: null };
  expect(settledText(a, b, "layout-2", [returned, ...decisions])).toEqual(settledText(a, b, "layout-2", decisions));
  expect(() => settledText(a, b, "layout-2", [returned, decisions[1]])).toThrow();

  // Insert the second page first so insertion order cannot stand in for holder_page order.
  const second = await addPage(2, [a, b], 2);
  const firstPair = ["  Fold  paper.\nKeep dry", "fold paper\nKeep dry"] as const;
  expect(compare(...firstPair).open).toHaveLength(0);
  const first = await addPage(1, firstPair, 0);
  const firstState = await db.prepare("SELECT reading_b, settled_at FROM units WHERE id = ?").bind(first.page)
    .first<{ reading_b: number; settled_at: number | null }>();
  expect(firstState?.settled_at).toBe(100);
  expect(await settledDocument(db, env.SCANS, "paper-kites/slips/d999")).toBeNull();
  expect(await settledDocument(db, env.SCANS, first.document)).toBeNull();
  expect(await settledPage(db, env.SCANS, second.page)).toBeNull();

  await decideLine(db, { line: second.lines[0].id, decision: "original-b", person: reviewer.person, answer: "b", at: 110 });
  expect(await settledDocument(db, env.SCANS, first.document)).toBeNull();
  const last = await decideLine(db, { line: second.lines[1].id, decision: "original-text", person: reviewer.person,
    answer: "text", text: "faded ink", at: 111 });
  const lastE5 = await db.prepare(`SELECT e.id FROM events e JOIN lines l ON l.id = e.item
    WHERE e.kind = 'decision' AND e.action = 'line_settled' AND l.unit = ? ORDER BY e.id DESC LIMIT 1`)
    .bind(second.page).first<number>("id");
  expect(lastE5).toBe(last.id);
  expect((await settledDocument(db, env.SCANS, first.document))?.map(({ evidence, ...page }) => page)).toEqual([
    { page: "paper-kites/slips/p001", document: "paper-kites/slips/d001", revision: firstState!.reading_b,
      rule: "layout-2", text: "Fold paper.\nKeep dry", passages: [
        { id: "paper-kites/slips/p001/l1", text: "Fold paper." },
        { id: "paper-kites/slips/p001/l2", text: "Keep dry" },
      ] },
    { page: "paper-kites/slips/p002", document: "paper-kites/slips/d001", revision: lastE5,
      rule: "layout-2", text: "Wrap rain-\ncoat here\n\nPin silver\nInk faded ink\nSeal intact", passages: [
        { id: "paper-kites/slips/p002/l1", text: "Wrap rain-" },
        { id: "paper-kites/slips/p002/l2", text: "coat here" },
        { id: "paper-kites/slips/p002/l4", text: "Pin silver" },
        { id: "paper-kites/slips/p002/l5", text: "Ink faded ink" },
        { id: "paper-kites/slips/p002/l6", text: "Seal intact" },
      ] },
  ]);

  await db.prepare(`INSERT INTO lines (id, unit, status, opened_at, collection, comparison, a_start, a_end, b_start, b_end)
    SELECT 'original-open-line', unit, 'open', opened_at, collection, comparison, a_start, a_end, b_start, b_end
    FROM lines WHERE id = ?`).bind(second.lines[0].id).run();
  expect(await settledPage(db, env.SCANS, second.page)).toBeNull();
  await db.prepare("DELETE FROM lines WHERE id = 'original-open-line'").run();

  await db.prepare("UPDATE units SET text_use = 'held' WHERE id = ?").bind(second.page).run();
  expect(await settledDocument(db, env.SCANS, first.document)).toBeNull();
  expect(await settledPage(db, env.SCANS, second.page)).toBeNull();
  await db.prepare("UPDATE units SET text_use = 'publish' WHERE id = ?").bind(second.page).run();
  const rawObject = await db.prepare(`SELECT detail ->> '$.texts' AS object FROM events
    WHERE kind = 'lease' AND action = 'submitted' AND detail -> '$.pages' ->> ? IS NOT NULL
    ORDER BY id DESC LIMIT 1`).bind(second.page).first<string>("object");
  expect(rawObject).toBeTypeOf("string");
  await env.SCANS.put(rawObject!, JSON.stringify([{ page: second.page, text: "Changed raw text", sha256: await hash(b) }]));
  await expect(settledPage(db, env.SCANS, second.page)).rejects.toThrow();
  await env.SCANS.delete(rawObject!);
  await expect(settledPage(db, env.SCANS, second.page)).rejects.toThrow();
});

describe("Review reads", () => {
  it("Open collections include their holder", async () => {
    await desk();
    expect(await openProjects(db)).toEqual([{ id: collection, title, holder: null }]);
    await db.prepare("UPDATE projects SET data = json_set(data, '$.holder', ?) WHERE id = ?")
      .bind("Public records office", collection).run();
    expect(await openProjects(db)).toEqual([{ id: collection, title, holder: "Public records office" }]);
  });

  it("The drawn short page opens outlined", async () => {
    const { reviewer } = await desk();
    const a = Array.from({ length: 23 }, (_, i) => i === 4 ? "Pin copper" : "Unchanged entry " + i);
    const b = a.map((text, i) => i === 4 ? "Pin silver" : text);
    // All three line endings occur, including a final break that is not a 24th line.
    const raw = (lines: string[]) => lines.map((text, i) => text + ["\r\n", "\r", "\n"][i % 3]).join("");
    const sheet = await addPage(7, [raw(a), raw(b)], 1);
    await db.batch(Array.from({ length: 14 }, (_, i) => i + 1).filter(n => n !== 7).map(n =>
      db.prepare(`INSERT INTO units (id, collection, document, file, holder_page, state, opened_at, changed_at)
        VALUES (?, ?, ?, ?, ?, 'not_started', 0, 0)`)
        .bind(file + "/p" + String(n).padStart(3, "0"), collection, sheet.document, file, n)));
    await db.prepare("UPDATE units SET page_kind = 'typed_text' WHERE id = ?").bind(sheet.page).run();
    const html = await htmlAt(reviewer.browser, "/review");
    expect(visible(html)).toContain("Page 7 of 14");
    expect(visible(html)).toContain("Estimated place · line 5 of 23 · move with ↑ ↓");
    expect(html).toContain('class="est-mk"');
    expect(html).toContain('data-line="5" data-count="23"');
    for (const n of [3, 4, 5, 6, 7]) expect(html).toContain('href="#zoom-' + n + '"');
    expect(html).not.toContain('class="zoomed"');
    const result = await nextLine(db, env.SCANS, reviewer.person, { collection, skip: [] });
    expect(result.state).toBe("line");
    if (result.state !== "line") throw new Error("Expected a line");
    expect(result.line).toMatchObject({ id: sheet.lines[0].id, file, holder_page: 7,
      line_number: 5, line_count: 23, page_count: 14, progress: { place: 1, total: 1 } });
  });

  it("Kinds distinguish words, punctuation and an illegible span", async () => {
    const { reviewer } = await desk();
    const word = await addPage(1, one, 1);
    const punct = await addPage(2, ["Mark , end", "Mark end"], 0);
    // layout-2 settles safe punctuation automatically; keep a historical punctuation item to read.
    await db.prepare(`INSERT INTO lines (id, unit, collection, comparison, status, opened_at, a_start, a_end, b_start, b_end)
      SELECT 'punctuation-item', ?, ?, id, 'open', 100, 5, 6, 5, 5 FROM events
      WHERE kind = 'items' AND action = 'compared' AND item = ?`)
      .bind(punct.page, collection, punct.page).run();
    await thirdChecked(punct.page);
    const illegible = await addPage(3, ["approved", "[illegible]"], 1);
    const skip: string[] = [];
    for (const [id, kind] of [[word.lines[0].id, "word"], ["punctuation-item", "punct"], [illegible.lines[0].id, "illegible"]]) {
      const result = await nextLine(db, env.SCANS, reviewer.person, { collection, skip });
      expect(result.state).toBe("line");
      if (result.state !== "line") throw new Error("Expected a line");
      expect(result.line.id).toBe(id);
      expect(result.line.kind).toBe(kind);
      skip.push(id);
    }
  });

  it("Only differing punctuation gets the drawn layout through the real reading pipeline", async () => {
    const { reviewer } = await desk();
    const punct = await addPage(1, ["Recorded at 21.40 in the register", "Recorded at 21,40 in the register"], 1);
    const word = await addPage(2, one, 1);
    const mixed = await addPage(3, ["Recorded at 22.15 in the register", "Recorded at 22,45 in the register"], 1);
    const skip: string[] = [];
    for (const [sheet, kind] of [[punct, "punct"], [word, "word"], [mixed, "word"]] as const) {
      expect(await nextLine(db, env.SCANS, reviewer.person, { collection, skip }))
        .toMatchObject({ state: "line", line: { id: sheet.lines[0].id, kind } });
      expect(await publicLine(db, env.SCANS, collection, skip))
        .toMatchObject({ state: "line", line: { id: sheet.lines[0].id, kind } });
      skip.push(sheet.lines[0].id);
    }
    for (const browser of [reviewer.browser, device(env)]) {
      const html = await htmlAt(browser, linePath);
      expect(html).toContain('class="pline"');
      expect(html).toContain('class="reading frag frag-a"');
      expect(html).toContain('class="reading frag frag-b"');
      const radios = html.match(/<input\b[^>]*type="radio"[^>]*>/g) ?? [];
      expect(radios).toHaveLength(2);
      for (const radio of radios) expect(radio).toContain('name="show"');
    }
  });

  it("Document progress counts open and decided lines in page order, excluding returned lines", async () => {
    const { reviewer } = await desk();
    const second = await addPage(2, two, 2);
    const first = await addPage(1, one, 1);
    await decide(first.lines[0].id, "replace-progress-line", reviewer.person, "neither");
    const replacement = (await pageLines(first.page)).find(line => line.status === "open")!;
    await decide(replacement.id, "settle-progress-line", reviewer.person);
    const result = await nextLine(db, env.SCANS, reviewer.person, { collection, skip: [] });
    expect(result.state).toBe("line");
    if (result.state !== "line") throw new Error("Expected a line");
    expect(result.line.id).toBe(second.lines[0].id);
    expect(result.line.progress).toEqual({ place: 2, total: 3 });
  });

  it("personLines counts the lines on offer by collection and own lines in the chosen scope", async () => {
    const { reviewer, owners } = await desk();
    await addPage(1, two, 2);
    await fooFighter("independent-reader", reviewer.person, readers[0].family, readers[0].model);
    const available = await addPage(2, one, 1, { agents: ["independent-reader", readers[1].id] });
    const person = owners[0].person;
    const choice = { collection, skip: [] as string[] };
    const result = await nextLine(db, env.SCANS, person, choice);
    expect(result).toMatchObject({ state: "line", line: { id: available.lines[0].id } });
    const by = { [collection]: 1 };
    expect(await personLines(db, person, collection)).toEqual({ own: 2, by });
    expect(await personLines(db, person, null)).toEqual({ own: 2, by });
    expect(await personLines(db, person, "missing-collection")).toEqual({ own: 0, by });
    expect(await personLines(db, person, collection, available.document)).toEqual({ own: 2, by });
    expect(await nextLine(db, env.SCANS, person, { ...choice, skip: [available.lines[0].id] }))
      .toEqual({ state: "empty", withheld: [] });
    await db.prepare("UPDATE units SET text_use = 'held' WHERE id = ?").bind(available.page).run();
    expect(await nextLine(db, env.SCANS, person, choice)).toEqual({ state: "own_work" });
    expect(await nextLine(db, env.SCANS, person, { collection: "missing-collection", skip: [] }))
      .toEqual({ state: "empty", withheld: [] });
    await db.prepare("UPDATE units SET text_use = 'held'").run();
    expect(await personLines(db, person, collection)).toEqual({ own: 0, by: {} });
  });

  it("One statement counts a person's lines and skips the reading probes without agents", async () => {
    const { reviewer } = await desk();
    const sheet = await addPage(1, one, 1);
    const prepared = vi.spyOn(db, "prepare");
    expect(await personLines(db, reviewer.person, collection)).toEqual({ own: 0, by: { [collection]: 1 } });
    expect(prepared.mock.calls).toHaveLength(1);
    const sql = prepared.mock.calls[0][0];
    const plan = await db.prepare("EXPLAIN QUERY PLAN " + sql).bind(reviewer.person, collection, null).all<{ detail: string }>();
    expect(plan.results.map(row => row.detail).join("\n")).toMatch(/SEARCH .*agents_owner.*owner=\?/);
    const rowsRead = async () => (await db.prepare(sql).bind(reviewer.person, collection, null).all()).meta.rows_read;
    const without = await rowsRead();
    await fooFighter("reviewers-reader", reviewer.person, readers[0].family);
    expect(await rowsRead()).toBeGreaterThan(without);
    expect(await nextLine(db, env.SCANS, reviewer.person, { collection, skip: [] }))
      .toMatchObject({ state: "line", line: { id: sheet.lines[0].id } });
  });

  it("The signed-in offer reads pending twice for picks and the own-work tally", async () => {
    const { reviewer } = await desk();
    await addPage(1, one, 1);
    const prepared = vi.spyOn(db, "prepare");
    await nextLine(db, env.SCANS, reviewer.person, { collection, skip: [] });
    const sql = prepared.mock.calls.find(([sql]) => sql.includes("WITH pending AS"))![0];
    const { results } = await db.prepare("EXPLAIN QUERY PLAN " + sql).bind(reviewer.person, collection, "[]", null)
      .all<{ detail: string }>();
    // A scalar subquery over pending can show as SEARCH (automatic index) as well as SCAN.
    expect(results.filter(row => /^(SCAN|SEARCH) pending\b/.test(row.detail))).toHaveLength(2);
  });

  it("Sitting totals and controls exclude decisions served before the sitting", async () => {
    const { reviewer } = await desk();
    const sheet = await addPage(1, three, 3);
    for (const [i, served_at] of [120, 99, 141].entries()) {
      const answer = i === 0 ? "a" : "b";
      await decideLine(db, { line: sheet.lines[i].id, decision: "ordered-time-" + i, person: reviewer.person,
        answer, at: 150, review: { control: answer, scan: sheet.sha, sitting: 100, served_at, delay: 0 } });
    }
    expect(await sitting(db, reviewer.person, 100)).toEqual({ count: 2, points: 20, controls: ["a", "b"] });
  });

  it("Finished documents belong to the person's sitting and finished no earlier than its start", async () => {
    const { reviewer } = await desk();
    const other = await login("other_settler");
    const sheets = [];
    for (let doc = 1; doc <= 5; doc++) sheets.push(await addPage(doc, one, 1, { doc }));
    for (const [i, sheet] of sheets.entries()) {
      const person = i === 2 ? other.person : reviewer.person;
      await decideLine(db, { line: sheet.lines[0].id, decision: "finished-line-" + i, person,
        answer: "a", at: 150, review: { control: "a", scan: sheet.sha, sitting: i === 3 ? 99 : 100,
          served_at: 120, delay: 0 } });
    }
    // Reverse insertion order pins sorted ids; duplicate finishes must not duplicate a document.
    for (const i of [4, 3, 2, 1, 0, 0]) {
      await db.prepare("INSERT INTO events (at, kind, action, idem_key, document) VALUES (?, 'finished', 'merged', ?, ?)")
        .bind(i === 1 ? 99 : i === 4 ? 100 : 160, randomId(16), sheets[i].document).run();
    }
    expect(await finishedDocuments(db, reviewer.person, 100)).toEqual([sheets[0].document, sheets[4].document]);
  });

  it("Public offers omit held pages first in index order, ignore ownership and honour the last twenty skips", async () => {
    const { reviewer, owners } = await desk();
    const held = await addPage(1, one, 1);
    const first = await addPage(2, one, 1);
    const second = await addPage(3, one, 1);
    await db.prepare("UPDATE units SET text_use = 'held' WHERE id = ?").bind(held.page).run();
    expect(await nextLine(db, env.SCANS, owners[0].person, { collection, skip: [] }))
      .toMatchObject({ state: "own_work" });
    const before = await snapshot();
    const result = await publicLine(db, env.SCANS, null, []);
    expect(result).toMatchObject({ state: "line", line: { id: first.lines[0].id, file,
      line_count: 1, page_count: 3, progress: { place: 1, total: 2 } } });
    expect(await nextLine(db, env.SCANS, reviewer.person, { collection, skip: [] }))
      .toMatchObject({ state: "line", line: { id: first.lines[0].id, page_count: 3, progress: { place: 1, total: 2 } } });
    expect(result).not.toHaveProperty("own");
    expect(await publicLine(db, env.SCANS, collection, [first.lines[0].id]))
      .toMatchObject({ state: "line", line: { id: second.lines[0].id } });
    expect(await publicLine(db, env.SCANS, collection, [first.lines[0].id, second.lines[0].id]))
      .toEqual({ state: "empty", withheld: [] });
    const lastTwenty = Array.from({ length: 20 }, (_, i) => "old-view-" + i);
    expect(await publicLine(db, env.SCANS, collection, [first.lines[0].id, ...lastTwenty.slice(0, 19)]))
      .toMatchObject({ state: "line", line: { id: second.lines[0].id } });
    expect(await publicLine(db, env.SCANS, collection, [first.lines[0].id, ...lastTwenty]))
      .toMatchObject({ state: "line", line: { id: first.lines[0].id } });
    expect(await publicLine(db, env.SCANS, "missing-collection", []))
      .toEqual({ state: "empty", withheld: [] });
    expect(await snapshot()).toEqual(before);
  });

  it("The public walk stops at one hundred open lines before checking readability", async () => {
    await desk();
    const last = await addPage(101, one, 1);
    // Each unreadable line sorts ahead of p101, so LIMIT after readable would incorrectly find it.
    await db.batch(Array.from({ length: 100 }, (_, i) => db.prepare(`INSERT INTO units
      (id, collection, document, file, holder_page, state, opened_at, changed_at, text_use, scan_use, reading_a, reading_b)
      SELECT ?, collection, document, file, ?, 'waiting', 0, 0, 'held', 'shown', reading_a, reading_b
      FROM units WHERE id = ?`).bind(file + "/p" + String(i + 1).padStart(3, "0"), i + 1, last.page)));
    await db.batch(Array.from({ length: 100 }, (_, i) => db.prepare(`INSERT INTO lines
      (id, unit, collection, comparison, status, opened_at, a_start, a_end, b_start, b_end, third)
      SELECT ?, ?, collection, comparison, 'open', 0, a_start, a_end, b_start, b_end, third FROM lines WHERE id = ?`)
      .bind("bounded-line-" + i, file + "/p" + String(i + 1).padStart(3, "0"), last.lines[0].id)));
    // Unchecked entries sort first but must not consume any of the hundred checked slots.
    await db.batch(Array.from({ length: 100 }, (_, i) => db.prepare(`INSERT INTO lines
      (id, unit, collection, comparison, status, opened_at, a_start, a_end, b_start, b_end)
      SELECT ?, ?, collection, comparison, 'open', 0, a_start, a_end, b_start, b_end FROM lines WHERE id = ?`)
      .bind("unchecked-bound-" + i, file + "/p001", last.lines[0].id)));
    expect(await publicLine(db, env.SCANS, collection, [])).toEqual({ state: "empty", withheld: [] });
    // Moving just the 100th line out of the open index admits the real, paired p101.
    await db.prepare("UPDATE lines SET status = 'returned' WHERE id = 'bounded-line-99'").run();
    expect(await publicLine(db, env.SCANS, collection, []))
      .toMatchObject({ state: "line", line: { id: last.lines[0].id } });
  });

  it("The public walk seeks each collection without sorting the bounded lines", async () => {
    await desk();
    await addPage(1, one, 1);
    const prepared = vi.spyOn(db, "prepare");
    expect(await publicLine(db, env.SCANS, "missing-collection", [])).toEqual({ state: "empty", withheld: [] });
    const sql = prepared.mock.calls.find(([sql]) => sql.includes("SELECT l.id FROM ("))![0];
    const walk = sql.slice(sql.indexOf("SELECT l.*"), sql.indexOf(") l JOIN units"));
    for (const choice of [collection, "missing-collection", null]) {
      const { results } = await db.prepare("EXPLAIN QUERY PLAN " + walk).bind(choice, null, null).all<{ detail: string }>();
      const plan = results.map(row => row.detail).join("\n");
      expect(plan).toMatch(/SEARCH l USING INDEX lines_people_collection \(collection=\?\)/);
      expect(plan).not.toContain("USE TEMP B-TREE");
      expect(plan).not.toContain("SCAN l");
    }
  });

  it("A named document's lines are sought by page, in the order of the whole queue", async () => {
    const { reviewer } = await desk();
    await addPage(1, one, 1);
    const later = await addPage(3, one, 1, { doc: 2, at: 50 }), earlier = await addPage(2, one, 1, { doc: 2 });
    const document = later.document;
    const prepared = vi.spyOn(db, "prepare");
    for (const [skip, page] of [[[], earlier], [[earlier.lines[0].id], later]] as const) {
      const picked = { state: "line", line: { id: page.lines[0].id, document } };
      for (const scope of [null, collection]) {
        expect(await publicLine(db, env.SCANS, scope, [...skip], document)).toMatchObject(picked);
        expect(await nextLine(db, env.SCANS, reviewer.person, { collection: scope, skip: [...skip], document })).toMatchObject(picked);
      }
    }
    expect(await publicLine(db, env.SCANS, "missing-collection", [], document)).toEqual({ state: "empty", withheld: [] });
    const queries = new Set(prepared.mock.calls.map(([sql]) => sql).filter(sql => sql.includes("INDEXED BY lines_people_collection")));
    prepared.mockRestore();
    expect(queries.size).toBe(2);
    for (const sql of queries) {
      const args = sql.includes("WITH pending") ? [reviewer.person, null, "[]", document] : [null, "[]", document];
      const { results } = await db.prepare("EXPLAIN QUERY PLAN " + sql).bind(...args).all<{ detail: string }>();
      expect(results.map(row => row.detail)).toContain("SEARCH l USING INDEX lines_people_collection (collection=? AND unit=?)");
    }
    await db.prepare("UPDATE projects SET state = 'paused' WHERE id = ?").bind(collection).run();
    expect(await publicLine(db, env.SCANS, null, [], document)).toEqual({ state: "empty", withheld: [] });
  });

  it("Public scan checks require a current shown paired page with publishable text", async () => {
    const { owners } = await desk();
    const shown = await addPage(1, one, 1);
    const linked = await addPage(2, one, 1, { holder: "https://holder.example/page/2" });
    const held = await addPage(3, one, 1);
    await db.prepare("UPDATE units SET text_use = 'held' WHERE id = ?").bind(held.page).run();
    expect(await scanObject(db, owners[0].person, shown.page, shown.sha)).toBeNull();
    expect(await publicScanObject(db, shown.page, shown.sha)).toBe("scans/" + shown.page);
    // A former fingerprint may remain on a holder-linked page; permission must still win.
    await db.prepare("UPDATE units SET scan_sha256 = ? WHERE id = ?").bind(linked.sha, linked.page).run();
    expect(await publicScanObject(db, linked.page, linked.sha)).toBeNull();
    expect(await publicScanObject(db, shown.page, await hash("stale scan"))).toBeNull();
    expect(await publicScanObject(db, held.page, held.sha)).toBeNull();
    await db.prepare("UPDATE lines SET b_start = NULL WHERE unit = ?").bind(shown.page).run();
    expect(await publicScanObject(db, shown.page, shown.sha)).toBeNull();
  });

  it("Scripted settled posts return no content once; navigation and refusals keep their redirects", async () => {
    const { reviewer } = await desk();
    const sheet = await addPage(1, three, 3);
    const { fields } = await offer(reviewer.browser);
    const send = (line: string, mode?: string, decision = randomId(16)) => app.request(origin + "/review/line", {
      method: "POST", headers: { Cookie: reviewer.cookie, Origin: origin,
        "Content-Type": "application/x-www-form-urlencoded", ...(mode === undefined ? {} : { "Sec-Fetch-Mode": mode }) },
      body: new URLSearchParams({ ...fields, line, decision, answer: "a" }),
    }, env);
    const id = randomId(16);
    for (let attempt = 0; attempt < 2; attempt++) {
      const response = await send(sheet.lines[0].id, "cors", id);
      expect(response.status).toBe(204);
      expect(await response.text()).toBe("");
      expect(response.headers.has("Location")).toBe(false);
    }
    await decisionEvent(sheet.lines[0].id, reviewer.person);
    for (const [i, mode] of ["navigate", undefined].entries()) {
      const response = await send(sheet.lines[i + 1].id, mode);
      expect(resultUrl(response).searchParams.get("done")).toBe("settled");
    }
    expect(resultUrl(await send(sheet.lines[0].id, "cors")).searchParams.get("refused")).toBe("already_settled");
    expect(await rows("SELECT id FROM events WHERE kind = 'decision'")).toHaveLength(3);
  });
});

async function totals(values: Record<string, number>) {
  await db.prepare("INSERT OR REPLACE INTO totals (id, as_of, data) VALUES (1, ?, ?)")
    .bind(now(), JSON.stringify(values)).run();
}

async function timed(person: string, line: string, sha: string, start: number, seconds: number, at: number) {
  return decideLine(db, { line, person, decision: randomId(16), answer: "a", at,
    review: { control: "a", scan: sha, sitting: start, served_at: at - seconds, delay: 0 } });
}

function figure(html: string, name: string) {
  return visible(html.match(new RegExp('data-f="' + name + '"[^>]*>([\\s\\S]*?)<\\/[^>]+>'))?.[1] ?? "");
}

it.each(["/review/flags", "/review/disputes", "/review/science"])("No sitting counter or Pause on %s", async path => {
  const { reviewer } = await desk();
  const html = await htmlAt(reviewer.browser, path);
  expect(html).toContain('class="fb"');
  expect(html).not.toMatch(/id="s-n"|id="pause"|href="\/review\/done/);
});

it("The bare screen on a line", async () => {
  const { reviewer } = await desk(), sheet = await addPage(1, three, 3);
  await totals({ lines_waiting: 1, flags_waiting: 3 });
  for (const line of sheet.lines.slice(0, 2)) await timed(reviewer.person, line.id, sheet.sha, 100, 9, 140);
  const response = await reviewer.browser.get("/review?sitting=100"), html = await response.text();
  expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  expect(html).not.toMatch(/<header|<footer|class="tabs"|st-left|Lines waiting|median|spk|Start settling/);
  expect(html).toContain('href="/take-part" aria-label="Leave settling: back to Take part"');
  expect(html).toContain('class="fb"');
  const bar = html.slice(0, html.indexOf("<main"));
  for (const label of ["SETTLE", file + " · p001 · l3", "2 settled", "Lines", "Translation flags 3", "Disputes", "Science decisions"])
    expect(visible(bar)).toContain(label);
  expect(link(bar, "Pause")).toBe("/review/done?collection=&sitting=100");
  expect(html).toContain("Report a problem with this scan");
  expect(html).toContain(file + " · d001 · p001");
  expect(html.length).toBeLessThan(40000);
});

it("Old deep links keep working", async () => {
  const { reviewer } = await desk();
  const first = await addPage(1, one, 1), second = await addPage(2, two, 2, { doc: 2 });
  for (const [url, page] of [["/review?document=" + encodeURIComponent(second.document), second], [linePath + "&sitting=100", first]] as const) {
    const { html, fields } = await offer(reviewer.browser, url);
    expect(fields.line).toBe(page.lines[0].id);
    expect(html).toContain('action="/review/line"');
    await settled(reviewer, fields, "a");
  }
});

it("The settling screen in production", async () => {
  const { reviewer } = await desk();
  const production = { ...env, ENVIRONMENT: "production" as const };
  for (const signed of [true, false]) {
    const response = await app.request("https://stillalone.org/review", signed ? { headers: { Cookie: reviewer.cookie } } : {}, production);
    expect(response.headers.get("X-Robots-Tag")).toBe(signed ? "noindex" : "noindex, nofollow");
  }
});

it("The end state counts what was stored", async () => {
  const { reviewer } = await desk(), sheet = await addPage(1, three, 3);
  await addPage(2, three, 3);
  let path = linePath + "&sitting=100";
  for (const answer of ["a", "b", "text", "illegible"]) {
    const { fields } = await offer(reviewer.browser, path);
    path = (await settled(reviewer, fields, answer, { text: "faded" })).url.href;
    if (answer === "a") {
      const first = visible(await htmlAt(reviewer.browser, "/review/done?sitting=100"));
      expect(first).toContain("1 reading chosen · 0 written · 0 can't read");
    }
  }
  for (let i = 0; i < 2; i++) path = link(await htmlAt(reviewer.browser, path), "Skip");
  await db.prepare("INSERT INTO events (at, kind, action, idem_key, document) VALUES (?, 'finished', 'merged', ?, ?)")
    .bind(now(), randomId(16), sheet.document).run();
  const done = await htmlAt(reviewer.browser, link(await htmlAt(reviewer.browser, path), "Pause"));
  for (const words of ["4 settled · 40 points", "2 readings chosen · 1 written · 1 can't read", "Documents this session helped finish", sheet.document])
    expect(visible(done)).toContain(words);
  expect(done).not.toMatch(/skipped|contact sheet|median|seconds/i);
});

it("Empty offers show the reason, the next queue and the first planned check", async () => {
  const { reviewer } = await desk();
  await totals({ flags_waiting: 3 });
  const html = await htmlAt(reviewer.browser, "/review");
  for (const word of ["No lines are waiting for you.", "1 collection is open", "Solar images", "5,869", "In preparation"])
    expect(visible(html)).toContain(word);
  expect(html.slice(html.indexOf("<main"))).toContain('href="/review/flags"');
  expect(link(html, "Three practice lines")).toBe("/take-part#practice");
  expect(link(html, "Back to Take part")).toBe("/take-part");
});

it("Can't find writes nothing", async () => {
  const { reviewer } = await desk(), sheet = await addPage(1, two, 2);
  const before = await snapshot(), { html } = await offer(reviewer.browser);
  const href = html.match(/id="find" href="([^"]+)"/)![1].replaceAll("&amp;", "&");
  expect(href).toBe(link(html, "Skip"));
  expect(visible(html)).toContain("Can't find this line on the page");
  expect(html).toContain("Sends it back. It never counts against you.");
  const next = await offer(reviewer.browser, href);
  expect(next.fields.line).toBe(sheet.lines[1].id);
  expect(figure(next.html, "n")).toBe("0");
  const old = href + Array.from({ length: 20 }, (_, i) => "&skip=old" + i).join("");
  expect((await offer(reviewer.browser, old)).fields.line).toBe(sheet.lines[0].id);
  const done = await htmlAt(reviewer.browser, link(next.html, "Pause"));
  expect((await offer(reviewer.browser, link(done, "Next line"))).fields.line).toBe(sheet.lines[0].id);
  expect(await snapshot()).toEqual(before);
});

it("Look for prints the shared text", async () => {
  const { reviewer } = await desk();
  for (const [i, [a, b, shared]] of [
    ["a Baía de Sol, em", "a Baía do Sol, em", "a Baía d_ Sol, em"],
    ["a Baía do Sol, em", "a Baía Sol, em", "a Baía _Sol, em"],
    ["o disco às 19h40 sobre a baía", "o disco as 19h40 sobre a baia", "o disco _a"],
    ["Hal", "Cop", ""],
  ].entries()) {
    const sheet = await addPage(i + 1, [a, b], compare(a, b).open.length, { doc: i + 1 });
    const { html } = await offer(reviewer.browser, "/review?document=" + sheet.document);
    if (shared) expect(visible(html)).toContain("Look for: " + shared);
    else expect(html).not.toContain("Look for:");
    if (i === 1) expect(html).toContain('<span class="note">Nothing here</span>');
  }
});

it("The document progress counts the document's lines in page order", async () => {
  const { reviewer } = await desk();
  const second = await addPage(2, two, 2), first = await addPage(1, one, 1);
  await decide(first.lines[0].id, "return-for-progress", reviewer.person, "neither");
  const replacement = (await pageLines(first.page)).find(l => l.status === "open")!;
  await decide(replacement.id, "settle-for-progress", reviewer.person);
  const html = await htmlAt(reviewer.browser, linePath);
  expect(visible(html)).toContain("Line 2 of 3 waiting in this document");
  expect(hidden(html, "line")).toBe(second.lines[0].id);
});

it("Forms and far-apart readings open outlined with a rough estimate", async () => {
  const { reviewer } = await desk();
  const text = (length: number, at: number, word: string) =>
    Array.from({ length }, (_, i) => i === at ? "Pin " + word : "Same entry " + i).join("\n");
  const sheet = await addPage(1, [text(40, 19, "copper"), text(40, 19, "silver")], 1);
  const short = await addPage(2, [text(29, 14, "copper"), text(29, 14, "silver")], 1);
  // Reading B has ten more lines above the same words, so the readings put the line at 49% and 59% of the page.
  const apart = await addPage(3, [text(40, 19, "copper"), Array(10).fill("Letterhead").join("\n") + "\n" + text(40, 19, "silver")], 2);
  const shown = async (page: string, kind: string | null, skip = "") => {
    await db.prepare("UPDATE units SET page_kind = ?, text_use = 'publish' WHERE id = ?").bind(kind, page).run();
    await db.prepare("UPDATE units SET text_use = 'held' WHERE id <> ?").bind(page).run();
    const html = await htmlAt(reviewer.browser, linePath + "&skip=" + skip);
    expect(html).toContain('class="est-mk"');
    expect(visible(html)).toMatch(/(Estimated place|Rough estimate) · line \d+ of \d+ · move with ↑ ↓/);
    return html.includes("Estimated place");
  };
  expect(await shown(sheet.page, "typed_text")).toBe(true);
  expect(await shown(sheet.page, "form_typed")).toBe(false);
  expect(await shown(sheet.page, null)).toBe(false);
  expect(await shown(short.page, "typed_text")).toBe(true);
  // The ten lines themselves are the page's first line for a person; the words below them are its second.
  expect(await shown(apart.page, "typed_text", apart.lines[0].id)).toBe(false);
  // Both readings have 30 lines: lines 9 and 12 are exactly a tenth of the page apart, lines 9 and 13 more.
  for (const [n, lower, strip] of [[4, 3, true], [5, 4, false]] as const) {
    const b = [...Array(lower).fill("Letterhead"), ...text(30, 8, "silver").split("\n").slice(0, 30 - lower)].join("\n");
    const edge = await addPage(n, [text(30, 8, "copper"), b], 3);
    expect(await shown(edge.page, "typed_text", edge.lines[0].id)).toBe(strip);
  }
});

it("Punctuation and illegible lines get their drawn layouts", async () => {
  const { reviewer } = await desk();
  const punct = await addPage(1, ["Mark , end", "Mark end"], 0);
  await db.prepare(`INSERT INTO lines (id, unit, collection, comparison, status, opened_at, a_start, a_end, b_start, b_end)
    SELECT 'punctuation-layout', ?, ?, id, 'open', 10, 5, 6, 5, 5 FROM events
    WHERE kind = 'items' AND action = 'compared' AND item = ?`).bind(punct.page, collection, punct.page).run();
  await thirdChecked(punct.page);
  const unclear = await addPage(2, ["Evaluation approved", "Evaluation [illegible]"], 1);
  const first = await offer(reviewer.browser);
  expect(first.html).toContain('class="pline"');
  expect(visible(first.html)).toContain("Show AShow B");
  expect(first.html).toMatch(/type="radio"[^>]*name="show"/);
  expect(first.html).toContain('class="reading frag frag-b"');
  expect(first.html).toContain('<span class="tx lb"><span class="note">Nothing here</span></span>');
  expect(first.html).toContain('<span class="tg">B</span><span class="tx"><span class="note">Nothing here</span></span>');
  const next = await htmlAt(reviewer.browser, link(first.html, "Skip"));
  expect(hidden(next, "line")).toBe(unclear.lines[0].id);
  expect(visible(next)).toContain("I can read it: approved");
  expect(next).toContain('<small>Reading A</small>I can read it: <mark>approved</mark>');
  expect(visible(next)).toContain("It is not readable");
  expect(next).toContain('class="readable-line"');
  for (const html of [first.html, next]) for (const value of ["a", "b"]) expect(html).toContain('name="answer" value="' + value + '"');
});

it("A field is absent from one reading", async () => {
  const { reviewer } = await desk();
  const sheet = await addPage(1, ["Time (local?)\n2300\nNext field", "Time 2300 (local?)\nNext field"], 2);
  const [first, second] = sheet.lines;
  expect(await publicLine(db, env.SCANS, collection, [second.id]))
    .toMatchObject({ line: { a: { before: "", span: " ", after: "" } } });
  expect(await publicLine(db, env.SCANS, collection, [first.id]))
    .toMatchObject({ line: { b: { before: "", span: "", after: "" } } });
  for (const browser of [reviewer.browser, device(env)]) {
    const a = await htmlAt(browser, linePath + "&skip=" + encodeURIComponent(second.id));
    expect(a).toContain('<span class="tg">A</span><span class="tx"><span class="note">Nothing here</span></span>');
    const b = await htmlAt(browser, linePath + "&skip=" + encodeURIComponent(first.id));
    expect(b).toContain('<span class="tg">B</span><span class="tx"><span class="note">Nothing here</span></span>');
    expect(b).not.toContain("Next field");
  }
});

it("Highlights compare code points and give empty and whitespace spans their labels", async () => {
  const { reviewer } = await desk();
  await addPage(1, ["Mark 😀a end", "Mark 😁a end"], 1);
  const first = await offer(reviewer.browser);
  expect(first.html).toContain("Mark <mark>😀</mark>a end");
  expect(first.html).toContain("Mark <mark>😁</mark>a end");
  // These open differences preserve the edge-case spans of an existing comparison.
  const spaces = await addPage(2, ["Pin copper", "Pin silver"], 1);
  await db.prepare("UPDATE lines SET a_start = 3, a_end = 4, b_start = 3, b_end = 3 WHERE id = ?")
    .bind(spaces.lines[0].id).run();
  const second = await htmlAt(reviewer.browser, link(first.html, "Skip"));
  expect(second).toContain('<span aria-label="space">␣</span>');
  expect(second).toContain('<span class="note">Nothing here</span>');
  expect(second).not.toContain("silver");
  const breaks = await addPage(3, ["Pin copper\nFlap amber", "Pin silver\nFlap teal"], 2);
  await db.prepare("UPDATE lines SET a_start = 10, a_end = 11, b_start = 10, b_end = 10 WHERE id = ?")
    .bind(breaks.lines[0].id).run();
  const third = await htmlAt(reviewer.browser, link(second, "Skip") + "&skip=" + breaks.lines[1].id);
  expect(third).toContain('<span aria-label="line break">⏎</span>');
  expect(third).toContain('<span class="note">Nothing here</span>');
  expect(third).not.toContain("silver");
});

it("The next line is drawn with the held answers counted and stores nothing", async () => {
  const { reviewer } = await desk();
  const sheet = await addPage(1, three, 3), start = now() - 100;
  await timed(reviewer.person, sheet.lines[0].id, sheet.sha, start, 8, start + 20);
  await timed(reviewer.person, sheet.lines[1].id, sheet.sha, start, 10, start + 30);
  // Existing accepted points bring this person's month to 100; the sitting still has 20.
  await db.prepare(`INSERT INTO ledger (event, source, person, work, collection, unit, points, month, at, status)
    SELECT id, id, ?, 'settling', ?, 'prior-month-work', 80, ?, ?, 'counted' FROM events WHERE kind = 'decision' LIMIT 1`)
    .bind(reviewer.person, collection, new Date(now() * 1000).toISOString().slice(0, 7), start - 1).run();
  await totals({ lines_waiting: 4, ["lines_waiting:" + collection]: 4 });
  const before = await snapshot();
  const path = linePath + "&sitting=" + start;
  const held = await htmlAt(reviewer.browser, path + "&held=9&held=12"), plain = await htmlAt(reviewer.browser, path);
  expect([figure(held, "n"), figure(plain, "n")]).toEqual(["4", "2"]);
  expect(held).not.toMatch(/median|id="spk"/);
  expect(await snapshot()).toEqual(before);
});

it("A sitting with no timed line shows no median", async () => {
  const { reviewer } = await desk();
  await addPage(1, one, 1);
  const html = await htmlAt(reviewer.browser, linePath);
  expect(figure(html, "n")).toBe("0");
  expect(html).not.toContain(" line from your agents");
  expect(html).not.toContain(" lines from your agents");
  expect(visible(html)).toContain("0 settled");
  expect(html).not.toContain("median ");
});

it("Held seconds are integers clamped to an hour and limited to twenty", async () => {
  const { reviewer } = await desk();
  await addPage(1, one, 1);
  const query = ["99999", "-4", "2.5", "oops", ...Array(18).fill("3"), "999"];
  const html = await htmlAt(reviewer.browser, linePath + query.map(s => "&held=" + s).join(""));
  expect(figure(html, "n")).toBe("20");
});

it("The line page carries every hook of the supplied script's markup contract", async () => {
  const { reviewer } = await desk();
  await addPage(1, one, 1);
  const html = await htmlAt(reviewer.browser, linePath);
  for (const id of ["rv", "toast", "scan", "zoom", "zoom-link", "decide", "neither",
    "text", "ins-i", "ins-q", "skip", "find", "pause", "help"]) expect(html).toContain('id="' + id + '"');
  expect(html).toContain('data-u="' + (linePath + "&sitting=" + hidden(html, "sitting")).replaceAll("&", "&amp;") + '"');
  expect(html).toContain('data-undone="Undone. The line is back."');
  expect(html).toContain('data-lost="That answer was not recorded."');
  for (const key of ["1", "2", "N", "I", "S", "Z", "P", "F", "ArrowUp", "ArrowDown", "?"])
    expect(html).toContain('aria-keyshortcuts="' + key + '"');
  const answers = [...html.matchAll(/<button\b[^>]*name="answer"[^>]*>/g)].map(m => m[0]);
  expect(answers).toHaveLength(4);
  for (const button of answers) expect(button).toContain("data-t=");
  expect(html).toMatch(/<a[^>]*id="skip"[^>]*data-t="Skipped. The line goes to someone else."/);
  expect(html).toMatch(/<button[^>]*type="reset"[^>]*>Cancel<\/button>/);
  expect(html).toMatch(/<input[^>]*id="neither"[\s\S]*class="qrow"[\s\S]*class="edit"/);
  expect(html).toMatch(/<input[^>]*type="checkbox"[^>]*id="neither"/);
  expect(html).toContain('data-t="Settled · &lt;b&gt;+10&lt;/b&gt;"');
});

const reviewAssets = import.meta.glob<string>([
  "../public/assets/review/v{1,2,3,4,5,6,7}/*", "../public/assets/v{2,3}/tokens.css",
], { query: "?raw", import: "default", eager: true });

it("Versioned Review assets fit their budgets and preserve the cached assets", async () => {
  const bytes = (path: string) => new TextEncoder().encode(reviewAssets["../public/assets/" + path]).byteLength;
  expect(bytes("review/v7/review.js")).toBeGreaterThan(0);
  expect(bytes("review/v7/review.js")).toBeLessThanOrEqual(6144);
  expect(bytes("review/v7/review.css")).toBeLessThanOrEqual(26000);
  expect(bytes("review/v5/review.js")).toBeLessThanOrEqual(4950);
  expect(bytes("review/v5/review.css")).toBeLessThanOrEqual(23950);
  for (const [path, digest] of [
    ["review/v1/review.css", "e2d4ce0c642922d4952761a3106349153ebaf1aef305d38ccb4d0744d0737970"],
    ["review/v1/review.js", "f65dba3fcb420aa5d07c42625fd8eb7df885d5d0d901ebc91e7ffd9eb9cbb347"],
    ["review/v2/review.js", "05b710a362bec38ab83b7fb6ebfe11e611500bbbaad99d0da5b9844476298214"],
    ["review/v2/review.css", "03faecfa8663a8153faa4eb01433a5a3ce19c95ce836457bfe1b37fc106b174f"],
    ["review/v3/review.js", "5d2608782a007c53e7a0d70b07bad72a169ee91ce9991583cfb89cba4458b8e9"],
    ["review/v4/review.js", "107bba155da80bd75ccd4f7d661b22796d240044a8c15527dcdb7f04da94402e"],
    ["v2/tokens.css", "d98e2c518402ccd60920f0ab9e16a064d95f3a652ea257443430f77ead6145fb"],
  ]) {
    expect(await hash(reviewAssets["../public/assets/" + path])).toBe(digest);
    const response = await env.ASSETS.fetch(origin + "/assets/" + path);
    expect(response.status).toBe(200);
    expect(await response.text()).toBe(reviewAssets["../public/assets/" + path]);
  }
  const previous = reviewAssets["../public/assets/v2/tokens.css"];
  const next = reviewAssets["../public/assets/v3/tokens.css"];
  const additions = /\n  --(?:hl-line|care-bg):[^\n]+/g;
  expect(next.replace(additions, "")).toBe(previous);
  const pairs = {
    "care-bg": ["#FBF3D6", "#2A2617"], "care-line": ["#E9CF7A", "#5C4F22"],
    "hl-line": ["#C99A10", "#F2C230"], "pic-bg": ["#F2EFE8", "#1A1F27"],
    paper: ["#EDE4CF", "#D6CCB3"], ink: ["#2F2B24", "#2A261F"],
    scrim: ["#0E1116", "#0E1116"], "scrim-shadow": ["rgba(0,0,0,.45)", "rgba(0,0,0,.45)"],
  };
  for (const [name, values] of Object.entries(pairs)) {
    expect([...next.matchAll(new RegExp("--" + name + ":([^;]+)", "g"))].map(m => m[1])).toEqual(values);
  }
  for (const value of ["#C99A10", "#F2C230", "#F2EFE8", "#1A1F27", "#EDE4CF", "#D6CCB3", "#2F2B24", "#2A261F", "#0E1116", "rgba(0,0,0,.45)"])
    expect(next).toContain(value);
  const { reviewer } = await desk();
  for (const path of ["/about", "/review", linePath, "/review/done", "/review/flags", "/missing"]) {
    const response = await reviewer.browser.get(path);
    expect(await response.text()).toContain('href="/assets/v6/tokens.css"');
  }
});

it("Every queue refuses a post without a person or from another origin", async () => {
  const { reviewer } = await desk();
  await addPage(1, one, 1);
  const { fields } = await offer(reviewer.browser);
  const before = await snapshot();
  // The flag, dispute and science suites also exercise their guards with their own live offers.
  for (const path of ["/review/line", "/review/flag", "/review/disputes/D-0001", "/review/science/ships/entry-1"]) {
    const body = { ...fields, answer: "a", choice: "a" };
    const visitor = await device(env).post(path, body);
    expect(await visitor.text()).toContain("Sign in");
    const denied = await app.request(origin + path, { method: "POST",
      headers: { Cookie: reviewer.cookie, Origin: "https://elsewhere.example" }, body: new URLSearchParams(body) }, env);
    expect(denied.status).toBe(403);
    expect(denied.headers.get("Cache-Control")).toBe("private, no-store");
  }
  for (const path of ["/review/done", "/review/flags", "/review/disputes", "/review/science"]) {
    const html = await htmlAt(device(env), path);
    expect(html).toContain("Sign in");
    expect(html).not.toMatch(/<header|<footer|<form|copper|silver|name="decision"/);
  }
  expect(await snapshot()).toEqual(before);
});

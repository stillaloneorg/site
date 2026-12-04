import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hash, now, randomId } from "../src/accounts/session";
import { agreedText, compare, type Choice, type Item } from "../src/desk/compare";
import { decideLine, recordReading } from "../src/desk/reading";
import { finishedDocuments, nextLine, openProjects, ownLines, publicLine, publicScanObject, scanObject,
  settledDocument, settledPage, settledText, sitting, unreadPages, type Closed } from "../src/desk/settle";
import { app } from "../src/index";
import { db, decide, fileRow, fooFighter, rows } from "./desk-fixtures";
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

beforeEach(() => { env = testEnv(); });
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

  async function read(text: string, reader: string, time: number, comparison?: { reading: number; items: Item[] }) {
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
    await read(b, agents[1], at, { reading: first.id, items });
  }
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
    if (visible(match[2]).trim() === label) return match[1].replaceAll("&amp;", "&");
  }
  throw new Error("Missing link: " + label);
}

function decisionFields(html: string) {
  const fields = {
    line: hidden(html, "line"), decision: hidden(html, "decision"), scan: hidden(html, "scan"),
    served_at: hidden(html, "served_at"), sitting: hidden(html, "sitting"), delay: hidden(html, "delay"),
    collection: hidden(html, "collection"),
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
  already_settled: "Someone settled this line first. Here is the next one.",
  own_work: "Your agents read this page. Someone else settles it.",
  changed: "The scan of this page changed after it was shown.",
  unavailable: "This page can no longer be settled.",
  project_paused: "This collection is paused.",
  bad_answer: "That answer was not recorded.",
  no_text: "Write the highlighted part before you send it.",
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
  expect(url.searchParams.get("done")).toBe("settled");
  expect(url.searchParams.has("refused")).toBe(false);
  expect(url.searchParams.get("sitting")).toBe(fields.sitting);
  expect(url.searchParams.get("collection")).toBe(fields.collection);
  expect(url.searchParams.getAll("skip")).toEqual(fields.skip === undefined ? [] : [fields.skip]);
  const event = await decisionEvent(fields.line, who.person);
  expect(event.detail).toMatchObject({ answer: answer === "illegible" ? "text" : answer,
    control: answer, scan: fields.scan || null });
  return { url, event };
}

it("A visitor sees neither reading and returns to /review after sign-in", async () => {
  const { reviewer } = await desk();
  await addPage(1, one, 1);
  // A previous minute's site-wide total differs from the one local open line.
  await db.prepare("INSERT INTO totals (id, as_of, data) VALUES (1, ?, ?)").bind(now(), '{"lines_waiting":783}').run();
  for (const path of ["/review", linePath]) {
    const visitor = device(env);
    const card = await htmlAt(visitor, path);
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
    const startForm = start.match(/<form\b[^>]*action="\/review\/line"[^>]*>[\s\S]*?<\/form>/i)?.[0];
    const method = startForm?.split(">")[0].match(/\bmethod="([^"]+)"/i)?.[1] ?? "get";
    expect(method.toLowerCase()).toBe("get");
    const select = startForm?.match(/<select\b[^>]*name="collection"[^>]*>[\s\S]*?<\/select>/)?.[0];
    expect(select).toMatch(/<option\b[^>]*value=""/);
    expect(select).toContain('value="' + collection + '"');
    expect(select).toContain(title);
    expect(visible(start)).toContain("783");
    expect(start).toContain("Start settling");
  }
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
  expect(before.html).toContain(earlierPage.document);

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
  expect(after.html).toContain(short.document);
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
    expect((await browser.get(sheet.scanUrl)).status).toBe(404);
    expect(await snapshot()).toEqual(before);
    await refused(browser, fields, "a", "own_work");
    const notice = visible(await htmlAt(browser, linePath + "&done=settled&refused=own_work"));
    expect(notice).toContain(notices.own_work);
    expect(notice).not.toContain("Recorded. +10");
  }
});

it("Only the current shown scan loads and a British page makes no image request", async () => {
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
  expect(new URL(link(html, "Zoom"), origin).href).toBe(url.href);
  const imageResponse = await browser.get(url.href);
  expect(imageResponse.status).toBe(200);
  expect(imageResponse.headers.get("Cache-Control")).toBe("private, no-store");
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
  expect(html).toMatch(/<mark\b[^>]*> copper<\/mark>/);
  expect(html).toMatch(/<mark\b[^>]*> silver<\/mark>/);
  for (const label of ["Reading A", "Reading B", "Neither", "Can't read it"]) expect(visible(html)).toContain(label);
  expect(visible(html)).toContain("Choose the reading that matches the page; the highlighted part is where they differ.");
  const label = html.match(/<label\b[^>]*for="text"[^>]*>([\s\S]*?)<\/label>/)?.[1] ?? "";
  expect(visible(label)).toBe("Write the highlighted part as the page shows it · pre-filled with reading A");
  const prompts = html.match(/<ul\b[^>]*class="review-prompts"[^>]*>([\s\S]*?)<\/ul>/)?.[1] ?? "";
  expect([...prompts.matchAll(/<li>([\s\S]*?)<\/li>/g)].map(item => visible(item[1]))).toEqual([
    "Choose reading A or B", "Neither: write the highlighted part yourself",
    "Can't read it: records [illegible]", "Skip: no points, someone else gets the line",
  ]);
  expect(html).toMatch(/<dl\b[^>]*\bid="keys"[^>]*\bhidden\b[^>]*>/);
  expect(html).toMatch(/<script\b[^>]*\bsrc="\/assets\/review\/v1\/review\.js"[^>]*>/);
  expect(html).toMatch(/<textarea\b[^>]*name="text"[^>]*\brequired\b[^>]*>copper<\/textarea>/);
  expect(visible(html)).toContain("Gap marks: [illegible] [?word?]");
  const inserts = html.match(/<p id="inserts" hidden(?:="")?>([\s\S]*?)<\/p>/)?.[1];
  expect(inserts).toBeDefined();
  for (const [id, label] of [["ins-i", "[illegible]"], ["ins-q", "[?…?]"]]) {
    const button = inserts?.match(new RegExp('<button\\b[^>]*\\bid="' + id + '"[^>]*>[\\s\\S]*?<\\/button>'))?.[0];
    expect(button).toMatch(/\btype="button"/);
    expect(visible(button ?? "")).toBe(label);
  }
  for (const value of ["a", "b", "illegible", "text"]) {
    const button = html.match(/<button\b[^>]*>/gi)?.find(tag =>
      tag.includes('name="answer"') && tag.includes('value="' + value + '"'));
    expect(button).toBeDefined();
    if (value === "text") expect(button).not.toMatch(/\bformnovalidate\b/);
    else expect(button).toMatch(/\bformnovalidate\b/);
  }
  expect(html).toContain("No lines settled in this sitting");
  const skip = link(html, "Skip");
  const empty = await htmlAt(browser, skip);
  expect(empty).toContain("Nothing is waiting here for you now.");
  expect(empty).toContain("–");
  const again = await htmlAt(browser, skip);
  expect(again).toContain("Nothing is waiting here for you now.");
  const { url } = await settled(reviewer, fields, "b");
  const recorded = await htmlAt(browser, url.href);
  expect(recorded).toContain("Recorded. +10");
  const busy = visible(await htmlAt(browser, url.href + "&refused=already_settled"));
  expect(busy).toContain("Someone settled this line first.");
  expect(busy).not.toContain("Here is the next one.");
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
  expect(await htmlAt(reviewer.browser, url.href)).toContain("Recorded. +10");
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

// The server cannot tell a whole line from a span, so only the words on the page guard against it; this test pins those words and records that the text is stored as typed.
it("A Neither text equal to the whole line is stored as typed", async () => {
  const { reviewer } = await desk();
  const sheet = await addPage(1, one, 1);
  const { fields, html } = await offer(reviewer.browser);
  expect(fields.line).toBe(sheet.lines[0].id);
  expect(html).toMatch(/<mark\b[^>]*> copper<\/mark>/);
  expect(visible(html)).toContain("Write the highlighted part as the page shows it · pre-filled with reading A");
  expect(visible(html)).toContain("Neither: write the highlighted part yourself");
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

it("Skip writes nothing, and Undo or closing the tab during the browser wait sends no POST", async () => {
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
  const sheet = await addPage(1, two, 2);
  const { fields, html } = await offer(reviewer.browser);
  const form = html.match(/<form\b[^>]*\bid="decide"[^>]*>[\s\S]*?<\/form>/i)?.[0];
  expect(form?.split(">")[0].toLowerCase()).toContain('method="post"');
  expect(form?.split(">")[0]).toContain('action="/review/line"');
  const held = form?.match(/<input\b[^>]*\bid="held"[^>]*>/)?.[0];
  expect(held).toContain('name="answer"');
  expect(held).toMatch(/\bdisabled\b/);
  const button = form?.match(/<button\b[^>]*\bvalue="a"[^>]*>[\s\S]*?<\/button>/)?.[0];
  expect(button).toContain('name="answer"');
  expect(visible(button!)).toContain("Reading A");
  await refused(reviewer.browser, { ...fields, decision: "invalid" }, "a", "bad_answer");
  await refused(reviewer.browser, { ...fields, line: "missing-kite-line" }, "a", "unknown_line");
  const before = await snapshot();
  const crossOrigin = await app.request(origin + "/review/line", { method: "POST",
    headers: { Cookie: reviewer.cookie, Origin: "https://elsewhere.example", "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ ...fields, answer: "a" }),
  }, env);
  expect(crossOrigin.status).toBe(403);
  expect(await snapshot()).toEqual(before);
  const { url, event } = await settled(reviewer, fields, "a");
  expect(event.detail).toMatchObject({ answer: "a", delay: 0 });
  expect(await rows("SELECT id FROM events WHERE kind = 'decision'")).toEqual([{ id: event.id }]);
  expect(hidden(await htmlAt(reviewer.browser, url.href), "line")).toBe(sheet.lines[1].id);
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
  expect(visible(second.html)).toContain("1 line");
  expect(visible(second.html)).not.toContain("1 lines");
  clock.mockReturnValue((t + 29) * 1000);
  const last = await settled(reviewer, second.fields, "b", { delay: "5" });
  expect(last.event.detail).toMatchObject({ seconds: 17, delay: 5, served_at: t + 12, sitting: t });
});

it("Skipped, undone and repeated decisions do not enter session timing", async () => {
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
  expect(current.html).toContain("No lines settled in this sitting");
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

  const readout = "This sitting: median 12 s a line, 2 lines";
  expect(visible(undone.html)).toContain(readout);
  const stop = new URL(link(undone.html, "Stop for now"), origin);
  expect(stop.pathname).toBe("/review/done");
  expect(stop.searchParams.get("sitting")).toBe(String(t));
  expect(stop.searchParams.get("collection")).toBe(collection);
  const done = await htmlAt(reviewer.browser, stop.href);
  expect(visible(done)).toContain(readout);
  expect(visible(done)).toContain("20 points");
  const resume = new URL(link(done, "Resume"), origin);
  expect(resume.pathname).toBe("/review/line");
  expect(resume.searchParams.get("sitting")).toBe(String(t));
  expect(resume.searchParams.get("collection")).toBe(collection);
  expect(resume.searchParams.has("skip")).toBe(false);
  expect(new URL(link(done, "Back to the dashboard"), origin).pathname).toBe("/dashboard");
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

  it("The offer locates line five on page seven of fourteen in a 26-line reading", async () => {
    const { reviewer } = await desk();
    const a = Array.from({ length: 26 }, (_, i) => i === 4 ? "Pin copper" : "Unchanged entry " + i);
    const b = a.map((text, i) => i === 4 ? "Pin silver" : text);
    // All three line endings occur, including a final break that is not a 27th line.
    const raw = (lines: string[]) => lines.map((text, i) => text + ["\r\n", "\r", "\n"][i % 3]).join("");
    const sheet = await addPage(7, [raw(a), raw(b)], 1);
    await db.batch(Array.from({ length: 14 }, (_, i) => i + 1).filter(n => n !== 7).map(n =>
      db.prepare(`INSERT INTO units (id, collection, document, file, holder_page, state, opened_at, changed_at)
        VALUES (?, ?, ?, ?, ?, 'not_started', 0, 0)`)
        .bind(file + "/p" + String(n).padStart(3, "0"), collection, sheet.document, file, n)));
    const result = await nextLine(db, env.SCANS, reviewer.person, { collection, skip: [] });
    expect(result.state).toBe("line");
    if (result.state !== "line") throw new Error("Expected a line");
    expect(result.line).toMatchObject({ id: sheet.lines[0].id, file, holder_page: 7,
      line_number: 5, line_count: 26, page_count: 14, progress: { place: 1, total: 1 } });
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

  it("The offer and ownLines count paired readable own lines in every state and scope", async () => {
    const { reviewer, owners } = await desk();
    await addPage(1, two, 2);
    await fooFighter("independent-reader", reviewer.person, readers[0].family, readers[0].model);
    const available = await addPage(2, one, 1, { agents: ["independent-reader", readers[1].id] });
    const person = owners[0].person;
    const choice = { collection, skip: [] as string[] };
    const result = await nextLine(db, env.SCANS, person, choice);
    expect(result).toMatchObject({ state: "line", own: 2, line: { id: available.lines[0].id } });
    expect(await ownLines(db, person, collection)).toBe(result.own);
    expect(await ownLines(db, person, null)).toBe(2);
    expect(await ownLines(db, person, "missing-collection")).toBe(0);
    expect(await nextLine(db, env.SCANS, person, { ...choice, skip: [available.lines[0].id] }))
      .toEqual({ state: "empty", withheld: [], own: 2 });
    await db.prepare("UPDATE units SET text_use = 'held' WHERE id = ?").bind(available.page).run();
    expect(await nextLine(db, env.SCANS, person, choice)).toEqual({ state: "own_work", own: 2 });
    expect(await nextLine(db, env.SCANS, person, { collection: "missing-collection", skip: [] }))
      .toEqual({ state: "empty", withheld: [], own: 0 });
    await db.prepare("UPDATE units SET text_use = 'held'").run();
    expect(await ownLines(db, person, collection)).toBe(0);
  });

  it("Unread pages count publishable first and second reads in open collections", async () => {
    await desk();
    await addPage(1, [one[0], null], 0);
    await addPage(2, [one[0], null], 0);
    await addPage(3, [one[0], null], 0);
    await addPage(4, [one[0], null], 0);
    await addPage(5, one, 1);
    await db.exec(`UPDATE units SET state = 'not_started', reading_a = NULL WHERE holder_page IN (1, 3, 4)`);
    await db.exec("UPDATE units SET text_use = 'held' WHERE holder_page = 3");
    await db.exec("UPDATE units SET scan_use = 'none' WHERE holder_page = 4");
    expect(await unreadPages(db, collection)).toBe(2);
    expect(await unreadPages(db, null)).toBe(2);
    expect(await unreadPages(db, "missing-collection")).toBe(0);
    await db.prepare("UPDATE projects SET state = 'paused' WHERE id = ?").bind(collection).run();
    expect(await unreadPages(db, null)).toBe(0);
  });

  it("Sitting seconds stay in decision order while the median uses a sorted copy", async () => {
    const { reviewer } = await desk();
    const sheet = await addPage(1, three, 3);
    // Equal event times also pin the id tie-break, independently of the seconds.
    for (const [i, seconds] of [30, 2, 9].entries()) {
      await decideLine(db, { line: sheet.lines[i].id, decision: "ordered-time-" + i, person: reviewer.person,
        answer: "a", at: 150, review: { control: "a", scan: sheet.sha, sitting: 100,
          served_at: 150 - seconds, delay: 0 } });
    }
    expect(await sitting(db, reviewer.person, 100)).toEqual({ median: 9, count: 3, points: 30, seconds: [30, 2, 9] });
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
    const { owners } = await desk();
    const held = await addPage(1, one, 1);
    const first = await addPage(2, one, 1);
    const second = await addPage(3, one, 1);
    await db.prepare("UPDATE units SET text_use = 'held' WHERE id = ?").bind(held.page).run();
    expect(await nextLine(db, env.SCANS, owners[0].person, { collection, skip: [] }))
      .toMatchObject({ state: "own_work" });
    const before = await snapshot();
    const result = await publicLine(db, env.SCANS, null, []);
    expect(result).toMatchObject({ state: "line", line: { id: first.lines[0].id, file,
      line_count: 1, page_count: 3, progress: { place: 2, total: 3 } } });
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
      (id, unit, collection, comparison, status, opened_at, a_start, a_end, b_start, b_end)
      SELECT ?, ?, collection, comparison, 'open', 0, a_start, a_end, b_start, b_end FROM lines WHERE id = ?`)
      .bind("bounded-line-" + i, file + "/p" + String(i + 1).padStart(3, "0"), last.lines[0].id)));
    expect(await publicLine(db, env.SCANS, collection, [])).toEqual({ state: "empty", withheld: [] });
    // Moving just the 100th line out of the open index admits the real, paired p101.
    await db.prepare("UPDATE lines SET status = 'returned' WHERE id = 'bounded-line-99'").run();
    expect(await publicLine(db, env.SCANS, collection, []))
      .toMatchObject({ state: "line", line: { id: last.lines[0].id } });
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

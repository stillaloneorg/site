import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { hash, now, randomId, safeNext } from "../src/accounts/session";
import { ask, send } from "../src/desk/leases";
import { publishTotals, readTotals } from "../src/desk/totals";
import { fileReport } from "../src/disputes/file";
import { decideDispute } from "../src/disputes/review";
import { app } from "../src/index";
import { topTierModels } from "../src/science/rule";
import { eligiblePath } from "../src/tracking/consent";
import { db, rows } from "./desk-fixtures";
import { person, published } from "./dispute-fixtures";
import { device, hidden, origin, testEnv } from "./helpers/sign-in";
import { translationFixtures } from "./translation-fixtures";

let environment: ReturnType<typeof testEnv>;
let target: { document: string; page: string };
const fixtures = () => translationFixtures(() => environment);
const text = (html: string) => html.replace(/<[^>]*>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ");
async function browser(id = "person") {
  const token = randomId(32);
  await db.prepare("INSERT INTO sessions (id_hash, person, created_at, last_seen) VALUES (?, ?, ?, ?)")
    .bind(await hash(token), id, now(), now()).run();
  return device(environment, "__Host-sa_session=" + token);
}
async function file(extra: Record<string, unknown> = {}) {
  const result = await fileReport(db, environment.SCANS, { agent: "filer-agent" }, {
    request: randomId(16), ...target, side: "original", first: "l1", last: "l1", revision: 1,
    kind: "misread", proposal: "Corrected paper", reason: "The ink supports this.", evidence: "Compare page 4.", ...extra,
  }, origin);
  expect(result.status).toBe("filed");
  return "report" in result ? String(result.report) : "";
}
async function vote(n: number, choice: string) {
  const job = await ask(db, environment.SCANS, "review-" + n, origin, undefined);
  if (!("lease" in job) || !job.lease) throw new Error("Missing dispute lease");
  return send(db, environment.SCANS, "review-" + n, job.lease, undefined, undefined, undefined,
    undefined, "Private reviewer reason " + n, undefined, choice);
}
async function waiting(extra: Record<string, unknown> = {}) {
  const ref = await file(extra);
  await vote(0, "accept"); await vote(1, "keep"); await vote(2, "cannot_tell");
  return ref;
}
async function form() {
  const who = await browser();
  const html = await (await who.get("/review/disputes/D-0001")).text();
  return { who, fields: { decision: hidden(html, "decision"), third: hidden(html, "third"), choice: "accept", reason: "The ink is clear." } };
}
const snapshot = () => db.prepare("SELECT (SELECT count(*) FROM events) AS events, (SELECT count(*) FROM ledger) AS ledger").first();
// Additional queue rows mirror fileReport and sendDispute without repeating the reading fixture.
async function copies(count: number) {
  for (let id = 2; id <= count; id++) {
    const filed = await db.prepare(`INSERT INTO events (at, kind, action, idem_key, person, agent, collection, document, item, detail)
      SELECT at, kind, action, ?, person, NULL, collection, document, ?, detail FROM events WHERE id = (SELECT filed FROM disputes WHERE id = 1) RETURNING id`)
      .bind("report:copy-" + id, String(id)).first<number>("id");
    await db.prepare(`INSERT INTO disputes (id, filed, collection, document, page, side, first, last, revision, language, since, vote_1, vote_2, third, state)
      SELECT ?, ?, collection, document, page, side, first, last, revision, language, since, vote_1, vote_2, third, 'open' FROM disputes WHERE id = 1`)
      .bind(id, filed).run();
  }
}

beforeEach(async () => {
  environment = testEnv();
  for (const id of ["owner-a", "owner-b", "settler", "filer", "person", "other-person", "voter-0", "voter-1", "voter-2"]) {
    await person(id); await db.prepare("UPDATE people SET handle = ? WHERE id = ?").bind(id.replaceAll("-", "_"), id).run();
  }
  await fixtures().agent("reader-a", "owner-a"); await fixtures().agent("reader-b", "owner-b", "gpt");
  await fixtures().agent("filer-agent", "filer");
  for (const [n, model] of topTierModels.slice(0, 3).entries()) await fixtures().agent("review-" + n, "voter-" + n, "claude", model);
  target = await published(environment);
});
afterEach(() => vi.restoreAllMocks());

it("public open stages hide every reviewer identity and answer", async () => {
  await file();
  for (const [n, chip] of ["Waiting for the first reviewer", "Waiting for the second reviewer", "Waiting for a third reviewer", "Waiting for a third reviewer"].entries()) {
    const reply = await app.request(origin + "/disputes/D-0001", {}, environment), html = await reply.text();
    expect(reply.status).toBe(200); expect(html).toContain(chip); expect(html).toContain("Reviewer answers are hidden until the decision.");
    expect(html).toContain('class="dispute-chip waiting"');
    for (const secret of [...topTierModels, "voter_0", "voter_1", "voter_2", "Private reviewer reason", "@filer"]) expect(html).not.toContain(secret);
    expect(html).not.toContain('class="pip"');
    if (n < 3) await vote(n, ["accept", "keep", "cannot_tell"][n]);
  }
});
it("public decisions identify people agents and the third abstention only after closure", async () => {
  await waiting(); const { who, fields } = await form(); await who.post("/review/disputes/D-0001", fields);
  const html = await (await app.request(origin + "/disputes/D-0001", {}, environment)).text();
  for (const value of ["Decision", "Change accepted", "Decided", "UTC", "@person", topTierModels[0] + ", agent of @voter_0", "Could not tell", "Filed by an agent of @filer", "Awaiting publication", "Decided wording"]) expect(text(html)).toContain(value);
  expect(html).not.toContain("<th");
});
it("public decisions call a deleted filer former volunteer", async () => {
  await file(); await vote(0, "keep"); await vote(1, "keep");
  await db.prepare("UPDATE people SET deleted_at = 1 WHERE id = 'filer'").run();
  const html = await (await app.request(origin + "/disputes/D-0001", {}, environment)).text();
  expect(html).toContain("former volunteer"); expect(html).not.toContain("@filer"); expect(html).toContain("Published wording unchanged");
});
it("public unknown malformed and held reports answer the drawn 404", async () => {
  await file(); await db.prepare("UPDATE units SET text_use = 'held' WHERE id = ?").bind(target.page).run();
  for (const ref of ["D-9999", "D-42", "D-0001"]) {
    const response = await app.request(origin + "/disputes/" + ref, {}, environment);
    expect(response.status).toBe(404); expect(await response.text()).toContain("Report not found.");
  }
});
it("public reports keep private no-cache and show the signed-in account without a line count", async () => {
  await file();
  const guest = await app.request(origin + "/disputes/D-0001", {}, environment);
  const member = await (await browser()).get("/disputes/D-0001");
  for (const response of [guest, member]) {
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-cache");
  }
  const header = /<header\b[^>]*>[\s\S]*?<\/header>/;
  expect((await guest.text()).match(header)?.[0]).toContain("Sign in");
  const account = (await member.text()).match(header)?.[0];
  expect(account).toContain("@person");
  expect(account).not.toContain("Sign in");
  expect(account).not.toContain('class="for-you"');
});
it("public reports exclude measurement while Review keeps its loader", async () => {
  await waiting(); Object.assign(environment, { GA4_MEASUREMENT_ID: "G-TEST123", CLARITY_PROJECT_ID: "clarity-test" });
  const cookie = "__Host-sa_analytics=granted; __Host-sa_recordings=granted";
  const publicHtml = await (await app.request(origin + "/disputes/D-0001", { headers: { Cookie: cookie } }, environment)).text();
  const reviewHtml = await (await app.request(origin + "/review/disputes", { headers: { Cookie: cookie } }, environment)).text();
  expect(publicHtml).not.toContain("/measure.js"); expect(reviewHtml).toContain("/assets/tracking/v4/measure.js");
  expect(eligiblePath("/disputes/D-0001")).toBe(false); expect(eligiblePath("/review/disputes")).toBe(true);
});
it("public claims are escaped and unavailable reads show gaps", async () => {
  await file({ reason: '<img src=x onerror="alert(1)">' });
  expect(await (await app.request(origin + "/disputes/D-0001", {}, environment)).text()).toContain("&lt;img");
  const prepare = db.prepare.bind(db); vi.spyOn(db, "prepare").mockImplementation(sql => { if (sql.includes("FROM disputes d")) throw new Error("read failed"); return prepare(sql); });
  const html = await (await app.request(origin + "/disputes/D-0001", {}, environment)).text();
  expect(html).toContain("Not available right now."); expect(html).toContain("—");
});
it("Review signed out shows its sign-in card and hides private counts", async () => {
  const html = await (await app.request(origin + "/review/disputes", {}, environment)).text();
  expect(html).toContain("This page needs an account."); expect(html).toContain("Sign in"); expect(html).toContain("/review/disputes");
  expect(html).not.toContain('class="n"');
});
it("Review empty queue has the drawn empty state and no outcomes bar", async () => {
  await publishTotals(db, now()); const html = await (await (await browser()).get("/review/disputes")).text();
  expect(html).toContain("No disputes waiting"); expect(html).toContain("No decisions yet"); expect(html).not.toContain('class="ends-bar"');
  expect(html).toContain("How the last 50 ended");
});
it("Review lists one waiting report and paginates 21 reports by since and number", async () => {
  await waiting(); await publishTotals(db, now()); const who = await browser();
  let html = await (await who.get("/review/disputes")).text(); expect(text(html)).toContain("1 open"); expect(html).toContain("Is the change right?");
  expect(html.match(/<h1[ >]/g)).toHaveLength(1);
  expect(html).toContain('class="ref" title="D-0001"');
  await copies(21); await publishTotals(db, now()); html = await (await who.get("/review/disputes")).text();
  expect(text(html)).toContain("21 open"); expect(html).toContain("More reports"); expect(html).not.toContain('href="/review/disputes/D-0021');
  const more = html.match(/href="([^"]+)"[^>]*>More reports/)?.[1]; expect(more).toBeDefined();
  const next = await (await who.get(more!.replaceAll("&amp;", "&"))).text(); expect(next).toContain("/review/disputes/D-0021");
});
it("Review never lists the places still held by agents", async () => {
  await file(); const who = await browser();
  for (let n = 0; n < 3; n++) {
    expect(await (await who.get("/review/disputes")).text()).not.toContain('class="dr"');
    await vote(n, ["accept", "keep", "cannot_tell"][n]);
  }
  expect(await (await who.get("/review/disputes")).text()).toContain("Waiting for third review");
});
it("Review names every independence lock and never offers the evidence to its owner", async () => {
  await waiting();
  for (const [id, reason] of [["filer", "You filed or joined this report."], ["owner-a", "Your agent worked on this passage."], ["settler", "You worked on this passage."], ["voter-0", "Your agent reviewed this report."]]) {
    const who = await browser(id), html = await (await who.get("/review/disputes")).text();
    expect(text(html)).toContain(reason); expect(html).toContain("Someone else will review this one.");
    expect(html).toContain("No disputes you can review right now."); expect(html).not.toContain("Private reviewer reason");
    expect(await (await who.get("/review/disputes/D-0001")).text()).not.toContain("Private reviewer reason");
  }
  await db.prepare("INSERT INTO dispute_people (dispute, person, role, at) VALUES (1, 'person', 'voter', 0)").run();
  expect(await (await (await browser()).get("/review/disputes")).text()).toContain("You already reviewed this report.");
});
it("Review shows the first two anonymous answers only at the eligible third place, never the third agent's", async () => {
  await waiting(); const html = await (await (await browser()).get("/review/disputes/D-0001")).text();
  for (const label of ["First answer", "Second answer", "Private reviewer reason 0", "Private reviewer reason 1"]) expect(html).toContain(label);
  // P289 (P259): the third agent's answer is never shown to the person who settles.
  for (const third of ["Third answer", "Could not tell", "Private reviewer reason 2"]) expect(html).not.toContain(third);
  for (const secret of [...topTierModels, "@voter_0", "@voter_1", "@voter_2", "@filer"]) expect(html).not.toContain(secret);
  expect(html).toContain("data-private"); expect(html).toContain('name="third"');
  // Only a marked answer carries a wording line; the scan tools carry their drawn icons.
  expect(html).not.toContain('class="mk"');
  // The full-size scan yields to the stylesheets (LCP, fix round).
  expect(html).toContain('<img src="/review/scan?');
  expect(html).toMatch(/<img src="\/review\/scan\?[^"]*" alt="Page scan" fetchpriority="high"/);
  expect(html).toMatch(/<label class="tool" for="dispute-zoom"><svg[^]*?<\/svg><span class="tl">Zoom<\/span><\/label>/);
  expect(html).toMatch(/popovertarget="dispute-whole" aria-label="Whole page"><svg[^]*?<\/svg><span class="tl">Whole page<\/span>/);
});
it("Review strikes the removed words under an accepted removal", async () => {
  await waiting({ first: "l4", last: "l4", kind: "extra", remove: true });
  expect(await (await (await browser()).get("/review/disputes/D-0001")).text()).toContain('<p class="mk"><s>Last line</s></p>');
});
it("public and Review pages name the mark and other kinds in the design's words", async () => {
  await file({ kind: "mark" }); await file({ first: "l2", last: "l2", kind: "other" });
  expect(text(await (await app.request(origin + "/disputes/D-0001", {}, environment)).text())).toContain("Kind A mark is wrong");
  expect(text(await (await app.request(origin + "/disputes/D-0002", {}, environment)).text())).toContain("Kind Something else about this passage");
});
it("Review English asks a source language and filters the queue to matching reports", async () => {
  const english = await published(environment, "pt", "portuguese"); await waiting({ ...english, side: "english", kind: "meaning" });
  await published(environment, "es", "spanish"); await published(environment, "de", "unpublished", false);
  await db.prepare("UPDATE projects SET state = 'paused' WHERE id = 'spanish'").run();
  const who = await browser(); let html = await (await who.get("/review/disputes/D-0001")).text();
  expect(html).toContain("This report needs a reviewer who reads Portuguese."); expect(html).toContain("Which source language do you read?"); expect(html).toContain('value="pt"'); expect(html).toContain('value="es"'); expect(html).not.toContain('value="de"'); expect(html).not.toContain('value="en"'); expect(html).not.toContain("Private reviewer reason");
  html = await (await who.get("/review/disputes?lang=pt")).text(); expect(html).toContain("Source text"); expect(html).toContain("Second answer");
  const scan = html.match(/<img[^>]*src="([^"]+)"/)?.[1]?.replaceAll("&amp;", "&"); expect(scan).toContain("lang=pt");
  expect((await who.get(scan!.replace("lang=pt", "lang=es"))).status).toBe(404);
  html = await (await who.get("/review/disputes?lang=es")).text(); expect(html).toContain("Nothing waiting in your language."); expect(html).not.toContain("Second answer");
});
it("Review decisions close and display the outcome with public and next links", async () => {
  await waiting(); const { who, fields } = await form(); const reply = await who.post("/review/disputes/D-0001", fields);
  expect(reply.status).toBe(200); const html = await reply.text();
  for (const value of ["Change accepted", "View decision", "Next dispute"]) expect(html).toContain(value);
  expect(html).toMatch(/class="dispute-phone-stage"><span class="dispute-chip accepted"/);
  expect(await rows("SELECT state, outcome FROM disputes WHERE id = 1")).toEqual([{ state: "closed", outcome: "accepted" }]);
});
it("public uncertain decisions keep the marked wording awaiting publication", async () => {
  await waiting(); const { who, fields } = await form();
  await who.post("/review/disputes/D-0001", { ...fields, choice: "uncertain", wording: "[?Corrected?] paper" });
  const html = await (await who.get("/disputes/D-0001")).text();
  for (const value of ["Marked uncertain", "Decided wording", "[?Corrected?] paper", "Awaiting publication"]) expect(html).toContain(value);
});
it("Review refuses a direct decision by every barred participant without storing anything", async () => {
  await waiting(); const { fields } = await form();
  for (const id of ["filer", "owner-a", "settler", "voter-0"]) {
    const who = await browser(id), before = await snapshot();
    const reply = await who.post("/review/disputes/D-0001", { ...fields, decision: randomId(16) });
    expect(reply.status).toBe(422); expect(await reply.text()).toContain("We could not verify who worked on this passage.");
    expect(await snapshot()).toEqual(before);
  }
});
it("Review excludes a report when the current document rights change", async () => {
  await waiting(); const { who, fields } = await form();
  await db.prepare("UPDATE projects SET state = 'approved' WHERE id = 'paper'").run();
  const before = await snapshot(), list = await (await who.get("/review/disputes")).text();
  expect(list).not.toContain('class="dr"'); expect(list).not.toContain("Private reviewer reason");
  for (const reply of [await who.get("/disputes/D-0001"), await who.get("/review/disputes/D-0001"), await who.post("/review/disputes/D-0001", fields)]) {
    expect(reply.status).toBe(404); const html = await reply.text();
    expect(html).toContain("Report not found."); expect(html).not.toContain("Private reviewer reason");
  }
  expect(await snapshot()).toEqual(before);
});
it("Review labels a single closure and displays its counted outcome", async () => {
  await file(); await vote(0, "keep"); await vote(1, "keep"); await publishTotals(db, now());
  const html = await (await (await browser()).get("/review/disputes")).text();
  expect(html).toContain("How the last one ended"); expect(html).toContain('class="ends-bar"');
  expect(text(html)).toMatch(/Text kept 1/);
});
it("Review uncertain wording refuses missing marks and keeps fields before accepting marked words", async () => {
  await waiting(); const { who, fields } = await form();
  let reply = await who.post("/review/disputes/D-0001", { ...fields, choice: "uncertain", wording: "Corrected paper" });
  expect(reply.status).toBe(422); let html = await reply.text(); expect(html).toContain("Show the wording with the uncertain part marked."); expect(html).toContain(fields.decision); expect(html).toContain(fields.reason);
  reply = await who.post("/review/disputes/D-0001", { ...fields, choice: "uncertain", wording: "[?Corrected?] paper" });
  html = await reply.text(); expect(html).toContain("Marked uncertain");
});
it("Review refuses missing choices missing reasons and a 141-character reason without writes", async () => {
  await waiting(); const { who, fields } = await form(); const before = await snapshot();
  for (const [change, message] of [[{ choice: "" }, "Choose a decision."], [{ reason: "" }, "Give a reason for your decision."], [{ reason: "x".repeat(141) }, "Give a reason for your decision."]] as const) {
    const reply = await who.post("/review/disputes/D-0001", { ...fields, ...change }); expect(reply.status).toBe(422); expect(await reply.text()).toContain(message); expect(await snapshot()).toEqual(before);
  }
});
it("Review late decisions show closed and store nothing", async () => {
  await waiting(); const { who, fields } = await form();
  expect(await decideDispute(db, { report: 1, third: Number(fields.third), person: "other-person", decision: randomId(16), choice: "keep", reason: "Clear ink" })).toMatchObject({ status: "closed" });
  const before = await snapshot(), reply = await who.post("/review/disputes/D-0001", fields);
  expect(await reply.text()).toContain("This report has closed."); expect(await snapshot()).toEqual(before);
});
it("Review retries the same decision id with exactly one stored vote", async () => {
  await waiting(); const { who, fields } = await form(); await who.post("/review/disputes/D-0001", fields);
  const before = await snapshot(); const reply = await who.post("/review/disputes/D-0001", fields);
  expect(await reply.text()).toContain("Change accepted"); expect(await snapshot()).toEqual(before);
  expect(await rows("SELECT id FROM events WHERE kind = 'dispute' AND idem_key = ?", "vote:" + fields.decision)).toHaveLength(1);
});
it("Review uncertain delivery keeps the decision id for Try again", async () => {
  await waiting(); const { who, fields } = await form(); const prepare = db.prepare.bind(db);
  vi.spyOn(db, "prepare").mockImplementation(sql => { if (sql.includes("SELECT f.detail FROM disputes")) throw new Error("uncertain delivery"); return prepare(sql); });
  const html = await (await who.post("/review/disputes/D-0001", fields)).text();
  expect(html).toContain("We could not confirm your decision was recorded."); expect(html).toContain("Try again"); expect(hidden(html, "decision")).toBe(fields.decision);
});
it("Review Skip writes nothing and keeps the skipped number in the next address", async () => {
  await waiting(); await copies(2); const who = await browser(), before = await snapshot();
  const html = await (await who.get("/review/disputes/D-0001")).text();
  const href = html.match(/href="([^"]+)"[^>]*>Skip<\/a>/)?.[1]?.replaceAll("&amp;", "&"); expect(href).toContain("skip=1");
  const next = await who.get(href!); expect(next.status).toBe(303); expect(next.headers.get("Location")).toContain("D-0002"); expect(next.headers.get("Location")).toContain("skip=1");
  expect(await snapshot()).toEqual(before);
});
it("Review failed queue reads show a gap without an empty-queue claim", async () => {
  await waiting(); await publishTotals(db, now()); const who = await browser(), prepare = db.prepare.bind(db);
  vi.spyOn(db, "prepare").mockImplementation(sql => { if (sql.includes("FROM disputes d INDEXED BY disputes_open")) throw new Error("queue unavailable"); return prepare(sql); });
  for (const path of ["/review/disputes", "/review/disputes?skip=1"]) {
    const reply = await who.get(path), html = await reply.text();
    expect(reply.status).toBe(200); expect(reply.headers.get("Cache-Control")).toBe("private, no-store");
    expect(html).toContain("Not available right now."); expect(html).toContain("—"); expect(html).not.toContain("No disputes waiting"); expect(html).not.toContain("No disputes you can review right now.");
  }
});
it("Review queues share the waiting total on Settle flags and Disputes", async () => {
  await waiting(); await file({ first: "l2", last: "l2" }); await publishTotals(db, now()); const who = await browser();
  for (const path of ["/review", "/review/flags", "/review/disputes"]) {
    const html = await (await who.get(path)).text(); expect(html).toMatch(/href="\/review\/disputes"[^>]*>Disputes <span class="n">1<\/span>/);
    expect(html).not.toContain("Not available yet.");
    if (path.endsWith("disputes")) expect(html).toMatch(/href="\/review\/disputes" aria-current="page"/);
  }
});
it("Review return addresses preserve exactly the disputes queue", () => {
  expect(safeNext("/review/disputes", origin)).toBe("/review/disputes"); expect(safeNext("/review/line", origin)).toBe("/review"); expect(safeNext("/review/disputes/D-0001", origin)).toBe("/review");
});
it("Review queue detail POST and guard refusals use private no-store", async () => {
  await waiting(); const { who, fields } = await form();
  const refused = await app.request(origin + "/review/disputes/D-0001", { method: "POST", headers: { Cookie: who.cookie("__Host-sa_session"), Origin: "https://elsewhere.test", "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(fields) }, environment);
  expect(refused.status).toBe(403);
  for (const reply of [await who.get("/review/disputes"), await who.get("/review/disputes/D-0001"), await who.post("/review/disputes/D-0001", fields), await app.request(origin + "/review/disputes", {}, environment), refused]) expect(reply.headers.get("Cache-Control")).toBe("private, no-store");
});
it("Review scan rechecks current rights independence digest and holder permission", async () => {
  await waiting(); const who = await browser(); const html = await (await who.get("/review/disputes/D-0001")).text();
  const scan = html.match(/<img[^>]*src="([^"]+)"/)?.[1]?.replaceAll("&amp;", "&"); expect(scan).toContain("/review/scan?");
  expect((await who.get(scan!)).status).toBe(200); expect((await (await browser("owner-a")).get(scan!)).status).toBe(404);
  const wrongDigest = new URL(scan!, origin); wrongDigest.searchParams.set("v", "0".repeat(64));
  expect((await who.get(wrongDigest.pathname + wrongDigest.search)).status).toBe(404);
  await db.prepare("UPDATE units SET text_use = 'held' WHERE id = ?").bind(target.page).run(); expect((await who.get(scan!)).status).toBe(404);
  await db.prepare("UPDATE units SET text_use = 'publish', scan_use = 'holder_link', holder_url = ? WHERE id = ?").bind(origin + "/holder", target.page).run();
  expect((await who.get(scan!)).status).toBe(404); expect(text(await (await who.get("/review/disputes/D-0001")).text())).toContain("This page's scan is on the holder's site.");
});
it("Review scan uses the page copy as the Review line does", async () => {
  await waiting();
  const bytes = "Invented page copy", digest = await hash(bytes);
  await environment.SCANS.put("scans/" + target.page + ".page", bytes, { httpMetadata: { contentType: "image/png" }, customMetadata: { sha256: digest } });
  await db.prepare("UPDATE units SET scan_page_sha256 = ? WHERE id = ?").bind(digest, target.page).run();
  const who = await browser(); const html = await (await who.get("/review/disputes/D-0001")).text();
  const scan = new URL(html.match(/<img[^>]*src="([^"]+)"/)![1].replaceAll("&amp;", "&"), origin);
  expect([scan.searchParams.get("size"), scan.searchParams.get("v")]).toEqual(["page", digest]);
  const reply = await who.get(scan.pathname + scan.search);
  expect(reply.status).toBe(200); expect(await reply.text()).toBe(bytes);
});
it("An uncertain decision that restores the published words says so, and the record links use row 16's addresses", async () => {
  const doc = await published(environment, "en", "marked", true, "Paper [illegible]");
  target = doc; await file({ proposal: "Paper copper" });
  for (const n of [0, 1]) {
    const job = await ask(db, environment.SCANS, "review-" + n, origin, undefined);
    if (!("lease" in job) || !job.lease) throw new Error("Missing dispute lease");
    await send(db, environment.SCANS, "review-" + n, job.lease, undefined, undefined, undefined, undefined, "Reason " + n, undefined, "uncertain", "Paper [illegible]");
  }
  const page = await (await (await browser("other-person")).get("/disputes/D-0001")).text();
  expect(page).toContain("Published wording unchanged"); expect(page).not.toContain("Awaiting publication");
  const dashboard = await (await (await browser("filer")).get("/dashboard")).text();
  expect(dashboard).toContain("Published wording unchanged"); expect(dashboard).not.toContain("Awaiting publication");
  const [holder, page1] = [doc.page.split("/").slice(0, -1).join("/"), doc.page.split("/").at(-1)];
  expect(page).toContain(`href="/archive/${holder}/${page1}/l1">Back to the line`);
  // Mutation: drop "?page=" from archiveLinks' whole (the Document page then opens its first page).
  expect(page).toContain(`href="/archive/${doc.document}?page=${page1}">Whole page`);
});
it("totals publish seven dispute figures from the last 50 excluding held documents", async () => {
  await waiting(); await copies(54);
  await db.exec("UPDATE disputes SET state = 'closed', closed_at = id, outcome = CASE id % 4 WHEN 0 THEN 'accepted' WHEN 1 THEN 'kept' WHEN 2 THEN 'uncertain' ELSE 'overtaken' END WHERE id > 2");
  await file({ first: "l2", last: "l2" });
  const held = await published(environment, "en", "held"); await file({ ...held }); await db.prepare("UPDATE units SET text_use = 'held' WHERE id = ?").bind(held.page).run();
  // A collection moved back to approved counts nowhere, open or closed.
  const approved = await published(environment, "en", "approved"); await file({ ...approved }); await file({ ...approved, first: "l2", last: "l2" });
  await db.exec("UPDATE projects SET state = 'approved' WHERE id = 'approved'; UPDATE disputes SET state = 'closed', closed_at = 1000, outcome = 'accepted' WHERE id = (SELECT max(id) FROM disputes)");
  await publishTotals(db, now()); const { values } = await readTotals(db);
  expect(Object.fromEntries(Object.entries(values).filter(([key]) => key.startsWith("disputes_")))).toEqual({ disputes_open: 3, disputes_waiting: 2, disputes_last: 50, disputes_last_accepted: 12, disputes_last_kept: 13, disputes_last_uncertain: 13, disputes_last_overtaken: 12 });
});
it("Totals unread", async () => {
  const who = await browser();
  await db.exec("DELETE FROM totals");
  const html = await (await who.get("/review/disputes")).text();
  expect(html).toContain('Disputes <span class="n">–</span>');
  expect(html).toContain("How the last 50 ended");
  expect(html).toContain("DISPUTE");
  expect(html).not.toMatch(/<header|<footer|class="tabs"/);
});

it("totals missing dispute keys render gaps rather than zero", async () => {
  await db.prepare("INSERT INTO totals (id, as_of, data) VALUES (1, ?, '{}')").bind(now()).run();
  const html = await (await (await browser()).get("/review/disputes")).text(); expect(text(html)).toContain("– open"); expect(html).toContain("How the last 50 ended");
  expect((await readTotals(db)).values.disputes_waiting).toBeNull();
});
it("design includes the immutable disputes stylesheet and explicit measurement exclusion", async () => {
  const sheets = import.meta.glob<string>("../public/assets/disputes/v2/disputes.css", { query: "?raw", import: "default", eager: true });
  const css = sheets["../public/assets/disputes/v2/disputes.css"]; expect(css).toBeDefined();
  expect(css).toContain(":has("); expect(css).toContain("1240px"); expect(css).toContain("820px"); expect(css).not.toMatch(/#[\da-f]{3,8}\b|\brgba?\(/i);
  expect(eligiblePath("/disputes/:ref")).toBe(false);
});

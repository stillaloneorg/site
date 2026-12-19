import { expect, it } from "vitest";
import { app } from "../src/index";
import { now } from "../src/accounts/session";
import { publishTotals } from "../src/desk/totals";
import { syncRegistry } from "../src/registry/sync";
import { batch, checking, intake } from "./science-fixtures";
import { crashTestDummy, db, fooFighter } from "./desk-fixtures";
import { countingDb, device, origin, signedInPerson, testEnv } from "./helpers/sign-in";

const head = "d".repeat(40), projectPath = "/work/ships";
const repository = "https://github.com/stillaloneorg/archive-staging";
async function seed(path: "text" | "signal" = "text", state = "open", parents = 2) {
  const value = batch(path);
  value.parents = Array.from({ length: parents }, (_, n) => ({ ...value.parents[0], ref: "parent-" + String(n + 1).padStart(2, "0"), domain: "Domain " + (n + 1) }));
  value.items[0].parent = value.parents[0].ref;
  const registry = await intake(value, "ships", state);
  const data = JSON.parse(checking(state));
  Object.assign(data, { title: path === "text" ? "Ships’ logbooks" : "Solar images", holder: "Sample holder", unit: path === "text" ? "entry" : "day" });
  if (path === "signal") data.unit_total = 10912;
  data.gate.criteria = ["Public evidence with credit.", "Independent checks."];
  await db.prepare("UPDATE projects SET data = ? WHERE id = 'ships'").bind(JSON.stringify(data)).run();
  await publishTotals(db, now());
  return registry;
}
async function get(url = projectPath, extra = {}) {
  return app.request(origin + url, {}, Object.assign(testEnv(), extra));
}
async function page(url = projectPath, extra = {}) { return (await get(url, extra)).text(); }
async function published() {
  await db.prepare("UPDATE science_batches SET published_at = ?, pr = 42, head = ?").bind(now(), head).run();
  await publishTotals(db, now());
}
async function checks(agreed = false) {
  for (const slot of ["a", "b", "c"] as const) {
    await crashTestDummy("checker-" + slot); await fooFighter("checking-" + slot, "checker-" + slot);
    const event = await db.prepare(`INSERT INTO events(at,kind,action,idem_key,agent,detail)
      VALUES(100,'work','check',?, ?, ?) RETURNING id`).bind("project-" + slot, "checking-" + slot,
        JSON.stringify({ class: slot === "b" && !agreed ? "instrument" : "weather", reason: "PRIVATE_REASON_" + slot,
          evidence: { quotes: ["PRIVATE_QUOTE_" + slot] } })).first<number>("id");
    await db.prepare(`UPDATE science_items SET ${slot}_event = ?, ${slot}_class = ?`).bind(event, slot === "b" && !agreed ? "instrument" : "weather").run();
  }
  await db.exec("UPDATE science_items SET state = 'closed', final = 'weather'");
}
function row(html: string) { return html.match(/<li class="lr[^\"]*" id="(?:entry|candidate)-1">([\s\S]*?)<\/li>/)![1]; }

it.each(["text", "signal"] as const)("P1 draft text and signal projects show Waiting for approval and method only for %s", async path => {
  await seed(path, "draft");
  const html = await page();
  for (const word of ["Not open yet", "Waiting for approval", "How this project works", "Opening criteria", "Public evidence with credit."]) expect(html).toContain(word);
  for (const word of ["Search coverage", "Entry log", "Help check this project", "Review decisions", 'class="crit-mark"']) expect(html).not.toContain(word);
  expect(html).toContain('<li><a href="/take-part">Take part</a></li>');
});
it.each(["text", "signal"] as const)("P2 approved text and signal projects show Waiting to open without log or coverage for %s", async path => {
  await seed(path, "approved");
  const html = await page();
  expect(html).toContain("Approved"); expect(html).toContain("Waiting to open");
  for (const word of ["Search coverage", "Candidate log", "Entry log", "Help check this project"]) expect(html).not.toContain(word);
});
it("P3 open text Compact coverage has entries searched and real zero leads without a bar", async () => {
  await seed(); await db.exec("DELETE FROM science_items"); await db.exec("DELETE FROM science_parents");
  const html = await page();
  for (const word of ["Nothing checked yet", "No entries in the log yet.", "Entries judged", "Unexplained so far", 'class="cov compact"', 'class="cv-v">0</span>', "entries searched"]) expect(html).toContain(word);
  expect(html).not.toContain('class="hair cv-bar"'); expect(html).not.toContain('class="cv-l">Raised');
  expect(html).toContain('href="/docs#science-checks">Help check this project');
  expect(html).toContain('href="/review/science">Review decisions');
  expect(html).toContain('href="/assets/science/v1/science.css"');
  expect(html).not.toContain('/assets/science/v2/');
  expect(html).toMatch(/class="pj-id"[\s\S]*?<\/div><div class="facts">[\s\S]*?<\/div><div class="pj-go">/);
});
it("P3 signal Compact coverage has five figures and a registry denominator bar", async () => {
  await seed("signal");
  const html = await page();
  for (const word of ["Searched", "Raised", "Checked", "Waiting for a person", "Unexplained so far", "of 10,912 days searched", 'class="hair cv-bar"', "as of "]) expect(html).toContain(word);
  expect(html).not.toContain("Entries judged");
});
it.each(["text", "signal"] as const)("P4 P5 working items show only their current check status for %s", async path => {
  await seed(path);
  for (const [state, label] of [["a", "To be checked"], ["b", "Waiting for an independent check"], ["person", "Waiting for a person"]]) {
    await db.prepare("UPDATE science_items SET state = ?, person_label = 'different'").bind(state).run();
    expect(row(await page())).toContain(label);
  }
});
it.each(["text", "signal"] as const)("C and D share a blind top-tier status for %s", async path => {
  await seed(path); await checks();
  for (const state of ["c", "d"]) {
    await db.prepare("UPDATE science_items SET state = ?").bind(state).run();
    const html = await page();
    expect(row(html)).toContain("Waiting for a top-tier check");
    expect(row(html)).toContain('class="lst s-ind"');
    for (const secret of ["PRIVATE_REASON_", "PRIVATE_QUOTE_", "None fits", "Weather", "Instrument"]) expect(row(html)).not.toContain(secret);
  }
});
it.each(["text", "signal"] as const)("Before publication a closed row shows Waiting for publication and no check answer or record link for %s", async path => {
  await seed(path); await checks();
  await db.exec("UPDATE science_items SET a_class = 'PRIVATE_CLASS_a', b_class = 'PRIVATE_CLASS_b', c_class = 'PRIVATE_CLASS_c', final = 'PRIVATE_RESULT'");
  const html = await page(), item = row(html);
  expect(item).toContain("Waiting for publication");
  for (const word of ["PRIVATE_CLASS_", "PRIVATE_RESULT", "PRIVATE_REASON_", "PRIVATE_QUOTE_", "Raw judgements", "Decision and audit", "View in repository", "Source at the holder", 'class="why"', 'id="lead-']) expect(html).not.toContain(word);
  expect(item).not.toContain("checks");
});
it.each(["text", "signal"] as const)("P7 published results show the selected quote or reason checks and four landed record links for %s", async path => {
  await seed(path); await checks(); await published();
  const item = row(await page());
  for (const word of ["Checked", "Weather", path === "text" ? "“PRIVATE_QUOTE_c”" : "PRIVATE_REASON_c", "3 checks", "Raw judgements", "Decision and audit", "View in repository", "Source at the holder"]) expect(item).toContain(word);
  expect(item).toContain(`href="${repository}/blob/${head}/science/ships/first/results.yaml"`);
  expect(item).toContain(`href="${repository}/pull/42"`);
  expect(item).toContain(`href="${repository}/tree/${head}/science/ships/first"`);
  expect(item).toContain('href="https://example.org/source"');
  expect(item).not.toContain("PRIVATE_REASON_b");
  const decision = await db.prepare(`INSERT INTO events(at,kind,action,idem_key,detail)
    VALUES(200,'decision','science_decided','project-decision',?) RETURNING id`)
    .bind(JSON.stringify({ reason: "Final person reason" })).first<number>("id");
  await db.prepare("UPDATE science_items SET closed_event = ?").bind(decision).run();
  expect(row(await page())).toContain(path === "text" ? "“PRIVATE_QUOTE_c”" : "Final person reason");
  const production = await page(projectPath, { ENVIRONMENT: "production" });
  expect(production).toContain("https://github.com/stillaloneorg/archive/blob/");
});
it("P8 audited is shown only for a closed published text row checked by the third agent", async () => {
  await seed(); await checks(true); await db.exec("UPDATE science_items SET audit = 1"); await published();
  expect(row(await page())).toContain("audited");
  await db.exec("UPDATE science_items SET c_event = NULL"); expect(row(await page())).not.toContain("audited");
});
it.each(["text", "signal"] as const)("P9 published leads have addressable blocks date limitations checks and discussions for %s", async path => {
  await seed(path); await checks(); await db.exec("UPDATE science_items SET lead = 1, final = 'none_fits'"); await published();
  const html = await page(), id = path === "text" ? "entry-1" : "candidate-1";
  for (const word of ['id="' + id + '"', 'id="lead-' + id + '"', 'href="#lead-' + id + '"', "Unexplained so far after checks:", "Source", "Date", path === "text" ? "1800-01-01" : "2026-01-01", "Limitations", path === "text" ? "A transcription" : "Reduced frame", "Checks made", "Coverage: 8 of 10 frames", "Discussions coming soon!"]) expect(html).toContain(word);
});
it.each(["text", "signal"] as const)("A published searched parent with no items says Searched nothing found and keeps source domain revision for %s", async path => {
  await seed(path); await published();
  const html = await page();
  for (const word of ["Searched, nothing found", "Domain 2", "sample-1", "Sample holder", "Coverage: 8 of 10 frames"]) expect(html).toContain(word);
  const empty = html.match(/<h3 class="bdiv">parent-02<\/h3>([\s\S]*?)<\/section>/)![1];
  const populated = html.match(/<h3 class="bdiv">parent-01<\/h3>([\s\S]*?)<\/section>/)![1];
  expect(empty).toContain('<span class="lst s-none"><i aria-hidden="true"></i>Searched, nothing found</span>');
  expect(populated).not.toContain("Searched, nothing found");
});
it.each(["text", "signal"] as const)("P10 incomplete parents keep Open in the header and give usable coverage for %s", async path => {
  await seed(path); await db.exec("UPDATE science_parents SET status = 'incomplete', usable = 3, total = 4, unit = 'log pages'");
  const html = await page();
  expect(html).toContain("Search incomplete"); expect(html).toContain("Coverage: 3 of 4 log pages");
  expect(html).toContain('class="stt st-open"');
});
it.each(["text", "signal"] as const)("Parent coverage not supplied says Coverage not available for %s", async path => {
  await seed(path); await db.exec("UPDATE science_parents SET usable = NULL, total = NULL");
  expect(await page()).toContain("Coverage not available.");
});
it.each(["text", "signal"] as const)("P11 paused projects keep published results and hide both work links for %s", async path => {
  await seed(path); await checks(); await published(); await db.exec("UPDATE projects SET state = 'paused'");
  const html = await page();
  for (const word of ["Paused", "This project is paused.", path === "text" ? "PRIVATE_QUOTE_c" : "PRIVATE_REASON_c", "Raw judgements"]) expect(html).toContain(word);
  expect(html).toContain('<div class="banner" role="note"><svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"></rect><rect x="14" y="5" width="4" height="14" rx="1"></rect></svg><div><b>This project is paused.</b></div></div>');
  for (const word of ["Help check this project", ">Review decisions</a>"]) expect(html).not.toContain(word);
});
it.each(["text", "signal"] as const)("P11 desk pause keeps Open and replaces Help check this project with Desk paused for %s", async path => {
  await seed(path);
  const html = await page(projectPath, { DESK_PAUSED: "on" });
  expect(html).toContain('class="stt st-open"'); expect(html).toContain("Desk paused");
  expect(html).not.toContain("Help check this project"); expect(html).toContain('href="/review/science">Review decisions');
});
it.each(["text", "signal"] as const)("A failed figure shows a gap and Not available right now while retaining the log for %s", async path => {
  await seed(path);
  await db.exec(`UPDATE totals SET data = json_remove(data, '$."science_checked:ships"')`);
  const html = await page();
  expect(html).toContain('aria-label="Not available">—'); expect(html).toContain("Not available right now");
  expect(html).toContain(path === "text" ? "Remark 1" : "Frame 1"); expect(html).toContain('class="cv-v">0</span>');
  // V4: the words appear once, in the card header, in place of the time.
  expect(html.match(/Not available right now/g)).toHaveLength(1);
  expect(html).toContain('<p class="cv-asof mono"><span>Not available right now</span></p>');
});
it.each(["text", "signal"] as const)("P12 old publication keeps its values with the five minute warning for %s", async path => {
  await seed(path); await db.prepare("UPDATE totals SET as_of = ?").bind(now() - 301).run();
  const html = await page();
  expect(html).toContain("These totals are more than five minutes old."); expect(html).toContain("Last published ");
  expect(html).toContain('class="cv-v">0</span>');
  await db.prepare("UPDATE totals SET as_of = ?").bind(now()).run();
  expect(await page()).not.toContain("These totals are more than five minutes old.");
});
it.each(["text", "signal"] as const)("P13 unknown ids and collection ids use the shared 404 for %s", async path => {
  await seed(path);
  for (const url of ["/work/unknown", projectPath]) {
    if (url === projectPath) await db.exec("UPDATE projects SET kind = 'collection'");
    const response = await get(url), html = await response.text();
    expect(response.status).toBe(404); expect(html).toContain("There is no page at this address.");
    expect(html).toContain('href="/status"'); expect(html).not.toContain("How this project works");
  }
});
it("Project pages keep the same public content and show the signed-in account only in the header", async () => {
  await seed(); const response = await get();
  expect(response.headers.get("Cache-Control")).toBe("no-cache");
  const bindings = testEnv(), person = await signedInPerson(bindings, { handle: "publicreader" });
  const member = await device(bindings, person.cookie).get(projectPath);
  expect(member.status).toBe(200);
  expect(member.headers.get("Cache-Control")).toBe("private, no-store");
  const guestHtml = await response.text(), memberHtml = await member.text();
  const header = /<header\b[^>]*>[\s\S]*?<\/header>/;
  expect(guestHtml.match(header)?.[0]).toContain("Sign in");
  const account = memberHtml.match(header)?.[0];
  expect(account).toContain("@publicreader");
  expect(account).not.toContain("Sign in");
  expect(account).not.toContain('class="for-you"');
  expect(memberHtml.replace(header, "")).toBe(guestHtml.replace(header, ""));
});
it("Project page excludes the measurement loader after the visitor allowed both tools", async () => {
  await seed();
  const bindings = Object.assign(testEnv(), { GA4_MEASUREMENT_ID: "G-TEST123", CLARITY_PROJECT_ID: "clarity-test" });
  const response = await app.request(origin + projectPath, { headers: { Cookie: "__Host-sa_analytics=granted; __Host-sa_recordings=granted" } }, bindings);
  expect(await response.text()).not.toContain("/assets/tracking/v4/measure.js");
});
it("Older results appears only beyond 25 parents and its cursor visits the next indexed window", async () => {
  await seed("text", "open", 25);
  expect(await page()).not.toContain("Older results");
  await db.exec(`INSERT INTO science_parents SELECT project,batch,'parent-26','parent-26',status,units,usable,total,unit,'Last domain' FROM science_parents LIMIT 1`);
  const html = await page();
  expect(html).toContain("Older results"); expect(html).not.toContain("Last domain");
  const link = html.match(/href="([^"]+)"[^>]*>Older results/)![1].replace(/&amp;/g, "&");
  const older = await page(link); expect(older).toContain("Last domain"); expect(older).not.toContain("Older results");
});
it("Newest accepted batches lead the log and latest method uses stored evidence captions and tests", async () => {
  const { gh, bindings } = await seed("signal");
  const value = batch("signal", "aaa-new"); value.question = "Latest question?";
  value.items[0].id = "new-candidate"; value.parents[0].domain = "Newest domain";
  gh.commit({ "ships/aaa-new.yaml": JSON.stringify(value) }); await syncRegistry(bindings, 200, gh.fetch);
  await published();
  const html = await page();
  expect(html.indexOf("Newest domain")).toBeLessThan(html.indexOf("Domain 1"));
  // Known objects ("Sun") belong to a lead block only (V1); an ordinary published row stays compact.
  for (const word of ["Latest question?", "Marked frame", "Known objects", "Compare neighbouring frames", "Public evidence with credit.", "A top-tier third agent checks it."]) expect(html).toContain(word);
  expect(html).not.toContain("A person reviews it.");
});
it("Text method uses the approved agent first steps and latest stored question", async () => {
  await seed(); const html = await page();
  for (const word of ["What explains this observation?", "For text, two independent agents judge the entry.", "A top-tier third agent decides disagreements and checks one agreed entry in ten. A person decides only what the agents cannot settle.", "Text entries have no hidden known answers."]) expect(html).toContain(word);
});
it("V3 public frames: the latest batch's method item from acceptance, other items once published, only with permitted copying", async () => {
  await seed("signal");
  await db.prepare(`INSERT INTO science_items(project,id,batch,parent,path,packet,audit,opened_at)
    SELECT project,'candidate-2',batch,parent,path,packet,audit,opened_at FROM science_items`).run();
  const url = "/work/ships/frame?item=candidate-1&n=0", other = url.replace("candidate-1", "candidate-2");
  await testEnv().SCANS.put("science/ships/" + "a".repeat(64), "frame bytes", { customMetadata: { sha256: "a".repeat(64) }, httpMetadata: { contentType: "image/png" } });
  const response = await get(url); expect(response.status).toBe(200); expect(await response.text()).toBe("frame bytes");
  expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
  expect(await page()).toContain('src="/work/ships/frame?item=candidate-1&amp;n=0"');
  expect((await get(other)).status).toBe(404);
  await published(); expect((await get(other)).status).toBe(200);
  await db.exec(`UPDATE science_items SET packet = json_set(packet, '$.source.copy', json('false'))`);
  expect((await get(url)).status).toBe(404); expect((await get(other)).status).toBe(404);
  expect(await page()).not.toContain('src="/work/ships/frame');
});
it.each(["draft", "approved", "open"])("V3 before publication the method figure shows its captions, key and frames (%s project)", async state => {
  await seed("signal", state);
  await testEnv().SCANS.put("science/ships/" + "a".repeat(64), "frame bytes", { customMetadata: { sha256: "a".repeat(64) }, httpMetadata: { contentType: "image/png" } });
  const html = await page(), method = html.slice(html.indexOf('<section class="meth"'));
  expect(method).toContain('<figcaption class="evcap"><b>Marked frame</b>');
  expect(method).toMatch(/<p class="evkey"><span><svg[\s\S]*?<\/svg>Marked candidate<\/span><span><svg[\s\S]*?<\/svg>Known objects<\/span><\/p>/);
  expect(method).toContain('class="evbox method-strip"'); expect(method).toContain('src="/work/ships/frame?item=candidate-1&amp;n=0"');
  expect(await (await get("/work/ships/frame?item=candidate-1&n=0")).text()).toBe("frame bytes");
  expect(method).not.toContain("2026-01-01"); expect(method).not.toContain("Sun");
});
it("Public frames refuse wrong SHA metadata missing images and invalid indices", async () => {
  await seed("signal"); await published();
  await testEnv().SCANS.put("science/ships/" + "a".repeat(64), "wrong bytes", { customMetadata: { sha256: "b".repeat(64) } });
  for (const n of ["0", "1", "-1", "no", "9007199254740992"]) expect((await get("/work/ships/frame?item=candidate-1&n=" + n)).status).toBe(404);
  expect((await get("/work/unknown/frame?item=candidate-1&n=0")).status).toBe(404);
});
it("P13 source links require a permitted verified HTTPS address otherwise Source image unavailable", async () => {
  await seed(); await checks(); await published();
  await db.exec(`UPDATE science_items SET packet = json_set(packet, '$.source.url', 'javascript:alert(1)')`);
  const html = await page(); expect(row(html)).toContain("Source image unavailable"); expect(html).not.toContain('href="javascript:');
  await db.exec(`UPDATE science_items SET packet = json_set(packet, '$.source.url', 'https://example.org/source', '$.source.copy', json('false'))`);
  expect(row(await page())).toContain("Source image unavailable");
});
it("Text crops appear only when the published permitted packet has an image", async () => {
  await seed(); await published(); expect(await page()).not.toContain('src="/work/ships/frame');
  await db.prepare("UPDATE science_items SET packet = json_set(packet, '$.image', json(?))").bind(JSON.stringify({ sha256: "a".repeat(64), caption: "Stored crop" })).run();
  const html = await page(); expect(html).toContain('alt="Stored crop"'); expect(html).toContain('loading="lazy"');
  expect(html).toContain('width="640" height="480"');
});

it("A parent without a status leaves no label or status content", async () => {
  await seed(); await published();
  const html = await page();
  const parent = html.match(/<h3 class="bdiv">parent-01<\/h3>([\s\S]*?)<ul class="rows">/)![1];
  expect(parent).not.toContain('<span class="cl">Status</span>');
  expect(parent).toContain('<div class="lc"></div>');
  expect(parent).not.toContain('<span class="lst">');
});
it("Checks made lists distinct named classes in first-check order", async () => {
  await seed("signal"); await checks(); await published();
  const event = await db.prepare(`INSERT INTO events(at,kind,action,idem_key,detail)
    VALUES(100,'work','check','project-tested-class',?) RETURNING id`)
    .bind(JSON.stringify({ class: "weather", reason: "Checked every test", evidence: { tests: { "Compare neighbouring frames": "done" } } })).first<number>("id");
  await db.prepare("UPDATE science_items SET c_event = ?").bind(event).run();
  const item = row(await page());
  expect(item).toContain('<b>3 checks</b><span>Weather, Instrument</span>');
  expect(item).not.toContain("Weather, Instrument, Weather");
  expect(item).not.toContain("Compare neighbouring frames");
  expect(item).not.toContain("PRIVATE_QUOTE_");
});
it("Published lead rows show only the Checks made count and a native open chevron toggle", async () => {
  await seed(); await checks();
  await db.exec(`UPDATE science_items SET lead = 1, final = 'none_fits', packet = json_set(packet, '$.results', json('["weather","instrument","another_ship","known_comet"]'))`);
  await published();
  const item = row(await page());
  expect(item).toContain('<details class="lead-details" id="lead-entry-1" open="">');
  expect(item).toMatch(/<summary[^>]+aria-labelledby="lead-entry-1-label"[\s\S]*?class="chev"[\s\S]*?<\/summary>/);
  expect(item).toContain('id="lead-entry-1-label">Unexplained so far after checks: Weather, Instrument, Another ship, Known comet');
  expect(item).toContain('<div class="lc lchk"><span class="cl">Checks made</span><b>4 checks</b></div>');
  expect(item).toContain('<dt>Checks made</dt><dd>4 checks: Weather, Instrument, Another ship, Known comet</dd>');
  expect(item).toContain('<p class="lead-h"><span class="lst s-done"><i aria-hidden="true"></i>Checked</span></p>');
});
it("A text lead block marks cited published quotes and keeps its dated context without a crop", async () => {
  await seed();
  const event = await db.prepare(`INSERT INTO events(at,kind,action,idem_key,detail) VALUES(100,'work','check','project-quoted-lead',?) RETURNING id`)
    .bind(JSON.stringify({ class: "none_fits", reason: "Nothing fits", evidence: { quotes: ["above the sea"] } })).first<number>("id");
  await db.prepare("UPDATE science_items SET a_event = ?, state = 'closed', final = 'none_fits', lead = 1").bind(event).run();
  expect(await page()).not.toContain("<mark>");
  await published();
  const item = row(await page());
  expect(item).toContain('<blockquote class="remark">Light <mark>above the sea</mark></blockquote>');
  expect(item).toContain('<p class="ctxl">1800-01-01 · Before dawn</p>');
  expect(item).not.toContain('<img');
});
it("V1 a published ordinary row stays compact: frames only in a lead block", async () => {
  await seed("signal"); await checks(); await published();
  const plain = row(await page());
  expect(plain).not.toContain("<img"); expect(plain).not.toContain("row-evidence"); expect(plain).toContain("Weather");
  await db.exec("UPDATE science_items SET final = 'none_fits', lead = 1");
  expect(row(await page())).toContain("<img");
});
it.each(["text", "signal"] as const)("V2 a text row prints its stored context under the reference in every state for %s", async path => {
  await seed(path);
  const sub = path === "text" ? "<b>Remark 1</b><span>Before dawn</span></div>" : "<b>Frame 1</b></div>";
  expect(row(await page())).toContain(sub);
  await checks(); await published();
  expect(row(await page())).toContain(sub);
});
it("Signal row evidence shows marked frames above a comparison strip and the shared icon legend", async () => {
  await seed("signal"); await checks(); await db.exec("UPDATE science_items SET final = 'none_fits', lead = 1");
  const frames = [{ sha256: "b".repeat(64), caption: "Comparison 1", role: "comparison" },
    { sha256: "a".repeat(64), caption: "Marked frame", role: "marked" },
    ...[2, 3, 4].map(n => ({ sha256: "b".repeat(64), caption: "Comparison " + n, role: "comparison" }))];
  await db.prepare("UPDATE science_items SET packet = json_set(packet, '$.frames', json(?))").bind(JSON.stringify(frames)).run();
  await published();
  const item = row(await page());
  const marked = item.match(/<div class="marked-frames">([\s\S]*?)<\/div>/)![1];
  const comparisons = item.match(/<div class="comparison-frames">([\s\S]*?)<\/div>/)![1];
  expect(marked).toContain('n=1"'); expect(marked).not.toContain("Comparison");
  expect(comparisons.match(/<img /g)).toHaveLength(4); expect(comparisons).not.toContain('alt="Marked frame"');
  // V6: a small strip with each frame's caption (its time) under it.
  expect(comparisons).toMatch(/<figure><img [^>]*n=0"[^>]*><figcaption>Comparison 1<\/figcaption><\/figure>/);
  expect(item).toMatch(/<p class="evkey"><span><svg[\s\S]*?<\/svg>Marked candidate<\/span><span><svg[\s\S]*?<\/svg>Known objects<\/span><\/p>/);
  expect(item).toContain('<p class="known-objects">Sun</p>');
});
it("The method section never contains an item remark: captions always, frames only with permitted copying", async () => {
  await seed();
  const method = (html: string) => html.slice(html.indexOf('<section class="meth"'));
  let section = method(await page());
  expect(section).not.toContain("Light above the sea");
  expect(section).not.toContain("Before dawn"); expect(section).not.toContain('<figure');
  await db.prepare("UPDATE science_items SET packet = json_set(packet, '$.image', json(?))")
    .bind(JSON.stringify({ sha256: "a".repeat(64), caption: "Stored crop" })).run();
  for (const publish of [false, true]) {
    if (publish) await published();
    section = method(await page());
    expect(section).not.toContain("Light above the sea"); expect(section).not.toContain("Before dawn");
    expect(section).not.toContain("Remark 1"); expect(section).not.toContain("1800-01-01");
    expect(section).toContain('class="evbox method-strip"'); expect(section).toContain('<figcaption class="evcap"><b>Stored crop</b></figcaption>');
    expect(section).toContain('<img');
  }
  await db.exec(`UPDATE science_items SET packet = json_set(packet, '$.source.copy', json('false'))`);
  section = method(await page());
  expect(section).toContain('<figcaption class="evcap"><b>Stored crop</b></figcaption>'); expect(section).not.toContain('<img');
});
it("The signal method uses the first accepted item images in one captioned strip with the shared legend", async () => {
  await seed("signal");
  await db.exec("UPDATE science_items SET parent = 'parent-02'");
  await db.prepare(`INSERT INTO science_items(project,id,batch,parent,path,packet,audit,opened_at)
    SELECT project,?,batch,?,path,
      json_set(packet,'$.frames[0].caption',?),audit,opened_at FROM science_items`)
    .bind("candidate-2", "parent-01", "Another item frame").run();
  await published();
  const html = await page(), method = html.slice(html.indexOf('<section class="meth"'));
  expect(method).toContain('class="evbox method-strip"');
  expect(method).toContain('item=candidate-1&amp;n=0');
  expect(method).toContain('<figcaption class="evcap"><b>Marked frame</b>');
  expect(method).not.toContain("Another item frame"); expect(method).not.toContain("Frame 1");
  expect(method).not.toContain("2026-01-01"); expect(method).not.toContain("Sun");
  expect(method).not.toContain('class="marked-frames"');
  expect(method).toMatch(/<p class="evkey"><span><svg[\s\S]*?<\/svg>Marked candidate<\/span><span><svg[\s\S]*?<\/svg>Known objects<\/span><\/p>/);
});

it("P21 reads one bounded indexed parent window and shares the totals publication", async () => {
  await seed("text", "open", 30);
  const meter = countingDb(db), queries: string[] = [];
  const measured = new Proxy(meter.db, { get(target, key: keyof D1Database) {
    if (key === "prepare") return (sql: string) => { queries.push(sql); return target.prepare(sql); };
    return target[key].bind(target);
  } });
  const response = await app.request(origin + projectPath, {}, Object.assign(testEnv(), { DB: measured }));
  expect(response.status).toBe(200); expect(meter.count()).toBe(5);
  const html = await response.text(); expect(html.match(/<h3 class="bdiv">/g)).toHaveLength(25);
  const window = queries.find(sql => sql.startsWith("WITH RECURSIVE ordered"))!;
  const plan = await db.prepare("EXPLAIN QUERY PLAN " + window).bind("ships", "", "").all<{ detail: string }>();
  expect(plan.results.map(row => row.detail).join("\n")).not.toMatch(/SCAN (?:p|i)\b/);
  expect(queries.filter(sql => sql.includes("FROM totals WHERE id = 1"))).toHaveLength(1);
});

it("A published D check supplies the selected evidence and fourth check count", async () => {
  await seed(); await checks();
  const event = await db.prepare(`INSERT INTO events(at,kind,action,idem_key,detail)
    VALUES(101,'work','check','project-d',?) RETURNING id`)
    .bind(JSON.stringify({ class: "weather", reason: "D selected reason", evidence: { quotes: ["D selected quote"] } })).first<number>("id");
  await db.prepare("UPDATE science_items SET d_event = ?, d_class = 'weather'").bind(event).run();
  expect(await page()).not.toContain("D selected quote");
  await published(); const item = row(await page());
  expect(item).toContain("4 checks"); expect(item).toContain("D selected quote"); expect(item).not.toContain("PRIVATE_QUOTE_c");
});

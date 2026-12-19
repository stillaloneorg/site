import { expect, it } from "vitest";
import { app } from "../src/index";
import { now } from "../src/accounts/session";
import { publishTotals } from "../src/desk/totals";
import { pointsPerUnit } from "../src/desk/accept";
import * as fixtures from "./desk-fixtures";
import { syncRegistry } from "../src/registry/sync";
import { batch, checking, intake } from "./science-fixtures";
import { device, origin, redirect, signedInPerson, testEnv } from "./helpers/sign-in";
import scienceCss from "../public/assets/science/v1/science.css?raw";

const db = fixtures.db, path = "/review/science/ships/entry-1";
async function person(handle = "reviewer") {
  const bindings = testEnv();
  const account = await signedInPerson(bindings, { handle, email: handle + "@example.org" });
  return { ...account, bindings, browser: device(bindings, account.cookie) };
}
async function seed(signal = false, count = 1) {
  const value = batch(signal ? "signal" : "text");
  value.items = Array.from({ length: count }, (_, n) => ({ ...value.items[0], id: "entry-" + (n + 1) }));
  if (signal && "frames" in value.items[0]) value.items[0].frames.push({ sha256: "b".repeat(64), caption: "Comparison frame", role: "comparison" });
  const registry = await intake(value, "ships", "open");
  for (const [slot, result] of [["a", "weather"], ["b", "instrument"], ["c", "cannot_tell"]]) {
    await fixtures.crashTestDummy("owner-" + slot);
    await fixtures.fooFighter("agent-" + slot, "owner-" + slot);
    const event = await db.prepare(`INSERT INTO events(at,kind,action,idem_key,person,agent,collection,item,detail)
      VALUES(100,'work','check',?1,?2,?3,'ships','entry-1',?4) RETURNING id`)
      .bind("check-" + slot, "owner-" + slot, "agent-" + slot,
        JSON.stringify({ class: result, reason: "Reason " + slot, evidence: signal ? { tests: { "Compare neighbouring frames": "done" } } : { quotes: ["Light"] } })).first<number>("id");
    await db.prepare(`UPDATE science_items SET ${slot}_event = ?, ${slot}_owner = ?, ${slot}_class = ?`)
      .bind(event, "owner-" + slot, result).run();
  }
  await db.exec("UPDATE science_items SET state = 'person', person_label = 'cannot_tell'");
  await publishTotals(db, now());
  return registry;
}
const answer = { choice: "a", reason: "Light is above the sea" };
async function noWrites() {
  expect(await fixtures.rows("SELECT * FROM events WHERE action IN ('science_decided','science_more_evidence')")).toEqual([]);
  expect(await fixtures.rows("SELECT * FROM ledger WHERE work = 'science_decision'")).toEqual([]);
}
async function text(response: Promise<Response>) { return (await response).text(); }
function noEvidence(html: string) {
  for (const words of ["Light above the sea", "Before dawn", "Reason a", "Reason b", "Reason c", "science/frame?", 'class="thumb"', 'class="sci-form"']) expect(html).not.toContain(words);
}

it("R1 signed out science queue and item say Sign in to decide without evidence or forms", async () => {
  await seed();
  for (const url of ["/review/science", path]) {
    const html = await text(device(testEnv()).get(url));
    expect(html).toContain("Science decisions"); expect(html).toContain("Sign in to decide");
    expect(html).toContain('href="/sign-in?next=/review/science"');
    expect(html).not.toContain("<form"); noEvidence(html);
    expect(html).not.toMatch(/<a[^>]+class="wbar"/);
  }
});
it("R2 empty science queue says No science decisions waiting", async () => {
  await seed(); await db.exec("UPDATE science_items SET state = 'closed'"); await publishTotals(db, now());
  const p = await person(), html = await text(p.browser.get("/review/science"));
  expect(html).toContain("No science decisions waiting."); expect(html).toContain("0 waiting");
});
it("R3 Review next item chooses oldest eligible item then item id", async () => {
  await seed(false, 3); await db.exec("UPDATE science_items SET opened_at = 99 WHERE id IN ('entry-2','entry-3')");
  const p = await person(), html = await text(p.browser.get("/review/science"));
  expect(html).toContain("Language: Portuguese"); expect(html).toContain("The third agent could not tell");
  expect(html).toMatch(/href="\/review\/science\/ships\/entry-2[^"]*"[^>]*>Review next item/);
  expect(html).toContain("3 waiting");
});
it("R4 C1 several projects keep Evidence A above all three judgements", async () => {
  const { gh, bindings } = await seed();
  gh.commit({ "solar.yaml": checking("draft", "solar"), "solar/first.yaml": JSON.stringify(batch("signal")) });
  gh.commit({ "solar.yaml": checking("approved", "solar") });
  gh.commit({ "solar.yaml": checking("open", "solar") });
  await syncRegistry(bindings, 200, gh.fetch); await publishTotals(db, now());
  await db.exec("UPDATE science_items SET person_label = 'different' WHERE project = 'ships'");
  const p = await person(), html = await text(p.browser.get(path));
  for (const words of ["Entry decision", "Source Remark 1", "Language: Portuguese", "Different judgements", "What explains this observation?", "Source and context", "<mark>Light</mark> above the sea", "Before dawn", "Judgement A", "Judgement B", "Judgement C", "Reason a", "Reason b", "Reason c", "All open checking projects"]) expect(html).toContain(words);
  expect(html.indexOf("<mark>Light</mark> above the sea")).toBeLessThan(html.indexOf("Judgement A"));
  expect(html).toContain('class="dv-cmp"');
  expect(html).not.toContain('class="dv-cmp one"');
  expect(html).toMatch(/class="judgement-third"><div class="lbl">Judgement C/);
  expect(html).toContain('<p class="ctx">1800-01-01 · Before dawn</p>');
  expect(html).toContain('<p class="jres">Weather</p>');
  expect(html).toContain('<b>Use judgement A</b><span>Weather</span>');
  expect(html).toContain('<option value="weather">Weather</option>');
  await db.prepare(`UPDATE science_items SET packet = json_set(packet, '$.results', json(?)),
    a_class = ?, b_class = ? WHERE project = ?`)
    .bind(JSON.stringify(["wind_from_land", "Instrument reflection"]), "wind_from_land", "Instrument reflection", "ships").run();
  const labelled = await text(p.browser.get(path));
  for (const [slot, value, label] of [["A", "wind_from_land", "Wind from land"], ["B", "Instrument reflection", "Instrument reflection"]]) {
    expect(labelled).toContain('<p class="jres">' + label + '</p>');
    expect(labelled).toContain('<b>Use judgement ' + slot + '</b><span>' + label + '</span>');
    expect(labelled).toContain('<option value="' + value + '">' + label + '</option>');
  }
  await db.exec("UPDATE science_items SET b_event = NULL, c_event = NULL WHERE project = 'ships'");
  expect(await text(p.browser.get(path))).toContain('class="dv-cmp one"');
});
it("Text project language appears on the item and R3 card but signals have no language line", async () => {
  const { gh, bindings } = await seed(); const p = await person();
  for (const url of [path, "/review/science"]) expect(await text(p.browser.get(url))).toContain("Language: Portuguese");
  gh.commit({ "solar.yaml": checking("draft", "solar"), "solar/first.yaml": JSON.stringify(batch("signal")) });
  gh.commit({ "solar.yaml": checking("approved", "solar") });
  gh.commit({ "solar.yaml": checking("open", "solar") });
  await syncRegistry(bindings, 200, gh.fetch);
  await db.exec("UPDATE science_items SET state = 'person', person_label = 'different' WHERE project = 'solar'");
  await publishTotals(db, now());
  for (const url of ["/review/science/solar/candidate-1", "/review/science?project=solar"]) expect(await text(p.browser.get(url))).not.toContain("Language:");
});
it("Cited quotes mark the folded union in an escaped remark", async () => {
  const value = batch();
  value.items = [{ id: "entry-1", parent: "parent-1", ref: "Remark 1", date: "1800-01-01",
    text: "<b>Cafe\u0301\t above\n the sea</b>; Light Light", context: "Before dawn" }];
  await intake(value, "ships", "open");
  for (const [slot, quotes] of [["a", ["Café above", "Café above"]], ["b", ["above the sea"]], ["c", ["Light", "not in the remark"]]] as const) {
    const id = await db.prepare(`INSERT INTO events(at,kind,action,idem_key,detail)
      VALUES(100,'work','check',?,?) RETURNING id`).bind("quoted-" + slot,
      JSON.stringify({ reason: "Reason " + slot, evidence: { quotes } })).first<number>("id");
    await db.prepare(`UPDATE science_items SET ${slot}_event = ?, ${slot}_class = 'weather'`).bind(id).run();
  }
  await db.exec("UPDATE science_items SET state = 'person', person_label = 'different'");
  const p = await person(), html = await text(p.browser.get(path));
  const remark = html.match(/<p class="otext">([\s\S]*?)<\/p>/)![1];
  expect(remark).toBe("&lt;b&gt;<mark>Cafe\u0301\t above\n the sea</mark>&lt;/b&gt;; <mark>Light</mark> <mark>Light</mark>");
  expect(remark).not.toContain("<b>"); expect(remark).not.toContain("<mark><mark>");
  expect(html).toContain('<p class="jcite">“Café above”</p>');
});
it("Signal judgements show class and reason without test completion phrases outside the form", async () => {
  await seed(true);
  const event = await db.prepare("SELECT c_event FROM science_items").first<number>("c_event");
  // Keep the unfinished evidence on C without updating an append-only check event.
  const replacement = await db.prepare(`INSERT INTO events(at,kind,action,idem_key,detail)
    SELECT at,kind,action,'unfinished-check',json_set(detail,'$.evidence.tests',json(?)) FROM events WHERE id = ? RETURNING id`)
    .bind(JSON.stringify({ "Compare neighbouring frames": "not_done" }), event).first<number>("id");
  await db.prepare("UPDATE science_items SET c_event = ?").bind(replacement).run();
  const p = await person(), html = await text(p.browser.get(path));
  const beforeForm = html.slice(0, html.indexOf('<form class="sci-form"'));
  for (const words of ["Checks still needed", "Checks completed", "<dl"]) expect(beforeForm).not.toContain(words);
  for (const words of ["Weather", "Instrument", "Could not tell", "Reason a", "Reason b", "Reason c"]) expect(beforeForm).toContain(words);
  expect(html.slice(beforeForm.length)).toContain("Checks still needed");
});
it("R5 own science queue says These items need someone else", async () => {
  await seed(); const p = await person(); await db.prepare("UPDATE science_items SET a_owner = ?").bind(p.person).run();
  const html = await text(p.browser.get("/review/science"));
  expect(html).toContain("These items need someone else."); expect(html).toContain("You cannot decide work by your own agents.");
});
it("R6 incomplete checks wait for independent checks", async () => {
  await seed(); await db.exec("UPDATE science_items SET state = 'c'"); await publishTotals(db, now());
  const p = await person(); expect(await text(p.browser.get("/review/science"))).toContain("Waiting for independent checks");
});
it("R7 missing science totals are a gap in the rail and header", async () => {
  await seed(); await db.exec("UPDATE totals SET data = json_remove(data, '$.science_people_waiting', '$.\"science_people:ships\"')");
  const p = await person(), html = await text(p.browser.get("/review/science"));
  expect(html).toContain("<h1>Not available right now</h1>"); expect(html).toContain("Science decisions waiting");
  expect(html).toMatch(/Science decisions <span class="n">–<\/span>/);
});
it("R7 old science totals retain counts with the five minute sentence", async () => {
  await seed(); await db.exec("UPDATE totals SET as_of = unixepoch() - 301");
  const p = await person(), html = await text(p.browser.get("/review/science"));
  expect(html).toContain("These totals are more than five minutes old."); expect(html).toContain("1 waiting");
});
it("R8 exhausted skip choice says Thanks for checking and Choose another project", async () => {
  await seed(); const p = await person(), html = await text(p.browser.get("/review/science?skip=entry-1"));
  for (const words of ["No more items for this choice.", "Thanks for checking.", "Choose another project"]) expect(html).toContain(words);
});
it("C2 audit uses Audit differs from the agreed entry without Confirm agreed result", async () => {
  await seed(); await db.exec("UPDATE science_items SET a_class = 'weather', b_class = 'weather', person_label = 'audit_differs'");
  const p = await person(), html = await text(p.browser.get(path));
  expect(html).toContain("Audit differs from the agreed entry"); expect(html).toContain("Use judgement A"); expect(html).not.toContain("Confirm agreed result");
});
it("C3 signal shows marked comparison known objects tests and guarded frame bytes", async () => {
  await seed(true); const p = await person(), html = await text(p.browser.get(path));
  for (const words of ["Candidate decision", "Marked candidate", "Comparison", "Known objects", "Sun", "Tests to apply", "Compare neighbouring frames", "Source at the holder"]) expect(html).toContain(words);
  expect(html).not.toContain("Language: English");
  const url = "/review/science/frame?item=ships/entry-1&n=0", key = "science/ships/" + "a".repeat(64);
  await p.bindings.SCANS.put(key, "frame bytes", { customMetadata: { sha256: "a".repeat(64) }, httpMetadata: { contentType: "image/png" } });
  const response = await p.browser.get(url); expect(response.status).toBe(200); expect(await response.text()).toBe("frame bytes");
  expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  await p.bindings.SCANS.put(key, "wrong", { customMetadata: { sha256: "b".repeat(64) } });
  expect((await p.browser.get(url)).status).toBe(404);
  expect((await p.browser.get(url.replace("n=0", "n=-1"))).status).toBe(404);
});
it("The decider after the item closes", async () => {
  await seed(true); const p = await person(), url = "/review/science/frame?item=ships/entry-1&n=0";
  await p.bindings.SCANS.put("science/ships/" + "a".repeat(64), "frame bytes", { customMetadata: { sha256: "a".repeat(64) }, httpMetadata: { contentType: "image/png" } });
  expect(await text(p.browser.get(url))).toBe("frame bytes");
  redirect(await p.browser.post(path, answer), path);
  const receipt = await text(p.browser.get(path));
  expect(receipt).toContain("Decision saved."); noEvidence(receipt);
  const refused = await p.browser.get(url);
  expect(await refused.text()).toContain("This item is unavailable."); expect(refused.headers.get("Content-Type")).not.toBe("image/png");
  expect(await text((await person("other_reviewer")).browser.get(url))).toContain("This item is unavailable.");
});
it("V6 comparison frames are a small strip with their captions, not large frames", async () => {
  await seed(true); const p = await person(), html = await text(p.browser.get(path));
  expect(html).toMatch(/<div class="comparison-frames"><figure><img [^>]*n=1"[^>]*><figcaption>Comparison frame<\/figcaption><\/figure><\/div>/);
  for (const rule of ["#rv[data-state=science] .comparison-frames figure{flex:0 0 calc(25% - 5px)}",
    ".science-project .comparison-frames figure{margin:0;flex:0 0 calc(25% - 3px);min-width:0}"]) expect(scienceCss).toContain(rule);
});
it("C4 None fits and Could not tell retain their reasons without Use judgement options", async () => {
  await seed(); await db.exec("UPDATE science_items SET a_class = 'none_fits', b_class = 'none_fits'");
  const p = await person(), html = await text(p.browser.get(path));
  for (const words of ["None fits", "Could not tell", "Reason c", "Checks completed", "Checks still needed"]) expect(html).toContain(words);
  expect(html).not.toContain("Use judgement");
});
it("C6 field errors Choose a result and Give a reason write nothing", async () => {
  await seed(); const p = await person(), response = await p.browser.post(path, {}), html = await response.text();
  expect(response.status).toBe(422);
  expect(html).toContain("Choose a result."); expect(html).toContain("Give a reason from the source.");
  expect(html).toMatch(/<fieldset[^>]+aria-invalid="true"/); expect(html).toMatch(/<textarea[^>]+aria-invalid="true"/);
  await noWrites();
});
it("C6 result outside results says That result is not allowed for this project", async () => {
  await seed(); const p = await person(), response = await p.browser.post(path, { ...answer, choice: "other", result: "invented" });
  expect(response.status).toBe(422); expect(await response.text()).toContain("That result is not allowed for this project."); await noWrites();
});
it("C7 script free POST redirects to receipt and same person repeat returns the same receipt", async () => {
  await seed(); const p = await person();
  redirect(await p.browser.post(path, answer), path);
  const html = await text(p.browser.get(path));
  expect(html).toContain("Decision saved."); expect(html).toContain("Waiting for publication");
  expect(html).toMatch(/class="dv-done"><svg[^>]*>[\s\S]*?<path d="M5 12.5l4.5 4.5L19 7.5"><\/path><\/svg><div class="sci-done">/);
  expect(html).toMatch(/SD-\d{4,} · \d{4}-\d\d-\d\d \d\d:\d\d UTC · 10 points/);
  const before = await fixtures.rows("SELECT * FROM ledger");
  redirect(await p.browser.post(path, answer), path);
  expect(await text(p.browser.get(path))).toContain(html.match(/SD-\d{4,}[^<]+/)![0]);
  expect(await fixtures.rows("SELECT * FROM ledger")).toEqual(before);
  expect(before).toMatchObject([{ work: "science_decision", points: pointsPerUnit("science_decision") }]);
  expect(await fixtures.rows("SELECT state,final,lead FROM science_items")).toEqual([{ state: "closed", final: "weather", lead: 0 }]);
});
it("Two people decide at once", async () => {
  await seed(); const a = await person("first_person"), b = await person("other_person");
  const responses = await Promise.all([a.browser.post(path, answer), b.browser.post(path, answer)]);
  const html = await Promise.all(responses.map(async (r, n) => r.status === 303 ? text([a,b][n].browser.get(redirect(r))) : r.text()));
  expect(html.filter(h => h.includes("Decision saved."))).toHaveLength(1);
  const loser = html.find(h => h.includes("Someone else has already decided this item."));
  expect(loser).toBeDefined(); noEvidence(loser!); expect(loser).not.toMatch(/SD-\d/);
  // V5: the item's header and label stay above the notice, as drawn.
  expect(loser).toMatch(/class="fb"[\s\S]*?Remark 1[\s\S]*?<h1>Entry decision<\/h1>[\s\S]*?class="rcat"><i aria-hidden="true"><\/i>The third agent could not tell<\/span>[\s\S]*?<div class="state-card"><h2>Someone else has already decided this item\.<\/h2>/);
  expect(await fixtures.rows("SELECT work,points FROM ledger")).toEqual([{ work: "science_decision", points: 10 }]);
});
it("C9 unknown and closed stranger items are unavailable without evidence", async () => {
  await seed(); const p = await person(); await db.exec("UPDATE science_items SET state = 'closed'");
  for (const url of [path, "/review/science/ships/unknown"]) {
    const html = await text(p.browser.get(url)); expect(html).toContain("This item is unavailable."); noEvidence(html);
  }
});
it("C10 published decider receipt closes form and links View published result", async () => {
  await seed(); const p = await person(); await p.browser.post(path, answer);
  await db.exec("UPDATE science_batches SET published_at = unixepoch()");
  const html = await text(p.browser.get(path)); expect(html).toContain("View published result");
  expect(html).toContain('href="/work/ships'); expect(html).not.toContain("Waiting for publication"); noEvidence(html);
});
it("Own agent's item", async () => {
  await seed(true); const p = await person();
  for (const slot of ["a", "b", "c"]) for (const state of ["active", "removed"]) {
    await db.prepare("UPDATE agents SET owner = ?, state = ? WHERE id = ?").bind(p.person, state, "agent-" + slot).run();
    for (const response of [await p.browser.get(path), await p.browser.post(path, answer), await p.browser.get("/review/science/frame?item=ships/entry-1&n=0")]) {
      const html = await response.text(); expect(html).toContain("You cannot decide work by your own agents."); noEvidence(html);
    }
    await noWrites(); await db.prepare("UPDATE agents SET owner = ?, state = 'active' WHERE id = ?").bind("owner-" + slot, "agent-" + slot).run();
  }
});
it("Owner check is inside the write when C becomes owned after GET", async () => {
  await seed(); const p = await person(); expect(await text(p.browser.get(path))).toContain("Save decision");
  const racing = new Proxy(db, { get(target, key) {
    if (key === "batch") return async (statements: D1PreparedStatement[]) => {
      await db.prepare("UPDATE agents SET owner = ? WHERE id = 'agent-c'").bind(p.person).run();
      return target.batch(statements);
    };
    const value = Reflect.get(target, key); return typeof value === "function" ? value.bind(target) : value;
  } });
  const response = await app.request(origin + path, { method: "POST", headers: { Cookie: p.cookie, Origin: origin, "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(answer) }, { ...p.bindings, DB: racing });
  expect(await response.text()).toContain("You cannot decide work by your own agents."); await noWrites();
});
it("Skip", async () => {
  await seed(false, 2); const p = await person();
  const next = redirect(await p.browser.post(path, { choice: "skip" })); expect(next).toContain("skip=entry-1");
  const html = await text(p.browser.get(next)); expect(html).toContain("/review/science/ships/entry-2");
  await noWrites(); expect(await fixtures.rows("SELECT state FROM science_items")).toEqual([{ state: "person" }, { state: "person" }]);
  const other = await person("another"); expect(await text(other.browser.get(path))).toContain("Save decision");
});
it("Checks still needed C5 closes More evidence needed with items event and no points", async () => {
  await seed(); const p = await person(); redirect(await p.browser.post(path, { ...answer, choice: "none_fits", checks: "needed" }), path);
  expect(await text(p.browser.get(path))).toContain("More evidence needed");
  expect(await fixtures.rows("SELECT state,final,lead FROM science_items")).toEqual([{ state: "closed", final: "more_evidence", lead: 0 }]);
  expect(await fixtures.rows("SELECT kind,action FROM events WHERE action = 'science_more_evidence'")).toEqual([{ kind: "items", action: "science_more_evidence" }]);
  expect(await fixtures.rows("SELECT * FROM ledger")).toEqual([]); expect(await fixtures.rows("SELECT * FROM events WHERE kind = 'decision'")).toEqual([]);
});
it("Paused science project has no rail link and no item or frame evidence or writes", async () => {
  await seed(); await db.exec("UPDATE projects SET state = 'paused'"); const p = await person();
  const queue = await text(p.browser.get("/review/science")); expect(queue).toContain("This project is paused."); expect(queue).toContain("Waiting for independent checks");
  expect(queue).not.toContain('href="/review/science?project=ships"');
  for (const response of [await p.browser.get(path), await p.browser.post(path, answer), await p.browser.get("/review/science/frame?item=ships/entry-1&n=0")]) {
    const html = await response.text(); expect(html).toContain("This item is unavailable."); noEvidence(html);
  }
  await noWrites();
});
it("Use judgement C is offered and accepted only for an allowed explanation", async () => {
  await seed(); await db.exec("UPDATE science_items SET c_class = 'weather'"); const p = await person();
  expect(await text(p.browser.get(path))).toContain("Use judgement C"); await p.browser.post(path, { ...answer, choice: "c" });
  expect(await fixtures.rows("SELECT final FROM science_items")).toEqual([{ final: "weather" }]);
});
it("Checks completed records a lead with science_decided detail and rate table points", async () => {
  await seed(); const p = await person(); await p.browser.post(path, { ...answer, choice: "none_fits", checks: "completed" });
  expect(await fixtures.rows("SELECT final,lead FROM science_items")).toEqual([{ final: "none_fits", lead: 1 }]);
  const [event] = await fixtures.rows("SELECT detail FROM events WHERE action = 'science_decided'");
  expect(JSON.parse(String(event.detail))).toMatchObject({ choice: "none_fits", final: "none_fits", lead: true, reason: answer.reason });
  expect(await fixtures.rows("SELECT points FROM ledger")).toEqual([{ points: pointsPerUnit("science_decision") }]);
});
it("Project account science decision has zero receipt points and no ledger", async () => {
  await seed(); const p = await person(); await db.prepare("UPDATE people SET project = 1 WHERE id = ?").bind(p.person).run();
  await p.browser.post(path, answer); expect(await text(p.browser.get(path))).toMatch(/SD-\d{4,}[^<]+ · 0 points/);
  expect(await fixtures.rows("SELECT * FROM ledger")).toEqual([]);
});
it("Science decisions in the queue menu", async () => {
  await seed(false, 2);
  const p = await person();
  for (const url of ["/review", "/review/flags", "/review/flag?lang=pt", "/review/line", "/review/done", "/review/science", path]) {
    const html = await text(p.browser.get(url));
    expect(html).toMatch(/href="\/review\/science"[^>]*>Science decisions <span class="n">2<\/span>/);
    expect(html).not.toMatch(/<header|<footer|class="tabs"/);
    if (url.startsWith("/review/science")) {
      expect(html).toContain("SCIENCE DECISION");
      expect(html).toContain("2 waiting");
    }
  }
  await db.exec("UPDATE totals SET data = json_remove(data, '$.science_people_waiting')");
  expect(await text(p.browser.get("/review"))).toContain('Science decisions <span class="n">–</span>');
});

it("Science POST requires a person and the same origin", async () => {
  await seed();
  const p = await person();
  expect(await text(device(p.bindings).post(path, answer))).toContain("Sign in");
  const denied = await app.request(origin + path, { method: "POST", headers: { Cookie: p.cookie, Origin: "https://elsewhere.example" },
    body: new URLSearchParams(answer) }, p.bindings);
  expect(denied.status).toBe(403);
  await noWrites();
});
it("Science item is private with native keyboard form and no decision script", async () => {
  await seed(); const p = await person(), response = await p.browser.get(path), html = await response.text();
  expect(response.headers.get("Cache-Control")).toBe("private, no-store"); expect(html).toContain("data-private");
  expect(html).toMatch(/<form[^>]+method="post"[^>]+action="\/review\/science\/ships\/entry-1/);
  expect(html).toMatch(/<input[^>]+type="radio"[^>]+name="choice"/); expect(html).toMatch(/<textarea[^>]+required/);
  expect(html).not.toContain('src="/assets/review/v3/review.js"');
});
it("Decision write rejects a person deleted between read and batch", async () => {
  await seed(); const p = await person();
  const racing = new Proxy(db, { get(target, key) {
    if (key === "batch") return async (statements: D1PreparedStatement[]) => {
      await db.prepare("UPDATE people SET deleted_at = unixepoch() WHERE id = ?").bind(p.person).run(); return target.batch(statements);
    };
    const value = Reflect.get(target, key); return typeof value === "function" ? value.bind(target) : value;
  } });
  const response = await app.request(origin + path, { method: "POST", headers: { Cookie: p.cookie, Origin: origin, "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(answer) }, { ...p.bindings, DB: racing });
  expect(await response.text()).toContain("This item is unavailable."); await noWrites();
});

async function unconfirmedLead(signal = false) {
  await seed(signal);
  await fixtures.crashTestDummy("owner-d"); await fixtures.fooFighter("agent-d", "owner-d", "gpt", "gpt-6.2-astra");
  const event = await db.prepare(`INSERT INTO events(at,kind,action,idem_key,person,agent,collection,item,detail)
    VALUES(101,'work','check','check-d','owner-d','agent-d','ships','entry-1',?) RETURNING id`)
    .bind(JSON.stringify({ class: "weather", reason: "Reason d", evidence: signal ? { tests: { "Compare neighbouring frames": "done" } } : { quotes: ["Light"] } })).first<number>("id");
  await db.prepare(`UPDATE science_items SET a_class = 'none_fits', c_class = 'none_fits',
    d_event = ?, d_owner = 'owner-d', d_class = 'weather', person_label = 'lead_unconfirmed'`).bind(event).run();
}
it("An unconfirmed lead shows D and its decision pays once", async () => {
  await unconfirmedLead(); const p = await person(), html = await text(p.browser.get(path));
  for (const words of ["The lead was not confirmed", "Judgement D", "Reason d", "Use judgement D"]) expect(html).toContain(words);
  expect(html.indexOf("Judgement D")).toBeGreaterThan(html.indexOf("Judgement C"));
  for (const result of ["none_fits", "cannot_tell"]) {
    await db.prepare("UPDATE science_items SET d_class = ?").bind(result).run();
    expect(await text(p.browser.get(path))).not.toContain("Use judgement D");
    expect((await p.browser.post(path, { ...answer, choice: "d" })).status).toBe(422); await noWrites();
  }
  await db.exec("UPDATE science_items SET d_class = 'weather'");
  redirect(await p.browser.post(path, { ...answer, choice: "d" }), path);
  redirect(await p.browser.post(path, { ...answer, choice: "d" }), path);
  expect(await fixtures.rows("SELECT state, final, lead FROM science_items")).toEqual([{ state: "closed", final: "weather", lead: 0 }]);
  expect(await fixtures.rows("SELECT work, points FROM ledger")).toEqual([{ work: "science_decision", points: 10 }]);
  expect(await fixtures.rows("SELECT action FROM events WHERE kind = 'decision'")).toEqual([{ action: "science_decided" }]);
});
it("D owners cannot view evidence frames or decide even after removal", async () => {
  await unconfirmedLead(true); const p = await person();
  for (const ownership of ["stored", "current", "removed"]) {
    await db.prepare("UPDATE science_items SET d_owner = ?").bind(ownership === "stored" ? p.person : "owner-d").run();
    await db.prepare("UPDATE agents SET owner = ?, state = ? WHERE id = 'agent-d'")
      .bind(ownership === "stored" ? "owner-d" : p.person, ownership === "removed" ? "removed" : "active").run();
    for (const response of [await p.browser.get(path), await p.browser.post(path, answer), await p.browser.get("/review/science/frame?item=ships/entry-1&n=0")]) {
      const html = await response.text(); expect(html).toContain("You cannot decide work by your own agents."); noEvidence(html); expect(html).not.toContain("Reason d");
    }
    await noWrites();
  }
});
it("D ownership is checked inside the decision write", async () => {
  await unconfirmedLead(); const p = await person();
  const racing = new Proxy(db, { get(target, key) {
    if (key === "batch") return async (statements: D1PreparedStatement[]) => {
      await db.prepare("UPDATE agents SET owner = ? WHERE id = 'agent-d'").bind(p.person).run(); return target.batch(statements);
    };
    const value = Reflect.get(target, key); return typeof value === "function" ? value.bind(target) : value;
  } });
  const response = await app.request(origin + path, { method: "POST", headers: { Cookie: p.cookie, Origin: origin, "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ ...answer, choice: "d" }) }, { ...p.bindings, DB: racing });
  expect(await response.text()).toContain("You cannot decide work by your own agents."); await noWrites();
});
it("D waits for independent checks without a person form", async () => {
  await seed(); await db.exec("UPDATE science_items SET state = 'd', person_label = NULL"); await publishTotals(db, now());
  const p = await person(); expect(await text(p.browser.get("/review/science"))).toContain("Waiting for independent checks");
  expect(await text(p.browser.get(path))).not.toContain('class="sci-form"'); await noWrites();
});

it("F10 the item page's receipt points read the ledger by its source index, not the whole ledger", async () => {
  await seed(); const p = await person();
  // Unrelated site work: the receipt sum must not read it.
  await db.prepare(`WITH RECURSIVE n(k) AS (SELECT 1 UNION ALL SELECT k + 1 FROM n WHERE k < 2000)
    INSERT INTO ledger (event, source, person, team, work, collection, unit, points, month, at, status)
    SELECT e.id, e.id, ?1, NULL, 'reading', 'archive', 'unit-' || k, 10, '2026-12', 100, 'counted'
    FROM events e, n WHERE e.idem_key = 'check-a'`).bind(p.person).run();
  const queries: string[] = [], real = p.bindings.DB;
  p.bindings.DB = new Proxy(real, { get(target, key: keyof D1Database) {
    if (key === "prepare") return (sql: string) => { queries.push(sql); return target.prepare(sql); };
    return target[key].bind(target);
  } });
  expect((await p.browser.get(path)).status).toBe(200);
  const sql = queries.find(query => query.includes("FROM ledger l"))!;
  const { meta } = await real.prepare(sql).bind(p.person, "ships", "entry-1").run();
  expect(meta.rows_read).toBeLessThan(50);
  const plan = await real.prepare("EXPLAIN QUERY PLAN " + sql).bind(p.person, "ships", "entry-1").all<{ detail: string }>();
  expect(plan.results.map(row => row.detail).join("\n")).not.toMatch(/SCAN l\b/);
});

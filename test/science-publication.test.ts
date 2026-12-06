import { createExecutionContext, createScheduledController, waitOnExecutionContext } from "cloudflare:test";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { parse } from "yaml";
import worker, { app } from "../src/index";
import { runJob } from "../src/desk/jobs";
import { syncRegistry } from "../src/registry/sync";
import type { ScienceBatch } from "../src/science/batch";
import { scienceTaken, sendScience } from "../src/science/desk";
import { write } from "../src/desk/write";
import { publishScience } from "../src/science/publication";
import { FakeArchive } from "./archive-github-fake";
import { crashTestDummy, db, fooFighter } from "./desk-fixtures";
import { origin, testEnv } from "./helpers/sign-in";
import { FakeGitHub, registryEnv } from "./registry-github-fake";
import { batch, checking } from "./science-fixtures";
import { translationFixtures } from "./translation-fixtures";

const folder = "science/ships/first/";
let bindings: Awaited<ReturnType<typeof registryEnv>>, registry: FakeGitHub, archive: FakeArchive;
let accepted: string;
let fetchFake: typeof fetch;
beforeEach(async () => {
  bindings = await registryEnv(); registry = new FakeGitHub(); archive = new FakeArchive();
  // The production client paces writes. Advance only its wall clock, without real timers.
  let clock = Date.parse("2026-12-04T12:01:00Z");
  vi.spyOn(Date, "now").mockImplementation(() => clock += 2000);
  fetchFake = async (input, init) => {
    const request = new Request(input, init), url = new URL(request.url);
    if (url.pathname.endsWith("/access_tokens")) {
      const body = await request.clone().json() as { repositories: string[] };
      return body.repositories[0] === "index-staging" ? registry.fetch(request) : archive.fetch(request);
    }
    return url.pathname.startsWith("/repos/stillaloneorg/index-staging/") ? registry.fetch(request) : archive.fetch(request);
  };
});
afterEach(() => vi.restoreAllMocks());

async function seed(value = batch(), text = "# Accepted input\r\n" + JSON.stringify(value, null, 2) + "\r\n", closed = true) {
  accepted = text;
  registry.commit({ "ships.yaml": checking("draft"), [`ships/${value.batch}.yaml`]: text });
  registry.commit({ "ships.yaml": checking("approved") });
  registry.commit({ "ships.yaml": checking("open") });
  await syncRegistry(bindings, 100, registry.fetch);
  for (const [n, family, model] of [["a", "claude", "claude-opus-5-5"], ["b", "gpt", "gpt-6.2-astra"], ["c", "claude", "claude-fable-5-2"], ["d", "gpt", "gpt-6.2-astra"]]) {
    await crashTestDummy("private-account-" + n);
    await db.prepare("UPDATE people SET handle = ? WHERE id = ?").bind("checker_" + n, "private-account-" + n).run();
    await fooFighter("private-agent-" + n, "private-account-" + n, family, model, "high");
  }
  await crashTestDummy("private-decider");
  await db.prepare("UPDATE people SET handle = 'decider_one' WHERE id = 'private-decider'").run();
  if (closed) for (const item of value.items) await closeItem(item.id, value.batch);
}
async function check(id: string, slot: "a" | "b" | "c" | "d", result: string, name = "first") {
  const path = await db.prepare("SELECT path FROM science_items WHERE project = 'ships' AND id = ?").bind(id).first("path");
  const event = await db.prepare(`INSERT INTO events (at,kind,action,idem_key,person,agent,family,model,collection,item,detail)
    SELECT 200,'work','check',?,owner,id,family,model,'ships',?,? FROM agents WHERE id = ? RETURNING id`)
    .bind(name + ":" + id + ":" + slot, id, JSON.stringify({ slot, class: result, reason: "Observed light",
      evidence: path === "signal" ? { tests: { "Compare neighbouring frames": "done" } } : { quotes: ["Light above the sea"] },
      effort: "high", private_field: "private-email@example.org" }), "private-agent-" + slot).first<number>("id");
  await db.prepare(`UPDATE science_items SET ${slot}_event = ?, ${slot}_owner = ?,
    ${slot}_family = (SELECT family FROM agents WHERE id = ?), ${slot}_model = (SELECT model FROM agents WHERE id = ?), ${slot}_class = ?
    WHERE project = 'ships' AND id = ?`).bind(event, "private-account-" + slot, "private-agent-" + slot, "private-agent-" + slot, result, id).run();
  return event!;
}
async function closeItem(id: string, name = "first", a = "weather", b = "weather", c?: string, decision?: string, decider = "private-decider") {
  await check(id, "a", a, name);
  let last = await check(id, "b", b, name);
  if (c) last = await check(id, "c", c, name);
  if (decision) last = (await db.prepare(`INSERT INTO events (at,kind,action,idem_key,person,collection,item,detail)
    VALUES (201,?,?,?,?,'ships',?,?) RETURNING id`)
    .bind(decision === "more_evidence" ? "items" : "decision", decision === "more_evidence" ? "science_more_evidence" : "science_decided", "decision:" + id, decider, id,
      JSON.stringify({ choice: "other", final: decision, lead: false, reason: "A person checked" })).first<number>("id"))!;
  await db.prepare(`UPDATE science_items SET audit = 0, state = 'closed', final = ?, closed_event = ?, closed_at = 201 WHERE id = ?`)
    .bind(decision ?? c ?? b, last, id).run();
}
async function tick(at = 500, extra = {}) {
  return runJob(db, "science", at, () => publishScience({ ...bindings, ...extra }, at, fetchFake));
}
async function minute() {
  vi.spyOn(globalThis, "fetch").mockImplementation(fetchFake);
  vi.spyOn(console, "error").mockImplementation(() => {});
  const ctx = createExecutionContext();
  worker.scheduled(createScheduledController({ cron: "* * * * *", scheduledTime: 500_000 }), bindings, ctx);
  await waitOnExecutionContext(ctx);
}
async function row(name = "first") {
  return (await db.prepare("SELECT * FROM science_batches WHERE project = 'ships' AND batch = ?").bind(name)
    .first<{ branch: string | null; files: string | null; pr: number; head: string; pub_state: string | null; opened_at: number | null; published_at: number | null }>())!;
}
async function page() { return (await app.request(origin + "/work/ships", {}, testEnv())).text(); }
function results(pr = 1) { return parse(archive.contents(pr)[folder + "results.yaml"]); }
function pullPosts() { return archive.writes.filter(r => r.method === "POST" && r.url.pathname.endsWith("/pulls")); }
function mergeRequests() { return archive.archiveCalls.filter(r => r.method === "PUT" && /\/pulls\/\d+\/merge$/.test(r.url.pathname)); }
function framePosts() { return archive.writes.filter(r => r.url.pathname.endsWith("/git/blobs")); }
async function document() {
  for (const [agent, owner, family] of [["reader-a", "document-owner-a", "claude"], ["reader-b", "document-owner-b", "gpt"]]) {
    await crashTestDummy(owner); await db.prepare("UPDATE people SET handle = ? WHERE id = ?").bind(owner.replaceAll("-", "_"), owner).run();
    await fooFighter(agent, owner, family);
  }
  const fixture = translationFixtures(() => bindings), source = await fixture.project("us-science-test", "en");
  const doc = await fixture.settled(source, 1, "Invented document", 210);
  await db.prepare(`INSERT INTO registry_files (path,blob,"commit") VALUES (?,'blob','commit')`).bind("projects/" + source.file + ".yaml").run();
  await db.prepare(`INSERT INTO leases (id,agent,collection,document,taken_at,expires_at,ended_at,kind)
    VALUES ('science-test-cut','reader-a',?,?,1,1201,20,'cutting')`).bind(source.collection, source.file).run();
  await db.prepare(`INSERT INTO events (at,kind,action,idem_key,collection,detail) VALUES (20,'work','cutting','cut:science-test-cut',?,?)`)
    .bind(source.collection, JSON.stringify({ documents: { [doc.document]: [11, 11] }, retired: [] })).run();
  return doc;
}
async function signal(count: number, type = "image/png") {
  const value = batch("signal"), frames = [];
  for (let n = 0; n < count; n++) {
    const bytes = new Uint8Array([0, 255, 128, n]), sha256 = [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].map(b => b.toString(16).padStart(2, "0")).join("");
    await bindings.SCANS.put("science/ships/" + sha256, bytes, { httpMetadata: { contentType: type }, customMetadata: { sha256 } });
    frames.push({ sha256, caption: "Sample frame " + n, role: "marked" as const });
  }
  const item = value.items[0];
  if ("frames" in item) item.frames = frames;
  await seed(value);
  return frames;
}

it("a closed batch opens one pull request after the document job", async () => {
  await seed(); const doc = await document(); await minute();
  expect(pullPosts().map(r => (r.body as { title: string }).title)).toEqual([`Publish ${doc.document} (revision 1)`, "Science: ships first"]);
  expect(archive.pulls.get(2)!.body).toContain("scripts/verify-science.ts");
  expect(await row()).toMatchObject({ pub_state: "open", pr: 2, head: archive.pulls.get(2)!.head.sha });
  expect(await db.prepare("SELECT job, outcome FROM job_runs WHERE job IN ('science','publication') ORDER BY job").all()).toMatchObject({ results: [{ job: "publication", outcome: "ok" }, { job: "science", outcome: "ok" }] });
});
it("at most one science creation a tick", async () => {
  await seed(); const value = batch("text", "second"); value.items[0].id = "entry-2";
  registry.commit({ "ships/second.yaml": JSON.stringify(value) }); await syncRegistry(bindings, 101, registry.fetch);
  await closeItem("entry-2", "second");
  await tick(); expect(pullPosts()).toHaveLength(1); expect((await row("second")).pr).toBeNull();
  await tick(501); expect(pullPosts()).toHaveLength(2); expect((await row("second")).pub_state).toBe("open");
});
it("a science-only tick works without document work", async () => {
  await seed(); await minute();
  expect(pullPosts()).toHaveLength(1); expect((await row()).branch).toBe("science/ships/first");
  expect(await db.prepare("SELECT count(*) AS n FROM publications").first("n")).toBe(0);
});
it("an idle tick makes no request including no token request", async () => {
  expect(await publishScience(bindings, 500, fetchFake)).toBe(0); expect(archive.requests).toEqual([]); expect(registry.requests).toEqual([]);
});
it("frames uploaded at most 20 a tick and 25 frames take two ticks before the pull request", async () => {
  const frames = await signal(25); await tick();
  expect(framePosts()).toHaveLength(20); expect(pullPosts()).toHaveLength(0);
  expect(await row()).toMatchObject({ pub_state: "uploading", pr: null });
  expect(Object.keys(JSON.parse((await row()).files!)).filter(p => p.includes("/frames/"))).toHaveLength(20);
  await tick(501); expect(framePosts()).toHaveLength(25); expect(pullPosts()).toHaveLength(1);
  expect((await row()).pub_state).toBe("open");
  const uploaded = framePosts().map(r => r.body as { content: string; encoding: string });
  expect(uploaded.every(body => body.encoding === "base64")).toBe(true);
  expect(uploaded.map(body => atob(body.content))).toContain(String.fromCharCode(0, 255, 128, 0));
  for (const frame of frames) expect(JSON.parse((await row()).files!)).toHaveProperty([folder + "frames/" + frame.sha256 + ".png"]);
  await archive.merge(1); await tick(502); expect((await row()).published_at).toBe(502);
});
it("a signal batch without source.copy true is not published", async () => {
  await signal(1); await db.prepare(`UPDATE science_batches SET method = json_set(method, '$.source.copy', json('false'))`).run();
  await tick(); expect(pullPosts()).toHaveLength(0); expect(archive.requests).toHaveLength(0); expect((await row()).published_at).toBeNull();
});
it("Merge checked sets published_at and the project log shows the results", async () => {
  await seed(); await tick(); expect(await page()).toContain("Waiting for publication");
  const head = await archive.merge(1); await tick(501);
  expect(await row()).toMatchObject({ published_at: 501, pub_state: "published", head, pr: 1 });
  const html = await page(); expect(html).toContain("Weather"); expect(html).not.toContain("Waiting for publication");
  expect(html).toContain(`/blob/${head}/science/ships/first/results.yaml`); expect(html).toContain("/pull/1");
  const before = archive.requests.length; await tick(502); expect(archive.requests).toHaveLength(before);
});
it("a merge whose landed blob differs is not published", async () => {
  await seed(); await tick(); await archive.merge(1, { changes: { [folder + "results.yaml"]: "Changed\n" } }); await tick(501);
  expect(await row()).toMatchObject({ published_at: null, pub_state: "closed" }); expect(await page()).toContain("Waiting for publication");
});
it("Pull request closed unmerged leaves items Waiting for publication without reopening", async () => {
  await seed(); await tick(); archive.close(1); await tick(501); await tick(502);
  expect(await row()).toMatchObject({ published_at: null, pub_state: "closed" }); expect(pullPosts()).toHaveLength(1);
  expect(await page()).toContain("Waiting for publication");
});
it("a changed head is not published even when its landed bytes match", async () => {
  await seed(); await tick(); await archive.push(1); await archive.merge(1); await tick(501);
  expect(await row()).toMatchObject({ published_at: null, pub_state: "closed" });
});
it("A batch merges itself", async () => {
  await seed(); await tick(); const original = await row(); archive.verify(original.head);
  await tick(501);
  expect(mergeRequests().map(request => ({ path: request.url.pathname, body: request.body }))).toEqual([{
    path: `/repos/stillaloneorg/archive-staging/pulls/${original.pr}/merge`,
    body: { merge_method: "merge", sha: original.head, commit_title: `Publish science/ships/first (#${original.pr})`,
      commit_message: "Signed-off-by: estantef <2853530+fredestante@users.noreply.github.com>" },
  }]);
  expect(await row()).toMatchObject({ pub_state: "open", head: original.head, published_at: null });
  expect(archive.pulls.get(original.pr)!.merged).toBe(true);
  const landed = archive.pulls.get(original.pr)!.merge_commit_sha!;
  await tick(502); expect(await row()).toMatchObject({ pub_state: "published", head: landed, published_at: 502 });
  await tick(503); expect(mergeRequests()).toHaveLength(1); expect(pullPosts()).toHaveLength(1);
});
it("opened_at is set when the pull request is recorded", async () => {
  await seed(); await tick(700); expect((await row()).opened_at).toBe(700);
  await tick(701); expect((await row()).opened_at).toBe(700);
});
it("A verified signal batch merges with its added frames", async () => {
  await signal(1); await tick(); const original = await row();
  expect(Object.keys(JSON.parse(original.files!)).some(path => path.startsWith(folder + "frames/"))).toBe(true);
  archive.verify(original.head); await tick(501);
  expect(mergeRequests()).toHaveLength(1); expect((await row()).published_at).toBeNull();
  await tick(502); expect((await row()).published_at).toBe(502);
});
it.each([
  "no run", "in_progress", "failure", "another head", "push event", "head moved", "head branch",
  "head repository", "base branch", "base repository", "another file", "paused",
])("No merge without every guard: %s", async guard => {
  await seed(); await tick(); const original = await row(), pull = archive.pulls.get(original.pr)!;
  if (guard === "in_progress") archive.verify(original.head, null, "in_progress");
  else if (guard === "failure") archive.verify(original.head, "failure");
  else if (guard === "another head") { archive.ignoreRunFilter = true; archive.verify("f".repeat(40)); }
  else if (guard === "push event") { archive.ignoreRunFilter = true; archive.verify(original.head, "success", "completed", "push"); }
  else if (guard !== "no run") archive.verify(original.head);
  if (guard === "head moved") await archive.push(original.pr);
  if (guard === "head branch") pull.head.ref = "science/ships/other";
  if (guard === "head repository") pull.head.repo.full_name = "stillaloneorg/other-archive";
  if (guard === "base branch" || guard === "paused") pull.base.ref = "other";
  if (guard === "base repository") pull.base.repo.full_name = "stillaloneorg/other-archive";
  if (guard === "another file") archive.compareFiles.set(original.head, [
    ...Object.entries(JSON.parse(original.files!) as Record<string, { blob: string }>).map(([filename, file]) =>
      ({ filename, status: "added", sha: file.blob })),
    { filename: "other.yaml", status: "added", sha: "e".repeat(40) },
  ]);
  const moved = ["head moved", "head branch", "head repository", "base branch", "base repository", "another file"].includes(guard);
  const error = guard === "failure" ? "Verify archive failed" : moved ? "Archive head moved" : null;
  const attempt = tick(501, guard === "paused" ? { PUBLICATION_PAUSED: "on" } : {});
  if (error) await expect(attempt).rejects.toThrow(error); else await attempt;
  expect(mergeRequests()).toHaveLength(0); expect(pull.merged).toBe(false);
  expect(await row()).toMatchObject({ pub_state: "open", published_at: null });
  expect(await db.prepare("SELECT outcome, note FROM job_runs WHERE job = 'science'").first())
    .toEqual({ outcome: error ? "failed" : "ok", note: error });
});
it.each(["head moved", "base branch"])("An open pull request waits for restoration and then merges: %s", async guard => {
  await seed(); await tick(); const original = await row(), pull = archive.pulls.get(original.pr)!;
  if (guard === "head moved") await archive.push(original.pr);
  else pull.base.ref = "other";
  await expect(tick(501)).rejects.toThrow(/^Archive head moved$/);
  expect(await row()).toMatchObject({ pub_state: "open", head: original.head, published_at: null });
  expect(mergeRequests()).toHaveLength(0); expect(pull.state).toBe("open"); expect(pull.merged).toBe(false);
  expect(await db.prepare("SELECT outcome, note FROM job_runs WHERE job = 'science'").first())
    .toEqual({ outcome: "failed", note: "Archive head moved" });
  pull.head.sha = original.head; archive.refs.set(original.branch!, original.head); pull.base.ref = "main";
  archive.verify(original.head); await tick(502);
  expect(mergeRequests()).toHaveLength(1); expect(pull.merged).toBe(true);
  expect(await db.prepare("SELECT outcome, note FROM job_runs WHERE job = 'science'").first())
    .toEqual({ outcome: "ok", note: null });
});
it.each(["no run", "in_progress"])("Verify archive missing only after 3,600 seconds from opened_at: %s", async guard => {
  await seed(); await tick(700); // accepted_at is 100; the timeout starts with the pull request instead.
  if (guard === "in_progress") archive.verify((await row()).head, null, "in_progress");
  await tick(701); await tick(4300);
  expect(await db.prepare("SELECT outcome, note FROM job_runs WHERE job = 'science'").first()).toEqual({ outcome: "ok", note: null });
  await expect(tick(4301)).rejects.toThrow(/^Verify archive missing$/);
  expect(await db.prepare("SELECT outcome, note FROM job_runs WHERE job = 'science'").first())
    .toEqual({ outcome: "failed", note: "Verify archive missing" });
  expect(mergeRequests()).toHaveLength(0); expect(await row()).toMatchObject({ pub_state: "open", published_at: null });
});
async function verifiedBatches() {
  await seed(); const value = batch("text", "second"); value.items[0].id = "entry-2";
  registry.commit({ "ships/second.yaml": JSON.stringify(value) }); await syncRegistry(bindings, 101, registry.fetch);
  await closeItem("entry-2", "second"); await tick(500); await tick(501);
  const first = await row(), second = await row("second");
  archive.verify(first.head); archive.verify(second.head); return [first, second];
}
it("No merge without every guard: at most one science merge a tick", async () => {
  const [first, second] = await verifiedBatches(); const secondPull = archive.pulls.get(second.pr)!;
  // The never-inspected second pull request comes first (F13): its moved base is reported, the first still merges.
  secondPull.base.ref = "other"; await expect(tick(502)).rejects.toThrow(/^Archive head moved$/);
  expect(mergeRequests().map(request => request.url.pathname)).toEqual([`/repos/stillaloneorg/archive-staging/pulls/${first.pr}/merge`]);
  expect(archive.pulls.get(second.pr)!.merged).toBe(false);
  expect((await row()).published_at).toBeNull(); expect(await row("second")).toMatchObject({ pub_state: "open", published_at: null });
  expect(await db.prepare("SELECT outcome, note FROM job_runs WHERE job = 'science'").first()).toEqual({ outcome: "failed", note: "Archive head moved" });
  secondPull.base.ref = "main";
  await tick(503); expect(mergeRequests()).toHaveLength(2); expect(archive.pulls.get(second.pr)!.merged).toBe(true);
  expect((await row()).published_at).toBe(503); expect((await row("second")).published_at).toBeNull();
  await tick(504); expect((await row("second")).published_at).toBe(504);
});
it("a 405 merge reply frees the science merge budget and records the fixed note", async () => {
  // The never-inspected second pull request is tried first (F13); its 405 frees the budget for the first.
  const [first, second] = await verifiedBatches(); archive.status("PUT", `pulls/${second.pr}/merge`, 405);
  await expect(tick(502)).rejects.toThrow(/^Archive GitHub HTTP 405$/);
  expect(mergeRequests().map(request => request.url.pathname))
    .toEqual([second, first].map(batch => `/repos/stillaloneorg/archive-staging/pulls/${batch.pr}/merge`));
  expect(archive.pulls.get(second.pr)!.merged).toBe(false); expect(archive.pulls.get(first.pr)!.merged).toBe(true);
  expect(await row("second")).toMatchObject({ pub_state: "open", published_at: null }); expect((await row()).published_at).toBeNull();
  expect(await db.prepare("SELECT outcome, note FROM job_runs WHERE job = 'science'").first())
    .toEqual({ outcome: "failed", note: "Archive GitHub HTTP 405" });
});
it("an empty accepted batch publishes searched parents with no items", async () => {
  const value = batch(); value.items = []; await seed(value); await tick();
  expect(results().items).toEqual([]); await archive.merge(1); await tick(501);
  expect((await row()).published_at).toBe(501);
});
it("PUBLICATION_PAUSED opens nothing and still checks landed merges", async () => {
  await seed(); await tick(500, { PUBLICATION_PAUSED: "on" }); expect(archive.requests).toHaveLength(0);
  await tick(501); await archive.merge(1); await tick(502, { PUBLICATION_PAUSED: "on" });
  expect((await row()).published_at).toBe(502);
});
it("results.yaml carries private batch-local references C only when used and deterministic bytes", async () => {
  const value = batch(); value.items = ["z-first", "a-second", "m-third"].map(id => ({ ...value.items[0], id }));
  await seed(value);
  // Replace the fixture's answers, retaining unrelated event fields that must never be exported.
  await check("z-first", "c", "weather", "extra");
  await closeItem("a-second", "different", "weather", "instrument", "instrument");
  await closeItem("m-third", "person", "weather", "instrument", "cannot_tell", "weather");
  archive.status("POST", "git/trees", 502); await expect(tick()).rejects.toThrow();
  const tree = archive.writes.find(r => r.url.pathname.endsWith("/git/trees"))!.body as { tree: { path: string; content: string }[] };
  const first = tree.tree.find(f => f.path === folder + "results.yaml")!.content;
  await tick(501); expect(archive.contents(1)[folder + "results.yaml"]).toBe(first);
  const data = results(), [second, third, initial] = data.items;
  expect(data.items.map((i: { id: string }) => i.id)).toEqual(["a-second", "m-third", "z-first"]);
  expect(initial.A).toMatchObject({ owner: "owner-1", family: "claude", model: "claude-opus-5-5", effort: "high", class: "weather", reason: "Observed light", evidence: { quotes: ["Light above the sea"] } });
  expect(initial.B.owner).toBe("owner-2"); expect(initial).not.toHaveProperty("C");
  expect(second.C).toMatchObject({ owner: "owner-3", class: "instrument" });
  expect(third.C.class).toBe("cannot_tell"); expect(third.decision).toMatchObject({ person: "person-4", final: "weather", reason: "A person checked" });
  expect(third.decision.person).not.toMatch(/^owner-/); expect(third.outcome).toBe("person");
  expect(data.contributors).toEqual(["checker_a", "checker_b", "checker_c", "decider_one"]);
  expect(first.endsWith("\n")).toBe(true); expect(first).not.toContain("\r");
  const all = Object.values(archive.contents(1)).join("");
  for (const privateValue of ["private-account", "private-agent", "private-decider", "private-email", "private_field"]) expect(all).not.toContain(privateValue);
});
it("batch.yaml equals the accepted input byte for byte including comments and CRLF", async () => {
  await seed(); await tick(); expect(archive.contents(1)[folder + "batch.yaml"]).toBe(accepted);
  expect(registry.requests.filter(r => r.url.pathname.includes("/git/blobs/")).at(-1)!.url.pathname).toContain(await db.prepare("SELECT blob FROM science_batches").first("blob"));
});
it("a failure of the science step does not stop the document step and both runJob rows are written", async () => {
  await seed(); await document();
  const normal = fetchFake;
  fetchFake = async (input, init) => {
    const request = new Request(input, init);
    if (request.method === "POST" && new URL(request.url).pathname.endsWith("/pulls") && (await request.clone().json() as { title: string }).title.startsWith("Science:")) return new Response(null, { status: 502 });
    return normal(request);
  };
  await minute();
  expect(await db.prepare("SELECT job, outcome FROM job_runs WHERE job IN ('science','publication') ORDER BY job").all()).toMatchObject({ results: [{ job: "publication", outcome: "ok" }, { job: "science", outcome: "failed" }] });
  expect(archive.pulls.get(1)!.title).toMatch(/^Publish /);
});
it("a failure of the document step does not stop the science step and both runJob rows are written", async () => {
  await seed(); await document(); archive.status("POST", "pulls", 502); await minute();
  expect(await db.prepare("SELECT job, outcome FROM job_runs WHERE job IN ('science','publication') ORDER BY job").all()).toMatchObject({ results: [{ job: "publication", outcome: "failed" }, { job: "science", outcome: "ok" }] });
  expect(archive.pulls.get(1)!.title).toBe("Science: ships first"); expect((await row()).pub_state).toBe("open");
});
it("an unclosed item or a missing final blocks the whole batch", async () => {
  await seed(); await db.prepare("UPDATE science_items SET final = NULL").run(); await tick(); expect(archive.requests).toHaveLength(0);
  await db.prepare("UPDATE science_items SET final = 'weather', state = 'c'").run(); await tick(501); expect(archive.requests).toHaveLength(0);
  await db.prepare("UPDATE science_items SET state = 'closed'").run(); await tick(502); expect(pullPosts()).toHaveLength(1);
});
it("more_evidence is a closed publishable outcome with the person's reference", async () => {
  await seed(); await closeItem("entry-1", "more", "weather", "instrument", "cannot_tell", "more_evidence"); await tick();
  expect(results().items[0]).toMatchObject({ final: "more_evidence", lead: false, decision: { person: "person-4", final: "more_evidence" } });
  await archive.merge(1); await tick(501); expect((await row()).published_at).toBe(501);
});
it("a lost pull request reply recovers the stored head without creating a second pull request", async () => {
  await seed(); archive.lose("POST", "pulls"); await expect(tick()).rejects.toThrow();
  const head = (await row()).head; expect(head).toBe(archive.pulls.get(1)!.head.sha);
  await tick(501); expect(await row()).toMatchObject({ pub_state: "open", head, pr: 1 }); expect(pullPosts()).toHaveLength(1);
});
it("a frame with bytes different from its SHA-256 is refused before upload", async () => {
  const frames = await signal(1); await bindings.SCANS.put("science/ships/" + frames[0].sha256, "changed", { httpMetadata: { contentType: "image/png" }, customMetadata: { sha256: frames[0].sha256 } });
  await expect(tick()).rejects.toThrow(); expect(framePosts()).toHaveLength(0); expect(pullPosts()).toHaveLength(0);
});
it("frame extensions come from the object content type and unknown types are refused", async () => {
  const frames = await signal(1, "image/jpeg"); await tick();
  expect(archive.contents(1)).toHaveProperty([folder + "frames/" + frames[0].sha256 + ".jpg"]);
  // A fresh batch can share the frame bytes and select the WebP extension.
  const value = batch("signal", "webp"); value.items[0] = { ...value.items[0], id: "webp-item", frames } as ScienceBatch["items"][number];
  registry.commit({ "ships/webp.yaml": JSON.stringify(value) }); await syncRegistry(bindings, 101, registry.fetch);
  await closeItem("webp-item", "webp");
  await bindings.SCANS.put("science/ships/" + frames[0].sha256, new Uint8Array([0, 255, 128, 0]), { httpMetadata: { contentType: "image/webp" } });
  await tick(501); expect(archive.contents(2)).toHaveProperty(["science/ships/webp/frames/" + frames[0].sha256 + ".webp"]);
  const invalid = { ...value, batch: "invalid", items: [{ ...value.items[0], id: "invalid-item" }] };
  registry.commit({ "ships/invalid.yaml": JSON.stringify(invalid) }); await syncRegistry(bindings, 102, registry.fetch);
  await closeItem("invalid-item", "invalid");
  await bindings.SCANS.put("science/ships/" + frames[0].sha256, new Uint8Array([0, 255, 128, 0]), { httpMetadata: { contentType: "text/plain" } });
  await expect(tick(502)).rejects.toThrow();
});
it("contributors exclude project accounts and anonymise deleted accounts", async () => {
  await seed(); await db.prepare("UPDATE people SET project = 1 WHERE id = 'private-account-b'").run();
  await db.prepare("UPDATE people SET deleted_at = 300, handle = NULL WHERE id = 'private-account-a'").run(); await tick();
  expect(results().contributors).toEqual(["former volunteer"]);
  expect(archive.contents(1)[folder + "results.yaml"]).not.toContain("checker_a");
});
it("a science failure note never exposes GitHub replies or private evidence", async () => {
  await seed(); const normal = fetchFake;
  fetchFake = async (input, init) => {
    const request = new Request(input, init);
    if (new URL(request.url).pathname.includes("/git/commits/")) throw new Error("private-email@example.org Observed light");
    return normal(request);
  };
  await expect(tick()).rejects.toThrow(/^science publication failed$/);
  expect(await db.prepare("SELECT note FROM job_runs WHERE job = 'science'").first("note")).toBe("science publication failed");
});

it.each([["The second top-tier agent explains", "person", "weather"], ["A lead waits for its confirmation", "d", null]])("%s", async (_name, state, result) => {
  await seed(batch(), undefined, false);
  const checks = [["a", "none_fits"], ["b", "weather"], ["c", "none_fits"], ...(result ? [["d", result]] : [])];
  for (const [slot, answer] of checks) {
    const lease = "live-lead-" + slot, agent = "private-agent-" + slot;
    await write(db, "lease", lease + ":taken", scienceTaken(db, agent,
      { collection: "ships", item: "entry-1", slot: slot as "a" | "b" | "c" | "d" }, lease));
    expect(await sendScience(db, agent, lease, answer, "Observed light", { quotes: ["Light"] }, false))
      .toMatchObject({ status: "received" });
  }
  expect(await db.prepare("SELECT state, final, person_label FROM science_items").first())
    .toEqual({ state, final: null, person_label: state === "person" ? "lead_unconfirmed" : null });
  const requests = vi.fn(fetchFake);
  expect(await publishScience(bindings, 500, requests)).toBe(0);
  expect(requests).not.toHaveBeenCalled(); expect(pullPosts()).toEqual([]); expect((await row()).published_at).toBeNull();
});
it("Confirmed leads export D with an independent local owner reference", async () => {
  await seed(); await closeItem("entry-1", "lead", "none_fits", "weather", "none_fits");
  const d = await check("entry-1", "d", "none_fits", "lead");
  await db.prepare("UPDATE science_items SET closed_event = ?, lead = 1").bind(d).run();
  await tick(); const item = results().items[0];
  expect(item).toMatchObject({ outcome: "closed", final: "none_fits", lead: true,
    D: { owner: "owner-4", family: "gpt", model: "gpt-6.2-astra", effort: "high", class: "none_fits", reason: "Observed light", evidence: { quotes: ["Light above the sea"] } } });
  expect(new Set([item.A.owner, item.B.owner, item.C.owner, item.D.owner]).size).toBe(4);
  expect(item).not.toHaveProperty("decision"); expect(results().contributors).toContain("checker_d");
  for (const secret of ["private-account", "private-agent", "private_field", "private-email"]) expect(archive.contents(1)[folder + "results.yaml"]).not.toContain(secret);
});
it("A person decision after D exports both the fourth check and decision", async () => {
  await seed(); await closeItem("entry-1", "lead-person", "none_fits", "weather", "none_fits", "weather");
  await check("entry-1", "d", "cannot_tell", "lead-person"); await tick();
  expect(results().items[0]).toMatchObject({ outcome: "person", final: "weather", lead: false,
    D: { owner: "owner-4", class: "cannot_tell" }, decision: { person: "person-5", final: "weather", reason: "A person checked" } });
});

it("F2 owners and the deciding person share one batch-local numbering, so Git can show invariant 4", async () => {
  const value = batch(); value.items = ["a-first", "b-second"].map(id => ({ ...value.items[0], id }));
  await seed(value, undefined, false);
  await closeItem("a-first", "first", "weather", "instrument", "cannot_tell", "weather");
  // Recorded as decided by the owner of its own C check: the site refuses this, and Git must be able to show it.
  await closeItem("b-second", "first", "weather", "instrument", "cannot_tell", "weather", "private-account-c");
  await tick();
  const [first, second] = results().items;
  expect([first.A.owner, first.B.owner, first.C.owner]).toEqual(["owner-1", "owner-2", "owner-3"]);
  expect(first.decision.person).toBe("person-4");
  expect(second.C.owner).toBe("owner-3"); expect(second.decision.person).toBe("person-3");
});
it("F13 open science pull requests are inspected in turn, oldest check first, so an eleventh is reached", async () => {
  await seed(batch(), undefined, false);
  for (let n = 1; n <= 11; n++) await db.prepare(`INSERT INTO science_batches (project, batch, path, blob, method, accepted_at, branch, files, pr, head, pub_state, opened_at)
    SELECT project, 'open-' || ?1, path, blob, method, ?1, 'science/ships/open-' || ?1, '{}', 100 + ?1, ?2, 'open', 300 FROM science_batches WHERE batch = 'first'`)
    .bind(n, "e".repeat(40)).run();
  const pulls = () => archive.requests.filter(r => r.method === "GET" && /\/pulls\/\d+$/.test(r.url.pathname)).map(r => Number(r.url.pathname.split("/").at(-1)));
  await tick(500).catch(() => undefined);
  expect(pulls()).toEqual([101, 102, 103, 104, 105, 106, 107, 108, 109, 110]);
  archive.requests.length = 0;
  await tick(560).catch(() => undefined);
  expect(pulls()[0]).toBe(111);
});

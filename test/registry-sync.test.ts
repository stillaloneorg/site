import { expect, it } from "vitest";
import { hash, randomId } from "../src/accounts/session";
import instructions from "../src/agents/agents.txt";
import { runJob } from "../src/desk/jobs";
import { app } from "../src/index";
import { projectOpen, syncRegistry } from "../src/registry/sync";
import { fooFighter, db, crashTestDummy, rows } from "./desk-fixtures";
import { origin, testEnv } from "./helpers/sign-in";
import { FakeGitHub, mergedAt, pages, project, registryEnv } from "./registry-github-fake";

const path = "projects/br-an.yaml";
const file = "br-an.yaml";

function history(state: "draft" | "approved" | "open", ids = ["br-an"]) {
  const gh = new FakeGitHub();
  for (const step of ["draft", "approved", "open"]) {
    gh.commit(Object.fromEntries(ids.map(id => [id + ".yaml", project(step, id)])));
    if (step === state) break;
  }
  return gh;
}

function mirror(id = "br-an") {
  return db.prepare("SELECT * FROM projects WHERE id = ?").bind(id).first();
}

function displayList(pageHash = "c".repeat(64), smallHash = "d".repeat(64), holderUrl = "https://example.org/A") {
  return JSON.stringify({ file: "A", holder_url: holderUrl, file_sha256: "a".repeat(64),
    page_count: 3, scan: "holder_link", text: "publish", pages: [
      { page: 1, scan: "shown", sha256: "b".repeat(64), page_sha256: pageHash, small_sha256: smallHash },
      { page: 2 },
      { page: 3, scan: "shown", sha256: "b".repeat(64) },
    ] });
}

it("Display fingerprints are synced for shown pages and null for holder links", async () => {
  const env = await registryEnv();
  const gh = history("open");
  gh.commit({ "br-an/A.yaml": displayList() });
  await syncRegistry(env, 100, gh.fetch);
  expect(await rows("SELECT scan_page_sha256, scan_small_sha256 FROM units ORDER BY holder_page")).toEqual([
    { scan_page_sha256: "c".repeat(64), scan_small_sha256: "d".repeat(64) },
    { scan_page_sha256: null, scan_small_sha256: null },
    { scan_page_sha256: null, scan_small_sha256: null },
  ]);
  gh.commit({ "br-an/A.yaml": pages("A", "publish", 3) });
  await syncRegistry(env, 160, gh.fetch);
  expect(await rows("SELECT scan_page_sha256, scan_small_sha256 FROM units ORDER BY holder_page")).toEqual([
    { scan_page_sha256: null, scan_small_sha256: null }, { scan_page_sha256: null, scan_small_sha256: null },
    { scan_page_sha256: null, scan_small_sha256: null },
  ]);
});

it("Each changed display fingerprint updates the unit", async () => {
  const env = await registryEnv();
  const gh = history("open");
  gh.commit({ "br-an/A.yaml": displayList() });
  await syncRegistry(env, 100, gh.fetch);
  gh.commit({ "br-an/A.yaml": displayList("e".repeat(64)) });
  await syncRegistry(env, 160, gh.fetch);
  expect(await rows("SELECT scan_page_sha256, scan_small_sha256, changed_at FROM units WHERE holder_page = 1"))
    .toEqual([{ scan_page_sha256: "e".repeat(64), scan_small_sha256: "d".repeat(64), changed_at: 160 }]);
  gh.commit({ "br-an/A.yaml": displayList("e".repeat(64), "f".repeat(64)) });
  await syncRegistry(env, 220, gh.fetch);
  expect(await rows("SELECT scan_page_sha256, scan_small_sha256, changed_at FROM units WHERE holder_page = 1"))
    .toEqual([{ scan_page_sha256: "e".repeat(64), scan_small_sha256: "f".repeat(64), changed_at: 220 }]);
});

it("Unchanged display fingerprints preserve the unit change time", async () => {
  const env = await registryEnv();
  const gh = history("open");
  gh.commit({ "br-an/A.yaml": displayList() });
  await syncRegistry(env, 100, gh.fetch);
  gh.commit({ "br-an/A.yaml": displayList(undefined, undefined, "https://example.org/changed") });
  expect(await syncRegistry(env, 160, gh.fetch)).toBe(1);
  expect(await rows("SELECT changed_at FROM units WHERE holder_page = 1")).toEqual([{ changed_at: 100 }]);
});

function snapshot() {
  return Promise.all(["projects", "registry_files", "events", "units", "registry_cursor"]
    .map(table => rows("SELECT * FROM " + table + " ORDER BY 1")));
}

async function refusal(commit: string, reason: string, id = "br-an") {
  const path = `projects/${id}.yaml`;
  const events = await rows("SELECT * FROM events WHERE kind = 'registry' AND ref = ? AND collection = ?", commit, id);
  expect(events).toHaveLength(1);
  expect(events[0]).toMatchObject({ action: "refused", idem_key: `${commit}:${path}:refused` });
  expect(JSON.parse(String(events[0].detail))).toEqual({ path, reason });
}

it("Fred's merge changes the state", async () => {
  const env = await registryEnv();
  const gh = history("draft");
  expect(await syncRegistry(env, 10, gh.fetch)).toBe(1);
  expect(await mirror()).toMatchObject({ state: "draft" });
  const commit = gh.commit({ [file]: project("approved") });
  expect(await syncRegistry(env, 70, gh.fetch)).toBe(1);
  expect(await mirror()).toMatchObject({ state: "approved", commit, changed_at: 70 });
});

it("An empty pull list waits for a young merge and leaves later commits for the next tick", async () => {
  const env = await registryEnv();
  const gh = history("draft");
  const draft = gh.head;
  const merge = gh.commit({ [file]: project("approved") }, null);
  gh.setCommittedAt(merge, 1000);
  const open = gh.commit({ [file]: project("open") });
  expect(await syncRegistry(env, 1005, gh.fetch)).toBe(1);
  expect(await rows('SELECT "commit" FROM registry_cursor')).toEqual([{ commit: draft }]);
  expect(await rows("SELECT action FROM events")).toEqual([{ action: "draft" }]);

  gh.linkPull(merge);
  expect(await syncRegistry(env, 1065, gh.fetch)).toBe(2);
  expect(await mirror()).toMatchObject({ state: "open", commit: open });
  expect(await rows("SELECT action FROM events WHERE ref = ?", merge)).toEqual([{ action: "approved" }]);
});

it.each([600, 601])("An empty pull list after %i seconds is refused", async age => {
  const env = await registryEnv();
  const gh = new FakeGitHub();
  const commit = gh.commit({ [file]: project("draft") }, null);
  gh.setCommittedAt(commit, 1000);
  expect(await syncRegistry(env, 1599, gh.fetch)).toBe(0);
  expect(await rows("SELECT * FROM events")).toEqual([]);
  expect(await rows('SELECT "commit" FROM registry_cursor')).toEqual([{ commit: null }]);
  expect(await syncRegistry(env, 1000 + age, gh.fetch)).toBe(0);
  await refusal(commit, "not_approver");
  expect(await rows('SELECT "commit" FROM registry_cursor')).toEqual([{ commit }]);
});

it("A commit dated far in the future does not hold the sync", async () => {
  const env = await registryEnv();
  const gh = new FakeGitHub();
  const commit = gh.commit({ [file]: project("draft") }, null);
  gh.setCommittedAt(commit, 100_000);
  expect(await syncRegistry(env, 1000, gh.fetch)).toBe(0);
  await refusal(commit, "not_approver");
  expect(await rows('SELECT "commit" FROM registry_cursor')).toEqual([{ commit }]);
});

it("A late pull association recovers new page lists once without rewinding the cursor", async () => {
  const env = await registryEnv();
  const gh = history("approved");
  const commit = gh.commit({ "br-an/A.yaml": pages("A", "publish", 2), "br-an/B.yaml": pages("B", "held") }, null);
  gh.setCommittedAt(commit, 1000);
  const head = gh.commit({ [file]: project("open") });
  expect(await syncRegistry(env, 1700, gh.fetch)).toBe(3);
  expect(await rows("SELECT detail ->> '$.reason' AS reason FROM events WHERE ref = ?", commit))
    .toEqual([{ reason: "not_approver" }, { reason: "not_approver" }]);
  expect(await rows("SELECT * FROM units")).toEqual([]);
  expect(gh.requests.filter(r => r.url.pathname.endsWith(`/commits/${commit}/pulls`))).toHaveLength(1);

  gh.linkPull(commit);
  expect(await syncRegistry(env, 1760, gh.fetch)).toBe(2);
  expect(await rows('SELECT "commit", synced_at FROM registry_cursor')).toEqual([{ commit: head, synced_at: 1700 }]);
  expect(await rows('SELECT path FROM registry_files WHERE "commit" = ? ORDER BY path', commit))
    .toEqual([{ path: "projects/br-an/A.yaml" }, { path: "projects/br-an/B.yaml" }]);
  expect(await rows("SELECT id, text_use FROM units ORDER BY id")).toEqual([
    { id: "br-an/A/p001", text_use: "publish" }, { id: "br-an/A/p002", text_use: "publish" },
    { id: "br-an/B/p001", text_use: "held" },
  ]);
  expect(await rows("SELECT idem_key FROM events WHERE ref = ? AND action = 'accepted' ORDER BY idem_key", commit))
    .toEqual(["A", "B"].map(name => ({ idem_key: `${commit}:projects/br-an/${name}.yaml:accepted` })));

  const before = await snapshot();
  gh.requests.length = 0;
  expect(await syncRegistry(env, 1820, gh.fetch)).toBe(0);
  expect(await snapshot()).toEqual(before);
  expect(gh.requests).toHaveLength(2); // Token and head only.
});

it("Recovery checks each path against the refused commit's first parent", async () => {
  const env = await registryEnv();
  const gh = history("draft");
  gh.commit({ "br-an/A.yaml": pages("A", "publish"), "br-an/B.yaml": pages("B", "publish") });
  const commit = gh.commit({ "br-an/A.yaml": pages("A", "held"), "br-an/B.yaml": pages("B", "held") }, null);
  expect(await syncRegistry(env, 100, gh.fetch)).toBe(3);
  // Restore the accepted A, then land a different version before the old merge is linked.
  gh.commit({ "br-an/A.yaml": pages("A", "publish") });
  const newer = gh.commit({ "br-an/A.yaml": pages("A", "publish", 2) });
  expect(await syncRegistry(env, 160, gh.fetch)).toBe(1);
  gh.linkPull(commit);
  expect(await syncRegistry(env, 220, gh.fetch)).toBe(1);
  expect(await rows('SELECT path, "commit" FROM registry_files WHERE path LIKE ? ORDER BY path', "projects/br-an/%"))
    .toEqual([{ path: "projects/br-an/A.yaml", commit: newer }, { path: "projects/br-an/B.yaml", commit }]);
  expect(await rows("SELECT text_use FROM units ORDER BY id"))
    .toEqual([{ text_use: "publish" }, { text_use: "publish" }, { text_use: "held" }]);
  expect(await rows(`SELECT detail ->> '$.path' AS path, detail ->> '$.reason' AS reason
    FROM events WHERE ref = ? AND action = 'refused' ORDER BY id`, commit)).toEqual([
    { path: "projects/br-an/A.yaml", reason: "not_approver" },
    { path: "projects/br-an/B.yaml", reason: "not_approver" },
    { path: "projects/br-an/A.yaml", reason: "base_changed" },
  ]);
  gh.requests.length = 0;
  expect(await syncRegistry(env, 280, gh.fetch)).toBe(0);
  expect(gh.requests).toHaveLength(2);
});

it("A late recheck never undoes a hold restored after the refused release", async () => {
  const env = await registryEnv();
  const gh = history("open");
  gh.commit({ "br-an/A.yaml": pages("A", "held") });
  await syncRegistry(env, 100, gh.fetch);
  const release = gh.commit({ "br-an/A.yaml": pages("A", "publish") }, null);
  gh.commit({ "br-an/A.yaml": pages("A", "held") });
  expect(await syncRegistry(env, 160, gh.fetch)).toBe(0);
  gh.linkPull(release);
  gh.requests.length = 0;
  expect(await syncRegistry(env, 220, gh.fetch)).toBe(0);
  expect(await rows("SELECT text_use FROM units")).toEqual([{ text_use: "held" }]);
  expect(await rows(`SELECT action, detail ->> '$.reason' AS reason FROM events WHERE ref = ? ORDER BY id`, release)).toEqual([
    { action: "refused", reason: "not_approver" }, { action: "refused", reason: "superseded" }, { action: "rechecked", reason: null },
  ]);
  expect(gh.requests.filter(r => r.url.pathname.endsWith(`/git/trees/${gh.head}`))).toHaveLength(1);
  gh.requests.length = 0;
  expect(await syncRegistry(env, 280, gh.fetch)).toBe(0);
  expect(gh.requests).toHaveLength(2); // Token and head only.
});

it("A sync that stops before the head it read is ok and says it is catching up", async () => {
  const env = await registryEnv();
  const gh = history("open");
  const run = (at: number) => runJob(db, "registry", at, () => syncRegistry(env, at, gh.fetch));
  const state = () => rows("SELECT last_success, outcome, note FROM job_runs WHERE job = 'registry'");
  await run(100);
  expect(await state()).toEqual([{ last_success: 100, outcome: "ok", note: null }]);
  const hold = gh.commit({ "br-an/A.yaml": pages("A", "held") }, null);
  gh.setCommittedAt(hold, 150);
  await run(160);
  expect(await state()).toEqual([{ last_success: 160, outcome: "ok", note: "catching up" }]);
  gh.linkPull(hold);
  for (let n = 0; n < 25; n++) gh.commit();
  await run(220);
  expect(await state()).toEqual([{ last_success: 220, outcome: "ok", note: "catching up" }]);
  await run(280);
  expect(await state()).toEqual([{ last_success: 280, outcome: "ok", note: null }]);
});

it("Rechecks rotate one commit per tick and expire fourteen days after refusal", async () => {
  const env = await registryEnv();
  const gh = new FakeGitHub();
  const direct = gh.commit({ [file]: project("draft") }, null);
  const merge = gh.commit({ "other.yaml": project("draft", "other") }, null);
  await syncRegistry(env, 60, gh.fetch);
  gh.linkPull(merge);
  gh.requests.length = 0;
  expect(await syncRegistry(env, 120, gh.fetch)).toBe(0);
  expect(await syncRegistry(env, 180, gh.fetch)).toBe(1);
  expect(gh.requests.filter(r => r.url.pathname.endsWith("/pulls")).map(r => r.url.pathname.split("/").at(-2)))
    .toEqual([direct, merge]);
  expect(await mirror("other")).toMatchObject({ commit: merge });
  gh.linkPull(direct);
  gh.requests.length = 0;
  expect(await syncRegistry(env, 60 + 14 * 86400 + 1, gh.fetch)).toBe(0);
  expect(gh.requests).toHaveLength(2);
  expect(await mirror()).toBeNull();
});

it("Overlapping recoveries apply the refused merge only once even with an unchanged cursor", async () => {
  const env = await registryEnv();
  const gh = new FakeGitHub();
  const merge = gh.commit({ [file]: project("draft"), "br-an/A.yaml": pages("A", "publish") }, null);
  await syncRegistry(env, 100, gh.fetch);
  gh.linkPull(merge);
  let winner: Awaited<ReturnType<typeof snapshot>> | undefined;
  const overlap: typeof fetch = async (input, init) => {
    const response = await gh.fetch(input, init);
    if (!winner && new Request(input, init).url.includes("/git/blobs/")) {
      expect(await syncRegistry(env, 160, gh.fetch)).toBe(2);
      winner = await snapshot();
    }
    return response;
  };
  expect(await syncRegistry(env, 161, overlap)).toBe(0);
  expect(winner).toBeDefined();
  expect(await snapshot()).toEqual(winner);
});

it("A change by another account is ignored and recorded", async () => {
  const env = await registryEnv();
  const ids = ["direct", "other", "branch", "associated"];
  const gh = history("approved", ids);
  const cases = [null, { by: 17 }, { branch: "review" }, { mergeSha: gh.head }];
  const commits = ids.map((id, i) => gh.commit({ [id + ".yaml"]: project("open", id) }, cases[i]));
  expect(await syncRegistry(env, 100, gh.fetch)).toBe(2 * ids.length);
  for (const [i, id] of ids.entries()) {
    expect(await mirror(id)).toMatchObject({ state: "approved" });
    await refusal(commits[i], "not_approver", id);
  }
});

it("An unverifiable merge does not block a later pause", async () => {
  const env = await registryEnv();
  const gh = history("open", ["br-an", "unknown", "unavailable"]);
  await syncRegistry(env, 100, gh.fetch);
  const unknown = gh.commit({ "unknown.yaml": project("paused", "unknown") }, { by: null });
  const unavailable = gh.commit({ "unavailable.yaml": project("paused", "unavailable") });
  const pause = gh.commit({ [file]: project("paused") });
  const fetchFn: typeof fetch = async (input, init) => {
    if (new Request(input, init).url.endsWith(`/commits/${unavailable}/pulls`)) {
      return new Response("invalid JSON");
    }
    return gh.fetch(input, init);
  };
  await runJob(db, "registry", 160, () => syncRegistry(env, 160, fetchFn));
  await refusal(unknown, "not_approver", "unknown");
  await refusal(unavailable, "not_approver", "unavailable");
  for (const id of ["unknown", "unavailable"]) expect(await projectOpen(db, id)).toBe(true);
  expect(await mirror()).toMatchObject({ state: "paused" });
  expect(await rows('SELECT "commit" FROM registry_cursor')).toEqual([{ commit: pause }]);
  expect(await rows("SELECT job, outcome, items_changed FROM job_runs"))
    .toEqual([{ job: "registry", outcome: "ok", items_changed: 1 }]);
});

it.each([
  { status: 500, lookup: "association" },
  { status: 429, lookup: "detail" },
  { status: 403, lookup: "detail" },
])("An HTTP $status on the $lookup lookup retries the same merge", async ({ status, lookup }) => {
  const env = await registryEnv();
  const gh = history("draft");
  await syncRegistry(env, 100, gh.fetch);
  const merge = gh.commit({ [file]: project("approved") });
  const before = await snapshot();
  const fetchFn: typeof fetch = async (input, init) => {
    const path = new URL(new Request(input, init).url).pathname;
    if (lookup === "association" ? path.endsWith(`/commits/${merge}/pulls`) : /\/pulls\/\d+$/.test(path)) {
      return new Response(null, { status, headers: status === 403 ? { "X-RateLimit-Remaining": "0" } : {} });
    }
    return gh.fetch(input, init);
  };
  await expect(runJob(db, "registry", 160, () => syncRegistry(env, 160, fetchFn)))
    .rejects.toThrow(`Registry GitHub HTTP ${status}`);
  expect(await rows("SELECT outcome FROM job_runs WHERE job = 'registry'")).toEqual([{ outcome: "failed" }]);
  expect(await snapshot()).toEqual(before);
  await runJob(db, "registry", 220, () => syncRegistry(env, 220, gh.fetch));
  expect(await mirror()).toMatchObject({ state: "approved", commit: merge });
  expect(await rows('SELECT "commit" FROM registry_cursor')).toEqual([{ commit: merge }]);
});

it("A Latin-1 project file is refused and a later pause applies", async () => {
  const env = await registryEnv();
  const gh = history("open");
  await syncRegistry(env, 100, gh.fetch);
  const content = project("draft", "other", "Café");
  const bad = gh.commit({ "other.yaml": content });
  const latin1: typeof fetch = async (input, init) => {
    if (new Request(input, init).url.includes("/git/blobs/")) {
      return Response.json({ encoding: "base64", content: btoa(content) });
    }
    return gh.fetch(input, init);
  };
  expect(await syncRegistry(env, 160, latin1)).toBe(0);
  await refusal(bad, "invalid", "other");
  expect(await mirror("other")).toBeNull();
  expect(await rows('SELECT "commit" FROM registry_cursor')).toEqual([{ commit: bad }]);
  const pause = gh.commit({ [file]: project("paused") });
  expect(await syncRegistry(env, 220, gh.fetch)).toBe(1);
  expect(await mirror()).toMatchObject({ state: "paused", commit: pause });
});

it("A later merge by Fred does not carry an earlier unapproved change", async () => {
  const env = await registryEnv();
  const gh = history("approved");
  const accepted = gh.head;
  gh.commit({ [file]: project("open") }, { by: 17 });
  const edit = gh.commit({ [file]: project("open", "br-an", "Changed title") });
  await syncRegistry(env, 100, gh.fetch);
  const row = await mirror();
  expect(row).toMatchObject({ state: "approved", commit: accepted });
  expect(JSON.parse(String(row?.data)).title).toBe("Sample archive");
  await refusal(edit, "base_changed");
});

it("Restoring the accepted blob clears a divergent base", async () => {
  const env = await registryEnv();
  const gh = history("open");
  gh.commit({ [file]: project("open", "br-an", "Different") }, null);
  const pause = gh.commit({ [file]: project("paused") });
  await syncRegistry(env, 100, gh.fetch);
  await refusal(pause, "base_changed");
  expect(await projectOpen(db, "br-an")).toBe(true);
  const before = await mirror();
  const files = await rows("SELECT * FROM registry_files WHERE path = ?", path);
  const restored = gh.commit({ [file]: project("open") });
  expect(await syncRegistry(env, 160, gh.fetch)).toBe(0);
  expect(await rows("SELECT * FROM events WHERE ref = ?", restored)).toEqual([]);
  expect(await rows("SELECT * FROM registry_files WHERE path = ?", path)).toEqual(files);
  expect(await mirror()).toEqual(before);
  expect(await rows('SELECT "commit" FROM registry_cursor')).toEqual([{ commit: restored }]);
  const retry = gh.commit({ [file]: project("paused") });
  expect(await syncRegistry(env, 220, gh.fetch)).toBe(1);
  expect(await mirror()).toMatchObject({ state: "paused", commit: retry });
  expect(await rows("SELECT ref FROM events WHERE action = 'paused'")).toEqual([{ ref: retry }]);
});

it("A merged pause shows as paused within two minutes", async () => {
  const env = await registryEnv();
  const gh = history("open");
  const at = Date.parse(mergedAt) / 1000;
  await syncRegistry(env, at - 60, gh.fetch);
  expect(await projectOpen(db, "br-an")).toBe(true);
  expect(await projectOpen(db, "missing")).toBe(false);
  const reason = "Pause for the holder’s review";
  const commit = gh.commit({ [file]: project("paused") }, { title: reason });
  await runJob(db, "registry", at + 60, () => syncRegistry(env, at + 60, gh.fetch));
  expect(await mirror()).toMatchObject({ state: "paused", changed_at: at + 60 });
  expect(await projectOpen(db, "br-an")).toBe(false);
  const events = await rows("SELECT * FROM events WHERE kind = 'registry' AND action = 'paused'");
  expect(events).toHaveLength(1);
  expect(events[0]).toMatchObject({ collection: "br-an", ref: commit, idem_key: commit + ":br-an" });
  expect(JSON.parse(String(events[0].detail))).toEqual({ from: "open", to: "paused", reason, merged_at: mergedAt });
  expect(await rows("SELECT job, outcome, items_changed FROM job_runs"))
    .toEqual([{ job: "registry", outcome: "ok", items_changed: 1 }]);
});

it("Running the same commit twice writes nothing new", async () => {
  const env = await registryEnv();
  const gh = history("draft");
  await syncRegistry(env, 10, gh.fetch);
  gh.commit({ [file]: project("approved"), "br-an/A.yaml": pages("A", "publish") });
  let winner: Awaited<ReturnType<typeof snapshot>> | undefined;
  const overlap: typeof fetch = async (input, init) => {
    const response = await gh.fetch(input, init);
    // The outer run has pinned its cursor. Finish a second run before returning the last blob.
    if (!winner && new URL(new Request(input, init).url).pathname.includes("/git/blobs/") &&
        (await response.clone().json<{ content: string }>()).content.replace(/\s/g, "") === btoa(pages("A", "publish"))) {
      expect(await syncRegistry(env, 70, gh.fetch)).toBe(2);
      winner = await snapshot();
    }
    return response;
  };
  expect(await syncRegistry(env, 71, overlap)).toBe(0);
  expect(winner).toBeDefined();
  expect(await snapshot()).toEqual(winner);
});

it("The registry sync stores the holder link", async () => {
  const env = await registryEnv();
  const gh = history("draft", ["archive"]);
  const list = JSON.parse(pages("A", "publish", 2));
  for (const [at, holder_url] of [[100, "https://holder.example/file/1"], [160, "https://holder.example/file/2"]] as const) {
    gh.commit({ "archive/A.yaml": JSON.stringify({ ...list, holder_url }) });
    await syncRegistry(env, at, gh.fetch);
    expect(await rows("SELECT id, holder_url FROM units ORDER BY id")).toEqual([
      { id: "archive/A/p001", holder_url }, { id: "archive/A/p002", holder_url },
    ]);
  }
});

it("Synced pages wait in d000 until a cut", async () => {
  const env = await registryEnv();
  const gh = history("draft");
  gh.commit({ "br-an/A.yaml": pages("A", "publish", 2) });
  await syncRegistry(env, 100, gh.fetch);
  expect(await rows("SELECT id, document FROM units ORDER BY holder_page")).toEqual([
    { id: "br-an/A/p001", document: "br-an/A/d000" }, { id: "br-an/A/p002", document: "br-an/A/d000" },
  ]);
  expect(await rows("SELECT * FROM files")).toEqual([{ id: "br-an/A", collection: "br-an", opened_at: 100, cut_at: null }]);
});

it("A page list that adds pages makes its file uncut again", async () => {
  const env = await registryEnv();
  const gh = history("open");
  gh.commit({ "br-an/A.yaml": pages("A", "publish", 2) });
  await syncRegistry(env, 100, gh.fetch);
  // This stands in for a cut send, covered in test/document-cutting.test.ts.
  await db.batch([
    db.prepare("UPDATE units SET document = file || '/d' || printf('%03d', holder_page) WHERE file = 'br-an/A'"),
    db.prepare("UPDATE files SET cut_at = 110 WHERE id = 'br-an/A'"),
  ]);
  gh.commit({ "br-an/A.yaml": pages("A", "publish", 3) });
  await syncRegistry(env, 160, gh.fetch);
  expect(await rows("SELECT id, document FROM units ORDER BY holder_page")).toEqual([
    { id: "br-an/A/p001", document: "br-an/A/d001" }, { id: "br-an/A/p002", document: "br-an/A/d002" },
    { id: "br-an/A/p003", document: "br-an/A/d000" },
  ]);
  expect(await rows("SELECT cut_at FROM files WHERE id = 'br-an/A'")).toEqual([{ cut_at: null }]);

  // Seed the volunteer and its paired key to exercise the real desk authentication.
  await crashTestDummy("reader");
  await fooFighter("agent-a", "reader");
  const bearer = "sa_" + randomId(32);
  await db.prepare("UPDATE agents SET key_hash = ? WHERE id = 'agent-a'").bind(await hash(bearer)).run();
  // Send the JSON and bearer headers used by a paired desk client.
  const req = new Request(origin + "/desk/ask", { method: "POST", body: "{}",
    headers: { Authorization: "Bearer " + bearer, "Content-Type": "application/json" } });
  const response = await app.request(req, undefined, testEnv());
  expect(response.status).toBe(200);
  const raw = await response.text();
  expect(raw.includes(bearer) || /constraint/i.test(raw)).toBe(false);
  const { version, status } = JSON.parse(raw);
  expect(version).toBe(Number(/^Version: (\d+)$/m.exec(instructions)![1]));
  expect(status).toBe("no_work");
});

it("An invalid file keeps the last good state", async () => {
  const env = await registryEnv();
  const gh = history("approved");
  const accepted = gh.head;
  const invalid = gh.commit({ [file]: project("draft") });
  expect(await syncRegistry(env, 100, gh.fetch)).toBe(2);
  expect(await mirror()).toMatchObject({ state: "approved", commit: accepted });
  expect(await rows('SELECT "commit" FROM registry_files')).toEqual([{ commit: accepted }]);
  await refusal(invalid, "invalid");
});

it("Staging never reads the production index", async () => {
  const env = await registryEnv();
  const gh = history("draft");
  await syncRegistry(env, 100, gh.fetch);
  const [mint, ...reads] = gh.requests;
  expect(mint.method).toBe("POST");
  expect(mint.url.href).toBe("https://api.github.com/app/installations/187843965/access_tokens");
  expect(mint.body).toEqual({ repositories: ["index-staging"], permissions: { contents: "read", pull_requests: "read" } });
  expect(reads.length).toBeGreaterThan(0);
  for (const read of reads) {
    expect(read.method).toBe("GET");
    expect(read.url.href).toMatch(/^https:\/\/api\.github\.com\/repos\/stillaloneorg\/index-staging\//);
  }
  const count = gh.requests.length;
  expect(await syncRegistry(env, 160, gh.fetch)).toBe(0);
  expect(gh.requests.slice(count).map(r => r.url.pathname)).toEqual([
    mint.url.pathname, "/repos/stillaloneorg/index-staging/git/ref/heads/main",
  ]);
});

it("first run walks a paginated history with a side branch", async () => {
  const env = await registryEnv();
  const gh = history("draft");
  const root = gh.head;
  let side = gh.commit({ "side.yaml": project("draft", "side") });
  for (let i = 0; i < 98; i++) side = gh.commit();
  const head = gh.commit({ [file]: project("approved") }, {}, [root, side]);
  expect(await syncRegistry(env, 100, gh.fetch)).toBe(3);
  const pages = gh.requests.filter(r => r.url.pathname.endsWith("/commits"));
  expect(pages.map(r => [r.url.searchParams.get("sha"), r.url.searchParams.get("per_page"), r.url.searchParams.get("page")]))
    .toEqual([[head, "100", null], [head, "100", "2"]]);
  expect(await rows("SELECT ref, action, collection FROM events ORDER BY id")).toEqual([
    { ref: root, action: "draft", collection: "br-an" },
    { ref: head, action: "approved", collection: "br-an" },
    { ref: head, action: "draft", collection: "side" },
  ]);
  expect(await mirror("side")).toMatchObject({ state: "draft", commit: head });
  expect(await mirror()).toMatchObject({ state: "approved", commit: head });
});

it("A 26-commit gap finishes in two runs", async () => {
  const env = await registryEnv();
  const gh = history("draft");
  await syncRegistry(env, 100, gh.fetch);
  for (let i = 0; i < 24; i++) gh.commit();
  const approved = gh.commit({ [file]: project("approved") });
  const open = gh.commit({ [file]: project("open") });
  expect(await syncRegistry(env, 160, gh.fetch)).toBe(1);
  expect(await rows('SELECT "commit" FROM registry_cursor')).toEqual([{ commit: approved }]);
  expect(await mirror()).toMatchObject({ state: "approved", commit: approved });
  expect(await syncRegistry(env, 220, gh.fetch)).toBe(1);
  expect(await rows('SELECT "commit" FROM registry_cursor')).toEqual([{ commit: open }]);
  expect(await mirror()).toMatchObject({ state: "open", commit: open });
});

it("A gap over 250 commits fails before applying any commit", async () => {
  const env = await registryEnv();
  const gh = history("draft");
  await syncRegistry(env, 100, gh.fetch);
  const before = await snapshot();
  gh.commit({ [file]: project("approved") });
  for (let i = 0; i < 250; i++) gh.commit();
  await expect(syncRegistry(env, 160, gh.fetch)).rejects.toThrow("Registry gap exceeds 250 commits");
  expect(await snapshot()).toEqual(before);
});

it("A cursor reachable only through a second parent fails the walk", async () => {
  const env = await registryEnv();
  const gh = history("draft");
  const root = gh.head;
  const cursor = gh.commit();
  await syncRegistry(env, 100, gh.fetch);
  const before = await snapshot();
  gh.commit({ [file]: project("approved") }, {}, [root, cursor]);
  await expect(syncRegistry(env, 160, gh.fetch)).rejects.toThrow("Incomplete history or cursor outside first-parent chain");
  expect(await snapshot()).toEqual(before);
});

it('ENVIRONMENT = "preview" fails before any request', async () => {
  const env = await registryEnv();
  const gh = history("draft");
  await expect(syncRegistry({ ...env, ENVIRONMENT: "preview" }, 100, gh.fetch)).rejects.toThrow();
  expect(gh.requests).toHaveLength(0);
});

it("A registry run is skipped while the one before it still works", async () => {
  const ran: string[] = [];
  const work = (name: string, during = async () => {}) => async () => { ran.push(name); await during(); return 1; };
  await runJob(db, "registry", 6000, work("first", async () => {
    await runJob(db, "registry", 6060, work("overlap"));
    // Other jobs keep their own turn.
    await runJob(db, "copies", 6000, work("copies", () => runJob(db, "copies", 6060, work("copies again"))));
  }));
  expect(ran).toEqual(["first", "copies", "copies again"]);
  expect(await rows("SELECT last_attempt, last_success, outcome FROM job_runs WHERE job = 'registry'"))
    .toEqual([{ last_attempt: 6000, last_success: 6000, outcome: "ok" }]);
  await runJob(db, "registry", 6120, work("next"));
  // A run that died without an outcome holds the next ones for 15 minutes, not longer.
  await db.prepare("UPDATE job_runs SET outcome = NULL WHERE job = 'registry'").run();
  await runJob(db, "registry", 6120 + 899, work("held"));
  await runJob(db, "registry", 6120 + 900, work("after the limit"));
  expect(ran.slice(3)).toEqual(["next", "after the limit"]);
});

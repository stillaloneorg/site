import { afterEach, describe, expect, it, vi } from "vitest";
import { contestRepositoryFor } from "../src/contests/github";
import { syncContests } from "../src/contests/sync";
import { validateEntry, validateRelations } from "../src/contests/validate";
import { acceptance, pointsPerUnit } from "../src/desk/accept";
import { runJob } from "../src/desk/jobs";
import { app } from "../src/index";
import { db, rows } from "./desk-fixtures";
import { testEnv } from "./helpers/sign-in";
import { registryEnv } from "./registry-github-fake";
import { FakeContests } from "./contests-github-fake";
import {
  batchPath, close, createContest, entryPath, fixture, frozenContest, heads, kitId, milestones,
  mirroredRound, observedContest, projectId, putRound, record, refusedRound, roundFile, roundPath, sync, type ContestSetup,
} from "./contests-fixtures";

afterEach(() => vi.restoreAllMocks());

async function addEntry(setup: ContestSetup, at = close - 60) {
  const pull = setup.gh.addPull(1);
  pull.head.sha = record("entries/1.json").revisions[0].revision;
  setup.gh.changedFiles(pull, [`entries/${kitId}/detect.py`]);
  await sync(setup, at); return pull;
}

// Try the opposite classification first: accepting every typed outcome must fail these tests.
async function freezeOutcome(setup: ContestSetup, outcome: "admitted" | "withdrawn") {
  const observations = await heads();
  const first = observations[0], pull = setup.gh.pulls.get(1)!;
  const entry = record("entries/1.json"); entry.revisions[0].revision = first.head;
  await setup.gh.commit({ [entryPath(1)]: JSON.stringify(entry) });
  await sync(setup, close + 100);
  const make = (answer: string) => ({ ...roundFile(setup, answer === "admitted" ? "preparing" : "empty"),
    received: [{ pr: 1, revision: first.head, received_at: first.observed_at,
      author_id: pull.user.id, project_entry: false, outcome: answer }],
    admitted_count: answer === "admitted" ? 1 : 0 });
  await refusedRound(setup, make(outcome === "admitted" ? "withdrawn" : "admitted"));
  await setup.gh.commit({ [entryPath(1)]: JSON.stringify(entry), [roundPath]: JSON.stringify(make(outcome)) });
  await sync(setup, close + 120);
  expect(JSON.parse((await mirroredRound())!.data).received[0].outcome).toBe(outcome);
}

async function invalidRecord(setup: ContestSetup, path: string, table: string, value: unknown) {
  const before = await rows(`SELECT * FROM ${table}`);
  await setup.gh.commit({ [path]: JSON.stringify(value) });
  await expect(sync(setup, close + 120)).rejects.toThrow(/^contest_invalid$/);
  expect(await rows(`SELECT * FROM ${table}`)).toEqual(before);
}

async function publishInvalid(edit: (value: any) => void) {
  const setup = await frozenContest("scoring"), value = roundFile(setup, "scored");
  edit(value); await refusedRound(setup, value);
}

async function eventsSnapshot() {
  return rows("SELECT * FROM events WHERE kind IN ('round', 'work') ORDER BY id");
}

describe("3.1 Receipts", () => {
  // mutation: require a non-draft pull request in the one-file eligibility predicate.
  it("One entry file on a draft pull request receives the open project's kit", async () => {
    const setup = await createContest();
    const pull = setup.gh.addPull(1, { draft: true });
    await sync(setup, close - 60);
    expect(await heads()).toEqual([{ pr: 1, head: pull.head.sha, base: expect.any(String), state: "open", closed_at: null,
      project: projectId, kit: kitId, author_id: pull.user.id, observed_at: close - 60 }]);
    expect(await rows("SELECT pr, project, author_id FROM contest_prs")).toEqual([{ pr: 1, project: projectId, author_id: pull.user.id }]);
    expect(setup.gh.requests.filter(request => request.url.pathname.includes(`/compare/${pull.base.sha}...${pull.head.sha}`))).toHaveLength(1);
  });

  // mutation: accept an entry when its changed files include detect.py plus another file.
  it("An extra changed file makes a head ineligible", async () => {
    const setup = await createContest();
    setup.gh.addPull(1, {}, [`entries/${kitId}/detect.py`, "README.md"]);
    await sync(setup);
    expect(await heads()).toEqual([expect.objectContaining({ project: null, kit: null })]);
  });

  // mutation: throw on a compare of 300 files, or on a bot login, as the pulls read did.
  it("A hostile pull request is observed as ineligible and the honest entry still arrives", async () => {
    const setup = await createContest(), honest = setup.gh.addPull(1);
    const files = Array.from({ length: 300 }, (_, i) => `invented/${i}.txt`);
    const hostile = setup.gh.addPull(2, { user: { id: 80002, login: "invented-tool[bot]", type: "Bot" } }, files);
    await sync(setup, close - 60);
    expect(await heads(1)).toEqual([expect.objectContaining({ head: honest.head.sha, project: projectId, kit: kitId, observed_at: close - 60 })]);
    expect(await heads(2)).toEqual([expect.objectContaining({ head: hostile.head.sha, project: null, kit: null, author_id: 80002 })]);
  });

  // mutation: assert the compare's file list before reading its truncation signal.
  it("A truncated compare without a file list is observed as ineligible and the honest entry still arrives", async () => {
    const setup = await createContest(), honest = setup.gh.addPull(1), hostile = setup.gh.addPull(2);
    const fetchFn: typeof fetch = async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      if (url.pathname.endsWith(`/compare/${hostile.base.sha}...${hostile.head.sha}`)) return Response.json({ truncated: true });
      return setup.gh.fetch(input, init);
    };
    await syncContests(setup.env, close - 60, fetchFn, () => (close - 60) * 1000);
    expect(await heads(1)).toEqual([expect.objectContaining({ head: honest.head.sha, project: projectId, kit: kitId })]);
    expect(await heads(2)).toEqual([expect.objectContaining({ head: hostile.head.sha, project: null, kit: null })]);
  });

  // mutation: remove the base.ref === main eligibility check.
  it("A base branch other than main makes a head ineligible", async () => {
    const setup = await createContest(), pull = setup.gh.addPull(1);
    pull.base.ref = "proposal";
    await sync(setup);
    expect(await heads()).toEqual([expect.objectContaining({ project: null, kit: null })]);
  });

  // mutation: remove the base repository check from receipt eligibility.
  it("A main branch in another repository makes a head ineligible", async () => {
    const setup = await createContest(), pull = setup.gh.addPull(1);
    pull.base.repo.full_name = "invented-other/contests";
    await sync(setup);
    expect(await heads()).toEqual([expect.objectContaining({ project: null, kit: null })]);
  });

  // mutation: capture clock() before awaiting the pulls response.
  it("A delayed tick stamps the time after its pulls response arrives", async () => {
    const setup = await createContest(); setup.gh.addPull(1);
    let now = (close - 60) * 1000;
    setup.gh.afterPulls = () => { now = (close + 10) * 1000 + 999; };
    await syncContests(setup.env, close - 120, setup.gh.fetch, () => now);
    expect(await heads()).toEqual([expect.objectContaining({ observed_at: close + 10 })]);
  });

  // mutation: read the pulls list while the only contest project is paused.
  it("A paused project still imports records and reads no pull request list", async () => {
    const setup = await createContest("open", "paused");
    const entry = record("entries/1.json");
    await setup.gh.commit({ [entryPath(1)]: JSON.stringify(entry) });
    setup.gh.addPull(1); await sync(setup);
    expect(await rows("SELECT pr FROM contest_entries")).toEqual([{ pr: 1 }]);
    expect(setup.gh.pullRequests).toHaveLength(0);
    expect(await heads()).toEqual([]);
  });

  // mutation: copy a previous head's observed_at when appending a new head.
  it("Each new head receives its own first observation time", async () => {
    const setup = await createContest(), pull = await addEntry(setup, close - 90);
    const firstHead = pull.head.sha;
    pull.head.sha = "f".repeat(40); setup.gh.changedFiles(pull, [`entries/${kitId}/detect.py`]);
    await sync(setup, close - 30);
    expect((await heads()).map(row => [row.head, row.observed_at])).toEqual([[firstHead, close - 90], [pull.head.sha, close - 30]]);
  });

  // mutation: use updated_at as the receipt timestamp.
  it("A comment before close cannot make a later head arrive early", async () => {
    const setup = await createContest(), pull = setup.gh.addPull(1);
    pull.updated_at = new Date((close - 60) * 1000).toISOString();
    await sync(setup, close + 50);
    expect(await heads()).toEqual([expect.objectContaining({ observed_at: close + 50 })]);
  });

  // mutation: append a new observation for an unchanged head and base and state.
  it("A head seen twice keeps exactly its first observation", async () => {
    const setup = await createContest(); await addEntry(setup, close - 90);
    const before = await heads(); await sync(setup, close - 30);
    expect(await heads()).toEqual(before);
    expect(setup.gh.requests.filter(request => request.url.pathname.includes("/compare/") && request.url.pathname.endsWith(record("entries/1.json").revisions[0].revision))).toHaveLength(1);
  });

  // mutation: append newly seen heads in GitHub response order instead of PR number order.
  it("Two heads first seen in one response are recorded by pull request number", async () => {
    const setup = await createContest(); setup.gh.addPull(20); setup.gh.addPull(3);
    await sync(setup, close - 60);
    expect(await rows("SELECT pr, observed_at FROM contest_heads ORDER BY id")).toEqual([
      { pr: 3, observed_at: close - 60 }, { pr: 20, observed_at: close - 60 },
    ]);
  });

  // mutation: skip comparison when only a pull request's base changes.
  it("A changed base triggers another eligibility comparison", async () => {
    const setup = await createContest(), pull = await addEntry(setup);
    pull.base.sha = "8".repeat(40); setup.gh.changedFiles(pull, [`entries/${kitId}/detect.py`, "README.md"]);
    await sync(setup, close - 30);
    const observations = await heads();
    expect(observations).toEqual([expect.objectContaining({ project: projectId }),
      expect.objectContaining({ project: null, kit: null, observed_at: close - 30 })]);
    expect(observations[1].base).not.toBe(observations[0].base);
    expect(setup.gh.requests.some(request => request.url.pathname.endsWith(`compare/${pull.base.sha}...${pull.head.sha}`))).toBe(true);
  });

  // mutation: ignore a base branch change when its base commit is unchanged.
  it("Changing the base branch alone records the lost eligibility", async () => {
    const setup = await createContest(), pull = await addEntry(setup);
    pull.base.ref = "proposal"; await sync(setup, close - 30);
    expect((await heads()).at(-1)).toMatchObject({ project: null, kit: null, observed_at: close - 30 });
    expect(await heads()).toHaveLength(2);
  });

  // mutation: classify every closed pull request as admitted at the freeze.
  it("Closing before the close withdraws the entry", async () => {
    const setup = await createContest(), pull = await addEntry(setup, close - 90);
    pull.state = "closed"; pull.closed_at = new Date((close - 40) * 1000).toISOString();
    await sync(setup, close - 20);
    expect((await heads()).at(-1)).toMatchObject({ state: "closed", closed_at: close - 40 });
    await freezeOutcome(setup, "withdrawn");
  });

  // mutation: treat closed_at equal to close as a withdrawal.
  it("Closing exactly at the close leaves the frozen revision entered", async () => {
    const setup = await createContest(), pull = await addEntry(setup, close - 90);
    pull.state = "closed"; pull.closed_at = new Date(close * 1000).toISOString();
    await sync(setup, close + 20); await freezeOutcome(setup, "admitted");
  });

  // mutation: use the observation time instead of closed_at to decide withdrawal.
  it("A close before the deadline withdraws even when first observed after it", async () => {
    const setup = await createContest(), pull = await addEntry(setup, close - 90);
    pull.state = "closed"; pull.closed_at = new Date((close - 20) * 1000).toISOString();
    await sync(setup, close + 20); await freezeOutcome(setup, "withdrawn");
  });

  // mutation: retain the first closed state when a later observation reopens before close.
  it("Reopening before the close cancels a withdrawal", async () => {
    const setup = await createContest(), pull = await addEntry(setup, close - 100);
    pull.state = "closed"; pull.closed_at = new Date((close - 80) * 1000).toISOString(); await sync(setup, close - 70);
    pull.state = "open"; pull.closed_at = null; await sync(setup, close - 20);
    expect((await heads()).map(row => row.state)).toEqual(["open", "closed", "open"]);
    await freezeOutcome(setup, "admitted");
  });

  // mutation: follow only the first pulls page.
  it("A complete pulls read follows its Link header and deduplicates overlap", async () => {
    const setup = await createContest();
    const pulls = Array.from({ length: 101 }, (_, index) => setup.gh.addPull(index + 1));
    setup.gh.pages = [pulls.slice(0, 100), [pulls[99], pulls[100]]];
    await sync(setup, close - 60);
    expect(await rows("SELECT count(*) AS n FROM contest_heads")).toEqual([{ n: 101 }]);
    expect(setup.gh.pullRequests.slice(-2).map(request => request.url.searchParams.get("page") ?? "1")).toEqual(["1", "2"]);
    expect(await rows("SELECT pulls_seen_at FROM contest_cursor WHERE id = 1")).toEqual([{ pulls_seen_at: close - 60 }]);
    const before = await rows("SELECT * FROM contest_heads ORDER BY id"); await sync(setup, close - 30);
    expect(await rows("SELECT * FROM contest_heads ORDER BY id")).toEqual(before);
  });

  // mutation: stop paging at the previous newest timestamp without the five minute overlap.
  it("The next read includes a changed head within the five minute overlap", async () => {
    const setup = await createContest(), newest = setup.gh.addPull(1), overlap = setup.gh.addPull(2);
    newest.updated_at = new Date((close - 60) * 1000).toISOString();
    overlap.updated_at = new Date((close - 360) * 1000).toISOString();
    await sync(setup, close - 50);
    overlap.head.sha = "9".repeat(40); setup.gh.changedFiles(overlap, [`entries/${kitId}/detect.py`]);
    setup.gh.pages = [[newest], [overlap]]; await sync(setup, close - 10);
    expect(await heads(2)).toHaveLength(2);
    expect((await heads(2)).at(-1)).toMatchObject({ head: overlap.head.sha, observed_at: close - 10 });
  });

  // mutation: refresh the login only when appending a head observation.
  it("A rename on any of an author's pull requests refreshes the shared author", async () => {
    const setup = await createContest(), first = await addEntry(setup);
    const second = setup.gh.addPull(2, { user: { ...first.user } }); await sync(setup);
    second.user.login = "invented-renamed-author";
    setup.gh.pages = [[second]]; await sync(setup, close - 20);
    expect(await rows("SELECT author_id, login FROM contest_authors")).toEqual([{ author_id: first.user.id, login: second.user.login }]);
    expect(await rows("SELECT pr, author_id FROM contest_prs ORDER BY pr")).toEqual([
      { pr: 1, author_id: first.user.id }, { pr: 2, author_id: first.user.id },
    ]);
    expect(await heads(2)).toHaveLength(1);
  });

  // mutation: retain an author's previous login after GitHub returns the deleted placeholder.
  it("A deleted author's next read replaces the stale login with the placeholder", async () => {
    const setup = await createContest(), pull = await addEntry(setup);
    pull.user = { ...pull.user, login: "ghost", type: "User" }; await sync(setup, close - 20);
    expect(await rows("SELECT author_id, login FROM contest_authors")).toEqual([{ author_id: pull.user.id, login: "ghost" }]);
    expect(await heads()).toHaveLength(1);
  });

  // mutation: mint a token before checking whether a contest project exists.
  it("An idle minute makes no GitHub request", async () => {
    const environment = { ...await registryEnv(), ENVIRONMENT: "production" }, gh = new FakeContests();
    const queries: string[] = [];
    const database = new Proxy(environment.DB, { get(target, property) {
      if (property === "prepare") return (sql: string) => { queries.push(sql); return target.prepare(sql); };
      const value = Reflect.get(target, property, target);
      return typeof value === "function" ? value.bind(target) : value;
    } });
    expect(await syncContests({ ...environment, DB: database }, close, gh.fetch, () => close * 1000)).toBe(0);
    expect(gh.requests).toEqual([]);
    expect(queries).toHaveLength(1);
    expect(queries[0]).toMatch(/\bFROM\s+projects\b/i);
    expect(await rows("SELECT * FROM contest_heads")).toEqual([]);
  });

  // mutation: read pull requests only while the latest round is announced or open.
  it("A head pushed while the round is being prepared is observed in that minute", async () => {
    const setup = await frozenContest("preparing"), pull = setup.gh.pulls.get(1)!;
    pull.head.sha = "a".repeat(40); pull.updated_at = "2026-12-07T00:10:00Z";
    setup.gh.changedFiles(pull, [`entries/${kitId}/detect.py`]);
    await sync(setup, close + 600);
    expect((await heads(1)).at(-1)).toEqual(expect.objectContaining({ head: "a".repeat(40), project: projectId, kit: kitId, observed_at: close + 600 }));
  });

  // mutation: keep the updated_at threshold when the set of active kits changes.
  it("A change of active kits re-reads a pull request not updated since", async () => {
    const setup = await createContest(), pull = setup.gh.addPull(1, { updated_at: "2026-12-01T00:00:00Z" });
    // Seen before this kit was active: ineligible then, and not updated since.
    await db.prepare(`INSERT INTO contest_heads (pr, head, base, state, closed_at, project, kit, author_id, observed_at)
      VALUES (1, ?, ?, 'open', NULL, NULL, NULL, ?, ?)`).bind(pull.head.sha, pull.base.sha, pull.user.id, close - 5000).run();
    await db.prepare(`UPDATE contest_cursor SET newest_updated_at = '2026-12-06T23:50:00Z', kits = '["invented-old-kit"]' WHERE id = 1`).run();
    await sync(setup, close - 60);
    expect((await heads(1)).at(-1)).toEqual(expect.objectContaining({ head: pull.head.sha, project: projectId, kit: kitId, observed_at: close - 60 }));
  });

  // mutation: key the reread on kit names only, or keep an unchanged head's earlier project on a reread.
  it("A kit passing to another project reclassifies a previously eligible pull request", async () => {
    const setup = await createContest(), pull = await addEntry(setup, close - 90);
    expect((await heads()).at(-1)).toMatchObject({ project: projectId, kit: kitId });
    // The kit's name stays the same; only the open project that uses it changes.
    const other = "invented-other";
    await db.prepare("UPDATE projects SET state = 'paused' WHERE id = ?").bind(projectId).run();
    await db.prepare(`INSERT INTO projects (id, kind, state, data, "commit", changed_at)
      SELECT ?, kind, 'open', replace(data, ?, ?), "commit", changed_at FROM projects WHERE id = ?`)
      .bind(other, projectId, other, projectId).run();
    await db.prepare(`INSERT INTO contest_rounds (project, round, phase, close, kit_sha256, data, "commit", imported_at, refused)
      SELECT ?, round, phase, close, kit_sha256, replace(data, ?, ?), "commit", 0, NULL FROM contest_rounds WHERE project = ?`)
      .bind(other, projectId, other, projectId).run();
    await sync(setup, close - 30);
    expect(await heads()).toHaveLength(2);
    expect((await heads()).at(-1)).toEqual(expect.objectContaining({ head: pull.head.sha, project: other, kit: kitId, observed_at: close - 30 }));
  });

  // mutation: collect receipts before importing the first round in the same run.
  it("A newly imported round enables receipts in that same run", async () => {
    const setup = await createContest();
    await db.prepare("DELETE FROM contest_rounds").run();
    await db.prepare('UPDATE contest_cursor SET "commit" = NULL').run();
    setup.gh.addPull(1); const before = setup.gh.requests.length; await sync(setup);
    expect(await heads()).toEqual([expect.objectContaining({ project: projectId, kit: kitId })]);
    const requests = setup.gh.requests.slice(before);
    const list = requests.findIndex(request => request.url.pathname.endsWith("/pulls") && !request.url.pathname.includes("/commits/"));
    const blob = requests.findIndex(request => request.url.pathname.includes("/git/blobs/"));
    expect(blob).toBeGreaterThanOrEqual(0); expect(list).toBeGreaterThan(blob);
  });

  // mutation: allow UPDATE on contest_heads by omitting its trigger.
  it("Stored head observations reject updates", async () => {
    const setup = await createContest(); await addEntry(setup); const before = await heads();
    await expect(db.prepare("UPDATE contest_heads SET observed_at = 1 WHERE pr = 1").run()).rejects.toThrow();
    expect(await heads()).toEqual(before);
  });

  // mutation: allow DELETE on contest_heads by omitting its trigger.
  it("Stored head observations reject deletes", async () => {
    const setup = await createContest(); await addEntry(setup); const before = await heads();
    await expect(db.prepare("DELETE FROM contest_heads WHERE pr = 1").run()).rejects.toThrow();
    expect(await heads()).toEqual(before);
  });
});

describe("3.2 Import", () => {
  // mutation: reject null practice before the scoring machine starts a run.
  it("An approved or refused review imports with no practice yet", async () => {
    const setup = await createContest();
    for (const verdict of ["approved", "refused"]) {
      const value = record("entries/1.json");
      value.revisions[0].review.verdict = verdict;
      value.revisions[0].review.reason = verdict === "approved" ? "none" : "network";
      value.revisions[0].practice = null;
      await setup.gh.commit({ [entryPath(1)]: JSON.stringify(value) });
      await sync(setup, close - 60);
      expect(JSON.parse((await db.prepare("SELECT data FROM contest_entries WHERE project = ? AND pr = 1")
        .bind(projectId).first<{ data: string }>())!.data)).toEqual(value);
    }
  });
  // mutation: skip the practice object's score and closed-schema checks after making it nullable.
  it("A non-null practice object still requires its status fields and valid score", async () => {
    const setup = await createContest();
    for (const practice of [{ status: "scored", score: null, reason: null },
      { status: "running", score: 1, reason: null }, { status: "running", score: null, reason: null, extra: true }]) {
      const value = record("entries/1.json"); value.revisions[0].practice = practice;
      await invalidRecord(setup, entryPath(1), "contest_entries", value);
    }
  });

  // mutation: import a tracked file without checking its commit's associated merged pull request.
  it("A direct push cannot import a round record", async () => {
    const setup = await createContest("announced"), before = await mirroredRound();
    await setup.gh.commit({ [roundPath]: JSON.stringify(roundFile(setup, "open")) }, null);
    await expect(sync(setup)).rejects.toThrow(/^contest_invalid$/);
    expect((await mirroredRound())!.data).toBe(before!.data);
  });

  // mutation: accept a merge by any GitHub account.
  it("A record merged by another account is refused", async () => {
    const setup = await createContest("announced"), before = await mirroredRound();
    await setup.gh.commit({ [roundPath]: JSON.stringify(roundFile(setup, "open")) }, { by: 80099 });
    await expect(sync(setup)).rejects.toThrow(/^contest_invalid$/);
    expect((await mirroredRound())!.data).toBe(before!.data);
  });

  // mutation: accept approval evidence whose base branch is not main.
  it("A merge into another branch cannot approve a record", async () => {
    const setup = await createContest("announced");
    await setup.gh.commit({ [entryPath(1)]: fixture("entries/1.json") }, { branch: "proposal" });
    await expect(sync(setup)).rejects.toThrow(/^contest_invalid$/);
    expect(await rows("SELECT * FROM contest_entries")).toEqual([]);
  });

  // mutation: accept approval evidence naming a different merge commit.
  it("An associated pull request must have merged this exact commit", async () => {
    const setup = await createContest("announced");
    await setup.gh.commit({ [entryPath(1)]: fixture("entries/1.json") }, { mergeSha: setup.gh.head });
    await expect(sync(setup)).rejects.toThrow(/^contest_invalid$/);
    expect(await rows("SELECT * FROM contest_entries")).toEqual([]);
  });

  // mutation: walk every commit in comparison history instead of following first parents.
  it("A side branch's intermediate round is never imported", async () => {
    const setup = await createContest("announced"), root = setup.gh.head;
    const side = await setup.gh.commit({ [roundPath]: JSON.stringify({ ...roundFile(setup, "announced"), phase: "unknown" }) });
    await setup.gh.commit({ [roundPath]: JSON.stringify(roundFile(setup, "open")) }, {}, [root, side]);
    await sync(setup);
    expect(await mirroredRound()).toMatchObject({ phase: "open", refused: null });
    expect(setup.gh.requests.some(request => request.url.pathname.endsWith(`/commits/${side}/pulls`))).toBe(false);
  });

  // mutation: revalidate all round-tree files instead of only changed paths.
  it("Only changed records are revisited and paths outside rounds are ignored", async () => {
    const setup = await createContest(), invalid = { ...record("entries/1.json"), unknown: true };
    await setup.gh.commit({ [entryPath(1)]: JSON.stringify(invalid) });
    await expect(sync(setup)).rejects.toThrow(/^contest_invalid$/);
    const before = setup.gh.requests.length;
    await setup.gh.commit({ [batchPath]: fixture("checking/batch-001.json"), "other/private.json": "not JSON" });
    await sync(setup);
    expect(await rows("SELECT batch FROM contest_batches")).toEqual([{ batch: 1 }]);
    const badBlob = [...setup.gh.blobs].find(([, text]) => text === JSON.stringify(invalid))![0];
    expect(setup.gh.requests.slice(before).some(request => request.url.pathname.endsWith("/git/blobs/" + badBlob))).toBe(false);
  });

  // mutation: allow unknown top-level round fields.
  it("A round rejects an unknown top-level field", async () => {
    const setup = await createContest(); await refusedRound(setup, { ...roundFile(setup, "open"), extra: true });
  });

  // mutation: allow unknown fields inside the pinned incumbent.
  it("A round rejects an unknown nested field", async () => {
    const setup = await createContest(), value = roundFile(setup, "open"); value.incumbent.extra = true;
    await refusedRound(setup, value);
  });

  // mutation: accept arbitrary phase strings.
  it("A round rejects a phase outside the closed list", async () => {
    const setup = await createContest(); await refusedRound(setup, { ...roundFile(setup, "open"), phase: "finished" });
  });

  // mutation: allow an announced round to carry a close date.
  it("An announced round cannot carry a close date", async () => {
    const setup = await createContest("announced"), value = roundFile(setup, "announced"); value.close = new Date(close * 1000).toISOString();
    await refusedRound(setup, value);
  });

  // mutation: allow an open round to carry scored results.
  it("An open round cannot carry official results", async () => {
    const setup = await createContest(), value = roundFile(setup, "open"); value.results = roundFile(setup, "scored").results;
    await refusedRound(setup, value);
  });

  // mutation: allow unknown top-level entry fields.
  it("An entry rejects an unknown top-level field", async () => {
    const setup = await createContest(); await invalidRecord(setup, entryPath(1), "contest_entries", { ...record("entries/1.json"), extra: true });
  });

  // mutation: allow unknown fields in a revision's review.
  it("An entry rejects an unknown nested field", async () => {
    const setup = await createContest(), value = record("entries/1.json"); value.revisions[0].review.extra = true;
    await invalidRecord(setup, entryPath(1), "contest_entries", value);
  });

  // mutation: accept arbitrary practice status words.
  it("An entry rejects a practice status outside the closed list", async () => {
    const setup = await createContest(), value = record("entries/1.json"); value.revisions[0].practice.status = "done";
    await invalidRecord(setup, entryPath(1), "contest_entries", value);
  });

  // mutation: permit a running practice result to have a score.
  it("An entry cannot attach a score to running practice", async () => {
    const setup = await createContest(), value = record("entries/1.json"); value.revisions[0].practice.status = "running";
    await invalidRecord(setup, entryPath(1), "contest_entries", value);
  });

  // mutation: accept review.reason_code in the public entry instead of review.reason.
  it("An entry uses the projected reason field and refuses raw review reason_code", async () => {
    const setup = await createContest(), value = record("entries/1.json");
    await setup.gh.commit({ [entryPath(1)]: JSON.stringify(value) }); await sync(setup);
    expect(await rows("SELECT pr FROM contest_entries")).toEqual([{ pr: 1 }]);
    value.revisions[0].review.reason_code = value.revisions[0].review.reason; delete value.revisions[0].review.reason;
    await invalidRecord(setup, entryPath(1), "contest_entries", value);
  });

  // mutation: allow a reason other than none on an approved review.
  it("An approved review cannot carry a refusal reason", async () => {
    const setup = await createContest(), value = record("entries/1.json"); value.revisions[0].review.reason = "network";
    await invalidRecord(setup, entryPath(1), "contest_entries", value);
  });

  // mutation: accept free text in a practice reason.
  it("An entry rejects a practice reason outside its fixed list", async () => {
    const setup = await createContest(), value = record("entries/1.json");
    value.revisions[0].practice = { status: "refused", score: null, reason: "invented_unlisted_reason" };
    await invalidRecord(setup, entryPath(1), "contest_entries", value);
  });

  // mutation: remove entry_bytes from limitReasons.
  it("An entry imports entry_bytes as a practice limit reason", async () => {
    const setup = await createContest(), value = record("entries/1.json");
    value.revisions[0].practice = { status: "limit", score: null, reason: "entry_bytes" };
    await setup.gh.commit({ [entryPath(1)]: JSON.stringify(value) }); await sync(setup);
    expect(await rows("SELECT pr, data FROM contest_entries")).toEqual([{ pr: 1, data: JSON.stringify(value) }]);
  });

  // mutation: accept run.py's entry_too_large as an operator-side practice reason.
  it("An entry rejects entry_too_large as a waiting practice reason at import", async () => {
    const setup = await createContest(), value = record("entries/1.json");
    value.revisions[0].practice = { status: "waiting", score: null, reason: "entry_too_large" };
    await invalidRecord(setup, entryPath(1), "contest_entries", value);
  });

  // mutation: keep the earlier invalid list (json, schema, size …) instead of the scorer's codes.
  it("Every status and reason pair the scorer publishes is accepted, as the round tools accept it", () => {
    const pairs = record("reasons.json") as Record<"accepted" | "practice_only" | "refused", [string, string | null][]>;
    const entry = (status: string, reason: string | null) => {
      const value = record("entries/1.json");
      value.revisions[0].practice = { status, score: status === "scored" ? 1 : null, reason };
      return value;
    };
    for (const [status, reason] of [...pairs.accepted, ...pairs.practice_only]) {
      expect(() => validateEntry(entry(status, reason), 1), `${status} ${reason}`).not.toThrow();
    }
    for (const [status, reason] of pairs.refused) {
      expect(() => validateEntry(entry(status, reason), 1), `${status} ${reason}`).toThrow(/^contest_invalid$/);
    }
  });

  // mutation: allow unknown top-level batch fields.
  it("A delivery batch rejects an unknown top-level field", async () => {
    const setup = await createContest(); await invalidRecord(setup, batchPath, "contest_batches", { ...record("checking/batch-001.json"), extra: true });
  });

  // mutation: allow unknown fields inside a batch program.
  it("A delivery batch rejects an unknown nested field", async () => {
    const setup = await createContest(), value = record("checking/batch-001.json"); value.program.extra = true;
    await invalidRecord(setup, batchPath, "contest_batches", value);
  });

  // mutation: add a permissive status property to the batch schema.
  it("A delivery batch has no status field", async () => {
    const setup = await createContest(); await invalidRecord(setup, batchPath, "contest_batches", { ...record("checking/batch-001.json"), status: "sent" });
  });

  // mutation: accept acknowledged counts greater than sent counts.
  it("A delivery batch cannot acknowledge candidates it has not sent", async () => {
    const setup = await createContest(); await invalidRecord(setup, batchPath, "contest_batches", { ...record("checking/batch-001.json"), acknowledged: 1 });
  });

  // mutation: allow arbitrary properties on an official result.
  it("An official result rejects an unknown field", async () => {
    await publishInvalid(value => { value.results[0].official.extra = true; });
  });

  // mutation: allow arbitrary properties on an official image object.
  it("An official result rejects an unknown nested field", async () => {
    await publishInvalid(value => { value.results[0].official.image.extra = true; });
  });

  // mutation: include the runner's intermediate ran status in the public status list.
  it("An official result rejects a status outside the public list", async () => {
    await publishInvalid(value => { value.results[0].official.status = "ran"; });
  });

  // mutation: allow failed official results to keep their score and counts.
  it("A failed official result cannot retain scored fields", async () => {
    await publishInvalid(value => { value.results[0].official.status = "timeout"; value.results[0].official.reason = "wall_time"; });
  });

  // mutation: omit the exact bin family key check.
  it("Official bins reject an extra family", async () => {
    await publishInvalid(value => { value.results[0].official.bins.extra = "0/0"; });
  });

  // mutation: omit the nested bin label key check.
  it("Official bins reject a label absent from the kit", async () => {
    await publishInvalid(value => { value.results[0].official.bins.snr.extra = "0/0"; });
  });

  // mutation: allow bin labels to be missing from a family.
  it("Official bins require every label declared by the kit", async () => {
    await publishInvalid(value => { delete value.results[0].official.bins.snr.low; });
  });

  // mutation: allow the JSON project to differ from its directory.
  it("A round's project must match its path and registry project", async () => {
    const setup = await createContest(); await refusedRound(setup, { ...roundFile(setup, "open"), project: "another-fixture" });
  });

  // mutation: skip the current round fingerprint comparison with the registry.
  it("A current open round must match the registry kit fingerprint", async () => {
    const setup = await createContest(), value = roundFile(setup, "open");
    const data = JSON.parse((await db.prepare("SELECT data FROM projects WHERE id = ?").bind(projectId).first<string>("data"))!);
    data.kit.sha256 = "9".repeat(64);
    await db.prepare("UPDATE projects SET data = ? WHERE id = ?").bind(JSON.stringify(data), projectId).run();
    value.practice_seed++; await refusedRound(setup, value);
  });

  // mutation: skip hashing the pinned MANIFEST.
  it("A round refuses a MANIFEST whose bytes differ from its fingerprint", async () => {
    const setup = await createContest(), value = roundFile(setup, "open");
    value.kit_commit = await setup.gh.commit({ [`kits/${kitId}/MANIFEST`]: fixture(`kits/${kitId}/MANIFEST`) + "\n" });
    await refusedRound(setup, value);
  });

  // mutation: skip hashing kit.json against its MANIFEST line.
  it("A round refuses kit.json bytes that disagree with its MANIFEST", async () => {
    const setup = await createContest(), value = roundFile(setup, "open");
    value.kit_commit = await setup.gh.commit({ [`kits/${kitId}/kit.json`]: fixture(`kits/${kitId}/kit.json`) + "\n" });
    await refusedRound(setup, value);
  });

  // mutation: read kit.json from main rather than the round's kit_commit.
  it("Kit reads stay pinned when main later changes the kit files", async () => {
    const setup = await createContest("announced");
    await setup.gh.commit({ [`kits/${kitId}/kit.json`]: "not JSON", [`kits/${kitId}/MANIFEST`]: "invented mismatch" });
    await putRound(setup, "open");
    expect(await mirroredRound()).toMatchObject({ phase: "open", refused: null });
    expect(await rows("SELECT kit_commit FROM contest_kits")).toEqual([{ kit_commit: setup.kitCommit }]);
  });

  // mutation: let a 404 for a pinned kit file fail the job as contest_github instead of refusing the record.
  it("A kit file missing at the pinned commit refuses the round and a later correction imports", async () => {
    const setup = await createContest("announced");
    await refusedRound(setup, { ...roundFile(setup, "open"), kit_commit: "f".repeat(40) });
    await putRound(setup, "open");
    expect(await mirroredRound()).toMatchObject({ phase: "open", refused: null });
  });

  // mutation: accept result PR numbers that are not in admitted received records.
  it("A result must belong to an admitted entry", async () => {
    await publishInvalid(value => { value.results[0].pr = 99; });
  });

  // mutation: omit equality of the result and admitted revision.
  it("A result must name the admitted revision", async () => {
    await publishInvalid(value => { value.results[0].revision = "9".repeat(40); });
  });

  // mutation: stop comparing set_sha256 across official results.
  it("All official results must use one set fingerprint", async () => {
    await publishInvalid(value => { value.results[1].official.set_sha256 = "9".repeat(64); });
  });

  // mutation: skip the official kit fingerprint equality check.
  it("All official results must use the round's kit fingerprint", async () => {
    await publishInvalid(value => { value.results[1].official.kit_sha256 = "9".repeat(64); });
  });

  // mutation: skip the official scorer commit equality check.
  it("All official results must use the pinned scorer commit", async () => {
    await publishInvalid(value => { value.results[1].official.scorer_commit = "9".repeat(40); });
  });

  // mutation: accept a null kit_result for a volunteer champion incumbent.
  it("A volunteer champion incumbent requires the kit baseline result", () => {
    const value = record("rounds/scored.json"), kit = record(`kits/${kitId}/kit.json`);
    const incumbentHash = /^([a-f0-9]{64})  incumbent\/detect\.py$/m.exec(fixture(`kits/${kitId}/MANIFEST`))![1];
    const entries = new Map([1, 2, 3].map(pr => [pr, record(`entries/${pr}.json`)]));
    const observations = value.received.map((r: { pr: number; revision: string; received_at: number; author_id: number }, i: number) => ({
      id: i + 1, pr: r.pr, head: r.revision, base: "a".repeat(40), state: "open", closed_at: null,
      project: projectId, kit: kitId, author_id: r.author_id, observed_at: r.received_at }));
    const baseline = value.incumbent_result, second = value.results[1];
    value.incumbent = { kind: "champion", pr: second.pr, revision: second.revision, entry_sha256: second.official.entry_sha256, round: 1 };
    value.incumbent_result = structuredClone(second.official);
    value.kit_result = baseline;
    expect(() => validateRelations(value, kit, incumbentHash, entries, observations, null)).not.toThrow();
    value.kit_result = null;
    expect(() => validateRelations(value, kit, incumbentHash, entries, observations, null)).toThrow(/^contest_invalid$/);
  });

  // mutation: omit the incumbent result digest check.
  it("The incumbent result must have the pinned program digest", async () => {
    await publishInvalid(value => { value.incumbent_result.entry_sha256 = "9".repeat(64); });
  });

  // mutation: omit the result digest comparison with the entry revision file.
  it("A result digest must equal the digest in its entry file", async () => {
    await publishInvalid(value => { value.results[0].official.entry_sha256 = "9".repeat(64); });
  });

  // mutation: skip checking the score order of published standings.
  it("Standings cannot put a lower score before a higher score", async () => {
    await publishInvalid(value => { value.standings.ranked.reverse(); });
  });

  // mutation: skip the champion calculation from bootstrap conclusions.
  it("A retained challenger cannot be named champion", async () => {
    await publishInvalid(value => {
      value.standings.champion = { kind: "champion", pr: 2, revision: value.results[1].revision,
        entry_sha256: value.results[1].official.entry_sha256, round: 1 };
    });
  });

  // mutation: choose the lower PR number as champion before comparing receipt times.
  it("A top tie names the earlier received challenger as champion", async () => {
    const setup = await createContest(), received = record("rounds/preparing.json").received;
    for (const [index, pr] of [2, 1, 3].entries()) {
      const item = received.find((item: { pr: number }) => item.pr === pr);
      item.received_at = close - 100 + index;
      const pull = setup.gh.addPull(pr); pull.head.sha = item.revision;
      setup.gh.changedFiles(pull, [`entries/${kitId}/detect.py`]); await sync(setup, item.received_at);
    }
    await setup.gh.commit(Object.fromEntries([1, 2, 3].map(pr => [entryPath(pr), fixture(`entries/${pr}.json`)])));
    await putRound(setup, "preparing", value => { value.received = received; });
    await putRound(setup, "scoring", value => { value.received = received; });
    const value = roundFile(setup, "scored"); value.received = received;
    value.results[1].official = { ...value.results[0].official, entry_sha256: value.results[1].official.entry_sha256 };
    value.standings.ranked[1].place = 1; value.standings.ranked[1].score = value.results[1].official.score;
    value.standings.ranked[2].place = 3;
    // The original fixture names PR 1, although PR 2 now has the earlier receipt.
    await refusedRound(setup, value);
    value.standings.champion = { kind: "champion", pr: 2, revision: value.results[1].revision,
      entry_sha256: value.results[1].official.entry_sha256, round: 1 };
    await setup.gh.commit({ [roundPath]: JSON.stringify(value) }); await sync(setup, close + 180);
    expect(JSON.parse((await mirroredRound())!.data).standings.champion.pr).toBe(2);
  });

  // mutation: trust received_at from the round file without matching contest_heads.
  it("A frozen received record must match the observed PR revision time and author", async () => {
    const setup = await observedContest(), original = roundFile(setup, "preparing");
    for (const [field, replacement] of [["pr", 99], ["revision", "9".repeat(40)], ["received_at", close - 1], ["author_id", 89999]] as const) {
      const value = structuredClone(original); value.received[0][field] = replacement; await refusedRound(setup, value);
    }
  });

  // mutation: take the receipt from the first eligible sighting, or order a reopen by time instead of by id.
  it("The freeze check agrees with the round tools on the shared histories", () => {
    const shared = record("freeze-histories.json"), kit = record(`kits/${kitId}/kit.json`);
    expect(shared.close).toBe(close);
    for (const item of shared.cases) {
      const round = { ...record("rounds/empty.json"), received: item.received };
      // The rows are in the receipts export's order (observation time, then id), with the site's ids.
      expect(() => validateRelations(round, kit, "0".repeat(64), new Map(), item.observations, null), item.name).not.toThrow();
    }
  });

  // mutation: ignore the window start at import (drop the receipt-before-start check in validateRelations).
  it("Round 2 refuses a revision whose receipt falls before round 1's close", async () => {
    const setup = await createContest(), pull = await addEntry(setup, close - 60), first = (await heads())[0];
    const earlier = { pr: 1, revision: first.head, received_at: first.observed_at, author_id: pull.user.id, project_entry: false, outcome: "not_reviewed" };
    await putRound(setup, "empty", value => { value.received = [earlier]; });
    expect(await mirroredRound()).toMatchObject({ phase: "empty", refused: null });
    const second = (received: unknown[]) => ({ [roundPath.replace("round-001", "round-002")]:
      JSON.stringify({ ...roundFile(setup, "empty"), round: 2, close: "2026-12-13T23:59:00Z", received }) });
    const after = close + 7 * 86400 + 120;
    await setup.gh.commit(second([earlier]));
    await expect(sync(setup, after)).rejects.toThrow(/^contest_invalid$/);
    await setup.gh.commit(second([]));
    await sync(setup, after + 60);
    expect(await rows("SELECT phase, refused FROM contest_rounds WHERE project = ? AND round = 2", projectId)).toEqual([{ phase: "empty", refused: null }]);
  });

  // mutation: allow announced to transition directly to empty.
  it("A phase transition cannot freeze an announced round", async () => {
    const setup = await createContest("announced");
    await refusedRound(setup, { ...roundFile(setup, "empty") });
  });

  // mutation: let paused go to scored
  it("A paused round resumes to preparing or scoring and nothing else", async () => {
    const setup = await frozenContest();
    await putRound(setup, "paused");
    await putRound(setup, "preparing");
    expect(await mirroredRound()).toMatchObject({ phase: "preparing", refused: null });
    await putRound(setup, "paused");
    await putRound(setup, "scoring");
    expect(await mirroredRound()).toMatchObject({ phase: "scoring", refused: null });

    const project = projectId + "-other", path = `rounds/${project}/round-001.json`;
    await db.prepare(`INSERT INTO projects (id, kind, state, data, "commit", changed_at)
      SELECT ?, kind, state, json_set(data, '$.id', ?), "commit", changed_at FROM projects WHERE id = ?`)
      .bind(project, project, projectId).run();
    await db.prepare(`INSERT INTO contest_entries (project, pr, data, "commit")
      SELECT ?, pr, data, "commit" FROM contest_entries WHERE project = ?`).bind(project, projectId).run();
    await db.prepare(`INSERT INTO contest_heads (pr, head, base, state, closed_at, project, kit, author_id, observed_at)
      SELECT pr, head, base, state, closed_at, ?, kit, author_id, observed_at FROM contest_heads WHERE project = ?`)
      .bind(project, projectId).run();
    await setup.gh.commit({ [path]: JSON.stringify({ ...roundFile(setup, "paused"), project }) });
    await sync(setup, close + 120);
    const previous = await db.prepare('SELECT data, "commit" FROM contest_rounds WHERE project = ? AND round = 1')
      .bind(project).first();
    expect(previous).toBeTruthy();
    await setup.gh.commit({ [path]: JSON.stringify({ ...roundFile(setup, "scored"), project }) });
    await expect(sync(setup, close + 180)).rejects.toThrow(/^contest_invalid$/);
    expect(await db.prepare('SELECT data, "commit", refused FROM contest_rounds WHERE project = ? AND round = 1')
      .bind(project).first()).toEqual({ ...previous, refused: "contest_invalid" });
  });

  // mutation: replace the saved data and commit with a refused version.
  it("A refusal preserves the last valid copy and stores only a fixed refusal code", async () => {
    const setup = await createContest(), previous = await mirroredRound();
    const value = roundFile(setup, "open"); value.unlisted = "Invented rejected record text";
    const current = await refusedRound(setup, value);
    expect(current).toMatchObject({ data: previous!.data, commit: previous!.commit });
    expect(JSON.stringify(current)).not.toContain(value.unlisted);
  });

  // mutation: throw on the first refused file before applying the other valid changed records.
  it("One refused record does not stop valid entries and batches in that commit", async () => {
    const setup = await createContest();
    const bad = { ...roundFile(setup, "open"), extra: true };
    await setup.gh.commit({ [roundPath]: JSON.stringify(bad), [entryPath(1)]: fixture("entries/1.json"), [batchPath]: fixture("checking/batch-001.json") });
    await expect(sync(setup)).rejects.toThrow(/^contest_invalid$/);
    expect(await rows("SELECT pr FROM contest_entries")).toEqual([{ pr: 1 }]);
    expect(await rows("SELECT batch FROM contest_batches")).toEqual([{ batch: 1 }]);
  });

  // mutation: reject the received outcome no_signoff as unknown.
  it("The received outcome list accepts no_signoff without a sign-off checker", async () => {
    const setup = await createContest(); await addEntry(setup, close - 60);
    const value = roundFile(setup, "empty"), pull = setup.gh.pulls.get(1)!;
    value.received = [{ pr: 1, revision: pull.head.sha, received_at: close - 60,
      author_id: pull.user.id, project_entry: false, outcome: "no_signoff" }];
    await setup.gh.commit({ [entryPath(1)]: fixture("entries/1.json"), [roundPath]: JSON.stringify(value) });
    await sync(setup, close + 120);
    expect(JSON.parse((await mirroredRound())!.data).received[0].outcome).toBe("no_signoff");
  });

  // mutation: read stillaloneorg/contests when ENVIRONMENT is staging.
  it("Staging makes no request even with an open contest project", async () => {
    const setup = await createContest(), gh = new FakeContests();
    expect(contestRepositoryFor("staging")).toBeNull();
    expect(contestRepositoryFor("production")).toBe("stillaloneorg/contests");
    expect(() => contestRepositoryFor("preview")).toThrow();
    expect(await syncContests({ ...setup.env, ENVIRONMENT: "staging" }, close, gh.fetch, () => close * 1000)).toBe(0);
    expect(gh.requests).toEqual([]);
  });

  // mutation: propagate the upstream GitHub error text rather than contest_github.
  it("The contests job logs only the fixed GitHub failure code", async () => {
    const setup = await createContest(); setup.gh.status("git/ref/heads/main", 503);
    await expect(runJob(db, "contests", close, () => sync(setup))).rejects.toThrow(/^contest_github$/);
    expect(await rows("SELECT outcome, items_changed, note FROM job_runs WHERE job = 'contests'"))
      .toEqual([{ outcome: "failed", items_changed: null, note: "contest_github" }]);
  });

  // mutation: include the invalid record's text in the thrown error.
  it("The contests job logs only the fixed validation failure code", async () => {
    const setup = await createContest(); await setup.gh.commit({ [entryPath(1)]: "Invented rejected record text" });
    await expect(runJob(db, "contests", close, () => sync(setup))).rejects.toThrow(/^contest_invalid$/);
    expect(await rows("SELECT note FROM job_runs WHERE job = 'contests'")).toEqual([{ note: "contest_invalid" }]);
  });

  // mutation: map an excessive history gap to a raw registry error.
  it("The contests job logs only the fixed gap code for more than 250 commits", async () => {
    const setup = await createContest();
    for (let index = 0; index < 251; index++) await setup.gh.commit();
    await expect(runJob(db, "contests", close, () => sync(setup))).rejects.toThrow(/^contest_gap$/);
    expect(await rows("SELECT note FROM job_runs WHERE job = 'contests'")).toEqual([{ note: "contest_gap" }]);
  });
});

describe("3.3 Events", () => {
  // mutation: emit opened when phase is announced.
  it("An announced round writes no opened event even as the clock advances", async () => {
    const setup = await createContest("announced"); await sync(setup, close + 30 * 86400);
    expect(await milestones()).toEqual([]);
    expect(await mirroredRound()).toMatchObject({ phase: "announced", close: null });
  });

  // mutation: omit the opened milestone when an announced round becomes open.
  it("The first open phase writes one opened milestone with its stable key", async () => {
    const setup = await createContest("announced"), commit = await putRound(setup, "open");
    expect(await milestones()).toEqual([{ action: "opened", idem_key: `contest:${projectId}:1:opened`, ref: commit }]);
    await sync(setup, close + 180);
    expect(await milestones()).toHaveLength(1);
  });

  // mutation: omit the frozen milestone when the open phase ends.
  it("Freezing writes one frozen milestone", async () => {
    await frozenContest();
    expect((await milestones()).map(row => [row.action, row.idem_key])).toEqual([
      ["opened", `contest:${projectId}:1:opened`], ["frozen", `contest:${projectId}:1:frozen`],
    ]);
  });

  // mutation: omit published for a scored round.
  it("A scored round writes one published milestone", async () => {
    const setup = await frozenContest("scored");
    expect((await milestones()).filter(row => row.action === "published")).toEqual([
      { action: "published", idem_key: `contest:${projectId}:1:published`, ref: (await mirroredRound())!.commit },
    ]);
    await sync(setup, close + 180);
    expect((await milestones()).filter(row => row.action === "published")).toHaveLength(1);
  });

  // mutation: skip published for the empty terminal phase.
  it("An empty round writes frozen and published without work events", async () => {
    const setup = await createContest(); await putRound(setup, "empty");
    expect((await milestones()).map(row => row.action)).toEqual(["opened", "frozen", "published"]);
    expect(await rows("SELECT * FROM events WHERE kind = 'work' AND action = 'contest'")).toEqual([]);
  });

  // mutation: use one corrected key per round instead of including each commit.
  it("Each correction gets a separate commit-keyed event and keeps earlier events", async () => {
    const setup = await frozenContest("scored"), original = await eventsSnapshot();
    const firstPublication = (await mirroredRound())!.commit;
    const first = await putRound(setup, "corrected", value => { value.earlier = [firstPublication]; });
    const second = await putRound(setup, "corrected", value => {
      value.earlier = [firstPublication, first]; value.results[0].official.measured.wall_s_max = 0.7;
    });
    expect((await milestones()).filter(row => row.action === "corrected")).toEqual([
      { action: "corrected", idem_key: `contest:${projectId}:1:corrected:${first}`, ref: first },
      { action: "corrected", idem_key: `contest:${projectId}:1:corrected:${second}`, ref: second },
    ]);
    expect((await eventsSnapshot()).slice(0, original.length)).toEqual(original);
  });

  // mutation: omit the admitted revision from a contest work event's idempotency key.
  it("Every admitted revision writes one work event with its digest and no person", async () => {
    await frozenContest();
    const received = record("rounds/preparing.json").received;
    const events = await rows("SELECT kind, action, idem_key, person, ref, detail FROM events WHERE kind = 'work' AND action = 'contest' ORDER BY id");
    expect(events).toHaveLength(3);
    for (const item of received) {
      const entry = record(`entries/${item.pr}.json`), programHash = entry.revisions[0].entry_sha256;
      const event = events.find(event => event.ref === item.revision)!;
      expect(event).toMatchObject({ kind: "work", action: "contest", person: null,
        idem_key: `contest:${projectId}:1:${item.pr}:${item.revision}`, ref: item.revision });
      expect(JSON.parse(String(event.detail))).toEqual({ programHash, project: projectId, round: 1, pr: item.pr, author_id: item.author_id });
      expect(acceptance("contest", { kind: String(event.kind), action: String(event.action), programHash })).toBe("now");
    }
  });

  // mutation: create a ledger row when contest work is accepted at rate zero.
  it("Accepted contest entries have the zero rate and create no ledger row", async () => {
    await frozenContest("scored");
    expect(await rows("SELECT count(*) AS n FROM events WHERE kind = 'work' AND action = 'contest'")).toEqual([{ n: 3 }]);
    expect(pointsPerUnit("contest")).toBe(0);
    expect(await rows("SELECT * FROM ledger")).toEqual([]);
  });

  // mutation: append work events again on an unchanged frozen import.
  it("Importing a frozen round twice appends no duplicate work or milestones", async () => {
    const setup = await frozenContest(), before = await eventsSnapshot();
    await sync(setup, close + 180); await sync(setup, close + 240);
    expect(await eventsSnapshot()).toEqual(before);
    expect(await rows("SELECT * FROM ledger")).toEqual([]);
  });

  // mutation: append frozen work events again after a later record makes the tick fail.
  it("A frozen import repeated after a failed tick keeps exactly three work events", async () => {
    const setup = await frozenContest(), before = await eventsSnapshot();
    await setup.gh.commit({ [entryPath(99)]: "Invented invalid record" });
    await expect(runJob(db, "contests", close + 180, () => sync(setup, close + 180))).rejects.toThrow(/^contest_invalid$/);
    await sync(setup, close + 240);
    expect(await eventsSnapshot()).toEqual(before);
    expect(await rows("SELECT count(*) AS n FROM events WHERE kind = 'work' AND action = 'contest'")).toEqual([{ n: 3 }]);
    expect((await milestones()).filter(row => row.action === "frozen")).toHaveLength(1);
    expect(await rows("SELECT * FROM ledger")).toEqual([]);
  });

  // mutation: revisit every saved round for events
  it("A round imported before the last successful run is not revisited for events", async () => {
    const setup = await observedContest(), before = await eventsSnapshot();
    const value = { ...roundFile(setup, "scored"), round: 2 };
    value.standings.champion.round = 2;
    const observed = (await db.prepare("SELECT observed_at FROM contest_cursor WHERE id = 1").first<number>("observed_at"))!;
    await db.prepare(`INSERT INTO contest_rounds (project, round, phase, close, kit_sha256, data, "commit", imported_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(projectId, value.round, value.phase, close, value.kit_sha256, JSON.stringify(value), setup.gh.head, observed - 1).run();
    await sync(setup, close + 180);
    expect(await eventsSnapshot()).toEqual(before);
  });

  // mutation: emit milestones only when a round file changed in the current run.
  it("Retrying after an interruption recovers a missed opened event only once", async () => {
    const setup = await createContest("announced");
    await setup.gh.commit({ [roundPath]: JSON.stringify(roundFile(setup, "open")) }); setup.gh.addPull(1);
    setup.gh.afterPulls = () => { throw new Error("Invented interrupted response"); };
    await expect(sync(setup)).rejects.toThrow(/^contest_github$/);
    expect(await mirroredRound()).toMatchObject({ phase: "open" });
    setup.gh.afterPulls = null; await sync(setup);
    expect((await milestones()).filter(row => row.action === "opened")).toHaveLength(1);
    const before = await eventsSnapshot(); await sync(setup);
    expect(await eventsSnapshot()).toEqual(before);
  });
});

async function privateRefusal(name: string, forbiddenField: string) {
  const setup = await frozenContest("scored"), previous = await mirroredRound();
  const value = { ...record(`private/${name}.json`), kit_commit: setup.kitCommit };
  value.earlier = [previous!.commit];
  const logs = [vi.spyOn(console, "log").mockImplementation(() => {}),
    vi.spyOn(console, "error").mockImplementation(() => {}), vi.spyOn(console, "warn").mockImplementation(() => {})];
  await setup.gh.commit({ [roundPath]: JSON.stringify(value) });
  await expect(runJob(db, "contests", close + 180, () => sync(setup, close + 180))).rejects.toThrow(/^contest_invalid$/);
  const current = await mirroredRound();
  expect(current).toMatchObject({ data: previous!.data, commit: previous!.commit });
  const stored = JSON.stringify(JSON.parse(current!.data).results[0].official);
  expect(stored).not.toContain(`"${forbiddenField}":`);
  expect(stored).not.toContain("u01");
  expect(await rows("SELECT note FROM job_runs WHERE job = 'contests'")).toEqual([{ note: "contest_invalid" }]);
  for (const argument of logs.flatMap(log => log.mock.calls).flat()) {
    expect(argument).toMatch(/^(contest_github|contest_invalid|contest_gap)$/);
  }
  // This also guards the existing HTTP surface without introducing a route in the tests.
  const response = await app.request(`/contests/${projectId}`, undefined, testEnv());
  const html = await response.text();
  const privateValue: Record<string, string> = {
    "candidates-hash": "5".repeat(64), "seed": "917364", "plant-list": "plant_list",
    "unit-name": "u01", "per-unit-candidates": "fixture-one", "review-record-hash": "6".repeat(64),
    "bootstrap-champion": "7".repeat(64), "bootstrap-resamples": "10000",
    "bootstrap-seed": "917364", "run-time": "2026-12-07T00:00:00Z",
  };
  expect(html).not.toContain(privateValue[name]);
  expect(html).not.toContain("u01");
  expect(html).not.toContain("917364");
}

describe("3.9 Privacy", () => {
  // mutation: include candidates_sha256 in the official result allowlist.
  it("An official candidate digest is refused before reaching the mirror page or log", async () => {
    await privateRefusal("candidates-hash", "candidates_sha256");
  });

  // mutation: allow a hidden seed property on official results.
  it("A hidden seed is refused before reaching the mirror page or log", async () => {
    await privateRefusal("seed", "seed");
  });

  // mutation: allow a plant_list property on official results.
  it("A plant list is refused before reaching the mirror page or log", async () => {
    await privateRefusal("plant-list", "plant_list");
  });

  // mutation: skip the unit name check on public review model strings.
  it("A unit name in public metadata is refused before reaching the mirror page or log", async () => {
    await privateRefusal("unit-name", "u01");
  });

  // mutation: allow the per_unit candidates property in official results.
  it("Per-unit candidates are refused before reaching the mirror page or log", async () => {
    await privateRefusal("per-unit-candidates", "per_unit");
  });

  // mutation: include review.record_sha256 in the public review schema.
  it("A private review record digest is refused before reaching the mirror page or log", async () => {
    await privateRefusal("review-record-hash", "record_sha256");
  });

  // mutation: include bootstrap.champion in the public bootstrap schema.
  it("A private bootstrap champion input is refused before reaching the mirror page or log", async () => {
    await privateRefusal("bootstrap-champion", "champion");
  });

  // mutation: include bootstrap.resamples in the public bootstrap schema.
  it("A bootstrap resample count is refused before reaching the mirror page or log", async () => {
    await privateRefusal("bootstrap-resamples", "resamples");
  });

  // mutation: include bootstrap.seed in the public bootstrap schema.
  it("A bootstrap seed is refused before reaching the mirror page or log", async () => {
    await privateRefusal("bootstrap-seed", "seed");
  });

  // mutation: include run_at in the public official result schema.
  it("A private run timestamp is refused before reaching the mirror page or log", async () => {
    await privateRefusal("run-time", "run_at");
  });
});

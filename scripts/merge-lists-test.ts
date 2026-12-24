import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const firstHead = "a".repeat(40), secondHead = "b".repeat(40), movedHead = "c".repeat(40);
const auth = [["auth", "token"], ["api", "user"]];
type File = { filename: string; status: string };
type Pull = {
  pull: { state: string; user: { id: number } | null; base: { repo: { full_name: string }; ref: string };
    head: { repo: { full_name: string }; sha: string }; changed_files: number };
  pages: File[][]; heads?: string[]; moveAfterProjectRead?: { read: number; sha: string };
  later?: Partial<Pull["pull"]>;
};
type State = {
  token: string; userId: number; repository: string; pulls: Record<string, Pull>;
  trees: Record<string, { truncated: boolean; tree: { path: string; type: string; mode: string }[] }>;
  projectTexts: string[];
  runs: Record<string, { id: number; head_sha: string; event: string; path: string; conclusion: string }[]>;
  merges?: { number: string; repo: string; head: string }[];
  fail?: string; failAfter?: number; raw?: Record<string, string>;
};
type Call = { argv: string[]; tokenMatches: boolean; host: string | null };
type Result = { code: number | null; stdout: string; stderr: string; calls: Call[]; merged: NonNullable<State["merges"]> };

function list(name = "first", project = "us-bluebook"): File { return { filename: `projects/${project}/${name}.yaml`, status: "added" }; }
function commands(repo: string, number = "11", head = firstHead, project = "us-bluebook") {
  const prefix = `repos/${repo}`;
  return [
    ["api", `${prefix}/pulls/${number}`],
    ["api", "--paginate", "--slurp", `${prefix}/pulls/${number}/files?per_page=100`],
    ["api", `${prefix}/git/trees/${head}?recursive=1`],
    ["api", `${prefix}/contents/projects/${project}.yaml?ref=main`],
    ["api", `${prefix}/actions/workflows/check.yml/runs?event=pull_request&head_sha=${head}&status=completed&per_page=1`],
    ["api", `${prefix}/pulls/${number}`],
    ["api", `${prefix}/contents/projects/${project}.yaml?ref=main`],
    ["pr", "merge", number, "--repo", repo, "--merge", "--match-head-commit", head],
  ];
}

function fixture(t: TestContext, environment = "staging", project = "us-bluebook") {
  const dir = mkdtempSync(join(root, ".merge-lists-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  // Resolve the fake relative to the repository, never invoking the installed gh.
  writeFileSync(join(dir, "gh"), '#!/bin/sh\nexec node scripts/fake-gh.mjs "$@"\n', { mode: 0o755 });
  const statePath = join(dir, "state.json"), callsPath = join(dir, "calls.jsonl");
  const repo = `stillaloneorg/${environment === "production" ? "index" : "index-staging"}`;
  const state: State = { token: randomUUID(), userId: 2853530, repository: repo, pulls: {}, trees: {}, runs: {},
    projectTexts: ["kind: collection\nstate: draft\n"] };
  for (const [number, head] of [["11", firstHead], ["22", secondHead]]) {
    state.pulls[number] = { pull: { state: "open", user: { id: 2853530 }, base: { repo: { full_name: repo }, ref: "main" },
      head: { repo: { full_name: repo }, sha: head }, changed_files: 1 }, pages: [[list(number, project)]] };
    state.trees[head] = { truncated: false, tree: [{ path: list(number, project).filename, type: "blob", mode: "100644" }] };
    state.runs[head] = [{ id: Number(number) + 1000, head_sha: head, event: "pull_request",
      path: ".github/workflows/check.yml", conclusion: "success" }];
  }
  const env = { ...process.env, PATH: dir + ":" + process.env.PATH, GH_TOKEN: "unchecked",
    GH_HOST: "github.example.invalid", FAKE_GH_STATE: statePath, FAKE_GH_CALLS: callsPath };
  function invoke(args: string[], importOnly = false): Result {
    writeFileSync(statePath, JSON.stringify(state));
    const command = importOnly
      ? ["--input-type=module", "-e", 'const m = await import("./scripts/merge-lists.ts"); console.log(typeof m.mergeLists);']
      : ["scripts/merge-lists.ts", ...args];
    const result = spawnSync(process.execPath, command, { cwd: root, env, encoding: "utf8" });
    assert.ifError(result.error);
    const calls: Call[] = existsSync(callsPath) ? readFileSync(callsPath, "utf8").trim().split("\n").map(line => JSON.parse(line)) : [];
    const saved: State = JSON.parse(readFileSync(statePath, "utf8"));
    assert.ok(!result.stdout.includes(state.token), "stdout must not contain the token");
    assert.ok(!result.stderr.includes(state.token), "stderr must not contain the token");
    if (calls.length) {
      assert.deepEqual(calls[0].argv, ["auth", "token"]);
      assert.equal(calls.filter(call => call.argv.join(" ") === "auth token").length, 1);
      assert.ok(calls.slice(1).every(call => call.tokenMatches), "every later call uses the checked token");
      assert.ok(calls.every(call => call.host === env.GH_HOST), "GH_HOST stays unchanged");
    }
    return { code: result.status, stdout: result.stdout, stderr: result.stderr, calls, merged: saved.merges ?? [] };
  }
  return { state, repo, env, commands: commands(repo, "11", firstHead, project), invoke,
    run: (prs = ["11"]) => invoke(["--env", environment, "--project", project, ...prs.flatMap(number => ["--pr", number])]) };
}
type Fixture = ReturnType<typeof fixture>;
function recorded(result: Result, expected: string[][]) { assert.deepEqual(result.calls.map(call => call.argv), expected); }
function refused(f: Fixture, result: Result, guard: string, steps: number, number = "11") {
  assert.equal(result.code, 1, result.stderr);
  assert.ok(result.stderr.startsWith(`refused #${number}: ${guard} guard: `), result.stderr);
  assert.deepEqual(result.merged, []);
  assert.ok(!result.stdout.includes("merged "));
  recorded(result, [...auth, ...f.commands.slice(0, steps)]);
}
function files(f: Fixture, pages: File[][], count = pages.flat().length) {
  f.state.pulls["11"].pages = pages;
  f.state.pulls["11"].pull.changed_files = count;
  f.state.trees[firstHead].tree = pages.flat().map(file => ({ path: file.filename, type: "blob", mode: "100644" }));
}

test("Two checked pull requests merge in order with the checked token and pinned heads", t => {
  const f = fixture(t);
  f.state.projectTexts = ["kind: collection\nstate: draft", "kind: collection\nstate: approved"];
  const result = f.run(["11", "22"]);
  assert.equal(result.code, 0, result.stderr);
  assert.equal(result.stderr, "");
  assert.equal(result.stdout, `merge #11 head ${firstHead} lists 1 check run 1011\nmerge #22 head ${secondHead} lists 1 check run 1022\nmerged 2 pull requests\n`);
  assert.deepEqual(result.merged, [{ number: "11", repo: f.repo, head: firstHead }, { number: "22", repo: f.repo, head: secondHead }]);
  recorded(result, [...auth, ...f.commands, ...commands(f.repo, "22", secondHead)]);
});

test("Production names stillaloneorg/index in every repository call", t => {
  const f = fixture(t, "production"), result = f.run();
  assert.equal(result.code, 0, result.stderr);
  assert.equal(result.stderr, "");
  assert.deepEqual(result.merged, [{ number: "11", repo: "stillaloneorg/index", head: firstHead }]);
  assert.equal(result.stdout, `merge #11 head ${firstHead} lists 1 check run 1011\nmerged 1 pull requests\n`);
  recorded(result, [...auth, ...f.commands]);
});

test("Run under another GitHub sign-in", t => {
  const f = fixture(t);
  f.state.userId = 123;
  const result = f.run(["11", "22"]);
  refused(f, result, "sign-in", 0);
  assert.equal(result.stdout, "");
});

test("A pull request opened by someone else", t => {
  for (const user of [{ id: 123 }, null]) {
    const f = fixture(t);
    f.state.pulls["11"].pull.user = user;
    refused(f, f.run(), "repository", 1);
  }
});

test("A pull request from another repository", t => {
  for (const side of ["base", "head"] as const) {
    const f = fixture(t);
    f.state.pulls["11"].pull[side].repo.full_name = "another/index";
    refused(f, f.run(), "repository", 1);
  }
});

test("A closed pull request or a base branch other than main is refused", t => {
  for (const change of ["state", "branch"]) {
    const f = fixture(t);
    if (change === "state") f.state.pulls["11"].pull.state = "closed";
    else f.state.pulls["11"].pull.base.ref = "other";
    refused(f, f.run(), "repository", 1);
  }
});

test("A pull request that changes an existing list", t => {
  for (const status of ["modified", "removed", "renamed"]) {
    const f = fixture(t);
    files(f, [[list(), { ...list("existing"), status }]]);
    refused(f, f.run(), "added paths", 2);
  }
});

test("Project files, outside paths and lists of another project are refused", t => {
  for (const filename of ["projects/us-bluebook.yaml", "outside.yaml", "projects/us-pursue/list.yaml",
    "projects/us-bluebook/nested/list.yaml", "projects/us-bluebook/list.json"]) {
    const f = fixture(t);
    files(f, [[list(), { filename, status: "added" }]]);
    refused(f, f.run(), "added paths", 2);
  }
});

test("Symlinks, nonregular modes, missing blobs and truncated trees are refused", t => {
  for (const change of ["120000", "100755", "160000", "tree", "missing", "truncated"]) {
    const f = fixture(t), tree = f.state.trees[firstHead];
    if (change === "missing") tree.tree = [];
    else if (change === "truncated") tree.truncated = true;
    else if (change === "tree") tree.tree[0].type = "tree";
    else tree.tree[0].mode = change;
    refused(f, f.run(), "added paths", 3);
  }
});

test("Zero files, 200 files and changed_files count mismatches are refused", t => {
  for (const [count, reported] of [[0, 0], [200, 200], [1, 2], [2, 1]]) {
    const f = fixture(t);
    files(f, [Array.from({ length: count }, (_, i) => list(String(i)))], reported);
    refused(f, f.run(), "added paths", 2);
  }
});

test("Pagination reaches a modified path on the second page", t => {
  const f = fixture(t);
  files(f, [Array.from({ length: 100 }, (_, i) => list(String(i))), [{ ...list("last"), status: "modified" }]]);
  refused(f, f.run(), "added paths", 2);
});

test("199 added lists across two pages merge", t => {
  const f = fixture(t);
  files(f, [Array.from({ length: 100 }, (_, i) => list(String(i))),
    Array.from({ length: 99 }, (_, i) => list(String(i + 100)))]);
  const result = f.run();
  assert.equal(result.code, 0, result.stderr);
  assert.equal(result.stderr, "");
  assert.equal(result.stdout, `merge #11 head ${firstHead} lists 199 check run 1011\nmerged 1 pull requests\n`);
  assert.deepEqual(result.merged, [{ number: "11", repo: f.repo, head: firstHead }]);
  recorded(result, [...auth, ...f.commands]);
});

test("A list-only addition to an open collection of another project merges", t => {
  const f = fixture(t, "staging", "us-pursue");
  f.state.projectTexts = ["kind: collection\nstate: open"];
  const result = f.run();
  assert.equal(result.code, 0, result.stderr);
  assert.equal(result.stderr, "");
  assert.equal(result.stdout, `merge #11 head ${firstHead} lists 1 check run 1011\nmerged 1 pull requests\n`);
  assert.deepEqual(result.merged, [{ number: "11", repo: f.repo, head: firstHead }]);
  recorded(result, [...auth, ...f.commands]);
});

test("A list-only addition to a paused collection merges", t => {
  const f = fixture(t);
  f.state.projectTexts = ["kind: collection\nstate: paused"];
  const result = f.run();
  assert.equal(result.code, 0, result.stderr);
  assert.deepEqual(result.merged, [{ number: "11", repo: f.repo, head: firstHead }]);
  recorded(result, [...auth, ...f.commands]);
});

test("An open collection still refuses a changed or removed list and a project file change", t => {
  for (const change of [{ ...list("existing", "us-pursue"), status: "modified" }, { ...list("existing", "us-pursue"), status: "removed" },
    { filename: "projects/us-pursue.yaml", status: "modified" }]) {
    for (const pages of [[[change]], [[list("new", "us-pursue"), change]]]) {
      const f = fixture(t, "staging", "us-pursue");
      f.state.projectTexts = ["kind: collection\nstate: open"];
      files(f, pages);
      refused(f, f.run(), "added paths", 2);
    }
  }
});

test("Not a collection, or no allowed state, is refused", t => {
  for (const text of ["kind: checking\nstate: draft", "kind: checking\nstate: open", "kind: collection\nstate: closed",
    "kind: collection\nstate: [", "kind: collection\nstate: draft\nstate: open"]) {
    const f = fixture(t);
    f.state.projectTexts = [text];
    refused(f, f.run(), "project", 4);
  }
});

test("A project that stops being a collection after the checks is refused immediately before merging", t => {
  const f = fixture(t);
  f.state.projectTexts.push("kind: checking\nstate: open");
  const result = f.run();
  refused(f, result, "project", 7);
  assert.equal(result.stdout, `merge #11 head ${firstHead} lists 1 check run 1011\n`);
});

test("Missing, failed, wrong-workflow, wrong-event and wrong-head check runs are refused", t => {
  for (const change of ["missing", "conclusion", "path", "event", "head_sha", "latest"]) {
    const f = fixture(t), runs = f.state.runs[firstHead];
    if (change === "missing") f.state.runs[firstHead] = [];
    else if (change === "latest") runs.unshift({ ...runs[0], conclusion: "failure", id: 9999 });
    else runs[0][change as "conclusion" | "path" | "event" | "head_sha"] = {
      conclusion: "failure", path: ".github/workflows/other.yml", event: "push", head_sha: movedHead,
    }[change as "conclusion" | "path" | "event" | "head_sha"];
    refused(f, f.run(), "check", 5);
  }
});

test("A head that moved after the check or after it was shown", t => {
  const f = fixture(t);
  f.state.pulls["11"].heads = [firstHead, movedHead];
  const result = f.run();
  refused(f, result, "head", 6);
  assert.equal(result.stdout, "");
});

test("A pull request closed or moved off main after the checks is refused", t => {
  for (const later of [{ state: "closed" }, { base: { repo: { full_name: "stillaloneorg/index-staging" }, ref: "other" } },
    { base: { repo: { full_name: "another/index" }, ref: "main" } }]) {
    const f = fixture(t);
    f.state.pulls["11"].later = later;
    const result = f.run();
    refused(f, result, "head", 6);
    assert.equal(result.stdout, "");
  }
});

test("A head moving after it is printed cannot pass the pinned merge", t => {
  const f = fixture(t);
  f.state.pulls["11"].moveAfterProjectRead = { read: 2, sha: movedHead };
  const result = f.run();
  refused(f, result, "head", 8);
  assert.equal(result.stdout, `merge #11 head ${firstHead} lists 1 check run 1011\n`);
});

test("The first refusal leaves later pull requests untouched", t => {
  const f = fixture(t);
  files(f, [[{ ...list(), status: "modified" }]]);
  refused(f, f.run(["11", "22"]), "added paths", 2);
});

test("A later refusal keeps an earlier merge and stops the run", t => {
  const f = fixture(t);
  f.state.runs[secondHead] = [];
  const result = f.run(["11", "22", "33"]);
  assert.equal(result.code, 1);
  assert.ok(result.stderr.startsWith("refused #22: check guard: "), result.stderr);
  assert.equal(result.stdout, `merge #11 head ${firstHead} lists 1 check run 1011\n`);
  assert.deepEqual(result.merged, [{ number: "11", repo: f.repo, head: firstHead }]);
  recorded(result, [...auth, ...f.commands, ...commands(f.repo, "22", secondHead).slice(0, 5)]);
});

test("Invalid environments, project ids, missing or nonnumeric PRs and unknown flags make no gh calls", t => {
  const pr = ["--env", "staging", "--pr", "11"];
  for (const args of [[], ["--env", "other", "--project", "us-bluebook", "--pr", "11"], ["--env", "staging", "--project", "us-bluebook"],
    pr, [...pr, "--project", "us-bluebook", "--project", "us-pursue"], [...pr, "--project", "us-bluebook", "--project", "us-bluebook"],
    [...pr, "--project", "bluebook"], [...pr, "--project", "-a-b"], [...pr, "--project", "us_bluebook"],
    [...pr, "--project", ""], [...pr, "--project"], ...[
    ["--env", "staging", "--pr"], ["--env", "staging", "--pr", "wrong"],
    ["--env", "staging", "--pr", "11", "--pr", "wrong"],
    ["--env", "staging", "--pr", "0"], ["--env", "staging", "--pr", "-1"],
    ["--env", "staging", "--pr", "1.2"], ["--env", "staging", "--pr", "9007199254740992"],
    ["--env", "staging", "--pr", "11", "--unknown"],
    ["--env", "staging", "--env", "production", "--pr", "11"],
    ["--env", "staging", "--pr", "11", "extra"]].map(args => ["--project", "us-bluebook", ...args])]) {
    const f = fixture(t), result = f.invoke(args);
    assert.equal(result.code, 1);
    assert.notEqual(result.stderr, "");
    assert.equal(result.stdout, "");
    assert.deepEqual(result.merged, []);
    recorded(result, []);
  }
});

test("Project ids outside [a-z0-9-] or without a hyphen after the first character are refused by the id check", t => {
  for (const id of ["-a-b", "bluebook", "us_bluebook", "us-blue.book", "us-Bluebook", "us-blue/book", "us-.*"]) {
    const f = fixture(t), result = f.invoke(["--env", "staging", `--project=${id}`, "--pr", "11"]);
    assert.equal(result.code, 1);
    assert.equal(result.stderr, "--project must match [a-z0-9-]+ with a hyphen after its first character\n");
    assert.equal(result.stdout, "");
    recorded(result, []);
  }
});

test("NODE_DEBUG refuses the run before the token is read", t => {
  for (const value of ["child_process", "*"]) {
    const f = fixture(t);
    f.env.NODE_DEBUG = value;
    const result = f.run();
    assert.equal(result.code, 1);
    assert.ok(result.stderr.endsWith("Unset NODE_DEBUG: it would print the GitHub token\n"), result.stderr);
    assert.equal(result.stdout, "");
    assert.deepEqual(result.merged, []);
    recorded(result, []);
  }
});

test("Every gh failure stops the run without exposing subprocess output", t => {
  const guards = ["sign-in", "sign-in", "repository", "added paths", "added paths", "project", "check", "head", "project", "head"];
  for (let i = 0; i < guards.length; i++) {
    const f = fixture(t), all = [...auth, ...f.commands], command = all[i];
    f.state.fail = command.find(arg => arg.startsWith("repos/")) ?? command.join(" ");
    f.state.failAfter = i === 7 || i === 8 ? 2 : 1;
    const result = f.run(["11", "22"]);
    assert.equal(result.code, 1);
    assert.equal(result.stderr, `refused #11: ${guards[i]} guard: gh command failed\n`);
    assert.deepEqual(result.merged, []);
    recorded(result, all.slice(0, i + 1));
  }
});

test("Malformed GitHub responses are refused without echoing their contents", t => {
  for (const [step, guard] of [[0, "repository"], [1, "added paths"], [3, "project"], [4, "check"]] as const) {
    const f = fixture(t), path = f.commands[step].at(-1)!;
    f.state.raw = { [path]: f.state.token };
    refused(f, f.run(), guard, step + 1);
  }
});

test("Changed-files responses must be arrays of arrays", t => {
  for (const response of [null, {}, [list()], [[], {}]]) {
    const f = fixture(t), path = f.commands[1].at(-1)!;
    f.state.raw = { [path]: JSON.stringify(response) };
    refused(f, f.run(), "added paths", 2);
  }
});

test("Importing mergeLists does not run the CLI", t => {
  const f = fixture(t), result = f.invoke([], true);
  assert.equal(result.code, 0, result.stderr);
  assert.equal(result.stdout, "function\n");
  assert.equal(result.stderr, "");
  assert.deepEqual(result.merged, []);
  recorded(result, []);
});

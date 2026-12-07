import { appendFileSync, readFileSync, writeFileSync } from "node:fs";

const args = process.argv.slice(2);
const state = JSON.parse(readFileSync(process.env.FAKE_GH_STATE, "utf8"));
appendFileSync(process.env.FAKE_GH_CALLS, JSON.stringify({ argv: args,
  tokenMatches: process.env.GH_TOKEN === state.token, host: process.env.GH_HOST ?? null }) + "\n");
const path = args.find(arg => arg.startsWith("repos/")) ?? args.join(" ");
state.reads ??= {};
state.reads[path] = (state.reads[path] ?? 0) + 1;
function save() { writeFileSync(process.env.FAKE_GH_STATE, JSON.stringify(state)); }
function reject() { save(); process.exit(1); }
function answer(value) { save(); process.stdout.write(JSON.stringify(value)); }
if (state.fail === path && state.reads[path] >= (state.failAfter ?? 1)) {
  // Deliberately hostile subprocess output must never escape the real script.
  process.stdout.write(state.token);
  process.stderr.write(state.token);
  reject();
}
if (state.raw?.[path] !== undefined) {
  save();
  process.stdout.write(state.raw[path]);
} else if (args.join(" ") === "auth token") {
  save();
  process.stdout.write(state.token + "\n");
} else if (args.join(" ") === "api user") {
  answer({ id: state.userId });
} else if (args[0] === "api") {
  if (!path.startsWith(`repos/${state.repository}/`)) reject();
  const route = path.slice(`repos/${state.repository}/`.length);
  const pull = /^pulls\/([0-9]+)$/.exec(route);
  const files = /^pulls\/([0-9]+)\/files\?per_page=100$/.exec(route);
  const tree = /^git\/trees\/([^?]+)\?recursive=1$/.exec(route);
  if (pull) {
    const value = state.pulls[pull[1]];
    if (!value) reject();
    const heads = value.heads ?? [value.pull.head.sha];
    value.pull.head.sha = heads[Math.min(state.reads[path] - 1, heads.length - 1)];
    if (value.later && state.reads[path] > 1) Object.assign(value.pull, value.later);
    answer(value.pull);
  } else if (files) {
    const pages = state.pulls[files[1]].pages;
    answer(args.includes("--paginate") && args.includes("--slurp") ? pages : pages[0]);
  } else if (tree) {
    answer(state.trees[tree[1]]);
  } else if (/^contents\/projects\/[a-z0-9-]+\.yaml\?ref=main$/.test(route)) {
    const texts = state.projectTexts;
    const text = texts[Math.min(state.reads[path] - 1, texts.length - 1)];
    for (const value of Object.values(state.pulls)) {
      if (value.moveAfterProjectRead?.read === state.reads[path]) value.pull.head.sha = value.moveAfterProjectRead.sha;
    }
    answer({ encoding: "base64", content: Buffer.from(text).toString("base64") });
  } else if (route.startsWith("actions/workflows/check.yml/runs?")) {
    const head = new URLSearchParams(route.split("?")[1]).get("head_sha");
    answer({ workflow_runs: state.runs[head] ?? [] });
  } else reject();
} else if (args[0] === "pr" && args[1] === "merge") {
  const number = args[2];
  const repo = args[args.indexOf("--repo") + 1];
  const head = args[args.indexOf("--match-head-commit") + 1];
  if (repo !== state.repository || !args.includes("--merge") || !args.includes("--match-head-commit")
    || state.pulls[number].pull.head.sha !== head) reject();
  state.merges ??= [];
  state.merges.push({ number, repo, head });
  answer({ merged: true });
} else reject();

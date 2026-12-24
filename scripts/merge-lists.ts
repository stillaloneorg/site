import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { parseDocument } from "yaml";

const repositories = { staging: "stillaloneorg/index-staging", production: "stillaloneorg/index" };
const approver = 2853530;
const workflow = "check.yml";
const maxFiles = 199;
type Guard = "sign-in" | "repository" | "added paths" | "project" | "check" | "head";
type PullRequest = {
  state: string; user: { id: number } | null; base: { repo: { full_name: string }; ref: string };
  head: { repo: { full_name: string }; sha: string }; changed_files: number;
};
type ChangedFile = { filename: string; status: string };
type Tree = { truncated: boolean; tree: { path: string; type: string; mode: string }[] };
type CheckRun = { id: number; head_sha: string; event: string; path: string; conclusion: string };
// Only messages composed here may reach stderr; CLI and YAML errors can contain secrets.
class MergeError extends Error {}
function fail(message: string): never { throw new MergeError(message); }

function argumentsForRun(argv: string[]) {
  let values;
  try {
    const parsed = parseArgs({ args: argv, options: {
      env: { type: "string" }, project: { type: "string" }, pr: { type: "string", multiple: true },
    }, tokens: true });
    for (const name of ["env", "project"]) {
      if (parsed.tokens.filter(token => token.kind === "option" && token.name === name).length !== 1) {
        fail(`--${name} must be given once`);
      }
    }
    values = parsed.values;
  } catch (error) {
    if (error instanceof MergeError) throw error;
    fail("Invalid arguments for merge-lists");
  }
  if (values.env !== "staging" && values.env !== "production") fail("--env must be staging or production");
  // As the loader: publication refuses an id without a hyphen after its first character.
  const project = values.project ?? "";
  if (!/^[a-z0-9-]+$/.test(project) || project.indexOf("-") <= 0) {
    fail("--project must match [a-z0-9-]+ with a hyphen after its first character");
  }
  if (!values.pr?.length || values.pr.some(value => !/^[1-9][0-9]*$/.test(value) || !Number.isSafeInteger(Number(value)))) {
    fail("--pr requires a positive pull request number");
  }
  return { repository: repositories[values.env], project, prs: values.pr };
}

export async function mergeLists(argv: string[], env: NodeJS.ProcessEnv, out: (line: string) => void): Promise<number> {
  if (process.env.NODE_DEBUG) { console.error("Unset NODE_DEBUG: it would print the GitHub token"); return 1; }
  let options;
  try { options = argumentsForRun(argv); }
  catch (error) {
    console.error(error instanceof MergeError ? error.message : "Invalid arguments for merge-lists");
    return 1;
  }
  let current = options.prs[0], guard: Guard = "sign-in";
  const ghEnv = { ...env };
  function gh(args: string[]) {
    try {
      return execFileSync("gh", args, { env: ghEnv, encoding: "utf8", stdio: "pipe", maxBuffer: 16 * 1024 * 1024 });
    } catch { fail("gh command failed"); }
  }
  function api<T>(path: string): T { return JSON.parse(gh(["api", path])); }
  const prefix = `repos/${options.repository}`;
  function onMain(pull: PullRequest) {
    if (pull.state !== "open" || pull.base?.repo?.full_name !== options.repository || pull.base?.ref !== "main"
      || pull.head?.repo?.full_name !== options.repository) fail("Expected an open pull request within the repository on main");
    // The index is public: anyone can open a pull request, from an existing branch too.
    if (pull.user?.id !== approver) fail("Pull request was not opened by the approver");
  }
  function checkProject() {
    guard = "project";
    const content = api<{ encoding: string; content: string }>(`${prefix}/contents/projects/${options.project}.yaml?ref=main`);
    if (content.encoding !== "base64" || typeof content.content !== "string") fail("Project content must be base64");
    const document = parseDocument(Buffer.from(content.content, "base64").toString("utf8"));
    if (document.errors.length) fail("Invalid project YAML");
    const value = document.toJS();
    if (value?.kind !== "collection" || !["draft", "approved", "open", "paused"].includes(value?.state)) {
      fail("Project must be a draft, approved, open or paused collection");
    }
  }
  try {
    const token = gh(["auth", "token"]).trim();
    if (!token) fail("No GitHub token available");
    ghEnv.GH_TOKEN = token;
    if (api<{ id: number }>("user").id !== approver) fail("Signed-in account is not the approver");
    let merged = 0;
    for (const number of options.prs) {
      current = number;
      guard = "repository";
      const pullPath = `${prefix}/pulls/${number}`;
      const pull = api<PullRequest>(pullPath);
      onMain(pull);
      const head = pull.head.sha;
      if (typeof head !== "string" || !/^[a-f0-9]{40}$/i.test(head)) fail("Invalid head SHA");

      guard = "added paths";
      const pages = JSON.parse(gh(["api", "--paginate", "--slurp", `${pullPath}/files?per_page=100`]));
      if (!Array.isArray(pages) || !pages.every(Array.isArray)) fail("Invalid changed-files response");
      const files: ChangedFile[] = pages.flat();
      if (files.length !== pull.changed_files || files.length < 1 || files.length > maxFiles) {
        fail("Expected all changed files, from 1 to 199 entries");
      }
      const listPath = new RegExp(`^projects/${options.project}/[^/]+\\.yaml$`);
      if (files.some(file => file.status !== "added" || !listPath.test(file.filename))) {
        fail(`Only added page lists of ${options.project} are allowed`);
      }
      const tree = api<Tree>(`${prefix}/git/trees/${head}?recursive=1`);
      if (tree.truncated !== false || !Array.isArray(tree.tree)) fail("Expected a complete Git tree");
      const entries = new Map(tree.tree.map(entry => [entry.path, entry]));
      if (files.some(file => {
        const entry = entries.get(file.filename);
        return entry?.type !== "blob" || entry.mode !== "100644";
      })) fail("Every added list must be a regular file with mode 100644");

      checkProject();
      guard = "check";
      const runs = api<{ workflow_runs: CheckRun[] }>(`${prefix}/actions/workflows/${workflow}/runs?event=pull_request&head_sha=${head}&status=completed&per_page=1`);
      const run = runs.workflow_runs?.[0];
      if (!run || run.head_sha !== head || run.event !== "pull_request" || run.path !== `.github/workflows/${workflow}`
        || run.conclusion !== "success" || !Number.isSafeInteger(run.id) || run.id < 1) {
        fail("Expected a successful pull_request check.yml run on the checked head");
      }
      guard = "head";
      const final = api<PullRequest>(pullPath);
      onMain(final);
      if (final.head?.sha !== head) fail("Pull request head moved after the checks");
      out(`merge #${number} head ${head} lists ${files.length} check run ${run.id}`);
      checkProject();
      guard = "head";
      gh(["pr", "merge", number, "--repo", options.repository, "--merge", "--match-head-commit", head]);
      merged++;
    }
    out(`merged ${merged} pull requests`);
    return 0;
  } catch (error) {
    console.error(`refused #${current}: ${guard} guard: ${error instanceof MergeError ? error.message : "Invalid GitHub response"}`);
    return 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await mergeLists(process.argv.slice(2), process.env, line => console.log(line));
}

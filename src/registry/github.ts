const api = "https://api.github.com";
const appId = 6007780;
const installation = 187843965;
export const approver = 2853530;
const gapLimit = 250;

type GitHubEnv = { ENVIRONMENT: string; GITHUB_APP_KEY: string };
type Commit = { sha: string; commit?: { committer?: { date: string } }; parents: { sha: string }[] };
type TreeEntry = { path: string; type: "tree" | "blob" | "commit"; sha: string };

export function repositoryFor(environment: string) {
  if (environment === "staging") return "stillaloneorg/index-staging";
  if (environment === "production") return "stillaloneorg/index";
  throw new Error("Unknown registry environment");
}

function base64url(binary: string) {
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

async function signJwt(pem: string) {
  const encoded = pem.replace("-----BEGIN PRIVATE KEY-----", "").replace("-----END PRIVATE KEY-----", "");
  const key = await crypto.subtle.importKey("pkcs8", Uint8Array.from(atob(encoded), c => c.charCodeAt(0)),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = base64url(JSON.stringify({ iss: appId, iat: now - 60, exp: now + 540 }));
  const unsigned = `${header}.${claims}`;
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned));
  return unsigned + "." + base64url(String.fromCharCode(...new Uint8Array(signature)));
}

function nonempty(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

function checked(response: Response, label: "Registry" | "Archive" = "Registry") {
  if (!response.ok) throw new Error(`${label} GitHub HTTP ${response.status}`);
  return response;
}

function commitList(data: Commit[]) {
  if (!Array.isArray(data) || !data.every(c => nonempty(c?.sha) && Array.isArray(c.parents) &&
      c.parents.every(p => nonempty(p?.sha)))) throw new Error("Invalid GitHub commit list");
  return data;
}

export async function installationToken(env: GitHubEnv, repository: string,
  permissions: { contents: "read" | "write"; pull_requests?: "read" | "write"; actions?: "read" },
  label: "Registry" | "Archive", fetchFn = fetch) {
  if (!repository.startsWith("stillaloneorg/")) throw new Error("Unknown archive repository");
  const headers = {
    Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": label === "Registry" ? "stillalone-registry" : "stillalone-publisher",
  };
  const minted = checked(await fetchFn(`${api}/app/installations/${installation}/access_tokens`, {
    method: "POST", headers: { ...headers, Authorization: "Bearer " + await signJwt(env.GITHUB_APP_KEY),
      "Content-Type": "application/json" },
    body: JSON.stringify({ repositories: [repository.split("/")[1]], permissions }),
  }), label);
  // A JSON parse error can quote the token response in the scheduled job's log.
  const data = await minted.json<{ token?: string } | null>().catch(() => {
    throw new Error("Invalid installation token response");
  });
  const token = data?.token;
  if (!nonempty(token)) throw new Error("Missing installation token");

  return token;
}

export async function registryClient(env: GitHubEnv, { repository, folder }: { repository: string; folder: string }, fetchFn = fetch) {
  const headers = {
    Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "stillalone-registry",
  };
  const token = await installationToken(env, repository, { contents: "read", pull_requests: "read" }, "Registry", fetchFn);

  const prefix = `/repos/${repository}/`;
  const get = (path: string) => fetchFn(api + prefix + path, { headers: { ...headers, Authorization: "Bearer " + token } });
  const read = async (path: string) => checked(await get(path));

  async function tree(sha: string, recursive: boolean) {
    const response = await read("git/trees/" + encodeURIComponent(sha) + (recursive ? "?recursive=1" : ""));
    const data = await response.json<{ tree: TreeEntry[]; truncated: boolean }>();
    if (data.truncated !== false || !Array.isArray(data.tree) || !data.tree.every(e =>
      nonempty(e?.path) && nonempty(e.sha) && ["tree", "blob", "commit"].includes(e.type))) {
      throw new Error("Incomplete or invalid GitHub tree");
    }
    return data.tree;
  }

  // Read the whole body before treating malformed JSON as missing approval evidence.
  async function lookup<T>(path: string) {
    const response = await read(path);
    const body = await response.text();
    try {
      return JSON.parse(body) as T;
    } catch {
      return null;
    }
  }

  return {
    repository,
    // The contest reader shares this authenticated, read-only transport.
    read,
    async head() {
      const data = await (await read("git/ref/heads/main")).json<{ object: { sha: string; type: string } }>();
      if (data.object?.type !== "commit" || !nonempty(data.object.sha)) throw new Error("Invalid main ref");
      return data.object.sha;
    },
    async history(base: string | null, head: string) {
      if (base !== null) {
        const response = await read(`compare/${encodeURIComponent(base)}...${encodeURIComponent(head)}`);
        const data = await response.json<{ status: string; total_commits: number; commits: Commit[] }>();
        if (data.status !== "ahead") throw new Error("Registry head is not ahead of cursor");
        if (data.total_commits > gapLimit) throw new Error("Registry gap exceeds 250 commits");
        const commits = commitList(data.commits);
        if (data.total_commits !== commits.length) throw new Error("Incomplete registry comparison");
        return commits;
      }
      const commits: Commit[] = [];
      let path = `commits?sha=${encodeURIComponent(head)}&per_page=100`;
      let page = 1;
      for (;;) {
        const response = await read(path);
        commits.push(...commitList(await response.json<Commit[]>()));
        if (commits.length > gapLimit) throw new Error("Registry gap exceeds 250 commits");
        const link = response.headers.get("Link")?.match(/<([^>]+)>;\s*rel="next"/);
        if (!link) return commits;
        const next = new URL(link[1]);
        // GitHub also returns /repositories/{numeric id}/commits. Keep the token on our named repository.
        if (next.origin !== api || (next.pathname !== prefix + "commits" && !/^\/repositories\/\d+\/commits$/.test(next.pathname)) ||
            next.searchParams.get("sha") !== head || next.searchParams.get("page") !== String(page + 1)) {
          throw new Error("Invalid commit pagination link");
        }
        page++;
        path = "commits" + next.search;
      }
    },
    async firstParent(sha: string) {
      const data = await (await read("git/commits/" + encodeURIComponent(sha))).json<Commit>();
      const [commit] = commitList([data]);
      if (commit.sha !== sha) throw new Error("Unexpected registry commit");
      return commit.parents[0]?.sha ?? null;
    },
    async projectsTree(commit: string) {
      return (await tree(commit, false)).find(e => e.path === folder && e.type === "tree")?.sha ?? null;
    },
    async files(sha: string | null) {
      const files = new Map<string, string>();
      if (sha !== null) {
        for (const e of await tree(sha, true)) if (e.type === "blob") files.set(folder + "/" + e.path, e.sha);
      }
      return files;
    },
    // The files of `files(projectsTree(commit))` in one call, by listing the commit's whole tree.
    async filesAt(commit: string) {
      return new Map((await tree(commit, true)).filter(e => e.type === "blob" && e.path.startsWith(folder + "/"))
        .map(e => [e.path, e.sha]));
    },
    async blob(sha: string) {
      const data = await (await read("git/blobs/" + encodeURIComponent(sha))).json<{ encoding: string; content: string }>();
      if (data.encoding !== "base64" || typeof data.content !== "string") throw new Error("Invalid GitHub blob");
      return Uint8Array.from(atob(data.content), c => c.charCodeAt(0));
    },
    async approval(sha: string) {
      const pulls = await lookup<{ merge_commit_sha: string | null; number: number }[]>(`commits/${encodeURIComponent(sha)}/pulls`);
      if (!Array.isArray(pulls) || !pulls.every(p => Number.isSafeInteger(p?.number) && p.number > 0 &&
          (p.merge_commit_sha === null || nonempty(p.merge_commit_sha)))) return null;
      // An empty association list can lag a merge. Keep it distinct from failed approval evidence.
      if (!pulls.length) return undefined;
      for (const p of pulls) {
        if (p.merge_commit_sha !== sha) continue;
        const pr = await lookup<{ merged_at: string; title: string; merged_by: { id: number } | null;
          base: { ref: string; repo: { full_name: string } } }>(`pulls/${p.number}`);
        if (!nonempty(pr?.merged_at) || !Number.isFinite(Date.parse(pr.merged_at)) || !nonempty(pr.title) ||
            !nonempty(pr.base?.repo?.full_name) || !nonempty(pr.base.ref) || !Number.isSafeInteger(pr.merged_by?.id)) return null;
        if (pr.base.repo.full_name === repository && pr.base.ref === "main" && pr.merged_by?.id === approver) {
          return { reason: pr.title, merged_at: pr.merged_at };
        }
      }
      return null;
    },
  };
}

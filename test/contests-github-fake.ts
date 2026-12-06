const api = "https://api.github.com";
export const contestRepository = "stillaloneorg/contests";
const prefix = `/repos/${contestRepository}/`;
const encoder = new TextEncoder();
type Files = Record<string, string>;
type TreeEntry = { path: string; type: "tree" | "blob"; mode: string; sha: string };
type Merge = { by?: number | null; branch?: string; repository?: string; mergeSha?: string };
type Commit = { sha: string; parents: { sha: string }[]; tree: { sha: string }; files: Files; merge: Merge | null; number: number };
export type ContestPull = {
  number: number; state: "open" | "closed"; merged: boolean; merged_at: string | null;
  closed_at: string | null; updated_at: string; created_at: string; draft: boolean;
  user: { id: number; login: string; type: string };
  head: { sha: string; ref: string; repo: { full_name: string } };
  base: { sha: string; ref: string; repo: { full_name: string } };
};

// Same Git object framing as archive-github-fake.ts; no fixture object id is a credential.
async function objectId(kind: string, bytes: Uint8Array) {
  const header = encoder.encode(`${kind} ${bytes.length}\0`);
  const framed = new Uint8Array(header.length + bytes.length);
  framed.set(header); framed.set(bytes, header.length);
  return [...new Uint8Array(await crypto.subtle.digest("SHA-1", framed))]
    .map(value => value.toString(16).padStart(2, "0")).join("");
}

export class FakeContests {
  head = "";
  requests: { method: string; url: URL; body: unknown }[] = [];
  commits = new Map<string, Commit>();
  blobs = new Map<string, string>();
  trees = new Map<string, TreeEntry[]>();
  pulls = new Map<number, ContestPull>();
  pages: ContestPull[][] | null = null;
  compareFiles = new Map<string, { filename: string; status: string }[]>();
  afterPulls: ((page: number) => void | Promise<void>) | null = null;
  private failures = new Map<string, number>();

  status(route: string, status: number) { this.failures.set(route, status); }
  get pullRequests() { return this.requests.filter(request => request.url.pathname === prefix + "pulls"); }
  private async blob(text: string) {
    const sha = await objectId("blob", encoder.encode(text));
    this.blobs.set(sha, text); return sha;
  }
  private async tree(files: Files): Promise<string> {
    const entries: TreeEntry[] = [];
    const folders = new Set<string>();
    for (const [path, sha] of Object.entries(files)) {
      if (path.includes("/")) folders.add(path.split("/")[0]);
      else entries.push({ path, sha, type: "blob", mode: "100644" });
    }
    for (const path of folders) {
      const children = Object.fromEntries(Object.entries(files).filter(([name]) => name.startsWith(path + "/"))
        .map(([name, sha]) => [name.slice(path.length + 1), sha]));
      entries.push({ path, sha: await this.tree(children), type: "tree", mode: "040000" });
    }
    entries.sort((a, b) => (a.path + (a.type === "tree" ? "/" : "")).localeCompare(b.path + (b.type === "tree" ? "/" : "")));
    const parts = entries.map(entry => {
      const header = encoder.encode(`${entry.type === "tree" ? "40000" : entry.mode} ${entry.path}\0`);
      const part = new Uint8Array(header.length + 20); part.set(header);
      part.set(Uint8Array.from(entry.sha.match(/../g)!, byte => parseInt(byte, 16)), header.length); return part;
    });
    const bytes = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
    let offset = 0; for (const part of parts) { bytes.set(part, offset); offset += part.length; }
    const sha = await objectId("tree", bytes); this.trees.set(sha, entries); return sha;
  }
  async commit(changes: Record<string, string | null> = {}, merge: Merge | null = {}, parents = this.head ? [this.head] : []) {
    const files: Files = {};
    for (const parent of parents) for (const [path, blob] of Object.entries(this.commits.get(parent)!.files)) {
      if (!(path in files)) files[path] = blob;
    }
    for (const [path, text] of Object.entries(changes)) {
      if (text === null) delete files[path]; else files[path] = await this.blob(text);
    }
    const tree = await this.tree(files), number = this.commits.size + 1;
    const sha = await objectId("commit", encoder.encode(JSON.stringify({ tree, parents, number })));
    this.commits.set(sha, { sha, parents: parents.map(sha => ({ sha })), tree: { sha: tree }, files, merge, number });
    this.head = sha; return sha;
  }
  addPull(number: number, options: Partial<ContestPull> = {}, files = ["entries/radio-m072/detect.py"]) {
    const pull: ContestPull = {
      number, state: "open", merged: false, merged_at: null, closed_at: null, draft: false,
      updated_at: "2026-12-06T23:50:00Z", created_at: "2026-12-01T00:00:00Z",
      user: { id: 80000 + number, login: `invented-entry-${number}`, type: "User" },
      head: { sha: number.toString(16).padStart(40, "e"), ref: `entry-${number}`, repo: { full_name: "invented-fork/contests" } },
      base: { sha: this.head, ref: "main", repo: { full_name: contestRepository } }, ...options,
    };
    this.pulls.set(number, pull); this.changedFiles(pull, files); return pull;
  }
  changedFiles(pull: ContestPull, files: string[]) {
    this.compareFiles.set(`${pull.base.sha}...${pull.head.sha}`, files.map(filename => ({ filename, status: "added" })));
  }
  private history(head: string): Commit[] {
    const found = new Map<string, Commit>();
    const visit = (sha: string) => {
      if (found.has(sha)) return;
      const commit = this.commits.get(sha); if (!commit) throw new Error("Unknown invented commit");
      found.set(sha, commit); commit.parents.forEach(parent => visit(parent.sha));
    };
    visit(head); return [...found.values()].sort((a, b) => b.number - a.number);
  }
  private recursive(tree: string, parent = ""): TreeEntry[] {
    return this.trees.get(tree)!.flatMap(entry => [{ ...entry, path: parent + entry.path },
      ...(entry.type === "tree" ? this.recursive(entry.sha, parent + entry.path + "/") : [])]);
  }
  fetch: typeof fetch = async (input, init) => {
    const request = new Request(input, init), url = new URL(request.url);
    const body = request.body ? await request.json() : null;
    // Authorization headers deliberately stay out of the recorded requests.
    this.requests.push({ method: request.method, url, body });
    if (url.origin !== api) throw new Error("Unexpected origin");
    if (url.pathname === "/app/installations/187843965/access_tokens" && request.method === "POST") {
      if (JSON.stringify(body) !== JSON.stringify({ repositories: ["contests"], permissions: { contents: "read", pull_requests: "read" } })) {
        throw new Error("Unexpected installation scope");
      }
      return Response.json({ token: "invented-contest-token" });
    }
    if (!url.pathname.startsWith(prefix) || request.method !== "GET") throw new Error("Unexpected contest request");
    if (request.headers.get("Authorization") !== "Bearer invented-contest-token") return new Response(null, { status: 401 });
    const route = decodeURIComponent(url.pathname.slice(prefix.length));
    const failure = this.failures.get(route);
    if (failure) { this.failures.delete(route); return new Response("Invented private failure text", { status: failure }); }
    const summary = (commit: Commit) => ({ sha: commit.sha, parents: commit.parents, commit: { message: "Invented change" } });
    if (route === "git/ref/heads/main") return Response.json({ object: { sha: this.head, type: "commit" } });
    if (route === "commits") {
      const history = this.history(url.searchParams.get("sha")!), page = Number(url.searchParams.get("page") ?? 1);
      const next = new URL(url); next.searchParams.set("page", String(page + 1));
      return Response.json(history.slice((page - 1) * 100, page * 100).map(summary), {
        headers: page * 100 < history.length ? { Link: `<${next}>; rel="next"` } : {},
      });
    }
    if (route.startsWith("compare/")) {
      const pair = route.slice(8), changed = this.compareFiles.get(pair);
      if (changed) return Response.json({ files: changed, status: "ahead", total_commits: 1, commits: [] });
      const [base, head] = pair.split("..."), ancestors = new Set(this.history(base).map(commit => commit.sha));
      const history = this.history(head), gap = history.filter(commit => !ancestors.has(commit.sha)).reverse();
      return Response.json({ status: history.some(commit => commit.sha === base) ? "ahead" : "diverged",
        total_commits: gap.length, commits: gap.slice(-250).map(summary), files: [] });
    }
    if (route.startsWith("git/trees/")) {
      const sha = route.slice(10), tree = this.commits.get(sha)?.tree.sha ?? sha;
      return Response.json({ sha: tree, truncated: false,
        tree: url.searchParams.get("recursive") === "1" ? this.recursive(tree) : this.trees.get(tree) });
    }
    if (route.startsWith("git/commits/")) return Response.json(this.commits.get(route.slice(12)));
    if (route.startsWith("git/blobs/")) {
      const text = this.blobs.get(route.slice(10));
      if (text === undefined) return new Response(null, { status: 404 });
      return Response.json({ encoding: "base64", content: btoa(String.fromCharCode(...encoder.encode(text))) });
    }
    if (route.startsWith("contents/")) {
      const path = route.slice(9), commit = this.commits.get(url.searchParams.get("ref")!);
      const sha = commit?.files[path], text = sha ? this.blobs.get(sha) : undefined;
      if (text === undefined) return new Response(null, { status: 404 });
      return Response.json({ type: "file", path, sha, encoding: "base64", content: btoa(String.fromCharCode(...encoder.encode(text))) });
    }
    if (/^commits\/[^/]+\/pulls$/.test(route)) {
      const commit = this.commits.get(route.split("/")[1])!;
      return Response.json(commit.merge ? [{ number: 100000 + commit.number, merge_commit_sha: commit.merge.mergeSha ?? commit.sha }] : []);
    }
    if (/^pulls\/\d+$/.test(route)) {
      const number = Number(route.slice(6));
      if (this.pulls.has(number)) return Response.json(this.pulls.get(number));
      const commit = [...this.commits.values()].find(commit => 100000 + commit.number === number)!;
      const merge = commit.merge!;
      return Response.json({ number, title: "Invented publication", merged_at: "2026-12-01T00:00:00Z",
        merged_by: merge.by === null ? null : { id: merge.by ?? 2853530 },
        base: { ref: merge.branch ?? "main", repo: { full_name: merge.repository ?? contestRepository } } });
    }
    if (route === "pulls") {
      for (const [name, value] of Object.entries({ state: "all", sort: "updated", direction: "desc", per_page: "100" })) {
        if (url.searchParams.get(name) !== value) throw new Error("Unexpected pulls query");
      }
      const page = Number(url.searchParams.get("page") ?? 1);
      const all = [...this.pulls.values()].sort((a, b) => b.updated_at.localeCompare(a.updated_at) || b.number - a.number);
      const pages = this.pages ?? Array.from({ length: Math.max(1, Math.ceil(all.length / 100)) }, (_, i) => all.slice(i * 100, i * 100 + 100));
      const next = new URL(url); next.searchParams.set("page", String(page + 1));
      const response = Response.json(pages[page - 1] ?? [], { headers: page < pages.length ? { Link: `<${next}>; rel="next"` } : {} });
      await this.afterPulls?.(page); return response;
    }
    throw new Error("Unexpected contest route");
  };
}

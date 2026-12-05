const api = "https://api.github.com";
const encoder = new TextEncoder();
type Files = Record<string, string>;
type Tree = { path: string; type: "tree" | "blob"; sha: string; mode: string }[];
type Commit = { sha: string; tree: { sha: string }; parents: { sha: string }[]; message: string };
type Pull = { number: number; state: "open" | "closed"; merged: boolean; merge_commit_sha: string | null;
  created_at: string; merged_at: string | null;
  head: { ref: string; sha: string; repo: { full_name: string } }; base: { ref: string; repo: { full_name: string } }; title: string; body: string };
type WorkflowRun = { id: number; head_sha: string; event: string; status: string; conclusion: string | null };

async function objectId(kind: string, bytes: Uint8Array) {
  const header = encoder.encode(`${kind} ${bytes.length}\0`), data = new Uint8Array(header.length + bytes.length);
  data.set(header); data.set(bytes, header.length);
  return [...new Uint8Array(await crypto.subtle.digest("SHA-1", data))].map(b => b.toString(16).padStart(2, "0")).join("");
}

export class FakeArchive {
  requests: { method: string; url: URL; body: unknown; headers: Headers }[] = [];
  tokenRequests: unknown[] = [];
  refs = new Map<string, string>();
  commits = new Map<string, Commit>();
  trees = new Map<string, Tree>();
  blobs = new Map<string, string>();
  private binaryBlobs = new Map<string, Uint8Array>();
  pulls = new Map<number, Pull>();
  mergeBodies: unknown[] = [];
  compareFiles = new Map<string, unknown[]>();
  closeMerged = false;
  closeMerged422 = false;
  ignoreHead = false;
  ignoreRunFilter = false;
  truncateNextTree = false;
  private files = new Map<string, Files>();
  private overrides = new Map<string, { status: number; headers?: HeadersInit }>();
  private lost = new Set<string>();
  private initialized?: Promise<void>;
  private runs: WorkflowRun[] = [];

  constructor(private repository = "stillaloneorg/archive-staging") {}
  private get prefix() { return `/repos/${this.repository}/`; }
  status(method: string, route: string, status: number, headers?: HeadersInit) {
    this.overrides.set(method + " " + route, { status, headers });
  }
  lose(method: string, route: string) { this.lost.add(method + " " + route); }
  get writes() { return this.archiveCalls.filter(r => r.method !== "GET"); }
  get archiveCalls() { return this.requests.filter(r => r.url.pathname.startsWith(this.prefix)); }
  close(pr: number) { this.pulls.get(pr)!.state = "closed"; }
  verify(head: string, conclusion: string | null = "success", status = "completed", event = "pull_request") {
    const id = this.runs.length + 1;
    this.runs.push({ id, head_sha: head, event, status, conclusion });
    return id;
  }
  rerun(id: number, conclusion: string | null, status = "completed") {
    const run = this.runs.find(run => run.id === id);
    if (!run) throw new Error("Unknown verifier run");
    Object.assign(run, { conclusion, status });
  }
  private async blob(text: string) {
    const sha = await objectId("blob", encoder.encode(text));
    this.blobs.set(sha, text);
    return sha;
  }
  private async tree(files: Files): Promise<string> {
    const entries: Tree = [], folders = new Set<string>();
    for (const path of Object.keys(files).sort()) {
      if (!path.includes("/")) entries.push({ path, sha: files[path], type: "blob", mode: "100644" });
      else folders.add(path.split("/")[0]);
    }
    for (const folder of [...folders].sort()) {
      const children = Object.fromEntries(Object.entries(files).filter(([p]) => p.startsWith(folder + "/"))
        .map(([p, sha]) => [p.slice(folder.length + 1), sha]));
      entries.push({ path: folder, sha: await this.tree(children), type: "tree", mode: "040000" });
    }
    entries.sort((a, b) => (a.path + (a.type === "tree" ? "/" : "")).localeCompare(b.path + (b.type === "tree" ? "/" : "")));
    const pieces = entries.map(e => {
      const header = encoder.encode(`${e.type === "tree" ? "40000" : e.mode} ${e.path}\0`);
      const bytes = new Uint8Array(header.length + 20); bytes.set(header);
      bytes.set(Uint8Array.from(e.sha.match(/../g)!, s => parseInt(s, 16)), header.length); return bytes;
    });
    const data = new Uint8Array(pieces.reduce((n, p) => n + p.length, 0));
    let offset = 0; for (const piece of pieces) { data.set(piece, offset); offset += piece.length; }
    const sha = await objectId("tree", data); this.trees.set(sha, entries); this.files.set(sha, { ...files }); return sha;
  }
  private async commit(tree: string, parents: string[], message: string) {
    const sha = await objectId("commit", encoder.encode(JSON.stringify({ tree, parents, message, n: this.commits.size })));
    this.commits.set(sha, { sha, tree: { sha: tree }, parents: parents.map(sha => ({ sha })), message }); return sha;
  }
  private init() {
    return this.initialized ??= (async () => {
      const tree = await this.tree({ "README.md": await this.blob("Invented archive\n") });
      this.refs.set("main", await this.commit(tree, [], "Initial archive"));
    })();
  }
  async advance(changes: Record<string, string | null> = {}) {
    await this.init();
    const base = this.refs.get("main")!, files = { ...this.files.get(this.commits.get(base)!.tree.sha)! };
    for (const [path, text] of Object.entries(changes)) {
      if (text === null) delete files[path]; else files[path] = await this.blob(text);
    }
    const sha = await this.commit(await this.tree(files), [base], "Advance main"); this.refs.set("main", sha); return sha;
  }
  async merge(pr: number, { changes = {} }: { changes?: Record<string, string | null> } = {}) {
    return this.mergePull(pr, changes, "Merged by a person");
  }
  private async mergePull(pr: number, changes: Record<string, string | null>, message: string) {
    await this.init(); const pull = this.pulls.get(pr)!;
    const files = { ...this.files.get(this.commits.get(pull.head.sha)!.tree.sha)! };
    for (const [path, text] of Object.entries(changes)) {
      if (text === null) delete files[path]; else files[path] = await this.blob(text);
    }
    const sha = await this.commit(await this.tree(files), [this.refs.get("main")!, pull.head.sha], message);
    this.refs.set("main", sha); pull.merged = true; pull.merged_at = new Date().toISOString(); pull.state = "closed"; pull.merge_commit_sha = sha; return sha;
  }
  async push(pr: number) {
    const pull = this.pulls.get(pr)!, head = pull.head.sha;
    pull.head.sha = await this.commit(this.commits.get(head)!.tree.sha, [head], "Advance publication branch");
    this.refs.set(pull.head.ref, pull.head.sha);
  }
  contents(pr: number) {
    const tree = this.commits.get(this.pulls.get(pr)!.head.sha)!.tree.sha;
    return Object.fromEntries(Object.entries(this.files.get(tree)!).map(([p, sha]) => [p, this.blobs.get(sha)!]));
  }
  private comparison(head: string) {
    if (!this.commits.has(head)) return null;
    const ancestors = new Set<string>();
    const visitMain = (sha: string) => {
      if (ancestors.has(sha)) return;
      ancestors.add(sha);
      for (const parent of this.commits.get(sha)!.parents) visitMain(parent.sha);
    };
    visitMain(this.refs.get("main")!);
    const seen = new Set<string>();
    const visitHead = (sha: string) => {
      if (seen.has(sha) || ancestors.has(sha)) return;
      seen.add(sha);
      for (const parent of this.commits.get(sha)!.parents) visitHead(parent.sha);
    };
    visitHead(head);
    const commits = [...this.commits.keys()].filter(sha => seen.has(sha)).map(sha => ({ sha }));
    const pending = [head], searched = new Set<string>();
    let base: string | undefined;
    for (let i = 0; i < pending.length; i++) {
      const sha = pending[i];
      if (searched.has(sha)) continue;
      searched.add(sha);
      if (ancestors.has(sha)) { base = sha; break; }
      pending.push(...this.commits.get(sha)!.parents.map(parent => parent.sha));
    }
    const before = base ? this.files.get(this.commits.get(base)!.tree.sha)! : {};
    const after = this.files.get(this.commits.get(head)!.tree.sha)!;
    const files = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort()
      .filter(path => before[path] !== after[path]).map(filename => ({ filename,
        status: !(filename in after) ? "removed" : filename in before ? "modified" : "added",
        sha: after[filename] ?? before[filename] }));
    return { ahead_by: commits.length, commits, files: this.compareFiles.get(head) ?? files };
  }
  fetch: typeof fetch = async (input, init) => {
    const request = new Request(input, init), url = new URL(request.url);
    const body = request.body ? await request.json() : null;
    this.requests.push({ method: request.method, url, body, headers: request.headers });
    if (url.origin !== api) throw new Error("Unexpected origin");
    if (url.pathname === "/app/installations/187843965/access_tokens" && request.method === "POST") {
      if (JSON.stringify((body as { repositories?: string[] })?.repositories) !== JSON.stringify([this.repository.split("/")[1]])) throw new Error("Unexpected token repository");
      this.tokenRequests.push(body); return Response.json({ token: "invented-archive-token" });
    }
    if (url.pathname.startsWith("/repos/") && request.headers.get("Authorization") !== "Bearer invented-archive-token") {
      return new Response(null, { status: 401 });
    }
    if (!url.pathname.startsWith(this.prefix)) throw new Error("Unexpected repository");
    await this.init(); const route = url.pathname.slice(this.prefix.length), key = request.method + " " + route;
    if (request.method === "PUT" && /^pulls\/\d+\/merge$/.test(route)) this.mergeBodies.push(body);
    const override = this.overrides.get(key);
    if (override) { this.overrides.delete(key); return new Response("Private error", override); }
    const reply = await this.respond(request.method, route, url, body);
    if (this.lost.delete(key)) throw new Error("Lost reply with private data");
    return reply;
  };
  private async respond(method: string, route: string, url: URL, body: any): Promise<Response> {
    if (method === "GET" && route === "actions/workflows/verify.yml/runs") {
      const head = url.searchParams.get("head_sha");
      if (!head || url.searchParams.get("event") !== "pull_request") throw new Error("Expected head and event filters");
      const workflow_runs = this.runs.filter(run => this.ignoreRunFilter || run.head_sha === head && run.event === "pull_request").sort((a, b) => a.id - b.id);
      return Response.json({ total_count: workflow_runs.length, workflow_runs });
    }
    if (method === "GET" && route.startsWith("compare/main...")) {
      const comparison = this.comparison(route.slice(15));
      return comparison ? Response.json(comparison) : new Response(null, { status: 404 });
    }
    if (method === "GET" && route.startsWith("git/ref/heads/")) {
      const sha = this.refs.get(route.slice(14)); return sha ? Response.json({ object: { sha } }) : new Response(null, { status: 404 });
    }
    if (method === "GET" && route.startsWith("git/commits/")) return Response.json(this.commits.get(route.slice(12)));
    if (method === "GET" && route.startsWith("git/blobs/")) {
      const sha = route.slice(10), text = this.blobs.get(sha);
      if (text === undefined) return new Response(null, { status: 404 });
      const bytes = this.binaryBlobs.get(sha) ?? encoder.encode(text);
      let binary = "";
      for (let offset = 0; offset < bytes.length; offset += 8192) {
        binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
      }
      return Response.json({ sha, encoding: "base64", content: btoa(binary) });
    }
    if (method === "POST" && route === "git/blobs") {
      if (body.encoding !== "base64") throw new Error("Expected binary blob");
      const bytes = Uint8Array.from(atob(body.content), c => c.charCodeAt(0)), sha = await objectId("blob", bytes);
      this.binaryBlobs.set(sha, bytes); this.blobs.set(sha, new TextDecoder().decode(bytes));
      return Response.json({ sha });
    }
    if (method === "GET" && route.startsWith("git/trees/")) {
      if (url.search) throw new Error("Expected level by level tree");
      const truncated = this.truncateNextTree; this.truncateNextTree = false;
      return Response.json({ truncated, tree: this.trees.get(route.slice(10)) });
    }
    if (method === "POST" && route === "git/trees") {
      const files = { ...this.files.get(body.base_tree)! };
      for (const entry of body.tree) {
        if (entry.mode !== "100644" || entry.type !== "blob") throw new Error("Expected file blob");
        if (typeof entry.content === "string") files[entry.path] = await this.blob(entry.content);
        else if (typeof entry.sha === "string" && this.blobs.has(entry.sha)) files[entry.path] = entry.sha;
        else throw new Error("Expected inline or uploaded blob");
      }
      return Response.json({ sha: await this.tree(files) });
    }
    if (method === "POST" && route === "git/commits") return Response.json({ sha: await this.commit(body.tree, body.parents, body.message) });
    if (method === "POST" && route === "git/refs") {
      const branch = body.ref.slice(11);
      if (this.refs.has(branch)) return new Response(null, { status: 422 });
      this.refs.set(branch, body.sha); return Response.json({ object: { sha: body.sha } });
    }
    if (method === "GET" && route === "pulls") {
      if (url.searchParams.get("state") !== "all") throw new Error("Expected every PR state");
      return Response.json([...this.pulls.values()].filter(p => this.ignoreHead || "stillaloneorg:" + p.head.ref === url.searchParams.get("head")));
    }
    if (method === "POST" && route === "pulls") {
      if ([...this.pulls.values()].some(p => p.head.ref === body.head && p.state === "open")) return new Response(null, { status: 422 });
      const number = this.pulls.size + 1;
      const pull: Pull = { number, title: body.title, body: body.body, state: "open", merged: false, merge_commit_sha: null,
        created_at: new Date().toISOString(), merged_at: null,
        head: { ref: body.head, sha: this.refs.get(body.head)!, repo: { full_name: this.repository } }, base: { ref: body.base, repo: { full_name: this.repository } } };
      this.pulls.set(number, pull); return Response.json(pull);
    }
    if (route.startsWith("pulls/")) {
      const number = parseInt(route.slice(6), 10);
      if (method === "PUT" && route === `pulls/${number}/merge`) {
        const pull = this.pulls.get(number);
        if (!pull || pull.state !== "open") return new Response(null, { status: 405 });
        if (body?.sha !== pull.head.sha) return Response.json({ message: "Head branch was modified" }, { status: 409 });
        const sha = await this.mergePull(number, {}, body.commit_title + "\n\n" + body.commit_message);
        return Response.json({ sha, merged: true, message: "Pull Request successfully merged" });
      }
      if (method === "PATCH") {
        if (body.state !== "closed") throw new Error("Expected close");
        if (this.closeMerged || this.closeMerged422) { this.closeMerged = false; await this.merge(number); }
        else this.close(number);
        if (this.closeMerged422) { this.closeMerged422 = false; return new Response(null, { status: 422 }); }
      } else if (method !== "GET") throw new Error("Unexpected method");
      return Response.json(this.pulls.get(number));
    }
    throw new Error("Unexpected archive route");
  }
}

import { env } from "cloudflare:workers";
import token from "./fixtures/github/access-tokens.json";
import associated from "./fixtures/github/commit-pulls.json";
import pull from "./fixtures/github/pull.json";
import reference from "./fixtures/github/ref.json";

const repository = "stillaloneorg/index-staging";
const api = "https://api.github.com";
const prefix = `/repos/${repository}`;
export const mergedAt = "2026-12-01T14:24:01Z";

export async function registryEnv() {
  const pair = await crypto.subtle.generateKey({
    name: "RSASSA-PKCS1-v1_5", modulusLength: 2048,
    publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256",
  }, true, ["sign", "verify"]) as CryptoKeyPair;
  const der = await crypto.subtle.exportKey("pkcs8", pair.privateKey) as ArrayBuffer;
  const pem = btoa(String.fromCharCode(...new Uint8Array(der)));
  return { ...(env as Cloudflare.StagingEnv), GITHUB_APP_KEY: `-----BEGIN PRIVATE KEY-----\n${pem}\n-----END PRIVATE KEY-----` };
}

export function project(state: string, id = "br-an", title = "Sample archive") {
  return JSON.stringify({ id, title, state, kind: "collection", holder: "Sample holder",
    language: "pt", translation: true, unit: "page", gate: { criteria: [], thresholds: {} },
    test_set: { sha256: null, size: 0 } });
}

export function pages(file: string, text: "publish" | "held", count = 1) {
  return JSON.stringify({ file, holder_url: `https://example.org/${file}`, file_sha256: null,
    page_count: count, scan: "holder_link", text,
    pages: Array.from({ length: count }, (_, i) => ({ page: i + 1 })) });
}

type Files = Record<string, string>;
type Merge = { by?: number | null; branch?: string; mergeSha?: string; title?: string };
type Commit = { sha: string; date?: string; parents: string[]; files: Files; tree: string; merge: Merge | null; number: number };

function sha(prefix: string, number: number) {
  return prefix + number.toString(16).padStart(39, "0");
}

export class FakeGitHub {
  head = "";
  requests: { method: string; url: URL; body: unknown }[] = [];
  private commits = new Map<string, Commit>();
  private trees = new Map<string, Files>();
  private blobs = new Map<string, string>();

  // Paths are relative to projects/. Inherit files from all parents, with earlier parents winning ties.
  commit(changes: Record<string, string | null> = {}, merge: Merge | null = {}, parents = this.head ? [this.head] : []) {
    const files: Files = Object.create(null);
    for (const parent of parents) {
      for (const [path, blob] of Object.entries(this.commits.get(parent)?.files ?? {})) {
        if (!(path in files)) files[path] = blob;
      }
    }
    for (const [path, content] of Object.entries(changes)) {
      if (content === null) delete files[path];
      else {
        const existing = [...this.blobs].find(([, value]) => value === content);
        const blob = existing?.[0] ?? sha("b", this.blobs.size + 1);
        this.blobs.set(blob, content);
        files[path] = blob;
      }
    }
    const tree = [...this.trees].find(([, entries]) =>
      JSON.stringify(entries, Object.keys(entries).sort()) === JSON.stringify(files, Object.keys(files).sort())
    )?.[0] ?? sha("a", this.trees.size + 1);
    this.trees.set(tree, files);
    const number = this.commits.size + 1;
    this.head = sha("c", number);
    this.commits.set(this.head, { sha: this.head, parents, files, tree, merge, number });
    return this.head;
  }

  setCommittedAt(sha: string, at: number) {
    this.commits.get(sha)!.date = new Date(at * 1000).toISOString();
  }

  linkPull(sha: string) {
    this.commits.get(sha)!.merge = {};
  }

  private history(head: string) {
    const seen = new Map<string, Commit>();
    const visit = (sha: string) => {
      const commit = this.commits.get(sha)!;
      if (seen.has(sha)) return;
      seen.set(sha, commit);
      commit.parents.forEach(visit);
    };
    visit(head);
    return [...seen.values()].sort((a, b) => b.number - a.number);
  }

  fetch: typeof fetch = async (input, init) => {
    const req = new Request(input, init);
    const url = new URL(req.url);
    this.requests.push({ method: req.method, url, body: req.body ? await req.json() : null });
    if (url.origin !== api) throw new Error("Unexpected origin");
    if (url.pathname === "/app/installations/187843965/access_tokens" && req.method === "POST") {
      return Response.json(token);
    }
    const path = url.pathname.replace("/repositories/1/", prefix + "/");
    if (!path.startsWith(prefix + "/") || req.method !== "GET") throw new Error("Unexpected repository request");
    const route = path.slice(prefix.length + 1);
    if (route === "git/ref/heads/main") {
      return Response.json({ ...reference, object: { ...reference.object, sha: this.head,
        url: `${api}${prefix}/git/commits/${this.head}` } });
    }
    const summary = (c: Commit) => ({ sha: c.sha, commit: { message: c.sha,
      author: { name: "Reader", date: mergedAt }, committer: { date: c.date } },
      parents: c.parents.map(sha => ({ sha, url: `${api}${prefix}/commits/${sha}` })) });
    if (route === "commits") {
      const history = this.history(url.searchParams.get("sha")!);
      const page = Number(url.searchParams.get("page") ?? 1);
      const size = Number(url.searchParams.get("per_page"));
      const headers = new Headers();
      if (page * size < history.length) {
        const next = new URL(url);
        next.pathname = "/repositories/1/commits";
        next.searchParams.set("page", String(page + 1));
        const last = new URL(next);
        last.searchParams.set("page", String(Math.ceil(history.length / size)));
        headers.set("Link", `<${next}>; rel="next", <${last}>; rel="last"`);
      }
      return Response.json(history.slice((page - 1) * size, page * size).map(summary), { headers });
    }
    if (route.startsWith("compare/")) {
      const [base, head] = route.slice(8).split("...");
      const ancestors = new Set(this.history(base).map(c => c.sha));
      const history = this.history(head);
      const gap = history.filter(c => !ancestors.has(c.sha)).reverse();
      return Response.json({ status: history.some(c => c.sha === base) ? "ahead" : "diverged",
        ahead_by: gap.length, behind_by: 0, total_commits: gap.length, base_commit: { sha: base },
        merge_base_commit: { sha: base }, commits: gap.slice(-250).map(summary), files: [] });
    }
    const sha = route.split("/")[2];
    if (route.startsWith("git/commits/")) return Response.json(summary(this.commits.get(sha)!));
    if (route.startsWith("git/trees/")) {
      const commit = this.commits.get(sha);
      const recursive = url.searchParams.get("recursive") === "1";
      const tree = commit && recursive
        ? Object.entries(commit.files).map(([path, blob]) => ({ path: "projects/" + path, mode: "100644", type: "blob", sha: blob }))
        : commit
        ? (Object.keys(commit.files).length ? [{ path: "projects", type: "tree", mode: "040000", sha: commit.tree }] : [])
        : Object.entries(this.trees.get(sha)!).map(([path, blob]) => ({
            path, mode: "100644", type: "blob", sha: blob, size: new TextEncoder().encode(this.blobs.get(blob)).length,
          }));
      if (!commit && !recursive) throw new Error("Expected recursive projects tree");
      return Response.json({ sha, truncated: false, tree });
    }
    if (route.startsWith("git/blobs/") && this.blobs.has(sha)) {
      const bytes = new TextEncoder().encode(this.blobs.get(sha));
      const content = btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join("")).replace(/.{1,60}/g, "$&\n");
      return Response.json({ sha, node_id: sha, size: bytes.length, url: url.href, encoding: "base64", content });
    }
    if (route.startsWith("commits/") && route.endsWith("/pulls")) {
      const c = this.commits.get(route.split("/")[1])!;
      return Response.json(c.merge ? [{ ...associated[0], number: c.number, merge_commit_sha: c.merge.mergeSha ?? c.sha,
        title: c.merge.title ?? "Update project", base: { ref: c.merge.branch ?? "main", repo: { full_name: repository } } }] : []);
    }
    if (route.startsWith("pulls/")) {
      const c = [...this.commits.values()].find(c => c.number === Number(route.slice(6)))!;
      const merge = c.merge!;
      return Response.json({ ...pull, number: c.number, merge_commit_sha: merge.mergeSha ?? c.sha,
        merged_at: mergedAt, title: merge.title ?? "Update project",
        merged_by: merge.by === null ? null : { ...pull.merged_by, id: merge.by ?? 2853530 },
        base: { ref: merge.branch ?? "main", repo: { full_name: repository } } });
    }
    throw new Error(`Unexpected route ${route}`);
  };
}

import { registryClient } from "../registry/github";

type Environment = { ENVIRONMENT: string; GITHUB_APP_KEY: string };
export type Pull = {
  number: number; user: { id: number; login: string };
  head: { sha: string }; base: { sha: string; ref: string; repo: { full_name: string } };
  state: "open" | "closed"; merged_at: string | null; closed_at: string | null; updated_at: string;
};
const repository = "stillaloneorg/contests";
const commit = (value: unknown) => typeof value === "string" && /^[a-f0-9]{40}$/.test(value);
const text = (value: unknown) => typeof value === "string" && value.length > 0;
const instant = (value: unknown) => typeof value === "string" && Number.isFinite(Date.parse(value));
const positive = (value: unknown) => Number.isSafeInteger(value) && Number(value) > 0;

export function contestRepositoryFor(environment: string) {
  if (environment === "staging") return null;
  if (environment === "production") return repository;
  throw new Error("contest_github");
}

export async function contestClient(env: Environment, fetchFn = fetch) {
  const client = await registryClient(env, { repository, folder: "rounds" }, fetchFn);
  return {
    ...client,
    async pulls(page: number) {
      const response = await client.read(`pulls?state=all&sort=updated&direction=desc&per_page=100&page=${page}`);
      const items = await response.json<Pull[]>();
      if (!Array.isArray(items) || items.length > 100 || !items.every(p => positive(p?.number) &&
          positive(p.user?.id) && typeof p.user.login === "string" && /^[a-zA-Z0-9-]{1,39}(\[bot\])?$/.test(p.user.login) &&
          commit(p.head?.sha) && commit(p.base?.sha) && text(p.base.ref) && text(p.base.repo?.full_name) &&
          ["open", "closed"].includes(p.state) && (p.merged_at === null || instant(p.merged_at)) &&
          (p.closed_at === null || instant(p.closed_at)) && instant(p.updated_at))) throw new Error("contest_github");
      const link = response.headers.get("Link")?.match(/<([^>]+)>;\s*rel="next"/);
      if (link) {
        const next = new URL(link[1]);
        if (next.origin !== "https://api.github.com" ||
            (next.pathname !== `/repos/${repository}/pulls` && !/^\/repositories\/\d+\/pulls$/.test(next.pathname)) ||
            next.searchParams.get("page") !== String(page + 1) ||
            !Object.entries({ state: "all", sort: "updated", direction: "desc", per_page: "100" })
              .every(([key, value]) => next.searchParams.get(key) === value)) throw new Error("contest_github");
      }
      return { items, next: !!link };
    },
    async compare(base: string, head: string) {
      const response = await client.read(`compare/${encodeURIComponent(base)}...${encodeURIComponent(head)}`);
      const data = await response.json<{ files?: { filename: string }[]; truncated?: boolean }>();
      // GitHub caps this endpoint's files at 300, even when commits are paginated. An entry changes one file,
      // so a capped or truncated compare is observed as not eligible rather than stopping every receipt;
      // the truncation signals come first, since such a response may carry no file list at all.
      if (data.truncated || response.headers.get("Link")?.includes('rel="next"')) return [];
      if (!Array.isArray(data.files) || !data.files.every(f => text(f?.filename))) throw new Error("contest_github");
      if (data.files.length >= 300) return [];
      return data.files.map(f => f.filename);
    },
    async file(commit: string, path: string) {
      let response: Response;
      try {
        response = await client.read(`contents/${path.split("/").map(encodeURIComponent).join("/")}?ref=${encodeURIComponent(commit)}`);
      } catch (error) {
        // A file missing at a pinned commit is the record's fault and never changes; other failures stay retryable.
        if (error instanceof Error && error.message.endsWith(" HTTP 404")) throw new Error("contest_invalid");
        throw error;
      }
      const data = await response.json<{ type: string; encoding: string; content: string }>();
      if (data.type !== "file" || data.encoding !== "base64" || typeof data.content !== "string") throw new Error("contest_github");
      return Uint8Array.from(atob(data.content), c => c.charCodeAt(0));
    },
  };
}

import { installationToken } from "../registry/github";
import { archiveFor } from "./publication";
import { write } from "./write";

type Environment = { DB: D1Database; ENVIRONMENT: string; GITHUB_APP_KEY: string };
type Entry = { path: string; type: string; sha: string };
type Status = {
  state: "pending" | "confirmed"; manifest_sha256: string; submitted_at: number; calendars: string[];
  height?: number; block_time?: number; block_time_source?: string; confirmed_at?: number;
};
const replyError = () => new Error("Archive GitHub reply");
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw replyError();
  return value as Record<string, unknown>;
}
function nonempty(value: unknown): string {
  if (typeof value !== "string" || !value.length) throw replyError();
  return value;
}
function rateLimit(response: Response) {
  if ((response.status === 403 || response.status === 429)
    && (response.headers.has("retry-after") || response.headers.get("x-ratelimit-remaining") === "0")) {
    throw new Error("rate limited");
  }
  return response;
}
function statusBytes(bytes: Uint8Array): Status {
  try {
    const data = object(JSON.parse(new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes)));
    if ((data.state !== "pending" && data.state !== "confirmed")
      || typeof data.manifest_sha256 !== "string" || !/^[0-9a-f]{64}$/.test(data.manifest_sha256)
      || !Number.isSafeInteger(data.submitted_at) || !Array.isArray(data.calendars)
      || !data.calendars.every(value => typeof value === "string")
      || (data.state === "confirmed" && (!Number.isSafeInteger(data.height) || (data.height as number) <= 0
        || !Number.isSafeInteger(data.block_time) || typeof data.block_time_source !== "string"
        || !Number.isSafeInteger(data.confirmed_at)))) throw new Error();
    return data as Status;
  } catch { throw new Error("stamp manifest"); }
}
async function manifestBytes(bytes: Uint8Array, repository: string, night: string, digest: string) {
  try {
    const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
    if (!text.endsWith("\n") || text.includes("\r")) throw new Error();
    const lines = text.slice(0, -1).split("\n");
    if (lines[0] !== "stillalone-manifest 1" || lines[1] !== "repository " + repository
      || lines[2] !== "date " + night || !/^base (none|[0-9a-f]{40}|[0-9a-f]{64})$/.test(lines[3])
      || !/^head ([0-9a-f]{40}|[0-9a-f]{64})$/.test(lines[4])) throw new Error();
    const paths = new Set<string>();
    const files = lines.slice(5).map(line => {
      const match = /^([0-9a-f]{64}) ([AD]) (.+)$/.exec(line);
      if (!match || paths.has(match[3])) throw new Error();
      paths.add(match[3]);
      return { sha256: match[1], action: match[2], path: match[3] };
    });
    const actual = [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))]
      .map(byte => byte.toString(16).padStart(2, "0")).join("");
    if (actual !== digest) throw new Error();
    return { base: lines[3].slice(5), head: lines[4].slice(5), files };
  } catch { throw new Error("stamp manifest"); }
}

export async function mirrorStamps(env: Environment, at: number, fetchFn = fetch): Promise<number> {
  try {
    const db = env.DB, repository = archiveFor(env.ENVIRONMENT);
    const tokenFetch: typeof fetch = async (input, init) => rateLimit(await fetchFn(input, init));
    const token = await installationToken(env, repository, { contents: "read" }, "Archive", tokenFetch);
    const headers = { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "stillalone-publisher", Authorization: "Bearer " + token, "Content-Type": "application/json" };
    async function read(path: string) {
      const response = rateLimit(await fetchFn(`https://api.github.com/repos/${repository}/` + path, { method: "GET", headers }));
      if (!response.ok) throw new Error(`Archive GitHub HTTP ${response.status}`);
      return object(await response.json().catch(() => { throw replyError(); }));
    }
    async function tree(sha: string): Promise<Entry[]> {
      const data = await read("git/trees/" + encodeURIComponent(sha));
      if (data.truncated !== false || !Array.isArray(data.tree)) throw replyError();
      return data.tree.map(value => {
        const entry = object(value);
        if (entry.type !== "tree" && entry.type !== "blob" && entry.type !== "commit") throw replyError();
        return { path: nonempty(entry.path), type: entry.type, sha: nonempty(entry.sha) };
      });
    }
    async function blob(sha: string) {
      const data = await read("git/blobs/" + encodeURIComponent(sha));
      if (data.encoding !== "base64" || typeof data.content !== "string") throw replyError();
      try { return Uint8Array.from(atob(data.content), char => char.charCodeAt(0)); }
      catch { throw replyError(); }
    }
    const head = nonempty(object((await read("git/ref/heads/main")).object).sha);
    const root = nonempty(object((await read("git/commits/" + encodeURIComponent(head))).tree).sha);
    const proofs = (await tree(root)).find(entry => entry.path === "proofs" && entry.type === "tree");
    const nights = proofs ? (await tree(proofs.sha)).filter(entry => entry.type === "tree"
      && /^\d{4}-\d{2}-\d{2}$/.test(entry.path)).sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0) : [];
    const { results } = await db.prepare("SELECT idem_key FROM events WHERE kind = 'stamp'").all<{ idem_key: string }>();
    const keys = new Set(results.map(row => row.idem_key));
    let changed = 0;
    // TODO(row 14 review, nit 16): no cap on nights written per run; about 20 launch-size nights merged at once
    // would near D1's 1,000 queries per invocation. If that happens, stop after N written nights; the next hour continues.
    for (const night of nights) {
      if (keys.has(night.path + "/confirmed")) continue;
      const entries = await tree(night.sha);
      const statusBlob = entries.find(entry => entry.path === "status.json" && entry.type === "blob");
      if (!statusBlob) throw new Error("stamp manifest");
      const status = statusBytes(await blob(statusBlob.sha));
      const manifest = entries.find(entry => entry.path === "manifest.txt" && entry.type === "blob");
      const proof = entries.find(entry => entry.path === "manifest.txt.ots" && entry.type === "blob");
      let wrote = false;
      if (!keys.has(night.path + "/written")) {
        if (!manifest || !proof) throw new Error("stamp manifest");
        const parsed = await manifestBytes(await blob(manifest.sha), repository, night.path, status.manifest_sha256);
        const statements = [db.prepare(`INSERT INTO events (at, kind, action, idem_key, item, n, ref, detail)
          VALUES (?, 'stamp', 'written', ?, ?, ?, ?, ?) RETURNING id, at`)
          .bind(at, night.path + "/written", night.path, parsed.files.length, head, JSON.stringify({
            manifest_sha256: status.manifest_sha256, manifest_blob: manifest.sha, proof_blob: proof.sha,
            base: parsed.base, head: parsed.head, submitted_at: status.submitted_at, calendars: status.calendars,
          }))];
        const added = parsed.files.filter(file => file.action === "A");
        for (let index = 0; index < added.length; index += 25) {
          const group = added.slice(index, index + 25);
          statements.push(db.prepare(`INSERT INTO stamp_files (night, path, sha256)
            VALUES ${group.map(() => "(?, ?, ?)").join(", ")}`)
            .bind(...group.flatMap(file => [night.path, file.path, file.sha256])));
        }
        await write(db, "stamp", night.path + "/written", statements);
        wrote = true;
      }
      if (status.state === "confirmed") {
        if (!manifest || !proof) throw new Error("stamp manifest");
        // Also right after the write above: an overlapping run may have stored another manifest first.
        const written = await db.prepare(`SELECT detail ->> '$.manifest_sha256' AS digest,
          detail ->> '$.manifest_blob' AS blob FROM events WHERE kind = 'stamp' AND idem_key = ?`)
          .bind(night.path + "/written").first<{ digest: string; blob: string }>();
        if (!written || status.manifest_sha256 !== written.digest || manifest.sha !== written.blob) throw new Error("stamp manifest");
        await write(db, "stamp", night.path + "/confirmed", [
          db.prepare(`INSERT INTO events (at, kind, action, idem_key, item, ref, detail)
            VALUES (?, 'stamp', 'confirmed', ?, ?, ?, ?) RETURNING id, at`)
            .bind(at, night.path + "/confirmed", night.path, head, JSON.stringify({
              proof_blob: proof.sha, height: status.height, block_time: status.block_time,
              block_time_source: status.block_time_source, confirmed_at: status.confirmed_at,
            })),
        ]);
        wrote = true;
      }
      if (wrote) changed++;
    }
    await missingTime(db, at);
    return changed;
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    throw new Error(/^(Archive GitHub HTTP [1-5][0-9]{2}|Invalid installation token response|Missing installation token|Unknown archive repository|unknown environment|Archive GitHub reply|rate limited|stamp manifest|stamp overdue|proof overdue|stamps failed)$/.test(message)
      ? message : "stamps failed");
  }
}

async function missingTime(db: D1Database, at: number) {
  const unstamped = await db.prepare(`SELECT 1 FROM events e
    CROSS JOIN json_each(e.detail, '$.files') f
    WHERE e.kind = 'finished' AND e.at >= ? AND e.at < ?
      AND NOT EXISTS (SELECT 1 FROM stamp_files s INDEXED BY stamp_files_path
        WHERE s.path = f.key AND (s.sha256 = f.value OR (f.key LIKE '%/file.yaml'
          AND s.night >= (SELECT min(own.night) FROM json_each(e.detail, '$.files') d
            CROSS JOIN stamp_files own INDEXED BY stamp_files_path
            WHERE d.key NOT LIKE '%/file.yaml' AND own.path = d.key AND own.sha256 = d.value))))
    LIMIT 1`).bind(at - 7 * 86400, at - 60 * 3600).first();
  if (unstamped) throw new Error("stamp overdue");
  const unconfirmed = await db.prepare(`SELECT 1 FROM events w
    WHERE w.kind = 'stamp' AND w.action = 'written' AND w.at < ?
      AND NOT EXISTS (SELECT 1 FROM events c WHERE c.kind = 'stamp' AND c.idem_key = w.item || '/confirmed')
    LIMIT 1`).bind(at - 72 * 3600).first();
  if (unconfirmed) throw new Error("proof overdue");
}

export type StampState =
  | { state: "pending"; reason: "nightly" | "bitcoin"; since: number }
  | { state: "stamped"; night: string; height: number; block_time: number; block_time_source: string; files: number };
type Match = { path: string; night: string; submitted_at: number; height: number | null;
  block_time: number | null; block_time_source: string | null };

export async function stampState(db: D1Database, document: string): Promise<StampState | null> {
  const key = `publication:${document}:1`;
  // One round trip: the second statement takes the files from the same event.
  const [finished, matched] = await db.batch([db.prepare(`SELECT at, detail -> '$.files' AS files FROM events
    WHERE kind = 'finished' AND idem_key = ?`).bind(key),
  db.prepare(`WITH files AS MATERIALIZED (
      SELECT key AS path, value AS sha256 FROM json_each((SELECT detail -> '$.files' FROM events WHERE kind = 'finished' AND idem_key = ?))
    ), first_night AS (
      SELECT min(s.night) AS night FROM files f CROSS JOIN stamp_files s INDEXED BY stamp_files_path
      WHERE f.path NOT LIKE '%/file.yaml' AND s.path = f.path AND s.sha256 = f.sha256
    )
    SELECT f.path, s.night, w.detail ->> '$.submitted_at' AS submitted_at,
      c.detail ->> '$.height' AS height, c.detail ->> '$.block_time' AS block_time,
      c.detail ->> '$.block_time_source' AS block_time_source
    FROM files f CROSS JOIN stamp_files s INDEXED BY stamp_files_path
    JOIN events w ON w.kind = 'stamp' AND w.idem_key = s.night || '/written'
    LEFT JOIN events c ON c.kind = 'stamp' AND c.idem_key = s.night || '/confirmed'
    WHERE s.path = f.path AND (s.sha256 = f.sha256 OR (f.path LIKE '%/file.yaml'
      AND s.night >= (SELECT night FROM first_night)))`).bind(key)]);
  const event = finished.results[0] as { at: number; files: string } | undefined, results = matched.results as Match[];
  if (!event) return null;
  const files = Object.keys(JSON.parse(event.files) as Record<string, string>);
  let latest: Match | undefined, since: number | undefined;
  for (const path of files) {
    const matches = results.filter(row => row.path === path);
    if (!matches.length) return { state: "pending", reason: "nightly", since: event.at };
    const confirmed = matches.filter(row => row.height !== null).sort((a, b) => a.height! - b.height!
      || (a.night > b.night ? -1 : a.night < b.night ? 1 : 0))[0];
    if (!confirmed) {
      since = Math.max(since ?? -Infinity, ...matches.map(row => row.submitted_at));
    } else if (!latest || confirmed.height! > latest.height!
      || (confirmed.height === latest.height && confirmed.night > latest.night)) latest = confirmed;
  }
  if (since !== undefined) return { state: "pending", reason: "bitcoin", since };
  if (!latest) throw new Error("stamp manifest");
  return { state: "stamped", night: latest.night, height: latest.height!, block_time: latest.block_time!,
    block_time_source: latest.block_time_source!, files: files.length };
}

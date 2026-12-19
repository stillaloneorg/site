import { parse } from "yaml";
import { registryClient, repositoryFor } from "./github";
import { effectivePage, validatePageList, validateProject, type PageList, type ProjectFile } from "./validate";
import { validateBatch } from "../science/batch";

type Client = Awaited<ReturnType<typeof registryClient>>;
type SyncEnv = { DB: D1Database; ENVIRONMENT: string; GITHUB_APP_KEY: string };
const cursorGuard = '(SELECT "commit" FROM registry_cursor WHERE id = 1) IS ?';
const utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: false });
const projectPath = /^projects\/([a-z0-9-]+)\.yaml$/;
const listPath = /^projects\/([a-z0-9-]+)\/([^/]+)\.yaml$/;

export async function projectOpen(db: D1Database, id: string): Promise<boolean> {
  return await db.prepare("SELECT state FROM projects WHERE id = ?").bind(id).first("state") === "open";
}

export async function firstParents(client: Client, base: string | null, head: string) {
  const history = await client.history(base, head);
  const commits = new Map(history.map(c => [c.sha, c]));
  const chain: typeof history = [];
  let sha: string | null = head;
  while (sha !== base) {
    const commit: typeof history[number] | undefined = sha === null ? undefined : commits.get(sha);
    if (!commit) throw new Error("Incomplete history or cursor outside first-parent chain");
    chain.push(commit);
    commits.delete(commit.sha);
    sha = commit.parents[0]?.sha ?? null;
  }
  return chain.reverse().slice(0, 25);
}

async function applyCommit(db: D1Database, client: Client, commit: string, parent: string | null, at: number,
  before: Map<string, string>, after: Map<string, string>, committedAt: number) {
  const fields: D1PreparedStatement[] = [];
  const states: D1PreparedStatement[] = [];
  const refusals: D1PreparedStatement[] = [];
  const accepted: D1PreparedStatement[] = [];
  const projects = new Map<string, ProjectFile["kind"]>();
  const science: D1PreparedStatement[] = [];
  const scienceIds = new Map<string, Set<string>>();
  const paths = [...new Set([...before.keys(), ...after.keys()])].filter(path => before.get(path) !== after.get(path));
  // A page list can belong to a project first accepted in this commit.
  paths.sort((a, b) => Number(projectPath.test(b)) - Number(projectPath.test(a)));
  const approval = paths.length ? await client.approval(commit) : null;
  if (approval === undefined && at - committedAt < 600) return null;

  function event(action: string, id: string | null, key: string, detail: object) {
    return db.prepare(`INSERT INTO events (at, kind, action, collection, ref, idem_key, detail)
      SELECT ?, 'registry', ?, ?, ?, ?, ? WHERE ${cursorGuard}
      AND NOT EXISTS (SELECT 1 FROM events WHERE kind = 'registry' AND idem_key = ?)`)
      .bind(at, action, id, commit, key, JSON.stringify(detail), parent, key);
  }

  for (const path of paths) {
    const project = projectPath.exec(path);
    const list = listPath.exec(path);
    const id = project?.[1] ?? list?.[1] ?? /^projects\/([a-z0-9-]+)\//.exec(path)?.[1] ?? null;
    const refuse = (reason: "not_approver" | "base_changed" | "invalid") =>
      refusals.push(event("refused", id, commit + ":" + path + ":refused", { path, reason }));

    if (!approval) {
      refuse("not_approver");
      continue;
    }
    const blob = after.get(path) ?? null;
    const last = await db.prepare("SELECT blob FROM registry_files WHERE path = ?").bind(path).first<string>("blob");
    if (blob === last) continue;
    if ((before.get(path) ?? null) !== last) {
      refuse("base_changed");
      continue;
    }
    if ((!project && !list) || id === null) {
      refuse("invalid");
      continue;
    }
    // An accepted batch stays frozen even if a later project file changes its kind.
    if (list && last !== null && await db.prepare("SELECT 1 FROM science_batches WHERE project = ? AND batch = ?")
      .bind(id, list[2]).first() !== null) {
      refuse("invalid");
      continue;
    }
    let content: string | null = null;
    if (blob !== null) {
      const bytes = await client.blob(blob);
      try {
        content = utf8.decode(bytes);
      } catch {
        refuse("invalid");
        continue;
      }
    }
    if (project) {
      const data = await db.prepare("SELECT data FROM projects WHERE id = ?").bind(id).first<string>("data");
      const previous: ProjectFile | null = data === null ? null : JSON.parse(data);
      const result = validateProject(path, content, previous);
      if (!result.ok) {
        refuse("invalid");
        continue;
      }
      const value = result.value;
      projects.set(id, value.kind);
      const upsert = db.prepare(`INSERT INTO projects (id, kind, state, data, "commit", changed_at)
        SELECT ?, ?, ?, ?, ?, ? WHERE ${cursorGuard}
        ON CONFLICT(id) DO UPDATE SET kind = excluded.kind, state = excluded.state, data = excluded.data,
          "commit" = excluded."commit", changed_at = excluded.changed_at`)
        .bind(id, value.kind, value.state, JSON.stringify(value), commit, at, parent);
      if (previous?.state === value.state) fields.push(upsert);
      else states.push(event(value.state, id, commit + ":" + id, {
        from: previous?.state ?? null, to: value.state, ...approval,
      }), upsert);
    } else {
      const kind = projects.get(id) ??
        await db.prepare("SELECT kind FROM projects WHERE id = ?").bind(id).first<ProjectFile["kind"]>("kind");
      const projectAccepted = kind !== null;
      if (kind === "checking") {
        const result = validateBatch(path, content, projectAccepted);
        if (!result.ok) {
          refuse("invalid");
          continue;
        }
        const value = result.value;
        const ids = value.items.map(item => item.id);
        const pending = scienceIds.get(id) ?? new Set<string>();
        const repeated = await db.prepare(`SELECT 1 FROM science_items
          WHERE project = ? AND id IN (SELECT value FROM json_each(?)) LIMIT 1`).bind(id, JSON.stringify(ids)).first();
        if (repeated !== null || ids.some(item => pending.has(item))) {
          refuse("invalid");
          continue;
        }
        ids.forEach(item => pending.add(item));
        scienceIds.set(id, pending);
        const { revision, settings, question, results, tests, source } = value;
        const method = { revision, settings, question, results, tests, source };
        const items = await Promise.all(value.items.map(async ({ id: itemId, parent: itemParent, ...evidence }) => {
          const digest = value.path === "text" ? new Uint8Array(await crypto.subtle.digest("SHA-256",
            new TextEncoder().encode(`${id}/${itemId}`))) : null;
          return { id: itemId, parent: itemParent, packet: { ...evidence, question, results, tests, source },
            audit: digest !== null && digest[0] < 26 ? 1 : 0 };
        }));
        science.push(
          db.prepare(`INSERT INTO science_batches (project, batch, path, blob, method, accepted_at)
            SELECT ?, value ->> '$.batch', value ->> '$.path', ?, value ->> '$.method', ?
            FROM json_each(?) WHERE ${cursorGuard}`)
            .bind(id, blob, at, JSON.stringify([{ batch: value.batch, path: value.path, method }]), parent),
          db.prepare(`INSERT INTO science_parents (project, batch, parent, ref, status, units, usable, total, unit, domain)
            SELECT ?, ?, value ->> '$.ref', value ->> '$.ref', value ->> '$.status', value ->> '$.units',
              value ->> '$.usable', value ->> '$.total', value ->> '$.unit', value ->> '$.domain'
            FROM json_each(?) WHERE ${cursorGuard}`)
            .bind(id, value.batch, JSON.stringify(value.parents), parent),
          db.prepare(`INSERT INTO science_items (project, id, batch, parent, path, packet, audit, opened_at)
            SELECT ?, value ->> '$.id', ?, value ->> '$.parent', ?, value ->> '$.packet', value ->> '$.audit', ?
            FROM json_each(?) WHERE ${cursorGuard}`)
            .bind(id, value.batch, value.path, at, JSON.stringify(items), parent),
        );
      } else {
        const previous: PageList | null = last === null ? null : parse(utf8.decode(await client.blob(last)));
        const result = validatePageList(path, content, previous, projectAccepted, { repository: client.repository });
        if (!result.ok) {
          refuse("invalid");
          continue;
        }
        const file = id + "/" + result.value.file;
        for (const entry of result.value.pages) {
          const { scan, text } = effectivePage(result.value, entry);
          fields.push(db.prepare(`INSERT INTO units (id, collection, document, file, holder_page, scan_sha256, scan_read_sha256,
            scan_page_sha256, scan_small_sha256, scan_use, text_use, holder_url, state, opened_at, changed_at)
            SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'not_started', ?, ? WHERE ${cursorGuard}
            ON CONFLICT(id) DO UPDATE SET scan_use = excluded.scan_use, text_use = excluded.text_use,
              scan_sha256 = excluded.scan_sha256, scan_read_sha256 = excluded.scan_read_sha256,
              scan_page_sha256 = excluded.scan_page_sha256, scan_small_sha256 = excluded.scan_small_sha256,
              holder_url = excluded.holder_url, changed_at = excluded.changed_at
            WHERE units.scan_use IS NOT excluded.scan_use OR units.text_use IS NOT excluded.text_use
              OR units.scan_page_sha256 IS NOT excluded.scan_page_sha256
              OR units.scan_small_sha256 IS NOT excluded.scan_small_sha256
              OR units.scan_sha256 IS NOT excluded.scan_sha256 OR units.holder_url IS NOT excluded.holder_url
              OR units.scan_read_sha256 IS NOT excluded.scan_read_sha256`)
            .bind(file + "/p" + String(entry.page).padStart(3, "0"), id, file + "/d000", file, entry.page,
              scan === "shown" ? entry.sha256! : null,
              scan === "shown" ? entry.read_sha256 ?? null : null,
              scan === "shown" ? entry.page_sha256 ?? null : null,
              scan === "shown" ? entry.small_sha256 ?? null : null,
              scan, text, scan === "holder_link" ? result.value.holder_url : null, at, at, parent));
        }
        fields.push(db.prepare(`INSERT INTO files (id, collection, opened_at) SELECT ?, ?, ? WHERE ${cursorGuard}
          ON CONFLICT(id) DO UPDATE SET cut_at = NULL WHERE files.cut_at IS NOT NULL
            AND EXISTS (SELECT 1 FROM units WHERE document = excluded.id || '/d000')`).bind(file, id, at, parent));
      }
    }
    accepted.push(db.prepare(`INSERT INTO registry_files (path, blob, "commit") SELECT ?, ?, ? WHERE ${cursorGuard}
      ON CONFLICT(path) DO UPDATE SET blob = excluded.blob, "commit" = excluded."commit"`)
      .bind(path, blob, commit, parent));
  }

  const cursor = db.prepare(`INSERT INTO registry_cursor (id, "commit", synced_at) SELECT 1, ?, ? WHERE ${cursorGuard}
    ON CONFLICT(id) DO UPDATE SET "commit" = excluded."commit", synced_at = excluded.synced_at`).bind(commit, at, parent);
  const results = await db.batch([...fields, ...states, ...science, ...refusals, ...accepted, cursor]);
  return results[results.length - 1].meta.changes ? accepted.length : null;
}

export async function syncRegistry(env: SyncEnv, at: number, fetchFn = fetch): Promise<number> {
  const client = await registryClient(env, { repository: repositoryFor(env.ENVIRONMENT), folder: "projects" }, fetchFn);
  const head = await client.head();
  let parent = await env.DB.prepare('SELECT "commit" FROM registry_cursor WHERE id = 1').first<string>("commit");
  if (parent === head) return 0;
  const chain = await firstParents(client, parent, head);
  let parentTree = parent === null ? null : await client.projectsTree(parent);
  let files: Map<string, string> | undefined;
  let count = 0;
  for (const { sha: commit, commit: metadata } of chain) {
    const tree = await client.projectsTree(commit);
    let before = new Map<string, string>();
    let after = before;
    if (tree !== parentTree) {
      before = files ?? await client.files(parentTree);
      after = await client.files(tree);
      files = after;
    }
    const committedAt = Date.parse(metadata?.committer?.date ?? "") / 1000;
    const applied = await applyCommit(env.DB, client, commit, parent, at, before, after, committedAt);
    if (applied === null) break;
    count += applied;
    parent = commit;
    parentTree = tree;
  }
  return count;
}

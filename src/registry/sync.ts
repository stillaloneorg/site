import { parse } from "yaml";
import { registryClient, repositoryFor } from "./github";
import { effectivePage, validatePageList, validateProject, type PageList, type ProjectFile } from "./validate";
import { validateBatch } from "../science/batch";
import { catchingUp } from "../desk/jobs";

type Client = Awaited<ReturnType<typeof registryClient>>;
type SyncEnv = { DB: D1Database; ENVIRONMENT: string; GITHUB_APP_KEY: string };
// A recheck can change the mirror without moving the cursor. Its final event stops overlapping runs from writing stale data.
const cursorGuard = `(SELECT "commit" FROM registry_cursor WHERE id = 1) IS ?
  AND NOT EXISTS (SELECT 1 FROM events WHERE kind = 'registry' AND id > ? AND action = 'rechecked')`;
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

// `recheck` holds the files at the cursor when a refused commit is applied late.
type Change = { paths: string[]; approval: Awaited<ReturnType<Client["approval"]>>; recheck?: Map<string, string> };

async function applyCommit(db: D1Database, client: Client, commit: string, guard: [string | null, number], at: number,
  before: Map<string, string>, after: Map<string, string>, { paths, approval, recheck }: Change) {
  const fields: D1PreparedStatement[] = [];
  const states: D1PreparedStatement[] = [];
  const decisions: D1PreparedStatement[] = [];
  const accepted: D1PreparedStatement[] = [];
  const projects = new Map<string, ProjectFile["kind"]>();
  const science: D1PreparedStatement[] = [];
  const scienceIds = new Map<string, Set<string>>();
  // A page list can belong to a project first accepted in this commit.
  paths.sort((a, b) => Number(projectPath.test(b)) - Number(projectPath.test(a)));

  function event(action: string, id: string | null, key: string, detail: object) {
    return db.prepare(`INSERT INTO events (at, kind, action, collection, ref, idem_key, detail)
      SELECT ?, 'registry', ?, ?, ?, ?, ? WHERE ${cursorGuard}
      AND NOT EXISTS (SELECT 1 FROM events WHERE kind = 'registry' AND idem_key = ?)`)
      .bind(at, action, id, commit, key, JSON.stringify(detail), ...guard, key);
  }

  for (const path of paths) {
    const project = projectPath.exec(path);
    const list = listPath.exec(path);
    const id = project?.[1] ?? list?.[1] ?? /^projects\/([a-z0-9-]+)\//.exec(path)?.[1] ?? null;
    const key = commit + ":" + path;
    const refuse = (reason: "not_approver" | "superseded" | "base_changed" | "invalid") =>
      decisions.push(event("refused", id, key + (recheck ? ":recheck:refused" : ":refused"), { path, reason }));

    if (!approval) {
      refuse("not_approver");
      continue;
    }
    const blob = after.get(path) ?? null;
    const last = await db.prepare("SELECT blob FROM registry_files WHERE path = ?").bind(path).first<string>("blob");
    if (!recheck && blob === last) continue;
    if ((before.get(path) ?? null) !== last) {
      refuse("base_changed");
      continue;
    }
    // A later commit replaced this version, perhaps restoring the mirror's own, which leaves no trace in the mirror.
    if (recheck && (recheck.get(path) ?? null) !== blob) {
      refuse("superseded");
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
        .bind(id, value.kind, value.state, JSON.stringify(value), commit, at, ...guard);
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
            .bind(id, blob, at, JSON.stringify([{ batch: value.batch, path: value.path, method }]), ...guard),
          db.prepare(`INSERT INTO science_parents (project, batch, parent, ref, status, units, usable, total, unit, domain)
            SELECT ?, ?, value ->> '$.ref', value ->> '$.ref', value ->> '$.status', value ->> '$.units',
              value ->> '$.usable', value ->> '$.total', value ->> '$.unit', value ->> '$.domain'
            FROM json_each(?) WHERE ${cursorGuard}`)
            .bind(id, value.batch, JSON.stringify(value.parents), ...guard),
          db.prepare(`INSERT INTO science_items (project, id, batch, parent, path, packet, audit, opened_at)
            SELECT ?, value ->> '$.id', ?, value ->> '$.parent', ?, value ->> '$.packet', value ->> '$.audit', ?
            FROM json_each(?) WHERE ${cursorGuard}`)
            .bind(id, value.batch, value.path, at, JSON.stringify(items), ...guard),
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
              scan, text, scan === "holder_link" ? result.value.holder_url : null, at, at, ...guard));
        }
        // A withdrawal is final: whatever the list says, its pages stay held with no scan.
        fields.push(db.prepare(`UPDATE units SET text_use = 'held', scan_use = iif(scan_use = 'shown', 'none', scan_use),
            scan_sha256 = NULL, scan_read_sha256 = NULL, scan_page_sha256 = NULL, scan_small_sha256 = NULL, changed_at = ?
          WHERE id IN (SELECT p.value FROM withdrawals w, json_each(w.pages) p WHERE w.document > ? AND w.document < ?)
            AND (text_use <> 'held' OR scan_use = 'shown') AND ${cursorGuard}`).bind(at, file + "/d", file + "/e", ...guard));
        // A cut document that now mixes held and other pages waits for a recut, which divides it (Fred HP2a). One with
        // a settled page stays as it is: no cut may move that page.
        fields.push(db.prepare(`INSERT INTO recuts (document, file, event)
          SELECT document, file, (SELECT max(id) FROM events) FROM units
          WHERE file = ? AND document <> file || '/d000' AND ${cursorGuard} GROUP BY document
          HAVING max(text_use = 'held') = 1 AND min(text_use = 'held') = 0 AND max(settled_at) IS NULL
          ON CONFLICT(document) DO NOTHING`).bind(file, ...guard));
        fields.push(db.prepare(`INSERT INTO files (id, collection, opened_at) SELECT ?, ?, ? WHERE ${cursorGuard}
          ON CONFLICT(id) DO UPDATE SET cut_at = NULL WHERE files.cut_at IS NOT NULL
            AND EXISTS (SELECT 1 FROM units WHERE document = excluded.id || '/d000')`).bind(file, id, at, ...guard));
      }
    }
    if (recheck) decisions.push(event("accepted", id, key + ":accepted", { path, ...approval }));
    accepted.push(db.prepare(`INSERT INTO registry_files (path, blob, "commit") SELECT ?, ?, ? WHERE ${cursorGuard}
      ON CONFLICT(path) DO UPDATE SET blob = excluded.blob, "commit" = excluded."commit"`)
      .bind(path, blob, commit, ...guard));
  }

  const finish = recheck ? event("rechecked", null, commit + ":approval:rechecked", {}) :
    db.prepare(`INSERT INTO registry_cursor (id, "commit", synced_at) SELECT 1, ?, ? WHERE ${cursorGuard}
      ON CONFLICT(id) DO UPDATE SET "commit" = excluded."commit", synced_at = excluded.synced_at`).bind(commit, at, ...guard);
  const results = await db.batch([...fields, ...states, ...science, ...decisions, ...accepted, finish]);
  return results[results.length - 1].meta.changes ? accepted.length : null;
}

async function recheckRefusal(db: D1Database, client: Client, cursor: string | null, lastEvent: number, at: number) {
  // Only refusals already present at the start of this tick. Rotate so a direct push cannot block a merge.
  const { results } = await db.prepare(`SELECT ref, json_group_array(detail ->> '$.path') AS paths
    FROM events e WHERE kind = 'registry' AND action = 'refused' AND id <= ? AND at >= ?
      AND detail ->> '$.reason' = 'not_approver'
      AND NOT EXISTS (SELECT 1 FROM events WHERE kind = 'registry' AND idem_key = e.ref || ':approval:rechecked')
    GROUP BY ref ORDER BY min(id)`).bind(lastEvent, at - 14 * 86400).all<{ ref: string; paths: string }>();
  if (!results.length) return 0;
  const { ref, paths } = results[Math.floor(at / 60) % results.length];
  const approval = await client.approval(ref);
  if (!approval) return 0;
  const parent = await client.firstParent(ref);
  const before = parent === null ? new Map<string, string>() : await client.files(await client.projectsTree(parent));
  const after = await client.files(await client.projectsTree(ref));
  const current = cursor === null ? new Map<string, string>() : await client.filesAt(cursor);
  return await applyCommit(db, client, ref, [cursor, lastEvent], at, before, after,
    { paths: JSON.parse(paths), approval, recheck: current }) ?? 0;
}

export async function syncRegistry(env: SyncEnv, at: number, fetchFn = fetch): Promise<number> {
  const client = await registryClient(env, { repository: repositoryFor(env.ENVIRONMENT), folder: "projects" }, fetchFn);
  const head = await client.head();
  const cursor = await env.DB.prepare(`SELECT "commit", coalesce((SELECT max(id) FROM events), 0) AS lastEvent
    FROM registry_cursor WHERE id = 1`).first<{ commit: string | null; lastEvent: number }>();
  let parent = cursor?.commit ?? null;
  const lastEvent = cursor?.lastEvent ?? 0;
  const chain = parent === head ? [] : await firstParents(client, parent, head);
  let parentTree = !chain.length || parent === null ? null : await client.projectsTree(parent);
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
    const paths = [...new Set([...before.keys(), ...after.keys()])].filter(path => before.get(path) !== after.get(path));
    const approval = paths.length ? await client.approval(commit) : null;
    const committedAt = Date.parse(metadata?.committer?.date ?? "") / 1000;
    // A commit date in the future (wrong clock, direct push) must not hold the sync for longer than ten minutes.
    if (approval === undefined && Math.abs(at - committedAt) < 600) break;
    const applied = await applyCommit(env.DB, client, commit, [parent, lastEvent], at, before, after, { paths, approval });
    if (applied === null) break;
    count += applied;
    parent = commit;
    parentTree = tree;
  }
  // The mirror is behind the head it read: the run is ok, but nothing may be published from it (runJob keeps this note).
  if (parent !== head) await env.DB.prepare("UPDATE job_runs SET note = ? WHERE job = 'registry'").bind(catchingUp).run();
  // A recheck that fails (a commit GitHub no longer serves) must not fail the mirror; it is retried on a later tick.
  const rechecked = await recheckRefusal(env.DB, client, parent, lastEvent, at).catch(error => {
    console.error("registry recheck failed", error instanceof Error ? error.message : String(error));
    return 0;
  });
  return count + rechecked;
}

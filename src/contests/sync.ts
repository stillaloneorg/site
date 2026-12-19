import { acceptance } from "../desk/accept";
import { write } from "../desk/write";
import { firstParents } from "../registry/sync";
import { contestClient, contestRepositoryFor } from "./github";
import { validateBatch, validateEntry, validateRelations, validateRound, validateTransition,
  type Entry, type Kit, type Observation, type Round } from "./validate";

type Environment = { DB: D1Database; ENVIRONMENT: string; GITHUB_APP_KEY: string };
type Client = Awaited<ReturnType<typeof contestClient>>;
type Project = { id: string; state: string; data: string };
type SavedRound = { project: string; round: number; data: string; commit: string; imported_at: number; refused: string | null };
type Cursor = { commit: string | null; newest_updated_at: string | null; observed_at: number | null; kits: string | null };
const roundPath = /^rounds\/([a-z0-9]+(?:-[a-z0-9]+)*)\/round-(\d{3,})\.json$/;
const entryPath = /^rounds\/([a-z0-9]+(?:-[a-z0-9]+)*)\/entries\/([1-9]\d*)\.json$/;
const batchPath = /^rounds\/([a-z0-9]+(?:-[a-z0-9]+)*)\/checking\/batch-(\d{3,})\.json$/;
const utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: false });
const roundKey = (project: string, round: number) => `${project}:${round}`;
function valid(value: unknown): asserts value { if (!value) throw new Error("contest_invalid"); }
function json(bytes: Uint8Array): unknown {
  try { return JSON.parse(utf8.decode(bytes)); } catch { throw new Error("contest_invalid"); }
}
async function sha256(bytes: Uint8Array) {
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))]
    .map(byte => byte.toString(16).padStart(2, "0")).join("");
}

async function roundKit(client: Client, round: Round) {
  const manifest = await client.file(round.kit_commit, `kits/${round.kit}/MANIFEST`);
  valid(await sha256(manifest) === round.kit_sha256);
  let text: string;
  try { text = utf8.decode(manifest); } catch { throw new Error("contest_invalid"); }
  const files = new Map<string, string>();
  for (const line of text.trimEnd().split("\n")) {
    const match = /^([a-f0-9]{64})  ([a-zA-Z0-9_./-]+)$/.exec(line);
    valid(match && !files.has(match[2]));
    files.set(match[2], match[1]);
  }
  const bytes = await client.file(round.kit_commit, `kits/${round.kit}/kit.json`);
  valid(await sha256(bytes) === files.get("kit.json"));
  const kit = json(bytes) as Kit;
  valid(kit && typeof kit === "object" && !Array.isArray(kit) && kit.kit === round.kit);
  const incumbent = files.get("incumbent/detect.py");
  valid(incumbent);
  return { kit, incumbent };
}

async function entriesFor(db: D1Database, project: string) {
  const { results } = await db.prepare("SELECT pr, data FROM contest_entries WHERE project = ?").bind(project)
    .all<{ pr: number; data: string }>();
  return new Map(results.map(row => [row.pr, JSON.parse(row.data) as Entry]));
}

async function importCommit(db: D1Database, client: Client, commit: string, at: number,
  before: Map<string, string>, after: Map<string, string>, projects: Map<string, Project>, rounds: Map<string, SavedRound>) {
  const paths = [...new Set([...before.keys(), ...after.keys()])].filter(path =>
    before.get(path) !== after.get(path) && (roundPath.test(path) || entryPath.test(path) || batchPath.test(path)));
  // A round may refer to entries and earlier rounds in the same commit.
  paths.sort((a, b) => Number(roundPath.test(a)) - Number(roundPath.test(b)) || a.localeCompare(b));
  const approved = paths.length ? await client.approval(commit) : null;
  const statements: D1PreparedStatement[] = [];
  const pendingEntries = new Map<string, Map<number, Entry>>();
  const acceptedRounds: SavedRound[] = [];
  let refused = false, changed = 0;
  for (const path of paths) {
    const roundMatch = roundPath.exec(path), entryMatch = entryPath.exec(path), batchMatch = batchPath.exec(path);
    const match = (roundMatch ?? entryMatch ?? batchMatch)!;
    const project = projects.get(match[1]), number = Number(match[2]);
    try {
      valid(approved && project && Number.isSafeInteger(number) && number > 0 && after.has(path));
      const value = json(await client.blob(after.get(path)!));
      if (entryMatch) {
        const entry = validateEntry(value, number);
        const pending = pendingEntries.get(project.id) ?? new Map<number, Entry>();
        pending.set(number, entry); pendingEntries.set(project.id, pending);
        statements.push(db.prepare(`INSERT INTO contest_entries (project, pr, data, "commit") VALUES (?, ?, ?, ?)
          ON CONFLICT(project, pr) DO UPDATE SET data = excluded.data, "commit" = excluded."commit"`)
          .bind(project.id, number, JSON.stringify(entry), commit));
      } else if (batchMatch) {
        const batch = validateBatch(value);
        statements.push(db.prepare(`INSERT INTO contest_batches (project, batch, data, "commit") VALUES (?, ?, ?, ?)
          ON CONFLICT(project, batch) DO UPDATE SET data = excluded.data, "commit" = excluded."commit"`)
          .bind(project.id, number, JSON.stringify(batch), commit));
      } else {
        const round = validateRound(value, project.id, number);
        const saved = rounds.get(roundKey(project.id, number));
        const previous = saved ? JSON.parse(saved.data) as Round : null;
        validateTransition(round, previous, saved?.commit ?? null);
        const current = Math.max(number, ...[...rounds.values()].filter(r => r.project === project.id).map(r => r.round),
          ...[...after.keys()].map(p => roundPath.exec(p)).filter(m => m?.[1] === project.id).map(m => Number(m![2])));
        if (project.state === "open" && number === current) {
          valid(round.kit_sha256 === JSON.parse(project.data).kit?.sha256);
        }
        const { kit, incumbent } = await roundKit(client, round);
        const entries = await entriesFor(db, project.id);
        for (const [pr, entry] of pendingEntries.get(project.id) ?? []) entries.set(pr, entry);
        const prior = rounds.get(roundKey(project.id, number - 1));
        const start = number === 1 ? null : prior ? Date.parse((JSON.parse(prior.data) as Round).close!) / 1000 : NaN;
        valid(number === 1 || Number.isFinite(start) && start! < Date.parse(round.close!) / 1000);
        const observations = ["announced", "open"].includes(round.phase) ? [] :
          (await db.prepare("SELECT * FROM contest_heads ORDER BY observed_at, id").all<Observation>()).results;
        validateRelations(round, kit, incumbent, entries, observations, start);
        statements.push(db.prepare(`INSERT INTO contest_kits (project, kit_commit, data) VALUES (?, ?, ?)
          ON CONFLICT(project, kit_commit) DO UPDATE SET data = excluded.data`)
          .bind(project.id, round.kit_commit, JSON.stringify(kit)));
        const data = JSON.stringify(round);
        statements.push(db.prepare(`INSERT INTO contest_rounds (project, round, phase, close, kit_sha256, data, "commit", imported_at, refused)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL) ON CONFLICT(project, round) DO UPDATE SET phase = excluded.phase,
          close = excluded.close, kit_sha256 = excluded.kit_sha256, data = excluded.data, "commit" = excluded."commit",
          imported_at = excluded.imported_at, refused = NULL`)
          .bind(project.id, number, round.phase, round.close === null ? null : Date.parse(round.close) / 1000,
            round.kit_sha256, data, commit, at));
        const accepted = { project: project.id, round: number, data, commit, imported_at: at, refused: null };
        acceptedRounds.push(accepted); rounds.set(roundKey(project.id, number), accepted);
      }
      changed++;
    } catch (error) {
      if (!(error instanceof Error) || error.message !== "contest_invalid") throw error;
      refused = true;
      if (roundMatch && Number.isSafeInteger(number) && number > 0) {
        statements.push(db.prepare("UPDATE contest_rounds SET refused = 'contest_invalid' WHERE project = ? AND round = ?")
          .bind(match[1], number));
        const saved = rounds.get(roundKey(match[1], number));
        if (saved) rounds.set(roundKey(match[1], number), { ...saved, refused: "contest_invalid" });
      }
    }
  }
  // Even a refused version is visited only once; the last valid data remains available.
  statements.push(db.prepare(`INSERT INTO contest_cursor (id, "commit") VALUES (1, ?)
    ON CONFLICT(id) DO UPDATE SET "commit" = excluded."commit"`).bind(commit));
  await db.batch(statements);
  return { changed, refused, acceptedRounds };
}

async function receipts(db: D1Database, client: Client, rounds: Map<string, SavedRound>, projects: Map<string, Project>,
  cursor: Cursor | null, clock: () => number) {
  const latest = new Map<string, Round>();
  for (const saved of rounds.values()) {
    if (!latest.has(saved.project) || latest.get(saved.project)!.round < saved.round) latest.set(saved.project, JSON.parse(saved.data));
  }
  // Poll while an open project has a mirrored round; the freeze's window decides which round a head belongs to.
  const active = [...latest.values()].filter(r => projects.get(r.project)?.state === "open");
  if (!active.length) return 0;
  const { results } = await db.prepare(`SELECT h.* FROM contest_heads h
    WHERE h.id = (SELECT last.id FROM contest_heads last WHERE last.pr = h.pr ORDER BY last.observed_at DESC, last.id DESC LIMIT 1)`)
    .all<Observation>();
  const heads = new Map(results.map(row => [row.pr, row]));
  const seen = new Set<number>();
  // A head classified under another set of project and kit pairs is stale: a new set reads and classifies every pull request again.
  const kits = JSON.stringify([...new Set(active.map(r => `${r.project}:${r.kit}`))].sort());
  const reread = cursor?.kits !== kits;
  let newest = reread ? null : cursor!.newest_updated_at;
  const threshold = newest === null ? -Infinity : Date.parse(newest) - 300_000;
  const started = Math.floor(clock() / 1000);
  let observed = started, count = 0;
  for (let page = 1; ; page++) {
    const response = await client.pulls(page);
    observed = Math.floor(clock() / 1000);
    const statements: D1PreparedStatement[] = [];
    let stop = false;
    const items = response.items.filter(pull => {
      if (Date.parse(pull.updated_at) < threshold) { stop = true; return false; }
      return true;
    }).sort((a, b) => a.number - b.number);
    for (const pull of items) {
      if (seen.has(pull.number)) continue;
      seen.add(pull.number);
      if (newest === null || Date.parse(pull.updated_at) > Date.parse(newest)) newest = pull.updated_at;
      statements.push(db.prepare(`INSERT INTO contest_authors (author_id, login, seen_at) VALUES (?, ?, ?)
        ON CONFLICT(author_id) DO UPDATE SET login = excluded.login, seen_at = excluded.seen_at`)
        .bind(pull.user.id, pull.user.login, observed));
      const last = heads.get(pull.number);
      const state = pull.merged_at !== null ? "merged" : pull.state;
      const baseAllowed = pull.base.ref === "main" && pull.base.repo.full_name === client.repository;
      const unchanged = last && last.head === pull.head.sha && last.base === pull.base.sha && last.state === state;
      if (!reread && unchanged && (baseAllowed ? last.project !== null : last.project === null)) continue;
      let project = last?.project ?? null, kit = last?.kit ?? null;
      // A branch can return to main at the same base SHA; an ineligible observation has no saved path.
      if (reread || !last || last.head !== pull.head.sha || last.base !== pull.base.sha || baseAllowed && last.project === null) {
        const files = await client.compare(pull.base.sha, pull.head.sha);
        const eligible = baseAllowed && files.length === 1 ? active.find(r => files[0] === `entries/${r.kit}/detect.py`) : undefined;
        project = eligible?.project ?? null; kit = eligible?.kit ?? null;
      } else if (!baseAllowed) { project = null; kit = null; }
      if (unchanged && project === last.project && kit === last.kit) continue;
      const closed = pull.closed_at === null ? null : Math.floor(Date.parse(pull.closed_at) / 1000);
      statements.push(db.prepare(`INSERT INTO contest_heads (pr, head, base, state, closed_at, project, kit, author_id, observed_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(pull.number, pull.head.sha, pull.base.sha, state, closed, project, kit, pull.user.id, observed));
      statements.push(db.prepare(`INSERT INTO contest_prs (pr, project, author_id) VALUES (?, ?, ?)
        ON CONFLICT(pr) DO UPDATE SET project = coalesce(excluded.project, contest_prs.project), author_id = excluded.author_id`)
        .bind(pull.number, project, pull.user.id));
      count++;
    }
    if (statements.length) await db.batch(statements);
    if (stop || !response.next) break;
  }
  await db.prepare(`INSERT INTO contest_cursor (id, pulls_started_at, pulls_seen_at, newest_updated_at, kits) VALUES (1, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET pulls_started_at = excluded.pulls_started_at, pulls_seen_at = excluded.pulls_seen_at,
    newest_updated_at = excluded.newest_updated_at, kits = excluded.kits`).bind(started, observed, newest, kits).run();
  return count;
}

async function roundEvents(db: D1Database, saved: SavedRound, at: number) {
  const round = JSON.parse(saved.data) as Round;
  if (round.phase === "announced") return;
  const key = `contest:${round.project}:${round.round}`;
  async function event(kind: "round" | "work", action: string, suffix: string, ref: string, detail: object) {
    await write(db, kind, key + ":" + suffix, [db.prepare(`
      INSERT INTO events (at, kind, action, collection, ref, idem_key, detail)
      VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id, at`)
      .bind(at, kind, action, round.project, ref, key + ":" + suffix, JSON.stringify(detail))]);
  }
  const detail = { project: round.project, round: round.round };
  await event("round", "opened", "opened", saved.commit, detail);
  if (round.phase === "open") return;
  const entries = round.admitted_count ? await entriesFor(db, round.project) : new Map<number, Entry>();
  for (const item of round.received.filter(r => r.outcome === "admitted")) {
    const programHash = entries.get(item.pr)?.revisions.find(r => r.revision === item.revision)?.entry_sha256;
    valid(programHash && acceptance("contest", { kind: "work", action: "contest", programHash }) === "now");
    await event("work", "contest", `${item.pr}:${item.revision}`, item.revision,
      { programHash, ...detail, pr: item.pr, author_id: item.author_id });
  }
  await event("round", "frozen", "frozen", saved.commit, detail);
  if (round.phase === "scored" || round.phase === "empty") {
    await event("round", "published", "published", round.earlier[0] ?? saved.commit, detail);
    if (round.earlier.length) for (const commit of [...round.earlier.slice(1), saved.commit]) {
      await event("round", "corrected", "corrected:" + commit, commit, detail);
    }
  }
}

export async function syncContests(env: Environment, at: number, fetchFn = fetch, clock = Date.now): Promise<number> {
  try {
    const { results } = await env.DB.prepare(`SELECT id, state, data FROM projects
      WHERE kind = 'contest' AND state IN ('approved', 'open', 'paused')`).all<Project>();
    if (!results.length || contestRepositoryFor(env.ENVIRONMENT) === null) return 0;
    const projects = new Map(results.map(row => [row.id, row]));
    const client = await contestClient(env, fetchFn), head = await client.head();
    const cursor = await env.DB.prepare('SELECT "commit", newest_updated_at, observed_at, kits FROM contest_cursor WHERE id = 1').first<Cursor>();
    const saved = await env.DB.prepare(`SELECT r.project, r.round, r.data, r."commit", r.imported_at, r.refused FROM contest_rounds r
      JOIN projects p ON p.id = r.project WHERE p.kind = 'contest' AND p.state IN ('approved', 'open', 'paused')`).all<SavedRound>();
    const rounds = new Map(saved.results.map(row => [roundKey(row.project, row.round), row]));
    const imported: SavedRound[] = [];
    let changed = 0, refused = false, parent = cursor?.commit ?? null;
    if (parent !== head) {
      const chain = await firstParents(client, parent, head);
      let parentTree = parent === null ? null : await client.projectsTree(parent);
      let files: Map<string, string> | undefined;
      for (const { sha: commit } of chain) {
        const tree = await client.projectsTree(commit);
        let before = new Map<string, string>(), after = before;
        if (tree !== parentTree) {
          before = files ?? await client.files(parentTree); after = await client.files(tree); files = after;
        }
        const applied = await importCommit(env.DB, client, commit, at, before, after, projects, rounds);
        changed += applied.changed; refused ||= applied.refused; imported.push(...applied.acceptedRounds);
        parent = commit; parentTree = tree;
      }
    }
    changed += await receipts(env.DB, client, rounds, projects, cursor, clock);
    // Recover interrupted imports since the last successful run, including imports at the same time.
    const recovery = [...rounds.values()].filter(round => cursor?.observed_at == null || round.imported_at >= cursor.observed_at);
    const eventRounds = new Map([...imported, ...recovery].map(round =>
      [roundKey(round.project, round.round) + ":" + round.commit, round]));
    for (const round of eventRounds.values()) await roundEvents(env.DB, round, at);
    if (refused) throw new Error("contest_invalid");
    await env.DB.prepare(`INSERT INTO contest_cursor (id, observed_at) VALUES (1, ?)
      ON CONFLICT(id) DO UPDATE SET observed_at = excluded.observed_at`).bind(at).run();
    return changed;
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "contest_invalid") throw new Error("contest_invalid");
    if (message === "Registry gap exceeds 250 commits") throw new Error("contest_gap");
    throw new Error("contest_github");
  }
}

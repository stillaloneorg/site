import { archiveClient, archiveFor, mergeVerified, signOff, type ArchiveFile } from "../desk/publication";
import { registryClient, repositoryFor } from "../registry/github";
import type { ScienceBatch, ScienceFrame } from "./batch";
import { afterFourth, afterThird, afterTwo } from "./rule";

type Environment = {
  DB: D1Database; SCANS: R2Bucket; ENVIRONMENT: string; GITHUB_APP_KEY: string; PUBLICATION_PAUSED?: string;
};
type Batch = {
  project: string; batch: string; path: "text" | "signal"; blob: string; method: string; accepted_at: number;
  branch: string | null; files: string | null; pr: number | null; head: string | null; pub_state: string | null; opened_at: number | null;
  checked_at: number | null;
};
type Item = {
  id: string; audit: number; a_event: number | null; b_event: number | null; c_event: number | null; d_event: number | null;
  final: string; lead: number; closed_event: number;
};
type Evidence = { quotes: string[] } | { tests: Record<string, string> };
type Check = { owner: string; family: string; model: string; effort: string | null; class: string; reason: string; evidence: Evidence };
type Event = {
  id: number; kind: string; action: string; person: string; family: string; model: string; detail: string;
  handle: string | null; deleted_at: number | null; project_account: number | null;
};
type Files = Record<string, { blob: string; sha256: string }>;
const encoder = new TextEncoder();

async function digest(algorithm: "SHA-1" | "SHA-256", bytes: Uint8Array) {
  return [...new Uint8Array(await crypto.subtle.digest(algorithm, bytes))].map(b => b.toString(16).padStart(2, "0")).join("");
}
async function fileIds(bytes: Uint8Array) {
  const header = encoder.encode(`blob ${bytes.length}\0`), object = new Uint8Array(header.length + bytes.length);
  object.set(header); object.set(bytes, header.length);
  return { blob: await digest("SHA-1", object), sha256: await digest("SHA-256", bytes) };
}

async function results(db: D1Database, batch: Batch): Promise<Uint8Array> {
  // rowid preserves intake order for local references; the exported item list is sorted by id.
  const { results: items } = await db.prepare(`SELECT id, audit, a_event, b_event, c_event, d_event,
    final, lead, closed_event FROM science_items WHERE project = ? AND batch = ? ORDER BY rowid`)
    .bind(batch.project, batch.batch).all<Item>();
  const { results: events } = await db.prepare(`SELECT e.id, e.kind, e.action, e.person, e.family, e.model, e.detail,
    p.handle, p.deleted_at, p.project AS project_account FROM science_items i
    JOIN events e ON e.id IN (i.a_event, i.b_event, i.c_event, i.d_event, i.closed_event)
    LEFT JOIN people p ON p.id = e.person WHERE i.project = ? AND i.batch = ?`)
    .bind(batch.project, batch.batch).all<Event>();
  const byId = new Map(events.map(event => [event.id, event]));
  // One number per account for both roles, so the archive can check that a deciding person owns
  // none of the item's checks (invariant 4, design D-9): owner-N and person-N are the same account (F2).
  const numbers = new Map<string, number>(), contributors = new Set<string>();
  function reference(event: Event, prefix: "owner-" | "person-") {
    if (!event.person || event.project_account === null || (event.deleted_at === null && !event.handle)) throw new Error("science evidence missing");
    if (!numbers.has(event.person)) numbers.set(event.person, numbers.size + 1);
    if (event.project_account === 0) contributors.add(event.deleted_at !== null ? "former volunteer" : event.handle!);
    return prefix + numbers.get(event.person)!;
  }
  function check(id: number | null): Check {
    const event = id === null ? undefined : byId.get(id);
    if (!event || event.kind !== "work" || event.action !== "check" || !event.family || !event.model) throw new Error("science evidence missing");
    const detail = JSON.parse(event.detail) as { class: string; reason: string; effort: string | null;
      evidence: { quotes?: string[]; tests?: Record<string, string> } };
    // Allow-list the public answer. Never copy event detail wholesale (or any agent/account id).
    const evidence: Evidence = batch.path === "text" ? { quotes: detail.evidence.quotes! }
      : { tests: Object.fromEntries(Object.entries(detail.evidence.tests!).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)) };
    return { owner: reference(event, "owner-"), family: event.family, model: event.model,
      effort: detail.effort ?? null, class: detail.class, reason: detail.reason, evidence };
  }
  const exported = items.map(item => {
    const A = check(item.a_event), B = check(item.b_event);
    const needsThird = afterTwo(A.class, B.class, item.audit === 1) === "third";
    const C = needsThird ? check(item.c_event) : undefined;
    const compared = C ? afterThird(A.class, B.class, C.class, item.audit === 1).outcome : "closed";
    const D = compared === "fourth" ? check(item.d_event) : undefined;
    const outcome = D ? afterFourth(D.class).outcome : compared;
    const event = byId.get(item.closed_event);
    let decision;
    if (outcome === "person") {
      if (!event || !((event.kind === "decision" && event.action === "science_decided")
        || (event.kind === "items" && event.action === "science_more_evidence"))) throw new Error("science evidence missing");
      const detail = JSON.parse(event.detail) as { choice: string; reason: string; final: string; lead: boolean };
      decision = { person: reference(event, "person-"), choice: detail.choice, reason: detail.reason,
        final: detail.final, lead: detail.lead };
    }
    return { id: item.id, A, B, ...(C ? { C } : {}), ...(D ? { D } : {}), outcome, audit: item.audit === 1,
      ...(decision ? { decision } : {}), final: item.final, lead: item.lead === 1 };
  });
  exported.sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  // JSON is a YAML subset; explicit construction fixes key order, escaping and LF endings.
  return encoder.encode(JSON.stringify({ project: batch.project, batch: batch.batch, items: exported,
    contributors: [...contributors].sort() }, null, 2) + "\n");
}

async function matches(github: Awaited<ReturnType<typeof archiveClient>>, commit: string, folder: string, files: Files) {
  const landed = await github.landedFiles(commit, folder);
  if (!landed) return false;
  const hasFrames = Object.keys(files).some(path => path.startsWith(folder + "/frames/"));
  if (hasFrames) {
    const frames = await github.landedFiles(commit, folder + "/frames");
    if (!frames) return false;
    delete landed[folder + "/frames"];
    Object.assign(landed, frames);
  }
  return Object.keys(landed).length === Object.keys(files).length
    && Object.keys(files).every(path => landed[path]?.blob === files[path].blob);
}

// Science's own GitHub requests per tick, beside the document job: idle 0; otherwise
// one archive token, shared by up to 10 live batches and one creation. Each live
// batch costs one PR read; a merged one adds a commit and four tree levels (5),
// plus another commit and five tree levels (6) when it has frames. Thus one waiting
// batch costs 3 total with its verifier read, one merged text batch 7, and one
// merged signal batch 13.
// Uploading adds a registry token + input blob read (2), <=20 binary blob writes,
// then main ref, main commit, tree, commit, ref, PR (6 calls, 4 writes) when complete.
// Recovery adds a PR lookup and, without a stored head, a branch lookup; a recovered
// ref is checked with the same 5/11 landed-file reads before opening its PR.
// Each waiting batch adds one workflow-runs read per tick; once verified, compare
// and merge add two calls. The pause and the one-merge budget skip those reads.
// A batch is ready when none of its items is open or closed without a final. Both tests are
// seeks of science_items_batch, so a tick reads a few rows a batch, never the project's items (F3).
export const scienceNextSql = `SELECT b.* FROM science_batches b
  WHERE (b.pub_state IS NULL OR b.pub_state = 'uploading')
    AND NOT EXISTS (SELECT 1 FROM science_items i WHERE i.project = b.project AND i.batch = b.batch
      AND i.state IN ('a', 'b', 'c', 'd', 'person'))
    AND NOT EXISTS (SELECT 1 FROM science_items i WHERE i.project = b.project AND i.batch = b.batch
      AND i.state = 'closed' AND i.final IS NULL)
  ORDER BY CASE WHEN b.pub_state = 'uploading' THEN 0 ELSE 1 END, b.accepted_at, b.project, b.batch LIMIT 1`;
export async function publishScience(env: Environment, at: number, fetchFn = fetch): Promise<number> {
  try {
    const db = env.DB, repository = archiveFor(env.ENVIRONMENT), paused = !!env.PUBLICATION_PAUSED;
    // Rotate as the document job does: the least recently inspected first, so ten pull requests
    // that stay open never hide an eleventh (F13).
    const { results: live } = await db.prepare(`SELECT * FROM science_batches
      WHERE pub_state = 'open' ORDER BY checked_at NULLS FIRST, accepted_at, project, batch LIMIT 10`).all<Batch>();
    const next = paused ? null : await db.prepare(scienceNextSql).first<Batch>();
    if (!live.length && !next) return 0;
    let client: ReturnType<typeof archiveClient> | undefined;
    const github = () => client ??= archiveClient(env, fetchFn);
    let changed = 0, mergeUsed = false;
    async function state(batch: Batch, value: "closed" | "published", head = batch.head) {
      const updated = await db.prepare(`UPDATE science_batches SET pub_state = ?, published_at = ?, head = ?
        WHERE project = ? AND batch = ? AND pub_state = 'open' AND head = ?`)
        .bind(value, value === "published" ? at : null, head, batch.project, batch.batch, batch.head).run();
      changed += updated.meta.changes;
    }
    async function inspect(batch: Batch) {
      await db.prepare("UPDATE science_batches SET checked_at = ? WHERE project = ? AND batch = ?").bind(at, batch.project, batch.batch).run();
      const api = await github(), pull = await api.getPull(batch.pr!);
      if (!pull.merged) {
        if (pull.state === "closed") await state(batch, "closed");
        else if (!paused && !mergeUsed) await mergeVerified(api, repository, pull, {
          pr: batch.pr!, head: batch.head, branch: batch.branch, opened_at: batch.opened_at!,
          get files() { return JSON.parse(batch.files!) as Files; },
        }, at, `Publish science/${batch.project}/${batch.batch} (#${batch.pr})`, used => { mergeUsed = used; });
        return;
      }
      if (pull.head.sha !== batch.head || pull.head.ref !== batch.branch || pull.head.repo !== repository
        || pull.base.repo.full_name !== repository || pull.base.ref !== "main") { await state(batch, "closed"); return; }
      if (!await matches(api, pull.merge_commit_sha!, `science/${batch.project}/${batch.batch}`, JSON.parse(batch.files!))) {
        await state(batch, "closed"); return;
      }
      // The project page uses head for its record links after published_at is set.
      await state(batch, "published", pull.merge_commit_sha);
    }
    // Confirm landed work even when opening new pull requests is paused.
    let firstError: unknown;
    for (const batch of live) {
      try { await inspect(batch); } catch (error) { firstError ??= error; }
    }
    if (next) {
      const branch = `science/${next.project}/${next.batch}`, folder = branch + "/";
      const method = JSON.parse(next.method) as Pick<ScienceBatch, "source">;
      if (next.path === "signal" && method.source.copy !== true) return changed;
      const claimed = await db.prepare(`UPDATE science_batches SET branch = ?, pub_state = 'uploading', files = coalesce(files, '{}')
        WHERE project = ? AND batch = ? AND (pub_state IS NULL OR pub_state = 'uploading')`)
        .bind(branch, next.project, next.batch).run();
      if (claimed.meta.changes) {
        const api = await github();
        const files: Files = JSON.parse(next.files ?? "{}");
        const title = `Science: ${next.project} ${next.batch}`;
        const body = `Verify: \`node scripts/verify-science.ts ${branch}\`\n\nAccepted science batch and independent checks.`;
        async function opened(pull: { pr: number; head: string }) {
          if (next!.head && pull.head !== next!.head) {
            await db.prepare("UPDATE science_batches SET pub_state = 'closed' WHERE project = ? AND batch = ? AND pub_state = 'uploading'")
              .bind(next!.project, next!.batch).run();
            changed++; return;
          }
          await db.prepare(`UPDATE science_batches SET pr = ?, head = ?, pub_state = 'open', opened_at = ?
            WHERE project = ? AND batch = ? AND pub_state = 'uploading'`)
            .bind(pull.pr, pull.head, at, next!.project, next!.batch).run();
          next!.opened_at = at;
          changed++;
        }
        // A stored branch may have reached GitHub before a response or D1 write was lost.
        if (next.pub_state === "uploading") {
          const found = await api.find(branch, next.accepted_at);
          if (found) {
            if (!next.head) throw new Error("science publication failed");
            await opened(found);
            if (found.head === next.head) await inspect({ ...next, branch, pr: found.pr, pub_state: "open" });
            if (firstError) throw firstError;
            return changed;
          }
        }
        let head = next.head;
        if (!head) {
          // Intake keeps the immutable Git blob id, not the input's original bytes.
          const input = await (await registryClient(env, { repository: repositoryFor(env.ENVIRONMENT), folder: "projects" }, fetchFn)).blob(next.blob);
          const output = await results(db, next);
          const contents: ArchiveFile[] = [{ path: folder + "batch.yaml", bytes: input }, { path: folder + "results.yaml", bytes: output }];
          for (const entry of contents) if ("bytes" in entry) files[entry.path] = await fileIds(entry.bytes);
          const { results: packets } = await db.prepare("SELECT packet FROM science_items WHERE project = ? AND batch = ? ORDER BY rowid")
            .bind(next.project, next.batch).all<{ packet: string }>();
          const frames = next.path === "signal" ? [...new Set(packets.flatMap(row =>
            (JSON.parse(row.packet) as { frames: ScienceFrame[] }).frames.map(frame => frame.sha256)))].sort() : [];
          let uploaded = 0;
          for (const sha256 of frames) {
            if (Object.keys(files).some(path => path.startsWith(folder + "frames/" + sha256 + "."))) continue;
            if (uploaded === 20) break;
            const object = await env.SCANS.get(`science/${next.project}/${sha256}`);
            if (!object) throw new Error("science frame missing");
            const bytes = new Uint8Array(await object.arrayBuffer());
            if (await digest("SHA-256", bytes) !== sha256) throw new Error("science frame hash differs");
            const type = object.httpMetadata?.contentType;
            const ext = type === "image/png" ? "png" : type === "image/jpeg" ? "jpg" : type === "image/webp" ? "webp" : null;
            if (ext === null) throw new Error("science frame type unsupported");
            const ids = await fileIds(bytes), blob = await api.blob(bytes);
            if (blob !== ids.blob) throw new Error("science frame hash differs");
            files[folder + "frames/" + sha256 + "." + ext] = ids;
            // Persist each successful blob; a failed later upload never repeats earlier ones.
            await db.prepare("UPDATE science_batches SET files = ? WHERE project = ? AND batch = ? AND pub_state = 'uploading'")
              .bind(JSON.stringify(files), next.project, next.batch).run();
            uploaded++;
          }
          if (frames.some(sha => !Object.keys(files).some(path => path.startsWith(folder + "frames/" + sha + ".")))) {
            if (firstError) throw firstError;
            return changed + 1;
          }
          contents.push(...Object.keys(files).filter(path => path.startsWith(folder + "frames/")).sort().map(path => ({ path, blob: files[path].blob })));
          await db.prepare("UPDATE science_batches SET files = ? WHERE project = ? AND batch = ? AND pub_state = 'uploading'")
            .bind(JSON.stringify(files), next.project, next.batch).run();
          // Recover a ref created before an interruption without rewriting that branch.
          head = next.pub_state === "uploading" ? await api.ref(branch, true) : null;
          if (head && !await matches(api, head, branch, files)) throw new Error("science publication failed");
          head ??= await api.createCommit(contents, branch, `${title}\n\n${signOff}`);
          await db.prepare("UPDATE science_batches SET head = ? WHERE project = ? AND batch = ? AND pub_state = 'uploading'")
            .bind(head, next.project, next.batch).run();
        }
        next.head = head;
        await opened(await api.openPull(branch, head, next.accepted_at, title, body));
      }
    }
    if (firstError) throw firstError;
    return changed;
  } catch (error) {
    // runJob persists this message; no database, R2 or GitHub body may reach it.
    const message = error instanceof Error ? error.message : "";
    throw new Error(/^(Archive GitHub HTTP [1-5][0-9]{2}|Archive GitHub reply|Verify archive failed|Verify archive missing|Archive head moved|Registry GitHub HTTP [1-5][0-9]{2}|Invalid installation token response|Missing installation token|Invalid GitHub blob|rate limited|unknown environment|science (evidence missing|frame missing|frame hash differs|frame type unsupported))$/.test(message)
      ? message : "science publication failed");
  }
}

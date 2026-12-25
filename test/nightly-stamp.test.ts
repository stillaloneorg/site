/// <reference types="vite/client" />

import { createExecutionContext, createScheduledController, waitOnExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { afterEach, expect, it, vi } from "vitest";
import worker from "../src/index";
import { hash } from "../src/accounts/session";
import { runJob } from "../src/desk/jobs";
import { mirrorStamps, stampState } from "../src/desk/stamps";
import { FakeArchive } from "./archive-github-fake";
import { db, rows } from "./desk-fixtures";
import { registryEnv } from "./registry-github-fake";

const bindings = env as Cloudflare.StagingEnv;
const at = Date.parse("2026-12-04T12:00:00Z") / 1000;
const hour = 3600, root = "br/br-test/INVENTED.0.0.2/", document = "br-test/INVENTED.0.0.2/d001";
const fixtures = import.meta.glob<string>("./fixtures/proofs/*", {
  query: "?raw", import: "default", eager: true,
});
const fixture = (name: string) => fixtures["./fixtures/proofs/" + name];
const fixedError = /^(Archive GitHub HTTP [1-5][0-9]{2}|Invalid installation token response|Missing installation token|Unknown archive repository|unknown environment|Archive GitHub reply|rate limited|stamp manifest|stamp overdue|proof overdue|stamps failed)$/;

afterEach(() => vi.restoreAllMocks());

type Line = { path: string; sha256: string; action?: "A" | "D" };
type Night = { manifest: string; proof: string; status: {
  state: "pending" | "confirmed"; manifest_sha256: string; submitted_at: number; calendars: string[];
  height?: number; block_time?: number; block_time_source?: string; confirmed_at?: number;
} };

async function night(date: string, lines: Line[], height?: number, submitted = at - hour): Promise<Night> {
  const manifest = `stillalone-manifest 1\nrepository stillaloneorg/archive-staging\ndate ${date}\nbase none\nhead ${"a".repeat(40)}\n` +
    [...lines].sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0)
      .map(line => `${line.sha256} ${line.action ?? "A"} ${line.path}\n`).join("");
  return { manifest, proof: "Invented proof\n", status: {
    state: height === undefined ? "pending" : "confirmed", manifest_sha256: await hash(manifest),
    submitted_at: submitted, calendars: ["https://calendar.example.invalid"],
    ...(height === undefined ? {} : {
      height, block_time: submitted + 600, block_time_source: "Blockstream Explorer", confirmed_at: submitted + 1200,
    }),
  } };
}

function fixtureNight(confirmed = false): Night {
  return { manifest: fixture("manifest.txt"), proof: fixture("manifest.txt.ots"),
    status: JSON.parse(fixture(confirmed ? "status-confirmed.json" : "status-pending.json")) };
}

function nightFiles(date: string, value: Night) {
  const prefix = `proofs/${date}/`;
  return { [prefix + "manifest.txt"]: value.manifest, [prefix + "manifest.txt.ots"]: value.proof,
    [prefix + "status.json"]: JSON.stringify(value.status) };
}

// Inspect the fake's pinned tree without adding reads to its request counts.
function entry(archive: FakeArchive, path: string) {
  let tree = archive.commits.get(archive.refs.get("main")!)!.tree.sha;
  const parts = path.split("/");
  for (const [index, part] of parts.entries()) {
    const found = archive.trees.get(tree)!.find(row => row.path === part)!;
    if (index === parts.length - 1) return found.sha;
    tree = found.sha;
  }
  throw new Error("Fixture path missing");
}

function events() {
  return rows("SELECT at, action, idem_key, item, n, ref, detail FROM events WHERE kind = 'stamp' ORDER BY id");
}

async function finished(files: Record<string, string>, publishedAt = at - hour, id = document) {
  await db.prepare(`INSERT INTO events (at, kind, action, idem_key, document, ref, detail)
    VALUES (?, 'finished', 'finished', ?, ?, ?, ?)`)
    .bind(publishedAt, `publication:${id}:1`, id, "b".repeat(40), JSON.stringify({ files })).run();
}

async function job(archive: FakeArchive, when = at) {
  const environment = await registryEnv();
  return runJob(db, "stamps", when, () => mirrorStamps(environment, when, archive.fetch));
}

async function failedJob(archive: FakeArchive, message: string, when = at) {
  await expect(job(archive, when)).rejects.toThrow(new RegExp(`^${message}$`));
  expect(await rows("SELECT outcome, items_changed, note FROM job_runs WHERE job = 'stamps'"))
    .toEqual([{ outcome: "failed", items_changed: null, note: message }]);
}

type Query = { sql: string; args: unknown[] };
function traceDatabase(database: D1Database) {
  const queries: Query[] = [], batches: Query[][] = [], prepared = new WeakMap<object, Query>();
  const wrap = (statement: D1PreparedStatement, query: Query): D1PreparedStatement => {
    const proxy = new Proxy(statement, {
      get(target, key) {
        if (key === "bind") return (...args: unknown[]) => wrap(target.bind(...args), { sql: query.sql, args });
        const value = Reflect.get(target, key);
        if (typeof value !== "function") return value;
        return (...args: unknown[]) => {
          queries.push(query);
          return Reflect.apply(value, target, args);
        };
      },
    });
    prepared.set(proxy, query);
    return proxy;
  };
  const traced = new Proxy(database, {
    get(target, key) {
      if (key === "prepare") return (sql: string) => wrap(target.prepare(sql), { sql, args: [] });
      if (key === "batch") return (statements: D1PreparedStatement[]) => {
        const batch = statements.map(statement => prepared.get(statement)!);
        batches.push(batch);
        queries.push(...batch);
        return target.batch(statements);
      };
      const value = Reflect.get(target, key);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  return { db: traced, queries, batches };
}

it("A night is written once and confirmed later", async () => {
  const archive = new FakeArchive(), environment = await registryEnv(), pending = fixtureNight();
  const traced = traceDatabase(db);
  const head = await archive.advance(nightFiles("2026-12-04", pending));
  expect(await mirrorStamps({ ...environment, DB: traced.db }, at, archive.fetch)).toBe(1);
  const written = await events();
  expect(written).toHaveLength(1);
  expect(written[0]).toMatchObject({ at, action: "written", idem_key: "2026-12-04/written", item: "2026-12-04", n: 60, ref: head });
  expect(JSON.parse(String(written[0].detail))).toEqual({ manifest_sha256: await hash(pending.manifest),
    manifest_blob: entry(archive, "proofs/2026-12-04/manifest.txt"),
    proof_blob: entry(archive, "proofs/2026-12-04/manifest.txt.ots"), base: "b".repeat(40), head: "a".repeat(40),
    submitted_at: pending.status.submitted_at, calendars: pending.status.calendars });
  const expectedFiles = pending.manifest.trimEnd().split("\n").slice(5).map(line => ({
    night: "2026-12-04", path: line.slice(67), sha256: line.slice(0, 64),
  }));
  expect(await rows("SELECT * FROM stamp_files ORDER BY path")).toEqual(expectedFiles);
  const inserts = traced.batches.flat().filter(query => /INSERT\s+INTO\s+stamp_files/i.test(query.sql));
  expect(inserts.length).toBeGreaterThanOrEqual(3);
  let insertedPaths = 0;
  for (const insert of inserts) {
    const paths = insert.args.filter(value => typeof value === "string" && value.startsWith(root));
    expect(paths.length).toBeGreaterThan(0);
    expect(paths.length).toBeLessThanOrEqual(25);
    insertedPaths += paths.length;
    expect(insert.args.length).toBeLessThanOrEqual(100);
    expect(traced.batches.filter(batch => batch.includes(insert))).toHaveLength(1);
    expect(traced.batches.find(batch => batch.includes(insert))!.some(query => /INSERT\s+INTO\s+events/i.test(query.sql))).toBe(true);
  }
  expect(insertedPaths).toBe(60);
  expect(traced.batches.filter(batch => batch.some(query => inserts.includes(query)))).toHaveLength(1);
  expect(await mirrorStamps(environment, at + 1, archive.fetch)).toBe(0);
  expect(await events()).toEqual(written);
  expect(await rows("SELECT * FROM stamp_files ORDER BY path")).toEqual(expectedFiles);
  const confirmed = fixtureNight(true);
  confirmed.proof += "Upgraded invented proof\n";
  const confirmedHead = await archive.advance(nightFiles("2026-12-04", confirmed));
  expect(await mirrorStamps(environment, at + 2, archive.fetch)).toBe(1);
  expect(await events()).toHaveLength(2);
  expect((await events())[1]).toMatchObject({ action: "confirmed", idem_key: "2026-12-04/confirmed", item: "2026-12-04", ref: confirmedHead });
  expect(JSON.parse(String((await events())[1].detail))).toEqual({
    proof_blob: entry(archive, "proofs/2026-12-04/manifest.txt.ots"), height: 900105,
    block_time: confirmed.status.block_time, block_time_source: "Blockstream Explorer", confirmed_at: confirmed.status.confirmed_at,
  });
  const ready = await night("2026-12-03", [{ path: root + "d061.md", sha256: "c".repeat(64) }], 900100);
  await archive.advance(nightFiles("2026-12-03", ready));
  expect(await mirrorStamps(environment, at + 3, archive.fetch)).toBe(1);
  expect((await events()).filter(row => row.item === "2026-12-03").map(row => row.action)).toEqual(["written", "confirmed"]);
  expect(await mirrorStamps(environment, at + 4, archive.fetch)).toBe(0);
  expect(await events()).toHaveLength(4);
});

it("Confirmation refuses a digest different from the written manifest", async () => {
  const archive = new FakeArchive(), pending = fixtureNight(), confirmed = fixtureNight(true);
  await archive.advance(nightFiles("2026-12-04", pending));
  await job(archive);
  const written = await events();
  expect(written).toHaveLength(1);
  confirmed.status.manifest_sha256 = "0".repeat(64);
  await archive.advance({ "proofs/2026-12-04/status.json": JSON.stringify(confirmed.status) });
  await failedJob(archive, "stamp manifest", at + 1);
  expect(await events()).toEqual(written);
});

it("Confirmation refuses a manifest blob different from the written manifest", async () => {
  const archive = new FakeArchive(), pending = fixtureNight(), confirmed = fixtureNight(true);
  await archive.advance(nightFiles("2026-12-04", pending));
  await job(archive);
  const written = await events();
  expect(written).toHaveLength(1);
  await archive.advance({
    "proofs/2026-12-04/manifest.txt": pending.manifest + "c".repeat(64) + " A " + root + "d061.md\n",
    "proofs/2026-12-04/status.json": JSON.stringify(confirmed.status),
  });
  await failedJob(archive, "stamp manifest", at + 1);
  expect(await events()).toEqual(written);
});

it("Confirmation refuses a missing proof after the night was written", async () => {
  const archive = new FakeArchive(), confirmed = fixtureNight(true);
  await archive.advance(nightFiles("2026-12-04", fixtureNight()));
  await job(archive);
  const written = await events();
  expect(written).toHaveLength(1);
  await archive.advance({ "proofs/2026-12-04/status.json": JSON.stringify(confirmed.status),
    "proofs/2026-12-04/manifest.txt.ots": null });
  await failedJob(archive, "stamp manifest", at + 1);
  expect(await events()).toEqual(written);
});

it("Overlapping mirror runs leave one event per key", async () => {
  const archive = new FakeArchive(), environment = await registryEnv();
  await archive.advance(nightFiles("2026-12-04", fixtureNight()));
  const counts = await Promise.all([mirrorStamps(environment, at, archive.fetch), mirrorStamps(environment, at, archive.fetch)]);
  expect(counts.every((count: number) => count === 0 || count === 1)).toBe(true);
  expect(counts).toContain(1);
  expect(await events()).toHaveLength(1);
  expect(await rows("SELECT count(*) AS n, count(DISTINCT path) AS paths FROM stamp_files")).toEqual([{ n: 60, paths: 60 }]);
});

it("An overlapping run never confirms a night against another run's manifest", async () => {
  const archive = new FakeArchive(), environment = await registryEnv(), date = "2026-12-04";
  const corrected = await night(date, [{ path: root + "d061.md", sha256: "c".repeat(64) }], 900100);
  await archive.advance(nightFiles(date, corrected));
  const manifest = entry(archive, `proofs/${date}/manifest.txt`);
  let overlapped = false;
  // The other run read the first manifest and stores it after this run has read the event keys.
  const overlap: typeof fetch = async (input, init) => {
    const response = await archive.fetch(input, init);
    if (!overlapped && new Request(input, init).url.endsWith("/git/blobs/" + manifest)) {
      overlapped = true;
      const other = new FakeArchive();
      await other.advance(nightFiles(date, fixtureNight()));
      expect(await mirrorStamps(environment, at, other.fetch)).toBe(1);
    }
    return response;
  };
  await expect(mirrorStamps(environment, at + 1, overlap)).rejects.toThrow(/^stamp manifest$/);
  expect(overlapped).toBe(true);
  expect((await events()).map(row => row.action)).toEqual(["written"]);
});

it("Staging reads only archive-staging and a failure shows in R8", async () => {
  const archive = new FakeArchive();
  await archive.advance();
  await job(archive);
  expect(await rows("SELECT outcome, items_changed, note FROM job_runs WHERE job = 'stamps'"))
    .toEqual([{ outcome: "ok", items_changed: 0, note: null }]);
  expect(await events()).toEqual([]);
  // Insert the later date first: the mirror must process dates in ascending order.
  await archive.advance({
    ...nightFiles("2026-12-04", fixtureNight()),
    ...nightFiles("2026-12-03", await night("2026-12-03", [{ path: root + "d061.md", sha256: "b".repeat(64) }])),
  });
  archive.status("GET", "git/trees/" + entry(archive, "proofs/2026-12-04"), 502);
  await failedJob(archive, "Archive GitHub HTTP 502", at + 1);
  expect((await events()).map(row => [row.action, row.item])).toEqual([["written", "2026-12-03"]]);
  expect(await rows("SELECT count(*) AS n FROM stamp_files WHERE night = '2026-12-04'")).toEqual([{ n: 0 }]);
  expect(archive.tokenRequests).toHaveLength(2);
  for (const body of archive.tokenRequests) expect(body).toEqual({ repositories: ["archive-staging"], permissions: { contents: "read" } });
  expect(archive.requests.filter(request => !request.url.pathname.startsWith("/app/installations/"))
    .every(request => request.url.pathname.startsWith("/repos/stillaloneorg/archive-staging/"))).toBe(true);
  expect(archive.writes).toEqual([]);
});

it("A manifest naming another repository is refused", async () => {
  const archive = new FakeArchive(), value = fixtureNight();
  value.manifest = value.manifest.replace("repository stillaloneorg/archive-staging", "repository stillaloneorg/archive");
  value.status.manifest_sha256 = await hash(value.manifest);
  await archive.advance(nightFiles("2026-12-04", value));
  await failedJob(archive, "stamp manifest");
  expect(await events()).toEqual([]);
  expect(await rows("SELECT * FROM stamp_files")).toEqual([]);
});

it("A dead stamp is a failure, not idle", async () => {
  const archive = new FakeArchive();
  await archive.advance(nightFiles("2026-12-03", await night("2026-12-03", [{ path: root + "d061.md", sha256: "b".repeat(64) }])));
  await job(archive);
  await finished({ [root + "d001.md"]: "a".repeat(64) }, at - 64 * hour);
  await failedJob(archive, "stamp overdue", at + 1);
  expect((await events()).map(row => row.item)).toEqual(["2026-12-03"]);
});

it("A revision stays pending until every file matches, then shows the latest block across nights", async () => {
  const archive = new FakeArchive(), environment = await registryEnv();
  const own = ["md", "en.md", "raw-a.txt", "raw-b.txt", "audit.json"].map((suffix, index) => ({
    path: root + "d001." + suffix, sha256: String(index + 1).repeat(64),
  }));
  await finished(Object.fromEntries([...own.map(line => [line.path, line.sha256]), [root + "file.yaml", "f".repeat(64)]]));
  expect(await stampState(db, document)).toEqual({ state: "pending", reason: "nightly", since: at - hour });
  await archive.advance(nightFiles("2026-12-01", await night("2026-12-01", [
    { path: root + "d002.md", sha256: "8".repeat(64) }, { path: root + "file.yaml", sha256: "9".repeat(64) },
  ], 100)));
  await mirrorStamps(environment, at, archive.fetch);
  expect(await stampState(db, document)).toEqual({ state: "pending", reason: "nightly", since: at - hour });
  const value = await night("2026-12-02", [...own, { path: root + "file.yaml", sha256: "e".repeat(64) }]);
  await archive.advance(nightFiles("2026-12-02", value));
  await mirrorStamps(environment, at + 1, archive.fetch);
  expect(await stampState(db, document)).toEqual({ state: "pending", reason: "bitcoin", since: value.status.submitted_at });
  const later = await night("2026-12-03", [own[4]], undefined, at - 100);
  await archive.advance(nightFiles("2026-12-03", later));
  await mirrorStamps(environment, at + 2, archive.fetch);
  expect(await stampState(db, document)).toEqual({ state: "pending", reason: "bitcoin", since: later.status.submitted_at });
  const confirmed = await night("2026-12-02", [...own, { path: root + "file.yaml", sha256: "e".repeat(64) }], 105);
  await archive.advance(nightFiles("2026-12-02", confirmed));
  await mirrorStamps(environment, at + 3, archive.fetch);
  expect(await stampState(db, document)).toEqual({ state: "stamped", night: "2026-12-02", height: 105,
    block_time: confirmed.status.block_time, block_time_source: "Blockstream Explorer", files: 6 });
});

it("Changed file.yaml bytes count only from the document's own night onward", async () => {
  const archive = new FakeArchive(), environment = await registryEnv();
  const own = [{ path: root + "d001.md", sha256: "a".repeat(64) },
    { path: root + "d001.audit.json", sha256: "b".repeat(64) }];
  await finished(Object.fromEntries([...own.map(line => [line.path, line.sha256]), [root + "file.yaml", "f".repeat(64)]]), at - 64 * hour);
  await archive.advance({
    ...nightFiles("2026-11-30", await night("2026-11-30", [{ path: root + "file.yaml", sha256: "e".repeat(64) }], 100, at - 100 * hour)),
    ...nightFiles("2026-12-01", await night("2026-12-01", own, 105, at - 63 * hour)),
  });
  await mirrorStamps(environment, at - 5 * hour, archive.fetch);
  expect(await stampState(db, document)).toEqual({ state: "pending", reason: "nightly", since: at - 64 * hour });
  await failedJob(archive, "stamp overdue");
  const later = await night("2026-12-02", [{ path: root + "file.yaml", sha256: "c".repeat(64) }], 110, at - 40 * hour);
  await archive.advance(nightFiles("2026-12-02", later));
  await job(archive, at + 1);
  expect(await stampState(db, document)).toEqual({ state: "stamped", night: "2026-12-02", height: 110,
    block_time: later.status.block_time, block_time_source: "Blockstream Explorer", files: 3 });
  expect(await rows("SELECT outcome, items_changed, note FROM job_runs WHERE job = 'stamps'"))
    .toEqual([{ outcome: "ok", items_changed: 1, note: null }]);
});

it("The lowest confirmed height of each file decides, and a removal never matches", async () => {
  const archive = new FakeArchive(), environment = await registryEnv();
  const first = { path: root + "d001.md", sha256: "a".repeat(64) };
  const removed = { path: root + "d001.audit.json", sha256: "b".repeat(64) };
  const metadata = { path: root + "file.yaml", sha256: "c".repeat(64) };
  await finished(Object.fromEntries([first, removed, metadata].map(line => [line.path, line.sha256])));
  await archive.advance({
    ...nightFiles("2026-11-30", await night("2026-11-30", [first, metadata, { ...removed, action: "D" }], 200)),
    ...nightFiles("2026-12-01", await night("2026-12-01", [first], 300)),
    ...nightFiles("2026-12-02", await night("2026-12-02", [first])),
  });
  await mirrorStamps(environment, at, archive.fetch);
  expect(await rows("SELECT * FROM stamp_files WHERE path = ?", removed.path)).toEqual([]);
  expect((await events()).find(row => row.idem_key === "2026-11-30/written")).toMatchObject({ n: 3 });
  expect(await stampState(db, document)).toEqual({ state: "pending", reason: "nightly", since: at - hour });
  const last = await night("2026-12-03", [removed], 200, at - 500);
  await archive.advance(nightFiles("2026-12-03", last));
  await mirrorStamps(environment, at + 1, archive.fetch);
  expect(await stampState(db, document)).toEqual({ state: "stamped", night: "2026-12-03", height: 200,
    block_time: last.status.block_time, block_time_source: "Blockstream Explorer", files: 3 });
});

it("An unmatched publication is healthy after 59 hours", async () => {
  const archive = new FakeArchive();
  await archive.advance();
  await finished({ [root + "d001.md"]: "a".repeat(64) }, at - 59 * hour);
  await job(archive);
  expect(await rows("SELECT outcome, items_changed, note FROM job_runs WHERE job = 'stamps'"))
    .toEqual([{ outcome: "ok", items_changed: 0, note: null }]);
});

it("An unmatched publication is overdue after 61 hours", async () => {
  const archive = new FakeArchive();
  await archive.advance();
  await finished({ [root + "d001.md"]: "a".repeat(64) }, at - 61 * hour);
  await failedJob(archive, "stamp overdue");
});

it("An unmatched publication older than seven days is outside the overdue window", async () => {
  const archive = new FakeArchive();
  await archive.advance();
  await finished({ [root + "d001.md"]: "a".repeat(64) }, at - 7 * 86400 - hour);
  await job(archive);
  expect(await rows("SELECT outcome, items_changed, note FROM job_runs WHERE job = 'stamps'"))
    .toEqual([{ outcome: "ok", items_changed: 0, note: null }]);
});

it("An unconfirmed night is healthy 71 hours after it was written", async () => {
  const archive = new FakeArchive();
  await archive.advance(nightFiles("2026-12-01", await night("2026-12-01", [
    { path: root + "d001.md", sha256: "a".repeat(64) },
  ], undefined, at - 100 * hour)));
  await job(archive, at - 71 * hour);
  expect((await events())[0]).toMatchObject({ at: at - 71 * hour, action: "written" });
  await job(archive);
  expect(await rows("SELECT outcome, items_changed, note FROM job_runs WHERE job = 'stamps'"))
    .toEqual([{ outcome: "ok", items_changed: 0, note: null }]);
});

it("An unconfirmed night is overdue 73 hours after it was written", async () => {
  const archive = new FakeArchive();
  await archive.advance(nightFiles("2026-12-01", await night("2026-12-01", [
    { path: root + "d001.md", sha256: "a".repeat(64) },
  ], undefined, at - 100 * hour)));
  await job(archive, at - 73 * hour);
  expect((await events())[0]).toMatchObject({ at: at - 73 * hour, action: "written" });
  await failedJob(archive, "proof overdue");
});

it("proof overdue", async () => {
  const archive = new FakeArchive();
  await archive.advance(nightFiles("2026-12-01", await night("2026-12-01", [{ path: root + "d001.md", sha256: "a".repeat(64) }], undefined, at - 74 * hour)));
  await job(archive, at - 73 * hour);
  await failedJob(archive, "proof overdue");
  expect(await events()).toHaveLength(1);
});

it("A truncated proofs tree fails with Archive GitHub reply and writes nothing", async () => {
  const archive = new FakeArchive(), environment = await registryEnv();
  await archive.advance(nightFiles("2026-12-04", fixtureNight()));
  const proofs = entry(archive, "proofs");
  const fetchFn: typeof fetch = async (input, init) => {
    if (new URL(new Request(input, init).url).pathname.endsWith("/git/trees/" + proofs)) archive.truncateNextTree = true;
    return archive.fetch(input, init);
  };
  await expect(mirrorStamps(environment, at, fetchFn)).rejects.toThrow(/^Archive GitHub reply$/);
  expect(await events()).toEqual([]);
  expect(await rows("SELECT * FROM stamp_files")).toEqual([]);
});

it("A status.json without its proof fails with stamp manifest", async () => {
  const archive = new FakeArchive();
  await archive.advance(nightFiles("2026-12-04", fixtureNight()));
  await archive.advance({ "proofs/2026-12-04/manifest.txt.ots": null });
  await failedJob(archive, "stamp manifest");
  expect(await events()).toEqual([]);
  expect(await rows("SELECT * FROM stamp_files")).toEqual([]);
});

it("A night without status.json fails without recording a stamp", async () => {
  const archive = new FakeArchive(), value = fixtureNight();
  await archive.advance({ "proofs/2026-12-04/manifest.txt": value.manifest,
    "proofs/2026-12-04/manifest.txt.ots": value.proof });
  await failedJob(archive, "stamp manifest");
  expect(await events()).toEqual([]);
  expect(await rows("SELECT * FROM stamp_files")).toEqual([]);
});

it("A file.yaml matched with identical bytes in an earlier night counts", async () => {
  const archive = new FakeArchive(), environment = await registryEnv();
  const own = { path: root + "d001.md", sha256: "a".repeat(64) };
  const metadata = { path: root + "file.yaml", sha256: "b".repeat(64) };
  await finished({ [own.path]: own.sha256, [metadata.path]: metadata.sha256 });
  const current = await night("2026-12-03", [own], 105);
  await archive.advance(nightFiles("2026-12-02", await night("2026-12-02", [metadata, { ...own, sha256: "c".repeat(64) }], 100)));
  await mirrorStamps(environment, at, archive.fetch);
  expect(await stampState(db, document)).toEqual({ state: "pending", reason: "nightly", since: at - hour });
  await archive.advance(nightFiles("2026-12-03", current));
  await mirrorStamps(environment, at + 1, archive.fetch);
  expect(await stampState(db, document)).toEqual({ state: "stamped", night: "2026-12-03", height: 105,
    block_time: current.status.block_time, block_time_source: "Blockstream Explorer", files: 2 });
});

it("stampState returns null for an unpublished document", async () => {
  // The key alone is insufficient: only a finished event is publication evidence.
  await db.prepare(`INSERT INTO events (at, kind, action, idem_key, detail)
    VALUES (?, 'note', 'fixture', ?, ?)`)
    .bind(at, `publication:${document}:1`, JSON.stringify({ files: { [root + "d001.md"]: "a".repeat(64) } })).run();
  expect(await stampState(db, document)).toBeNull();
});

it("stampState raises on a failed read", async () => {
  const failed = { prepare() { throw new Error("Invented database failure"); } } as unknown as D1Database;
  await expect(stampState(failed, document)).rejects.toThrow();
});

it("stampState raises when its file coverage query fails", async () => {
  await finished({ [root + "d001.md"]: "a".repeat(64) });
  let reads = 0;
  const failed = new Proxy(db, {
    get(target, key) {
      if (key === "prepare") return (sql: string) => {
        if (++reads === 2) throw new Error("Invented database failure");
        return target.prepare(sql);
      };
      const value = Reflect.get(target, key);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  await expect(stampState(failed, document)).rejects.toThrow(/^Invented database failure$/);
  expect(reads).toBe(2);
});

it("Idle reads are bounded by unconfirmed nights", async () => {
  const archive = new FakeArchive(), environment = await registryEnv();
  await archive.advance();
  expect(await mirrorStamps(environment, at, archive.fetch)).toBe(0);
  expect(archive.tokenRequests).toHaveLength(1);
  expect(archive.archiveCalls).toHaveLength(3);
  expect(archive.archiveCalls.every(request => request.method === "GET" && !request.url.search)).toBe(true);
  await archive.advance({
    ...nightFiles("2026-12-02", await night("2026-12-02", [{ path: root + "d001.md", sha256: "a".repeat(64) }], 100)),
    ...nightFiles("2026-12-03", await night("2026-12-03", [{ path: root + "d002.md", sha256: "b".repeat(64) }])),
    ...nightFiles("2026-12-04", fixtureNight()),
  });
  expect(await mirrorStamps(environment, at + 1, archive.fetch)).toBe(3);
  archive.requests.length = 0;
  archive.tokenRequests.length = 0;
  expect(await mirrorStamps(environment, at + 2, archive.fetch)).toBe(0);
  expect(archive.tokenRequests).toHaveLength(1);
  expect(archive.archiveCalls).toHaveLength(4 + 2 * 2);
  const calls = archive.archiveCalls;
  expect(calls.filter(request => request.url.pathname.includes("/git/blobs/"))).toHaveLength(2);
  expect(calls.some(request => request.url.pathname.endsWith("/git/trees/" + entry(archive, "proofs/2026-12-02")))).toBe(false);
  expect(calls.every(request => request.method === "GET" && !request.url.search)).toBe(true);
});

it("stampState query plans scan neither stamp_files nor events", async () => {
  const traced = traceDatabase(db), archive = new FakeArchive(), environment = await registryEnv();
  expect(await stampState(traced.db, document)).toBeNull();
  const own = { path: root + "d001.md", sha256: "a".repeat(64) };
  const metadata = { path: root + "file.yaml", sha256: "b".repeat(64) };
  await finished({ [own.path]: own.sha256, [metadata.path]: metadata.sha256 });
  expect(await stampState(traced.db, document)).toMatchObject({ state: "pending", reason: "nightly" });
  await archive.advance(nightFiles("2026-12-03", await night("2026-12-03", [own, metadata])));
  await mirrorStamps(environment, at, archive.fetch);
  expect(await stampState(traced.db, document)).toMatchObject({ state: "pending", reason: "bitcoin" });
  await archive.advance(nightFiles("2026-12-03", await night("2026-12-03", [own, metadata], 105)));
  await mirrorStamps(environment, at + 1, archive.fetch);
  expect(await stampState(traced.db, document)).toMatchObject({ state: "stamped" });
  expect(traced.queries.some(query => /\bstamp_files\b/i.test(query.sql))).toBe(true);
  expect(traced.queries.some(query => /\bevents\b/i.test(query.sql))).toBe(true);
  for (const { sql, args } of traced.queries) {
    const plan = await db.prepare("EXPLAIN QUERY PLAN " + sql).bind(...args).all<{ detail: string }>();
    const tables = new Set(["stamp_files", "events"]);
    for (const match of sql.matchAll(/\b(?:FROM|JOIN)\s+(?:stamp_files|events)\s+(?:AS\s+)?(\w+)/gi)) tables.add(match[1].toLowerCase());
    expect(plan.results.filter(row => tables.has(/^SCAN\s+(?:TABLE\s+)?(\w+)/i.exec(row.detail)?.[1].toLowerCase() ?? "")), sql).toEqual([]);
  }
});

it("The minute handler runs stamps at minute 7 and not at minute 8", async () => {
  const network = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("Unexpected network request"));
  vi.spyOn(console, "error").mockImplementation(() => {});
  async function tick(minute: number) {
    const ctx = createExecutionContext();
    worker.scheduled(createScheduledController({ cron: "* * * * *", scheduledTime: Date.parse(`2026-12-04T12:0${minute}:00Z`) }),
      { ...bindings, GITHUB_APP_KEY: "" }, ctx);
    await waitOnExecutionContext(ctx);
  }
  await tick(8);
  expect(await rows("SELECT * FROM job_runs WHERE job = 'stamps'")).toEqual([]);
  await tick(7);
  const runs = await rows("SELECT last_attempt, outcome, note FROM job_runs WHERE job = 'stamps'");
  expect(runs).toHaveLength(1);
  expect(runs[0]).toMatchObject({ last_attempt: Date.parse("2026-12-04T12:07:00Z") / 1000, outcome: "failed" });
  expect(runs[0].note).toMatch(fixedError);
  await tick(8);
  expect(await rows("SELECT last_attempt, outcome, note FROM job_runs WHERE job = 'stamps'")).toEqual(runs);
  expect(network).not.toHaveBeenCalled();
});

it("A failed stamp_files batch leaves no event or partial rows", async () => {
  const archive = new FakeArchive();
  await archive.advance(nightFiles("2026-12-04", fixtureNight()));
  await db.prepare(`CREATE TRIGGER refuse_fixture_stamp BEFORE INSERT ON stamp_files
    WHEN NEW.path = 'br/br-test/INVENTED.0.0.2/d030.md'
    BEGIN SELECT RAISE(ABORT, 'Invented private database detail'); END`).run();
  await failedJob(archive, "stamps failed");
  expect(await events()).toEqual([]);
  expect(await rows("SELECT * FROM stamp_files")).toEqual([]);
  await db.exec("DROP TRIGGER refuse_fixture_stamp");
  await job(archive, at + 1);
  expect(await events()).toHaveLength(1);
  expect(await rows("SELECT count(*) AS n FROM stamp_files")).toEqual([{ n: 60 }]);
});

it("Invalid manifest bytes and status are refused", async () => {
  const environment = await registryEnv(), original = fixtureNight();
  const changedManifests = [
    original.manifest.replace("stillalone-manifest 1", "stillalone-manifest 2"),
    original.manifest.replace("date 2026-12-04", "date 2026-12-03"),
    original.manifest.replace("base " + "b".repeat(40), "base invalid"),
    original.manifest.replace("head " + "a".repeat(40), "head invalid"),
    original.manifest.replace(/\n([0-9a-f]{64}) A /, "\ninvalid A "),
    original.manifest.replace(" A ", " X "),
    original.manifest.replace(/\n/g, "\r\n"),
    original.manifest.slice(0, -1),
    original.manifest + original.manifest.split("\n")[5] + "\n",
  ];
  for (const manifest of changedManifests) {
    const archive = new FakeArchive();
    // Recompute the digest so each case tests parsing, rather than only the digest guard.
    const status = { ...original.status, manifest_sha256: await hash(manifest) };
    await archive.advance(nightFiles("2026-12-04", { ...original, manifest, status }));
    await expect(mirrorStamps(environment, at, archive.fetch)).rejects.toThrow(/^stamp manifest$/);
    expect(await events()).toEqual([]);
    expect(await rows("SELECT * FROM stamp_files")).toEqual([]);
  }
  const confirmed = fixtureNight(true);
  const invalidStatuses: string[] = [
    "Invalid invented private status text",
    JSON.stringify({ ...original.status, manifest_sha256: "0".repeat(64) }),
  ];
  for (const field of ["height", "block_time", "block_time_source", "confirmed_at"]) {
    const status: Record<string, unknown> = { ...confirmed.status };
    delete status[field];
    invalidStatuses.push(JSON.stringify(status));
  }
  for (const status of invalidStatuses) {
    const archive = new FakeArchive();
    await archive.advance({ ...nightFiles("2026-12-04", original), "proofs/2026-12-04/status.json": status });
    await expect(mirrorStamps(environment, at, archive.fetch)).rejects.toThrow(/^stamp manifest$/);
    expect(await events()).toEqual([]);
    expect(await rows("SELECT * FROM stamp_files")).toEqual([]);
  }
});

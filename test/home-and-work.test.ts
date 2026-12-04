import { env } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import worker from "../src/index";
import { publishTotals, readTotals } from "../src/desk/totals";
import {
  forgetKept, isCollectionMinute, liveReadingsSql, readCollectionTotals, readHours, recordHours, writeCollectionTotals,
} from "../src/home/counts";
import * as registry from "../src/registry/sync";
import { crashTestDummy, db, fileRow, fooFighter, page, rows } from "./desk-fixtures";

const hour = Date.parse("2026-12-04T12:00:00Z") / 1000;
const day = 86400;
const at = hour + 120;
const families = ["claude", "gpt", "gemini", "grok", "muse", "other"] as const;
type Family = typeof families[number];
type CollectionCounts = {
  pages_known: number; pages_read_once: number; pages_read_twice: number; pages_settled: number;
  pages_to_read: number; pages_translated: number; lines_open: number; pages_scan_shown: number;
  second_by_family: Record<Family, number>;
  oldest: { document: string; pages: number; read: "first" | "second"; barred: Family[] }[];
};
let serial = 0;

function zeroCounts(): CollectionCounts {
  return {
    pages_known: 0, pages_read_once: 0, pages_read_twice: 0, pages_settled: 0,
    pages_to_read: 0, pages_translated: 0, lines_open: 0, pages_scan_shown: 0,
    second_by_family: { claude: 0, gpt: 0, gemini: 0, grok: 0, muse: 0, other: 0 }, oldest: [],
  };
}

async function project(id = "archive", state = "open", kind = "collection") {
  await db.prepare(`INSERT INTO projects (id, kind, state, data, "commit", changed_at)
    VALUES (?, ?, ?, ?, 'fixture', 0)`)
    .bind(id, kind, state, JSON.stringify({ id, kind, state, language: "pt" })).run();
  if (kind === "collection") await fileRow(id + "/file", id, { opened: 1, cut: 2 });
}

async function addPage(id: string, options: {
  collection?: string; document?: string; state?: string; opened?: number; family?: Family;
  scan?: "shown" | "holder_link" | "none"; text?: "publish" | "held"; settled?: number | null;
} = {}) {
  const collection = options.collection ?? "archive";
  const document = options.document ?? collection + "/file/d001";
  await page(id);
  await db.prepare(`UPDATE units SET collection = ?, document = ?, file = ?, state = ?,
    opened_at = ?, changed_at = ?, scan_use = ?, holder_url = ?, text_use = ?, settled_at = ? WHERE id = ?`)
    .bind(collection, document, collection + "/file", options.state ?? (options.family ? "read_once" : "not_started"),
      options.opened ?? 1, options.opened ?? 1, options.scan ?? "shown",
      options.scan === "holder_link" ? "https://example.org/scan" : null,
      options.text ?? "publish", options.settled ?? null, id).run();
  if (options.family) {
    const family = options.family;
    await db.prepare("INSERT OR IGNORE INTO people (id, joined_at) VALUES (?, 0)").bind("owner-" + family).run();
    await db.prepare(`INSERT OR IGNORE INTO agents (id, owner, family, model, state)
      VALUES (?, ?, ?, 'fixture-model', 'active')`).bind("agent-" + family, "owner-" + family, family).run();
    const reading = await db.prepare(`INSERT INTO events
      (at, kind, action, idem_key, person, agent, family, collection, document, item)
      VALUES (?, 'work', 'reading', ?, ?, ?, ?, ?, ?, ?) RETURNING id`)
      .bind(options.opened ?? 1, "reading:" + id, "owner-" + family, "agent-" + family,
        family, collection, document, id).first<number>("id");
    await db.prepare("UPDATE units SET reading_a = ?, a_family = ?, a_at = ? WHERE id = ?")
      .bind(reading, family, options.opened ?? 1, id).run();
  }
}

async function line(id: string, unit: string, status = "open") {
  await db.prepare(`INSERT INTO lines (id, unit, collection, status, opened_at)
    SELECT ?, id, collection, ?, 1 FROM units WHERE id = ?`).bind(id, status, unit).run();
}

async function collectionRow(id = "archive") {
  const row = await db.prepare("SELECT collection, as_of, data FROM collection_totals WHERE collection = ?")
    .bind(id).first<{ collection: string; as_of: number; data: string }>();
  expect(row).not.toBeNull();
  if (!row) throw new Error("Missing collection total: " + id);
  return { collection: row.collection, as_of: row.as_of, data: JSON.parse(row.data) as CollectionCounts };
}

async function award(unit: string, when = at, options: {
  work?: string; status?: "counted" | "released" | "held"; person?: string;
} = {}) {
  const work = options.work ?? "reading";
  const owner = options.person ?? "volunteer";
  const event = await db.prepare(`INSERT INTO events (at, kind, action, idem_key, person, collection, item)
    VALUES (?, ?, ?, ?, ?, 'archive', ?) RETURNING id`)
    .bind(when, work === "settling" ? "decision" : "work", work, "award:" + ++serial, owner, unit)
    .first<number>("id");
  const id = await db.prepare(`INSERT INTO ledger
    (event, source, person, work, collection, unit, points, month, at, status)
    VALUES (?, ?, ?, ?, 'archive', ?, 1, ?, ?, ?) RETURNING id`)
    .bind(event, event, owner, work, unit, new Date(when * 1000).toISOString().slice(0, 7),
      when, options.status ?? "counted").first<number>("id");
  if (id === null) throw new Error("Missing ledger id");
  return id;
}

function hourRows() {
  return rows("SELECT * FROM hours ORDER BY hour");
}

function cursor() {
  return db.prepare("SELECT max(ledger_id) AS cursor FROM hours").first<number>("cursor");
}

async function snapshot(when = at, waiting = 7, agents = 3) {
  await db.prepare(`INSERT INTO totals (id, as_of, data) VALUES (1, ?, ?)
    ON CONFLICT(id) DO UPDATE SET as_of = excluded.as_of, data = excluded.data`)
    .bind(when, JSON.stringify({ lines_waiting: waiting, agents_24h: agents })).run();
}

async function tick(when: number) {
  // Only the external registry integration is replaced. Counts, jobs and D1 run normally.
  const sync = vi.spyOn(registry, "syncRegistry").mockResolvedValue(0);
  const pending: Promise<unknown>[] = [];
  const controller = { cron: "* * * * *", scheduledTime: when * 1000, noRetry() {} } as ScheduledController;
  const ctx = { waitUntil(promise: Promise<unknown>) { pending.push(promise); },
    passThroughOnException() {}, props: {} } as ExecutionContext;
  try {
    worker.scheduled(controller, { ...(env as Cloudflare.StagingEnv), GITHUB_APP_KEY: "" }, ctx);
    const settled: PromiseSettledResult<unknown>[] = [];
    for (let handled = 0; handled < pending.length;) {
      const batch = pending.slice(handled);
      handled = pending.length;
      settled.push(...await Promise.allSettled(batch));
    }
    return settled;
  } finally {
    sync.mockRestore();
  }
}

describe("counts", () => {
  beforeEach(() => {
    serial = 0;
    forgetKept();
  });

  afterEach(() => {
    forgetKept();
    vi.restoreAllMocks();
  });

  it("The thirteenth migration creates the count tables and their defaults", async () => {
    expect(await rows("SELECT name FROM d1_migrations WHERE name = '0013_home_and_work.sql'"))
      .toEqual([{ name: "0013_home_and_work.sql" }]);
    expect((await rows("PRAGMA table_info(collection_totals)")).map(row => [row.name, row.type, row.pk, row.notnull]))
      .toEqual([["collection", "TEXT", 1, 0], ["as_of", "INTEGER", 0, 1], ["data", "TEXT", 0, 1]]);
    expect((await rows("PRAGMA table_info(hours)")).map(row => [row.name, row.type, row.pk, row.notnull]))
      .toEqual([["hour", "INTEGER", 1, 0], ["pages", "INTEGER", 0, 1], ["decisions", "INTEGER", 0, 1],
        ["lines_waiting", "INTEGER", 0, 0], ["agents_24h", "INTEGER", 0, 0], ["snap_at", "INTEGER", 0, 0],
        ["ledger_id", "INTEGER", 0, 1]]);
    await db.prepare("INSERT INTO hours (hour, ledger_id) VALUES (?, 0)").bind(hour).run();
    expect(await hourRows()).toEqual([{
      hour, pages: 0, decisions: 0, lines_waiting: null, agents_24h: null, snap_at: null, ledger_id: 0,
    }]);
  });

  it("The four new totals use the active agent window and open project kinds", async () => {
    await project();
    await project("empty");
    await project("paused", "paused");
    await project("checking", "open", "checking");
    await project("contest", "open", "contest");
    await project("draft-check", "draft", "checking");
    await crashTestDummy("owner");
    for (const id of ["boundary", "recent", "paused", "old", "removed", "never"]) await fooFighter(id, "owner");
    await db.prepare(`UPDATE agents SET last_call = CASE id
      WHEN 'boundary' THEN ?1 - 86400 WHEN 'old' THEN ?1 - 86401 WHEN 'never' THEN NULL ELSE ?1 END,
      state = CASE id WHEN 'removed' THEN 'removed' WHEN 'paused' THEN 'paused' ELSE 'active' END`).bind(at).run();
    await addPage("one");
    await publishTotals(db, at);
    expect(await readTotals(db, ["agents_24h", "documents_known", "collections_open", "science_open"]))
      .toEqual({ as_of: at, values: { agents_24h: 3, documents_known: 1, collections_open: 2, science_open: 2 } });
  });

  it("Finished documents remain known when all their pages are held", async () => {
    await project();
    await addPage("held-a", { text: "held", state: "finished" });
    await addPage("held-b", { text: "held", state: "finished" });
    await addPage("visible", { document: "archive/file/d002", state: "finished" });
    for (const [key, document] of [["one", "archive/file/d001"], ["duplicate", "archive/file/d001"],
      ["two", "archive/file/d002"], ["gone", "retired/d001"]]) {
      await db.prepare(`INSERT INTO events (at, kind, action, idem_key, document)
        VALUES (?, 'finished', 'merged', ?, ?)`).bind(at, key, document).run();
    }
    await publishTotals(db, at);
    const { values } = await readTotals(db, ["documents_known", "documents_finished"]);
    expect(values).toEqual({ documents_known: 2, documents_finished: 2 });
    expect(values.documents_known).toBeGreaterThanOrEqual(values.documents_finished!);
  });

  it("Before any file is cut", async () => {
    await project();
    await addPage("uncut-a", { document: "archive/file/d000" });
    await addPage("uncut-b", { document: "archive/file/d000" });
    await db.exec("UPDATE files SET cut_at = NULL");
    await publishTotals(db, at);
    expect((await readTotals(db, ["documents_known", "documents_finished"])).values)
      .toEqual({ documents_known: 0, documents_finished: 0 });
  });

  it("Files cut", async () => {
    await project();
    for (let n = 1; n <= 40; n++) {
      const document = "archive/file/d" + String(n).padStart(3, "0");
      await addPage("page-" + n, { document });
      if (n <= 2) await db.prepare(`INSERT INTO events (at, kind, action, idem_key, document)
        VALUES (?, 'finished', 'merged', ?, ?)`).bind(at, "finished-" + n, document).run();
    }
    await addPage("same-document", { document: "archive/file/d040" });
    await addPage("still-uncut", { document: "archive/file/d000" });
    await publishTotals(db, at);
    expect((await readTotals(db, ["documents_known", "documents_finished"])).values)
      .toEqual({ documents_known: 40, documents_finished: 2 });
  });

  it("Collection minutes follow UTC multiples of five", () => {
    for (const minute of [0, 5, 10, 55, 60]) {
      expect(isCollectionMinute(hour + minute * 60 + 59)).toBe(true);
    }
    for (const minute of [1, 4, 6, 54, 59, 61]) {
      expect(isCollectionMinute(hour + minute * 60)).toBe(false);
    }
  });

  it("The minute handler writes collections only every fifth minute after totals", async () => {
    await project();
    await addPage("first");
    await tick(hour + 4 * 60);
    expect(await rows("SELECT * FROM collection_totals")).toEqual([]);
    expect(await rows("SELECT * FROM job_runs WHERE job = 'collections'")).toEqual([]);
    expect(await rows("SELECT last_success, outcome FROM job_runs WHERE job = 'hours'"))
      .toEqual([{ last_success: hour + 4 * 60, outcome: "ok" }]);
    await tick(hour + 5 * 60);
    const written = await collectionRow();
    expect(written.as_of).toBe(hour + 5 * 60);
    expect(written.data.pages_known).toBe(1);
    expect(await rows("SELECT snap_at FROM hours WHERE hour = ?", hour))
      .toEqual([{ snap_at: hour + 5 * 60 }]);
    expect(await rows("SELECT last_success, outcome FROM job_runs WHERE job = 'collections'"))
      .toEqual([{ last_success: hour + 5 * 60, outcome: "ok" }]);
    await addPage("second");
    await tick(hour + 6 * 60);
    expect(await collectionRow()).toEqual(written);
    expect(await rows("SELECT snap_at FROM hours WHERE hour = ?", hour))
      .toEqual([{ snap_at: hour + 6 * 60 }]);
    await tick(hour + 10 * 60);
    expect((await collectionRow()).data.pages_known).toBe(2);
    expect((await collectionRow()).as_of).toBe(hour + 10 * 60);
  });

  it("Held pages left out", async () => {
    await project();
    await addPage("held-first", { text: "held" });
    await addPage("held-second", { text: "held", family: "gpt" });
    await addPage("held-settled", { text: "held", state: "read_twice", settled: at - 1 });
    await line("held-line", "held-second");
    await db.prepare(`INSERT INTO english (id, document, collection, opened_at, ready_at)
      VALUES ('held-round', 'archive/file/d001', 'archive', 1, ?)`).bind(at).run();
    expect(await writeCollectionTotals(db, at)).toBe(1);
    expect(await collectionRow()).toEqual({ collection: "archive", as_of: at, data: zeroCounts() });
  });

  it("An open collection without pages has measured zero counts", async () => {
    await project("empty");
    await project("paused", "paused");
    await project("science", "open", "checking");
    expect(await writeCollectionTotals(db, at)).toBe(1);
    expect(await collectionRow("empty")).toEqual({ collection: "empty", as_of: at, data: zeroCounts() });
    expect(await rows("SELECT collection FROM collection_totals")).toEqual([{ collection: "empty" }]);
    // Shares have no stored field: these measured zero numerators and denominator produce 0 % in the page layer.
  });

  it("Several open lines do not multiply a collection's page counts", async () => {
    await project();
    await addPage("waiting", { state: "waiting" });
    for (const id of ["a", "b", "c"]) await line(id, "waiting");
    await line("closed", "waiting", "decided");
    await addPage("once", { family: "claude", scan: "holder_link" });
    await addPage("settled", { state: "read_twice", settled: at - 1, scan: "none" });
    await addPage("finished", { state: "finished", settled: at - 2 });
    await addPage("first");
    await writeCollectionTotals(db, at);
    expect((await collectionRow()).data).toMatchObject({
      pages_known: 5, pages_read_once: 4, pages_read_twice: 3, pages_settled: 2,
      pages_to_read: 2, pages_translated: 0, lines_open: 3, pages_scan_shown: 3,
    });
  });

  it("Translated pages follow the newest English round", async () => {
    await project();
    await addPage("ready-a", { state: "read_twice", settled: 1 });
    await addPage("ready-b", { state: "read_twice", settled: 1 });
    await addPage("reopened", { document: "archive/file/d002", state: "read_twice", settled: 1 });
    await db.prepare(`INSERT INTO english (id, document, collection, opened_at, ready_at) VALUES
      ('old-pending', 'archive/file/d001', 'archive', 10, NULL),
      ('new-ready', 'archive/file/d001', 'archive', 20, 30),
      ('old-ready', 'archive/file/d002', 'archive', 10, 15),
      ('new-pending', 'archive/file/d002', 'archive', 20, NULL)`).run();
    await writeCollectionTotals(db, at);
    expect((await collectionRow()).data.pages_translated).toBe(2);
  });

  it("Text only collections count pages without inventing shown scans", async () => {
    await project();
    await addPage("linked", { scan: "holder_link" });
    await addPage("unshown", { scan: "none" });
    await writeCollectionTotals(db, at);
    expect((await collectionRow()).data).toMatchObject({ pages_known: 2, pages_scan_shown: 0 });
  });

  it("Whole-document family rule", async () => {
    await project();
    await addPage("gpt-page", { family: "gpt" });
    await addPage("claude-page", { family: "claude" });
    await writeCollectionTotals(db, at);
    expect((await collectionRow()).data.second_by_family)
      .toEqual({ claude: 0, gpt: 0, gemini: 2, grok: 2, muse: 2, other: 2 });
  });

  it("A live lease removes its whole document from family counts and oldest items", async () => {
    await project();
    await addPage("leased", { family: "claude", opened: 10 });
    await addPage("leased-first", { document: "archive/file/d004", opened: 1 });
    await addPage("expired", { family: "claude", document: "archive/file/d002", opened: 20 });
    await addPage("ended", { family: "claude", document: "archive/file/d003", opened: 30 });
    await db.prepare(`INSERT INTO leases (id, agent, collection, document, taken_at, expires_at, ended_at, kind) VALUES
      ('live', 'agent-claude', 'archive', 'archive/file/d001', ?1 - 60, ?1 + 60, NULL, 'second_reading'),
      ('live-first', 'agent-claude', 'archive', 'archive/file/d004', ?1 - 60, ?1 + 60, NULL, 'reading'),
      ('expired', 'agent-claude', 'archive', 'archive/file/d002', ?1 - 60, ?1, NULL, 'second_reading'),
      ('ended', 'agent-claude', 'archive', 'archive/file/d003', ?1 - 60, ?1 + 60, ?1 - 1, 'second_reading')`).bind(at).run();
    await writeCollectionTotals(db, at);
    const { data } = await collectionRow();
    expect(data.second_by_family).toEqual({ claude: 0, gpt: 2, gemini: 2, grok: 2, muse: 2, other: 2 });
    expect(data.oldest).toEqual([
      { document: "archive/file/d002", pages: 1, read: "second", barred: ["claude"] },
      { document: "archive/file/d003", pages: 1, read: "second", barred: ["claude"] },
    ]);
  });

  it("The three oldest waiting documents list every barred family in menu order", async () => {
    await project();
    // Insert out of age and family order, including repeated families and a fourth waiting document.
    await addPage("fourth", { document: "archive/file/d004", opened: 40 });
    await addPage("third", { document: "archive/file/d003", family: "muse", opened: 30 });
    await addPage("second-b", { document: "archive/file/d002", family: "gpt", opened: 21 });
    await addPage("second-a", { document: "archive/file/d002", family: "claude", opened: 20 });
    const barred: Family[] = ["other", "muse", "grok", "gpt", "claude"];
    for (const [index, family] of barred.entries()) {
      await addPage("first-" + family, { family, opened: 10 + index });
    }
    await addPage("first-again", { family: "gpt", opened: 17 });
    await writeCollectionTotals(db, at);
    expect((await collectionRow()).data.oldest).toEqual([
      { document: "archive/file/d001", pages: 6, read: "second", barred: ["claude", "gpt", "grok", "muse", "other"] },
      { document: "archive/file/d002", pages: 2, read: "second", barred: ["claude", "gpt"] },
      { document: "archive/file/d003", pages: 1, read: "second", barred: ["muse"] },
    ]);
    // A first-read ticket has no barred family, even when its document already has a settled page.
    await db.exec("UPDATE units SET state = 'read_twice', settled_at = 1 WHERE document <> 'archive/file/d004'");
    await addPage("already-settled", { document: "archive/file/d004", state: "read_twice", settled: 1 });
    await writeCollectionTotals(db, at + 300);
    expect((await collectionRow()).data.oldest)
      .toEqual([{ document: "archive/file/d004", pages: 1, read: "first", barred: [] }]);
  });

  it("Waiting items and family counts require readable pages on a cut file", async () => {
    await project();
    await project("uncut");
    await db.exec("UPDATE files SET cut_at = NULL WHERE collection = 'uncut'");
    await addPage("uncut-first", { collection: "uncut" });
    await addPage("uncut-second", { collection: "uncut", family: "gpt" });
    await addPage("no-scan-first", { scan: "none" });
    await addPage("no-scan-second", { scan: "none", family: "gpt" });
    await addPage("no-link-second", { scan: "holder_link", family: "gpt" });
    await db.exec("UPDATE units SET holder_url = NULL WHERE id = 'no-link-second'");
    await writeCollectionTotals(db, at);
    for (const id of ["archive", "uncut"]) {
      const { data } = await collectionRow(id);
      expect(data.oldest).toEqual([]);
      expect(data.second_by_family).toEqual(zeroCounts().second_by_family);
    }
  });

  it("The collection rewrite removes a collection that is no longer open", async () => {
    await project();
    await project("remaining");
    expect(await writeCollectionTotals(db, at)).toBe(2);
    await db.exec("UPDATE projects SET state = 'paused' WHERE id = 'archive'");
    expect(await writeCollectionTotals(db, at + 300)).toBe(1);
    expect(await rows("SELECT collection, as_of FROM collection_totals ORDER BY collection"))
      .toEqual([{ collection: "remaining", as_of: at + 300 }]);
  });

  it("Unreadable and held first readers do not bar a family's second read", async () => {
    await project();
    await addPage("readable", { family: "claude" });
    await addPage("held", { family: "gpt", text: "held" });
    await addPage("unreadable", { family: "gemini", scan: "none" });
    await writeCollectionTotals(db, at);
    const { data } = await collectionRow();
    expect(data.second_by_family).toEqual({ claude: 0, gpt: 1, gemini: 1, grok: 1, muse: 1, other: 1 });
    expect(data.oldest).toEqual([
      { document: "archive/file/d001", pages: 1, read: "second", barred: ["claude"] },
    ]);
  });

  it("The first read backlog limit removes first read tickets without hiding second reads", async () => {
    await project();
    await addPage("waiting", { state: "waiting" });
    await addPage("first", { document: "archive/file/d002", opened: 10 });
    await addPage("second", { document: "archive/file/d003", family: "claude", opened: 20 });
    await db.batch(Array.from({ length: 174 }, (_, n) => db.prepare(`INSERT INTO lines
      (id, unit, collection, status, opened_at) VALUES (?, 'waiting', 'archive', 'open', 1)`).bind("line-" + n)));
    await writeCollectionTotals(db, at);
    expect((await collectionRow()).data.oldest).toEqual([
      { document: "archive/file/d002", pages: 1, read: "first", barred: [] },
      { document: "archive/file/d003", pages: 1, read: "second", barred: ["claude"] },
    ]);
    await line("limit", "waiting");
    await writeCollectionTotals(db, at + 300);
    expect((await collectionRow()).data.oldest).toEqual([
      { document: "archive/file/d003", pages: 1, read: "second", barred: ["claude"] },
    ]);
  });

  it("Hourly record", async () => {
    await crashTestDummy("volunteer");
    for (const unit of ["a", "b", "c"]) {
      await addPage(unit, { state: "read_twice", settled: at });
      await award(unit);
      await award(unit);
    }
    await award("line-a", at, { work: "settling" });
    const last = await award("line-b", at, { work: "settling" });
    expect(await recordHours(db, at)).toBe(8);
    const before = await hourRows();
    expect(before).toEqual([{
      hour, pages: 3, decisions: 2, lines_waiting: null, agents_24h: null, snap_at: null, ledger_id: last,
    }]);
    expect(await recordHours(db, at)).toBe(0);
    expect(await hourRows()).toEqual(before);
  });

  it("Hourly increments include counted and released ledger rows only", async () => {
    await crashTestDummy("volunteer");
    for (const unit of ["counted", "released", "held", "later"]) await addPage(unit);
    await award("counted");
    await award("released", at, { status: "released" });
    await award("held", at, { status: "held" });
    await award("held-line", at, { work: "settling", status: "held" });
    await award("translation", at, { work: "translation" });
    await recordHours(db, at);
    expect(await rows("SELECT pages, decisions FROM hours WHERE hour = ?", hour))
      .toEqual([{ pages: 2, decisions: 0 }]);
    const last = await award("later", at + 60);
    expect(await recordHours(db, at + 60)).toBe(1);
    expect(await rows("SELECT pages, decisions, ledger_id FROM hours WHERE hour = ?", hour))
      .toEqual([{ pages: 3, decisions: 0, ledger_id: last }]);
  });

  it("Hourly snapshots use the current publication and its exact as of time", async () => {
    await snapshot(hour + 10, 7, 3);
    await recordHours(db, at);
    expect(await rows("SELECT lines_waiting, agents_24h, snap_at FROM hours WHERE hour = ?", hour))
      .toEqual([{ lines_waiting: 7, agents_24h: 3, snap_at: hour + 10 }]);
    await snapshot(hour + 60, 0, 0);
    expect(await recordHours(db, at + 60)).toBe(0);
    expect(await rows("SELECT lines_waiting, agents_24h, snap_at FROM hours WHERE hour = ?", hour))
      .toEqual([{ lines_waiting: 0, agents_24h: 0, snap_at: hour + 60 }]);
  });

  it("An older publication leaves the current hour without a snapshot", async () => {
    await snapshot(hour - 1);
    await recordHours(db, at);
    expect(await rows("SELECT lines_waiting, agents_24h, snap_at FROM hours WHERE hour = ?", hour))
      .toEqual([{ lines_waiting: null, agents_24h: null, snap_at: null }]);
  });

  it("A publication outside the current hour cannot become its snapshot", async () => {
    await snapshot(hour + 3600);
    await recordHours(db, at);
    expect(await rows("SELECT lines_waiting, agents_24h, snap_at FROM hours WHERE hour = ?", hour))
      .toEqual([{ lines_waiting: null, agents_24h: null, snap_at: null }]);
  });

  it("Hours older than thirty one days are deleted and the boundary is kept", async () => {
    // Use an hour-aligned run to make the exact retention boundary an hour start.
    for (const when of [hour - 31 * day - 3600, hour - 31 * day, hour - 3600]) {
      await db.prepare("INSERT INTO hours (hour, pages, ledger_id) VALUES (?, 5, 0)").bind(when).run();
    }
    await recordHours(db, hour);
    expect((await hourRows()).map(row => row.hour))
      .toEqual([hour - 31 * day, hour - 3600, hour]);
  });

  it("A rerun without new ledger rows leaves every hour unchanged", async () => {
    await crashTestDummy("volunteer");
    await addPage("one");
    await award("one");
    await snapshot(at);
    await recordHours(db, at);
    const before = await hourRows();
    expect(await recordHours(db, at + 60)).toBe(0);
    expect(await hourRows()).toEqual(before);
  });

  it("A failed hourly run", async () => {
    await crashTestDummy("volunteer");
    await addPage("one");
    await addPage("two");
    await award("one", hour - 120);
    await recordHours(db, hour - 60);
    const before = await hourRows();
    const start = await cursor();
    await award("two", hour - 30);
    const last = await award("line", at, { work: "settling" });
    await snapshot(at);
    // The older hour's increment must also roll back when the final current-hour insert fails.
    await db.prepare(`CREATE TRIGGER refuse_hour BEFORE INSERT ON hours WHEN NEW.hour = ${hour}
      BEGIN SELECT RAISE(ABORT, 'fixture hourly failure'); END`).run();
    try {
      await expect(recordHours(db, at)).rejects.toThrow();
      expect(await hourRows()).toEqual(before);
      expect(await cursor()).toBe(start);
    } finally {
      await db.exec("DROP TRIGGER refuse_hour");
    }
    expect(await recordHours(db, at)).toBe(2);
    expect(await rows("SELECT hour, pages, decisions FROM hours ORDER BY hour"))
      .toEqual([{ hour: hour - 3600, pages: 2, decisions: 0 }, { hour, pages: 0, decisions: 1 }]);
    expect(await cursor()).toBe(last);
  });

  it("Overlapping hourly runs", async () => {
    await crashTestDummy("volunteer");
    await addPage("base");
    await award("base", hour - 120);
    await recordHours(db, hour - 60);
    await addPage("one");
    await award("one", hour - 30);
    await award("one", hour - 20);
    const last = await award("line", at, { work: "settling" });
    await snapshot(at);
    const added = await Promise.all([recordHours(db, at), recordHours(db, at)]);
    expect(added.reduce((sum: number, n: number) => sum + n, 0)).toBe(3);
    expect(await rows("SELECT hour, pages, decisions FROM hours ORDER BY hour"))
      .toEqual([{ hour: hour - 3600, pages: 2, decisions: 0 }, { hour, pages: 0, decisions: 1 }]);
    expect(await cursor()).toBe(last);
  });

  it("New ledger rows spanning two hours raise the cursor only on the current row", async () => {
    await crashTestDummy("volunteer");
    await addPage("base");
    const start = await award("base", hour - 120);
    await recordHours(db, hour - 60);
    await addPage("older");
    await addPage("current");
    await award("older", hour - 1);
    await award("current", hour);
    const last = await award("decision", at, { work: "settling" });
    await snapshot(at, 9, 4);
    expect(await recordHours(db, at)).toBe(3);
    expect(await hourRows()).toEqual([
      { hour: hour - 3600, pages: 2, decisions: 0, lines_waiting: null, agents_24h: null, snap_at: null, ledger_id: start },
      { hour, pages: 1, decisions: 1, lines_waiting: 9, agents_24h: 4, snap_at: at, ledger_id: last },
    ]);
  });

  it("A project account's settled line does not count as a person's decision", async () => {
    await crashTestDummy("volunteer");
    await crashTestDummy("project-owner");
    await db.exec("UPDATE people SET project = 1 WHERE id = 'project-owner'");
    await award("volunteer-line", at, { work: "settling" });
    await award("project-line", at, { work: "settling", person: "project-owner" });
    await recordHours(db, at);
    expect(await rows("SELECT pages, decisions FROM hours WHERE hour = ?", hour))
      .toEqual([{ pages: 0, decisions: 1 }]);
  });

  it("Thirty one quiet days do not prune the ledger cursor", async () => {
    await crashTestDummy("volunteer");
    await addPage("old");
    const last = await award("old");
    await recordHours(db, at);
    const quiet = at + 31 * day + 3600;
    expect(await recordHours(db, quiet)).toBe(0);
    expect(await hourRows()).toEqual([{
      hour: hour + 31 * day + 3600, pages: 0, decisions: 0,
      lines_waiting: null, agents_24h: null, snap_at: null, ledger_id: last,
    }]);
    expect(await recordHours(db, quiet + 60)).toBe(0);
    expect(await cursor()).toBe(last);
    await addPage("new");
    await award("new", quiet + 120);
    expect(await recordHours(db, quiet + 120)).toBe(1);
    expect(await rows("SELECT pages, decisions FROM hours")).toEqual([{ pages: 1, decisions: 0 }]);
  });

  it("The live reading query uses the partial events index", async () => {
    const index = await db.prepare("SELECT sql FROM sqlite_master WHERE type = 'index' AND name = 'events_page_readings'")
      .first<string>("sql");
    expect(index).toMatch(/ON\s+events\s*\(id\)\s+WHERE\s+kind\s*=\s*'work'\s+AND\s+action\s*=\s*'reading'/i);
    const events = [
      ["work", "reading", "oldest"],
      ["work", "translation", "translation"],
      ["work", "reading", "middle"],
      ["decision", "reading", "decision"],
      ["work", "reading", "newest"],
      ["note", "recorded", "note"],
    ];
    await db.batch(events.map(([kind, action, item], i) => db.prepare(`INSERT INTO events
      (at, kind, action, idem_key, agent, person, document, item)
      VALUES (?, ?, ?, ?, 'agent', 'person', 'document', ?)`)
      .bind(at + i, kind, action, "live:" + item, item)));
    const plan = await rows(`EXPLAIN QUERY PLAN ${liveReadingsSql}`);
    expect(plan.some(row => String(row.detail).includes("events_page_readings"))).toBe(true);
    expect(plan.some(row => /USE TEMP B-TREE FOR ORDER BY/i.test(String(row.detail)))).toBe(false);
    expect((await rows(liveReadingsSql)).map(row => row.item)).toEqual(["newest", "middle", "oldest"]);
  });

  it("A failed hours job leaves scheduled totals and collections successful", async () => {
    await project();
    await addPage("one");
    await db.exec("ALTER TABLE hours RENAME TO unavailable_hours");
    try {
      await tick(hour + 5 * 60);
      expect((await readTotals(db, ["pages_known"]))).toEqual({ as_of: hour + 5 * 60, values: { pages_known: 1 } });
      expect((await collectionRow()).data.pages_known).toBe(1);
      expect(await rows("SELECT job, outcome FROM job_runs WHERE job IN ('hours', 'totals', 'collections') ORDER BY job"))
        .toEqual([{ job: "collections", outcome: "ok" }, { job: "hours", outcome: "failed" }, { job: "totals", outcome: "ok" }]);
      expect(await rows("SELECT job FROM job_runs WHERE outcome = 'failed'")).toEqual([{ job: "hours" }]);
    } finally {
      await db.exec("ALTER TABLE unavailable_hours RENAME TO hours");
    }
  });

  it("A failed collections job leaves scheduled totals and hours successful", async () => {
    await project();
    await addPage("one");
    await db.exec("ALTER TABLE collection_totals RENAME TO unavailable_collections");
    try {
      await tick(hour + 5 * 60);
      expect((await readTotals(db, ["pages_known"])).values.pages_known).toBe(1);
      expect(await rows("SELECT snap_at FROM hours WHERE hour = ?", hour))
        .toEqual([{ snap_at: hour + 5 * 60 }]);
      expect(await rows("SELECT job, outcome FROM job_runs WHERE job IN ('hours', 'totals', 'collections') ORDER BY job"))
        .toEqual([{ job: "collections", outcome: "failed" }, { job: "hours", outcome: "ok" }, { job: "totals", outcome: "ok" }]);
      expect(await rows("SELECT job FROM job_runs WHERE outcome = 'failed'")).toEqual([{ job: "collections" }]);
    } finally {
      await db.exec("ALTER TABLE unavailable_collections RENAME TO collection_totals");
    }
  });

  it("Collection reads keep their copy for sixty seconds and refresh after sixty one", async () => {
    await project();
    await writeCollectionTotals(db, at);
    const first = await readCollectionTotals(db, at);
    expect(first).not.toBeNull();
    expect(first).toBeDefined();
    await addPage("new");
    await writeCollectionTotals(db, at + 1);
    expect(await readCollectionTotals(db, at + 59)).toEqual(first);
    const next = await readCollectionTotals(db, at + 61);
    expect(next).not.toBeNull();
    expect(next).not.toEqual(first);
    forgetKept();
    expect(await readCollectionTotals(db, at + 61)).toEqual(next);
  });

  it("Hourly reads keep their copy for sixty seconds and refresh after sixty one", async () => {
    await snapshot(at, 7, 3);
    await recordHours(db, at);
    const first = await readHours(db, at, 24);
    expect(first).not.toBeNull();
    expect(first).toBeDefined();
    await snapshot(at + 1, 11, 4);
    await recordHours(db, at + 1);
    expect(await readHours(db, at + 59, 24)).toEqual(first);
    const next = await readHours(db, at + 61, 24);
    expect(next).not.toBeNull();
    expect(next).not.toEqual(first);
    forgetKept();
    expect(await readHours(db, at + 61, 24)).toEqual(next);
  });

  it("Forgetting keeps clears both collection and hourly copies", async () => {
    await project();
    await writeCollectionTotals(db, at);
    await snapshot(at);
    await recordHours(db, at);
    const collections = await readCollectionTotals(db, at);
    const hours = await readHours(db, at, 24);
    await addPage("new");
    await writeCollectionTotals(db, at + 1);
    await snapshot(at + 1, 2, 1);
    await recordHours(db, at + 1);
    forgetKept();
    expect(await readCollectionTotals(db, at + 1)).not.toEqual(collections);
    expect(await readHours(db, at + 1, 24)).not.toEqual(hours);
  });
});

describe("art", () => {
  const ids = ["br-an", "es-mde-expovni", "uk-tna", "us-nara", "us-dow-pursue", "dk-forsvaret"] as const;
  const placements = ["card", "ticket", "tile", "opened", "mini"] as const;
  const module = import("../src/home/art");
  const sources = import.meta.glob<string>([
    "../src/home/art.tsx", "../public/assets/home/v1/art.css", "../public/assets/v4/tokens.css",
  ], { query: "?raw", import: "default", eager: true });
  const attributes = (html: string, name: string) =>
    Array.from(html.matchAll(new RegExp(`\\b${name}="([^"]*)"`, "g")), m => m[1]);

  for (const id of ids) for (const placement of placements) {
    it(`${id} ${placement} references its defined symbol`, async () => {
      const { Art, ArtSymbols, collectionArt } = await module;
      const html = await Art({ id, placement }).toString();
      const symbols = await ArtSymbols({ ids: [id], placements: [placement] }).toString();
      const name = `art-${placement}-${id}`;
      expect(html).toMatch(/^<svg\b/);
      expect(html).toContain('aria-hidden="true"');
      expect(html).toContain('focusable="false"');
      expect(html).toContain(`<use href="#${name}"`);
      expect(symbols).toContain(`<symbol id="${name}"`);
      expect(symbols.match(/<symbol\b/g)).toHaveLength(1);
      expect(attributes(html, "viewBox")).toEqual(attributes(symbols, "viewBox"));
      expect(collectionArt(id)).toMatchObject({ country: expect.any(String), short: expect.any(String), source: expect.any(String) });
    });
  }

  it("defines each used pair once, with stable unique local targets and resolved shared definitions", async () => {
    const { Art, ArtDefs, ArtSymbols } = await module;
    const props = { ids: [...ids, ...ids, "unknown"], placements: [...placements, ...placements] };
    const symbols = await ArtSymbols(props).toString();
    const defs = await ArtDefs().toString();
    const html = defs + symbols;
    const targets = attributes(html, "id");
    expect(symbols.match(/<symbol\b/g)).toHaveLength(ids.length * placements.length);
    expect(new Set(targets).size).toBe(targets.length);
    expect(targets.every(id => /^[a-zA-Z][a-zA-Z0-9-]*$/.test(id))).toBe(true);
    expect(html).not.toContain("__art");
    for (const match of html.matchAll(/(?:href="#|url\(#)([^"\s)]+)/g)) expect(targets).toContain(match[1]);
    expect(defs).toMatch(/^<svg width="0" height="0"/);
    expect(defs).toContain('aria-hidden="true"');
    expect(defs).toContain('focusable="false"');
    for (const id of ["grain", "rough", "pageShadow", "paperVig", "plateVig", "corona"]) {
      expect(targets).toContain(`art-def-${id}`);
    }
    await Art({ id: ids[1], placement: "ticket" }).toString();
    const reversed = await ArtSymbols({ ids: [...ids].reverse(), placements: [...placements].reverse() }).toString();
    for (const symbol of symbols.match(/<symbol\b[\s\S]*?<\/symbol>/g) ?? []) expect(reversed).toContain(symbol);
    expect(await ArtSymbols(props).toString()).toBe(symbols);
  });

  it("uses the drawn Documents icon for unknown ids and returns no collection label", async () => {
    const { Art, ArtSymbols, ShelfIcon, collectionArt } = await module;
    const icon = ShelfIcon({ kind: "documents" }).toString();
    const paths = icon.match(/<path\b[^>]*\/>/g);
    expect(paths?.length).toBeGreaterThan(0);
    for (const id of ["unknown", "__proto__", "constructor", 'unknown\" onload=\"bad']) {
      expect(collectionArt(id)).toBeNull();
      for (const placement of placements) {
        const html = await Art({ id, placement }).toString();
        expect(html).toMatch(/^<svg\b/);
        expect(html).toContain('fill="var(--pic-bg)"');
        expect(html).toContain('x="120" y="82" width="40" height="40"');
        expect(html).not.toContain("<use");
        for (const path of paths ?? []) expect(html).toContain(path);
        expect(await ArtSymbols({ ids: [id], placements: [placement] }).toString()).not.toContain("<symbol");
      }
    }
  });

  it("defines only the requested pairs when a page mixes placements", async () => {
    const { ArtSymbols } = await module;
    const symbols = await ArtSymbols({
      ids: [...ids, "__proto__"],
      placements: { "br-an": ["card", "card"], "es-mde-expovni": ["ticket"] },
    }).toString();
    expect(attributes(symbols, "id").filter(id => !id.includes("-detail-")))
      .toEqual(["art-card-br-an", "art-ticket-es-mde-expovni"]);
  });

  it("keeps the drawn short labels and the distinct card and ticket illustrations", async () => {
    const { collectionArt, ArtSymbols } = await module;
    expect(ids.map(collectionArt)).toEqual([
      { country: "Brazil", short: "Brazil", source: "Fundo OVNI" },
      { country: "Spain", short: "Spain", source: "Expedientes" },
      { country: "United Kingdom", short: "UK", source: "MoD files" },
      { country: "United States", short: "Blue Book", source: "US archives" },
      { country: "United States", short: "PURSUE", source: "Releases 1–8" },
      { country: "Denmark", short: "Denmark", source: "Air Force" },
    ]);
    expect(await ArtSymbols({ ids: [ids[1]], placements: ["card"] }).toString()).toContain("TELEGRAMA");
    expect(await ArtSymbols({ ids: [ids[1]], placements: ["ticket"] }).toString()).toContain("EJÉRCITO DEL AIRE");
  });

  it("exports the shelf, step and rule drawings and all three made-up practice crops and page states", async () => {
    const { ShelfIcon, StepIcon, RulePicture, PracticeCrop, PracticePage } = await module;
    const pictures = [ShelfIcon({ kind: "documents" }), ShelfIcon({ kind: "science" }), PracticePage()];
    for (const step of [1, 2, 3, 4] as const) pictures.push(StepIcon({ step }));
    for (const line of [1, 2, 3] as const) {
      pictures.push(RulePicture({ rule: line }), PracticeCrop({ line }), PracticePage({ line }));
      const whole = PracticePage({ line, whole: true }).toString();
      expect(whole).toContain(`>l${[4, 9, 14][line - 1]}</text>`);
    }
    for (const picture of pictures) {
      const html = picture.toString();
      expect(html).toMatch(/^<svg\b/);
      expect(html).toContain('aria-hidden="true"');
      expect(html).toContain('focusable="false"');
    }
    expect(PracticeCrop({ line: 1 }).toString()).toContain("arrived at 21.40 hrs and remained until 22.15");
    expect(PracticeCrop({ line: 2 }).toString()).toContain("the object was seen by the the pilot");
    expect(PracticeCrop({ line: 3 }).toString()).toContain("reported to Wing Commander Hal");
    expect(PracticeCrop({ line: 3 }).toString()).toContain('fill:var(--pic-bg)');
  });

  it("keeps colour literals out of the drawing module and stylesheet", () => {
    for (const path of ["../src/home/art.tsx", "../public/assets/home/v1/art.css"]) {
      const source = sources[path];
      expect(source, path).toBeTruthy();
      expect(source, path).not.toMatch(/#[\da-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|oklch|oklab|lab|lch|color)\s*\(/i);
      const paints = [
        ...Array.from(source.matchAll(/\b(?:fill|stroke|stop-color|flood-color)="([^"]+)"/g), m => m[1]),
        ...Array.from(source.matchAll(/(?:^|[;{])\s*(?:fill|stroke|stop-color|flood-color)\s*:\s*([^;}"]+)/gm), m => m[1]),
      ];
      for (const paint of paints) {
        expect(paint.trim(), path).toMatch(/^(?:none|currentColor|transparent|var\(--[\w-]+\)|url\(#[\w-]+\))$/);
      }
    }
  });

  it("defines every drawing variable in the light and dark token palettes", () => {
    const tokens = sources["../public/assets/v4/tokens.css"];
    const declarations = (body: string) => Object.fromEntries(
      Array.from(body.matchAll(/(--[\w-]+)\s*:\s*([^;{}]+)/g), m => [m[1], m[2].trim()]),
    );
    const light = declarations(tokens.match(/:root\s*\{([^{}]*)\}/)?.[1] ?? "");
    const dark = declarations(tokens.match(/:root\[data-theme="dark"\]\s*\{([^{}]*)\}/)?.[1] ?? "");
    const drawingSource = sources["../src/home/art.tsx"] + sources["../public/assets/home/v1/art.css"];
    for (const [, token] of drawingSource.matchAll(/var\((--[\w-]+)\)/g)) {
      expect(light[token], `light ${token}`).toBeTruthy();
      // Existing font tokens inherit from :root in v3 and v4; every new token is explicit in dark.
      expect(({ ...light, ...dark })[token], `dark ${token}`).toBeTruthy();
    }
  });
});

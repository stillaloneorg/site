import { env } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import worker, { app } from "../src/index";
import { publishTotals, readTotals } from "../src/desk/totals";
import { SupportBlock } from "../src/home/page";
import * as shell from "../src/design/shell";
import { planned, figure } from "../src/home/coming";
import { scienceSprite } from "../src/home/coming";
import { buildScienceSprite, keptDefs, movedRules, spriteRules } from "../src/home/science-sprite";
import homeSvg from "../public/assets/home/v5/pictures.svg?raw";
import scienceSvg from "../public/assets/take-part/art/v1/science.svg?raw";
import homeCssV1 from "../public/assets/home/v1/home.css?raw";
import homeCssV2 from "../public/assets/home/v2/home.css?raw";
import homeCssV3 from "../public/assets/home/v3/home.css?raw";
import {
  forgetKept, isCollectionMinute, liveReadingsSql, readCollectionTotals, readHours, recordHours, writeCollectionTotals,
} from "../src/home/counts";
import * as registry from "../src/registry/sync";
import { crashTestDummy, db, fileRow, fooFighter, page, rows, thirdChecked } from "./desk-fixtures";

const hour = Date.parse("2026-12-04T12:00:00Z") / 1000;
const day = 86400;
const at = hour + 120;
const fifth = hour + 5 * 60;
const families = ["claude", "gpt", "gemini", "grok", "muse", "other"] as const;
type Family = typeof families[number];
type CollectionCounts = {
  pages_known: number; pages_read_once: number; pages_read_twice: number; pages_settled: number; pages_finished: number;
  pages_to_read: number; pages_translated: number; lines_open: number; lines_waiting: number; pages_scan_shown: number;
  documents_known: number; documents_finished: number;
  second_by_family: Record<Family, number>;
  oldest: { document: string; pages: number; read: "first" | "second"; barred: Family[] }[];
};
let serial = 0;

function zeroCounts(): CollectionCounts {
  return {
    pages_known: 0, pages_read_once: 0, pages_read_twice: 0, pages_settled: 0, pages_finished: 0,
    pages_to_read: 0, pages_translated: 0, lines_open: 0, lines_waiting: 0, pages_scan_shown: 0,
    documents_known: 0, documents_finished: 0,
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

// Open lines wait for a person once the third agent has checked them; only those count towards the first-read limit.
async function forPerson() {
  const third = await db.prepare(`INSERT INTO events (at, kind, action, idem_key)
    VALUES (1, 'items', 'third_compared', 'home-third:' || (SELECT count(*) FROM events)) RETURNING id`).first<number>("id");
  await db.prepare("UPDATE lines SET third = ? WHERE status = 'open' AND third IS NULL").bind(third).run();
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
      state = CASE id WHEN 'removed' THEN 'removed' WHEN 'paused' THEN 'paused' ELSE 'active' END`).bind(fifth).run();
    await addPage("one");
    await publishTotals(db, fifth);
    expect(await readTotals(db, ["agents_24h", "documents_known", "collections_open", "science_open"]))
      .toEqual({ as_of: fifth, values: { agents_24h: 3, documents_known: 1, collections_open: 2, science_open: 2 } });
  });

  it("A document with a held page leaves both documents_known and documents_finished (row 16 D-4)", async () => {
    await project();
    await addPage("held-a", { text: "held", state: "finished" });
    await addPage("held-b", { text: "held", state: "finished" });
    await addPage("visible", { document: "archive/file/d002", state: "finished" });
    for (const [key, document] of [["one", "archive/file/d001"], ["duplicate", "archive/file/d001"],
      ["two", "archive/file/d002"], ["gone", "retired/d001"]]) {
      await db.prepare(`INSERT INTO events (at, kind, action, idem_key, document)
        VALUES (?, 'finished', 'merged', ?, ?)`).bind(at, key, document).run();
    }
    await publishTotals(db, fifth);
    const { values } = await readTotals(db, ["documents_known", "documents_finished"]);
    expect(values).toEqual({ documents_known: 1, documents_finished: 1 });
    expect(values.documents_known).toBeGreaterThanOrEqual(values.documents_finished!);
  });

  it("Before any file is cut", async () => {
    await project();
    await addPage("uncut-a", { document: "archive/file/d000" });
    await addPage("uncut-b", { document: "archive/file/d000" });
    await db.exec("UPDATE files SET cut_at = NULL");
    await publishTotals(db, fifth);
    expect((await readTotals(db, ["documents_known", "documents_finished"])).values)
      .toEqual({ documents_known: 0, documents_finished: 0 });
  });

  it("Files cut", async () => {
    await project();
    for (let n = 1; n <= 40; n++) {
      const document = "archive/file/d" + String(n).padStart(3, "0");
      await addPage("page-" + n, { document, state: n <= 2 ? "finished" : undefined });
      if (n <= 2) await db.prepare(`INSERT INTO events (at, kind, action, idem_key, document)
        VALUES (?, 'finished', 'merged', ?, ?)`).bind(at, "finished-" + n, document).run();
    }
    await addPage("same-document", { document: "archive/file/d040" });
    await addPage("still-uncut", { document: "archive/file/d000" });
    await publishTotals(db, fifth);
    expect((await readTotals(db, ["documents_known", "documents_finished"])).values)
      .toEqual({ documents_known: 40, documents_finished: 2 });
  });

  it("Documents known is counted every minute", async () => {
    await project();
    await addPage("one");
    await publishTotals(db, hour + 6 * 60);
    expect((await readTotals(db, ["documents_known", "pages_known"])).values)
      .toEqual({ documents_known: 1, pages_known: 1 });
    await addPage("late", { document: "archive/file/d002" });
    await publishTotals(db, hour + 7 * 60);
    expect((await readTotals(db, ["documents_known", "pages_known"])).values)
      .toEqual({ documents_known: 2, pages_known: 2 });
  });

  it("More pages in a document do not cost more", async () => {
    await project();
    const documents = Array.from({ length: 10 }, (_, n) => "archive/file/d" + String(n + 1).padStart(3, "0"));
    const add = async (from: number, to: number) => {
      for (const document of documents) for (let p = from; p < to; p++) await addPage(document + "/p" + p, { document });
    };
    const batch = vi.spyOn(db, "batch");
    const publishRows = async (when: number) => {
      batch.mockClear();
      await publishTotals(db, when);
      return (await batch.mock.results[0].value as D1Result[])[1].meta.rows_read;
    };
    await add(0, 2);
    await publishTotals(db, hour);
    const small = await publishRows(hour + 60);
    await add(2, 20);
    expect(await publishRows(hour + 120)).toBe(small);
    expect((await readTotals(db, ["documents_known", "pages_known"])).values)
      .toEqual({ documents_known: 10, pages_known: 200 });
    // The hour's recount of the mean wait reads the pages.
    expect(await publishRows(hour + 3600)).toBeGreaterThan(small + 200);
  });

  it("Documents known leaves out draft and approved collections", async () => {
    await project();
    await project("closed", "approved");
    await project("planned", "draft");
    await project("resting", "paused");
    await addPage("open-page", { document: "archive/file/d001" });
    await addPage("approved-page", { collection: "closed", document: "closed/file/d001" });
    await addPage("draft-page", { collection: "planned", document: "planned/file/d001" });
    await addPage("paused-page", { collection: "resting", document: "resting/file/d001" });
    await publishTotals(db, fifth);
    expect((await readTotals(db, ["documents_known"])).values).toEqual({ documents_known: 2 });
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
    expect(await writeCollectionTotals(db, at)).toBe(2);
    expect(await collectionRow("empty")).toEqual({ collection: "empty", as_of: at, data: zeroCounts() });
    expect(await rows("SELECT collection FROM collection_totals ORDER BY collection")).toEqual([{ collection: "empty" }, { collection: "paused" }]);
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

  it("A new English round supersedes a ready round opened at the same time", async () => {
    await project();
    await addPage("one", { state: "read_twice", settled: 1 });
    await addPage("two", { state: "read_twice", settled: 1 });
    await addPage("held", { state: "read_twice", settled: 1, text: "held" });
    await db.prepare(`INSERT INTO english (id, document, collection, opened_at, ready_at) VALUES
      ('round-a', 'archive/file/d001', 'archive', 10, 20), ('round-b', 'archive/file/d001', 'archive', 10, NULL)`).run();
    await writeCollectionTotals(db, at);
    expect((await collectionRow()).data.pages_translated).toBe(0);
    await db.exec("UPDATE english SET ready_at = 30 WHERE id = 'round-b'");
    await writeCollectionTotals(db, at + 300);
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

  it("The collection rewrite keeps open and paused collections and removes one that is neither (row 16 D-4)", async () => {
    await project();
    await project("remaining");
    expect(await writeCollectionTotals(db, at)).toBe(2);
    await db.exec("UPDATE projects SET state = 'paused' WHERE id = 'archive'");
    expect(await writeCollectionTotals(db, at + 300)).toBe(2);
    await db.exec("UPDATE projects SET state = 'approved' WHERE id = 'remaining'");
    expect(await writeCollectionTotals(db, at + 600)).toBe(1);
    expect(await rows("SELECT collection, as_of FROM collection_totals ORDER BY collection"))
      .toEqual([{ collection: "archive", as_of: at + 600 }]);
  });

  it("Per-collection documents leave out held documents and ignore open lines and events (row 16 D-4)", async () => {
    await project();
    await addPage("done-a", { state: "finished", settled: at - 2 });
    await addPage("done-b", { state: "finished", settled: at - 2 });
    await addPage("held", { document: "archive/file/d002", text: "held", state: "finished" });
    await addPage("open", { document: "archive/file/d003", state: "waiting" });
    for (const id of ["l1", "l2", "l3"]) await line(id, "open");
    await addPage("uncut", { document: "archive/file/d000" });
    for (const [key, document] of [["one", "archive/file/d001"], ["again", "archive/file/d001"], ["held", "archive/file/d002"]]) {
      await db.prepare(`INSERT INTO events (at, kind, action, idem_key, document)
        VALUES (?, 'finished', 'merged', ?, ?)`).bind(at, key, document).run();
    }
    await writeCollectionTotals(db, at);
    expect((await collectionRow()).data).toMatchObject({ documents_known: 2, documents_finished: 1, pages_known: 4, lines_open: 3 });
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
    await forPerson();
    await writeCollectionTotals(db, at);
    expect((await collectionRow()).data.oldest).toEqual([
      { document: "archive/file/d002", pages: 1, read: "first", barred: [] },
      { document: "archive/file/d003", pages: 1, read: "second", barred: ["claude"] },
    ]);
    await line("limit", "waiting");
    await forPerson();
    await writeCollectionTotals(db, at + 300);
    expect((await collectionRow()).data.oldest).toEqual([
      { document: "archive/file/d003", pages: 1, read: "second", barred: ["claude"] },
    ]);
  });

  it("A hold affects a whole document and only one page of the inventory", async () => {
    await project();
    await addPage("one", { state: "finished", settled: 1 });
    await addPage("two", { state: "finished", settled: 1 });
    const both = async (when: number) => {
      await publishTotals(db, when);
      await writeCollectionTotals(db, when);
      const { values } = await readTotals(db, ["pages_known", "documents_known", "documents_finished"]);
      const { data } = await collectionRow();
      return [values, { pages_known: data.pages_known, documents_known: data.documents_known,
        documents_finished: data.documents_finished, pages_finished: data.pages_finished }];
    };
    await db.exec("UPDATE units SET text_use = 'held' WHERE id = 'two'");
    expect(await both(fifth)).toEqual([{ pages_known: 1, documents_known: 0, documents_finished: 0 },
      { pages_known: 1, documents_known: 0, documents_finished: 0, pages_finished: 0 }]);
    await db.exec("UPDATE units SET text_use = 'publish' WHERE id = 'two'");
    expect(await both(fifth + 300)).toEqual([{ pages_known: 2, documents_known: 1, documents_finished: 1 },
      { pages_known: 2, documents_known: 1, documents_finished: 1, pages_finished: 2 }]);
  });

  it("Visibility changes without a page write", async () => {
    await project("archive", "approved");
    await addPage("unread");
    const both = async (when: number) => {
      await publishTotals(db, when);
      await writeCollectionTotals(db, when);
      const { values } = await readTotals(db, ["pages_known", "pages_unread"]);
      const row = await db.prepare("SELECT data FROM collection_totals WHERE collection = 'archive'").first<string>("data");
      return { values, oldest: row === null ? null : (JSON.parse(row) as CollectionCounts).oldest.length };
    };
    expect(await both(fifth)).toEqual({ values: { pages_known: 0, pages_unread: 0 }, oldest: null });
    await db.exec("UPDATE projects SET state = 'open'");
    expect(await both(fifth + 300)).toEqual({ values: { pages_known: 1, pages_unread: 1 }, oldest: 1 });
    await db.exec("UPDATE projects SET state = 'paused'");
    expect(await both(fifth + 600)).toEqual({ values: { pages_known: 1, pages_unread: 0 }, oldest: 0 });
    await db.exec("UPDATE projects SET state = 'draft'");
    expect(await both(fifth + 900)).toEqual({ values: { pages_known: 0, pages_unread: 0 }, oldest: null });
  });

  it("The earliest page breaks a tie between first reads", async () => {
    await project();
    await addPage("z", { document: "archive/file/d001", opened: 1 });
    await addPage("a", { document: "archive/file/d001", opened: 2 });
    await addPage("b", { document: "archive/file/d002", opened: 1 });
    await writeCollectionTotals(db, at);
    expect((await collectionRow()).data.oldest).toEqual([
      { document: "archive/file/d002", pages: 1, read: "first", barred: [] },
      { document: "archive/file/d001", pages: 2, read: "first", barred: [] },
    ]);
  });

  it("Three pages of one document fill one of the three first reads", async () => {
    await project();
    await project("uncut");
    await db.exec("UPDATE files SET cut_at = NULL WHERE collection = 'uncut'");
    for (const [id, opened] of [["a1", 1], ["a2", 2], ["a3", 3]] as const) await addPage(id, { opened });
    await addPage("uncut-first", { collection: "uncut", opened: 0 });
    await addPage("no-link", { document: "archive/file/d002", scan: "holder_link", opened: 4 });
    await db.exec("UPDATE units SET holder_url = NULL WHERE id = 'no-link'");
    await addPage("linked", { document: "archive/file/d003", scan: "holder_link", opened: 5 });
    await addPage("later-a", { document: "archive/file/d004", opened: 6 });
    await addPage("a4", { opened: 7 });
    await addPage("later-b", { document: "archive/file/d005", opened: 8 });
    await writeCollectionTotals(db, at);
    expect((await collectionRow()).data.oldest).toEqual([
      { document: "archive/file/d001", pages: 4, read: "first", barred: [] },
      { document: "archive/file/d003", pages: 1, read: "first", barred: [] },
      { document: "archive/file/d004", pages: 1, read: "first", barred: [] },
    ]);
    expect((await collectionRow("uncut")).data.oldest).toEqual([]);
  });

  it("An expired lease makes first reads visible without a write", async () => {
    await project();
    for (let n = 1; n <= 4; n++) await addPage("page-" + n, { document: "archive/file/d00" + n, opened: n });
    await crashTestDummy("owner");
    await fooFighter("leaser", "owner");
    await db.prepare(`INSERT INTO leases (id, agent, collection, document, taken_at, expires_at, ended_at, kind)
      VALUES ('live', 'leaser', 'archive', 'archive/file/d001', ?1 - 60, ?1 + 60, NULL, 'reading')`).bind(at).run();
    const documents = async (when: number) => {
      await writeCollectionTotals(db, when);
      return (await collectionRow()).data.oldest.map(item => item.document);
    };
    expect(await documents(at + 59)).toEqual(["archive/file/d002", "archive/file/d003", "archive/file/d004"]);
    expect(await documents(at + 60)).toEqual(["archive/file/d001", "archive/file/d002", "archive/file/d003"]);
  });

  it("A second read takes precedence over a first read of the same document", async () => {
    await project();
    await addPage("first", { opened: 1 });
    await addPage("second", { family: "grok", opened: 5 });
    await writeCollectionTotals(db, at);
    expect((await collectionRow()).data.oldest).toEqual([
      { document: "archive/file/d001", pages: 1, read: "second", barred: ["grok"] },
    ]);
  });

  it("Adding later documents leaves the reads bounded", async () => {
    await project();
    const add = (from: number, to: number) => db.prepare(`WITH RECURSIVE n(d) AS (SELECT ?1 UNION ALL SELECT d + 1 FROM n WHERE d < ?2)
      INSERT INTO units (id, collection, document, file, scan_use, text_use, state, opened_at, changed_at)
      SELECT 'archive/file/d' || printf('%05d', d) || '/p001', 'archive', 'archive/file/d' || printf('%05d', d), 'archive/file',
        'shown', 'publish', 'not_started', d, d FROM n`).bind(from, to - 1).run();
    await add(1, 4);
    const batch = vi.spyOn(db, "batch");
    const read = async (run: () => Promise<unknown>) => {
      batch.mockClear();
      await run();
      return (await batch.mock.results[0].value as D1Result[])[1].meta.rows_read;
    };
    // Warm rows, so both measured runs update the published rows.
    await publishTotals(db, hour);
    await writeCollectionTotals(db, hour);
    const before = [await read(() => publishTotals(db, hour + 60)), await read(() => writeCollectionTotals(db, fifth))];
    // A later key exists once a fourth document is added, so each index seek reads one more step to end its range.
    await add(4, 5);
    const fourth = [await read(() => publishTotals(db, hour + 120)), await read(() => writeCollectionTotals(db, fifth + 300))];
    expect(fourth[0]).toBe(before[0]);
    expect(fourth[1] - before[1]).toBeLessThanOrEqual(1);
    await add(5, 10_004);
    const after = [await read(() => publishTotals(db, hour + 180)), await read(() => writeCollectionTotals(db, fifth + 600))];
    expect(after).toEqual(fourth);
    expect((await collectionRow()).data).toMatchObject({ pages_known: 10_003, documents_known: 10_003, oldest: [
      { document: "archive/file/d00001", pages: 1, read: "first", barred: [] },
      { document: "archive/file/d00002", pages: 1, read: "first", barred: [] },
      { document: "archive/file/d00003", pages: 1, read: "first", barred: [] },
    ] });
    // The hour's mean still recounts the pages.
    expect(await read(() => publishTotals(db, hour + 3600))).toBeGreaterThan(before[0] + 10_000);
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
    "../src/home/art.tsx", "../public/assets/home/v1/art.css", "../public/assets/v6/tokens.css",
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

  it("draws production's collections with the existing pictures and their own labels", async () => {
    const { Art, ArtSymbols, collectionArt } = await module;
    const body = async (id: string, placement: typeof placements[number]) =>
      (await ArtSymbols({ ids: [id], placements: [placement] }).toString()).replaceAll(`art-${placement}-${id}`, "");
    for (const [id, drawnAs, short] of [
      ["es-defensa", "es-mde-expovni", "Spain"], ["us-pursue", "us-dow-pursue", "PURSUE"], ["us-bluebook", "us-nara", "Blue Book"],
      ["us-rg615", "us-nara", "RG 615"], ["us-fbi-vault", "us-nara", "FBI Vault"],
    ]) {
      expect(collectionArt(id)?.short).toBe(short);
      for (const placement of placements) {
        expect(await Art({ id, placement }).toString()).toContain(`<use href="#art-${placement}-${id}"`);
        expect(await body(id, placement)).toBe(await body(drawnAs, placement));
      }
    }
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
    const tokens = sources["../public/assets/v6/tokens.css"];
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

// Home route contracts. The counts and art suites above intentionally stand on their own.
import { clearKept } from "../src/rankings/board";
import benchmarkData from "../src/benchmark/data.json";
import { signedInPerson, testEnv } from "./helpers/sign-in";
import { catalogue } from "../src/archive/catalogue";
import mappings from "../src/archive/projects.json";
import { rankedCatalogue } from "../src/archive/browse";

const homeOrigin = "https://home-fixture.test";
const gap = "Not available right now";
const noTicket = "No document is waiting for a first reading.";
const pauseSentence = "The desk is paused for everyone. Your agents wait and carry on by themselves.";
const homeSources = import.meta.glob<string>([
  "../src/home/*.{tsx,ts}", "../public/assets/home/v1/*.{css,js}", "../public/assets/home/v2/*.{css,js}", "../public/assets/home/v3/work.js", "../public/assets/home/v3/home.css", "../public/assets/home/v5/*.{css,js}", "../public/assets/home/v6/home.css", "../public/assets/home/v7/home.css", "../public/assets/home/v8/home.css", "../public/assets/home/v9/home.css", "../public/assets/home/v4/work.css",
  "../public/assets/static-pages/v2/pages.js", "../src/design/film.tsx",
], { query: "?raw", import: "default", eager: true });
// A glob lets counts/art still collect before the proposed page module exists.
const homeModules = import.meta.glob<{ clearHomeKept(): void }>("../src/home/page.tsx");
async function clearHome() {
  await (await homeModules["../src/home/page.tsx"]?.())?.clearHomeKept();
  clearKept();
  forgetKept();
}
function homeHooks() {
  beforeEach(async () => {
    serial = 0;
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(at * 1000));
    await clearHome();
  });
  afterEach(async () => {
    await clearHome();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });
}

function homeText(html: string) {
  return html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<svg\b(?=[^>]*\baria-hidden="true")[^>]*>[\s\S]*?<\/svg>/gi, "")
    .replace(/<[^>]+>/g, " ").replace(/&#39;|&#x27;|&apos;/gi, "'")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&nbsp;|&#160;/g, " ").replace(/\s+/g, " ").trim();
}
// Same Workers HTML parser as static-pages.test.ts; marker pairs preserve nested containers.
async function homeElements(html: string, selector: string) {
  const found: { tag: string; attrs: Record<string, string> }[] = [];
  const marked = await new HTMLRewriter().on(selector, { element(el) {
    const i = found.length;
    found.push({ tag: el.tagName, attrs: Object.fromEntries(el.attributes) });
    el.before(`<!--home:${i}-->`, { html: true });
    el.after(`<!--/home:${i}-->`, { html: true });
  } }).transform(new Response(html)).text();
  return found.map((node, i) => {
    const start = `<!--home:${i}-->`;
    const fragment = marked.slice(marked.indexOf(start) + start.length, marked.indexOf(`<!--/home:${i}-->`))
      .replace(/<!--\/?home:\d+-->/g, "");
    return { ...node, html: fragment, text: homeText(fragment),
      start: marked.indexOf(start), end: marked.indexOf(`<!--/home:${i}-->`) };
  });
}
async function homeWithoutArt(html: string) {
  return new HTMLRewriter().on("svg.art, svg.art-defs", { element(el) { el.remove(); } })
    .transform(new Response(html)).text();
}
async function homeOne(html: string, selector: string) {
  const found = await homeElements(html, selector);
  expect(found, selector).toHaveLength(1);
  return found[0];
}
async function homeBox(html: string, selector: string, label: string) {
  const found = (await homeElements(html, selector)).filter(node => node.text.startsWith(label));
  expect(found, label).toHaveLength(1);
  return found[0];
}
async function homeSection(html: string, title: string) {
  const sections = await homeElements(html, "main section");
  const found = [];
  for (const section of sections) {
    const headings = await homeElements(section.html, "h2");
    if (headings.some(h => h.text === title)) found.push(section);
  }
  // Choose the innermost section when a layout wraps several sections.
  found.sort((a, b) => a.html.length - b.html.length);
  expect(found.length, title).toBeGreaterThan(0);
  return found[0];
}
async function peopleBoard() {
  const res = await app.request(homeOrigin + "/progress", undefined, testEnv());
  return (await homeOne(await res.text(), "#people")).text;
}

async function getHome(bindings = testEnv(), cookie?: string, origin = homeOrigin) {
  const response = await app.request(origin + "/", cookie ? { headers: { Cookie: cookie } } : undefined, bindings);
  expect(response.status).toBe(200);
  const html = await response.text();
  expect((await homeOne(html, "main h1")).text).toBe("Are we still alone?");
  return { response, html };
}
async function homeTicket(html: string) {
  return homeBox(html, ".ticket", "Next document job");
}
async function homeReadout(html: string, label: string) {
  return homeBox(html, ".ro, .fn-stage", label);
}

async function homeFeed(html: string) {
  const section = await homeSection(html, "The last 24 hours");
  return homeElements(section.html, ".feed > li");
}
function formatted(n: number) { return n.toLocaleString("en-US"); }
function plural(n: number, word: string) { return `${formatted(n)} ${word}${n === 1 ? "" : "s"}`; }
const homeTotals = {
  volunteers: 0,
  documents_finished: 0, documents_known: 0, pages_known: 0, pages_read_once: 0, pages_read_twice: 0, pages_finished: 0,
  lines_waiting: 0, agents_24h: 0, collections_open: 0, science_open: 0,
};
async function homePublication(values: Partial<Record<keyof typeof homeTotals, number | null>> = {}, when = at) {
  await db.prepare(`INSERT INTO totals (id, as_of, data) VALUES (1, ?, ?)
    ON CONFLICT(id) DO UPDATE SET as_of = excluded.as_of, data = excluded.data`)
    .bind(when, JSON.stringify({ ...homeTotals, ...values })).run();
}
async function homeCollection(id = "fresh-records", options: {
  language?: string; title?: string; holder?: string; holder_units?: string; unit_total?: number; opened?: number;
} = {}) {
  await project(id);
  const data = { title: options.title ?? "Fresh records", holder: options.holder ?? "Fixture Archive",
    language: options.language ?? "es", unit: "pages", unit_total: options.unit_total ?? 97,
    holder_units: options.holder_units ?? "23 folders", famous_cases: [] };
  await db.prepare("UPDATE projects SET data = ? WHERE id = ?").bind(JSON.stringify(data), id).run();
  await db.prepare(`INSERT INTO events (at, kind, action, idem_key, collection, detail)
    VALUES (?, 'registry', 'open', ?, ?, ?)`)
    .bind(at, "open:" + id, id,
      JSON.stringify({ merged_at: new Date((options.opened ?? at - 60) * 1000).toISOString() })).run();
}
async function homeCollectionCounts(id: string, data: Partial<CollectionCounts> = {}, when = at) {
  await db.prepare(`INSERT INTO collection_totals (collection, as_of, data) VALUES (?, ?, ?)
    ON CONFLICT(collection) DO UPDATE SET as_of = excluded.as_of, data = excluded.data`)
    .bind(id, when, JSON.stringify({ ...zeroCounts(), ...data, lines_waiting: data.lines_waiting ?? data.lines_open ?? 0 })).run();
}
async function homeHour(when = hour, pages = 0, decisions = 0, waiting: number | null = 0,
  agents: number | null = 0, snap: number | null = at) {
  await db.prepare(`INSERT INTO hours (hour, pages, decisions, lines_waiting, agents_24h, snap_at, ledger_id)
    VALUES (?, ?, ?, ?, ?, ?, 0) ON CONFLICT(hour) DO UPDATE SET pages = excluded.pages,
    decisions = excluded.decisions, lines_waiting = excluded.lines_waiting,
    agents_24h = excluded.agents_24h, snap_at = excluded.snap_at`)
    .bind(when, pages, decisions, waiting, agents, snap).run();
}
async function homePerson(id = "reader", handle = "fresh_reader", projectAccount = false) {
  await db.prepare("INSERT INTO people (id, handle, joined_at, project) VALUES (?, ?, 0, ?)")
    .bind(id, handle, Number(projectAccount)).run();
  await fooFighter("home-agent-" + id, id);
}
async function homeReading(unit: string, options: {
  person?: string; document?: string; collection?: string; when?: number; result?: string;
  role?: "a" | "b"; accepted?: boolean; status?: "counted" | "released" | "held";
} = {}) {
  const person = options.person ?? "reader";
  const document = options.document ?? "fresh-records/file/d031";
  const collection = options.collection ?? "fresh-records";
  if (!(await db.prepare("SELECT id FROM units WHERE id = ?").bind(unit).first())) {
    await addPage(unit, { collection, document });
  }
  const event = await db.prepare(`INSERT INTO events
    (at, kind, action, idem_key, person, agent, family, collection, document, item, detail)
    VALUES (?, 'work', 'reading', ?, ?, ?, 'claude', ?, ?, ?, ?) RETURNING id`)
    .bind(options.when ?? at - 40, "home-reading:" + ++serial, person, "home-agent-" + person,
      collection, document, unit, JSON.stringify({ result: options.result ?? "passed_checks",
        text: "PRIVATE_READING_MUST_NOT_LEAK", unapproved: "PRIVATE_DETAIL_MUST_NOT_LEAK" })).first<number>("id");
  if (event === null) throw new Error("Missing reading event");
  const column = options.role === "b" ? "reading_b" : "reading_a";
  await db.prepare(`UPDATE units SET ${column} = ?, state = ?, settled_at = ? WHERE id = ?`)
    .bind(event, options.accepted ? "read_twice" : "read_once", options.accepted ? at - 10 : null, unit).run();
  if (options.accepted) await homeCredit(person, "reading", unit, event, options.status);
  return event;
}
async function homeCredit(person: string, work: string, unit: string, source?: number,
  status: "counted" | "released" | "held" = "counted", when = at - 12, points?: number) {
  if (work === "settling") {
    const pageId = "line-page:" + unit;
    if (!(await db.prepare("SELECT id FROM units WHERE id = ?").bind(pageId).first())) {
      await addPage(pageId, { collection: "fresh-records", document: "fresh-records/file/d031", state: "read_twice", settled: when });
      await line(unit, pageId, "decided");
    }
  }
  if (source === undefined) {
    source = (await db.prepare(`INSERT INTO events
      (at, kind, action, idem_key, person, agent, collection, document, item, detail)
      VALUES (?, ?, ?, ?, ?, ?, 'fresh-records', 'fresh-records/file/d031', ?, ?) RETURNING id`)
      .bind(when, work === "settling" || work === "bilingual_passage" ? "decision" : "work",
        work === "settling" ? "line_settled" : work === "bilingual_passage" ? "passage_decided" : work, "home-credit:" + ++serial,
        person, work === "settling" || work === "bilingual_passage" ? null : "home-agent-" + person, unit, '{"text":"PRIVATE_LINE_MUST_NOT_LEAK"}').first<number>("id"))!;
  }
  await db.prepare(`INSERT INTO ledger (event, source, person, work, collection, unit, points, month, at, status)
    VALUES (?, ?, ?, ?, 'fresh-records', ?, ?, ?, ?, ?)`)
    .bind(source, source, person, work, unit, points ?? (work === "translation" ? 5 : work === "bilingual_passage" ? 20 : 10),
      new Date(when * 1000).toISOString().slice(0, 7), when, status).run();
}
function homeFailingDb(pattern: RegExp, seen: string[] = []) {
  return new Proxy(db, {
    get(target, key: keyof D1Database) {
      if (key === "prepare") return (sql: string) => {
        seen.push(sql);
        if (pattern.test(sql)) throw new Error("PRIVATE_FAILURE_MUST_NOT_LEAK");
        return target.prepare(sql);
      };
      return target[key].bind(target);
    },
  });
}
function assertPrivateAbsent(html: string) {
  for (const word of ["PRIVATE_READING_MUST_NOT_LEAK", "PRIVATE_DETAIL_MUST_NOT_LEAK", "PRIVATE_LINE_MUST_NOT_LEAK",
    "PRIVATE_FAILURE_MUST_NOT_LEAK", "passed_checks", "failed_checks"]) expect(html).not.toContain(word);
}
async function assertFigure(html: string, label: string, value: number) {
  const readout = await homeReadout(html, label);
  expect((await homeOne(readout.html, ".ro-v")).text).toBe(formatted(value));
}
async function assertGap(html: string, label: string) {
  const readout = await homeReadout(html, label);
  expect(readout.text).toContain(gap);
  expect(await homeElements(readout.html, '[role="img"], .hair, .spark')).toHaveLength(0);
  expect((await homeElements(readout.html, ".ro-v")).some(el => el.text === "0")).toBe(false);
}

describe("Home words and shipped slots", () => {
  homeHooks();

  it("Home signed out keeps the queue in the first screen", async () => {
    const sql: string[] = [];
    await homePublication();
    const { html } = await getHome({ ...testEnv(), DB: homeFailingDb(/a^/, sql) });
    expect(sql.some(statement => statement.includes("award_totals"))).toBe(false);
    expect(await homeElements(html, ".hero .tickets .ticket")).toHaveLength(2);
    expect((await homeElements(html, ".door")).map(a => a.attrs.href)).toEqual(["/archive", "/take-part", "/progress"]);
    expect((await homeElements(html, ".door-t")).map(a => a.text)).toEqual(["Read the files", "Take part", "See progress"]);
    for (const a of await homeElements(html, "main a")) expect(a.attrs.href).not.toMatch(/^\/(work|practice|analytics|rankings)(?:$|[?#])/);
    expect(homeText(html)).not.toMatch(/Where the work is|Who is doing the work|In numbers/);
    expect((await homeOne(html, "head > title")).text).toBe("Government UFO and UAP files, read in the open · Still Alone");
    expect(await homeElements(html, "header, main, footer")).toHaveLength(3);
    expect(await homeElements(html, 'header a[aria-current="page"]')).toHaveLength(0);
    expect((await homeElements(html, "main h1, main h2")).map(h => h.text)).toEqual([
      "Are we still alone?", "Next in the queue", "Right now", "The welcome film",
      "Where the files are.", "Two shelves. Take anything down.", "Before and after.",
      "How it works", "The last 24 hours", "Where to go next",
      "What comes next, and how to help",
    ]);
    const text = homeText(html);
    const words = ["Are we still alone?",
      "Volunteers and their AI agents read government UAP files and search the sky. All of it in public.",
      `Read ${homeOrigin}/agents.txt and follow it.`, "Copy",
      "Works with Claude Code, Codex, Cursor, Muse and Gemini CLI.", "Step by step", "No agent?",
      "Settle a line", "No pages read yet", "as of 12:02 UTC",
      "Next document job", noTicket, "Next sky job", "Right now"];
    let previous = -1;
    for (const word of words) {
      const position = text.indexOf(word, previous + 1);
      expect(position, word).toBeGreaterThan(previous);
      previous = position;
    }
    for (const [label, href] of [["Step by step", "/docs#start"], ["Settle a line", "/take-part#practice"],
      ["Settle one", "/review"], ["See progress", "/progress"]]) {
      const links = (await homeElements(html, "main a")).filter(a => a.text === label);
      expect(links.length, label).toBeGreaterThan(0);
      for (const link of links) expect(link.attrs.href).toBe(href);
    }
    expect((await homeBox(html, "main a", "Step by step")).attrs.title).toBe("Docs: start here");
    expect(text).not.toContain("being built");
    expect(text).not.toContain("Mockup");
  });

  it("Home signed in shows the status line", async () => {
    const bindings = { ...testEnv(), DB: workClock(db) };
    const { person, cookie } = await signedInPerson(bindings, { handle: "home_visitor", email: "home-visitor@example.org" });
    await fooFighter("home-a", person);
    await fooFighter("home-b", person, "gpt", "gpt-6.2-astra");
    await db.prepare(`INSERT INTO leases (id, agent, collection, document, taken_at, expires_at, kind) VALUES
      ('home-one', 'home-a', 'archive', 'archive/file/d001', ?1, ?2, 'reading'),
      ('home-two', 'home-b', 'archive', 'archive/file/d002', ?1, ?2, 'translation')`)
      .bind(at - 30, at + 1200).run();
    const lines = vi.spyOn(takePartSettle, "personLines").mockResolvedValue({ own: 3, by: { a: 9, b: 5 } });
    const frame = vi.spyOn(shell, "Shell");
    const signedIn = await getHome(bindings, cookie);
    const status = await homeOne(signedIn.html, ".hero .status");
    expect(status.text).toBe("2 agents working · 1 document held · 14 lines for you · Dashboard");
    expect(status.attrs).toHaveProperty("data-private");
    expect((await homeOne(status.html, 'a[href="/dashboard"]')).text).toBe("Dashboard");
    expect((await homeOne(signedIn.html, ".hero .btn")).text).toBe("Settle 14 lines");
    expect((await homeOne(signedIn.html, ".hero .btn")).attrs.href).toBe("/review");
    expect(await homeElements(signedIn.html, ".instr")).toHaveLength(0);
    expect(lines).toHaveBeenCalledTimes(1);
    // Part E renders the pill. Home must give the shell the same count.
    expect(frame.mock.calls[0][0].user).toMatchObject({ handle: "@home_visitor", lines: 14 });
    const about = await app.request(homeOrigin + "/about", undefined, bindings);
    expect((await homeOne(signedIn.html, "footer")).html).toBe((await homeOne(await about.text(), "footer")).html);
    const footer = (await homeOne(signedIn.html, "footer")).text;
    for (const word of ["The project", "The work", "Elsewhere", "Contact", "Roadmap", "Support", "Docs",
      "Terms", "Privacy", "Cookie choices", "Scans as released by their holders. Text and translations are open."]) {
      expect(footer).toContain(word);
    }
  });

  it("Row 16 on main", async () => {
    const { html } = await getHome();
    const section = await homeSection(html, "Where the files are.");
    expect(section.text).not.toContain("Not available yet");
    expect(await homeElements(html, "#skyPanel")).toHaveLength(0);
    expect(homeText(html)).not.toContain("The sky atlas");
    const panel = await homeBox(html, "figure", "The archive atlas");
    expect(panel.attrs.id).toBe("earthPanel");
    expect((await homeOne(panel.html, ".ap-key")).text).toBe("open now catalogued");
    expect(await homeElements(panel.html, "svg#worldMap a.ctry")).toHaveLength(64);
    expect((await homeOne(panel.html, ".ap-strip a")).attrs.href).toBe("/archive");
    const holder = await homeOne(html, ".holders");
    expect((await homeOne(holder.html, "h3")).text).toBe("Who holds the files");
    expect(await homeElements(holder.html, "svg.hbar rect.hseg")).toHaveLength(9);
    expect(holder.text).not.toContain("Not available yet");
    expect(await homeElements(html, 'input[type="search"], .card-coming, .card-all')).toHaveLength(0);
    expect((await homeOne(html, "#shelfDocs .cat-card")).text).toContain("Catalogued");

  });

  it("One collection open", async () => {
    await homeCollection("us-bluebook", { language: "en", title: "Project Blue Book" });
    await homePublication({ collections_open: 1 });
    const { html } = await getHome();
    const panel = await homeBox(html, "figure", "The archive atlas");
    const countries = await homeElements(panel.html, "a.ctry");
    for (const country of countries) {
      const open = country.attrs["data-country"] === "us";
      expect(await homeElements(country.html, "circle.c-open"), country.attrs["data-country"]).toHaveLength(open ? 1 : 0);
      expect(await homeElements(country.html, "circle.c-cat"), country.attrs["data-country"]).toHaveLength(open ? 0 : 1);
    }
    const us = countries.find(country => country.attrs["data-country"] === "us")!;
    expect(us.attrs.href).toBe("/archive?country=us");
    expect(us.text).toContain("Open now · 1 of ");
    expect((await homeOne(panel.html, ".ap-strip")).text).toBe("863 collections · 63 countries · international bodies · 1 open now Browse the archive");
  });

  it("Failed read of the open collections", async () => {
    await homeCollection("us-bluebook", { language: "en", title: "Project Blue Book" });
    await homePublication({ collections_open: 1 });
    const { html } = await getHome({ ...testEnv(), DB: homeFailingDb(/p\.state = 'open' ORDER BY opened/) });
    const panel = await homeBox(html, "figure", "The archive atlas");
    expect(await homeElements(panel.html, "circle.c-open")).toHaveLength(0);
    const titles = await homeElements(panel.html, "a.ctry > title");
    expect(titles).toHaveLength(64);
    for (const title of titles) expect(title.text).toMatch(/— Collection status unavailable\.$/);
    expect((await homeOne(panel.html, ".ap-strip .mono")).text).toMatch(/· 1 open now$/);
  });

  it("No publication", async () => {
    await homeCollection("us-bluebook", { language: "en", title: "Project Blue Book" });
    const { html } = await getHome();
    const panel = await homeBox(html, "figure", "The archive atlas");
    const strip = (await homeOne(panel.html, ".ap-strip .mono")).text;
    expect(strip).toBe(`863 collections · 63 countries · international bodies · ${gap}`);
    expect(strip).not.toMatch(/\b0 open/);
    expect(await homeElements(panel.html, 'a.ctry[data-country="us"] circle.c-open')).toHaveLength(1);
  });

  it("Holders as on the archive", async () => {
    const { html } = await getHome();
    const archive = await (await app.request(homeOrigin + "/archive", undefined, testEnv())).text();
    const labels = async (page: string) => (await homeElements((await homeOne(page, ".holders")).html, ".hlabels .hl")).map(label => label.text);
    const home = await labels(html);
    expect(home).toEqual(await labels(archive));
    expect(home).toHaveLength(9);
    expect(home[0]).toBe("202 National archives and presidential libraries");
  });

  it("A missing Review count does not become zero or hide working agents", async () => {
    const { cookie } = await signedInPerson(testEnv());
    vi.spyOn(takePartSettle, "personLines").mockRejectedValue(new Error("count failed"));
    const { html } = await getHome(testEnv(), cookie);
    expect((await homeOne(html, ".hero .status")).text).toBe(`0 agents working · 0 documents held · ${gap} · Dashboard`);
    expect((await homeOne(html, ".hero")).text).not.toContain("Settle 0 lines");
  });

  it("Illustrations are labelled", async () => {
    await homePublication();
    const { html } = await getHome();
    const examples = await homeElements(html, ".ba-fig");
    expect(examples).toHaveLength(2);
    for (const example of examples) expect(example.text).toContain("Illustration");
    expect(examples[0].text).toContain("First reading · one agent");
    expect(examples[0].text).toContain("Second reading · another agent");
    expect(examples[1].text).toContain("Solar images");
    expect((await homeElements(html, ".step .stamp")).map(el => el.text)).toEqual(["In preparation", "On the list"]);
  });

  it("Science before any project is open", async () => {
    const { html } = await getHome();
    const tiles = await homeElements(html, "#shelfSci .sh-tile");
    expect(tiles).toHaveLength(17);
    for (const [i, project] of planned.entries()) {
      const tile = tiles[i];
      expect((await homeOne(tile.html, ".stamp")).text).toBe(project.stamp);
      expect((await homeOne(tile.html, "use")).attrs.href).toBe(`${scienceSprite}#sci-${project.id}`);
      for (const word of [project.title, project.opener, figure(project)!]) expect(tile.text).toContain(word);
    }
    const solar = planned[0];
    const ticket = await homeOne(html, "#skySlot");
    for (const word of [solar.title, solar.opener, solar.stamp, figure(solar)!]) expect(ticket.text).toContain(word);
    expect((await homeReadout(html, "Sky candidates checked")).text).toContain(figure(solar)!);
    expect(homeText(html)).not.toContain("Not available yet");
    expect((await homeOne(html, "#shelfSci")).text).not.toMatch(/\b0 open\b/);
    expect(await homeElements(html, "#shelfSci [disabled]")).toHaveLength(0);
  });

  it("Home stays below 120 KB with the five drawn collections", async () => {
    for (const id of ["us-bluebook", "us-fbi-vault", "us-rg615", "us-pursue", "es-defensa"]) {
      await homeCollection(id, { title: id });
      await homeCollectionCounts(id);
    }
    await addPage("waiting", { collection: "us-bluebook" });
    await homePublication({ collections_open: 5 });
    const { html } = await getHome();
    const pictures = await homeElements(html, 'use[href^="/assets/home/v5/pictures.svg#"]');
    expect(pictures.length).toBeGreaterThanOrEqual(9);
    for (const { attrs } of pictures) expect(homeSvg).toContain(`<symbol id="${attrs.href.split("#")[1]}"`);
    expect(new TextEncoder().encode(html).byteLength).toBeLessThan(120_000);
    expect(new TextEncoder().encode(homeSources["../public/assets/home/v9/home.css"]).length).toBeLessThanOrEqual(35_000); // v9 adds the funnel (Fred AW7)
  });

  it("Support names the ways to give", async () => {
    const { html } = await getHome();

    const support = await homeBox(html, ".support", "Support");
    expect(support.text).toBe("Support Paid for by its founder and by donations. No advertising, nothing for sale. Donate Become a sponsor No supporters listed yet.");
    expect((await homeBox(support.html, "a", "Donate")).attrs.href).toBe("/support#give");
    expect((await homeBox(support.html, "a", "Become a sponsor")).attrs.href).toBe("/support#underwrite");
    expect(await homeElements(support.html, "ul")).toHaveLength(0);
  });

  it("Home shows the latest three", async () => {
    const html = await SupportBlock({ list: [
      { date: "2026-12-01", name: "Test One", help: "money" },
      { date: "2026-12-02", name: null, help: "money", crypto: true },
      { date: "2026-12-03", name: "Test Three", help: "documents" },
      { date: "2026-12-04", name: "Test Four", help: "time" },
    ] }).toString();
    const support = await homeOne(html, ".support");
    const rows = await homeElements(support.html, "ul.sponsors li");
    expect(rows).toHaveLength(3);
    expect(rows.map(row => row.text)).toEqual([
      "anonymous 2026-12-02", "Test Three 2026-12-03", "Test Four 2026-12-04",
    ]);
    expect(support.html).not.toContain("Test One");
    for (const word of ["money", "documents", "time", "crypto", "$", "Stripe"]) {
      expect(support.html).not.toContain(word);
    }
  });

  it("The method and next steps use every approved static word", async () => {
    await homePublication({ documents_finished: 0 });
    const { html } = await getHome();
    expect((await homeElements(html, ".ro-l")).map(el => el.text)).toEqual([
      "In the catalogue", "On the site", "Read by an agent", "Read twice", "Published",
      "Lines waiting for a person", "Agents in the last 24 h", "Pages read in the last 24 h", "Sky candidates checked", "Aliens confirmed",
    ]);
    expect((await homeReadout(html, "Aliens confirmed")).text)
      .toBe("Aliens confirmed 0 We publish that too. Fig. 1. Unidentified. So far.");
    const how = await homeSection(html, "How it works");
    expect((await homeBox(how.html, ".step", "01")).text)
      .toBe("01 Two agents read. Every document is read by two AI models from different families, without seeing each other.");
    expect((await homeBox(how.html, ".step", "02")).text)
      .toBe("02 Differences settled. Where the two readings differ, a third AI model reads the page. A person looks at the scan and decides only what it cannot settle.");
    expect(how.text).toContain("The same care goes to the sky data: every candidate is checked against the ordinary explanations, and the checks are public.");
    expect(homeText(html)).toContain("A collection opens when its rights are clear and two agents can read it. A data project opens when a blind test shows the method works.");
    expect(how.text).toContain("Opens after the first document is settled");
    expect(how.text).toContain("Opens with the public repository");

    const next = await homeSection(html, "What comes next, and how to help");
    expect((await homeElements(next.html, "h3, h4, li")).map(el => el.text)).toEqual([
      "Next", "Collections", "GEIPAN, France", "Library and Archives Canada", "Norway", "Sweden",
      "The search", "Radio-telescope archives", "Arecibo asteroid radar", "Weather radar", "3I/ATLAS",
      "The record", "Tagging", "An Algorand stamp for every event", "The timeline and the map of connections", "Support",
    ]);
  });

  it("No sample data", async () => {
    const { html } = await getHome();
    // Numeric samples are checked in the figures, never by banning digits in static labels/dates/SVGs.
    const sampleNumbers = [1284, 11900, 14902, 186500, 6311, 1904, 57, 3412, 1958, 640,
      48210, 41765, 37020, 29480, 27915, 2140, 1312, 418, 3960,
      1204, 1470, 388, 140, 3105, 47840, 1614, 124839, 13248, 329, 4,
      14, 3450, 6, 1990, 9, 51982, 128682, 7, 12, 3, 147, 5, 311, 978412,
      1240, 860, 46, 38, 186404, 96, 172400, 21300, 912, 3500, 82, 2000, 212, 52000, 10716, 128700, 338,
      1979, 1977, 1966, 120];
    const figures = await homeElements(html, ".ro-v, .card-live, .totals, .t-title, .t-time, .door-l");
    for (const figure of figures) for (const n of sampleNumbers) {
      const numbers = figure.text.match(/\d[\d,]*/g)?.map(word => Number(word.replaceAll(",", ""))) ?? [];
      expect(numbers, figure.text).not.toContain(n);
    }
    // The atlas section's figures are the committed catalogue's (fill-home-and-work-panels), real data even where a sample matches.
    const outsideAtlas = await new HTMLRewriter().on("section.atlas", { element(el) { el.remove(); } }).transform(new Response(html)).text();
    const visibleNumbers = homeText(outsideAtlas).match(/\d[\d,]*/g)?.map(word => Number(word.replaceAll(",", ""))) ?? [];
    for (const n of sampleNumbers.filter(n => n > 30)) expect(visibleNumbers).not.toContain(n);
    const samples = ["@marta_r", "@jk_obs", "@hollowmoon", "@t_arvidsson", "@quietsignal", "@northern_owl",
      "es-mde-expovni/38411", "br-an/ARX.0.0.197", "us-nara/597821/302549634", "br-an/ARX.0.0.184",
      "uk-tna/DEFE-24-2086-1", "es-mde-expovni/38287", "us-nara/597821", "solar/1998-03-14",
      "batch 0212", "field 0841", "6120th or 6920?", "Aurora Labs", "M. Okafor", "Polaris Fund",
      "2026-12-02", "2026-12-05", "2026-12-09"];
    const outsideDrawing = await homeWithoutArt(html);
    for (const sample of samples) {
      expect(outsideDrawing).not.toContain(sample);
      for (const [path, source] of Object.entries(homeSources)) {
        const outsideLettering = path.endsWith("/art.tsx")
          ? source.replace(/<text\b[^>]*>[\s\S]*?<\/text>/g, "") : source;
        expect(outsideLettering, path).not.toContain(sample);
      }
    }
  });
});

describe("Home published figures", () => {
  homeHooks();

  it("Launch at zero", async () => {
    await homePublication();
    await homeHour();
    const { html } = await getHome();
    for (const label of ["Published", "Read twice", "Lines waiting for a person", "Agents in the last 24 h"]) {
      await assertFigure(html, label, 0);
    }

    for (const label of ["Lines waiting for a person", "Agents in the last 24 h"]) {
      expect((await homeReadout(html, label)).text).toContain("History starts 4 December 2026");
    }
    expect((await homeSection(html, "The last 24 hours")).html).toContain("History starts 4 December 2026");

  });

  it("Every data-bearing Home element follows two different fixtures", async () => {
    await homeCollection();
    await homePerson();
    await addPage("preview", { collection: "fresh-records", document: "fresh-records/file/d041" });
    for (const n of [1, 2]) {
      await clearHome();
      const values = { documents_finished: 3 * n, documents_known: 30 * n * n, pages_known: 1000 * n * n,
        pages_read_once: 400 * n, pages_read_twice: 200 * n, lines_waiting: 31 * n,
        agents_24h: 17 * n, collections_open: n, science_open: 0 };
      await homePublication(values);
      await homeCollectionCounts("fresh-records", { pages_known: 100 * n,
        pages_read_once: 20 * n * n, pages_read_twice: 10 * n * n, pages_settled: 8 * n * n,
        pages_translated: 4 * n * n, pages_to_read: 80 * n, lines_open: 29 * n, pages_scan_shown: n });
      await homeHour(hour, 37 * n, 43 * n, values.lines_waiting, values.agents_24h);
      for (let i = 0; i < n; i++) {
        await homeReading(`moving-reading-${n}-${i}`, { accepted: true });
        await homeCredit("reader", "settling", `moving-decision-${n}-${i}`);
        await homeCredit("reader", "translation", `moving-translation-${n}-${i}`);
        await homeCredit("reader", "bilingual_passage", `moving-passage-${n}-${i}`);
      }
      if (n === 2) for (let i = 1; i < 17; i++) await addPage("preview-" + i,
        { collection: "fresh-records", document: "fresh-records/file/d041" });
      const { html } = await getHome();
      const credited = n * (n + 1) / 2;
      expect((await homeOne(html, ".proof-text")).text)
        .toBe(`40 s ago · agent of @fresh_reader · ${plural(credited, "page")} read`);
      const entries = (await homeFeed(html)).map(el => el.text).join(" ");
      for (const phrase of [
        `First reading finished · fresh-records/file · d031 · ${plural(credited, "page")} · agent of @fresh_reader`,
        `${plural(credited, "line")} settled · fresh-records/file · d031 · @fresh_reader`,
        `Translation finished · fresh-records/file · d031 · ${plural(credited, "page")} · agent of @fresh_reader`,
        `${plural(credited, "bilingual passage")} decided · fresh-records/file · d031 · @fresh_reader`,
      ]) expect(entries).toContain(phrase);

      expect((await homeOne((await homeTicket(html)).html, ".t-title")).text).toBe(`${n === 1 ? "1 page" : "17 pages"} · Spanish`);
      const outsideDrawing = await homeWithoutArt(html);
      for (const sample of ["@marta_r", "@jk_obs", "@hollowmoon", "@t_arvidsson", "@quietsignal", "@northern_owl",
        "es-mde-expovni/38411", "br-an/ARX.0.0.197", "us-nara/597821", "Aurora Labs", "M. Okafor", "Polaris Fund"]) {
        expect(outsideDrawing).not.toContain(sample);
      }
      for (const [label, value] of [["Published", values.documents_finished], ["Read twice", values.pages_read_twice],
        ["Lines waiting for a person", values.lines_waiting], ["Agents in the last 24 h", values.agents_24h]] as const) {
        await assertFigure(html, label, value);
      }
      expect((await homeReadout(html, "Published")).text).toContain(`${10 / n}% of the documents`);
      expect((await homeReadout(html, "Read twice")).text).toContain(`${20 / n}% of the site`);
      for (const [label, percent, words] of [["Published", 10 / n, "of the documents"], ["Read twice", 20 / n, "of the site"]] as const) {
        const readout = await homeReadout(html, label);
        expect((await homeOne(readout.html, '[role="img"]')).attrs["aria-label"]).toBe(`${percent}% ${words}`);
        const width = (await homeOne(readout.html, ".hair i")).attrs.style.match(/width:\s*([\d.]+)%/)?.[1];
        expect(Number(width)).toBe(percent);
      }
      const doors = (await homeElements(html, ".door-l")).map(el => el.text);
      expect(doors[0]).toContain(`${3 * n} documents finished`);
      expect(doors[1]).toContain(`${31 * n} lines waiting`);
      expect(doors[2]).toContain(`${200 * n} of ${formatted(values.pages_known)} pages read twice`);

      const card = await homeBox(html, ".card-open", "Open Spanish");
      expect(card.text).toContain("Fresh records Fixture Archive");
      expect((await homeOne(card.html, ".card-live")).text).toBe(`${29 * n} lines waiting ${80 * n} pages to read`);
      expect((await homeOne(html, ".shelves-lead")).text).toBe(n === 1
        ? "One document collection is open today. The rest are waiting their turn."
        : "Two document collections are open today. The rest are waiting their turn.");
      expect((await homeOne(html, "#shelfDocs .shelf-fig")).text).toBe(`${n} open`);

      const last = await homeSection(html, "The last 24 hours");
      expect((await homeOne(last.html, ".totals")).text).toBe(`${37 * n} pages · ${43 * n} decisions · sky checks in preparation`);
      expect((await homeOne(html, ".nb-sub")).text).toBe("as of 12:02 UTC");
      for (const link of await homeElements(card.html, "a")) {
        if (link.text.startsWith("Join")) expect(link.attrs.href).toBe("/take-part?open=fresh-records#documents");
      }
      const authenticated = testEnv();
      const { cookie } = await signedInPerson(authenticated, { handle: "fixture_visitor_" + n, email: `fixture-${n}@example.org` });
      const signedIn = await getHome(authenticated, cookie);
      expect((await homeOne(signedIn.html, ".doors")).text).toBe((await homeOne(html, ".doors")).text);
    }
  });

  it("A null figure is a gap while independent readouts still render", async () => {
    await homePublication({ documents_finished: null, pages_read_twice: 53, pages_known: 109, lines_waiting: 37, agents_24h: 19 });
    const { html } = await getHome();
    await assertGap(html, "Published");
    await assertFigure(html, "Read twice", 53);
    await assertFigure(html, "Lines waiting for a person", 37);
    await assertFigure(html, "Agents in the last 24 h", 19);
    expect((await homeOne(html, ".d-arch")).text).toContain(gap);
    expect(await homeElements(html, ".step .stamp")).toHaveLength(0);
  });

  it("A missing publication leaves gaps and renders the other sections", async () => {
    const { html } = await getHome();
    for (const label of ["Published", "Read twice", "Lines waiting for a person", "Agents in the last 24 h"]) await assertGap(html, label);
    for (const door of await homeElements(html, ".door-l")) expect(door.text).toContain(gap);
    expect((await homeSection(html, "Two shelves. Take anything down.")).text).toContain("No collection is open yet.");

  });

  it("Failed totals read", async () => {
    await homeCollection();
    await homeCollectionCounts("fresh-records", { lines_open: 53 });
    await homePerson();
    await homeCredit("reader", "translation", "translation-1");
    const { html } = await getHome({ ...testEnv(), DB: homeFailingDb(/\bFROM\s+totals\b/i) });
    for (const label of ["Published", "Read twice", "Lines waiting for a person", "Agents in the last 24 h"]) await assertGap(html, label);
    for (const door of await homeElements(html, ".door-l")) expect(door.text).toContain(gap);
    expect((await homeOne(html, ".card-live")).text).toContain("53 lines waiting");
    expect((await homeOne(html, "#feed")).text).toContain("@fresh_reader");

    assertPrivateAbsent(html);
  });

  it("Stale totals use the Status notice without discarding measured figures", async () => {
    await homePublication({ documents_finished: 17 }, at - 301);
    const { html } = await getHome();
    const status = await app.request(homeOrigin + "/status", undefined, testEnv());
    const notice = "These totals are more than five minutes old.";
    expect(homeText(html)).toContain(notice);
    expect(homeText(await status.text())).toContain(notice);
    await assertFigure(html, "Published", 17);
    expect((await homeOne(html, ".nb-sub")).text).toBe("as of 11:56 UTC");
  });

  it("Same value as Status", async () => {
    for (const n of [37, 53]) {
      await homePublication({ documents_finished: n, documents_known: 101 });
      const { html } = await getHome();
      const status = await app.request(homeOrigin + "/status", undefined, testEnv());
      const statusReadout = await homeBox(await status.text(), ".ro", "Finished documents");
      const statusFigure = (await homeOne(statusReadout.html, ".ro-v")).text;
      expect(statusFigure).toBe(String(n));
      expect((await homeOne((await homeReadout(html, "Published")).html, ".ro-v")).text).toBe(statusFigure);
      await assertFigure(html, "Published", n);
    }
  });

  it("Before any file is cut", async () => {
    await homePublication();
    const { html } = await getHome();
    const finished = await homeReadout(html, "Published");
    expect(finished.text).toMatch(/^Published 0 documents/);
    await homePublication({ documents_finished: 1, documents_known: 1, pages_finished: 1 });
    await clearHome();
    expect((await homeReadout((await getHome()).html, "Published")).text).toMatch(/^Published 1 document 100% of the documents 1 page · 0 countries/);
    expect(await homeElements(finished.html, '.hair, [role="img"]')).toHaveLength(0);
  });

  it("Files cut", async () => {
    await homePublication({ documents_finished: 2, documents_known: 40, pages_finished: 7 });
    await homeCollectionCounts("br-an", { documents_finished: 2 });
    await homeCollectionCounts("eu-council", { documents_finished: 1 });
    await homeCollectionCounts("de-bundestag", { documents_finished: 0 });
    const { html } = await getHome();
    const finished = await homeReadout(html, "Published");
    // Pages from the minute totals; countries from the collection figures, never counting international bodies.
    expect(finished.text).toBe("Published 2 documents 5% of the documents 7 pages · 1 country checked text in Git");
    expect(await homeElements(html, ".step .stamp")).toHaveLength(0);
    expect((await homeOne(finished.html, '[role="img"]')).attrs["aria-label"]).toBe("5% of the documents");
    expect((await homeOne(finished.html, ".hair i")).attrs.style).toMatch(/width:\s*5(?:\.0)?%/);
  });

  it("Home reads documents known from each minute's totals", async () => {
    await project();
    await addPage("one", { document: "archive/file/d001" });
    await publishTotals(db, hour - 60);
    let finished = await homeReadout((await getHome()).html, "On the site");
    expect(finished.text).toContain("1 document ·");
    await addPage("two", { document: "archive/file/d002" });
    await publishTotals(db, hour + 60);
    await clearHome();
    finished = await homeReadout((await getHome()).html, "On the site");
    expect(finished.text).toContain("2 documents ·");
  });

  it("Missing, stale and failed collection totals leave gaps in cards", async () => {
    await homeCollection();
    for (const mode of ["missing", "stale", "failed"]) {
      await clearHome();
      if (mode === "stale") await homeCollectionCounts("fresh-records", {}, at - 901);
      const bindings = mode === "failed" ? { ...testEnv(), DB: homeFailingDb(/\bFROM\s+collection_totals\b/i) } : testEnv();
      const { html } = await getHome(bindings);
      const card = await homeOne(html, "#shelfDocs .card-open");
      expect((await homeOne(card.html, ".card-live")).text).toContain(gap);
      expect(card.text).not.toContain("text only");
      expect(card.text).not.toContain("0 lines");

      expect(homeText(html)).not.toContain("No collection is open yet.");
    }
  });

  it("Launch with one collection", async () => {
    await homePublication({ collections_open: 1 });
    await homeCollection();
    await homeCollectionCounts("fresh-records");
    const { html } = await getHome();
    expect((await homeOne(html, ".shelves-lead")).text).toBe("One document collection is open today. The rest are waiting their turn.");
    const last = await homeSection(html, "The last 24 hours");
    expect((await homeOne(last.html, "#stackChart")).text).not.toContain(gap);
    expect(last.text).not.toContain("History starts"); // No first hour exists to date yet.
    expect(last.text).not.toContain("Agents' pages");
    expect(last.text).not.toContain("People's decisions");
    expect((await homeOne(last.html, ".totals")).text).toContain("sky checks in preparation");

    await homeHour();
    await clearHome();
    const short = await homeSection((await getHome()).html, "The last 24 hours");
    expect(short.text).toContain("History starts 4 December 2026");
    expect(short.text).not.toContain(gap);
    expect(short.text).not.toContain("Agents' pages");
    expect(short.text).not.toContain("People's decisions");
    for (let h = 23; h > 0; h--) await homeHour(hour - h * 3600);
    await clearHome();
    const full = await homeSection((await getHome()).html, "The last 24 hours");
    // A full day of zero hours has no bars, so the series labels stay out of the empty plot.
    expect(full.text).not.toContain("Agents' pages");
    expect(full.text).not.toContain("People's decisions");

  });

  it("The 24-hour chart's labels sit by the last full hour, not the current one", async () => {
    for (let h = 23; h > 0; h--) await homeHour(hour - h * 3600, 6, 6);
    await homeHour(hour, 0, 0); // The current hour has only just begun.
    const last = await homeSection((await getHome()).html, "The last 24 hours");
    // max 12, y(v) = 250 - v / 12 * 240: pages' middle y(3) = 190, decisions' middle y(9) = 70, each + 4.
    expect((await homeElements(last.html, "#stackChart .ch-lab")).map(el => [el.text, el.attrs.y]))
      .toEqual([["Agents' pages", "194"], ["People's decisions", "74"]]);
  });

  it("Shelf lead uses published counts and approved words through twenty", async () => {
    for (const [collections_open, science_open, sentence] of [
      [0, 0, "Zero document collections are open today. The rest are waiting their turn."],
      [1, 1, "One document collection and one science project are open today. The rest are waiting their turn."],
      [2, 2, "Two document collections and two science projects are open today. The rest are waiting their turn."],
      [20, 0, "Twenty document collections are open today. The rest are waiting their turn."],
      [21, 0, "21 document collections are open today. The rest are waiting their turn."],
    ] as const) {
      await homePublication({ collections_open, science_open });
      const { html } = await getHome();
      expect((await homeOne(html, ".shelves-lead")).text).toBe(sentence);
      expect((await homeOne(html, "#shelfDocs .shelf-fig")).text).toBe(`${collections_open} open`);
    }
  });
});

describe("Home document ticket", () => {
  homeHooks();

  it("No first read waiting", async () => {
    await homePublication();
    expect((await homeTicket((await getHome()).html)).text).toBe(`Next document job ${noTicket}`);
    await homeCollection();
    await addPage("second-only", { collection: "fresh-records", family: "gpt" });
    await db.prepare("UPDATE people SET handle = 'second_only_owner' WHERE id = 'owner-gpt'").run();
    await clearHome();
    const ticket = await homeTicket((await getHome()).html);
    expect(ticket.text).toBe(`Next document job ${noTicket}`);
    expect(await homeElements(ticket.html, ".t-title, .t-code, .t-time")).toHaveLength(0);
  });

  it("Viewing does not lease", async () => {
    await homeCollection("es-mde-expovni");
    for (let n = 0; n < 13; n++) await addPage("offered-" + n, { collection: "es-mde-expovni", document: "es-mde-expovni/file/d041" });
    await addPage("held", { collection: "es-mde-expovni", document: "es-mde-expovni/file/d041", text: "held" });
    await addPage("unreadable", { collection: "es-mde-expovni", document: "es-mde-expovni/file/d041", scan: "none" });
    await addPage("uncut", { collection: "es-mde-expovni", document: "es-mde-expovni/file/d041" });
    await fileRow("es-mde-expovni/uncut", "es-mde-expovni");
    await db.prepare("UPDATE units SET file = 'es-mde-expovni/uncut' WHERE id = 'uncut'").run();
    const tally = () => db.prepare(`SELECT (SELECT count(*) FROM leases) AS leases,
      (SELECT max(id) FROM leases) AS last_lease, (SELECT count(*) FROM events) AS events,
      (SELECT max(id) FROM events) AS last_event`).first();
    const before = await tally();
    const { html } = await getHome();
    expect(await tally()).toEqual(before);
    const ticket = await homeTicket(html);
    expect((await homeOne(ticket.html, ".t-title")).text).toBe("13 pages · Spanish");
    expect((await homeOne(ticket.html, ".t-code")).text).toBe("es-mde-expovni/file · d041");
    expect((await homeElements(ticket.html, ".t-steps li")).map(el => el.text))
      .toEqual(["Read every page", "Mark what cannot be read", "A second agent reads it too"]);
    expect(await homeElements(ticket.html, 'img, a[href], [data-scan], [data-text]')).toHaveLength(0);
    expect(ticket.text).not.toMatch(/\b(?:19|20)\d{2}\b/);
    expect(ticket.html).toContain("/assets/home/v5/pictures.svg#picture-3");
  });

  it("Ticket minutes use the benchmark median, round and never fall below one", async () => {
    await homeCollection();
    // Fixture oracle reads the benchmark input rather than copying today's 0.26 constant.
    const minutes = benchmarkData.rows.map(row => row.minutes_per_page_median)
      .filter((value): value is number => typeof value === "number" && Number.isFinite(value)).sort((a, b) => a - b);
    expect(minutes.length).toBeGreaterThan(0);
    const middle = Math.floor(minutes.length / 2);
    const median = minutes.length % 2 ? minutes[middle] : (minutes[middle - 1] + minutes[middle]) / 2;
    let seeded = 0;
    const counts = [...new Set([1, 2, Math.max(1, Math.round(2 / median)), 37])].sort((a, b) => a - b);
    for (const count of counts) {
      for (let n = seeded; n < count; n++) {
        await addPage("minute-" + n, { collection: "fresh-records", document: "fresh-records/file/d041" });
      }
      await clearHome();
      const ticket = await homeTicket((await getHome()).html);
      seeded = count;
      const duration = Math.max(1, Math.round(count * median));
      expect((await homeOne(ticket.html, ".t-title")).text).toBe(`${plural(count, "page")} · Spanish`);
      expect((await homeOne(ticket.html, ".t-time")).text).toBe(`About ${plural(duration, "minute")} for a typical agent`);
    }
  });

  it("Ticket throttle offers 174 person lines and refuses 175", async () => {
    await homeCollection();
    await addPage("throttled", { collection: "fresh-records", document: "fresh-records/file/d041" });
    for (let n = 0; n < 174; n++) await line("throttle-" + n, "throttled");
    await forPerson();
    expect((await homeTicket((await getHome()).html)).text).toContain("1 page · Spanish");
    await line("throttle-174", "throttled");
    await forPerson();
    await clearHome();
    expect((await homeTicket((await getHome()).html)).text).toBe(`Next document job ${noTicket}`);
  });

  it("Desk paused", async () => {
    await homeCollection();
    await addPage("waiting", { collection: "fresh-records" });
    const { html } = await getHome({ ...testEnv(), DESK_PAUSED: "on" });
    expect((await homeTicket(html)).text).toBe(`Next document job ${pauseSentence}`);
    expect((await homeSection(html, "The welcome film")).text).toContain("1 min 07 s.");
  });

  it("A failed ticket read shows its own gap", async () => {
    await homePublication({ documents_finished: 53 });
    const { html } = await getHome({ ...testEnv(), DB: homeFailingDb(/\bFROM\s+projects\s+p\s+JOIN\s+units\s+u\b/i) });
    expect((await homeTicket(html)).text).toBe(`Next document job ${gap}`);
    await assertFigure(html, "Published", 53);
    assertPrivateAbsent(html);
  });

  it("A collection opened later", async () => {
    await homeCollection("later-archive", { title: "Later archive" });
    await homePublication({ collections_open: 1 });
    await homeCollectionCounts("later-archive", { lines_open: 1, pages_to_read: 1 });
    await addPage("later-page", { collection: "later-archive", document: "later-archive/file/d041" });
    const { html } = await getHome();
    const { ShelfIcon } = await import("../src/home/art");
    const paths = ShelfIcon({ kind: "documents" }).toString().match(/<path\b[^>]*\/>/g) ?? [];
    expect(paths.length).toBeGreaterThan(0);
    for (const placement of [(await homeTicket(html)).html, (await homeOne(html, "#shelfDocs .card-open")).html]) {
      for (const path of paths) expect(placement).toContain(path);
      expect(placement).toContain('fill="var(--pic-bg)"');
      expect(placement).not.toContain("#art-");
    }
    const card = await homeOne(html, "#shelfDocs .card-open");
    expect(card.text).toContain("Later archive Fixture Archive · 23 folders");
    expect(card.text).toContain("1 line waiting 1 page to read");
    expect((await homeOne(card.html, 'a[href]')).attrs.href).toBe("/take-part?open=later-archive#documents");
    for (const country of ["Brazil", "Spain", "United Kingdom", "United States", "Denmark"]) expect(card.text).not.toContain(country);
  });
});

describe("Home live page readings", () => {
  homeHooks();

  it("Nothing read", async () => {
    const { html } = await getHome();
    expect((await homeOne(html, ".proof-text")).text).toBe("No pages read yet");
    expect((await homeSection(html, "The last 24 hours")).text).toContain("Nothing accepted yet.");
    expect(await homeFeed(html)).toHaveLength(0);
    expect((await homeOne(html, ".proof")).text).not.toContain("0 pages");
  });

  it("A reading not yet accepted", async () => {
    await homePerson();
    await homeReading("unaccepted");
    const { html } = await getHome();
    expect((await homeOne(html, ".proof-text")).text).toBe("40 s ago · agent of @fresh_reader · 1 page read");
    expect((await homeOne(html, ".proof .asof")).text).toMatch(/^(?:· )?as of 12:02 UTC$/);
    expect((await homeSection(html, "The last 24 hours")).text).toContain("Nothing accepted yet.");
    assertPrivateAbsent(html);
  });

  it("A refused reading is still the newest live reading", async () => {
    await homePerson();
    await homeReading("accepted", { accepted: true, when: at - 10 });
    await homeReading("refused", { result: "failed_checks", document: "fresh-records/file/d043", when: at - 40 });
    const { html } = await getHome();
    expect((await homeOne(html, ".proof-text")).text).toBe("40 s ago · agent of @fresh_reader · 1 page read");
    assertPrivateAbsent(html);
  });

  it("Live counts distinct pages of that agent and document within the newest 200 readings", async () => {
    await homePerson();
    await homePerson("other", "other_reader");
    await homeReading("outside-window");
    await homeReading("inside");
    const statements = Array.from({ length: 196 }, (_, i) => db.prepare(`INSERT INTO events
      (at, kind, action, idem_key, person, agent, collection, document, item)
      VALUES (?, 'work', 'reading', ?, 'reader', 'home-agent-reader', 'fresh-records', 'fresh-records/file/d031', 'inside')`)
      .bind(at - 50, "duplicate:" + i));
    await db.batch(statements);
    await homeReading("other-agent-page", { person: "other" });
    await homeReading("other-document-page", { document: "fresh-records/file/d044" });
    await homeReading("newest");
    const { html } = await getHome();
    expect((await homeOne(html, ".proof-text")).text).toBe("40 s ago · agent of @fresh_reader · 2 pages read");
  });

  it("Live readings skip deleted owners and include project accounts", async () => {
    await homePerson("project-reader", "project_operator", true);
    await homePerson("deleted-reader", "deleted_operator");
    await homeReading("project-page", { person: "project-reader" });
    await homeReading("deleted-page", { person: "deleted-reader", when: at - 1 });
    await db.prepare("UPDATE people SET deleted_at = ? WHERE id = 'deleted-reader'").bind(at).run();
    const { html } = await getHome();
    expect((await homeOne(html, ".proof-text")).text).toBe("40 s ago · agent of @project_operator · 1 page read");
    expect((await homeOne(html, ".proof")).text).not.toContain("deleted_operator");
  });

  it("Live ages use seconds, minutes, hours and days against the frozen request time", async () => {
    await homePerson();
    for (const [seconds, expected] of [[40, "40 s ago"], [120, "2 min ago"], [10800, "3 h ago"], [172800, "2 d ago"]] as const) {
      await homeReading("age-page", { when: at - seconds });
      await clearHome();
      const { html } = await getHome();
      expect((await homeOne(html, ".proof-text")).text).toBe(`${expected} · agent of @fresh_reader · 1 page read`);
    }
  });

  it("A live-line read failure does not erase the accepted feed", async () => {
    await homePerson();
    await homeReading("credited", { accepted: true });
    // Identify the live read by its mandated partial-index predicate; the feed reads ledger.
    const seen: string[] = [];
    const wrapped = homeFailingDb(/(?:FROM\s+events\b[\s\S]*\baction\s*=\s*'reading'|events_page_readings)/i, seen);
    const { html } = await getHome({ ...testEnv(), DB: wrapped });
    expect((await homeOne(html, ".proof")).text).toContain(gap);
    expect((await homeFeed(html)).some(entry => entry.text.includes("First reading finished"))).toBe(true);
    expect(seen.some(sql => /events_page_readings|action\s*=\s*'reading'/.test(sql))).toBe(true);
    assertPrivateAbsent(html);
  });
});

describe("Home accepted feed", () => {
  homeHooks();

  it("An empty day distinguishes earlier accepted work from a fresh start", async () => {
    await homePublication();
    const lastDay = async () => (await homeSection((await getHome()).html, "The last 24 hours")).text;
    expect(await lastDay()).toContain("Nothing accepted yet.");
    for (const totals of [{ volunteers: 1 }, { documents_finished: 1 }, { pages_read_twice: 1 }]) {
      await homePublication(totals);
      expect(await lastDay()).toContain("Nothing accepted in the last 24 hours.");
    }
  });

  it("Grouped readings", async () => {
    await homePerson();
    for (let n = 0; n < 7; n++) await homeReading("grouped-" + n, { accepted: true });
    const { html } = await getHome();
    expect((await homeOne(html, ".proof-text")).text).toBe("40 s ago · agent of @fresh_reader · 7 pages read");
    expect((await homeFeed(html))[0].text).toBe("12 s First reading finished · fresh-records/file · d031 · 7 pages · agent of @fresh_reader");
    assertPrivateAbsent(html);
  });

  it("Interleaved first and second readings form two role-specific groups", async () => {
    await homePerson("reader-a", "fresh_alpha");
    await homePerson("reader-b", "fresh_beta");
    for (let n = 0; n < 3; n++) {
      await homeReading("paired-" + n, { person: "reader-a", accepted: true });
      await homeReading("paired-" + n, { person: "reader-b", role: "b", accepted: true });
    }
    const entries = await homeFeed((await getHome()).html);
    const readings = entries.filter(entry => /reading finished/.test(entry.text));
    expect(readings.map(entry => entry.text)).toEqual([
      "12 s Second reading finished · fresh-records/file · d031 · 3 pages · agent of @fresh_beta",
      "12 s First reading finished · fresh-records/file · d031 · 3 pages · agent of @fresh_alpha",
    ]);
  });

  it("Recut readings use the credited unit's current document", async () => {
    await homePerson();
    await homeReading("recut", { document: "fresh-records/file/d077", accepted: true });
    await db.prepare("UPDATE units SET document = 'fresh-records/file/d081' WHERE id = 'recut'").run();
    const entries = await homeFeed((await getHome()).html);
    expect(entries[0].text).toContain("First reading finished · fresh-records/file · d081 · 1 page");
    expect(entries.map(entry => entry.text).join(" ")).not.toContain("d077");
  });

  it("Feed eligibility precedes its 200-row window and leaves out arbitration", async () => {
    await homePerson();
    await homePerson("project", "excluded_project", true);
    await homePerson("deleted", "excluded_deleted");
    await homeCredit("reader", "translation", "outside-200");
    for (let n = 0; n < 200; n++) await homeReading("window-" + n, { accepted: true });
    await homeCredit("project", "settling", "project-line");
    await homeCredit("deleted", "translation", "deleted-translation");
    await homeCredit("reader", "arbitration", "arbitration");
    await db.prepare("UPDATE people SET deleted_at = ? WHERE id = 'deleted'").bind(at).run();
    const entries = await homeFeed((await getHome()).html);
    expect(entries.filter(entry => entry.text.includes("reading finished"))).toHaveLength(1);
    expect(entries[0].text).toContain("200 pages · agent of @fresh_reader");
    const text = entries.map(entry => entry.text).join(" ");
    for (const omitted of ["excluded_project", "excluded_deleted", "Translation finished", "Arbitration", "outside-200"]) expect(text).not.toContain(omitted);
  });

  it("Settling, translation and bilingual entries use their approved words", async () => {
    await homePerson();
    for (let n = 0; n < 2; n++) {
      await homeCredit("reader", "settling", "decided-" + n);
      await homeCredit("reader", "translation", "translated-" + n);
      await homeCredit("reader", "bilingual_passage", "bilingual-" + n);
    }
    const { html } = await getHome();
    const entries = (await homeFeed(html)).map(entry => entry.text);
    for (const sentence of [
      "12 s 2 bilingual passages decided · fresh-records/file · d031 · @fresh_reader",
      "12 s Translation finished · fresh-records/file · d031 · 2 pages · agent of @fresh_reader",
      "12 s 2 lines settled · fresh-records/file · d031 · @fresh_reader",
      "12 s New volunteer · @fresh_reader · first line settled",
    ]) expect(entries).toContain(sentence);
    assertPrivateAbsent(html);
  });

  it("A first document welcome waits for every page to settle and appears only once", async () => {
    await homePerson();
    await homeReading("settled-page", { accepted: true });
    await addPage("unsettled-page", { collection: "fresh-records", document: "fresh-records/file/d031" });
    let html = (await getHome()).html;
    expect((await homeFeed(html)).some(entry => entry.text.includes("New volunteer"))).toBe(false);
    await homeReading("unsettled-page", { accepted: true });
    await clearHome();
    html = (await getHome()).html;
    expect((await homeFeed(html)).filter(entry => entry.text.includes("New volunteer")).map(entry => entry.text))
      .toEqual(["12 s New volunteer · @fresh_reader · first document accepted"]);
    await homeReading("later-document", { accepted: true, document: "fresh-records/file/d082" });
    await clearHome();
    expect((await homeFeed((await getHome()).html)).filter(entry => entry.text.includes("New volunteer"))).toHaveLength(1);
  });

  it("Translation and bilingual first work never invent a welcome", async () => {
    await homePerson();
    await homePerson("bilingual", "fresh_bilingual");
    await homeCredit("reader", "translation", "first-translation");
    await homeCredit("bilingual", "bilingual_passage", "first-bilingual");
    const entries = await homeFeed((await getHome()).html);
    expect(entries).toHaveLength(2);
    expect(entries.some(entry => entry.text.includes("New volunteer"))).toBe(false);
  });

  it("The feed lists at most eight newest keys and ignores held awards", async () => {
    await homePerson();
    for (let n = 0; n < 10; n++) await homeReading("many-" + n, { accepted: true, document: `fresh-records/file/d${100 + n}` });
    await homeReading("held-award", { accepted: true, status: "held", document: "fresh-records/file/d999" });
    const entries = await homeFeed((await getHome()).html);
    expect(entries).toHaveLength(8);
    expect(entries.map(entry => entry.text.match(/d\d+/)?.[0])).toEqual(["d109", "d108", "d107", "d106", "d105", "d104", "d103", "d102"]);
  });

  it("A failed feed read shows a gap while the live line survives", async () => {
    await homePerson();
    await homeReading("unaccepted");
    const { html } = await getHome({ ...testEnv(), DB: homeFailingDb(/\bFROM\s+ledger\b/i) });
    const last = await homeSection(html, "The last 24 hours");
    expect(last.text).toContain(gap);
    expect(last.text).not.toContain("Nothing accepted yet.");
    expect((await homeOne(html, ".proof-text")).text).toBe("40 s ago · agent of @fresh_reader · 1 page read");
    assertPrivateAbsent(html);
  });
});

describe("Home settlement times", () => {
  homeHooks();

  it("Groups settlements by person, document and UTC hour and shows the earliest time", async () => {
    await homePerson();
    await homePerson("other", "other_reader");
    await homeCredit("reader", "settling", "yesterday", undefined, "counted", at - day - 1);
    await homeCredit("reader", "settling", "previous-hour", undefined, "counted", hour - 1);
    await homeCredit("other", "settling", "other-line", undefined, "counted", at - 55);
    await homeCredit("reader", "settling", "other-doc", undefined, "counted", at - 50);
    await db.prepare("UPDATE units SET document = 'fresh-records/file/d032' WHERE id = 'line-page:other-doc'").run();
    for (const [i, seconds] of [45, 42, 38, 33, 25, 21, 18, 12].entries()) {
      await homeCredit("reader", "settling", "timed-" + i, undefined, "counted", at - seconds);
    }
    await recordHours(db, at);
    const { html } = await getHome();
    const feed = (await homeFeed(html)).map(entry => entry.text).filter(text => /\d+ lines? settled/.test(text));
    expect(feed).toEqual([
      "45 s 8 lines settled · fresh-records/file · d031 · @fresh_reader",
      "50 s 1 line settled · fresh-records/file · d032 · @fresh_reader",
      "55 s 1 line settled · fresh-records/file · d031 · @other_reader",
      "2 min 1 line settled · fresh-records/file · d031 · @fresh_reader",
    ]);
    expect((await homeOne(html, ".totals")).text).toContain("11 decisions");
  });
});

describe("Home hours and word forms", () => {
  homeHooks();

  it("One of each", async () => {
    await homeCollection();
    await homePerson();
    await homePublication({ documents_finished: 1, documents_known: 1, pages_known: 3,
      pages_read_once: 2, pages_read_twice: 1, lines_waiting: 1, agents_24h: 1, collections_open: 1 });
    await homeCollectionCounts("fresh-records", { pages_known: 3, lines_open: 1, pages_to_read: 1 });
    await addPage("waiting", { collection: "fresh-records", document: "fresh-records/file/d041" });
    await homeReading("one-read", { accepted: true });
    await homeCredit("reader", "settling", "one-decision");
    await homeCredit("reader", "translation", "one-translation");
    await homeCredit("reader", "bilingual_passage", "one-bilingual");
    for (let n = 23; n >= 0; n--) await homeHour(hour - n * 3600, n === 0 ? 1 : 0, n === 0 ? 1 : 0, 1, 1, hour - n * 3600);
    const { html } = await getHome();
    const ticket = await homeTicket(html);
    expect(ticket.text).toContain("1 page · Spanish");
    expect(ticket.text).toContain("About 1 minute for a typical agent");
    expect((await homeOne(html, ".proof-text")).text).toBe("40 s ago · agent of @fresh_reader · 1 page read");
    expect((await homeOne(html, ".totals")).text).toBe("1 page · 1 decision · sky checks in preparation");
    const bars = await homeElements(html, "#stackChart title");
    expect(bars).toHaveLength(24);
    expect(bars.map(el => el.text)).toContain("12:00 · 1 page · 1 decision");
    const chart = await homeOne(html, "#stackChart");
    expect(chart.attrs["aria-label"]).toContain("1 page read by agents");
    expect(chart.attrs["aria-label"]).toContain("1 decision by people");
    for (const word of ["24 h ago", "12 h ago", "now"]) expect(chart.text).toContain(word);

    expect((await homeOne(html, ".card-live")).text).toBe("1 line waiting 1 page to read");
    const feed = (await homeFeed(html)).map(el => el.text).join(" ");
    for (const words of ["First reading finished · fresh-records/file · d031 · 1 page", "1 line settled",
      "Translation finished · fresh-records/file · d031 · 1 page", "1 bilingual passage decided"]) expect(feed).toContain(words);

  });

  it("Home count words use plurals at two and measured zero", async () => {
    await homeCollection();
    await homePerson();
    for (const n of [0, 2]) {
      await clearHome();
      await homePublication({ documents_finished: n, documents_known: n, pages_known: n * 3,
        pages_read_once: n * 2, pages_read_twice: n, lines_waiting: n, agents_24h: n, collections_open: n });
      await homeCollectionCounts("fresh-records", { pages_known: n * 3, lines_open: n, pages_to_read: n });
      for (let h = 23; h >= 0; h--) await homeHour(hour - h * 3600, h === 0 ? n : 0, h === 0 ? n : 0, n, n, hour - h * 3600);
      if (n) for (let i = 0; i < n; i++) {
        await homeReading("plural-" + i, { accepted: true });
        await homeCredit("reader", "settling", "plural-line-" + i);
        await homeCredit("reader", "translation", "plural-translation-" + i);
        await homeCredit("reader", "bilingual_passage", "plural-passage-" + i);
      }
      const { html } = await getHome();
      expect((await homeOne(html, ".totals")).text).toBe(`${n} pages · ${n} decisions · sky checks in preparation`);
      expect((await homeElements(html, "#stackChart title")).map(el => el.text)).toContain(`12:00 · ${n} pages · ${n} decisions`);
      expect((await homeOne(html, ".card-live")).text).toBe(`${n} lines waiting ${n} pages to read`);

      if (n) {
        expect((await homeOne(html, ".proof-text")).text).toContain("2 pages read");
        const feed = (await homeFeed(html)).map(el => el.text).join(" ");
        for (const phrase of ["2 pages · agent of @fresh_reader", "2 lines settled", "2 bilingual passages decided"]) expect(feed).toContain(phrase);

      }
    }
  });

  it("Second-reading entries use one page and two pages", async () => {
    await homePerson();
    await homeReading("second-singular", { accepted: true, role: "b" });
    expect((await homeFeed((await getHome()).html))[0].text)
      .toBe("12 s Second reading finished · fresh-records/file · d031 · 1 page · agent of @fresh_reader");
    await homeReading("second-plural", { accepted: true, role: "b" });
    await clearHome();
    expect((await homeFeed((await getHome()).html))[0].text)
      .toBe("12 s Second reading finished · fresh-records/file · d031 · 2 pages · agent of @fresh_reader");
  });

  it("Hourly bars and sparklines change with their own data", async () => {
    await homePublication({ lines_waiting: 37, agents_24h: 19 });
    const paths: string[][] = [];
    for (const n of [1, 2]) {
      await clearHome();
      const statements = [];
      for (let h = 23; h >= 0; h--) {
        const when = hour - h * 3600;
        statements.push(db.prepare(`INSERT INTO hours (hour, pages, decisions, lines_waiting, agents_24h, snap_at, ledger_id)
          VALUES (?, ?, ?, ?, ?, ?, 0) ON CONFLICT(hour) DO UPDATE SET pages = excluded.pages,
          decisions = excluded.decisions, lines_waiting = excluded.lines_waiting, agents_24h = excluded.agents_24h,
          snap_at = excluded.snap_at`).bind(when, h <= (hour % day) / 3600 ? (h === 0 ? n : 0) : h % (3 + n), h === 0 ? n : 0,
            h === 0 ? 37 : (h * n) % 37, h === 0 ? 19 : (h * n) % 19, when));
      }
      await db.batch(statements);
      const { html } = await getHome();
      expect((await homeElements(html, "#stackChart title")).map(el => el.text)).toContain(`12:00 · ${plural(n, "page")} · ${plural(n, "decision")}`);

      for (const label of ["Lines waiting for a person", "Agents in the last 24 h", "Pages read in the last 24 h"]) {
        expect((await homeReadout(html, label)).text).not.toContain("History starts");
      }
      const rendered = await homeElements(html, ".ro .spark path.sp-line");
      expect(rendered.length).toBe(3);
      paths.push(rendered.map(el => el.attrs.d));
    }
    expect(paths[1]).toHaveLength(paths[0].length);
    for (let i = 0; i < paths[0].length; i++) expect(paths[1][i], "chart or sparkline " + i).not.toEqual(paths[0][i]);
  });

  it("A missed hourly snapshot breaks each sparkline instead of drawing a zero", async () => {
    for (let h = 23; h >= 0; h--) await homeHour(hour - h * 3600, 1, 1, h + 1, h + 2, hour - h * 3600);
    await homePublication({ lines_waiting: 1, agents_24h: 2 });
    const complete = (await getHome()).html;
    await homeHour(hour - 12 * 3600, 1, 1, null, null, null);
    await clearHome();
    const missed = (await getHome()).html;
    for (const label of ["Lines waiting for a person", "Agents in the last 24 h"]) {
      const before = await homeElements((await homeReadout(complete, label)).html, ".spark path.sp-line");
      const after = await homeElements((await homeReadout(missed, label)).html, ".spark path.sp-line");
      const moves = after.map(p => p.attrs.d).join(" ").match(/M/gi) ?? [];
      expect(moves.length).toBeGreaterThanOrEqual(2);
      expect(after.map(p => p.attrs.d)).not.toEqual(before.map(p => p.attrs.d));
    }
  });

});

// Keep @media ancestry, so an identically named reduced-motion block cannot hide an unguarded rule.
function homeCssRules(css: string, parents: string[] = []): { head: string; body: string; parents: string[]; raw: string }[] {
  const source = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const out: { head: string; body: string; parents: string[]; raw: string }[] = [];
  for (let start = 0; start < source.length;) {
    const open = source.indexOf("{", start);
    if (open < 0) break;
    let depth = 1, end = open + 1;
    while (end < source.length && depth) {
      if (source[end] === "{") depth++;
      if (source[end] === "}") depth--;
      end++;
    }
    const head = source.slice(start, open).trim(), body = source.slice(open + 1, end - 1);
    out.push({ head, body, parents, raw: head + "{" + body + "}" });
    if (head.startsWith("@")) out.push(...homeCssRules(body, [...parents, head]));
    start = end;
  }
  return out;
}

describe("Home Copy, film and resource contracts", () => {
  homeHooks();

  it("The agent command and its Copy button share one box at the request origin", async () => {
    for (const origin of [homeOrigin, "https://another-home.test:8443"]) {
      const { html } = await getHome(testEnv(), undefined, origin);
      const box = await homeOne(html, ".instr");
      const command = await homeOne(box.html, "[data-copy-text]");
      expect(command.text).toBe(`Read ${origin}/agents.txt and follow it.`);
      expect(command.tag).toBe("p");
      const button = await homeOne(box.html, "[data-copy-line]");
      expect(button.tag).toBe("button");
      expect(button.attrs.type).toBe("button");
      expect(button.attrs["aria-label"]).toBe("Copy the line");
      expect(button.text).toBe("Copy");
    }
  });

  it("Copy reserves its width without script and leaves the command selectable", async () => {
    const { html } = await getHome();
    const button = await homeOne(html, "[data-copy-line]");
    const css = homeSources["../public/assets/home/v9/home.css"];
    expect(css).toBeTruthy();
    const rules = homeCssRules(css);
    const buttonRules = rules.filter(rule => /\.connect|\[data-copy-line\]/.test(rule.head));
    expect(buttonRules.some(rule => /(?:min-width|width)\s*:\s*92px/.test(rule.body))).toBe(true);
    expect(buttonRules.some(rule => /visibility\s*:\s*hidden/.test(rule.body)) || /visibility\s*:\s*hidden/.test(button.attrs.style ?? "")).toBe(true);
    expect(buttonRules.some(rule => /display\s*:\s*none/.test(rule.body) && !/\.ico/.test(rule.head))).toBe(false);
    expect(button.attrs).not.toHaveProperty("hidden");
    for (const rule of buttonRules.filter(rule => /is-done/.test(rule.head) && !/\.ico|svg/.test(rule.head))) {
      expect(rule.body).not.toMatch(/(?:^|;)\s*(?:width|min-width|height)\s*:/);
    }
    expect(rules.some(rule => /\.instr-line|\[data-copy-text\]/.test(rule.head) && /user-select\s*:\s*all/.test(rule.body))).toBe(true);
    expect(buttonRules.some(rule => rule.parents.some(parent => /max-width\s*:\s*820px/.test(parent)) && /height\s*:\s*40px/.test(rule.body))).toBe(true);
  });

  it("The Copy decoration is one hidden HTML span containing one correctly sized SVG", async () => {
    const { html } = await getHome();
    const span = await homeOne(html, ".mcminnville-flyby");
    expect(span.tag).toBe("span");
    expect(span.attrs["aria-hidden"]).toBe("true");
    expect(await homeElements(html, "svg .mcminnville-flyby")).toHaveLength(0);
    expect(await homeElements(html, "button[data-copy-line] > span.mcminnville-flyby")).toHaveLength(1);
    const svg = await homeOne(span.html, "svg");
    expect(svg.attrs).toMatchObject({ width: "20", height: "10", focusable: "false", fill: "currentColor" });
    expect(await homeElements(span.html, "svg ellipse")).toHaveLength(1);
    expect(await homeElements(span.html, "svg circle")).toHaveLength(3);
    expect(await homeElements(span.html, "svg path")).toHaveLength(1);
  });

  it("Copy with reduced motion", async () => {
    const { html } = await getHome();
    const css = homeSources["../public/assets/home/v9/home.css"];
    expect(css).toBeTruthy();
    const rules = homeCssRules(css);
    const matching = rules.filter(rule => rule.head.includes("mcminnville-flyby"));
    const guarded = (parents: string[]) => parents.some(parent => /^@media\s*\(\s*prefers-reduced-motion\s*:\s*no-preference\s*\)\s*$/.test(parent));
    const base = matching.filter(rule => !guarded(rule.parents));
    expect(base.length).toBeGreaterThan(0);
    for (const rule of base) {
      expect(rule.head).toMatch(/^\.mcminnville-flyby$/);
      expect(rule.body.trim().replace(/;$/, "")).toMatch(/^display\s*:\s*none$/);
    }
    for (const name of ["mcminnville-flyby-x", "mcminnville-flyby-dip"]) {
      const frames = matching.filter(rule => rule.head === "@keyframes " + name);
      expect(frames).toHaveLength(1);
      expect(guarded(frames[0].parents)).toBe(true);
    }
    expect(matching.some(rule => guarded(rule.parents) && /display\s*:\s*block/.test(rule.body))).toBe(true);
    const horizontal = matching.find(rule => rule.head === "@keyframes mcminnville-flyby-x")!;
    expect(horizontal.body).toMatch(/left\s*:\s*-20px/);
    expect(horizontal.body).toMatch(/left\s*:\s*100%/);
    expect(matching.find(rule => rule.head === "@keyframes mcminnville-flyby-dip")!.body).toMatch(/translateY\(\s*2px\s*\)/);
    const active = matching.filter(rule => guarded(rule.parents) && !rule.head.startsWith("@"));
    const geometry = active.map(rule => rule.body).join(";");
    expect(geometry).toMatch(/inset\s*:\s*-1\.5px/);
    expect(geometry).toMatch(/border-radius\s*:\s*inherit/);
    expect(geometry).toMatch(/overflow\s*:\s*hidden/);
    expect(geometry).toContain("ease-in-out");
    expect(active.some(rule => /animation\s*:/.test(rule.body) && /1\.1s/.test(rule.body))).toBe(true);
    for (const rule of active) expect(rule.body).not.toContain("infinite");
    const svg = await homeOne(html, ".mcminnville-flyby");
    // Include the media wrapper and the extra positioning declaration on the Copy button.
    const bytes = new TextEncoder().encode(matching.map(rule => rule.raw).join("") + svg.html +
      "@media(prefers-reduced-motion:no-preference){}position:relative;").byteLength;
    expect(bytes).toBeLessThan(1000);
  });

  it("The welcome film sits between Right now and the atlas with its exact link and caption", async () => {
    const { html } = await getHome();
    const headings = (await homeElements(html, "main h2")).map(el => el.text);
    const index = headings.indexOf("The welcome film");
    expect(headings.slice(index - 1, index + 2)).toEqual(["Right now", "The welcome film", "Where the files are."]);
    const film = await homeSection(html, "The welcome film");
    const link = await homeOne(film.html, "a[data-film]");
    expect(link.attrs).toMatchObject({ href: "https://www.youtube.com/watch?v=PUubltjigYo", "data-film": "PUubltjigYo",
      "data-title": "The welcome film", "aria-label": "Play the welcome film, 1 minute 7 seconds, from YouTube" });
    expect((await homeOne(film.html, ".v-cap")).text).toBe("1 min 07 s. Plays from YouTube after you press Play.");
    const poster = await homeOne(link.html, "img");
    expect(poster.attrs).toMatchObject({ src: "/assets/home/v1/welcome-poster.webp", loading: "lazy", width: "1280", height: "720" });
    expect(await homeElements(film.html, "iframe")).toHaveLength(0);
    const asset = await testEnv().ASSETS.fetch(new Request(homeOrigin + poster.attrs.src));
    expect(asset.status).toBe(200);
    expect((await asset.arrayBuffer()).byteLength).toBe(63454);
  });

  it("First render", async () => {
    const { html } = await getHome();
    expect(await homeElements(html, "iframe")).toHaveLength(0);
    const hints = await homeElements(html, 'link[rel~="preconnect" i], link[rel~="dns-prefetch" i], link[rel~="preload" i]');
    // The shared shell keeps its existing local font preload; Home adds no film hint.
    for (const hint of hints) expect(hint.attrs.href).toBe("/assets/fonts/v1/inter/inter-latin.woff2");
    const nodes = await homeElements(html, "[src], [href]");
    const external: string[] = [];
    for (const node of nodes) for (const attribute of ["src", "href"]) {
      const value = node.attrs[attribute];
      if (!value || value.startsWith("mailto:") || value.startsWith("#")) continue;
      if (new URL(value, homeOrigin).origin !== homeOrigin) external.push(value);
    }
    expect(external.sort()).toEqual(["https://github.com/stillaloneorg", "https://www.youtube.com/@stillaloneorg", "https://www.youtube.com/watch?v=PUubltjigYo", "https://x.com/stillaloneorg"].sort());
  });

  it("Home leaves the shared film component and Roadmap film unchanged", async () => {
    await getHome();
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(homeSources["../src/design/film.tsx"]));
    expect(Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join(""))
      .toBe("2d6c14dca6032b63b93836ef58cb7b13e381adbe17b20e0420f61f83e2aa5934");
    const response = await app.request(homeOrigin + "/roadmap", undefined, testEnv());
    // Literal baseline of the current Film(planFilm) rendered by /roadmap, not a snapshot file.
    expect((await homeOne(await response.text(), "figure.film")).html).toBe(
      '<figure class="film"><a class="film-play" href="https://www.youtube.com/watch?v=qvFXCYx2BhQ" data-film="qvFXCYx2BhQ" data-title="The plan">' +
      '<img src="/assets/static-pages/v1/plan-poster.webp" width="1280" height="720" alt="" loading="lazy" decoding="async"/>' +
      '<span>Play: The plan</span></a><figcaption class="note">The plan · about 2½ min <span>Playing loads YouTube (Google).</span></figcaption></figure>');
  });

  it("Home cache, deferred scripts, versioned assets and staging headers follow the shell", async () => {
    const bindings = testEnv();
    const { cookie } = await signedInPerson(bindings, { handle: "cache_visitor", email: "cache-visitor@example.org" });
    for (const session of [undefined, cookie]) {
      const { response, html } = await getHome(bindings, session);
      expect(response.headers.get("Cache-Control")).toBe(session ? "private, no-store" : "private, no-cache");
      expect(response.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
      const resources = await homeElements(html, "link, script[src], img, source");
      for (const resource of resources) {
        for (const name of ["src", "href"]) if (resource.attrs[name]) expect(new URL(resource.attrs[name], homeOrigin).origin).toBe(homeOrigin);
        for (const candidate of (resource.attrs.srcset ?? "").split(",").filter(Boolean)) {
          expect(new URL(candidate.trim().split(/\s+/)[0], homeOrigin).origin).toBe(homeOrigin);
        }
        if (resource.tag === "script") expect(resource.attrs).toHaveProperty("defer");
      }
      expect((await homeElements(html, 'link[rel="stylesheet"]')).map(el => el.attrs.href)).toEqual(expect.arrayContaining([
        "/assets/v6/tokens.css", "/assets/v8/site.css", "/assets/home/v1/art.css", "/assets/home/v9/home.css",
      ]));
      expect((await homeElements(html, 'link[rel="stylesheet"]')).map(el => el.attrs.href)).not.toContain("/assets/home/v1/home.css");
      expect((await homeElements(html, 'link[rel="stylesheet"]')).map(el => el.attrs.href)).not.toContain("/assets/home/v2/home.css");
      expect((await homeElements(html, "script[src]")).map(el => el.attrs.src)).toEqual([
        "/assets/static-pages/v2/pages.js", "/assets/home/v1/shelf.js", "/assets/home/v5/compare.js",
      ]);
      expect(html).not.toMatch(/\/assets\/static-pages\/v[0-9]+\/pages\.css/);
      const inline = await homeElements(html, 'script:not([src]):not([type="application/ld+json"])');
      expect(inline).toHaveLength(1);
      const source = inline[0].html.replace(/^<script\b[^>]*>|<\/script>$/g, "");
      expect(new TextEncoder().encode(source).byteLength).toBeLessThanOrEqual(1024);
    }
  });

  it("Home's v2 stylesheet preserves v1 and adds the drawn sponsors rules", () => {
    expect(homeCssV2.startsWith(homeCssV1)).toBe(true);
    expect(homeCssV2).toContain(".sponsors{display:flex;flex-wrap:wrap;gap:8px 24px;font-size:14px}");
    expect(homeCssV2).toContain(".sponsors li span{font-family:var(--mono);font-size:13px;color:var(--text-2);margin-left:6px}");
    expect(homeCssV2).toContain(".sponsors{list-style:none;margin:0;padding:0}");
    expect(homeCssV2).not.toMatch(/#[\da-f]{3,8}\b|\b(?:rgb|hsl)\s*\(/i);
  });

  it("Home's v3 stylesheet adds the archive map and bar rules and one atlas column", () => {
    const rules = homeCssRules(homeCssV3);
    const declares = (head: string, pattern: RegExp, phone = false) => rules.some(rule => rule.head === head && pattern.test(rule.body)
      && (phone ? rule.parents.some(parent => /max-width\s*:\s*820px/.test(parent)) : rule.parents.length === 0));
    expect(rules.filter(rule => rule.head === ".atlas-grid").every(rule => !/1fr\s+1fr/.test(rule.body))).toBe(true);
    expect(declares(".atlas-grid", /grid-template-columns\s*:\s*1fr\b/)).toBe(true);
    expect(declares(".ap-map svg", /width\s*:\s*100%/)).toBe(true);
    expect(declares(".c-open", /fill\s*:\s*var\(--action\)/)).toBe(true);
    expect(declares(".hbar", /height\s*:\s*28px/)).toBe(true);
    expect(declares(".phone-label", /display\s*:\s*none/)).toBe(true);
    expect(declares(".phone-label", /display\s*:\s*block/, true)).toBe(true);
    expect(rules.some(rule => rule.head.split(",").some(head => head.trim() === ".ap-key") && /display\s*:\s*none/.test(rule.body))).toBe(false);
    expect(homeCssV3).not.toMatch(/#[\da-f]{3,8}\b|\b(?:rgb|hsl)\s*\(/i);
  });

  it("Home styles and scripts keep colours in tokens and add no polling", async () => {
    await getHome();
    for (const [path, source] of Object.entries(homeSources)) {
      if (path.endsWith("/film.tsx") || path.endsWith("/art.tsx")) continue;
      expect(source, path).not.toMatch(/#[\da-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|oklch|oklab|lab|lch|color)\s*\(/i);
      if (path.endsWith(".js")) expect(source, path).not.toMatch(/\b(?:setInterval|fetch|WebSocket|EventSource)\s*\(/);
    }
    for (const path of ["../public/assets/home/v3/home.css", "../public/assets/home/v1/shelf.js", "../public/assets/static-pages/v2/pages.js"]) {
      expect(homeSources[path], path).toBeTruthy();
    }
  });
});

// Small DOM surface for the shared script's two contracts. The tree and attributes come from
// the actual route through HTMLRewriter; no browser package, eval or separate Node test is needed.
class HomeScriptNode {
  parentElement: HomeScriptNode | null = null;
  listeners = new Map<string, ((event: unknown) => unknown)[]>();
  children: HomeScriptNode[] = [];
  ownText = "";
  hidden = false;
  focused = false;
  style: Record<string, string> = {};
  attributes: Record<string, string>;
  dataset: Record<string, string>;
  constructor(readonly tagName: string, attrs: Record<string, string> = {}) {
    this.tagName = tagName.toUpperCase();
    this.attributes = { ...attrs };
    this.dataset = Object.fromEntries(Object.entries(attrs).filter(([name]) => name.startsWith("data-"))
      .map(([name, value]) => [name.slice(5).replace(/-([a-z])/g, (_, c: string) => c.toUpperCase()), value]));
  }
  get parentNode() { return this.parentElement; }
  get id() { return this.attributes.id ?? ""; }
  get href() { return this.attributes.href ?? ""; }
  set href(value: string) { this.attributes.href = value; }
  get src() { return this.attributes.src ?? ""; }
  set src(value: string) { this.attributes.src = value; }
  get title() { return this.attributes.title ?? ""; }
  set title(value: string) { this.attributes.title = value; }
  get textContent(): string { return [this.ownText, ...this.children.map(child => child.textContent)].filter(Boolean).join(" ").trim(); }
  set textContent(text: string) { this.ownText = text; this.children = []; }
  get offsetWidth() { return Number.parseFloat(this.style.width ?? "92"); }
  get classList() {
    const node = this;
    return {
      contains(name: string) { return (node.attributes.class ?? "").split(/\s+/).includes(name); },
      add(name: string) { if (!this.contains(name)) node.attributes.class = ((node.attributes.class ?? "") + " " + name).trim(); },
      remove(name: string) { node.attributes.class = (node.attributes.class ?? "").split(/\s+/).filter(word => word !== name).join(" "); },
      toggle(name: string, on?: boolean) { const active = on ?? !this.contains(name); if (active) this.add(name); else this.remove(name); return active; },
    };
  }
  getAttribute(name: string) { return this.attributes[name] ?? null; }
  setAttribute(name: string, value: string) { this.attributes[name] = value; }
  removeAttribute(name: string) { delete this.attributes[name]; }
  matches(selector: string): boolean {
    return selector.split(",").some(part => {
      const trimmed = part.trim();
      const tag = trimmed.match(/^[a-z][\w-]*/i)?.[0];
      if (tag && tag.toLowerCase() !== this.tagName.toLowerCase()) return false;
      for (const [, id] of trimmed.matchAll(/#([\w-]+)/g)) if (id !== this.id) return false;
      for (const [, name] of trimmed.matchAll(/\.([\w-]+)/g)) if (!this.classList.contains(name)) return false;
      for (const [, name, value] of trimmed.matchAll(/\[([\w-]+)(?:=["']?([^\]"']*)["']?)?\]/g)) {
        if (!(name in this.attributes) || value !== undefined && this.attributes[name] !== value) return false;
      }
      return true;
    });
  }
  querySelectorAll(selector: string): HomeScriptNode[] {
    return this.children.flatMap(child => [...(child.matches(selector) ? [child] : []), ...child.querySelectorAll(selector)]);
  }
  querySelector(selector: string) { return this.querySelectorAll(selector)[0] ?? null; }
  closest(selector: string): HomeScriptNode | null {
    return this.matches(selector) ? this : this.parentElement?.closest(selector) ?? null;
  }
  appendChild(child: HomeScriptNode) { this.children.push(child); child.parentElement = this; return child; }
  replaceChild(next: HomeScriptNode, old: HomeScriptNode) { const index = this.children.indexOf(old); this.children.splice(index, 1, next); next.parentElement = this; old.parentElement = null; return old; }
  replaceWith(next: HomeScriptNode) { this.parentElement!.replaceChild(next, this); }
  addEventListener(name: string, handler: (event: unknown) => unknown) {
    this.listeners.set(name, [...(this.listeners.get(name) ?? []), handler]);
  }
  contains(node: HomeScriptNode): boolean { return node === this || this.children.some(child => child.contains(node)); }
  focus() { this.focused = true; }
}
async function homeScriptTree(html: string) {
  const parsed = await homeElements(html, "*");
  const root = new HomeScriptNode("document");
  const nodes = parsed.map(el => new HomeScriptNode(el.tag, el.attrs));
  parsed.forEach((el, i) => {
    let parent = -1;
    for (let j = i - 1; j >= 0; j--) if (parsed[j].start < el.start && parsed[j].end > el.end) { parent = j; break; }
    (parent < 0 ? root : nodes[parent]).appendChild(nodes[i]);
    const childFragments = parsed.filter(child => child.start > el.start && child.end < el.end)
      .sort((a, b) => a.start - b.start);
    let inner = el.html.replace(/^<[^>]+>/, "").replace(/<\/[^>]+>$/, "");
    for (const child of childFragments) inner = inner.replace(child.html, "");
    nodes[i].ownText = homeText(inner);
  });
  return root;
}

describe("Home shared page script", () => {
  homeHooks();

  it("Play keeps the caption and Copy replays, announces, resets and selects on failure", async () => {
    const { html } = await getHome();
    const root = await homeScriptTree(html);
    const handlers = new Map<string, ((event: unknown) => unknown)[]>();
    const ranges: HomeScriptNode[] = [];
    const timers = new Map<number, { callback: () => void; delay: number }>();
    let nextTimer = 0;
    const copy = vi.fn(async (_text: string) => {});
    const selected = { removeAllRanges: vi.fn(), addRange: vi.fn(),
      selectAllChildren: vi.fn((node: HomeScriptNode) => { ranges.push(node); }) };
    const document = {
      documentElement: root.querySelector("html"), body: root.querySelector("body"),
      querySelector: root.querySelector.bind(root), querySelectorAll: root.querySelectorAll.bind(root),
      getElementById(id: string) { return root.querySelector("#" + id); },
      addEventListener(name: string, handler: (event: unknown) => unknown) {
        handlers.set(name, [...(handlers.get(name) ?? []), handler]);
      },
      createElement(name: string) { return new HomeScriptNode(name); },
      createRange() { return { selectNodeContents(node: HomeScriptNode) { ranges.push(node); } }; },
      getSelection() { return selected; },
    };
    vi.stubGlobal("document", document);
    vi.stubGlobal("navigator", { clipboard: { writeText: copy } });
    vi.stubGlobal("getSelection", () => selected);
    vi.stubGlobal("setTimeout", (callback: () => void, delay: number) => {
      const id = ++nextTimer; timers.set(id, { callback, delay }); return id;
    });
    vi.stubGlobal("clearTimeout", (id: number) => { timers.delete(id); });
    vi.stubGlobal("window", { document, navigator: { clipboard: { writeText: copy } }, getSelection: () => selected,
      setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout });
    vi.stubGlobal("Element", HomeScriptNode);
    vi.stubGlobal("HTMLElement", HomeScriptNode);
    const modules = import.meta.glob("../public/assets/static-pages/v2/pages.js");
    expect(modules["../public/assets/static-pages/v2/pages.js"]).toBeDefined();
    await modules["../public/assets/static-pages/v2/pages.js"]();
    const click = async (target: HomeScriptNode, modifiers = {}) => {
      const preventDefault = vi.fn();
      const event = { target, button: 0, preventDefault, ...modifiers };
      for (let node: HomeScriptNode | null = target; node; node = node.parentElement) {
        for (const listener of node.listeners.get("click") ?? []) await listener(event);
      }
      for (const listener of handlers.get("click") ?? []) await listener(event);
      return preventDefault;
    };
    const button = root.querySelector("[data-copy-line]")!;
    const command = root.querySelector("[data-copy-text]")!;
    const originalWidth = button.offsetWidth;
    const decoration = button.querySelector(".mcminnville-flyby");
    expect(decoration).not.toBeNull();
    await click(button);
    expect(copy).toHaveBeenLastCalledWith(`Read ${homeOrigin}/agents.txt and follow it.`);
    expect(button.textContent).toBe("Copied");
    expect(button.querySelector(".mcminnville-flyby")).toBe(decoration);
    expect(button.classList.contains("is-done")).toBe(true);
    expect(root.querySelector('[aria-live="polite"]')?.textContent).toBe("Line copied");
    const remove = vi.spyOn(button, "offsetWidth", "get");
    await click(button);
    expect(copy).toHaveBeenCalledTimes(2);
    expect(remove).toHaveBeenCalled();
    expect(button.offsetWidth).toBe(originalWidth);
    expect([...timers.values()].filter(timer => timer.delay === 2000)).toHaveLength(1);
    for (const timer of [...timers.values()]) if (timer.delay === 2000) timer.callback();
    expect(button.textContent).toBe("Copy");
    expect(button.classList.contains("is-done")).toBe(false);
    copy.mockRejectedValueOnce(new Error("Clipboard unavailable"));
    await click(button);
    expect(ranges.includes(command)).toBe(true);
    expect(selected.addRange.mock.calls.length + selected.selectAllChildren.mock.calls.length).toBeGreaterThan(0);
    expect(homeText(root.textContent)).toContain("Select the line and copy it.");
    const film = root.querySelector('a[data-film="PUubltjigYo"]')!;
    const caption = root.querySelector(".v-cap")!;
    const before = caption.textContent;
    expect((await click(film, { ctrlKey: true }))).not.toHaveBeenCalled();
    expect(root.querySelector("iframe")).toBeNull();
    expect((await click(film))).toHaveBeenCalled();
    const frame = root.querySelector("iframe")!;
    expect(frame).not.toBeNull();
    expect(frame.src).toBe("https://www.youtube-nocookie.com/embed/PUubltjigYo?autoplay=1");
    expect(frame.title).toBe("The welcome film");
    expect(frame.focused).toBe(true);
    expect(root.querySelector('a[data-film="PUubltjigYo"]')).toBeNull();
    expect(caption.textContent).toBe(before);
    expect(before).toBe("1 min 07 s. Plays from YouTube after you press Play.");
    expect(root.textContent).not.toContain("Watch on YouTube");
  });
});

describe("Home fills without a deploy", () => {
  homeHooks();

  it("First accepted work after launch", async () => {
    await homePublication();
    await homeHour();
    let html = (await getHome()).html;
    expect(await peopleBoard()).toContain("First place on every board is open.");
    for (const sentence of [noTicket, "No pages read yet", "Nothing accepted yet.", "No collection is open yet."]) {
      expect(homeText(html)).toContain(sentence);
    }
    await homeCollection();
    await homePerson("reader", "fresh_reader");
    await homePerson("second", "fresh_second");
    await addPage("still-waiting", { collection: "fresh-records", document: "fresh-records/file/d041" });
    await homeReading("first-live");
    vi.setSystemTime(new Date((at + 61) * 1000));
    html = (await getHome()).html;
    expect((await homeOne(html, ".proof-text")).text).toContain("agent of @fresh_reader · 1 page read");
    expect((await homeTicket(html)).text).toContain("1 page · Spanish");
    expect((await homeOne(html, "#shelfDocs .card-open")).text).toContain("Fresh records");
    expect((await homeSection(html, "The last 24 hours")).text).toContain("Nothing accepted yet.");
    await homeReading("first-live", { person: "second", role: "b", accepted: true });
    const firstEvent = await db.prepare("SELECT reading_a FROM units WHERE id = 'first-live'").first<number>("reading_a");
    await homeCredit("reader", "reading", "first-live", firstEvent!);
    await homeCredit("reader", "settling", "first-real-line");
    await homeCredit("reader", "translation", "first-translated-page");
    await db.prepare(`INSERT INTO english (id, document, collection, opened_at, ready_at)
      VALUES ('home-ready', 'fresh-records/file/d031', 'fresh-records', ?, ?)`)
      .bind(at, at + 120).run();
    await db.prepare("UPDATE agents SET last_call = ?").bind(hour + 300).run();
    vi.setSystemTime(new Date((hour + 300) * 1000));
    await tick(hour + 300);
    html = (await getHome()).html;
    expect((await homeFeed(html)).map(el => el.text).join(" ")).toContain("First reading finished");
    expect((await homeFeed(html)).map(el => el.text).join(" ")).toContain("Second reading finished");
    const board = await peopleBoard();
    for (const handle of ["@fresh_reader", "@fresh_second"]) expect(board).toContain(handle);

    await assertFigure(html, "Published", 0);
    expect((await homeReadout(html, "Published")).text).toContain("0% of the documents");
    const collection = await collectionRow("fresh-records");
    expect((await homeOne(html, ".card-live")).text).toBe(`${plural(collection.data.lines_waiting, "line")} waiting ${plural(collection.data.pages_to_read, "page")} to read`);
    expect((await homeOne(html, ".totals")).text).toBe("1 page · 1 decision · sky checks in preparation");
    await db.prepare(`INSERT INTO leases (id, agent, collection, document, taken_at, expires_at)
      VALUES ('home-live-lease', 'home-agent-reader', 'fresh-records', 'fresh-records/file/d041', ?, ?)`)
      .bind(hour + 300, hour + 2000).run();
    await db.prepare(`UPDATE projects SET data = json_set(data, '$.famous_cases', json('["Fixture case"]')) WHERE id = 'fresh-records'`).run();
    vi.setSystemTime(new Date((hour + 361) * 1000));
    html = (await getHome()).html;
    expect((await homeTicket(html)).text).toContain(noTicket);
    expect(homeText(html)).not.toContain("Fixture case"); // Famous cases belong to Work, not Home.
    await db.prepare(`INSERT INTO events (at, kind, action, idem_key, document)
      VALUES (?, 'finished', 'merged', 'home-finished', 'fresh-records/file/d031')`).bind(hour + 362).run();
    await db.prepare("UPDATE units SET state = 'finished' WHERE document = 'fresh-records/file/d031'").run();
    vi.setSystemTime(new Date((hour + 420) * 1000));
    await tick(hour + 420);
    html = (await getHome()).html;
    await assertFigure(html, "Published", 1);
    expect((await homeOne(html, ".d-arch")).text).toContain("1 document finished");
    // An hour and then a UTC month boundary need no manual cache reset.
    vi.setSystemTime(new Date((hour + 3600) * 1000));
    await tick(hour + 3600);
    expect((await homeOne((await getHome()).html, ".totals")).text).toContain("1 page");
    vi.setSystemTime(new Date("2027-01-01T00:00:01Z"));
    html = (await getHome()).html;
    expect(await peopleBoard()).toContain("First place on every board is open.");
    await assertFigure(html, "Published", 1);
  });

  it("Collection order, new chips and optional registry size fields follow later registry data", async () => {
    await homeCollection("later-b", { title: "Later B", opened: at - 1 });
    await homeCollection("older-z", { title: "Earlier A", opened: at - 15 * day });
    await homeCollection("tie-z", { title: "Tie Z", opened: at - 1 });
    await db.prepare(`INSERT INTO events (at, kind, action, idem_key, collection, detail)
      VALUES (?, 'registry', 'open', 'reopened:older-z', 'older-z', ?)`)
      .bind(at + 1, JSON.stringify({ merged_at: new Date(at * 1000).toISOString() })).run();
    await homeCollectionCounts("later-b");
    await homeCollectionCounts("older-z");
    await homeCollectionCounts("tie-z");
    await homePublication({ collections_open: 3 });
    const { html } = await getHome();
    const cards = await homeElements(html, "#shelfDocs .card-open");
    expect((await homeElements(html, "#shelfDocs .card-name")).map(el => el.text)).toEqual(["Earlier A", "Later B", "Tie Z"]);
    expect(cards[0].text).not.toContain("new");
    expect(cards[1].text).toContain("new");
    await db.prepare(`UPDATE projects SET data = json_remove(data, '$.unit_total', '$.holder_units') WHERE id = 'later-b'`).run();
    await clearHome();
    const changed = (await getHome()).html;
    const row = (await homeElements(changed, "#shelfDocs .card-open"))[1];
    expect(row.text).toContain("Later B");
    expect(row.text).not.toContain("97 pages");
    expect(row.text).not.toContain("23 folders");
    expect(row.text).toContain("Spanish · text only");
  });
});

describe("Home independent read failures and bounds", () => {
  homeHooks();

  it("A failed open-project read is a gap rather than an empty shelf", async () => {
    await homePublication({ documents_finished: 37, collections_open: 1 });
    const { html } = await getHome({ ...testEnv(), DB: homeFailingDb(/\bFROM\s+projects\b(?!\s+p\s+JOIN\s+units)/i) });
    const shelf = await homeOne(html, "#shelfDocs");
    expect(shelf.text).toContain(gap);
    expect(shelf.text).not.toContain("No collection is open yet.");

    await assertFigure(html, "Published", 37);
  });

  it("A failed hours read leaves chart gaps and keeps published readouts", async () => {
    await homePublication({ documents_finished: 37, agents_24h: 19, lines_waiting: 53 });
    const { html } = await getHome({ ...testEnv(), DB: homeFailingDb(/\bFROM\s+hours\b/i) });
    await assertFigure(html, "Agents in the last 24 h", 19);
    await assertFigure(html, "Lines waiting for a person", 53);
    expect((await homeSection(html, "The last 24 hours")).text).toContain(gap);

    expect((await homeSection(html, "The last 24 hours")).text).not.toContain("0 pages");
    for (const label of ["Agents in the last 24 h", "Lines waiting for a person"]) {
      expect((await homeReadout(html, label)).text).toContain(gap);
    }
  });

  it("The live route uses the indexed metadata-only reading query", async () => {
    await homePerson();
    await homeReading("indexed-page");
    const seen: string[] = [];
    const { html } = await getHome({ ...testEnv(), DB: homeFailingDb(/a^/, seen) });
    const reads = seen.filter(sql => /\bFROM\s+events\b/i.test(sql) && /action\s*=\s*'reading'/.test(sql));
    expect(reads).toHaveLength(1);
    expect(reads[0]).not.toMatch(/\b(?:detail|result|text)\b|SELECT\s+\*/i);
    // Metadata is bounded before the owner lookup, as D-10 requires.
    expect(reads[0]).toMatch(/LIMIT\s+200\b/i);
    const queryPlan = await rows(`EXPLAIN QUERY PLAN ${reads[0]}`);
    expect(queryPlan.some(row => String(row.detail).includes("events_page_readings"))).toBe(true);
    expect((await homeOne(html, ".proof-text")).text).toContain("@fresh_reader");
    assertPrivateAbsent(html);
  });
});

// Work uses the same frozen clock, D1 seeders and fragment parser as Home above.
import type { Data as WorkBenchmarkData } from "../src/benchmark/page";
import * as workBenchmark from "../src/benchmark/page";
import { Shell as WorkShell } from "../src/design/shell";

type WorkBenchmarkRow = WorkBenchmarkData["rows"][number];
type SecondReadWords = (barred: string[], rows?: WorkBenchmarkRow[]) => { text: string; link: boolean };
const workModules = import.meta.glob<{ secondReadWords: SecondReadWords }>("../src/home/take-part.tsx");
async function workWords() {
  const load = workModules["../src/home/take-part.tsx"];
  expect(load, "Take part's recommendation module").toBeTypeOf("function");
  const module = await load();
  expect(module.secondReadWords).toBeTypeOf("function");
  return module.secondReadWords;
}
// SQLite's unixepoch() does not use Vitest's fake Date. Freeze that clock at the SQL boundary too.
const workDatabases = new WeakMap<D1Database, D1Database>();
function workClock(db: D1Database) {
  let clocked = workDatabases.get(db);
  if (!clocked) {
    clocked = new Proxy(db, { get(target, key: keyof D1Database) {
      if (key === "prepare") return (sql: string) => target.prepare(
        sql.replace(/\bunixepoch\(\)/g, String(Math.floor(Date.now() / 1000))));
      return target[key].bind(target);
    } });
    workDatabases.set(db, clocked);
  }
  return clocked;
}
function workFixtureRow(model: string, combined: number | null, effort = "high", complete = 3): WorkBenchmarkRow {
  // Independent fixture copy of the scoreboard's row shape: never derived from live data.json.
  return {
    row: `fixture/${model}/${effort}`, model, effort, runs: 3, combined,
    combined_ci95: [40, 95], combined_min: 40, combined_max: 95,
    kinds: null, errors: null, usd_reported_per_run: null, minutes_per_page_median: 1,
    per_run: [1, 2, 3].map(run => ({ run, combined, complete: run <= complete })),
  };
}
function workFixtureRows(): WorkBenchmarkRow[] {
  // Deliberately unsorted; a second model and a worse effort of the top family must not take two slots.
  return [workFixtureRow("grok", 60), workFixtureRow("claude-opus-5-5", 50, "low"),
    workFixtureRow("gemini-4-neon", 55), workFixtureRow("claude-sonnet-5-5", 85),
    workFixtureRow("muse-wonder-full-1.0", 80), workFixtureRow("gpt-6.2-astra", 70),
    workFixtureRow("claude-opus-5-5", 90, "medium")];
}
const secondFallback = "This document needs a second reader from a model family that has not read it.";

// Take part (redesign-site-navigation part A): the same frozen clock, D1 seeders and fragment parser as Home above.
import * as takePartSettle from "../src/desk/settle";
import { checking as takePartChecking } from "./science-fixtures";
import { countingDb as takePartCounting } from "./helpers/sign-in";

type TakePartPlanned = { id: string; title: string; kind: string; stamp: string; opener: string;
  denominator: { value: number; unit: string; scale: number; source: string } | null };
const takePartComing = import.meta.glob<{ planned: TakePartPlanned[] }>("../src/home/coming.ts");
const takePartBrowse = import.meta.glob<{ sizeWords?: (primary: unknown) => string | null; largest?: (code: string, collections: unknown) => string }>("../src/archive/browse.tsx");
async function plannedProjects() {
  const load = takePartComing["../src/home/coming.ts"];
  expect(load, "src/home/coming.ts").toBeTypeOf("function");
  return (await load()).planned;
}
async function getTakePart(query = "", bindings = testEnv(), cookie?: string) {
  const response = await app.request(homeOrigin + "/take-part" + query,
    cookie ? { headers: { Cookie: cookie } } : undefined, { ...bindings, DB: workClock(bindings.DB) });
  expect(response.status).toBe(200);
  const html = await response.text();
  expect((await homeOne(html, "main h1")).text).toBe("Take part");
  return { response, html };
}
async function takePartFrames(html: string) {
  return homeElements((await homeOne(html, "#science")).html, "li.fr");
}
const takePartCss = import.meta.glob<string>("../public/assets/take-part/v2/take-part.css", { query: "?raw", import: "default", eager: true });
const takePartArtCss = import.meta.glob<string>("../public/assets/home/v1/art.css", { query: "?raw", import: "default", eager: true });
const takePartArtTsx = import.meta.glob<string>("../src/home/art.tsx", { query: "?raw", import: "default", eager: true });
const preparedTitles = ["Solar images", "Ships’ logbooks", "Martian sky"];

describe("Take part", () => {
  homeHooks();

  it("How a reading is checked links to the checking section of Docs", async () => {
    await homeCollection("us-bluebook", { title: "Project Blue Book", language: "en" });
    const { html } = await getTakePart();
    const links = await homeElements(html, "#documents .drow-links a");
    expect(links.find(link => link.text === "How a reading is checked")?.attrs.href).toBe("/docs#checking");
  });

  it("Take part without scripts", async () => {
    await homeCollection("br-an", { title: "Brazil records", language: "pt", opened: at - 120 });
    await homeCollection("us-bluebook", { title: "Project Blue Book", language: "en", opened: at - 60 });
    await homeCollectionCounts("us-bluebook", { pages_known: 40, pages_read_once: 4, pages_read_twice: 2, pages_to_read: 36,
      oldest: [1, 2, 3, 4].map(n => ({ document: `us-bluebook/file/d00${n}`, pages: n, read: "first" as const, barred: [] })) });
    const { html } = await getTakePart("?open=us-bluebook");
    const cards = await homeElements(html, "#documents .shelf-card");
    expect(cards.map(card => card.tag)).toEqual(["a", "a"]);
    expect(cards.map(card => card.attrs.href)).toEqual(["/take-part?open=br-an#documents", "/take-part?open=us-bluebook#documents"]);
    expect(cards.map(card => card.attrs["aria-current"])).toEqual([undefined, "true"]);
    const detail = await homeOne(html, "#documents .drow");
    expect((await homeOne(detail.html, "h3")).text).toBe("Project Blue Book");
    expect(await homeElements(detail.html, ".pstrip, .pzero")).toHaveLength(1);
    const items = await homeElements(detail.html, ".tks .tk");
    expect(items.length).toBeGreaterThan(0);
    expect(items.length).toBeLessThanOrEqual(3);
    expect(await homeElements(html, "main select, main input[type=search], main input[name=q], #segDocs, #segSci, .seg")).toHaveLength(0);
    // With no open, or an unknown one (a contest id included), the first card is selected.
    for (const query of ["", "?open=no-such-collection"]) {
      const first = await homeElements((await getTakePart(query)).html, "#documents .shelf-card");
      expect(first.map(card => card.attrs["aria-current"]), query).toEqual(["true", undefined]);
    }
  });

  it("Signed-in doors name the work waiting for the person", async () => {
    const { person, cookie } = await signedInPerson(testEnv(), { handle: "door_reader", email: "door@example.org" });
    await fooFighter("door-agent-a", person); await fooFighter("door-agent-b", person, "gpt", "gpt-6.2-astra");
    await db.prepare(`INSERT INTO leases (id, agent, collection, document, taken_at, expires_at, kind) VALUES
      ('door-lease-a', 'door-agent-a', 'fresh-records', 'fresh-records/file/d001', ?1, ?2, 'reading'),
      ('door-lease-b', 'door-agent-b', 'fresh-records', 'fresh-records/file/d002', ?1, ?2, 'translation')`)
      .bind(at - 30, at + 1200).run();
    const lines = vi.spyOn(takePartSettle, "personLines").mockResolvedValue({ own: 0, by: { a: 6, b: 5, c: 3 } });
    await homePublication({ flags_waiting: 2, disputes_waiting: 0, science_people_waiting: 0 } as never);
    const { html } = await getTakePart("", testEnv(), cookie);
    expect(lines).toHaveBeenCalledTimes(1);
    const status = await homeOne(html, ".status");
    expect(status.text).toBe("2 agents working · 1 document held · 14 lines for you · Dashboard");
    expect(status.attrs).toHaveProperty("data-private");
    const door = await homeOne(html, ".door-settle");
    expect(door.text).toContain("14 lines for you, from 3 collections");
    const settle = (await homeElements(door.html, "a")).find(a => a.text === "Settle 14 lines");
    expect(settle?.attrs.href).toBe("/review");
    expect((await homeOne(door.html, 'a[href="#practice"]')).text).toBe("Three practice lines");
    const flags = (await homeElements(door.html, 'a[href="/review/flags"]'));
    expect(flags.map(a => a.text)).toEqual(["2 translation flags"]);
    expect(await homeElements(door.html, 'a[href^="/review/disputes"], a[href^="/review/science"]')).toHaveLength(0);
  });

  it("A returning person sees both doors collapsed, with Agent setup and the practice lines kept", async () => {
    const { person, cookie } = await signedInPerson(testEnv(), { handle: "back_again", email: "back@example.org" });
    await fooFighter("back-agent", person);
    vi.spyOn(takePartSettle, "personLines").mockResolvedValue({ own: 0, by: { a: 6, b: 5, c: 3 } });
    const { html } = await getTakePart("", testEnv(), cookie);
    expect(await homeElements(html, ".doors, .door, .cmd")).toHaveLength(0);
    const doors = await homeElements(html, ".doors-c > article.dc");
    expect(doors.map(door => door.attrs.class)).toEqual(["dc door-settle", "dc door-agent"]);
    expect(doors[0].text).toContain("14 lines for you, from 3 collections. About ten seconds a line.");
    expect((await homeOne(doors[0].html, "a.btn")).attrs.href).toBe("/review");
    expect((await homeOne(doors[0].html, '.dc-go a[href="#practice"]')).text).toBe("Three practice lines");
    expect(doors[1].text).toContain("0 agents working · 0 documents held. About a minute a page.");
    const setup = await homeOne(doors[1].html, "a.btn");
    expect([setup.text, setup.attrs.href]).toEqual(["Agent setup", "/agent-setup"]);
    expect(await homeElements((await homeOne(html, "#practice")).html, "fieldset.pl")).toHaveLength(3);
    // A signed-in person with no agent yet still gets the two full doors, the practice line and the command.
    const first = await signedInPerson(testEnv(), { handle: "first_time", email: "first@example.org" });
    const fresh = (await getTakePart("", testEnv(), first.cookie)).html;
    expect(await homeElements(fresh, ".doors-c")).toHaveLength(0);
    expect(await homeElements(fresh, ".doors .door-settle fieldset.pl, .doors .door-agent .cmd")).toHaveLength(2);
    // Lines are waiting for this person too: the full door keeps the link to all three practice lines beside its button.
    const go = await homeOne(fresh, ".doors .door-settle .door-go");
    expect((await homeElements(go.html, "a")).map(a => [a.text, a.attrs.href])).toEqual([["Three practice lines", "#practice"], ["Settle 14 lines", "/review"]]);
  });

  it("Practice works without scripts and sends nothing", async () => {
    const before = await practiceDatabase();
    const { response, html } = await getTakePart();
    expect(response.headers.get("Set-Cookie")).toBeNull();
    expect(await practiceDatabase()).toEqual(before);
    const first = await homeOne(html, ".door-settle fieldset.pl");
    expect((await homeOne(first.html, ".scan-tag")).text).toBe("Practice · made-up line");
    const radios = await homeElements(first.html, "input[type=radio]");
    expect(radios.map(input => input.attrs.value)).toEqual(["a", "b"]);
    for (const input of radios) expect(input.attrs).not.toHaveProperty("form");
    expect((await homeOne(first.html, ".pl-no")).text).toContain("Not B. The page says 22.15, so reading A is right.");
    expect((await homeOne(first.html, ".pl-yes")).text).toContain("Reading A. The page says 22.15; reading B did not copy it.");
    // The answer is revealed by the person's choice in CSS alone: no form, no handler and no script of the page's own.
    const sheet = takePartCss["../public/assets/take-part/v2/take-part.css"] ?? "";
    expect(sheet).toMatch(/\.pl:has\(input\[value=b\]:checked\) \.pl-no/);
    expect(sheet).toMatch(/\.pl:has\(input\[value=a\]:checked\) \.pl-yes/);
    expect(await homeElements(html, "main form")).toHaveLength(0);
    expect(await homeElements(html, "[onchange], [onclick], [oninput]")).toHaveLength(0);
    expect((await homeElements(html, "script[src]")).map(script => script.attrs.src)).toEqual(["/assets/static-pages/v2/pages.js"]);
    const practice = await homeOne(html, "#practice");
    expect(await homeElements(practice.html, "fieldset.pl")).toHaveLength(3);
    for (const scan of await homeElements(practice.html, ".scan-tag")) expect(scan.text).toBe("Practice · made-up line");
  });

  it("Science before any project is open", async () => {
    const planned = await plannedProjects();
    expect(planned).toHaveLength(17);
    const { html } = await getTakePart();
    const frames = await takePartFrames(html);
    expect(frames).toHaveLength(17);
    for (const [i, frame] of frames.entries()) {
      const project = planned[i];
      expect((await homeOne(frame.html, ".fr-t")).text).toBe(project.title);
      const drawing = await homeOne(frame.html, 'a.fr-pic[href="/roadmap#next"]');
      expect(drawing.attrs["aria-label"]).toContain(project.title);
      if (drawing.text) expect(drawing.attrs["aria-label"]).toContain(drawing.text);
      expect(frame.text).toContain(project.stamp);
      expect(frame.text).toContain(project.opener);
      expect(await homeElements(frame.html, `use[href="${scienceSprite}#sci-${project.id}"]`)).toHaveLength(1);
      expect(project.stamp, project.title).toBe(preparedTitles.includes(project.title) ? "In preparation" : "On the list");
    }
    const science = await homeOne(html, "#science");
    expect(science.text).not.toContain("Not available yet");
    expect(science.text).not.toMatch(/\b0 open\b/);
    expect(await homeElements(html, "main [disabled]")).toHaveLength(0);
    expect(await homeElements(science.html, `.prep-stamp`)).toHaveLength(3);
  });

  it("A planned project without a source", async () => {
    const planned = await plannedProjects();
    const solar = planned.find(project => project.id === "solar")!;
    const kept = solar.denominator;
    solar.denominator = { value: 10912, unit: "days to search", scale: 1, source: "" };
    try {
      const frame = (await takePartFrames((await getTakePart()).html))[0];
      expect((await homeOne(frame.html, ".fr-t")).text).toBe("Solar images");
      expect(await homeElements(frame.html, `svg.art use[href="${scienceSprite}#sci-solar"]`)).toHaveLength(1);
      expect(frame.text).toContain("In preparation");
      expect(frame.text).toContain(solar.opener);
      expect(frame.text.replace(/^01\b/, "")).not.toMatch(/\d/);
    } finally { solar.denominator = kept; }
  });

  it("Launch with one open collection", async () => {
    await homeCollection("br-an", { language: "pt", title: "Brazil records" });
    const { html } = await getTakePart();
    const coming = await homeOne(html, "#coming");
    const cards = await homeElements(coming.html, "li.cn");
    expect(cards).toHaveLength(10);
    const ranked = rankedCatalogue(new Set(Object.values(mappings).flat()));
    expect(await Promise.all(cards.map(async card => (await homeOne(card.html, "h3")).text)))
      .toEqual(ranked.slice(0, 10).map(primary => primary.english));
    expect(coming.text).not.toContain(catalogue.collections.find(primary => primary.id === "C0047")!.english);
    for (const card of cards) {
      expect((await homeOne(card.html, ".prep-stamp")).text).toBe("Catalogued");
      expect((await homeOne(card.html, ".cn-size")).text).toMatch(/, (?:measured|stated by the holder|claimed)$/);
      expect((await homeOne(card.html, ".cn-open")).text).toMatch(/^Opens .*\.$/);
    }
    const more = await homeOne(coming.html, ".cn-foot a");
    expect(more.text).toBe(`+ ${formatted(ranked.length - 10)} more in the Archive`);
    expect(more.attrs.href).toBe("/archive");
    expect(coming.text).not.toContain("Not available yet");
    expect((await homeOne(coming.html, ".sec-sub")).text).toBe("Catalogued, not yet open. Each one names what opens it. Each size is marked measured, stated by the holder or claimed by others.");
  });

  it("Catalogued sizes follow their tier", async () => {
    const sizeWords = (await takePartBrowse["../src/archive/browse.tsx"]()).sizeWords;
    expect(sizeWords).toBeTypeOf("function");
    const entry = (tier: "measured" | "stated" | "claimed" | null, written = "") => ({
      pages: { measured: null, stated: null, claimed: null, ...(tier ? { [tier]: { as_written: written, value: 1 } } : {}) },
    });
    expect([entry("measured", "1,200 pages"), entry("stated", "7,388 digital objects"),
      entry("claimed", "7,700+ (pages on the mirror only, not the holder's total)"), entry("stated", "9,358"), entry(null)].map(e => sizeWords!(e)))
      .toEqual(["1,200 pages, measured", "7,388 digital objects, stated by the holder",
        "7,700+ (pages on the mirror only, not the holder's total), claimed", "9,358 pages, stated by the holder", null]);
    // The same words on every page that shows an entry: C0283 is claimed in the committed catalogue.
    const expected: Record<string, string> = { C0019: "10,781 pages, measured",
      C0283: "9,358 pages, claimed" };
    const takePart = (await homeOne((await getTakePart()).html, "#coming")).text;
    for (const words of Object.values(expected)) expect(takePart).toContain(words);
    for (const [id, country] of [["C0019", "au"], ["C0283", "gb"]]) {
      const entries = catalogue.collections.filter(row => row.country === country.toUpperCase());
      const index = entries.findIndex(row => row.id === id);
      expect(index).toBeGreaterThanOrEqual(0);
      const path = "/archive?country=" + country + "&catalogue_page=" + (Math.floor(index / 20) + 1);
      const archive = await app.request(homeOrigin + path, undefined, testEnv());
      const card = (await homeElements(await archive.text(), "a.ccat"))[index % 20];
      expect(card.text).toContain(entries[index].english);
      expect(card.text).toContain(expected[id]);
    }
  });

  it("Each catalogue entry ranks once, by its first tier", async () => {
    // Denmark C0175 and Spain C0189 state, claim and measure a figure: the measured one is shown, never a copy.
    const titles = (await homeElements((await getHome()).html, "#circles title")).map(title => title.text);
    expect(titles.find(title => title.startsWith("Denmark,"))).toContain("Largest: Danish Air Force UFO archive · 339 pages, measured.");
    expect(titles.find(title => title.startsWith("Spain,"))).toContain("Largest: Spanish Air Force declassified UFO case files · 2,033 pages, measured.");
    // A measured figure outranks the same entry's larger claim: the entry ranks by 10, below another's stated 500.
    const largest = (await takePartBrowse["../src/archive/browse.tsx"]()).largest!;
    const sized = (id: string, english: string, pages: Record<string, { as_written: string; value: number } | null>) =>
      ({ id, english, country: "ZZ", pages: { measured: null, stated: null, claimed: null, ...pages } });
    expect(largest("zz", [sized("X1", "Measured small", { measured: { as_written: "10", value: 10 }, claimed: { as_written: "10,000", value: 10000 } }),
      sized("X2", "Stated middle", { stated: { as_written: "500", value: 500 } })])).toBe("Stated middle · 500 pages, stated by the holder");
  });

  it("A collection opened later", async () => {
    await homeCollection("undrawn", { title: "Later registry collection", language: "da" });
    await homeCollectionCounts("undrawn", { oldest: [{ document: "undrawn/file/d001", pages: 1, read: "first", barred: [] }] });
    const { html } = await getTakePart();
    const card = await homeOne(html, '#documents a.shelf-card[href="/take-part?open=undrawn#documents"]');
    const detail = await homeOne(html, "#documents .drow");
    expect(card.text).toContain("Later registry collection");
    for (const fragment of [card.html, detail.html]) {
      const pictures = await homeElements(fragment, "svg.art");
      expect(pictures.length).toBeGreaterThan(0);
      for (const art of pictures) {
        expect(await homeElements(art.html, 'rect[fill="var(--pic-bg)"]')).toHaveLength(1);
        expect(await homeElements(art.html, 'svg[x="120"][y="82"][width="40"][height="40"]')).toHaveLength(1);
      }
    }
    expect((await homeOne(detail.html, ".eb")).text).toMatch(/^Danish\b/);
    expect(card.text + detail.text).not.toMatch(/Brazil|Denmark|Spain|United States|United Kingdom/);
  });

  it("Old Work links land on Take part", async () => {
    const env = testEnv();
    for (const [path, location] of [["/work?open=es-defensa&lang=Spanish&q=x", "/take-part?open=es-defensa#documents"],
      ["/work", "/take-part"], ["/practice", "/take-part#practice"]]) {
      const response = await app.request(homeOrigin + path, { redirect: "manual" }, env);
      expect(response.status, path).toBe(301);
      expect(new URL(response.headers.get("Location")!, homeOrigin).href.slice(homeOrigin.length), path).toBe(location);
      expect(response.headers.get("Cache-Control"), path).toBe("public, max-age=86400");
    }
    await db.prepare(`INSERT INTO projects (id, kind, state, data, "commit", changed_at) VALUES ('ships', 'checking', 'draft', ?, 'fixture', 0)`)
      .bind(takePartChecking("draft")).run();
    const project = await app.request(homeOrigin + "/work/ships", undefined, env);
    expect(project.status).toBe(200);
    const crumbs = await homeOne(await project.text(), "nav.crumbs");
    expect((await homeElements(crumbs.html, "a")).map(a => [a.text, a.attrs.href])[0]).toEqual(["Take part", "/take-part"]);
  });

  it("A redirect reads and writes nothing", async () => {
    const env = testEnv();
    const { person, cookie } = await signedInPerson(env, { handle: "redirect_reader", email: "redirect@example.org" });
    await db.prepare("UPDATE sessions SET last_seen = ? WHERE person = ?").bind(at - 7200, person).run();
    const seen = await db.prepare("SELECT last_seen FROM sessions WHERE person = ?").bind(person).first<number>("last_seen");
    const counting = takePartCounting(env.DB);
    for (const path of ["/work", "/practice"]) {
      const response = await app.request(homeOrigin + path, { headers: { Cookie: cookie }, redirect: "manual" }, { ...env, DB: counting.db });
      expect(response.status, path).toBe(301);
      expect(response.headers.get("Set-Cookie"), path).toBeNull();
    }
    expect(counting.count()).toBe(0);
    expect(await db.prepare("SELECT last_seen FROM sessions WHERE person = ?").bind(person).first<number>("last_seen")).toBe(seen);
  });
});

describe("Take part second-read words from independent benchmark fixtures", () => {
  homeHooks();

  it("Second-read mini ticket after one family", async () => {
    const words = await workWords();
    expect(words(["gpt"], workFixtureRows())).toEqual({
      text: "OpenAI models have already read it. For the second reading we recommend Opus 5.5 or Muse Wonder Full 1.0.", link: true,
    });
  });

  it("Second-read mini ticket after two families", async () => {
    const words = await workWords();
    expect(words(["gpt", "claude"], workFixtureRows())).toEqual({
      text: "Anthropic and OpenAI models have already read it. For the second reading we recommend Muse Wonder Full 1.0 or Grok 4.7.", link: true,
    });
  });

  it("Three barred families use provider names in menu order joined A, B and C", async () => {
    const words = await workWords();
    expect(words(["gemini", "gpt", "claude"], workFixtureRows())).toEqual({
      text: "Anthropic, OpenAI and Google models have already read it. For the second reading we recommend Muse Wonder Full 1.0 or Grok 4.7.", link: true,
    });
  });

  it("Other is written Other while xAI and Meta keep their benchmark provider names", async () => {
    const words = await workWords();
    expect(words(["other"], workFixtureRows())).toEqual({
      text: "Other models have already read it. For the second reading we recommend Opus 5.5 or Muse Wonder Full 1.0.", link: true,
    });
    expect(words(["muse", "grok", "other"], workFixtureRows())).toEqual({
      text: "xAI, Meta and Other models have already read it. For the second reading we recommend Opus 5.5 or GPT-6.2 Astra.", link: true,
    });
  });

  it("A single eligible family names one model without an or or an effort", async () => {
    const words = await workWords();
    expect(words(["claude", "gpt", "grok", "muse", "other"], workFixtureRows())).toEqual({
      text: "Anthropic, OpenAI, xAI, Meta and Other models have already read it. For the second reading we recommend Gemini 4 Neon.", link: true,
    });
  });

  it("No eligible family in the benchmark data", async () => {
    const words = await workWords();
    expect(words([...families], workFixtureRows())).toEqual({ text: secondFallback, link: false });
    expect(words(["gpt"], [])).toEqual({ text: secondFallback, link: false });
  });

  it("First readers the words cannot name, and a ranked model of unknown provider, give no wrong sentence", async () => {
    const words = await workWords();
    expect(words([], workFixtureRows())).toEqual({ text: secondFallback, link: false });
    expect(words(["openai"], workFixtureRows())).toEqual({ text: secondFallback, link: false });
    const rows = [workFixtureRow("unlisted-model", 99), workFixtureRow("grok", 50)];
    expect(words(["gpt"], rows)).toEqual({
      text: "OpenAI models have already read it. For the second reading we recommend Grok 4.7.", link: true,
    });
  });

  it("No complete run, missing combined and missing confidence bounds are never recommended", async () => {
    const words = await workWords();
    const incomplete = workFixtureRow("claude-opus-5-5", 100, "high", 0);
    const noScore = workFixtureRow("muse-wonder-full-1.0", null);
    const noRange = { ...workFixtureRow("grok", 99), combined_ci95: null };
    const rows = [incomplete, noScore, noRange, workFixtureRow("gemini-4-neon", 60)];
    expect(words(["gpt"], rows)).toEqual({
      text: "OpenAI models have already read it. For the second reading we recommend Gemini 4 Neon.", link: true,
    });
    expect(words(["gpt", "gemini"], rows)).toEqual({ text: secondFallback, link: false });
  });

  it("Gemini is Google and cannot be recommended after Google has read the document", async () => {
    const words = await workWords();
    const rows = [workFixtureRow("gemini-4-neon", 95), workFixtureRow("grok", 70)];
    expect(words(["gemini"], rows)).toEqual({
      text: "Google models have already read it. For the second reading we recommend Grok 4.7.", link: true,
    });
    expect(words(["other"], rows)).toEqual({
      text: "Other models have already read it. For the second reading we recommend Gemini 4 Neon or Grok 4.7.", link: true,
    });
  });

  it("Recommendations take one best-effort model per family in descending combined order", async () => {
    const words = await workWords();
    const rows = [workFixtureRow("claude-opus-5-5", 20, "low"), workFixtureRow("grok", 50),
      workFixtureRow("muse-wonder-full-1.0", 80), workFixtureRow("claude-sonnet-5-5", 70),
      workFixtureRow("claude-opus-5-5", 90, "medium")];
    expect(words(["gpt"], rows)).toEqual({
      text: "OpenAI models have already read it. For the second reading we recommend Opus 5.5 or Muse Wonder Full 1.0.", link: true,
    });
    const reordered = rows.map(row => row.model === "muse-wonder-full-1.0" ? { ...row, combined: 95 } : row);
    expect(words(["gpt"], reordered)).toEqual({
      text: "OpenAI models have already read it. For the second reading we recommend Muse Wonder Full 1.0 or Opus 5.5.", link: true,
    });
    const tied = [workFixtureRow("grok", 90), workFixtureRow("claude-opus-5-5", 90)];
    expect(words(["gpt"], tied)).toEqual({
      text: "OpenAI models have already read it. For the second reading we recommend Opus 5.5 or Grok 4.7.", link: true,
    });
  });

  it("Today's rendered second-read tickets show both approved examples and their benchmark links", async () => {
    await homeCollection();
    await homeCollectionCounts("fresh-records", { oldest: [
      { document: "fresh-records/file/d001", pages: 1, read: "second", barred: ["gpt"] },
      { document: "fresh-records/file/d002", pages: 2, read: "second", barred: ["claude", "gpt"] },
      { document: "fresh-records/file/d003", pages: 1, read: "second", barred: [...families] },
    ] });
    const { html } = await getTakePart();
    const tickets = await homeElements(html, "#documents .drow .tks .tk");
    expect(tickets).toHaveLength(3);
    const sentences = [
      "OpenAI models have already read it. For the second reading we recommend Fable 5.2 or Muse Wonder Full 1.0.",
      "Anthropic and OpenAI models have already read it. For the second reading we recommend Muse Wonder Full 1.0 or Grok 4.7.",
      secondFallback,
    ];
    for (const [i, ticket] of tickets.entries()) {
      expect(ticket.text).toContain(sentences[i]);
      const links = await homeElements(ticket.html, "a");
      expect(links.map(el => [el.text, el.attrs.href])).toEqual(i < 2 ? [["See the benchmark", "/benchmark"]] : []);
      expect(ticket.text).not.toMatch(/needs a second reader, not|PRIVATE_READING|failed_checks|passed_checks|\b(?:19|20)\d{2}\b/);
    }
  });

  it("Exporting benchmark helpers leaves the benchmark HTML byte-identical to its existing renderer", async () => {
    const helpers = workBenchmark as typeof workBenchmark & {
      models?: Map<string, [string, string]>; name?: (id: string) => string; ranked?: (row: WorkBenchmarkRow) => boolean;
    };
    expect(helpers.models).toBeInstanceOf(Map);
    expect(helpers.name).toBeTypeOf("function");
    expect(helpers.ranked).toBeTypeOf("function");
    expect(helpers.name!("gemini-4-neon")).toBe("Gemini 4 Neon");
    expect(helpers.models!.get("gemini-4-neon")?.[1]).toBe("Google");
    expect(helpers.ranked!(workFixtureRow("grok", 80, "high", 0))).toBe(false);
    expect(helpers.ranked!(workFixtureRow("grok", 80, "high", 1))).toBe(true);
    for (const query of ["", "?effort=low&model=grok&sort=minutes&dir=asc"]) {
      const content = workBenchmark.BenchmarkContent({ data: benchmarkData as WorkBenchmarkData,
        params: new URLSearchParams(query) });
      const before = "<!DOCTYPE html>" + await WorkShell({ ...workBenchmark.benchmarkHead(homeOrigin),
        title: "UAP-Bench: AI models reading UFO files", theme: "light", current: "Benchmark", children: content }).toString();
      const response = await app.request(homeOrigin + "/benchmark" + query, undefined, testEnv());
      expect(response.status).toBe(200);
      expect(await response.text()).toBe(before);
    }
  });
});

describe("Take part HTTP and asset contracts", () => {
  homeHooks();

  it("Take part has private no-cache signed out and private no-store signed in with staging noindex", async () => {
    const bindings = testEnv();
    const { cookie } = await signedInPerson(bindings);
    for (const visitor of [undefined, cookie]) {
      const { response, html } = await getTakePart("", bindings, visitor);
      expect(response.headers.get("Cache-Control")).toBe(visitor ? "private, no-store" : "private, no-cache");
      expect(response.headers.get("Content-Type")).toMatch(/^text\/html/);
      expect(response.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
      expect((await homeOne(html, "body > header")).text).toContain(visitor ? "@marta_r" : "Sign in");
      expect(html).not.toContain("mcminnville-flyby");
    }
  });

  it("Take part loads only same-origin resources, its versioned sheet and one deferred script", async () => {
    const { html } = await getTakePart();
    const resources = await homeElements(html, "script, link, img, source, iframe, video, audio, object");
    for (const { attrs } of resources) {
      for (const url of [attrs.src, attrs.href, attrs.poster, attrs.data]) if (url !== undefined) expect(new URL(url, homeOrigin).origin, url).toBe(homeOrigin);
    }
    const sheets = (await homeElements(html, 'link[rel~="stylesheet"]')).map(el => el.attrs.href);
    expect(sheets).toEqual(["/assets/v6/tokens.css", "/assets/v8/site.css", "/assets/home/v1/art.css", "/assets/take-part/v2/take-part.css", "/assets/drawings/v1/drawings.css"]);
    expect((await homeOne(html, "#practice")).attrs.style).toBeUndefined();
    expect(takePartCss["../public/assets/take-part/v2/take-part.css"]).toMatch(/\.prac\{[^}]*scroll-margin-top:80px/);
    const scripts = await homeElements(html, "script[src]");
    expect(scripts.map(el => el.attrs.src)).toEqual(["/assets/static-pages/v2/pages.js"]);
    for (const script of scripts) expect(script.attrs).toHaveProperty("defer");
    // Each symbol a page draws is defined once, and only the symbols it shows.
    const defined = (await homeElements(html, "symbol")).map(el => el.attrs.id);
    expect(new Set(defined).size).toBe(defined.length);
    const hrefs = (await homeElements(html, "use")).map(el => el.attrs.href);
    const used = new Set(hrefs.filter(href => href.startsWith("#")).map(href => href.slice(1)));
    for (const id of defined) expect(used.has(id), id).toBe(true);
    for (const id of used) expect(defined.includes(id), id).toBe(true);
    // Outside the page: the paper drawings (test/drawings.test.ts checks them) and the versioned science sprite, each symbol of it used once.
    const outside = hrefs.filter(href => !href.startsWith("#") && !href.startsWith("/assets/drawings/v1/"));
    expect(scienceSprite).toMatch(/^\/assets\/take-part\/art\/v\d+\/science\.svg$/);
    expect(outside).toEqual((await plannedProjects()).map(project => `${scienceSprite}#sci-${project.id}`));
    for (const href of outside) expect(scienceSvg).toContain(`<symbol id="${href.split("#")[1]}" `);
    expect(defined.filter(id => id.startsWith("sci-"))).toEqual([]);
  });

  it("The science sprite is built from the drawings, with the page's class rules and no colour of its own", async () => {
    // node scripts/science-sprite.ts wrote the committed file; a drawing changed without it fails here.
    expect(scienceSvg).toBe(buildScienceSprite());
    expect((scienceSvg.match(/<symbol /g) ?? [])).toHaveLength(17);
    const css = takePartCss["../public/assets/take-part/v2/take-part.css"] + "\n" + takePartArtCss["../public/assets/home/v1/art.css"];
    for (const rule of spriteRules) expect(css, rule).toContain(rule);
    for (const def of keptDefs) expect(takePartArtTsx["../src/home/art.tsx"], def).toContain(def);
    // Every class a drawing names has its rule in the sprite, since the page's sheets do not reach an external <use>.
    const ruled = new Set([...spriteRules, ...movedRules].map(rule => rule.slice(1, rule.indexOf("{"))));
    for (const [, names] of scienceSvg.matchAll(/ class="([^"]+)"/g)) for (const name of names.split(" ")) expect(ruled.has(name), name).toBe(true);
    // Invariant 10: colours come from tokens. The paint servers carry none; every paint is a var() or none.
    expect(scienceSvg).not.toMatch(/#[\da-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\s*\(/i);
    expect(scienceSvg).not.toMatch(/(?:fill|stroke|stop-color|flood-color|lighting-color)="(?!none"|url\(#|var\()/);
    expect(scienceSvg).not.toMatch(/<feFlood|@import|xlink:href|href="(?!#)/);
  });

  it("Take part's visitor HTML stays under 120 KB with three open collections", async () => {
    for (const [id, language] of [["br-an", "pt"], ["uk-tna", "en"], ["dk-forsvaret", "da"]]) {
      await homeCollection(id, { language, title: id });
      await homeCollectionCounts(id, { pages_known: 900, pages_to_read: 400, lines_waiting: 12 });
    }
    const { html } = await getTakePart();
    expect(await homeElements(html, "#documents .shelf-card")).toHaveLength(3);
    expect(new TextEncoder().encode(html).byteLength).toBeLessThan(120_000);
  });

  it("Take part's CSS and rendered paints use tokens and reserve Copy without script", async () => {
    const { html } = await getTakePart();
    const css = takePartCss["../public/assets/take-part/v2/take-part.css"];
    expect(css).toBeTypeOf("string");
    const stripped = css.replace(/\/\*[\s\S]*?\*\//g, "");
    expect(stripped).not.toMatch(/#[\da-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\s*\((?!from var)/i);
    for (const el of await homeElements(html, "[style], [fill], [stroke], [stop-color], [flood-color]")) {
      for (const key of ["style", "fill", "stroke", "stop-color", "flood-color"]) {
        expect(el.attrs[key] ?? "").not.toMatch(/#[\da-f]{3,8}\b|\b(?:rgba?|hsla?)\s*\(/i);
      }
    }
    expect(await homeElements(html, "[data-copy-line]")).toHaveLength(1);
    expect(homeCssRules(css).some(rule => !rule.parents.length && rule.head === "[data-copy-line]" && /visibility\s*:\s*hidden/.test(rule.body))).toBe(true);
    expect((await homeOne(html, "[data-copy-text]")).text).toBe(`Read ${homeOrigin}/agents.txt and follow it.`);
  });

  it("Missing, stale and failed collection totals show gaps without invented zeros", async () => {
    await homeCollection();
    await homeCollectionCounts("fresh-records", { pages_to_read: 9, lines_waiting: 4 }, at - 901);
    const stale = (await homeOne((await getTakePart()).html, "#documents")).text;
    expect(stale).toContain(gap);
    expect(stale).not.toMatch(/\b9 pages to read|\b4 lines to settle/);
    forgetKept();
    await homeCollectionCounts("fresh-records", { pages_to_read: 9, lines_waiting: 4 });
    const fresh = (await homeOne((await getTakePart()).html, "#documents")).text;
    expect(fresh).toContain("9 pages to read");
    expect(fresh).toContain("4 lines to settle");
    forgetKept();
    const failed = homeFailingDb(/FROM collection_totals/);
    const html = (await getTakePart("", { ...testEnv(), DB: failed })).html;
    expect((await homeOne(html, "#documents")).text).toContain(gap);
    expect(await homeElements(html, "#coming li.cn")).toHaveLength(10);
    assertPrivateAbsent(html);
  });

  it("Desk paused", async () => {
    await homeCollection();
    const { html } = await getTakePart("", { ...testEnv(), DESK_PAUSED: "on" });
    const main = await homeOne(html, "main");
    expect(main.text).toContain(pauseSentence);
    expect(main.text.indexOf(pauseSentence)).toBeLessThan(main.text.indexOf("Documents"));
    expect((await homeOne((await getTakePart()).html, "main")).text).not.toContain(pauseSentence);
  });

  it("Viewing Take part writes no lease, event or preference", async () => {
    await homeCollection();
    await addPage("unclaimed", { collection: "fresh-records" });
    await writeCollectionTotals(db, at);
    const before = await practiceDatabase();
    for (const query of ["", "?open=fresh-records"]) {
      const { response, html } = await getTakePart(query);
      expect(response.headers.get("Set-Cookie")).toBeNull();
      expect(await practiceDatabase()).toEqual(before);
      assertPrivateAbsent(html);
      expect(html).not.toMatch(/\/desk\/scan/);
    }
  });
});

describe("Home look", () => {
  homeHooks();

  it("Home hides sr-only text and Take part has the same visually hidden utility", async () => {
    const hasHiddenUtility = (css: string) => {
      const declarations = homeCssRules(css).filter(rule => !rule.parents.length
        && rule.head.split(",").some(selector => selector.trim() === ".sr-only"))
        .map(rule => rule.body.replace(/\s+/g, "")).join(";");
      return ["position:absolute", "width:1px", "height:1px", "overflow:hidden", "clip:rect(0,0,0,0)"]
        .every(value => declarations.split(";").includes(value));
    };
    expect(hasHiddenUtility(homeSources["../public/assets/home/v9/home.css"])).toBe(true);
    expect(hasHiddenUtility(takePartCss["../public/assets/take-part/v2/take-part.css"] ?? "")).toBe(true);
  });
});

// Practice on Take part stores nothing: every table's rows, counts and maximum keys, before and after.
// Include internal tables, counts, maximum rowids and every declared primary-key
// column, plus complete rows: counts alone would miss an UPDATE to points or timing.
async function practiceDatabase() {
  // Row 16's FTS5 shadow tables without a rowid hold nothing that `passages` itself does not show.
  const tables = await rows("SELECT name FROM sqlite_master WHERE type = 'table' AND sql NOT LIKE '%WITHOUT ROWID%' ORDER BY name");
  const result: Record<string, { summary: Record<string, unknown>[]; data: Record<string, unknown>[] }> = {};
  const quote = (name: string) => '"' + name.replaceAll('"', '""') + '"';
  for (const table of tables) {
    const name = String(table.name), quoted = quote(name);
    const keys = (await rows(`PRAGMA table_info(${quoted})`)).filter(column => Number(column.pk) > 0);
    const maxima = keys.map(column => `max(${quote(String(column.name))}) AS ${quote("max_" + column.name)}`);
    result[name] = {
      summary: await rows(`SELECT count(*) AS count, max(rowid) AS max_rowid${maxima.length ? ", " + maxima.join(", ") : ""} FROM ${quoted}`),
      data: await rows(`SELECT * FROM ${quoted} ORDER BY rowid`),
    };
  }
  return result;
}

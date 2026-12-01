import { expect, it } from "vitest";
import { deleteAccount } from "../src/desk/people";
import { recordReading } from "../src/desk/reading";
import { publishTotals, readTotals } from "../src/desk/totals";
import { counts, db, first, firstReader, rows, second, secondReader } from "./desk-fixtures";

it("A reading attempt is logged with family, model and team", async () => {
  await db.exec("INSERT INTO teams (id, name) VALUES ('t1', 'Team One')");
  await firstReader("t1");
  await first();
  const query = "SELECT kind, action, family, model, team FROM events";
  const snapshot = [{ kind: "work", action: "reading", family: "claude", model: "claude-opus-5-5", team: "t1" }];
  expect(await rows(query)).toEqual(snapshot);
  await db.exec("UPDATE agents SET model = 'later-model'");
  await db.exec("UPDATE people SET team = NULL");
  expect(await rows(query)).toEqual(snapshot);
});

it("An update to an event row fails", async () => {
  await db.exec("INSERT INTO events (id, at, kind, action, idem_key) VALUES (1, 11, 'note', 'written', 'n1')");
  const original = await rows("SELECT * FROM events");
  for (const sql of [
    "UPDATE events SET at = 99 WHERE id = 1",
    "DELETE FROM events WHERE id = 1",
    "INSERT OR REPLACE INTO events (id, at, kind, action, idem_key) VALUES (1, 12, 'note', 'written', 'n2')",
    "INSERT OR REPLACE INTO events (id, at, kind, action, idem_key) VALUES (2, 12, 'note', 'written', 'n1')",
  ]) {
    await expect(db.prepare(sql).run()).rejects.toThrow();
    expect(await rows("SELECT * FROM events")).toEqual(original);
  }
});

it("A reply lost after commit returns the same receipt on retry", async () => {
  await firstReader();
  await first(101); // The caller gets no receipt from the committed write.
  const committed = await db.prepare("SELECT id, at FROM events WHERE kind = 'work' AND idem_key = 'attempt:a1'").first();
  const before = await counts();
  expect(committed).toMatchObject({ at: 101 });
  expect(await first(202)).toEqual(committed);
  expect(await counts()).toEqual(before);
});

it("Concurrent writes with the same key return the same committed event", async () => {
  await firstReader();
  // Both initial lookups must miss before either batch can claim the key.
  let ready!: () => void;
  const bothBatches = new Promise<void>(resolve => { ready = resolve; });
  let arrivals = 0;
  const racingDb = {
    prepare: db.prepare.bind(db),
    async batch<T>(statements: D1PreparedStatement[]) {
      if (++arrivals === 2) ready();
      await bothBatches;
      return db.batch<T>(statements);
    },
  } as D1Database;
  const submit = () => recordReading(racingDb, { page: "p1", attempt: "a1", agent: "agent-a", result: "passed_checks", at: 101 });
  const [first, retry] = await Promise.all([submit(), submit()]);
  expect(retry).toEqual(first);
  expect(await rows("SELECT id, at FROM events")).toEqual([first]);
});

it("A batch that fails halfway leaves nothing behind", async () => {
  await firstReader();
  await secondReader();
  const a = await first();
  const before = await counts();
  const unit = await rows("SELECT * FROM units");
  // Fail the final settlement update after the E2, E4, slot claim and payouts.
  await db.prepare(`CREATE TRIGGER fail_settlement BEFORE UPDATE OF settled_at ON units
    WHEN NEW.settled_at IS NOT NULL BEGIN SELECT RAISE(ABORT, 'fixture rejects settlement'); END`).run();
  await expect(second(a.id, [])).rejects.toThrow(/fixture rejects settlement/);
  expect(await counts()).toEqual(before);
  expect(await rows("SELECT * FROM units")).toEqual(unit);
});

it("The same submission sent twice gives one event", async () => {
  await firstReader();
  await secondReader();
  const a = await first();
  expect(await first()).toEqual(a);
  await second(a.id, []);
  expect(await rows("SELECT id FROM events WHERE kind = 'work' AND idem_key = 'attempt:a1'")).toEqual([{ id: a.id }]);
  expect(await rows("SELECT unit FROM ledger WHERE work = 'reading' AND source = ?", a.id)).toEqual([{ unit: "p1" }]);
});

it("An account deletion keeps the counts under the contributor id", async () => {
  await firstReader();
  await secondReader();
  await db.exec("UPDATE people SET handle = 'reader', email = 'reader@example.test', display_name = 'Reader' WHERE id = 'reader-a'");
  const a = await first(10);
  await second(a.id, [], 20);
  await publishTotals(db, 100);
  const before = await readTotals(db, ["volunteers"]);
  expect(before.values.volunteers).toBe(2);
  const ledger = "SELECT * FROM ledger WHERE person = 'reader-a'";
  const paid = await rows(ledger);
  expect(paid).toHaveLength(1);
  const deleted = await deleteAccount(db, { person: "reader-a", at: 160 });
  await publishTotals(db, 160);
  expect(await rows("SELECT handle, email, display_name, deleted_at FROM people WHERE id = 'reader-a'"))
    .toEqual([{ handle: null, email: null, display_name: null, deleted_at: 160 }]);
  expect(await rows("SELECT id, kind FROM events WHERE person = 'reader-a' ORDER BY id"))
    .toEqual([{ id: a.id, kind: "work" }, { id: deleted.id, kind: "account" }]);
  expect(await rows(ledger)).toEqual(paid);
  expect((await readTotals(db, ["volunteers"])).values).toEqual(before.values);
});

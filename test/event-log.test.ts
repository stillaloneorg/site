import { expect, it } from "vitest";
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

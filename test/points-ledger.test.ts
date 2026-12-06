import { expect, it } from "vitest";
import { publishTotals, readTotals } from "../src/desk/totals";
import { recordReading } from "../src/desk/reading";
import { setHold } from "../src/desk/holds";
import {
  fooFighter, counts, db, decide, first, firstReader, page, crashTestDummy, rows, second, secondReader, waiting,
} from "./desk-fixtures";

const comparison = "SELECT action, idem_key, collection, document, item, n FROM events WHERE kind = 'items'";
function compared(n: number, attempt = "a2") {
  return [{ action: "compared", idem_key: `comparison:p1:${attempt}`, collection: "archive", document: "portuguese-file/d001", item: "p1", n }];
}
const awards = "SELECT work, unit, source, event, points FROM ledger ORDER BY work, unit, source";
function reading(source: number, event: number) {
  return { work: "reading", unit: "p1", source, event, points: 10 };
}
function settling(unit: string, event: number) {
  return { work: "settling", unit, source: event, event, points: 10 };
}

it("A Portuguese page reading is paid once its page settles", async () => {
  await firstReader();
  await secondReader();
  const a = await first();
  expect(await rows("SELECT state, reading_a, reading_b, settled_at FROM units"))
    .toEqual([{ state: "read_once", reading_a: a.id, reading_b: null, settled_at: null }]);
  const b = await second(a.id, []);
  expect(await rows("SELECT state, settled_at FROM units")).toEqual([{ state: "read_twice", settled_at: b.at }]);
  expect(await rows(awards)).toEqual([reading(a.id, b.id), reading(b.id, b.id)]);
  expect(await rows(comparison)).toEqual(compared(0));
  expect(await rows("SELECT id FROM events WHERE kind = 'finished'")).toEqual([]);
});

it("Two first readings racing for one page fill the first slot once", async () => {
  await firstReader();
  await secondReader();
  const attempts = await Promise.allSettled([
    first(),
    recordReading(db, { page: "p1", attempt: "other-first", agent: "agent-b", result: "passed_checks" }),
  ]);
  const winners = attempts.filter(result => result.status === "fulfilled");
  expect(winners).toHaveLength(1);
  expect(attempts.filter(result => result.status === "rejected")).toHaveLength(1);
  const id = winners[0].value.id;
  expect(await rows("SELECT reading_a, reading_b FROM units WHERE id = 'p1'"))
    .toEqual([{ reading_a: id, reading_b: null }]);
  expect(await rows("SELECT id FROM events WHERE item = 'p1'")).toEqual([{ id }]);

  // The other reader can still take the second slot, but only once.
  const other = attempts[0].status === "fulfilled" ? "agent-b" : "agent-a";
  const next = { page: "p1", agent: other, result: "passed_checks" as const, comparison: { reading: id, items: [] } };
  await recordReading(db, { ...next, attempt: "second" });
  await expect(recordReading(db, { ...next, attempt: "another-second" })).rejects.toThrow();
});

it("Two second readings racing for one page write one comparison", async () => {
  await firstReader();
  await secondReader();
  await crashTestDummy("reader-c");
  await fooFighter("agent-c", "reader-c", "gemini");
  const a = await first();
  const attempts = await Promise.allSettled([
    second(a.id, ["line-b"]),
    recordReading(db, {
      page: "p1", attempt: "other-second", agent: "agent-c", result: "passed_checks",
      comparison: { reading: a.id, items: [{ a_start: 0, a_end: 0, b_start: 0, b_end: 0 }] },
    }),
  ]);
  const winners = attempts.filter(result => result.status === "fulfilled");
  expect(winners).toHaveLength(1);
  expect(attempts.filter(result => result.status === "rejected")).toHaveLength(1);
  const b = winners[0].value.id;
  const readerBWon = attempts[0].status === "fulfilled";
  await expect(first(undefined, "p1", "another-first")).rejects.toThrow();
  expect(await rows("SELECT reading_a, reading_b FROM units WHERE id = 'p1'")).toEqual([{ reading_a: a.id, reading_b: b }]);
  expect(await rows("SELECT id FROM events WHERE kind = 'work' AND item = 'p1' ORDER BY id")).toEqual([{ id: a.id }, { id: b }]);
  expect(await rows(comparison)).toEqual(compared(1, readerBWon ? "a2" : "other-second"));
  expect(await rows("SELECT id FROM lines")).toEqual([{ id: readerBWon ? "a2:1" : "other-second:1" }]);
});

it("A reading whose page has lines waiting for a person has earned nothing", async () => {
  const { a, b } = await waiting(["l1", "l2"]);
  expect(await rows(comparison)).toEqual([...compared(2), { action: "third_compared", idem_key: "third-fixture:p1",
    collection: "archive", document: "portuguese-file/d001", item: "p1", n: 0 }]);
  expect(await rows("SELECT id, status FROM lines ORDER BY id"))
    .toEqual([{ id: "a2:1", status: "open" }, { id: "a2:2", status: "open" }]);
  expect(await rows("SELECT state, settled_at FROM units")).toEqual([{ state: "waiting", settled_at: null }]);
  expect(await rows(awards)).toEqual([]);
  await crashTestDummy("s1");
  const d1 = await decide("a2:1", "d1", "s1");
  expect(await rows(awards)).toEqual([settling("a2:1", d1.id)]);
  expect(await rows("SELECT person FROM ledger")).toEqual([{ person: "s1" }]);
  const d2 = await decide("a2:2", "d2", "s1");
  expect(await rows(awards)).toEqual([
    reading(a.id, d2.id), reading(b.id, d2.id), settling("a2:1", d1.id), settling("a2:2", d2.id),
  ]);
});

it("Two people settle the last two open lines at the same moment", async () => {
  const { a, b } = await waiting(["l1", "l2"]);
  await crashTestDummy("s1");
  await crashTestDummy("s2");
  const [d1, d2] = await Promise.all([decide("a2:1", "d1", "s1"), decide("a2:2", "d2", "s2")]);
  const last = d1.id > d2.id ? d1 : d2;
  expect(await rows("SELECT id, status FROM lines ORDER BY id"))
    .toEqual([{ id: "a2:1", status: "decided" }, { id: "a2:2", status: "decided" }]);
  expect(await rows("SELECT state, settled_at FROM units")).toEqual([{ state: "read_twice", settled_at: last.at }]);
  expect(await rows(awards)).toEqual([
    reading(a.id, last.id), reading(b.id, last.id), settling("a2:1", d1.id), settling("a2:2", d2.id),
  ]);
});

it("A returned line can be decided under a fresh line id", async () => {
  const { a, b } = await waiting(["l1"]);
  await crashTestDummy("s1");
  const d1 = await decide("a2:1", "d1", "s1", "neither");
  const lines = await rows("SELECT id, status FROM lines WHERE unit = 'p1' ORDER BY status");
  expect(lines).toEqual([{ id: expect.any(String), status: "open" }, { id: "a2:1", status: "returned" }]);
  const fresh = String(lines[0].id);
  expect(fresh).not.toBe("a2:1");
  expect(await rows("SELECT item, json_extract(detail, '$.replacement_line') AS replacement FROM events WHERE id = ?", d1.id))
    .toEqual([{ item: "a2:1", replacement: fresh }]);
  expect(await rows(awards)).toEqual([settling("a2:1", d1.id)]);
  const d2 = await decide(fresh, "d2", "s1");
  expect(await rows("SELECT id, action, item FROM events WHERE kind = 'decision' ORDER BY id")).toEqual([
    { id: d1.id, action: "line_settled", item: "a2:1" }, { id: d2.id, action: "line_settled", item: fresh },
  ]);
  expect(await rows("SELECT status FROM lines WHERE id = ?", fresh)).toEqual([{ status: "decided" }]);
  expect(await rows("SELECT state, settled_at FROM units")).toEqual([{ state: "read_twice", settled_at: d2.at }]);
  const paid = await rows(awards);
  expect(paid).toHaveLength(4);
  expect(paid).toEqual(expect.arrayContaining([
    settling("a2:1", d1.id), settling(fresh, d2.id), reading(a.id, d2.id), reading(b.id, d2.id),
  ]));
});

it("A second decision on the same line is refused", async () => {
  await waiting(["l1"]);
  await crashTestDummy("s1");
  const d1 = await decide("a2:1", "d1", "s1");
  await expect(decide("a2:1", "d2", "s1")).rejects.toThrow();
  expect(await rows("SELECT id FROM events WHERE kind = 'decision'")).toEqual([{ id: d1.id }]);
  expect(await rows("SELECT source FROM ledger WHERE unit = 'a2:1'")).toEqual([{ source: d1.id }]);
});

it("Work by the reader's own owner is refused", async () => {
  await firstReader();
  await secondReader();
  await fooFighter("also-a", "reader-a");
  const a = await first();
  async function state() {
    return [await counts(), await rows("SELECT * FROM units"), await rows("SELECT * FROM lines"), await rows(awards)];
  }
  const once = await state();
  await expect(recordReading(db, {
    page: "p1", attempt: "same-owner", agent: "also-a", result: "passed_checks", comparison: { reading: a.id, items: [{ a_start: 0, a_end: 0, b_start: 0, b_end: 0 }] },
  })).rejects.toThrow();
  expect(await state()).toEqual(once);
  await second(a.id, ["l1"]);
  const open = await state();
  for (const owner of ["reader-a", "reader-b"]) {
    await expect(decide("a2:1", "own-line", owner)).rejects.toThrow();
    expect(await state()).toEqual(open);
  }
});

it("An attempt that fails a hidden test is logged with no points", async () => {
  await firstReader();
  const before = await rows("SELECT * FROM units");
  const failed = await recordReading(db, { page: "p1", attempt: "failed", agent: "agent-a", result: "failed_test" });
  expect(await rows("SELECT id, kind, action, json_extract(detail, '$.result') AS result FROM events"))
    .toEqual([{ id: failed.id, kind: "work", action: "reading", result: "failed_test" }]);
  expect(await rows("SELECT * FROM units")).toEqual(before);
  expect(await rows(awards)).toEqual([]);
});

it("A skipped line writes nothing", async () => {
  await waiting(["l1", "l2"]);
  await crashTestDummy("settler");
  const skipped = db.prepare(`SELECT
    (SELECT count(*) FROM events WHERE item = 'a2:1') AS events,
    (SELECT count(*) FROM ledger WHERE unit = 'a2:1') AS awards`);
  const before = await skipped.first();
  // The person passes over l1 and submits a decision only for the next line.
  await decide("a2:2", "d2", "settler");
  expect(await skipped.first()).toEqual(before);
  expect(await rows("SELECT id, status FROM lines ORDER BY id"))
    .toEqual([{ id: "a2:1", status: "open" }, { id: "a2:2", status: "decided" }]);
});

function utc(date: string) {
  return Date.parse(date + "T00:00:00Z") / 1000;
}

it("Points earned after booking a switch stay with the old team", async () => {
  await db.exec("INSERT INTO teams (id, name) VALUES ('old', 'Old'), ('new', 'New')");
  await firstReader("old");
  await secondReader();
  const dec1 = utc("2026-12-01");
  // State left by a switch booked on November 20.
  await db.prepare("UPDATE people SET team_next = 'new', team_next_from = ? WHERE id = 'reader-a'").bind(dec1).run();
  const nov25 = utc("2026-11-25");
  const a = await first(nov25);
  await second(a.id, [], nov25);
  await page("p2");
  const late = await first(utc("2026-11-30"), "p2", "a3");
  await second(late.id, [], dec1, "p2", "a4");
  expect(await rows("SELECT team FROM events WHERE id = ?", late.id)).toEqual([{ team: "old" }]);
  expect(await rows("SELECT unit, team, month, at, status FROM ledger WHERE person = 'reader-a' ORDER BY unit")).toEqual([
    { unit: "p1", team: "old", month: "2026-11", at: nov25, status: "counted" },
    { unit: "p2", team: "new", month: "2026-12", at: dec1, status: "counted" },
  ]);
});

it("Work held in January and released in February counts in January", async () => {
  await firstReader();
  await secondReader();
  const jan = utc("2026-01-31");
  const a = await first(jan);
  const b = await second(a.id, [], jan);
  const ledger = "SELECT source, status, points, month, at FROM ledger ORDER BY source";
  const paid = { status: "counted", points: 10, month: "2026-01", at: jan };
  expect(await rows(ledger)).toEqual([{ source: a.id, ...paid }, { source: b.id, ...paid }]);
  for (const [action, at] of [["held", jan], ["released", utc("2026-02-03")]] as const) {
    await setHold(db, { action, key: action + ":h1", sources: [a.id], at });
    expect(await rows(ledger)).toEqual([{ source: a.id, ...paid, status: action }, { source: b.id, ...paid }]);
    const event = await db.prepare("SELECT detail FROM events WHERE kind = 'hold' AND action = ?").bind(action).first<string>("detail");
    expect(JSON.parse(event!)).toEqual({ sources: [a.id] });
  }
});

it("A project agent's reading gives no ledger row and adds no volunteer", async () => {
  await firstReader();
  await secondReader();
  await db.exec("UPDATE people SET project = 1 WHERE id = 'reader-a'");
  const a = await first(10);
  const b = await second(a.id, [], 20);
  expect(await rows("SELECT source, person FROM ledger")).toEqual([{ source: b.id, person: "reader-b" }]);
  await publishTotals(db, 100);
  expect((await readTotals(db, ["volunteers"])).values).toEqual({ volunteers: 1 });
});

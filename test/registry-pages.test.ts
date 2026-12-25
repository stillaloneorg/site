import { expect, it } from "vitest";
import { publishTotals, readTotals } from "../src/desk/totals";
import { syncRegistry } from "../src/registry/sync";
import { db, rows, thirdChecked } from "./desk-fixtures";
import { FakeGitHub, pages, project, registryEnv } from "./registry-github-fake";

function blueBookList() {
  return { file: "28921348", holder_url: "https://catalog.archives.gov/id/28921348",
    file_sha256: "a".repeat(64), page_count: 3, scan: "shown", text: "publish", pages: [
      { page: 1, sha256: "b".repeat(64), read_sha256: "c".repeat(64),
        holder_url: "https://catalog.archives.gov/medialive/28921348/0001.jpg", holder_sha256: "d".repeat(64) },
      { page: 2, sha256: "e".repeat(64), read_sha256: "f".repeat(64),
        holder_url: "https://catalog.archives.gov/medialive/28921348/0002.jpg", holder_sha256: "1".repeat(64) },
      { page: 3, scan: "none", text: "held", holder_url: "https://catalog.archives.gov/medialive/28921348/0003.jpg" },
    ] };
}

it("A British file loads as holder link with text published", async () => {
  const env = await registryEnv();
  const gh = new FakeGitHub();
  gh.commit({ "uk/DEFE.yaml": pages("DEFE", "publish", 2), "uk.yaml": project("draft", "uk") });
  expect(await syncRegistry(env, 100, gh.fetch)).toBe(2);
  const units = await rows(`SELECT id, collection, document, file, holder_page, scan_sha256, scan_use, text_use,
    state, opened_at, changed_at FROM units ORDER BY holder_page`);
  expect(units).toEqual([1, 2].map(n => ({
    id: `uk/DEFE/p00${n}`, holder_page: n, collection: "uk", document: "uk/DEFE/d000",
    file: "uk/DEFE", scan_use: "holder_link", text_use: "publish", scan_sha256: null,
    state: "not_started", opened_at: 100, changed_at: 100,
  })));
});

it("A held PURSUE item adds nothing to pages known", async () => {
  const env = await registryEnv();
  const gh = new FakeGitHub();
  gh.commit({ "pursue.yaml": project("draft", "pursue") });
  gh.commit({ "pursue.yaml": project("approved", "pursue") });
  gh.commit({ "pursue.yaml": project("open", "pursue"), "pursue/A.yaml": pages("A", "publish") });
  await syncRegistry(env, 100, gh.fetch);
  const id = "pursue/A/p001";
  await db.prepare("UPDATE units SET state = 'waiting', document = 'pursue/A/d002' WHERE id = ?").bind(id).run();
  await db.prepare("INSERT INTO lines (id, unit, status, opened_at) VALUES ('l1', ?, 'open', 101)").bind(id).run();
  await thirdChecked(id);
  const totals = async (at: number) => {
    await publishTotals(db, at);
    return (await readTotals(db, ["pages_known", "lines_waiting", "pages_read_once", "pages_read_twice"])).values;
  };
  const before = await totals(101);
  expect(before).toEqual({ pages_known: 1, lines_waiting: 1, pages_read_once: 1, pages_read_twice: 1 });
  gh.commit({ "pursue/B.yaml": pages("B", "held", 2) });
  await syncRegistry(env, 160, gh.fetch);
  expect(await rows("SELECT text_use FROM units WHERE file = 'pursue/B'"))
    .toEqual([{ text_use: "held" }, { text_use: "held" }]);
  expect(await totals(161)).toEqual(before);
  gh.commit({ "pursue/A.yaml": pages("A", "held") });
  await syncRegistry(env, 220, gh.fetch);
  expect(await totals(221)).toEqual({ pages_known: 0, lines_waiting: 0, pages_read_once: 0, pages_read_twice: 0 });
  expect(await rows("SELECT text_use, document, state, opened_at, changed_at FROM units WHERE id = ?", id)).toEqual([
    { text_use: "held", document: "pursue/A/d002", state: "waiting", opened_at: 100, changed_at: 220 },
  ]);
  expect(await rows("SELECT status FROM lines WHERE unit = ?", id)).toEqual([{ status: "open" }]);
});

it("Editing one page keeps unchanged pages' timestamps", async () => {
  const env = await registryEnv();
  const gh = new FakeGitHub();
  const list = JSON.parse(pages("A", "publish", 2));
  gh.commit({ "uk.yaml": project("draft", "uk"), "uk/A.yaml": JSON.stringify(list) });
  await syncRegistry(env, 100, gh.fetch);
  list.pages[1].text = "held";
  gh.commit({ "uk/A.yaml": JSON.stringify(list) });
  expect(await syncRegistry(env, 160, gh.fetch)).toBe(1);
  expect(await rows("SELECT holder_page, text_use, changed_at FROM units ORDER BY holder_page")).toEqual([
    { holder_page: 1, text_use: "publish", changed_at: 100 },
    { holder_page: 2, text_use: "held", changed_at: 160 },
  ]);
});

it("A Blue Book list is mirrored", async () => {
  const env = await registryEnv();
  const gh = new FakeGitHub();
  const list = blueBookList();
  gh.commit({ "us-bluebook.yaml": project("draft", "us-bluebook"), "us-bluebook/28921348.yaml": JSON.stringify(list) });
  expect(await syncRegistry(env, 100, gh.fetch)).toBe(2);
  expect(await rows("SELECT holder_page, scan_sha256, scan_read_sha256 FROM units ORDER BY holder_page")).toEqual([
    { holder_page: 1, scan_sha256: "b".repeat(64), scan_read_sha256: "c".repeat(64) },
    { holder_page: 2, scan_sha256: "e".repeat(64), scan_read_sha256: "f".repeat(64) },
    { holder_page: 3, scan_sha256: null, scan_read_sha256: null },
  ]);
  const units = await rows("SELECT * FROM units");
  for (const entry of list.pages) {
    for (const unit of units) {
      expect(Object.values(unit)).not.toContain(entry.holder_url);
      if (entry.holder_sha256) expect(Object.values(unit)).not.toContain(entry.holder_sha256);
    }
  }
});

it("Changing only a reading digest updates the unit and its timestamp", async () => {
  const env = await registryEnv();
  const gh = new FakeGitHub();
  const list = blueBookList();
  gh.commit({ "us-bluebook.yaml": project("draft", "us-bluebook"), "us-bluebook/28921348.yaml": JSON.stringify(list) });
  await syncRegistry(env, 100, gh.fetch);
  list.pages[0].read_sha256 = "2".repeat(64);
  gh.commit({ "us-bluebook/28921348.yaml": JSON.stringify(list) });
  expect(await syncRegistry(env, 160, gh.fetch)).toBe(1);
  expect(await rows("SELECT holder_page, scan_sha256, scan_read_sha256, changed_at FROM units ORDER BY holder_page")).toEqual([
    { holder_page: 1, scan_sha256: "b".repeat(64), scan_read_sha256: "2".repeat(64), changed_at: 160 },
    { holder_page: 2, scan_sha256: "e".repeat(64), scan_read_sha256: "f".repeat(64), changed_at: 100 },
    { holder_page: 3, scan_sha256: null, scan_read_sha256: null, changed_at: 100 },
  ]);
});

it("Dropping a reading digest or a shown scan clears the unit's reading digest", async () => {
  const env = await registryEnv();
  const gh = new FakeGitHub();
  const list = blueBookList();
  gh.commit({ "us-bluebook.yaml": project("draft", "us-bluebook"), "us-bluebook/28921348.yaml": JSON.stringify(list) });
  await syncRegistry(env, 100, gh.fetch);
  delete (list.pages[0] as { read_sha256?: string }).read_sha256;
  list.pages[1] = { page: 2, scan: "none", holder_url: list.pages[1].holder_url } as typeof list.pages[1];
  gh.commit({ "us-bluebook/28921348.yaml": JSON.stringify(list) });
  expect(await syncRegistry(env, 160, gh.fetch)).toBe(1);
  expect(await rows("SELECT holder_page, scan_sha256, scan_read_sha256 FROM units WHERE holder_page < 3 ORDER BY holder_page"))
    .toEqual([
      { holder_page: 1, scan_sha256: "b".repeat(64), scan_read_sha256: null },
      { holder_page: 2, scan_sha256: null, scan_read_sha256: null },
    ]);
});

it("Changing only page holder fields leaves units unchanged", async () => {
  const env = await registryEnv();
  const gh = new FakeGitHub();
  const list = blueBookList();
  gh.commit({ "us-bluebook.yaml": project("draft", "us-bluebook"), "us-bluebook/28921348.yaml": JSON.stringify(list) });
  expect(await syncRegistry(env, 100, gh.fetch)).toBe(2);
  const before = await rows("SELECT * FROM units ORDER BY holder_page");
  expect(before).toHaveLength(3);
  list.pages[0].holder_url = "https://catalog.archives.gov/medialive/28921348/revised.jpg";
  list.pages[0].holder_sha256 = "3".repeat(64);
  gh.commit({ "us-bluebook/28921348.yaml": JSON.stringify(list) });
  expect(await syncRegistry(env, 160, gh.fetch)).toBe(1);
  const after = await rows("SELECT * FROM units ORDER BY holder_page");
  expect(after).toEqual(before);
  expect(after.map(unit => unit.changed_at)).toEqual([100, 100, 100]);
  for (const entry of list.pages) {
    for (const unit of after) {
      expect(Object.values(unit)).not.toContain(entry.holder_url);
      if (entry.holder_sha256) expect(Object.values(unit)).not.toContain(entry.holder_sha256);
    }
  }
});

it("A later list cannot reopen a withdrawn page, and an ordinary hold is released", async () => {
  const env = await registryEnv();
  const gh = new FakeGitHub();
  const list = blueBookList();
  gh.commit({ "us-bluebook.yaml": project("draft", "us-bluebook"), "us-bluebook/28921348.yaml": JSON.stringify(list) });
  await syncRegistry(env, 100, gh.fetch);
  const held = { ...list, pages: list.pages.map(({ page, holder_url }) => ({ page, holder_url, scan: "none", text: "held" })), file_sha256: null };
  gh.commit({ "us-bluebook/28921348.yaml": JSON.stringify(held) });
  expect(await syncRegistry(env, 160, gh.fetch)).toBe(1);
  await db.prepare(`INSERT INTO withdrawals (document, revision, scope, pages, date, at, "commit", pr, files, file_yaml_sha256)
    VALUES ('us-bluebook/28921348/d001', 2, 'pages', '["us-bluebook/28921348/p001"]', '2026-12-25', 170, 'c', 1, '{}', 'f')`).run();
  gh.commit({ "us-bluebook/28921348.yaml": JSON.stringify(list) });
  expect(await syncRegistry(env, 220, gh.fetch)).toBe(1);
  expect(await rows("SELECT holder_page, text_use, scan_use, scan_sha256, scan_read_sha256 FROM units WHERE holder_page < 3 ORDER BY holder_page")).toEqual([
    { holder_page: 1, text_use: "held", scan_use: "none", scan_sha256: null, scan_read_sha256: null },
    { holder_page: 2, text_use: "publish", scan_use: "shown", scan_sha256: "e".repeat(64), scan_read_sha256: "f".repeat(64) },
  ]);
});

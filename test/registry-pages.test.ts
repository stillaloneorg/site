import { expect, it } from "vitest";
import { publishTotals, readTotals } from "../src/desk/totals";
import { syncRegistry } from "../src/registry/sync";
import { db, rows, thirdChecked } from "./desk-fixtures";
import { FakeGitHub, pages, project, registryEnv } from "./registry-github-fake";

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

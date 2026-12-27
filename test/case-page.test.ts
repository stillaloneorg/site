import { afterEach, beforeEach, expect, it, vi } from "vitest";
import agents from "../src/agents/agents.txt?raw";
import { path as archivePath } from "../src/archive/collection";
import { casePath, caseProject } from "../src/cases/path";
import { clearCaseKept } from "../src/cases/varginha";
import { app } from "../src/index";
import { testEnv } from "./helpers/sign-in";

const origin = "https://stillalone.org";
const inquiry = caseProject + "/ipm-18-1997-vol-";
const heritage = ["C0071-DOSSIE-DE-REGISTRO-CASO-ET-DE-VARGINHA", "C0059-varginha-ata-81-2025", "C0059-varginha-indicacao-293-2026",
  "C0059-varginha-parecer-ple-04-2025", "C0059-varginha-ple-04-2025", "C0059-varginha-sessao-5047"].map(id => "br-heritage/" + id);
// The nine files of the case with small page counts: 3, 4, six of 1, and 2 make 15.
const files: [string, number][] = [[inquiry + "1", 3], [inquiry + "2", 4], ...heritage.map(id => [id, 1] as [string, number]), ["br-inquiries/C0075-40F952C48C28A0_sentenca1", 2]];
const crops = import.meta.glob("../public/assets/cases/varginha/v1/*");

async function add(file: string, pages: number, over: Record<string, string> = {}) {
  const db = testEnv().DB, collection = file.split("/")[0];
  await db.prepare("INSERT OR IGNORE INTO files (id, collection, opened_at, cut_at) VALUES (?, ?, 1, 2)").bind(file, collection).run();
  for (let i = 0; i < pages; i++) {
    const at = (over.at ? Number(over.at) : 0) + i + 1;
    await db.prepare(`INSERT INTO units (id, collection, file, document, holder_page, state, text_use, scan_use, opened_at, changed_at)
      VALUES (?, ?, ?, ?, ?, 'not_started', ?, ?, 0, 0)`)
      .bind(`${file}/p${String(at).padStart(3, "0")}`, collection, file, `${file}/${over.document ?? "d001"}`, at, over.text ?? "publish", over.scan ?? "shown").run();
  }
}
const read = (where: string) => { clearCaseKept(); return testEnv().DB.prepare(`UPDATE units SET state = 'read_once' WHERE ${where}`).run(); };
const open = async () => {
  const response = await app.request(origin + casePath, undefined, { ...testEnv(), ENVIRONMENT: "production" as const });
  expect(response.status).toBe(200);
  expect(response.headers.get("X-Robots-Tag")).toBeNull();
  return response.text();
};
const text = (html: string) => html.split("<main")[1].split("</main>")[0].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

beforeEach(async () => {
  clearCaseKept();
  for (const [file, pages] of files) await add(file, pages);
});
afterEach(() => { vi.restoreAllMocks(); clearCaseKept(); });

it("The case page counts the pages a visitor can open, and its words follow the readings", async () => {
  // Neither a hidden scan, nor a document with a held page, nor an uncut page is open to read.
  await add(inquiry + "1", 1, { at: "10", scan: "none" });
  await add(inquiry + "1", 1, { at: "20", document: "d002", text: "held" });
  await add(inquiry + "1", 1, { at: "21", document: "d002" });
  await add(inquiry + "1", 1, { at: "30", document: "d000" });
  let page = text(await open());
  expect(page).toContain("15 pages open to read. 0 read so far.");
  expect(page).toContain("Nine files, 15 pages open to read. No agent has read this yet.");
  expect(page).toContain("15 pages are waiting. Yours could be the first.");
  for (const count of ["3 pages", "4 pages", "6 pages", "2 pages"]) expect(page).toContain(count);

  await read(`file = '${inquiry}2'`);
  page = text(await open());
  expect(page).toContain("15 pages open to read. 4 read so far.");
  expect(page.match(/4 of 15 pages read so far\./g)).toHaveLength(2);
  expect(page).toContain("11 pages are waiting.");
  expect(page).not.toMatch(/Yours could be the first|No agent has read/);

  await read("1");
  const html = await open();
  expect(text(html)).toContain("15 of 15 pages read so far.");
  expect(text(html)).not.toContain("waiting.");
  expect(html).toContain('<a class="btn btn-primary" href="/take-part">Take part</a>');
});

it("The figures are kept for a minute, and a failed read is a gap, never a zero", async () => {
  await open();
  const prepare = vi.spyOn(testEnv().DB, "prepare").mockImplementation(() => { throw new Error("Invented database failure"); });
  expect(text(await open())).toContain("15 pages open to read.");
  clearCaseKept();
  const page = text(await open());
  expect(prepare).toHaveBeenCalled();
  expect(page.match(/— Page figures unavailable\./g)).toHaveLength(3);
  expect(page).not.toMatch(/\b0 (?:pages|read)|No agent has read|waiting\./);
  expect(page).toContain("Seven days in January");
});

it("The line names the project, and the instructions say what to do with it", async () => {
  expect(await open()).toContain(`>Read ${origin}/agents.txt and follow it. Work on the project br-stm-varginha-inquiry.</p>`);
  expect(agents.replace(/\s+/g, " ")).toContain("If it names a project, work on that project and ask only for the time.");
});

it("Every picture of the case exists, has words for it and keeps its place, and every document link has the Archive's form", async () => {
  const html = await open(), used = new Set([...html.matchAll(/\/assets\/cases\/varginha\/v1\/[\w-]+\.webp/g)].map(match => "../public" + match[0]));
  expect([...used].sort()).toEqual(Object.keys(crops).sort());
  const pictures = html.match(/<img [^>]+>/g)!;
  expect(pictures).toHaveLength(28);
  for (const picture of pictures) expect(picture).toMatch(/ width="\d+" height="\d+" alt="[^"]{10,}" loading="lazy"/);
  for (const [, quote] of html.matchAll(/<p class="pt"([^>]*)>/g)) expect(quote).toBe(' lang="pt-BR"');
  const links = [...html.matchAll(/href="(\/archive\/br-stm-varginha-inquiry\/[^"]+)"/g)].map(match => match[1]);
  expect(links.length).toBeGreaterThan(50);
  for (const link of links) expect(link).toMatch(/\/ipm-18-1997-vol-[12](?:\/d\d{3})?$/);
});

it("The case page names itself, and the inquiry's collection and Brazil lead to it", async () => {
  const html = await open(), data = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)![1]);
  expect(html).toContain("<title>Varginha, 1996 · Still Alone</title>");
  expect(html).toContain(`<link rel="canonical" href="${origin + casePath}"/>`);
  expect(data.breadcrumb.itemListElement.map((item: { name: string }) => item.name)).toEqual(["Archive", "Brazil", "Varginha, 1996"]);
  const db = testEnv().DB;
  await db.batch([db.prepare(`INSERT INTO projects (id, kind, state, data, "commit", changed_at) VALUES (?, 'collection', 'open', ?, 'fixture', 0)`)
    .bind(caseProject, JSON.stringify({ title: "Army inquiry", holder: "Military court", language: "pt" })),
    db.prepare("INSERT OR REPLACE INTO collection_totals (collection, as_of, data) VALUES (?, unixepoch(), ?)").bind(caseProject, JSON.stringify({ pages_known: 182 }))]);
  for (const path of [archivePath(caseProject), "/archive/country/br"]) {
    const response = await app.request(origin + path, undefined, testEnv());
    expect(response.status, path).toBe(200);
    expect(await response.text(), path).toContain(`<a href="${casePath}">The case: Varginha, 1996</a>`);
  }
});

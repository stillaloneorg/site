import { describe, expect, it } from "vitest";
import { catalogue, kindLabels } from "../src/archive/catalogue";
import { descriptionColumns, readDescription } from "../src/archive/descriptions";
import projects from "../src/archive/projects.json";
import { db, page } from "./desk-fixtures";

describe("migration 0014", () => {
  it("Stores a copy and finds an accented passage without accents", async () => {
    const document = "invented-file/d001";
    await db.prepare(`INSERT INTO copies (document, revision, event, state, claimed_at)
      VALUES (?, 1, 1, 'copying', 20)`).bind(document).run();
    expect(await db.prepare("SELECT * FROM copies WHERE document = ?").bind(document).first()).toEqual({
      document, revision: 1, event: 1, state: "copying", claimed_at: 20, attempts: 1,
      note: null, commit: null, collection: null, country: null, language: null, english: null,
      finished_at: null, excerpt: null, contributors: null, copied_at: null,
      title: null, title_en: null, date: null, issuer: null, tags: null,
    });
    await db.prepare("INSERT INTO passages (text, document, line, lang) VALUES (?, ?, ?, ?)")
      .bind("Operação Prato", document, "p001/l1", "original").run();
    expect((await db.prepare("SELECT text, document, line, lang FROM passages WHERE passages MATCH ?")
      .bind('"operacao"').all()).results).toEqual([
      { text: "Operação Prato", document, line: "p001/l1", lang: "original" },
    ]);
    await page();
    expect(await db.prepare("SELECT scan_page_sha256, scan_small_sha256 FROM units WHERE id = 'p1'").first())
      .toEqual({ scan_page_sha256: null, scan_small_sha256: null });
  });
});

it("The committed catalogue totals match its 56 countries and project mappings resolve", () => {
  expect(catalogue.meta.countries).toBe(56);
  expect(Object.keys(catalogue.countries)).toHaveLength(56);
  for (const tier of ["measured", "stated", "claimed"] as const) {
    expect(catalogue.meta.totals[tier]).toBe(Object.values(catalogue.countries).reduce((sum, country) => sum + country[tier], 0));
  }
  const ids = catalogue.collections.map(c => c.id);
  for (const id of Object.values(projects)) expect(ids).toContain(id);
  expect(kindLabels).toEqual([
    "National archives and presidential libraries", "Universities and museums", "Parliaments and courts",
    "Armed forces and defence ministries", "Space and science agencies", "Regional governments", "Police",
    "Civil aviation", "Intelligence services",
  ]);
});

it("Description columns preserve the five empty places and valid values", () => {
  expect(descriptionColumns).toEqual(["title", "title_en", "date", "issuer", "tags"]);
  const empty = { title: null, title_en: null, date: null, issuer: null, tags: null };
  expect(readDescription(empty)).toEqual(empty);
  const tags = ["date", "place", "organisation", "case", "person"].map(kind => ({ kind, text: "Invented label" }));
  for (const date of ["1977", "1977-10", "1977-10-12"]) {
    const row = { title: "Invented record", title_en: "Invented English title", date, issuer: "Invented office" };
    expect(readDescription({ ...row, tags: JSON.stringify(tags) })).toEqual({ ...row, tags });
  }
});

it("Malformed description dates and tag JSON read as null", () => {
  const empty = { title: null, title_en: null, date: null, issuer: null, tags: null };
  for (const date of ["77", "1977-1", "1977-10-1", "1977-10-12x", "x1977", ""]) {
    expect(readDescription({ ...empty, date }).date).toBeNull();
  }
  for (const tags of ["{", "null", "{}", '[{"kind":"unknown","text":"Invented"}]',
    '[{"kind":"place","text":3}]', "[null]", '[{"kind":"place"}]']) {
    expect(readDescription({ ...empty, tags }).tags).toBeNull();
  }
});

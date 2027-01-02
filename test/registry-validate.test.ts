import { expect, it } from "vitest";
import { validatePageList, validateProject } from "../src/registry/validate";

const projectPath = "projects/br-an.yaml";
const project = `id: br-an
kind: collection
title: Sample collection
holder: Sample archive
language: pt
translation: true
unit: page
state: draft
gate: { criteria: [], thresholds: {} }
test_set:
  sha256: null
  size: 0`;

const listPath = "projects/br-an/A.1.yaml";
const staging = { repository: "stillaloneorg/index-staging" };
const production = { repository: "stillaloneorg/index" };
const list = `file: A.1
holder_url: https://example.org/A.1
file_sha256: ${"a".repeat(64)}
page_count: 1
scan: holder_link
text: publish
pages:
  - page: 1`;

const blueBookPath = "projects/us-bluebook/28921348.yaml";
const blueBook = `file: "28921348"
holder_url: https://catalog.archives.gov/id/28921348
file_sha256: ${"a".repeat(64)}
page_count: 3
scan: shown
text: publish
pages:
  - page: 1
    sha256: ${"b".repeat(64)}
    read_sha256: ${"c".repeat(64)}
    holder_url: https://catalog.archives.gov/medialive/28921348/0001.jpg
    holder_sha256: ${"d".repeat(64)}
  - page: 2
    scan: shown
    sha256: ${"e".repeat(64)}
    read_sha256: ${"f".repeat(64)}
    holder_url: https://catalog.archives.gov/medialive/28921348/0002.jpg
    holder_sha256: "${"1".repeat(64)}"
  - page: 3
    scan: none
    text: held
    holder_url: https://catalog.archives.gov/medialive/28921348/0003.jpg`;

it("A valid collection file passes", () => {
  expect(validateProject(projectPath, project, null)).toMatchObject({
    ok: true, value: { id: "br-an", state: "draft" },
  });
});

it("A jump from draft to open fails", () => {
  const previous = validateProject(projectPath, project, null);
  if (!previous.ok) throw new Error(previous.error);
  expect(validateProject(projectPath, project.replace("state: draft", "state: open"), previous.value))
    .toMatchObject({ ok: false, error: expect.stringContaining("draft -> open") });
});

it("A file with an answers field fails", () => {
  expect(validateProject(projectPath, project + "\n  answers: []", null))
    .toMatchObject({ ok: false, error: expect.stringContaining("test_set.answers") });
});

it("A typo in a holder page number is refused", () => {
  const typo = list.replace("page_count: 1", "page_count: 20").replace("page: 1", "page: 21");
  expect(validatePageList(listPath, typo, null, true, staging))
    .toMatchObject({ ok: false, error: expect.stringContaining("page 21") });
});

it("A holder URL must start with http:// or https://", () => {
  expect(validatePageList(listPath, list.replace("https://", "ftp://"), null, true, staging))
    .toMatchObject({ ok: false, error: expect.stringContaining("holder_url must start with http:// or https://") });
  expect(validatePageList(listPath, list.replace("https://", "http://"), null, true, staging).ok).toBe(true);
});

it("A production br-an list uses holder links while the verdict is FIX", () => {
  expect(validatePageList(listPath, list, null, true, production).ok).toBe(true);
  const shown = list + `\n    scan: shown\n    sha256: ${"b".repeat(64)}`;
  expect(validatePageList(listPath, shown, null, true, production))
    .toMatchObject({ ok: false, error: expect.stringMatching(/page 1.*scan.*shown/) });
  expect(validatePageList(listPath, shown, null, true, staging).ok).toBe(true);
});

it("A page the holder answered 404 for", () => {
  expect(validatePageList(blueBookPath, blueBook, null, true, production)).toMatchObject({
    ok: true, value: { file: "28921348", pages: [
      { page: 1, read_sha256: "c".repeat(64), holder_sha256: "d".repeat(64) },
      { page: 2, read_sha256: "f".repeat(64), holder_sha256: "1".repeat(64) },
      { page: 3, scan: "none", text: "held", holder_url: "https://catalog.archives.gov/medialive/28921348/0003.jpg" },
    ] },
  });
});

it("A numeric file identifier must be a quoted YAML string", () => {
  expect(validatePageList(blueBookPath, blueBook.replace('file: "28921348"', "file: 28921348"), null, true, production))
    .toMatchObject({ ok: false, error: "file must match the file name: 28921348" });
  expect(validatePageList(blueBookPath, blueBook, null, true, production).ok).toBe(true);
});

it("A read copy on a link-only page is refused", () => {
  expect(validatePageList(listPath, list + `\n    read_sha256: ${"c".repeat(64)}`, null, true, staging))
    .toMatchObject({ ok: false, error: "page 1 read_sha256 is only allowed when its scan is shown" });
});

it("A read copy on a page with no scan is refused", () => {
  expect(validatePageList(blueBookPath, blueBook + `\n    read_sha256: ${"c".repeat(64)}`, null, true, production))
    .toMatchObject({ ok: false, error: "page 3 read_sha256 is only allowed when its scan is shown" });
});

it("A plain address is refused", () => {
  const plain = blueBook.replace("https://catalog.archives.gov/medialive/28921348/0001.jpg", "http://catalog.archives.gov/x");
  expect(validatePageList(blueBookPath, plain, null, true, production))
    .toMatchObject({ ok: false, error: "page 1 page holder address must start with https://" });
});

it("A page holder address with credentials is refused", () => {
  for (const address of ["https://user@catalog.archives.gov/x", "https://:password@catalog.archives.gov/x"]) {
    const credentials = blueBook.replace("https://catalog.archives.gov/medialive/28921348/0001.jpg", address);
    expect(validatePageList(blueBookPath, credentials, null, true, production))
      .toMatchObject({ ok: false, error: "page 1 page holder address must have no user name or password" });
  }
});

it("A malformed page holder address is refused", () => {
  const malformed = blueBook.replace("https://catalog.archives.gov/medialive/28921348/0001.jpg", "https://[invalid");
  expect(validatePageList(blueBookPath, malformed, null, true, production))
    .toMatchObject({ ok: false, error: "page 1 page holder address must be a valid URL" });
  expect(validatePageList(listPath, list + "\n    holder_url: 123", null, true, staging))
    .toMatchObject({ ok: false, error: "page 1 page holder address must start with https://" });
});

it("A holder digest needs a page holder address", () => {
  expect(validatePageList(listPath, list + `\n    holder_sha256: ${"d".repeat(64)}`, null, true, staging))
    .toMatchObject({ ok: false, error: "page 1 holder_sha256 needs a page holder address" });
});

it("A malformed reading or holder digest is refused", () => {
  for (const [field, digest] of [["read_sha256", "c"], ["holder_sha256", "d"]]) {
    for (const malformed of [digest.repeat(63), digest.toUpperCase().repeat(64), "g".repeat(64), "123"]) {
      const invalid = blueBook.replace(`${field}: ${digest.repeat(64)}`, `${field}: ${malformed}`);
      expect(validatePageList(blueBookPath, invalid, null, true, production))
        .toMatchObject({ ok: false, error: `page 1 ${field} must be 64 lowercase hex characters` });
    }
  }
});

it("Display fingerprints are accepted on effectively shown pages", () => {
  const digests = `\n    page_sha256: ${"c".repeat(64)}\n    small_sha256: ${"d".repeat(64)}`;
  for (const shown of [list.replace("scan: holder_link", "scan: shown"), list + "\n    scan: shown"]) {
    expect(validatePageList(listPath, shown + `\n    sha256: ${"b".repeat(64)}` + digests, null, true, staging))
      .toMatchObject({ ok: true, value: { pages: [{ page_sha256: "c".repeat(64), small_sha256: "d".repeat(64) }] } });
  }
});

it("Display fingerprints are refused on holder-link and none pages", () => {
  for (const scan of ["holder_link", "none"]) {
    for (const field of ["page_sha256", "small_sha256"]) {
      for (const hidden of [list.replace("scan: holder_link", `scan: ${scan}`),
        list.replace("scan: holder_link", "scan: shown") + `\n    scan: ${scan}`]) {
        expect(validatePageList(listPath, hidden + `\n    ${field}: ${"c".repeat(64)}`, null, true, staging))
          .toEqual({ ok: false, error: `page 1 ${field} is only allowed when its scan is shown` });
      }
    }
  }
});

it("A page with holder fields still refuses an unknown field", () => {
  expect(validatePageList(blueBookPath, blueBook, null, true, production).ok).toBe(true);
  expect(validatePageList(blueBookPath, blueBook + "\n    extra: true", null, true, production))
    .toMatchObject({ ok: false, error: "unknown field pages[2].extra" });
});

it("Malformed display fingerprints are refused", () => {
  for (const field of ["page_sha256", "small_sha256"]) {
    for (const bad of ["A".repeat(64), "g".repeat(64), "a".repeat(63), "a".repeat(65), null, 12]) {
      const shown = list + `\n    scan: shown\n    sha256: ${"b".repeat(64)}`;
      const entries = { page_sha256: "c".repeat(64), small_sha256: "d".repeat(64), [field]: bad };
      expect(validatePageList(listPath, shown + Object.entries(entries)
        .map(([key, value]) => `\n    ${key}: ${JSON.stringify(value)}`).join(""), null, true, staging))
        .toEqual({ ok: false, error: `page 1 ${field} must be 64 lowercase hex characters` });
    }
  }
});

it("Display fingerprints must be present together", () => {
  for (const field of ["page_sha256", "small_sha256"]) {
    const shown = list + `\n    scan: shown\n    sha256: ${"b".repeat(64)}\n    ${field}: ${"c".repeat(64)}`;
    expect(validatePageList(listPath, shown, null, true, staging))
      .toEqual({ ok: false, error: "page 1 needs both page_sha256 and small_sha256" });
  }
});

it("a project file may carry a credit, never an empty one", () => {
  const withCredit = (credit: string) => validateProject(projectPath, project.replace("language: pt", `credit: ${credit}\nlanguage: pt`), null);
  expect(withCredit('"Courtesy of Sample society, https://example.org"')).toMatchObject({ ok: true, value: { credit: "Courtesy of Sample society, https://example.org" } });
  for (const bad of ['""', "[a]", "7"]) expect(JSON.stringify(withCredit(bad)), bad).toContain("credit must be a non-empty string");
});

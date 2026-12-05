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

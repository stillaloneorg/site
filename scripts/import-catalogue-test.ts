import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { buildCatalogue } from "./import-catalogue.ts";

const fixture = new URL("../test/fixtures/catalogue.json", import.meta.url);
const sourceBytes = readFileSync(fixture);
const source = () => JSON.parse(sourceBytes.toString());
const build = (input = source()) => JSON.parse(buildCatalogue(Buffer.from(JSON.stringify(input))));

test("Only primaries survive and route figures add zero", () => {
  const data = build();
  assert.equal(data.meta.primaries, 10);
  assert.deepEqual(data.collections.map((c: { id: string }) => c.id),
    ["C0001", "C0002", "C0003", "C0005", "C0006", "C0007", "C0008", "C0009", "C0010", "C0047"]);
  const input = source();
  for (const c of input.collections.filter((c: { role: string }) => c.role !== "primary")) {
    c.size.pages.measured.value = 0;
  }
  assert.deepEqual(build(input).meta.totals, data.meta.totals);
});

test("Rollups take the larger own or child sum except own-only parents", () => {
  const data = build();
  assert.deepEqual(data.countries.BR, { name: "Brazil", collections: 7, measured: 40, stated: 12, claimed: 50 });
  assert.deepEqual(data.countries.US, { name: "United States", collections: 2, measured: 90, stated: 80, claimed: 7 });
});

test("Excluded figures remain visible but excluded collections add zero", () => {
  const data = build();
  const excluded = data.collections.find((c: { id: string }) => c.id === "C0008");
  assert.deepEqual(excluded.pages.measured, { value: 999, as_written: "about 999 pages" });
  assert.equal(excluded.pages.stated, null);
  const input = source();
  input.collections.find((c: { id: string }) => c.id === "C0010").size.pages.measured.value = 0;
  assert.deepEqual(build(input).meta.totals, data.meta.totals);
  assert.deepEqual(data.meta.totals, { measured: 137, stated: 101, claimed: 70 });
});

test("Tiers stay separate and International bodies have their own country", () => {
  const data = build();
  assert.deepEqual(data.meta.totals, { measured: 137, stated: 101, claimed: 70 });
  assert.equal(data.meta.countries, 3);
  assert.deepEqual(Object.keys(data.countries), ["BR", "INT", "US"]);
  assert.deepEqual(data.countries.INT, { name: "International bodies", collections: 1, measured: 7, stated: 9, claimed: 13 });
});

test("Landing addresses require HTTPS without credentials and names lose one asterisk pair", () => {
  const input = source();
  const row = input.collections[0];
  for (const landing of ["http://example.invalid", "https://name@example.invalid", "https://:pass@example.invalid", "bad", null]) {
    row.addresses.landing = landing;
    assert.equal(build(input).collections[0].landing, null);
  }
  row.addresses.landing = "https://example.invalid/catalogue";
  assert.equal(build(input).collections[0].landing, row.addresses.landing);
  assert.equal(build(input).collections[0].original, "Invented papers");
  row.name.original = "**Invented papers**";
  assert.equal(build(input).collections[0].original, "*Invented papers*");
});

test("Holder kinds use the nine drawn labels and omit unnamed kinds", () => {
  const mappings = [
    ["national archive or presidential library", "National archives and presidential libraries"],
    ["university or museum (donated papers)", "Universities and museums"],
    ["parliament or court", "Parliaments and courts"],
    ["armed forces or defence ministry", "Armed forces and defence ministries"],
    ["space or science agency", "Space and science agencies"],
    ["subnational government", "Regional governments"],
    ["police or gendarmerie", "Police"],
    ["civil aviation", "Civil aviation"],
    ["intelligence or security", "Intelligence services"],
    ["other or unknown", null], ["international body", null],
  ];
  for (const [kind, label] of mappings) {
    const input = source();
    input.collections[0].kind_of_holder = kind;
    assert.equal(build(input).collections[0].kind, label);
  }
});

test("Unknown country codes stop the import", () => {
  const input = source();
  input.collections[0].country = "ZZ";
  assert.throws(() => build(input), /Unknown country code: ZZ/);
});

test("A primary count mismatch stops the import", () => {
  const input = source();
  input.meta.primaries++;
  assert.throws(() => build(input), /Primary count mismatch/);
});

test("Every tier rejects negative, nonnumeric and nonfinite figures even on routes", () => {
  for (const tier of ["measured", "stated_by_holder", "claimed_by_others"]) {
    for (const value of [-1, "9", false]) {
      const input = source();
      input.collections.at(-1).size.pages[tier] = { value, as_written: "invalid", counts_under_rule: false };
      assert.throws(() => build(input), /Invalid page figure/);
    }
    const input = source();
    input.collections.at(-1).size.pages[tier] = { value: "overflow", as_written: "invalid", counts_under_rule: false };
    assert.throws(() => buildCatalogue(Buffer.from(JSON.stringify(input).replace('"overflow"', "1e400"))), /Invalid page figure/);
  }
});

test("The release date and the hash of the exact source bytes are recorded", () => {
  const data = JSON.parse(buildCatalogue(sourceBytes));
  assert.equal(data.meta.made, "2026-11-29");
  assert.equal(data.meta.source_sha256, createHash("sha256").update(sourceBytes).digest("hex"));
  const padded = JSON.parse(buildCatalogue(Buffer.concat([sourceBytes, Buffer.from("\n")])));
  assert.notEqual(padded.meta.source_sha256, data.meta.source_sha256);
  assert.deepEqual(padded.collections, data.collections);
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { acceptance, pointsPerUnit } from "../src/desk/accept";
import {
  descriptionFile, descriptionKeys, factsSentence, settleDescription, siteOrigin,
  textCheck, titleFor, validDescription, type Description, type SettledDescription,
} from "../src/desk/describe";
import { topTier, topTierModels } from "../src/science/rule";
import { copyDocuments } from "../src/archive/copies";
import { readDescription } from "../src/archive/descriptions";
import { db } from "./desk-fixtures";
import { FakeArchive } from "./archive-github-fake";
import { registryEnv } from "./registry-github-fake";
import { device } from "./helpers/sign-in";

const document = "invented/notes/d001";
const namedCases = ["Socorro (1964)", "Socorro (1964) bis", "Invented Lake (1960)"];
const keys = ["printed_title", "doc_type", "doc_date", "issuer", "named_case", "sightings", "sightings_count",
  "event_date", "place", "region", "country", "conclusion", "conclusion_words", "summary"];

function description(values: Partial<Description> = {}): Description {
  return {
    printed_title: "", doc_type: "", doc_date: "", issuer: "", named_case: "", sightings: "", sightings_count: null,
    event_date: "", place: "", region: "", country: "", conclusion: "", conclusion_words: "", summary: "", ...values,
  };
}

function input(a: Partial<Description> = {}, b: Partial<Description> = a, check?: Partial<Description> | null,
  original = "Invented Office. Lake Town. Report of lights.", english: string | null = null) {
  return { a: description(a), b: description(b), check: check == null ? check : description(check),
    original, english, document, namedCases };
}

function settled(value: ReturnType<typeof settleDescription>): SettledDescription {
  expect(value).not.toHaveProperty("waiting");
  if ("waiting" in value) throw new Error("Unexpected waiting description");
  return value;
}

describe("document descriptions: pure rules", () => {
  it("A description with an extra key is kept without it", () => {
    const raw = { ...description({ doc_type: "report" }), _note: "ignored" };
    expect(descriptionKeys).toEqual(keys);
    expect(validDescription(raw)).toEqual(description({ doc_type: "report" }));
    expect(Object.keys(validDescription(raw)!)).toEqual(keys);
  });

  it("A malformed description writes nothing", () => {
    for (const value of [null, [], "text", 3, new Date(0), Object.create({ doc_type: "report" }),
      { doc_type: 3 }, { summary: "a".repeat(1001) }, { issuer: null }, { doc_type: undefined }]) {
      expect(validDescription(value)).toBeNull();
    }
    for (const count of [0, 10000, 2.5, "3", NaN, Infinity]) {
      expect(validDescription({ sightings_count: count })).toBeNull();
    }
    expect(validDescription({ summary: "😀".repeat(500), sightings_count: 9999 }))
      .toEqual(description({ summary: "😀".repeat(500), sightings_count: 9999 }));
    expect(validDescription({ summary: "😀".repeat(500) + "a" })).toBeNull();
    expect(validDescription({ sightings_count: 1 })).toEqual(description({ sightings_count: 1 }));
    expect(validDescription({ sightings_count: null })).toEqual(description());
  });

  it("missing keys are empty and out-of-form strings are kept at the send", () => {
    expect(validDescription({})).toEqual(description());
    expect(validDescription({ doc_type: " reportx ", doc_date: "yesterday", country: "br", region: "Mississippi" }))
      .toEqual(description({ doc_type: " reportx ", doc_date: "yesterday", country: "br", region: "Mississippi" }));
    expect(validDescription(Object.assign(Object.create(null), { sightings_count: 2 })))
      .toEqual(description({ sightings_count: 2 }));
  });

  it("Agreed fields settle with no extra job", () => {
    const result = settled(settleDescription(input({ doc_type: " report ", doc_date: " 1960 ", sightings: "one",
      event_date: "1960-12", region: "US-MS", country: "US", conclusion: "open" })));
    expect(result.facts).toEqual({ doc_type: "report", doc_date: "1960", named_case: "", sightings: "one",
      event_date: "1960-12", region: "US-MS", country: "US", conclusion: "open" });
    const invalid = settled(settleDescription(input({ doc_type: "REPORT", doc_date: "1960-1", named_case: "Outside",
      sightings: "ONE", event_date: "1960-12-1", region: "Mississippi", country: "usa", conclusion: "unknown" })));
    expect(Object.values(invalid.facts)).toEqual(Array(8).fill(""));
    expect(settled(settleDescription(input({ sightings: "one", region: "Mississippi" }))).facts.region).toBe("");
    expect(settled(settleDescription(input({ named_case: "Outside" }, {}))).facts.named_case).toBe("");
  });

  it("The coarser date settles", () => {
    const a = { doc_date: "1960-12", sightings: "one", event_date: "1960" };
    const b = { doc_date: "1960-12-06", sightings: "one", event_date: "1960-11-30" };
    for (const [first, second] of [[a, b], [b, a]]) {
      expect(settled(settleDescription(input(first, second))).facts)
        .toMatchObject({ doc_date: "1960-12", event_date: "1960" });
    }
    expect(settleDescription(input({ doc_date: "1960-1" }, { doc_date: "1960-12" }))).toEqual({ waiting: true });
  });

  it("only dates use the prefix rule", () => {
    expect(settleDescription(input({ named_case: namedCases[0] }, { named_case: namedCases[1] })))
      .toEqual({ waiting: true });
    const result = settled(settleDescription(input({ named_case: namedCases[0] }, { named_case: "" },
      { named_case: namedCases[1] })));
    expect(result.facts.named_case).toBe("");
  });

  it("a sightings split without a check waits", () => {
    expect(settleDescription(input({ sightings: "one" }, { sightings: "several" }))).toEqual({ waiting: true });
  });

  it("a sightings split takes dependent fields only from the reader who said one", () => {
    const one = { sightings: "one", event_date: "1960-12-06", region: "US-MS", country: "US", conclusion: "open",
      place: " Lake Town ", conclusion_words: "lights" };
    const several = { sightings: "several", event_date: "1960-11", region: "US-FL", country: "BR",
      conclusion: "aircraft", sightings_count: 3 };
    expect(settleDescription(input(one, several))).toEqual({ waiting: true });
    for (const [a, b] of [[one, several], [several, one]]) {
      const result = settled(settleDescription(input(a, b, { ...one, event_date: "1960-12", region: "US-FL", country: "BR" })));
      expect(result.facts).toMatchObject({ sightings: "one", event_date: "1960-12", region: "", country: "", conclusion: "open" });
      expect(result.printed).toMatchObject({ place: "Lake Town", conclusion_words: "lights", sightings_count: null });
    }
    const result = settled(settleDescription(input(one, several, several, "Lake Town lights 3")));
    expect(result.facts).toMatchObject({ sightings: "several", event_date: "", region: "", country: "", conclusion: "" });
    expect(result.printed).toMatchObject({ place: "", conclusion_words: "", sightings_count: 3 });
  });

  it("dependent fields are not disputed for several, none or empty sightings", () => {
    for (const sightings of ["several", "none", ""]) {
      const result = settled(settleDescription(input({ sightings, event_date: "1960", region: "US-MS", country: "US", conclusion: "open" },
        { sightings, event_date: "1961", region: "US-FL", country: "BR", conclusion: "aircraft" })));
      expect(result.facts).toMatchObject({ sightings, event_date: "", region: "", country: "", conclusion: "" });
    }
  });

  it("A summary that fails the check is replaced by the other reader's", () => {
    const result = settled(settleDescription(input({ summary: "UFO appeared." },
      { summary: "UNIDENTIFIED FLYING OBJECTS appeared." }, null, "UNIDENTIFIED FLYING OBJECTS appeared.")));
    expect(result).toMatchObject({ summary: "UNIDENTIFIED FLYING OBJECTS appeared.", summarySource: "r2",
      checks: { r1: "failed", r2: "passed" } });
  });

  it("A summary is checked against the English", () => {
    const result = settled(settleDescription(input({ summary: "Air Force recebeu o relato." },
      { summary: "Recebeu o relato." }, null, "Recebeu o relato.", "Air Force received the report.")));
    expect(result).toMatchObject({ summary: "Air Force recebeu o relato.", summarySource: "r1",
      checks: { r1: "passed", r2: "passed" } });
  });

  it("The check settles a split with one reader", () => {
    const a = { sightings: "one", conclusion: "astronomical", event_date: "1960-12-06" };
    const b = { sightings: "one", conclusion: "not_stated", event_date: "1960-11-30" };
    expect(settleDescription(input(a, b))).toEqual({ waiting: true });
    expect(settled(settleDescription(input(a, b, { ...a, event_date: "1960-12" }))).facts)
      .toMatchObject({ conclusion: "astronomical", event_date: "1960-12" });
    expect(settled(settleDescription(input(a, b, { ...b, event_date: "1960-11-30" }))).facts)
      .toMatchObject({ conclusion: "not_stated", event_date: "1960-11-30" });
    expect(settled(settleDescription(input({ doc_date: "1960" }, { doc_date: "1961" }, { doc_date: "1961-02" }))).facts.doc_date)
      .toBe("1961");
  });

  it("A check that agrees with neither leaves the field empty", () => {
    const result = settled(settleDescription(input({ sightings: "one", event_date: "1960-12-06", doc_type: "letter" },
      { sightings: "one", event_date: "1960-12-05", doc_type: "message" },
      { sightings: "one", event_date: "1960-11-30", doc_type: "report" })));
    expect(result.facts).toMatchObject({ event_date: "", doc_type: "" });
  });

  it("An agreed named case is linked with no check", () => {
    const result = settled(settleDescription(input({ named_case: namedCases[0] })));
    expect(result.facts.named_case).toBe(namedCases[0]);
    expect(result.tags).toContain(namedCases[0]);
    expect(result.chips).toContainEqual({ kind: "case", text: namedCases[0] });
  });

  it("A split named case goes to the check", () => {
    const a = { named_case: namedCases[0] };
    expect(settleDescription(input(a, {}, null))).toEqual({ waiting: true });
    expect(settled(settleDescription(input(a, {}, a))).facts.named_case).toBe(namedCases[0]);
    const neither = settled(settleDescription(input(a, {}, { named_case: namedCases[2] })));
    expect(neither.facts.named_case).toBe("");
    expect(neither.chips).toEqual([]);
  });

  it("A dependent field is not taken from a check that said several", () => {
    const result = settled(settleDescription(input({ sightings: "one", event_date: "1960-12-06", country: "US" },
      { sightings: "one", event_date: "1960-12-05", country: "US" },
      { sightings: "several", event_date: "1960-12-06", country: "BR" })));
    expect(result.facts).toMatchObject({ sightings: "one", event_date: "", country: "US" });
  });

  it("as-printed fields choose A, then B, only when found in the original", () => {
    const a = { printed_title: "  Report OF lights  ", issuer: "Missing Office", place: "Lake Town", conclusion_words: "glowing", sightings: "one" };
    const b = { printed_title: "Lake Town", issuer: "Invented Office", place: "Other Town", conclusion_words: "lights", sightings: "one" };
    const result = settled(settleDescription(input(a, b, null, "report of\nLIGHTS. Invented\tOffice. Lake Town. Other Town.")));
    expect(result.printed).toEqual({ printed_title: "Report OF lights", issuer: "Invented Office", place: "Lake Town",
      conclusion_words: "lights", sightings_count: null });
    const absent = settled(settleDescription(input(a, b, null, "nothing")));
    expect(absent.printed).toEqual({ printed_title: "", issuer: "", place: "", conclusion_words: "", sightings_count: null });
    const translated = settled(settleDescription(input(a, b, null, "nothing", "Report of lights. Invented Office. Lake Town.")));
    expect(translated.printed).toEqual(absent.printed);
  });

  it("a printed count is a whole original-text number and only for several", () => {
    const a = { sightings: "several", sightings_count: 3 };
    const b = { sightings: "several", sightings_count: 4 };
    expect(settled(settleDescription(input(a, b, null, "13 04"))).printed.sightings_count).toBe(4);
    expect(settled(settleDescription(input(a, b, null, "03 4"))).printed.sightings_count).toBe(3);
    expect(settled(settleDescription(input(a, b, null, "13 14"))).printed.sightings_count).toBeNull();
    for (const sightings of ["one", "none", ""]) {
      expect(settled(settleDescription(input({ ...a, sightings }, { ...b, sightings }, null, "3 4"))).printed.sightings_count).toBeNull();
    }
  });

  it("A place only one reader gave stays out of the title", () => {
    const shared = { sightings: "one", region: "US-MS", country: "US", doc_type: "message", doc_date: "1957" };
    const result = settled(settleDescription(input({ ...shared, place: "Greenwood, Miss." },
      { ...shared, place: "Tchula, Greenwood and Greenville, Miss." }, null,
      "Greenwood, Miss. Tchula, Greenwood and Greenville, Miss.")));
    expect(result.title).toBe("Message on a sighting in Mississippi, United States, 1957");
    expect(result.factsSentence).toBe("A message, written 1957, about one sighting.");
    expect(result.printed.place).toBe("Greenwood, Miss.");
  });

  it("A named case leads the title", () => {
    const facts = settled(settleDescription(input({ named_case: namedCases[0], doc_type: "report", doc_date: "1964-04-27" }))).facts;
    expect(titleFor(facts, "Lake Town", "Invented Office", document)).toBe("Socorro (1964): report, 1964-04-27");
    expect(titleFor({ ...facts, doc_type: "press", doc_date: "" }, "", "", document)).toBe("Socorro (1964): press cutting");
    expect(titleFor({ ...facts, doc_type: "cover", doc_date: "" }, "", "", document)).toBe("Socorro (1964): cover sheet");
  });

  it("The place is not repeated", () => {
    const result = settled(settleDescription(input({ sightings: "one", place: "Lake City, Florida", region: "US-FL",
      country: "US", doc_type: "letter", doc_date: "1966-03" },
    { sightings: "one", place: " lake CITY,  Florida ", region: "US-FL", country: "US", doc_type: "letter", doc_date: "1966-03" },
    null, "Lake City, Florida")));
    expect(result.title).toBe("Letter on a sighting at Lake City, Florida, United States, 1966-03");
    expect(titleFor(result.facts, "Lake City, Florida, United States", "", document))
      .toBe("Letter on a sighting at Lake City, Florida, United States, 1966-03");
  });

  it("issuer and fallback title rules omit absent dates and never use event dates", () => {
    const shared = { doc_type: "report", doc_date: "1960", issuer: "Invented Office", event_date: "1959-11-30", sightings: "one" };
    const result = settled(settleDescription(input(shared, { ...shared, issuer: " invented  OFFICE " })));
    expect(result.title).toBe("Report from Invented Office, 1960");
    expect(titleFor({ ...result.facts, doc_date: "" }, "", "Invented Office", document)).toBe("Report from Invented Office");
    const disagree = settled(settleDescription(input(shared, { ...shared, issuer: "Other Office" })));
    expect(disagree.title).toBe("Report, 1960 (invented/notes/d001)");
    expect(disagree.factsSentence).not.toContain("from");
    expect(settled(settleDescription(input(shared, shared, null, "nothing"))).title).toBe(disagree.title);
    expect(titleFor({ ...result.facts, doc_date: "" }, "", "", "invented/other/d001")).toBe("Report (invented/other/d001)");
  });

  it("type labels and the facts-sentence example match D-6", () => {
    const facts = settled(settleDescription(input({ doc_type: "letter", doc_date: "1966-03", sightings: "one",
      event_date: "1966-02-27", conclusion: "astronomical" }))).facts;
    expect(factsSentence(facts, "Lake City, Florida", "Headquarters, 4602d Air Intelligence Service Squadron"))
      .toBe("A letter from Headquarters, 4602d Air Intelligence Service Squadron, written 1966-03, about one sighting at Lake City, Florida on 1966-02-27. Verdict: astronomical.");
    for (const [doc_type, label] of Object.entries({ letter: "Letter", message: "Message", report: "Report", form: "Form",
      statement: "Statement", press: "Press cutting", list: "List", image: "Image", cover: "Cover sheet", other: "Document", "": "Document" })) {
      const values = { ...facts, doc_type, doc_date: "", sightings: "", conclusion: "" };
      expect(titleFor(values, "", "", document)).toBe(`${label} (${document})`);
      expect(factsSentence(values, "", "")).toBe(`${doc_type === "image" ? "An" : "A"} ${label.toLowerCase()}.`);
    }
    for (const [sightings, clause] of [["several", ", about several sightings"], ["none", ", about no sighting"], ["", ""]]) {
      expect(factsSentence({ ...facts, doc_date: "", sightings, conclusion: "not_stated" }, "", "")).toBe(`A letter${clause}.`);
    }
    for (const [conclusion, label] of Object.entries({ unidentified: "unidentified", astronomical: "astronomical", aircraft: "aircraft",
      balloon: "balloon", other_explained: "other explained cause", insufficient_data: "insufficient data", open: "still open" })) {
      expect(factsSentence({ ...facts, conclusion }, "", "")).toContain(` Verdict: ${label}.`);
    }
  });

  it("tags and chips use their separate fixed orders and never a person", () => {
    const values = { doc_type: "report", doc_date: "1960", named_case: namedCases[2], sightings: "one", event_date: "1959-12",
      place: "Lake Town", issuer: "Invented Office", region: "US-MS", country: "US", conclusion: "other_explained" };
    const result = settled(settleDescription(input(values)));
    expect(result.tags).toEqual(["Report", namedCases[2], "Mississippi", "United States", "other explained cause"]);
    expect(result.chips).toEqual([{ kind: "place", text: "Lake Town" }, { kind: "date", text: "1959-12" },
      { kind: "organisation", text: "Invented Office" }, { kind: "case", text: namedCases[2] }]);
    const empty = settled(settleDescription(input()));
    expect(empty.tags).toEqual(["Document"]);
    expect(empty.chips).toEqual([]);
  });

  it("country names come from Intl.DisplayNames in the Workers pool and regions are US only", () => {
    const facts = settled(settleDescription(input({ sightings: "one", doc_type: "report", country: "US" }))).facts;
    expect(new Intl.DisplayNames(["en"], { type: "region" }).of("US")).toBe("United States");
    expect(new Intl.DisplayNames(["en"], { type: "region" }).of("BR")).toBe("Brazil");
    expect(titleFor(facts, "", "", document)).toBe("Report on a sighting in United States");
    expect(titleFor({ ...facts, country: "BR", region: "BR-PA" }, "", "", document)).toBe("Report on a sighting in Brazil");
    expect(titleFor({ ...facts, country: "", region: "BR-PA" }, "", "", document)).toBe(`Report (${document})`);
    for (const [region, label] of [["US-DC", "District of Columbia"], ["US-AS", "American Samoa"], ["US-GU", "Guam"],
      ["US-MP", "Northern Mariana Islands"], ["US-PR", "Puerto Rico"], ["US-UM", "United States Minor Outlying Islands"], ["US-VI", "Virgin Islands"]]) {
      expect(titleFor({ ...facts, country: "", region }, "", "", document)).toBe(`Report on a sighting in ${label}`);
    }
  });

  it("country-name fallbacks cover missing Intl data and leave unknown codes out", () => {
    const facts = settled(settleDescription(input({ sightings: "one", doc_type: "report" }))).facts;
    const fallback = { US: "United States", BR: "Brazil", GB: "United Kingdom", FR: "France", CA: "Canada", AU: "Australia",
      AR: "Argentina", CL: "Chile", MX: "Mexico", UY: "Uruguay", PE: "Peru" };
    const display = vi.spyOn(Intl.DisplayNames.prototype, "of");
    try {
      for (const unavailable of [(code: string) => code, () => { throw new Error("No region data"); }]) {
        display.mockImplementation(unavailable);
        for (const [country, label] of Object.entries(fallback)) {
          expect(titleFor({ ...facts, country }, "", "", document)).toBe(`Report on a sighting in ${label}`);
        }
        expect(titleFor({ ...facts, country: "ZZ" }, "", "", document)).toBe(`Report (${document})`);
      }
    } finally { display.mockRestore(); }
  });

  it("text checks reject blank, overlong and missing sentence-first words", () => {
    expect(textCheck(" \n\t", ["anything"])).toBe(false);
    expect(textCheck("a".repeat(251), ["a".repeat(251)])).toBe(false);
    expect(textCheck("a".repeat(250), [])).toBe(true);
    expect(textCheck("Absent lights.", ["lights"])).toBe(false);
    expect(textCheck("Lights. Absent.", ["Lights"])).toBe(false);
    const result = settled(settleDescription(input({ summary: " " }, { summary: "" })));
    expect(result).toMatchObject({ summarySource: "facts", summary: "A document.", checks: { r1: "failed", r2: "failed" } });
  });

  it("text checks use Unicode whole words and whole numbers", () => {
    expect(textCheck("Évora O’Vale North-West A2", ["évora o’vale north-west a2"])).toBe(true);
    expect(textCheck("Évora", ["XÉvorax"])).toBe(false);
    expect(textCheck("Air", ["aircraft"])).toBe(false);
    expect(textCheck("Air", ["air"])).toBe(true);
    expect(textCheck("3 12.5 1,200 1/2 1½ 1½2", ["3; 12.5; 1,200; 1/2; 1½; 1½2"])).toBe(true);
    expect(textCheck("3", ["13 30"])).toBe(false);
    expect(textCheck("12.5", ["112.5 12.50"])).toBe(false);
    expect(textCheck("Force", ["Air FORCE"])).toBe(true);
  });

  it("a private name present only in the original reaches no generated description header", () => {
    const original = "Luma Vexley wrote this invented sheet.";
    const a = description({ summary: "Absent summary." });
    const b = description({ summary: "Missing summary." });
    const result = settled(settleDescription({ ...input(), a, b, original }));
    expect(result.summarySource).toBe("facts");
    const file = descriptionFile({ settled: result, a, b, check: null, namedCases: [], origin: siteOrigin("production"), document });
    for (const value of [result.title, result.factsSentence, JSON.stringify(result.tags), JSON.stringify(result.chips), file.split("\n---\n")[0]]) {
      expect(value).not.toMatch(/Luma|Vexley/);
    }
    expect(original).toContain("Luma Vexley");
  });

  it("descriptionFile keeps the complete audit as exact JSON-line bytes", () => {
    const a = description({ printed_title: "Report", doc_type: "report", doc_date: "1960", issuer: "Invented Office",
      sightings: "one", event_date: "1959-12", place: "Lake Town", region: "US-MS", country: "US", conclusion: "open", summary: "Report of lights." });
    const b = description({ ...a, conclusion: "not_stated", summary: "UFO." });
    const check = { reader: "invented-reader", model: "gpt-6.2-astra", description: description({ ...a, summary: "" }) };
    const result = settled(settleDescription({ ...input(), a, b, check: check.description }));
    const expected = [
      "---", 'type: "Archival document"', 'title: "Report on a sighting at Lake Town, Mississippi, United States, 1960"',
      'description: "Report of lights."', 'resource: "https://stillalone.org/archive/invented/notes/d001"',
      'tags: ["Report","Mississippi","United States","still open"]', 'sources: ["d001.md","file.yaml"]',
      'generated: {"by":"process:stillalone-desk"}', 'license: "CC-BY-4.0"',
      'x-stillalone-facts: {"doc_type":"report","doc_date":"1960","named_case":"","sightings":"one","event_date":"1959-12","region":"US-MS","country":"US","conclusion":"open"}',
      'x-stillalone-printed: {"printed_title":"Report","issuer":"Invented Office","place":"Lake Town","conclusion_words":"","sightings_count":null}',
      'x-stillalone-summary: "r1"', 'x-stillalone-checks: {"r1":"passed","r2":"failed"}',
      'x-stillalone-facts-sentence: "A report from Invented Office, written 1960, about one sighting at Lake Town on 1959-12. Verdict: still open."',
      'x-stillalone-named-cases: ["Invented Lake (1960)"]',
      'x-stillalone-readings: {"r1":{"printed_title":"Report","doc_type":"report","doc_date":"1960","issuer":"Invented Office","named_case":"","sightings":"one","sightings_count":null,"event_date":"1959-12","place":"Lake Town","region":"US-MS","country":"US","conclusion":"open","conclusion_words":"","summary":"Report of lights."},"r2":{"printed_title":"Report","doc_type":"report","doc_date":"1960","issuer":"Invented Office","named_case":"","sightings":"one","sightings_count":null,"event_date":"1959-12","place":"Lake Town","region":"US-MS","country":"US","conclusion":"not_stated","conclusion_words":"","summary":"UFO."},"check":{"reader":"invented-reader","model":"gpt-6.2-astra","description":{"printed_title":"Report","doc_type":"report","doc_date":"1960","issuer":"Invented Office","named_case":"","sightings":"one","sightings_count":null,"event_date":"1959-12","place":"Lake Town","region":"US-MS","country":"US","conclusion":"open","conclusion_words":"","summary":""}}}',
      "---", "Report of lights.", "",
    ].join("\n");
    expect(descriptionFile({ settled: result, a, b, check, namedCases: [namedCases[2]], origin: siteOrigin("production"), document })).toBe(expected);
    const noCheck = descriptionFile({ settled: result, a, b, check: null, namedCases: [], origin: siteOrigin("staging"), document });
    expect(noCheck).not.toContain('"check":');
    expect(noCheck).toContain('resource: "https://staging.stillalone.org/archive/invented/notes/d001"\n');
    const escaped = descriptionFile({ settled: { ...result, title: 'Report: "lights"\nsecond line' }, a, b, check: null,
      namedCases: [], origin: siteOrigin("staging"), document });
    expect(escaped).toContain('title: "Report: \\"lights\\"\\nsecond line"\n');
  });

  it("site origins use production only for the exact environment", () => {
    expect(siteOrigin("production")).toBe("https://stillalone.org");
    for (const environment of ["staging", "preview", "", "Production"]) {
      expect(siteOrigin(environment)).toBe("https://staging.stillalone.org");
    }
  });

  it("description checks earn three points only for passed work", () => {
    expect(pointsPerUnit("description_check")).toBe(3);
    expect(acceptance("description_check", { kind: "work", action: "description_check", result: "passed_checks" })).toBe("now");
    for (const event of [{ kind: "lease", action: "description_check", result: "passed_checks" },
      { kind: "work", action: "translation", result: "passed_checks" }, { kind: "work", action: "description_check", result: "failed_checks" }]) {
      expect(acceptance("description_check", event)).toBe("none");
    }
  });

  it("top-tier models are the shared exact case-folded allowlist", () => {
    expect(topTierModels).toEqual(["claude-fable-5-2", "claude-opus-5-5", "gpt-6.2-astra"]);
    for (const model of topTierModels) expect(topTier(model.toUpperCase())).toBe(true);
    for (const model of [null, undefined, "", "gpt-6.2-sol", "claude-sonnet-5-5", "gpt-6.2-astra "]) {
      expect(topTier(model)).toBe(false);
    }
  });
});


describe("document descriptions: pages", () => {
  const collection = "br-paper", file = collection + "/slips", document = file + "/d001";
  const title = "Report on a sighting at Belém, Pará, Brazil, 1977-10-12";
  const printed = "Registro de Observações", summary = "A report of lights over the lake.";
  const factsSentence = "A report, written 1977-10-12, about one sighting.";
  const sentinel = "Invented Neral Voss", at = 1_800_000_000;
  const facts = { doc_type: "report", doc_date: "1977-10-12", named_case: "Invented Lake (1977)", sightings: "one",
    event_date: "1977-10-11", region: "BR-PA", country: "BR", conclusion: "open" };
  const asPrinted = { printed_title: printed, issuer: "Invented Office", place: "Belém", conclusion_words: "lights", sightings_count: null };
  const header = { title, description: summary, "x-stillalone-facts": facts, "x-stillalone-printed": asPrinted,
    "x-stillalone-summary": "r1", "x-stillalone-facts-sentence": factsSentence };
  let environment: Awaited<ReturnType<typeof registryEnv>>, archive: FakeArchive;
  const frontMatter = (values: Record<string, unknown> = header) => ["---",
    ...Object.entries(values).map(([key, value]) => key + ": " + JSON.stringify(value)), "---", summary, ""].join("\n");
  const copy = () => db.prepare("SELECT * FROM copies WHERE document = ?").bind(document).first<Record<string, unknown>>();
  const get = async (path = "/archive/" + document) => {
    const response = await device(Object.assign({}, environment, { ENVIRONMENT: "production" })).get(path);
    expect(response.status).toBe(200);
    return response.text();
  };
  const structured = (html: string) => JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)![1]);
  const plain = (html: string) => html.replace(/<[^>]*>/g, " ").replace(/&#39;|&#x27;/g, "'").replace(/\s+/g, " ");

  beforeEach(async () => {
    environment = await registryEnv(); archive = new FakeArchive();
    vi.spyOn(globalThis, "fetch").mockImplementation(() => { throw new Error("Unexpected outbound request"); });
    await db.prepare(`INSERT INTO projects (id, kind, state, data, "commit", changed_at)
      VALUES (?, 'collection', 'open', ?, 'invented', 0)`).bind(collection,
      JSON.stringify({ title: "Invented slips", holder: "Invented office", language: "pt" })).run();
    await db.prepare("INSERT INTO files (id, collection, opened_at, cut_at) VALUES (?, ?, 1, 2)").bind(file, collection).run();
    await db.prepare(`INSERT INTO units (id, collection, file, document, holder_page, state, text_use, scan_use, opened_at, changed_at)
      VALUES (?, ?, ?, ?, 1, 'finished', 'publish', 'none', 0, 0)`).bind(file + "/p001", collection, file, document).run();
  });
  afterEach(() => vi.restoreAllMocks());

  async function published(description: string | null = frontMatter()) {
    const files: Record<string, string> = {
      "file.yaml": JSON.stringify({ pages: [{ page: "p001", sha256: null }] }),
      "d001.md": "=== p001 ===\nTexto original.  <!-- l1 -->\nLinha dois.  <!-- l2 -->\nLinha três.  <!-- l3 -->\nLinha quatro.  <!-- l4 -->\n" + sentinel + "  <!-- l5 -->\n",
      "d001.en.md": "=== p001 ===\n<!-- l1 -->\nEnglish lake text.\n",
      "d001.raw-1.md": "=== p001 ===\nTexto original.\n",
      "d001.raw-2.md": "=== p001 ===\nTexto original.\n",
      "d001.audit.json": JSON.stringify({ readers: {}, settlers: [], deciders: [] }),
    };
    if (description !== null) files["d001.description.md"] = description;
    const commit = await archive.advance(Object.fromEntries(Object.entries(files).map(([name, text]) => ["br/" + file + "/" + name, text])));
    const stored: Record<string, { blob: string; sha256: string }> = {};
    for (const [name, text] of Object.entries(files)) {
      const blob = [...archive.blobs].find(([, value]) => value === text)![0];
      const sha256 = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))]
        .map(value => value.toString(16).padStart(2, "0")).join("");
      stored["br/" + file + "/" + name] = { blob, sha256 };
    }
    await db.prepare(`INSERT INTO publications (document, revision, file, repository, state, files, opened_at)
      VALUES (?, 1, ?, 'stillaloneorg/archive-staging', 'failed', ?, 1)`).bind(document, file, JSON.stringify(stored)).run();
    await db.prepare(`INSERT INTO events (at, kind, action, idem_key, collection, document, ref, detail)
      VALUES (?, 'finished', 'published', ?, ?, ?, ?, ?)`).bind(at, "publication:" + document + ":1", collection, document,
      commit, JSON.stringify({ files: Object.fromEntries(Object.entries(stored).map(([path, value]) => [path, value.sha256])) })).run();
    expect(await copyDocuments(environment, at + 1, archive.fetch)).toBe(1);
    return { commit, files };
  }

  it("A described document shows its English title and original title", async () => {
    await published(); const html = await get();
    expect(html).toContain("<title>" + title + " · Still Alone</title>");
    expect(html).toContain('<h1 id="docTitle" lang="en">' + title + '</h1>');
    expect(html).toContain('<p class="h1-en">Original title: <span lang="pt">' + printed + '</span></p>');
    expect(plain(html)).toContain("1977-10-12 · Invented Office · Invented office · 1 page · Portuguese");
    expect(html).toContain('<meta name="description" content="' + summary + '"');
    expect(html).toContain('<p class="document-summary">' + summary + '</p>');
    expect(html).toContain('<p class="addr-note">Summary written by an agent.</p>');
    expect(html).toContain('href="/assets/archive/v2/archive.css"');
    expect(plain(html)).toContain("Summary written by an agent.");
    expect(structured(html)).toMatchObject({ name: title, alternateName: printed, description: summary, dateCreated: facts.doc_date });
  });

  it("A document without a description is unchanged", async () => {
    await published(null); const html = await get();
    expect(html).toContain('<h1 id="docTitle" lang="pt">' + document + '</h1>');
    expect(html).toContain('<meta name="description" content="' + document + '"');
    expect(html).not.toContain("Original title:"); expect(html).not.toContain("Summary written");
    expect(html).not.toContain("Summary built"); expect(structured(html)).not.toHaveProperty("alternateName");
    expect(html).toContain('class="doc m-original"');
  });

  it("The swap reaches the page", async () => {
    await published();
    await db.prepare("UPDATE copies SET summary_reported_at = ? WHERE document = ?").bind(at + 2, document).run();
    const html = await get();
    expect(html).not.toContain(summary);
    expect(html).toContain('<p class="document-summary">' + factsSentence + '</p>');
    expect(html).toContain('<meta name="description" content="' + factsSentence + '"');
    expect(plain(html)).toContain("Summary built from the document's facts.");
    expect(structured(html).description).toBe(factsSentence);
  });

  it("the copy fills description columns from the sixth checked file without another request", async () => {
    const { commit, files } = await published();
    expect(await copy()).toMatchObject({ state: "ready", commit, title, printed_title: printed, date: facts.doc_date,
      issuer: asPrinted.issuer, summary, summary_source: "r1", facts_sentence: factsSentence, summary_reported_at: null,
      doc_type: "report", event_date: facts.event_date, place: "Belém", region: "BR-PA", sighting_country: "BR",
      country: "br", named_case: facts.named_case, sightings: "one", sightings_count: null, conclusion: "open", conclusion_words: "lights" });
    expect(JSON.parse((await copy())!.tags as string)).toEqual([{ kind: "place", text: "Belém" }, { kind: "date", text: facts.event_date },
      { kind: "organisation", text: asPrinted.issuer }, { kind: "case", text: facts.named_case }]);
    expect(archive.archiveCalls).toHaveLength(Object.keys(files).length);
    expect(archive.archiveCalls.every(call => call.method === "GET" && call.url.pathname.includes("/git/blobs/"))).toBe(true);
    const object = await environment.SCANS.get("published/" + document + "/r1.json");
    expect((await object!.json<{ files: Record<string, string> }>()).files["d001.description.md"]).toBe(frontMatter());
  });

  it("empty description fields become null and a printed count is kept", async () => {
    await published(frontMatter({ ...header, "x-stillalone-facts": { ...facts, doc_date: "", event_date: "", named_case: "", region: "", country: "",
      conclusion: "", sightings: "several" }, "x-stillalone-printed": { printed_title: "", issuer: "", place: "", conclusion_words: "", sightings_count: 3 } }));
    expect(await copy()).toMatchObject({ printed_title: null, date: null, issuer: null, tags: "[]", event_date: null,
      named_case: null, region: null, sighting_country: null, conclusion: null, place: null, conclusion_words: null, sightings_count: 3 });
    const html = await get(); expect(html).not.toContain("Original title:"); expect(structured(html)).not.toHaveProperty("alternateName");
    expect(structured(html)).not.toHaveProperty("dateCreated");
  });

  it.each([
    ["invalid JSON", frontMatter().replace('title: "', 'title: invalid "')],
    ["non-JSON line", frontMatter().replace("---\n", "---\ninvalid\n")],
    ["missing title", frontMatter(Object.fromEntries(Object.entries(header).filter(([key]) => key !== "title")))],
    ["non-object facts", frontMatter({ ...header, "x-stillalone-facts": "invalid" })],
    ["array printed fields", frontMatter({ ...header, "x-stillalone-printed": [] })],
    ["missing opening delimiter", frontMatter().replace("---", "invalid")],
  ])("a malformed description (%s) leaves every description column null and the copy ready", async (_reason, text) => {
    await published(text);
    const row = (await copy())!;
    for (const key of ["title", "printed_title", "date", "issuer", "tags", "summary", "summary_source", "facts_sentence", "summary_reported_at",
      "doc_type", "event_date", "place", "region", "sighting_country", "named_case", "sightings", "sightings_count", "conclusion", "conclusion_words"])
      expect(row[key], key).toBeNull();
    expect(row.state).toBe("ready");
  });

  it("a copy whose commit is not the E6 commit shows no description", async () => {
    await published();
    await db.prepare('UPDATE copies SET "commit" = ? WHERE document = ?').bind("b".repeat(40), document).run();
    const html = await get();
    expect(html).toContain('<h1 id="docTitle" lang="pt">' + document + '</h1>');
    expect(html).toContain('<meta name="description" content="' + document + '"');
    for (const value of [title, printed, summary, factsSentence, asPrinted.issuer, asPrinted.place, facts.named_case]) expect(html).not.toContain(value);
    expect(structured(html)).not.toHaveProperty("alternateName");
  });

  it("a person tag in copies is never rendered", async () => {
    await published();
    await db.prepare("UPDATE copies SET tags = ? WHERE document = ?").bind(JSON.stringify([
      { kind: "person", text: "Invented Maren Qest" }, { kind: "place", text: "Belém" }]), document).run();
    const html = await get();
    expect(html).not.toContain("Invented Maren Qest"); expect(html).not.toContain("<small>person</small>");
    expect(html).toContain("<small>place</small>Belém");
  });

  it("a described non-English document opens English and keeps explicit views", async () => {
    await published();
    const html = await get();
    expect(html).toContain('class="doc m-english"');
    expect(html).toContain('aria-current="true" data-reader-mode="english"');
    expect(html).toMatch(/class="ln-t e" lang="en"[^>]*><span class="marks-drawn">English lake text\./);
    for (const view of ["original", "both"]) {
      const body = await get("/archive/" + document + "?view=" + view);
      expect(body).toContain('class="doc m-' + view + '"');
      expect(body).toContain('aria-current="true" data-reader-mode="' + view + '"');
      expect(body).toMatch(/class="ln-t o" lang="pt"><span class="marks-drawn">Texto original\./);
    }
  });

  it("cards, results and Recently finished show the English and printed titles", async () => {
    await published();
    for (const path of ["/archive", "/archive?q=Texto", "/archive/" + collection, "/archive/" + file]) {
      const html = await get(path);
      expect(html).toContain(title); expect(html).toContain('lang="pt">' + printed + '</');
      expect(html).not.toContain("Original title:");
      if (path === "/archive?q=Texto") expect(html).toContain('lang="en">' + title + '</a>');
    }
  });

  it("a private-name sentinel stays in the transcription and out of description surfaces", async () => {
    await published(); const html = await get("/archive/" + document + "?view=original");
    expect(html).toContain(sentinel);
    for (const pattern of [/<title>.*?<\/title>/s, /<h1\b.*?<\/h1>/s, /<meta name="description"[^>]*>/,
      /<script type="application\/ld\+json">.*?<\/script>/s, /<div class="tags".*?<\/div>/s]) {
      const surface = html.match(pattern)?.[0]; expect(surface).toBeDefined(); expect(surface).not.toContain(sentinel);
    }
    for (const path of ["/archive", "/archive?q=Texto", "/archive/" + collection]) {
      const page = await get(path);
      expect(page).not.toContain(sentinel);
      const headings = page.match(/<(?:h3|p|span)\b[^>]*class="(?:rd-title|rd-en|en)"[^>]*>.*?<\/(?:h3|p|span)>/gs) ?? [];
      expect(headings.join("")).toContain(printed); expect(headings.join("")).not.toContain(sentinel);
      for (const heading of page.match(/<h3\b.*?<\/h3>/gs) ?? []) expect(heading).not.toContain(sentinel);
    }
  });

  it("summary provenance selects facts, agent text or an empty place", () => {
    const row = { title, printed_title: printed, date: null, issuer: null, tags: null, summary, summary_source: "r2",
      facts_sentence: factsSentence, summary_reported_at: null as number | null };
    expect(readDescription(row)).toMatchObject({ summary, summaryLine: "Summary written by an agent." });
    for (const values of [{ summary_source: "facts" }, { summary_reported_at: 0 }])
      expect(readDescription({ ...row, ...values })).toMatchObject({ summary: factsSentence, summaryLine: "Summary built from the document's facts." });
    for (const values of [{ summary_source: null }, { summary_source: "unknown" }, { summary: "" }, { summary: "   " }])
      expect(readDescription({ ...row, ...values })).toMatchObject({ summary: null, summaryLine: null });
  });
});

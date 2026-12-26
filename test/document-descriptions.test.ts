import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bundle, candidate, describedReadingSql, publicationState, publish, ready, type Bundle } from "../src/desk/publication";
import { translationFixtures } from "./translation-fixtures";
import { acceptance, pointsPerUnit } from "../src/desk/accept";
import {
  descriptionFile, descriptionKeys, factsSentence, settleDescription, siteOrigin,
  textCheck, titleFor, validDescription, type Description, type SettledDescription,
} from "../src/desk/describe";
import { topTier, topTierModels } from "../src/science/rule";
import { moonDust } from "../src/desk/leases";
import { descriptionChoiceSql } from "../src/desk/description-check";
import { copyDocuments } from "../src/archive/copies";
import { readDescription } from "../src/archive/descriptions";
import { hash, randomId } from "../src/accounts/session";
import { app } from "../src/index";
import { crashTestDummy, db, fileRow, fooFighter, rows, secondReader } from "./desk-fixtures";
import { FakeArchive } from "./archive-github-fake";
import { registryEnv } from "./registry-github-fake";
import { batch, intake } from "./science-fixtures";
import { device, origin, testEnv } from "./helpers/sign-in";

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
    expect(textCheck("The light was 'Vega'.", ["the light"])).toBe(false);
    expect(textCheck("The light was 'Vega'.", ["the light was 'vega'"])).toBe(true);
    expect(textCheck("5", ["12.5 1,5"])).toBe(false);
    expect(textCheck("12", ["12.5"])).toBe(false);
    expect(textCheck("In 1952.", ["in 1952."])).toBe(true);
  });

  it("a private name present only in the original reaches no generated description header", () => {
    const original = "Luma Vexley wrote this invented sheet.";
    const a = description({ summary: "Absent summary." });
    const b = description({ summary: "Missing summary." });
    const result = settled(settleDescription({ ...input(), a, b, original }));
    expect(result.summarySource).toBe("facts");
    const file = descriptionFile({ settled: result, a, b, check: null, namedCases: [], origin: siteOrigin("production"), document, at: 1_800_000_000 });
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
      'tags: ["Report","Mississippi","United States","still open"]', 'sources: [{"resource":"d001.md"},{"resource":"file.yaml"}]',
      'generated: {"by":"process:stillalone-desk","at":"2027-01-15T08:00:00Z"}', 'license: "CC-BY-4.0"',
      'x-stillalone-facts: {"doc_type":"report","doc_date":"1960","named_case":"","sightings":"one","event_date":"1959-12","region":"US-MS","country":"US","conclusion":"open"}',
      'x-stillalone-printed: {"printed_title":"Report","issuer":"Invented Office","place":"Lake Town","conclusion_words":"","sightings_count":null}',
      'x-stillalone-summary: "r1"', 'x-stillalone-checks: {"r1":"passed","r2":"failed"}',
      'x-stillalone-facts-sentence: "A report from Invented Office, written 1960, about one sighting at Lake Town on 1959-12. Verdict: still open."',
      'x-stillalone-named-cases: ["Invented Lake (1960)"]',
      'x-stillalone-readings: {"r1":{"printed_title":"Report","doc_type":"report","doc_date":"1960","issuer":"Invented Office","named_case":"","sightings":"one","sightings_count":null,"event_date":"1959-12","place":"Lake Town","region":"US-MS","country":"US","conclusion":"open","conclusion_words":"","summary":"Report of lights."},"r2":{"printed_title":"Report","doc_type":"report","doc_date":"1960","issuer":"Invented Office","named_case":"","sightings":"one","sightings_count":null,"event_date":"1959-12","place":"Lake Town","region":"US-MS","country":"US","conclusion":"not_stated","conclusion_words":"","summary":"UFO."},"check":{"reader":"invented-reader","model":"gpt-6.2-astra","description":{"printed_title":"Report","doc_type":"report","doc_date":"1960","issuer":"Invented Office","named_case":"","sightings":"one","sightings_count":null,"event_date":"1959-12","place":"Lake Town","region":"US-MS","country":"US","conclusion":"open","conclusion_words":"","summary":""}}}',
      "---", "Report of lights.", "",
    ].join("\n");
    expect(descriptionFile({ settled: result, a, b, check, namedCases: [namedCases[2]], origin: siteOrigin("production"), document, at: 1_800_000_000 })).toBe(expected);
    const noCheck = descriptionFile({ settled: result, a, b, check: null, namedCases: [], origin: siteOrigin("staging"), document, at: 1_800_000_000 });
    expect(noCheck).not.toContain('"check":');
    expect(noCheck).toContain('resource: "https://staging.stillalone.org/archive/invented/notes/d001"\n');
    const escaped = descriptionFile({ settled: { ...result, title: 'Report: "lights"\nsecond line' }, a, b, check: null,
      namedCases: [], origin: siteOrigin("staging"), document, at: 1_800_000_000 });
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
    expect(topTierModels).toEqual(["claude-fable-5-2", "claude-opus-5-5", "claude-opus-5-6", "gpt-6.2-astra", "gpt-6.3-astra"]);
    for (const model of topTierModels) expect(topTier(model.toUpperCase())).toBe(true);
    for (const model of [null, "", "gpt-6.2-sol", "claude-sonnet-5-5", "gpt-6.2-astra "]) {
      expect(topTier(model)).toBe(false);
    }
  });
});


describe("document descriptions: readers", () => {
  const file = "archive/description-notes", document = file + "/d001";
  const pageIds = [1, 2, 3].map(n => file + "/p00" + n);
  const cases = ["Socorro (1964)"];
  type Reply = {
    status: string; lease: string; kind: string; describe: boolean; named_cases?: string[];
    pages: { page: string; scan_sha256: string }[];
    receipts: { page: string; receipt: number }[]; field?: string;
  };
  let firstKey: string, secondKey: string;

  async function bearerFor(agent: string) {
    const key = "sa_" + randomId(32);
    await db.prepare("UPDATE agents SET key_hash = ? WHERE id = ?").bind(await hash(key), agent).run();
    return key;
  }

  async function reply(key: string, path: string, body: object, http: number, status: string) {
    const response = await app.request(origin + "/desk/" + path, {
      method: "POST", headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }, testEnv());
    expect(response.status).toBe(http);
    const result = await response.json<Reply>();
    expect(result.status).toBe(status);
    return result;
  }

  function submission(job: Reply) {
    return { lease: job.lease, pages: job.pages.map(({ page, scan_sha256 }) => ({
      page, scan_sha256, text: "Invented sheet " + page,
    })) };
  }

  async function detail(lease: string, action: "taken" | "submitted") {
    const value = await db.prepare("SELECT detail FROM events WHERE kind = 'lease' AND ref = ? AND action = ?")
      .bind(lease, action).first<string>("detail");
    expect(value).not.toBeNull();
    return JSON.parse(value!);
  }

  async function noWrites(job: Reply, value: unknown) {
    const events = await rows("SELECT * FROM events ORDER BY id");
    const units = await rows("SELECT * FROM units ORDER BY id");
    const objects = (await testEnv().SCANS.list({ prefix: "attempts/" })).objects;
    const result = await reply(firstKey, "send", { ...submission(job), description: value }, 400, "bad_submission");
    expect(result.field).toBe("description");
    expect(await rows("SELECT * FROM events ORDER BY id")).toEqual(events);
    expect(await rows("SELECT * FROM units ORDER BY id")).toEqual(units);
    expect(await rows("SELECT * FROM ledger")).toEqual([]);
    expect((await testEnv().SCANS.list({ prefix: "attempts/" })).objects).toEqual(objects);
    expect(await rows("SELECT ended_at, expires_at > unixepoch() AS live FROM leases WHERE id = ?", job.lease))
      .toEqual([{ ended_at: null, live: 1 }]);
    expect(await rows("SELECT id FROM events WHERE kind = 'lease' AND action = 'submitted' AND ref = ?", job.lease)).toEqual([]);
    expect(await rows("SELECT id FROM events WHERE kind = 'work'")).toEqual([]);
  }

  beforeEach(async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(() => { throw new Error("Unexpected outbound request"); });
    await db.prepare(`INSERT INTO projects (id, kind, state, data, "commit", changed_at)
      VALUES ('archive', 'collection', 'open', ?, 'invented', 0)`)
      .bind(JSON.stringify({ language: "en", famous_cases: cases })).run();
    await fileRow(file, "archive", { cut: 0 });
    for (const [i, page] of pageIds.entries()) {
      await db.prepare(`INSERT INTO units (id, collection, document, file, holder_page, state,
        text_use, scan_use, scan_sha256, opened_at, changed_at)
        VALUES (?, 'archive', ?, ?, ?, 'not_started', 'publish', 'shown', ?, 0, 0)`)
        .bind(page, document, file, i + 1, String(i + 1).padStart(64, "0")).run();
    }
    await crashTestDummy("reader-a");
    await fooFighter("agent-a", "reader-a");
    await secondReader();
    firstKey = await bearerFor("agent-a"); secondKey = await bearerFor("agent-b");
  });
  afterEach(() => vi.restoreAllMocks());

  it("A whole-document first read carries the flag and the list", async () => {
    const job = await reply(firstKey, "ask", {}, 201, "leased");
    expect(job).toMatchObject({ kind: "reading", document, describe: true, named_cases: cases });
    expect(job.pages.map(p => p.page)).toEqual(pageIds);
    expect(await detail(job.lease, "taken")).toMatchObject({ describe: true, named_cases: cases });
    await db.prepare("UPDATE projects SET data = ? WHERE id = 'archive'")
      .bind(JSON.stringify({ language: "en", famous_cases: ["Invented replacement"] })).run();
    const resumed = await reply(firstKey, "ask", {}, 409, "lease_held");
    expect(resumed).toMatchObject({ describe: true, named_cases: cases });
  });

  it("A whole-document second read carries the flag and the list", async () => {
    const first = await reply(firstKey, "ask", {}, 201, "leased");
    await reply(firstKey, "send", submission(first), 200, "received");
    const job = await reply(secondKey, "ask", {}, 201, "leased");
    expect(job).toMatchObject({ kind: "second_reading", document, describe: true, named_cases: cases });
    expect(job.pages.map(p => p.page)).toEqual(pageIds);
    expect(await detail(job.lease, "taken")).toMatchObject({ describe: true, named_cases: cases });
    await db.prepare("UPDATE projects SET data = '{\"language\":\"en\"}' WHERE id = 'archive'").run();
    expect(await reply(secondKey, "ask", {}, 409, "lease_held"))
      .toMatchObject({ describe: true, named_cases: cases });
  });

  it.each([undefined, null, "not an array", { name: "Invented case" }])(
    "A missing or non-array famous_cases (%j) becomes an empty list for both readers", async famous_cases => {
      await db.prepare("UPDATE projects SET data = ? WHERE id = 'archive'")
        .bind(JSON.stringify({ language: "en", famous_cases })).run();
      const first = await reply(firstKey, "ask", {}, 201, "leased");
      expect(first).toMatchObject({ describe: true, named_cases: [] });
      expect(await detail(first.lease, "taken")).toMatchObject({ describe: true, named_cases: [] });
      await reply(firstKey, "send", submission(first), 200, "received");
      const second = await reply(secondKey, "ask", {}, 201, "leased");
      expect(second).toMatchObject({ describe: true, named_cases: [] });
      expect(await detail(second.lease, "taken")).toMatchObject({ describe: true, named_cases: [] });
    });

  it("A partial first and second read say false and omit the list", async () => {
    await db.prepare("UPDATE units SET scan_use = 'none' WHERE id = ?").bind(pageIds[2]).run();
    const first = await reply(firstKey, "ask", {}, 201, "leased");
    await reply(firstKey, "send", submission(first), 200, "received");
    const second = await reply(secondKey, "ask", {}, 201, "leased");
    for (const job of [first, second]) {
      expect(job.pages.map(p => p.page)).toEqual(pageIds.slice(0, 2));
      expect(job.describe).toBe(false); expect(job).not.toHaveProperty("named_cases");
      const taken = await detail(job.lease, "taken");
      expect(taken).not.toHaveProperty("describe"); expect(taken).not.toHaveProperty("named_cases");
    }
  });

  it("A description with an extra key is kept without it", async () => {
    const job = await reply(firstKey, "ask", {}, 201, "leased");
    const value = description({ printed_title: "Invented sheet title", doc_type: "report", summary: "Invented sheet summary." });
    const received = await reply(firstKey, "send", { ...submission(job), description: { ...value, _note: "" } }, 200, "received");
    expect(received.receipts).toHaveLength(3); expect(received).not.toHaveProperty("description");
    const stored = await detail(job.lease, "submitted");
    expect(stored.description).toEqual(value); expect(Object.keys(stored.description)).toEqual(keys);
    expect(stored.texts).toMatch(/^attempts\//); expect(Object.keys(stored.pages).sort()).toEqual(pageIds);
    expect(JSON.stringify(received)).not.toContain(value.printed_title);
    const object = await testEnv().SCANS.get(stored.texts);
    expect(JSON.stringify(await object!.json())).not.toContain(value.printed_title);
    expect(await rows("SELECT * FROM ledger")).toEqual([]);
  });

  it("A malformed description writes nothing", async () => {
    const job = await reply(firstKey, "ask", {}, 201, "leased");
    await noWrites(job, { doc_type: 3 });
  });

  it("A description on a partial-document lease writes nothing", async () => {
    await db.prepare("UPDATE units SET scan_use = 'none' WHERE id = ?").bind(pageIds[2]).run();
    const job = await reply(firstKey, "ask", {}, 201, "leased");
    expect(job.describe).toBe(false);
    await noWrites(job, description({ doc_type: "report" }));
  });

  it("A reading without a description is accepted", async () => {
    const first = await reply(firstKey, "ask", {}, 201, "leased");
    await reply(firstKey, "send", submission(first), 200, "received");
    expect(await rows("SELECT * FROM ledger")).toEqual([]);
    const second = await reply(secondKey, "ask", {}, 201, "leased");
    expect(second.describe).toBe(true);
    const sent = await reply(secondKey, "send", submission(second), 200, "received");
    expect(sent.receipts).toHaveLength(3);
    expect(await detail(second.lease, "submitted")).not.toHaveProperty("description");
    expect(await rows("SELECT state, settled_at IS NOT NULL AS settled FROM units ORDER BY id"))
      .toEqual(pageIds.map(() => ({ state: "read_twice", settled: 1 })));
    expect(await rows("SELECT action, n FROM events WHERE kind = 'items' ORDER BY id"))
      .toEqual(pageIds.map(() => ({ action: "compared", n: 0 })));
    expect(await rows("SELECT person, work, points, status FROM ledger ORDER BY person, unit"))
      .toEqual(["reader-a", "reader-b"].flatMap(person => pageIds.map(() => ({
        person, work: "reading", points: pointsPerUnit("reading"), status: "counted",
      }))));
  });

  it("The second reader never sees the first description", async () => {
    const first = await reply(firstKey, "ask", {}, 201, "leased");
    const value = Object.fromEntries(keys.map(key => [key, key === "sightings_count" ? 9876 : "Invented private description " + key]));
    await reply(firstKey, "send", { ...submission(first), description: value }, 200, "received");
    const second = await reply(secondKey, "ask", {}, 201, "leased");
    const resumed = await reply(secondKey, "ask", {}, 409, "lease_held");
    const kept = await reply(secondKey, "keep", { lease: second.lease }, 200, "kept");
    const sent = await reply(secondKey, "send", submission(second), 200, "received");
    for (const packet of [second, resumed, kept, sent]) {
      expect(packet).not.toHaveProperty("description");
      for (const field of Object.values(value)) if (typeof field === "string") expect(JSON.stringify(packet)).not.toContain(field);
      expect(JSON.stringify(packet)).not.toMatch(/[:\[,]\s*9876\s*[,}\]]/);
    }
    expect(await detail(first.lease, "submitted")).toHaveProperty("description", value);
  });

  it("A retry returns the first receipts and keeps the first description", async () => {
    const job = await reply(firstKey, "ask", {}, 201, "leased");
    const body = submission(job), value = description({ doc_type: "report", summary: "Invented initial summary." });
    const first = await reply(firstKey, "send", { ...body, description: value }, 200, "received");
    const events = await rows("SELECT * FROM events ORDER BY id");
    const objects = (await testEnv().SCANS.list({ prefix: "attempts/" })).objects;
    for (const extra of [{ description: description({ doc_type: "letter" }) }, {}]) {
      expect(await reply(firstKey, "send", { ...body, ...extra }, 200, "received")).toEqual(first);
    }
    // Like invalid pages on a submitted lease, invalid descriptions report field text.
    expect((await reply(firstKey, "send", { ...body, pages: null }, 400, "bad_submission")).field).toBe("text");
    expect((await reply(firstKey, "send", { ...body, description: { doc_type: 3 } }, 400, "bad_submission")).field).toBe("text");
    expect((await detail(job.lease, "submitted")).description).toEqual(value);
    expect(await rows("SELECT * FROM events ORDER BY id")).toEqual(events);
    expect((await testEnv().SCANS.list({ prefix: "attempts/" })).objects).toEqual(objects);
  });

  it("A retry cannot add a description to a submitted reading", async () => {
    const job = await reply(firstKey, "ask", {}, 201, "leased");
    const body = submission(job);
    const first = await reply(firstKey, "send", body, 200, "received");
    const events = await rows("SELECT * FROM events ORDER BY id");
    expect(await reply(firstKey, "send", { ...body, description: description({ doc_type: "report" }) }, 200, "received")).toEqual(first);
    expect(await detail(job.lease, "submitted")).not.toHaveProperty("description");
    expect(await rows("SELECT * FROM events ORDER BY id")).toEqual(events);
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
    expect(html).toContain('href="/assets/archive/v7/archive.css"');
    expect(plain(html)).toContain("Summary written by an agent.");
    expect(structured(html)).toMatchObject({ name: title, description: summary, mainEntity: { name: title, alternateName: printed, description: summary, dateCreated: facts.doc_date } });
  });

  it("A document without a description is unchanged", async () => {
    await published(null); const html = await get();
    expect(html).toContain('<h1 id="docTitle" lang="pt">' + document.replaceAll("/", "/<wbr/>") + '</h1>');
    expect(html).toContain('<meta name="description" content="' + document + '"');
    expect(html).not.toContain("Original title:"); expect(html).not.toContain("Summary written");
    expect(html).not.toContain("Summary built"); expect(structured(html).mainEntity).not.toHaveProperty("alternateName");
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
    const html = await get(); expect(html).not.toContain("Original title:"); expect(structured(html).mainEntity).not.toHaveProperty("alternateName");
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
    expect(html).toContain('<h1 id="docTitle" lang="pt">' + document.replaceAll("/", "/<wbr/>") + '</h1>');
    expect(html).toContain('<meta name="description" content="' + document + '"');
    for (const value of [title, printed, summary, factsSentence, asPrinted.issuer, asPrinted.place, facts.named_case]) expect(html).not.toContain(value);
    expect(structured(html).mainEntity).not.toHaveProperty("alternateName");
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
    vi.spyOn(Date, "now").mockReturnValue((at + 2) * 1000);
    await published();
    for (const path of ["/archive", "/archive?q=Texto", "/archive/" + collection, "/archive/" + file]) {
      const html = await get(path);
      expect(html).toContain(title); expect(html).toContain('lang="pt">' + printed + '</');
      expect(html).not.toContain("Original title:");
      if (path === "/archive?q=Texto") expect(html).toContain('lang="en">' + title + '</a>');
    }
  });

  it("a private-name sentinel stays in the transcription and out of description surfaces", async () => {
    vi.spyOn(Date, "now").mockReturnValue((at + 2) * 1000);
    await published(); const html = await get("/archive/" + document + "?view=original");
    expect(html).toContain(sentinel);
    for (const pattern of [/<title>.*?<\/title>/s, /<h1\b.*?<\/h1>/s, /<meta name="description"[^>]*>/,
      /<script type="application\/ld\+json">.*?<\/script>/s, /<div class="tags".*?<\/div>/s]) {
      const surface = html.match(pattern)?.[0]; expect(surface).toBeDefined(); expect(surface).not.toContain(sentinel);
    }
    for (const path of ["/archive", "/archive?q=Texto", "/archive/" + collection]) {
      const page = await get(path);
      expect(page).not.toContain(sentinel);
      const headings = page.match(/<(?:h3|p|span)\b[^>]*class="(?:dc-o|en)"[^>]*>.*?<\/(?:h3|p|span)>/gs) ?? [];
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


describe("document descriptions: check job", () => {
  const collection = "us-check-slips", file = collection + "/slips", document = file + "/d001";
  const agreed = description({ doc_type: "report", sightings: "one", conclusion: "astronomical" });
  const a = { ...agreed, printed_title: "Amber heading", issuer: "Amber office", summary: "Amber summary." };
  const b = { ...agreed, printed_title: "Violet heading", issuer: "Violet office", summary: "Violet summary.", conclusion: "not_stated" };
  let environment: Awaited<ReturnType<typeof registryEnv>>, archive: FakeArchive, checker: string;
  const f = () => translationFixtures(() => environment);
  const checkRow = () => db.prepare("SELECT * FROM description_checks WHERE document = ?").bind(document)
    .first<{ pins: string; a_event: number; b_event: number; check: number | null; ready_at: number | null }>();
  const awards = () => rows("SELECT person, unit, points, status FROM ledger WHERE work = 'description_check'");
  const snapshot = async () => ({
    events: await rows("SELECT * FROM events ORDER BY id"), ledger: await rows("SELECT * FROM ledger ORDER BY id"),
    leases: await rows("SELECT * FROM leases ORDER BY id"), check: await checkRow(),
  });
  async function tick(at = 2_000_000_000) {
    await db.prepare(`INSERT INTO job_runs (job, last_attempt, last_success, outcome) VALUES ('registry', ?, ?, 'ok')
      ON CONFLICT(job) DO UPDATE SET last_attempt = excluded.last_attempt, last_success = excluded.last_success`)
      .bind(at, at).run();
    await publish(environment, at, archive.fetch, 0);
  }
  async function source() {
    const project = await f().project(collection, "en"), doc = await f().document(project, 1, 2);
    const pages = doc.pages.map((page, i) => ({ page, texts: ["Report of lights. Sheet " + (i + 1),
      "Report of lights. Sheet " + (i + 1)] as [string, string] }));
    for (const page of pages) await f().addPage(page.page, page.texts, 0, 100, {
      leases: ["check-reader-a", "check-reader-b"], pages, description: [a, b],
    });
    await db.prepare('INSERT INTO registry_files (path, blob, "commit") VALUES (?, ?, ?)')
      .bind("projects/" + file + ".yaml", "b".repeat(40), "c".repeat(40)).run();
    await db.prepare(`INSERT INTO leases (id, agent, collection, document, taken_at, expires_at, ended_at, kind)
      VALUES ('check-cut', 'reader-a', ?, ?, 1, 1201, 2, 'cutting')`).bind(collection, file).run();
    await db.prepare(`INSERT INTO events (at, kind, action, idem_key, collection, item, n, detail)
      VALUES (2, 'work', 'cutting', 'cut:check-cut', ?, ?, 1, ?)`)
      .bind(collection, file, JSON.stringify({ documents: { [document]: [11, 12] }, retired: [] })).run();
    await tick();
    expect(await checkRow()).toMatchObject({ check: null, ready_at: null });
    return { project, doc, pages };
  }
  beforeEach(async () => {
    environment = await registryEnv();
    environment.DESK_LIMIT = testEnv().DESK_LIMIT;
    archive = new FakeArchive();
    vi.spyOn(globalThis, "fetch").mockImplementation(() => { throw new Error("Unexpected outbound request"); });
    for (const [i, model] of ["claude-opus-5-5", "gpt-6.2-sol"].entries()) {
      await crashTestDummy("check-owner-" + i);
      await db.prepare("UPDATE people SET handle = ? WHERE id = ?").bind("invented_reader_" + i, "check-owner-" + i).run();
      await fooFighter("reader-" + (i ? "b" : "a"), "check-owner-" + i, i ? "gpt" : "claude", model);
    }
    await crashTestDummy("check-owner");
    await db.prepare("UPDATE people SET handle = 'invented_checker' WHERE id = 'check-owner'").run();
    checker = await f().agent("check-agent", "check-owner", "claude", "claude-fable-5-2");
  });
  afterEach(() => vi.restoreAllMocks());

  it("a document waiting for its check is shown as waiting to be published", async () => {
    await source();
    expect(await publicationState(db, document)).toMatchObject({ state: "queued" });
  });
  // mutation: return queued for a pending check whatever the project state or the cut.
  it("a pending check on a paused collection or an uncut file is not shown as waiting to be published", async () => {
    await source();
    await db.prepare("UPDATE projects SET state = 'paused' WHERE id = ?").bind(collection).run();
    expect((await publicationState(db, document))?.state).not.toBe("queued");
    await db.prepare("UPDATE projects SET state = 'open' WHERE id = ?").bind(collection).run();
    await db.prepare("UPDATE files SET cut_at = NULL WHERE id = ?").bind(file).run();
    expect((await publicationState(db, document))?.state).not.toBe("queued");
  });
  // Two first checks on an open checking project, by owners and models other than the checker's.
  async function firstChecks(send = true) {
    await intake(batch(), "ships", "open");
    await db.prepare("UPDATE science_items SET audit = 0").run();
    const keys = [];
    for (const [id, family, model] of [["sci-a", "claude", "claude-opus-5-5"], ["sci-b", "gpt", "gpt-6.2-astra"]]) {
      await crashTestDummy(id);
      const key = await f().agent(id, id, family, model); keys.push(key);
      if (!send) continue;
      const job = await f().deskReply(key, "ask", { project: "ships" });
      await f().deskReply(key, "send", { lease: job.lease, result: id === "sci-a" ? "weather" : "instrument",
        reason: "Observed in the supplied packet", evidence: { quotes: ["Light above the sea"] } }, 200, "received");
    }
    return keys;
  }
  // mutation: probe the description check before science slots d and c.
  it("A top-tier agent eligible for a third check and a description check gets the third check", async () => {
    await firstChecks(); await source();
    expect(await f().deskReply(checker)).toMatchObject({ kind: "check", project: "ships" });
  });
  // mutation: drop the description guard before the lease-kind dispatch.
  it("A description on a science check is refused and nothing is recorded", async () => {
    const [key] = await firstChecks(false);
    const job = await f().deskReply(key, "ask", { project: "ships" });
    const before = { events: await rows("SELECT * FROM events ORDER BY id"), ledger: await rows("SELECT * FROM ledger ORDER BY id") };
    expect(await f().deskReply(key, "send", { lease: job.lease, result: "weather", reason: "Observed in the supplied packet",
      evidence: { quotes: ["Light above the sea"] }, description: agreed }, 400, "bad_submission")).toMatchObject({ field: "description" });
    expect({ events: await rows("SELECT * FROM events ORDER BY id"), ledger: await rows("SELECT * FROM ledger ORDER BY id") }).toEqual(before);
  });
  it("Ineligible agents are not offered the check", async () => {
    await source();
    for (const [i, owner, model] of [
      ["owner-a", "check-owner-0", "claude-fable-5-2"], ["owner-b", "check-owner-1", "claude-fable-5-2"],
      ["model-a", "check-owner", "CLAUDE-OPUS-5-5"], ["model-b", "check-owner", "GPT-6.2-SOL"],
      ["tier", "check-owner", "claude-sonnet-5-5"],
    ]) {
      const key = await f().agent("ineligible-" + i, owner, "claude", model);
      const prepare = vi.spyOn(db, "prepare");
      await f().deskReply(key, "ask", { project: collection }, 200, "no_work");
      const reads = prepare.mock.calls.filter(([sql]) => sql === descriptionChoiceSql).length;
      prepare.mockRestore();
      if (topTier(model)) expect(reads).toBeGreaterThan(0); else expect(reads).toBe(0);
    }
    expect(await f().deskReply(checker)).toMatchObject({ kind: "description_check", document });
  });
  it("A model changed during the lease is refused at the send", async () => {
    await source(); const job = await f().deskReply(checker);
    for (const model of ["CLAUDE-OPUS-5-5", "gpt-6.2-sol", "claude-sonnet-5-5"]) {
      await db.prepare("UPDATE agents SET model = ? WHERE id = 'check-agent'").bind(model).run();
      const before = await snapshot();
      await f().deskReply(checker, "send", { lease: job.lease, description: agreed }, 409, "model_not_eligible");
      expect(await snapshot()).toEqual(before);
    }
  });
  it("The packet carries no reader's work", async () => {
    const { pages } = await source();
    await db.prepare("UPDATE projects SET data = json_set(data, '$.famous_cases', json(?)) WHERE id = ?")
      .bind('["Later Lake (1960)"]', collection).run();
    const job = await f().deskReply(checker);
    expect(job).toMatchObject({ kind: "description_check", document, project: collection, language: "en", named_cases: [] });
    expect(job.pages).toEqual(pages.map(p => ({ page: p.page.page, text: p.texts[0] })));
    expect(Object.keys(job).sort()).toEqual(["document", "expires_at", "kind", "language", "lease", "named_cases", "pages",
      "project", "status", "version"].sort());
    const json = JSON.stringify(job);
    for (const value of [a.printed_title, a.issuer, a.summary, b.printed_title, b.issuer, b.summary,
      "invented_reader_0", "invented_reader_1", "check-owner-0", "check-owner-1", "reader-a", "reader-b",
      "claude-opus-5-5", "gpt-6.2-sol", "claude", "gpt"]) expect(json).not.toContain(value);
    for (const key of ["evidence", "raw", "choices", "settlers", "revision", "rule", "scan", "a", "b",
      "owner", "model", "family", "description"]) expect(job).not.toHaveProperty(key);
    for (const page of job.pages!) expect(Object.keys(page).sort()).toEqual(["page", "text"]);
  });
  it("The check settles a split with one reader", async () => {
    await source(); const job = await f().deskReply(checker);
    const sent = await f().deskReply(checker, "send", { lease: job.lease, description: agreed }, 200, "received");
    expect(await awards()).toEqual([{ person: "check-owner", unit: document, points: 3, status: "counted" }]);
    const row = (await checkRow())!;
    const event = await db.prepare("SELECT kind, action, person, model, detail FROM events WHERE id = ?")
      .bind(row.check).first<{ kind: string; action: string; person: string; model: string; detail: string }>();
    expect(event).toMatchObject({ kind: "lease", action: "submitted", person: "check-owner", model: "claude-fable-5-2" });
    expect(JSON.parse(event!.detail)).toEqual({ description: agreed });
    expect(row.ready_at).not.toBeNull(); expect(sent.receipt).toBeTypeOf("number");
    expect(await rows("SELECT item, n, detail FROM events WHERE kind = 'work' AND action = 'description_check'"))
      .toEqual([{ item: document, n: 1, detail: '{"result":"passed_checks"}' }]);
    await tick(2_000_000_060);
    expect(await rows("SELECT state FROM publications WHERE document = ?", document)).toEqual([{ state: "open" }]);
    const tree = archive.writes.find(r => r.url.pathname.endsWith("/git/trees"))!.body as { tree: { path: string; content: string }[] };
    const text = tree.tree.find(p => p.path.endsWith(".description.md"))!.content;
    const line = text.split("\n").find(l => l.startsWith("x-stillalone-facts: "))!;
    expect(JSON.parse(line.slice("x-stillalone-facts: ".length)).conclusion).toBe("astronomical");
  });
  it("The Dashboard labels an accepted description check as a document", async () => {
    await source(); const job = await f().deskReply(checker);
    await f().deskReply(checker, "send", { lease: job.lease, description: agreed }, 200, "received");
    const token = randomId(32), at = Math.floor(Date.now() / 1000);
    await db.prepare(`INSERT INTO sessions (id_hash, person, device, created_at, last_seen)
      VALUES (?, 'check-owner', 'Invented browser', ?, ?)`).bind(await hash(token), at, at).run();
    const response = await device(environment, "__Host-sa_session=" + token).get("/dashboard");
    expect(response.status).toBe(200);
    const html = await response.text();
    const accepted = html.split('<section aria-labelledby="accepted-h">')[1]?.split("</section>")[0];
    expect(accepted).toBeDefined();
    expect(accepted).toContain('<td data-label="Unit">document ' + document + "</td>");
    expect(accepted).not.toContain("line " + document);
  });
  it("The Dashboard shows a live check's document without the internal target", async () => {
    await source(); await f().deskReply(checker);
    const token = randomId(32), at = Math.floor(Date.now() / 1000);
    await db.prepare(`INSERT INTO sessions (id_hash, person, device, created_at, last_seen)
      VALUES (?, 'check-owner', 'Invented browser', ?, ?)`).bind(await hash(token), at, at).run();
    const html = await (await device(environment, "__Host-sa_session=" + token).get("/dashboard")).text();
    expect(html).toContain("description_check · " + collection + " · Document " + document + " · ");
    expect(html).not.toContain("description/" + document);
  });
  it("ask orders second reads, English, checks and first reads", async () => {
    const { project } = await source();
    const second = await f().document(project, 2, 1);
    await f().addPage(second.pages[0], ["Waiting second read", null], 0, 10);
    const englishProject = await f().project("pt-check-order", "pt"), english = await f().settled(englishProject);
    const first = await f().document(project, 3, 1);
    for (const [i, kind, document] of [
      ["second", "second_reading", second.document], ["english", "translation", english.document],
      ["check", "description_check", file + "/d001"], ["first", "reading", first.document],
    ]) {
      const key = await f().agent("order-" + i, "check-owner", "gpt", "gpt-6.2-astra");
      const job = await f().deskReply(key);
      expect(job).toMatchObject({ kind, document });
    }
  });
  it("a project-account check agent earns no ledger row", async () => {
    await source(); await db.prepare("UPDATE people SET project = 1 WHERE id = 'check-owner'").run();
    const job = await f().deskReply(checker);
    await f().deskReply(checker, "send", { lease: job.lease, description: agreed }, 200, "received");
    expect(await awards()).toEqual([]); expect((await checkRow())!.ready_at).not.toBeNull();
  });
  it("a retried send pays once and returns the same receipt", async () => {
    await source(); const job = await f().deskReply(checker), body = { lease: job.lease, description: agreed };
    const first = await f().deskReply(checker, "send", body, 200, "received"), before = await snapshot();
    for (let i = 0; i < 2; i++) expect(await f().deskReply(checker, "send", body, 200, "received")).toEqual(first);
    expect(await snapshot()).toEqual(before); expect(await awards()).toHaveLength(1);
  });
  it("return refuses boundary and does not end the check", async () => {
    await source(); const job = await f().deskReply(checker), before = await snapshot();
    expect(await f().deskReply(checker, "return", { lease: job.lease, reason: "boundary" }, 400, "bad_submission"))
      .toHaveProperty("field", "reason");
    expect(await snapshot()).toEqual(before);
  });
  it.each(["unreadable", "out_of_time", "other"])("a returned agent is not offered the check again (%s)", async reason => {
    await source(); const job = await f().deskReply(checker);
    await f().deskReply(checker, "return", { lease: job.lease, reason }, 200, "returned");
    await f().deskReply(checker, "ask", {}, 200, "no_work");
    const other = await f().agent("next-check-agent", "check-owner", "claude", "claude-fable-5-2");
    expect(await f().deskReply(other)).toMatchObject({ kind: "description_check", document });
  });
  it("a check the sweep returned for a project pause is offered to the same agent again", async () => {
    await source(); const job = await f().deskReply(checker);
    await db.prepare("UPDATE projects SET state = 'paused' WHERE id = ?").bind(collection).run();
    expect(await moonDust(db, Math.floor(Date.now() / 1000))).toBe(1);
    expect(await rows("SELECT detail ->> '$.reason' AS reason FROM events WHERE kind = 'lease' AND idem_key = ?", job.lease + ":ended"))
      .toEqual([{ reason: "project_paused" }]);
    await db.prepare("UPDATE projects SET state = 'open' WHERE id = ?").bind(collection).run();
    const next = await f().deskReply(checker);
    expect(next).toMatchObject({ kind: "description_check", document }); expect(next.lease).not.toBe(job.lease);
  });
  it("an expired lease is swept and the check offered again", async () => {
    await source(); const job = await f().deskReply(checker);
    await db.prepare("UPDATE leases SET expires_at = unixepoch() - 1 WHERE id = ?").bind(job.lease).run();
    expect(await moonDust(db, Math.floor(Date.now() / 1000))).toBe(1);
    const next = await f().deskReply(checker);
    expect(next.kind).toBe("description_check"); expect(next.lease).not.toBe(job.lease);
    expect(await rows("SELECT action FROM events WHERE kind = 'lease' AND idem_key = ?", job.lease + ":ended"))
      .toEqual([{ action: "expired" }]);
  });
  it("keep extends a check as a translation lease", async () => {
    await source(); const job = await f().deskReply(checker);
    const now = Math.floor(Date.now() / 1000);
    await db.prepare("UPDATE leases SET expires_at = ? WHERE id = ?").bind(now + 600, job.lease).run();
    const kept = await f().deskReply(checker, "keep", { lease: job.lease }, 200, "kept");
    expect(kept.expires_at).toBeGreaterThanOrEqual(now + 1200);
    expect((await f().deskReply(checker, "ask", {}, 409, "lease_held")).lease).toBe(job.lease);
  });
  it("a stale pin is not offered and a resumed ask reports source_changed", async () => {
    const { doc } = await source(), page = doc.pages[0].page;
    await db.prepare("UPDATE units SET settled_at = settled_at + 1 WHERE id = ?").bind(page).run();
    await f().deskReply(checker, "ask", {}, 200, "no_work");
    await db.prepare("UPDATE units SET settled_at = settled_at - 1 WHERE id = ?").bind(page).run();
    const job = await f().deskReply(checker);
    await db.prepare("UPDATE units SET settled_at = settled_at + 1 WHERE id = ?").bind(page).run();
    expect(await f().deskReply(checker, "ask", {}, 409, "source_changed")).toHaveProperty("lease", job.lease);
  });
  it("a closed collection is not offered and invalidates a held check", async () => {
    await source();
    await db.prepare("UPDATE projects SET state = 'paused' WHERE id = ?").bind(collection).run();
    await f().deskReply(checker, "ask", {}, 200, "no_work");
    await db.prepare("UPDATE projects SET state = 'open' WHERE id = ?").bind(collection).run();
    const job = await f().deskReply(checker);
    await db.prepare("UPDATE projects SET state = 'paused' WHERE id = ?").bind(collection).run();
    expect(await f().deskReply(checker, "ask", {}, 409, "source_changed")).toHaveProperty("lease", job.lease);
    const before = await snapshot();
    await f().deskReply(checker, "send", { lease: job.lease, description: agreed }, 409, "project_paused");
    expect(await snapshot()).toEqual(before);
  });
  it.each(["pin", "use", "removed-page", "added-page", "reopened-pins", "reopened-a", "reopened-b"])(
    "a changed source refuses the send without writes (%s)", async change => {
      const { doc } = await source(), job = await f().deskReply(checker);
      const page = doc.pages[0].page;
      if (change === "pin") await db.prepare("UPDATE units SET settled_at = settled_at + 1 WHERE id = ?").bind(page).run();
      if (change === "use") await db.prepare("UPDATE units SET text_use = 'held' WHERE id = ?").bind(page).run();
      if (change === "removed-page") await db.prepare("UPDATE units SET document = ? WHERE id = ?").bind(file + "/d009", page).run();
      if (change === "added-page") await db.prepare(`INSERT INTO units (id, collection, document, file, holder_page, state,
        opened_at, changed_at, text_use, settled_at) VALUES ('added-check-page', ?, ?, ?, 99, 'read_twice', 0, 0, 'publish', 100)`)
        .bind(collection, document, file).run();
      if (change === "reopened-pins") await db.prepare("UPDATE description_checks SET pins = '{}' WHERE document = ?").bind(document).run();
      if (change === "reopened-a" || change === "reopened-b")
        await db.prepare("UPDATE description_checks SET " + (change === "reopened-a" ? "a_event" : "b_event") + " = 0 WHERE document = ?")
          .bind(document).run();
      const before = await snapshot();
      await f().deskReply(checker, "send", { lease: job.lease, description: agreed }, 409, "source_changed");
      expect(await snapshot()).toEqual(before);
    });
  it("a current owner of either reader is refused at send", async () => {
    await source(); const job = await f().deskReply(checker);
    for (const owner of ["check-owner-0", "check-owner-1"]) {
      await db.prepare("UPDATE agents SET owner = ? WHERE id = 'check-agent'").bind(owner).run();
      const before = await snapshot();
      await f().deskReply(checker, "send", { lease: job.lease, description: agreed }, 409, "same_owner");
      expect(await snapshot()).toEqual(before);
    }
  });
  it("a paused agent can send the check it holds", async () => {
    await source(); const job = await f().deskReply(checker);
    await db.prepare("UPDATE agents SET state = 'paused' WHERE id = 'check-agent'").run();
    await f().deskReply(checker, "send", { lease: job.lease, description: agreed }, 200, "received");
    expect(await awards()).toHaveLength(1);
  });
  it("a malformed check description writes nothing", async () => {
    await source(); const job = await f().deskReply(checker), before = await snapshot();
    expect(await f().deskReply(checker, "send", { lease: job.lease, description: { doc_type: 3 } }, 400, "bad_submission"))
      .toHaveProperty("field", "description");
    expect(await snapshot()).toEqual(before);
  });
  it("waiting checks use the oldest row, then document, and exclude live leases", async () => {
    const { project } = await source();
    for (const n of [2, 3]) {
      const extra = await f().document(project, n, 1);
      await f().addPage(extra.pages[0], ["Extra settled sheet", "Extra settled sheet"]);
      await db.prepare(`INSERT INTO description_checks (document, collection, opened_at, pins, a_event, b_event)
        SELECT ?, collection, ?, (SELECT json_group_object(id, settled_at) FROM units WHERE document = ?),
          a_event, b_event FROM description_checks WHERE document = ?`)
        .bind(extra.document, n === 3 ? 5 : 10, extra.document, document).run();
    }
    await db.prepare("UPDATE description_checks SET opened_at = 10 WHERE document = ?").bind(document).run();
    const first = await f().deskReply(checker);
    expect(first.document).toBe(file + "/d003");
    expect(await rows("SELECT kind, document FROM leases WHERE id = ?", first.lease))
      .toEqual([{ kind: "description_check", document: "description/" + first.document }]);
    const second = await f().agent("ordered-check", "check-owner", "gpt", "gpt-6.2-astra");
    expect((await f().deskReply(second)).document).toBe(document);
    const third = await f().agent("ordered-check-last", "check-owner", "claude", "claude-fable-5-2");
    expect((await f().deskReply(third)).document).toBe(file + "/d002");
  });
});

describe("document descriptions: publication", () => {
  const collection = "us-description", file = collection + "/slips", document = file + "/d001";
  const cases = ["Invented Lake (1960)"];
  const agreed = description({ doc_type: "report", doc_date: "1960-12", sightings: "one", conclusion: "astronomical",
    summary: "Report of lights." });
  let environment: Awaited<ReturnType<typeof registryEnv>>, archive: FakeArchive;
  let events: number[], pages: string[];
  const row = () => db.prepare("SELECT * FROM description_checks WHERE document = ?").bind(document)
    .first<{ pins: string; a_event: number; b_event: number; check: number | null; ready_at: number | null; opened_at: number }>();
  const publication = () => db.prepare("SELECT * FROM publications WHERE document = ?").bind(document)
    .first<{ state: string; reason: string; files: string; head: string }>();
  const fixture = () => translationFixtures(() => environment);
  const headers = (text: string) => Object.fromEntries(text.split("\n---\n")[0].split("\n").slice(1)
    .map(line => { const colon = line.indexOf(": "); return [line.slice(0, colon), JSON.parse(line.slice(colon + 2))]; }));
  function built(value: Awaited<ReturnType<typeof bundle>>): Bundle {
    expect(value).not.toHaveProperty("refused"); expect(value).not.toHaveProperty("waiting");
    if ("refused" in value || "waiting" in value) throw new Error("Unexpected publication result");
    return value;
  }
  function descriptionText(value: Bundle) {
    return new TextDecoder().decode(value.files.find(f => f.path.endsWith(".description.md"))!.bytes);
  }
  function gitDescription() {
    const request = archive.writes.find(r => r.url.pathname.endsWith("/git/trees"))!;
    const tree = (request.body as { tree: { path: string; content: string }[] }).tree;
    return tree.find(f => f.path.endsWith(".description.md"))?.content;
  }
  async function tick(at = 2_000_000_000) {
    await db.prepare(`INSERT INTO job_runs (job, last_attempt, last_success, outcome) VALUES ('registry', ?, ?, 'ok')
      ON CONFLICT(job) DO UPDATE SET last_attempt = excluded.last_attempt, last_success = excluded.last_success`)
      .bind(at, at).run();
    return publish(environment, at, archive.fetch, 0);
  }
  async function source(a: Description | null = agreed, b: Description | null = a, language = "en", text = "Report of lights. UNIDENTIFIED FLYING OBJECTS.") {
    const f = fixture();
    const project = await f.project(collection, language);
    await db.prepare("UPDATE projects SET data = json_set(data, '$.famous_cases', json(?)) WHERE id = ?")
      .bind(JSON.stringify(cases), collection).run();
    const doc = await f.document(project, 1, 3); pages = doc.pages.map(p => p.page);
    await db.prepare(`INSERT INTO registry_files (path, blob, "commit") VALUES (?, ?, ?)`)
      .bind("projects/" + file + ".yaml", "b".repeat(40), "c".repeat(40)).run();
    for (const [id, handle] of [["publication-a", "paper_reader"], ["publication-b", "cloud_reader"], ["publication-check", "lake_checker"]]) {
      await crashTestDummy(id); await db.prepare("UPDATE people SET handle = ? WHERE id = ?").bind(handle, id).run();
    }
    const keys = [await f.agent("publication-agent-a", "publication-a", "grok", "invented-a"),
      await f.agent("publication-agent-b", "publication-b", "gemini", "invented-b")];
    await fooFighter("publication-agent-check", "publication-check", "gpt", "gpt-6.2-astra");
    await db.prepare(`INSERT INTO leases (id, agent, collection, document, taken_at, expires_at, ended_at, kind)
      VALUES ('publication-cut', 'publication-agent-a', ?, ?, 1, 1201, 2, 'cutting')`).bind(collection, file).run();
    await db.prepare(`INSERT INTO events (at, kind, action, idem_key, collection, item, n, detail)
      VALUES (2, 'work', 'cutting', 'cut:publication-cut', ?, ?, 1, ?)`)
      .bind(collection, file, JSON.stringify({ documents: { [document]: [11, 13] }, retired: [] })).run();
    events = [];
    for (const [i, key] of keys.entries()) {
      const job = await f.deskReply(key, "ask", { project: collection });
      expect(job.document).toBe(document); expect(job.pages).toHaveLength(3);
      await f.deskReply(key, "send", { lease: job.lease, pages: job.pages!.map(p => ({ ...p, text })),
        ...([a, b][i] === null ? {} : { description: [a, b][i] }) }, 200, "received");
      events.push((await db.prepare("SELECT id FROM events WHERE idem_key = ? AND kind = 'lease'")
        .bind(job.lease + ":ended").first<number>("id"))!);
    }
    if (language !== "en") {
      for (const [i, family] of ["gpt", "claude", "gemini"].entries()) {
        const key = await f.translator("publication-translator-" + i, family);
        await db.prepare("UPDATE people SET handle = ? WHERE id = ?")
          .bind("translation_reader_" + i, "publication-translator-" + i + "-owner").run();
        const job = await f.deskReply(key, "ask", { project: collection });
        await f.deskReply(key, "send", { lease: job.lease,
          passages: job.passages.map(p => ({ id: p.id, text: "Air Force report of lights." })) }, 200, "received");
      }
    }
    return doc;
  }
  async function sent(value: Description) {
    const inserted = await db.prepare(`INSERT INTO events
      (at, kind, action, idem_key, ref, agent, person, family, model, collection, document, detail)
      SELECT 1900000000, 'lease', 'submitted', 'publication-check:ended', 'publication-check', id, owner, family, model, ?, ?, ?
      FROM agents WHERE id = 'publication-agent-check' RETURNING id`)
      .bind(collection, document, JSON.stringify({ description: value })).first<number>("id");
    await db.prepare('UPDATE description_checks SET "check" = ?, ready_at = 1900000000 WHERE document = ?')
      .bind(inserted, document).run();
  }
  beforeEach(async () => {
    environment = await registryEnv(); archive = new FakeArchive();
    vi.spyOn(globalThis, "fetch").mockImplementation(() => { throw new Error("Unexpected outbound request"); });
  });
  afterEach(() => vi.restoreAllMocks());

  it("the described-reading lookup uses the event key index", async () => {
    for (const side of ["a", "b"]) {
      const { results } = await db.prepare("EXPLAIN QUERY PLAN " + describedReadingSql)
        .bind(side, document).all<{ detail: string }>();
      const plan = results.map(row => row.detail).join("\n");
      expect(plan).not.toMatch(/\bSCAN (?:t|s)\b/);
      for (const alias of ["t", "s"]) {
        expect(plan).toMatch(new RegExp(`SEARCH ${alias} USING INDEX \\S+ \\(kind=\\? AND idem_key=\\?\\)`));
      }
    }
  });

  it("Agreed fields settle with no extra job", async () => {
    await source(); await tick();
    expect(headers(gitDescription()!)["x-stillalone-facts"]).toMatchObject({ doc_type: "report", doc_date: "1960-12" });
    expect(await row()).toBeNull(); expect((await publication())!.state).toBe("open");
  });
  it("The coarser date settles", async () => {
    await source(agreed, { ...agreed, doc_date: "1960-12-06" }); await tick();
    expect(headers(gitDescription()!)["x-stillalone-facts"].doc_date).toBe("1960-12"); expect(await row()).toBeNull();
  });
  it("A summary that fails the check is replaced by the other reader's", async () => {
    await source({ ...agreed, summary: "UFO report." }, agreed); await tick();
    expect(headers(gitDescription()!)).toMatchObject({ description: agreed.summary, "x-stillalone-summary": "r2" });
  });
  it("A summary is checked against the English", async () => {
    await source({ ...agreed, summary: "Air Force report." }, agreed, "pt", "Registro de luzes."); await tick();
    expect(headers(gitDescription()!)).toMatchObject({ description: "Air Force report.", "x-stillalone-summary": "r1" });
  });
  it("A description of another page set is not used", async () => {
    await source();
    await db.prepare("UPDATE units SET document = ? WHERE id = ?").bind(file + "/d002", pages[2]).run();
    await tick(); expect(gitDescription()).toBeUndefined(); expect(await row()).toBeNull();
    expect((await publication())!.state).toBe("open");
  });
  it("A document read without two descriptions is published without one", async () => {
    await source(null, agreed); await tick();
    expect(gitDescription()).toBeUndefined(); expect(await row()).toBeNull(); expect((await publication())!.state).toBe("open");
  });
  it("An agreed named case is linked with no check", async () => {
    await source({ ...agreed, named_case: cases[0] }); await tick();
    expect(headers(gitDescription()!)["x-stillalone-facts"].named_case).toBe(cases[0]); expect(await row()).toBeNull();
  });
  it("A split named case goes to the check", async () => {
    await source({ ...agreed, named_case: cases[0] }, agreed); await tick();
    expect(await row()).toMatchObject({ a_event: events[0], b_event: events[1], ready_at: null });
    expect(await publication()).toBeNull(); expect(archive.pulls.size).toBe(0);
    expect(await candidate(db)).toBeNull(); expect(await ready(db, document)).toBe(false);
    await sent({ ...agreed, named_case: cases[0] }); await tick(2_000_000_060);
    expect(headers(gitDescription()!)["x-stillalone-facts"].named_case).toBe(cases[0]);
  });
  it("A check cannot link a split named case it does not name", async () => {
    await source({ ...agreed, named_case: cases[0] }, agreed); await tick(); await sent(agreed); await tick(2_000_000_060);
    const h = headers(gitDescription()!); expect(h["x-stillalone-facts"].named_case).toBe(""); expect(h.tags).not.toContain(cases[0]);
  });
  it("The check settles a split with one reader", async () => {
    await source(agreed, { ...agreed, conclusion: "not_stated" }); await tick(); await sent(agreed); await tick(2_000_000_060);
    const h = headers(gitDescription()!);
    expect(h["x-stillalone-facts"].conclusion).toBe("astronomical");
    expect(h["x-stillalone-readings"].check).toEqual({ reader: "lake_checker", model: "gpt-6.2-astra", description: agreed });
    expect(archive.commits.get((await publication())!.head)!.message).toContain("Co-authored-by: lake_checker");
    await db.prepare("UPDATE people SET project = 1 WHERE id = 'publication-check'").run();
    expect(built(await bundle(environment, document)).credits).not.toContain("lake_checker");
    await db.prepare("UPDATE people SET project = 0, deleted_at = 1900000001 WHERE id = 'publication-check'").run();
    const deleted = built(await bundle(environment, document));
    expect(deleted.credits).not.toContain("lake_checker");
    expect(headers(descriptionText(deleted))["x-stillalone-readings"].check.reader).toBe("former volunteer");
  });
  it("A check that agrees with neither leaves the field empty", async () => {
    await source({ ...agreed, event_date: "1960-12-06" }, { ...agreed, event_date: "1960-12-05" });
    await tick(); await sent({ ...agreed, event_date: "1960-11-30" }); await tick(2_000_000_060);
    expect(headers(gitDescription()!)["x-stillalone-facts"].event_date).toBe("");
  });
  it.each(["en", "pt"])("The sixth file lands with the document (%s)", async language => {
    await source(agreed, agreed, language); await tick(); const r = (await publication())!;
    archive.verify(r.head); await tick(2_000_000_060); await tick(2_000_000_120);
    const detail = JSON.parse((await db.prepare("SELECT detail FROM events WHERE kind = 'finished' AND document = ?")
      .bind(document).first<string>("detail"))!);
    expect(Object.keys(detail.files)).toHaveLength(language === "en" ? 6 : 7);
    const path = Object.keys(detail.files).find(p => p.endsWith("/d001.description.md"))!;
    expect(path).toBeDefined(); expect(detail.files[path]).toBe(await hash(gitDescription()!));
    expect((await publication())!.state).toBe("merged");
  });
  it("a waiting tick spends the creation", async () => {
    await source(agreed, { ...agreed, doc_type: "letter" });
    const extra = await fixture().document({ collection, file }, 2, 1);
    await fooFighter("reader-a", "publication-a", "grok", "invented-a");
    await fooFighter("reader-b", "publication-b", "gemini", "invented-b");
    await fixture().addPage(extra.pages[0], ["Report of lights.", "Report of lights."], 0, 2_000_000_010);
    await db.prepare(`INSERT INTO leases (id, agent, collection, document, taken_at, expires_at, ended_at, kind)
      VALUES ('publication-recut', 'publication-agent-a', ?, ?, 3, 1203, 4, 'cutting')`).bind(collection, file).run();
    await db.prepare(`INSERT INTO events (at, kind, action, idem_key, collection, item, n, detail)
      VALUES (4, 'work', 'cutting', 'cut:publication-recut', ?, ?, 2, ?)`)
      .bind(collection, file, JSON.stringify({ documents: { [document]: [11, 13], [extra.document]: [21, 21] }, retired: [] })).run();
    await tick(); expect(await row()).not.toBeNull(); expect(await rows("SELECT * FROM publications")).toEqual([]);
    expect(archive.pulls.size).toBe(0);
    expect(await candidate(db)).toMatchObject({ document: extra.document });
  });
  it("overlapping ticks keep one check row", async () => {
    await source(agreed, { ...agreed, doc_type: "letter" });
    await db.prepare("INSERT INTO job_runs (job, last_attempt, last_success) VALUES ('registry', 2000000000, 2000000000)").run();
    let arrived = 0, release!: () => void;
    const both = new Promise<void>(resolve => { release = resolve; });
    const scans = new Proxy(environment.SCANS, { get(target, property) {
      if (property === "get") return async (key: string) => {
        if (++arrived <= 2) { if (arrived === 2) release(); await both; }
        return target.get(key);
      };
      const value = Reflect.get(target, property); return typeof value === "function" ? value.bind(target) : value;
    } });
    const shared = { ...environment, SCANS: scans };
    await Promise.all([publish(shared, 2_000_000_000, archive.fetch, 0), publish(shared, 2_000_000_000, archive.fetch, 0)]);
    expect(await rows("SELECT * FROM description_checks")).toHaveLength(1); expect(await publication()).toBeNull();
    const first = await row(); await tick(2_000_000_060); expect(await row()).toEqual(first); expect(archive.pulls.size).toBe(0);
  });
  it("a stale unsent check does not block and is re-pinned", async () => {
    await source(agreed, { ...agreed, doc_type: "letter" }); await tick();
    await db.prepare("UPDATE units SET settled_at = settled_at + 1 WHERE id = ?").bind(pages[0]).run();
    expect(await candidate(db)).toMatchObject({ document }); expect(await ready(db, document)).toBe(true);
    const previous = (await row())!; await tick(2_000_000_060); const next = (await row())!;
    expect(JSON.parse(next.pins)[pages[0]]).toBe(JSON.parse(previous.pins)[pages[0]] + 1);
    expect(next).toMatchObject({ ready_at: null, check: null, opened_at: 2_000_000_060 }); expect(await publication()).toBeNull();
  });
  it("a sent check whose pins changed is ignored and reopened", async () => {
    await source(agreed, { ...agreed, doc_type: "letter" }); await tick(); await sent(agreed);
    await db.prepare("UPDATE units SET settled_at = settled_at + 1 WHERE id = ?").bind(pages[0]).run();
    await tick(2_000_000_060);
    expect(await row()).toMatchObject({ check: null, ready_at: null, opened_at: 2_000_000_060 });
    expect(await publication()).toBeNull(); expect(archive.pulls.size).toBe(0);
  });
  it.each(["a_event", "b_event"])("a sent check for another reader submission is ignored (%s)", async side => {
    await source(agreed, { ...agreed, doc_type: "letter" }); await tick(); await sent(agreed);
    await db.prepare("UPDATE description_checks SET " + side + " = 0 WHERE document = ?").bind(document).run();
    await tick(2_000_000_060);
    expect(await row()).toMatchObject({ a_event: events[0], b_event: events[1], check: null, ready_at: null });
    expect(await publication()).toBeNull(); expect(archive.pulls.size).toBe(0);
  });
  it("an unsent check must pin exactly the current page set", async () => {
    await source(agreed, { ...agreed, doc_type: "letter" }); await tick();
    for (const pins of [{}, { ...JSON.parse((await row())!.pins), absent: 123 }]) {
      await db.prepare("UPDATE description_checks SET pins = ? WHERE document = ?").bind(JSON.stringify(pins), document).run();
      expect(await candidate(db)).toMatchObject({ document }); expect(await ready(db, document)).toBe(true);
    }
  });
  it("the opening recovery path fails waiting evidence", async () => {
    await source(agreed, { ...agreed, doc_type: "letter" });
    await db.prepare(`INSERT INTO publications (document, revision, file, repository, branch, files, state, opened_at)
      VALUES (?, 1, ?, 'stillaloneorg/archive-staging', 'publish/invented-opening', '{}', 'opening', 1999999990)`)
      .bind(document, file).run();
    await tick(); expect(await publication()).toMatchObject({ state: "failed", reason: "evidence" });
    expect(archive.pulls.size).toBe(0); expect(await row()).toBeNull();
  });
  it.each([false, true])("the Git private-name sentinel stays only in raw descriptions when supplied (%s)", async supplied => {
    const sentinel = "Invented Neral Voss";
    await source({ ...agreed, sightings: "none", place: supplied ? sentinel : "" }, { ...agreed, sightings: "none" }, "en", "Report of lights. " + sentinel);
    await tick(); const text = gitDescription()!, h = headers(text);
    for (const [key, value] of Object.entries(h)) if (key !== "x-stillalone-readings") expect(JSON.stringify(value)).not.toContain(sentinel);
    expect(JSON.stringify(h["x-stillalone-readings"]).includes(sentinel)).toBe(supplied);
    expect(archive.blobs.size).toBeGreaterThan(0);
    const tree = archive.writes.find(r => r.url.pathname.endsWith("/git/trees"))!.body as { tree: { path: string; content: string }[] };
    expect(tree.tree.find(f => f.path.endsWith("/d001.md"))!.content).toContain(sentinel);
  });
});

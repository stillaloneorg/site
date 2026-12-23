export const descriptionKeys = [
  "printed_title", "doc_type", "doc_date", "issuer", "named_case", "sightings", "sightings_count",
  "event_date", "place", "region", "country", "conclusion", "conclusion_words", "summary",
] as const;

export type Description = Record<Exclude<typeof descriptionKeys[number], "sightings_count">, string> & {
  sightings_count: number | null;
};

type Facts = Pick<Description, "doc_type" | "doc_date" | "named_case" | "sightings" | "event_date" | "region" | "country" | "conclusion">;

export type SettledDescription = {
  facts: Facts;
  printed: Pick<Description, "printed_title" | "issuer" | "place" | "conclusion_words" | "sightings_count">;
  summary: string;
  summarySource: "r1" | "r2" | "facts";
  checks: { r1: "passed" | "failed"; r2: "passed" | "failed" };
  factsSentence: string;
  title: string;
  tags: string[];
  chips: { kind: "date" | "place" | "organisation" | "case"; text: string }[];
};

export function validDescription(value: unknown): Description | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) return null;
  const source = value as Record<string, unknown>;
  const result = {} as Description;
  for (const key of descriptionKeys) {
    const item = Object.hasOwn(source, key) ? source[key] : key === "sightings_count" ? null : "";
    if (key === "sightings_count") {
      if (item !== null && (typeof item !== "number" || !Number.isInteger(item) || item < 1 || item > 9999)) return null;
      result[key] = item;
    } else {
      if (typeof item !== "string" || item.length > 1000) return null;
      result[key] = item;
    }
  }
  return result;
}

const typeLabels: Record<string, string> = {
  letter: "Letter", message: "Message", report: "Report", form: "Form", statement: "Statement",
  press: "Press cutting", list: "List", image: "Image", cover: "Cover sheet", other: "Document",
};
const conclusionLabels: Record<string, string> = {
  unidentified: "unidentified", astronomical: "astronomical", aircraft: "aircraft", balloon: "balloon",
  other_explained: "other explained cause", insufficient_data: "insufficient data", open: "still open",
};
const states: Record<string, string> = {
  "US-AL": "Alabama", "US-AK": "Alaska", "US-AZ": "Arizona", "US-AR": "Arkansas", "US-CA": "California",
  "US-CO": "Colorado", "US-CT": "Connecticut", "US-DE": "Delaware", "US-FL": "Florida", "US-GA": "Georgia",
  "US-HI": "Hawaii", "US-ID": "Idaho", "US-IL": "Illinois", "US-IN": "Indiana", "US-IA": "Iowa",
  "US-KS": "Kansas", "US-KY": "Kentucky", "US-LA": "Louisiana", "US-ME": "Maine", "US-MD": "Maryland",
  "US-MA": "Massachusetts", "US-MI": "Michigan", "US-MN": "Minnesota", "US-MS": "Mississippi", "US-MO": "Missouri",
  "US-MT": "Montana", "US-NE": "Nebraska", "US-NV": "Nevada", "US-NH": "New Hampshire", "US-NJ": "New Jersey",
  "US-NM": "New Mexico", "US-NY": "New York", "US-NC": "North Carolina", "US-ND": "North Dakota", "US-OH": "Ohio",
  "US-OK": "Oklahoma", "US-OR": "Oregon", "US-PA": "Pennsylvania", "US-RI": "Rhode Island", "US-SC": "South Carolina",
  "US-SD": "South Dakota", "US-TN": "Tennessee", "US-TX": "Texas", "US-UT": "Utah", "US-VT": "Vermont",
  "US-VA": "Virginia", "US-WA": "Washington", "US-WV": "West Virginia", "US-WI": "Wisconsin", "US-WY": "Wyoming",
  "US-DC": "District of Columbia", "US-AS": "American Samoa", "US-GU": "Guam", "US-MP": "Northern Mariana Islands",
  "US-PR": "Puerto Rico", "US-UM": "United States Minor Outlying Islands", "US-VI": "Virgin Islands",
};
const countries: Record<string, string> = {
  US: "United States", BR: "Brazil", GB: "United Kingdom", FR: "France", CA: "Canada", AU: "Australia",
  AR: "Argentina", CL: "Chile", MX: "Mexico", UY: "Uruguay", PE: "Peru",
};
const dateForm = /^\d{4}(-\d{2}(-\d{2})?)?$/;

function fold(value: string): string {
  return value.toLowerCase().replace(/\s+/g, " ").trim();
}

function normalise(value: Description, namedCases: string[]): Description {
  const result = { ...value };
  for (const key of descriptionKeys) if (key !== "sightings_count") result[key] = value[key].trim();
  if (!Object.hasOwn(typeLabels, result.doc_type)) result.doc_type = "";
  if (!["one", "several", "none"].includes(result.sightings)) result.sightings = "";
  if (!Object.hasOwn(conclusionLabels, result.conclusion) && result.conclusion !== "not_stated") result.conclusion = "";
  for (const key of ["doc_date", "event_date"] as const) if (!dateForm.test(result[key])) result[key] = "";
  if (!/^[A-Z]{2}$/.test(result.country)) result.country = "";
  if (!/^[A-Z]{2}-[A-Z0-9]{1,3}$/.test(result.region)) result.region = "";
  if (!namedCases.includes(result.named_case)) result.named_case = "";
  return result;
}

// null is a dispute; the empty string is an agreed empty value.
function compare(a: string, b: string, date: boolean): string | null {
  if (a === b) return a;
  if (date && dateForm.test(a) && dateForm.test(b)) {
    if (b.startsWith(a + "-")) return a;
    if (a.startsWith(b + "-")) return b;
  }
  return null;
}

function checked(a: string, b: string, check: string, date: boolean): string {
  return compare(a, check, date) ?? compare(b, check, date) ?? "";
}

export function textCheck(summary: string, texts: string[]): boolean {
  if (!summary.trim() || summary.length > 250) return false;
  const sources = texts.map(text => text.toLowerCase());
  const found = (token: string, number: boolean) => sources.some(source => {
    const value = token.toLowerCase();
    let at = source.indexOf(value);
    while (at !== -1) {
      const before = source.slice(0, at), after = source.slice(at + value.length);
      // A "." or "," next to a digit is part of the number; a quote or hyphen joins only letters or digits.
      if (number ? !/\d[.,]?$/.test(before) && !/^[.,]?\d/.test(after)
        : !/[\p{L}\p{N}]['’-]?$/u.test(before) && !/^['’-]?[\p{L}\p{N}]/u.test(after)) return true;
      at = source.indexOf(value, at + 1);
    }
    return false;
  });
  const numbers = summary.match(/\d(?:[\d.,\/½]*\d)?½?/g) ?? [];
  const words = (summary.match(/[\p{L}\p{N}'’-]+/gu) ?? []).map(word => word.replace(/^['’-]+|['’-]+$/gu, ""))
    .filter(word => /^\p{Lu}/u.test(word));
  return numbers.every(token => found(token, true)) && words.every(token => found(token, false));
}

function countryName(code: string): string {
  if (!code) return "";
  try {
    const name = new Intl.DisplayNames(["en"], { type: "region" }).of(code);
    if (name && name !== code) return name;
  } catch {
    // The fixed catalogue-country names also work without runtime locale data.
  }
  return countries[code] ?? "";
}

export function titleFor(facts: Facts, place: string, issuer: string, document: string): string {
  const type = typeLabels[facts.doc_type] ?? "Document";
  const date = facts.doc_date ? ", " + facts.doc_date : "";
  if (facts.named_case) return `${facts.named_case}: ${type.toLowerCase()}${date}`;
  const region = states[facts.region] ?? "", country = countryName(facts.country);
  const parts = [place, ...[region, country].filter(part => part && !fold(place).includes(fold(part)))].filter(Boolean);
  if (facts.sightings === "one" && parts.length) {
    return `${type} on a sighting ${place ? "at" : "in"} ${parts.join(", ")}${date}`;
  }
  if (issuer) return `${type} from ${issuer}${date}`;
  return `${type}${date} (${document})`;
}

export function factsSentence(facts: Facts, place: string, issuer: string): string {
  const type = (typeLabels[facts.doc_type] ?? "Document").toLowerCase();
  let sentence = `${/^[aeiou]/.test(type) ? "An" : "A"} ${type}`;
  if (issuer) sentence += " from " + issuer;
  if (facts.doc_date) sentence += ", written " + facts.doc_date;
  if (facts.sightings === "one") {
    sentence += ", about one sighting";
    if (place) sentence += " at " + place;
    if (facts.event_date) sentence += " on " + facts.event_date;
  } else if (facts.sightings === "several") sentence += ", about several sightings";
  else if (facts.sightings === "none") sentence += ", about no sighting";
  sentence += ".";
  if (conclusionLabels[facts.conclusion]) sentence += " Verdict: " + conclusionLabels[facts.conclusion] + ".";
  return sentence;
}

export function settleDescription(input: {
  a: Description; b: Description; check?: Description | null; namedCases: string[];
  original: string; english: string | null; document: string;
}): { waiting: true } | SettledDescription {
  const a = normalise(input.a, input.namedCases), b = normalise(input.b, input.namedCases);
  const check = input.check ? normalise(input.check, input.namedCases) : null;
  const sightings = compare(a.sightings, b.sightings, false);
  if (sightings === null && !check) return { waiting: true };
  const facts: Facts = { doc_type: "", doc_date: "", named_case: "",
    sightings: sightings ?? checked(a.sightings, b.sightings, check!.sightings, false),
    event_date: "", region: "", country: "", conclusion: "" };
  for (const key of ["doc_type", "doc_date", "named_case"] as const) {
    const value = compare(a[key], b[key], key === "doc_date");
    if (value === null && !check) return { waiting: true };
    facts[key] = value ?? checked(a[key], b[key], check![key], key === "doc_date");
  }
  if (facts.sightings === "one") {
    for (const key of ["event_date", "region", "country", "conclusion"] as const) {
      const date = key === "event_date";
      if (a.sightings === "one" && b.sightings === "one") {
        const value = compare(a[key], b[key], date);
        if (value === null && !check) return { waiting: true };
        facts[key] = value ?? (check?.sightings === "one" ? checked(a[key], b[key], check[key], date) : "");
      } else if (check?.sightings === "one") {
        const reader = a.sightings === "one" ? a : b;
        facts[key] = compare(reader[key], check[key], date) ?? "";
      }
    }
  }

  const original = fold(input.original);
  const found = (value: string) => !!value && original.includes(fold(value));
  const printedValue = (key: "printed_title" | "issuer" | "place" | "conclusion_words") =>
    found(a[key]) ? a[key] : found(b[key]) ? b[key] : "";
  const numbers = (input.original.match(/\d+/g) ?? []).map(Number);
  const countFound = (value: number | null) => value !== null && numbers.includes(value);
  const printed: SettledDescription["printed"] = {
    printed_title: printedValue("printed_title"), issuer: printedValue("issuer"),
    place: facts.sightings === "one" ? printedValue("place") : "",
    conclusion_words: facts.sightings === "one" ? printedValue("conclusion_words") : "",
    sightings_count: facts.sightings === "several"
      ? countFound(a.sightings_count) ? a.sightings_count : countFound(b.sightings_count) ? b.sightings_count : null : null,
  };
  const agreed = (key: "place" | "issuer") => fold(a[key]) === fold(b[key]) && found(a[key]) ? a[key] : "";
  const place = agreed("place"), issuer = agreed("issuer");
  const sentence = factsSentence(facts, place, issuer);
  const texts = input.english === null ? [input.original] : [input.original, input.english];
  const r1 = textCheck(a.summary, texts), r2 = textCheck(b.summary, texts);
  const chips: SettledDescription["chips"] = [];
  if (printed.place) chips.push({ kind: "place", text: printed.place });
  if (facts.event_date) chips.push({ kind: "date", text: facts.event_date });
  if (printed.issuer) chips.push({ kind: "organisation", text: printed.issuer });
  if (facts.named_case) chips.push({ kind: "case", text: facts.named_case });
  return {
    facts, printed, summary: r1 ? a.summary : r2 ? b.summary : sentence, summarySource: r1 ? "r1" : r2 ? "r2" : "facts",
    checks: { r1: r1 ? "passed" : "failed", r2: r2 ? "passed" : "failed" }, factsSentence: sentence,
    title: titleFor(facts, place, issuer, input.document),
    tags: [typeLabels[facts.doc_type] ?? "Document", facts.named_case, states[facts.region] ?? "",
      countryName(facts.country), conclusionLabels[facts.conclusion] ?? ""].filter(Boolean),
    chips,
  };
}

export function descriptionFile(input: {
  settled: SettledDescription; a: Description; b: Description;
  check: { reader: string; model: string; description: Description } | null;
  namedCases: string[]; origin: string; document: string;
  /** Unix seconds of the latest evidence behind the description. */
  at: number;
}): string {
  const { settled, a, b, check, namedCases, origin, document, at } = input;
  const id = document.split("/").at(-1)!;
  const values = {
    type: "Archival document", title: settled.title, description: settled.summary,
    resource: origin + "/archive/" + document, tags: settled.tags,
    // Open Knowledge Format 0.2: sources are entries, and `at` comes from the evidence, so a rebuilt file keeps its bytes.
    sources: [{ resource: id + ".md" }, { resource: "file.yaml" }],
    generated: { by: "process:stillalone-desk", at: new Date(at * 1000).toISOString().replace(".000Z", "Z") }, license: "CC-BY-4.0",
    "x-stillalone-facts": settled.facts, "x-stillalone-printed": settled.printed,
    "x-stillalone-summary": settled.summarySource, "x-stillalone-checks": settled.checks,
    "x-stillalone-facts-sentence": settled.factsSentence, "x-stillalone-named-cases": namedCases,
    "x-stillalone-readings": { r1: a, r2: b, ...(check ? { check } : {}) },
  };
  return ["---", ...Object.entries(values).map(([key, value]) => key + ": " + JSON.stringify(value)),
    "---", settled.summary, ""].join("\n");
}

export function siteOrigin(environment: string): string {
  return environment === "production" ? "https://stillalone.org" : "https://staging.stillalone.org";
}

import type { DescriptionRow } from "./fields";
import { conclusionPath, countryName, usStates } from "./places";

export const conclusions: Record<string, string> = {
  unidentified: "Left unidentified", astronomical: "Explained as astronomical objects",
  aircraft: "Explained as aircraft", balloon: "Explained as balloons", other_explained: "With other explanations",
  insufficient_data: "Closed for insufficient data", open: "Still open",
};

type Sighting = Pick<DescriptionRow, "event_date" | "region" | "sighting_country" | "conclusion" | "named_case" | "sightings">;

// A report covering several sightings still belongs to its case and conclusion.
// Keep the written date out of both the nightly keys and the live predicates.
export function sightingKeys(copy: Sighting) {
  const one = copy.sightings === "one";
  const code = copy.sighting_country ?? "";
  const name = one && /^[a-z]{2}$/i.test(code) ? countryName(code) : null;
  const country = name ? code.toLowerCase() : null;
  const region = country === "us" ? copy.region?.match(/^US-([A-Z]{2})$/)?.[1].toLowerCase() : null;
  const state = region && Object.hasOwn(usStates, region) ? region : null;
  const dateYear = copy.event_date?.match(/^\d{4}/)?.[0] ?? null;
  const year = one ? dateYear : null;
  return { name, country, state, undetermined: one && !country, year, dateYear,
    decade: year ? year.slice(0, 3) + "0s" : null, namedCase: copy.named_case,
    conclusion: conclusionPath(copy.conclusion) ? copy.conclusion : null };
}

// The Archive resolves the slug against the same browse_pages rows that supply the controls.
// Alias the copy as c. Both callers bind the snapshot or the FTS expression first.
export function copyFilters(params: URLSearchParams, namedCase?: string) {
  const sql: string[] = [], bindings: string[] = [];
  const bind = (value: string) => { bindings.push(value); return "?" + (bindings.length + 1); };
  const place = params.get("place"), year = params.get("year"), conclusion = params.get("conclusion");
  if (place && /^[a-z]{2}$/.test(place) && countryName(place)) {
    sql.push(`c.sightings = 'one' AND c.sighting_country = ${bind(place.toUpperCase())} COLLATE NOCASE`);
  } else if (place && /^us-[a-z]{2}$/.test(place) && Object.hasOwn(usStates, place.slice(3))) {
    sql.push(`c.sightings = 'one' AND c.sighting_country = 'US' COLLATE NOCASE AND c.region = ${bind(place.toUpperCase())}`);
  }
  if (year && /^\d{4}$/.test(year)) sql.push(`c.sightings = 'one' AND substr(c.event_date, 1, 4) = ${bind(year)}`);
  if (namedCase) sql.push(`c.named_case = ${bind(namedCase)}`);
  if (conclusion && conclusionPath(conclusion)) sql.push(`c.conclusion = ${bind(conclusion)}`);
  for (const field of ["country", "collection", "language"]) {
    const value = params.get(field);
    if (value) sql.push(`c.${field} = ${bind(value)}`);
  }
  if (params.get("english") === "1") sql.push("c.english = 1");
  for (const [key, comparison] of [["from", ">="], ["to", "<="]]) {
    const value = params.get(key);
    if (value && /^\d{4}$/.test(value)) sql.push(`substr(c.date, 1, 4) ${comparison} ${bind(value)}`);
  }
  return { where: sql.length ? " AND " + sql.join(" AND ") : "", bindings };
}

import data from "./catalogue.json";

export const kindLabels = [
  "National archives and presidential libraries",
  "Universities and museums",
  "Parliaments and courts",
  "Armed forces and defence ministries",
  "Space and science agencies",
  "Regional governments",
  "Police",
  "Civil aviation",
  "Intelligence services",
] as const;

type Totals = { measured: number; stated: number; claimed: number };
type Pages = { value: number; as_written: string } | null;
export type Catalogue = {
  meta: { made: string; source_sha256: string; primaries: number; countries: number; totals: Totals };
  countries: Record<string, Totals & { name: string; collections: number }>;
  collections: {
    id: string; country: string; english: string; original: string; holder: string;
    kind: typeof kindLabels[number] | null; access: string; years: string; languages: string;
    landing: string | null; parent: string | null;
    pages: { measured: Pages; stated: Pages; claimed: Pages };
  }[];
};

export const catalogue: Catalogue = data as Catalogue;
// The catalogue's years carry the researcher's note after the range ("1978–2002 (third party, …)"). Pages show the range.
export const shortYears = (years: string | undefined) => years?.split(/ \(|\. /)[0] || undefined;

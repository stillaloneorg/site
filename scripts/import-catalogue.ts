import { createHash } from "node:crypto";
import type { Catalogue } from "../src/archive/catalogue.ts";

const countryNames: Record<string, string> = {
  AR: "Argentina", AT: "Austria", AU: "Australia", BE: "Belgium", BG: "Bulgaria", BR: "Brazil", CA: "Canada",
  CH: "Switzerland", CL: "Chile", CN: "China", CO: "Colombia", CR: "Costa Rica", CZ: "Czechia", DE: "Germany",
  DK: "Denmark", DZ: "Algeria", EE: "Estonia", ES: "Spain", ET: "Ethiopia", FK: "Falkland Islands",
  FR: "France", GB: "United Kingdom", HK: "Hong Kong", HN: "Honduras", ID: "Indonesia", IE: "Ireland", IL: "Israel",
  IN: "India", INT: "International bodies", IS: "Iceland", IT: "Italy", JE: "Jersey", JO: "Jordan", JP: "Japan",
  KE: "Kenya", KR: "South Korea", LR: "Liberia", LU: "Luxembourg", LV: "Latvia", MA: "Morocco",
  MX: "Mexico", MY: "Malaysia", NG: "Nigeria", NL: "Netherlands", NO: "Norway", NZ: "New Zealand",
  PE: "Peru", PH: "Philippines", PL: "Poland", PT: "Portugal", RU: "Russia", SE: "Sweden", SG: "Singapore", SM: "San Marino",
  TH: "Thailand", TR: "Turkey", TW: "Taiwan", UA: "Ukraine", UG: "Uganda", US: "United States", UY: "Uruguay",
  UZ: "Uzbekistan", VN: "Vietnam", ZA: "South Africa",
};
const kinds: Record<string, Catalogue["collections"][number]["kind"]> = {
  "national archive or presidential library": "National archives and presidential libraries",
  "university or museum (donated papers)": "Universities and museums",
  "parliament or court": "Parliaments and courts",
  "armed forces or defence ministry": "Armed forces and defence ministries",
  "space or science agency": "Space and science agencies",
  "subnational government": "Regional governments",
  "police or gendarmerie": "Police",
  "civil aviation": "Civil aviation",
  "intelligence or security": "Intelligence services",
  "other or unknown": null,
  "international body": null,
};
const tiers = { measured: "measured", stated: "stated_by_holder", claimed: "claimed_by_others" } as const;
type Tier = typeof tiers[keyof typeof tiers];
type Figure = { value: number | null; as_written: string; counts_under_rule: boolean };
type Collection = {
  id: string; role: "primary" | "aggregator" | "official mirror" | "unofficial mirror";
  name: { english: string; original: string; aliases: string[] };
  country: string; holder: string; kind_of_holder: string; access: string; years: string; languages: string;
  addresses: { landing?: string | null }; size: { pages?: Partial<Record<Tier, Figure>> };
  parent_id: string | null; children: string[]; in_totals: boolean;
};

function landing(value: string | null | undefined) {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? value : null;
  } catch { return null; }
}

export function buildCatalogue(sourceBytes: Uint8Array): string {
  const source: { meta: { made: string; primaries: number }; rollup_own_only: string[]; collections: Collection[] } =
    JSON.parse(new TextDecoder().decode(sourceBytes));
  const primaries = source.collections.filter(c => c.role === "primary").sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  if (source.meta.primaries !== primaries.length) throw new Error("Primary count mismatch");
  for (const c of source.collections) {
    if (!Object.hasOwn(countryNames, c.country)) throw new Error(`Unknown country code: ${c.country}`);
    for (const tier of Object.values(tiers)) {
      const figure = c.size.pages?.[tier];
      if (figure && figure.value !== null &&
          (typeof figure.value !== "number" || !Number.isFinite(figure.value) || figure.value < 0)) {
        throw new Error(`Invalid page figure: ${c.id} ${tier}`);
      }
    }
  }
  const by = new Map(source.collections.map(c => [c.id, c]));
  const ownOnly = new Set(source.rollup_own_only);
  function total(c: Collection, tier: Tier): number {
    if (c.role !== "primary" || !c.in_totals) return 0;
    const kids = c.children.reduce((sum, child) => sum + total(by.get(child)!, tier), 0);
    const s = c.size.pages?.[tier];
    const own = s && s.counts_under_rule && s.value !== null ? s.value : null;
    if (own === null) return kids;
    if (ownOnly.has(c.id) || own >= kids) return own;
    return kids;
  }
  const countries: Catalogue["countries"] = {};
  for (const c of primaries) {
    const country = countries[c.country] ??= { name: countryNames[c.country], collections: 0, measured: 0, stated: 0, claimed: 0 };
    country.collections++;
    if (!c.parent_id) for (const key of ["measured", "stated", "claimed"] as const) country[key] += total(c, tiers[key]);
  }
  const totals = { measured: 0, stated: 0, claimed: 0 };
  for (const country of Object.values(countries)) {
    for (const key of ["measured", "stated", "claimed"] as const) totals[key] += country[key];
  }
  const data: Catalogue = {
    meta: {
      made: source.meta.made, source_sha256: createHash("sha256").update(sourceBytes).digest("hex"),
      primaries: primaries.length, countries: Object.keys(countries).length, totals,
    },
    countries,
    collections: primaries.map(c => {
      const pages = (tier: Tier) => {
        const s = c.size.pages?.[tier];
        return s && s.value !== null ? { value: s.value, as_written: s.as_written } : null;
      };
      return {
        id: c.id, country: c.country, english: c.name.english, original: c.name.original.replace(/^\*(.*)\*$/s, "$1"),
        holder: c.holder, kind: kinds[c.kind_of_holder] ?? null, access: c.access, years: c.years, languages: c.languages,
        landing: landing(c.addresses.landing), parent: c.parent_id,
        pages: { measured: pages("measured"), stated: pages("stated_by_holder"), claimed: pages("claimed_by_others") },
      };
    }),
  };
  return JSON.stringify(data, (_key, value) => value && typeof value === "object" && !Array.isArray(value)
    ? Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]])) : value) + "\n";
}

async function run(path: string) {
  const fs = await import("node:fs/promises");
  const data = buildCatalogue(await fs.readFile(path));
  const out = new URL("../src/archive/catalogue.json", import.meta.url);
  const temp = new URL("../src/archive/catalogue.json.tmp", import.meta.url);
  await fs.writeFile(temp, data);
  await fs.rename(temp, out);
  const catalogue: Catalogue = JSON.parse(data);
  for (const [tier, value] of Object.entries(catalogue.meta.totals)) console.log(tier, value);
}

const argv = globalThis.process?.argv;
if (argv?.[1] && import.meta.url.startsWith("file:") && (await import("node:url")).pathToFileURL(argv[1]).href === import.meta.url) {
  try {
    if (argv.length !== 3) throw new Error("Usage: node scripts/import-catalogue.ts <collections.json>");
    await run(argv[2]);
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Catalogue import failed");
    process.exitCode = 1;
  }
}

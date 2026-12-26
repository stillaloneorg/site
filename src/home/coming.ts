// The 17 planned science projects (design.md D-7 of redesign-site-navigation), in Roadmap's order: the seven
// checking projects, then the ten detector contests. Home, Take part and Progress read their stamps, openers and
// denominators from here, so the three pages agree. Change it only by a reviewed change.
//
// Stamps follow Fred's NQ2a: Solar images, Ships' logbooks and Martian sky are In preparation, the other 14 On the list.
// Openers come from the Roadmap's "needs" for each group (src/pages/roadmap.tsx) and, for the three in preparation,
// from the approved drawing (docs/mockups/nav-take-part.html).
//
// Figures (Fred NQ1a): written by the integrator from Fred's fact sheets (paths under iCloud stillalone/05-fact-sheets),
// for Fred to check in the part A pull request. `scale` is the units one cell of the Progress sky stands for, so each
// grid has at most about 200 cells. A project without a sourced figure shows no number.

/** The 17 drawings' sprite (Fred NB1a, decision 418), written by scripts/science-sprite.ts; Take part's frames use it. */
export const scienceSprite = "/assets/take-part/art/v1/science.svg";

export type Denominator = { value: number; unit: string; scale: number; source: string };
export type PlannedProject = {
  /** The art symbol's key in src/home/coming-art.ts and `scienceSprite`. */
  id: string;
  title: string;
  kind: "checking" | "contest";
  stamp: "In preparation" | "On the list";
  opener: string;
  denominator: Denominator | null;
};

const checking = "Checking starts when the first project is approved.";
const contest = "Opens with the sealed scorer and rounds.";

export const planned: PlannedProject[] = [
  { id: "solar", title: "Solar images", kind: "checking", stamp: "In preparation", opener: "Checking starts when the first project is approved and a blind test is passed.", denominator: { value: 5869, unit: "days to search", scale: 50, source: "stillalone/05-fact-sheets/trial/verification/M061-opus.astra.md:39 (LASCO C3 days with at least 50 frames)" } },
  { id: "plates", title: "Sky plates", kind: "checking", stamp: "On the list", opener: checking, denominator: { value: 5399, unit: "candidates to check", scale: 50, source: "stillalone/05-fact-sheets/plates/sheets/M001.md:78 (full public list)" } },
  { id: "ships", title: "Ships’ logbooks", kind: "checking", stamp: "In preparation", opener: checking, denominator: { value: 589, unit: "remarks in the pilot", scale: 5, source: "stillalone/05-fact-sheets/batch4/fixes/M152-fix-report.md:9" } },
  { id: "lunar", title: "Lunar flashes", kind: "checking", stamp: "On the list", opener: checking, denominator: { value: 404, unit: "flashes in the pilot", scale: 5, source: "stillalone/05-fact-sheets/batch4/sheets/M053.md:38 (NASA list)" } },
  { id: "milky", title: "Milky seas", kind: "checking", stamp: "On the list", opener: checking, denominator: { value: 294, unit: "milky-sea events", scale: 2, source: "stillalone/05-fact-sheets/batch/sheets/M368.md:57 (distinct event numbers)" } },
  { id: "apollo", title: "Apollo transcripts", kind: "checking", stamp: "On the list", opener: checking, denominator: { value: 125, unit: "radio-log intervals in the pilot", scale: 1, source: "stillalone/05-fact-sheets/batch/sheets/M035.md:54 (Apollo 11, 15-minute intervals)" } },
  { id: "radiorec", title: "Spacecraft radio recordings", kind: "checking", stamp: "On the list", opener: checking, denominator: { value: 439, unit: "Juno recordings", scale: 5, source: "stillalone/05-fact-sheets/trial/sheets/M592-opus.md:70" } },
  { id: "mars", title: "Martian sky", kind: "contest", stamp: "In preparation", opener: "Opens with the sealed scorer; first of 10 detector contests.", denominator: { value: 115, unit: "night movies in round 1", scale: 1, source: "stillalone/05-fact-sheets/batch2/sheets/M462.md:14 (115 night movies; the 3 moon-transit controls are not counted)" } },
  { id: "orbit", title: "Mars from orbit", kind: "contest", stamp: "On the list", opener: contest, denominator: { value: 100612, unit: "HiRISE observations", scale: 1000, source: "stillalone/05-fact-sheets/batch2/sheets/M056.md:92" } },
  { id: "moon", title: "The Moon", kind: "contest", stamp: "On the list", opener: contest, denominator: { value: 12, unit: "sites in round 1", scale: 1, source: "stillalone/05-fact-sheets/batch2/sheets/M221.md:7" } },
  { id: "pulses", title: "Radio pulses", kind: "contest", stamp: "On the list", opener: contest, denominator: { value: 4557, unit: "radio bursts", scale: 50, source: "stillalone/05-fact-sheets/batch3-radio/sheets/M072.md:11 (4,536 + 21)" } },
  { id: "hydro", title: "Ocean hydrophones", kind: "contest", stamp: "On the list", opener: contest, denominator: { value: 107909, unit: "hourly intervals of seafloor sound", scale: 1000, source: "stillalone/05-fact-sheets/batch4/sheets/M138.md:99 (every hourly interval in the record; about 12% have no data)" } },
  { id: "lightning", title: "Lightning-mapper movers", kind: "contest", stamp: "On the list", opener: contest, denominator: { value: 77040, unit: "hours of lightning maps", scale: 500, source: "stillalone/05-fact-sheets/trial/sheets/M102-opus.md:95" } },
  { id: "hotpts", title: "Weather-satellite hot points", kind: "contest", stamp: "On the list", opener: contest, denominator: { value: 144, unit: "windows in the pilot day", scale: 1, source: "stillalone/05-fact-sheets/batch/sheets/M128.md:53 (one sector, 10-minute windows)" } },
  { id: "magnet", title: "Magnetometer blips", kind: "contest", stamp: "On the list", opener: contest, denominator: { value: 230940, unit: "station-blocks in 2020", scale: 2000, source: "stillalone/05-fact-sheets/batch/sheets/M159.md:43 (38,490 station-days, 6 four-hour blocks each)" } },
  { id: "dips", title: "Dips in star brightness", kind: "contest", stamp: "On the list", opener: contest, denominator: { value: 214, unit: "OGLE-II light curves", scale: 2, source: "stillalone/05-fact-sheets/batch/sheets/M302.md:38" } },
  { id: "dormant", title: "Dormant objects in Earth-like orbits", kind: "contest", stamp: "On the list", opener: contest, denominator: { value: 1093, unit: "objects in Earth-like orbits", scale: 10, source: "stillalone/05-fact-sheets/trial/sheets/M040-opus.md:74 (the wider orbit cut)" } },
];

/** A figure is shown only with its source; otherwise the project shows no number (NQ1a). */
export function figure(project: PlannedProject) {
  const denominator = project.denominator;
  return denominator && denominator.source.trim() ? `${denominator.value.toLocaleString("en-US")} ${denominator.unit}` : null;
}

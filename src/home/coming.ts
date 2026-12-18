// The 17 planned science projects (design.md D-7 of redesign-site-navigation), in Roadmap's order: the seven
// checking projects, then the ten detector contests. Home, Take part and Progress read their stamps, openers and
// denominators from here, so the three pages agree. Change it only by a reviewed change.
//
// Stamps follow Fred's NQ2a: Solar images, Ships' logbooks and Martian sky are In preparation, the other 14 On the list.
// Openers come from the Roadmap's "needs" for each group (src/pages/roadmap.tsx) and, for the three in preparation,
// from the approved drawing (docs/mockups/nav-take-part.html).
//
// TODO(NQ1a): the integrator writes the 17 figures with their sources here in part A, for Fred to check in that
// pull request. Until then every denominator is null, so each project shows its drawing, stamp and opener and no number.

export type Denominator = { value: number; unit: string; scale: number; source: string };
export type PlannedProject = {
  /** The art symbol's key in src/home/coming-art.ts. */
  id: string;
  title: string;
  kind: "checking" | "contest";
  stamp: "In preparation" | "On the list";
  opener: string;
  denominator: Denominator | null;
};

const checking = "Opens with the checking engine.";
const contest = "Opens with the sealed scorer and rounds.";

export const planned: PlannedProject[] = [
  { id: "solar", title: "Solar images", kind: "checking", stamp: "In preparation", opener: "Opens with the checking engine and a passed blind test.", denominator: null },
  { id: "plates", title: "Sky plates", kind: "checking", stamp: "On the list", opener: checking, denominator: null },
  { id: "ships", title: "Ships’ logbooks", kind: "checking", stamp: "In preparation", opener: checking, denominator: null },
  { id: "lunar", title: "Lunar flashes", kind: "checking", stamp: "On the list", opener: checking, denominator: null },
  { id: "milky", title: "Milky seas", kind: "checking", stamp: "On the list", opener: checking, denominator: null },
  { id: "apollo", title: "Apollo transcripts", kind: "checking", stamp: "On the list", opener: checking, denominator: null },
  { id: "radiorec", title: "Spacecraft radio recordings", kind: "checking", stamp: "On the list", opener: checking, denominator: null },
  { id: "mars", title: "Martian sky", kind: "contest", stamp: "In preparation", opener: "Opens with the sealed scorer; first of 10 detector contests.", denominator: null },
  { id: "orbit", title: "Mars from orbit", kind: "contest", stamp: "On the list", opener: contest, denominator: null },
  { id: "moon", title: "The Moon", kind: "contest", stamp: "On the list", opener: contest, denominator: null },
  { id: "pulses", title: "Radio pulses", kind: "contest", stamp: "On the list", opener: contest, denominator: null },
  { id: "hydro", title: "Ocean hydrophones", kind: "contest", stamp: "On the list", opener: contest, denominator: null },
  { id: "lightning", title: "Lightning-mapper movers", kind: "contest", stamp: "On the list", opener: contest, denominator: null },
  { id: "hotpts", title: "Weather-satellite hot points", kind: "contest", stamp: "On the list", opener: contest, denominator: null },
  { id: "magnet", title: "Magnetometer blips", kind: "contest", stamp: "On the list", opener: contest, denominator: null },
  { id: "dips", title: "Dips in star brightness", kind: "contest", stamp: "On the list", opener: contest, denominator: null },
  { id: "dormant", title: "Dormant objects in Earth-like orbits", kind: "contest", stamp: "On the list", opener: contest, denominator: null },
];

/** A figure is shown only with its source; otherwise the project shows no number (NQ1a). */
export function figure(project: PlannedProject) {
  const denominator = project.denominator;
  return denominator && denominator.source.trim() ? `${denominator.value.toLocaleString("en-US")} ${denominator.unit}` : null;
}

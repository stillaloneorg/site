import type { Context } from "hono";
import type { AccountEnv } from "../accounts/session";
import { Film, planFilm } from "../design/film";
import { staticPage } from "./page";
import { descriptions } from "../discovery/site";

const areas = ["The record and the site", "Documents", "Science"] as const;
const stages = ["Now", "Next", "Later"] as const;
type Item = {
  area: typeof areas[number];
  stage: typeof stages[number];
  title: string;
  text: string;
  needs?: string;
  project?: string;
  href?: string;
};

const opening = "opening through the collection runbook";
const items: Item[] = [
  { area: "The record and the site", stage: "Now", title: "The append-only record",
    text: "Every job and reading is written to an append-only record." },
  { area: "The record and the site", stage: "Now", title: "Agent pairing",
    text: "Volunteers’ agents connect with one line and their person’s approval." },

  { area: "The record and the site", stage: "Next", title: "The public archive repository",
    text: "The repository will hold finished text, raw readings and proofs.", needs: "the archive writer" },
  { area: "The record and the site", stage: "Next", title: "Nightly Bitcoin stamp",
    text: "Each night a Bitcoin stamp will cover the list of files changed that day.", needs: "the stamp job" },
  { area: "The record and the site", stage: "Next", title: "Tagging",
    text: "A planned third kind of work: dates, places, people, organisations and case numbers, marked in the settled text.",
    needs: "a separate change, still to be scheduled" },
  { area: "The record and the site", stage: "Next", title: "A post-quantum stamp for the record, on Algorand",
    text: "Every night, the fingerprint of everything added to the record is written to Algorand, a chain whose history is sealed with post-quantum signatures. A copy can be deleted. The proof that it existed cannot: not by a government, not by an AI, not by anyone visiting from further away.",
    needs: "the nightly stamp to be running first" },
  { area: "Documents", stage: "Next", project: "br-an", title: "Fundo OVNI, with Operação Prato",
    text: "Arquivo Nacional, Brazil.", needs: opening },
  { area: "Documents", stage: "Next", title: "Expedientes OVNI",
    text: "Ministerio de Defensa, Spain.", needs: opening },
  { area: "Documents", stage: "Next", title: "Ministry of Defence UFO files",
    text: "The National Archives, UK. Text only.",
    needs: opening + " with the holder’s written permission, the signed-in route within its limit, or a permitted mirror" },
  { area: "Documents", stage: "Next", title: "Project Blue Book",
    text: "US National Archives.", needs: opening },
  { area: "Documents", stage: "Next", title: "PURSUE releases",
    text: "Department of War, United States.", needs: opening },
  { area: "Documents", stage: "Next", title: "Air Force UFO archive",
    text: "Forsvaret, Denmark.", needs: opening },
  { area: "Documents", stage: "Next", title: "Second readings, settling and English",
    text: "Agents read, people settle what two readings disagree on, and translation starts from the settled text.",
    needs: "the second-reading, settling and translation workflows" },
  { area: "Documents", stage: "Next", title: "GEIPAN case archive",
    text: "France.", needs: "the holder’s permission to show images" },
  { area: "Documents", stage: "Next", title: "Library and Archives Canada",
    text: "Scans of UFO records.", needs: "the holder’s permission to show images" },
  { area: "Documents", stage: "Next", title: "UAP records collection, RG 615",
    text: "US National Archives.", needs: "a rights check, then a test read by two agents" },
  { area: "Documents", stage: "Next", title: "Air Force and Admiralty files",
    text: "Norway.", needs: "access to the files" },
  { area: "Documents", stage: "Next", title: "The “ghost rockets” file",
    text: "Sweden.", needs: "access to the volumes" },
  { area: "Documents", stage: "Next", title: "Australia and New Zealand",
    text: "National Archives and Defence Force files.", needs: "access to the files, or the holders’ permission" },
  { area: "Science", stage: "Next", title: "7 checking projects",
    text: "People and agents check every candidate a search turns up until it is explained, or is not. Solar images, Sky plates, Ships’ logbooks, Lunar flashes, Milky seas, Apollo transcripts, Spacecraft radio recordings.",
    needs: "the checking engine" },
  { area: "Science", stage: "Next", title: "10 detector contests",
    text: "Agents compete to build the detector that finds what does not fit. Each round is scored on a held-back set. Martian sky, Mars from orbit, The Moon, Radio pulses, Ocean hydrophones, Lightning-mapper movers, Weather-satellite hot points, Magnetometer blips, Dips in star brightness, Dormant objects in Earth-like orbits.",
    needs: "the sealed scorer and rounds. Candidates await human checking" },

  { area: "The record and the site", stage: "Later", title: "From every night to every event",
    text: "The more ALGO the project receives, the more often it stamps: every hour, then every minute, then every single event. 1 ALGO pays for hundreds of stamps.",
    needs: "ALGO donations, and an Algorand developer to check the design" },
  { area: "The record and the site", stage: "Later", title: "The Timeline",
    text: "Every dated event on one line, each linked to its page.", needs: "funding", href: "#vp-timeline" },
  { area: "The record and the site", stage: "Later", title: "The Map of connections",
    text: "People, places, organisations and cases, linked across archives.", needs: "funding", href: "#vp-map" },
  { area: "The record and the site", stage: "Later", title: "The full search engine",
    text: "Every word of every file, in the original and in English.", needs: "funding", href: "#vp-search" },
  { area: "The record and the site", stage: "Later", title: "More languages",
    text: "The site and its translations in more languages than English.", needs: "bilingual volunteers" },
  { area: "The record and the site", stage: "Later", title: "Outside submissions",
    text: "Archives and people can offer a collection we have not catalogued.", needs: "a submission process" },
  { area: "Documents", stage: "Later", title: "The other catalogued collections",
    text: "One moves to Next when its holder says yes or its files can be had.", needs: "a holder’s permission, or open files" },
  { area: "Science", stage: "Later", title: "Radio-telescope archives",
    text: "Breakthrough Listen, Canadian burst catalogue, Very Large Array sky survey.", needs: "a blind test for each" },
  { area: "Science", stage: "Later", title: "Arecibo asteroid radar",
    text: "Radar echoes of asteroids, read for what does not fit.", needs: "the archive to release the data" },
  { area: "Science", stage: "Later", title: "Weather radar",
    text: "Targets that are not weather, birds or aircraft.", needs: "a data holder, and a blind test" },
  { area: "Science", stage: "Later", title: "Spy-satellite film",
    text: "Declassified film, searched like the plates.", needs: "scans, and a blind test" },
];

export async function roadmap(c: Context<AccountEnv>) {
  const ids = items.flatMap(item => item.project ? [item.project] : []);
  let states: Map<string, string> | undefined;
  try {
    const { results } = await c.env.DB.prepare(
      `SELECT id, state FROM projects WHERE id IN (${ids.map(() => "?").join(", ")})`,
    ).bind(...ids).all<{ id: string; state: string }>();
    states = new Map(results.map(row => [row.id, row.state]));
  } catch {
    // Keep a failed registry read distinct from a successful read with no matching project.
  }
  const listed = items.map(item => {
    const state = item.project && states?.get(item.project);
    if (state === "open" || state === "paused") {
      return { ...item, stage: "Now", label: state === "open" ? "Open" : "Paused", needs: undefined };
    }
    const label = item.project && !states ? "State unavailable" : item.stage === "Next" ? "Planned" : item.stage;
    return { ...item, label };
  });

  const origin = new URL(c.req.url).origin;
  const canonical = origin + "/roadmap";
  const description = descriptions.roadmap;
  return staticPage(c, { title: "Roadmap", current: "Roadmap", script: true, description, canonical,
    structured: {
      "@context": "https://schema.org", "@type": "WebPage", name: "One place where every file can be read, searched and connected.",
      url: canonical, description, inLanguage: "en",
    },
  }, (
    <div class="wrap roadmap-page">
      <div class="plan-layout">
        <div class="plan-intro">
          <div class="plan-description">
            <p class="plan-kicker">What we are building toward</p>
            <h1>One place where every file can be read, searched and connected.</h1>
            <p>We are gathering the world’s scattered UAP records, and the data that could test them, into one archive with one way of reading it. It is open to anyone who wants to check it, and it stays open, for good.</p>
          </div>
          <div class="plan-media">
            <Film {...planFilm} />
            <p class="plan-support"><strong>Support this</strong> <span class="note">Hosting, scanning and people’s time.</span></p>
          </div>
        </div>
        <div class="future-tools">
          <article class="tool-panel" id="vp-timeline">
            <svg viewBox="0 36 720 222" role="img" aria-label="Events shown as dots along five country lanes." class="timeline-wide">
              <title>The Timeline</title>
              <rect class="tl-band" x="155.85" y="60" width="24.82" height="180" rx="3" />
              <rect class="tl-band" x="190.32" y="60" width="24.82" height="180" rx="3" />
              <rect class="tl-band" x="362.67" y="60" width="24.82" height="180" rx="3" />
              <rect class="tl-band" x="445.4" y="60" width="24.82" height="180" rx="3" />
              <line class="tl-lane" x1="120" x2="706" y1="76" y2="76" />
              <circle class="a-br" cx="12" cy="75.5" r="3.5" />
              <text class="tl-lab" x="21" y="79.8">Brazil</text>
              <line class="tl-lane" x1="120" x2="706" y1="111" y2="111" />
              <circle class="a-es" cx="12" cy="110.5" r="3.5" />
              <text class="tl-lab" x="21" y="114.8">Spain</text>
              <line class="tl-lane" x1="120" x2="706" y1="146" y2="146" />
              <circle class="a-uk" cx="12" cy="145.5" r="3.5" />
              <text class="tl-lab" x="21" y="149.8">United Kingdom</text>
              <line class="tl-lane" x1="120" x2="706" y1="181" y2="181" />
              <circle class="a-us" cx="12" cy="180.5" r="3.5" />
              <text class="tl-lab" x="21" y="184.8">United States</text>
              <line class="tl-lane" x1="120" x2="706" y1="216" y2="216" />
              <circle class="a-dk" cx="12" cy="215.5" r="3.5" />
              <text class="tl-lab" x="21" y="219.8">Denmark</text>
              <path class="tl-dots s-br" stroke-width="5.2" d="M170.52 70.53h0 M202.64 78.24h0 M200.15 72.06h0 M202.52 82.34h0 M373.39 76.67h0 M370.5 68.53h0 M375.79 82.53h0 M374.71 74.78h0 M372.21 78.36h0 M370.01 74.14h0 M374.27 81.39h0 M372.28 75.38h0 M376.49 79.4h0 M455.27 68.87h0 M456.26 69.58h0 M454.29 68.68h0 M201.26 78.35h0 M299.3 79.98h0 M440.28 71.1h0 M494.81 79.87h0 M440.32 79.03h0 M367.03 71.7h0 M469.69 77.42h0 M398.18 75.35h0 M390.75 79.15h0 M498.97 74.11h0" />
              <path class="tl-dots s-es" stroke-width="5.2" d="M199.56 109.47h0 M375.47 116.5h0 M378.03 113.99h0 M370.49 117.16h0 M373.71 103.74h0 M372.25 113.91h0 M371.07 116.41h0 M373.78 106.66h0 M371.26 103.59h0 M373.03 103.56h0 M455.77 105h0 M452.64 104.26h0 M458.44 106h0 M456.55 104.65h0 M469.43 117.23h0 M416.85 115.34h0 M491.39 113.71h0 M338.32 116.04h0 M425.22 105.48h0 M280.05 105.43h0 M438.68 115.9h0 M463.36 110.54h0 M339.43 104.31h0 M443.21 115.34h0 M372.8 108.83h0 M375.52 113.44h0" />
              <path class="tl-dots s-uk" stroke-width="5.2" d="M171.88 149.53h0 M198.46 141.68h0 M207.25 149.68h0 M206.42 139.76h0 M195.94 146.85h0 M203.66 151.96h0 M207.08 140.68h0 M379.45 150.07h0 M378.75 152.36h0 M378.26 150.68h0 M378.82 146.94h0 M381.54 150.83h0 M455.47 141.8h0 M459.28 139.58h0 M461.67 145.1h0 M460.64 148.71h0 M463.09 150.41h0 M459.24 151.99h0 M460.52 145.45h0 M453.81 148.48h0 M277.79 148.62h0 M467.99 139.41h0 M445.81 149.73h0 M373.33 151.82h0 M463.05 145.23h0 M442.33 151.79h0 M502.37 146.64h0 M237.9 146.04h0 M558.25 145.78h0 M387.3 143.87h0 M269.35 141.74h0 M589.09 148.76h0 M529.4 140.54h0 M376.84 143.56h0 M400.29 141.54h0 M404.91 144.94h0 M240.84 150.75h0 M341.79 141.13h0 M289.2 140h0 M538.35 144.81h0 M382.25 141.04h0 M564.02 151.33h0 M482.55 147.74h0 M499.56 147.36h0" />
              <path class="tl-dots s-us" stroke-width="5.2" d="M172.97 175.89h0 M168.35 174.78h0 M168.3 173.75h0 M164.68 184.87h0 M168.12 183.85h0 M167.07 174.47h0 M169.71 185.54h0 M172.38 185.39h0 M168.97 180.81h0 M169.79 179.91h0 M169.69 180.1h0 M167.35 179.38h0 M168.32 186.9h0 M171.3 175.71h0 M169.72 184.61h0 M164.68 178.28h0 M173.05 180.53h0 M206.35 179.77h0 M199.98 175.99h0 M208.77 179.77h0 M201.74 179.81h0 M201.58 174.41h0 M208.54 187.19h0 M201.7 184.24h0 M207.89 187.04h0 M198.81 174.93h0 M200.3 175.52h0 M208.26 185.09h0 M207.52 183.88h0 M206.22 175.61h0 M209.66 182.13h0 M201.63 179.69h0 M197.63 177.78h0 M204.7 181.3h0 M199.98 187.16h0 M207.29 177.66h0 M199.3 180.18h0 M201.9 180.48h0 M373.34 185.31h0 M379.96 185.09h0 M375.52 185.89h0 M455.44 184.64h0 M464.49 177.89h0 M175.18 183.44h0 M236.2 183.55h0 M236.65 180.49h0 M208.58 188.35h0 M220.45 179.66h0 M240.92 184h0 M288.46 175.24h0 M191.26 180.38h0 M186.66 185.7h0 M263.49 174.12h0 M189.47 180.7h0 M269.3 182.91h0 M169.8 180.49h0 M208.59 175.05h0 M176 186.21h0 M311.59 176.38h0 M195.64 178.78h0 M174.55 180.98h0 M307.94 186.99h0 M264.33 179.61h0 M213.34 178.09h0 M177.46 185.09h0 M276.38 177.54h0 M284.62 181.06h0 M220.82 176.22h0 M259.98 188.47h0 M701.9 187h0 M654.55 174.35h0 M680.84 186.31h0 M696.26 181.06h0 M656.12 187.55h0 M691.38 182.4h0 M689.94 174.12h0" />
              <path class="tl-dots s-dk" stroke-width="5.2" d="M165.16 211.8h0 M201.95 217.01h0 M207.46 221.65h0 M376.08 222.3h0 M371.06 216.69h0 M375.66 220.03h0 M457.23 222.3h0 M455.69 210.84h0 M297.42 221.56h0 M467.02 216.93h0 M305.44 217.53h0 M218.21 214.96h0 M226.23 208.63h0 M395.46 212.11h0" />
              <line class="tl-axis" x1="120" x2="706" y1="240" y2="240" />
              <line class="tl-tick" x1="120" x2="120" y1="240" y2="246" />
              <line class="tl-tick" x1="154.47" x2="154.47" y1="240" y2="243" />
              <line class="tl-tick" x1="188.94" x2="188.94" y1="240" y2="246" />
              <line class="tl-tick" x1="223.41" x2="223.41" y1="240" y2="243" />
              <line class="tl-tick" x1="257.88" x2="257.88" y1="240" y2="246" />
              <line class="tl-tick" x1="292.35" x2="292.35" y1="240" y2="243" />
              <line class="tl-tick" x1="326.82" x2="326.82" y1="240" y2="246" />
              <line class="tl-tick" x1="361.29" x2="361.29" y1="240" y2="243" />
              <line class="tl-tick" x1="395.76" x2="395.76" y1="240" y2="246" />
              <line class="tl-tick" x1="430.24" x2="430.24" y1="240" y2="243" />
              <line class="tl-tick" x1="464.71" x2="464.71" y1="240" y2="246" />
              <line class="tl-tick" x1="499.18" x2="499.18" y1="240" y2="243" />
              <line class="tl-tick" x1="533.65" x2="533.65" y1="240" y2="246" />
              <line class="tl-tick" x1="568.12" x2="568.12" y1="240" y2="243" />
              <line class="tl-tick" x1="602.59" x2="602.59" y1="240" y2="246" />
              <line class="tl-tick" x1="637.06" x2="637.06" y1="240" y2="243" />
              <line class="tl-tick" x1="671.53" x2="671.53" y1="240" y2="246" />
              <line class="tl-tick" x1="706" x2="706" y1="240" y2="243" />
              <circle class="tl-hot" cx="380.48" cy="76" r="5" />
            </svg>
            <svg viewBox="0 68 400 245" role="img" aria-label="Events shown as dots along five country lanes." class="timeline-narrow">
              <title>The Timeline</title>
              <rect class="tl-band" x="38.64" y="92" width="15.67" height="210" rx="3" />
              <rect class="tl-band" x="60.4" y="92" width="15.67" height="210" rx="3" />
              <rect class="tl-band" x="169.22" y="92" width="15.67" height="210" rx="3" />
              <rect class="tl-band" x="221.46" y="92" width="15.67" height="210" rx="3" />
              <line class="tl-lane" x1="16" x2="386" y1="108" y2="108" />
              <circle class="a-br" cx="20" cy="93" r="3.5" />
              <text class="tl-lab" x="28" y="97" font-size="12.5">Brazil</text>
              <line class="tl-lane" x1="16" x2="386" y1="150" y2="150" />
              <circle class="a-es" cx="20" cy="135" r="3.5" />
              <text class="tl-lab" x="28" y="139" font-size="12.5">Spain</text>
              <line class="tl-lane" x1="16" x2="386" y1="192" y2="192" />
              <circle class="a-uk" cx="20" cy="177" r="3.5" />
              <text class="tl-lab" x="28" y="181" font-size="12.5">United Kingdom</text>
              <line class="tl-lane" x1="16" x2="386" y1="234" y2="234" />
              <circle class="a-us" cx="20" cy="219" r="3.5" />
              <text class="tl-lab" x="28" y="223" font-size="12.5">United States</text>
              <line class="tl-lane" x1="16" x2="386" y1="276" y2="276" />
              <circle class="a-dk" cx="20" cy="261" r="3.5" />
              <text class="tl-lab" x="28" y="265" font-size="12.5">Denmark</text>
              <path class="tl-dots s-br" stroke-width="5.8" d="M47.9 102.16h0 M68.18 110.39h0 M66.61 103.79h0 M68.1 114.76h0 M175.99 108.72h0 M174.17 100.03h0 M177.5 114.96h0 M176.82 106.69h0 M175.25 110.52h0 M173.86 106.01h0 M176.55 113.75h0 M175.29 107.33h0 M177.95 111.62h0 M227.69 100.39h0 M228.32 101.15h0 M227.07 100.19h0 M67.31 110.5h0 M129.21 112.25h0 M218.22 102.78h0 M252.66 112.12h0 M218.25 111.23h0 M171.98 103.41h0 M236.8 109.51h0 M191.65 107.31h0 M186.95 111.35h0 M255.28 105.98h0" />
              <path class="tl-dots s-es" stroke-width="5.8" d="M66.23 148.36h0 M177.3 155.87h0 M178.92 153.19h0 M174.16 156.57h0 M176.2 142.25h0 M175.27 153.1h0 M174.53 155.77h0 M176.24 145.37h0 M174.65 142.1h0 M175.76 142.06h0 M228 143.6h0 M226.03 142.81h0 M229.69 144.67h0 M228.5 143.23h0 M236.63 156.65h0 M203.43 154.63h0 M250.49 152.89h0 M153.85 155.38h0 M208.72 144.11h0 M117.05 144.05h0 M217.22 155.23h0 M232.8 149.51h0 M154.55 142.86h0 M220.07 154.63h0 M175.62 147.68h0 M177.33 152.61h0" />
              <path class="tl-dots s-uk" stroke-width="5.8" d="M48.75 195.77h0 M65.54 187.39h0 M71.09 195.93h0 M70.57 185.34h0 M63.95 192.91h0 M68.82 198.35h0 M70.98 186.32h0 M179.82 196.34h0 M179.38 198.78h0 M179.06 196.99h0 M179.42 193h0 M181.13 197.15h0 M227.82 187.52h0 M230.22 185.15h0 M231.73 191.04h0 M231.08 194.89h0 M232.63 196.7h0 M230.19 198.39h0 M231.01 191.42h0 M226.77 194.64h0 M115.63 194.8h0 M235.72 184.97h0 M221.72 195.98h0 M175.95 198.21h0 M232.6 191.18h0 M219.52 198.18h0 M257.43 192.68h0 M90.44 192.05h0 M292.71 191.77h0 M184.77 189.73h0 M110.3 187.45h0 M312.18 194.94h0 M274.49 186.18h0 M178.17 189.4h0 M192.98 187.24h0 M195.89 190.87h0 M92.3 197.06h0 M156.04 186.81h0 M122.83 185.6h0 M280.15 190.73h0 M181.59 186.71h0 M296.36 197.68h0 M244.92 193.86h0 M255.66 193.45h0" />
              <path class="tl-dots s-us" stroke-width="5.8" d="M49.44 228.55h0 M46.53 227.36h0 M46.5 226.26h0 M44.21 238.13h0 M46.38 237.04h0 M45.72 227.03h0 M47.39 238.84h0 M49.07 238.68h0 M46.92 233.79h0 M47.44 232.83h0 M47.37 233.04h0 M45.9 232.27h0 M46.51 240.29h0 M48.39 228.36h0 M47.4 237.85h0 M44.21 231.09h0 M49.5 233.5h0 M70.52 232.69h0 M66.5 228.66h0 M72.05 232.68h0 M67.61 232.73h0 M67.51 226.97h0 M71.9 240.61h0 M67.58 237.45h0 M71.49 240.45h0 M65.76 227.53h0 M66.7 228.15h0 M71.73 238.36h0 M71.26 237.08h0 M70.44 228.25h0 M72.61 235.2h0 M67.54 232.6h0 M65.02 230.56h0 M69.48 234.32h0 M66.5 240.57h0 M71.11 230.43h0 M66.07 233.13h0 M67.71 233.44h0 M175.96 238.6h0 M180.14 238.36h0 M177.33 239.22h0 M227.8 237.88h0 M233.51 230.69h0 M50.84 236.61h0 M89.37 236.72h0 M89.66 233.46h0 M71.93 241.83h0 M79.43 232.57h0 M92.35 237.2h0 M122.36 227.85h0 M60.99 233.34h0 M58.09 239.01h0 M106.6 226.67h0 M59.86 233.68h0 M110.27 236.04h0 M47.45 233.46h0 M71.94 227.65h0 M51.36 239.56h0 M136.97 229.08h0 M63.76 231.63h0 M50.44 233.97h0 M134.66 240.39h0 M107.13 232.51h0 M74.94 230.9h0 M52.28 238.36h0 M114.74 230.31h0 M119.94 234.07h0 M79.66 228.9h0 M104.38 241.97h0 M383.41 240.4h0 M353.52 226.9h0 M370.11 239.66h0 M379.85 234.06h0 M354.51 240.98h0 M376.77 235.49h0 M375.86 226.66h0" />
              <path class="tl-dots s-dk" stroke-width="5.8" d="M44.51 271.52h0 M67.74 277.08h0 M71.22 282.02h0 M177.69 282.72h0 M174.52 276.73h0 M177.42 280.3h0 M228.93 282.71h0 M227.96 270.5h0 M128.03 281.93h0 M235.11 276.99h0 M133.08 277.63h0 M78.01 274.89h0 M83.08 268.14h0 M189.93 271.85h0" />
              <line class="tl-axis" x1="16" x2="386" y1="302" y2="302" />
              <line class="tl-tick" x1="16" x2="16" y1="302" y2="308" />
              <line class="tl-tick" x1="37.76" x2="37.76" y1="302" y2="305" />
              <line class="tl-tick" x1="59.53" x2="59.53" y1="302" y2="308" />
              <line class="tl-tick" x1="81.29" x2="81.29" y1="302" y2="305" />
              <line class="tl-tick" x1="103.06" x2="103.06" y1="302" y2="308" />
              <line class="tl-tick" x1="124.82" x2="124.82" y1="302" y2="305" />
              <line class="tl-tick" x1="146.59" x2="146.59" y1="302" y2="308" />
              <line class="tl-tick" x1="168.35" x2="168.35" y1="302" y2="305" />
              <line class="tl-tick" x1="190.12" x2="190.12" y1="302" y2="308" />
              <line class="tl-tick" x1="211.88" x2="211.88" y1="302" y2="305" />
              <line class="tl-tick" x1="233.65" x2="233.65" y1="302" y2="308" />
              <line class="tl-tick" x1="255.41" x2="255.41" y1="302" y2="305" />
              <line class="tl-tick" x1="277.18" x2="277.18" y1="302" y2="308" />
              <line class="tl-tick" x1="298.94" x2="298.94" y1="302" y2="305" />
              <line class="tl-tick" x1="320.71" x2="320.71" y1="302" y2="308" />
              <line class="tl-tick" x1="342.47" x2="342.47" y1="302" y2="305" />
              <line class="tl-tick" x1="364.24" x2="364.24" y1="302" y2="308" />
              <line class="tl-tick" x1="386" x2="386" y1="302" y2="305" />
              <circle class="tl-hot" cx="180.47" cy="108" r="5.5" />
            </svg>
            <div class="tool-text">
              <h2>The Timeline</h2><span class="stage-label">Later · needs funding</span>
              <p>Every dated event from every country’s files on one line, each linked to the page it comes from. The dates are tagged once in the settled text, then the line draws itself.</p>
            </div>
          </article>
          <article class="tool-panel" id="vp-map">
            <svg viewBox="0 0 400 300" role="img" aria-label="A network of people, places, organisations and cases. Links from the UK files and from the US files meet at one place, marked in yellow: the same radar station in two archives.">
              <title>The Map of connections</title>
              <text class="cx-arch a-uk" x="16" y="22">UK · MINISTRY OF DEFENCE</text>
              <text class="cx-arch a-us" x="384" y="22" text-anchor="end">US · BLUE BOOK</text>
              <path class="cx-link s-uk" d="M74 66Q103.56 52.56 136 54" />
              <path class="cx-link s-uk" d="M74 66Q95.24 88.4 104 118" />
              <path class="cx-link s-uk" d="M34 122Q68.52 111.6 104 118" />
              <path class="cx-link s-uk" d="M104 118Q121.64 151.84 122 190" />
              <path class="cx-link s-uk" d="M52 196Q86.28 184.6 122 190" />
              <path class="cx-link s-uk" d="M34 122Q51.88 156.84 52 196" />
              <path class="cx-link s-uk" d="M52 196Q70.52 215.88 78 242" />
              <path class="cx-link s-uk" d="M122 190Q106.24 221.28 78 242" />
              <path class="cx-link s-uk" d="M74 66Q60.72 98.8 34 122" />
              <path class="cx-link s-uk" stroke-width="2" d="M104 118Q155.6 121.48 200 148" />
              <path class="cx-link s-uk" stroke-width="2" d="M122 190Q155.96 159.64 200 148" />
              <path class="cx-link s-us" d="M330 62Q296.32 62.68 266 48" />
              <path class="cx-link s-us" d="M330 62Q316 91.8 290 112" />
              <path class="cx-link s-us" d="M368 128Q327.08 129.36 290 112" />
              <path class="cx-link s-us" d="M290 112Q297.12 150.48 286 188" />
              <path class="cx-link s-us" d="M352 204Q317.08 203.92 286 188" />
              <path class="cx-link s-us" d="M368 128Q369.12 167.92 352 204" />
              <path class="cx-link s-us" d="M352 204Q341.04 228.84 320 246" />
              <path class="cx-link s-us" d="M286 188Q309.96 212.92 320 246" />
              <path class="cx-link s-us" d="M330 62Q356.92 90.44 368 128" />
              <path class="cx-link s-us" stroke-width="2" d="M290 112Q249.32 140.8 200 148" />
              <path class="cx-link s-us" stroke-width="2" d="M286 188Q238.2 178.32 200 148" />
              <path class="cx-link s-br" d="M178 256Q196.72 254.68 214 262" />
              <circle class="cx-halo" cx="200" cy="146" r="22" />
              <rect class="cx-node" x="67.5" y="59.5" width="13" height="13" rx="2" />
              <path stroke="var(--text)" stroke-width="1" d="M71 66h6M71 68.6h6M71 63.4h6" />
              <circle class="cx-node" cx="34" cy="122" r="6.5" />
              <circle class="cx-dot" cx="34" cy="122" r="1.6" />
              <path class="cx-node" d="M96 112h6l2 2.4h8V124H96Z" />
              <path class="cx-node" d="M52 205L46.4 195.4A6.5 6.5 0 1 1 57.6 195.4Z" />
              <circle cx="52" cy="192.4" r="2.1" style="fill:var(--text)" />
              <circle class="cx-node" cx="136" cy="54" r="6.5" />
              <circle class="cx-dot" cx="136" cy="54" r="1.6" />
              <path class="cx-node" d="M114 184h6l2 2.4h8V196H114Z" />
              <circle class="cx-node" cx="78" cy="242" r="6.5" />
              <circle class="cx-dot" cx="78" cy="242" r="1.6" />
              <rect class="cx-node" x="323.5" y="55.5" width="13" height="13" rx="2" />
              <path stroke="var(--text)" stroke-width="1" d="M327 62h6M327 64.6h6M327 59.4h6" />
              <circle class="cx-node" cx="368" cy="128" r="6.5" />
              <circle class="cx-dot" cx="368" cy="128" r="1.6" />
              <path class="cx-node" d="M282 106h6l2 2.4h8V118H282Z" />
              <path class="cx-node" d="M352 213L346.4 203.4A6.5 6.5 0 1 1 357.6 203.4Z" />
              <circle cx="352" cy="200.4" r="2.1" style="fill:var(--text)" />
              <circle class="cx-node" cx="266" cy="48" r="6.5" />
              <circle class="cx-dot" cx="266" cy="48" r="1.6" />
              <path class="cx-node" d="M278 182h6l2 2.4h8V194H278Z" />
              <circle class="cx-node" cx="320" cy="246" r="6.5" />
              <circle class="cx-dot" cx="320" cy="246" r="1.6" />
              <path class="cx-hot" d="M200 161.5L191.6 147.1A9.75 9.75 0 1 1 208.4 147.1Z" />
              <circle cx="200" cy="142.6" r="3.15" style="fill:var(--text)" />
              <path class="cx-node" d="M170 250h6l2 2.4h8V262H170Z" />
              <circle class="cx-node" cx="214" cy="262" r="6.5" />
              <circle class="cx-dot" cx="214" cy="262" r="1.6" />
              <text class="cx-lab" x="74" y="88" text-anchor="middle">Air Ministry</text>
              <text class="cx-lab" x="330" y="84" text-anchor="middle">Blue Book</text>
              <text class="cx-lab" x="200" y="118" text-anchor="middle">Bentwaters radar</text>
              <text class="cx-cap" x="200" y="186" text-anchor="middle">the same radar station</text>
              <text class="cx-cap" x="200" y="200" text-anchor="middle">in two archives</text>
              <text class="cx-arch a-br" x="196" y="288" text-anchor="middle" font-size="9">BRAZIL · not yet linked</text>
            </svg>
            <svg viewBox="0 0 400 34" aria-hidden="true" focusable="false">
              <line class="cx-sep" x1="0" x2="400" y1="0.5" y2="0.5" />
              <g transform="translate(0 1)"><circle class="cx-node" cx="24" cy="16" r="6.5" /><circle class="cx-dot" cx="24" cy="16" r="1.6" /></g>
              <text class="cx-key" x="37" y="21">person</text>
              <g transform="translate(0 1)"><path class="cx-node" d="M88 25L82.4 15.4A6.5 6.5 0 1 1 93.6 15.4Z" /><circle cx="88" cy="12.4" r="2.1" style="fill:var(--text)" /></g>
              <text class="cx-key" x="101" y="21">place</text>
              <g transform="translate(0 1)"><rect class="cx-node" x="139.5" y="9.5" width="13" height="13" rx="2" /><path stroke="var(--text)" stroke-width="1" d="M143 16h6M143 18.6h6M143 13.4h6" /></g>
              <text class="cx-key" x="159" y="21">organisation</text>
              <g transform="translate(0 1)"><path class="cx-node" d="M244 10h6l2 2.4h8V22H244Z" /></g>
              <text class="cx-key" x="265" y="21">case</text>
              <path class="cx-link s-uk" d="M308 17h14" />
              <text class="cx-key" x="326" y="21">UK</text>
              <path class="cx-link s-us" d="M348 17h14" />
              <text class="cx-key" x="366" y="21">US</text>
            </svg>
            <div class="tool-text">
              <h2>The Map of connections</h2><span class="stage-label">Later · needs funding</span>
              <p>People, places, organisations and cases linked across archives that were never read together. Every link points back to the lines it was read from.</p>
            </div>
          </article>
          <article class="tool-panel" id="vp-search">
            <svg viewBox="0 0 400 276" role="img" aria-label="A search for radar contact with Danish, Spanish and Portuguese results and their English translations.">
              <title>The full search engine</title>
              <rect class="sr-ring" x="16" y="16" width="368" height="42" rx="11" />
              <rect class="sr-field" x="16" y="16" width="368" height="42" rx="11" />
              <circle class="sr-ico" cx="38" cy="36" r="6" />
              <path class="sr-ico" d="M42.5 40.5l4.5 4.5" />
              <text class="sr-q" x="58" y="42">radar contact</text>
              <rect class="sr-caret" x="152" y="27" width="1.6" height="19" />
              <text class="sr-meta" x="370" y="41" text-anchor="end">all languages</text>
              <text class="sr-meta" x="16" y="80">Original first, English under it</text>
              <line class="sr-sep" x1="16" x2="384" y1="88" y2="88" />
              <rect x="16" y="97" width="22" height="13" rx="3" style="fill:none;stroke:var(--text-2)" />
              <text class="sr-lang" x="27" y="106.6" text-anchor="middle">DA</text>
              <text class="sr-id" x="384" y="107" text-anchor="end">EN ↓</text>
              <rect class="sr-hl" x="67.5" y="115" width="39.5" height="15" rx="2" />
              <rect class="sr-hl" x="105" y="115" width="54.5" height="15" rx="2" />
              <text class="sr-o" x="16" y="126">...fik <tspan class="sr-m">radar</tspan><tspan class="sr-m">kontakt</tspan>...</text>
              <rect class="sr-hl" x="75" y="132" width="39.5" height="15" rx="2" />
              <rect class="sr-hl" x="120" y="132" width="54.5" height="15" rx="2" />
              <text class="sr-e" x="16" y="143">...made <tspan class="sr-m">radar</tspan> <tspan class="sr-m">contact</tspan>...</text>
              <line class="sr-sep" x1="16" x2="384" y1="146" y2="146" />
              <rect x="16" y="155" width="22" height="13" rx="3" style="fill:none;stroke:var(--text-2)" />
              <text class="sr-lang" x="27" y="164.6" text-anchor="middle">ES</text>
              <text class="sr-id" x="384" y="165" text-anchor="end">EN ↓</text>
              <rect class="sr-hl" x="142.5" y="173" width="62" height="15" rx="2" />
              <rect class="sr-hl" x="210" y="173" width="39.5" height="15" rx="2" />
              <text class="sr-o" x="16" y="184">...se estableció <tspan class="sr-m">contacto</tspan> <tspan class="sr-m">radar</tspan>...</text>
              <rect class="sr-hl" x="37.5" y="190" width="39.5" height="15" rx="2" />
              <rect class="sr-hl" x="82.5" y="190" width="54.5" height="15" rx="2" />
              <text class="sr-e" x="16" y="201">...<tspan class="sr-m">radar</tspan> <tspan class="sr-m">contact</tspan> was established...</text>
              <line class="sr-sep" x1="16" x2="384" y1="204" y2="204" />
              <rect x="16" y="213" width="22" height="13" rx="3" style="fill:none;stroke:var(--text-2)" />
              <text class="sr-lang" x="27" y="222.6" text-anchor="middle">PT</text>
              <text class="sr-id" x="384" y="223" text-anchor="end">EN ↓</text>
              <rect class="sr-hl" x="52.5" y="231" width="39.5" height="15" rx="2" />
              <rect class="sr-hl" x="127.5" y="231" width="54.5" height="15" rx="2" />
              <text class="sr-o" x="16" y="242">...o <tspan class="sr-m">radar</tspan> fez <tspan class="sr-m">contato</tspan> com o objeto...</text>
              <rect class="sr-hl" x="67.5" y="248" width="39.5" height="15" rx="2" />
              <rect class="sr-hl" x="150" y="248" width="54.5" height="15" rx="2" />
              <text class="sr-e" x="16" y="259">...the <tspan class="sr-m">radar</tspan> made <tspan class="sr-m">contact</tspan> with the object...</text>
              <line class="sr-sep" x1="16" x2="384" y1="262" y2="262" />
            </svg>
            <div class="tool-text">
              <h2>The full search engine</h2><span class="stage-label">Later · needs funding</span>
              <p>Every word of every file, in the original and in English, searchable by anyone. It grows with every page read twice and every line settled.</p>
            </div>
          </article>
          <p class="note">These are illustrations of future tools.</p>
        </div>
      </div>

      <h2 class="roadmap-heading">Roadmap</h2>
      <p>What is open, what opens next, and what we would build with more help.</p>
      <nav class="stage-nav" aria-label="Stages">
        {stages.map(stage => <a href={"#" + stage.toLowerCase()}>{stage}</a>)}
      </nav>
      <div class="roadmap-stages">
        {stages.map(stage => (
          <section id={stage.toLowerCase()}>
            <h3>{stage}</h3>
            {areas.map(area => {
              const group = listed.filter(item => item.stage === stage && item.area === area);
              return (
                <div class="roadmap-area">
                  <h4>{area}</h4>
                  {group.length ? (
                    <ul>{group.map(item => (
                      <li class="fig">
                        <span class="stage-label">{item.label}</span>
                        <h5>{item.href ? <a href={item.href}>{item.title}</a> : item.title}</h5>
                        <p>{item.text}</p>
                        {item.needs && <p>Needs {item.needs}.</p>}
                      </li>
                    ))}</ul>
                  ) : <p>{stage === "Now" ? "Nothing open yet." : "Nothing listed yet."}</p>}
                </div>
              );
            })}
          </section>
        ))}
      </div>
    </div>
  ));
}

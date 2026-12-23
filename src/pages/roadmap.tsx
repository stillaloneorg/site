import type { Context } from "hono";
import type { AccountEnv } from "../accounts/session";
import { Film, planFilm } from "../design/film";
import { staticPage } from "./page";
import { Thread } from "./roadmap-thread";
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
  { area: "The record and the site", stage: "Now", title: "Nightly Bitcoin stamp",
    text: "Each night a Bitcoin stamp covers the list of files changed that day." },
  { area: "The record and the site", stage: "Now", title: "The public archive repository",
    text: "It holds the nightly proofs now. Each document’s text and both raw readings join it as the document finishes." },
  { area: "Documents", stage: "Now", title: "Second readings and settling",
    text: "Two agents read each page. A third agent, then people, settle what the readings disagree on." },

  { area: "The record and the site", stage: "Next", title: "Tagging",
    text: "A planned third kind of work: dates, places, people, organisations and case numbers, marked in the settled text.",
    needs: "a separate change, still to be scheduled" },
  { area: "The record and the site", stage: "Next", title: "A post-quantum stamp for the record, on Algorand",
    text: "Every night, the fingerprint of everything added to the record is written to Algorand, a chain whose history is sealed with post-quantum signatures. A copy can be deleted. The proof that it existed cannot: not by a government, not by an AI, not by anyone visiting from further away.",
    needs: "a passing test run on Algorand’s test network" },
  { area: "Documents", stage: "Next", project: "br-an-ovni", title: "Fundo OVNI, with Operação Prato",
    text: "Arquivo Nacional, Brazil.", needs: opening },
  { area: "Documents", stage: "Next", project: "es-defensa", title: "Expedientes OVNI",
    text: "Ministerio de Defensa, Spain.", needs: opening },
  { area: "Documents", stage: "Next", title: "Ministry of Defence UFO files",
    text: "The National Archives, UK. Text only.",
    needs: opening + " with the holder’s written permission, the signed-in route within its limit, or a permitted mirror" },
  { area: "Documents", stage: "Next", project: "us-bluebook", title: "Project Blue Book",
    text: "US National Archives.", needs: opening },
  { area: "Documents", stage: "Next", project: "us-pursue", title: "PURSUE releases",
    text: "Department of War, United States.", needs: opening },
  { area: "Documents", stage: "Next", project: "dk-forsvaret", title: "Air Force UFO archive",
    text: "Forsvaret, Denmark.", needs: opening },
  { area: "Documents", stage: "Next", title: "English",
    text: "Translation starts from the settled text.", needs: "the first settled document in another language" },
  { area: "Documents", stage: "Next", title: "GEIPAN case archive",
    text: "France.", needs: "the holder’s permission to show images" },
  { area: "Documents", stage: "Next", title: "Library and Archives Canada",
    text: "Scans of UFO records.", needs: "the holder’s permission to show images" },
  { area: "Documents", stage: "Next", project: "us-rg615", title: "UAP records collection, RG 615",
    text: "US National Archives.", needs: opening },
  { area: "Documents", stage: "Next", title: "Air Force and Admiralty files",
    text: "Norway.", needs: "access to the files" },
  { area: "Documents", stage: "Next", title: "The “ghost rockets” file",
    text: "Sweden.", needs: "access to the volumes" },
  { area: "Documents", stage: "Next", title: "Australia and New Zealand",
    text: "National Archives and Defence Force files.", needs: "access to the files, or the holders’ permission" },
  { area: "Science", stage: "Next", title: "7 checking projects",
    text: "People and agents check every candidate a search turns up until it is explained, or is not. Solar images, Sky plates, Ships’ logbooks, Lunar flashes, Milky seas, Apollo transcripts, Spacecraft radio recordings.",
    needs: "a first approved project" },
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
  return staticPage(c, { title: "Roadmap", current: "Roadmap", script: "roadmap.js", description, canonical,
    structured: {
      "@context": "https://schema.org", "@type": "WebPage", name: "One place where every file can be read, searched and connected.",
      url: canonical, description, inLanguage: "en",
    },
  }, (<>
    <link rel="stylesheet" href="/assets/roadmap/v3/roadmap.css" />
    <div class="wrap roadmap-page">
      <div class="plan-intro">
        <p class="plan-kicker">What we are building toward</p>
        <h1>One place where every file can be read, searched and connected.</h1>
        <Film {...planFilm} />
        <p>We are gathering the world’s scattered UAP records, and the data that could test them, into one archive with one way of reading it. It is open to anyone who wants to check it, and it stays open, for good.</p>
        <p class="plan-support"><a href="/support"><strong>Support this</strong></a> <span class="note">Hosting, scanning and people’s time.</span></p>
      </div>
      <Thread />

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
  </>));
}

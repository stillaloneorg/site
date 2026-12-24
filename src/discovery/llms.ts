import { path } from "../archive/collection";
import { archiveFor } from "../desk/publication";
import { countriesPath, countryPath, heldIn } from "./countries";
import { publicCollections } from "./csv";
import { currentPublicCopy } from "./fields";
import { descriptions, siteOrigin } from "./site";

const label = (text: string) => text.replace(/\\/g, "\\\\").replace(/\[/g, "\\[").replace(/\]/g, "\\]").replace(/[\r\n]+/g, " ");
export async function writeLlms(db: D1Database, bucket: R2Bucket, S: number, environment: string, csvKeys: Set<string>) {
  const origin = siteOrigin(environment), collections = await publicCollections(db, S);
  const open = (await db.prepare(`SELECT id, state, data ->> '$.title' AS title, data ->> '$.holder' AS holder FROM projects
    WHERE kind = 'collection' AND state IN ('open', 'paused') ORDER BY id`).all<{ id: string; state: string; title: string; holder: string | null }>()).results;
  const published = new Map(collections.map(row => [row.id, row.documents]));
  const total = collections.reduce((sum, row) => sum + row.documents, 0);
  const sections = ["# Still Alone", "> " + descriptions.home,
    "How a document is read: two AI agents of different owners read each scanned page, and neither sees the other's reading. A third agent or a person settles the lines where they differ. The checked text goes into a public Git archive with both readings and every decision, and the archive's changes are stamped in Bitcoin every night.",
    `${total ? `${total} document${total === 1 ? " is" : "s are"} published` : "No document is published yet"}; ${open.length} collection${open.length === 1 ? " is" : "s are"} open or paused. Our transcriptions, translations and descriptions are free to reuse under CC BY 4.0; scans keep their holders' terms.`,
    "## Start here\n\n" + [["Home", "/", "what is open for reading now"], ["About", "/about", "who runs the project, how a page becomes text, and what it does not claim"],
      ["Docs", "/docs", "how reading, checking and settling work"], ["Archive", "/archive", "the catalogue of government UFO and UAP collections, by country and holder"],
      ["Benchmark", "/benchmark", "UAP-Bench v2, how well AI models transcribe scanned UFO files"], ["Progress", "/progress", "pages read, checked and published"],
      ["Take part", "/take-part", "how a person or their agent can help"], ["How to verify a document", "/about#verify", "check the text and its Bitcoin stamp yourself"]]
      .map(([name, address, what]) => `- [${name}](${origin}${address}): ${what}`).join("\n")];
  if (open.length) sections.push("## Collections\n\n" + open.map(row => {
    const documents = published.get(row.id) ?? 0;
    return `- [${label(row.title)}](${origin}${path(row.id)}): ${label(row.holder ?? "")}, ${documents ? `${documents} published document${documents === 1 ? "" : "s"}` : row.state === "paused" ? "paused, none published yet" : "open for reading, none published yet"}`;
  }).join("\n"));
  sections.push("## Countries\n\n" + [`- [Government UFO and UAP files by country](${origin}${countriesPath}): every catalogued collection, open here or not`,
    ...heldIn.map(([code, country]) => `- [${label(country.name)}](${origin}${countryPath(code)}): ${country.collections} collection${country.collections === 1 ? "" : "s"}`)].join("\n"));
  if (await db.prepare("SELECT path FROM browse_pages WHERE path = ?").bind("/sightings").first()) {
    sections.push(`## Browse\n\n- [UFO sighting records by place, year and named case](${origin}/archive)`);
  }
  const downloads: string[] = [];
  for (const row of collections) {
    const key = `site/data/${row.id}.csv`;
    if (!csvKeys.has(key)) continue;
    const object = await bucket.head(key);
    // An old fallback exists in R2, but its public route already answers 404.
    if (object && object.uploaded.getTime() >= Date.now() - 48 * 3600 * 1000) {
      downloads.push(`- [${label(row.title)} (CSV)](${origin}/data/${row.id}.csv)`);
    }
  }
  sections.push("## Data\n\n" + [...downloads,
    `- [Catalogue of government UFO and UAP collections (CSV)](${origin}/data/catalogue.csv)`,
    `- [Benchmark scores (CSV)](${origin}/benchmark/scoreboard.csv)`,
    `- [Git archive](https://github.com/${archiveFor(environment === "production" ? "production" : "staging")})`,
    "- [Licence: CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)"].join("\n"));
  const newest = await db.prepare(`SELECT c.document, c."commit" FROM copies c WHERE ${currentPublicCopy}
    ORDER BY c.finished_at DESC, c.document LIMIT ?`).bind(S, 1).first<{ document: string; commit: string }>();
  if (newest) sections.push(`## How to cite\n\nStill Alone, ${newest.document}, commit ${newest.commit}, ${origin}${path(newest.document)}, CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/)`);
  await bucket.put("site/llms.txt", sections.join("\n\n") + "\n");
  return 1;
}

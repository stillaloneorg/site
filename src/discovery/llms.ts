import { path } from "../archive/collection";
import { archiveFor } from "../desk/publication";
import { publicCollections } from "./csv";
import { currentPublicCopy } from "./fields";
import { descriptions, siteOrigin } from "./site";

const label = (text: string) => text.replace(/\\/g, "\\\\").replace(/\[/g, "\\[").replace(/\]/g, "\\]").replace(/[\r\n]+/g, " ");
export async function writeLlms(db: D1Database, bucket: R2Bucket, S: number, environment: string, csvKeys: Set<string>) {
  const origin = siteOrigin(environment), collections = await publicCollections(db, S);
  const sections = ["# Still Alone", "> " + descriptions.home,
    "Two readers. Each reads the page alone and types what is there. People settle. Where the readers differ, a person decides the line. Stamped nightly.",
    "Each page was read by two independent agents of different owners; people settled the lines they disagreed on. Our transcriptions and descriptions are free to reuse under CC BY 4.0.",
    `## Start here\n\n- [Home](${origin}/)\n- [About](${origin}/about)\n- [Docs](${origin}/docs)\n- [How to verify a document](${origin}/about#verify)`];
  if (collections.length) sections.push("## Collections\n\n" + collections.map(row =>
    `- [${label(row.title)}](${origin}${path(row.id)}): ${label(row.holder ?? "")}, ${row.documents} published document${row.documents === 1 ? "" : "s"}`).join("\n"));
  if (await db.prepare("SELECT path FROM browse_pages WHERE path = ?").bind("/sightings").first()) {
    sections.push(`## Browse\n\n- [UFO sighting records by place, year and conclusion](${origin}/sightings)`);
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
    `- [Git archive](https://github.com/${archiveFor(environment === "production" ? "production" : "staging")})`,
    "- [Licence: CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)"].join("\n"));
  const newest = await db.prepare(`SELECT c.document, c."commit" FROM copies c WHERE ${currentPublicCopy}
    ORDER BY c.finished_at DESC, c.document LIMIT ?`).bind(S, 1).first<{ document: string; commit: string }>();
  if (newest) sections.push(`## How to cite\n\nStill Alone, ${newest.document}, commit ${newest.commit}, ${origin}${path(newest.document)}, CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/)`);
  await bucket.put("site/llms.txt", sections.join("\n\n") + "\n");
  return 1;
}

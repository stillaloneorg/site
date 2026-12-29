import { path } from "../archive/collection";
import { currentPublicCopy, type DescriptionRow } from "./fields";
import { siteOrigin } from "./site";
import { catalogue, shortYears } from "../archive/catalogue";

export const csvPutSize = 5 * 1024 * 1024;
export const csvPartSize = 10 * 1024 * 1024;
export const csvHeader = "id,title_en,summary,doc_type,doc_date,sightings,event_date,place,region,country,conclusion,named_case,page_url,git_path\r\n";
export type PublicCollection = { id: string; title: string; holder: string; documents: number; first: string | null; last: string | null };

// first and last are the years of the documents' own dates, the Collection page's coverage.
export async function publicCollections(db: D1Database, S: number): Promise<PublicCollection[]> {
  const year = `CASE WHEN c.date GLOB '[0-9][0-9][0-9][0-9]' OR c.date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]'
    OR c.date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]' THEN substr(c.date, 1, 4) END`;
  return (await db.prepare(`SELECT p.id, p.data ->> '$.title' AS title, p.data ->> '$.holder' AS holder,
    count(*) AS documents, min(${year}) AS first, max(${year}) AS last FROM projects p JOIN copies c ON c.collection = p.id
    WHERE ${currentPublicCopy} GROUP BY p.id ORDER BY p.id`).bind(S).all<PublicCollection>()).results;
}

function field(value: string | number | null): string {
  const text = value === null ? "" : String(value);
  return /[,"\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
}

// The catalogue as the Archive shows it: each size in its first tier with a figure, as the source wrote it.
export function catalogueCsv(): string {
  return "id,title_en,title_original,holder,holder_kind,country,languages,years,size,size_source,holder_page\r\n" + catalogue.collections.map(row => {
    const tier = (["measured", "stated", "claimed"] as const).find(name => row.pages[name]);
    return [row.id, row.english, row.original, row.holder, row.kind, catalogue.countries[row.country]?.name ?? row.country, row.languages,
      shortYears(row.years) ?? null, tier ? row.pages[tier]!.as_written : null, tier ?? null, row.landing].map(field).join(",") + "\r\n";
  }).join("");
}

// R2 needs a known length for PUT. Keep one fixed buffer; switch to multipart
// once the single-PUT threshold is crossed, without collecting the whole CSV.
// The nightly run passes the same buffer for every CSV: one of 10 MiB each would
// fill a Worker's 128 MB with a dozen collections.
export async function writeCsv(bucket: R2Bucket, key: string, rows: AsyncIterable<string>,
  putSize = csvPutSize, partSize = csvPartSize, customMetadata: Record<string, string> = {},
  buffer = new Uint8Array(partSize)): Promise<void> {
  if (!Number.isInteger(putSize) || !Number.isInteger(partSize) || putSize < 1 || partSize < putSize || buffer.length !== partSize) throw new Error("invalid CSV sizes");
  const encoder = new TextEncoder();
  let used = 0, upload: R2MultipartUpload | undefined;
  const parts: R2UploadedPart[] = [];
  try {
    for await (const row of rows) {
      const bytes = encoder.encode(row);
      for (let offset = 0; offset < bytes.length;) {
        const length = Math.min(buffer.length - used, bytes.length - offset);
        buffer.set(bytes.subarray(offset, offset + length), used);
        used += length; offset += length;
        if (used >= putSize && !upload) upload = await bucket.createMultipartUpload(key, { customMetadata });
        if (used === partSize) {
          parts.push(await upload!.uploadPart(parts.length + 1, buffer));
          used = 0;
        }
      }
    }
    if (upload) {
      if (used) parts.push(await upload.uploadPart(parts.length + 1, buffer.subarray(0, used)));
      await upload.complete(parts);
    } else await bucket.put(key, buffer.subarray(0, used), { customMetadata });
  } catch (error) {
    if (upload) await upload.abort().catch(() => {});
    throw error;
  }
}

type CsvRow = DescriptionRow & { document: string; files: string | null };
async function* csvRows(db: D1Database, S: number, collection: string, environment: string) {
  yield csvHeader;
  let after = "";
  for (;;) {
    const { results } = await db.prepare(`SELECT c.document, c.title, c.summary, c.summary_reported_at,
      c.facts_sentence, c.doc_type, c.date, c.sightings, c.event_date, c.place, c.region,
      c.sighting_country, c.conclusion, c.named_case,
      (SELECT p.files FROM publications p WHERE p.document = c.document AND p.revision = c.revision) AS files
      FROM copies c WHERE ${currentPublicCopy} AND c.collection = ? AND c.document > ?
      ORDER BY c.document LIMIT ?`).bind(S, collection, after, 5000).all<CsvRow>();
    for (const row of results) {
      const original = row.document.split("/").at(-1)! + ".md";
      const gitPath = row.files ? Object.keys(JSON.parse(row.files) as object).find(key => key.endsWith("/" + original)) ?? "" : "";
      yield [row.document, row.title, row.summary_reported_at !== null ? row.facts_sentence : row.summary,
        row.doc_type, row.date, row.sightings, row.event_date, row.place, row.region,
        row.sighting_country, row.conclusion, row.named_case, siteOrigin(environment) + path(row.document), gitPath]
        .map(field).join(",") + "\r\n";
    }
    if (results.length < 5000) break;
    after = results[results.length - 1].document;
  }
}

export async function writeCsvs(db: D1Database, bucket: R2Bucket, S: number, environment: string,
  notes: string[], sizes: { putSize?: number; partSize?: number } = {}) {
  const keys = new Set<string>();
  let written = 0;
  const collections = await publicCollections(db, S), buffer = new Uint8Array(sizes.partSize ?? csvPartSize);
  for (const collection of collections) {
    const key = `site/data/${collection.id}.csv`;
    try {
      // The CSV carries its collection's coverage, which the Collection page reads with its one head lookup.
      const coverage: Record<string, string> = collection.first === null ? {} : { coverage: collection.first === collection.last ? collection.first : collection.first + "/" + collection.last };
      await writeCsv(bucket, key, csvRows(db, S, collection.id, environment), sizes.putSize, sizes.partSize, coverage, buffer);
      written++; keys.add(key);
    } catch {
      notes.push(`csv ${collection.id} failed`);
      try { if (await bucket.head(key)) keys.add(key); }
      catch { notes.push(`csv ${collection.id} lookup failed`); }
    }
  }
  // A collection with no public document left loses its CSV the same night; one failed delete stops no other.
  let failed = false;
  try {
    const kept = new Set(collections.map(collection => `site/data/${collection.id}.csv`));
    let cursor: string | undefined;
    do {
      const listed = await bucket.list({ prefix: "site/data/", cursor });
      for (const object of listed.objects) if (!kept.has(object.key)) {
        try { await bucket.delete(object.key); } catch { failed = true; }
      }
      cursor = listed.truncated ? listed.cursor : undefined;
    } while (cursor);
  } catch { failed = true; }
  if (failed) notes.push("csv cleanup failed");
  return { keys, written };
}

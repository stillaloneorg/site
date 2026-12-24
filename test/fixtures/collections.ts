// Open collections in number, for the size tests: the registry's ids, then ids made from the committed catalogue, with
// its names, holders and countries. The figures are made up, and fall with the rank so that the largest are known.
import mappings from "../../src/archive/projects.json";
import { catalogue } from "../../src/archive/catalogue";

const drawn = ["us-bluebook", "us-pursue", "us-rg615", "us-fbi-vault", "es-defensa", "dk-forsvaret", "br-an"];
const codes: Record<string, string> = { English: "en", Portuguese: "pt", Spanish: "es", French: "fr", Danish: "da", Italian: "it", German: "de" };

export function manyCollections(count: number) {
  const entries = new Map(catalogue.collections.map(entry => [entry.id, entry]));
  const ids: Record<string, string | string[]> = mappings;
  const mapped = Object.keys(ids);
  const picked = [...drawn, ...mapped.filter(id => !drawn.includes(id))].map(id => ({ id, entry: entries.get([ids[id]].flat()[0])! }));
  const used = new Set(Object.values(ids).flat());
  for (const entry of catalogue.collections) if (!used.has(entry.id) && !entry.parent) {
    const name = entry.english.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").split("-").slice(0, 3).join("-");
    picked.push({ id: `${entry.country === "INT" ? "un" : entry.country.toLowerCase()}-${name}-${entry.id.toLowerCase()}`, entry });
  }
  return picked.slice(0, count).map(({ id, entry }, i) => {
    const pages = Math.max(12, Math.floor(130_000 / (i + 1) ** 1.6)), part = (share: number) => Math.floor(pages * share);
    return {
      id, data: { title: entry.english, holder: entry.holder, language: codes[entry.languages.split(/[ ,;(]/)[0]] ?? "en" },
      figures: {
        pages_known: pages, pages_read_once: part(.6), pages_read_twice: part(.4), pages_settled: part(.3), pages_finished: part(.15),
        pages_to_read: pages - part(.4), pages_translated: 0, lines_open: 40, lines_waiting: i % 3 ? 0 : 17, pages_scan_shown: pages,
        documents_known: part(.3), documents_finished: part(.05),
        second_by_family: { claude: 0, gpt: part(.2), gemini: part(.2), grok: part(.2), muse: part(.2), other: part(.2) },
        oldest: [1, 2, 3].map(n => ({ document: `${id}/box-01/d00${n}`, pages: 6, read: "second" as const, barred: ["claude" as const] })),
      },
    };
  });
}

/** Opens `count` of them, the first opened last, and publishes their figures (zeros past the page count when `read` is false). */
export async function seedCollections(db: D1Database, count: number, at: number, read = true) {
  const list = manyCollections(count);
  const rows = JSON.stringify(list.map(({ id, data, figures }, i) => ({ id, data, opened: new Date((at - i * 86400) * 1000).toISOString(),
    figures: read ? figures : { ...figures, pages_read_once: 0, pages_read_twice: 0, pages_settled: 0, pages_finished: 0, pages_to_read: figures.pages_known } })));
  await db.batch([
    db.prepare(`INSERT INTO projects (id, kind, state, data, "commit", changed_at)
      SELECT value ->> '$.id', 'collection', 'open', value -> '$.data', 'fixture', ?2 FROM json_each(?1)`).bind(rows, at),
    db.prepare(`INSERT INTO events (at, kind, action, idem_key, collection, detail)
      SELECT ?2, 'registry', 'open', 'open:' || (value ->> '$.id'), value ->> '$.id', json_object('merged_at', value ->> '$.opened') FROM json_each(?1)`).bind(rows, at),
    db.prepare(`INSERT INTO collection_totals (collection, as_of, data)
      SELECT value ->> '$.id', ?2, value -> '$.figures' FROM json_each(?1)`).bind(rows, at),
  ]);
  return list;
}

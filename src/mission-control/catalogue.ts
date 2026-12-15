import { firstReadLimit } from "../desk/leases";
import { readTotals } from "../desk/totals";
import { readCollectionTotals, readHours } from "../home/counts";

const families = ["claude", "gpt", "gemini", "grok", "muse", "other"] as const;
export const TOTALS_KEYS = [
  "pages_known", "pages_read_once", "pages_read_twice", "pages_unread", "lines_waiting", "lines_third_check",
  "lines_settled_today", "documents_known", "documents_finished", "collections_open", "english_waiting",
  "english_oldest_wait", "flags_waiting", "flags_oldest_wait", "agents_24h", "volunteers", "second_waiting_day",
  ...families.flatMap(family => [`second_waiting_${family}`, `second_oldest_wait_${family}`, `second_mean_wait_${family}`]),
].sort();

export const integer = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0;
const nullableInt = (value: unknown) => value === null || integer(value);
const collectionId = (value: unknown) => typeof value === "string" && /^[a-z0-9][a-z0-9-]{0,63}$/.test(value);
export function unitId(value: string) {
  const parts = value.split("/");
  const [collection, file, page] = parts;
  return parts.length === 3 && collectionId(collection) && /^[^\x00-\x1f@]+$/.test(file) && !file.includes("://") && /^p[0-9]{3,}$/.test(page);
}
const oneOf = (...values: readonly (string | number | null)[]) => (value: unknown) =>
  values.some(allowed => value === allowed);

const states = ["approved", "open", "paused"] as const;
const queueCounts = [
  ["first_reads", "pages", "pages_unread"],
  ["second_reads", "pages", null],
  ["third_readings", "lines", "lines_third_check"],
  ["people", "lines", "lines_waiting"],
  ["english", "documents", "english_waiting"],
  ["flags", "flags", "flags_waiting"],
] as const;

const collectionCounts = ["pages_known", "pages_read_once", "pages_read_twice", "pages_settled", "pages_to_read",
  "pages_translated", "lines_open", "lines_waiting", "pages_scan_shown", "documents_known", "documents_finished"] as const;

// A cold first slice can include both the files scan and an indexed lookup per file in the slice.
const SLICE = 6_000;
const cutDays = 28;
const day = 86400;
const saoPauloOffset = 3 * 3600;

type SliceCounts = { collection: string; last: string; pages: number; held: number; pages_in_cut_files: number };
type ReadResult = { as_of: number; rows: Record<string, unknown>[]; last?: string | null };
type Query = {
  input: "none" | "since";
  fields: readonly Record<string, (value: unknown) => boolean>[];
  read: (db: D1Database, at: number, since: string | null) => Promise<ReadResult | null>;
};

export const catalogue: Readonly<Record<string, Query>> = {
  totals: {
    input: "none",
    fields: [{ key: oneOf(...TOTALS_KEYS), value: nullableInt }],
    async read(db) {
      const { as_of, values } = await readTotals(db, TOTALS_KEYS, { strict: true });
      return as_of === null ? null : { as_of, rows: TOTALS_KEYS.map(key => ({ key, value: values[key] })) };
    },
  },
  "collection-totals": {
    input: "none",
    fields: [{ collection: collectionId, as_of: integer,
      ...Object.fromEntries(collectionCounts.map(key => [key, integer])),
      ...Object.fromEntries(families.map(family => [`second_${family}`, integer])),
    }],
    async read(db, at) {
      const counts = await readCollectionTotals(db, at);
      if (counts === null) return null;
      const rows = counts.map(({ collection, as_of, data }) => ({ collection, as_of,
        ...Object.fromEntries(collectionCounts.map(key => [key, data[key]])),
        ...Object.fromEntries(families.map(family => [`second_${family}`, data.second_by_family[family]])),
      }));
      return { as_of: rows.length ? Math.max(...rows.map(row => row.as_of)) : at, rows };
    },
  },
  hours: {
    input: "none",
    fields: [{ hour: integer, pages: integer, decisions: integer, lines_waiting: nullableInt, agents_24h: nullableInt, snap_at: nullableInt }],
    async read(db, at) {
      const hours = await readHours(db, at, 744);
      if (hours === null) return null;
      const rows = hours.map(({ hour, pages, decisions, lines_waiting, agents_24h, snap_at }) =>
        ({ hour, pages, decisions, lines_waiting, agents_24h, snap_at }));
      return { as_of: rows.at(-1)?.hour ?? at, rows };
    },
  },
  queues: {
    input: "none",
    fields: [
      { kind: oneOf("queue"), queue: oneOf(...queueCounts.map(([name]) => name)),
        unit: oneOf("pages", "lines", "documents", "flags"), waiting: nullableInt },
      { kind: oneOf("stop"), collection: collectionId, lines_waiting: integer, limit: integer, headroom: integer, blocked: oneOf(0, 1) },
    ],
    async read(db) {
      const { as_of, values } = await readTotals(db, undefined, { strict: true });
      if (as_of === null) return null;
      const second = families.map(family => values[`second_waiting_${family}`]);
      if (!second.every(nullableInt)) return null;
      const secondWaiting = second.every(integer) ? second.reduce((sum, count) => sum + count, 0) : null;
      const queues = queueCounts.map(([queue, unit, key]) => ({
        kind: "queue", queue, unit, waiting: key === null ? secondWaiting : values[key],
      }));
      const { results } = await db.prepare(`SELECT id AS collection FROM projects
        WHERE kind = 'collection' AND state = 'open' ORDER BY id`).all<{ collection: string }>();
      const stops = results.map(({ collection }) => {
        const waiting = values[`lines_waiting:${collection}`];
        const lines_waiting = waiting === undefined ? 0 : waiting;
        if (lines_waiting === null) throw new Error("Null stop count");
        return { kind: "stop", collection, lines_waiting, limit: firstReadLimit,
          headroom: Math.max(0, firstReadLimit - lines_waiting), blocked: Number(lines_waiting > firstReadLimit) };
      });
      return { as_of, rows: [...queues, ...stops] };
    },
  },
  collections: {
    input: "since",
    fields: [{ collection: collectionId, state: oneOf(...states, null), files: nullableInt, files_cut: nullableInt,
      files_eligible: oneOf(null), cut_by_day: value => value === null
        || (Array.isArray(value) && value.length === cutDays && value.every(integer)),
      pages: integer, held: integer, pages_in_cut_files: integer,
    }],
    async read(db, at, since) {
      const { results: projects } = await db.prepare(`SELECT id AS collection, state FROM projects
        WHERE kind = 'collection' AND state IN ('approved', 'open', 'paused') ORDER BY id`)
        .all<{ collection: string; state: string }>();
      const { results: counts } = await db.prepare(`WITH slice AS (
          SELECT id, collection, file, text_use FROM units WHERE id > ?1 ORDER BY id LIMIT ${SLICE}
        ), per_file AS (
          SELECT collection, file, max(id) AS last, count(*) AS pages, count(*) FILTER (WHERE text_use = 'held') AS held
          FROM slice GROUP BY collection, file
        )
        SELECT u.collection, max(u.last) AS last, sum(u.pages) AS pages, sum(u.held) AS held,
          coalesce(sum(u.pages) FILTER (WHERE f.cut_at IS NOT NULL), 0) AS pages_in_cut_files
        FROM per_file u LEFT JOIN files f ON f.id = u.file AND f.collection = u.collection GROUP BY u.collection`)
        .bind(since ?? "").all<SliceCounts>();
      // A full slice may have a successor. An exact multiple ends with an empty continuation.
      const last = counts.reduce((latest, row) => row.last > latest ? row.last : latest, "");
      const next = counts.reduce((sum, row) => sum + row.pages, 0) === SLICE ? last : null;
      const slice = new Map(counts.map(row => [row.collection, row]));

      let files = new Map<string, { files: number; files_cut: number; cut_by_day: number[] }>();
      if (since === null) {
        const start = Math.floor((at - saoPauloOffset) / day) * day + saoPauloOffset - (cutDays - 1) * day;
        const buckets = Array.from({ length: cutDays }, (_, i) =>
          `count(*) FILTER (WHERE cut_at >= ?1 + ${i * day} AND cut_at < ?1 + ${(i + 1) * day})`);
        const { results } = await db.prepare(`SELECT collection, count(*) AS files, count(cut_at) AS files_cut,
          json_array(${buckets.join(", ")}) AS cut_by_day FROM files GROUP BY collection`)
          .bind(start).all<{ collection: string; files: number; files_cut: number; cut_by_day: string }>();
        files = new Map(results.map(row => [row.collection, { files: row.files, files_cut: row.files_cut,
          cut_by_day: JSON.parse(row.cut_by_day) }]));
      }
      const rows = projects.flatMap(({ collection, state }) => {
        const counts = slice.get(collection);
        const file = files.get(collection);
        if (since !== null && !counts) return [];
        return [{ collection, state: since === null ? state : null,
          files: since === null ? file?.files ?? 0 : null, files_cut: since === null ? file?.files_cut ?? 0 : null,
          files_eligible: null, cut_by_day: since === null ? file?.cut_by_day ?? Array<number>(cutDays).fill(0) : null,
          pages: counts?.pages ?? 0, held: counts?.held ?? 0, pages_in_cut_files: counts?.pages_in_cut_files ?? 0 }];
      });
      return { as_of: at, rows, last: next };
    },
  },
};

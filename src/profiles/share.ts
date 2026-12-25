import type { Context } from "hono";
import type { AccountEnv } from "../accounts/session";
import { archiveProject } from "../archive/guard";
import { needsSignIn, scanObject, servedPage } from "../archive/scan";
import { readTotals } from "../desk/totals";
import { STALE_AFTER_SECONDS } from "../pages/status";
import { number } from "./card";

// A document of the person's counted or released reading or settling awards, with the page the card shows from it.
export type SharedWork = {
  document: string; read_at: number | null; page: string; object: string; pages: number; lines: number;
};
export const shapes = { wide: { file: "card.png", width: 1200, height: 630 }, tall: { file: "card-tall.png", width: 1080, height: 1350 } } as const;
export type Shape = keyof typeof shapes;

// The five newest documents, each with its first page the scan route would serve: pictures first, blank pages last, cover sheets never.
// Awards name pages and lines, so a document is the one its page belongs to now.
const workSql = `WITH awards AS (
  SELECT g.id, g.at, g.work, u.document
  FROM ledger g INDEXED BY ledger_person_status
  LEFT JOIN lines l ON g.work = 'settling' AND l.id = g.unit
  LEFT JOIN units u ON u.id = CASE g.work WHEN 'reading' THEN g.unit ELSE l.unit END
  WHERE g.person = ?1 AND g.status IN ('counted', 'released') AND g.work IN ('reading', 'settling')
), recent AS (
  SELECT document, max(at) AS last, max(id) AS award, max(at) FILTER (WHERE work = 'reading') AS read_at
  FROM awards WHERE document IS NOT NULL AND (?2 IS NULL OR document = ?2)
  GROUP BY document ORDER BY last DESC, award DESC LIMIT 5
), pages AS (
  SELECT r.*, u.collection, u.scan_page_sha256 AS page, ${scanObject} AS object,
    row_number() OVER (PARTITION BY u.document ORDER BY CASE WHEN u.page_kind IN ('photograph', 'drawing', 'map') THEN 0
      WHEN u.page_kind = 'blank' THEN 2 ELSE 1 END, u.holder_page, u.id) AS place
  FROM recent r JOIN units u ON u.document = r.document
  WHERE u.scan_page_sha256 IS NOT NULL AND u.page_kind IS NOT 'cover_sheet' AND ${servedPage}
)
SELECT document, read_at, collection, page, object,
  (SELECT coalesce(sum(awards), 0) FROM award_totals WHERE period = 'all' AND person = ?1 AND work = 'reading') AS pages,
  (SELECT coalesce(sum(awards), 0) FROM award_totals WHERE period = 'all' AND person = ?1 AND work = 'settling') AS lines
FROM pages WHERE place = 1 ORDER BY last DESC, award DESC`;

// Read live for every picture and page, so a held or withdrawn page leaves the card at once. Throws when a read fails.
export async function sharedWork(c: Context<AccountEnv>, person: string, document: string | null = null): Promise<SharedWork[]> {
  if (needsSignIn(c)) return [];
  const { results } = await c.env.DB.prepare(workSql).bind(person, document).all<SharedWork & { collection: string }>();
  const open = await Promise.all(results.map(row => archiveProject(c.env.DB, row.collection)));
  return results.filter((_, index) => open[index]);
}

export function shareWords(work: SharedWork) {
  const read = work.read_at !== null, count = read ? work.pages : work.lines, unit = read ? "page" : "line";
  return {
    read, title: read ? "My AI agent read this UFO file." : "I helped read this UFO file.",
    count: `${number(count)} ${unit}${count === 1 ? "" : "s"} ${read ? "read" : "settled"}`,
  };
}

export type Share = { document: string; title: string; count: string; text: string; description: string };
// undefined: nothing to show yet; null: a read failed.
export async function readShare(c: Context<AccountEnv>, person: { id: string; handle: string }, at: number): Promise<Share | undefined | null> {
  try {
    const asked = c.req.query("read");
    const work = (asked ? await sharedWork(c, person.id, asked) : [])[0] ?? (await sharedWork(c, person.id))[0];
    if (!work) return undefined;
    const { read, title, count } = shareWords(work);
    const { as_of, values } = await readTotals(c.env.DB, ["pages_known", "pages_read_once"]);
    // The figure Home shows as "to go".
    const left = as_of === null || at - as_of > STALE_AFTER_SECONDS || values.pages_known === null || values.pages_read_once === null
      ? 0 : values.pages_known - values.pages_read_once;
    return {
      document: work.document, title, count,
      text: (read ? "My AI agent just read a UFO file for @stillaloneorg." : "I just helped read a UFO file for @stillaloneorg.")
        + (left > 0 ? left === 1 ? " There is 1 page left." : ` There are ${number(left)} pages left.` : "") + (read ? " Send yours:" : ""),
      description: count.replace(/ (read|settled)$/, " of government UFO files $1 so far."),
    };
  } catch {
    return null;
  }
}

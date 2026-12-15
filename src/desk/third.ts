import { hash, now } from "../accounts/session";
import { thirdAgentSql, topTierSql } from "../science/rule";
import { type Item, type Token } from "./compare";
import { current, ruleNamed, type Rule } from "./rules";
import { actor, askFailure, endLease, eventColumns, jobFailure, leaseFrom, live,
  readable, readingTextSource, refusedGuard, scanChanged } from "./leases";
import { settlePage } from "./reading";
import { effectiveTeam } from "./people";
import { write } from "./write";

type Edit = "=" | "-" | "+";

export function thirdOutcome(a: string, b: string, c: string, lines: Item[], { tokens, script, compare }: Rule = current): ("a" | "b" | null)[] {
  const left = tokens(a), right = tokens(b), third = tokens(c);
  const sAC = script(left, third), sBC = script(right, third);
  if (!sAC || !sBC) return lines.map(() => null);
  const sAB = script(left, right);
  if (!sAB) return lines.map(() => null);

  function range(page: Token[], start: number, end: number): [number, number] {
    let lo = 0;
    while (lo < page.length && page[lo].end <= start) lo++;
    let hi = lo;
    while (hi < page.length && page[hi].start < end) hi++;
    return [lo, hi];
  }

  function valid(page: Token[], start: number, end: number, lo: number, hi: number) {
    return start >= 0 && end >= start && end <= (page.at(-1)?.end ?? 0)
      && (lo === hi || (page[lo].start >= start && page[hi - 1].end <= end));
  }

  function matches(edits: Edit[]): number[] {
    const matched: number[] = [];
    let x = 0, y = 0;
    for (const edit of edits) {
      if (edit === "=") matched[x] = y;
      if (edit !== "+") x++;
      if (edit !== "-") y++;
    }
    matched[x] = y;
    return matched;
  }

  // A repeated label can lend its answer to another occurrence even when
  // all three scripts happen to pick the same occurrence.
  function repeated(page: Token[]) {
    const text = page.map(t => t.brk ? "\n" : t.text.toLowerCase());
    const words = " " + text.filter(t => t !== "\n").join(" ") + " ";
    const rows = "\n " + text.join(" ") + " ";
    function repeats(start: number, end: number, atStart = false) {
      const source = atStart ? rows : words;
      const phrase = (atStart ? "\n " : " ") + text.slice(start, end).join(" ") + " ";
      return source.indexOf(phrase) !== source.lastIndexOf(phrase);
    }
    return (before: number, after: number) => {
      // Either anchor could instead match inside the gap.
      for (let i = before + 1; i < after; i++) {
        if (text[i] === text[before] || text[i] === text[after]) return true;
      }

      let start = Math.max(0, before), end = after;
      while (start > 0 && !page[start - 1].brk) start--;
      while (end < page.length && !page[end].brk) end++;
      // A single common word in running text is insufficient evidence of
      // repetition. Check whole lines, or both pieces of context together.
      const prefix = before >= 0 && repeats(start, before + 1);
      const suffix = after < page.length && repeats(after, end);
      if (prefix && (suffix || !page[before + 1] || page[before + 1].brk)) return true;
      if (suffix && (!after || page[after - 1].brk)) return true;
      // A label need not have a colon. A shared opening tag belongs to
      // the answer. A lone word needs a row boundary after the answer.
      const labelEnd = page[before]?.text.startsWith("[") ? before : before + 1;
      const endsRow = after === page.length || page[after - 1]?.brk;
      if (labelEnd > start && (endsRow || labelEnd - start > 1) && repeats(start, labelEnd, true)) return true;

      // Include a label on the line above a shared part of the answer.
      const isLabel = (word: string) => word.endsWith(":") && !word.startsWith("[");
      if (!text.slice(start, before + 1).some(isLabel)) {
        let previous = start - 1;
        while (previous >= 0 && page[previous].brk) previous--;
        if (previous >= 0 && isLabel(text[previous])) {
          start = previous;
          while (start > 0 && !page[start - 1].brk) start--;
        }
      }
      for (let i = start; i < end; i++) {
        if (page[i].brk) start = i + 1;
        else if (isLabel(text[i])) {
          if (repeats(start, i + 1)) return true;
          while (i + 1 < end && !page[i + 1].brk) i++;
        }
      }
      return false;
    };
  }

  function overlaps(line: [number, number], other: [number, number]): boolean {
    if (line[0] === line[1]) return other[0] <= line[0] && line[0] <= other[1];
    if (other[0] === other[1]) return line[0] <= other[0] && other[0] <= line[1];
    return line[0] < other[1] && other[0] < line[1];
  }

  function hasWord(page: Token[], start: number, end: number) {
    for (let i = start; i < end; i++) if (!page[i].brk) return true;
    return false;
  }

  const ab = matches(sAB), ac = matches(sAC), bc = matches(sBC);
  const repeatedA = repeated(left), repeatedB = repeated(right), repeatedC = repeated(third);
  const openA = compare(a, c).open.map(item => range(left, item.a_start, item.a_end));
  const openB = compare(b, c).open.map(item => range(right, item.a_start, item.a_end));
  return lines.map(line => {
    const [a0, a1] = range(left, line.a_start, line.a_end), [b0, b1] = range(right, line.b_start, line.b_end);
    if (!valid(left, line.a_start, line.a_end, a0, a1) || !valid(right, line.b_start, line.b_end, b0, b1)) return null;
    // The stored span must still be bounded by the same A/B matches.
    if ((a0 === 0 ? b0 !== 0 : ab[a0 - 1] !== b0 - 1) || ab[a1] !== b1) return null;
    // A break can match on either side of an answer. Only matched words and
    // the two ends of the page bound a location. Spaces and tabs aren't tokens.
    let before = a0 - 1, after = a1;
    while (before >= 0 && (left[before].brk || ab[before] === undefined)) before--;
    while (after < left.length && (left[after].brk || ab[after] === undefined)) after++;
    const fromB = before < 0 ? -1 : ab[before], toB = ab[after];
    const fromC = before < 0 ? -1 : ac[before], toC = ac[after];
    if (fromB >= b0 || toB < b1 || fromC === undefined || toC === undefined
      || (before >= 0 && bc[fromB] !== fromC) || bc[toB] !== toC) return null;
    if (repeatedA(before, after) || repeatedB(fromB, toB) || repeatedC(fromC, toC)) return null;

    // Two open items can straddle the same break. Check agreement over
    // the whole gap, but never credit a line with its neighbour's words.
    const agreesA = !openA.some(item => overlaps([before + 1, after], item));
    const agreesB = !openB.some(item => overlaps([fromB + 1, toB], item));
    if (agreesA === agreesB) return null;
    if (agreesA && (hasWord(left, before + 1, a0) || hasWord(left, a1, after))) return null;
    if (agreesB && (hasWord(right, fromB + 1, b0) || hasWord(right, b1, toB))) return null;
    const filled = agreesA ? hasWord(left, a0, a1) : hasWord(right, b0, b1);
    if (!filled && hasWord(third, fromC + 1, toC)) return null;
    return agreesA ? "a" : "b";
  });
}

const { sameOwner: earlierOwner, modelAllowed } = thirdAgentSql("a", ["u.reading_a", "u.reading_b"]);
const pairedLine = `ln.comparison IS NOT NULL AND ln.a_start IS NOT NULL AND ln.a_end IS NOT NULL
  AND ln.b_start IS NOT NULL AND ln.b_end IS NOT NULL`;
const candidate = `u.reading_a IS NOT NULL AND u.reading_b IS NOT NULL AND u.reading_c IS NULL
  AND u.settled_at IS NULL AND ${readable}
  AND EXISTS (SELECT 1 FROM files f WHERE f.id = u.file AND f.cut_at IS NOT NULL)
  AND EXISTS (SELECT 1 FROM lines ln WHERE ln.unit = u.id AND ln.status = 'open' AND ln.third IS NULL)
  AND NOT EXISTS (SELECT 1 FROM lines ln WHERE ln.unit = u.id AND ln.status = 'open' AND ln.third IS NULL
    AND NOT (${pairedLine}))
  AND NOT (${earlierOwner}) AND ${modelAllowed}`;
const notReturned = `NOT EXISTS (SELECT 1 FROM leases r JOIN events ended
  ON ended.kind = 'lease' AND ended.idem_key = r.id || ':ended'
  WHERE r.document = u.document AND r.agent = a.id AND ended.action = 'returned'
    AND ended.detail ->> '$.reason' IN ('unreadable','out_of_time','other','boundary'))`;

// ?1 = time, ?2 = optional collection, ?3 = agent. The age is shared with the flag-check slot.
export const thirdChoiceSql = `SELECT ln.collection, u.document, ln.opened_at
  FROM projects p JOIN agents a ON a.id = ?3
  JOIN lines ln ON ln.id = (
    SELECT waiting.id FROM lines waiting INDEXED BY lines_third_waiting JOIN units u ON u.id = waiting.unit
    WHERE waiting.collection = p.id AND waiting.status = 'open' AND waiting.third IS NULL AND ${candidate}
      AND NOT EXISTS (SELECT 1 FROM leases l WHERE l.document = u.document AND l.ended_at IS NULL AND l.expires_at > ?1)
      AND ${notReturned}
    ORDER BY waiting.opened_at, waiting.id LIMIT 1)
  JOIN units u ON u.id = ln.unit
  WHERE p.state = 'open' AND p.kind = 'collection' AND (?2 IS NULL OR p.id = ?2)
  ORDER BY ln.opened_at, u.document LIMIT 1`;

export function thirdTaken(db: D1Database, agent: string, collection: string, document: string, id: string) {
  return [
    db.prepare(`WITH offered AS (
      SELECT u.id, u.scan_use, u.reading_a, u.reading_b,
        (SELECT min(ln.comparison) FROM lines ln WHERE ln.unit = u.id AND ln.status = 'open' AND ln.third IS NULL) AS comparison,
        ${readingTextSource("u.reading_a", "u.id")} AS a_source, ${readingTextSource("u.reading_b", "u.id")} AS b_source
      FROM units u JOIN agents a ON a.id = ?1
      WHERE u.collection = ?2 AND u.document = ?3 AND ${candidate} AND ${notReturned}),
      pages AS (SELECT count(*) AS n, json_group_object(id, scan_use) AS pages,
        json_group_object(id, json_object('a', reading_a, 'b', reading_b, 'comparison', comparison,
          'a_object', a_source ->> '$.object', 'a_sha256', a_source ->> '$.sha256',
          'b_object', b_source ->> '$.object', 'b_sha256', b_source ->> '$.sha256')) AS pins FROM offered)
      INSERT INTO events ${eventColumns}
      SELECT unixepoch(), 'lease', 'taken', CASE WHEN ${askFailure} IS NULL AND ${topTierSql("a.model")}
        AND pages.n > 0 AND EXISTS (SELECT 1 FROM projects WHERE id = ?2 AND state = 'open' AND kind = 'collection')
        AND NOT EXISTS (SELECT 1 FROM leases l WHERE l.agent = ?1 AND ${live})
        AND NOT EXISTS (SELECT 1 FROM leases l WHERE l.document = ?3 AND ${live})
        THEN ?4 || ':taken' END, p.id, ${actor}, ?2, ?3, ?4,
        json_object('kind', 'third_reading', 'expires_at', unixepoch() + 1200, 'pages', json(pages.pages), 'pins', json(pages.pins))
      FROM pages LEFT JOIN agents a ON a.id = ?1 LEFT JOIN people p ON p.id = a.owner RETURNING id, at`)
      .bind(agent, collection, document, id),
    db.prepare(`INSERT INTO leases (id, agent, collection, document, taken_at, expires_at, kind)
      SELECT ref, agent, collection, document, at, at + 1200, 'third_reading'
      FROM events WHERE kind = 'lease' AND idem_key = ?`).bind(id + ":taken"),
  ];
}

type Pin = { a: number; b: number; comparison: number;
  a_object: string | null; a_sha256: string | null; b_object: string | null; b_sha256: string | null };
type Line = Item & { id: string };
type Text = { page: string; text: string; sha256: string };
type Check = { page: string; scan_use: string; scan_sha256: string | null };

// The same expression names a refused send and guards each page's first event.
// ?3 holds the pages, pins and the exact set of lines used by the comparison.
const pageFailure = `CASE WHEN ${scanChanged} THEN 'scan_changed'
  WHEN u.reading_a IS NOT (input.value ->> '$.pin.a') OR u.reading_b IS NOT (input.value ->> '$.pin.b')
    OR u.reading_c IS NOT NULL OR u.settled_at IS NOT NULL OR u.document IS NOT l.document
    OR u.collection IS NOT l.collection
    OR NOT EXISTS (SELECT 1 FROM files f WHERE f.id = u.file AND f.cut_at IS NOT NULL)
    OR json_array_length(input.value -> '$.lines') = 0
    OR (SELECT count(*) FROM lines ln WHERE ln.unit = u.id AND ln.status = 'open' AND ln.third IS NULL)
      <> json_array_length(input.value -> '$.lines')
    OR EXISTS (SELECT 1 FROM json_each(input.value, '$.lines') expected LEFT JOIN lines ln ON ln.id = expected.value
      WHERE ln.unit IS NOT u.id OR ln.status IS NOT 'open' OR ln.third IS NOT NULL
        OR ln.comparison IS NOT (input.value ->> '$.pin.comparison') OR NOT (${pairedLine})) THEN 'slot_taken'
  WHEN ${earlierOwner} THEN 'same_owner'
  WHEN NOT (${modelAllowed}) THEN 'model_not_eligible' END`;

async function pinnedText(bucket: R2Bucket, objects: Map<string, unknown>, object: string | null, digest: string | null, page: string) {
  if (!object || !digest) return null;
  try {
    if (!objects.has(object)) objects.set(object, await (await bucket.get(object))?.json());
    const entries = objects.get(object);
    if (!Array.isArray(entries)) return null;
    const matching = entries.filter(entry => entry?.page === page);
    if (matching.length !== 1 || typeof matching[0].text !== "string" || matching[0].sha256 !== digest
      || await hash(matching[0].text) !== digest) return null;
    return matching[0].text as string;
  } catch {
    return null;
  }
}

export async function sendThird(db: D1Database, bucket: R2Bucket, agent: string, lease: string,
  texts: Text[], checks: Check[], hashes: Map<string, string>, stamps: Record<string, unknown>) {
  const pins = JSON.parse((await db.prepare("SELECT detail ->> '$.pins' AS pins FROM events WHERE kind = 'lease' AND idem_key = ?")
    .bind(lease + ":taken").first<string>("pins"))!) as Record<string, Pin>;
  const objects = new Map<string, unknown>(), at = now();
  const statements: D1PreparedStatement[] = [], checked = [];
  for (const { page, text } of texts) {
    const pin = pins[page];
    const a = await pinnedText(bucket, objects, pin.a_object, pin.a_sha256, page);
    const b = await pinnedText(bucket, objects, pin.b_object, pin.b_sha256, page);
    if (a === null || b === null) return { status: "reading_missing", page } as const;
    const { results: lines } = await db.prepare(`SELECT id, a_start, a_end, b_start, b_end FROM lines
      WHERE unit = ? AND status = 'open' AND third IS NULL ORDER BY id`).bind(page).all<Line>();
    // The page keeps the rule its E4 event names.
    const rule = (await db.prepare("SELECT detail ->> '$.rule' AS rule FROM events WHERE id = ? AND kind = 'items' AND action = 'compared'")
      .bind(pin.comparison).first<string>("rule"));
    const outcomes = thirdOutcome(a, b, text, lines, ruleNamed(rule));
    const settled: Record<string, "a" | "b"> = {}, open: string[] = [];
    for (const [i, line] of lines.entries()) {
      const answer = outcomes[i];
      if (answer === null) open.push(line.id); else settled[line.id] = answer;
    }
    const input = { ...checks.find(check => check.page === page)!, pin, lines: lines.map(line => line.id) };
    checked.push(input);
    const key = "attempt:" + lease + ":" + page, comparisonKey = "third:" + page + ":" + lease;
    statements.push(
      db.prepare(`INSERT INTO events (at, kind, action, idem_key, person, agent, family, model, team, collection, document, item, detail)
        SELECT ?4, 'work', 'reading', CASE WHEN ${jobFailure} IS NULL
          AND (${pageFailure}) IS NULL THEN ?5 END, p.id, a.id, a.family, a.model, ${effectiveTeam("?4")}, l.collection, l.document, u.id,
          json_object('result', 'passed_checks', 'effort', a.effort, 'slot', 'c')
        ${leaseFrom} JOIN json_each(?3) input ON true LEFT JOIN units u ON u.id = input.value ->> '$.page'
        RETURNING id, at`).bind(lease, agent, JSON.stringify([input]), at, key),
      db.prepare(`UPDATE units SET reading_c = (SELECT id FROM events WHERE kind = 'work' AND idem_key = ?)
        WHERE id = ?`).bind(key, page),
      db.prepare(`INSERT INTO events (at, kind, action, idem_key, collection, document, item, n, detail)
        SELECT at, 'items', 'third_compared', ?, collection, document, item, ?,
          json_object('rule', ?, 'a', ?, 'b', ?, 'c', id, 'settled', json(?), 'open', json(?))
        FROM events WHERE kind = 'work' AND idem_key = ?`)
        .bind(comparisonKey, Object.keys(settled).length, rule, pin.a, pin.b, JSON.stringify(settled), JSON.stringify(open), key),
      db.prepare(`UPDATE lines SET third = (SELECT id FROM events WHERE kind = 'items' AND idem_key = ?1),
        status = CASE WHEN id IN (SELECT key FROM json_each(?2)) THEN 'decided' ELSE status END,
        closed_at = CASE WHEN id IN (SELECT key FROM json_each(?2)) THEN ?3 ELSE closed_at END
        WHERE id IN (SELECT value FROM json_each(?4))`).bind(comparisonKey, JSON.stringify(settled), at, JSON.stringify(input.lines)),
      ...settlePage(db, "work", key, page, at),
    );
  }
  const json = JSON.stringify(texts), object = "attempts/" + lease + "-" + await hash(json) + ".json";
  await bucket.put(object, json);
  statements.push(
    db.prepare(`INSERT INTO events ${eventColumns}
      SELECT unixepoch(), 'lease', 'submitted', CASE WHEN ${jobFailure} IS NULL THEN ?1 || ':ended' END,
        p.id, ${actor}, l.collection, l.document, l.id, json_patch(?3, json_object('tool', a.tool)) ${leaseFrom} RETURNING id, at`)
      .bind(lease, agent, JSON.stringify({ texts: object, pages: Object.fromEntries(hashes), ...stamps })),
    db.prepare(endLease).bind(lease),
  );
  try {
    await write(db, "lease", lease + ":ended", statements);
  } catch (error) {
    if (!refusedGuard(error)) throw error;
  }
  // One snapshot names refusals or recovers a concurrent send's immutable receipt.
  const { results } = await db.prepare(`SELECT ${jobFailure} AS refusal,
    input.value ->> '$.page' AS page, ${pageFailure} AS page_failure,
    ended.action, ended.agent, sent.key AS sent_page, sent.value AS digest, w.id AS receipt
    ${leaseFrom}
    LEFT JOIN events ended ON ended.kind = 'lease' AND ended.idem_key = ?1 || ':ended'
    LEFT JOIN json_each(?3) input ON ended.id IS NULL LEFT JOIN units u ON u.id = input.value ->> '$.page'
    LEFT JOIN json_each(ended.detail, '$.pages') sent ON true
    LEFT JOIN events w ON w.kind = 'work' AND w.idem_key = 'attempt:' || ?1 || ':' || sent.key ORDER BY sent.key`)
    .bind(lease, agent, JSON.stringify(checked)).all<{
      refusal: "not_your_lease" | "lease_expired" | "removed" | "held" | "project_paused" | null;
      page: string; page_failure: "scan_changed" | "slot_taken" | "same_owner" | "model_not_eligible" | null;
      action: string | null; agent: string; sent_page: string; digest: string; receipt: number;
    }>();
  if (results[0].action) {
    if (results[0].agent !== agent) return { status: "not_your_lease" } as const;
    if (results[0].action !== "submitted") return { status: "lease_expired" } as const;
    if (hashes.size !== results.length || results.some(row => hashes.get(row.sent_page) !== row.digest)) {
      return { status: "bad_submission", field: "text" } as const;
    }
    return { status: "received", lease, receipts: results.map(row => ({ page: row.sent_page, receipt: row.receipt })) } as const;
  }
  if (results[0].refusal) return { status: results[0].refusal };
  for (const status of ["scan_changed", "slot_taken", "same_owner", "model_not_eligible"] as const) {
    const failed = results.find(row => row.page_failure === status);
    if (failed) return { status, page: failed.page };
  }
  throw new Error("Refused desk write without a named reason");
}

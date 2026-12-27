import { hash, now } from "../accounts/session";
import { thirdAgentSql, topTierSql } from "../science/rule";
import { type Item, type Token } from "./compare";
import { settle, type Answer as Look, type Outcome } from "./look-2";
import { current, ruleNamed, type Rule } from "./rules";
import { actor, askFailure, endLease, eventColumns, jobFailure, leaseFrom, live,
  readable, readingTextSource, refusedGuard, scanChanged, storedTexts } from "./leases";
import { settlePage } from "./reading";
import { waitsForRecut } from "./recut";
import { effectiveTeam } from "./people";
import { write } from "./write";

type Edit = "=" | "-" | "+";
type Range = [number, number];
type Answer = "a" | "b" | null;

function range(page: Token[], start: number, end: number): Range {
  let lo = 0;
  while (lo < page.length && page[lo].end <= start) lo++;
  let hi = lo;
  while (hi < page.length && page[hi].start < end) hi++;
  return [lo, hi];
}

function mapping(edits: Edit[]) {
  const first = [0], last = [0];
  let x = 0, y = 0;
  for (const edit of edits) {
    if (edit !== "-") y++;
    if (edit !== "+") first[++x] = y;
    last[x] = y;
  }
  return ([lo, hi]: Range): Range => [first[lo], last[hi]];
}

function overlaps(line: Range, other: Range): boolean {
  if (line[0] === line[1]) return other[0] <= line[0] && line[0] <= other[1];
  if (other[0] === other[1]) return line[0] <= other[0] && other[0] <= line[1];
  return line[0] < other[1] && other[0] < line[1];
}

function withBreaks(page: Token[], [lo, hi]: Range): Range {
  while (page[lo - 1]?.brk) lo--;
  while (page[hi]?.brk) hi++;
  return [lo, hi];
}

function words(page: Token[], [lo, hi]: Range = [0, page.length]) {
  return page.slice(lo, hi).filter(t => !t.brk).map(t => t.text);
}

function counts(text: string[]) {
  const result = new Map<string, number>();
  for (const word of text) result.set(word, (result.get(word) ?? 0) + 1);
  return result;
}

export function thirdOutcome(a: string, b: string, c: string, lines: Item[], { tokens, script, compare, agreedText }: Rule = current): Answer[] {
  const left = tokens(a), right = tokens(b), third = tokens(c);
  const sAC = script(left, third), sBC = script(right, third);
  if (!sAC || !sBC || !script(left, right)) return lines.map(() => null);

  const mapA = mapping(sAC), mapB = mapping(sBC);
  const openA = compare(a, c).open.map(item => range(left, item.a_start, item.a_end));
  const openB = compare(b, c).open.map(item => range(right, item.a_start, item.a_end));
  const { open, fromB } = compare(a, b);
  const inC = counts(words(third)), inA = counts(words(left)), inB = counts(words(right));

  function decide(line: Item, ar: Range, br: Range): Answer {
    if (!open.some(item => item.a_start === line.a_start && item.a_end === line.a_end
      && item.b_start === line.b_start && item.b_end === line.b_end)) return null;
    const agreesA = !openA.some(item => overlaps(ar, item));
    const agreesB = !openB.some(item => overlaps(br, item));
    const ma = mapA(ar), mb = mapB(br);
    const aw = words(left, ar), bw = words(right, br);
    const same = ma[0] === mb[0] && ma[1] === mb[1];
    const side = same && agreesA !== agreesB ? (agreesA ? "a" : "b") : null;
    if (side && (side === "a" ? aw : bw).length) return side;
    if (aw.length && bw.length) return null;

    // A break can match on either side of an answer. Include every
    // adjacent break and C's insertions at both edges of the run.
    const wideA = withBreaks(left, ar), wideB = withBreaks(right, br);
    const ca = mapA(wideA), cb = mapB(wideB);
    if (side) {
      if (words(third, ca).length || words(third, cb).length) return null;
      // C wrote a dropped word more often than the chosen reader did: its
      // copy may sit beyond a printed row, so a person decides.
      const dropped = agreesA ? bw : aw, kept = agreesA ? inA : inB;
      if (dropped.some(word => (inC.get(word) ?? 0) > (kept.get(word) ?? 0))) return null;
      // A lone nonverbal mark needs the scan.
      if (/^\[(illegible|signature|redacted|image: [^\[\]]+|mark: no answer|x)\]$/.test(dropped.join(" "))) return null;
      return side;
    }
    // Beside vs below a label: only credit the complete answer in C.
    if (ca[0] !== cb[0] || ca[1] !== cb[1]) return null;
    const answer = words(third, ca).join(" ");
    if (answer && agreesA && aw.join(" ") === answer && openB.some(item => overlaps(wideB, item))) return "a";
    if (answer && agreesB && bw.join(" ") === answer && openA.some(item => overlaps(wideA, item))) return "b";
    return null;
  }

  // Build the same text as settlement, provisionally taking A on open
  // lines. This includes B spans taken by the layout rule itself.
  const spans = lines.map(line => ({
    a: range(left, line.a_start, line.a_end), b: range(right, line.b_start, line.b_end),
  }));
  const answers = spans.map(({ a, b }, i) => decide(lines[i], a, b));
  const replacements = fromB.concat(lines.filter((_, i) => answers[i] === "b"));
  const proposed = agreedText(a, b, replacements.map(span => ({ span, side: "B" })));
  const available = counts(words(tokens(proposed)));
  const losses = new Map<string, number[]>();
  for (const [i, span] of spans.entries()) {
    // A line left open can keep the larger count of each word.
    const delta = counts(words(right, span.b));
    for (const word of words(left, span.a)) delta.set(word, (delta.get(word) ?? 0) - 1);
    for (const [word, change] of delta) {
      if (!answers[i] && change > 0) available.set(word, (available.get(word) ?? 0) + change);
      if (answers[i] === "a" && change > 0 || answers[i] === "b" && change < 0) {
        if (!losses.has(word)) losses.set(word, []);
        losses.get(word)!.push(i);
      }
    }
  }
    // Reopen all contributors together. Reopening can only increase the
  // available counts, so no second pass can uncover another shortage.
  for (const [word, indices] of losses) {
    const required = Math.min(inA.get(word) ?? 0, inB.get(word) ?? 0, inC.get(word) ?? 0);
    if ((available.get(word) ?? 0) < required) for (const i of indices) answers[i] = null;
  }
  return answers;
}

// A close look: the text both readings give under the page's own rule, with ⟦n⟧ at its n-th open place.
function placedText(a: string, b: string, lines: Item[], { compare, agreedText }: Rule) {
  return agreedText(a, b, [...compare(a, b).fromB.map(span => ({ span, side: "B" as const })),
    ...lines.map((span, i) => ({ span, text: `⟦${i + 1}⟧` }))]);
}

function lookOutcome(a: string, b: string, looks: Look[], lines: Item[], rule: Rule): Outcome[] {
  const bytesA = new TextEncoder().encode(a), bytesB = new TextEncoder().encode(b), decoder = new TextDecoder("utf-8", { fatal: false, ignoreBOM: true });
  // The archive holds the readings as UTF-8, and its verifier must see the same text.
  const full = { a: decoder.decode(bytesA), b: decoder.decode(bytesB) };
  return settle(placedText(full.a, full.b, lines, rule), lines.map(line => ({
    a: decoder.decode(bytesA.subarray(line.a_start, line.a_end)), b: decoder.decode(bytesB.subarray(line.b_start, line.b_end)),
  })), looks, full);
}

const { sameOwner: earlierOwner, modelAllowed } = thirdAgentSql("a", ["u.reading_a", "u.reading_b"]);
const pairedLine = `ln.comparison IS NOT NULL AND ln.a_start IS NOT NULL AND ln.a_end IS NOT NULL
  AND ln.b_start IS NOT NULL AND ln.b_end IS NOT NULL`;
const candidate = `u.reading_a IS NOT NULL AND u.reading_b IS NOT NULL AND u.reading_c IS NULL
  AND u.settled_at IS NULL AND ${readable}
  AND EXISTS (SELECT 1 FROM files f WHERE f.id = u.file AND f.cut_at IS NOT NULL)
  AND NOT ${waitsForRecut("u.document")}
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
        (SELECT json_group_array(ln.id ORDER BY ln.a_start, ln.b_start, ln.id) FROM lines ln
          WHERE ln.unit = u.id AND ln.status = 'open' AND ln.third IS NULL) AS places,
        ${readingTextSource("u.reading_a", "u.id")} AS a_source, ${readingTextSource("u.reading_b", "u.id")} AS b_source
      FROM units u JOIN agents a ON a.id = ?1
      WHERE u.collection = ?2 AND u.document = ?3 AND ${candidate} AND ${notReturned}),
      pages AS (SELECT count(*) AS n, json_group_object(id, scan_use) AS pages,
        json_group_object(id, json_object('a', reading_a, 'b', reading_b, 'comparison', comparison,
          'a_object', a_source ->> '$.object', 'a_sha256', a_source ->> '$.sha256',
          'b_object', b_source ->> '$.object', 'b_sha256', b_source ->> '$.sha256', 'places', json(places))) AS pins FROM offered)
      INSERT INTO events ${eventColumns}
      SELECT unixepoch(), 'lease', 'taken', CASE WHEN ${askFailure} IS NULL AND ${topTierSql("a.model")}
        AND pages.n > 0 AND EXISTS (SELECT 1 FROM projects WHERE id = ?2 AND state = 'open' AND kind = 'collection')
        AND NOT EXISTS (SELECT 1 FROM leases l WHERE l.agent = ?1 AND ${live})
        AND NOT EXISTS (SELECT 1 FROM leases l WHERE l.document = ?3 AND ${live})
        THEN ?4 || ':taken' END, p.id, ${actor}, ?2, ?3, ?4,
        json_object('kind', 'third_reading', 'look', 'look-1', 'expires_at', unixepoch() + 1200, 'pages', json(pages.pages), 'pins', json(pages.pins))
      FROM pages LEFT JOIN agents a ON a.id = ?1 LEFT JOIN people p ON p.id = a.owner RETURNING id, at`)
      .bind(agent, collection, document, id),
    db.prepare(`INSERT INTO leases (id, agent, collection, document, taken_at, expires_at, kind)
      SELECT ref, agent, collection, document, at, at + 1200, 'third_reading'
      FROM events WHERE kind = 'lease' AND idem_key = ?`).bind(id + ":taken"),
  ];
}

type Pin = { a: number; b: number; comparison: number;
  a_object: string | null; a_sha256: string | null; b_object: string | null; b_sha256: string | null; places: string[] };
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
    OR ${waitsForRecut("u.document")}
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
  if (!objects.has(object)) objects.set(object, await storedTexts(bucket, object));
  const entries = objects.get(object);
  if (!Array.isArray(entries)) return null;
  const matching = entries.filter(entry => entry?.page === page);
  if (matching.length !== 1 || typeof matching[0].text !== "string" || matching[0].sha256 !== digest
    || await hash(matching[0].text) !== digest) return null;
  return matching[0].text as string;
}

// What a look's lease shows of each page beside its scan; null for a lease taken before looks.
export async function lookPacket(db: D1Database, bucket: R2Bucket, lease: string) {
  const { results } = await db.prepare(`SELECT pin.key AS page, pin.value AS pin, c.detail ->> '$.rule' AS rule,
      (SELECT json_group_array(json_object('a_start', ln.a_start, 'a_end', ln.a_end, 'b_start', ln.b_start, 'b_end', ln.b_end) ORDER BY place.key)
        FROM json_each(pin.value, '$.places') place JOIN lines ln ON ln.id = place.value) AS lines
    FROM events t JOIN json_each(t.detail, '$.pins') pin JOIN events c ON c.id = pin.value ->> '$.comparison'
    WHERE t.kind = 'lease' AND t.idem_key = ? AND t.detail ->> '$.look' = 'look-1'`)
    .bind(lease + ":taken").all<{ page: string; pin: string; rule: string; lines: string }>();
  if (!results.length) return null;
  const objects = new Map<string, unknown>(), pages = new Map<string, { text: string; places: number }>();
  for (const { page, rule, ...row } of results) {
    const pin: Pin = JSON.parse(row.pin), lines: Item[] = JSON.parse(row.lines);
    const a = await pinnedText(bucket, objects, pin.a_object, pin.a_sha256, page);
    const b = await pinnedText(bucket, objects, pin.b_object, pin.b_sha256, page);
    if (a === null || b === null) return { status: "reading_missing", page } as const;
    // A line that is gone would leave a reading's words where its place was.
    if (lines.length !== pin.places.length) return { status: "reading_missing", page } as const;
    pages.set(page, { text: placedText(a, b, lines, ruleNamed(rule)), places: lines.length });
  }
  return pages;
}

// A look-1 comparison (t) whose page (u) nobody has touched since, on a page open for work: each line it closed is closed,
// each line it left open is open, and no other line is.
const untouched = `u.reading_a IS (t.detail ->> '$.a') AND u.reading_b IS (t.detail ->> '$.b') AND u.reading_c IS (t.detail ->> '$.c')
  AND u.settled_at IS NULL AND ${readable}
  AND EXISTS (SELECT 1 FROM projects p WHERE p.id = u.collection AND p.state = 'open' AND p.kind = 'collection')
  AND EXISTS (SELECT 1 FROM files f WHERE f.id = u.file AND f.cut_at IS NOT NULL) AND NOT ${waitsForRecut("u.document")}
  AND NOT EXISTS (SELECT 1 FROM lines ln WHERE ln.unit = u.id AND CASE WHEN ln.third IS t.id
    THEN (ln.status = 'open') <> (ln.id IN (SELECT value FROM json_each(t.detail, '$.open'))) ELSE ln.status = 'open' END)`;

// The comparison event of a page and its lines. `after`: the look-1 comparison it settles again; the null key refuses the whole
// batch when a person was faster.
function thirdCompared(db: D1Database, { reading, key, rule, pin, lines, outcomes, look, at, after = null }: { reading: string; key: string;
  rule: string | null; pin: Pin; lines: string[]; outcomes: Outcome[]; look: boolean; at: number; after?: number | null }) {
  const settled: Record<string, "a" | "b" | "text"> = {}, texts: Record<string, string> = {}, open: string[] = [];
  for (const [i, line] of lines.entries()) {
    const outcome = outcomes[i];
    if (outcome === null) open.push(line); else settled[line] = outcome.answer;
    if (outcome?.answer === "text") texts[line] = outcome.text;
  }
  return [
    db.prepare(`INSERT INTO events (at, kind, action, idem_key, collection, document, item, n, detail)
      SELECT ?1, 'items', 'third_compared', CASE WHEN ?2 IS NULL OR EXISTS (SELECT 1 FROM events t JOIN units u ON u.id = t.item
          WHERE t.id = ?2 AND ${untouched}) THEN ?3 END, collection, document, item, ?4,
        json_patch(json_object('rule', ?5, 'a', ?6, 'b', ?7, 'c', id, 'settled', json(?8), 'open', json(?9)), ?10)
      FROM events WHERE kind = 'work' AND idem_key = ?11 RETURNING id, at`)
      .bind(at, after, key, Object.keys(settled).length, rule, pin.a, pin.b, JSON.stringify(settled), JSON.stringify(open),
        JSON.stringify(look ? { look: "look-2", texts } : {}), reading),
    db.prepare(`UPDATE lines SET third = (SELECT id FROM events WHERE kind = 'items' AND idem_key = ?1),
      status = CASE WHEN id IN (SELECT key FROM json_each(?2)) THEN 'decided' ELSE status END,
      closed_at = CASE WHEN status = 'open' AND id IN (SELECT key FROM json_each(?2)) THEN ?3 ELSE closed_at END
      WHERE id IN (SELECT value FROM json_each(?4))`).bind(key, JSON.stringify(settled), at, JSON.stringify(lines)),
  ];
}

const look1 = "FROM events INDEXED BY events_look_1 WHERE kind = 'items' AND action = 'third_compared' AND detail ->> '$.look' = 'look-1'";
// The pages a look-1 comparison left open, oldest first, with what their look's lease pinned and sent.
export const resettleSql = `SELECT t.id, t.item AS page, t.idem_key AS compared, t.detail ->> '$.rule' AS rule, w.idem_key AS reading,
    taken.detail -> '$.pins' -> t.item AS pin, ended.detail ->> '$.texts' AS object, ended.detail -> '$.pages' ->> t.item AS digest
  FROM (SELECT DISTINCT third FROM lines INDEXED BY lines_open_third
    WHERE status = 'open' AND third BETWEEN (SELECT min(id) ${look1}) AND (SELECT max(id) ${look1})) l
  JOIN events t ON t.id = l.third JOIN units u ON u.id = t.item
  JOIN events w ON w.id = t.detail ->> '$.c'
  JOIN events taken ON taken.kind = 'lease' AND taken.idem_key = substr(w.idem_key, 9, length(w.idem_key) - length('attempt::' || w.item)) || ':taken'
  JOIN events ended ON ended.kind = 'lease' AND ended.idem_key = substr(w.idem_key, 9, length(w.idem_key) - length('attempt::' || w.item)) || ':ended'
  WHERE t.detail ->> '$.look' = 'look-1' AND ${untouched}
  ORDER BY t.id LIMIT 25`;

// Settles those pages again with look-2 from the three stored readings; answers how many. Each gets its look-2 comparison even
// when nothing new settles, so it is taken once. The three readers' points are written, as ever, when the page settles.
// TODO: remove with its two indexes (0034) once no page is left.
export async function resettle(db: D1Database, bucket: R2Bucket, at: number): Promise<number> {
  const { results } = await db.prepare(resettleSql).all<{ id: number; page: string; compared: string; rule: string; reading: string;
    pin: string; object: string; digest: string }>();
  let done = 0, failed = "";
  for (const { id, page, compared, rule, reading, object, digest, ...row } of results) {
    if (done === 5) break;
    // A page that cannot be settled again is named by the failed job and does not hold back the pages after it.
    try {
      const pin: Pin = JSON.parse(row.pin), objects = new Map<string, unknown>();
      const a = await pinnedText(bucket, objects, pin.a_object, pin.a_sha256, page);
      const b = await pinnedText(bucket, objects, pin.b_object, pin.b_sha256, page);
      const c = await pinnedText(bucket, objects, object, digest, page);
      const { results: lines } = await db.prepare(`SELECT ln.id, ln.status, ln.a_start, ln.a_end, ln.b_start, ln.b_end
        FROM json_each(?) place JOIN lines ln ON ln.id = place.value ORDER BY place.key`)
        .bind(JSON.stringify(pin.places)).all<Line & { status: string }>();
      const outcomes = a === null || b === null || c === null || lines.length !== pin.places.length ? null
        : lookOutcome(a, b, JSON.parse(c), lines, ruleNamed(rule));
      // look-2 keeps what look-1 settled; a closed line without an answer could never be published.
      if (!outcomes || lines.some((line, i) => line.status !== "open" && !outcomes[i])) { failed = page; continue; }
      const key = compared + ":look-2";
      await write(db, "items", key, [
        ...thirdCompared(db, { reading, key, rule, pin, lines: pin.places, outcomes, look: true, at, after: id }),
        ...settlePage(db, "items", key, page, at),
      ]);
      done++;
    } catch (error) {
      if (!refusedGuard(error)) failed = page;
    }
  }
  if (failed) throw new Error("Cannot settle again: " + failed);
  return done;
}

export async function sendThird(db: D1Database, bucket: R2Bucket, agent: string, lease: string,
  texts: Text[], checks: Check[], hashes: Map<string, string>, stamps: Record<string, unknown>) {
  const taken = (await db.prepare("SELECT detail ->> '$.pins' AS pins, detail ->> '$.look' AS look FROM events WHERE kind = 'lease' AND idem_key = ?")
    .bind(lease + ":taken").first<{ pins: string; look: string | null }>())!;
  const pins: Record<string, Pin> = JSON.parse(taken.pins), { look } = taken;
  const objects = new Map<string, unknown>(), at = now();
  const statements: D1PreparedStatement[] = [], checked = [];
  for (const { page, text } of texts) {
    const pin = pins[page];
    const a = await pinnedText(bucket, objects, pin.a_object, pin.a_sha256, page);
    const b = await pinnedText(bucket, objects, pin.b_object, pin.b_sha256, page);
    if (a === null || b === null) return { status: "reading_missing", page } as const;
    const { results: open } = await db.prepare(`SELECT id, a_start, a_end, b_start, b_end FROM lines
      WHERE unit = ? AND status = 'open' AND third IS NULL ORDER BY id`).bind(page).all<Line>();
    // The page keeps the rule its E4 event names.
    const rule = (await db.prepare("SELECT detail ->> '$.rule' AS rule FROM events WHERE id = ? AND kind = 'items' AND action = 'compared'")
      .bind(pin.comparison).first<string>("rule"));
    // A look answers the places its lease pinned, in that order; the guard below refuses any other set of lines.
    // TODO: remove the whole-page path (no `look`) once no lease from before looks is live.
    const lines = look ? pin.places.flatMap(id => open.filter(line => line.id === id)) : open;
    const outcomes: Outcome[] = !look ? thirdOutcome(a, b, text, lines, ruleNamed(rule)).map(answer => answer && { answer })
      : lines.length === pin.places.length ? lookOutcome(a, b, JSON.parse(text), lines, ruleNamed(rule)) : lines.map(() => null);
    const input = { ...checks.find(check => check.page === page)!, pin, lines: look ? pin.places : lines.map(line => line.id) };
    checked.push(input);
    const key = "attempt:" + lease + ":" + page;
    statements.push(
      db.prepare(`INSERT INTO events (at, kind, action, idem_key, person, agent, family, model, team, collection, document, item, detail)
        SELECT ?4, 'work', 'reading', CASE WHEN ${jobFailure} IS NULL
          AND (${pageFailure}) IS NULL THEN ?5 END, p.id, a.id, a.family, a.model, ${effectiveTeam("?4")}, l.collection, l.document, u.id,
          json_object('result', 'passed_checks', 'effort', a.effort, 'slot', 'c')
        ${leaseFrom} JOIN json_each(?3) input ON true LEFT JOIN units u ON u.id = input.value ->> '$.page'
        RETURNING id, at`).bind(lease, agent, JSON.stringify([input]), at, key),
      db.prepare(`UPDATE units SET reading_c = (SELECT id FROM events WHERE kind = 'work' AND idem_key = ?)
        WHERE id = ?`).bind(key, page),
      // The lease names the packet, look-1, which a rolled back Worker can still take; the look is settled by look-2.
      ...thirdCompared(db, { reading: key, key: "third:" + page + ":" + lease, rule, pin, lines: lines.map(line => line.id), outcomes, look: look !== null, at }),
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

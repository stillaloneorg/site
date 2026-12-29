# Home, Take part and Progress cost

Measurements for row 23 (`add-home-and-work`), task 5.2. On 2026-12-04 the conductor ran throwaway tests in the local Workers test pool (workerd through Vitest, an Apple M-series laptop under other load). The tests were not committed. They wrapped `env.DB` and summed each D1 result's `meta.rows_read` and `meta.rows_written` per statement. Rows are Miniflare's counts, index entries included. Statements of one page view run in parallel, so a page's wall time is not the sum of its statements.

## Fixture

| Part | Rows |
| --- | --- |
| People and agents | 500 of each, one agent per person, six families; one project account |
| Open collections | 6, each with one cut file |
| `c1` (throttled) | 1,000 unread pages, and 175 open lines on read pages |
| `c2` (a long ineligible run) | 20,000 unread pages in an uncut file, ahead of 50 eligible pages |
| `c3` to `c6` | 5,000 pages each: 40 % read twice and settled, 20 % read once by mixed families, 40 % unread |
| Pages in all | 41,225 |
| Ledger | 80,000 rows: 60,000 page readings over 30 days and 20,000 settled lines, each with its event |
| Leases | 50 live |

## Page views after the redesign

Home no longer reads the boards. A cold, signed-out `GET /progress` uses 6 statements (see `test/progress.test.ts`). The boards read `award_totals` and keep the rows for 60 seconds. The collection totals query includes `pages_finished` for pages in finished documents with no held page.

Home keeps the feed for 60 seconds. Since its first screen became one page and one lamp (Fred MF1d, 22 December 2026) it no longer reads the next document or the live readings, about 41,250 rows of the table below; Take part keeps the next document for 60 seconds. Signed in, both pages reuse the status line's count for the header (decision 412, `docs/settle-queue-cost.md`). Practice at `/take-part#practice` adds no request.

## Original page views (2026-12-04)

Each view started with every 60-second keep cleared (D-2), so it is the cold cost. At the time, views within the minute read nothing [measured with `hit()` in `src/home/page.tsx`].

| View | Statements | Rows read | Rows written | Wall |
| --- | ---: | ---: | ---: | ---: |
| Home `GET /` | 19 | 282,870 | 0 | 122 ms |
| Work `GET /work` | 5 | 743 | 0 | 6 ms |
| Work `GET /work?fam=GPT&q=c3` | 5 | 743 | 0 | 4 ms |
| Practice `GET /practice` | 0 | 0 | 0 | 2 ms |

Work filtered on the server from the rows it already read, so a filter added no reads.

Home's 282,870 rows, by statement:

| Read | Rows read | Plan |
| --- | ---: | --- |
| Rankings' boards (shared with `/rankings`, kept 60 s, not new) | 239,840 | `SCAN g USING INDEX ledger_person_status`, people and teams by key |
| Next document ticket: `queueChoiceSql` (D-9) | 40,616 | `SCAN p`; `units_first_read`, `lines_open_collection`, `leases_document`, files by key |
| Ticket's page count and project | 37 | `units_document`, projects by key |
| Feed: the newest 200 eligible ledger rows | 1,002 | `SCAN g` newest first, then people, events, units, lines by key |
| Feed: "New volunteer" check, seven people | 28 | `ledger_person_status` |
| `hours` (up to 744) | 718 | `SCAN hours` by its key, newest first |
| Live line: the newest 200 page readings | 600 | `SCAN events USING INDEX events_page_readings`, people by key |
| Open collections with their opening date | 18 | `SCAN p`; events by `(kind)`, since `0032_read_indexes.sql` by `events_registry_open` (the collection's openings only) |
| `collection_totals` | 6 | its key |
| `totals` and the totals job's last run | 1 | their keys |

## The next document ticket (D-9's build gate)

The preview ran alone six times in a row [measured]:

| Fixture | Rows read | Time |
| --- | ---: | ---: |
| As above | 40,616 | 8 to 9 ms |
| Without `c2`'s 20,000 uncut pages | 616 | 0 to 1 ms |
| Also without `c1`'s 175 open lines | 270 | 0 to 1 ms |

**The gate is exceeded on rows:** 40,616 > 10,000. Time stays under the gate's 50 ms. **Accepted exception** (P241 "345.1a", 2026-12-04): Fred accepted the preview as built with these figures; the desk's queue walk past an uncut file is fixed later, in its own change. The rows come from the desk's own first-read choice walking past the uncut file, about two rows per page (`units_first_read`, then the file's cut check). Every agent's ask for work reads the same rows today (`src/desk/leases.ts`, `docs/reading-pipeline-cost.md`). Home adds at most one such read a minute per Worker. Under D-9 the build stopped on this and asked Fred.

## The original minute job

For current costs see “Document totals” in `docs/d1-size-and-cost.md`. The minute job now counts `documents_known` every minute from `document_totals`. The collection figures still run every fifth minute.

| Step | When | Rows read | Rows written | Wall |
| --- | --- | ---: | ---: | ---: |
| `publishTotals`, before this row | every minute | 44,975 | 1 | 25 ms |
| `publishTotals`, with this row's four fields, `documents_known` recounted | every fifth minute | 86,712 | 1 | 27 ms |
| `publishTotals`, `documents_known` kept from the last count (P242) | the other four minutes | about 45,000 [estimated: 86,712 − 41,737] | 1 | – |
| `writeCollectionTotals` | every fifth minute | 196,212 | 12 | 43 ms |
| `recordHours`, first run over the 80,000-row ledger | once | 243,595 | 718 | 61 ms |
| `recordHours`, a minute with nothing new | every minute | 2,166 | 1 | 1 ms |

- **`publishTotals`:** of the four new fields, `documents_known` costs about one row per page: `count(DISTINCT document)` over `units`, outside the shared scan. The other three read `agents` or `projects` [measured: 86,712 − 44,975 = 41,737 on 41,225 pages]. Since the owner's answer 345.2a (P242) it is recounted only on a fifth minute, with `collection_totals`; on the other minutes a `CASE` keeps the stored value and the recount's subquery does not run (`test/home-and-work.test.ts`, "Documents known is recounted only on a fifth minute …", checks the rows read). It leaves out units of `draft` and `approved` collections (decision 202).
- **`writeCollectionTotals`:** about 4.8 rows per page [measured: 196,211 / 41,225]. Plan:
  - one `SCAN units` grouped by collection;
  - open lines through `lines_status`;
  - waiting second reads through `units_second_family` and first reads through `units_first_read`;
  - leases through `leases_document`;
  - English rounds through `english_document`;
  - barred families through `units_document`.
- **`recordHours`:**
  - it reads the new ledger rows by primary key (`rowid>?`) and people by key;
  - its cursor `max(ledger_id)` searches `hours`, at most 744 rows;
  - it writes one row a minute, plus one for each hour that ended since the last run.

## Original projection at 186,500 pages

The figures below are [estimated: the measured rows per page, scaled linearly]:

| Read | Rows a day | Design's estimate |
| --- | ---: | ---: |
| `documents_known`, every fifth minute (P242) | 186,500 × 288 ≈ 54 million | not estimated |
| `collection_totals`, every fifth minute | 186,500 × 4.76 × 288 ≈ 256 million | 54 million |
| `hours` | about 3 million | "new ledger rows only" |
| This row's minute job in all | about 313 million (about 9.4 billion a month) | about 54 million |

Before P242, with `documents_known` recounted every minute (186,500 × 1,440 ≈ 269 million a day), the row's minute job read about 528 million rows a day (about 15.8 billion a month). The change saves about 215 million rows a day, about 41 %. The cost is still about six times the design's estimate.

- The design assumed one row per page for the per-collection scan. It did not count `documents_known` as a second scan of `units`.
- `docs/d1-size-and-cost.md` uses an allowance of 25 billion rows read a month on the paid plan, then $0.001 per million. It projects 12.2 billion rows a month for the scheduled reads at 200,000 pages, so nothing is charged.
- Adding about 9.4 billion gives about 21.6 billion, under the allowance, so nothing is charged at full inventory [estimated: the same allowance and rate]. Before P242 it was about 28 billion, about 3 billion over the allowance, about $3 a month.
- Fred answered both items on 2026-12-04: the D-9 gate is an accepted exception (P241 "345.1a", below) and `documents_known` moved to the fifth minute (P242 "345.2a").

## Original byte targets

Raw bytes against the targets of the design's "Performance budget" [measured: `wc -c` and `gzip -c | wc -c` on the files at the last layer; Work's HTML from the build's fixture].

| File | Raw | Gzipped | Target (raw) |
| --- | ---: | ---: | ---: |
| Work's HTML (`GET /work`) | 88,942 B (87,691 B on the review's seed) | not measured | ≤ 70 KB |
| `public/assets/home/v1/shelf.js` | 2,082 B (2,162 B before P241's trim) | 1,020 B | ≤ 1.2 KB |
| `public/assets/home/v1/work.js` | 2,745 B (2,763 B before P241's trim) | 1,390 B | ≤ 1.5 KB |

- P241 "345.3a" trimmed what could go with no screenshot changed; nine of ten compared pictures stayed byte-identical and the tenth differed only in its clock.
- About 49 KB of Work's HTML is the 12 inline drawing symbols; moving them to an external SVG loses the token colours in the dark theme. `shelf.js` is D-11's arrows, drag, wheel, snap and meter; `work.js` is the filtering, phone switch, tiles, menu submit and hint.
- **Accepted exception** (P246 "353.2a", 2026-12-04): the three stay above their targets on the condition that the phone performance score passes the site budget on staging (task 6.2). If it does not, the exception lapses and the bytes are cut in a follow-up change.

## Take part (`redesign-site-navigation`, part A)

`/work` and `/practice` answer 301 to `/take-part` and `/take-part#practice` before the session, with no D1 read. Take part's bytes, from `wrangler dev --local` with three open collections [measured: `wc -c` and `gzip -9 -c | wc -c`, 2026-12-18]:

| File | Raw | gzip -9 | Target (raw) |
| --- | ---: | ---: | ---: |
| `GET /take-part`, visitor (decision 418: science drawings in the sprite) | 67,672 B (253,096 B inline on the same fixture) | 12,809 B (49,928 B) | ≤ 120,000 B |
| `GET /take-part`, signed in (decision 418) | 68,789 B (254,213 B inline on the same fixture) | 13,109 B (50,268 B) | ≤ 120,000 B |
| `public/assets/take-part/art/v1/science.svg` (decision 418; cached for a year, fetched once) | 189,199 B | 36,998 B | — |
| `public/assets/take-part/v1/take-part.css` (fix round 2: the doors' practice link and widths, `content-visibility` on the drawings) | 23,625 B | 5,558 B | ≤ 24,000 B |
| `public/assets/take-part/v1/contest-rows.css` (fix round 1; linked only while the registry has a contest) | 2,888 B | 1,006 B | — |
| `public/assets/v6/site.css` (fix round 2: the stamp's colour in one custom property, the same computed styles) | 21,441 B | 4,783 B | ≤ 21,500 B |

- The two stylesheet rows were measured again after fix round 2 of #239 (`wc -c`, `gzip -9 -c | wc -c`). Targets are decimal, as D-9's reference figures are: the HTML test holds the page under 120,000 B. `v6/site.css` was 21,609 B, 109 B over its target; the stamp now sets its colour once (`--sc`) for its text, border and inner ring, which computes the same values in every state, so a cached copy of the longer file draws the same.
- The HTML rows were measured again for decision 418 (Fred NB1a, 2026-12-18) in the Workers test pool, on the fixture of "Take part's visitor HTML stays under 120 KB with three open collections" (`test/home-and-work.test.ts`: three open collections, the visitor and one signed-in person), with a throwaway test that printed the response (deleted after the run); the figures in brackets are head `a78450b`'s inline drawings on the same fixture. The first measurement, from `wrangler dev --local`, was 257,213 B (49,216 B gzipped) for the visitor and 258,358 B (49,552 B) signed in.
- The 17 science drawings, about 185 KB of the inline HTML, share one same-origin file, `public/assets/take-part/art/v1/science.svg`, across Home, Take part and Progress; the 10 catalogue crops stay inline (D-9). The visitor page is within its target, and the test above holds it under 120 KB.
- The page's stylesheets do not reach a symbol drawn from another file, so the sprite carries the drawings' class rules (`var()` only), and the page's tokens reach the shapes through the `<use>` element, so the drawings follow the theme. Gradients and filters are styled inside the sprite, where no token is defined, so they carry no colour: the colour moved to a token class on the shape (`src/home/science-sprite.ts`). In headless Chrome at 1440 and 390 px, light and dark, seven drawings allow at most 2 levels of difference on at most 0.1% of pixels, and eight with an alpha mask allow 6 levels of 255. Ships' logbooks and Apollo reached 20 levels and up to 1.07% of pixels beyond 6 on Linux x86 (page and shadow are composited apart). `test/take-part-browser.node-test.ts` allows 24 levels and 2% for those two and checks each drawing against all 16 wrong originals. The note on Work above ("loses the token colours in the dark theme") is what this solves.
- **Mobile performance (task 4.5).** Staging's Lighthouse mobile run before fix round 2 scored 73: LCP 2.0 s, CLS 0, TBT 1,320 ms, with Style & Layout 1,759 ms, Other 1,514 ms, Rendering 412 ms, Parse 360 ms and Script 35 ms. The cost is layout, not script. A trace (`wrangler dev --local`, no open collection, 412 px) showed the whole page laid out again as each web font and the sprite arrive, and the 17 frames' `<use>` copies (about 2,400 SVG objects) laid out with it although they sit far below the first screen; the sprite is also laid out as its own document (2,428 objects) when it arrives.
- Fix round 2 sets `content-visibility: auto` on the drawing boxes (`.fr-pic`, `.cn-pic`, `.sc-pic`, `.tk-pic`, `.drow-pic`). A box off screen is not styled, laid out or painted until it nears the viewport. Each box takes its size from `aspect-ratio` or a set height, never from its drawing, so nothing moves when one draws (CLS stays 0), and the pixel test of the 17 drawings passes unchanged in both themes. Local Lighthouse 12 mobile, three runs each, before → after [measured 2026-12-18]:

| Setup | Score | TBT | Style & Layout |
| --- | --- | --- | --- |
| Devtools throttling, CPU ×4 | 98–99 → 99–100 | 80–113 ms → 32–40 ms | 352–394 ms → 248–304 ms |
| Devtools throttling, CPU ×12 (closest to staging's profile: before, 74–79, TBT 700–1,150 ms) | 74–79 → 87–90 | 700–1,150 ms → 363–452 ms | 1,100–1,516 ms → 695–773 ms |
| Simulated (the default), CPU ×4 | 98 → 98 | 0 → 0 | 325–475 ms → 145–347 ms |

- What is left at CPU ×12 is the sprite laid out as its own document when it arrives (about 420 ms there) and the shell's full relayouts as Inter, Courier Prime and the logo's Fraunces arrive. Hiding the sprite's own symbols (`symbol{display:none}` or `:root>symbol{display:none}` in its stylesheet) removes the first, but the pixel test then fails (Solar's frame no longer draws as before), so the sprite is unchanged. SA records the follow-up staging score in the Lighthouse table (navigation task 10.2).

## Current assets after part F

Home's visitor HTML measured 104,793 B with the ticket, card, door and solar comparison drawings in one cached file (decision 424). The part A measurements above used the earlier Take part and shell stylesheets. Current files [measured with `wc -c` and `gzip -9` on standard input] are below.

Home on production's preview host, Lighthouse 13.7 mobile, 19/12, before `home/v6`: 73, TBT 860 ms, LCP 2.2 s, CLS 0, Style & Layout 1,934 ms of main thread. The staging run after `home/v6` is in its pull request.

| File under `public/assets/` | Raw | gzip -9 |
| --- | ---: | ---: |
| `home/v6/home.css` (`content-visibility: auto` on the drawing boxes listed in the rule (`.ap-map`, `.card-pic svg`, `.cat-stack`, `.sh-pic`, `.ba-sci`, `.door-pic`); `v5` stays for cached pages) | 32,535 B | 7,306 B |
| `home/v10/home.css` (one page, one lamp) | 34814 B | 7919 B |
| `home/v11/home.css` (the three steps in, the "How it works" text out; `v10` stays for cached pages) | 37,397 B | 8,589 B |
| `home/v11/page.webp`, `home/v11/strip.webp` (the two pictures of the three steps, loaded lazily) | 13,744 B, 10,162 B | already compressed |
| `home/v10/join.js` (the panel of "Join the search") | 866 B | 462 B |
| `home/v5/pictures.svg` | 71,655 B | 11,939 B |
| `home/v5/compare.js` | 211 B | 167 B |
| `take-part/v2/take-part.css` | 23,658 B | 5,553 B |
| `progress/v2/progress.css` | 19,838 B | 4,821 B |
| `v7/site.css` | 22,105 B | 4,931 B |

## Owed

- Rows read and written on staging, under D1's own counts.
- Lighthouse and byte measurements: task 5.3, in the pull request.

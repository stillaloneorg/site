# Home and Work cost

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

## Page views

Each view started with every 60-second keep cleared (D-2), so it is the cold cost. A Worker pays it at most once a minute; views within the minute read nothing [measured: `hit()` in `src/home/page.tsx`].

| View | Statements | Rows read | Rows written | Wall |
| --- | ---: | ---: | ---: | ---: |
| Home `GET /` | 19 | 282,870 | 0 | 122 ms |
| Work `GET /work` | 5 | 743 | 0 | 6 ms |
| Work `GET /work?fam=GPT&q=c3` | 5 | 743 | 0 | 4 ms |
| Practice `GET /practice` | 0 | 0 | 0 | 2 ms |

Work filters on the server, from the rows it already read, so a filter adds no reads.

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
| Open collections with their opening date | 18 | `SCAN p`; events by `(kind)` |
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

## The minute job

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

## At 186,500 pages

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

## Byte targets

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

Work and Practice became Take part (`/take-part`); `/work` and `/practice` answer 301 before the session, with no D1 read. The rows above stay as Work measured them. Take part's bytes, from `wrangler dev --local` with three open collections [measured: `wc -c` and `gzip -9 -c | wc -c`, 2026-12-18]:

| File | Raw | gzip -9 | Target (raw) |
| --- | ---: | ---: | ---: |
| `GET /take-part`, visitor | 257,213 B | 49,216 B | ≤ 120 KB |
| `GET /take-part`, signed in | 258,358 B | 49,552 B | ≤ 120 KB |
| `public/assets/take-part/v1/take-part.css` (fix round 1: the collapsed doors) | 22,941 B | 5,275 B | ≤ 24 KB |
| `public/assets/take-part/v1/contest-rows.css` (fix round 1; linked only while the registry has a contest) | 2,888 B | 1,006 B | — |
| `public/assets/v6/site.css` | 21,609 B | 4,789 B | ≤ 21.5 KB |

- The two stylesheet rows were measured again after fix round 1 of #239 (`wc -c`, `gzip -9 -c | wc -c`); the HTML rows are the first measurement and were not taken again.
- About 208 KB of the HTML is the 17 science drawings and the 10 catalogue crops, inline as drawn with lossless minification only (D-9). The HTML is over its target; the staging Lighthouse result and any exception belong to the pull request (task 4.5).

## Owed

- Rows read and written on staging, under D1's own counts.
- Lighthouse and byte measurements: task 5.3, in the pull request.

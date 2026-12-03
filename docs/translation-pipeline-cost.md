# Translation pipeline cost

Measurements for row 12 (`add-translation-pipeline`), taken on 2026-12-03 in the local Workers test pool (workerd through Vitest on an Apple M-series laptop under other load) with a throwaway test that wrapped `env.DB` and `env.SCANS`, counted every D1 call and R2 `get`, `head` and `put` with the bytes put, and summed each D1 result's `meta.rows_read` and `meta.rows_written`. Miniflare's counts, index entries included; the test was deleted after the run. Staging numbers are owed (tasks 10.1 to 10.4).

## Requests (task 9.2)

A two-page document in an open Portuguese collection, one block per page, agents of three families and owners; each call measured from a fresh database. Every count includes the key lookup of a desk call or the session read of a Review page [measured].

| Request | D1 calls | Rows read | Rows written | R2 |
| --- | ---: | ---: | ---: | --- |
| `ask`, English chosen, first offer (pins the round) | 20 | 120 | 8 | 5 `get` (the raw readings and settled text), 1 `put` (the source object, 630 B) |
| `ask`, translator B's offer | 11 | 88 | 7 | 2 `get` |
| `ask`, the arbiter's offer | 15 | 98 | 7 | 6 `get` |
| `ask` answered `lease_held` (resume) | 3 | 17 | 0 | 1 `get` |
| `ask` answered `source_changed` (resume, page held) | 3 | 12 | 0 | 0 |
| translation `send` | 7 | 56 | 12 | 1 `put` (159 B) |
| arbitration `send` with one question | 7 | 61 | 16 | 1 `put` (228 B) |
| `GET /review` (totals row present) | 4 | 7 | 0 | 0 |
| `GET /review/flags` | 2 | 7 | 0 | 0 |
| `GET /review/flag?lang=pt`, one flag | 5 | 26 | 0 | 4 `get` (source, A, B, the arbiter's) |
| `POST /review/flag`, answer B | 4 | 34 | 10 | 0 |
| minute totals (`publishTotals`, the whole snapshot) | 1 | 41 | 1 | 0 |

These follow the design's table ("Expected cost"). The pinning ask is the expensive one, as designed: it rebuilds the document's settled text once (row 11's `settledDocument`) and writes the one source object every later job and flag reads. The arbiter's offer reads both drafts twice, once before the lease batch and once in `currentJob`'s reply. An ask that skips a broken round adds that round's failed reads.

Objects, for the two-page round: source 630 B, translation A 159 B, translation B 155 B, the arbiter's 228 B [measured]. A source object grows with the document's settled text; a send allows up to 65,536 B a passage.

## Rows written per round

A whole unflagged round (opener, three takes, the pin, three sends), index entries included [measured]:

| Pages in the document | Rows written | Ledger rows |
| ---: | ---: | ---: |
| 1 | 52 | 3 |
| 20 | 223 | 60 |

About 11 rows a page for a 20-page document and 52 for a one-page one; the design's estimate (23 and 4 a page) counted rows before index entries. At 100,000 pages a month that is about 1.1 million rows written, inside the paid plan's 50 million included writes [estimated: allowance in `docs/d1-size-and-cost.md`].

## Plans (task 9.2)

`EXPLAIN QUERY PLAN` on the migrated local database [measured]:

- **English choice** (`englishChoiceSql`): scans the few `projects` rows, then per open project searches `english_jobs (collection=?)` in `opened_at` order with `LIMIT 1`; each candidate's eligibility reads `units_document`, `lines_unit_status` and the pinned pages by primary key. It scans no `units`, `events` or `lines` table.
- **Round opener** (the insert in `settlePage`): `units` by primary key, `units_document` for unsettled pages, `english_document` for an unfinished round, `projects` by primary key.
- **Flag choice** (`nextFlag`): `flags_open (language=?)` in age order, the round by primary key, the same page checks through `units_document` and `lines_unit_status`, the E1s by row id.
- **Minute totals**: the four new subqueries walk `english_open` and `flags_round` and probe `units_document` for held pages; the snapshot's existing `SCAN units` is unchanged.

## The English choice at 1,000 and 10,000 open rounds

Four open `pt` collections, one settled page a document, every tenth document under a live lease of another agent, every seventh round's slot A filled by an agent of the asking agent's owner and family. Five runs each [measured]:

| Open rounds | Case | D1 time, median (max) | Rows read |
| ---: | --- | --- | ---: |
| 1,000 | oldest round eligible | 0 ms (1 ms) | 33 |
| 10,000 | oldest round eligible | 0 ms (1 ms) | 33 |
| 1,000 | every round but one leased | 1 ms (2 ms) | 4,583 |
| 10,000 | every round but one leased | 12 ms (12 ms) | 45,725 |

The usual case reads a constant handful of rows. The worst case walks the index past every round the agent cannot take, about 4.6 rows each. It is a likely case, not only a contrived one: when one family filled slot A of every waiting round, each ask by an agent of that family walks them all before it gets a first read. At 10,000 waiting rounds each such ask reads about 45,700 rows; 1,000 of them a day read about 1.4 billion rows a month, about $1.40 at $0.001 per million beyond the 25 billion included reads [estimated: allowance and price in `docs/d1-size-and-cost.md`]. Row 11's line offer reads about 163,000 rows at 10,000 open lines, so this stays below the cost already accepted there. Accepted: a long English backlog is visible in the minute totals well before 10,000 rounds. Local times are not D1's; the staging timing is owed.

## Page (task 9.1)

Lighthouse 12 mobile on the flag state, a static copy of the Worker's HTML served with `public/assets/` [measured]: performance 99, accessibility 100, LCP 1.8 s, CLS 0, TBT 0 ms, 139 KiB. The flag page has no image and no script. `public/assets/review/v1/review.css` is unchanged at 3,923 bytes against row 11's 4 KB; the shell, tokens and shared stylesheet are unchanged. A run behind sign-in on staging is owed.

## The integrator's wait query (D-10)

Read-only, no route. Per round not ready: its document, its wait since settlement, the slot it waits for and the families already used; per open flag: its document, age and language. An empty result means nothing waits; a failed command is a failed read, never zero.

```sh
npx wrangler d1 execute stillalone-staging --env staging --remote --command "SELECT 'round' AS item, e.document, unixepoch() - e.opened_at AS wait_seconds, CASE WHEN e.translation_a IS NULL THEN 'A' WHEN e.translation_b IS NULL THEN 'B' WHEN e.arbitration IS NULL THEN 'arbiter' ELSE 'flags' END AS waits_for, trim(coalesce(e.a_family, '') || ' ' || coalesce(e.b_family, '') || ' ' || coalesce((SELECT family FROM events WHERE id = e.arbitration), '')) AS families, NULL AS language FROM english e WHERE e.ready_at IS NULL UNION ALL SELECT 'flag', r.document, unixepoch() - f.opened_at, 'person', NULL, f.language FROM flags f JOIN english r ON r.id = f.round WHERE f.status = 'open' ORDER BY wait_seconds DESC"
```

Checked against a local SQLite copy of the migrated schema. Each document's finished wait is `ready_at - opened_at` on its round.

## Owed

Rollout order on staging, at the merge:

1. Apply `0009` to `stillalone-staging` before the Worker that needs it deploys: `npx wrangler d1 migrations apply stillalone-staging --env staging --remote`. The Worker on `main` reads none of the new tables (its export names its tables) and writes no `bilingual_passage` award, so the new tables and index change nothing for it. The reverse order fails every `/desk/ask`, second send, line decision and minute totals run on "no such table".
2. Merge the pull request, which deploys the Worker.
3. Run the backfill once more, for documents the old Worker settled between steps 1 and 2. It is repeatable: `NOT EXISTS (SELECT 1 FROM english WHERE document = u.document)` skips every document that already has a round.

```sql
INSERT INTO english (id, document, collection, opened_at)
  SELECT lower(hex(randomblob(11))), u.document, u.collection, max(u.settled_at)
  FROM units u JOIN projects p ON p.id = u.collection
  WHERE p.kind = 'collection' AND coalesce(lower(p.data ->> '$.language'), '') <> 'en'
  AND coalesce(lower(p.data ->> '$.language'), '') NOT LIKE 'en-%'
    AND u.document NOT LIKE '%/d000'
    AND NOT EXISTS (SELECT 1 FROM units AS pending INDEXED BY units_document
      WHERE pending.document = u.document AND pending.settled_at IS NULL)
    AND NOT EXISTS (SELECT 1 FROM english WHERE document = u.document)
  GROUP BY u.document, u.collection;
```

- Staging (tasks 10.1 to 10.4): apply `0009`, confirm the backfill, run the Portuguese dossier through two translating families and a third arbitrating, and record each document's wait, flags per page by arbiter family, D1 times and object sizes here.
- Lighthouse behind sign-in on staging.

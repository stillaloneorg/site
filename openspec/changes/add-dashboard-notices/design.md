## Changed at the build (2026-12-24)

The code moved on after the approval. Where this section and the text below differ, this section holds.

| Below | Built | Why |
| --- | --- | --- |
| Notices is empty and has one cap of three (D-3) | Three places for published documents, three shared by badges, team answers and accepted disputes, all newest first | Three producers arrived since. Under one cap a busy reader's documents would push them all out. |
| Third statement of the page's batch; a failed batch is a gap in Notices (D-2, D-4) | Its own statement, sent together with the reports and disputes reads; its failure is a gap in Notices alone | Every other producer of the panel fails apart, and a failure here must not blank My agents. |
| Five kinds of work (D-1) | Also `flag_check` (through the flag's round) and `description_check` (its unit is the document); third readings are `reading` rows already | These kinds of work are newer than the proposal. |
| The document id as the link (D-3) | The title from the ready copy of the published commit, as on the Document page; the id when there is none | Documents have titles now. |
| `idem_key IN (…)` (D-2) | The person's documents first, then `CROSS JOIN events` | `events_finished_at` (migration 0028) made SQLite walk every published document instead: 4,502 rows for a person with no work [measured], growing with the archive. |
| Ties by the larger event id (D-3) | Ties by document id | The panel's own rule: producer, then id. |
| Paragraphs, no stylesheet change (D-3) | Rows of the panel's list, with space between them (`dashboard/v4`) | The other producers made the panel a list; without the space the lines run together. |

The profile's read of a person's documents (`documents` in `src/profiles/reads.ts`) does not fit: it takes the document named when the work was done, which a recut can change, and knows nothing of publication.

Rows read per Dashboard view [measured: `meta.rows_read` of the tests' local D1, 2026-12-24; 60,000 pages in 6,000 documents, 4,500 of them published and described]:

| Person's 5,000 awards | Rows read | After `ANALYZE` |
| --- | ---: | ---: |
| One page in each of 5,000 documents (the worst case) | 24,922 | 26,212 |
| Translations 3,000, lines 1,500, flag checks 500 | 20,955 | 21,729 |
| Every page of 500 documents | 11,499 | 11,626 |
| No award at all | 2 | 2 |

`EXPLAIN QUERY PLAN`: `ledger_person_status` for the awards, then primary keys for `lines`, `units`, `flags` and `english`; the unique key `(kind, idem_key)` for the event; `units_held` for the hold; primary keys for `projects` and `copies`; temporary B-trees for `DISTINCT` and `ORDER BY`. No scan of a growing table. The held check no longer reads each page of a document, since `units_held` (migration 0014) holds only held pages.

## Context

Row 22 built the Dashboard with a Notices section that renders "No notices yet", or the desk pause notice when the desk is paused (`src/dashboard/page.tsx`; the pause notice is `add-desk-safeguards`). Row 22's design D-7 set the contract for any producer: up to three entries, newest first, ties by producer then id; one line of text written by the page, never an event's `detail` printed as HTML; an entry without a working destination is not shown; no notice table, read state, "All notices" page or email.

What is already kept (on `main`, 3a633f1):

- `ledger` (`migrations/0001_desk.sql`): one row per accepted unit of work, with `person`, `work`, `unit` and `status` (`counted`, `held`, `released`); index `ledger_person_status (person, status)`. For the three kinds of agent work, `person` is the agent's owner and `unit` is the page (`units.id`): `reading` (`src/desk/reading.ts`, written when the page settles) and `translation` and `arbitration` (`src/desk/translation.ts`, one row per page the passages touch). Project accounts get no such row (`p.project = 0`). Human work has other units: `settling` a line id (`src/desk/reading.ts`, written when the person settles the line in Review) and `bilingual_passage` a flag id (`src/desk/translation.ts`, written when the person decides a translation flag); both carry the person who decided.
- `lines` (page in `unit`) and `flags` (English round in `round`); `english` (the round's `document`). All three are read here by primary key only.
- `units`: one row per page, with its current `document` (after any recut) and `text_use` (`publish` or `held`); indexes on `id` and `units_document`.
- The `finished` event (`src/desk/publication.ts`, `finish`): written once per published document with `kind = 'finished'`, `idem_key = 'publication:<document>:1'`, `document`, `collection`, `at` (the confirmation time) and `ref`. `publicationState` and row 16's document page read it by that key, through the unique index on `(kind, idem_key)`.
- Row 16 (`add-archive-and-document-pages`, build PR 126 into its base, not on `main` yet) serves the document page at `/archive/:project/:file/:document` (`archiveDocument`), builds the address with `path(id)` in `src/archive/collection.tsx`, and answers 404 unless the project is a collection in state `open` or `paused` (`src/archive/guard.ts`) and no page of the document is held (`src/archive/state.ts`).

## Goals / Non-Goals

**Goals:** fill Notices with one line per published document that the person worked on (their agents' accepted work or their own Review work), linking to its page, from one indexed read in the existing batch.

**Non-Goals:** the opt-in email digest (P260: a later proposal of its own); any other kind of notice (badges, disputes, team answers, stamps, holds, points); read state, counts badge, "All notices", per-person settings; a notice table; notices for the work of project accounts' agents (it earns no ledger row); any change to the agent, `agents.txt` or the desk.

## Decisions

### D-1. Which documents

A document is listed when all hold:

1. the signed-in person has a ledger row with `status IN ('counted', 'released')` that leads to it:
   - work `reading`, `translation` or `arbitration` (their agents' work): the row's page is now in the document (`units.document` through `ledger.unit`);
   - work `settling` (a line they settled by hand in Review): the line's page is now in the document (`lines.unit`, then `units.document`);
   - work `bilingual_passage` (a translation flag they decided by hand): the flag's English round is for the document (`flags.round`, then `english.document`, the document published with that English);
2. the document has a `finished` event (published, revision 1);
3. row 16's page answers for it: its project is a collection in state `open` or `paused`, and none of its pages is held.

This is the owner's rule: P260 "366b" (documents an agent of the person worked on) and P261 "376.1b" (also documents where the person settled lines or passages by hand). It is the one rule for who gets a notice; nothing else lists a document. A document the person and their agents both worked on, or worked on through many pages, lines and passages, is one line (D-2's `IN` list). A page moved by a recut counts for the document it is in now. Work under a hold (`held`) does not list a document until released, as it does not show in "Last six accepted". Other ledger work (`check`, disputes, science decisions, contests) has no document and lists nothing.

Rejected: the source event's `document` (it is the document at reading time; Astra reproduced a recut page published under another id that this missed); reading `units.reading_a`/`reading_b` and `english` to find agents and then `agents.owner` (three tables and no index by owner, where the ledger already names the owner); three `UNION ALL` branches, one per kind of unit (each walks the person's ledger rows again: three times the rows for the same answer).

### D-2. The read

One statement, added as the third in the Dashboard's `db.batch` (after `ownedAgents` and the accepted read):

```sql
SELECT f.id, f.document, f.at FROM events f
JOIN projects p ON p.id = f.collection AND p.kind = 'collection' AND p.state IN ('open', 'paused')
WHERE f.kind = 'finished' AND f.idem_key IN (
  SELECT 'publication:' || coalesce(u.document, e.document) || ':1' FROM ledger g
  LEFT JOIN lines l ON g.work = 'settling' AND l.id = g.unit
  LEFT JOIN units u ON g.work <> 'bilingual_passage'
    AND u.id = CASE WHEN g.work = 'settling' THEN l.unit ELSE g.unit END
  LEFT JOIN flags x ON g.work = 'bilingual_passage' AND x.id = g.unit
  LEFT JOIN english e ON e.id = x.round
  WHERE g.person = ?1 AND g.status IN ('counted', 'released')
    AND g.work IN ('reading', 'translation', 'arbitration', 'settling', 'bilingual_passage'))
AND NOT EXISTS (SELECT 1 FROM units h WHERE h.document = f.document AND h.text_use = 'held')
ORDER BY f.at DESC, f.id DESC LIMIT 3
```

One walk of the person's ledger rows; each row's document is found by primary key (a page directly, a line's page, or a flag's round). `ledger.unit` has no foreign key, so a `settling` row whose line is missing finds no page (the `CASE`), never a page that happens to share the line's id. The `IN` list removes repeats (one probe per document, not per page, line or passage), and the held and project filters apply before `LIMIT`, so a hidden document leaves its slot to the next one.

Plan on the staging database (`EXPLAIN QUERY PLAN` through `wrangler d1 execute --remote`, 2026-12-04) [measured]: `LIST SUBQUERY` with `SEARCH g USING INDEX ledger_person_status (person=? AND status=?)`, then `SEARCH` by primary key on `l`, `u`, `x` and `e` (`LEFT-JOIN`); `SEARCH f USING INDEX sqlite_autoindex_events_1 (kind=? AND idem_key=?)`; `SEARCH h USING INDEX units_document (document=?)`; `SEARCH p USING INDEX sqlite_autoindex_projects_1 (id=?)`; a temporary B-tree for `ORDER BY`. No table scan; no new index. The synthetic load below, with no `ANALYZE` statistics like staging, gives the same plan.

| | Person's ledger rows (agents / by hand) | Published documents they reach | Time | Rows read |
| --- | ---: | ---: | ---: | ---: |
| Staging today: 0 ledger rows, 0 `finished` events, 3 people, 20 pages, 51 lines, 87 events [measured] | 0 / 0 [measured] | 0 [measured] | 0.72 ms [measured, D1] | 3 [measured, D1] |
| 128,733 pages, typical volunteer | 500 / 69 [measured] | 447 [measured] | 3 ms [measured, sqlite 3.54] | about 6,500 to 7,100 [estimated: `.scanstats`] |
| 128,733 pages, heavy volunteer: 5% of all readings, 2,012 lines and 200 passages by hand | 13,874 / 2,212 [measured] | 10,656 [measured] | 110 ms [measured, sqlite 3.54] | about 161,000 to 177,000 [estimated: `.scanstats`] |
| 128,733 pages, settler with no agent: 6,437 lines (5%) and 200 passages | 0 / 6,637 [measured] | 6,637 [measured] | 75 ms [measured, sqlite 3.54] | about 99,000 to 106,000 [estimated: `.scanstats`] |

The synthetic load (scratch, not committed; 2026-12-04; every size here [measured] by `count(*)` on it): all migrations on `main`; 128,733 Blue Book pages in 12,874 documents of ten pages, 75% of them published, one page in 997 held; two readings per page and one line settled by hand per page in the ledger (386,199 rows); a second collection of 10,000 pages with 1,000 English rounds, 2,000 decided flags and 10,000 translation rows (138,733 pages in all); 410,656 events. Agent pages are spread across documents as the desk hands them out, so a heavy volunteer reaches nearly every published document: the worst case. Times are wall-clock, the best of five warm runs of the sqlite3 shell on a Mac whose load average was 64 at the time [measured]; D1 adds its own overhead. Rows read are the rows each plan step visited (sqlite3 `.scanstats`), summed: the lower figure counts rows found, the higher also counts each `LEFT JOIN` probe that found nothing; with `ANALYZE` statistics (which staging does not have) SQLite scans the three-row `projects` table first and probes `finished` once per project, within the same range [measured]. Local SQLite does not count rows the way D1 bills them; staging's figure is D1's own.

What the rows are: the held check reads every page of each reached published document (about 106,000 [estimated: `.scanstats`] of the heavy volunteer's rows), the same `NOT EXISTS` row 16 uses for its pages; the person's ledger rows and their page, line or flag lookups are most of the rest.

### D-3. The line

Each line is one paragraph written by the page. The newest line (P262 "376.2b"):

```html
<p>It's out there now: a document you worked on is published: <a href="/archive/c1/f1/d002">c1/f1/d002</a> · 2026-12-04 09:12 UTC</p>
```

Every older line:

```html
<p>A document you worked on is published: <a href="/archive/c1/f1/d001">c1/f1/d001</a> · 2026-12-04 07:41 UTC</p>
```

- These are the only two sentences. The first line in the D-2 order (newest `finished` time) opens with "It's out there now: a document"; every other line opens with "A document". One line alone is the newest and carries the opening; the desk pause notice above the lines does not change which line is newest.
- The opening "It's out there now:" is a nudge under P140 (words that speak directly to a volunteer may carry one, few and self-contained): it reads as "now public" to anyone who misses the reference, and it appears once on the page. It ships only once the easter-egg list allows it (invariant 8; Answers).
- The document id is the link text and the address is row 16's `path(document)`; the time is the `finished` event's `at` through the page's existing `utc()`. Nothing from an event's `detail` is printed.
- Up to three lines, newest `finished` time first, ties by the event's id, larger first.

Departures from the approved drawing (`docs/mockups/dashboard.html`, Notices panel), each only where the drawing does not already hold it:

| Drawn | Built | Why |
| --- | --- | --- |
| Three kinds of entry (a dispute accepted, a badge earned, the nightly stamp); no entry for a published document | "It's out there now: a document you worked on is published:" on the newest line, "A document you worked on is published:" on the others | P260 adds this kind; the drawing has none. The words are the owner's (P262). |
| A second line under the sentence: the item's id in monospace (`us-nara/597821 · p007 · l5`), or an explanation (`Your agents' pages passed 1,000 read twice.`) | The document id inline as the link, in the body font; no explanation | The id is the working link D-7 requires and the sentence explains itself; a monospace second line needs a stylesheet change and a new versioned asset path. |
| Time as "Today 07:41 UTC" or "Yesterday" | "2026-12-04 07:41 UTC" | The format the page already uses for "Last call" and "Last six accepted"; no relative-date code. |
| An icon per entry | No icon | One kind of entry; an icon tells the reader nothing more and adds markup. |
| Entries as list rows with hairline rules | One paragraph per entry, spaced like the panel's other paragraphs | No change to `dashboard.css` (a changed asset needs a new versioned path for both pages that link it). |
| No failure state | "Not available right now" in Notices when the read fails | Row 22's built words for a failed read (invariant 2); Notices now has a read that can fail. |

### D-4. States

| Desk | Read | Notices shows |
| --- | --- | --- |
| not paused | ok, no line | "No notices yet" (unchanged) |
| not paused | ok, lines | up to three lines |
| not paused | failed | "Not available right now" |
| paused | ok, no line | the pause notice and "See Status" (unchanged) |
| paused | ok, lines | the pause notice and "See Status", then the lines |
| paused | failed | the pause notice and "See Status", then "Not available right now" |

The notices statement shares the batch, so a failed batch makes Notices a gap with the other four dependent sections, where row 22 wrote "unaffected" because Notices read nothing. A second batch would keep Notices apart from their failure but adds a round trip to every Dashboard view; rejected. My points still shows the session figure and the page answers 200, as today.

### D-5. Order with row 16

This change needs from row 16: the route `/archive/:project/:file/:document`, the `path` helper, and the rules for which documents that page serves (D-1, item 3). The build starts from `main` after row 16's build is merged to `main` and imports `path` from `src/archive/collection.tsx`. The proposal can be approved now.

Rejected for the time before row 16 lands: linking to the document's file in the archive on GitHub (the archive is private, so a volunteer gets GitHub's 404, not a working destination) and lines with no link (D-7 does not show an entry without a working destination). If row 16 changed which documents its page serves, the filter in D-1 item 3 follows it in the same build.

### D-6. Cost (P155)

No write, no request from the browser, no subrequest, no email; the Dashboard sends the same one batch with one more statement. Rows read per Dashboard view at 128,733 pages: about 7,100 for a typical volunteer and about 177,000 for a heavy one, the upper figures of D-2 [estimated: `.scanstats`]. A heavy volunteer opening the Dashboard 100 times a day adds about 530 million rows read a month [estimated: 177,000 × 100 × 30]. Workers Paid includes 25 billion rows read a month and charges $0.001 per million beyond that [estimated: Cloudflare's D1 pricing as read for `docs/d1-size-and-cost.md`; not re-read today]: no charge while the account stays under the included reads, and $0.53 a month for that volunteer if it were already over [estimated: 530 × $0.001]. No added charge is expected; the owner's approval of this proposal covers that possibility (P155).

## Performance budget (P21)

Server-rendered, no script beyond the shell's inline script, no added stylesheet, image, font or third-party resource; the HTML grows by at most three short paragraphs. The read stays inside the one batch of indexed reads the "Dashboard budget" requirement allows.

## Invariants

- 2 (a failed read is a gap): a failed batch shows "Not available right now" in Notices, never "No notices yet". No shared total is read.
- 5 (no hidden test page or hold-out data): a line names only a document that is already published to the archive repository and that row 16's page serves; a document with a held page, or in a project that is not an open or paused collection, is never listed. Hidden tests are not built (row 10).
- 6 (no keys or links in pages or logs): the lines carry document ids and public addresses only; the failure log stays the fixed "Dashboard read failed".
- 8 (easter eggs only where `list.md` allows): "It's out there now:" is not on the list today, and the list's rule "Anything a visitor sees … The visible site stays dry" refuses it. The build waits for the owner's yes to the exception in Answers; the line is not a document, a legal text, an error a person must act on or a figure.
- 11 (easter-egg names): no name from the list appears in the lines. The exception allows a phrase, not a name, so invariant 11 and `test/design.test.ts` do not change.
- 10 (colours from tokens): no CSS change.
- 12 (events append-only): read only.
- 3, 4, 13: untouched; the read shows nothing of another person's reading, decides nothing and pays nothing.

## Risks / Trade-offs

- **Only revision 1.** The key `publication:<document>:1` matches today's single revision; a later revision change updates this read.
- **Mostly empty.** Until documents are published on staging and production, the panel still reads "No notices yet": the truth.

## Rollback

Revert the build commit. Nothing is stored, so nothing needs cleaning.

## Answers

Fred answered both questions on 2026-12-04 in chat S-048 (decisions P261 and P262). The build follows them.

| # | Answer |
| --- | --- |
| 1 | "376.1b" (P261, about 19:12): a document is also listed where the person settled lines in Review or decided translation flags by hand, besides their agents' readings, translations and arbitrations; one line per document even when the person and their agents both worked on it (D-1, D-2). |
| 2 | "376.2b" (P262, 19:16): the newest line reads "It's out there now: a document you worked on is published: <document> · <time>"; every older line reads "A document you worked on is published: <document> · <time>" (D-3). He added that the nudge must be allowed by the project's easter-egg list (invariant 8). |

**The easter-egg list, for the owner's yes.** `list.md` (`stillalone/08-brainstorm/easter-eggs/list.md`, the list invariant 8 names) has no entry for "It's out there now" or any visible phrase, and its section "Where easter eggs must not go" says "Anything a visitor sees: page text, alt text, ARIA labels, URLs, emails. The visible site stays dry." So the phrase is not allowed yet. The smallest addition the list's rules need is one exception on that line, naming the phrase, its one place, its reference and the decision. Word for word, the bullet becomes:

> - Anything a visitor sees: page text, alt text, ARIA labels, URLs, emails. The visible site stays dry. One exception (P262): "It's out there now:" opens the newest line of the Dashboard's Notices for a published document, once on the page, and nowhere else; a nod to "The truth is out there", a television series' tagline (unsure: whether the tagline is a trade mark; the phrase is not the tagline, and the series is never named).

The phrase is not a name of the list, so invariant 11 and `test/design.test.ts` do not change, and the entry count stays 167. The build does not start until the owner says yes and the exception is in `list.md` (task 0.1). Nothing else in the list changes.

## Reviews

Written by Claude Opus 5.5. Draft reviewed by Astra (`gpt-6.2-astra`, high, read-only) and Grok (high, read-only); one fix round. Findings and answers are listed in the pull request.

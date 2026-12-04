## Context

Row 22 built the Dashboard with a Notices section that renders "No notices yet", or the desk pause notice when the desk is paused (`src/dashboard/page.tsx`; the pause notice is `add-desk-safeguards`). Row 22's design D-7 set the contract for any producer: up to three entries, newest first, ties by producer then id; one line of text written by the page, never an event's `detail` printed as HTML; an entry without a working destination is not shown; no notice table, read state, "All notices" page or email.

What is already kept (on `main`, 3a633f1):

- `ledger` (`migrations/0001_desk.sql`): one row per accepted unit of work, with `person`, `work`, `unit` and `status` (`counted`, `held`, `released`); index `ledger_person_status (person, status)`. For the three kinds of agent work, `person` is the agent's owner and `unit` is the page (`units.id`): `reading` (`src/desk/reading.ts`, written when the page settles) and `translation` and `arbitration` (`src/desk/translation.ts`, one row per page the passages touch). Project accounts get no such row (`p.project = 0`). Human work has other units: `settling` a line id, `bilingual_passage` a flag id.
- `units`: one row per page, with its current `document` (after any recut) and `text_use` (`publish` or `held`); indexes on `id` and `units_document`.
- The `finished` event (`src/desk/publication.ts`, `finish`): written once per published document with `kind = 'finished'`, `idem_key = 'publication:<document>:1'`, `document`, `collection`, `at` (the confirmation time) and `ref`. `publicationState` and row 16's document page read it by that key, through the unique index on `(kind, idem_key)`.
- Row 16 (`add-archive-and-document-pages`, build PR 126 into its base, not on `main` yet) serves the document page at `/archive/:project/:file/:document` (`archiveDocument`), builds the address with `path(id)` in `src/archive/collection.tsx`, and answers 404 unless the project is a collection in state `open` or `paused` (`src/archive/guard.ts`) and no page of the document is held (`src/archive/state.ts`).

## Goals / Non-Goals

**Goals:** fill Notices with one line per published document that the person's agents worked on, linking to its page, from one indexed read in the existing batch.

**Non-Goals:** the opt-in email digest (P260: a later proposal of its own); any other kind of notice (badges, disputes, team answers, stamps, holds, points); read state, counts badge, "All notices", per-person settings; a notice table; notices for project accounts (their agents earn no ledger row); any change to the agent, `agents.txt` or the desk.

## Decisions

### D-1. Which documents

A document is listed when all hold:

1. the signed-in person has a ledger row of work `reading`, `translation` or `arbitration` with `status IN ('counted', 'released')`, and that row's page is now in the document (`units.document` through `ledger.unit`, so a page moved by a recut counts for the document it is in now);
2. the document has a `finished` event (published, revision 1);
3. row 16's page answers for it: its project is a collection in state `open` or `paused`, and none of its pages is held.

This is the owner's wording: documents the person's agents read or translated (arbitration is an agent's choice between two translations). Lines and passages the person settled by hand do not list a document (Question 1 asks whether they should). Work under a hold (`held`) does not list a document until released, as it does not show in "Last six accepted".

Rejected: the source event's `document` (it is the document at reading time; Astra reproduced a recut page published under another id that this missed); reading `units.reading_a`/`reading_b` and `english` to find agents and then `agents.owner` (three tables and no index by owner, where the ledger already names the owner).

### D-2. The read

One statement, added as the third in the Dashboard's `db.batch` (after `ownedAgents` and the accepted read):

```sql
SELECT f.id, f.document, f.at FROM events f
JOIN projects p ON p.id = f.collection AND p.kind = 'collection' AND p.state IN ('open', 'paused')
WHERE f.kind = 'finished' AND f.idem_key IN (
  SELECT 'publication:' || u.document || ':1' FROM ledger g JOIN units u ON u.id = g.unit
  WHERE g.person = ?1 AND g.status IN ('counted', 'released') AND g.work IN ('reading', 'translation', 'arbitration'))
AND NOT EXISTS (SELECT 1 FROM units h WHERE h.document = f.document AND h.text_use = 'held')
ORDER BY f.at DESC, f.id DESC LIMIT 3
```

The `IN` list removes repeats (one probe per document, not per page), and the held and project filters apply before `LIMIT`, so a hidden document leaves its slot to the next one.

Plan on the staging database (`EXPLAIN QUERY PLAN` through `wrangler d1 execute --remote`, 2026-12-04) [measured]: `LIST SUBQUERY` with `SEARCH g USING INDEX ledger_person_status (person=? AND status=?)` and `SEARCH u USING INDEX sqlite_autoindex_units_1 (id=?)`; `SEARCH f USING INDEX sqlite_autoindex_events_1 (kind=? AND idem_key=?)`; `SEARCH h USING INDEX units_document (document=?)`; `SEARCH p USING INDEX sqlite_autoindex_projects_1 (id=?)`; a temporary B-tree for `ORDER BY`. No table scan; no new index.

| | Person's agent rows | Their documents (published) | Time | Rows read |
| --- | ---: | ---: | ---: | ---: |
| Staging today: 0 ledger rows, 0 `finished` events, 3 people, 87 events in all [measured] | 0 | 0 | 0.30 ms [measured] | 3 [measured] |
| Synthetic load, typical volunteer | 400 | 400 (300) | 5 ms [measured, sqlite 3.54] | about 5,000 [estimated] |
| Synthetic load, heavy volunteer (5% of all pages) | 10,200 | 800 (600) | 12 ms [measured, sqlite 3.54] | about 38,000 [estimated] |

The synthetic load (scratch, not committed): all migrations, 415,000 events, 200,000 pages in 20,000 documents of ten pages, 15,000 published, two readings per page each in the ledger, one page in 997 held. Rows read are counted from the plan (index entry, ledger row and page per agent row; per document one `finished` probe, its pages for the held check and the project) because local D1 does not report them; staging's figure is D1's own. The read grows with the person's agent rows, like the "Last six accepted" read beside it, which also walks all of them to sort. A covering index on `ledger (person, status, work, unit)` would roughly halve it if a Dashboard ever reads slowly; nothing suggests it is needed at the projected 200,000 pages.

### D-3. The line

Each line is one paragraph written by the page:

```html
<p>A document you worked on is published: <a href="/archive/c1/f1/d001">c1/f1/d001</a> · 2026-12-04 07:41 UTC</p>
```

- The sentence is fixed text, the owner's choice in Question 2. The document id is the link text and the address is row 16's `path(document)`; the time is the `finished` event's `at` through the page's existing `utc()`. Nothing from an event's `detail` is printed.
- Up to three lines, newest `finished` time first, ties by the event's id, larger first.

Departures from the approved drawing (`docs/mockups/dashboard.html`, Notices panel), each only where the drawing does not already hold it:

| Drawn | Built | Why |
| --- | --- | --- |
| Three kinds of entry (a dispute accepted, a badge earned, the nightly stamp); no entry for a published document | "A document you worked on is published:" (or the nudge of Question 2, option b, on the newest line only) | P260 adds this kind; the drawing has none. The words await the owner (Question 2, P140). |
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

No write, no request from the browser, no subrequest, no email; the Dashboard sends the same one batch with one more statement. Rows read per Dashboard view: about 5,000 for a volunteer with 400 agent rows and about 38,000 for one with 10,200 (D-2) [estimated]. A heavy volunteer opening the Dashboard 100 times a day adds about 115 million rows read a month. Workers Paid includes 25 billion rows read a month and charges $0.001 per million beyond that [estimated: Cloudflare's D1 pricing as read for `docs/d1-size-and-cost.md`; not re-read today]: no charge while the account stays under the included reads, and $0.12 a month for that volunteer if it were already over. No added charge is expected; the owner's approval of this proposal covers that possibility (P155).

## Performance budget (P21)

Server-rendered, no script beyond the shell's inline script, no added stylesheet, image, font or third-party resource; the HTML grows by at most three short paragraphs. The read stays inside the one batch of indexed reads the "Dashboard budget" requirement allows.

## Invariants

- 2 (a failed read is a gap): a failed batch shows "Not available right now" in Notices, never "No notices yet". No shared total is read.
- 6 (no keys or links in pages or logs): the lines carry document ids and public addresses only; the failure log stays the fixed "Dashboard read failed".
- 8 and 11 (easter eggs): no easter-egg name in the lines; a nudge ships only if the owner picks it in Question 2.
- 10 (colours from tokens): no CSS change.
- 12 (events append-only): read only.
- 3, 4, 5, 13: untouched; the read shows nothing of another person's reading, decides nothing and pays nothing.

## Risks / Trade-offs

- **Only revision 1.** The key `publication:<document>:1` matches today's single revision; a later revision change updates this read.
- **Mostly empty.** Until documents are published on staging and production, the panel still reads "No notices yet": the truth.

## Rollback

Revert the build commit. Nothing is stored, so nothing needs cleaning.

## Questions for Fred

1. **Should hand-settled work list a document too.** (a) Only the person's agents' work (readings, translations, arbitrations), as P260 says and as built in D-1. (b) Also the lines and passages the person settled by hand, so people who help without an agent hear when those documents are published; the read adds one lookup through `lines` and `flags` for those rows. Suggested: (a), because it is what you asked for and the smallest read; (b) can follow if settlers ask.
2. **The exact words of a line (P140).** (a) Plain on every line: "A document you worked on is published: `<document id>` · `<time>`". (b) The newest line carries one nudge, the older ones stay plain: "It's out there now: a document you worked on is published: `<document id>` · `<time>`" (one nudge in the panel, self-contained: it reads as "now public" to anyone who misses the reference). Suggested: (a), because the same sentence repeats on each line and P140 asks for nudges in few places. The spec carries (a)'s words; an answer (b) changes that requirement in the answers commit, before the build.

## Reviews

Written by Claude Opus 5.5. Draft reviewed by Astra (`gpt-6.2-astra`, high, read-only) and Grok (high, read-only); one fix round. Findings and answers are listed in the pull request.

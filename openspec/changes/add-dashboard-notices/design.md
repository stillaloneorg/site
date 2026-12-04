## Context

Row 22 built the Dashboard with a Notices section that renders "No notices yet", or the desk pause sentence when the desk is paused (`src/dashboard/page.tsx`). Its design D-7 set the contract for any producer: up to three entries, newest first, ties by producer then id; one line of text written by the page, never an event's `detail` printed as HTML; an entry without a working destination is not shown; no notice table, read state, "All notices" page or email.

What is already kept (on `main`, 3a633f1):

- `ledger` (`migrations/0001_desk.sql`): one row per accepted unit of work, with `person` (the agent's owner, or the person who settled), `work`, `source` (the work or decision event) and `status` (`counted`, `held`, `released`). Index `ledger_person_status (person, status)`. The Dashboard's "Last six accepted" already reads it with `status IN ('counted', 'released')`.
- `events`: every work and decision event carries `document` (reading `src/desk/reading.ts`, translation and arbitration `src/desk/translation.ts`, settling). Unique key `(kind, idem_key)`.
- The `finished` event (`src/desk/publication.ts`, `finish`): written once per published document with `kind = 'finished'`, `idem_key = 'publication:<document>:1'`, `document`, `collection`, `at` (the confirmation time) and `ref` (the landed commit). `publicationState` and row 16's document page read it by that key.
- Row 16 (`add-archive-and-document-pages`, build PR 126 into its base, not on `main` yet) serves the document page at `/archive/:project/:file/:document` through `archiveDocument`, builds the address with `path(id)` in `src/archive/collection.tsx`, and answers 404 unless the project is a collection in state `open` or `paused` (`src/archive/guard.ts`), or when a page of the document is held.

## Goals / Non-Goals

**Goals:** fill Notices with one line per published document the person worked on, linking to its page, from one indexed read in the existing batch.

**Non-Goals:** the opt-in email digest (P260: a later proposal of its own); any other kind of notice (badges, disputes, team answers, stamps, holds, points); read state, counts badge, "All notices", per-person settings; a notice table; any change to the agent, `agents.txt` or the desk.

## Decisions

### D-1. Which documents

A document is listed when both hold:

1. it has a `finished` event (published, revision 1), in a project that is a collection in state `open` or `paused` (so row 16's page answers for it);
2. the signed-in person has a ledger row with `status IN ('counted', 'released')` whose source event names that document.

That is the same set of rows as "Last six accepted" beside it: readings, translations and arbitrations by the person's agents, and lines and passages the person settled (Question 1 asks whether to keep only the agents' work). Work under a hold (`held`) does not list a document until it is released, as it does not show in "Last six accepted". Rejected: reading `units.reading_a`/`reading_b` and `english` to find the agents, then `agents.owner` (three tables and no index by owner; the ledger already names the person).

### D-2. The read

One statement, added as the third in the Dashboard's `db.batch` (after `ownedAgents` and the accepted read):

```sql
SELECT DISTINCT f.id, f.document, f.at FROM ledger g
JOIN events e ON e.id = g.source
JOIN events f ON f.kind = 'finished' AND f.idem_key = 'publication:' || e.document || ':1'
JOIN projects p ON p.id = f.collection AND p.kind = 'collection' AND p.state IN ('open', 'paused')
WHERE g.person = ?1 AND g.status IN ('counted', 'released')
ORDER BY f.at DESC, f.id DESC LIMIT 3
```

Plan on the staging database (`EXPLAIN QUERY PLAN` through `wrangler d1 execute --remote`, 2026-12-04) [measured]: `SEARCH g USING INDEX ledger_person_status (person=? AND status=?)`, `SEARCH e USING INTEGER PRIMARY KEY`, `SEARCH f USING INDEX sqlite_autoindex_events_1 (kind=? AND idem_key=?)`, `SEARCH p USING INDEX sqlite_autoindex_projects_1 (id=?)`, then temporary B-trees for `DISTINCT` and `ORDER BY`. No table scan; no new index.

Sizes and time:

| | Ledger rows of the person | Result | Time | Rows read |
| --- | ---: | --- | ---: | ---: |
| Staging today | 0 (0 ledger rows, 0 `finished` events, 3 people, 87 events in all) [measured] | none | 0.24 ms [measured] | 2 [measured] |
| Local D1, 415,000 events, 200,000 pages, 15,000 published documents, typical volunteer | 400 [measured] | 3 lines | 8 ms in sqlite 3.54 [measured] | about 1,600 [estimated: four reads per ledger row from the plan] |
| Same, heavy volunteer (5% of all pages) | 10,200 [measured] | 3 lines | 9 ms in local D1, 33 ms in sqlite 3.54 [measured] | about 40,000 [estimated: same] |

The local load was synthetic (two readings per page, ten pages per document, every reading in the ledger), applied on all migrations with `wrangler d1 execute --local`; local D1 does not report rows read, so those are counted from the plan. The read grows with the person's accepted rows, like the "Last six accepted" read beside it, which also walks all of them to sort by time. If a volunteer's Dashboard ever reads too slowly, the fix is a covering index on `ledger (person, status, source)`, not a notice table; nothing suggests it is needed at the projected 200,000 pages.

### D-3. The line

Each line is one paragraph written by the page:

```html
<p>A document you worked on is published: <a href="/archive/c1/f1/d001">c1/f1/d001</a> · 2026-12-04 07:41 UTC</p>
```

- The sentence is fixed text (Question 2 gives the exact options). The document id is the link text and the address is row 16's `path(document)`; the time is the `finished` event's `at` through the page's existing `utc()`. Nothing from an event's `detail` is printed.
- Up to three lines, newest first by the `finished` time, ties by event id (D-7). When a later row adds another producer, the page merges the entries newest first and keeps three, as D-7 says.
- When the desk is paused, the pause sentence and its "See Status" link come first, then the lines (or nothing more when there are none). "No notices yet" shows only when the desk is not paused and there is no line, as today.

Departures from the approved drawing (`docs/mockups/dashboard.html`, Notices panel), each only where the drawing does not already hold it:

| Drawn | Built | Why |
| --- | --- | --- |
| Three kinds of entry (a dispute accepted, a badge earned, the nightly stamp); no entry for a published document | "A document you worked on is published:" | P260 adds this kind; the drawing has none. The words await the owner (Question 2, P140). |
| A second line in monospace with the item's id (`us-nara/597821 · p007 · l5`) | The document id inline as the link, in the body font | The id is the working link D-7 requires; a monospace second line needs a stylesheet change and a new versioned asset path. |
| Time as "Today 07:41 UTC" or "Yesterday" | "2026-12-04 07:41 UTC" | The format the page already uses for "Last call" and "Last six accepted"; no relative-date code. |
| An icon per entry | No icon | One kind of entry; an icon tells the reader nothing more and adds markup. |
| Entries as list rows with hairline rules | One paragraph per entry, spaced like the panel's other paragraphs | No change to `dashboard.css` (a changed asset needs a new versioned path for both pages that link it). |

### D-4. States

| State | Notices shows |
| --- | --- |
| Desk not paused, read ok, no line | "No notices yet" (unchanged) |
| Desk not paused, read ok, lines | up to three lines |
| Desk paused | the pause sentence and "See Status", then the lines if any |
| The batch fails | the pause sentence if the desk is paused, then "Not available right now"; never "No notices yet" |

The notices statement shares the batch, so a failed batch makes Notices a gap with the other four dependent sections, instead of "unaffected" as row 22 wrote when Notices read nothing. A second batch would keep Notices apart from the other sections' failure but adds a round trip to every Dashboard view; rejected.

### D-5. Order with row 16

This change needs from row 16: the route `/archive/:project/:file/:document`, the `path` helper, and the guard that serves only collections in state `open` or `paused`. The build of this change starts from `main` after row 16's build is merged to `main`, and imports `path` from `src/archive/collection.tsx`. The proposal can be approved now.

Rejected for the time before row 16 lands: linking to the document's file in the archive on GitHub (the archive is private, so a volunteer gets GitHub's 404, which is not a working destination) and lines with no link (D-7 does not show an entry without a working destination). If row 16 were dropped, this change would wait or come back as a proposal with another destination.

### D-6. Cost (P155)

No new cost: no write, no request from the browser, no subrequest, no email. The Dashboard sends the same one batch with one more statement. Rows read per view: about 1,600 for a volunteer with 400 accepted rows and about 40,000 for one with 10,200 [estimated, D-2]. A heavy volunteer opening the Dashboard 100 times a day adds about 120 million rows read a month, under 1% of the 25 billion rows a month included in Workers Paid; reads beyond that cost $0.001 per million [estimated: Cloudflare's D1 pricing as last read for `docs/d1-size-and-cost.md`; not re-read today]. Staging adds nothing measurable today (2 rows read a view [measured]).

## Performance budget (P21)

Server-rendered, no script beyond the shell's inline script, no added stylesheet, image, font or third-party resource; the HTML grows by at most three short paragraphs. The read stays inside the one batch of indexed reads the "Dashboard budget" requirement allows.

## Invariants

- 2 (a failed read is a gap): a failed batch shows "Not available right now", never "No notices yet". No shared total is read.
- 6 (no keys or links in pages or logs): the lines carry document ids and public addresses only; the failure log stays the fixed "Dashboard read failed".
- 8 and 11 (easter eggs): no easter-egg name in the lines; a nudge ships only if the owner picks one in Question 2.
- 10 (colours from tokens): no CSS change.
- 12 (events append-only): read only.
- 3, 4, 5, 13: untouched; the read shows nothing of another person's reading, decides nothing and pays nothing.

## Risks / Trade-offs

- **A held page after publication.** Row 16's page answers 404 for a document with a held page; the read does not check holds, so such a document may still be listed with a broken link. Rare (a hold after publication) and recoverable; accepted.
- **A recut document.** A reading whose document was later divided again names the old document id; if only the new ids are published, that reading lists nothing. Rare; accepted.
- **Only revision 1.** The key `publication:<document>:1` matches today's single revision; a later revision change updates this read.
- **Mostly empty.** Until documents are published on staging and production, the panel still reads "No notices yet": the truth.

## Rollback

Revert the build commit. Nothing is stored, so nothing needs cleaning.

## Questions for Fred

1. **Which work lists a document.** (a) All the person's accepted work, the same rows as "Last six accepted": their agents' readings, translations and arbitrations, and the lines and passages they settled themselves; a volunteer without agents who settles lines also hears when those documents are published. (b) Only their agents' work (readings, translations and arbitrations), as P260 words it. Suggested: (a), because it matches the section beside it and also reaches people who help without an agent (P123), at no extra cost.
2. **The exact words of a line (P140).** (a) Plain on every line: "A document you worked on is published: `<document id>` · `<time>`". (b) The newest line carries one nudge, the older ones stay plain: "It's out there now: a document you worked on is published: `<document id>` · `<time>`" (one nudge in the panel, self-contained: it reads as "now public" to anyone who misses the reference). Suggested: (a), because the same sentence repeats on each line and P140 asks for nudges in few places.

## Reviews

Written by Claude Opus 5.5. Reviews of the draft: Astra (`gpt-6.2-astra`, high, read-only) and Grok (high, read-only); one fix round. Findings and answers are listed in the pull request.

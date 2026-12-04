## Why

The Dashboard's Notices panel (row 22, `add-dashboard-and-agent-setup`) is built as an empty slot: it reads "No notices yet" for everyone, because no row had added a producer (row 22 design D-7). Meanwhile row 13 and `automate-archive-merge` now publish finished documents to the archive by themselves, and a volunteer whose agents read or translated a document is never told that it went out.

On 2026-12-04 the owner answered question 366 with "366b" (P260): fill the Dashboard Notices with one line per published document an agent of the person worked on, as a proposal now; an opt-in email digest later, as its own proposal (P155: anything that adds cost needs his approval first). On the same day he answered the proposal's two questions: "376.1b" (P261), documents where the person settled lines or decided passages by hand are listed too, and "376.2b" (P262), the newest line opens with "It's out there now:" and the older lines stay plain (design, Answers).

## What Changes

- **One producer for Notices: published documents.** Notices shows one line per published document (its `finished` event, `src/desk/publication.ts`) that the signed-in person worked on: their agents' accepted readings, translations or arbitrations, or the lines they settled and the passages they decided by hand in Review (P261), one line per document however many of these there are. Newest first, at most three lines, each linking to the document's page `/archive/<collection>/<file>/<document>` (row 16). A document row 16's page would not serve (project not an open or paused collection, or a held page) is left out, so every link works.
- **The words (P262).** The newest line reads "It's out there now: a document you worked on is published: <document> · <time>"; every older line reads "A document you worked on is published: <document> · <time>". The opening is a nudge under P140 and ships only with the easter-egg list exception the owner approves (design, Answers).
- **One read of data already kept.** One more statement in the Dashboard's existing `db.batch`: the person's ledger rows (`ledger_person_status`), each row's page (`units` directly, or through `lines` for a settled line, so a recut page counts for its current document) or, for a decided passage, its English round's document (`flags`, `english`), the document's `finished` event through the existing unique key `(kind, idem_key)`, and row 16's two serving rules. No migration, table, index or new request.
- **Plain states.** No line: "No notices yet" (unchanged). The read fails: "Not available right now", never "No notices yet". The desk pause notice (row 17, `add-desk-safeguards`) still comes first while the desk is paused.
- **No stylesheet change.** Each line is a paragraph, like the panel's existing sentences, so `public/assets/dashboard/v1/dashboard.css` stays as it is.

Out of scope, each a possible later change: the opt-in email digest of published documents (P260 says a later proposal of its own, with its cost put to the owner); notices of any other kind (badges of row 21, disputes of row 18, team answers of row 20, stamps of row 14, holds, points); notices for the work of project accounts' agents, which earns no ledger row; read state, a counts badge, an "All notices" page and per-person settings.

## Ease of use and efficiency (P123)

Nothing to install, set or learn: a volunteer who opens the Dashboard sees where their agents' work and their own Review work ended up, with a link to the published text, so a person who helps without an agent hears too. Efficiency: no new request from the browser, no script, no write; the read joins rows the database already keeps through indexes it already has, inside the batch the page already sends.

## What Fred should know

- Your answers are built in (design, Answers): hand-settled lines and decided passages list a document too (376.1b), and the newest line opens with "It's out there now:" (376.2b).
- **Your yes is needed on one exception in the easter-egg list.** `list.md` keeps the visible site dry and has no entry for a visible phrase, so the nudge is not allowed yet (invariant 8). The design gives the smallest addition, word for word: one sentence on the "visible site stays dry" line allowing "It's out there now:" on the newest notice line and nowhere else. The build waits for that yes.
- The lines link to row 16's document page. This change's build lands on `main` after row 16's build (PR 126), so no line ever links to a page that does not exist yet (design D-5).
- Cost: no added charge expected. Staging has 0 ledger rows and 0 `finished` events today, and the read reads 3 rows [measured, 2026-12-04]. At 128,733 pages (Blue Book) a heavy volunteer whose agents and own Review work touch most published documents reads about 177,000 rows per Dashboard view [estimated: rows visited per plan step on a synthetic load]; 100 views a day is about 530 million rows a month, inside the 25 billion a month D1 includes, and $0.53 a month only if the account were already beyond that [estimated: D1 pricing as read for `docs/d1-size-and-cost.md`, not re-read today] (design D-6). Approving this proposal covers that possibility (P155).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `dashboard`: "Failed reads are gaps" (Notices now depends on the batch) and "Notices slot" (published documents are its first producer); one requirement added, "Published documents in Notices". The base is row 22's spec, `openspec/changes/add-dashboard-and-agent-setup/specs/dashboard/spec.md`, merged on `main`.

## Impact

- Code: `src/dashboard/page.tsx` only (one SQL constant, one statement in the batch, the lines in the Notices section). The link uses row 16's `path` helper from `src/archive/collection.tsx`.
- Tests: `test/dashboard.test.ts` (new cases; the failed-read case now counts three statements), `test/desk-safeguards.test.ts` (pause notice with lines and with a failed read).
- Outside the repository: one exception in the project's easter-egg list (`stillalone/08-brainstorm/easter-eggs/list.md`), after the owner's yes.
- Words: `CLAUDE.md`, `AGENTS.md` and `README.md` (the "Where things live" row and the State paragraph), `docs/decisions.md` (one row).
- No migration, binding, cron, secret, asset, page or route.

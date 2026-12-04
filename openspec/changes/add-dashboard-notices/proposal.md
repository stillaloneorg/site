## Why

The Dashboard's Notices panel (row 22, `add-dashboard-and-agent-setup`) is built as an empty slot: it reads "No notices yet" for everyone, because no row had added a producer (row 22 design D-7). Meanwhile rows 13 and `automate-archive-merge` now publish finished documents to the archive by themselves, and a volunteer whose agents read or translated a document is never told that it went out.

On 2026-12-04 the owner answered question 366 with "366b" (P260): fill the Dashboard Notices with one line per published document an agent of the person worked on, as a proposal now; an opt-in email digest later, as its own proposal (P155: anything that adds cost needs his approval first).

## What Changes

- **One producer for Notices: published documents.** Notices shows one line per document that is published (its `finished` event, `src/desk/publication.ts`) and in which the signed-in person has accepted work in the ledger, newest first, at most three lines, each linking to the document's page `/archive/<collection>/<file>/<document>` (row 16).
- **One read of data already kept.** One more statement in the Dashboard's existing `db.batch`: the person's accepted ledger rows (`ledger_person_status`), each row's source event (primary key), and the document's `finished` event found through the existing unique key `(kind, idem_key)` with `idem_key = 'publication:<document>:1'`. No migration, no table, no index, no new request.
- **Plain states.** No line: "No notices yet" (unchanged). The read fails: "Not available right now" in the lines' place, never "No notices yet". The desk pause sentence (row 17, `add-desk-safeguards`) still shows first when the desk is paused.
- **No stylesheet change.** Each line is a paragraph, like the panel's existing sentences, so `public/assets/dashboard/v1/dashboard.css` stays as it is.

Out of scope, each a possible later change: the opt-in email digest of published documents (P260 says a later proposal of its own, with its cost put to the owner); notices of any other kind (badges of row 21, disputes of row 18, team answers of row 20, stamps of row 14, holds, points); read state, a counts badge, an "All notices" page and per-person settings.

## Ease of use and efficiency (P123)

Nothing to install, set or learn: a volunteer who opens the Dashboard sees where their agents' work ended up, with a link to the published text. Efficiency: no new request from the browser, no script, no write; the read joins rows the database already keeps through indexes it already has, inside the batch the page already sends.

## What Fred should know

- Two questions change what a volunteer sees (design, Questions for Fred): which work counts (all the person's accepted work, or only their agents' work), and the exact sentence of a line (P140: words that speak to a volunteer need your approval; a plain line and one nudge are offered).
- The lines link to row 16's document page. This change's build lands on `main` after row 16's build (PR 126), so no line ever links to a page that does not exist yet (design D-5).
- Cost: none added. Staging has 0 ledger rows and 0 `finished` events today [measured, 2026-12-04]; at the projected 200,000 accepted pages a heavy volunteer's view reads about 40,000 rows [estimated from the query plan], well inside D1's included reads.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `dashboard`: "Failed reads are gaps" (Notices now depends on the batch) and "Notices slot" (published documents are its first producer); one requirement added, "Published documents in Notices". The base is row 22's spec, `openspec/changes/add-dashboard-and-agent-setup/specs/dashboard/spec.md`, merged on `main`.

## Impact

- Code: `src/dashboard/page.tsx` only (one SQL constant, one statement in the batch, the lines in the Notices section). The link uses row 16's `path` helper from `src/archive/collection.tsx`.
- Tests: `test/dashboard.test.ts` (new cases; the failed-read case now counts three statements), `test/desk-safeguards.test.ts` (paused sentence with lines).
- Words: `CLAUDE.md`, `AGENTS.md` and `README.md` (the "Where things live" row and the State paragraph), `docs/decisions.md` (one row).
- No migration, binding, cron, secret, asset, page or route.

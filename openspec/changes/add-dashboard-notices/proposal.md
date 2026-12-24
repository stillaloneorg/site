## Why

The Dashboard's Notices panel (row 22, `add-dashboard-and-agent-setup`) was built as an empty slot (row 22 design D-7). Badges, team answers and accepted disputes have filled it since. Meanwhile row 13 and `automate-archive-merge` now publish finished documents to the archive by themselves, and a volunteer whose agents read or translated a document is never told that it went out.

On 2026-12-04 the owner answered question 366 with "366b" (P260): fill the Dashboard Notices with one line per published document an agent of the person worked on, as a proposal now; an opt-in email digest later, as its own proposal (P155: anything that adds cost needs his approval first). On the same day he answered the proposal's two questions: "376.1b" (P261), documents where the person settled lines or decided passages by hand are listed too, and "376.2b" (P262), the newest line opens with "It's out there now:" and the older lines stay plain (design, Answers).

## What Changes

- **One more producer for Notices: published documents.** Notices shows one line per published document (its `finished` event) that the signed-in person worked on: their agents' accepted readings (third readings included), translations, arbitrations, flag checks and description checks, or the lines they settled and the passages they decided by hand in Review (P261), one line per document however many of these there are. Newest first, at most three documents, each linking to its page `/archive/<collection>/<file>/<document>`. A document that page would not serve (project not an open or paused collection, or a held page, which every withdrawn document has) is left out, so every link works.
- **Places.** Badges, team answers and accepted disputes already share three places in Notices. Published documents get three of their own, and all are shown newest first, so neither pushes the other out.
- **The words (P262).** The newest document's line reads "It's out there now: a document you worked on is published: <document> · <time>"; every older one reads "A document you worked on is published: <document> · <time>". <document> is the title the Archive shows, or the id when it has none.
- **One read of data already kept.** One statement beside the panel's other reads, starting from the person's ledger rows. No migration, table or index.
- **Plain states.** No entry at all: "No notices yet". The read fails: "Not available right now", and the other notices stay. The desk pause notice still comes first.
- **One stylesheet line.** Notices' list rows get space between them (`public/assets/dashboard/v4/dashboard.css`).

Out of scope, each a possible later change: the opt-in email digest of published documents (P260 says a later proposal of its own, with its cost put to the owner); new notices of any other kind (stamps of row 14, holds, points); notices for the work of project accounts' agents, which earns no ledger row; read state, a counts badge, an "All notices" page and per-person settings.

## Ease of use and efficiency (P123)

Nothing to install, set or learn: a volunteer who opens the Dashboard sees where their agents' work and their own Review work ended up, with a link to the published text, so a person who helps without an agent hears too. Efficiency: no new request from the browser, no script, no write; the read joins rows the database already keeps through indexes it already has.

## What Fred should know

- Your answers are built in (design, Answers): hand-settled lines and decided passages list a document too (376.1b), and the newest line opens with "It's out there now:" (376.2b).
- The proposal and the phrase "It's out there now:" were approved on 2026-12-04. The easter-egg list lives outside this repository; its exception (design, Answers) is not checked here.
- Cost: no added charge expected. A person with 5,000 awards reads 11,499 to 24,922 rows per Dashboard view, and one with none reads 2 [measured, local D1, 2026-12-24] (design, "Changed at the build").

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `dashboard`: "Notices slot" (published documents and their own places); one requirement added, "Published documents in Notices". The base is row 22's spec, `openspec/changes/add-dashboard-and-agent-setup/specs/dashboard/spec.md`. "Failed reads are gaps" stays as it is: Notices does not depend on the batch.

## Impact

- Code: `src/dashboard/page.tsx` only (one statement, its entries and their row). The link uses `path` from `src/archive/collection.tsx`.
- Asset: `public/assets/dashboard/v4/dashboard.css` (`v3` stays for cached pages).
- Tests: `test/dashboard.test.ts`; `test/dispute-dashboard.test.ts` names the new stylesheet.
- Words: `CLAUDE.md`, `AGENTS.md`, `README.md`, `docs/decisions.md` (one row).
- No migration, binding, cron, secret, page or route.

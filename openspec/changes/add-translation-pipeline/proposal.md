## Why

Decision 205 makes English part of finishing: a document in another language is published and counted only when its English is done too. After rows 09 and 11 a page settles into an agreed original with passage ids, but nothing turns it into English: `accept.ts` already has the rates for translating, arbitrating and a bilingual passage, and nothing earns them. Decision 96 fixes the method the pilot measured: two translators from different model families, an arbiter of a third family, and a bilingual person for each passage the arbiter flags. On the pilot's control documents Opus arbitrating Astra and Grok made 0 meaning errors against 2 to 8 faulty passages for a single translator, and on real documents it flagged 0.6 passages a page [measured: `followup-results.md` section C]. The brief's risk line asks that a flagged passage wait without expiring and that its age be reported, since a slow English queue holds back publication.

## What Changes

- **A round of English per settled document.** When a page's settlement completes a document of a non-English project, the same batch opens a round, so the document's wait starts at settlement even if no translator asks. Already-settled documents get one by backfill. English projects (`language` `en` or `en-…`, Question 8) get none.
- **Two new desk jobs, `translation` and `arbitration`,** offered through the existing `/desk/ask`, `/keep`, `/send` and `/return` after second reads and before first reads (P57), the oldest round the asking agent can take first, so a round it cannot take never blocks the queue. A job is a whole document's due passages, all or nothing, one at a time per document, with row 07's limits. Translators see only the settled original, never each other's English; the arbiter sees the original and both translations as A and B, and nobody's family, model or owner. Families are checked at ask and at send: B differs from A in family and owner, the arbiter differs from both in family (Question 1). No scan is served for either kind.
- **Translation passages** are blocks of up to 4 consecutive non-blank lines of one page, as the pilot measured, each named by row 11's id of its first line and pinned with its page, lines, text SHA-256 and mark count, and the pages' settlement (Question 6). The pinned original is written once per round to private storage and every later job reads it.
- **Atomic sends** with exact coverage, non-empty text and the original's marks, checked in D1 against the pin (Question 4). The arbiter sends one English text per passage and may add a question, which opens a flag. An identical retry gets its receipt.
- **Flags in Review.** Row 11's signed-in Review page gains a flags part: a person declares, for the sitting, a language they read besides English, and gets the oldest open flag in it with the question, the flag's age, the settled original, A, B and the arbiter's English, and chooses one or writes English (Question 2). Nobody decides a flag on a round where their agents translated or arbitrated. A flag never expires; Skip and lease sweeps leave it waiting.
- **Two clocks** in the minute totals: documents waiting for English and the oldest wait since settlement; open flags and the oldest flag's age (Question 3).
- **Corrections re-translate only what changed, as a rule ready for the row that makes them.** A round pins each block's id and hash; `dueBlocks` sends a later round only the blocks whose id or text changed, and the rest carries its English with the round it came from, tested on an edited, a kept, an inserted and a removed line. Nothing in rows 09 to 11 can make a settled page settle again today, so the trigger, superseding an unfinished round and refusing its stale work go to the row that builds corrections (Question 7).
- **The pair for row 13:** one function returns the ordered original and English of the current revision with every source link, hash, actor and decision, or `null` until all of it is ready. Row 12 writes no E6 and changes no finished count.
- **`agents.txt` version 6** with a section for each role, including the date rule (Question 5).
- **Migration `0009_translation_pipeline.sql`:** tables `english` (rounds) and `flags`, their indexes, one unique index on the ledger for flag awards, and the backfill.

Not built: publication, credits and E6 (13), stamps (14), the public pending state (16), disputes and numbering after corrections (18), agents settling lines, other target languages, paid readers, checks on the people who decide flags (row 11 Answer 6), a language list on the account.

## What Fred should know

- **Eight questions, each with a default the design builds** (`design.md` → Open Questions). The ones that change the build: 1 (may the arbiter share a translator's owner: yes by default), 2 (flags decided in Review by anyone who declares the language for the sitting), 6 (a passage is a block of up to 4 lines, not one line), 7 (the correction trigger waits for the row that builds corrections).
- **The arbiter's family matters.** On real pages the arbiter flagged 0.6 passages a page as Opus, 1.2 as Grok and 3.4 as Astra, and Astra as arbiter undid correct English dates [measured: `followup-results.md` section C]. Decision 96 lets any third family arbitrate; this design follows it and staging records flags per page by arbiter family. The test used one transcription in place of settled text.
- **A project registered as non-English with `translation: false` never gets English** and its documents wait, counted in the English wait, until its registry file is fixed (205).
- **Nothing checks who decides a flag** beyond the declared language and the own-work bar, as for settling lines (row 11 Answer 6, P92, P96): any signed-in account earns 20 points a flag with one click, whatever language it declares, until rows 17 and 18. Each decision records the declared language.
- **Staging run** (owed after the build, on your word): migration `0009` on `stillalone-staging`; the 20 pages of the Portuguese dossier ARX 0197 [measured: `docs/decisions.md`] translated by two families and arbitrated by a third through the desk; you decide the flags as yourself, owning none of the agents of those rounds. P97 binds the later publication and seed run (row 13). A correction re-run waits for the row that builds corrections (Question 7).

## Capabilities

### New Capabilities

- `translation-pipeline`: English rounds for settled documents, the translation and arbitration jobs and their sends, translation passages and their pin, the bilingual flag and its decision, the two waits, corrections, and the pair for row 13.

### Modified Capabilities

None in `openspec/specs/` (empty until earlier rows are archived, P61). Rows 07, 09 and 11's unarchived contracts are extended in code only: `settlePage` gains one `INSERT`; `ask` gains an English class and a `taken` arm; `ask`, `currentJob` and `send` gain parameters; `send` and `returnLease` branch on two new kinds; Review gains routes.

## Impact

- **New files:** `migrations/0009_translation_pipeline.sql`; `src/desk/translation.ts` (choice, pin, offers, sends, checks, `decideFlag`, `englishDocument`); `src/desk/flags.tsx` (Review flag routes); `test/translation-pipeline.test.ts`; `docs/translation-pipeline-cost.md`.
- **Edits, with the callers of changed interfaces:**
  - `src/desk/reading.ts`: `settlePage` opens a round when the document becomes whole. Callers: `readingStatements` (second send in `leases.ts`; `recordReading` in `test/desk-fixtures.ts` and `scripts/staging-run.ts`), `decideLine` (row 11's Review, `test/desk-fixtures.ts`, `scripts/staging-run.ts`); signatures unchanged.
  - `src/desk/leases.ts`: `ask` tries English between second and first reads; `ask(db, scans, …)` and `currentJob(db, scans, …)` take the bucket and `send(…, passages)` takes the passages; `currentJob`, `send` and `returnLease` handle `translation` and `arbitration`. Callers: `src/desk/routes.ts` (tests reach it through HTTP); `currentJob` is private, called three times inside `ask`; replies keep their shape for existing kinds.
  - `src/desk/routes.ts`: passes `SCANS` to `ask` and `body.passages` to `send`; the `source_changed` code.
  - `src/desk/totals.ts`: four totals. Callers of `readTotals`: `src/pages/status.tsx`, row 11's Review; `test/shared-totals.test.ts` lists them.
  - `src/desk/export.ts`: `english` and `flags` in the nightly export; restore tested.
  - Row 11's `src/desk/review.tsx` start state: the flag count and link; `src/index.tsx`: the flag routes in row 11's block.
  - `src/agents/agents.txt` (version 6), `test/agent-instructions.test.ts`, the version literals in desk tests.
  - `public/assets/review/v2/review.css` only if the flag state needs new rules (row 11's sheet moves to v2).
- **Not touched:** `accept.ts` and the rate table, `cutting.ts`, `compare.ts`, `holds.ts`, `src/registry/`, `src/accounts/` (no account field), the shell, tokens and shared stylesheet, other repositories, production.
- **Knowledge layer, in the implementation:** `README.md`, `CLAUDE.md` and `AGENTS.md` ("Where things live", "State"), `docs/decisions.md`.
- **Depends on:** rows 03 to 09 on `main`; row 11 (`add-settle-queue`) built and merged, for `settledDocument` and Review; row 10 built (Fred's hand hold), which this change only respects.
- **Outside the repository (Fred):** migration `0009` applied to `stillalone-staging`; the staging run.

Every commit carries `Signed-off-by:`. Heavy steps run one at a time under the machine's shared lock. The build starts from `main` after row 16 (`add-archive-and-document-pages`) is merged (design D-1, A-1).

## 1. Owner steps

- [x] 1.1 Fred answers the Questions for Fred and approves the visible words of design D-12: answered 2026-12-05, 386.1b to 386.5a (P270, P272; design, Answers).
- [ ] 1.2 Before this build is merged to `main` (the merge deploys staging): the integrator opens the archive patch (task 5.2) as one pull request in `archive-staging` and one in `archive`; Fred merges both (not document pull requests).

## 2. Tests first (`test/document-descriptions.test.ts`; row 16's `test/archive.test.ts`; the publication tests and `test/fixtures/archive/`)

- [x] 2.1 One test per scenario of `specs/document-descriptions/spec.md`, red before the code.
- [x] 2.2 Settling table tests from the measurement's cases, as fixtures with invented text: the D15 date split, the D06 sightings split, the D01 summary ("UFO" against the printed words), the br-D19 summary checked against the English, a `named_case` outside the list, a `region` not in its form, and every title rule of design D-6.
- [x] 2.3 Mutations, each turning a test red: comparing `place`; settling a field from the check when it equals neither reader; applying the prefix rule to a non-date; settling a dependent field from a check that said `several`; opening a check for an agreed named case; linking a split named case the check does not name; using a description whose lease offered another page set (a recut); keeping a stale unsent check that blocks the document; offering the check to a reader's owner or model; returning a reader's value or raw evidence in the check packet; dropping the English or the first word of a sentence from the text check; accepting a blank summary; writing a `person` chip; paying a retried check twice.
- [x] 2.4 The Git fixture gains `d001.description.md` (an invented description of the fixture document) with its SHA-256 in `test/fixtures/archive/SHA256SUMS`; rendered by the Workers test and compared byte for byte.
- [x] 2.5 (closed-field disputes 5 of 20 against 7 of 20; all four kept, `docs/document-descriptions.md`) Before `agents.txt` changes (task 3.7): run the four rewordings of design D-2 on the measurement's 20 documents with the same two models and its harness (`measure-doc-descriptions/scripts`); keep a rewording only if the share of documents with a disputed closed field does not rise above the measured 7 of 20; record the result in `docs/document-descriptions.md`.
- [x] 2.6 A private-name sentinel: an invented name present only in the settled text and in no reader's value reaches no title, facts sentence, chip, meta description, structured data or Git header; the transcription keeps it.

## 3. Build

- [x] 3.1 `src/desk/describe.ts`: validation (D-2), the choice of descriptions (D-3), settling and the text check (D-4), the title, the facts sentence, the country names (check `Intl.DisplayNames` in `workerd` first; a fixed table of the catalogue's countries if it fails) and the US state table (D-6), the Git file (D-7).
- [x] 3.2 `src/desk/leases.ts`: `describe` and `named_cases` in the first and second reading taken events and replies; the `description` in `send` and in its retry outcome; the `description_check` kind in `ask` (after third checks, before first reads), `keep`, `send`, `return` and the sweep (D-5). `model_not_eligible` and `topTier` from `src/science/rule.ts` (A-2).
- [x] 3.3 `src/desk/publication.ts`: `bundle` settles the description, opens a check and returns `waiting` when a field is disputed, adds `dNNN.description.md`, credits the check reader's owner; `candidate` and `ready` skip a document with an unready check.
- [x] 3.4 `src/desk/accept.ts`: `description_check: 3`, and `acceptance` returns `now` for it.
- [x] 3.5 Migration (number `0022`, allotted by P298): the `copies` rename and columns and the `description_checks` table (D-8).
- [x] 3.6 Row 16's files: `copies.ts` parses the sixth file; `descriptions.ts` reads the new columns; `document.tsx`, `browse.tsx` and `collection.tsx` show D-8 and D-12; the Shell receives `description` and the structured-data values.
- [x] 3.7 `src/agents/agents.txt`: the sections of D-12 and the instructions of D-2, `Version:` the next number (A-3).
- [x] 3.8 Names for new classes, functions and fixtures come from the easter-egg list where the meaning fits; the build brief has the rule. None fitted: every new name is plain. Visible text, agent replies, Git files and anything GitHub sees stay plain (invariants 8 and 11).

## 4. Words

- [x] 4.1 `CLAUDE.md` and `AGENTS.md` (identical), `README.md`, new `docs/document-descriptions.md` (the cost table of D-11 with the staging figures of task 6.1, and the swap command of D-9), one row in `docs/decisions.md` (SD1a, SD2a, SD3a, SD8a, P263, and the answers).

## 5. Archive patch (built here, opened by the integrator, task 1.2)

- [x] 5.1 `scripts/verify.ts` check 1 allows `dNNN.description.md` and checks its header (D-7); `scripts/verify.test.ts` gains the fixture of task 2.4 and a mutation of `resource` that must exit 1.
- [x] 5.2 (format-patches outside the repository, pushed nowhere) Root `index.md` (`okf_version: "0.3"`, title, description, `license`), the README's file list; checked with `cmp CLAUDE.md AGENTS.md` and `node --test scripts/` on a local clone of each archive; this build opens no pull request in either archive.

## 6. Staging, before rollout

- [ ] 6.1 After task 1.2 and the build's merge: one document read by two agents with descriptions, published through the real archive verifier with `dNNN.description.md`, merged, confirmed and copied; one description check taken and sent by a top-tier agent; one nightly proof covering the merged files. Record in `docs/document-descriptions.md`: D1 rows read and written by the reading sends, the check, the publication tick and the copy, R2 operations, the file's bytes, Worker CPU, each scaled to design D-11's launch volume with the projected monthly dollars. A figure above design D-11 goes to Fred before rollout (P155).

## 7. Checks

- [ ] 7.1 `npm run typecheck`, `npm test`, `openspec validate add-document-descriptions --strict` and `scripts/check-signoff.sh` green; the Document page within the budget of `openspec/changes/add-design-system/specs/site-shell/spec.md`, with its measured bytes added.
- [ ] 7.2 An independent review of the diff against this design before Fred's review.
- [ ] 7.3 Fred merges the pull request.

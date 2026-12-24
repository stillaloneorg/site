## 0. Order

- [x] 0.1 The Document page is on `main`. Fred approved the proposal and the phrase on 2026-12-04. The exception in `list.md` (outside this repository) is to be confirmed by Fred.

## 1. Tests first (`test/dashboard.test.ts`)

- [x] 1.1 The notice for an agent's reading: exact words, title as link, time, nothing from the event's `detail`; the other person sees "No notices yet".
- [x] 1.2 A settled line, a translation, an arbitration, a decided flag, a flag check and a description check each list their document; one line per document however many awards lead to it.
- [x] 1.3 Four documents and three team answers: three documents, newest first, the opening once, and every team answer.
- [x] 1.4 Not listed: unpublished, held, withdrawn, in a closed collection, or reached only by held work; they use no place and not the opening.
- [x] 1.5 A page moved by a recut counts for its current document.
- [x] 1.6 A failed read is a gap and the other notices stay.

## 2. Build

- [x] 2.1 `src/dashboard/page.tsx`: the statement, the entries and their row; `path` from `src/archive/collection.tsx`; the D-7 comment.
- [x] 2.2 `public/assets/dashboard/v4/dashboard.css`: space between the notices.
- [x] 2.3 Rows read and `EXPLAIN QUERY PLAN` on a local seed with 5,000 awards (design, "Changed at the build").
- [ ] 2.4 After the merge, run `EXPLAIN QUERY PLAN` on staging and confirm the plan.

## 3. Words

- [x] 3.1 `CLAUDE.md`, `AGENTS.md` and `README.md`.
- [x] 3.2 `docs/decisions.md`: one row.

## 4. Checks

- [x] 4.1 `npm run typecheck`, the affected test files and `openspec validate add-dashboard-notices --strict`.
- [ ] 4.2 The full test suite, on the pull request.
- [ ] 4.3 On staging, once it has a published document a test account worked on: the line shows and its link opens the document.

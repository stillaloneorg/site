TDD: the executor writes the tests first, and the green suite ends each phase. Each scenario in `specs/agent-instructions/spec.md` has one test with its exact title. Pages and readings are invented. No text comes from a staging or pilot reading, and no hidden test page is used (invariants 3 and 5).

Writer: the executor the integrator names at build time (Sol or Sonnet, P118: the piece is scoped here). The Claude session reviews the diff, runs the checks and commits. Every commit carries `Signed-off-by:`.

## 1. Proposal

- [x] 1.1 Read `main` at `6828230`, the staging run of row 09 (README, per-task notes, reader's log), the 51 staging lines (staging D1 SELECT and bucket reads only), the pilot's and the benchmark's reader prompts, row 09's D-7, row 12's D-12, row 25's Open Question 5, and decisions through P120
- [x] 1.2 `proposal.md`, `design.md`, `tasks.md` and the `agent-instructions` delta
- [x] 1.3 `openspec validate add-archive-mark-rules --strict` green
- [ ] 1.4 Draft reviews (Astra high, read-only; Gemini Neon high), each finding accepted or refused with a reason, in one fix round
- [ ] 1.5 Review of the final text by Fable, with its blockers fixed in one commit
- [ ] 1.6 Pull request `feat/add-archive-mark-rules--proposal` → `feat/add-archive-mark-rules`

## 2. Gate: Fred approves

- [ ] 2.1 Fred answers Questions 1 to 6. The answers are recorded under "Answers" in `design.md`
- [ ] 2.2 The block in `design.md` and the scenarios are fitted to the answers in the same commit:
  - Question 1 (b) adds `[folio: text]` to the list as the first line.
  - Question 2 (b) or (c), and Question 3 (b), reword those lines.
  - Question 4 (b) drops the two lines.
  - Question 5 (b) drops the Docs scenario.
- [ ] 2.3 Check whether row 12 is on `main`. If it is, this change takes 7 (D-5)

## 3. The file and its tests

- **Files:** `src/agents/agents.txt`, `test/agent-instructions.test.ts`, `test/agent-pairing.test.ts`, `test/job-desk.test.ts`, `test/archive-mark-rules.test.ts`.

- [ ] 3.1 Write the tests first and record the red run:
  - The four non-Docs scenarios in `test/archive-mark-rules.test.ts`. The first one is in `test/agent-instructions.test.ts`, with its exact title.
  - The block lives once, as a constant in the test, and the file must contain it exactly.
- [ ] 3.2 Make the edits to `agents.txt` in one commit:
  - Add the block to section 9, between the 64 KB paragraph and "Save each page's text" (D-1).
  - Change section 12's first sentence.
  - Raise the version: `Version: 6`, `select(.version == 6)`, and `"version": 6` in every JSON example (12 literals today [measured: `grep -o`]).
  - Change the version literals in the two desk and pairing test files.
  - Record `wc -c` of the file before (19,334 [measured]) and after.
- [ ] 3.3 Run `npm run typecheck`, `npm test` and `openspec validate add-archive-mark-rules --strict`, all green, with times [measured]. Check with `git diff --stat` that no file changed under `src/desk/`, `migrations/` or `public/`.

## 4. Docs (only if Question 5 is (a))

- **Files:** `src/pages/docs.tsx`, `test/static-pages.test.ts`.

- [ ] 4.1 Write the test "Docs shows the same rules as the file" first, and record the red run
- [ ] 4.2 Add one `section id="marks"` with the heading "How pages are written" and a `pre` block of the rules. Cut the block from the bundled file between its first line and "Save each page's text", so there is one source. Add one entry to the contents rail. Use no new CSS, script or asset.
- [ ] 4.3 Measure the Docs response bytes before and after against the site-shell budget [measured]. Note them in the pull request.

## 5. After the merge to `main` (staging deploys on push)

- [ ] 5.1 Confirm that `GET https://staging.stillalone.org/agents.txt` serves the new version and the block, and that a desk reply carries the same version
- [ ] 5.2 Repeat the measurement. Use two readers of different families and owners. Each gets only "read `{origin}/agents.txt` and follow it", its key, and the project id. The run prompt has no transcription rule of its own. They read pages not yet read that carry archive marks: the slice run's dossier (row 15), or new pages of a staging project. Use SELECT only on staging D1.
- [ ] 5.3 Report in the run's research note, with no page text, private name, key or lease id:
  - Open lines per page, including zeros, and their mean against row 09's 2.68 [measured].
  - The items by the kinds of `design.md` Evidence 2.
  - The count of items whose only content is an archive mark. The target is 0. Each one names the rule a reader did not follow.
  - That count decides Question 6 and any wording fix, which raises the version again.

## 6. Knowledge layer

- [ ] 6.1 Add a `docs/decisions.md` row: the rules, the answers, and the version. Update `README.md`, `CLAUDE.md` and `AGENTS.md` only where they name the version or describe the file's sections.

TDD: the executor writes the tests first, and the green suite ends each phase. Each scenario in `specs/agent-instructions/spec.md` has one test with its exact title:
- The first scenario is in `test/agent-instructions.test.ts`.
- The four comparison scenarios are in the new `test/archive-mark-rules.test.ts`, with the spec's invented fixtures.
- The Docs scenario is in `test/static-pages.test.ts`.

No text comes from a staging or pilot reading, and no hidden test page is used (invariants 3 and 5).

Writer: the executor the integrator names at build time. Under P118 this is Sol or Sonnet, since the piece is scoped here. The Claude session reviews the diff, runs the checks and commits. Every commit carries `Signed-off-by:`.

## 1. Proposal

- [x] 1.1 Read:
  - `main` at `6828230`;
  - row 09's staging run (README, per-task notes, reader's log);
  - the 51 staging lines (staging D1 SELECT and bucket reads only);
  - the pilot's and the benchmark's reader prompts;
  - row 09's D-7, row 12's D-6 and D-12, row 25's Open Question 5;
  - the decisions through P120.
- [x] 1.2 Write `proposal.md`, `design.md`, `tasks.md` and the `agent-instructions` delta
- [x] 1.3 `openspec validate add-archive-mark-rules --strict` is green
- [x] 1.4 Get draft reviews from Astra high (read-only) and Gemini Neon high. Accept or refuse each finding with a reason, in one fix round
- [x] 1.5 Get Fable's review of the final text. Fix its blockers in one commit
- [ ] 1.6 Open the pull request `feat/add-archive-mark-rules--proposal` → `feat/add-archive-mark-rules`

## 2. Gate: Fred approves

- [x] 2.1 Fred answers Questions 1 to 5. Record the answers under "Answers" in `design.md`
- [x] 2.2 In one commit, fit the block in `design.md` (its "Alternatives by answer") and the spec's requirement text to the answers

## 3. The file and its tests

- **Files:** `src/agents/agents.txt`, `test/agent-instructions.test.ts`, `test/job-desk.test.ts`, `test/archive-mark-rules.test.ts`.

- [ ] 3.1 Write the tests first and record the red run. The block lives once, as a constant in `test/agent-instructions.test.ts`, and the file must contain it exactly
- [ ] 3.2 Make one commit in `agents.txt`:
  - Add the block to section 9, between the 64 KB paragraph and "Save each page's text" (D-1).
  - Change section 12's first sentence.
  - At the build's last rebase onto `main`, pick the version: 6 if row 12 is not on `main`, otherwise 7 (D-5). Write it into the spec's first scenario.
  - Change it at all 12 sites [measured: `grep -o`]: the line 2 header, `select(.version == N)` on line 61, and the 10 JSON reply examples.
  - Change the literals in `test/job-desk.test.ts` (lines 545, 552, 554, 565 and 636) and rename the test titled "… agree on version 5" (line 548). `test/agent-pairing.test.ts` reads the version from the file and does not change.
  - Check that no line of the block starts with a digit and a full stop.
  - Record `wc -c` of the file before (19,334 [measured]) and after.
- [ ] 3.3 Run `npm run typecheck`, `npm test` and `openspec validate add-archive-mark-rules --strict`, all green, and record the times [measured]. Confirm with `git diff --stat` that no file changed under `src/desk/`, `migrations/` or `public/`

## 4. Docs (D-7, P78)

- **Files:** `src/pages/docs.tsx`, `test/static-pages.test.ts`.

- [ ] 4.1 Write the test "Docs shows the same rules as the file" first and record the red run
- [ ] 4.2 Add one `section id="marks"`, headed "How pages are written", with a `figure class="job-example"` holding a `pre` cut from the bundled file between the block's first line and "Save each page's text". Add one entry to the contents rail. Add no CSS, script or asset
- [ ] 4.3 Record the Docs response bytes before and after in the pull request [measured]. The test checks that the section adds no script, stylesheet or other-origin request

## 5. After the merge to `main` (staging deploys on push)

- [ ] 5.1 Confirm that `GET https://staging.stillalone.org/agents.txt` serves the new version and the block, and that a desk reply carries the same version. Run Lighthouse mobile on staging `/docs` (one heavy step at a time) and record performance, LCP and CLS against the site-shell budget [measured]. Outside the budget means not done
- [ ] 5.2 Repeat the measurement:
  - Use two readers of different families and owners, each using its own existing private key file. Each run prompt says only: read `{origin}/agents.txt`, follow it, and use project `<id>`. It carries no transcription rule of its own and nothing of the other reading (invariant 3).
  - Staging has no unread page left (row 09's staging README). The measurement runs inside row 15's slice run, on its dossier. If Fred wants it sooner, he names the pages, and they are loaded with `scripts/load-scans.ts` on his word.
  - Use SELECT only on staging D1.
- [ ] 5.3 Write the run's research note, with no page text, private name, key or lease id. It reports:
  - The pages that carry each kind of mark.
  - For sheet numbers (Answer 1): the pages that carry one, and how many of them open a line because the two `[folio: …]` copies differ or only one reader wrote one. This measures `p` in `design.md` Evidence 2, estimated at 0.1 to 0.8.
  - Open lines per page, including zeros, and their mean, with row 09's 2.68 and the 1.6 to 2.3 estimate of `design.md` Evidence 2 beside it as description only.
  - The items by the kinds of `design.md` Evidence 2.
  - For each item that touches an addition or a mark, its cause: recognition (a different kind chosen), print-or-stamp disagreement, placement, transcription (different words in the same mark), an `[image: …]` description, or real uncertainty on the image.
  - Whether a wording fix is needed. A fix raises the version again.

## 6. Knowledge layer

- [ ] 6.1 Add a `docs/decisions.md` row: the rules, the answers and the version. Update `README.md`, `CLAUDE.md` and `AGENTS.md` only where they name the version, the file's sections or the Docs sections.

TDD: the executor writes the tests first and records the red run, and the green suite ends the build. Each scenario in the `design-system` delta has one Vitest test with its exact title, in `test/design.test.ts`. Heavy steps (`npm ci`, `npm test`) run one at a time under the machine's shared lock. The full suite runs once at the end.

Every commit carries `Signed-off-by:`.

## 1. Proposal

- [x] 1.1 Read decisions P109, P110 and P111, the allocation map and Fable's review of it, the easter-egg list, the design-system requirement "Easter eggs stay in the source", `test/design.test.ts` and the six build worktrees. Recorded in `design.md` → Context and D-4, D-6. Map updated for P111 (four held-back fits moved to `main`, four left out)
- [x] 1.2 Write `proposal.md`, `design.md` (D-1 to D-8, Open Questions 1 to 3) and the `design-system` delta
- [x] 1.3 `openspec validate widen-easter-eggs --strict` green (2026-12-02)
- [x] 1.4 Fable reviews the final text (P107, P110: the instruction files' rule changes). Done 2026-12-02: "approve with fixes", 1 blocker, 8 should-fix and 7 nits. Fixed in one commit: the blocker, should-fix 1 to 5, 7 and 8, and nits 1 to 4. Should-fix 6 (cut the HTML diffs to one page) was refused, because the integrator's brief asks for one diff per page; the task is a scripted loop, now in one theme
- [x] 1.5 Astra reviews the final text after the Codex quota resets; accepted findings applied before the proposal merges into its base. Done 2026-12-03: "approve-with-fixes", should-fix 1 to 5 and nits 6 to 9 applied in one commit; nit 10 (a CSS `content:` check) left out as a new check for a gap that predates this change

## 2. Gate: Fred approves

- [x] 2.1 Fred answers Open Questions 1 to 3. Record the answers in `design.md`, and adjust D-4, D-6 and the delta if an answer differs from its default. Done: P112, all three (a), recorded in `design.md` → Answers
- [x] 2.2 Proposal merged into `feat/widen-easter-eggs`. Done: proposal pull request #58, merge 4ba75fa
- [x] 2.3 The build pull requests of rows 10, 19 and 22 are merged on `main`, each with its one rename (`mj12`, `tic-tac`, `WhereIsEverybody`) (D-6, answer 3). The build starts from that `main`. Done: row 10 #61 (54ac3dd, `mj12`), row 22 #68 (a763e22, `WhereIsEverybody`), row 19 #70 (8bc110f, `tic-tac`); the build starts from `main` 73a36c2

## 3. Build

- **Scenarios** (`design-system`):
  - "The rendered gallery carries no egg";
  - "Rendered pages and their headers carry no egg";
  - "Health carries its extra header";
  - "Eggs live only in the files the table lists".
- **Files:**
  - `test/design.test.ts`;
  - `src/index.tsx`, `src/desk/leases.ts`, `src/design/components.tsx`, `src/pages/status.tsx`;
  - `test/desk-fixtures.ts` and its importers;
  - `test/static-pages.test.ts`;
  - on the merged `main`: `test/hidden-tests.test.ts` and `test/rankings.test.ts`, plus `src/analytics/page.tsx` and `test/analytics.test.ts` if row 24 has merged;
  - the approved texts of 3.5;
  - `CLAUDE.md`, `AGENTS.md`, `openspec/project.md`, `docs/decisions.md`.

- [x] 3.1 **Tests first.** In `test/design.test.ts`:
  - replace `eggNames` with the D-3 table, including the rows `mj12` (`test/hidden-tests.test.ts`), `tic-tac` (`public/assets/rankings/**/*.css`, `src/rankings/page.tsx`) and `where-is-everybody` (`src/dashboard/page.tsx`), and the files rows 10, 24 and 33 brought (D-6);
  - write the default-deny check over contents and paths (and over the path of every file under `public/`, where no name is allowed), the every-row-is-used check, the page and header check, and the `/health` header check;
  - move the gallery egg check out of "renders the staging theme from query, cookie or default…" into its own test "The rendered gallery carries no egg", using the table and reading `class` on or inside `svg` and `figure`;
  - in "Eggs live only in the files the table lists", assert that the shell's footer carries `foot-grid setka` and the container keeps `wrap`, and do not count `test/design.test.ts` as a use;
  - retitle the old test to "Eggs live only in the files the table lists".

  Record the red run. "Every row is used" fails for `crash-test-dummy`, `foo-fighter`, `moon-dust`, `fata-morgana` and `x-twining`, and the `/health` header test fails. Every other check is green.

  Done. The table also lists the files rows 24 and 33 brought (`src/analytics/page.tsx`, `test/analytics.test.ts`), and the page check covers `/analytics` in both views (D-3 item 3). Vite keys the files of `test/` as `./x.ts` in a glob made from `test/`, so the test turns them back into `../test/x.ts` before applying the table. Red run [measured: `npx vitest run test/design.test.ts`, 2 failed, 10 passed]: the five unused rows and the missing header, as predicted, once the keys were normalised
- [x] 3.2 **Prove that default deny bites.** Write `moonDust` in a comment of `src/desk/export.ts`, see the test fail naming that path, and revert. Record it [measured].

  Done [measured]: the test failed with `../src/desk/export.ts: moon-dust`, and a second plant (`mj12` in a comment of `test/site.test.ts`) failed with `../test/site.test.ts: mj12`. Both reverted
- [x] 3.3 **Renames.** Use the TypeScript language service for each symbol in D-4, one at a time, never a text replace:
  - `person` → `crashTestDummy`;
  - `agent` (in `test/desk-fixtures.ts` only) → `fooFighter`;
  - `sweepLeases` → `moonDust`;
  - `LiveDot` → `GreenFireball`;
  - Status's `stale` → `fataMorgana`.

  `test/job-desk.test.ts:24`'s own `agent()` stays. For `stale`, rename the shorthand property too (D-8), then check that `git grep -n -w stale -- src/pages/status.tsx src/analytics/page.tsx` is empty.

  Done with the TypeScript 7 language server (`tsc --lsp --stdio`, `textDocument/rename`) from a throwaway script outside the repository. A word diff shows only the five pairs: `agent` 45, `person` 36, `LiveDot` 10, `stale` 8, `sweepLeases` 5 tokens [measured]
- [x] 3.4 **`X-Twining`.** Add `c.header("X-Twining", "real-and-not-visionary")` to `/health` (D-5). Done
- [x] 3.5 **Amend the approved texts.** Change the symbol token only:
  - `add-reading-pipeline`: `design.md:18`, `proposal.md:54`, `tasks.md:20`;
  - `add-job-desk`: `design.md:130`;
  - `add-document-cutting`: `design.md:11,73,74`;
  - `add-hidden-tests-and-holds` (merged with row 10): `design.md:20`;
  - `add-design-system`: `design.md:150`, `tasks.md:36`;
  - `add-static-pages`: `design.md:177`;
  - `add-analytics-page`, if merged: `design.md:68,128`.

  Then run `git grep -n -w -e LiveDot -e sweepLeases -- src test scripts openspec/changes docs ':!openspec/changes/widen-easter-eggs'`. It returns nothing. Reading each amended line shows `fooFighter` and `fataMorgana` where `agent` and `stale` were.

  Done: 14 tokens on 13 lines; the grep returns nothing [measured]
- [x] 3.6 **Instruction files.**
  - New invariants 8 and 11 (D-2) in `CLAUDE.md` and `AGENTS.md`, which stay identical (`diff` is empty), and invariant 8 in `openspec/project.md`.
  - One `docs/decisions.md` row for P109 to P112 and this change.
  - `README.md` is unchanged (it names none of these symbols).

  Done: decision row 138; `diff CLAUDE.md AGENTS.md` is empty [measured]
- [x] 3.7 **Checks.** Run `npm run typecheck`, then `npm test` (green, with the count of tests), then `openspec validate widen-easter-eggs --strict`. Record each [measured].

  Done [measured, 2026-12-03]: typecheck green; `npm test` 24 files, 397 tests green (394 before, plus three new); `openspec validate --all --strict` 17 passed, 0 failed
- [x] 3.8 **HTML diff.** Render each page on the local Worker before and after the renames: `/`, `/roadmap`, `/docs`, `/about`, `/terms`, `/status`, a missing page, `/_gallery`, `/benchmark`, and `/rankings` and `/dashboard` as merged. Each diff is empty, because no class or text changed. For `/health`, the headers differ only by `X-Twining` and the body is identical. Attach the diffs to the pull request.

  Done [measured, `wrangler dev --local --env staging`]: every page body is byte-identical before and after the renames, with `/status` and `/analytics` (both views) captured with no totals, fresh totals (live dot) and stale totals (notice); `/rankings` differs only by its wall-clock "as of" line, identical once masked. `/dashboard` was fetched signed out; the signed-in page is covered by "Rendered pages and their headers carry no egg". `/health`: body identical (35 bytes), headers differ only by `X-Twining: real-and-not-visionary` (35 bytes with CRLF)
- [x] 3.9 **Review the diff.** `git diff` against `main` changes identifier tokens, the test table and checks, the header line and the documents only. No JSON key, SQL string, route, stored name or test title changes, except the test titles listed in 3.1. In `src/desk/leases.ts`, which builds the lease replies agents read, only the function name changes.

  Done: `git diff origin/main` changes the five identifiers, the test table and checks, the header line and the documents; no migration, JSON, public asset or `agents.txt` line changes; the only test titles changed are the four of 3.1; `src/desk/leases.ts` changes the function name only
- [ ] 3.10 **Pull request** `feat/widen-easter-eggs` → `main`, with the results above and the list of renames.

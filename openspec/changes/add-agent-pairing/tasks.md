TDD: each scenario has a task and a test with its exact title below. Tasks 3.1 and 4.1 cover 38 Vitest tests; 6.2 to 6.4 are three named manual tests. Use minimal invented data, `app.request(req, undefined, env)` with the migrated local `DB`, and row 04's helpers (B7). For the sign-up return, use `pendingForm` and `acceptTerms`; `signedInPerson` asserts landing on `/`. Move timestamps in fixture rows instead of faking clocks. The full suite runs once at the end. There is no end-to-end browser test.

Writer: Astra high through `codex-run` (decision P7). The Claude session reviews the diff, runs the checks and commits. Every commit carries `Signed-off-by:`.

Before section 3, check assumptions B1 to B9 in `design.md` against the accumulator, which must have rows 03 and 04 built. Record any difference on the task where it bites.

## 1. Proposal

- [x] 1.1 Read the repository at `7d9ef1b`, row 04's reviewed proposal at `526c74b`, the planning files named by the prompt and decisions P14, P18, P21, P24 and P27. Recorded in `design.md` → Context and Assumptions
- [x] 1.2 Write `proposal.md`, `design.md` (D-1 to D-15, the owner questions, the draft file in appendix A) and the deltas for `agent-instructions`, `agent-pairing` and `agent-keys`
- [x] 1.3 `openspec validate add-agent-pairing --strict` green (2026-12-01)
- [x] 1.4 One cross-review by Astra high (Codex account C), in two passes because the first sandbox could not read the planning files. Verdict before the edits: "rejected". 33 findings (10 high): 27 accepted, 5 accepted in part, 1 rejected; matrix in `review-20261201-astra.md`; validation green again after the edits (2026-12-01). Grok skipped (no quota until 2026-12-03)
- [x] 1.5 Pull request `feat/add-agent-pairing--proposal` → `feat/add-agent-pairing`; board updated (PR #12, merged)
- [x] 1.6 Apply Fable’s final review (2026-12-01), including the built row 04 contracts; point-by-point record in `review-20261201-fable.md`

## 2. Gate: Fred approves the proposal

- [x] 2.1 Fred approved the proposal and confirmed or revised the defaults for Q1, Q2, Q5 to Q7, Q9 and Q10. Q8 may be settled separately before the staging run. Record the answers in `design.md`. Done: decision P47 (2026-12-01), recorded in `design.md` → Fred's answers
- [x] 2.2 Proposal merged into the accumulator; row 04 merged into `main` and `main` merged into the accumulator. Implementation starts after this. Done: base `a1c196f`; B1 to B9 checked against it, no difference

## 3. Schema, instructions file and pairing

- **Files:** `migrations/<next>_agent_pairing.sql` (D-11; renumber if rows 04 and 05 took the numbers); `src/agents/agents.txt` (appendix A), `src/agents/instructions.ts`, `src/agents/pairing.ts`, `src/agents/routes.tsx`, the `*.txt` module declaration (or the D-2 string export); `src/accounts/session.ts` (add `sa_pair` to `lifetimes` for the cookie handoff); `test/agent-instructions.test.ts`, `test/agent-pairing.test.ts`.
- **`src/index.tsx`:** the new block `// row 06: agent pairing` … `// end row 06` after row 03's block, before `export { app }`.

- [x] 3.1 Write the 12 tests below in the matching capability’s test file, named exactly as listed. Seed the approved pairing and keyless agent for collection tests. Record the failing run before implementation. Red (2026-12-01): with the row 06 mount commented out, 12 of 12 fail (404) [measured]
- [x] 3.1.1 The file is served with its version
- [x] 3.1.2 The file names no model
- [x] 3.1.3 The file names the four things to tell
- [x] 3.1.4 One shell command pairs without exposing the claim or key
- [x] 3.1.5 The link opens the benchmark address
- [x] 3.1.6 A second poll after delivery gets used
- [x] 3.1.7 A pairing reply carries the file's version
- [x] 3.1.8 A bad declaration is refused
- [x] 3.1.9 Opening the link sets a cookie and redirects
- [x] 3.1.10 A key not collected within 15 minutes of approval expires
- [x] 3.1.11 An owner deleted before collection leaves the agent keyless
- [x] 3.1.12 A poll sent too early gets retry-after
- [x] 3.2 Write the migration: six `agents` columns, `agents_key_hash`, `pairings` (`migrations/0004_agent_pairing.sql`)
- [x] 3.3 Serve `/agents.txt` with the version and origin substitution (D-2). Build the pairing request with its cleanup, the paced poll, the `GET /pair` cookie handoff and the conditional key issue at collection (D-3): guard the hash write with the live approved pairing and undeleted owner; mark delivered only for the winning hash. Replies as in D-12. Confirm the text import in the Vitest Workers pool; if it fails, use one `.ts` file exporting the string (D-2). Implement the `sc_` claim, 201 check word and single-command instructions (appendix A). The `.txt` import loads in the Workers pool; no fallback needed
- [x] 3.4 Green; time [measured]: 12 of 12 in 1.7 s wall (two files), `npm run typecheck` green (2026-12-01)

## 4. Approval screen, keys and the agent list

- **Files:** `src/agents/keys.ts`, `src/agents/routes.tsx`, `test/agent-pairing.test.ts`, `test/agent-keys.test.ts`. In `src/accounts/session.ts`, add the two exact `safeNext` cases. In `src/accounts/routes.tsx`, export `postGuards` (B5, B6).

- [ ] 4.1 Write the 26 tests below in the matching capability’s test file, named exactly as listed. Set `agents.held = 1` directly for the hold test. Record the failing run before implementation.
- [ ] 4.1.1 An agent pairs end to end and gets its key once
- [ ] 4.1.2 The person compares the check word before approving
- [ ] 4.1.3 A signed-out person signs up and lands back on the screen
- [ ] 4.1.4 The person edits the name
- [ ] 4.1.5 A form decides only the agent it shows
- [ ] 4.1.6 A resubmitted approval form produces one approval
- [ ] 4.1.7 A second person cannot claim another owner's approval receipt
- [ ] 4.1.8 An unmeasured family pairs
- [ ] 4.1.9 An expired link
- [ ] 4.1.10 A used link shows the expired message
- [ ] 4.1.11 A denied link
- [ ] 4.1.12 An unknown key is told apart from a removed one
- [ ] 4.1.13 A key still works after sign out everywhere
- [ ] 4.1.14 A deleted owner's key answers removed
- [ ] 4.1.15 A paused key gets paused
- [ ] 4.1.16 A resumed agent is active again
- [ ] 4.1.17 A removed key gets removed
- [ ] 4.1.18 A rename is recorded
- [ ] 4.1.19 Forms refuse a signed-out or cross-origin post
- [ ] 4.1.20 Another person's agent is out of reach
- [ ] 4.1.21 A request to change the family is refused
- [ ] 4.1.22 Model and effort are updated
- [ ] 4.1.23 A second agent of the same owner and family inherits a hold
- [ ] 4.1.24 A project agent pairs with the mark
- [ ] 4.1.25 Pages render no key, claim or token
- [ ] 4.1.26 Handlers log no key, claim or token
- [ ] 4.2 Build the approval screen, the agent id in the form, and the approve batch through row 03's `write` with the `NULL`-key abort (D-4) behind `requirePerson`, with the shared `postGuards`, the person-only check-word comparison, the owner check after every receipt, the D-4 copy and error notices as in row 04 D-1. Build `agentByKey` with the deleted-owner and `last_call` rules and `/agents/me` (D-6, D-5). Build `/agent-setup` and its acts through `write` with the `op` key (D-7), the hold at approval (D-8), the project label (D-9) and `data-private` on both pages (D-10)
- [ ] 4.3 Green; time [measured]
- [ ] 4.4 Run `npm run typecheck` and `openspec validate add-agent-pairing --strict`; record the results

## 5. Budget and knowledge layer

- [ ] 5.1 In "Pages render no key, claim or token", assert that both pages contain exactly the shell’s script, comparing its source and inline content (0 new bytes). Check the diff for changes under `public/assets/` (D-13)
- [ ] 5.2 Lighthouse mobile on the approval screen with a pending pairing and on `/agent-setup` with three agents, both signed in, against the local dev server: performance ≥ 95, LCP ≤ 2.5 s, CLS ≤ 0.1, no request to another origin, INP recorded as awaiting field data, in the pull request. Staging run owed until the Access service token is attached (P27)
- [ ] 5.3 Update `README.md`, `CLAUDE.md` and `AGENTS.md` ("Where things live": `src/agents/`, the instructions file, the migration; invariant 6 names `/pair` and `/agents/*` for any future Workers Logs) and `docs/decisions.md` (183 as built, approval creates the agent and collection issues the key, `held` as a flag, Fred’s decision on the `/pair?t=` exception, Open Question answers)

## 6. Staging run (manual)

Needs Open Question 8 answered and set up by Fred. Under (a), Fred enables and verifies the single creation rate rule in Q8 before opening the four Access paths. The run also needs row 04's three staging accounts, and the migration number settled (`design.md` D-11: row 04 merged; row 05 not required).

- [ ] 6.1 Apply the migration on staging (`wrangler d1 migrations apply DB --env staging --remote`) and deploy
- [ ] 6.2 Two agents pair on staging — Claude Code under the project's account and Codex under the test account each read `/agents.txt`, tell their person and pair through the link; Fred compares the word from each running command with the approval screen before approving. Use one shell invocation per agent from creation through the first key check. Two E10 `paired` rows exist, one with the project mark. Pause and Remove each give `paused` and `removed` on `/agents/me`. A `curl` of staging `/agents.txt` with the Access headers read inside the command from `cred get stillalone/cloudflare-access/staging/site` (P27) shows the version line and no model name. Record in `docs/agent-pairing-cost.md`
- [ ] 6.3 Costs are recorded — Measure and record D1 rows read and written per pairing (local run, statement `meta`), polls per pairing and seconds from link to key (counted by each staging agent), each marked measured
- [ ] 6.4 A search of logs from a staging pairing finds no key — During 6.2, pipe `wrangler tail --env staging --format json` into a counts-only filter. Scan the tail, each Claude Code and Codex on-disk session transcript, their terminal/tool output and the repository for both `sc_[A-Za-z0-9_-]{43}` claims and `sa_[A-Za-z0-9_-]{43}` keys. Require zero per prefix per surface. Live tail carries no bodies. Count `/pair?t=` lines separately; save only counts, never matching lines (D-10, D-15).

## 7. Pull request

- [ ] 7.1 Run the full suite once; review the diff against the accumulator; open the pull request to `feat/add-agent-pairing` with the checks, the Lighthouse figures and the staging results
- [ ] 7.2 Before the final pull request to `main`: merge `main` in; the migration number was settled before 6.1 and does not change

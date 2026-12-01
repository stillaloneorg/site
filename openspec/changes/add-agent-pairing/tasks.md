TDD: the executor writes the tests first, and the green suite ends each phase. Each automated scenario has one Vitest test named after it (27 in all). Three scenarios are manual and recorded in section 6: "Two agents pair on staging", "Costs are recorded" and "A search of logs from a staging pairing finds no key". Tests use minimal invented data, `app.request(req, undefined, env)` with the migrated local `DB` and row 04's `signedInPerson` (`design.md` D-14), and move timestamps in the rows they create instead of faking clocks. The architect runs the existing suite once, at the end. There is no end-to-end browser test.

Writer: Astra high through `codex-run` (decision P7). The Claude session reviews the diff, runs the checks and commits. Every commit carries `Signed-off-by:`.

Before section 3, check assumptions B1 to B9 in `design.md` against the accumulator, which must have rows 03 and 04 built. Record any difference on the task where it bites.

## 1. Proposal

- [x] 1.1 Read the repository at `7d9ef1b`, row 04's reviewed proposal at `526c74b`, the planning files named by the prompt and decisions P14, P18, P21, P24 and P27. Recorded in `design.md` → Context and Assumptions
- [x] 1.2 Write `proposal.md`, `design.md` (D-1 to D-15, Open Questions 1 to 8, the draft file in appendix A) and the deltas for `agent-instructions`, `agent-pairing` and `agent-keys`
- [x] 1.3 `openspec validate add-agent-pairing --strict` green (2026-12-01)
- [ ] 1.4 One cross-review by Astra high; matrix in `review-20261201-astra.md`; validation green again after the edits. Grok skipped (no quota until 2026-12-03)
- [ ] 1.5 Pull request `feat/add-agent-pairing--proposal` → `feat/add-agent-pairing`; board updated

## 2. Gate: Fred approves the proposal

- [ ] 2.1 Fred approved the proposal and confirmed or revised the defaults for Questions 1 to 8. Record the answers in `design.md`
- [ ] 2.2 Proposal merged into the accumulator; row 04 merged into `main` and `main` merged into the accumulator. Implementation starts after this

## 3. Schema, instructions file and pairing

- **Scenarios:** `agent-instructions` (four); `agent-pairing` "Pairing request and claim" (four), "The link leaves the address bar" (one), "Poll interval" (one).
- **Files:** `migrations/<next>_agent_pairing.sql` (D-11; renumber if rows 04 and 05 took the numbers); `src/agents/agents.txt` (appendix A), `src/agents/instructions.ts`, `src/agents/pairing.ts`, `src/agents/routes.tsx`, the `*.txt` module declaration; `test/agent-instructions.test.ts`, `test/agent-pairing.test.ts`.
- **`src/index.tsx`:** the new block `// row 06: agent pairing` … `// end row 06` after row 03's block, before `export { app }`.

- [ ] 3.1 Write the tests for these 10 scenarios (approval inside them goes through the real `POST /pair/approve` with `signedInPerson`). Run them and see them fail. Record the command and the summary on this line
- [ ] 3.2 Write the migration: six `agents` columns, `agents_key_hash`, `pairings`
- [ ] 3.3 Serve `/agents.txt` with the version and origin substitution (D-2). Build the pairing request, the paced poll, the `GET /pair` cookie handoff and the delivery batch through row 03's `write` with the `NULL`-key abort and the key-hash read-back (D-3). Replies as in D-12. Confirm the `*.txt` module rule; if Wrangler needs a `rules` entry, add it in a row 06 block of `wrangler.jsonc` and name it in the pull request
- [ ] 3.4 Green; time [measured]

## 4. Approval screen, keys and the agent list

- **Scenarios:** `agent-pairing` "Approval screen" (three) and "Expiry and denial" (two); `agent-keys` "Agent keys" (two), "Agent list and acts" (five), "Fixed owner and family" (two), "Holds follow owner and family" (one), "Project agents" (one), "Pages render no key, claim or token" (one).
- **Files:** `src/agents/keys.ts`, `src/agents/routes.tsx`, `test/agent-pairing.test.ts`, `test/agent-keys.test.ts`. Outside this change's files: add `/pair/approve` and `/agent-setup` to row 04's safe return list in `src/accounts/` (B5).

- [ ] 4.1 Write the tests for these 17 scenarios. The hold test sets `agents.held = 1` directly (D-14). Run them and see them fail. Record the command and the summary on this line
- [ ] 4.2 Build the approval screen and decision (D-4) behind `requirePerson`, with `csrf()`, the D-4 copy and error notices as in row 04 D-1. Build `agentByKey` with the `last_call` rule and `/agents/me` (D-6, D-5). Build `/agent-setup` and its acts through `write` (D-7), the hold at delivery (D-8), the project label (D-9) and `data-private` on both pages (D-10)
- [ ] 4.3 Green; time [measured]
- [ ] 4.4 Run the full suite once, `npm run typecheck` and `openspec validate add-agent-pairing --strict`; record the results

## 5. Budget and knowledge layer

- [ ] 5.1 Check that both pages render only the shell's `<script>` and nothing under `public/assets/` changed (D-13)
- [ ] 5.2 Lighthouse mobile on `/pair/approve` (signed out) and `/agent-setup` (signed in) against the local dev server: performance ≥ 95, LCP ≤ 2.5 s, CLS ≤ 0.1, in the pull request. Staging run owed until the Access service token is attached (P27)
- [ ] 5.3 Update `README.md`, `CLAUDE.md` and `AGENTS.md` ("Where things live": `src/agents/`, the instructions file, the migration; invariant 6 names `/pair` and `/agents/*` for any future Workers Logs) and `docs/decisions.md` (183 as built, delivery creates the agent, `held` as a flag, Open Question answers)

## 6. Staging run (manual)

Needs Open Question 8 answered and set up by Fred, and row 04's three staging accounts.

- [ ] 6.1 Apply the migration on staging (`wrangler d1 migrations apply DB --env staging --remote`) and deploy
- [ ] 6.2 Claude Code under the project's account and Codex under the test account each read `/agents.txt`, tell their person and pair through the link; Fred approves each. Two E10 `paired` rows exist, one with the project mark. Pause and Remove each give `paused` and `removed` on `/agents/me`. Record in `docs/agent-pairing-cost.md`
- [ ] 6.3 Measure and record D1 rows read and written per pairing (local run, statement `meta`), polls per pairing and seconds from link to key (staging rows), and the projection, each marked measured or estimated
- [ ] 6.4 Capture `wrangler tail --env staging` during 6.2 to a scratch file; search it and the repository for the agents' keys and claim values and for `sa_` followed by 43 base64url characters; record "no match" or the finding; delete the scratch file

## 7. Pull request

- [ ] 7.1 Review the diff against the accumulator; open the pull request to `feat/add-agent-pairing` with the checks, the Lighthouse figures and the staging results
- [ ] 7.2 Before the final pull request to `main`: merge `main` in, renumber the migration if rows 04 or 05 took its number, run the suite again

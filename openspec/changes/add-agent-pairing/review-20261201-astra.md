# Cross-review matrix: Astra high (Codex account C), 2026-12-01

One round, run in two passes, as for row 04:

- **Pass 1** reviewed the proposal at `4906258` against the repository. The read-only sandbox could not reach the planning prompt, the board files or row 04's branch, and said so. Findings 1 to 21.
- **Pass 2** read copies of those files placed in the worktree (the proposal frozen at `4906258`, row 04's reviewed proposal, the planning prompt, the decisions, the performance rule, the cited walkthrough findings and data inventory rows). It checked only fidelity to the prompt, assumptions B5 to B8 and the board decisions. Findings 22 to 33.

Verdict over both passes, before these edits: **"rejected"**. Grok skipped: no quota until 2026-12-03. Raw output: `review-20261201-astra-raw.md`. This matrix records the first review as concluded. The subsequent Fable review and revisions are recorded in `review-20261201-fable.md`.

| # | sev | Finding | Decision | What changed |
|---|---|---|---|---|
| 1 | high | The link token reaches request logs, and the log check omitted it. | accepted in part | D-10 states the trade-off (as row 04 for `/sign-in/link`), names Access's log, rejects a URL fragment (needs a script). D-15 and task 6.4 count `/pair?t=` lines without saving raw output. The redesign is rejected: the token dies at the decision or in 15 minutes and can only approve into the holder's own account or deny. |
| 2 | high | One shared cookie lets a second tab's link change which agent the first tab decides. | accepted | D-4: the form carries the agent id; the decision requires id and cookie to match. New scenario "A form decides only the agent it shows"; copy for the replaced link. |
| 3 | high | The key filename used the editable, non-unique name. | accepted | D-6, Open Question 4, appendix A: `<host>/<agent id>.key`, created with mode 600. |
| 4 | high | E10 at delivery contradicted the prompt and the reason misread `totals.ts`. | accepted | D-3, D-4: approval creates the keyless agent and writes E10 in one `write` batch; collection issues the key with one conditional update; read-back removed. Specs and tasks follow. |
| 5 | high | The rollback deleted every agent, including row 03's staging fixtures that readings join to. | accepted | Migration Plan: revert the deploy and keep the additive schema and rows; deleting `pairings` is the only, optional, cleanup. |
| 6 | high | Renaming the migration after the remote apply would re-run it. | accepted | D-11: the number is settled before the first remote apply and never changes; task 7.2 no longer renumbers. |
| 7 | high | The Access bypass exposes staging write routes. | rejected | Open Question 8 keeps (a) as the default, now with the exposure stated in Risks: the paths create only pairing rows that a person behind Access must approve. Added option (b), a local forwarder that keeps the secret out of agent sessions. Fred decides. |
| 8 | high | Act keys by the second merge two renames in one second. | accepted | D-7: each form carries an opaque `op`; key `agent_state:<op>`. The rename scenario submits two renames. |
| 9 | high | Deleted owners' pending and existing keys still worked. | accepted | D-3: collection requires an undeleted owner. D-6: a deleted owner's key answers `removed`; row 27 inherits the rule. New scenario "A deleted owner's key answers removed". |
| 10 | medium | Inner joins can give `write` zero rows and an undefined receipt. | accepted | D-4, D-7: `FROM (SELECT 1) LEFT JOIN …` with a `CASE` key and `RETURNING id, at`, as row 03's `reading.ts`. |
| 11 | medium | The form POST guards were untested. | accepted | D-7 "Guards"; new scenario "Forms refuse a signed-out or cross-origin post" covering both routes in one test. |
| 12 | medium | Expiry after approval and races were untested. | accepted in part | New scenario "A key not collected within 15 minutes of approval expires". Race tests rejected: the conditional SQL is the guarantee (D-14 says so); real concurrency is not reproducible in seconds. |
| 13 | medium | The project notice needs the person's flag, which `c.var.person` lacks. | accepted | D-4: the screen's one query reads the flag; D-13 updated; the project scenario asserts the notice before approval. |
| 14 | medium | Concurrent calls could both write `last_call`. | accepted | D-6: the age predicate sits on the update; the write rate is labelled estimated. |
| 15 | medium | Cleanup by `created_at` had no index. | accepted | D-11: index `pairings(created_at)`. |
| 16 | medium | `polled_at` cannot count polls; the E10 time is not the receipt. | accepted | D-15, task 6.3: each staging agent counts its polls and seconds to the key. |
| 17 | medium | The privacy test ran after the cookie was used. | accepted | Scenario "Pages render no key, claim or token" fetches the screen while the pairing waits. |
| 18 | medium | Phase 3 needed phase 4's approval; the full suite ran twice. | accepted | Tasks: phase 3 seeds an approved pairing; the end-to-end scenario moves to phase 4; the full suite runs once, in 7.1. |
| 19 | medium | Lighthouse measured only the signed-out card. | accepted in part | D-13, task 5.2: the signed-in approval screen with a pending pairing and the list with three agents. Staging stays owed under P27 until the service token is attached, as that decision says. |
| 20 | medium | Legacy agent rows have no name or created time. | accepted in part | D-7: name falls back to the id, time reads "Unknown". No extra test: a display fallback, not a guard. |
| 21 | low | The model-name test depended on a tier-name catalogue. | accepted | D-14 and the spec: family name followed by a version number only; no catalogue. |
| 22 | high | An email sign-in opened on another device loses the pairing cookie. | accepted | D-4 "Sign-in on another device" and copy "Open your agent's link in this browser…"; the link still works because `GET /pair` uses nothing. No extra test: a message state. |
| 23 | medium | A signed-out visitor loses the expired or used message to row 04's return rules. | accepted | D-4 "States before the guard"; the expired scenario checks there is no sign-in card. |
| 24 | medium | Hold events do not store person and family. | accepted | D-8: history follows the source events' person and family. |
| 25 | medium | The pause instruction omitted finishing the current lease (R016). | accepted | Appendix A, section 3. |
| 26 | low | No "Add another agent" after success (R015). | accepted | D-4 copy: "Add another agent" to `/agent-setup`. |
| 27 | medium | A cleaned-up claim answered `unknown_claim`, not `expired`. | accepted | D-3, D-12, appendix A: an absent claim answers `expired`; `unknown_claim` removed. |
| 28 | medium | No instruction for a server error or unreadable reply (R085). | accepted | Appendix A, section 6: stop and tell the person. |
| 29 | medium | The five-minute cache could serve the old file after a version change. | accepted | D-2: `Cache-Control: no-cache`; appendix A: continue only when the versions agree. |
| 30 | medium | Cost used local counts and added an unrequested projection. | accepted in part | D-15: projection dropped. Staging D1 counts rejected: staging runs the same statements, so the local per-statement counts are the exact measure. |
| 31 | medium | The `curl` check was missing; the log check was manual only. | accepted | Spec "Staging pairing run" and task 6.2: `curl` with the P27 headers. New scenario "Handlers log no key, claim or token" (spies on `console`). |
| 32 | medium | The budget check omitted INP and third-party requests. | accepted | D-13, task 5.2: no request to another origin; INP recorded as awaiting field data. |
| 33 | medium | Row 05 was made a staging prerequisite. | accepted | D-11, Migration Plan, section 6: row 04 only; whichever of rows 05 and 06 applies to staging second renumbers first. |

Count: 33 findings, 10 high. 27 accepted, 5 accepted in part, 1 rejected.

# Final review: Fable, 2026-12-01

Row 04 is built on another branch. This review used the supplied implementation facts. The three accounts edits and their callers are recorded in `proposal.md` (Impact), `design.md` (Context, B5 to B7, D-7, D-14) and `tasks.md` (§§3–4). The `agent-keys` form scenario expects the signed-out 200 card.

| # | Disposition | File and section changed |
|---|---|---|
| 1 | accepted and applied | `design.md` D-6, D-10, D-15 and appendix A §§2–3 give one shell invocation, file-backed curl requests, private storage and cleanup. `specs/agent-instructions/spec.md` covers the command; `specs/agent-keys/spec.md` and task 6.4 cover terminal and transcript scans. |
| 2 | accepted and applied | `proposal.md` (The pairing link), `design.md` D-3, D-4, D-12, Risks, Q9 and appendix A §2 describe the grant, cookie replacement and check word. `specs/agent-pairing/spec.md` (Approval screen) and tasks 4.1.2 and 6.2 cover comparison with the running agent. |
| 3 | accepted and applied | `design.md` D-3, Risks, Q2 and Q8(a) specify the unauthenticated write cost and one owner-configured edge rule. `proposal.md` (Impact), `specs/agent-pairing/spec.md` (Staging pairing run) and `tasks.md` §6 record the staging gate. Production launch requires the rule or row 17. |
| 4 | accepted and applied | `design.md` D-4 checks the matching agent's owner after every receipt. `specs/agent-pairing/spec.md` (Approval screen) and task 4.1.7 cover the second approver. |
| 5 | accepted and applied | `design.md` D-3 and task 3.3 condition the hash update on the live approved pairing at write time and delivery on this attempt's hash. `specs/agent-pairing/spec.md` (Expiry and denial) checks both stored outcomes. |
| 6 | accepted and applied | `design.md` D-3, D-6, D-10 and D-15, appendix A §2 and task 6.4 use the searchable claim and key prefixes. The staging search in `specs/agent-keys/spec.md` includes client surfaces because live tail carries no bodies. |
| 7 | accepted and applied | `design.md` D-5, D-8 and Risks limit inheritance to the declared family and record the accepted risk of re-pairing as Other until the benchmark measures families. |
| 8 | accepted and applied | `design.md` D-3, Q1 and appendix A §2, `proposal.md` (The pairing link) and `specs/agent-pairing/spec.md` (Expiry and denial) include sign-up in the request window and call for a new link on expiry. |
| 9 | accepted and applied | `specs/agent-pairing/spec.md` and tasks 4.1.6, 4.1.10 and 3.1.11 cover replay, a used link and owner deletion before collection. `specs/agent-keys/spec.md` and task 5.1 put the shell-only script assertion in the page test. |
| 10 | accepted and applied | `design.md` appendix A §3, `specs/agent-instructions/spec.md` (The pairing command) and task 3.1.4 identify id-named keys through authenticated calls to `/agents/me`. |
| 11 | accepted and applied | `design.md` D-2 and task 3.3 distinguish Wrangler's text import from the Workers pool check and give the single TypeScript string export fallback. |
| 12 | accepted and applied | `design.md` D-3, D-4 and D-12 and `specs/agent-pairing/spec.md` trim the 201 and approved replies and reuse the expired page. Tasks 3.1.7, 4.1.1 and 4.1.10 check the shapes and page. |
| 13 | accepted and applied | `design.md` D-3 and D-6 settle former Q3–4. Open Questions retain the owner defaults for Q1–2 and Q5–10, including Q10's explicit invariant 6 exception. `proposal.md` (Impact) and `tasks.md` §§2, 5 and 6 distinguish approval from staging setup. |

Fable also checked the following without a finding: both actions use E10 `account` (`paired` and `agent_state`), the scenario and task counts agreed, key comparison uses an indexed SHA-256 lookup, and the pages add 0 bytes of script. After revision there are 41 scenarios (5 instructions, 20 pairing, 16 keys) and 41 named scenario tasks/tests (38 Vitest, 3 manual), among 63 task checkboxes.

Fable did not check whether `wrangler tail` redacts `Authorization` and `Cookie`, whether Access matches the four bypass paths as intended, whether the Codex sandbox allows network calls and writes under `~/.config`, or whether browser history retains the initial `/pair?t=` URL.

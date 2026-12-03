# Cross-review matrix: Astra high (Codex account C), 2026-12-01

The review was one round, run in two passes:

- **Pass 1.** The read-only sandbox could not reach the change prompt, the planning folder or the row 02 and 03 branches. The reviewer reviewed the proposal anyway and returned findings 1 to 15, marked blocked.
- **Pass 2.** The same reviewer read a bundle of copies of those files. It checked only what pass 1 could not: fidelity to the prompt and assumptions A1 to A8. It returned findings 16 to 25 and withdrew 15.

The verdict over both passes was "rejected". It was given against the proposal before these edits. Grok was skipped, because it has no quota until 2026-12-03. The raw output is in `review-20261201-astra-raw.md` and the prompt is kept in the planning folder, outside this repository.

| # | sev | Finding | Decision | What changed |
|---|---|---|---|---|
| 1 | high | An email match could relink an account already bound to another GitHub user. | accepted | D-4: link only where `github_id IS NULL`; otherwise create no session and show `github=linked_elsewhere`. New scenario "An account linked to another GitHub user is not taken over". |
| 2 | high | The guard writes the full protected URL into the page and stores it. That would leak a pairing secret. | accepted in part | D-11: `requirePerson({ next })` takes a return path without the secret. The pairing design stays with row 06. A sentence is added to the requirement. |
| 3 | high | The project mark trusts the handle alone. | accepted in part | D-15: the command matches handle **and** address and must change exactly one row. `stillalone` stays unreserved (Open Question 4). |
| 4 | high | Task 6.4 had a person print a usable link locally. | accepted | The task is removed. D-7: tests and staging prove the email flow; a local link must not be recorded. |
| 5 | medium | `SameSite=Lax` lets a sibling host (staging) post to production. | accepted | D-1: Hono's `csrf()` runs on every POST. New scenario "A post from another origin is refused". |
| 6 | medium | The confirm page does not say whose account it opens. | accepted | D-1 copy: "Sign in as {email}". |
| 7 | medium | The callback read the cancellation before checking `state`. | accepted | D-1 and D-4: `state` is checked first. New scenario "A callback with a wrong state signs nobody in". |
| 8 | medium | Two concurrent Terms-only posts could each create a session. | rejected | The worst case is two sessions for the same person. That does no harm, and both show on the session list (row 21). The case is rare and recoverable. |
| 9 | medium | A deploy between GET and POST could record acceptance of Terms the person never saw. | accepted | D-5: the form carries the version it showed. New scenario "Terms changed between showing and accepting". |
| 10 | medium | Access limits who reaches staging, not which address signs up. | rejected; wording added | Everyone who passes Access is Fred, so the accounts are his choice. D-16 now states the narrower guarantee. Open Question 9 stands. |
| 11 | medium | The `Referer` fallback dropped the query string and had no test. | accepted | D-11: the path and query go through the same rule. The foreign-`Referer` case is added to the redirect scenario. |
| 12 | medium | The staging run created extra people and confused the two-device check. | accepted | Tasks 7.3 and 7.5: only the three slice identities sign up, the project's first. Fred uses two devices for "Sign out everywhere". |
| 13 | medium | Nothing tested the scanner guarantee. | accepted in part | The first email scenario opens the link again before Continue. No concurrency test: the single-winner `UPDATE … WHERE used_at IS NULL` is the guarantee, and a race test would be creep. |
| 14 | medium | The header test proved too little, and counting `<script` is crude. | accepted | Header scenario: one query signed in, none signed out, and `private, no-store`. Task 6.4 compares the page's script elements with the shell's. |
| 15 | low | Seed `handles` from existing people. | withdrawn by the reviewer in pass 2 | No seed. `people` is empty after row 03's staging run, and production is empty until launch. |
| 16 | high | Row 03 already deletes accounts but keeps `github_id`, so a deleted account could still sign in. | accepted | D-12: three statements join row 03's deletion batch. They clear `github_id` and delete sessions and pending rows; Impact names the edit. Every match and the session read require `deleted_at IS NULL`. New scenario "A deleted account cannot sign in". |
| 17 | high | Dropping tables after sign-ups would reopen handles, while the E10 events stay because they cannot be deleted. | accepted in part | Migration Plan: after the first sign-up, roll back the deploy only and keep the data. Remove the schema only before the first sign-up. This is recorded as a narrowing of the prompt. |
| 18 | high | A new person id on each POST defeats row 03's repeat lookup. | accepted | D-5: the id is fixed when the pending row is created. It is bound to `people.id`, E10 `person`, the event key and the session. |
| 19 | medium | A GitHub link found by email was lost when the person's Terms were outdated. | accepted in part | D-5: the pending row carries `github_id`, and accepting the Terms stores it. No extra scenario. |
| 20 | medium | A GitHub user without a verified email was refused, against R2. | accepted | D-4: sign-up starts with no email. The `no_email` state is removed. The `linked_elsewhere` notice offers email sign-in only where email is on. |
| 21 | medium | "Every shell page" would personalise row 02's gallery specimen. | accepted | D-11 and the header requirement exempt `/_gallery`. The scenario uses `/sign-in`. |
| 22 | medium | `app.request(req, env)` passes the env in the wrong argument. | accepted | A6, D-13 and the tasks: `app.request(req, undefined, env)`. |
| 23 | medium | Decision 174 is not carried. | accepted | Sessions requirement: sessions feed no public figure. |
| 24 | medium | The spec dropped "on any rights the project holds" (decision 185). | accepted | Added to the Terms requirement in the accounts spec. |
| 25 | low | Decision 209 is not named. | accepted | Context: Fred's personal Cloudflare account. |

**Totals:** 25 findings: 17 accepted, 5 accepted in part, 2 rejected (8 and 10) and 1 withdrawn by the reviewer (15). The review raised no overengineering. The one cut was mine: the race test proposed in finding 13.

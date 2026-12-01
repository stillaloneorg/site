# Final review — add-project-registry-and-gate · Fable · 2026-12-01

| # | Decision | File and section changed |
|---|---|---|
| 1 | Accepted and applied | `tasks.md` 6.4–6.6 adds local CLI tests first, then the loader, npm script and signing dependency if required. The production refusal runs locally. |
| 2 | Accepted and applied | `design.md` D-7 step 2, `tasks.md` 6.4 and 7.4, and the altered-scan scenario in `specs/scan-storage/spec.md` change the fixture PDF while the checkout stays clean at its fetched main. |
| 3 | Accepted and applied | `proposal.md` Impact, `design.md` Context and Migration Plan, and `tasks.md` 4.4 place the registry call in a row 05 block inside the minute case in `src/index.tsx`. Only the job-name type changes in `src/desk/jobs.ts`. |
| 4 | Accepted and applied | `design.md` D-4 and D-5, `specs/project-registry/spec.md` (“Only Fred's merge changes the registry”), and `tasks.md` 4.1–4.3 cover the exact-blob restore before rule 2 and recorded refusals for null or unexpected approval responses. The scenarios exercise a subsequent pause. |
| 5 | Accepted and applied | `design.md` D-5 Walk and `tasks.md` 4.1 and 4.3 specify paginated commit listing from the pinned first head, first-parent selection and oldest-first processing. |
| 6 | Accepted and applied | `tasks.md` 7.2(c) uses the App to merge a real PR on `index-staging` and checks the authenticated merger, mirror and E11 refusal. |
| 7 | Accepted and applied | `design.md` D-6 and D-8, `specs/scan-storage/spec.md` and `tasks.md` 5.1–5.2 tie FIX to production holder links on every page and limit staging scan access to the slice's own signed-in accounts. |
| 8 | Accepted and applied | `design.md` D-9 and the staging dossier requirement in `specs/scan-storage/spec.md` identify R2 originals and assign sized copies and serving to the reading page. |
| 9 | Accepted and applied | `design.md` D-8 and `tasks.md` 7.3 record the neutral transcription search and the outstanding ARX 0197 witness-name check, with a page-by-page finding due at load time. |
| 10 | Accepted and applied | `design.md` Context, `proposal.md` Impact and `tasks.md` 2.2 use rows 02 and 03 as merged on main. |
| 11 | Accepted and applied | `design.md` D-5 Token, `proposal.md` Impact and `tasks.md` 4.4 declare the secret's type on both environments in a checked-in ambient declaration and check type generation without local secrets. |
| 12 | Accepted and applied | `review-20261201-astra.md` finding 14 and `design.md` D-6 explain future inserts that omit permissions and the counted pages in row 03's fixtures. |
| 13 | Accepted and applied | `tasks.md` 2.3 makes the five-minute P26 token check the first implementation task. D-7 step 3 in `design.md` and task 6.5 specify one implementation using its result. |
| 14 | Accepted and applied | `design.md` D-5 Token and API cost, the minute-sync requirement in `specs/project-registry/spec.md` and `tasks.md` 4.2 use one token mint per run. |
| 15 | Accepted and applied | `design.md` D-6 and the page-list requirement in `specs/scan-storage/spec.md` drop the case-only refusal. D-10 and `tasks.md` 8.1 drop the D1 writes-per-page figure. |
| 16 | Accepted and applied | `design.md` D-4 makes disabling rebase merges optional. `proposal.md` and `tasks.md` §6 drop the settings change. |
| 17 | Accepted and applied | `design.md` Risks and Open Question 3 record authenticated-account risk and its staging and production ratings. `tasks.md` 6.2 adds the one-line merge instruction to both instruction files in each index repository. |
| 18 | Accepted and applied | `design.md` Risks records the effect of a collaborator's direct push on a later merge or pause, the D-4 restore and branch protection once public. |
| 19 | Accepted and applied | `design.md` Open Questions 1–3 and `tasks.md` 2.1 leave both (a) defaults for Fred to confirm and the production credential for him to decide before launch. D-6 and task 5.2 use the project-prefixed document. |

The final reviewer judged first-review findings 14, 18 and 25 correctly rejected. The reviewer tried a direct push, a force-push, rewritten history, merges by the App or a collaborator, and a spoofed author. All were refused by design. D-4 checks GitHub's authenticated `merged_by` actor on the matching PR into this repository's main. Commit authorship cannot supply that approval. D-5 also stops on a rewrite that removes the cursor from the first-parent chain.

Steps marked **(Fred)** need his own sign-in; each is written in `docs/launch.md` as one command or one screen with its expected result. Agents do every other step.

## 1. Before anything

- [x] 1.1 Fred approves the proposal and answers Questions 1 to 6 and the soft launch question; answers recorded in `design.md` → Answers (P270, P272, P274).
- [x] 1.2 Names for new classes, functions and fixtures come from the easter-egg list where the meaning fits; the build brief has the rule.
- [x] 1.3 Read the landed state at build time: which of rows 16 to 33, `add-blue-book-images`, `add-third-agent-settling`, `add-discoverability` and `add-document-descriptions` are on `main`; the loader's refusal text; where row 21 keeps `launchDate`; whether the stamp's self-merge change landed; the migrations list. Each unmet dependency goes to Fred as passed, failed or to defer (D-2).
- [x] 1.4 Confirm on the account, with read-only commands, the D1 Time Travel commands and window and the included allowances of the Workers paid plan, D1 and R2; record each with its source in `docs/launch-rehearsal.md`.

## 2. Tests first

- [x] 2.1 `scripts/load-scans-test.ts`: a production apply with a shown page and a production opening check ask `cred` for `stillalone/cloudflare-r2/prod/site` only, after the target checks; staging asks for staging's only; a dry run and a link-only list read no credential; a missing or inactive production credential stops before any request. Red before 4.1.

## 3. Gates (D-2 A)

- [ ] 3.1 **(Fred)** Reviewed Terms with the company's legal name merged (P78, P36 "51"): row 25's launch check passes, the version is raised, `/terms` and a pending `/sign-up` match, a person reads the text.
- [ ] 3.2 Blue Book's copies record shows every page stored in production, if that change is on `main`.
- [ ] 3.3 **(Fred)** Row 32 tasks 9.1, 9.3 and 9.4 (the kit merged, round 1 merged as `announced`), if row 32 is on `main`.
- [ ] 3.4 **(Fred)** Row 28's "Owner tasks before launch", or deferred by him.
- [x] 3.5 The restricted-material check on all five repositories (D-6); counts and commit ids only; `site`'s accepted hits (P272) reported apart, any other hit to Fred. (A6 PASS on 2026-12-08, recorded in `docs/launch-rehearsal.md`.)
- [ ] 3.6 Row 15's outsider record (or row 14 task 7.3's) exists, or Fred defers it (D-8).

## 4. Production resources and "Prepare production" (D-2 B, D-3)

- [x] 4.1 **(Fred)** Create `stillalone-production`. Then `scripts/load-scans.ts` (the environment's credential; both production refusals go), `wrangler.jsonc` `env.production` (the database id, `preview.stillalone.org`, `send_email` `EMAIL`), `docs/launch.md`, `docs/launch-rehearsal.md` (empty headings), `docs/collection-opening.md` (production row and paragraph). (B1, B2 done by 2026-12-08: P400; PR 167.)
- [x] 4.2 `npm run typecheck`, `npm test`, `node --test scripts/load-scans-test.ts`; review (P153); merge. (With B2, PR 167: P400.)
- [x] 4.3 **(Fred)** `stillalone-exports-production` with the 30-day lifecycle rule; production secrets `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_APP_KEY`, `PUBLICATION_PAUSED` = `on`. An agent checks the App reads `index`. (B3, B4 done by 2026-12-08: P400.)
- [x] 4.4 **(Fred)** Access application "Still Alone preview" (`Owner` policy, staging's agent-path bypass, one service token stored as `stillalone/cloudflare-access/prod/site`); the `POST /agents/pair` rule on the preview host. (B5 done by 2026-12-08: P400.)
- [x] 4.5 **(Fred)** Apply every migration to `stillalone-production`; deploy production. An agent checks none is pending. (B6 done by 2026-12-08: P400.)

## 5. Dress rehearsal (D-2 C, D-4, D-5)

- [x] 5.1 Every page, `/health`, `/status`, a 404, `/_gallery` (404) on the preview host with the service token; no `workers.dev` or preview address of the production Worker answers outside Access. (C1 PASS 33/33 from 2026-12-08, last on 2026-12-12 at `d22c570`; the rerun after the `e857330` deploy is owed.)
- [x] 5.2 **(Fred)** One email sign-in; the project account signs up and gets the project mark; its project agents are paired. (C2, C3 done on 2026-12-08: P409, P410, P412.)
- [ ] 5.3 **(Fred)** The launch collections opened against `stillaloneorg/index` by row 29's runbook, with its signed-out holder check; cuts done while `approved`.
- [ ] 5.4 **(Fred)** Project agents stopped; bookmark B0; an agent lists every object key in both production buckets.
- [ ] 5.5 **(Fred)** Two rehearsal-only accounts; one pairs an agent whose model and effort are a ranked partner of a project agent's. The dress run (D-4); each result seen on its page; nothing reaches `archive`.
- [ ] 5.6 The restore test (D-4): expectations written from `src/desk/leases.ts` before the run; **(Fred)** bookmark B1 and the two restores to it; every expectation checked.
- [ ] 5.7 The load test (D-5): the synthetic data script, the month's D1 write usage read first (one load a month; above 50 million rows, back to Fred), **(Fred)** the load, one night for the 02:00 export, the measurements and the export page-size decision in `docs/launch-rehearsal.md`.
- [ ] 5.8 **(Fred)** `DESK_PAUSED` on, live leases ended, B0's age checked, restore to B0; `DESK_PAUSED` stays on and project agents stay stopped until 6.1. An agent checks the work counters read zero after a fresh tick and lists the keys not in the B0 list; **(Fred)** deletes them key by key.

## 6. Soft launch (D-2 S, D-11)

- [ ] 6.1 **(Fred)** `DESK_PAUSED` deleted on production, project agents started; publication stays paused. From here on no restore except disaster recovery.
- [ ] 6.2 **(Fred)** The "Friends" policy on the preview Access application with the friends' addresses; the friends invited.
- [ ] 6.3 An agent checks with the service token that a friend's sign-up by email, pairing and first accepted work show on their pages and in the minute totals.

## 7. The switch (D-2 D, D-6, D-7)

- [ ] 7.1 Each repository's heads rechecked (D-6); **(Fred)** Actions logs deleted, repository public, then its rules at once (D-7).
- [ ] 7.2 **(Fred)** Archive: the Publisher App's access, the complete archive patches with `stamp.yml`, the Actions setting, the MainNet key, its paper check, address and 10 ALGO (after the TestNet run passed).
- [ ] 7.3 "Switch to public" pull request (D-3): the two public routes, the analytics IDs **(Fred gives them)**, `launchDate` set to the soft launch's UTC date (6.1); review; merge.
- [ ] 7.4 **(Fred)** The pairing rule on `stillalone.org`; the Coming soon domains removed; production deployed; `www` redirected to the apex.
- [ ] 7.5 The checks of D-7 (with `launchDate` and a friend's work unchanged), GitHub sign-in **(Fred)**, Lighthouse on every page, row 33 task 6.5. On a failure, the rollback of the Migration Plan **(Fred)**.
- [ ] 7.6 **(Fred)** `PUBLICATION_PAUSED` deleted; the preview route and Access application deleted and `preview.stillalone.org` redirected to the apex (deleted once the friends' agents use the apex); his note to the friends; `stillalone-coming-soon` deleted.
- [ ] 7.7 **(Fred)** Launch-day steps of other rows (D-2 D6), his ordinary sign-up if not made at the soft launch, and Grok for Builders as the last step (392.6a).

## 8. After the switch

- [ ] 8.1 The Publisher App's automatic merge on the first production document, against the real rules (undo: `PUBLICATION_PAUSED` again); the first nightly `stamp.yml` run in `archive` and its merge.
- [ ] 8.2 The stranger's verification on the first stamped production document (D-8).
- [ ] 8.3 `docs/launch-rehearsal.md` complete (every measurement, every deferred step and its row); `README.md` ("Production deploys stay manual until the launch rehearsal", the loader line), `CLAUDE.md`, `AGENTS.md` ("State": the site is public; "Where things live": the two documents), `docs/decisions.md` (D-1 to D-11 and the answers); the `collection-onboarding` delta for the loader rule (D-3).

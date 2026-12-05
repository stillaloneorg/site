Steps marked **(Fred)** need his own sign-in; each is written in `docs/launch.md` as one command or one screen with its expected result. Every other step is done by an agent and checked by a second one.

## 1. Before anything

- [ ] 1.1 Fred approves the proposal and answers Questions 1 to 7; answers recorded in `design.md` → Answers.
- [ ] 1.2 Names for new classes, functions and fixtures come from the easter-egg list where the meaning fits; the build brief has the rule.
- [ ] 1.3 Read the landed state at build time: which of rows 16 to 33, `add-blue-book-images`, `add-third-agent-settling`, `add-discoverability` and `add-document-descriptions` are on `main`; the loader's refusal text; where row 21 keeps its launch date; the migrations list. Mark every step of a row not on `main` as skipped by name (decision 198).
- [ ] 1.4 Confirm on the account, with read-only commands, the D1 Time Travel commands and window, and the included allowances of the Workers paid plan, D1 and R2; record each with its source in `docs/launch-rehearsal.md`.

## 2. Tests first

- [ ] 2.1 `scripts/load-scans-test.ts`: a production apply with a shown page asks `cred` for `stillalone/cloudflare-r2/prod/site` only after the target checks pass, and never for staging's; a staging apply still asks for staging's only; a production dry run reads no credential. Red before 3.1.

## 3. "Prepare production" pull request

- [ ] 3.1 `scripts/load-scans.ts`: the scan client reads the environment's credential; the production refusal goes (and the narrowed Blue Book refusal, if landed).
- [ ] 3.2 `wrangler.jsonc` `env.production`: the database id from step 5.1, the custom domain `preview.stillalone.org`, `send_email` `EMAIL`.
- [ ] 3.3 `docs/launch.md` (D-2) and `docs/launch-rehearsal.md` (results, empty headings). `docs/collection-opening.md`: the production row of its table names the credential.
- [ ] 3.4 `npm run typecheck`, `npm test`, `node --test scripts/load-scans-test.ts`; review (P153); merge.

## 4. Gates (D-2 A)

- [ ] 4.1 **(Fred)** Reviewed Terms with the company's legal name merged (P78, P36 "51"); row 25's launch check passes and a person reads the text.
- [ ] 4.2 Blue Book's copies are in `stillalone-scans-production` (`add-blue-book-images` 5.6), if that change is on `main`.
- [ ] 4.3 `add-radio-pulses-kit` merged in `contests` (311.1a), if row 32 is on `main`.

## 5. Production resources (D-2 B)

- [ ] 5.1 **(Fred)** Create `stillalone-production`; give the id for 3.2.
- [ ] 5.2 **(Fred)** Create `stillalone-exports-production` with the 30-day lifecycle rule (decision 10).
- [ ] 5.3 **(Fred)** Production secrets `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_APP_KEY`, and `PUBLICATION_PAUSED` = `on`.
- [ ] 5.4 **(Fred)** Access application "Still Alone preview" on `preview.stillalone.org` (`Owner` policy, staging's agent-path bypass, one service token stored as `stillalone/cloudflare-access/prod/site`); the `POST /agents/pair` rule extended to the preview host.
- [ ] 5.5 **(Fred)** Apply every migration to `stillalone-production`; deploy production. An agent checks `wrangler d1 migrations list` shows none pending.

## 6. Dress rehearsal (D-2 C, D-4, D-5)

- [ ] 6.1 Every page, `/health`, a 404 and `/_gallery` (404) on the preview host with the service token.
- [ ] 6.2 **(Fred)** Email sign-in delivered to one Gmail and one Outlook inbox within two minutes.
- [ ] 6.3 **(Fred)** Sign-up, project mark, project agents paired.
- [ ] 6.4 **(Fred)** The launch collections opened against `stillaloneorg/index` by row 29's runbook, with its signed-out holder check; cuts done while `approved`.
- [ ] 6.5 **(Fred)** Bookmark B0; its time and id recorded.
- [ ] 6.6 The dress run: first and second reads, settling (D-4), English, one science check if row 30 is on `main`; each result seen on its page. Nothing reaches `archive`.
- [ ] 6.7 The restore test with a pending lease (D-4): expectations written from `src/desk/leases.ts` before the run; **(Fred)** bookmark B1 and the restore; every expectation checked.
- [ ] 6.8 The load test (D-5): the synthetic data script, **(Fred)** its load, one night for the 02:00 export, the measurements into `docs/launch-rehearsal.md`, the export page-size decision.
- [ ] 6.9 **(Fred)** Restore to B0 (its age checked first). An agent checks every work counter reads zero and lists the bucket prefixes written after B0; **(Fred)** deletes them.

## 7. The switch (D-2 D, D-6, D-7)

- [ ] 7.1 The restricted-material check of each repository (D-6), counts and commit ids only; Question 1's route for any hit; **(Fred)** Actions logs deleted.
- [ ] 7.2 **(Fred)** Each repository's settings, then public (D-7); `index` access by Question 2.
- [ ] 7.3 **(Fred)** Archive: the Publisher App's access, `stamp.yml` and its setting (row 14 task 7.4), the MainNet key, address and funding (`add-algorand-stamp`).
- [ ] 7.4 "Switch to public" pull request (D-3): the two public routes, the analytics IDs **(Fred gives them)**, the launch date; review; merge.
- [ ] 7.5 **(Fred)** Coming soon domains removed; production deployed; `stillalone-coming-soon` deleted; `PUBLICATION_PAUSED` deleted; the preview Access application deleted; the pairing rule on `stillalone.org`.
- [ ] 7.6 The checks of D-7; GitHub sign-in **(Fred)**; Lighthouse on every page; row 33 task 6.5.
- [ ] 7.7 **(Fred)** The launch-day steps of other rows: giving (row 28, P239), films (row 25 D-7), round 1 announced (row 32 task 9.4), discoverability task 6, his new sign-up, project mark and pairings, and Question 7.

## 8. After the switch

- [ ] 8.1 The stranger's verification on the first stamped document (D-8, Question 4).
- [ ] 8.2 `docs/launch-rehearsal.md` complete (every measurement, every skipped step and its row); `README.md` ("Production deploys stay manual until the launch rehearsal", the loader line), `CLAUDE.md`, `AGENTS.md` ("State": the site is public; "Where things live": the two documents), `docs/decisions.md` (D-1 to D-8 and the answers).

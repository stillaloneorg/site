## 1. Before the build

- [ ] 1.1 Confirm rows 16 (`add-archive-and-document-pages`), 20 (`add-teams`), 21 (`add-profiles-and-badges`) and `add-github-credit` are merged on `main`; read their merged `deleteAccount`, `/account`, team page, profile, copy job, file page and `TERMS_VERSION` and follow the code where it differs from their designs (A-1). Take the next free migration number (A-2).
- [x] 1.2 Fred's answers (P183 "289.1a 289.2a 289.3a 289.4a"; P222 "327.1a 327.2a 327.3a") are recorded in `design.md` → Answers; build each as recorded.
- [ ] 1.3 Build Departures 1 to 3 as the departure (327.3a); build nothing for the model checks of reports beyond the runbook (327.1a; `withdraw.ts scan` is built, D-3); withdraw a page or a whole document only (327.2a).
- [ ] 1.4 Names for new classes, functions and fixtures come from the easter-egg list where the meaning fits; the build brief has the rule.
- [ ] 1.5 Check A-3 (every account has an email) on `main`; report a difference to the integrator before building on it.
- [ ] 1.6 Check, in `stillaloneorg/archive-staging` and `stillaloneorg/archive`, that only Fred's account and the site's GitHub App can write (merge) to `main`; if any other account can write, stop and report it to the integrator; the build waits until only those two are left (gate (5) of "Why bad-faith reports cannot remove work").

## 2. Gates on the look

- [ ] 2.1 Every drawn part is built as `13-design/round4-row27/` draws it (rule layout A without the sample card, Document "As approved", Withdrawn A, Interior page withdrawn and Report A, Account download and delete states, confirmation A and its result cards, the email), except the departures Fred approves.
- [ ] 2.2 Screenshots at true 1440 and 390 px [design value: the mockups' desktop and phone widths] of each built state beside the mockup's same state, light and dark for the rule page and Withdrawn A, saved outside the repository with a list of every remaining visible difference: empty, or each named with its departure number.

## 3. Archive (separate pull requests, landed first)

- [ ] 3.1 One pull request to `stillaloneorg/archive-staging` and one to `stillaloneorg/archive`: the verifier requires `publish` only for the documents whose `dNNN.*` files the pull request changes (the fix its own TODO names, so a hold does not turn a sibling publication red), and the rule of D-5 (a `withdrawn` page left out of its range and absent from audit, text and English; a whole withdrawn document has no files) with fixtures for a whole withdrawal, an interior page, a first and a last page, a mixed pull request touching a sibling, a mark removed by a later `file.yaml` against the pull request's base (refused), and a whole withdrawn document with no audit left; the README's description of the mark. Each archive's existing tests stay green. Fred merges (the integrator may under a standing order).

## 4. Tests first (`test/removals-and-reports.test.ts`, Workers pool, invented fixtures; `scripts/withdraw-test.ts`, Node)

- [x] 4.1 Rule page: every word of D-2, the mail link and subject, the selectable rows, no script needed, `private, no-cache`, measurement eligible; no read of D1 or R2.
- [ ] 4.2 Hold: a held page makes the document, its line addresses, search, shelf and counts behave as row 16 says; release restores them; `hold-check` reports a page still served.
- [ ] 4.3 Withdrawal record and copy job: a whole document (objects and `passages` deleted, the `copies` row kept, emptied, at the withdrawal revision), an interior page (r2 copy written from the row's blobs with digests checked, `passages` replaced, excerpt recomputed, older object deleted), a wrong digest (`copy digest`, nothing visible), an interrupted tick retried, the latest-revision-only rule (an r1 copy is never shown after a withdrawal row exists), a revision-1 job finishing after the withdrawal writes nothing, a whole withdrawal's `copies` row stays text-free so row 16's cursor never recopies it, and a late revision-1 job deletes the `r1.json` it wrote.
- [ ] 4.4 Document states 1a and 1b of D-8 before row 16's held row: exact words, hidden parts, record closed with its history and Proof, the withdrawn page's banner, labelled blank sheet and text-free thumbnail, "View nightly manifest" once stamped, the verification steps at the withdrawal commit, `withdrawnOnly` false for a document with no withdrawal and for a newly held page (search, facets, cards, citations, sibling scans and totals), settled-line rows dropped, no withdrawn wording anywhere in the response; another held page still 404; line addresses redirect; the file page row; failed withdrawal read shows the gap and no text.
- [ ] 4.5 Counts: `documents_finished` and `documents_known` (global and per collection) count a document with only withdrawn held pages once and drop a whole withdrawal; stale and failed totals unchanged.
- [ ] 4.6 Proof: `stampState` for a page withdrawal uses the new files only (pending nightly, pending Bitcoin, stamped); a whole withdrawal's night by `file_yaml_sha256` (pending, waiting for Bitcoin, "View nightly manifest", "This removal is recorded in the archive change. It has no separate nightly entry." when a later night lists another digest, failed read); Revision, Commit and Pull request from the withdrawal.
- [x] 4.7 `file.yaml` writer: a later sibling publication writes `withdrawn` and the full `withdrawals` list; a held, not withdrawn, page stays `held`.
- [x] 4.8 `scripts/withdraw-test.ts`: `preview` output; `prepare` refuses without the hold, with a stale `--expect` ("Revision changed. Preview again.") and with an open sibling publication; builds the exact commit for a whole document and for an interior page from a fixture archive; is repeatable; `finish` refuses an unmerged or different head, writes the row once, deletes the scans and the ZIPs with stale `rights`, prints "Withdrawal verified" or "Withdrawal incomplete. Material remains withheld." with "— Could not check {copy}."; `scan` compares each digest. The ZIP part (stale `rights`) waits for part 2.
- [ ] 4.9 Report contacts: the dialog's words, mail link (subject and reference only), selectable rows, copy script hidden without scripts; the line-tool icon only on shown scans; the record contacts in every state with a record; the Archive band; Review's menu item only with a shown scan and absent for holder-link and unavailable scans; Profile and Team mail links; no request is made and nothing is stored when the dialog opens.
- [ ] 4.10 Export: request, claim, overlapping ticks, stale claim retaken, ZIP contents allow-listed (each file and field of D-9, and a fixture holding every forbidden value is absent from the bytes), receipts recomputed from the included files, several receipts per document, a cut's receipt id, held and withdrawn text not included, a ZIP prepared during a hold of a document carries none of its published text, a repeated `finish` keeps a ZIP prepared after the withdrawal, an account with no work, failed read gives `failed` and no object, expiry deletes the object, download by another person is 404, download after a withdrawal shows the expired line, a ZIP prepared after a page withdrawal is served, a replaced ZIP's object deleted, a stale preparation finishing after its claim was retaken or its account deleted deletes its object, the event cutoff, one `sent/` file per receipt, "Not yet published" before a digest, the Account block's states and receipt cells, headers.
- [ ] 4.11 Deletion form, JavaScript off, through a real browser: open the disclosure, wrong handle, founder with members (and its failed read), valid handle, the sent state only after the binding accepts, no `EMAIL` binding and a failing send ("We could not send the confirmation email. Try again."), resend inside 60 s sends nothing, resend after replaces the link.
- [ ] 4.12 Confirmation: link GET sets the cookie and redirects with `no-referrer`, changes no row (prefetch), expired, used and replaced links, the clean page with `same-origin`, another signed-in person, signed out allowed, email changed since the link, cancel voids the link, `postGuards` with a real `Origin`, a null and a foreign `Origin` refused, the final POST deletes once, a repeat after a lost response shows "Account deleted.", a founder race refused at the final POST, two tabs with two links (the first tab's post refused), two accounts in one browser, a deletion with no work, sessions ended and the header signed out.
- [ ] 4.13 Deletion inventory: before and after rows for `people`, `sessions`, `sign_in_links`, `pending_sign_ups`, `agents` (names cleared, state `removed`, key hashes kept, a used key answers `removed`), `pairings` (every state of the person's and their agents' rows deleted; an unclaimed waiting row left to the day cleanup), `deletion_links`, `account_exports`, rows 20 and 21 fields, `github_credit`; one new `account`/`deleted` event with earlier events and the ledger unchanged, the used link row kept without its email until the minute job removes it after a day, a hold released later in its month; profile and cards 404; credits "former volunteer". Run every existing deletion caller suite (`test/{event-log,accounts,sign-in,agent-pairing,agent-keys,rankings}.test.ts`).
- [ ] 4.14 Terms version 3: an account on version 2 accepts once at its next sign-in; a stale sign-up form re-renders with version 3; the Privacy text matches.
- [x] 4.15 Tracking route audit (`test/tracking.test.ts`): `/account` and every path under it load no measurement; `/removal-requests` is eligible.

## 5. Schema and records

- [ ] 5.1 Migration: `withdrawals`, `deletion_links`, `account_exports`, index `events_person ON events(person, id)`; applied to the staging database by the integrator after review (P155 "252a").
- [ ] 5.2 `src/desk/publication.ts` `file.yaml` marks (D-5); `src/desk/stamps.ts` latest revision and the whole-withdrawal night (D-8); `src/desk/totals.ts` and row 23's per-collection fields (D-8).

## 6. Pages and routes

- [ ] 6.1 `/removal-requests` (D-2), `removals.css`, `report.js`, `ReportDialog` and its six places (D-13).
- [ ] 6.2 Row 16 states 1a and 1b, the file page row, line redirects, copy job claim (D-7, D-8).
- [ ] 6.3 Account blocks, export routes and job, deletion routes, email, `sa_delete` lifetime, `deleteAccount` additions (D-9 to D-11).
- [ ] 6.4 Terms, Privacy, Account caption and About words (D-12); `TERMS_VERSION` in the same commit.

## 7. Operator

- [ ] 7.1 `scripts/withdraw.ts` (D-6) and `docs/withdrawals.md`: holds, withdrawals, the gates of "Why bad-faith reports cannot remove work", the report checks Fred runs with the fixed prompt, the models and the third model (D-3), the reply texts (with Departure 1's as approved), restore (D-11), measured timings.

## 8. Docs and instruction files

- [x] 8.1 `CLAUDE.md` and `AGENTS.md` (identical): rows in "Where things live" for `src/removals/`, `scripts/withdraw.ts`, `docs/withdrawals.md`, the tests; the "State" paragraph.
- [ ] 8.2 `README.md` and `docs/decisions.md`: the withdrawal model (hold, commit, mark), reports by email, export and deletion.
- [ ] 8.3 Invariant 6 names deletion links beside sign-in links, and Workers Logs exclude `/account/delete/link/`.

## 9. Owner steps and launch

- [ ] 9.1 **Fred** adds `"send_email": [{ "name": "EMAIL" }]` to `env.production` in `wrangler.jsonc` (the builder prepares the line in the pull request), deploys production by hand and checks on a controlled production account that a deletion email arrives and the final confirmation deletes, before Brazil opens. Cost approved (289.3a): sends above the 3,000 included at $0.35 per 1,000, about $0.035 a month for 100 more [estimated: `docs/sign-in-delivery.md`]. The same binding turns on email sign-in in production.
- [ ] 9.2 Staging run (owed after the deploy): with invented cases and isolated accounts, a removal request to the inbox, a hold, an interior-page and a whole-document withdrawal through `withdraw.ts` on `archive-staging`, the copies checked, a scan report through `withdraw.ts scan`, a profile report checked by Fred with the runbook's fixed prompt on two models, a ZIP prepared and downloaded, a deletion with JavaScript off and an old key refused; timings, bytes and quota recorded in `docs/withdrawals.md` without personal data; the runbook handed to row 29.
- [ ] 9.3 Fred takes D-7's and D-11's kept-copy tables to the launch Terms review (decision 208, Q6a) and holds the opening if unresolved.
- [ ] 9.4 Performance: Lighthouse mobile on staging for every page listed in `design.md` → Performance, with and without scripts, both themes, keyboard and phone width; every page within the budget before the pull request.

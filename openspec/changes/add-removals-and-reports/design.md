## Context

Row 27 builds the four approved drawings of `13-design/round4-row27/` (`removal-requests.html`, `document-removal.html`, `account-data.html`, `delete-confirm.html`; "the mockups"), answered by Fred on 2026-12-04 (P183 "289.1a 289.2a 289.3a 289.4a"). Planning sources: `12-plan/27-prompt-add-removals-and-reports.md` ("the prompt") and its pages file `14-panel/prompts/review-fixes/orch-prompts-a.pages-27.md` ("the pages file"), with the mockup report `14-panel/prompts/review-fixes/mock27.out.md`. Facts were read on `main` at `15c9ad5` (rows 01 to 14, 17, 19, 22, 24, 25, 26, 33, the Review page M-15 and its line-speed fix) and on the approved, unbuilt designs of row 16 (`origin/feat/add-archive-and-document-pages` `9006a5d`, approved P216), row 20 (`add-teams`), row 21 (`add-profiles-and-badges`), `add-github-credit` and `automate-archive-merge` (approved P207). Where the prompt and the code differ, the code wins and the difference is an assumption (A-n). Where the pages file's words and the mockups' differ, the mockups' win.

| Fact | Where | Consequence here |
| --- | --- | --- |
| The footer links "Removal requests" (`/removal-requests`, shared 404 today); About's `#private` says "Fred decides under a short published rule. When he grants a request, he withdraws the text …" and `#contact` links the subject "Removal request". | `src/design/shell.tsx:20,104`, `src/pages/about.tsx:139,164` | D-2, D-12. |
| `deleteAccount(db, {person, at})` writes `account`/`deleted` with key `delete:<person>` and the effective team, deletes the person's sign-in links, pending sign-ups and sessions, and clears handle, email, GitHub id and display name; `write()` returns the first receipt on a retry. Callers: tests only. | `src/desk/people.ts`, `src/desk/write.ts` | D-11 adds to that batch. |
| `agentByKey` answers `removed` for an agent whose owner has `deleted_at`, key hash kept. Pairings hold `link_hash`, `claim_hash`, `agent`, `name`, model fields, `person`; waiting rows older than a day are deleted on a later pairing request. | `src/agents/keys.ts`, `migrations/0004_agent_pairing.sql`, `src/agents/pairing.ts` | D-11. |
| Sign-in link: token hashed in `sign_in_links`, 900 s, `GET /l/:token` sets `sa_link` and 303s to a clean confirm page; the POST consumes the row with a guarded `UPDATE … RETURNING`. `postGuards` = no-store headers + an `Origin` equal to the request's origin. Cookies `__Host-`, `HttpOnly`, `Secure`, `SameSite=Lax`, lifetimes in `session.ts`. Mail via the `EMAIL` binding, from `sign-in@stillalone.org`; a failed send deletes the link and says so. | `src/accounts/routes.tsx:15-30,133-262`, `src/accounts/session.ts:18-30` | D-10 copies the pattern. |
| `send_email` `EMAIL` exists only in `env.staging`; production has none, so no email of any kind leaves production today. 3,000 sends a month included, $0.35 per 1,000 above. | `wrangler.jsonc`, `docs/sign-in-delivery.md:22,66` | Task 9.1 (owner step). |
| Events: 13 kinds, `UNIQUE (kind, idem_key)`, triggers refuse update, delete and replace. Readings: E1 `lease`/`submitted` with `detail.pages` = page → SHA-256 of the page text, object `attempts/<lease>-<hash>.json`; translations: E1 `submitted` with the receipt `SHA-256(JSON.stringify([text, question ?? null]))`; cuts: E2 `work`/`cutting`, key `cut:<lease>`, `detail.documents` ranges, no hash; decisions: E5 `decision` (`line_settled`, `passage_decided`). The only index on `events.person` is partial (`kind = 'decision'`). | `migrations/0001_desk.sql`, `0008`; `src/desk/leases.ts:484-491`, `src/desk/translation.ts:381`, `src/desk/cutting.ts:133-140`, `src/desk/reading.ts:164` | D-9. |
| `units.text_use` (`publish`, `held`) and `scan_use` (`shown`, `holder_link`, `none`) come from the index page lists, which only Fred's merge changes; the sync applies them within a minute. Row 16 shows any document with a held page as the shared 404 and leaves it out of every count, the shelf and search (its D-4, D-5). | `stillaloneorg/index` README "Page lists", "Approval and recovery"; `src/registry/sync.ts:113-121`; row 16 D-5 | D-4 needs no new code for a hold. |
| `file.yaml` lists each page of the holder file with its `text` permission and the `cut` ranges; the archive verifier requires every page of a document's range to read `text: publish`, the audit's pages to equal that range, and checks the files of every document a pull request touches. | `src/desk/publication.ts:133-137`; `stillaloneorg/archive` `scripts/verify.ts:63-87` | D-5: one narrow verifier rule. |
| `publicationState` and `stampState` read only the E6 keyed `publication:<document>:1`; row 14 D-7 hands later revisions to "the row that builds corrections". `stampState` matches `file.yaml` by path from the document's first stamped night on. | `src/desk/publication.ts:668-698`, `src/desk/stamps.ts:176-214` | D-8 extends both to a withdrawal revision. |
| Row 16: copy job writes `published/<document>/r1.json` in `SCANS`, `passages` (FTS) and a `copies` row (`document`, `revision`, excerpt); readers need `state = 'ready'`. Its D-17 hands row 27 "a withdrawn check in the copy job's claim" and the deletion of the three. Its "Something wrong or private?" band is the heading, the first sentence and "Write to firstcontact@stillalone.org." (its departure 8). | row 16 D-3, D-6, D-17, departure 8 | D-7, D-13. |
| Row 20 adds `foundedTeamWithMembers(db, person)` and, inside `deleteAccount`, the founder guard (named error `founder_with_members`), the sole founder's team closure and the team field clearing. Row 21 owns `GET /account` (its Account part: email "Private. Used for your sign-in link and nothing else.", sign-in methods) and clears `line`, `links` in `deleteAccount`; it has "no Download everything or Delete my account until row 27". `add-github-credit` clears `github_credit` there and raises `TERMS_VERSION` to `"2"`. | rows 20 D-9, 21 D-9, `add-github-credit` D-7, D-9 | D-9, D-10, D-12. |
| Review's menu leaves out "Report a problem with this scan" "until their rows add them" (M-15 answer 6a); its scan frame says "The scan for this page is unavailable." or "This page's scan is on the holder's site." | `openspec/changes/match-review-mockup/proposal.md:28,62`, `src/desk/review.tsx:305-318` | D-13. |
| Measurement is off under `/l` and `/pair` only; `/account` is an eligible page. | `src/tracking/consent.tsx:6-9` | D-10 adds the deletion and export paths. |
| Document pull requests are merged by the publication job itself once the archive's verifier passes, only for the pull requests it opened (`publications` rows). | `automate-archive-merge` design | D-5: Fred merges each withdrawal pull request. |

## Goals / Non-Goals

Goals: the four drawings built as drawn, with the answers Fred chose; a removal request needs only email; a granted withdrawal leaves no current copy of the material on the site or in the current archive files, marks the change at its address, and never rewrites history; a person can report a profile, a team name or a scan by email; an owner can download what they contributed and delete their account with JavaScript off; agents check reports before any person (P184); one source per count and a failed read shown as a gap (invariant 2); within the performance budget (P21).

Non-goals: line disputes, "Report a problem" for text and any award (row 18); a report form, a stored list of reports, a central list of removals, a hold notice (answers Q1a, Q5a, Q4a); line-level withdrawal (Question 2); discussion notes (decision 203); sanctions; rewriting Git history (decision 210); a legal determination (decision 208, answer Q6a); the production email binding itself (Fred, task 9.1).

## Decisions

### D-1. Routes and files

| Route | Who | Page or action |
| --- | --- | --- |
| `GET /removal-requests` | anyone | the rule page (D-2) |
| `POST /account/export` | signed-in owner, `postGuards` | asks for a download (D-9) |
| `GET /account/export` | signed-in owner | the prepared ZIP, as an attachment (D-9) |
| `POST /account/delete` | signed-in owner, `postGuards` | checks the typed handle and sends the link (D-10) |
| `GET /account/delete/link/:token` | anyone holding the link | sets `sa_delete`, 303 to the confirmation page |
| `GET /account/delete/confirm` | anyone holding `sa_delete` | the clean confirmation page (delete-confirm A) |
| `POST /account/delete/confirm` | holder of `sa_delete`, `postGuards` | `action=delete` deletes; `action=cancel` voids the link |

- Code in `src/removals/`, mounted in one `// row 27` block of `src/index.tsx`; the export job in the minute case beside the other jobs. Styles in `public/assets/removals/v1/removals.css`; the report dialog's copy buttons in `public/assets/removals/v1/report.js` (D-13); both immutable for a year. Account routes sit beside row 21's `GET /account` and render its Account part.
- Caching: `/removal-requests` sets `private, no-cache`, as every row 16 route does, so no shared cache keeps a signed-in header. Every account route is `no-store` (postGuards' `headers` or the route itself).
- Measurement (row 33): `/account/delete` and `/account/export` join `/l` and `/pair` in `underneath`, so no measurement tag loads there and no recording can see a typed handle or a link. `/removal-requests` stays eligible.
- Logs (invariant 6): `/account/delete/link/` joins the paths Workers Logs exclude, and the invariant's text names deletion links beside sign-in links (task 8.3).

### D-2. The rule page (rule layout A, 289.1a)

Built as `removal-requests.html` layout A draws it, in the shell with no menu item current, with About's components (`.blk`, `.two`, `.prose`, `.obj` card, `.instr`, `.vsteps`):

- "Removal requests" and the three lines, word for word: "We publish files as their holders released them, with the holders’ redactions. If you are named in a file or hold rights to material in it, you can ask for its removal." / "Send the document or page address and what you want removed. The founder replies within 7 days and checks the privacy or rights issue against the holder’s release before deciding." / "When a request is granted, we withdraw the material from this site and the current archive files and mark the change in public. Earlier downloads and clones may persist." Then "Git history is rewritten only in exceptional cases after legal review." and "Terms and privacy" (`/terms`). The 7 days is decision 213 [measured: `08-brainstorm/decisions-2026-11-28.md`].
- The card: "Write a removal request", "Email firstcontact@stillalone.org with the subject ‘Removal request’." (the address a `mailto:` link with that subject), the primary button "Write a removal request" (the same link), two selectable rows "firstcontact@stillalone.org" and "Removal request" each with a copy button (accessible names "Email address", "Subject", "Copy"), "Include the address or identifier. You do not need to send us a copy of the material." and "For example, br-an/ARX.0.0.184 · d003 · p007". The example is fixed text; no live value is read.
- "What happens next", "Replies go only to the requester." and the four steps with their quoted replies as drawn ("Received", "Under review", "Granted", "Done").
- Not built: the sample card "History at each address" (the mockup report's suggestion 6, chosen by 289.1a: the third line already says it), layout B's list (Q5a), the review bar and "Mockup · sample data".
- No database or R2 read: the page is static HTML. Without scripts the copy buttons are hidden and the rows stay selectable.

### D-3. Reports, checked by agents first (Q1a, P184)

Intake is the existing inbox: a report arrives at firstcontact@stillalone.org with the subject "Scan problem", "Profile report" or "Team name report" and the safe reference in the body (D-13). Nothing is stored on the site, so nobody can read a list of complaints (R028's concern). The steps, written as the runbook `docs/withdrawals.md` → "Reports":

1. **Receipt.** Fred forwards the reference (never the reporter's address or words beyond the claim) to the check and replies "We received your report about {reference}. We will check it and reply." (Departure 1).
2. **Check, agents first** (Question 1 asks who runs them; the default is (a)):
   - *Scan*: `node scripts/withdraw.ts scan <env> <page>` compares, with no model, the served original's SHA-256 with the page list's `sha256` and the R2 object's metadata, the page and small copies (row 16 D-8) with their columns, and, when the holder's file is reachable, the holder file's SHA-256 with `file_sha256`. All equal: the scan is the holder's release, and the result is "No change was made. The scan matches the holder's copy." A difference names the copy that differs; the correction is the loader run for that page (`scripts/load-scans.ts`), which the operator already uses.
   - *Profile field or team name*: the packet is the public value and the public rule it may break (the Terms; row 20's team-name rule); never the reporter. Two top-tier agents of different families answer "breaks the rule", "does not" or "cannot tell", with a reason. Agree → that is the result. Disagree or "cannot tell" → a third top-tier agent of a third family decides (P193 "302.1a": Fable, Opus or Astra level; P194's rule: it settles when it agrees with one of the two). A person (Fred or a volunteer reviewer, decision 189) decides only when the third agent cannot tell or disagrees with both.
3. **Apply.** An accepted profile edit or team rename changes another person's account, which the Terms make the operator's act, so Fred applies it with one narrow operator step written in the runbook (a `wrangler d1 execute` on the one field, row 21's `line`/`links`/`display_name` or row 20's team name); a team id that itself offends is replaced by a new id with memberships and credit kept, and the old address answers the shared 404 with no redirect (decided in the prompt). No reviewer and no agent gets edit rights, and nobody signs in as the person.
4. **Result check**: the command reads the live field back (`withdraw.ts scan` again for a scan). Fred replies with the result ("Your report was resolved. {safe description}." or "We checked your report. No change was made. {reason}. You can reply with more information.").

No points, award or sanction for a report or for the reported person. A report about private material is answered with the rule page; a report about a reading or translation with the document (row 18).

### D-4. Holds (Q4a)

Receipt of a request changes nothing. Only Fred orders protection (decision 189): he merges an index pull request that sets the affected pages to `text: held` and `scan: none`, and the sync applies it within a minute; every row 16 page then answers the shared 404 for the document, the file page shows "Held back: rights not cleared", and search, the shelf, the excerpts, the citation example and every count leave it out (row 16 D-4, D-5), and the desk stops offering its pages (reads require `text_use = 'publish'`). `withdraw.ts preview` prints the exact page-list edit, and `withdraw.ts hold-check` reads `units.text_use` and `scan_use` back for those pages before anyone says the material is protected. A hold is released by the opposite index change. No case detail enters Git, D1 or a log: Fred's dated instruction lives in his mail thread (Q4: a case hold and an ordinary restriction look the same to visitors).

### D-5. A withdrawal in the archive

A granted request is carried out by a later commit in the environment's archive (row 13 D-10), never by rewriting history (decision 210):

- **Whole document**: the commit deletes `dNNN.md`, `dNNN.en.md`, both raw files and `dNNN.audit.json`.
- **Pages of a document** (scope "Whole page"): the commit rewrites the document's files without those pages: the text and English without the pages' lines and blocks (an English block that spans a withdrawn page goes with it), the raw files without the pages' readings, and the audit without those pages, their choices and their blocks, with `"revision": N`. Every byte of what stays comes from the published revision; nothing is re-read or re-decided.
- **The mark in `file.yaml`**: the withdrawn pages' `text` becomes `withdrawn`, and a list `withdrawals: [{document, pages, date, revision}]` grows by one entry (`pages` lists every page for a whole document; `date` is the UTC day; `revision` is the document's new revision, `2` for its first withdrawal). Marks are never removed. `file.yaml` holds no text, so the mark is safe to publish.
- **The verifier rule** (one pull request to each archive, landed first, task 3.1): a page whose `text` is `withdrawn` is left out of its range check and must be absent from the audit, the text and the English; a document whose every page is listed in `withdrawals` must have none of its files; everything else is checked as today. The archive README describes the mark.
- **The site keeps the mark**: when a later sibling document of the same holder file is published, `src/desk/publication.ts` writes `file.yaml` with `withdrawn` for every page covered by a verified withdrawal and the full `withdrawals` list (read from D-7's table), so a later publication never erases a mark. A held page that is not withdrawn keeps `held`.
- Fred merges each withdrawal pull request himself: the publication job merges only the pull requests it opened, and a removal is his decision.

### D-6. The operator command `scripts/withdraw.ts`

Node, no web route, modelled on `scripts/pool.ts` (`wrangler d1 execute --remote`, fixed environments, a retry key). Fred's own `gh` and `git` do the archive work. Subcommands:

| Subcommand | Does | Prints |
| --- | --- | --- |
| `preview <env> <document> [--pages pNNN,…]` | reads the document's units, its publication, the archive head's `file.yaml` and documents, open `publications` rows of the same holder file, the copies, scans and prepared ZIPs touching it | "Preview withdrawal", "Environment", "Document or page", "Current revision" (with the head `file.yaml` SHA-256 to pass as `--expect`), "Affected copies", the page-list edit for the hold, and the siblings sharing `file.yaml` |
| `hold-check <env> <document> [--pages …]` | reads `text_use`/`scan_use` back | "Material withheld" or the first page still served |
| `prepare <env> <document> [--pages …] --expect <sha256>` | refuses unless the hold is applied, the head `file.yaml` digest equals `--expect` ("Revision changed. Preview again.") and no publication pull request of the same holder file is open; builds the commit of D-5 in a temporary clone, `git commit -s`, pushes `withdraw/<document>-r<N>` and opens the pull request | "Awaiting approval" and the pull request |
| `finish <env> <document> --pr <n>` | requires the pull request merged into `main` with the branch head it pushed; reads the landed tree; checks the deletions, each surviving file's SHA-256, the mark and the hold; writes D-7's row; deletes the withdrawn pages' scan objects (original, page and small copies) and any prepared ZIP that lists the document (D-9); then checks every controlled copy (D-7) | "Checking current files", then "Withdrawal verified" or "Withdrawal incomplete. Material remains withheld." with "— Could not check {copy}." per copy |
| `scan <env> <page>` | D-3's byte check | each digest compared |

Every step is safe to repeat: `prepare` reuses its branch and pull request when they exist with the same tree; `finish` writes its row with `INSERT … ON CONFLICT DO NOTHING` and compares; a failed read stops with the hold in place (fail closed). Tests: `node --test scripts/withdraw-test.ts` with a local fake archive and a fake `wrangler`, as `scripts/pool-test.ts` does.

### D-7. The withdrawal record on the site, and every copy

**Table `withdrawals`** (this row's migration): `document`, `revision`, `scope` (`document` or `pages`), `pages` (JSON list of page ids), `at` (the merge time), `commit` (the merge commit), `pr`, `files` (JSON `{path: {blob, sha256}}` of the surviving document files; `{}` for a whole document), `file_yaml_sha256`, `applied_at` (set by the copy job), primary key `(document, revision)`. Only `finish` writes it, only after the landed checks, so a row means a verified withdrawal; Git holds the mark and the bytes (invariant 1). Not an event: nothing is paid or counted by it, and the record that proves it is the archive commit. Not in the nightly export (derived from Git).

**Row 16's copy job** (its D-17): its claim also picks `withdrawals` rows with `applied_at IS NULL`, oldest first, one per tick. Whole document: delete `published/<document>/r*.json`, the document's `passages` and its `copies` rows. Pages: read each blob of `files` at the row's commit, check its SHA-256 (a difference stops with `copy digest`, as row 16 does), write `published/<document>/r<revision>.json`, replace the document's `passages` and `copies` row (excerpt recomputed) in one batch, then delete older revision objects. Then `applied_at`. A reader uses only the copy of the document's latest revision (`max(revision)` of E6 r1 and its `withdrawals` rows); a missing or older copy shows row 16's "— Published text unavailable.", never the earlier text.

**Every controlled copy** (row 13 D-10 and row 16 D-17), and what `finish` checks:

| Copy | After a withdrawal |
| --- | --- |
| Archive head of the environment: document files, `file.yaml` | removed or rewritten by the commit; checked from the landed tree |
| Open publication pull requests of the same holder file | refused by `prepare` while open; a later one carries the mark (D-5) |
| `SCANS` `published/<document>/r*.json`, `passages`, `copies` | deleted or replaced by the copy job; `finish` checks |
| `SCANS` scans of withdrawn pages (`scans/<page>`, `.page`, `.small`) | deleted by `finish`; the hold already stops serving them |
| Prepared ZIPs listing the document (D-9) | deleted by `finish`; a download rechecks rights anyway |
| `pool/` seed sets (P96) | `finish` lists sets that hold the pages; the operator re-seeds them with `pool.ts seed`, which skips held pages [assumption A-4] |
| Review offers, publication, cutting | stopped by the hold (`text_use = 'held'`) |
| `SCANS` `attempts/` and `english/` objects; E5 typed text in `events` (append-only, invariant 12); nightly exports (`exports/`, 30 days); D1 Time Travel (30 days) | kept private and never served while the hold stands; stated on the rule page and the deletion warning as copies that may persist; listed for the launch Terms review (answer Q6a) [accepted] |
| Git history, closed pull requests, downloads, clones | not controlled: "Earlier downloads and clones may persist." |

A protected address stays protected through every failure: the hold is applied before `prepare` runs and is never lifted by a withdrawal.

### D-8. What a visitor sees at a withdrawn address (Withdrawn A, 289.1a)

Row 16's Document state order (its D-5) gains two rows before its row 2 ("any unit held → 404"):

| Order | Condition | Shown |
| --- | --- | --- |
| 1a | a `withdrawals` row of scope `document` | as drawn in Withdrawn A: the status chip "Removed on request"; the banner "Removed on request", "This document was withdrawn on {date} UTC. Earlier downloads and clones may persist.", "Revision r{N}" and "View change history" (to `#record`); scan, tags, text tools and discussion hidden; the record disclosure closed, its summary "Removed on request · Revision r{N}", holding "Change history" (one entry per withdrawal: "{date} UTC · {document address} · Whole document · Revision r{N} · Removed on request"), "Proof" (Revision "r{N} · {date}", Commit linked "on GitHub", Pull request, Bitcoin per D-8 below) and the two contacts (D-13) |
| 1b | every held page of the document is covered by a scope-`pages` row | the document as published, from the latest revision's copy, with: the status line's "A page was withdrawn on {date} UTC." (the latest page withdrawal); in place of each withdrawn page, the banner "Removed on request", "This page was withdrawn on {date} UTC." and "View change history"; its scan and thumbnail as the drawn blank sheet labelled "Removed on request" and "{page} · {date} UTC"; its rows left out of "Lines settled by a person"; Proof at the latest revision; "Change history" entries "{date} UTC · {document address} · {page} · Whole page · Revision r{N} · Removed on request" |

Any other held page still gives the shared 404 (a hold, D-4). Nothing of the withdrawn wording, image, diff, line count or a link to the earlier revision is shown anywhere; "View change history" opens the record on the page itself. The Commit link names the withdrawal commit, which shows deletions in GitHub's own view: that view is GitHub's, as for any commit, and the material stays in earlier commits (stated on the rule page).

- **Line addresses** of a withdrawn page redirect to the document's `#pNNN-l1` (the banner); of a whole withdrawn document, to its address.
- **File page** (row 16): a whole withdrawn document's row reads "Removed on request" in the State column, linked, with "—" for Documents and Pages; a document with page withdrawals reads as published.
- **Counts**: `documents_finished` and `documents_known` (row 16 D-4, `src/desk/totals.ts`, and row 23's per-collection fields) count a document with held pages only when every held page is covered by a scope-`pages` withdrawal, so a surviving document counts once and a whole withdrawal leaves every count; page counts already leave out held pages.
- **Search, shelf, cards, citation example**: they read only ready copies (row 16), which the copy job replaces or deletes.
- **Proof of the withdrawal** (pages file words): `stampState` reads the files of the latest scope-`pages` revision (its `files`, since its `at`) instead of the E6's, with row 14's matching unchanged, so new bytes never borrow the old revision's stamp. For a whole document, the proof is the night whose mirrored manifest lists the holder file's `file.yaml` with `file_yaml_sha256`: "View nightly manifest" (to that night's `proofs/<night>/manifest.txt`) once that night is confirmed; "Waiting for the nightly stamp since {time} UTC." before any night lists it; "Waiting for Bitcoin since {time} UTC." while its night waits; "This removal is recorded in the archive change. It has no separate nightly entry." when a later night lists that `file.yaml` with another digest (a sibling changed it the same day); "— Stamp unavailable." on a failed read. `publicationState` keeps answering for revision 1; the Document page takes Revision, Commit and Pull request from the latest withdrawal row when there is one. The old proof still proves the old bytes.
- **Failed reads**: "— Document status unavailable." / "— Change history unavailable." (pages file), and nothing of the text is shown while the withdrawal read fails.
- **Awards stay**: no ledger row changes (historical awards stand, invariant 13).

### D-9. Download everything I contributed (Q2a, prepared as drawn)

- **Table `account_exports`** (one row per person): `person`, `state` (`requested`, `preparing`, `ready`, `failed`, `expired`), `requested_at`, `claimed_at`, `ready_at`, `object` (private R2 key), `bytes`, `documents` (JSON list of document ids included).
- **Ask**: `POST /account/export` upserts the row as `requested` (a ready file is replaced; a request already waiting is kept). **Prepare**: the minute job claims up to 2 rows [design value] (`requested`, or `preparing` claimed more than 10 minutes ago), builds the ZIP and writes it to `EXPORTS` at `exports/accounts/<random 16 bytes>/<handle>-contributions-<YYYY-MM-DD>.zip` (the bucket's 30-day rule on `exports/` is a backstop, decision 10), sets `ready`, `bytes` and `ready_at`. A failed read anywhere sets `failed` and writes no object, so a ZIP is complete or absent. **Expire**: 7 days after `ready_at` [as drawn: 2026-12-04 → 2026-12-11], the job deletes the object and sets `expired`. **Download**: `GET /account/export` streams the object when the row is the signed-in person's, `ready`, not expired, and none of its `documents` now has a held page not covered by a scope-`pages` withdrawal; otherwise the Account part shows "This download is no longer available. Prepare a new copy." `Content-Disposition: attachment`, `private, no-store`.
- **The ZIP** (fields allow-listed; a ZIP writer `fflate`, pinned, the Worker's only new package):
  - `README.txt`: what each file holds and how to recompute a receipt (SHA-256 of the page text as sent; for a passage, of `JSON.stringify([text, question ?? null])`), and that receipts before row 09 have none.
  - `account.json`: handle, display name, one line and links (row 21), email, joined, Terms version and acceptance time, sign-in methods, GitHub credit on or off, current team and booking (row 20), project or not, and each session's device text, created and last seen (no token or hash).
  - `agents.json`: each own agent's name, family, model, effort, tool, state, held, created and last call (no key or key hash).
  - `points.json`: the person's ledger rows: month, work, collection, unit, points, status, team.
  - `receipts.csv`: one row per receipt: time (UTC), what (the drawn labels: "Pages read (agents)", "Passages translated", "Translations checked", "Files divided into documents", "Lines settled", "English questions settled"), document, page / passage / range / line, the own agent's name, `recorded_sha256` (from the event; empty when none was recorded), `receipt` (the event id for a cut), `file` (path in the ZIP or empty) and `file_sha256` (computed at export for that file). Several receipts per document are each a row.
  - `documents/<document id with / as _>/`: `published.md` and `published.en.md` from the latest ready copy of a published document; `sent/<page>.txt` and `sent/<passage>.json`, the own submitted readings and translations from their `attempts/` objects, for pages not held. A held or withdrawn page's text is never included.
  - Never: another person's private data, the other reading of a page the owner's agent read first or second, seed or `pool/` data, keys or key hashes, session or link tokens or hashes, cookies, pairing or sign-in links, private object paths, case mail.
- **Reads**: the person's events through a new index `events_person ON events(person, id)` (this row's migration; the existing index covers decisions only); attempt objects by the keys their events name; copies by document. A heavy trial: 1,000 receipts and 100 documents, about 13 MB before compression [estimated: the prompt's trial, 1,000 × 5 KB + 100 × 80 KB].
- **The Account block, as drawn**: "Download everything I contributed" with the caption "Download your account details and every document you or your agents worked on. Each receipt shows what you sent and its hash when one was recorded."; the table "Document", "What you did" (with the page, passage or range in small mono), "Receipt": the six newest receipts and "{shown} of {count} receipts shown · the file has all {count}". Receipt cell: "Not included: text withheld" for a held page; else "Submitted SHA-256: {first 8 hex}…{last 4 hex}" when a hash was recorded; "Receipt {event id} · No hash recorded for this cut." for a cut; "No submitted hash recorded" for a decision of a published document; "Not yet published" for a decision of a document not yet published. No work: "No contributions yet. You can still download your account details." States as drawn: "Download everything" (a form posting `/account/export`); "Download requested." with a disabled "Preparing…", "Check progress" (a link to `/account#account`) and the indeterminate bar (still under reduced motion); "Archive ready", "Ready: {file name} · {size}" linking `/account/export`, "Available until {time} UTC"; the expired line; "— Contribution list unavailable. Try again."; "We could not prepare your download. Try again." with "Try again". No script.

### D-10. Delete my account: the confirmation (confirmation A)

- **The form**, as drawn in the Account part: "Delete my account", "This cannot be undone.", "Removed" and "Kept" lists, then a native `<details>` with the summary button "Delete my account…" holding a `<form method="post" action="/account/delete">` named "Confirm deleting the account": the four warning paragraphs (D-11), "Terms and privacy", "Type your handle, {handle}, to confirm.", the field (`name="handle"`, `required`), the enabled submit "Delete my account" and "Cancel" (a `<button type="reset">` that, with the two-line script the mockup has, also closes the disclosure and returns focus to it; without scripts it clears the field).
- **`POST /account/delete`** (`postGuards`, `requirePerson`): a value other than the current handle (an `@` stripped, case kept as typed) re-renders the Account part with the disclosure open, the value kept, `aria-invalid` and "Enter your current handle to continue." under the field; then `foundedTeamWithMembers` (row 20): a team → "Pass the founder role or remove the other members first." and "Open team settings" (`/account/team`); its failed read → "— Team status unavailable. Try again.". Then, as sign-in does: a resend within 60 s re-shows the sent state without a new email; else a random 16-byte token, its SHA-256 inserted in `deletion_links` (`token_hash`, `person`, `email`, `created_at`, `used_at`), the person's older links deleted and rows older than a day purged in the same batch, and one email to `people.email`. Without `EMAIL` (production today) or on a failed send: the row is deleted and "We could not send the confirmation email. Try again." Only after the binding accepts the message: "Requested. We sent a link to your email; nothing is removed until you open it.", "Check your spam or junk folder." and "Send a new link" (the same form with the handle as a hidden field).
- **The email**, plain, no nudge (an instruction a person must follow, P140): from "Still Alone" `sign-in@stillalone.org` (the sender already in use), subject "Confirm account deletion", text "You asked to delete your Still Alone account. Open the link to review and confirm. It works once, for 15 minutes. If you did not ask for this, ignore this email.", the button or line "Review account deletion" and the link `https://<host>/account/delete/link/<token>`; an HTML twin as the sign-in email has.
- **`GET /account/delete/link/:token`**: `Referrer-Policy: no-referrer`, `no-store`; a live, unused row younger than 900 s → cookie `sa_delete` (`__Host-`, `HttpOnly`, `Secure`, `SameSite=Lax`, 900 s) and 303 to `/account/delete/confirm`; otherwise 303 to `/account/delete/confirm` with the cookie cleared. The GET changes no row, so a mail scanner's prefetch consumes nothing.
- **`GET /account/delete/confirm`**: `Referrer-Policy: same-origin`, `no-store`; no account subnav. A live row whose person is live and whose email still equals `people.email`: confirmation A ("Confirm account deletion", "This cannot be undone.", the Removed and Kept lists, the four paragraphs, "Terms and privacy", one form with "Delete my account" (`action=delete`) and "Cancel" (`action=cancel`)). Signed in as another person: "Open this link with the account that requested deletion." and "Home". Signed out is allowed: the link proves the email. Anything else: "This link is no longer valid." and "Home", which reveals no earlier outcome.
- **`POST /account/delete/confirm`** (`postGuards`; a missing or foreign `Origin` is refused as everywhere): `action=cancel` deletes the row, clears the cookie and shows "Deletion cancelled." with "Account" (to `/account`, which asks for sign-in when signed out). `action=delete`: one `write()` batch: `UPDATE deletion_links SET used_at = ? WHERE token_hash = ? AND used_at IS NULL AND created_at > ? - 900 RETURNING person` folded into the guard of the event insert, then D-11's statements. A refusal by row 20's founder guard → "Pass the founder role or remove the other members first." with "Open team settings". Success, also for an account with no work: clear `sa_session` and `sa_delete`, "Account deleted." with "Home", header signed out. A repeat from the same browser after a lost response finds the used row of a deleted person and shows "Account deleted."; any other used, expired or replaced link shows "This link is no longer valid.". An unknown database error: "We could not confirm whether deletion finished. Try again." with "Try again" (the retry reads the receipt first).

### D-11. What deletion removes and keeps (R003, R009, R010)

`deleteAccount` gains, in its one batch after rows 20, 21 and `add-github-credit` have added theirs: `UPDATE agents SET name = NULL, state = 'removed' WHERE owner = ?` (key hashes kept so a used key answers `removed`); `DELETE FROM pairings WHERE person = ?1 OR agent IN (SELECT id FROM agents WHERE owner = ?1)` (waiting, approved, denied and delivered rows, with their names and link and claim hashes); `DELETE FROM deletion_links WHERE person = ?`; and the person's `account_exports` row is set to `expired` with its object deleted by the export job's next tick (object first, then the row), so no ZIP outlives the account by more than a minute. Unclaimed waiting pairing rows have no owner; the existing cleanup removes them after a day.

| Kept | Why |
| --- | --- |
| `people` row: opaque id, `joined_at`, Terms version and time, `deleted_at`, `project`; the handle's reservation in `handles` | joins of events and ledger; the handle cannot be taken again (Terms) |
| `events` (all kinds, append-only, invariant 12), `ledger` (points and holds unchanged; a hold releases in its month as usual) | the record of accepted work; decision 177; "Deleting your account does not change your points or existing holds." |
| Agents rows (id, family, model, owner), with no name and state `removed` | joins of readings and audits |
| Private `attempts/` and `english/` objects, the seed's `pool/` readings, public raw readings, audits and commits | "Private work records, including readings and translations, remain."; Git credit as published |
| Nightly exports (30 days) and D1 Time Travel (30 days) holding the old fields | "Earlier private backups may contain your account details for up to 30 days." [measured: `docs/decisions.md` decision 10; `openspec/changes/add-event-log-and-records/design.md`] |

Live leases end at their normal lease end through the existing sweep, since the keys stop working at once ("Your agents’ unfinished jobs go back to the queue."). Open disputes continue (row 18). The profile and both cards answer 404 (row 21). Live credits on the site read "former volunteer" (row 13 D-4); no identity is derived from the reserved handle.

**The warning, as drawn** (Account and confirmation page): Removed: "Your profile page and card" (left out for a project account, with "Project accounts have no public profile." above the panel), "Your email address", "Your GitHub link and your agents' keys", "Your team membership". Kept: "Your past points stay with the team for the months you were in it.", "Past archive credits remain as published." Then: "The site shows ‘former volunteer’. Audit files already published with your handle keep it. With profile credit off, past commits keep your handle with a project no-reply address. If you chose GitHub profile credit, commits made with that setting keep credit linked to your GitHub profile, even after deletion." / "The link used to sign in with GitHub is removed from your account. Your handle cannot be used again." / "Your agents’ unfinished jobs go back to the queue. Deleting your account does not change your points or existing holds. Open disputes continue." / "Private work records, including readings and translations, remain. Earlier private backups may contain your account details for up to 30 days. Earlier downloads and clones may persist." Row 20's extra lines where they apply: "Your scheduled team change will be cancelled." and "Deleting your account will close {team}." (pages file).

**Restoring a backup** (`docs/withdrawals.md` → "Restore"): before any restored database serves people, every `account`/`deleted` event and every withdrawal recorded after the snapshot is re-applied from a source written after it (the live database's events, or the archive for withdrawals); if that source is incomplete, the restored site stays closed.

### D-12. Terms version 3 and About

- `src/accounts/terms.tsx`: the email line becomes "Your email address is private and is used to sign you in and to confirm deleting your account."; `TERMS_VERSION` goes from `"2"` (`add-github-credit`) to `"3"` in the same commit, so each account accepts once at its next sign-in (row 04's rule; a stale sign-up form re-renders with the new version). `src/pages/terms.tsx`'s Privacy text says the same. Row 21's Account caption becomes "Private. Used to sign you in and confirm account deletion." (as drawn). Fred takes the retention wording to the launch Terms review (decision 208, answer Q6a).
- `src/pages/about.tsx` `#private`: "Fred decides under a short published rule." becomes "The founder decides under a short published rule."; the rest of the live paragraph and `#contact` stay (as drawn in the review strip).

### D-13. Report and removal contacts (Q1a)

One component, `ReportDialog`, an HTML popover (as Review's menus, no script needed to open): "Report a scan problem", the reference when one is passed (mono), "Include the address and tell us what is wrong.", the primary button "Email firstcontact@stillalone.org" (`mailto:` with subject "Scan problem" and only the reference in the body), the selectable rows "firstcontact@stillalone.org" and "Scan problem" with copy buttons (`report.js`, about 400 bytes [estimated]; hidden without scripts), "For private material, use Removal requests." and "Cancel". Opening it records nothing and shows no toast or receipt.

| Place | Built as |
| --- | --- |
| Document record (row 16), every state that shows the record | the record ends with "Removal requests" and "Report a scan problem" (drawn) |
| Document line tools | a third icon "Report a scan problem" (accessible name "Report a scan problem with {page}/l{N}") on lines of pages whose scan is shown; with scripts the dialog's reference is that line's address, without scripts the document's |
| Archive band (row 16's departure 8) | after its heading and first sentence: "Removal requests", "Report a scan problem" and "For a reading or translation, see the document." (until row 18) |
| Review scan menu (M-15) | "Report a problem with this scan" in the "⋯" popover, only when the scan is shown (not for "This page's scan is on the holder's site." nor "The scan for this page is unavailable."); it opens the dialog with the page's reference; the line stays in place |
| Profile (row 21) | "Report this profile": `mailto:` subject "Profile report", body the profile address |
| Team page (row 20) | "Report this team name": `mailto:` subject "Team name report", body the team address |

### D-14. What does not change

No points, rate or award (`src/desk/accept.ts` untouched, invariant 13); no `agents.txt` change; no new secret, bucket or binding in staging; the production `EMAIL` binding is Fred's step (task 9.1). Colours only from tokens (invariant 10). Easter-egg names only where the list allows (invariant 11); this proposal names none.

## Agent-first (P184)

Fred's standing rule (P184, 2026-12-04): "it must be a strong rule for us that everything we do must be agent-first, human time will be super limited (if any) and the archives and work are huge, we must try to fix everything with agents even if it means having more runs, disputes that can only be settled by Fable/Astra level models, etc, this applies to everything in the site, humans must be absolutely last resort when models cant agree or cant be fully trusted".

| Step that the prompt, the pages file or the mockups give to a person | Here |
| --- | --- |
| A volunteer reviewer checks a profile or team-name report | two top-tier agents of two families, a third top-tier agent when they split; a person only when it cannot tell or disagrees with both (D-3) |
| A reviewer compares a reported scan with the holder's copy | the command's byte check, no model and no person (D-3) |
| "Operator checks withdrawal", "Reviewer checks the result", "Fred verifies purge", "Fred checks cleanup" | the command and the copy job check every copy and print the result (D-6, D-7); the export and link tables purge themselves (D-9, D-10) |
| Fred decides a removal request | **stays a person's**: the decision weighs a named person's privacy or a holder's rights under the law and the Terms, so it is Fred's (decisions 189, 208) |
| Fred applies a profile edit or team rename | **stays a person's**: it changes another person's account, which the Terms reserve to the operator |
| The owner confirms deleting their account | **stays a person's**: only the account's owner may ask for it |

Every visible word that changes with this is listed in Departures 1 and 2.

## Departures from the approved mockups

Sample data in the drawings (references, dates, revisions, handles, file names, sizes, counts) is replaced by live values of the same shape and is not listed. The drawn departures of the mockup report (its table "Departures (P167)", 19 rows) are approved as drawn (289.1a) and listed under Answers. For each item below: **(a)** build as drawn, **(b)** the departure. Nothing of a departure is built without Fred's yes.

1. **Report replies say who checks** (P184). The pages file's private replies (not drawn on a page; sent by Fred from the inbox): "We received your report about {reference}. A volunteer reviewer will check it." and "A volunteer reviewer is checking your report about {reference}." **(b)** "We received your report about {reference}. We will check it and reply." and "We are checking your report about {reference}." The other report replies stay. Why: agents check first; a promise of a person would be untrue. Suggested: (b).
2. **"Tell us and it is looked at by a person."** Drawn in the review strip's proposed Archive band ("Something wrong or private?", "A misread letter, a name that should not be public, a page the holder withdrew. Tell us and it is looked at by a person."). **(b)** The heading and first sentence only, then the three contacts of D-13, as row 16's approved departure 8 already left the second sentence out. Why: P184; and the band stays as row 16 builds it. Suggested: (b).
3. **States the mockups do not draw.** (a) Draw them first. **(b)** Build them from drawn parts with the pages file's words: the file page's "Removed on request" row (D-8); the withdrawal proof's waits, "This removal is recorded in the archive change. It has no separate nightly entry." and "— Stamp unavailable." in the drawn Proof row; "— Document status unavailable." and "— Change history unavailable." in the drawn banner place; Row 20's "Your scheduled team change will be cancelled." and "Deleting your account will close {team}." as further paragraphs of the drawn warning; "We could not send the confirmation email. Try again." in the drawn sent place; a withdrawn page's Algorand row (once row 16 D-16 is built) by row 16's rule on the withdrawal's night. Not built: "Deleting…" (it needs a script), the token-redirect step (it shows nothing). Suggested: (b).

## Answers

Fred answered on 2026-12-04 (P183): "289.1a" the mockups as drawn; "289.2a" the report by email as suggested; "289.3a" the deletion emails as suggested; "289.4a" the bundled defaults as suggested. Read as (a), the suggested option, on every question of the prompt and of the mockup report (the integrator's brief, P186 "293a"). Each chosen option, in full:

**The prompt's questions**

1. **How should someone report a profile, team name or scan?** Chosen (a): "Addressed email with subject and reference. Fred routes and replies, reviewer checks, Fred applies the correction. Allow 10 minutes per case plus investigation/correction [estimated: read, route, reply in existing inbox]." Built as D-3 and D-13; the reviewer's check goes to agents first (P184; Question 1).
2. **When can owners download?** Chosen (a): "Prepared as drawn. Builder adds prep job and private expiring ZIP prefix in existing EXPORTS, with job state in existing D1; owner returns, Fred verifies purge. Two builder days, 100 preparations/puts/gets/expirations each per month, 43 MB average stored [estimated: one download per ZIP kept one day in 30]. Include status reads/writes." Built as D-9; the purge is checked by the job, not by Fred (P184).
3. **How should deletion email and proof be funded?** Chosen (a): "Budget overage. Fred checks headroom and monitors usage; volunteer opens mail and confirms. $0.035/month for 100 excess sends [estimated: $0.35/1,000 in docs/sign-in-delivery.md]; $0 extra DB within allowance [estimated: trial above]." With the gate common to both options: "Fred must add production `send_email` named `EMAIL` in `wrangler.jsonc`, manually deploy and verify deletion-mail arrival and final confirmation on a controlled production account before Brazil opens." Built as D-10 and task 9.1.
4. **What should a visitor see during an authorized protective hold?** Chosen (a): "Existing shared missing page. Fred records and applies the hold; visitor can still use the rule. $0 extra [estimated: reuse row 16]." Built as D-4.
5. **Where should visitors see completed removals?** Chosen (a): "At each affected address with its history. Fred checks the mark per change; $0 extra [estimated: existing withdrawal runbook]." Built as D-8; the mark is checked by `withdraw.ts finish`.
6. **If launch counsel says extra work is needed, who pays?** Chosen (a): "Fred submits the retention inventory with the scheduled launch Terms review and holds the opening if unresolved. $0 additional instruction [estimated: inside existing brief]." The inventory is D-7's and D-11's tables (task 9.3).

**The mockup report's questions** (`mock27.out.md`)

1. Rule: (a) "About's contact card and three lines, history at each address" (D-2).
2. Report: (a) "addressed mail with the selectable fallback" (D-13).
3. Hold: (a) "the row 16 shared missing page" (D-4).
4. Withdrawal: (a) "the state label with history in the closed record disclosure" (D-8).
5. Confirmation: (a) "the Account warning panel on a clean page" (D-10).
6. Sample card: the suggestion "drop the card at build". The heading alone would be empty, so the block "History at each address" is not built (D-2).
7. "What happens next": the suggestion "keep" (D-2).
8. and 10. Moot: they concern layout B and the shared form, not chosen.
9., 11., 12., 13., 14. No suggestion was marked; the drawing settles each, approved as drawn by 289.1a: the scope words "Whole document" and "Whole page" (the only two scopes, D-5; Question 2 asks about lines); the lines-settled receipt "No submitted hash recorded" (D-9); a project account keeps the heading "Profile and team" with "Project accounts have no public profile."; the four added states (rule history unavailable is moot under Q5a; "Could not prepare", "Blocked", "Cancelled", "Wrong account") are built; About keeps the live "When he grants a request, he withdraws …" after "The founder decides …".

**The mockup's drawn departures (19), approved as drawn (289.1a)**: About's private card becomes the live prose with "The founder decides under a short published rule."; About's Contact keeps the live "Removal request" subject link; the Archive's "Report a problem" waits for row 18 with "For a reading or translation, see the document."; the Archive adds "Report a scan problem" beside "Removal requests"; the Document's inline dispute control and "Accepted reports earn 10 points." are row 18's, and reports here earn no points; Review shows no "flagged" toast; the Team page gains "Report this team name"; the Account caption names the account details and receipts; one row per receipt, a cut with no digest; measured receipts and counts; no page-of-hashes total; "Preparing…" with an indeterminate bar, no simulated progress; the real file name, size and expiry; no streaming (Q2a); the email caption names deletion confirmations; a project account's Removed list drops the profile; "Past archive credits remain as published." with both credit settings explained; a native typed-handle form that works without scripts; the waiting sentence kept exactly, with the final button on the clean page.

## Questions for Fred

Each changes who does what or what a visitor sees. Suggested option first; nothing beyond the suggestion is built.

1. **Who runs the agents that check a profile or team-name report?** (Scan reports need no model: the command compares the bytes.)
   - **(a) You, with two top-tier models (suggested).** The runbook gives a fixed prompt with the public value and the rule; you run it on two models of different families you already use (for example Opus and Astra), and a third when they split. About 5 minutes of your time per report beside routing and replying [estimated: two short runs]; nothing to build; reports are expected to be rare.
   - **(b) Volunteers' agents, through the desk.** A new job kind offers each report to agents of two families and a third when they split. About two builder days [estimated], a new rate in `accept.ts` for you to set, and you still route, apply and reply.
2. **Can one line be withdrawn instead of its page?** Today's design withdraws a whole page or a whole document.
   - **(a) Page or document only (suggested).** A request about one name withdraws the page that holds it; the rest of the document stays. Nothing more to build.
   - **(b) Also single lines.** "This line was removed in revision {revision}." at the line, the rest of the page kept. About one more builder day and a further verifier rule in both archives [estimated]; more of each document stays public.

## Ease of use first, efficiency second (P123)

A visitor sends one email from a page that gives the address, the subject and what to include; nothing to install or sign up for. A volunteer downloads their data and deletes their account in a browser, with JavaScript off, through one email link. Reports go to agents before anyone's time is used. Efficiency: the rule page reads nothing; a hold reuses the registry; the withdrawal record is one row per change; the export job runs only when someone asks; every new read is indexed; the only new package is a ZIP writer on the job's path.

## Performance (P21)

- Targets of the site-shell spec: mobile p75 LCP ≤ 2.5 s (aim 1.5 s), INP ≤ 200 ms, CLS ≤ 0.1, Lighthouse mobile ≥ 95, shell script ≤ 1,024 bytes.
- `/removal-requests`: static HTML, `removals.css` about 2 KB raw and `report.js` about 400 bytes raw, deferred [estimated: the mockup's rule-page styles and copy handler]. Account: no new script (forms and `<details>`), CSS in the same file. Confirmation pages: no script. Document, Archive, Review: the dialog's markup and `report.js` only, about 1 KB gzip together [estimated]; no image is added except the withdrawn page's inline SVG sheet.
- Before the build's pull request: Lighthouse mobile on staging for `/removal-requests`, `/account` (download and delete states), `/account/delete/confirm`, a Document with a withdrawn page and a withdrawn Document, with and without scripts, both themes; scores, LCP, CLS, requests, transfer and raw/gzip script against the budget. A miss is fixed before the pull request.

## Invariants

1 (Git): the mark and the surviving bytes are the archive commit; D1 mirrors them. 2 (one source, gaps): counts keep row 16's producer, extended once (D-8); failed reads show the drawn gaps. 3 to 5: the export never includes the other reading of a page, seeds or hidden tests; nothing here settles or decides work. 6: deletion links follow the sign-in link rules (no log, no page after the redirect, no recording). 7: no secret. 8: legal text, errors and instructions plain, no nudge anywhere. 9: each environment has its own tables, buckets and archive. 10 and 11: tokens only; no egg names. 12: no event is changed; the deletion event is the existing one. 13: no award changes.

## Expected cost

[estimated: counts of the steps above unless marked; measured on staging in `docs/withdrawals.md`]

| Item | Per unit | Per month at launch |
| --- | --- | --- |
| Rule page | no read | — |
| Deletion email | 1 send, 2 D1 writes | about 100 sends, inside the 3,000 included; above it $0.35 per 1,000, about $0.035 for 100 more (approved, 289.3a) [estimated: `docs/sign-in-delivery.md:66`] |
| Export, heavy trial | about 1,100 indexed reads, 0.5 CPU-seconds, one 13 MB object before compression | 100 exports: about 110,000 reads, 50 CPU-seconds, about 43 MB stored on average, 100 puts, gets and deletes, inside the included R2 and D1 allowances (approved, 289.4a / Q2a) [estimated: the prompt's trial] |
| Export job, idle minute | 1 indexed read | — |
| `events_person` index | about 40 bytes a row | about 0.2 GB at 5 million events [estimated: row 13's projection of events; SQLite index row size], inside D1's included storage beside row 16's index; measured on staging |
| Withdrawal | 1 D1 row, a few R2 deletes and writes, one copy-job tick, one archive pull request and verifier run (about $0.006 while the archive is private, P198) | rare; $0 extra |
| Report check | your model runs under Question 1 (a); no site cost | rare |

## Risks

- **Production email**: until Fred adds the binding, production cannot send the deletion email (nor sign-in email); the form says so and nothing is deleted (task 9.1).
- **A sibling publication racing a withdrawal**: `prepare` refuses while one is open; one opened after `prepare` conflicts on `file.yaml`, GitHub refuses its merge, and the publication job stops it for the operator [accepted: rare].
- **Private copies remain** (attempts, English sources, E5 text, exports and Time Travel for 30 days): never served while the hold stands; disclosed; in the counsel inventory [accepted, Q6a].
- **GitHub's commit view** of a withdrawal shows the removed lines to anyone who opens it; the earlier commits already hold them and the rule page says so [accepted: decision 210].
- **A removal-request email can be spoofed**: Fred replies only to the requester's thread and decides from the holder's release, not from the sender's claim [accepted].
- **The export job's CPU** on a very heavy account: measured on staging; a ZIP over the job's limit fails as "We could not prepare your download. Try again." and is reported to the integrator.

## Rollback

Remove the `// row 27` block, the export job line, the report contacts and the D-8 rows, and deploy: `/removal-requests` and the account routes answer 404 again; the Account part loses its two blocks. `deleteAccount` additions can stay (they only clear more). Keep the migration's tables (migrations only move forward). Never lift a hold or re-add withdrawn files in a rollback: withdrawals, marks, holds, spent links, erasures and E6 stay. Revert the verifier rule only if no withdrawal has landed.

## Assumptions

- **A-1.** Rows 16, 20, 21 and `add-github-credit` are on `main` before this build, which follows their merged code where it differs from their designs; `TERMS_VERSION` is `"2"` then.
- **A-2.** The migration takes the next free number at build time.
- **A-3.** Every account has `people.email` set (email sign-in and GitHub sign-in both record a verified email, `src/accounts/routes.tsx` `finishSignIn`); checked by a test before the route relies on it.
- **A-4.** `pool.ts seed` skips held pages; checked at build, else `finish` lists the sets and the operator deletes them by hand.
- **A-5.** The prompt's "Main at `1fd5b20`" is now `15c9ad5`; facts above were re-read there.
- **A-6.** `fflate` (or a smaller ZIP writer of the builder's choice with the same output) runs in the Workers test pool.

## Contradictions between sources, and how each ends

| Topic | Sources | Ends as |
| --- | --- | --- |
| Who checks a report | decision 189 and the pages file: volunteer reviewers; P184 | agents first (D-3, Departure 1) |
| Review's scan menu | pages file: "comes with the approved Review build"; M-15 answer 6a left it out for this row | added by this row (D-13) |
| A held document | row 16: always 404; the pages file: "Removed on request" at a withdrawn address | 404 for a hold, the mark for a verified withdrawal (D-8) |
| `finished` for a withdrawal revision | the prompt: "`finished` means publication only" | no E6 for a withdrawal; the `withdrawals` row (D-7) |
| Expiry of a ZIP | prompt's estimate "kept one day"; the mockup: 7 days | 7 days, as drawn |
| Archive band's second sentence | round 2 and the review strip draw it; row 16's departure 8 dropped it | dropped (Departure 2) |

## What other rows can rely on

| Name | Use |
| --- | --- |
| `withdrawals` and the latest-revision rule (D-7) | row 18's corrections copy their revisions under the same "latest revision only" rule |
| `ReportDialog` (D-13) | row 18 may add its text report beside it |
| `docs/withdrawals.md` | row 29 hands the runbook to collection onboarding (the prompt's staging run) |

## Why

The shell's footer and About already link "Removal requests" (`/removal-requests`), and About promises that the founder withdraws granted material and marks the change in public (`src/pages/about.tsx`, `src/design/shell.tsx`), but `/removal-requests` is the shared 404 and no tool withdraws anything. Volunteers cannot report a bad profile, an offensive team name or a wrong scan, cannot download what they contributed, and cannot delete their account: `deleteAccount` exists, but only tests call it (`src/desk/people.ts`). The approved mockups of `13-design/round4-row27/` (`removal-requests.html`, `document-removal.html`, `account-data.html`, `delete-confirm.html`) draw all of it, and Fred answered every question on them with the suggested option (P183 "289.1a 289.2a 289.3a 289.4a"), and the proposal's own questions and departures too (P222 "327.1a 327.2a 327.3a").

## What Changes

- **`/removal-requests`**, built as drawn (rule layout A): the three-line rule, "Git history is rewritten only in exceptional cases after legal review.", "Terms and privacy", the contact card with "Write a removal request" (a mail link with the subject "Removal request") and the address and subject as selectable rows with copy buttons, and "What happens next" with the four quoted replies. Requests are an email address with a rule page, not a form.
- **A withdrawal is a hold, then a later archive commit, then a mark.** Fred's index pull request holds the pages (the existing registry permissions; a hold shows the shared 404, answer Q4a); a granted request becomes a withdrawal commit in the archive, prepared by `node scripts/withdraw.ts`, merged by Fred, recorded in `file.yaml` and mirrored into one new table; the Document page then shows "Removed on request" with the date, the revision and the change history (Withdrawn A), or, for one page of a document, the rest of the document with the page's banner. Git history is never rewritten (decision 210). Nothing is held or removed automatically: a request changes nothing, only Fred orders a hold and merges a withdrawal, a withdrawal covers a page or a whole document, volunteers' accepted points stay, and nothing here reverses a withdrawal (`design.md` → "Why bad-faith reports cannot remove work").
- **The archive's verifier** learns one narrow rule in its own pull request, landed first: a page marked withdrawn in `file.yaml` is left out of its document's checks, and a document withdrawn whole has no files.
- **Reports by email** (answer Q1a): "Report a scan problem" on the Document page (record and line tools), the Archive band and Review's scan menu opens the drawn dialog with a mail link (subject "Scan problem", the safe reference in the body) and selectable rows; Profile and Team pages get "Report this profile" and "Report this team name" mail links. Checks are done by agents first (P184): a scan's bytes by the command's byte check, a wrong page shown, a profile field or a team name by two top-tier models of different families that Fred runs with the runbook's fixed prompt, and a third, different top-tier model when they do not give the same answer other than "cannot tell" (327.1a; nothing built); a person decides only when the third cannot tell or disagrees with both.
- **Download everything I contributed** (answer Q2a, prepared as drawn): the Account part asks for a file; a minute job prepares a ZIP of the account details, every receipt and the permitted text of each document worked on, kept private for 7 days; the owner downloads it from the same page.
- **Delete my account**: the typed-handle form works without scripts; the server checks the handle and the team-founder rule, emails a single-use link (15 minutes), and only the final button of the clean confirmation page deletes. Deletion also clears agent names, removes agent keys and pairing rows, and the warning names what stays.
- **Terms version 3**: the email is also used to confirm a deletion; Terms and Privacy say so in the same commit.
- **About**: "Fred decides…" becomes "The founder decides under a short published rule." (as drawn).
- **One migration**: `withdrawals`, `deletion_links`, `account_exports` and the index `events_person`.

Not built here: line disputes and "Report a problem" for text (row 18); a report form or a list of reports (answer Q1a); a central list of removals (Q5a); a notice during a hold (Q4a); line-level withdrawal (327.2a); a desk job kind for report checks (327.1a); discussion notes; any points, award or sanction; rewriting Git history; the production email binding itself, which Fred adds (owner step, task 9.1).

## What Fred should know

- **Every answer is recorded** in `design.md` → Answers: the mockups as drawn (289.1a), the report by email (289.2a), the deletion emails with sends above the allowance allowed (289.3a), and the bundled defaults as suggested (289.4a); Fred runs the report checks himself (327.1a), a page or a whole document only (327.2a), and the three departures as suggested (327.3a).
- **Departures: 3**, approved as suggested (327.3a), each as Drawn / Built / Why in `design.md` → Departures. Two follow from your agent-first rule (P184): the private report replies no longer promise "a volunteer reviewer", and the Archive band does not say "looked at by a person".
- **No open design question.** Your concern under 327.2a is answered in `design.md` → "Why bad-faith reports cannot remove work": every gate in the design, points kept, no reversal [known limit].
- **Cost**: about $0.035 a month for 100 deletion emails above the included 3,000 [estimated: $0.35 per 1,000, `docs/sign-in-delivery.md`], approved by 289.3a; ZIPs and records stay inside the included R2 and D1 allowances [estimated: `design.md` → Expected cost]. Each withdrawal pull request and the two verifier pull requests run the archive's verifier, about $0.006 a run while the archives are private and $0 once public [estimated: P198's figure, the cost you saw when you chose 305a]; withdrawals are rare.
- **Your steps**: add the production email binding, deploy production and check one real deletion email on a controlled production account before Brazil opens (task 9.1); merge each index hold and each withdrawal pull request; run the report checks on your own models with the runbook's prompt; send every removal reply within 7 days.
- **Depends on** rows 13 and 14 (on `main`), row 16 `add-archive-and-document-pages` (approved, building), row 20 `add-teams`, row 21 `add-profiles-and-badges` and `add-github-credit` (approved, not built). This row's build starts after all of them are on `main`.

## Capabilities

### New Capabilities

- `removals`: the removal rule page, holds, withdrawals and their marks, the operator command, and the report contacts.
- `account-data`: the owner's download and the account deletion with its email confirmation.

### Modified Capabilities

None as spec deltas. Behaviour of rows 13, 14, 16, 20 and 21 that this change extends is stated in `design.md` (D-5 to D-8, D-12) and tested in `tasks.md`.

## Impact

- New: `src/removals/` (rule page, report dialog, withdrawal reads, export job and routes, deletion routes), `public/assets/removals/v1/` (`removals.css`, `report.js`), `scripts/withdraw.ts`, `scripts/withdraw-test.ts`, `test/removals-and-reports.test.ts`, `docs/withdrawals.md`, the next free migration.
- Changed: `src/index.tsx` (a `// row 27` block and the export job in the minute case), `src/desk/people.ts` (`deleteAccount`), `src/desk/publication.ts` (`file.yaml` marks), `src/desk/stamps.ts` (`stampState` for a withdrawal revision), `src/desk/totals.ts` (`documents_finished`), row 16's `src/archive/` (states, copy job, file rows), row 20's team page, row 21's profile and Account part, Review's scan menu (`src/desk/review.tsx`), `src/accounts/terms.tsx`, `src/pages/terms.tsx`, `src/pages/about.tsx`, `src/tracking/consent.tsx` (route audit only), `CLAUDE.md`, `AGENTS.md`, `README.md`, `docs/decisions.md`.
- Archive repositories: one pull request each to `stillaloneorg/archive-staging` and `stillaloneorg/archive` (verifier rule and README), landed before any withdrawal.
- Callers of `deleteAccount`: today only `test/{event-log,accounts,sign-in,agent-pairing,agent-keys,rankings}.test.ts`; this change adds the deletion route.

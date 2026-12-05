# Fable code review, 2026-12-01

| Point | Outcome | Files |
| --- | --- | --- |
| 1 | applied. The token URL suppresses the referrer. The confirm page permits the same-origin Continue POST. Task 7.8 covers the browser check. | `src/accounts/routes.tsx`, `test/sign-in.test.ts`, `design.md`, `tasks.md` |
| 2 | applied. The nightly export and restore test include a permanent handle claim. | `src/desk/export.ts`, `test/database-operations.test.ts` |
| 3 | applied. Email validation rejects all five recipient delimiters on either side of the at sign. | `src/accounts/routes.tsx`, `test/sign-in.test.ts` |
| 4 | applied. A second confirm POST with the retained cookie gets the used-link redirect and leaves the session rows intact. | `test/sign-in.test.ts` |
| 5 | applied. All five account POST routes are checked with a sibling origin, an absent Origin and a literal null Origin. | `test/sign-in.test.ts` |
| 6 | applied. Tests require the GitHub error, the lowercase hex SHA-256 of the cookie text and the two direct HTTP 200 pages. | `test/sign-in.test.ts`, `test/accounts.test.ts` |
| 7 | applied. The session creation batch removes the browser's previous session when the new row exists. A second device keeps its session. | `src/accounts/session.ts`, `test/sign-in.test.ts` |
| 8 | applied. Every account POST uses the same exact-origin check. | `src/accounts/routes.tsx`, `design.md`, `tasks.md` |
| 9 | applied. Hourly refresh uses the ordinary status and session-cookie checks on GitHub redirects. | `src/accounts/session.ts` |
| 10 | not applied: URL parsing normalizes `/unknown/../_gallery` to the allowlisted `/_gallery`. D-11 requires unknown paths to fall back to `/`. A regression test checks the original path. | `test/sign-in.test.ts` |
| 11 | applied. Kept the reachable branch and added its test. A competing insert suppresses the resend, then the winning send fails and deletes its row before the resend reads it again. | `test/sign-in.test.ts` |
| 12 | applied. Impact records both edits to row 03 and why they are needed for restore. | `proposal.md` |
| 13 | applied. Recorded when to move the Field prefix layout into a versioned stylesheet. | `src/design/components.tsx`, `docs/decisions.md` |

The reviewer left these items unchecked.

- How the real `send_email` binding parses `to`.
- The value of D1 `changes()` between statements in a batch.
- The exact D1 constraint messages returned to the Worker.
- GitHub `/user/emails` behavior for accounts with more than 30 addresses.
- Whether staging `people` is empty. Check before applying migration 0003, which has no backfill for `handles`.

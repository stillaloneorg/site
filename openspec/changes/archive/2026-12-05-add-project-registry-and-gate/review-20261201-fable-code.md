# Fable code review, 2026-12-01

The read-only review found no path that changes a project's state without the owner's merge.

| Point | Result | Files changed |
| --- | --- | --- |
| 1 | applied. Invalid UTF-8 refuses the file. The Latin-1 regression checks one E11 refusal, cursor advancement and a later pause. | `src/registry/github.ts`, `src/registry/sync.ts`, `test/registry-sync.test.ts` |
| 2 | applied. Non-2xx approval responses and transport failures leave the commit pending. Tests cover retry after 500, 429 and rate-limited 403, and refusal on malformed 2xx data. | `src/registry/github.ts`, `test/registry-sync.test.ts`, `design.md` D-4 and D-5, `specs/project-registry/spec.md`, `proposal.md`, `tasks.md` |
| 3 | applied. The minute handler logs the error message. The scheduled test supplies an empty App key and checks the failed registry outcome. | `src/index.tsx`, `src/registry/github.ts`, `test/database-operations.test.ts`, `design.md` D-5 |
| 4 | applied. An associated PR merged by the owner with a different merge SHA is refused. | `test/registry-github-fake.ts`, `test/registry-sync.test.ts` |
| 5 | applied. Tests cover a 26-commit gap in two runs, a 251-commit gap and a cursor reachable only through the second parent. | `test/registry-sync.test.ts` |
| 6 | applied. Each page keeps its timestamp unless an effective permission or scan fingerprint changes. | `src/registry/sync.ts`, `test/registry-pages.test.ts` |
| 7 | applied. Both endpoint overrides require loopback before credential access. The loader checks the staging repository's organisation, fetches directly into `origin/main` and counts only stored uploads as skipped. | `scripts/load-scans.ts`, `scripts/load-scans-test.ts` |
| 8 | applied. The totals comment describes the scan filtered by text permission. | `src/desk/totals.ts` |
| 9 | applied with a measurement caveat. The local Poppler version, PNG reload risk and D1 batch risk are recorded. D-7 says 13 CCITT pages, but the recorded page ranges total 12. | `docs/scans-and-sync-cost.md` |
| 10 | applied. Impact includes the export round trip and minute-job assertions. | `proposal.md` |
| 11 | applied. Row 05 keeps migration 0002 and row 04 takes 0003 at merge. | `tasks.md` |
| 12 | applied. The bundle measurement, parser alternative and cold-start criterion are recorded. | `docs/decisions.md` |

The reviewer did not check the `index` and `index-staging` copies or their workflow, staging state, or R2's handling of `If-None-Match: *`. Live GitHub behaviour remains unverified for compare beyond 250 commits, `merged_by` under auto-merge and association lag immediately after a merge.

The reviewer did not check whether a local `.dev.vars` holding the App key makes `npm test` call GitHub. Only the staging run proves the JWT signature against GitHub.

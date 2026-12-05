# Cross-review — add-project-registry-and-gate · Astra high (Codex, account C) · 2026-12-01

One round, read-only, on a bundle of the change, row 03's design and implementation files and the planning sources (the Codex sandbox cannot read outside its directory). Verdict: **rejected**, 29 findings. Grok skipped: no quota until 2026-12-03.

| # | sev | finding (short) | decision | what changed |
|---|---|---|---|---|
| 1 | high | D-4 never checks that the PR merged into this repository's `main` | accepted | D-4 rule 1 checks `merged_at`, `base.repo.full_name`, `base.ref`, `merge_commit_sha` and `merged_by.id`; refused-shape scenario adds "other base branch" |
| 2 | high | crash between accepted blob and cursor gives a false `base_changed` on replay | accepted | D-5: one D1 batch per commit, cursor in the same batch, so nothing is half-applied |
| 3 | high | state-change batch omits `registry_files` | accepted | same batch (D-5 step 4) |
| 4 | high | overlapping runs can apply stale upserts or move the cursor back | accepted | every statement of the batch is conditioned on the cursor the run read; no lock |
| 5 | high | a project can show `open` before a same-commit page hold | accepted | validate the whole commit first; page lists before state changes, in one transaction |
| 6 | high | staging picks the token's repository from editable `INDEX_REPO` | accepted in part | repository fixed in code from `ENVIRONMENT`, any other value stops; a separate staging credential rejected (one App, token narrowed at mint; risk line) |
| 7 | high | loader uploads pages whose scan must stay at the holder | accepted | D-7 step 6: only effective `shown` pages are fingerprinted and uploaded |
| 8 | high | PNG output is not "without re-encoding"; image count does not prove marks are kept | accepted | D-7 step 5: JPEG byte for byte, Flate as lossless PNG, other encodings stop; D-8: by-eye comparison of three pages with renderings |
| 9 | high | rollback while the cron runs; replay skips mirror rows behind `write`'s early return | accepted | rollback stops the job first, scoped deletes; batch no longer goes through `write` (insert-if-absent by the same key) |
| 10 | high | affirmative scan verdict contradicts FIX; Access does not prove bucket privacy | accepted | scan finding is FIX; task 7.5 checks the bucket has no public address; serving to slice accounts named as rows 09/16 |
| 11 | medium | the recovery PR fails its own check | accepted | D-4 documents it: the check fails, Fred merges, the sync sees no change |
| 12 | medium | the walk reads the whole gap before the 25-commit cap | accepted | one `compare` call lists the gap; over 250 commits the run fails with a note; two-minute target stated as "when runs succeed" and measured |
| 13 | medium | `lines_waiting` and `documents_finished` still count held pages | accepted in part | `lines_waiting` leaves out held units; `documents_finished` left alone (a hold after publication is row 13's removal), risk line |
| 14 | medium | migration grants `publish` to pre-existing units | rejected | the default also applies to future inserts that omit the column. Row 03's fixtures insert units without permissions and expect them to count in the totals; registry imports explicitly set each page's permissions |
| 15 | medium | incomplete inventory accepted; widening padding renames ids | accepted | exactly pages 1..`page_count`; padding to at least three digits per page, independent of file size |
| 16 | medium | `file` not bound to path; case-only aliases; slash-bearing ids | accepted in part | `file` equals file name; case-only collisions refused; ids are one segment, slash ids left to the first such collection (non-goal) |
| 17 | medium | `holder_link` ↔ `shown` needs the fingerprint to change | accepted | permission update also sets `scan_sha256` |
| 18 | medium | no page-specific holder link for British pages | rejected | showing the link is row 16's; the file's `holder_url` is the link here; per-page addresses come with the first holder that needs them (row 29) |
| 19 | medium | stale or wrong `--pages` file defeats the holder check; R2 keys overwritten | accepted | `--index` must be a clean checkout at `origin/main`, path derived; an object with another SHA-256 is never overwritten |
| 20 | medium | opened date and launch approval dropped | accepted in part | kept derived: E11 `detail` stores `merged_at`; the deviation is stated in the proposal for Fred (task 2.1) |
| 21 | medium | `sha256: null` contradicts "64 hex"; holder-link `file_sha256` undefined | accepted | both nullable cases defined in D-2, D-6 and the deltas |
| 22 | medium | staging can pass with a direct push only | accepted in part | 7.2(c) uses another account if the integrator names one; the other shapes are Vitest tests in 4.x |
| 23 | medium | whole suite twice; scattered staging checks; real token in fixtures | accepted | suite once (8.3); staging in one registry and one dossier exercise; token fixture invented |
| 24 | medium | S3 signing machinery before trying the token's own API | accepted | D-7 step 3 tries the Cloudflare R2 object API first; S3 + `aws4fetch` only if that fails |
| 25 | medium | E11 `refused` mixes refusals with state history | rejected | R8 `note` is overwritten every minute and Worker logs are not kept; E11 is the only durable append-only place; readers filter `action <> 'refused'` |
| 26 | medium | `text_use` not covered by `units_state` index | accepted | D-9: measured before and after; index on `units(state, text_use)` only if needed |
| 27 | low | unlabelled figures; cold-isolate token mint; task 6.4 missing | accepted | labels and sources added; 60–120 calls/hour; references fixed |
| 28 | low | approver per environment; fifth-state question; empty marker blocks | accepted in part | approver, App and installation ids are code constants (no vars edit at all); no row 05 block; the "finished" question stays because the prompt requires it as an Open Question |
| 29 | low | separate production rights document and PR | accepted | the three findings go to `site` `docs/decisions.md`; `index/docs/rights/br-an.md` and its PR cut |

This table records the first review. The final review revises its outcomes on case-only paths, the staging merge exercise, token access and cost, and row 05 blocks in `review-20261201-fable.md`.

Totals: 20 accepted, 6 accepted in part, 3 rejected (14, 18, 25).

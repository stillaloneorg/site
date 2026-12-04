Every commit carries `Signed-off-by:`. Heavy steps run one at a time under the machine's shared lock. Each test below is written red first; each mutation named turns at least one test red.

## 1. Before the build

- [ ] 1.1 Fred approves this proposal and answers Questions 1 to 3 (design, Questions for Fred); the answers are recorded in `design.md`
- [ ] 1.2 Row 16 `add-archive-and-document-pages` is on `main` (its `page` and `small` copies, their columns and `size=page`); the build starts from that `main`
- [ ] 1.3 Under Question 3 (a), Fred, from his Terminal: if `npx --yes wrangler@4.169.1 r2 bucket info stillalone-scans-production` says the bucket does not exist, `npx --yes wrangler@4.169.1 r2 bucket create stillalone-scans-production`; in the dashboard (R2 Object Storage → Overview → API Tokens → Manage → Create Account API token) a token named `scans-production`, Object Read & Write, "Apply to specific buckets only": `stillalone-scans-production`; then `cred set stillalone/cloudflare-r2/prod/site` with `ACCESS_KEY_ID:SECRET` as one line. Check: the token list shows it on that one bucket
- [ ] 1.4 The fetch has ended: its log's last line reads `done: … 128733 of 128733 in the bucket`; the count of `missing.jsonl` lines, if the file exists, is recorded in `docs/collection-opening.md`

## 2. Tests first

- [ ] 2.1 Validator (`src/registry/validate.ts`; the index's `scripts/check.ts` gets the same cases): a Blue Book-shaped list passes; `read_sha256` on a `holder_link` or `none` page is refused; per-page `holder_url` with `http://` or a user name is refused; `holder_sha256` without `holder_url`, or the reverse, is refused; a malformed digest is refused; an unknown page field is still refused. Mutations: accept `read_sha256` on any page; accept `http://`; drop the pair rule
- [ ] 2.2 Mirror (`test/registry-pages.test.ts`): `read_sha256` reaches `units.scan_read_sha256`; a changed `read_sha256` updates the row; the holder fields write nothing to D1. Mutation: leave the column out of the `IS NOT` rule
- [ ] 2.3 Desk (`test/job-desk.test.ts`): a unit with a read copy gets `scans/<page>.read` with its own content type; a unit without gets the original as today; a read copy whose metadata differs answers `scan_missing`; a lease that does not hold the page still gets `not_your_lease`. Mutations: serve the original when a read copy exists; check the read copy against `scan_sha256`
- [ ] 2.4 Review (`test/settle-queue.test.ts`, `test/review-script.node-test.ts`): the frame's `src` is the page copy, its `data-full` and the zoom link are the original slot's URL; the first zoom loads `data-full` into the frame image; a page without a page copy keeps today's frame; no-script zoom opens the original slot. Mutation: zoom without swapping the source
- [ ] 2.5 Copies run (`scripts/load-scans-test.ts`, a fake originals bucket and a fake scan bucket recording every request, fixtures: one small JPEG page, one small JPEG 2000 page, one RGB JPEG 2000 page): four objects a page with their content types and metadata; F's size equals the original's; R's long edge is 2,576 or the original's if smaller; an original whose SHA-256 differs from the fetch record stops that page and writes nothing; a copy whose size is wrong (a stubbed encoder) stops that page before any upload; F's pixel check fails on a different image; an interrupted page (two of four stored, no record line) is completed by adopting the two with no second PUT; a stored copy with another `holder_sha256` stops with "The saved scan differs. Nothing was replaced."; the record line is written only after the fourth confirmed PUT; a wrong ETag records nothing; no request ever goes to the originals bucket other than GET and LIST, and no DELETE anywhere; neither key appears in stdout, stderr or the record. Mutations: write the record line before the last PUT; skip the dimension check; skip the original's SHA-256 check; PUT without `If-None-Match`; overwrite a stored copy
- [ ] 2.6 Lists from the records (`scripts/load-scans-test.ts`): batch N takes the N-th 199 records in `pages.jsonl` order; positions follow `pages.jsonl`; `file_sha256` equals D-2's digest; every page carries its catalogue address and holder SHA-256; a page in `missing.jsonl` becomes `holder_link`; a page in neither record refuses its record by name; `--apply` HEADs every object and refuses a digest that differs from the copies record; the written list passes the validator. Mutations: order by object id; compute `file_sha256` over the copies' digests
- [ ] 2.7 Production key: with `--env production`, a staging bucket HEAD answered 200 by the fake stops the run with "The production key reaches another bucket." before any PUT; answered 403, the run proceeds; the old refusal sentence is gone. Mutation: skip the probe
- [ ] 2.8 `--originals-check`: passes on a complete fake; fails naming the page for a page missing from every list, a list whose `holder_sha256` differs, a missing read copy, a copy with another digest, and an originals count that differs; `missing.jsonl` pages are printed apart and do not fail it; it sends no PUT or DELETE. Mutation: skip the read copy's HEAD
- [ ] 2.9 `merge-lists` (`scripts/merge-lists-test.ts`, a fake `gh` like `scripts/fake-wrangler.mjs`): merges an added-lists pull request on a successful check with `--match-head-commit`; refuses, naming the guard, a modified list, a removed or renamed path, a project file, a file outside `projects/<id>/`, 200 files, a base other than `main`, a project in state `open` or `paused`, a failed, missing or older-head check; merges nothing on any refusal. Mutations: drop the head pin; accept `modified`; read the check of another head
- [ ] 2.10 The opening check (`--ready --inventory`) also HEADs each read copy and fails naming a missing one. Mutation: skip it

## 3. Build

- [ ] 3.1 Validator, its index copy (a patch for `stillaloneorg/index`, built and checked on a local clone; this build opens no pull request there) and the mirror (D-2)
- [ ] 3.2 Migration `NNNN_read_copies.sql` (`units.scan_read_sha256`), the next free number; applied to the staging database by the integrator after review
- [ ] 3.3 The desk's `scan` (D-7)
- [ ] 3.4 Review: `ScanFrame` and the script under the next free `public/assets/review/v<N>/` path, the old path kept for cached pages (D-7)
- [ ] 3.5 The loader: `--copies`, lists from the records with `--batch`, the production key and its probe, `--originals-check`, the read copy in the opening check (D-3, D-4, D-6, D-8); OpenJPEG named with Poppler among the tools the runbook lists
- [ ] 3.6 `scripts/merge-lists.ts` (D-6)
- [ ] 3.7 Names for new internal functions and fixtures come from the easter-egg list where the meaning fits; messages, fields, file names and anything stored stay plain (invariant 11)

## 4. Staging slice (D-10)

- [ ] 4.1 The copies run with `--only` the five records on staging; record seconds a page, CPU, memory, bytes per copy, GETs, HEADs and PUTs, and the R2 transfer time
- [ ] 4.2 Their lists, one pull request merged by `merge-lists`, `--ready` showing the cursor equal; one invented 199-list commit of Blue Book's shape including a 1,019-page list, merged by `merge-lists`; record the mirror's batch time and statements
- [ ] 4.3 A project agent cuts the slice; an ordinary agent's `/desk/scan` returns R as `image/webp`; Review shows the page copy in the frame and F at zoom; a person looks at roll 1's page `0581` (faint dotted pen) at zoom and writes down what can and cannot be read
- [ ] 4.4 Lighthouse mobile on staging for `/review/line` with a Blue Book line, before and after the change, with and without scripts, both themes; scores, LCP, INP, CLS and bytes against the budget
- [ ] 4.5 `--originals-check --only` the five records passes
- [ ] 4.6 Results in `docs/collection-opening.md` (a Blue Book section: commands, figures, the zoom note), without private paths

## 5. Production run (after the build is on `main`)

- [ ] 5.1 Fred starts the copies run for the first 2,000 pages (the runbook's command); the printed projection is compared with Question 1's ceiling; above it, stop and bring him the number (P155)
- [ ] 5.2 Fred starts the rest (the same command without `--limit`); it ends with every page done or named
- [ ] 5.3 Fred merges the draft project file `projects/us-bluebook.yaml` on `stillaloneorg/index`
- [ ] 5.4 The operator runs the 54 batches: dry run, `--apply`, signed-off commit, pull request, `merge-lists`, next
- [ ] 5.5 `--originals-check` passes; its output is recorded
- [ ] 5.6 Fred runs D-4's two deletion commands and deletes the fetch token; `npx --yes wrangler@4.169.1 r2 bucket info stillalone-bluebook-originals` then answers that the bucket does not exist
- [ ] 5.7 Opening follows row 29's runbook (approved, cut, opening check, open), at the launch rehearsal once production has its database

## 6. Words

- [ ] 6.1 `CLAUDE.md` and `AGENTS.md` (identical: "Where things live" rows for the copies run, `merge-lists`, the migration; "State"), `README.md`, `docs/decisions.md` (P201, P203, P206, P214, P248 and the answers to Questions 1 to 3), `docs/collection-opening.md` (the Blue Book section, the production key in the targets table, OpenJPEG among the tools)
- [ ] 6.2 The index patch: `scripts/check.ts`, its tests and the merge sentence in its instruction files (D-6); the integrator opens its pull request and Fred merges it before the first Blue Book list pull request

## 7. Checks

- [ ] 7.1 `npm run typecheck`, `npm test`, `node --test scripts/load-scans-test.ts`, `node --test scripts/merge-lists-test.ts`, `openspec validate add-blue-book-images --strict` and `scripts/check-signoff.sh` green
- [ ] 7.2 An independent review of the diff against this design before Fred's review
- [ ] 7.3 Fred merges the pull request

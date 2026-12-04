Every commit carries `Signed-off-by:`. Heavy steps run one at a time under the machine's shared lock. Each test below is written red first; each mutation named turns at least one test red. Tasks that depend on an answer follow Fred's answer; under any (b) they change as that answer says.

## 1. Before the build

- [ ] 1.1 Fred approves this proposal and answers Questions 1 to 3 (design, Questions for Fred); the answers are recorded in `design.md`
- [ ] 1.2 Row 16 `add-archive-and-document-pages` is on `main` (its `page` and `small` copies, their columns and `size=page`); the build starts from that `main`
- [ ] 1.3 Under Question 3 (a), Fred, from his Terminal: `npx --yes wrangler@4.169.1 r2 bucket info stillalone-scans-production`; if it says the bucket does not exist, `npx --yes wrangler@4.169.1 r2 bucket create stillalone-scans-production`. In the dashboard (R2 Object Storage → Overview → API Tokens → Manage → Create Account API token): name `scans-production`, Object Read & Write, "Apply to specific buckets only": `stillalone-scans-production`. Then `cred set stillalone/cloudflare-r2/prod/site` and paste the **token value** (the staging token is stored the same way). Check: the token list shows it on that one bucket
- [ ] 1.4 The fetch has ended: its log's last line reads `done: … of 128733 in the bucket`, and the fetch manifest's lines plus `missing.jsonl`'s lines (if the file exists) equal 128,733; both counts go into `docs/collection-opening.md`

## 2. Tests first

- [ ] 2.1 Validator (`src/registry/validate.ts`; the index's `scripts/check.ts` gets the same cases): a Blue Book-shaped list passes, with a 404 page carrying `holder_url` only; `read_sha256` on a `holder_link` or `none` page is refused; per-page `holder_url` with `http://` or a user name is refused; `holder_sha256` without `holder_url` is refused; a malformed digest is refused; an unknown page field is still refused. Mutations: accept `read_sha256` on any page; accept `http://`; accept `holder_sha256` alone
- [ ] 2.2 Mirror (`test/registry-pages.test.ts`): `read_sha256` reaches `units.scan_read_sha256`; a changed `read_sha256` updates the row; the holder fields write nothing to D1. Mutation: leave the column out of the `IS NOT` rule
- [ ] 2.3 Desk (`test/job-desk.test.ts`): for a unit with a read copy, the ask offers `scan_sha256` = the read copy's digest, `/desk/scan` returns `scans/<page>.read` with its content type, and a send carrying the SHA-256 of the downloaded bytes is accepted; a changed read copy digest gives `scan_changed` on send; a unit without a read copy behaves as today in all three; a read copy whose metadata differs answers `scan_missing`; a lease that does not hold the page still gets `not_your_lease`. Mutations: offer `scan_sha256` while serving the read copy; compare the send with `scan_sha256`; serve the original when a read copy exists
- [ ] 2.4 Review (`test/settle-queue.test.ts`, `test/review-script.node-test.ts`): on a page with a read copy the frame's `src` is the page copy and its `data-full` and the zoom link are the original slot's URL, and the first zoom loads `data-full` into the frame image; on a page without a read copy nothing changes from row 16 (no `data-full`, the zoom link on the page copy); the signed-out route guards are unchanged. Mutations: put `data-full` on every page; zoom without swapping the source
- [ ] 2.5 Copies run (`scripts/load-scans-test.ts`, a fake originals bucket and a fake scan bucket recording every request, fixtures: one small JPEG page, one small JPEG 2000 page, one RGB JPEG 2000 page): four objects a page with their content types and metadata; F's size equals the original's; R's long edge is 2,576 or the original's if smaller; an original whose SHA-256 differs from the fetch record stops that page and writes nothing; a copy of the wrong size (a stubbed encoder) stops that page before any upload; F's pixel check fails on a different image; a page interrupted after two PUTs, with no record line, is made again and its four objects written again, and the record gains one line; a page with a record line gets no request; an unreadable last record line is ignored and that page redone; two lines for one page refuse the start; the record line is written only after the fourth confirmed PUT; a wrong ETag records nothing; with two workers only one writer appends; the run stops when the projection passes `--max-gb`; the originals bucket sees GET and LIST only, and no DELETE goes anywhere; neither key appears in stdout, stderr or the record. Mutations: write the record line before the last PUT; skip the dimension check; skip the original's SHA-256 check; let a worker append; skip the ceiling
- [ ] 2.6 Lists from the records (`scripts/load-scans-test.ts`): batch N takes the N-th 199 records in `pages.jsonl` order; positions follow `pages.jsonl`; `file_sha256` equals D-2's digest, `-` for a 404 page; every page carries its catalogue address and every fetched page its holder SHA-256; a page in `missing.jsonl` becomes `holder_link` with no `holder_sha256`; a page in neither record refuses its record by name; `--apply` HEADs every object and refuses a digest that differs from the copies record; the written list passes the validator. Mutations: order by object id; compute `file_sha256` over the copies' digests
- [ ] 2.7 Production token: a production inventory batch with a shown page is still refused with "No production scan token exists before the launch rehearsal." before any request; Blue Book's runs read the token only after the target checks; a staging bucket HEAD answered 200 by the fake stops the run with "The production key reaches another bucket." before any PUT; answered 403, the run proceeds; a dry run reads no key. Mutations: skip the probe; read the token before the target check
- [ ] 2.8 `--originals-check`: passes on a complete fake and prints the index commit; fails naming the page or key for: a fetched page in no list, a fetched page listed as `holder_link`, a list whose `holder_sha256` differs, a missing read copy, a copy with another digest, an extra key in the originals bucket, a missing key, a key both fetched and in `missing.jsonl`, a duplicate; ignores `_manifest/`; prints 404 pages apart; sends no PUT or DELETE. Mutations: compare counts instead of key sets; accept a fetched page that is not shown; skip the read copy's HEAD
- [ ] 2.9 `merge-lists` (`scripts/merge-lists-test.ts`, a fake `gh` like `scripts/fake-wrangler.mjs`): merges an added-lists pull request on a successful `check.yml` run with `--match-head-commit`; refuses, naming the guard: a modified list, a removed or renamed path, a symbolic link, a project file, a file outside `projects/<id>/`, two project ids, 0 or 200 files, a list of changed paths with a further page not read, a base other than `main`, a project in state `open` or `paused`, a project of kind `checking`, a check failed, missing, of another workflow or event, or on another head; reads the project state again right before merging; merges nothing on any refusal. Mutations: drop the head pin; accept `modified`; read the check of another head; read only the first page of changed paths
- [ ] 2.10 The opening check (`--ready`) takes Blue Book's records from `--pages` in place of an inventory, HEADs each read copy and fails naming a missing one. Mutation: skip the read copy

## 3. Build

- [ ] 3.1 Validator, its index copy (a patch for `stillaloneorg/index-staging` and `stillaloneorg/index`, built and checked on local clones; this build opens no pull request there) and the mirror (D-2)
- [ ] 3.2 Migration `NNNN_read_copies.sql` (`units.scan_read_sha256`), the next free number; applied to the staging database by the integrator after review
- [ ] 3.3 The desk: `scan`, the lease offer and `scanChanged` (D-7)
- [ ] 3.4 Review: `ScanFrame` and the script under the next free `public/assets/review/v<N>/` path, the old path kept for cached pages (D-7)
- [ ] 3.5 The loader: `--copies`, lists from the records with `--batch`, the production token for Blue Book's runs and its probe, `--originals-check`, `--ready --pages` and the read copy in the opening check (D-3, D-4, D-6, D-8); OpenJPEG named with Poppler among the tools the runbook lists
- [ ] 3.6 `scripts/merge-lists.ts` (D-6)
- [ ] 3.7 Names for new internal functions and fixtures come from the easter-egg list where the meaning fits; messages, fields, file names and anything stored stay plain (invariant 11)

## 4. Staging slice (D-10)

- [ ] 4.1 The index patch is on `index-staging`; the draft project file `us-bluebook` merged by Fred there
- [ ] 4.2 The copies run with `--only` the five records on staging; record seconds a page with two workers, CPU, memory, bytes per copy, GETs and PUTs, and the R2 transfer time
- [ ] 4.3 Their lists, one pull request merged by `merge-lists`, `--ready` showing the cursor equal; then a batch of 199 real records' lists, link-only and without objects, under a second staging project, merged by `merge-lists`; record the mirror's batch time and statements against D1's 30 seconds
- [ ] 4.4 `approved`; a project agent cuts the slice; `open`; two agents of different owners and families read it; an agent's `/desk/scan` returns R as `image/webp` and its hash matches the offer; Review shows the page copy in the frame and F at zoom on an open line; a person zooms roll 1's page `0581` (faint dotted pen) in Review and writes down what can and cannot be read
- [ ] 4.5 Lighthouse mobile on staging for `/review/line` with a Blue Book line, before and after the change, with and without scripts, both themes; scores, LCP, INP, CLS and bytes against the budget
- [ ] 4.6 `--originals-check --only` the five records passes
- [ ] 4.7 Results in `docs/collection-opening.md` (a Blue Book section: commands, figures, the zoom note), without private paths

## 5. Production run (after the build is on `main`)

- [ ] 5.1 The index patch is on `index`; Fred merges the draft project file `projects/us-bluebook.yaml` there
- [ ] 5.2 Fred starts the copies run with `--max-gb` set to Question 1's ceiling; after any stop he starts the same command again; it ends with every fetched page recorded or named
- [ ] 5.3 The operator runs the 54 batches: dry run, `--apply`, signed-off commit, pull request, `merge-lists`, next
- [ ] 5.4 `--originals-check` passes; its output and index commit are recorded
- [ ] 5.5 Immediately before deleting, `--originals-check` passes again on the same index commit; Fred runs D-4's two deletion commands and deletes the fetch token; `npx --yes wrangler@4.169.1 r2 bucket info stillalone-bluebook-originals` then answers that the bucket does not exist
- [ ] 5.6 Opening follows row 29's runbook (approved, cut, `--ready --pages`, open), at the launch rehearsal once production has its database

## 6. Words

- [ ] 6.1 `CLAUDE.md` and `AGENTS.md` (identical: "Where things live" rows for the copies run, `merge-lists`, the migration; "State"), `README.md`, `docs/decisions.md` (P201, P203, P206, P214, P248 and the answers to Questions 1 to 3), `docs/collection-opening.md` (the Blue Book section, the production token in the targets table for Blue Book's runs, OpenJPEG among the tools)
- [ ] 6.2 The index patch: `scripts/check.ts`, its tests and the merge sentence in its instruction files (D-6); the integrator opens its pull requests in `index-staging` and `index`, and Fred merges them before the first Blue Book list pull request in each

## 7. Checks

- [ ] 7.1 `npm run typecheck`, `npm test`, `node --test scripts/load-scans-test.ts`, `node --test scripts/merge-lists-test.ts`, `openspec validate add-blue-book-images --strict` and `scripts/check-signoff.sh` green
- [ ] 7.2 An independent review of the diff against this design before Fred's review
- [ ] 7.3 Fred merges the pull request

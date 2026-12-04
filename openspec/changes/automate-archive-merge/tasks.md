Every commit carries `Signed-off-by:`. Heavy steps run one at a time under the machine's shared lock.

## 1. Owner step (before the build's merge)

- [ ] 1.1 Before this change's build is merged to `main` (the merge deploys staging): Fred, in the Publisher App's settings (`still-alone-publisher`): add the repository permission "Actions: Read-only"; then approve the new permission for the `stillaloneorg` installation (GitHub emails the request). Repository selection unchanged. The integrator confirms with `gh api orgs/stillaloneorg/installations --jq '.installations[].permissions'` showing `"actions":"read"`.

## 2. Tests first (`test/git-publication.test.ts`, fake `test/archive-github-fake.ts`)

- [x] 2.1 The fake answers `GET actions/workflows/verify.yml/runs?head_sha=…&event=pull_request` (runs it is given per head), `GET compare/main...<sha>` (from the commit the fake recorded, or a list it is given), the pull request's `head.ref` and `head.repo`, and `PUT pulls/<n>/merge` (the route parser reads the number before `/merge`; today's `Number(route.slice(6))` gives `NaN` there): it records the body, refuses with `409` when the submitted `sha` is not the pull request's current head, and otherwise merges or answers a given status
- [x] 2.2 One test per scenario of the delta, red before the code; the tests of the two modified requirements renamed as the delta renames them and kept green; the fake's "Fred merges" wording follows; row 13's other scenarios keep their wording
- [x] 2.3 Mutations, each turning a test red: merging without the `sha` body field; taking any run instead of the latest; skipping the comparison; accepting a partial file list; ignoring the pause on creation, on recovery or on merge; two merges a tick; a `405` that keeps the tick's merge

## 3. Build

- [x] 3.1 `installationToken`'s permission type gains `actions?: "read"`; `archiveClient` asks for `contents: write, pull_requests: write, actions: read`; `registryClient` and `mirrorStamps` unchanged
- [x] 3.2 `archiveClient` gains `verifierRun(head)`, `brings(head, files)` and `merge(pr, head, title)`; `inspect` gains D-1's steps; `Pull` and `parsePull` gain `head.ref` and `head.repo.full_name`, parsed only on the open branch; `publish` reads `PUBLICATION_PAUSED` once and, while set, reads only `open` rows and skips the candidate, claim, creation and recovery; `PUBLICATION_PAUSED?: string` in `src/desk/env.d.ts` and in `PublisherEnvironment`; the three sentences in `fixedPublicationError`'s alternation, the document key added by the existing per-row catch
- [ ] 3.3 On staging: set `PUBLICATION_PAUSED` before the build's merge deploys it; with the pause on, read from real replies an open document pull request's run list (and its `id` after a re-run) and its compare `files[].sha`; then lift the pause, see one document merged by the job and confirmed on the next tick, and record the calls, the seconds from opening to merge, the verifier's queue and run time and the merge commit's message; set the pause again and record that the next ticks open and merge nothing; lift it
- [x] 3.4 Names for new classes, functions and fixtures come from the easter-egg list where the meaning fits; the build brief has the rule. Notes, the secret and anything GitHub sees stay plain (invariant 11)

## 4. Words

- [x] 4.1 Site `CLAUDE.md`, `AGENTS.md` (identical), `README.md`, `docs/git-publication-cost.md` as design D-8 (the cost note's status query gains `npx wrangler secret list --env staging`); one row in `docs/decisions.md` (P197, P198; replaces "203.1a")
- [x] 4.2 The archive patch of D-8 (instruction files, README, decision row, and `verify.yml` failing a document pull request when the base has no verifier), built and checked with `cmp CLAUDE.md AGENTS.md` and the archive's `node --test scripts/` on a local clone of each archive; this build opens no pull request in either archive
- [ ] 4.3 The integrator opens the archive patch's pull request in `archive-staging` and `archive`; Fred merges both (not document pull requests)

## 5. Checks

- [ ] 5.1 `npm run typecheck`, `npm test`, `openspec validate automate-archive-merge --strict` and `scripts/check-signoff.sh` green
- [ ] 5.2 An independent review of the diff against this design before Fred's review
- [ ] 5.3 Fred merges the pull request

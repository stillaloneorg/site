Every commit carries `Signed-off-by:`. Heavy steps run one at a time under the machine's shared lock.

## 1. Owner step (before the deploy)

- [ ] 1.1 Fred, in the Publisher App's settings (`still-alone-publisher`): add the repository permission "Actions: Read-only"; then approve the new permission for the `stillaloneorg` installation (GitHub emails the request). Repository selection unchanged. The integrator confirms with `gh api orgs/stillaloneorg/installations --jq '.installations[].permissions'` showing `"actions":"read"`.

## 2. Tests first (`test/git-publication.test.ts`, fake `test/archive-github-fake.ts`)

- [ ] 2.1 The fake answers `GET actions/workflows/verify.yml/runs?head_sha=…&event=pull_request` (runs it is given per head, each with its `pull_requests`), `GET compare/main...<sha>` (from the commit the fake recorded, or a list it is given), the pull request's `user.login` and `head.ref`, and `PUT pulls/<n>/merge`: it records the body, refuses with `409` when the submitted `sha` is not the pull request's current head, and otherwise merges or answers a given status
- [ ] 2.2 One test per scenario of the delta, red before the code; the existing scenarios renamed where they said "Fred" and kept green
- [ ] 2.3 Mutations, each turning a test red: merging without the `sha` body field; taking any run instead of the latest; accepting a run of another pull request; skipping the comparison; accepting a partial file list; skipping the opener check; ignoring the pause on creation, on recovery or on merge; two merges a tick; a `405` that keeps the tick's merge

## 3. Build

- [ ] 3.1 `installationToken`'s permission type gains `actions?: "read"`; `archiveClient` asks for `contents: write, pull_requests: write, actions: read`; `registryClient` and `mirrorStamps` unchanged
- [ ] 3.2 `archiveClient` gains `verifierRun(head)`, `brings(head, files)` and `merge(pr, head, title)`; `inspect` gains D-1's steps; `publish` reads `PUBLICATION_PAUSED` once and skips the candidate, claim, creation and recovery while set; `PUBLICATION_PAUSED?: string` in `src/desk/env.d.ts` and in `PublisherEnvironment`; the three sentences in `fixedPublicationError`'s alternation, the document key added by the existing per-row catch
- [ ] 3.3 On staging, after task 1.1 and the deploy: one real document pull request is merged by the job and confirmed on the next tick; before the first merge, confirm from real replies the pull request's `user.login` (`still-alone-publisher[bot]`), the run list's `pull_requests` and `id` on a re-run, and the compare's `files[].sha`; then record the calls, the seconds from opening to merge, the verifier's queue and run time and the merge commit's message; set the pause and record that the next ticks open and merge nothing; lift it
- [ ] 3.4 Names for new classes, functions and fixtures come from the easter-egg list where the meaning fits; the build brief has the rule. Notes, the secret and anything GitHub sees stay plain (invariant 11)

## 4. Words

- [ ] 4.1 Site `CLAUDE.md`, `AGENTS.md` (identical), `README.md`, `docs/git-publication-cost.md` as design D-8; one row in `docs/decisions.md` (P197, P198; replaces "203.1a")
- [ ] 4.2 The archive patch of D-8 (instruction files, README, decision row, and `verify.yml` failing a document pull request when the base has no verifier), built and checked with `cmp CLAUDE.md AGENTS.md` and the archive's `node --test scripts/` on a local clone of each archive; this build opens no pull request in either archive
- [ ] 4.3 The integrator opens the archive patch's pull request in `archive-staging` and `archive`; Fred merges both (not document pull requests)

## 5. Checks

- [ ] 5.1 `npm run typecheck`, `npm test`, `openspec validate automate-archive-merge --strict` and `scripts/check-signoff.sh` green
- [ ] 5.2 An independent review of the diff against this design before Fred's review
- [ ] 5.3 Fred merges the pull request

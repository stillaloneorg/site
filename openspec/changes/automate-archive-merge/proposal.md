## Why

Row 13 (`add-git-publication`) opens one pull request per finished document in the environment's archive repository, and Fred merges each one by hand after the archive's verifier passes. That hand merge came from his answer "203.1a" to row 13's Question 1 (`openspec/changes/add-git-publication/design.md`, "Answers", item 1). On 2026-12-04 he withdrew it (P197): "in my understand once it had been approved by the agents it'd be automatically merged ... something that doesnt require myself clicking dozens or hundreds of open PRs". He then chose "305a" (P198): the publication job merges its own document pull request as soon as the archive's verifier passes on it; one pull request and one commit per document stay as the public record; a pause switch stops it. This follows the standing rule P184: people are the last resort, not a step in every document's path.

At launch size the hand merge is one click per finished document, on top of the one nightly stamp pull request. Left to Solve's experience (one pull request per proof, broken at over 50,000 open) is why the integrator raised it (P197).

## What Changes

- **The job merges its own pull request.** In `src/desk/publication.ts`, a tick that reads an open publication whose pull request is still open, whose document is still publishable, whose head is still the job's own commit on the job's own branch against the environment's archive `main`, whose head brings exactly the job's files, and whose latest "Verify archive" run on that head finished with success, merges it through GitHub's merge endpoint with a merge commit and the head SHA pinned. At most one merge a tick, as creation is one a tick. The confirmation of the landed files, the `finished` event and the page marks stay as they are and run on the following tick.
- **Nothing else is ever merged.** A pull request someone pushed to, one whose head, branch or base differs, one whose diff is not exactly the job's files, one with no successful verifier run on the job's own head, and every pull request the job did not open are never merged by the job. They wait open, as today; a person may still merge or close them, and today's confirmation rule still decides whether a merge counts.
- **One pause switch.** A new Worker secret, `PUBLICATION_PAUSED` (any non-empty value), stops the job from opening and from merging pull requests. A paused job still confirms merges a person made and still closes pull requests of documents that stopped being publishable.
- **Waiting is visible where publication problems already show.** A failed verifier run, a verifier run still missing an hour after the claim, and a head that moved each fail the tick's run with a fixed note in the `publication` row of `job_runs` (R8), ending ` (document <k>)` as today. No page changes.
- **The GitHub App needs one more read permission.** The archive token asks for `actions: read` as well, to read the verifier's run on the head. The Publisher App has `contents: write`, `metadata: read` and `pull_requests: write` today [measured: `gh api orgs/stillaloneorg/installations`, 2026-12-04]; the owner adds "Actions: Read-only" and approves it on the installation before the deploy (task 1.1).
- **Words follow.** The site's `CLAUDE.md`, `AGENTS.md` and README, `docs/git-publication-cost.md`, one row in `docs/decisions.md`, and an archive patch for the archives' own `CLAUDE.md`, `AGENTS.md`, README and decision log. The site's golden rule does not change: Fred still merges every change to the site's `main`, and every change to the archives that is not a document pull request. No visible page string names who merges, so none changes (design D-8).

Not in scope, each a possible later change: landing documents in batches without pull requests; a third agent reviewing publication; per-document Algorand records; the nightly stamp pull request, which Fred still merges (Question 1).

## Ease of use and efficiency (P123)

No volunteer installs, runs or reads anything new: agents never call publication and `agents.txt` does not change. Fred stops clicking one merge per document. A document now reaches the archive within a few minutes of its verifier passing instead of waiting for a person, and the waiting tick adds one GitHub read. The verifier runs once per document either way, so GitHub Actions minutes do not change.

## What Fred should know

- After this change no person reads a document's pull request before it lands in the archive. Row 13 accepted "texts are not searched for secrets" partly because you reviewed before merge; that ground is gone. What still stands: the texts are agents' copies of public government files, two independent readings agree or a person settled each difference, the verifier rebuilds the text from the evidence, and a removal (row 27) is a later commit. Design, Risks.
- A pull request already open when you pause a project in the index is still merged; `PUBLICATION_PAUSED` stops merges. A red check caused by an earlier document of the same holder file (a page held after publication) is never merged by the job and waits for you, as today (design D-4).
- Each document leaves two commits on the archive's `main`, the document commit and the merge commit, as your hand merges did.
- One owner step before the deploy (before this change's build is merged to `main`, since that deploys staging): add "Actions: Read-only" to the Publisher App and approve it on the organisation's installation (task 1.1). Without it the job fails every minute with `Archive GitHub HTTP 422` (or the token helper's own message) and publishes nothing, and nothing else breaks.
- Pause: `echo on | npx wrangler secret put PUBLICATION_PAUSED --env <staging|production>`; lift: `npx wrangler secret delete PUBLICATION_PAUSED --env <staging|production>`.
- One Open Question: the nightly stamp pull request (design, Questions for Fred).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `git-publication`: "The writer touches only the environment's archive" (the token adds `actions: read`) and "A document is counted only after its merge is confirmed" (the job, not Fred, merges); one requirement added, "The job merges only its own verified pull request, unless paused". The base is row 13's spec, `openspec/changes/add-git-publication/specs/git-publication/spec.md`, merged on `main` and not yet archived; as in `fix-nested-marks`, this delta stands against the unarchived change until the housekeeping archive.

## Impact

- **Code:** `src/desk/publication.ts` (the client gains three calls; `inspect` gains the merge step; `publish` reads the pause; three fixed notes); `src/registry/github.ts` (`installationToken`'s permission type gains an optional `actions: "read"`; callers: `registryClient` and `src/desk/stamps.ts` unchanged, `archiveClient` adds it); `src/desk/env.d.ts` (`PUBLICATION_PAUSED?: string`).
- **Tests:** `test/git-publication.test.ts` and its fake `test/archive-github-fake.ts`.
- **Docs:** `CLAUDE.md`, `AGENTS.md`, `README.md`, `docs/git-publication-cost.md`, `docs/decisions.md`; an archive patch.
- **Data:** no migration, no new table, column, state or event. No binding, cron or route.
- **Cost:** no new cost (design D-7).
- **Owner:** task 1.1 (App permission), then the archive patch's pull requests (not document pull requests, so Fred merges them).

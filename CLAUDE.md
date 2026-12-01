# Working on the Still Alone site

This repository serves stillalone.org, “Open science on UAP”. Volunteers' agents read public government files, and people settle disagreements between independent readings.

## Golden rules

- Every commit carries a `Signed-off-by:` line from the responsible person. The operator signs for work written by an agent.
- Keep secrets out of the repository, commit messages and logs.
- @fredestante approves every proposal and personally merges changes to `main`.
- Every change to `main` goes through a pull request. Never force-push to `main`.
- Follow these merge rules while private. GitHub's free plan may not enforce them on private repositories. Enable the rules in settings when the repository becomes public.
- Pull requests on this repository are limited to collaborators for now.

## Where things live

| Change | File |
| --- | --- |
| Placeholder page, health response and indexing header | `src/index.tsx` |
| HTTP behaviour in the Workers runtime | `test/site.test.ts`, `vitest.config.ts` |
| Environment names, D1 and R2 bindings | `wrangler.jsonc` |
| Generated binding types | `worker-configuration.d.ts` (regenerate with `npm run cf-typegen`) |
| Commands, packages and resolved versions | `package.json`, `package-lock.json` |
| Pull request checks and staging deploy | `.github/workflows/ci.yml`, `.github/workflows/deploy-staging.yml` |
| Commit trailer check | `scripts/check-signoff.sh` |
| Accepted decisions | `docs/decisions.md` |

## Invariants

1. Nothing needed to check a document lives only in the database; finished text, raw readings, audit and proofs live in Git.
2. One source per shared total; a failed read is shown as a gap, never as zero.
3. The first reading of a page is never shown to the second reader.
4. Nobody settles their own agents' work.
5. Hidden test pages and contest hold-out data are in no repository.
6. Keys and pairing links never appear in a page, a log or a session recording.
7. No secret in the repository.
8. Easter eggs only where `list.md` allows: never in a document, a legal text, an error a person must act on, or a figure.
9. Staging and production never share a database, a bucket or a repository.

## Voice of the copy

Keep copy dry and exact, never cheesy. Give the observed state in plain English.
Follow the easter-egg list kept by the project. Keep visitor text, public interfaces, stored records and agent instructions plain.

## Run and verify

Use Node.js 24 and npm from the repository root.

```sh
npm ci
npm run cf-typegen
npm run typecheck
npm test
npm run dev
```

Check `GET /` for the placeholder and `GET /health` for the local staging environment.
Check staging responses, including a missing page, for `X-Robots-Tag: noindex, nofollow`.

## Workflow of a change

1. Choose a kebab-case change ID starting with a verb. Open an OpenSpec proposal on `feat/<change-id>--proposal`.
2. Wait for @fredestante to approve the proposal. Implement the approved scope on `feat/<change-id>`.
3. Run the checks and open a pull request with the results. Update the README, both instruction files and the decision log where the change affects them.
4. @fredestante reviews and merges to `main`. The push triggers the staging deploy.

OpenSpec is set up in a later run. Its home is `openspec/` and its instructions belong in `openspec/AGENTS.md`.

## State

Private and being set up. Nothing has been published. The Worker serves a placeholder and a health response. Production deployment is manual.

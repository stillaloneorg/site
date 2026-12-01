# Cross-review of the OpenSpec proposal `add-accounts-and-sign-in` (one round, read-only)

You are reviewing an OpenSpec proposal written by another model. Read only; do not edit any file and do not delegate to sub-agents. Work inside `/Users/dmc88/FluxCapacitor/stillalone/.claude/worktrees/add-accounts-and-sign-in-1-s012`.

## Read

- The proposal: `openspec/changes/add-accounts-and-sign-in/proposal.md`, `design.md`, `tasks.md`, `specs/sign-in/spec.md`, `specs/accounts/spec.md`.
- The repository: `CLAUDE.md`, `openspec/project.md`, `wrangler.jsonc`, `src/index.tsx`, `package.json`, `vitest.config.ts`.
- The change prompt that the proposal answers (read it whole): `/Users/dmc88/Library/Mobile Documents/com~apple~CloudDocs/stillalone/12-plan/04-prompt-add-accounts-and-sign-in.md`.
- The approved, not yet built, contracts it builds on (read with `git show`, they are not on this branch):
  - `git show origin/feat/add-design-system:openspec/changes/add-design-system/design.md` (D-8 to D-11) and `…/specs/site-shell/spec.md`
  - `git show origin/feat/add-event-log-and-records:openspec/changes/add-event-log-and-records/design.md` (D-1, D-3, D-4, D-5, D-9) and `…/specs/event-log/spec.md`
- Planning sources cited: `/Users/dmc88/Library/Mobile Documents/com~apple~CloudDocs/stillalone/12-plan/walkthrough/results.md` rows R001 to R008; `/Users/dmc88/Library/Mobile Documents/com~apple~CloudDocs/stillalone/13-design/round2/account.html` lines 1637-1641 and 2167-2179; `/Users/dmc88/Library/Mobile Documents/com~apple~CloudDocs/stillalone/12-plan/data-inventory/freshness.md` line 91; `/Users/dmc88/Library/Mobile Documents/com~apple~CloudDocs/stillalone/08-brainstorm/platform-facts.md` §5.

## Facts from the programme board (pasted; they win over the prompt, which is older)

- P9: sign-in email is sent from `stillalone.org` itself (Cloudflare Email Sending onboarded on the apex).
- P18: secrets live in the Keychain as `stillalone/<service>/<staging|prod>/site`; GitHub OAuth secrets are `stillalone/github-oauth/staging/site` and `…/prod/site`.
- P19: GitHub App "Still Alone Publisher" (id 6007780) holds write access to the archive and index repositories.
- P21: performance budget for every page: server-rendered HTML, no client framework, no third-party request on first render, small deferred JavaScript only where needed with its size stated, Lighthouse mobile ≥ 95, LCP ≤ 2.5 s, CLS ≤ 0.1.
- P22 / P25: staging OAuth app client id `Ov23lixKywopNrcUmmvo`, production `Ov23liF4wMoGKwC9x4pA`; callbacks registered as `https://<host>/auth/github/callback`.
- P27: `staging.stillalone.org` is behind Cloudflare Access (Fred's four addresses, one-time PIN); automated checks send a service token.
- Decision P14: this proposal is reviewed once by you; the owner approves before anything is built.

## Owner's standing rule (simplicity — apply it as a review criterion)

The smallest change that solves the request: surgical, no scope creep, no abstraction/flag/config/layer "for the future". Strong guarantees only when failure is expensive and frequent; rare and recoverable failures are accepted and recorded in one line. Between two solutions, the smaller one. Point out overengineering as a finding, with the proposed cut. Minimal tests: the least that gives confidence.

## What to check

1. Fidelity to the prompt: every requirement R1 to R8 and every decision it carries (184, 213, 208, 209, 185, 177, 175, 174, 181, 216) is covered or explicitly cut with a reason; nothing out of scope (rows 06, 17, 20, 21, 22, 25, 27, 33, 13) sneaks in.
2. Correctness against rows 02 and 03: assumptions A1 to A8 match what those designs actually say; the E10 write fits row 03's write function and `people` record; the `handles` table reasoning (row 03 blanks the handle on deletion) holds.
3. Security of the flows on Cloudflare Workers + Hono 4.13: token handling and the scanner-safe confirm step (D-2), single-use under races, OAuth `state` and the matching order (D-4), account takeover through email or GitHub linking, open redirect via `next` and the `Referer` fallback (D-11), cookie attributes and `__Host-` on localhost (D-9, D-10), CSRF with `SameSite=Lax`, invariant 6 (no token in a page or a log).
4. Each SHALL is testable and each scenario verifiable as written; the test plan (21 Vitest scenarios, 3 manual) has no creep and no gap; the helpers serve row 06.
5. Performance budget (D-14) and the one-query session read.
6. The Open Questions: is any default wrong, missing, or a hidden decision that should be one.
7. Overengineering (with the cut) or missing pieces (with the addition).

## Output (Markdown, at most 60 lines)

First line, verbatim: `## Findings`

Then a table: `| # | sev (high/medium/low) | finding | evidence file:line | proposal |`. Cite real lines; do not invent. At most 15 findings, most severe first.

Last line: `VERDICT: approved | approved-with-changes | rejected`

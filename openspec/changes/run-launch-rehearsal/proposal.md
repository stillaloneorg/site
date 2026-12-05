## Why

Every row of the first release builds and checks its part on staging. Nothing yet runs the whole site as production, and the public cannot reach any of it: `stillalone.org` serves the "Coming soon" Worker (P228, P229), production has no database (its id is all zeros in `wrangler.jsonc`), the loader refuses production scan uploads "before the launch rehearsal" (`scripts/load-scans.ts`), and the five repositories are private (decisions 213, 214).

Eighteen merged or approved changes leave a step "at launch" or "at the launch rehearsal (row 34)" (`design.md` → Context). The plan's line for this row is "Restore test including a pending lease, a stranger's verification, the restricted-material check again, the switch to public" (`12-plan/plan-final.md`), and the brief adds a load test because D1 runs one query at a time (`12-plan/00-brief.md`, Risks). Without one ordered run these steps would be done from memory on launch day.

## What Changes

- **One ordered launch runbook**, `docs/launch.md`: each step has one command or one screen, its expected result and its undo. It gathers every launch step the other rows left (`design.md` D-2) and adds the four checks of the plan line.
- **A dress rehearsal on production before the public sees it** (D-1): the production Worker first serves a hidden host, `preview.stillalone.org`, behind Cloudflare Access like staging, with production's own database, buckets, secrets and crons. Fred's project agents cut and read there.
- **A restore test with a pending lease** (D-4) on production, using D1 Time Travel (decision 10). The same mechanism then returns production to its launch state, so the public site opens with every counter at zero (decision 197).
- **A load test at launch size** (D-5): synthetic data at 200,000 pages, then the owed measurements: the nightly export at full size (`docs/d1-size-and-cost.md`) and the Rankings read (decision 131), with page timings under load. The synthetic data leaves with the restore.
- **The restricted-material check again** (D-6), over each repository's full history, its pull requests and its Actions logs, before that repository goes public.
- **Two small pull requests to `main`** (D-3): "Prepare production" (the database id, the preview host, the `EMAIL` binding, the loader's production credential in place of its refusal) and "Switch to public" (the two public hosts, the analytics IDs, the launch date).
- **The switch** (D-7): the five repositories go public with their merge rules, `stillalone.org` and `www` move from the Coming soon Worker to production, the preview host and its Access application go, and the launch-day steps of other rows run (giving, films, contest announcement, discoverability).
- **A stranger's verification after the switch** (D-8) on the first stamped document.

Not built: a new page, table, event kind, setting, flag or visible word; a staging change; anything another row owns (each row's launch task is run here, not rewritten).

## Ease of use and efficiency (P123)

- **Volunteers see one thing: the site opening.** No install, no new step, no new word. The rehearsal happens where they cannot reach it, and the site opens with every counter at zero.
- **Fred's time is the cost.** The runbook gives him each step as one command or one screen with its expected answer, in the order that never leaves the public facing a broken page. About 4 to 6 hours across several days, most of it waiting [estimated: the step count of D-2 at about 5 minutes a step]. The long waits are his outside steps (the reviewed Terms, the giving accounts, the cutting of Blue Book by his project agents).
- **Agent-first (P184).** Agents run every read-only step: the restricted-material check, the load test, the measurements, the checks after each step and the stranger's verification (Question 4). Fred's hands are needed only where his sign-in is.
- **Efficiency.** No new table, binding or schedule. Two small code changes. The rehearsal reuses production's own resources, which must exist anyway, and D1's own recovery path.

## What Fred should know

- **Production stays closed until reviewed Terms exist** (P78; row 25 D-6). The lawyer's wording with the company's legal name (P36 "51") is the longest wait of the launch and nothing in this change can shorten it.
- **Launch is not held for stragglers** (decision 198): a row not on `main` at the rehearsal opens later by its own change; the runbook marks which steps it skips.
- **Production data during the rehearsal is thrown away** by the final restore, including his project account, its pairings and any reading. He signs up again on the public site and joins as an ordinary person (decision 197). Collections, cuts and scans stay (D-4).
- **Cost:** $0 a month more expected [estimated: `design.md` → Cost]. The rehearsal uses resources already approved (the production scans bucket, P254; MainNet funding from his wallet, `add-algorand-stamp`). Any measured figure above the included allowances returns to him before the step goes on (P155).
- **Seven Open Questions** in `design.md`, each with a suggested answer: the Git history with local paths (P80), his agents' write access to `index` (P36 "54c"), the Rankings read limits (decision 131), who verifies as a stranger, the Zero Trust team name (P28), and the two programmes on the board after launch (Claude for Open Source, Grok for Builders, D-710).

## Capabilities

### New Capabilities

- `launch-rehearsal`: the dress rehearsal on production, the restore test, the load test, the restricted-material check, the switch to public, the stranger's verification, and the loader's production credential.

### Modified Capabilities

None in `openspec/specs/` (empty until earlier rows are archived). Row 29's loader rule is changed in code; its unarchived delta is not rewritten.

## Impact

- **Edits, with callers of changed interfaces:**
  - `scripts/load-scans.ts`: the client that reads the scan credential takes the environment (`stillalone/cloudflare-r2/staging/site` or `stillalone/cloudflare-r2/prod/site`); the production refusal goes. No exported interface; its callers are the `npm run load-scans` command and `scripts/load-scans-test.ts`.
  - `wrangler.jsonc` (`env.production` only): database id, routes, `send_email`, analytics vars.
  - The launch date of row 21 (`add-profiles-and-badges`, where its build puts it).
- **New files:** `docs/launch.md` (the runbook), `docs/launch-rehearsal.md` (the measured results).
- **Tests that change:** `scripts/load-scans-test.ts` (production asks for the production credential; staging unchanged).
- **Not touched:** `src/` except the launch date, migrations, every page and asset, staging's configuration, the other repositories' code.
- **Knowledge layer, in the implementation:** `README.md` ("Production deploys stay manual until the launch rehearsal" and the loader line), `CLAUDE.md`, `AGENTS.md` ("Where things live", "State": the site is public), `docs/decisions.md`, `docs/collection-opening.md` (the production row of its table).
- **Depends on:** rows 28, 29, 30, 32 and 33 (decision table of the brief), and every launch step other rows left (D-2), above all row 25's reviewed Terms (P78), `add-blue-book-images` (its copies in production before the rehearsal), `add-radio-pulses-kit` (311.1a) and row 14 task 7.4.
- **Outside the repository (Fred):** every step that needs his Cloudflare, GitHub, Google, X or YouTube sign-in (`tasks.md`, marked "Fred").

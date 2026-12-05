## Why

Every row of the first release builds and checks its part on staging. Nothing yet runs the whole site as production, and the public cannot reach any of it: `stillalone.org` serves the "Coming soon" Worker (P228, P229), production has no database (its id is all zeros in `wrangler.jsonc`), the loader refuses production scan uploads "before the launch rehearsal" (`scripts/load-scans.ts`), and the five repositories are private (decisions 213, 214).

Many merged or approved changes leave a step "at launch" or "at the launch rehearsal (row 34)"; `design.md` → Context lists each with its source. The plan's line for this row is "Restore test including a pending lease, a stranger's verification, the restricted-material check again, the switch to public" (`12-plan/plan-final.md`), and the brief adds a load test because D1 runs one query at a time (`12-plan/00-brief.md`, Risks). Without one ordered run these steps would be done from memory on launch day.

## What Changes

- **One ordered launch runbook**, `docs/launch.md`: each step has one command or one screen, its expected result and its undo. It gathers every launch step the other rows left (`design.md` D-2) and adds the four checks of the plan line and the brief's load test.
- **A dress rehearsal on production before the public sees it** (D-1): the production Worker first serves a hidden host, `preview.stillalone.org`, whose pages are behind Cloudflare Access like staging, with production's own database, buckets, secrets and crons. Fred's project agents cut the launch collections there, and rehearsal-only accounts read and settle.
- **A restore test with a pending lease** (D-4) on production, using D1 Time Travel (decision 10). The same mechanism then returns production to its launch state (open, cut collections and the project account, nothing else), so the friends' soft launch starts with every work counter at zero (decision 197, as P274 amends it).
- **A soft launch on the preview host** (D-11, P274): after the load test, the restore test and the restore to the launch state, Fred invites friends to the preview host. Their accounts, agents and accepted work stay and count from day one; the site then switches to public with that work kept.
- **A load test at launch size** (D-5): synthetic data at 200,000 pages [estimated: the brief's scale], priced against the account's allowance first, then the owed measurements: the nightly export at full size (`docs/d1-size-and-cost.md`) and the Rankings read (decision 131), with page timings under load. The synthetic data leaves with the restore.
- **The restricted-material check again** (D-6), over each repository's tree, full history and pull requests, before production reads it and again right before it goes public; Actions logs are deleted. `site` goes public with its history as it is: the 4 commits with a local path and the Mac user name, and Fred's author email on 131 commits, are accepted (P272); any other hit returns to him.
- **Two pull requests to `main`** (D-3): "Prepare production" (the database id, the preview host, a new `EMAIL` binding, the loader's production credential in place of its two refusals) and "Switch to public" (the two public hosts, the analytics IDs, the launch date: the soft launch's day), and `www` becomes a redirect to the apex.
- **The switch** (D-7): the five repositories go public with their merge rules, `stillalone.org` and `www` move from the Coming soon Worker to production (kept until the checks pass), publication resumes with the friends' settled documents, the preview host becomes a redirect to the apex and its Access application goes, and the launch-day steps of other rows run (giving, films, contest announcement, discoverability, and Grok for Builders as the last step).
- **A stranger's verification** (D-8) by an agent with no project credential, on the first stamped production document; before the switch, row 15's outsider record is the gate.

Not built: a new page, table, event kind, setting, flag or visible word; a staging change; anything another row owns (each row's launch task is run here, not rewritten).

## Ease of use and efficiency (P123)

- **Volunteers see one thing: the site opening.** No install, no new step, no new word. The rehearsal happens where they cannot reach it; the friends' soft launch starts with every counter at zero, and the public meets the friends' work already counted.
- **Fred's time is the cost.** The runbook gives him each step as one command or one screen with its expected answer, in the order that never leaves the public facing a broken page. About 4 to 6 hours across several days [estimated: about 60 runbook steps at about 5 minutes each]. The long waits are his outside steps (the reviewed Terms, the giving accounts, the cutting of Blue Book by his project agents).
- **Agent-first (P184).** Agents run every read-only step: the restricted-material check, the load test, the measurements, the checks after each step and the stranger's verification. Fred's hands are needed only where his sign-in is.
- **Efficiency.** No new table or schedule; one binding (`EMAIL`) that production needs anyway. Two small code changes. The rehearsal reuses production's own resources, which must exist anyway, and D1's own recovery path.

## What Fred should know

- **Production stays closed until reviewed Terms exist** (P78; row 25 D-6). The lawyer's wording with the company's legal name (P36 "51") is the longest wait of the launch and nothing in this change can shorten it.
- **Launch is not held for stragglers** (decision 198): a row not on `main` at the rehearsal opens later by its own change; the runbook marks which steps it skips.
- **Rehearsal data is thrown away before the friends arrive** (D-4): the final restore removes the rehearsal accounts, their agents, every reading and the synthetic rows. The project account, its project agents, the open collections, their cuts and the scans stay. He signs up on production as an ordinary person, at the soft launch or after the switch (decision 197).
- **The friends' work is kept** (D-11, P274): from the soft launch on, no restore runs except as disaster recovery, since one would erase it. He adds each friend's address to the preview host's Access application (friends count toward the free plan's 50 users [estimated: Cloudflare's plan page, not read today]); each friend meets Cloudflare's emailed code before the site's own sign-in, signs in by email (GitHub sign-in waits for the switch), and at the switch signs in again at `stillalone.org` and points their agent there, as his note to them says.
- **Publication stays paused through the soft launch** (D-11): `archive` gets nothing until the switch, then the friends' settled documents publish in order. Until then their finished texts live in the database, R2 and the nightly exports only, an accepted risk for the length of the soft launch.
- **The launch date is the soft launch's day** (D-11): row 21 counts Founding volunteer, the activity strip and seasons from it, so the friends' first work counts; Founding volunteer then goes to first accepted work in the soft launch's month, and a public volunteer whose first work falls in a later month does not earn it.
- **A minute or two without an answer** while the two domains move from the Coming soon Worker to production [estimated, not measured] (D-7); his approval of the proposal accepts it.
- **Dependencies are named, not skipped:** a row, a giving account or the staging archive side that is not ready goes to him as "defer or wait" (D-2).
- **Cost:** $0 a month more expected [estimated: `design.md` → Cost]: the load test writes about 29.2 million of the 50 million D1 rows included a month [estimated: `docs/d1-size-and-cost.md`], so one load a month fits and a second returns to him first (about $1.00 per million above); one more Access application is free [estimated: Cloudflare's plan page, not read today]. Already approved elsewhere and listed in `design.md` → Cost: 10 ALGO from his wallet at launch (`add-algorand-stamp`), the scans ceilings (P254, 308.1a). Any measured figure above an allowance or a ceiling returns to him before the step goes on (P155).
- **His answers are recorded** in `design.md` → Answers (P270, P272, P274): `site` public with its history as is; his agents keep write access to `index`; Rankings reads limited to 1 second and the included 25 billion rows a month, a slightly looser limit acceptable if 1 second proves overkill, and running totals owed before about 0.75 million award rows; the Zero Trust team name kept; Claude for Open Source stays on the board until 20 outside pull requests merge; Grok for Builders on launch day as the last step; the soft launch; the proposal approved. No question is open.

## Capabilities

### New Capabilities

- `launch-rehearsal`: the dress rehearsal on production, the restore test, the load test, the restricted-material check, the switch to public, the stranger's verification, and the loader's production credential.

### Modified Capabilities

None in `openspec/specs/` (empty until earlier rows are archived). Row 29's loader rule (`collection-onboarding`, "Loader inputs and targets") changes; `add-blue-book-images` modifies the same requirement and neither is archived, so its delta is written at build against whichever text has landed (`design.md` D-3).

## Impact

- **Edits, with callers of changed interfaces:**
  - `scripts/load-scans.ts`: the client that reads the scan credential takes the environment (`stillalone/cloudflare-r2/staging/site` or `stillalone/cloudflare-r2/prod/site`) and stops on a missing or inactive one; both production refusals go (apply and opening check). No exported interface; its callers are the `npm run load-scans` command and `scripts/load-scans-test.ts`.
  - `wrangler.jsonc` (`env.production` only): database id, routes, `send_email`, analytics vars.
  - Row 21's `launchDate` (`add-profiles-and-badges`, where its build puts it).
- **New files:** `docs/launch.md` (the runbook), `docs/launch-rehearsal.md` (the measured results).
- **Tests that change:** `scripts/load-scans-test.ts` (production apply and opening check ask for the production credential; staging unchanged; a missing credential stops).
- **Outside the repository:** the synthetic-data generator of the load test (D-5), kept with the rehearsal's records.
- **Not touched:** `src/` except `launchDate`, migrations, every page and asset, staging's configuration, the other repositories' code.
- **Knowledge layer, in the implementation:** `README.md` ("Production deploys stay manual until the launch rehearsal" and the loader line), `CLAUDE.md`, `AGENTS.md` ("Where things live", "State": the site is public), `docs/decisions.md`, `docs/collection-opening.md` (the production row and paragraph, stale since P254).
- **Depends on:** rows 28, 29, 30, 32 and 33 (decision table of the brief), and every launch step other rows left (D-2), above all row 25's reviewed Terms (P78), `add-blue-book-images` (its copies in production before the rehearsal), `add-radio-pulses-kit` (311.1a), row 14 task 7.4 with `add-algorand-stamp`'s TestNet run, and row 15's outsider record before the switch (D-8).
- **Outside the repository (Fred):** every step that needs his Cloudflare, GitHub, Google, X or YouTube sign-in (`tasks.md`, marked "Fred").

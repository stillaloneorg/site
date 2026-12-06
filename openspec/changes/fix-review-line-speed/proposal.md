## Why

A staging check on 2026-12-04 found that the signed-out Review line page, `/review/line`, misses the site's mobile performance budget. Lighthouse mobile scored it 90 and 91 on staging, against a floor of 95, with an LCP of 3.5 s against 2.5 s. The local runs of the stopped job `fix-review-line-budget` scored 89. Two causes were measured:

- **The scan is the page's largest paint.** It is the stored original, 443 KB on staging, and it was sent with `no-store`, so the browser downloaded it again on every line view and every "Next line".
- **The line route was slow.** It answered in about 1.2 s on staging, against 0.2 s for `/review`. A trace with staging-like latency showed eight D1 and R2 rounds in sequence.

That job measured both levers. Neither can reach the budget. The score follows the scan's bytes: with the full-size scan it stays at 89 whether the server answers in 1.07 s or in 0.41 s. A 140 KB copy of the same scan scores 96 to 98 locally, even with today's slow route. A smaller copy costs storage, and the owner decides storage costs (P155).

The owner chose option (a) on 2026-12-04 ("310b", P204):

- Ship the faster route and the browser caching now, at no cost.
- Accept that this one page stays under the phone budget until a later change, expected to be `add-blue-book-images`, gives each scan a display-size reading copy.
- Write the exception where the rule lives.

## What Changes

- **Faster line route, `src/desk/settle.ts` and `src/desk/review.tsx`.** For a signed-out visitor, the line route now makes its D1 and R2 calls in 3 rounds instead of 8:
  - round 1: the pick, with the frame's projects and totals beside it;
  - round 2: the pair query;
  - round 3: both reading texts, the scan's head, the page count and the document's lines.

  The queries, the rows they read and the page are the same as before. The pair query still runs alone, before anything else, and carries every guard. The signed-in route shares round 3, because `pairedLine` serves both. Its offer and frame still run in sequence as before.
- **Browser cache for a visitor's scan, `src/desk/review.tsx`.** A 200 scan response to a visitor who is not signed in carries `Cache-Control: private, max-age=86400` and `Vary: Cookie`. Only the visitor's own browser may keep it, never a shared cache. A signed-in person's scan response and every 404 stay `private, no-store`.
- **Fetch priority.** The scan frame's image gets `fetchpriority="high"`. The thumbnail and the whole-page image do not.
- **The budget's exception, `specs/site-shell/spec.md`.** The signed-out line page is exempt from the mobile performance score and the LCP limit until it shows a display-size reading copy of the scan. Every other part of the budget still applies to that page, and every other page keeps the whole budget.
- **Records.** `CLAUDE.md` and `AGENTS.md` (byte-identical), and decision row 198 in `docs/decisions.md`.

Not built:
- a smaller copy, resizing or re-encoding of a scan, and any new storage;
- a change to what the route returns;
- a new query, index or migration;
- any visible change.

## What Fred should know

- **Ease of use:** a visitor's "Next line" on the same page no longer downloads the scan again (about 443 KB a view on staging today). The route answers in about 0.4 s instead of 1.0 s locally, with staging-like latency. The phone score of this page stays at about 89 to 91 until the reading copy lands.
- **Cost:** none. The route reads the same rows, and nothing is stored.
- **Not covered:** the signed-in line page loads the same full-size scan and was not measured. The exception does not name it, so the integrator decides whether it needs one.

## Capabilities

### Modified Capabilities

- `site-shell` (row 01, `add-design-system`): the requirement "Performance budget" gains the one exception and one scenario. Its base is `openspec/changes/add-design-system/specs/site-shell/spec.md`, which is merged on `main` and not yet archived. This delta stands against that unarchived change until the housekeeping archive.

## Impact

- **Code:** `src/desk/settle.ts` (`pairedLine`, `rawText`, `offerLines`) and `src/desk/review.tsx` (the `/line` and `/scan` handlers, the Review middleware, `ScanFrame`).
- **Tests:** `test/settle-queue.test.ts`.
- **Interfaces:** none changes. `pairedLine` and `rawText` are module-private; `publicLine` and `nextLine` keep their signatures and results.
- **Database:** none.

## Why

Three things got in the way of a person using the site, in the owner's words (round "U1a", approved 2026-12-15):

- "one page we need to fix is the one we sign in and accept the terms it's very ugly". The pages of the sign-in flow were a narrow column of unstyled parts, with no hierarchy and the Terms as one long list.
- "the default zoom is leaving the actual line out of sight, i have to click to view full page". Review's frame opened enlarged on the line's estimated height. On a form the readings' line number says little about the height, so the frame often showed another part of the page.
- The rail's counts included lines on pages the person's own agents read, which Review never offers them.

## What Changes

- **Sign-in flow:** every page shows its heading beside one card with one primary action, stacked on a phone. The Terms keep their sentences and version; sign-up draws a short label beside each. New stylesheet `public/assets/accounts/v1/accounts.css`, linked only by these pages. "Check your email" has no primary button, because the next step is in the mail.
- **Review's scan:** the frame opens on the whole width of the page. Where the estimate can be trusted it shows the strip around the line with a band on it; elsewhere it shows the whole page and says "place uncertain". Zoom, "Whole page" and their keys stay. Double-click now centres the point clicked (it used the wrong origin before), leaving the zoom returns to the first view, the page opens scrolled to the scan once, and an answer no longer scrolls the scan out of view. `public/assets/review/v5/`.
- **Review's rail:** a signed-in person's counts are the lines Review can offer them (open collections, a scan that can be shown, two readings, not their own agents'), for each collection and for all of them. Signed out nothing changes. One query gives these counts and the sentence under "This session", in place of the separate own-line count. Choosing a collection leaves a Document's own lines.

No migration, binding, route, event or ledger change. Invariants 3, 4, 12 and 13 are untouched.

## What was left out

- A real place for each line. It needs the reader to return coordinates; the estimate with a fallback solves the report without it.
- The header figure "Lines waiting", the Settle tab's count and "Come back tomorrow" stay the shared totals, so they can be higher than the rail.
- Practice keeps `review/v2/review.css`, and the "Sign in to continue" card on other pages keeps the form column.

## Risks

- The limits (30 lines, a tenth of the page, 7% margins) were tried on two invented pages, not measured on real scans. A wrong guess shows the whole page, or a band near the line with the page's whole width around it.
- A page shown whole has smaller letters than the old enlarged strip; reading it may take one zoom.
- Every signed-in Settle page now walks the open lines of every open collection for the rail, about 8 to 11 rows per open line for an owner and 4 for a person without agents (estimated). The figures are in `docs/settle-queue-cost.md`.

## Capabilities

### Modified Capabilities
- `sign-in`: the layout of the flow's pages.
- `accounts`: the words shown when the Terms box is not ticked.
- `settle-queue`: the rail's counts and the scan frame's default view.

## Impact

`src/accounts/{routes,session,terms}.tsx`, `src/design/components.tsx`, `src/desk/{review.tsx,settle.ts}`, `public/assets/accounts/v1/`, `public/assets/review/v5/`, tests and documentation.

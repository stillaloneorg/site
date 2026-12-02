## Why

The header, the footer and the GitHub "Sponsor" button (`.github/FUNDING.yml`) all point to `/support`, which answers the 404 page. Roadmap shows "Support this" as plain text until this row opens the page (row 25's spec). Fred approved the Support page, option B "Follow one line" with Stripe and Patreon tabs and eight crypto networks (decisions 158, 164, 166), and the film "The plan" ends on "Support this". Walkthrough items R091 to R093 and R095 ask for return states after paying, a way to manage a monthly gift, rails shown only when ready, and mail drafts for large gifts and for documents. Decision P91 starts this row before the first slice run; Fred creates the Stripe and Patreon accounts and gives the crypto addresses later, so every payment destination is a marked placeholder here.

## What Changes

- **`GET /support`**, server-rendered with row 25's `staticPage` (current "Support", its film script; the page links its own stylesheet), in the approved order: the first screen; "What we are building" (the timeline, the map of connections and the full search, drawn as static SVG and labelled future tools); "Why keep looking?" with the film "The plan", a "Support this" link to Give money, and "0 aliens confirmed. We publish that too."; Give money; Bring us the missing file; Give time; What money never buys; Supporters.
- **Give money** with two tabs that work without JavaScript, "Stripe" and "Patreon":
  - Stripe: "One time" opens a Stripe-hosted Payment Link where the donor types any amount; "Monthly" offers 5, 20 and 100, each its own Payment Link, labelled with the amount, currency and period Fred verified for it; "Manage my monthly gift" opens Stripe's hosted customer portal. No Stripe script, no secret key, no webhook, no card form on the site.
  - Patreon: one outbound link to one plain membership with no perks.
  - "Or send crypto": up to eight rows (BTC, ETH, SOL, ALGO, SUI, ADA, XMR, ZEC): name, address in monospace and "Send only <coin> on the <network> network." QR codes come with the change that sets the first address.
  - "What gifts pay for", in the mockup's words with the rights limit; "Underwrite a build" as one prefilled mail draft per subject ("Write to the founder about the map"), since carrying a chosen chip into one button needs a script.
- **Every destination is a placeholder:** one file, `src/support/rails.ts`, holds per environment one entry for each payment link, the portal link, the Patreon link and the eight addresses, each `UNSET` and marked `PLACEHOLDER — UNSET`. A set entry carries what Fred verified (amount, currency and period; network; for ZEC, shielded only). An unset, malformed or incomplete entry is hidden with its choice; the others keep working (R093: show only what is ready). With nothing ready, Give money reads "Giving is not open yet." No key, id, link or address is written by this change.
- **Return after Stripe:** `/support?gift=thanks` (the address Fred sets as the Payment Links' confirmation page) thanks the visitor without asserting a payment or a receipt, tells an unsure donor to write before trying again, points to the portal, and records nothing.
- **Supporters, in order of arrival:** a reviewed file in Git, `src/support/supporters.ts`, that Fred edits by pull request: date, the name the supporter asked for or "anonymous" (or no row, if they ask), and how they helped. Empty at first: "No supporters listed yet." No amounts. The project email is offered for being listed, changed or removed.
- **Bring us the missing file:** the four cards and "Tell us what you have" as a prefilled mail draft (reference, rights, contact).
- **Give time:** "Connect an agent" (to Agent setup) and "Settle a line" ("Settling is not open yet." until row 11), with the published lines-waiting total and its time, or a gap.
- **Roadmap:** "Support this" becomes a link to `/support`.
- **Money handling reviewed alone:** the rails file, every rail's rendering, the return notice, the supporters list and the mail drafts go in one commit with their tests, reviewed by someone other than the writer before the page; findings, fixes and Fred's acceptance are recorded. No rail is enabled by this change; Fred enables each one by a pull request setting its entry.

Left out: a local amount field and Stripe Checkout Sessions created by the Worker (Open Question 4), webhooks and the `gift` event, Pix, payment-provider scripts or embeds, budget figures or progress bars, catalogue counts and the gap list's sizes (Open Question 6), "agents working now", per-gift crypto addresses, stablecoins (Open Question 2), Copy buttons (one deferred script per page; D-1), QR codes (all addresses start unset; D-6).

## What Fred should know

- Nothing here takes money until you put real links and addresses in `src/support/rails.ts` by a pull request in which you record that you checked each value; until then Give money reads "Giving is not open yet."
- Before launch, outside the build: your accountant on booking gifts and on DeCripto; whether the crypto addresses are yours or the company's; Patreon payout to Brazil and a no-benefit tier; in Stripe, the Payment Links, their confirmation page, the customer portal link, whether receipt emails are on, and the optional "Name to list" field. Each value you add is checked by you against the provider's dashboard.
- Eight Open Questions in `design.md`; three come word for word from the giving research.

## Capabilities

### New Capabilities

- `support`: the Support page, its giving rails and placeholders, the return state and the supporters list. The reviewed-alone rule for money handling is a build process (D-10, tasks 1.4), not a page requirement.

### Modified Capabilities

None in `openspec/specs/` (empty until earlier rows are archived). The delta modifies the unarchived contract of row 25:

- `static-pages` (row 25, `add-static-pages`): Roadmap's "Support this" becomes a link to `/support`.

## Impact

- **New files (build):** `src/support/page.tsx`, `src/support/rails.ts`, `src/support/supporters.ts`, `public/assets/support/v1/support.css`, `test/support.test.ts`.
- **Edits outside the new files, named:**
  - `src/index.tsx`: one `// row 28` block registering `GET /support`.
  - `src/pages/roadmap.tsx`: "Support this" as a link; `test/static-pages.test.ts`: the matching assertion.
  - `scripts/gallery-screenshots.sh`: one `/support` capture.
- **Not touched:** `src/design/`, `src/pages/page.tsx`, `src/design/film.tsx`, `public/assets/static-pages/v1/` (reused, not edited), `public/assets/v2/tokens.css`, `.github/FUNDING.yml` (already points to `/support`), `wrangler.jsonc`, `migrations/`, `src/desk/` (read-only use of `readTotals`), `test/design.test.ts`, `test/database-operations.test.ts`.
- **Database:** no migration. One primary-key read of `totals` through `readTotals`.
- **Secrets:** none needed. If Open Question 4 is answered (b), a Stripe secret key becomes a Worker secret Fred sets; never a file.
- **Knowledge layer, in the build:** `README.md`, `CLAUDE.md`, `AGENTS.md` ("Where things live": Support page, rails file, supporters file; "State"), `docs/decisions.md`.
- **Parallel rows (P91):** 19, 22, 24 and 33 edit `src/index.tsx` in their own blocks. Whichever merges second rebases and runs both rows' tests.

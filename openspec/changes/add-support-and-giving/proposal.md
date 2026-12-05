## Why

The header, the footer and the GitHub "Sponsor" button (`.github/FUNDING.yml`) all point to `/support`, which answers the 404 page. Roadmap shows "Support this" as plain text until this row opens the page (row 25's spec), and Home's Support block shows "Not available yet" until this row fills it (row 23, `src/home/page.tsx:467`). Fred approved the Support page, option B "Follow one line" with Stripe and Patreon tabs and eight crypto networks (decisions 158, 164, 166), and the film "The plan" ends on "Support this". Walkthrough items R091 to R093 and R095 ask for return states after paying, rails shown only when ready, and mail drafts for large gifts and for documents. On 2026-12-04 Fred decided the giving accounts (P239): the receiver is his Brazilian company; Patreon and Buy Me a Coffee carry the same tiers in USD; X Subscriptions and YouTube memberships wait; the page goes public at launch. On the same day he answered the proposal's nine questions (P260, P261): Stripe one-off only through Payment Links, USDC and more coins, no tiers or catalogue figures on the site, ZEC shielded only, and each giving link on its own provider's host. Patreon is not launched and Buy Me a Coffee's memberships stay unpublished until launch, so every payment destination is a marked placeholder here.

## What Changes

- **`GET /support`**, server-rendered with row 25's `staticPage` (current "Support", its film script; the page links its own stylesheet), in the approved order: the first screen; "What we are building" (the timeline, the map of connections and the full search, drawn as static SVG and labelled future tools); "Why keep looking?" with the film "The plan", a "Support this" link to Give money, and "0 aliens confirmed. We publish that too."; Give money; Bring us the missing file; Give time; What money never buys; Supporters.
- **Give money** with up to three provider tabs that work without JavaScript, "Stripe | Patreon | Buy Me a Coffee" (the third follows P239):
  - Stripe: "Give once" opens a Stripe-hosted Payment Link where the donor types any amount. One-off only; monthly giving goes through Patreon and Buy Me a Coffee (answer 1). No Stripe script, no secret key, no webhook, no card form on the site, no money code.
  - Patreon: one link to the project's Patreon page, where its tiers are, monthly or yearly.
  - Buy Me a Coffee: one link to the project's Buy Me a Coffee page, where its one-off gifts and memberships are.
  - The page names no tier and no price of either platform (answer 9).
  - "Or send crypto": up to nine rows, each one coin on one network: BTC, ETH, SOL, ALGO, SUI, ADA, NIGHT (shown as "Midnight"), XMR and ZEC on their networks (NIGHT on Cardano); the ETH and SOL rows also accept USDC and USDT, the ALGO and SUI rows USDC, on the same address (answer 2, P280). One rule for every row: name, address in monospace and "Send only <coin> on <network words>." ZEC only to a shielded address (answer 7). No QR codes.
  - "What gifts pay for", in the mockup's words with the rights limit, then decision 194's sentence on the founder's company in Brazil; "Underwrite a build" as one prefilled mail draft per subject ("Write to the founder about the map"), since carrying a chosen chip into one button needs a script.
- **Every destination is a placeholder:** one file, `src/support/rails.ts`, holds per environment one entry for the Stripe link, the Patreon link, the Buy Me a Coffee link and the nine addresses, each `UNSET` and marked `PLACEHOLDER — UNSET`, and the allowed hosts of each provider, compared whole so a look-alike link is refused (answer 8). A set entry carries what Fred verified (for the Stripe link, that the donor types the amount; for an address, that it receives its coin on its network). An unset, malformed, wrong-host, transparent-ZEC or incomplete entry is hidden with its choice; the others keep working (R093: show only what is ready). With nothing ready, Give money reads "Giving is not open yet." No key, id, link or address is written by this change; the official Patreon and Buy Me a Coffee addresses (P223 SD10b) go into production's block in Fred's launch pull request.
- **Return after Stripe:** `/support?gift=thanks` (the address Fred sets as the Payment Link's confirmation page) thanks the visitor without asserting a payment or a receipt, tells an unsure donor to write before trying again, and records nothing.
- **Supporters, in order of arrival:** a reviewed file in Git, `src/support/supporters.ts`, that Fred edits by pull request: date, the name the supporter asked for or "anonymous" (or no row, if they ask), and how they helped. Empty at first: "No supporters listed yet." No amount, tier or platform. The project email is offered for being listed, changed or removed.
- **Bring us the missing file:** the four cards and "Tell us what you have" as a prefilled mail draft (reference, rights, contact).
- **Give time:** "Connect an agent" (to Agent setup) with the published agents of the last 24 hours, and "Settle a line" (to `/practice`, as on Home) with the published lines waiting for a person, each with its time, or a gap.
- **Home's Support block**, as drawn: the founder-and-donations line, "Donate" and "Become a sponsor" into `/support`, and the three latest supporters or "No supporters listed yet."
- **Roadmap:** "Support this" becomes a link to `/support`.
- **Money handling reviewed alone:** the rails file, every rail's rendering, the return notice, the supporters list and the mail drafts go in one commit with their tests, reviewed by someone other than the writer before the page; findings, fixes and Fred's acceptance are recorded. No rail is enabled by this change; Fred enables each one by a pull request setting its entry.

Left out: monthly Stripe links and the customer portal (answer 1), a local amount field and Stripe Checkout Sessions created by the Worker (answer 4), webhooks and the `gift` event, Pix, payment-provider scripts or embeds, the platforms' tiers and prices (answer 9), X Subscriptions and YouTube memberships (P239), budget figures or progress bars, the catalogue figures and the gap list (answer 6), per-gift crypto addresses, Copy buttons (one deferred script per page; D-1), QR codes (all addresses start unset; D-6), a launch switch.

## What Fred should know

- Nothing here takes money until you put real links and addresses in `src/support/rails.ts` by a pull request in which you record that you checked each value; until then Give money reads "Giving is not open yet." Patreon and Buy Me a Coffee have no test mode, so only production's entries for them are ever set, at launch.
- Your P239 decisions and your answers to the nine questions (P260, P261) are recorded under "Answers" in `design.md`; no question is left open.
- Before launch, outside the build: your accountant (Simples annex, export of services, NFS-e per payout, W-8BEN-E statuses, DeCripto, and whether memberships that give something may still be called gifts or donations); whether the crypto addresses are yours or the company's; Patreon tax and payout; Buy Me a Coffee's payout check; in Stripe, which account the site's Payment Link uses, its confirmation page, whether receipt emails are on, and the optional "Name to list" field; for crypto, the nine addresses, the Algorand address opted in to the USDC asset first, NIGHT received on Cardano, and a ZEC address with no transparent receiver.

## Capabilities

### New Capabilities

- `support`: the Support page, its giving rails and placeholders, the return state, the supporters list and Home's Support block. The reviewed-alone rule for money handling is a build process (D-10, tasks 1.4), not a page requirement.

### Modified Capabilities

None in `openspec/specs/` (empty until earlier rows are archived). The delta modifies the unarchived contract of row 25:

- `static-pages` (row 25, `add-static-pages`): Roadmap's "Support this" becomes a link to `/support`.

Home's Support block is added as a `support` requirement rather than a delta of row 23's unarchived `add-home-and-work`, whose spec does not name the block (its design lists it as waiting for row 28).

## Impact

- **New files (build):** `src/support/page.tsx`, `src/support/rails.ts`, `src/support/supporters.ts`, `public/assets/support/v1/support.css`, `public/assets/home/v2/home.css` (a copy of v1 plus the two drawn `.sponsors` rules), `test/support.test.ts`.
- **Edits outside the new files, named:**
  - `src/index.tsx`: one `// row 28` block registering `GET /support`.
  - `src/home/page.tsx`: the Support block filled and the v2 stylesheet linked; `test/home-and-work.test.ts`: the "Support Not available yet" assertion (line 1211) becomes the filled block.
  - `src/pages/roadmap.tsx`: "Support this" as a link; `test/static-pages.test.ts`: the matching assertion.
  - `test/design.test.ts`: `/support` added to "Rendered pages and their headers carry no egg".
  - `scripts/gallery-screenshots.sh`: one `/support` capture.
- **Not touched:** `src/design/`, `src/pages/page.tsx`, `src/design/film.tsx`, `public/assets/static-pages/v1/` (reused, not edited), `public/assets/home/v1/` (kept for cached pages), `public/assets/v4/tokens.css`, `.github/FUNDING.yml` (already points to `/support`), `wrangler.jsonc`, `migrations/`, `src/desk/` (read-only use of `readTotals`), `src/tracking/` (row 33's middleware applies as on every page).
- **Database:** no migration. One primary-key read of `totals` through `readTotals`.
- **Secrets:** none, and none later: Payment Links need no Stripe secret on the server (answer 4).
- **Knowledge layer, in the build:** `README.md`, `CLAUDE.md`, `AGENTS.md` ("Where things live": Support page, rails file, supporters file, Home's v2 stylesheet; "State"), `docs/decisions.md`.
- **Parallel rows:** rows in flight edit `src/index.tsx` in their own blocks and `src/home/page.tsx` in their own slots. Whichever merges second rebases and runs both rows' tests.

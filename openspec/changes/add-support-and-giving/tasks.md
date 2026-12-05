## 1. Money surface first, reviewed alone (D-10)

- [x] 1.1 Tests (`test/support.test.ts`, Vitest in the Workers pool; the Give money and supporters render functions take rails, hosts and supporters as arguments; page and route tests are section 2's): every rail unset ("Giving is not open yet.", no tab, no crypto section); one provider set shows without tabs; two set show only their two tabs; all three set give "Stripe | Patreon | Buy Me a Coffee", switchable without JavaScript, each with its D-4 words and no monthly switch, preset or portal link; the Stripe side's monthly sentence naming only the ready platforms; missing verified field, `http:` link, link with a user name, link on another provider's host, look-alike hosts (`give.example.net`, `xgive.example`, a port) and address with white space or non-ASCII characters refused while a sibling works; a ZEC address starting `t1` refused and one starting `zs1` shown; the shipped file's entries are all `UNSET` in both blocks, set entries pass the checks, staging's Patreon and Buy Me a Coffee entries are `UNSET` and no set value is in both blocks; the return notice's words assert no payment or receipt; a ready crypto row shows its text and its network line, one rule for the nine entries (Ethereum's words for ETH, "the <network> network" for the rest), and the ETH, SOL, ALGO and SUI rows name the stablecoins they also accept (P280); supporters empty, ordered, named, "anonymous · crypto"; no amount, tier, platform, email, reference or handle rendered; the mail drafts' subjects ("Underwrite a build: the map") and bodies. Test values are inert strings and URLs on example domains, never real-looking addresses or provider ids.
- [x] 1.2 `src/support/rails.ts`: the D-3 entries per environment (the one-off Stripe link, Patreon, Buy Me a Coffee, the nine coin-and-network addresses of D-6), all `UNSET`, each marked `PLACEHOLDER — UNSET`, the hosts of each provider (`patreon.com` and `www.patreon.com`, `buymeacoffee.com`, none for Stripe, compared whole) and the checks, ZEC's `zs1`/`u1` start among them; the rendering of each rail (ready, unset, refused) and of the provider tabs (D-4); the return notice (D-5); the mail drafts (D-8).
- [x] 1.3 `src/support/supporters.ts`: the empty list, its type and its rendering (D-7).
- [ ] 1.4 One commit with 1.1 to 1.3 and no page layout, route or drawing, tests passing; review by a reviewer other than the writer against D-10's list; findings, fixes and Fred's acceptance recorded in the pull request.

## 2. Page

- [x] 2.1 Tests (route, with both measurement IDs empty as shipped): every rail unset gives no off-origin link inside `main` but the film's and `mailto:`; no destination, amount or currency chosen by a request parameter; `/support?gift=thanks` twice, and refreshed, writes no event, ledger or acknowledgement row and no Worker log line; the section order, its contents (four groups, checks, exclusions, four things money never buys) and current menu item; cache headers for a visitor and a signed-in person; the ids `give`, `missing`, `time` and `underwrite`; the film link, "Support this" to `#give`, and no YouTube resource before Play; Give time's two totals as 0 with their time and as "Not available right now" on a failed read; "Connect an agent" targets `/agent-setup`, which serves the sign-in card signed out and the setup page signed in; "Settle a line" targets `/practice`; no tier name or platform price, no catalogue count and no gap list in the page; only the shell's inline script and `pages.js`; every fetched resource same-origin; no colour literal in the rendered HTML's `fill`, `stroke` or `style`.
- [x] 2.2 `src/support/page.tsx` through `staticPage`, linking `support.css` from its content (D-1, D-2), the crypto section's layout (D-6), around the money pieces of section 1 (which own the tabs).
- [x] 2.3 The static SVG drawings, labelled illustrations and future tools, with `currentColor` and plain classes (no token name in an attribute; D-9); measure their bytes.
- [x] 2.4 `src/index.tsx`: a `// row 28` block registering `GET /support`.
- [x] 2.5 `public/assets/support/v1/support.css` from tokens only (D-9); record its bytes.
- [x] 2.6 `test/design.test.ts`: add `/support` to "Rendered pages and their headers carry no egg"; it passes.

## 3. Home's Support block (D-11)

- [x] 3.1 `test/home-and-work.test.ts`: the assertion "Support Not available yet" (line 1211) becomes the filled block with an empty list, and a render with four supporters shows the last three, oldest first, name and date only.
- [x] 3.2 `src/home/page.tsx`: the block as drawn (`home-fold-a.html:1535`–`:1540`), "Donate" to `/support#give`, "Become a sponsor" to `/support#underwrite`, the list from `src/support/supporters.ts`.
- [x] 3.3 `public/assets/home/v2/home.css`: a copy of v1 plus the two `.sponsors` rules from tokens; Home links v2; v1 stays.

## 4. Roadmap link

- [x] 4.1 `test/static-pages.test.ts`: the Roadmap assertion becomes "Support this" links to `/support` (the modified scenario).
- [x] 4.2 `src/pages/roadmap.tsx`: "Support this" as a link.

## 5. Checks before the pull request

- [x] 5.1 `scripts/gallery-screenshots.sh`: one `/support` capture; run it at 1440, 1024 and 390 px, light and dark, against `13-design/round2/support.html`, and Home's band against `13-design/round3-row23/home-fold-a.html`. Locally, render Give money with the three-provider test fixture (example values) in a browser with JavaScript disabled and switch the tabs by keyboard.
- [x] 5.2 Local throttled mobile Lighthouse for `/support` and `/`, each meeting the budget (performance at least 95, LCP at most 2.5 s, CLS at most 0.1); raw and gzipped bytes of HTML, CSS, script, poster and drawings; the LCP element.
- [x] 5.3 `npm run typecheck`, `npm test`, `openspec validate add-support-and-giving --strict`; signed-off commits.

## 6. Staging run (owed, behind Access)

- [ ] 6.1 With every rail unset: the page, signed in and out, both themes; header, footer and Home reach it (the GitHub Sponsor button points to production and is checked after the production deploy); keyboard, focus, no JavaScript, no horizontal scroll, reduced motion; a cold load records no request to Stripe, Patreon, Buy Me a Coffee, YouTube or any QR service before Play, and the YouTube requests only after it. Access credentials used by the checks are scoped to the staging origin; logs and captures checked for any key or link before they are kept.
- [ ] 6.2 Lighthouse, LCP and CLS for `/support` and `/`, each meeting the same budget; field INP owed until there is traffic.
- [ ] 6.3 When Fred sets a Stripe test-mode link on staging (with its host added to the list): completion and the return to `/support?gift=thanks`, Back from Stripe before paying, a failed card; report to Fred what Stripe does in each case, and whether a receipt email arrives, which test mode may not send (owner tasks).

## 7. Knowledge layer

- [x] 7.1 `README.md`, `CLAUDE.md`, `AGENTS.md` ("Where things live": Support page, `src/support/rails.ts` and its pull-request rule, `src/support/supporters.ts`, Home's v2 stylesheet; "State"), `docs/decisions.md` (P239, P260 and P261, and D-10).

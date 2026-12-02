## 1. Money surface first, reviewed alone (D-10)

- [ ] 1.1 Tests (`test/support.test.ts`, Vitest in the Workers pool; the page render function takes rails and supporters as arguments, and only the shipped files go through the route): every rail unset ("Giving is not open yet.", no off-origin link but the film's and `mailto:`); one rail set with its amount, currency and period printed from its entry and no tabs; missing field, `http:` link, link with a user name and address with white space or non-ASCII characters refused while a sibling works; the shipped file's set entries pass the checks and no set value is in both blocks; no destination, amount or currency chosen by a request parameter; `/support?gift=thanks` twice, and refreshed, writes no event, ledger or acknowledgement row and no log line and asserts no payment or receipt; a ready crypto row shows its text and its network line (ETH's own wording); supporters empty, ordered, named, "anonymous · crypto"; no amount, email, reference or handle rendered; the mail drafts' subjects ("Underwrite a build: the map") and bodies. Test values are inert strings and URLs on example domains, never real-looking addresses or provider ids.
- [ ] 1.2 `src/support/rails.ts`: the D-3 entries per environment, all `UNSET`, each marked `PLACEHOLDER — UNSET`, and the checks; the rendering of each rail (ready, unset, refused); the return notice (D-5); the mail drafts (D-8).
- [ ] 1.3 `src/support/supporters.ts`: the empty list, its type and its rendering (D-7).
- [ ] 1.4 One commit with 1.1 to 1.3 and no page layout or drawing, tests passing; review by a reviewer other than the writer against D-10's list; findings, fixes and Fred's acceptance recorded in the pull request.

## 2. Page

- [ ] 2.1 Tests: the section order, its contents (four groups, checks, exclusions, four things money never buys) and current menu item; cache headers for a visitor and a signed-in person; the film link, "Support this" to `#give`, and no YouTube resource before Play; lines waiting as 0 with its time and as a gap on a failed read; "Connect an agent" targets `/agent-setup`, which serves the sign-in card signed out and the setup page signed in; "Settling is not open yet." with no link; only the shell's inline script and `pages.js`; every fetched resource same-origin; no colour literal in the rendered HTML's `fill`, `stroke` or `style` (`test/design.test.ts` reads CSS only; it stays unchanged and green).
- [ ] 2.2 `src/support/page.tsx` through `staticPage`, linking `support.css` from its content (D-1, D-2), the tabs as radio inputs (D-4), the crypto section's layout (D-6), around the money pieces of section 1.
- [ ] 2.3 The static SVG drawings, labelled illustrations and future tools; measure their bytes.
- [ ] 2.4 `src/index.tsx`: a `// row 28` block registering `GET /support`.
- [ ] 2.5 `public/assets/support/v1/support.css` from tokens only (D-9); record its bytes.

## 3. Roadmap link

- [ ] 3.1 `test/static-pages.test.ts`: the Roadmap assertion becomes "Support this" links to `/support` (the modified scenario).
- [ ] 3.2 `src/pages/roadmap.tsx`: "Support this" as a link.

## 4. Checks before the pull request

- [ ] 4.1 `scripts/gallery-screenshots.sh`: one `/support` capture; run it at 1440, 1024 and 390 px, light and dark, against `13-design/round2/support.html`.
- [ ] 4.2 Local throttled mobile Lighthouse for `/support`; raw and gzipped bytes of HTML, CSS, script, poster and drawings; the LCP element.
- [ ] 4.3 `npm run typecheck`, `npm test`, `openspec validate add-support-and-giving --strict`; signed-off commits.

## 5. Staging run (owed, behind Access)

- [ ] 5.1 With every rail unset: the page, signed in and out, both themes; header and footer reach it (the GitHub Sponsor button points to production and is checked after the production deploy); keyboard, focus, no JavaScript, no horizontal scroll, reduced motion; a cold load records no request to Stripe, Patreon, YouTube or any QR service before Play, and the YouTube requests only after it. Access credentials used by the checks are scoped to the staging origin; logs and captures checked for any key or link before they are kept.
- [ ] 5.2 Lighthouse, LCP and CLS; field INP owed until there is traffic.
- [ ] 5.3 When Fred sets Stripe test-mode links on staging: completion and the return to `/support?gift=thanks`, Back from Stripe before paying, a failed card, the portal link; report to Fred what Stripe does in each case, and whether a receipt email arrives, which test mode may not send (Open Question 4).

## 6. Knowledge layer

- [ ] 6.1 `README.md`, `CLAUDE.md`, `AGENTS.md` ("Where things live": Support page, `src/support/rails.ts` and its pull-request rule, `src/support/supporters.ts`; "State"), `docs/decisions.md` (the answered Open Questions and D-10).

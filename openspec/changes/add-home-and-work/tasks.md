## 1. Before code

- [ ] 1.1 Row 11 (`add-settle-queue`) is on `main`; if not, stop: practice ends on `/review`.
- [ ] 1.2 If row 17 (`add-desk-safeguards`) is on `main`, Work calls its `deskPaused`; otherwise leave the call to row 17's build.
- [ ] 1.3 Check each "How it works" and Work-queue sentence against `main` and the launch plan; drop any claim no row will have built (D-2, D-4).
- [ ] 1.4 Under Question 1 (a): pick three lines from public-domain pages outside the first slice and the benchmark test set, crop their images, write the two readings and the reason; show them to Fred in the pull request.

## 2. Tests first (`test/home-and-work.test.ts`, Vitest in the Workers pool, real routes, `test/desk-fixtures.ts`, `test/helpers/sign-in.ts`)

- [ ] 2.1 Home signed out and signed in: both actions, the origin's agent line, the three steps, the links; no "being built"; no sample figure, handle or sponsor from the mockup.
- [ ] 2.2 Totals states on Home and Work: all zeros with the UTC time; a missing field ("Not published"); no row and a throwing read ("No totals available", no 0); stale; failed run; documents finished equal to Status's.
- [ ] 2.3 Derived stages: to read and exactly once from fixture totals; one input null leaves that stage unpublished.
- [ ] 2.4 Preview: empty desk ("No document waiting"); a waiting document named with pages and language; a held, uncut, leased or over-limit collection skipped as the desk skips it; a throwing read ("Next document unavailable"); `leases` and `events` unchanged after the request.
- [ ] 2.5 Who is doing the work: empty month, a fixture month with six people (five shown), a failed board read.
- [ ] 2.6 Film: no cross-origin `src` or `href` loaded on first render; the watch link without script.
- [ ] 2.7 Work: no open collection; open and paused collections with ids; failed project read; the pause notice when row 17 is present.
- [ ] 2.8 Practice: three examples signed out without script, right and wrong answers, Skip to `/review`, the last link; a database snapshot before and after shows no change; no `Set-Cookie`.
- [ ] 2.9 Both pages: `Cache-Control: private, no-cache`; only same-origin assets; `test/design.test.ts` passes over `home.css` (no colour literal, no egg name in visible text); `/health`, desk replies and staging `noindex` unchanged.
- [ ] 2.10 Update the placeholder assertions in `test/site.test.ts` and `test/static-pages.test.ts`.

## 3. Pages

- [ ] 3.1 `src/home/page.tsx`: D-2's sections, D-3's closing line.
- [ ] 3.2 `src/home/work.tsx`: D-4 and D-6; `src/home/practice.ts`: the examples.
- [ ] 3.3 `src/design/film.tsx`: `welcomeFilm`; copy the approved poster to `public/assets/home/v1/welcome-poster.webp` byte for byte.
- [ ] 3.4 `src/index.tsx`: remove the placeholder route; one `// row 23` block for `/`, `/work`, `/work/practice`.
- [ ] 3.5 `public/assets/home/v1/home.css`, under 4 KB, colours from tokens only.
- [ ] 3.6 `src/tracking/consent.tsx`: add `/`, `/work` and `/work/practice` to `eligible`; `test/tracking.test.ts` covers them (notice before a choice, loader only after consent, nothing third-party on first render).

## 4. Look

- [ ] 4.1 Gallery section and `scripts/gallery-screenshots.sh` entries only if a shared component is added; screenshots of Home, Work and practice in both themes at 1440, 1024 and 390 px.

## 5. Checks

- [ ] 5.1 `npm run typecheck`, `npm test` (through the machine's lock wrapper), `openspec validate add-home-and-work --strict`, `scripts/check-signoff.sh`.
- [ ] 5.2 `EXPLAIN QUERY PLAN` and rows read for the preview with several open collections, recorded in the pull request.

## 6. Staging run (owed)

- [ ] 6.1 Home, Work and practice signed in and out, keyboard, reduced motion and no script; empty desk; one real change after a reload; a failed totals run.
- [ ] 6.2 Mobile Lighthouse per page (command, score, LCP, CLS, requests, bytes), and requests before and after Play.

## 7. Names and knowledge layer

- [ ] 7.1 Names for new classes, functions and fixtures come from the easter-egg list where the meaning fits; the build brief has the rule.
- [ ] 7.2 `README.md`, `CLAUDE.md` ("Where things live", "State"), `AGENTS.md`, `docs/decisions.md` (answers to Questions 1 and 2).

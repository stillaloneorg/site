## 1. Before code

- [ ] 1.1 Row 11 (`add-settle-queue`) is on `main` and the first slice run (row 15) has ended, the prompt's prerequisites; if not, stop and ask: practice ends on `/review`, and the copy describes work that has run.
- [ ] 1.2 If row 17 (`add-desk-safeguards`) is on `main`, Work and the preview call its `deskPaused` and test the notice; otherwise leave both to row 17's build.
- [ ] 1.3 Check each sentence of the first screen, "How it works" and the Work queue explanation against `main` and `agents.txt`; drop any claim no shipped row supports; the translation, Git and stamp steps say "Planned" until rows 12 to 14 are on `main` (D-2, D-4).
- [ ] 1.4 Under Question 1 (a): pick three lines from public-domain US government pages in no registry or catalogue collection, outside the first slice and the benchmark test set, crop their images, write the two readings and the reasons, and list each page's source and public-domain basis for Fred in the pull request.
- [ ] 1.5 Compare the welcome poster with the approved asset byte for byte; record its size.

## 2. Tests first (`test/home-and-work.test.ts`, Vitest in the Workers pool, real routes, `test/desk-fixtures.ts`, `test/helpers/sign-in.ts`)

- [ ] 2.1 Home signed out and signed in: both actions, the Copy button's space reserved, the origin's agent line, the check-word, 15-minute and project-answer steps, the `/docs#start` and practice links; no "being built"; no sample figure, handle or sponsor from the mockup.
- [ ] 2.2 Totals states on Home and Work: all zeros with the UTC time; a missing field ("Not published"); no row and a throwing read ("No totals available", no 0, other sections still rendered); stale; failed run; a failing job-record read with good values; documents finished equal to Status's.
- [ ] 2.3 Derived stages from fixture totals; one input null leaves that stage unpublished.
- [ ] 2.4 Preview: empty desk; only second reads waiting ("No document waiting for a first reading"); a waiting document named with its offerable page count (a document mixing held, unreadable and uncut pages) and language; a leased document and an uncut file skipped; a collection at 174 and at 175 open lines on pages not held; a throwing read ("Next document unavailable"); `leases` and `events` unchanged after the request.
- [ ] 2.5 Who is doing the work: empty month; a tie at fifth; 40 people tied at first (five names and "and 35 more tied at place 1"); a shared track lead ("and 1 more tied"); an open track with no leader; a failed board read.
- [ ] 2.6 Film: no resource or connection hint to another origin on first render; the poster lazy with its size; the watch link without script.
- [ ] 2.7 Work: no open collection with zero totals; a paused collection with published pages left; an empty list with failed totals; open and paused collections with ids; a project whose `data` does not parse; failed project read.
- [ ] 2.8 Practice: three examples signed out without script, right and wrong answers and each choice's explanation, Skip and the last link to `/review` with the nothing-waiting line, sign-in returning to `/review` from both; an invalid `example` or `answer`; a database snapshot before and after shows no change and no `Set-Cookie` signed out; signed in, only the session's `last_seen` may change; the practice image is not lazy and has its size; no script beyond the shell's.
- [ ] 2.9 All three routes: `Cache-Control` `private, no-cache` signed out and `private, no-store` signed in; only same-origin assets; `pages.js` deferred on Home and Work; `test/design.test.ts` passes over `home.css` (no colour literal, no egg name in visible text); `/health`, desk replies and staging `noindex` unchanged.
- [ ] 2.10 Update the placeholder assertions in `test/site.test.ts` and `test/static-pages.test.ts` (the modified error-pages requirement).
- [ ] 2.11 `test/tracking.test.ts`: `/` and `/work` get the notice before a choice and the loader only after consent, nothing with empty ids, and the loader starts after paint; `/work/practice` never gets either.

## 3. Pages

- [ ] 3.1 `src/home/page.tsx`: D-2's sections, `welcomeFilm`, D-3's closing line.
- [ ] 3.2 `src/home/work.tsx`: D-4 and D-6; `src/home/practice.ts`: the examples.
- [ ] 3.3 Copy the approved poster (`15-videos/01-welcome/final/poster.webp`, 63,454 bytes on the plan copy) to `public/assets/home/v1/welcome-poster.webp` byte for byte.
- [ ] 3.4 `src/index.tsx`: remove the placeholder route; one `// row 23` block for `/`, `/work`, `/work/practice`.
- [ ] 3.5 `public/assets/home/v1/home.css`, under 4 KB, colours from tokens only.
- [ ] 3.6 `src/tracking/consent.tsx`: add `/` and `/work` to `eligible`.

## 4. Look

- [ ] 4.1 Add `/`, `/work` and `/work/practice` to `scripts/gallery-screenshots.sh`; screenshots in both themes at 1440, 1024 and 390 px; at 390 px with the consent notice shown, both actions and the agent line are above the fold.

## 5. Checks (before the pull request)

- [ ] 5.1 `npm run typecheck`, `npm test` (through the machine's lock wrapper), `openspec validate add-home-and-work --strict`, `scripts/check-signoff.sh`.
- [ ] 5.2 `EXPLAIN QUERY PLAN`, rows read and time for Home's whole view with several open collections, a throttled collection, a long run of ineligible pages and open lines on held pages, with warm and cold boards; apply D-8's fallback if P21 is missed.
- [ ] 5.3 Mobile Lighthouse per page at 390 px with the consent notice shown (command, score, LCP, CLS, requests, raw and transferred bytes), and requests before and after Play.

## 6. Staging run (owed)

- [ ] 6.1 An agent paired from Home's steps, answering "any open collection", sends `{}`. Home, Work and practice signed in and out, keyboard, reduced motion and no script; empty desk; one real change after a reload; a failed totals run.
- [ ] 6.2 Repeat 5.3 on staging.

## 7. Names and knowledge layer

- [ ] 7.1 Names for new classes, functions and fixtures come from the easter-egg list where the meaning fits; the build brief has the rule.
- [ ] 7.2 `README.md`, `CLAUDE.md` ("Where things live", "State"), `AGENTS.md`, `docs/decisions.md` (answers to Questions 1 and 2).

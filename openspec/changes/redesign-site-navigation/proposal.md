## Why

The site has grown to nine menu items and five pages that answer overlapping questions: Work, Review, Practice, Analytics and Rankings. The Sightings hub and Archive also browse the same documents. On 2026-12-18 Fred approved a navigation redesign with drawings for five pages. In his words:
- "The new designs must be world-class, absolutely stellar in UI and UX."
- On coming soon: "whatever is not yet live (collections, science work, etc) must remain in some capacity with their images because those are very inspiring exciting and show that this is just the beginning with clear projects coming soon."

Review also places the scan by an estimate (`linePlace`), which lands on the wrong line on uneven pages. Fred: "must be careful on the zoom to ensure that it's picking up the exact right line (we've had this issue in prior tests)".

## What Changes

- **Menu (NV2b):**
  - Archive · Take part · Progress · Roadmap · Support. Home is the logo.
  - Signed in: the theme button, on Home and Take part only, a pill "N lines for you" linking the settling screen (absent at 0; Fred D13a), and an avatar menu with Dashboard, Review, Profile and team, Agent setup, Account and Sign out. "My public page" leaves the menu (Fred NQ3a).
  - Signed out: the theme button and Sign in.
  - The footer's The work column becomes Archive, Take part, Progress, Benchmark, Docs. YouTube follows X under Elsewhere.
- **Home (HM1a, drawing A1):**
  - The first screen is one typed page under the lamp, with "Join the search" and "Send my AI agent" (Fred MF1d and MF2a, 22 December; it replaces the two job tickets of HM1a).
  - A signed-in person's hero shows their status line and "Settle N lines".
  - "Where the work is", "Who is doing the work" and "In numbers" give way to three doors: Read the files, Take part, See progress.
- **Take part (`/take-part`, drawing A "Two doors"):**
  - It absorbs Work, Review's landing page and Practice.
  - The settle door carries a practice line. The agent door carries the command and the next job.
  - Documents is a shelf with the selected collection's progress and oldest waiting work.
  - Coming next lists catalogued collections, and Science the registry's contests and then the 17 planned projects. How points work follows.
  - Work's language, model-family and search filters and its Documents/Science switch go.
- **Progress (`/progress`, drawing A "Every page, once"):**
  - It merges Analytics and Rankings in one scroll, with no tabs and no "Mission control".
  - Sections: the totals row, the anchor row (The record · The sky · The people · Benchmark · Points), the page wall and the collection rivers, the sky grids, activity, the boards, and the first chart of `/benchmark` with a link to the full benchmark, then points.
- **Archive (NV3a, drawing A "Atlas band"):**
  - One map, of where files are held.
  - Sighting place, sighting year, named case and collection become filters on one result list, combined with search in the URL.
  - Sighting places are lists with counts, never on the map. The Sightings hub's browsing moves here.
- **Settling screen (drawing B "Magnifier", revised):**
  - Every Review route renders bare, with a 48 px focus bar and no site menu.
  - On every page it opens on a band of the page around the estimated line, with the estimate outlined and "Look for: <the text both readings share>". ↑/↓ move the outline one line. The 3× zoom opens only on the line the person chose (Z). A and B stay visible throughout.
  - Every POST keeps its sign-in and same-origin guards, and the scan keeps its access checks and cache rules.
  - "Can't find this line on the page" (F) sends the line back like Skip, writing nothing.
  - No position is presented as certain.
- **Coming soon is a first-class state:** the drawings' own art, a stamp (In preparation, Catalogued, On the list), what opens it and one real denominator with its source. Never a disabled button, a dashed empty box or a row of bare zeros (Fred NQ1a, NQ2a).
- **Addresses:**
  - `/work`, `/practice`, `/analytics`, `/rankings` and `/sightings` answer 301 to their new page and anchor, before any session read.
  - `/review`, every `/review/*` route and post, `/work/<id>`, `/sightings/*` browse pages, `/cases/<slug>`, `/disputes/*`, `/team/*`, `/@handle` and `/benchmark` stay.
- **Dashboard (NV4a):** stays a page, reached from the avatar menu. Take part shows a one-line status that links to it.
- **Benchmark:** stays its own page.

Not in this change (one line each, in `design.md`):
- measured line positions (follow-up);
- a mixed queue across kinds;
- pages by decade;
- rank movement and other figures without a source today, including the settling screen's contact sheet and skipped count;
- live sky coverage and planned cards replaced by registry projects, until a project opens;
- a real-line preview on Take part;
- the unpicked options.

## Capabilities

### Modified Capabilities

Most of these capabilities have their base in a change merged on `main` and not yet archived, as `update-benchmark-v2` did. This delta stands against that base until the housekeeping archive.

| Capability | What changes | Base |
| --- | --- | --- |
| `site-shell` | Signed-out header, Current page marking, Signed-in header, Compact menu, Footer, Final link targets | `openspec/specs/site-shell`, `simplify-site-menu`, `add-tracking-and-consent` |
| `home-and-work` | Home as drawn; Take part replaces Work and Practice; coming soon; the catalogued list | `add-home-and-work`, `fill-home-and-work-panels` |
| `analytics-page` | Becomes Progress | `add-analytics-page`, `widen-measured-pages` |
| `rankings` | The boards move to Progress | `add-rankings`, `widen-measured-pages` |
| `archive-pages` | Filters on one list, the atlas band, coming-soon sections | `add-archive-and-document-pages` |
| `discoverability` | The hub goes; browse pages stay; sitemap and `llms.txt` | `add-discoverability` |
| `settle-queue` | The settling screen, the outline and zoom, Can't find, headings, seconds per line | `improve-signin-and-review`, `match-review-mockup`, `fix-blue-book-trial-findings` |
| `translation-pipeline` | Flag pages in the settling screen's frame | `match-review-mockup` |
| `disputes` | The Disputes count moves from a tab to the queue menu | `add-disputes` |
| `checking-engine` | Science decisions leave the tab | `add-checking-engine` |
| `profiles` | No "My public page" in the avatar menu; links to the boards go to Progress | `add-profiles-and-badges` |
| `contest-rounds` | Home and Take part show contests; Docs links Take part | `add-contest-rounds` |
| `support` | "Settle a line" links `/take-part#practice` | `add-support-and-giving` |
| `tracking-and-consent` | The measured pages list names `/progress` and `/take-part` | `show-consent-notice-by-region` |
| `design-system` | The egg sweep renders the new pages; the case filter's slug | `widen-easter-eggs` |

No new capability. Every page has an owner today: Take part takes Work's (`home-and-work`), and Progress takes Analytics' (`analytics-page`).

## Impact

- **Routes:** two new (`/take-part`, `/progress`). Five answer 301 from one block registered before the session middleware. `/review` changes content, not address. The full table and every caller are in `design.md` D-1.
- **Order:** a measurement step on a full-size local D1 (D-13), then six parts: Take part, Progress, Archive, the settling screen, the shell, Home (`design.md` Migration Plan).
- **Code:**
  - `src/design/shell.tsx`;
  - `src/accounts/session.ts` (`shellUser`) and `src/desk/settle.ts` (`sitting()`'s `control` column);
  - `src/home/page.tsx`;
  - `src/home/take-part.tsx` (new; from `work.tsx` and `practice.tsx`, which are removed);
  - `src/home/coming.ts` (new; replaces `preparingScience`);
  - `src/home/counts.ts` (`pages_finished`);
  - `src/progress/page.tsx` (new; replaces `src/analytics/page.tsx` and the route handler of `src/rankings/page.tsx`);
  - `src/benchmark/page.tsx` (exports `Card` and the logo symbol);
  - `src/archive/browse.tsx` (`pagesOf` returns its tier), `src/archive/search.ts`;
  - `src/discovery/membership.ts` (new), `browse.ts`, `pages.tsx`, `sitemap.ts`, `llms.ts` and `indexing.ts`;
  - `src/desk/review.tsx`, `src/desk/flags.tsx`, `src/disputes/review-page.tsx` and `src/science/review.tsx` (the frame);
  - `src/profiles/page.tsx`, `card.tsx`, `images.tsx`, `editor.tsx`; `src/contests/page.tsx`; `src/pages/docs.tsx`; `src/support/page.tsx`;
  - `src/index.tsx` (routes and the redirect block);
  - the callers listed in D-1.
- **Interfaces:** the shell's `user` gains `lines`, from one helper at every call site. `rankingsUrl` returns `/progress?…#people`. `secondReadWords` moves from `src/home/work.tsx` to `src/home/take-part.tsx` (caller: `test/home-and-work.test.ts`). `pagesOf` returns its tier.
- **Assets:** new versioned files in D-9. The drawings' art is inline in each page; no art file is added, except Take part's science sprite (Fred NB1a, decision 418, D-9). Tokens are unchanged.
- **Database:** no migration unless D-13 shows one is needed and Fred agrees. One more field in `collection_totals` JSON.
- **Docs to update at build** (not edited here):
  - `CLAUDE.md` and `AGENTS.md` ("Where things live", "State", invariant 11);
  - `README.md` (Analytics and Rankings);
  - `docs/home-and-work-cost.md`;
  - `docs/discoverability-cost.md`;
  - `docs/launch.md` and `docs/launch-rehearsal.md` (routes checked at launch);
  - `docs/contest-rounds-cost.md` (Work);
  - `docs/archive-pages-cost.md` (Archive reads, D-13);
  - `docs/settle-queue-cost.md` (Review reads, D-13);
  - `scripts/gallery-screenshots.sh`.
- **Decisions:** rows 396 to 408 in `docs/decisions.md`.

## Why

`GET /` still answers "Still Alone is being built." and `/work` answers 404, while the shell already links to Work. Home and Work are the first pages a newcomer sees. Decision 105 and the settled site rules give Home a piece of every main page and give people who only settle a short practice first. Decision 199 and fairness rule 4 make Work the place where a volunteer chooses between a project and the Still Alone queue. The site opens with every counter at zero, so both pages must say plainly what a person with no agent should do next, and must show true zeros, never sample figures.

## What Changes

- **Home (`GET /`)** replaces the placeholder. It is server-rendered in the shell with no new script. From top to bottom:
  - **First screen**: "Are we still alone?", one line on what the site is, and two equal actions. **Connect an agent** comes with the line to paste, a Copy button and three plain steps. **No agent? Settle a line** leads to practice.
  - **The next document waiting**: chosen by the desk's own first-read order, read-only, with "No document waiting" at zero.
  - **Right now**: documents finished, pages read twice and lines waiting for a person, from the one totals publication.
  - **Where the work is**: to read, read exactly once, read twice, lines waiting, finished, each with its unit.
  - **How it works**: four steps and the welcome film, click-to-load.
  - **Who is doing the work**: the top five this month and the track leaders, from row 19's boards.
  - **What comes next**: links to Roadmap, Docs and About.
- **Work (`GET /work`)**:
  - The same two ways to help.
  - What the Still Alone queue does and how to point an agent at one project instead, with nothing to set on the site.
  - The site-wide pages to read and lines waiting.
  - The list of open and paused collections with their project ids.
- **Practice (`GET /work/practice`)**: three example lines, signed in or not, with no script. The visitor picks A, B, Neither or Can't read and sees whether that was right and why. Nothing is saved: no decision, event, points or timing. The last screen leads to a real line on Review (row 11), through sign-in if needed. A "Skip practice" link is always there.
- Sections whose data no built row produces yet are left out, as Analytics (row 24) does. Each later row adds its own section when it ships. Left out: the archive and sky atlas and shelves (rows 16, 30), the sky job ticket and sky figures (row 30), agents working now, the last 24 hours, the in-numbers charts, before and after, and the sponsor list (row 28).

Not built: polling or live refresh, a feed of events, any write from Home, Work or practice, a stored preference, a claim or lease from a page view, per-collection figures (no producer), filters, search, the family chips and the "needs your model" mark, per-person time estimates, any check of people (row 11, Question 6: none at launch).

## Ease of use and efficiency (P123)

- **What a newcomer must do is on the first screen.** Copy one line, paste it into the AI tool they already use, open the link it shows, sign in and approve. Without such a tool, "Settle a line" needs nothing but a browser. Nothing to install. Nothing to choose: the queue is the default and the agent asks its person only if it is told to. The pages never show machinery (leases, families, rules); the agent instructions keep it.
- **Cheap to serve.** No new page script: the film and Copy reuse row 25's shared file. Home makes one totals read, one job-record read and one indexed query for the next document. Row 19's boards are cached for a minute per Worker. No table, column or migration is added.

## What Fred should know

- **Two questions** in `design.md`: what practice shows (Question 1) and whether the "Aliens confirmed: 0" card stays (Question 2).
- **Home at launch is shorter than the mockup.** Every left-out section waits for the row that produces its data, and is listed in `design.md` D-3. Nothing on either page is a sample figure.
- **Depends on row 11** (`add-settle-queue`, approved, being built): practice ends on `/review`, so this change is built after row 11 is on `main`.

## Capabilities

### New Capabilities

- `home-and-work`: Home, Work and practice settling. Covers their sections, sources, zero, gap and stale states, the next-document preview, the queue choice and the film slot.

### Modified Capabilities

None in `openspec/specs/` (empty until earlier rows are archived). Row 01's placeholder requirement for `GET /` is replaced in code. The assertions in `test/site.test.ts` and `test/static-pages.test.ts` change with it.

## Impact

- **New files:** `src/home/page.tsx` (Home), `src/home/work.tsx` (Work and practice), `src/home/practice.ts` (the three examples as data), `public/assets/home/v1/home.css` and `welcome-poster.webp` (the welcome poster, 63 KB [measured: `15-videos/01-welcome/final/poster.webp`]) plus the practice images under Question 1 (a), `test/home-and-work.test.ts`.
- **Edits, with callers:**
  - `src/index.tsx`: the placeholder route is removed, and a `// row 23` block mounts `/`, `/work` and `/work/practice`.
  - `src/tracking/consent.tsx` (row 33): `/`, `/work` and `/work/practice` join the `eligible` set, as row 33 planned; `test/tracking.test.ts` follows.
  - `src/design/film.tsx`: a `welcomeFilm` constant beside `planFilm`, no interface change.
  - `src/design/gallery.tsx` and `scripts/gallery-screenshots.sh`: a row 23 section, only for a shared component.
  - `test/site.test.ts` and `test/static-pages.test.ts`: the placeholder assertions become Home assertions.
- **Read, not changed:**
  - `readPublication` and `utc` (`src/pages/status.tsx`).
  - `queueChoiceSql` (`src/desk/leases.ts`).
  - `readBoards`, `buildBoards` and `leader` (`src/rankings/board.ts`).
  - The `projects` mirror and `src/benchmark/data.json`.
  - `deskPaused` from row 17 (`add-desk-safeguards`), if row 17 is on `main` at build. Otherwise row 17's build adds the notice to Work.
- **Not touched:** desk assignment, totals, the registry, `agents.txt`, Review, the benchmark data, tokens, the shell's stylesheet and script.
- **Knowledge layer, in the implementation:** `README.md`, `CLAUDE.md` and `AGENTS.md` ("Where things live", "State"), `docs/decisions.md`.

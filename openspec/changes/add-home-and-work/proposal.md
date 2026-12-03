## Why

`GET /` still answers "Still Alone is being built." and `/work` answers 404, while the shell already links to Work. Home and Work are the first pages a newcomer sees. Decision 105 and the settled site rules give Home a piece of every main page and give people who only settle a short practice first. Decision 199 and fairness rule 4 make Work the place where a volunteer chooses between a project and the Still Alone queue. The site opens with every counter at zero, so both pages must say plainly what a person with no agent should do next, and must show true zeros, never sample figures.

## What Changes

- **Home (`GET /`)** replaces the placeholder. It is server-rendered in the shell with no new script. From top to bottom:
  - **First screen**: "Are we still alone?", one line on what the site is, and two equal actions. **Connect an agent** comes with the line to paste, a Copy button and plain steps, including the check word and what to answer when the agent asks which project. **No agent? Settle a line** leads to practice.
  - **The next document waiting for a first reading**: chosen by the desk's own first-read order, read-only, with "No document waiting for a first reading" at zero.
  - **Right now**: pages not yet read, read once, read twice, lines waiting for a person and documents finished, each with its unit, from the one totals publication.
  - **How it works**: what runs today, what is planned, and the welcome film, click-to-load.
  - **Who is doing the work**: places 1 to 5 this month with points (at most five names, then "and N more tied"), and the track leaders, from row 19's boards.
  - **What comes next**: links to Roadmap, Docs and About.
- **Work (`GET /work`)**:
  - The same two ways to help.
  - What the Still Alone queue does and how to point an agent at one project instead, with nothing to set on the site.
  - The site-wide pages to read and lines waiting.
  - The list of open and paused collections with their project ids (layout: Question 2).
- **Practice (`GET /work/practice`)**: three example lines, signed in or not, with no script. The visitor picks A, B, Neither or Can't read and sees whether that was right and why. Practice records nothing: no decision, event, points, timing or cookie. The last screen leads to a real line on Review (row 11), through sign-in if needed. A "Skip practice" link is always there.
- Sections whose data no built row produces yet are left out, as Analytics (row 24) does. Each later row adds its own section when it ships. Left out: the archive and sky atlas and shelves (rows 16, 30), the sky job ticket and sky figures (row 30), agents working now, the last 24 hours, the in-numbers charts, before and after, and the sponsor list (row 28).

Not built: polling or live refresh, a feed of events, any write from Home, Work or practice, a stored preference, a claim or lease from a page view, per-collection figures (no producer), the family chips and the "needs your model" mark, per-person time estimates, any check of people (row 11, Question 6: none at launch).

## Ease of use and efficiency (P123)

- **What a newcomer must do is on the first screen.** Copy one line, paste it into an AI coding tool that can run commands (the page names them, and says a chat app cannot), open the link it shows within 15 minutes, sign in, check that the word matches and approve. When the agent asks which project, the page gives the answer: "any open collection". Without such a tool, "Settle a line" needs nothing but a browser, and sign-in only for real lines. Nothing new to install beyond that tool, which needs curl and jq like any agent here. The pages never show machinery (leases, families, rules); the agent instructions keep it.
- **Cheap to serve.** No new page script: the film and Copy reuse row 25's shared file. Home reads the totals, the job record, the next-document preview with its page count and project, and row 19's boards from their shared one-minute copy. No table, column or migration is added.

## What Fred should know

- **Two questions** in `design.md`: what practice shows (Question 1), and whether Work launches as a plain list or with Work B's filters and search (Question 2).
- **The "Aliens confirmed: 0" card is left out**: invariant 8 allows no joke in a figure, and nothing measures it.
- **Home at launch is shorter than the mockup.** Every left-out section waits for the row that produces its data, and is listed in `design.md` D-3. Nothing on either page is a sample figure.
- **Depends on row 11** (`add-settle-queue`, approved, being built): practice ends on `/review`, so this change is built after row 11 is on `main` and after the first slice run, as the prompt sets.
- **Home joins row 19's launch condition.** Its leaderboard uses the same one-minute copy of the ledger read as `/rankings`; the reads budget and latency limit Fred sets before launch (decision 131) cover Home too.
- **The design-system budget scenario** (`add-design-system`) that measures "the placeholder at `/`" is superseded: task 5.3 measures Home instead.
- **Home and Work join visit measurement** (row 33's allowlist); practice does not.

## Capabilities

### New Capabilities

- `home-and-work`: Home, Work and practice settling. Covers their sections, sources, zero, gap and stale states, the next-document preview, the queue choice and the film slot.

### Modified Capabilities

- `static-pages` (row 25): the error-pages requirement's check of `GET /` expects Home instead of the placeholder.
- `tracking-and-consent` (row 33): the allowlist gains `/` and `/work`; `/work/practice` is named as never carrying measurement.

## Impact

- **New files:** `src/home/page.tsx` (Home and `welcomeFilm`), `src/home/work.tsx` (Work and practice), `src/home/practice.ts` (the three examples as data), `public/assets/home/v1/home.css` and `welcome-poster.webp` (the welcome poster, 63 KB [measured: the plan copy of `15-videos/01-welcome/final/poster.webp`]) plus the practice images under Question 1 (a), `test/home-and-work.test.ts`.
- **Edits, with callers:**
  - `src/index.tsx`: the placeholder route is removed, and a `// row 23` block mounts `/`, `/work` and `/work/practice`.
  - `src/tracking/consent.tsx` (row 33): `/` and `/work` join the `eligible` set; `test/tracking.test.ts` follows.
  - `scripts/gallery-screenshots.sh`: the three pages.
  - `test/site.test.ts` and `test/static-pages.test.ts`: the placeholder assertions become Home assertions.
- **Read, not changed:**
  - `readPublication` and `utc` (`src/pages/status.tsx`).
  - `queueChoiceSql` (`src/desk/leases.ts`).
  - `readBoards`, `buildBoards` and `leader` (`src/rankings/board.ts`).
  - The `projects` mirror and `src/benchmark/data.json`.
  - `deskPaused` from row 17 (`add-desk-safeguards`), if row 17 is on `main` at build. Otherwise row 17's build adds the notice to Work and the preview.
- **Not touched:** desk assignment, totals, the registry, `agents.txt`, Review, the benchmark data, tokens, the shell's stylesheet and script.
- **Knowledge layer, in the implementation:** `README.md`, `CLAUDE.md` and `AGENTS.md` ("Where things live", "State"), `docs/decisions.md`.

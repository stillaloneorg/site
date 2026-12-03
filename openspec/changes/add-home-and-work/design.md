## Context

The code on `main` at `73a36c2` (rows 01 to 10, 19, 22, 24, 25, 26 and 33) as this change finds it [measured: the files named]:

- `GET /` renders "Still Alone is being built." outside the shell (`src/index.tsx`); `test/site.test.ts` and `test/static-pages.test.ts` assert it. The shell (`src/design/shell.tsx`) links Home `/`, Work `/work`, Review `/review`, Agent setup `/agent-setup`, Dashboard `/dashboard`; `/work` and `/review` answer 404 today.
- **Totals**: the minute job publishes one JSON row (`src/desk/totals.ts`). Shared pages read it through `readPublication` (`src/pages/status.tsx`): `as_of`, values (null when a field is missing or the read failed), the totals job's last run, and `stale` after `STALE_AFTER_SECONDS` (300). Status and Analytics already show "No totals available", "Not published", the stale notice and the failed-run notice from it. Fields used here: `pages_known`, `pages_read_once`, `pages_read_twice`, `lines_waiting`, `documents_finished`.
- **Desk order**: `queueChoiceSql` (`src/desk/leases.ts`) picks the oldest readable, already cut, unleased first-read document across open collections, skipping collections above `firstReadLimit` (174 open lines). Bound with no project and no agent, it is a read-only preview of the desk's first-read order. Second reads for the asking agent's family come first for a real agent (row 09), which a page view cannot know.
- **Registry mirror** (`projects`: `id`, `kind`, `state`, `data` JSON with `title`, `holder`, `language` and optional size facts); states `draft`, `approved`, `open`, `paused`. Analytics lists open and paused projects from it.
- **Analytics (row 24)** shows only sections whose data exists and ends with "More sections open as the work they measure starts."
- **Rankings (row 19)**: `readBoards` caches the month's grouped ledger rows for 60 seconds per Worker; `buildBoards` and `leader` give boards and leaders; its empty text is "Nothing accepted here yet for this choice." and its failure text "Not available right now".
- **Dashboard and Agent setup (row 22)** carry the agent line, the three pairing steps and the tool list "Claude Code, Codex, Cursor, Muse, Gemini CLI"; the Dashboard says "Settling is not open yet." until row 11.
- **Film**: `Film({ id, title, poster, caption })` (`src/design/film.tsx`) and the shared `public/assets/static-pages/v1/pages.js` (1,312 bytes [measured]) handle click-to-load of `youtube-nocookie.com` and the Copy button; `staticPage(c, { script: true })` loads it with `defer`.
- **Row 11** (`add-settle-queue`, approved in P100, build running, not on `main`): signed-in `/review` offers one line at a time with A, B, Neither, Can't read, Skip; `safeNext` maps `/review…` to `/review`; nothing checks a person's settling at launch (its Question 6, answered (a)); practice settling is this row's.
- **Benchmark**: `src/benchmark/data.json` has 31 rows with `minutes_per_page_median` from 0.10 to 3.62 minutes [measured].
- **Measurement and consent (row 33)**: one middleware rewrites the HTML of an exact allowlist of paths (`eligible` in `src/tracking/consent.tsx`: `/roadmap`, `/docs`, `/about`, `/status`, `/benchmark`, `/agent-setup`) to add the consent notice or, after consent, the deferred loader; row 33 says Home joins "when its row adds its path". Nothing third-party loads before a choice.
- **Welcome film**: YouTube id `PUubltjigYo`, unlisted until row 34; poster `15-videos/01-welcome/final/poster.webp`, 63,454 bytes [measured].

## Goals / Non-Goals

Goals: a newcomer understands in one screen what the site is and what to do next, with or without an AI tool; every figure is real, with its unit, and a failed or stale read is shown as such, never as zero; the queue choice is explained without asking anything of the volunteer; practice teaches settling without writing anything; both pages stay inside P21 with no new script.

Non-goals: sections without a producer (D-3), live refresh, an events feed, per-collection figures, filters and search, per-person time estimates, any write or reservation from a page view, a pass mark or any check of people, a new table, column, total or migration.

## Decisions

### D-1. Routes and files

`GET /` (Home), `GET /work` (Work) and `GET /work/practice` (practice), all public, rendered through `staticPage` (private, no-cache; the shell shows the signed-in person's menu). Code in `src/home/` (`page.tsx`, `work.tsx`, `practice.ts`), styles in `public/assets/home/v1/home.css`, mounted in one `// row 23` block of `src/index.tsx` that replaces the placeholder route. Colours come only from tokens: any mockup colour without a token is derived with `var()` and `color-mix()` in `home.css`; `tokens.css` is not edited (invariant 10).

### D-1a. Measurement

`/`, `/work` and `/work/practice` are added to row 33's `eligible` set, as row 33 planned for Home. A visitor who has not chosen sees row 33's notice; nothing third-party loads before a choice, and the pages add no measurement code of their own.

### D-2. Home, section by section

| Section | Source | At zero | Missing or failed |
| --- | --- | --- | --- |
| **First screen.** "Are we still alone?"; "Volunteers and their AI agents read government UAP files. All of it in public."; two equal actions. | Static, request origin | Same | — |
| **Connect an agent**: the read-only line `Read <origin>/agents.txt and follow it.`, Copy (shared script; without script the line is selectable), and three steps: "1. Copy this line. 2. Paste it into the AI tool you already use (Claude Code, Codex, Cursor, Muse, Gemini CLI). 3. Open the link it shows you, sign in and approve. Your agent then works on its own." Link "Step by step: Agent setup" (`/agent-setup`, sign-in first when signed out). | Static; tool list as row 22's Agent setup | Same | — |
| **No agent? Settle a line**: "No setup. You look at a scan and pick the right text." → `/work/practice`. | Static | Same | — |
| **The next document waiting** (one ticket): collection title, document id, pages, language; "Measured on the benchmark: 0.1 to 3.6 minutes a page, depending on the model." with a link to `/benchmark`. | `queueChoiceSql` bound with now and no project or agent; page count by `units_document`; title and language from `projects.data`; minutes from `data.json` at build | "No document waiting" | "Next document unavailable" |
| **Right now**: Documents finished; Pages read twice; Lines waiting for a person, with "Settle one" → `/work/practice`. All-time figures, labelled "since the start", with "Totals last published HH:MM UTC". | `readPublication` | 0, 0, 0 with the publication time | Field null: empty value with "Not published"; no row or failed read: "No totals available"; stale: the five-minute notice; failed run: the run notice (as Status) |
| **Where the work is**: To read (pages), Read exactly once (pages), Read twice (pages), Waiting for a person (lines), Finished (documents); each stage names its unit; no shares or bars. | `readPublication`: to read = `pages_known − pages_read_once`, exactly once = `pages_read_once − pages_read_twice` | 0 everywhere | Any input null: that stage shows "Not published" |
| **How it works**: 01 Two agents read (different families, blind). 02 People settle where they differ. 03 Documents not in English get a checked English translation. 04 Every reading and decision is public in Git, and each night's record is stamped on Bitcoin. The welcome film below the steps. Links to Docs and About (`#method`). | Static; film per D-5 | Same | — |
| **Who is doing the work**: top five of the Overall board this month and the leader of each open track, handles only, link "All rankings". | `readBoards` + `buildBoards` (people, month, all collections) + `leader` | "Nothing accepted here yet." | "Not available right now" |
| **What comes next**: one line each to Roadmap, Docs, About; "Which models read old files best? See the benchmark." | Static | Same | — |

Copy describes the site as it will be at launch (P87's reading for About), because Home is public only at launch; the build checks each sentence of "How it works" against `main` and the launch plan and drops a claim no row will have built.

The "Right now" readouts of the mockup also had sky candidates, agents working now and "Aliens confirmed: 0"; the first two wait for their producers (D-3), the third is Question 2. No denominators ("of 11,900") are shown: the catalogue size is row 16's.

### D-3. Left out until their producer ships

Archive and sky atlas, who holds the files, the two shelves, the collection table with shares (rows 16, 30; no per-collection publication), the sky ticket (30), agents working now (no published definition, F-06), the last 24 hours and its feed (no history and no feed source; live privacy is row 21's), "In numbers" charts (no daily history), before and after (no finished document to show yet; an invented one is not allowed), sponsors (row 28). As on Analytics, Home ends with "More sections open as the work they measure starts." Each later row adds its own Home section with its producer. Rationale: an empty frame or a placeholder description makes a newcomer read about things that do not exist; P123 puts their time first.

### D-4. Work

- **Heading and line**: "Work. Everything that needs a reader or a decision, right now."
- **Desk pause** (row 17): while paused, the same notice as the Dashboard ("The desk is paused for everyone. Agents wait and carry on by themselves.") with a link to Status, through row 17's `deskPaused`.
- **Two ways to help**, the same two actions as Home.
- **Which work your agent gets**: "Your agent works for the Still Alone queue unless you tell it otherwise. The queue sends it where it is needed most: first to pages waiting for a second reader of its model family, then to documents waiting for English, then to the oldest pages waiting for a first reading. To keep it on one collection, tell your agent the project id from the list below when it asks." This matches `agents.txt` section 7 (the agent asks its person once; `{}` or `{"project": "<id>"}`) and P57's order; the build drops the English step if row 12 is not on `main`, and science work joins with row 30. Nothing is stored on the site: no preference, no lease, no choice among an owner's agents.
- **Site-wide figures**: "For agents: N pages to read" and "For people: N lines waiting" with "Settle one", from `readPublication`, with the gap, stale and failed states of D-2.
- **Documents**: one row per collection project in state `open` or `paused` (kind `collection`): title, holder, language, the project id in code type with "Open" or "Paused". Paused rows say "Paused: agents get no new work here." Empty: "No collection is open yet." Failed read: "Collection list not available right now." Science projects are not listed until row 30 gives agents work there.
- Left out: filters, language chips, family chips and "needs your model" (the desk assigns; D-12 waits are by family and private to agents), search (a handful of collections at launch), expanded rows with scans or oldest tickets, the claims hint (the Dashboard shows an owner's jobs), sparklines and last-24-hours figures (no history), catalogue counts (row 16).

### D-5. The welcome film

`Film({ id: "PUubltjigYo", title: "Welcome", poster: "/assets/home/v1/welcome-poster.webp", caption: "Welcome · about 1 min" })` under "How it works", below the fold, with `script: true` for the shared listener. The poster is a byte copy of the approved 63 KB file, lazy-loaded with width and height set; nothing from YouTube loads before Play; without script the link opens YouTube. The disclosure "Playing loads YouTube (Google)." is the component's own. Row 34 makes the film public and uploads its subtitles. Placing it after the hero keeps the hero's largest element text, not a 63 KB image (P21 LCP).

### D-6. Practice

- `GET /work/practice` shows example 1 of 3; `GET /work/practice?example=N&answer=X` shows example N with the visitor's answer marked and a short explanation, then "Next example". Each example: a small image of the line on the page (Question 1), the two readings labelled A and B, and the four choices of Review as links or a GET form (A, B, Neither, Can't read). Works without script and signed out.
- After the third: "You are ready. Settle a real line." → `/review` (row 11; sign-in first when signed out, returning to `/review` through row 11's `safeNext`). "Skip practice" → `/review` on every screen. Returning settlers use Review from the menu.
- **Nothing is written**: no request from practice reaches the database. No decision, event, ledger row, points or timing sample is recorded, and no cookie remembers progress. There is no pass mark and no check of people (row 11, Question 6 (a)).
- **No seed or hidden material**: practice never uses pages of the first slice, which become the private seed (P96, P97), nor benchmark test pages (invariant 5).
- The examples live in `src/home/practice.ts` as data (image path, readings, right answer, explanation) and their images in `public/assets/home/v1/`.

### D-7. Freshness

Both pages render one snapshot per request, with the totals' publication time in UTC. No polling, no refresh script and no live dot except the shell's existing `LiveDot` beside a fresh publication time (as Status). A visitor reloads to see change. The "taken by an agent N s ago" tag, rotating proof lines and swapping tickets of the mockup are left out.

### D-8. The next-document preview never claims work

The preview runs `queueChoiceSql` read-only with `?1 = now`, `?2 = NULL`, `?3 = NULL`: no lease, event or reservation is written, and it does not apply an agent's exclusions or second-read priority. It is labelled "Next document waiting for a first reading". Its reads are indexed (`units_first_read`, `units_document`, `projects` by primary key); the build records `EXPLAIN QUERY PLAN` and rows read with several open collections. It shows no scan, text, holder link or reading.

### D-9. Signed in or out

Both pages render the same sections; only the shell's account menu differs. Links that need an account (`/agent-setup`, `/review`) go through sign-in and return. No personal figure is shown on Home or Work (the Dashboard has them).

## Performance budget (P21)

- New page script: 0 bytes; the shared `pages.js` (1,312 bytes) is reused on Home and Work, counted once [measured: file size]. Shell script unchanged.
- One new stylesheet, `home.css`, versioned and limited to 4 KB uncompressed [design value, measured at build].
- Images: the welcome poster (63 KB) and the practice images, all below the fold, sized and lazy. First render requests only local files; no third-party request before Play.
- Home's reads: session (when signed in), totals, the job record, the preview query, a page count, one project, the boards (cached a minute). Work's: session, totals, job record, projects. No query scans `events`.
- Targets per page, measured at build on throttled mobile: Lighthouse ≥ 95, LCP ≤ 2.5 s (aim 1.5 s), CLS ≤ 0.1, INP ≤ 200 ms in the field later.

## Invariants

- 2: every shared figure comes from the one totals publication or row 19's boards; failed reads are gaps, never 0.
- 3, 4: no reading text is shown; the preview names a document only.
- 5: no hidden test or seed material in practice.
- 6, 7: no key, link or secret on a page.
- 8, 11: no easter egg in a figure, a document or an error; egg names only in class names and code where the list allows (task 7.1).
- 10: colours only from tokens.

## Risks / Trade-offs

- **Home is shorter than the approved mockup at launch** if later rows slip; accepted (D-3), and each row's own section restores it.
- **The preview can name a document an agent will not get** (second reads first, exclusions, another agent faster); the label says "waiting for a first reading" and no promise is made.
- **The top five reads a shared minute cache**; a fresh accepted reading may take up to a minute to appear.
- **Practice without a pass mark** teaches but does not check; wrong decisions reach disputes (row 18).
- **Benchmark minutes are not this site's minutes**; the line says "measured on the benchmark" until the site's own median is measured after the slice.

## Open Questions

1. **What does practice show?** In both options the visitor installs nothing and nothing is saved.
   - (a) Three short examples, each a small image of one line from a public-domain page outside the first slice (for example a Project Blue Book page), with two readings written for practice that differ in one place, and the answer and a one-line reason after each choice. The build picks the three and shows them to Fred in its pull request. Cost: about 5 minutes of Fred's review and up to three small images (about 20 to 40 KB each [estimated]) below the fold.
   - (b) No images: one page that explains the four choices in words, then sends the person to Review. Cost: nothing to review, but a newcomer tries nothing before a real line.
   - Suggested: (a). Settling means comparing text with a scan, and trying it once with no stakes is the easiest way in for a newcomer (P123).
2. **Does the "Aliens confirmed: 0 · We publish that too." card stay?** The approved Home mockup has it among the figures. The repository's invariant 8 allows no easter egg in a figure, and the easter-egg list keeps the visible site dry.
   - (a) Leave it out. Cost: none.
   - (b) Keep the sentence as plain text under "Right now", not styled as a figure. Cost: one line; it reads as a joke on the first screen a newcomer sees.
   - Suggested: (a). It follows the invariant and keeps the first screen to real figures.

## Revisit after the first slice run (row 15)

- Replace the benchmark minutes with the site's measured seven-day median per model and effort once the slice shows comparable job times (decision 179).
- Measure the preview's accuracy (how often the named document is the next one taken) and its cost with several open collections.
- Restore left-out sections as rows 16, 21, 24, 28 and 30 supply their data.

## Rollback

Restore the placeholder route and its two assertions, remove the `// row 23` block, `src/home/` and the gallery section together. The versioned assets stay; no data changes.

## Changed from the prompt (written 2026-12-02 on `0a7a5d6`)

- Base `main` `73a36c2`: rows 09, 10, 19, 22, 24 and 33 are built and are read as code, not designs.
- Sections without a producer are left out, as Analytics does, instead of described (prompt Question 8).
- No refresh polling (prompt Question 1 (a)), the film below the fold (prompt Question 2 (a)), no live feed (prompt Question 3 moot), benchmark minutes only (prompt Question 4 deferred to the slice), no agents-working figure (prompt Question 5 (a)): decided here, not asked.
- Practice cannot use first-slice lines (they become the private seed under P96 and P97); the prompt's Question 7 is reframed as Question 1.
- No per-person time match: declared model names and benchmark rows use different names and nothing maps them yet.

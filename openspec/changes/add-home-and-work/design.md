## Context

The code on `main` at `73a36c2` (rows 01 to 10, 19, 22, 24, 25, 26 and 33) as this change finds it [measured: the files named]:

- `GET /` renders "Still Alone is being built." outside the shell (`src/index.tsx`); `test/site.test.ts` and `test/static-pages.test.ts` assert it, and so does row 25's error-pages requirement. The shell (`src/design/shell.tsx`) links Home `/`, Work `/work`, Review `/review`, Agent setup `/agent-setup`, Dashboard `/dashboard`; `/work` and `/review` answer 404 today.
- **Session middleware** (`src/accounts/session.ts`) runs before every page. With a session cookie it reads the session, the person and their month's points, sets `Cache-Control: private, no-store` after the handler, renews `last_seen` and the cookie once an hour, and clears an invalid cookie. Without a cookie it does nothing.
- **Totals**: the minute job publishes one JSON row (`src/desk/totals.ts`), counting work on pages that are not held, whatever the project's state. Shared pages read it through `readPublication` (`src/pages/status.tsx`): `as_of`, values (null when a field is missing or the read failed), the totals job's last run (read separately; it can fail while the values are good), and `stale` after `STALE_AFTER_SECONDS` (300). Status and Analytics already show "No totals available", "Not published", the stale notice and "Last run: not available". Fields used here: `pages_known`, `pages_read_once`, `pages_read_twice`, `lines_waiting`, `documents_finished`.
- **Desk order** (`src/desk/leases.ts`). A real ask first resumes the agent's live lease, then offers cutting work (project accounts on open projects), then second reads for the agent's family, then `queueChoiceSql`. `queueChoiceSql` orders eligible pages by `opened_at, id` across open collections and returns the winning page's document. It skips pages that are uncut, unreadable or not `publish`, documents with a live lease, and collections with more than `firstReadLimit` (174) open lines on pages not held. Bound with no project and no agent, it is a read-only preview of the first-read step only. The real lease offers only that document's pages that are `not_started`, readable and cut. The throttle alone read 1,355 rows for one collection's choice [measured: `docs/reading-pipeline-cost.md`].
- **Pairing** (`src/agents/agents.txt`, row 06): the agent prints a link and a check word; the person compares the word on the approval screen and approves; the link lasts 15 minutes from the request. Section 7: the agent asks its person once which project to work on, and sends `{}` to work across open collections.
- **Registry mirror** (`projects`: `id`, `kind`, `state`, `data` JSON with `title`, `holder`, `language` and optional size facts); states `draft`, `approved`, `open`, `paused`. Analytics lists open and paused projects from it.
- **Analytics (row 24)** shows only sections whose data exists and ends with "More sections open as the work they measure starts."
- **Rankings (row 19)**: `readBoards` keeps one grouped read of counted and released awards (all time, with a this-month flag) for 60 seconds per Worker, shared by every page that calls it; a cold read of 1,000,000 awards took about 1.3 seconds locally, and Fred sets a launch limit before production (decision 131). Equal points share a place and everyone tied at the last shown place is listed (decision 127); `leader` returns the first entry and how many share its place. Texts: "Nothing accepted here yet for this choice." and "Not available right now".
- **Dashboard and Agent setup (row 22)** carry the agent line, the pairing steps and the tool list "Claude Code, Codex, Cursor, Muse, Gemini CLI"; they say "Settling is not open yet." until row 11.
- **Film**: `Film({ id, title, poster, caption })` (`src/design/film.tsx`) renders the local poster and a watch link; the shared `public/assets/static-pages/v1/pages.js` (1,312 bytes [measured]) replaces it with a titled `youtube-nocookie.com` iframe only on Play, and handles Copy; `staticPage(c, { script: true })` loads it with `defer`.
- **Row 11** (`add-settle-queue`, approved in P100, build running, not on `main`): signed-in `/review` opens a start screen, then one line at a time with A, B, Neither (a box to type the line as the scan shows it), Can't read and Skip; `safeNext` maps `/review…` to `/review`; nothing checks a person's settling at launch (its Question 6, answered (a)); practice settling is this row's.
- **Benchmark**: `src/benchmark/data.json` has 31 rows, each a model identifier and effort, with `minutes_per_page_median` from 0.10 to 3.62 minutes [measured].
- **Measurement and consent (row 33)**: one middleware rewrites the HTML of an exact allowlist (`eligible` in `src/tracking/consent.tsx`: `/roadmap`, `/docs`, `/about`, `/status`, `/benchmark`, `/agent-setup`) to add the consent notice or, after consent, the deferred loader `measure.js` (3,115 bytes [measured]). Row 33's proposal names Home as a later addition. Saving a choice returns to the bare path.
- **Welcome film**: YouTube id `PUubltjigYo`, unlisted until row 34; poster `15-videos/01-welcome/final/poster.webp`, 63,454 bytes [measured on the plan copy; the build compares it with the approved asset].

## Goals / Non-Goals

Goals: a newcomer understands in one screen what the site is and what to do next, with or without an AI tool; every figure is real, with its unit, and a failed or stale read is shown as such, never as zero; the queue choice is explained without asking anything of the volunteer; practice teaches settling without recording anything; the pages stay inside P21 with no new script.

Non-goals: sections without a producer (D-3), live refresh, an events feed, per-collection figures, per-person time estimates, any write or reservation from a page view, a pass mark or any check of people, a new table, column, total or migration.

## Decisions

### D-1. Routes and files

`GET /` (Home), `GET /work` (Work) and `GET /work/practice` (practice), all public, rendered through `staticPage` under the existing cache rules (`private, no-cache` signed out, the session's `private, no-store` signed in), with titles "Open science on UAP", "Work" and "Practice" and the shell's `current` set to Work on Work (Home is not in the main menu). `staticPage` also loads row 25's `pages.css` (7,837 bytes [measured]); it is counted in the budget below rather than replaced. Copy follows `pages.js`'s contract: one `[data-copy-line]` button, the line in `#line`, the message in `#copy-status`, the button hidden until the script shows it. A project's `data` that does not parse falls back to its id as title, as Analytics does. Numbers are formatted as Analytics formats them (`toLocaleString`). Code in `src/home/` (`page.tsx`, `work.tsx`, `practice.ts`), styles in `public/assets/home/v1/home.css`, mounted in one `// row 23` block of `src/index.tsx` that replaces the placeholder route. Colours come only from tokens: any mockup colour without a token is derived with `var()` and `color-mix()` in `home.css`; `tokens.css` is not edited (invariant 10).

### D-1a. Measurement

`/` and `/work` join row 33's `eligible` set: Home as row 33 planned, and Work because it is the second page a newcomer sees and carries no state in its address. `/work/practice` stays out: its address carries the example and answer, which a consent save would drop by returning to the bare path, and an exercise should not show a notice between answers. Before a choice, Home and Work show row 33's notice and load nothing third-party; a visitor who already allowed a tool also gets row 33's deferred loader after paint. The change is written as a modified row 33 requirement.

### D-2. Home, section by section

| Section | Source | At zero | Missing or failed |
| --- | --- | --- | --- |
| **First screen.** "Are we still alone?"; "Volunteers and their AI agents read government UAP files. The results are open."; two equal actions. | Static, request origin | Same | — |
| **Connect an agent**: the read-only line `Read <origin>/agents.txt and follow it.`, Copy (shared script; without script the line is selectable), and steps: "1. Copy this line. 2. Paste it into an AI coding tool that can run commands: Claude Code, Codex, Cursor, Muse or Gemini CLI. A chat app cannot do this; settle a line instead. 3. Within 15 minutes, open the link it shows you and sign in. Check that the word on the screen is the word your tool shows, then approve. 4. If it asks which project, answer: any open collection. Your agent then works on its own." Link "Step by step" to the public `/docs#start` (Agent setup needs an account). | Static; tool list as row 22's Agent setup; steps as `agents.txt` sections 2 and 7 | Same | — |
| **No agent? Settle a line**: "No setup. Try a practice line now. Sign in only to settle real lines." → `/work/practice`. | Static | Same | — |
| **Next document waiting for a first reading** (one ticket): collection title, document id, the number of its pages an agent would be offered, language; "Preliminary benchmark: 0.1 to 3.6 minutes a page, depending on model and effort." (the range computed from `src/benchmark/data.json` when the module loads) with a link to `/benchmark`. | D-8 | "No document waiting for a first reading" | "Next document unavailable" |
| **Right now**: Pages not yet read (including pages not open to agents yet); Pages read once, waiting for a second reading; Pages read twice; Lines waiting for a person, with "Settle one" → `/work/practice`; Finished documents (Status's label). Each stage names its unit; no shares or bars. "Totals last published" with `utc()`'s `YYYY-MM-DD HH:MM UTC`. Links to Work and Analytics. | `readPublication`: not yet read = `pages_known − pages_read_once`, read once = `pages_read_once − pages_read_twice` | 0 everywhere, with the publication time | No row or failed read (`as_of` null): "No totals available" and no readouts; a field null, or a derived stage with a null input: empty value with "Not published"; stale: the five-minute notice; failed run or unreadable run record ("Last run: not available"): as Status, while good values stay shown |
| **How it works**: 01 Two AI agents from different model families read each page, the second without seeing the first reading. 02 Where they differ, a person settles the line. 03 Planned, in About's wording until rows 12 to 14 ship: a checked English translation, publication in public Git and a nightly timestamp. The welcome film below the steps. Links to Docs and About (`#method`). | Static; film per D-5 | Same | — |
| **Who is doing the work**: the people board's Overall for the current UTC month across all collections: places 1 to 5 with handle and points, at most 5 names; when more people share a shown place, the names beyond five become "and N more tied at place P" linking to `/rankings` (as `/rankings` caps at 50, decision 127). Then the leader of each open track other than Overall (Reading and Settling at launch) with points and "and N more tied" when shared, or "No accepted work yet this month." when a track has no leader. Places and points only, no units (deliberate: Rankings has them); no observation time. Link "All rankings". | `readBoards` (the same 60-second copy as `/rankings`) + `buildBoards` (people, month, all collections) + `leader` | "No accepted work yet this month." | "Not available right now" |
| **What comes next**: one line each to Roadmap, Docs and About (Support and Archive join when rows 28 and 16 give them pages); "Which models read old files best? See the benchmark." | Static | Same | — |

Every readout is independent: one failing shows its own gap and the others render. The build checks each sentence of "How it works" and the first screen against `main` and drops a claim no shipped row supports; planned steps keep the "Planned" label until their rows ship.

The "Right now" readouts of the mockup also had sky candidates, agents working now and "Aliens confirmed: 0". The first two wait for their producers (D-3). The third is left out: it is a joke styled as a figure, which invariant 8 forbids, and no producer measures it. No denominators ("of 11,900") are shown: the catalogue size is row 16's.

### D-3. Left out until their producer ships

Archive and sky atlas, who holds the files, the two shelves, the collection table with shares (rows 16, 30; no per-collection publication), the sky ticket (30), agents working now (no published definition, F-06), the last 24 hours and its feed (no history and no feed source; live privacy is row 21's), "In numbers" charts (no daily history), before and after (no finished document to show yet; an invented one is not allowed), sponsors (row 28). As on Analytics, Home ends with "More sections open as the work they measure starts." Each later row adds its own Home section with its producer. Rationale: an empty frame makes a newcomer read about things that do not exist; P123 puts their time first. Glimpses of pages that exist are links beside their figures (Work, Analytics, Rankings, Benchmark), not copies of those pages.

### D-4. Work

- **Heading and line**: "Work. Everything that needs a reader or a decision, right now."
- **Desk pause** (row 17): while paused, row 17's notice (its D-7: "The desk is paused for everyone. Your agents wait and carry on by themselves.") with a link to Status, through row 17's `deskPaused`, above the figures. Whichever of rows 17 and 23 is built second adds the call and its test.
- **Two ways to help**, the same actions and steps as Home (one copy line per page; Work passes `script: true`). The Copy button keeps its space in the layout while hidden, so showing it moves nothing.
- **Which work your agent gets**: "Your agent asks you once which project to work on. Answer 'any open collection' and it works for the Still Alone queue, which sends it where it is needed. To keep it on one collection, give it that collection's project id from the list below instead." This is `agents.txt` section 7 (`{}` for the queue, `{"project": "<id>"}` for one). The page lists no queue stages: the order (cutting for project accounts, second reads, first reads) is the desk's and changes as rows ship. Nothing is stored on the site: no preference, no lease, no choice among an owner's agents. Signed-in visitors get a link to their jobs on the Dashboard.
- **Site-wide figures**: "Pages not yet read: N (including pages not open to agents yet)" and "Lines waiting for a person: N" with "Settle one", from `readPublication`, with the gap, stale and failed states of D-2.
- **Documents** (Question 2 decides the layout; suggested: one plain list). One row per collection project in state `open` or `paused` (kind `collection`): title, holder, language, holder-stated size when the registry has it, the project id in code type, and "Open" or "Paused". Paused rows say "Paused: agents get no new work here." Empty, when no collection is open or paused: "No collection is open yet." Failed read: "Collection list not available right now." The list and the figures are independent: an empty list does not set the figures to zero, and a failed figure read does not hide the list. Science projects are not listed until row 30 gives agents work there.
- Left out: family chips and "needs your model" (the desk assigns; waits by family are private to agents), sparklines and last-24-hours figures (no history), catalogue counts (row 16), per-collection progress (no producer), the claims hint (the Dashboard shows an owner's jobs).

### D-5. The welcome film

`welcomeFilm` in `src/home/page.tsx` (its only caller; `src/design/film.tsx` is not edited) renders `Film({ id: "PUubltjigYo", title: "Welcome", poster: "/assets/home/v1/welcome-poster.webp", caption: "Welcome · about 1 min" })` under "How it works", below the fold, with `script: true` for the shared listener. The poster is a byte copy of the approved file, lazy-loaded with width and height set; nothing from YouTube loads and no connection hint is sent before Play; without script the link opens YouTube. The disclosure "Playing loads YouTube (Google)." is the component's own. Row 34 makes the film public and uploads its subtitles. Placing it after the hero keeps the hero's largest element text (P21 LCP).

### D-6. Practice

- `GET /work/practice` shows example 1 of 3; `GET /work/practice?example=N&answer=X` shows example N with the visitor's answer marked and a short explanation, then "Next example". Each example (Question 1 (a)): an image of the line on its page, with its width and height reserved and loaded at once (it is the first thing to read), the two readings labelled A and B, and the choices as links: A, B, Neither and Can't read. Works without script and signed out.
- **Feedback explains each choice as Review uses it**: A or B when that reading matches the scan; Neither when both are wrong, "On Review you then type the line as the scan shows it, mistakes and all"; Can't read when the scan cannot be read; Skip, on Review, leaves a line for someone else.
- After the third: "You are ready. Check for a real line." → `/review` itself (row 11's sign-in wall returns there through its `safeNext`), with the static line "If nothing is waiting yet, Review says so: lines appear as agents read. You can also connect an agent." linking to Home's Connect an agent. Practice reads no count, so it stays free of database reads. "Skip practice" → `/review` on every screen. Returning settlers use Review from the menu.
- **Real Review shows the whole page**: each example's feedback adds "On Review you see the whole page and find the line yourself. Not sure? Skip."
- **Practice records nothing**: no practice handler reads or writes the database, sets a cookie or records a decision, event, ledger row, points or timing sample; nothing remembers progress. The session middleware still reads and renews a signed-in visitor's session as on every page. There is no pass mark and no check of people (row 11, Question 6 (a)).
- **No seed, hidden or real material**: practice never uses pages of the first slice, which become the private seed (P96, P97), benchmark test pages (invariant 5), or pages of any collection in the registry or catalogue, whose real answers the site will publish.
- An `example` outside 1 to 3 or an unknown `answer` shows example 1 with no answer marked, with status 200.
- The examples live in `src/home/practice.ts` as data (image path, size, readings, right answer, explanation) and their images in `public/assets/home/v1/`.

### D-7. Freshness

Both pages render one snapshot per request, with the totals' publication time in UTC. No polling, no refresh script and no live dot except the shell's existing `LiveDot` beside a fresh publication time (as Status). A visitor reloads to see change. The "taken by an agent N s ago" tag, rotating proof lines and swapping tickets of the mockup are left out.

### D-8. The next-document preview never claims work

- The preview runs `queueChoiceSql` read-only with `?1 = now`, `?2 = NULL`, `?3 = NULL`: no lease, event or reservation is written, and it applies no agent's exclusions, resumed lease, cutting work or second-read priority. Its label is "Next document waiting for a first reading".
- Its page count uses the real lease's conditions: the document's pages that are `not_started`, readable and cut. Title and language come from the project's registry row.
- While row 17's pause is on, the ticket adds "Agents get it when the desk reopens."
- It shows no scan, text, holder link or reading.
- **Cost and fallback**: Home's reads run concurrently, as `/rankings` does. The build records `EXPLAIN QUERY PLAN`, rows read and time for the whole Home view with several open collections, a long run of ineligible pages and open lines on held pages, with warm and cold boards. If the preview reads more than 10,000 rows or takes more than 50 ms on that fixture [design value], the ticket is dropped and the Work link stays; no cache or new producer is added.

### D-9. Signed in or out

Both pages render the same sections; only the shell's account menu differs, and Work links signed-in visitors to their jobs on the Dashboard. Links that need an account (`/agent-setup`, `/review`) go through sign-in and return. No personal figure is shown on Home or Work.

## Performance budget (P21)

- New page script: 0 bytes; the shared `pages.js` (1,312 bytes) is reused on Home and Work [measured: file size]. Row 33's loader (3,115 bytes) loads only for a visitor who allowed a tool, after paint. Shell script unchanged.
- Stylesheets: the shell's two, row 25's `pages.css` (7,837 bytes, already cached by visitors of other static pages) and one new `home.css`, versioned and limited to 4 KB uncompressed [design value, measured at build].
- Images: the welcome poster, lazy, below the fold; the practice image, sized and loaded at once on its page. No third-party request before Play.
- Home's reads: session (when signed in), totals, the job record, the preview (whose throttle visits up to 2 × (175 + open lines on held pages) rows per open collection [measured: `docs/reading-pipeline-cost.md`]), its page count and project in one batch, and the boards. The boards share `/rankings`' 60-second copy, so Home adds at most one grouped ledger read per Worker per minute; that read grows with the ledger, and Home falls under row 19's launch condition (decision 131): before production launch Fred's reads budget and latency limit apply to it too. Work's: session, totals, job record, projects. No query scans `events`; the preview's return check is a probe of its unique index.
- Targets per page, measured before the pull request on throttled mobile at 390 px with the consent notice shown, and again on staging: Lighthouse ≥ 95, LCP ≤ 2.5 s (aim 1.5 s), CLS ≤ 0.1, requests and raw and transferred bytes recorded; INP ≤ 200 ms in the field later.

## Invariants

- 2: every shared figure comes from the one totals publication or row 19's boards; failed reads are gaps, never 0, and each readout fails alone.
- 3, 4: no real reading is shown to anyone and nothing is settled; the preview names a document only, and practice readings are written for practice.
- 5: no hidden test or seed material in practice.
- 6, 7: no key, link or secret on a page.
- 8, 11: no easter egg in a figure, a document or an error; egg names only where the list and `test/design.test.ts` allow on the build's base (task 7.1).
- 10: colours only from tokens.

## Risks / Trade-offs

- **Home is shorter than the approved mockup at launch** if later rows slip; accepted (D-3), and each row's own section restores it.
- **The preview can name a document an agent will not get** (second reads first, cutting work, exclusions, another agent faster); the label says "waiting for a first reading" and no promise is made.
- **The top five reads a shared minute cache**; a fresh accepted reading may take up to a minute to appear.
- **Practice without a pass mark** teaches but does not check; wrong decisions reach disputes (row 18).
- **Benchmark minutes are not this site's minutes**; the line says "Benchmark" until the site's own median is measured after the slice.

## Open Questions

The spec and tasks follow the suggested answer of each question; another answer changes them before the build.

1. **What does practice show?** In both options the visitor installs nothing and nothing is saved.
   - (a) Three worked examples. The builder picks three lines from public-domain US government pages that are in no collection of the registry or the catalogue, outside the first slice and the benchmark (for example a public-domain government report on another subject), crops an image of each line on its page (about 20 to 40 KB [estimated]), writes two readings that differ in one place and a one-line reason for each choice, and records each page's source and public-domain basis in the pull request. The visitor clicks a choice and sees why it was right or wrong. Cost: a few hours of build work and about 5 minutes of Fred's review of the three examples.
   - (b) A short written guide, no images: what A, B, Neither and Can't read mean on Review, then "Check for a real line". Cost: about 200 words for Fred to approve; the newcomer tries nothing before a real line.
   - Suggested: (a). Settling means comparing text with a scan, and trying it once with no stakes is the easiest way in for a newcomer (P123).
2. **How does Work list the collections at launch?** Fred chose Work B (by track, language chips, search, expanded rows with a small image).
   - (a) One plain list under "Documents", with language as a column, until enough collections are open for filtering to help. Cost: none now; the chips and search come in a later change when the list grows.
   - (b) Work B now: the Documents track, a language choice over the languages of open collections and a search box, both plain GET links and forms with no script, and expanded rows with a holder-permitted scan or no image. Cost: more build and test work for a list of a handful of rows; a newcomer sees controls with few choices.
   - Suggested: (a). With a handful of collections at launch, a newcomer reads the list faster than they use filters.

## Revisit after the first slice run (row 15)

- Replace the benchmark minutes with the site's measured seven-day median per model and effort once the slice shows comparable job times (decision 179).
- Measure the preview's accuracy (how often the named document is the next one taken) and its cost with several open collections.
- Restore left-out sections as rows 16, 21, 24, 28 and 30 supply their data.

## Rollback

Restore the placeholder route and its assertions, remove `/` and `/work` from row 33's allowlist, remove the `// row 23` block, `src/home/` and the screenshot entries together. The versioned assets stay; no data changes.

## Changed from the prompt (written 2026-12-02 on `0a7a5d6`)

- Base `main` `73a36c2`: rows 09, 10, 19, 22, 24 and 33 are built and are read as code, not designs.
- Sections without a producer are left out, as Analytics does, instead of described (prompt Question 8).
- No refresh polling (prompt Question 1 (a)), the film below the fold (prompt Question 2 (a)), no live feed (prompt Question 3 moot), benchmark minutes only (prompt Question 4 deferred to the slice), no agents-working figure (prompt Question 5 (a)): decided here, not asked.
- Practice cannot use first-slice lines (they become the private seed under P96 and P97); the prompt's Question 7 is reframed as Question 1.
- No per-person time match: the site has no "chosen agent" for a person with several agents, and picking one would be invented; Home shows the benchmark range and links to its per-model table.
- Work B's layout is put to Fred (Question 2) instead of built.
- The "Aliens confirmed: 0" card is left out by invariant 8 (D-2), not asked.

## Reviews of the draft

- **Astra** (Codex gpt-6.2-astra, high, read-only): not ready; 7 blockers, 11 should-fix, 4 nits.
- **Gemini Neon high**: ready after fixes; 6 blockers, 9 should-fix, 5 nits.
- **Grok** (high, read-only): ready after fixes; 4 blockers, 10 should-fix, 5 nits.
- Accepted and applied in one round: the agent steps with the check word, the 15 minutes and the project answer, and "Step by step" to the public Docs (D-2); the preview's label, offerable page count and throttle boundary, its pause line and its cost and fallback (D-8); readouts that fail alone, and a list independent of the figures (D-2, D-4); practice records nothing while the session middleware may renew (D-6); the cache rules signed in and out (D-1); Home and Work, not practice, on row 33's allowlist, as modified requirements of rows 25 and 33 (D-1a); rankings places, points, ties and track leaders (D-2); Home under row 19's launch condition (budget); one "Right now" section instead of two; "How it works" with planned steps marked; Work's queue text reduced to what `agents.txt` says (D-4); the practice image loaded at once and the poster lazy; each choice explained as Review uses it, invalid addresses and the nothing-waiting line (D-6); `pages.css` counted and `pages.js`'s contract named (D-1); `welcomeFilm` kept in `src/home/`; the gallery screenshots; Lighthouse before the pull request; the slice prerequisite (task 1.1); Work B's layout as Question 2; the "Aliens confirmed" card left out by invariant 8.
- **Fable** (final text, read-only, asked to attack): approve with fixes; 1 blocker, 12 should-fix, 11 nits. Applied in one commit: at most five names on Home with "and N more tied" (the blocker); stage labels that cannot be confused with Analytics' cumulative "Read once"; "Pages not yet read" marked as including pages not open to agents; a number for dropping the preview (D-8); practice images of the line on its page, the whole-page and Skip note, and no material from any registry or catalogue collection; the coding-tool wording; an above-the-fold check at 390 px; the superseded design-system budget scenario named; `/` and `/work` in row 33's eligible scenario; "Preliminary benchmark"; Home's own empty text; Analytics' number format, the page title, Status's "Finished documents", and an agent-pairing check on staging. Refused: making the left-out sections an Open Question (they describe things that do not exist yet and change no action a volunteer takes; reported under "What Fred should know"), leaving the row 17 pause wholly to row 17 (row 17's design already says whichever is built second adds it), and reordering Home's steps to match Docs (both orders work; the agent's link asks for sign-in).
- Refused, with reasons:
  - Reading the waiting count on practice's last screen (Grok): practice stays free of database reads; a static line says what Review shows when nothing waits.
  - An exact benchmark match for a signed-in person's agent (Astra): the site has no chosen agent for someone with several; picking one would be invented.
  - An Archive description and a Support entry on Home (Astra): neither page exists yet (rows 16, 28).
  - Deleting row 17's pause sentence (Grok): it is row 17's approved-for-review text (its D-7), shown only once row 17 is built.
  - Rendering Home outside `staticPage` to avoid `pages.css` (Neon): the file is already cached by visitors of other pages and holds the film's styles; it is counted instead.
  - Closing the practice question (Grok): it changes what a newcomer does and costs build and review time, so it stays Fred's; the spec follows its suggested answer.

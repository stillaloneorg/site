## Why

`GET /` still answers "Still Alone is being built." and `/work` answers 404, while the shell already links to Work. Fred approved three mockups for row 23 as drawn (P162 "265a", P163 "268a", P164 "269a"): `13-design/round3-row23/home-fold-a.html` (Home), `work.html` and `practice.html`. The first version of this proposal departed from his earlier mockups and was not approved ("you are changing the previously approved mockups?"). This version builds the drawings. Every place where the build cannot match them is in one numbered list in `design.md`, "Departures from the approved mockups", for Fred to decide.

## What Changes

- **The build ships the mockups' "Row 23 alone" state.** That is the state the review bar draws for the day row 23 merges. Sections that other rows fill keep their drawn frame, heading and size, and show "Not available yet". Every other drawn element shows real data from `main`. Where the drawings show data in their "Launch day" or "Day one" states, the build follows whichever state matches the data it has. Each later row replaces its own "Not available yet" slot with its drawn section. `design.md` D-3 says which row fills which slot.
- **Home (`GET /`)** follows `home-fold-a.html` from top to bottom:
  - First screen: "Are we still alone?"; one bar holding the agent line at 14 px and a small Copy button inside it; "Works with … Step by step"; "No agent? Settle a line"; and one live line with "as of". On the right, the next document job, with the sky ticket's frame beside it.
  - The saucer on the Copy button (P164).
  - "Right now", with six readouts, including "Agents in the last 24 h" and "Aliens confirmed: 0" (P144).
  - The welcome film, right after "Right now" (P147 "236.1a").
  - The atlas frames; the two shelves; "Before and after"; "How it works"; "Where the work is", with its stages and table; "The last 24 hours", with its chart and the latest eight accepted pieces of work with handles (P147 "236.6b"); "In numbers"; "Who is doing the work"; "What comes next"; Support.
- **Work (`GET /work`)** follows `work.html` (Work B, P148). It has the agent line with "Connect an agent", the signed-in hint, language chips, the "My agent's model family" menu, the search box, the count line, the Documents board with its picture band and its rows (each opens to progress, the three oldest waiting items and famous cases), and the Science column frame.
- **Practice (`GET /practice`)** follows `practice.html` (P144 "224.1a", P147 "236.8a"). It shows Review's own screen marked "Practice": the three rules, then three example lines, each answered on the page with one line saying why, then "That is all there is to it. Sign in with your email to make it count." It reuses row 11's line component and comparison code, and stores nothing. A small script, `practice.js`, drives the screens and keys as the mockup's own script does. Without JavaScript the page shows the rules and "Sign in".
- **New data that the drawings need, all ordered by Fred:**
  - Per-collection counts, added to the minute totals job (P147 "236.3a"). The minute job writes them every fifth minute to keep reads low. Fred ordered the counts; the five-minute cadence is this proposal's choice.
  - A small hourly record kept 31 days (P147 "236.4a").
  - A count of agents active in the last 24 hours, refreshed with the totals each minute (P147 "236.5a").
  - One migration, `0010_home_and_work.sql`, adds two tables. Nothing else in the schema changes.

## Ease of use and efficiency (P123)

- **First priority, ease of use.** A newcomer does nothing new. They copy one line into their agent, or press "Settle a line" and try three examples with no sign-in. No machinery is named on the first screen. Work's model-family menu is optional and starts at "any". Practice needs a browser and nothing else.
- **Second priority, efficiency.** Every page renders on the server from one snapshot per request. There is no polling, no motion that pretends to be live, and no third-party request before Play. The new counts run inside the existing minute job: per-collection counts every five minutes on the units scan the job already makes, and the hourly record from the events added since the last run. Page scripts are small and stated in `design.md`.

## What Fred should know

- **Departures:** `design.md` lists eleven, each with options and a suggested answer. Most come from a drawn word or figure that `main` has no source for, such as the document year on a ticket, or from a state the mockups do not draw, such as an empty desk or a failed read.
- **New words:** every word the build adds is quoted in departure 9 for approval. Nothing new ships unseen.
- **Easter egg:** the saucer needs a new entry in the project's easter-egg list. The proposed name is `mcminnville-flyby`. It is used only in `home.css` and in Home's markup, with its row in `test/design.test.ts`.
- **"Aliens confirmed: 0"** goes in as drawn. The build records P144 in `docs/decisions.md` as the named exception to invariant 8's "never in a figure".
- **Roadmap and "What comes next":** Home's drawn "What comes next" is built as drawn. Six of its entries are items that Roadmap calls Later or does not list. The two pages will disagree until one of them changes. This change does not touch Roadmap.
- **Build order:** the build starts once pull request 94 (`match-review-mockup`, the drawn Review) is on `main`, because practice reuses its line screen. Rows 11, 12 and 17 are already on `main`.
- **Measurement:** `widen-measured-pages` already lets every page carry measurement, so this change does not touch row 33.

## Capabilities

### New Capabilities

- `home-and-work`: Home, Work and practice as drawn, with their data sources, the "Not available yet" slots, the per-collection counts, the hourly record and the agents-in-24-hours count.

### Modified Capabilities

- `static-pages` (row 25): the error-pages requirement's check of `GET /` expects Home instead of the placeholder.

## Impact

- **New files:**
  - `src/home/page.tsx` (Home), `src/home/work.tsx` (Work), `src/home/practice.tsx` (practice and its three examples) and `src/home/art.tsx` (the drawn picture, country and short names of each drawn collection).
  - `src/home/counts.ts`, the per-collection counts and the hourly record, called by the minute job.
  - `migrations/0010_home_and_work.sql`.
  - `public/assets/home/v1/`: `home.css`, `work.css`, `practice.css`, `shelf.js`, `work.js`, `practice.js` and `welcome-poster.webp`. The collection drawings are inline SVG from `src/home/art.tsx`.
  - `public/assets/static-pages/v2/pages.js` (v1 stays) and `public/assets/v3/tokens.css` (v2 stays), for the drawings' colour tokens.
  - `test/home-and-work.test.ts`.
- **Edits, with callers:**
  - `src/index.tsx`: the placeholder route goes; a `// row 23` block mounts `/`, `/work` and `/practice`; the minute handler calls `src/home/counts.ts`.
  - `src/desk/totals.ts`: adds `agents_24h` and `documents_known`. Its readers are `readPublication`, Status, Analytics and Dashboard, and each ignores unknown fields.
  - `src/design/shell.tsx`: the tokens path becomes `v3`, which affects every page.
  - `test/design.test.ts`: the new egg row, and `src/home/` files added to the `green-fireball` and `fata-morgana` rows.
  - `test/site.test.ts` and `test/static-pages.test.ts`: the placeholder assertions become Home assertions.
  - `scripts/gallery-screenshots.sh`: the three pages.
  - `src/pages/docs.tsx` and `test/static-pages.test.ts`: a short Points section, only if Fred answers (a) to departure 11.2.
- **Read, not changed:**
  - `readPublication` and `utc` (`src/pages/status.tsx`).
  - `queueChoiceSql` (`src/desk/leases.ts`).
  - `readBoards`, `buildBoards` and `leader` (`src/rankings/board.ts`).
  - `deskPaused` (`src/desk/safeguards.ts`).
  - `align` and `compare` (`src/desk/compare.ts`).
  - The `projects` mirror and `src/benchmark/data.json`.
- **Not touched:** `src/design/film.tsx`, desk assignment, the registry, `agents.txt`, Review's decisions, the benchmark data, and row 33's middleware.
- **Knowledge layer, in the build:**
  - `README.md`, and `CLAUDE.md` and `AGENTS.md` ("Where things live", "State", and invariant 8's named exception).
  - `docs/decisions.md`.
  - The cost note `docs/home-and-work-cost.md`.

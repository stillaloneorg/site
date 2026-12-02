## Why

The shell links to Roadmap, Docs, About, Status and Removal requests, but every one of them answers Hono's plain `404 Not Found` today, and a crash answers plain `Internal Server Error`. A visitor cannot learn how volunteers' agents transcribe public government UAP files, how people settle disagreements, how to check a result in public Git repositories, or what the Terms they accept at sign-up say outside the sign-up form. Walkthrough items R003 (no Terms or privacy page), R034 (About's "Neither"), R070 (verification steps with no scripts), R099 (Status has no page) and R110 (footer lacks Docs, Roadmap and Support) block or confuse launch journeys. Row 28 (Support) needs the film player and row 33 (consent) needs the privacy text; both depend on this row.

## What Changes

- **Five pages by GET, in the existing shell:** `/roadmap`, `/docs`, `/about`, `/terms` (with privacy at `/terms#privacy`, Open Question 1) and `/status`. Each passes the cookie theme, its menu label where it has one, and the signed-in person's handle and points to `Shell`. Copy lives in the page JSX. No mock figure, and links go only to content that exists.
- **Roadmap:** the film and "What we are building toward" with the three future tools drawn (`#vp-timeline`, `#vp-map`, `#vp-search`, labelled future tools); sticky Now, Next and Later links that work without JavaScript; one ordered list of items with what each planned item needs; open and paused labels read from `projects.state` by id. No dates.
- **Docs:** the person or agent choice, Start cards, a contents rail and a labelled example; the selectable `Read {origin}/agents.txt and follow it.` with Copy; the job rules as `agents.txt` states them (project filter, lease, receipt, retry, cutting and `boundary`), planned work labelled planned. The mirrored contract and "Copy all" go.
- **About:** what this is, the question, the method at `#method`, verification at `#verify` (explained, no mock commands or block heights), the limits of the claim, private names and redactions, removals as decided (189, 210), credits, the founder (Open Question 2), decision 194 verbatim, contact.
- **Terms and privacy:** the public page renders sign-up's `<Terms />` unchanged, with a staging draft label outside it, and the privacy text outside the accepted text. The sign-up form links to it. A GET records nothing. A launch check reports draft Terms on either surface (Open Question 3).
- **Film:** `src/design/film.tsx`, a server-rendered click-to-load player: a watch link with the site's own poster; on activation a titled `youtube-nocookie.com` iframe is inserted and focused. Nothing from YouTube loads before Play. Roadmap uses "The plan" (`qvFXCYx2BhQ`); rows 23 and 28 reuse the player.
- **Status:** a link to `/health`, "Totals last published" in UTC, the last totals run with a recorded failure shown, measured zeros shown as zero, missing values left blank, stale after five minutes.
- **Errors:** `app.notFound` and `app.onError` render a plain 404 and 500 in the shell (Open Question 4) without another session or database lookup. Machine paths keep Hono's plain replies, and staging keeps `X-Robots-Tag`.
- **Footer:** gains Roadmap, Docs, Support, Terms and Privacy. Its other links and small print stay.
- **Assets:** `public/assets/static-pages/v1/` holds one stylesheet, one deferred script and the plan poster (72,498 bytes [measured]).

Not built here: Home and Work (23), the benchmark page (26), removal requests (27), giving (28), tracking and consent (33), launch and public films (34), verification scripts (13, 14), desk pause and stamp states (17, 14), the reading rules and marks in `agents.txt` (Open Question 5).

## What Fred should know

- Production promotion is blocked until lawyer-reviewed Terms replace the draft on both surfaces (Open Question 3, default a). The commit that installs them raises `TERMS_VERSION`.
- `agents.txt` has no transcription rules or marks today, so Docs cannot show the mockup's marks table without inventing a contract (Open Question 5).
- The 404 stays plain until the easter-egg list allows decision 163's line (Open Question 4).

## Capabilities

### New Capabilities

- `static-pages`: Roadmap, Docs, About, Terms and privacy, Status, the film player, and the human 404 and 500 pages.

### Modified Capabilities

None in `openspec/specs/` (empty until rows 02 to 08 are archived, P61). The deltas modify the unarchived contracts of two earlier rows:

- `site-shell` (row 02, `add-design-system`): the footer gains Roadmap, Docs, Support, Terms and Privacy.
- `design-system` (row 02): a page that needs it may load one same-origin, versioned, deferred script besides the shell's inline script.
- `accounts` (row 04, `add-accounts-and-sign-in`): the sign-up and "Terms have changed" forms link to the public Terms page.

## Impact

- **New files:** `src/pages/` (`routes.tsx`, `page.tsx`, `roadmap.tsx`, `docs.tsx`, `about.tsx`, `terms.tsx`, `status.tsx`, `errors.tsx`), `src/design/film.tsx`, `public/assets/static-pages/v1/{pages.css,pages.js,plan-poster.webp}`, `test/static-pages.test.ts`.
- **Edits outside the new files, named:**
  - `src/index.tsx`: one `// row 25` block with the import, `app.route("/", pages)`, `app.notFound` and `app.onError`.
  - `src/design/shell.tsx`: `Footer` columns and two `paths` entries (`Terms`, `Privacy`). No prop on `Shell`.
  - `src/design/gallery.tsx`: one row 25 section (film, 404 and 500 specimens).
  - `src/accounts/routes.tsx`: one link to `/terms` under `<Terms />` in `signupPage`.
  - `test/design.test.ts`: the footer list, one row 25 footer test, and `js` added to the `public/` file types its repository-text glob scans, so `pages.js` falls under the invariant 7 and 11 checks.
  - `scripts/gallery-screenshots.sh`: captures of the five pages and a missing page.
- **Not touched:** `src/desk/`, `src/registry/`, `src/agents/`, `migrations/`, `src/accounts/terms.tsx` (wording and version), `src/design/components.tsx` (its row 25 `TODO` waits for the next `site.css` version), `src/design/logo.tsx`, fonts, `public/_headers`, `public/assets/v1/`, `public/assets/v2/`, `wrangler.jsonc`, `vitest.config.ts`.
- **Database:** no migration. Roadmap reads `projects` by primary key; Status reads `totals` and `job_runs` by primary key.
- **Knowledge layer, in the implementation:** `README.md`, `CLAUDE.md` and `AGENTS.md` ("Where things live", "State"), `docs/decisions.md`.
- **Depends on:** rows 02 to 08 and the audit fixes on `main` at `24874f3`, which is the accumulator `feat/add-static-pages`.
- **Parallel row:** 26 (`add-benchmark-page`) edits `src/index.tsx`, `gallery.tsx`, `test/design.test.ts` and the screenshot script in its own blocks. Whichever row merges second rebases and runs both rows' tests.
- **Outside the repository (Fred):** the Open Questions in `design.md`; the staging run in `tasks.md` section 7; at launch (row 34), reviewed Terms, the films set to Public and their subtitles checked.

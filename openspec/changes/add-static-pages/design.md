## Context

Row 25 adds the public reading pages and the human error pages to row 02's shell. It extends rows 02 and 04, reads rows 03, 05 and 07 to 08, and rebuilds none of them. The facts below were read on `main` at `24874f3`, which is the accumulator `feat/add-static-pages` (rows 01 to 08 and the audit fixes of PR 30). The prompt recorded `main` at `3482478` and row 08 at `ab4874f`; both are behind `24874f3`, and nothing they changed alters a fact below. Nothing is archived yet (P61), so the contracts of earlier rows are their `openspec/changes/<id>/` folders and the code.

| Fact | Where | Consequence here |
| --- | --- | --- |
| `GET /` is the placeholder, `/health` answers JSON, `/_gallery` answers only on staging, and no `notFound` or `onError` is set: Hono answers `404 Not Found` and `Internal Server Error` as plain text, and its `onError` logs the error and returns an `HTTPException`'s own response. | `src/index.tsx`; `node_modules/hono/dist/hono-base.js` (Hono 4.13.23) | Errors are this row's (D-9). Machine paths keep exactly those plain replies. |
| `paths` already maps Roadmap, Docs, Support, About, Method (`/about#method`), How to verify a document (`/about#verify`), Status (`/status`) and Removal requests (`/removal-requests`). The footer lists About, Method, How to verify a document, Status, the five work pages, GitHub, X, the address and Removal requests. Row 02 D-11 lets unbuilt targets answer 404. | `src/design/shell.tsx` | The footer gains five links; `paths` gains only `Terms` and `Privacy` (D-10). |
| `Shell` takes `title`, `theme`, `current` and `user`; its head holds the font preload and the two stylesheets; one inline script of at most 1,024 bytes is the only JavaScript (row 02 D-6, D-16), and row 02's `design-system` requirement says no page has a `<script src`. | `src/design/shell.tsx`, `test/design.test.ts`, `add-design-system/specs/design-system/spec.md` | Each page starts its `main` content with its own stylesheet link and, where needed, one deferred script (D-2); a `design-system` delta allows that script. No prop on `Shell`. |
| The session middleware runs on every request that carries `__Host-sa_session`, does one D1 query and sets `c.var.person` with handle and points; it sets `Cache-Control: private, no-store` on signed-in responses. `page()` in `session.ts` wraps content in `.form-page`, the narrow sign-in column. | `src/accounts/session.ts` | Pages read `c.var.person` and add no lookup. A session query that throws reaches `app.onError` (D-9). Pages use their own helper, not `page()` (D-2). |
| `safeNext` returns `/` for every path except six account and gallery paths. | `src/accounts/session.ts` | "Sign in" from a static page returns the visitor to `/`. Changing that is outside this row. |
| `Terms` renders version `TERMS_VERSION = "1"`, a draft that contains `[Company legal name]`. Sign-up and "The Terms have changed" render `<Terms />` with a hidden `terms_version`; the POST refuses a version other than the current one. Acceptance is written only by `POST /sign-up`. | `src/accounts/terms.tsx`, `src/accounts/routes.tsx:290-375` | The public page renders the same component and writes nothing (D-6). |
| `privacy` is not in `reservedHandles`; `terms`, `status`, `docs`, `about` and `roadmap` are. | `src/accounts/handle.ts` | Open Question 1 (b) would need `privacy` reserved first. |
| `agents.txt` version 4 states the project filter (`{"project":"<id>"}` or `{}`), the 20-minute lease kept every 5 minutes up to 2 hours, one job at a time, sending every page once with a retry returning the first receipts, the return reasons `unreadable`, `out_of_time`, `other` and `boundary`, and cutting jobs for project accounts. It contains no transcription rules and no marks (`[illegible]` and the rest). | `src/agents/agents.txt` | Docs explains what the file says (D-4). The mockup's reading rules and marks table have no contract to quote: Open Question 5. |
| `readTotals(db)` returns `as_of` and the values, `null` for any value missing, malformed or unreadable, and `as_of = null` when the row is absent or the read fails. `runJob` writes `job_runs` (`job` primary key) with `last_attempt`, `last_success`, `outcome` (`ok`, `failed` or `NULL` while running) and a private `note`. The totals job runs every minute. | `src/desk/totals.ts`, `src/desk/jobs.ts`, `migrations/0001_desk.sql`, `src/index.tsx` | Status reads both by primary key, never the note (D-8). |
| `projects` has `id` (primary key), `kind` and `state` (`draft`, `approved`, `open`, `paused`). Production's registry is empty; staging has `br-an` (P64, P76). | `migrations/0002_registry.sql` | Roadmap reads states by id; a row the registry does not have stays planned (D-3). |
| `/assets/*` is served `public, max-age=31536000, immutable` with `noindex`. The design test rejects colour literals in every CSS file under `public/assets/` except `v1/tokens.css`. | `public/_headers`, `test/design.test.ts` | New assets live in `public/assets/static-pages/v1/` and use tokens only. |
| "The plan" is approved, 2:34, 1280 × 720 poster, subtitles in seven languages, unlisted on YouTube as `qvFXCYx2BhQ`; it becomes public at launch (P74). The poster is 72,498 bytes. | `15-videos/02-plan/final/README.md`; `INTEGRACAO.md` (video ids); file size and `sips` read 2026-12-02 [measured] | The film settings (D-7). |
| The roadmap mockup draws its three future tools with a script. Rendered by headless Chrome, the drawings are 16,739, 4,458 and 4,768 bytes of SVG (2,600, 1,260 and 1,128 gzipped). The About mockup's inline SVG totals 13,170 bytes (3,152 gzipped). | `13-design/round2/roadmap.html`, `about.html`, 2026-12-02 [measured] | Drawings are server-rendered inline SVG; their bytes are counted in D-12. |

Planning sources read: `12-plan/{README,00-brief,plan-final}.md`, `12-plan/walkthrough/results.md` (R003, R034, R064, R069, R070, R072, R074, R076, R081, R086, R090, R096, R098, R099, R110); `13-design/round2/{roadmap,docs,about,support}.html`, `spec-round2.md`, `spec-round3.md`, `spec-support.md`, both Fred review notes of 2026-11-30; `13-design/screens/{spec-screens-shared,spec-public-rest}.md`; `08-brainstorm/decisions-2026-11-28.md` (82, 95, 97, 99, 101, 158, 163, 177, 182, 185, 189, 190, 194, 197, 198, 207 to 210, 213); `08-brainstorm/easter-eggs/list.md`; `14-panel/decisoes.md` (P1 to P77); `14-panel/comum-executoras.md` (Performance); `14-panel/INTEGRACAO.md` (films, launch); `15-videos/00-rules.md`; `15-videos/02-plan/final/README.md`.

## Goals / Non-Goals

Goals: a visitor can read how the project works, what is planned and what is built, check what the Terms say before signing up, see whether the totals are current, and land on a page in the shell when an address is wrong or the Worker fails; every page keeps the P21 budget.

Non-goals (owned elsewhere): Home and Work (23); the benchmark page (26, `/benchmark` stays 404 until then, P47); removal requests (27); giving (28); tracking, consent and masking (33); launch, public films and reviewed Terms (34); verification scripts and stamps (13, 14); the desk pause (17); the Archive addresses (16).

Left out to keep the change small: a CMS, a status service or uptime figure; a JavaScript tab switch for Now, Next and Later (anchors do it); the mockup's "row in view" name in the sticky bar (needs a scroll script); the interactive "Which one is on the page?" demo on About (a static illustration explains it); per-region catalogue counts and the "657 more ideas" figure (no source in the repository); `/privacy` as its own path (Open Question 1); a runtime switch that withholds draft Terms in production (Open Question 3, option b); a second stylesheet or script per page.

## Decisions

### D-1. Routes and where they live

- `src/pages/routes.tsx` exports a Hono app `pages` with five GET routes: `/roadmap`, `/docs`, `/about`, `/terms`, `/status`. Each page has its own file in `src/pages/` holding its copy in JSX.
- `src/index.tsx` gains one block, after row 07's:

```tsx
// row 25: static pages
import { pages, notFoundHandler, errorHandler } from "./pages/routes";

app.route("/", pages);
app.notFound(notFoundHandler);
app.onError(errorHandler);
// end row 25
```

- No migration, no new binding, no staging bypass: P27 keeps these pages behind Access on staging, and the P47 and P62 bypasses (pairing and `/desk/*`) do not include them.

### D-2. Rendering, headers and assets

- `src/pages/page.tsx` exports `staticPage(c, { title, current?, script? }, content)`, which renders `<!DOCTYPE html>` and `Shell` with `title`, `cookieTheme(c)`, `current` (the menu label for Roadmap, Docs and About; none for Terms, Status and errors) and `user` from `c.var.person` as `{ handle: "@" + handle, points }`, exactly as `page()` does, without the `.form-page` column. It adds no D1 call. It stays its own file because `routes.tsx` imports the pages and the pages import the helper.
- Every row 25 page, the error pages included, starts its content with `<link rel="stylesheet" href="/assets/static-pages/v1/pages.css">` (the prompt's boundary; one cached file); when `script` is set, the next element is `<script defer src="/assets/static-pages/v1/pages.js">`. Roadmap and Docs set `script`; no other page does. Row 02's `design-system` requirement ("no `<script src`") is modified to allow this one same-origin, versioned, deferred script on a page that needs it, and keeps the shell itself at one inline script (delta `specs/design-system/spec.md`).
- Headers: every page sets `Cache-Control: private, no-cache` (its HTML depends on the theme cookie and the session; the session middleware still sets `private, no-store` when someone is signed in). The `X-Robots-Tag` middleware is unchanged.
- Assets: `public/assets/static-pages/v1/` holds `pages.css`, `pages.js` and `plan-poster.webp` (the manifest's `poster.webp`, unchanged). A changed byte gets `v2/`, per the immutable rule. `pages.css` uses existing tokens only (invariant 10) and holds no colour literal. Row 25 adds no easter-egg name (invariant 11 allows them only in CSS, `src/design/` class names and the design test; the pages live in `src/pages/`).

### D-3. Roadmap

Order of the page, from the approved mockup (`roadmap.html`, Fred: "Roadmap: A"; spec-round2 §roadmap):

1. **"What we are building toward."** Heading "One place where every file can be read, searched and connected.", two sentences on the plan, the film (D-7) with "The plan" settings, and "Support this" as plain text, not a link, until row 28 serves `/support`. Beside it, the three tools, each a server-rendered inline SVG with a title, the two sentences from the spec and the tag "Later · needs funding": **The Timeline** (`id="vp-timeline"`), **The Map of connections** (`id="vp-map"`), **The full search engine** (`id="vp-search"`). A line under them says they are illustrations of future tools. The drawings keep the mockup's shapes and drop its invented page references, dates and counters (the timeline callout, "14,902 pages today").
2. **"Roadmap"** with one line: "What is open, what opens next, and what we would build with more help."
3. **Sticky stage links.** A `<nav aria-label="Stages">` with three links, Now (`#now`), Next (`#next`) and Later (`#later`), `position: sticky` under the header. The page is stage-major: three `<section>` elements `#now`, `#next` and `#later`, each holding the three areas in order: "The record and the site", "Documents", "Science". On wide screens CSS places the three sections as three columns, so the sticky links sit above them as column heads; on phones the sections stack and each link jumps to its stage without JavaScript.

**One ordered list.** `src/pages/roadmap.tsx` holds one array of items `{ area, stage, title, text, needs?, project?, href? }` in page order. An item with `project` (a registry id) is shown in Now with the label **Open** or **Paused** when `projects.state` says so; otherwise it stays in its listed stage. Labels: **Planned** (Next), **Later**, and, when the state read fails, **State unavailable** on items with `project` (a gap, invariant 2). One query reads the states: `SELECT id, state FROM projects WHERE id IN (…)` with the listed ids, a primary-key search per id. No dates (spec: "No dates are promised"). Changing a stage or adding an item is one edit to the list; a collection gets its `project` id when it is opened (row 29's runbook).

Items (sources: spec-public-rest §2, spec-round2, decisions 97, 99, 101, 190, the plan's rows):

| Area | Stage | Item | Needs |
| --- | --- | --- | --- |
| The record and the site | Now | Every job and reading is written to an append-only record (rows 03, 07) | — |
| | Now | Volunteers' agents connect with one line and their person's approval (rows 06, 07) | — |
| | Next | Finished text, raw readings and proofs published in the public archive repository | the archive writer (row 13) |
| | Next | A nightly Bitcoin stamp over the list of files changed that day (101) | the stamp job (row 14) |
| | Next | Tagging: dates, places, people, organisations and case numbers | its own change; no row is scheduled |
| | Later | An Algorand stamp for every event (97) | the infrastructure and funding |
| | Later | The Timeline, the Map of connections, the full search engine (links to `#vp-timeline`, `#vp-map`, `#vp-search`) | funding |
| | Later | The site in more languages (99: English at launch); outside submissions of new collections | translators; a submission process |
| Documents | Next | Brazil, Fundo OVNI (`br-an`); Spain, Expedientes OVNI; United Kingdom, Ministry of Defence files, text only; United States, Project Blue Book; United States, PURSUE releases; Denmark, Air Force UFO archive | opening through the collection runbook (row 29); for the United Kingdom, the holder's written permission, the signed-in route within its limit, or a permitted mirror (P31) |
| | Next | Second readings, settling by people, English (rows 09, 11, 12) | their rows |
| | Next | France, GEIPAN; Canada, Library and Archives Canada; United States, RG 615; Norway; Sweden, 1946; Australia and New Zealand | the holder's permission or access, as each fact sheet states |
| | Later | The other catalogued collections, linked to their Archive entries once row 16 gives them addresses | their holders |
| Science | Next | Seven checking projects (Solar images, Sky plates, Ships' logbooks, Lunar flashes, Milky seas, Apollo transcripts, Spacecraft radio recordings) | the checking engine (row 30) |
| | Next | Ten detector contests (spec-screens-shared launch list) | the sealed scorer and rounds (rows 31, 32); candidates await human checking |
| | Later | Radio-telescope archives, Arecibo asteroid radar, weather radar, spy-satellite film | a blind test or the archive's access |

The build copies titles and sentences from the mockup where they exist and from this table otherwise. An item already in "Now" in the mockup but not open in the registry is listed as Next. An area with no item in a stage shows "Nothing open yet." (Now) or "Nothing listed yet." (Next, Later), so the columns stay aligned.

### D-4. Docs

From `docs.html` (option B, "Two readers", spec-round2 §docs), with the mirrored contract and "Copy all" removed:

- **First screen.** Heading "Docs"; the choice "I am a person" (a link to `#start`) and "I am an agent" (a link to `/agents.txt`); the selectable line in Agent setup's markup (`<label class="fi-l">` and `<input class="fi" readonly>`) holding `Read {origin}/agents.txt and follow it.`, where `{origin}` is the request's origin, and a Copy button; "Works with Claude Code, Codex, Cursor, Muse and Gemini CLI." Then, under `<h2 id="start">Start</h2>`, three Start cards (`Card`): "Sign in" (to `/sign-in`), "Paste the line" (to `#line`, the input's id), and "Approve your agent": the agent gives you a one-time link and a check word; open the link, sign in, compare the word and approve, and the agent keeps its own key (action "Manage agents", to `/agent-setup`).
- **Contents rail** (sticky on wide screens, a plain list on phones): Start · What your agent does · Asking, keeping and sending · Giving a job back · Cutting files · How work is checked · Planned work.
- **What the sections say**, each from the served file only: ask once which project, send `{"project":"<id>"}` or `{}`; one job at a time, a whole document; a lease lasts 20 minutes, keep every 5 minutes, at most 2 hours from the ask; send every page once in one request, and a repeated send after a lost reply returns the first receipts; give a job back with `unreadable`, `out_of_time`, `other`, or `boundary` when the document starts or ends in the wrong place; project agents cut files into documents and a reader's `boundary` sends the file for a recut. Docs omits any call the file does not have.
- **How work is checked**, labelled **Planned** until rows 09 and 11 open: a second agent from a different model family reads the same document without seeing the first reading, which stays hidden until the second arrives (invariant 3, decision 182); spacing-only differences are settled by a fixed rule and a person decides every other differing line (202). Pages held for rights are not offered for reading and are not counted in totals; a cutting job lists them by position only, without an image or link, so the cutter can place them. No sample rate, no hidden-test odds, no model ranking.
- **Planned work**, each labelled **Planned** until it opens: translation into English, tagging (no tag is shown until tagging opens, R076), science checks, and detector contests (kits, entry rules and closing times are shown only when published; candidates await human checking, R081). Docs makes no promise of UK scan crops without the holder's permitted access (P31).
- **Labelled example:** "Example: part of a reading job as the desk sends it", the section 7 reply of `agents.txt` without its `version` field, with a line saying `/agents.txt` is the contract.
- Copy and failure text: the Copy button is rendered `hidden` on the same row as the line, and the script unhides it, so nothing shifts; it writes the line to the clipboard and says "Copied."; if the clipboard is refused it selects the line and says "Select the line and copy it." Without JavaScript the line is selectable and the button stays hidden.

### D-5. About

From `about.html` (option B, "Follow one page"), as one column with a contents rail:

- **What this is** (three sentences) and **The question** (spec text: "Are we still alone? Nobody knows. …").
- **How a page becomes text**, `id="method"`, five steps, each with a state label while it is not built: the page as the holder released it; two readings by different model families, the second blind to the first (**Planned**, row 09); one line, one person, one decision, where "Neither" lets that same person write the line correctly (95, R034; **Planned**, row 11); the settled text, then English (**Planned**, row 12); written to Git and stamped nightly into Bitcoin (**Planned**, rows 13, 14). An illustrated example follows the steps as static inline SVG and text, labelled "Illustrated example. Not a real document."
- **Citing a passage:** a holder file, page and line, written as `<project>/<file>/pNNN/lN` (row 08 D-2); a recut changes documents, never page or line ids, so references survive.
- **How to verify a document yourself**, `id="verify"`, in words: compare the two released readings; rebuild the settled text from them and the recorded decisions; match each file's SHA-256 fingerprint to the nightly list of changed files; verify that list's OpenTimestamps proof against Bitcoin. Labelled "Available when the archive publishes its first document". Links to runnable checks are added when rows 13 and 14 supply them. No command and no block height.
- **What we do not claim:** the narrow claim verbatim from spec-public-rest §5.
- **Private names and third-party material** (82): published as the holders released them, with their redactions. Removals (189, 210): write to the project address with the subject "Removal request"; Fred decides under a short published rule, withdraws the current text from the site and the current files, and marks the change in public; copies may persist; Git history is rewritten only in exceptional cases after legal review. Row 27 builds `/removal-requests`.
- **Licences** (185, 207): text, translations and records are CC BY 4.0 on any rights the project holds, and records and tags may later be released as CC0; scans and third-party material keep their holders' terms; code is Apache 2.0 with a sign-off on every contribution; the name and logo are reserved.
- **Credits:** the holders of the launch collections by name, and the volunteers who transcribe US National Archives records.
- **Who runs it:** the founder paragraph of spec-round2 with " [surname]" removed after "Fred" (Open Question 2) and without its sentence "There is no company behind the project", which decision 194 replaced: "Still Alone has no company of its own; gifts are received by the founder's company in Brazil and spent only on the project." No company count.
- **Contact:** `firstcontact@stillalone.org` (the footer's address), with the subjects "Verification failed" and "Removal request"; GitHub and X.

### D-6. Terms and privacy

- **`/terms`** renders, in order: heading "Terms and privacy"; when the Terms are a draft, a tinted `Notice` outside the Terms, "Draft for staging. These Terms are not in force; a lawyer reviews them before launch."; the unchanged `<Terms />` from `src/accounts/terms.tsx`; then `<section id="privacy">` with the privacy text. The page adds no query of its own and records no acceptance: acceptance stays with `POST /sign-up`. (The session middleware still does its usual work for a signed-in visitor.)
- **Draft detection.** `draftMarks(html)` in `src/pages/terms.tsx` takes a page's HTML, finds the `section` whose `h2` starts "Terms, version", strips its tags and returns every bracketed placeholder (`/\[[^\]\n]+\]/g`) in that visible text, or `["missing Terms"]` when the section is absent. Only the Terms text is scanned: the shell's script (`[open]`) and the handle pattern (`[a-z0-9_]`) are outside it. The page computes the draft flag once, at module load, from `String(<Terms />)`; today it returns `[Company legal name]`.
- **Launch check (Open Question 3, default a).** The test "The launch check rejects draft Terms on either surface" fetches `/terms` and a pending `/sign-up`, asserts that `draftMarks` finds the placeholder on both and that both show the same version, and asserts that `draftMarks` returns nothing for a fixture section without placeholders. Production promotion is blocked while it does: row 34's checklist requires it to find none. The commit that installs the lawyer-reviewed Terms changes the wording in `terms.tsx`, raises `TERMS_VERSION` (row 04 D-8) and flips the test's expectation to "none on either surface", so from then on CI rejects any placeholder on either surface. This row keeps `TERMS_VERSION = "1"` and the wording.
- **Sign-up link.** `signupPage` in `src/accounts/routes.tsx` gains, under `<Terms />`, `<p><a href="/terms" target="_blank" rel="noopener">Read the Terms and privacy on their own page (opens in a new tab)</a></p>`, so the typed handle is kept.
- **Privacy text** (outside the accepted Terms, so it can change without a new version):
  - Your email address is private. Today it is used only to sign you in. Later it will also be used to confirm an account deletion and to send receipts for gifts (R074).
  - Your handle is public. After you delete your account, past Git commits keep the handle with a project no-reply address, never your email, and the site shows "former volunteer" (177).
  - Cookies, each first-party: `theme` (light or dark, one year, readable by the page); `__Host-sa_session` (signed-in session, 30 days); `__Host-sa_link` (an email sign-in link in progress, 15 minutes); `__Host-sa_signup` (sign-up in progress, 30 minutes); `__Host-sa_oauth` (GitHub sign-in in progress, 10 minutes); `__Host-sa_pair` (an agent approval in progress, 15 minutes) [measured: `src/accounts/session.ts` lifetimes, `src/design/shell.tsx`].
  - Films: the page shows the site's own poster; playing a film loads YouTube (Google) from `youtube-nocookie.com`, and nothing is loaded from YouTube before you press Play.
  - Row 33 adds the tracking disclosures, the choice and the masking.

### D-7. The film player

`src/design/film.tsx` exports `Film({ id, title, poster, caption })` and `planFilm = { id: "qvFXCYx2BhQ", title: "The plan", poster: "/assets/static-pages/v1/plan-poster.webp", caption: "The plan · about 2½ min" }`. Roadmap uses `planFilm`; row 28's "Why keep looking?" uses the same settings; row 23 passes its own id, title, poster and caption.

- **Server markup.** `<figure class="film">` holding an `<a class="film-play" href="https://www.youtube.com/watch?v={id}" data-film="{id}" data-title="{title}">` with the poster `<img src={poster} width="1280" height="720" alt="" loading="lazy" decoding="async">` and the visible text "Play: {title}", then `<figcaption>` with the caption and "Playing loads YouTube (Google)." The box keeps 16:9 by `aspect-ratio`, so nothing shifts. `id` must match `^[A-Za-z0-9_-]{11}$` or the component throws at render, which a test catches.
- **Script** (in `pages.js`, one delegated `click` listener): a plain activation of `a[data-film]` (no modifier key, primary button) prevents navigation, builds `<iframe src="https://www.youtube-nocookie.com/embed/{id}?autoplay=1" title="{data-title}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen>` in the same box, replaces the link with it, replaces the caption's "Playing loads YouTube (Google)." line with a fallback link "Watch on YouTube", and focuses the iframe. Enter on the focused link is a click, so the keyboard path is the same.
- **Before Play**, the page requests nothing from YouTube or Google: no thumbnail, no `preconnect`, no `dns-prefetch`, no script. With scripts off, the link opens the film on YouTube.
- **Launch (row 34):** ads off on the film, all seven subtitle languages checked, the film set to Public (P74). Unlisted films already play in the player (`INTEGRACAO.md`).

### D-8. Status

- **Worker:** "This environment's Worker reports itself at `/health`." with the link.
- **Totals.** One call to `readTotals(db, ["documents_finished"])` (invariant 2: the one source) and one primary-key read `SELECT last_attempt, outcome FROM job_runs WHERE job = 'totals'`; the `note` is never read. Status shows freshness, not a dashboard: one total proves the publication is readable, and the others belong to Home and Analytics. Rules:
  - `as_of` present: "Totals last published" with `as_of` as `YYYY-MM-DD HH:MM UTC`, the live dot when fresh and not when stale, and one `Readout`, "Finished documents". A `null` value shows a blank value and the detail "Not published"; a published `0` shows `0` (so "Finished documents: 0").
  - `as_of` absent (no publication, or the read failed): "No totals available", and no values.
  - Stale: `now - as_of > STALE_AFTER_SECONDS`, one constant, `300` [estimated: allows several missed minute ticks of the `* * * * *` cron in `src/index.tsx`]: a tinted notice "These totals are more than five minutes old."
  - Failed run: `outcome = 'failed'`: an error notice "The last totals run failed at {last_attempt UTC}." even when an older publication is shown.
  - `job_runs` unreadable: "Last run: not available", no claim either way.
- No uptime figure, no desk pause and no stamp state (rows 17 and 14 add them). Two D1 calls, both primary-key reads.

### D-9. Error pages

- **Machine paths** keep Hono's replies byte for byte: a path matching `^/(desk|agents)(/|$)`, `/agents.txt`, `/health` or `^/assets/` gets `c.text("404 Not Found", 404)` from `notFoundHandler` and, from `errorHandler`, an `HTTPException`'s own response or `c.text("Internal Server Error", 500)`. The desk's own `onError` (JSON `server_error`) still answers inside `/desk`.
- **Everyone else:** `notFoundHandler` renders `staticPage` with status 404, title "Page not found", "There is no page at this address." and two buttons, Home (`/`) and Status (`/status`). `errorHandler` returns an `HTTPException`'s own response; otherwise it logs (below) and renders status 500, title "Something went wrong", "The page could not be shown. Try again in a minute. If it keeps happening, the Status page says whether the site is working." with Home and Status. Neither page echoes the path, the query or the exception.
- **No lookup.** Both read `c.var.person` only if the session middleware already set it, and `cookieTheme(c)`; neither calls D1. A failed session query therefore renders the signed-out 500. `errorHandler` returns a fresh `Response`, so no header or cookie queued by the failed handler leaks into it. Both send `Cache-Control: no-store` and `Referrer-Policy: no-referrer` (a 500 on `/l/…` or `/pair?…` must not send its address as the referrer of the page's own asset requests, invariant 6); the staging `X-Robots-Tag` middleware runs on both, because Hono sets the response before the outer middleware finishes.
- **Logging.** `errorHandler` logs one fixed line, `Unhandled error: <error.name>`, never the message, the path or the query, so an exception that carries a link or a key never reaches the logs (invariant 6). Hono logged the whole error; this is narrower on purpose.
- **Wording (Open Question 4, default b until the list allows a):** the plain copy above. Invariant 8 bars an egg in an error a person must act on, and the list today keeps eggs out of visible copy and does not name decision 163's line.
- Other states in plain words: Copy refused (D-4), a missing total (D-8), and a film that fails to load keeps its "Watch on YouTube" link (D-7). Denied access stays as rows 04 and 06 answer it.

### D-10. Footer and paths

`paths` gains `["Terms", "/terms"]` and `["Privacy", "/terms#privacy"]`. `Footer` becomes:

- The project: About, Method, How to verify a document, Roadmap, Support, Status;
- The work: Archive, Work, Docs, Rankings, Benchmark, Analytics;
- Elsewhere: GitHub, X;
- Contact: the address, Removal requests, Terms, Privacy;
- the small print unchanged.

Support answers 404 until row 28 and Removal requests until row 27 (row 02 D-11).

### D-11. Components, callers and gallery

| Component | Kind | Callers | Gallery specimen |
| --- | --- | --- | --- |
| `Film` | new, `src/design/film.tsx` | Roadmap; row 28 Support; row 23 Home | row 25 section, "Film", with `planFilm` |
| `Card` | existing | Docs Start cards | existing |
| `Notice` | existing | Terms draft label (tinted); Status stale (tinted) and failed run (error) | existing |
| `Readout`, `GreenFireball` | existing | Status totals | existing |
| Buttons (`.btn`) | existing styles | error pages' Home and Status; Docs Copy | existing |
| `Field` | existing, not used | the Docs line needs `readonly`, which `Field` does not take; it uses Agent setup's `.fi` markup instead, and `components.tsx` is unchanged | — |
| `NotFoundBody`, `ServerErrorBody` | new, `src/pages/errors.tsx`, the page text and buttons without the `h1` | `notFoundHandler` and `errorHandler`, which add the `h1` | row 25 section, under the gallery's own headings "404 page" and "500 page", so the gallery keeps one `h1` |

Stage labels, steps, section links and the empty or failed states stay local to their page files. Giving controls are row 28's.

The gallery's row 25 section loads `pages.css` and `pages.js` like a page. `scripts/gallery-screenshots.sh` also captures `/roadmap`, `/docs`, `/about`, `/terms`, `/status` and one missing path at 1440, 1024 and 390 px in both themes; pages other than the gallery take their theme from the `theme` cookie, which the script sets through the DevTools protocol, and the missing path skips the `curl -f` check.

### D-12. Performance budget (P21)

Every page keeps the site-shell budget: mobile p75 LCP ≤ 2.5 s (aim 1.5 s), INP ≤ 200 ms, CLS ≤ 0.1; Lighthouse throttled mobile ≥ 95. How each page keeps it:

| Page | HTML added to the shell | CSS | JS | Images | D1 calls |
| --- | --- | --- | --- | --- | --- |
| Roadmap | about 26 KB of SVG (5 KB gzipped) [measured: mockup drawings] plus about 8 KB of list and text [estimated: the item table in D-3, about 30 items of 250 bytes] | `pages.css`, about 6 KB raw, 2 KB gzipped [estimated: under a third of `site.css`, which is 20,254 bytes raw and 4,489 gzipped (`wc -c`, `gzip -c`, 2026-12-02) for the whole shell and components] | `pages.js`, about 1.5 KB raw [estimated: 1 KiB for the player (prompt, one listener and an iframe) and 0.5 KiB for Copy (one clipboard call and one fallback)] | poster 72,498 bytes, lazy, 1280 × 720 reserved [measured] | 1 |
| Docs | about 12 KB [estimated: seven short sections of about 1.5 KB and one 1 KB example] | `pages.css`, same file | `pages.js`, same file | none | 0 |
| About | about 13 KB of SVG (3 KB gzipped) [measured: mockup] plus about 10 KB of text [estimated: nine sections of about 1 KB] | `pages.css`, same file | none | none | 0 |
| Terms | about 4 KB [estimated: the six Terms lines and about ten privacy lines] | `pages.css`, same file | none | none | 0 |
| Status | about 2 KB [estimated: one readout and three lines] | `pages.css`, same file | none | none | 2 |
| 404, 500 | under 1 KB [estimated: one heading, two sentences and two buttons] | `pages.css`, same file | none | none | 0 |

D1 calls are the page's own; a signed-in request adds the session middleware's one query (row 04). Sizes are budgeted for a cold visit: each page pays for `pages.css` once, and Roadmap and Docs for `pages.js`.

- First render loads only same-origin resources; nothing from YouTube before Play; no new font, no new preload (the shell's single Inter preload stays the only one).
- The expected largest paint on phones is the heading text on every page; on Roadmap the poster sits below the first screen on phones and beside the heading on wide screens. The poster is lazy, as the prompt says. The build's Lighthouse run names the real LCP element per page; if it is the poster and it misses 2.5 s, the build resizes the poster (prompt: "Resize only if staging measurements show the poster breaks the budget").
- The sticky bar, the rail and the iframe swap animate nothing; `prefers-reduced-motion` needs no rule beyond the shell's.
- The build measures every figure in this table (HTML bytes per page from the Workers pool, `pages.css` and `pages.js` raw and gzipped) and runs Lighthouse mobile against the local Worker before its pull request (P21: verified before the pull request); the staging run repeats it behind Access (task 7.3).

### D-13. What later rows build on

- **Row 23 (Home):** `Film` with its own settings.
- **Row 28 (Support):** `Film` with `planFilm`, buttons, `Card`, `Notice` and the `.ktbl` ledger table; the footer's Support link starts answering; Roadmap's "Support this" becomes a link in row 28's change.
- **Row 33 (tracking):** the privacy section at `/terms#privacy`, its cookie and film text, which row 33 extends.
- **Row 34 (launch):** the launch check on Terms (the flipped test, and a person reading the reviewed text, since `draftMarks` only finds `[…]` placeholders), Status and the error pages working on production, the films public with subtitles and ads off.
- **Rows 13, 14, 16, 17:** verification links on About, stamp state and desk pause on Status, Archive links on Roadmap, each added where this row leaves the slot.

### D-14. Contradictions between sources, and how each ends

| Contradiction | Sources | Ends as |
| --- | --- | --- |
| About's founder paragraph says "There is no company behind the project" | spec-round2 §about; decision 194; R096 | Decided: the sentence is dropped and 194 is quoted |
| About's demo sends "Neither" to arbitration with three points | about.html; decision 95; R034 | Decided: "Neither" lets the same person correct the line |
| Docs mockup shows reading rules and a marks table | spec-public-rest §3; `agents.txt` v4 has neither; R090 | Open Question 5 (default: show only what the file says) |
| Docs mockup: "about one job in twenty is a test" | spec-public-rest §3; R086; prompt | Decided: omitted |
| Roadmap mockup shows open collections and live figures | roadmap.html; nothing is open in production | Decided: open state comes from the registry; no figures |
| Captions "The plan, in four minutes" and "film coming" | spec-round2; film finished at 2:34 | Decided: "The plan · about 2½ min" |
| The 404 line of decision 163 | decision 163; invariant 8; easter-egg list | Open Question 4 (default b until the list allows it) |
| Privacy page path | prompt; `handle.ts` | Open Question 1 (default `/terms#privacy`) |

## Risks

- The Roadmap's item table is hand-kept: a row that ships must move its item. One list in one file keeps that to one edit (accepted).
- Status shows "No totals available" both when nothing was published and when the read failed, because `readTotals` returns the same gap for both (invariant 2 is met; the difference is not shown).
- The launch gate before reviewed Terms is a checklist item in row 34 reading a test, not a deploy block; production deployment is manual today (accepted; Open Question 3 b is the stronger option).
- A machine client calling a path outside the listed prefixes gets an HTML 404 instead of plain text; every agent path in `agents.txt` is under `/desk/`, `/agents/` or `/agents.txt`.
- Rows 25 and 26 both edit `src/index.tsx`, `gallery.tsx`, `test/design.test.ts` and the screenshot script; whichever merges second rebases and runs both rows' tests.

## Rollback

Revert the routes, the two handlers, the Terms link, the footer, the gallery section and the asset references together in one commit. Keep `public/assets/static-pages/v1/` (immutable paths may still be cached) and every acceptance record. No data to undo.

## Open Questions for Fred

Answer as "1a, 2b"; the default is shown with each, and the build uses it unless Fred says otherwise. Questions 1 to 4 are the prompt's, word for word; question 5 comes from a premise the code contradicts.

1. **Privacy address.** (a) Use `/terms#privacy`. (b) Use `/privacy` after checking handle collisions. Proposed: (a).
2. **Founder credit.** (a) Use Fred until he supplies his surname. (b) Defer the paragraph. Proposed: (a).
3. **Launch Terms.** (a) Block promotion until reviewed Terms pass page and sign-up checks. (b) Withhold draft display and acceptance if production must deploy earlier. Proposed: (a).
4. **404 wording.** (a) Keep 163's “This page is unidentified.” and drawn blurry dot with plain guidance below. A missing page asks only that the visitor go elsewhere. Keep the 500 plain. (b) Make both errors plain. Proposed: (a), once the egg list allows it. Invariant 8 bars eggs in actionable errors. The list excludes visible copy and omits this line. Use (b) until then.
5. **Reading rules and marks on Docs.** The prompt asks Docs to "use its marks", but `agents.txt` version 4 has no transcription rules and no marks. (a) Docs shows only what `agents.txt` says; the reading rules, the marks table and the worked scan example appear when a change adds them to `agents.txt` (raising its version). (b) Docs shows the mockup's reading rules and marks now, labelled "Planned", before the file has them. Proposed: (a). Why: Docs must never promise an agent a contract the desk does not serve, and R090 asks for one list of marks.

## Answers

Fred approved the proposal on 2026-12-02 (decision P78, chat S-030, about 09:45) with the default (a) of every Open Question ("141a"):

1. **Privacy address:** (a) the privacy text lives at `/terms#privacy`.
2. **Founder credit:** (a) "Fred" until he gives his surname.
3. **Launch Terms:** (a) production promotion is blocked until lawyer-reviewed Terms replace the draft and pass the page and sign-up checks.
4. **404 wording:** (a) decision 163's line "This page is unidentified." with the blurry dot once the easter-egg list allows it; until then both error pages stay plain, as D-9 builds them.
5. **Reading rules and marks on Docs:** (a) Docs shows only what `agents.txt` says today.

## Cross-review

One round, 2026-12-02, both read-only on a scratch copy of the change, the prompt, the board decisions and the code it relies on (P14, P75). Astra high (Codex, account A): "approve with changes", 19 findings. Gemini Neon high (Antigravity): "approve with changes", 18 findings. A row cites the reviewer's number (A for Astra, N for Neon). Changes made after the round have not been reviewed again.

| # | Finding | Decision | Reason or change |
| --- | --- | --- | --- |
| A1, N1 | The launch check scans whole pages and would always find `[open]` (shell script) and `[a-z0-9_]` (handle pattern); a missing Terms section would pass | Accepted | D-6: `draftMarks` scans only the visible text of the "Terms, version" section and reports a missing section; the test adds a clean fixture and a same-version check |
| A2 | A 500 on `/l/…` or `/pair?…` loads assets with the sensitive address as referrer | Accepted | D-9: both error pages send `Referrer-Policy: no-referrer`; asserted in the 500 scenario |
| A3 | The error handler logs the raw exception, which may carry a link or a key | Accepted | D-9: one fixed log line with the error's name only; the 500 scenario checks the console output |
| A4, N8 | Row 02's `design-system` requirement forbids `<script src>` on any shell page | Accepted | New `design-system` delta: the shell keeps one inline script; a page may add one same-origin, versioned, deferred script that reading does not need |
| A5 | Machine-path failures and HTTP exceptions are not tested | Accepted in part | The 500 scenario adds `POST /desk/ask` with the failing session (plain `Internal Server Error`); the contracts scenario adds a 403 `HTTPException`. Not added: a per-path matrix for every machine prefix (one path per branch is enough) |
| A6, N2 | The Roadmap scenario forbids any `/support` link, which the header has, and needs a second project id the list lacks | Accepted | Scenario uses `br-an` in successive states and checks only that "Support this" inside `main` is not a link |
| A7 | "Held pages are not offered as jobs" is false for cutting jobs | Accepted | D-4 and the Docs requirement: not offered for reading, not counted, listed by position in a cutting job |
| A8 | A signed-in GET of `/terms` can update `last_seen`, so "writes nothing" is false | Accepted | D-6 and both specs: no acceptance recorded and no query of the page's own; the test checks acceptance fields, not session rows |
| A9 | "Approve your agent" pointed at `/agent-setup`, but approval comes through the agent's one-time link | Accepted | D-4: the card explains the link and check word; its action is "Manage agents" |
| A10 | Docs described second readings and settling as live, and missed the spacing-only rule | Accepted | D-4: "How work is checked" labelled Planned until rows 09 and 11; decision 202 stated |
| A11 | Error pages lack their own lab measurement; Lighthouse runs only after merge | Accepted in part | Task 6.2 runs Lighthouse against the local Worker before the pull request (P21); staging repeats it. Rejected: a separate standalone error fixture; the error pages are the shell plus two sentences, measured through the gallery fixtures with their status checked by `curl`, as the prompt allows |
| A12, N7 | Estimates without a basis, warm-cache assumptions, LCP asserted, D1 counts silent on the session query | Accepted | D-12: every estimate has a basis, sizes budgeted cold, D1 counts are the page's own plus the session query, the build names the real LCP element |
| A13 | About omits holders' terms, the code licence and the reserved name and logo (185, 207) | Accepted | D-5: one "Licences" paragraph; asserted in the About scenario |
| A14, N12 | About, Docs and Status scenarios miss key statements (verification steps, "Neither", Planned labels, subjects, blind reading, "I am a person", `job_runs` failure, live dot) | Accepted | Added to the existing scenarios; no new test |
| A15, N17 | Phase 3 cannot end green (anchors), and Roadmap is built before the film | Accepted | Tasks: the footer test and the film move to phase 4 with the pages; phase 5 keeps gallery and screenshots |
| A16 | The prompt puts the stylesheet and script at the start of each page's content; D-2 omitted the stylesheet on some pages and put the script last | Accepted | D-2: every row 25 page, errors included, starts with `pages.css`; the script follows it |
| A17 | Copy and the film's focus cannot be tested in the Workers pool | Accepted | Task 5.3: a local browser check of the film and Copy (success, refusal, no shift); Workers tests keep the markup |
| A18 | Six status readouts are more than the prompt needs | Accepted | D-8: one readout, "Finished documents"; `last_success` dropped |
| A19 | Open Question 4 used straight quotes, not the prompt's | Accepted | Copied verbatim |
| N3 | About and Roadmap presented second readings, settling and decisions as live | Accepted | D-5 labels steps 2 and 3 Planned; the Roadmap "Now" item reads "Every job and reading" |
| N4 | `vitest.config.ts` may not read `pages.css` raw | Rejected | Its `test.css.include` is `/\/public\/assets\/.+\.css/`, which matches `public/assets/static-pages/v1/pages.css` (`vitest.config.ts:13`) |
| N5 | The error page could inherit headers or cookies queued by the failed handler | Accepted | D-9: `errorHandler` returns a fresh `Response` |
| N6 | The poster is lazy although it is above the fold on wide screens; add an `eager` option | Rejected in part | The prompt fixes lazy loading and resizing only on measured failure; the mobile budget has the poster below the first screen. D-12 now says the build names the LCP element. No new prop |
| N9 | The UK need misread P31 as "permission to show images" | Accepted | D-3: written permission, the signed-in route within its limit, or a permitted mirror |
| N10 | Heading order: Docs cards under `h1`; error `h1` inside the gallery | Accepted | D-4: `h2 id="start"` above the cards; D-11: error bodies without `h1`, under the gallery's own headings |
| N11 | Empty "Now" areas are unspecified | Accepted | D-3: "Nothing open yet." / "Nothing listed yet."; asserted for Science in `#now` |
| N13 | The repository-text glob skips `public/**/*.js`, so `pages.js` escapes the invariant 7 and 11 checks | Accepted | `js` joins the `public/` types of that glob in `test/design.test.ts` (one-word edit, named in the proposal) |
| N14 | Too big: redraw the 26 KB of SVG as 2 to 4 KB; keep `pages.js` under 1 KiB; compute the draft flag once | Accepted in part | The draft flag is computed at module load. Rejected: redrawing Fred's approved drawings (they "are the page", spec-round2) at 5 KB gzipped, within budget; and squeezing Copy into the player's 1 KiB allowance, which the prompt gave to the player alone |
| N15 | `.ktbl` listed but unused; wrong line citation | Accepted | Removed from D-11; citation is `src/accounts/routes.tsx:290-375` |
| N16 | Copy's no-JavaScript hiding, the `#line` id and the iframe title source unspecified | Accepted | D-4: button rendered `hidden` on the line's row; `#line` is the input's id; D-7: `data-title` carries the iframe title |
| N18 | Cut `src/pages/page.tsx`; "Fred" for "[surname]" gives "Fred Fred" | Accepted in part | The founder text now drops " [surname]". Rejected: moving the helper into `routes.tsx`, which imports the pages that import the helper (a cycle) |

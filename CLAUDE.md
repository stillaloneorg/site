# Working on the Still Alone site

This repository serves stillalone.org, “Open science on UAP”. Volunteers' agents read public government files, and people settle disagreements between independent readings.

## Golden rules

- Every commit carries a `Signed-off-by:` line from the responsible person. The operator signs for work written by an agent.
- Keep secrets out of the repository, commit messages and logs.
- A write to `ledger` also writes `award_totals`, and a write to `units` writes `document_totals` and `collection_counts`, through their triggers, so `meta.changes` counts the triggers' rows (an award reports 3). Never check `meta.changes` on a write to `ledger` or `units`.
- @fredestante approves every proposal and personally merges changes to `main`.
- The repository is public and `main` is protected: no deletion, no force-push, changes only by pull request. Everything pushed is public at once: branches, pull request texts and workflow logs.
- Anyone may open a pull request. @fredestante reviews every one from outside, and none of those is ever merged automatically.
- Performance is a rule: every page stays within the budget in `openspec/specs/site-shell/spec.md`; a change that breaks it is not done.
- Give each changed file under `public/assets/` a new versioned path in the same change. The version is the `v1` directory in `assets/v1/` or `assets/fonts/v1/`. Editing in place serves stale copies for a year.

## Where things live

| Change | File |
| --- | --- |
| Health response | `src/index.tsx` |
| HTML framing and HSTS headers, indexing header table, `robots.txt`, page descriptions and the project's structured data | `src/discovery/indexing.ts` (`indexingRules`), `src/discovery/robots.ts`, `src/discovery/site.ts` |
| Design tokens | `public/assets/v6/tokens.css` (`v1` to `v5` stay for cached pages; `v6` adds the Benchmark chart and language colours) |
| Site stylesheet and font faces | `public/assets/v8/site.css` (Review uses `public/assets/v6/site.css`, `v2` to `v5` and `v7` stay for cached pages; `v8` adds the footer's sky) |
| Self-hosted fonts and their licences | `public/assets/fonts/v1/` |
| Static asset headers | `public/_headers` |
| Site icon and `/favicon.ico` | `public/assets/v1/icon.svg`, the `/favicon.ico` route in `src/index.tsx` |
| Shell, components and gallery | `src/design/` |
| Header and footer, account menu, points and lines | `src/design/shell.tsx`, `shellUser` in `src/accounts/session.ts`, `readStatus` in `src/home/page.tsx` (Home and Take part only) |
| Gallery screenshots | `scripts/gallery-screenshots.sh` |
| Design tests | `test/design.test.ts` |
| The five paper drawings: spotting card (Archive), sighting to file (About), footer sky (every page with the shared footer), lamp (`/pair/approved` while reading, Review's empty page), sky search (Take part) | `src/design/drawings.tsx`; sprites and `drawings.css` in `public/assets/drawings/v1/` (colours through the page's tokens, a change takes a new `v` directory); the sky's layout and its one light are in `public/assets/v8/site.css` |
| Drawing tests | `test/drawings.test.ts` |
| Benchmark page, charts and SVG downloads | `src/benchmark/page.tsx`, `src/benchmark/charts.tsx`, the `// row 26` block of `src/index.tsx` |
| Benchmark lab logo symbols | `src/benchmark/labs.tsx` |
| Benchmark data (aggregate scoreboard and API cost, one refresh per commit) | `src/benchmark/data.json`, prepared for charts in `src/benchmark/board.ts` |
| Benchmark import | `node scripts/import-benchmark.ts <scoreboard.json> <api-cost.json>` (`scripts/import-benchmark.ts`) |
| Benchmark page stylesheet and highlighting script | `public/assets/benchmark/v2/benchmark.css`, `public/assets/benchmark/v1/benchmark.js` (`public/assets/benchmark/v1/benchmark.css` and `public/assets/v1/benchmark.css` stay for cached pages) |
| Benchmark tests | `test/benchmark.test.ts`, `test/benchmark-import.node-test.ts`, `test/benchmark-script.node-test.ts` |
| Progress (`/progress`), totals, boards, Benchmark and points | `src/progress/page.tsx`, `src/index.tsx` |
| Progress wall and rivers, sky and activity | `src/progress/record.tsx`, `src/progress/charts.tsx` |
| Redirects from `/analytics` and `/rankings` | `src/home/moved.ts` |
| Board labels, collection titles and ordinals shared with profiles | `src/rankings/page.tsx` |
| Progress boards, kept rows, opened kinds and the `placing()` lookup | `src/rankings/board.ts` (opened kinds in `openedKinds`) |
| Award totals behind the boards and the header's points (two triggers on `ledger`), their comparison, rebuild and cost | `migrations/0026_award_totals.sql`, "Award totals" in `docs/d1-size-and-cost.md` |
| Page counts by document (two triggers on `units`), their comparison and cost | `migrations/0027_document_totals.sql`, "Document totals" in `docs/d1-size-and-cost.md` |
| Page and document sums by collection behind the minute totals and the collection figures (three triggers on `document_totals`), their comparison, the rebuild of both levels and cost | `migrations/0029_collection_counts.sql`, "Collection counts" in `docs/d1-size-and-cost.md` |
| Progress cover sprite (shared drawings from `src/home/art.tsx`) | `public/assets/progress/art/v1/covers.svg`, built with `node scripts/cover-sprite.ts` |
| Progress stylesheet | `public/assets/progress/v5/progress.css` (`progress/v1` to `progress/v4` and the old Rankings and Analytics stylesheets stay for cached pages) |
| Progress and board tests | `test/progress.test.ts`, `test/rankings.test.ts` |
| Contest page, chart downloads and gallery section | `src/contests/page.tsx`, `src/contests/gallery.tsx`, the `// row 32` block of `src/index.tsx` |
| Contest reads (one per section, D1 only) | `src/contests/read.ts` |
| Contest record schemas, the `contests` mirror job and its GitHub reads (production reads `stillaloneorg/contests`; staging reads none) | `src/contests/validate.ts`, `src/contests/sync.ts`, `src/contests/github.ts` |
| Contest receipts for the freeze | `node scripts/contest-receipts.ts <environment> <project> <round>` (`scripts/contest-receipts.ts`; run `node --test scripts/contest-receipts-test.ts`) |
| Contest schema | `migrations/0023_contest_rounds.sql` |
| Contest page stylesheet | `public/assets/contests/v1/contests.css` |
| Contest tests and fixtures | `test/contests.test.ts`, `test/contests-page.test.ts`, `test/fixtures/contests/` |
| Contest cost | `docs/contest-rounds-cost.md` |
| Archive routes (Browse and search, collection, file, Document, line address, scans) | the `// row 16` block of `src/index.tsx` |
| Archive atlas, filters and results (`catalogue_page` for groups of 20 holdings, `page` for documents) | `src/archive/browse.tsx`, word search in `src/archive/search.ts`, shared sighting keys and filters in `src/discovery/membership.ts` |
| Archive country and collection drawings (`src/archive/art.ts` and `src/home/art.tsx`) | `public/assets/archive/art/v4/tiles.svg` (`v1` to `v3` stay for cached pages), built by `src/home/cover-sprite.ts` with `node scripts/cover-sprite.ts --archive` |
| Dotted land of the world map on Home and Archive (one path; its stroke comes from each page's `.land` rule) | `public/assets/archive/map/v1/land.svg` (a change takes a new `v` directory), used by `atlasPlate` in `src/archive/art.ts` |
| Short collection lists and their full lists (`?all=1`, 75 a page): Home 12 (its link opens Take part's list), Take part 10, Archive 10, Progress 6 rivers and 10 menu choices | `allPage`, `allSlice` and `frontOf` in `src/home/shared.ts` |
| Fixture of 70 or 200 open collections for the size tests of those four pages (each under 120,000 B) | `test/fixtures/collections.ts` |
| Collection page, file page (50 documents per page) and line address | `src/archive/collection.tsx` |
| Document page, its reader, scan pane, Source and Proof | `src/archive/document.tsx`; "How this text was made" in `src/archive/record.tsx` |
| Document states (D-5 order) and their words | `src/archive/state.ts` (`documentState`, `fileDocuments`, `documentWords`) |
| Document descriptions on the Archive pages (the copy's columns, the summary and its line) | `src/archive/descriptions.ts` (`descriptionColumns`, `readDescription`) |
| Archive project guard and scan route (page and small copies only) | `src/archive/guard.ts` (`archiveProject`), `src/archive/scan.ts` |
| Checked copies and the word index (`copies` job, minute chain after publication) | `src/archive/copies.ts`, `src/archive/text.ts` |
| Catalogue of holdings, its import and the open projects' catalogue ids | `src/archive/catalogue.json`, `src/archive/catalogue.ts`, `scripts/import-catalogue.ts` (`node scripts/import-catalogue.ts <collections.json>`), `src/archive/projects.json`, `src/archive/cases.json` |
| Archive stylesheets and scripts | `public/assets/archive/v5/archive.css` for Browse (tile layout, with drawing colours in the sprite from site tokens), `public/assets/archive/v6/archive.css` for Collection, File, Document and the discovery pages (`v1` to `v4` stay for cached pages), `public/assets/archive/v1/` (`archive.js`, `document.js`) |
| Archive schema (`copies`, `passages`, the display-copy digests on `units`) | `migrations/0014_archive_pages.sql` |
| Archive tests | `test/archive.test.ts` (round trips counted with `test/helpers/round-trips.ts`), `test/take-part-browser.node-test.ts` (tile comparisons in both themes), `scripts/import-catalogue-test.ts` (run `node --test scripts/import-catalogue-test.ts`) |
| Document descriptions: validation, settling, the text check, the title, the facts sentence and the Git file `dNNN.description.md` | `src/desk/describe.ts` |
| Description check job (offer, packet, send) and the top-tier list | `src/desk/description-check.ts`, `src/science/rule.ts` (`topTier`, changed only by a reviewed change) |
| Document descriptions schema (`copies` description columns, `description_checks`) | `migrations/0022_document_descriptions.sql` |
| Document descriptions tests | `test/document-descriptions.test.ts` |
| Document descriptions cost, measurement and the summary swap command | `docs/document-descriptions.md` |
| Approved Archive and Document drawings | `docs/mockups/nav-archive.html` (A, Browse), `docs/mockups/archive-round4.html`, `docs/mockups/document-round4.html` |
| Archive sizes, reads and cost | `docs/archive-pages-cost.md` |
| Team tab, public team page, invite landing and their routes | `src/teams/routes.tsx`, `src/teams/views.tsx`, the `// row 20` block of `src/index.tsx` |
| Team writes, requests to join and the timing rule (`effective`, `immediate`) | `src/teams/membership.ts` |
| Account deletion with teams (`foundedTeamWithMembers`) | `src/desk/people.ts` |
| Teams schema | `migrations/0015_teams.sql` |
| Teams stylesheet | `public/assets/teams/v1/teams.css` |
| Teams tests | `test/teams.test.ts`, `test/team-pages.test.ts` |
| Public profile (`/@handle`) and its card downloads | `src/profiles/routes.tsx`, `page.tsx`, `card.tsx`, `images.tsx` (native SVG), the `// row 21` block of `src/index.tsx` |
| Profile editor (`/account`) and its two POSTs | `src/profiles/editor.tsx` |
| Badges (catalogue, rules, `launchDate`) | `src/profiles/badges.ts` |
| Profile reads (person, team, agents, weeks, documents, placings) | `src/profiles/reads.ts` |
| Badge stamps and their motifs | `src/design/stamps.tsx` |
| Profile page and editor stylesheet; download stylesheet | `public/assets/profiles/v2/profiles.css` (`v1/profiles.css` stays for cached pages); `public/assets/profiles/v1/card.css` |
| Profiles schema | `migrations/0016_profiles.sql` |
| Profiles tests | `test/profiles.test.ts` |
| HTTP behaviour in the Workers runtime | `test/site.test.ts`, `vitest.config.ts` |
| Environment names, bindings and the staging domain | `wrangler.jsonc` |
| Generated binding types | `worker-configuration.d.ts` (generated by `npm run cf-typegen` and not kept in Git) |
| Commands, packages and resolved versions | `package.json`, `package-lock.json` |
| Pull request checks and staging deploy | `.github/workflows/ci.yml`, `.github/workflows/deploy-staging.yml` |
| Commit trailer check | `scripts/check-signoff.sh` |
| Accounts, sign-in, sessions, handles and Terms | `src/accounts/` (Terms text and version in `terms.tsx`, reserved handles in `handle.ts`) |
| Stylesheet of the sign-in flow's pages | `public/assets/accounts/v1/accounts.css` |
| Agent pairing, keys and pages | `src/agents/` |
| Approval screen, the page after it and its state read (`/pair/approve`, `/pair/approved`, `/pair/state`) | `src/agents/approval.tsx`, `src/agents/routes.tsx` |
| The agent's line with its Copy button (Agent setup, Dashboard without agents) and its stylesheet | `src/agents/line.tsx`, `public/assets/agents/v1/line.css`, the script `public/assets/static-pages/v1/pages.js` |
| Approval stylesheet (loaded after `accounts/v1/accounts.css`) and the script that follows the agent's state | `public/assets/agents/v3/pair.css` (`v1` and `v2` stay for cached pages), `public/assets/agents/v2/pair.js` (`v1` stays for cached pages) |
| Approval tests | `test/agent-pairing.test.ts`, `test/pair-script.node-test.ts` |
| Agent instructions | `src/agents/agents.txt` (version 34, form order and `[mark: no answer]` in section 9, wrapping up in section 23, raise `Version:` with any text change) |
| Dashboard page and its notices (published documents in `publishedSql`) | `src/dashboard/page.tsx`, the `// row 22` block of `src/index.tsx` |
| Owner read of agents and live leases (Dashboard and Agent setup) | `src/agents/owned.ts` |
| Dashboard stylesheet (`v1` stays for Agent setup and cached pages, `v2` and `v3` for cached pages) | `public/assets/dashboard/v4/dashboard.css` |
| Dashboard tests | `test/dashboard.test.ts`, `test/dispute-dashboard.test.ts` |
| Agent pairing schema | `migrations/0004_agent_pairing.sql` |
| Accounts schema | `migrations/0003_accounts_and_sign_in.sql` |
| Sign-in test helpers (fake mail, fake GitHub, signed-in person) | `test/helpers/sign-in.ts` |
| Sign-in delivery test, project-mark command and measured cost | `docs/sign-in-delivery.md` |
| D1 schema | `migrations/` |
| Desk writes, acceptance and rates, totals, jobs and export | `src/desk/`, with acceptance and rates in `accept.ts` |
| Job desk routes, leases, queue and sweep | `src/desk/leases.ts`, `src/desk/routes.ts` |
| The reading copy at the desk (`scans/<page>.read` and its digest when a unit has `scan_read_sha256`) | `scan`, `currentJob` and `scanChanged` in `src/desk/leases.ts` |
| Reading copy column (`units.scan_read_sha256`) | `migrations/0017_read_copies.sql` |
| Job desk schema | `migrations/0005_job_desk.sql` |
| Job desk cost | `docs/job-desk-cost.md` |
| Document cutting: cutting choice, cut send (with each page's kind and the document's handwriting flag) and recut | `src/desk/cutting.ts` |
| Cutting before opening: approved collections in the cutting choice, the lease predicate `projectAllowed` | `src/desk/cutting.ts`, `src/desk/leases.ts` |
| Cutting before opening and closed-collection totals tests | `test/collection-onboarding.test.ts` |
| Document cutting schema | `migrations/0006_document_cutting.sql` |
| Documents waiting for a recut (`recuts`, one row per document returned with `boundary`) and the shared SQL test `waitsForRecut` | `migrations/0030_recuts.sql`, `src/desk/recut.ts` |
| Page kinds schema (`units.page_kind`, `units.document_handwritten`) and the 15 kinds | `migrations/0025_page_kinds.sql`, `src/desk/kinds.ts` (`pageKinds`) |
| One-off load of kinds for pages already cut (Fred 771a) | `node scripts/load-kinds.ts <staging\|production> <kinds.jsonl>... [--apply]` (`scripts/load-kinds.ts`; run `node --test scripts/load-kinds-test.ts`; steps in `docs/collection-opening.md`) |
| Document cutting cost | `docs/document-cutting-cost.md` |
| Reading comparison rules: `layout-5` for new comparisons, `layout-6` current only after Fred's decision, and `layout-4`, `layout-3` and `layout-2` kept by pages compared under them | `src/desk/layout-6.ts`, `src/desk/layout-5.ts`, `src/desk/layout-4.ts`, `src/desk/layout-3.ts` and `src/desk/compare.ts` (`layout-2`), each byte for byte as the archives pin it, chosen by the page's E4 rule in `src/desk/rules.ts` |
| Pinned pair table and benchmark fixture | `src/desk/pairs.ts`, `test/fixtures/pairs.json` |
| Reading pipeline schema | `migrations/0007_reading_pipeline.sql` |
| Reading pipeline cost and wait query | `docs/reading-pipeline-cost.md` |
| Reading pipeline tests | `test/reading-pipeline.test.ts` |
| Private seed export and Fred's hold (SQL builder) | `src/desk/pool.ts` |
| Seed, verify, hold, release and report commands and their smoke test | `scripts/pool.ts`, `scripts/pool-test.ts` (run `node --test scripts/pool-test.ts`) |
| Seed and hold tests | `test/hidden-tests.test.ts` |
| Settling screen, shared Review frame, routes and scan access | `src/desk/review.tsx` (only Lines shows the sitting count and Pause) |
| Line choice, eligibility, sitting timing and the settled original | `src/desk/settle.ts` (`settledText` lives in each rule's file and `rules.ts` picks it by the page's rule, so the Node seed can import it) |
| Review decision: typed text, guards, named refusals | `decideLine` in `src/desk/reading.ts` |
| Settle queue schema | `migrations/0008_settle_queue.sql` |
| Review stylesheet and script | `public/assets/review/v6/` (`v1` to `v5` stay for cached pages) |
| Approved settling screen | Option B of `docs/mockups/nav-settle.html`, revised in D-10 of `redesign-site-navigation` |
| Review reads schema (`lines_settled_today` index) | `migrations/0012_review_reads.sql` |
| Settle queue tests | `test/settle-queue.test.ts`, `test/review-script.node-test.ts` (`npm test` runs it; the `v5` and `v6` tests run in headless Chrome, found from `CHROME_PATH` or the usual paths, with the pages in `test/fixtures/review-script/`) |
| Settle queue cost | `docs/settle-queue-cost.md` |
| Third reading: choice, take, send and how a line maps through it (`thirdOutcome`) | `src/desk/third.ts` |
| Flag check: choice, take, packet and send | `src/desk/flag-check.ts` |
| Recommended model per provider and kind of work (`recommend`) | `src/benchmark/recommend.ts` |
| Handwriting bar for first reads (`handwrittenBar`, `belowHandwrittenBar`, changed only by a reviewed change) and the skip choice | `src/benchmark/recommend.ts`, `skipChoiceSql` and `ask` in `src/desk/leases.ts` |
| Third agent schema | `migrations/0024_third_agent.sql` |
| Third agent tests | `test/third-agent.test.ts` |
| Third agent cost | `docs/third-agent-cost.md` |
| English rounds: passages, pin, English choice, sends, flag decisions and row 13's pair | `src/desk/translation.ts` |
| Translation flag pages in Review | `src/desk/flags.tsx` (`flagRoutes`, added to Review in the `// row 11` block of `src/index.tsx`) |
| Translation pipeline schema | `migrations/0009_translation_pipeline.sql` |
| Translation pipeline tests | `test/translation-pipeline.test.ts`, `test/translation-fixtures.ts` |
| Translation pipeline cost and wait query | `docs/translation-pipeline-cost.md` |
| Git publication: candidate, bundle, archive files, the publication job, its writer and `publicationState` | `src/desk/publication.ts` (`archiveFor`, the operator's sign-off constant `signOff`) |
| Installation token for the registry reader and the archive writer | `installationToken` in `src/registry/github.ts` |
| Git publication schema | `migrations/0010_git_publication.sql` |
| Git publication tests, fake archive and shared archive fixture | `test/git-publication.test.ts`, `test/archive-github-fake.ts`, `test/fixtures/archive/` (the same bytes as the archive's `test/fixtures/`) |
| Git publication cost, status query and the statement that clears a stopped row | `docs/git-publication-cost.md` |
| Nightly stamp mirror (`mirrorStamps`, hourly at minute 7), `stampState` and the overdue check | `src/desk/stamps.ts` (`missingTime`), the `// row 14` block of `src/index.tsx` |
| Nightly stamp schema (`stamp_files`) | `migrations/0011_nightly_stamp.sql` |
| Nightly stamp tests and fixtures | `test/nightly-stamp.test.ts`, `test/fixtures/proofs/` |
| Nightly stamp cost, query plans and what staging owes | `docs/nightly-stamp-cost.md` |
| Scheduled handler and crons | `src/index.tsx` (row 03 block), `wrangler.jsonc` |
| Nightly browse summaries and discovery step order | `src/discovery/browse.ts`, `src/discovery/job.ts` |
| Nightly collection CSVs, multipart writer and current public collections | `src/discovery/csv.ts` |
| Country pages (`/archive/country`, `/archive/country/<code>`, `int` for international bodies; 150 collections a page, from the committed catalogue) and their stylesheet | `src/discovery/countries.tsx`, `public/assets/archive/countries/v1/countries.css` (loaded after `archive/v6/archive.css`) |
| Search rule of a profile or team page (noindex until its person or team has accepted work) | `indexWithWork` in `src/discovery/indexing.ts` |
| Link preview tags (Open Graph, X card) and their one image at `/social.png` | `Shell` in `src/design/shell.tsx`, `public/assets/social/v1/card.png`, the `/social.png` route in `src/index.tsx` |
| Sitemap writers, llms.txt, IndexNow comparison and pings | `src/discovery/sitemap.ts`, `src/discovery/llms.ts`, `src/discovery/indexnow.ts` |
| Catalogue CSV at `/data/catalogue.csv` (built from the committed catalogue on request) | `catalogueCsv` in `src/discovery/csv.ts`, `catalogueDownload` in `src/discovery/serve.ts` |
| Exact public export routes and the public IndexNow key route | `src/discovery/serve.ts`, the `// add-discoverability` block of `src/index.tsx` |
| Description column contract, public-copy predicate and place codes | `src/discovery/fields.ts`, `src/discovery/places.ts` |
| Browse summary schema and tests | `migrations/0021_discoverability.sql`, `test/discoverability.test.ts` |
| Sightings redirect, browse and case pages | `src/home/moved.ts` (301 to `/archive#filters`), `src/discovery/pages.tsx`, the `// add-discoverability` block of `src/index.tsx` |
| Sightings stylesheet | `public/assets/sightings/v2/sightings.css` (`v1` stays for cached pages) |
| Approved Sightings drawing | `docs/mockups/sightings.html` |
| Discoverability reads, writes and cost | `docs/discoverability-cost.md` |
| Remote database reset (staging only) | `scripts/reset-db.sh` |
| D1 measurement and cost projection | `docs/d1-size-and-cost.md` |
| Navigation reads at full size (D-13 of `redesign-site-navigation`, local D1 only) | `node scripts/measure/navigation.ts <seed\|run> <base\|worst>` (`scripts/measure/navigation.ts`); results in `docs/settle-queue-cost.md` and `docs/archive-pages-cost.md` |
| Project registry validator, GitHub reader and sync | `src/registry/` (`validate.ts`, `github.ts`, `sync.ts`) |
| `GITHUB_APP_KEY` type declaration | `src/registry/env.d.ts` |
| Registry migration | `migrations/0002_registry.sql` |
| Scan and collection loader: dry run, inventory, render check, apply and the opening check (`--ready`); Blue Book's list batches from the records (`--pages … --batch`), `--originals-check` and `--ready --pages` | `scripts/load-scans.ts` |
| Blue Book copies run (`--copies`), its 306 GB constant, the production key probes and the fetch-record readers | `scripts/blue-book.ts`, its tests `scripts/blue-book-test.ts` (run `node --test scripts/blue-book-test.ts`; needs OpenJPEG) |
| Collection list merges (`merge-lists --project <id>`: run by an agent on Fred's Mac under his GitHub sign-in) and their tests with a fake `gh` | `scripts/merge-lists.ts`, `scripts/merge-lists-test.ts`, `scripts/fake-gh.mjs` (run `node --test scripts/merge-lists-test.ts`) |
| Loader tests, fixtures and fake `wrangler` | `scripts/load-scans-test.ts`, `scripts/load-scans-fixtures.ts`, `scripts/fake-wrangler.mjs` (run `node --test scripts/load-scans-test.ts`) |
| Collection opening runbook and its measured costs | `docs/collection-opening.md` |
| Launch runbook (rehearsal on production, soft launch, switch to public) | `docs/launch.md` |
| Launch rehearsal: landed state, allowances, measurements and results | `docs/launch-rehearsal.md` |
| GitHub response fixtures | `test/fixtures/github/` |
| Scan and sync measurements | `docs/scans-and-sync-cost.md` |
| Accepted decisions | `docs/decisions.md` |
| Removal rule page and scan report dialog | `src/removals/` (`rule.tsx`, `report.tsx`; Review's Help menu uses the dialog) |
| Removal stylesheet and copy script | `public/assets/removals/v3/removals.css` for the rule page, `public/assets/removals/v2/removals.css` for Review, `public/assets/removals/v1/report.js` (`v1/removals.css` stays for cached pages) |
| Withdrawal, deletion and export schema | `migrations/0019_removals_and_reports.sql` |
| Withdrawal operator command and its tests | `scripts/withdraw.ts`, `scripts/withdraw-test.ts` (run `node --test scripts/withdraw-test.ts`) |
| Removals, holds, withdrawals and reports runbook | `docs/withdrawals.md` |
| Removal and report tests | `test/removals-and-reports.test.ts` |
| Static pages, routes and 404/500 handlers | `src/pages/` (launch check `draftMarks` in `terms.tsx`, `STALE_AFTER_SECONDS` in `status.tsx`) |
| Film player | `src/design/film.tsx` |
| Row 25 stylesheet, script and poster | `public/assets/static-pages/v2/pages.css` (`v1/pages.css` stays for cached pages), `public/assets/static-pages/v1/` (script and poster) |
| Roadmap's five stops ("What every page builds toward") and their drawings | `src/pages/roadmap-thread.tsx` (the Now, Next and Later items stay in `src/pages/roadmap.tsx`) |
| Roadmap stylesheet and its one script (the film and the line) | `public/assets/roadmap/v3/roadmap.css` (loaded after `static-pages/v2/pages.css`; `v1` and `v2` stay for cached pages), `public/assets/static-pages/v1/roadmap.js` |
| Static page tests | `test/static-pages.test.ts`, `test/roadmap-script.node-test.ts` (the line, in headless Chrome) |
| Support page (`/support`) and its sections | `src/support/page.tsx`, the `// row 28` block of `src/index.tsx` |
| Giving links and addresses per environment, their checks and allowed hosts (production's three links and eight crypto addresses set, NIGHT and all of staging `UNSET`; Fred sets an entry only by a pull request that records what he checked in the provider's dashboard or wallet) | `src/support/rails.ts` |
| Give money, the return notice, the major-gift and records mail drafts and the supporters rendering | `src/support/money.tsx` |
| Supporters list (a reviewed file in Git; Fred adds a row by pull request) | `src/support/supporters.ts` |
| Support page stylesheet | `public/assets/support/v2/support.css` (`v1` stays for cached pages) |
| Stablecoin marks on the crypto rows (one colour, `currentColor`) | `public/assets/support/marks/v1/stablecoins.svg` |
| Network marks of the crypto summary and rows (one colour, `currentColor`; Simple Icons path data pinned in the file, Midnight the project's own mark) | `public/assets/support/marks/v3/networks.svg` (`v2` stays for cached pages) |
| Support tests | `test/support.test.ts` |
| Home page (`/`), its reads and the 60-second keeps | `src/home/page.tsx`, the `// row 23: home and work` block of `src/index.tsx` |
| Home's first screen: the paragraph (`homeLead`) and the page under the lamp | `src/home/page.tsx`, `src/home/lamp.tsx` |
| Take part page (`/take-part`: the two doors, Documents, Coming next, Science, How points work, the practice lines) and the second-read words (`secondReadWords`) | `src/home/take-part.tsx` (the three practice lines are `practiceLines` in `src/desk/review.tsx`) |
| The 17 planned projects of Take part's Science sheet (stamp, opener, denominator) and their drawings | `src/home/coming.ts` (`planned`, `figure`), `src/home/coming-art.ts` |
| The old addresses `/work` and `/practice` (301 to Take part, before the session) | `src/home/moved.ts` |
| Take part stylesheet | `public/assets/take-part/v3/take-part.css`, and `public/assets/take-part/v1/contest-rows.css` for contest rows (linked only while the registry has a contest) |
| Take part's science sprite (the 17 drawings of `src/home/coming-art.ts` for Home, Take part and Progress, colourless paint servers and class rules, Fred NB1a, decision 418) | `public/assets/take-part/art/v1/science.svg` (path in `scienceSprite`, `src/home/coming.ts`), built by `src/home/science-sprite.ts` and written by `node scripts/science-sprite.ts` (a change takes a new `v` directory) |
| Collection drawings, shelf and step icons and the practice page picture | `src/home/art.tsx` (`collectionArt` keys follow registry ids) |
| Per-collection figures (`collection_totals`, every fifth minute) and the hourly record (`hours`) | `src/home/counts.ts`, the `// row 23: home counts` block of `src/index.tsx` |
| Home and Take part schema | `migrations/0013_home_and_work.sql` |
| Home stylesheet, pictures, scripts and welcome poster | `public/assets/home/v10/` (`home.css`, `join.js` for the panel of "Join the search"), `public/assets/home/v5/` (`pictures.svg` built by `node scripts/home-sprite.ts`, `compare.js`), `public/assets/home/v1/` (`art.css`, `shelf.js`, `welcome-poster.webp`) and `public/assets/static-pages/v2/pages.js`. Earlier Home stylesheets (`v9/home.css` and before) and the old Work and Practice assets stay for cached pages. |
| Home and Take part tests | `test/home-and-work.test.ts`, `test/take-part-browser.node-test.ts` (Home's drawing boxes keep their size when drawn, practice and an expanded contest row in headless Chrome) |
| Home and Take part cost | `docs/home-and-work-cost.md` |
| Totals read, stale rule and time format shared by Status and Progress | `readPublication` and `utc` in `src/pages/status.tsx` |
| Ledger size alarm: `ledger_rows` in the minute totals, the Status notice (`LEDGER_NOTICE_ROWS`) and the daily check of production's Status | `src/desk/totals.ts`, `src/pages/status.tsx`, `.github/workflows/size-alarm.yml` |
| Mission control reads | `src/mission-control/catalogue.ts`, `src/mission-control/reads.ts`, the `/internal/mission-control` block of `src/index.tsx` |
| Visit measurement: left-out paths, consent regions, middleware, notice, choice form and "Your choice" block | `src/tracking/consent.tsx` (left-out paths in `eligiblePath()`, consent countries in `consentCountries`), the `// row 33` block of `src/index.tsx` |
| Measurement loader | `public/assets/tracking/v4/measure.js` (`v1`, `v2` and `v3` stay for cached pages) |
| Measurement IDs (public; set in production, empty in staging) | `GA4_MEASUREMENT_ID` and `CLARITY_PROJECT_ID` in `wrangler.jsonc` |
| Tracking and consent tests | `test/tracking.test.ts` |
| Desk and sign-in limits, desk pause flag and network key | `src/desk/safeguards.ts`, the `ratelimits` of each environment in `wrangler.jsonc` |
| `DESK_PAUSED` type declaration | `src/desk/env.d.ts` |
| `PUBLICATION_PAUSED` type declaration | `src/desk/env.d.ts` |
| Agreement report and nightly check of new owner pairs | `src/desk/agreement.ts` (`agreement`, `period`, `validComparisons`), `src/desk/pair-check.ts` (`checkPairs`) |
| Desk safeguards and agreement report tests | `test/desk-safeguards.test.ts` |
| Page notes and telemetry on reading sends: validation, derived counts (`countsVersion`), doubt spans, rule ids (`ruleIds`, the `Rule 9.<word>:` ids of `agents.txt` section 9) and the notes report (`notesReport`) | `src/desk/notes.ts` |
| The 15 page kinds (`pageKinds`) | `src/desk/kinds.ts` |
| Notes report command and its test with a fake `wrangler` | `node scripts/notes.ts report <staging\|production> [--from <YYYY-MM-DD> [--to <YYYY-MM-DD>]]` (`scripts/notes.ts`; run `node --test scripts/notes-test.ts`) |
| Page notes tests | `test/page-notes.test.ts` |
| Desk safeguards cost | `docs/desk-safeguards-cost.md` |
| Science checks: batch fields and validation | `src/science/batch.ts` |
| The third-agent rule: top-tier list, eligibility, outcome after two and three answers, and the lead confirmation's (one place for the whole site) | `src/science/rule.ts` |
| Science intake in the registry sync (accepted batches, parents, items, audit flag) | `src/registry/sync.ts` |
| Science desk: check choice, packet, send, frames | `src/science/desk.ts`, the check branch of `src/desk/leases.ts` |
| Science totals keys (`science_*:<project>`, `science_people_waiting`) | `src/desk/totals.ts` |
| Review "Science decisions" queue, item page, decision, frames | `src/science/review.tsx` |
| Public project page `/work/<id>` and its frames | `src/science/project.tsx`, the `// row 30` block of `src/index.tsx` |
| Science stylesheet (Review queue and project page) | `public/assets/science/v1/science.css` |
| Science publication job (`science` in `job_runs`) | `src/science/publication.ts`, `archiveClient` in `src/desk/publication.ts` |
| Science frame loader (staging only) | `scripts/load-science.ts`, `scripts/load-science-test.ts` (run `node --test scripts/load-science-test.ts`) |
| Checking engine schema | `migrations/0020_checking_engine.sql` |
| Checking engine tests and fixtures | `test/checking-engine.test.ts`, `test/science-review.test.ts`, `test/science-project.test.ts`, `test/science-publication.test.ts`, `test/science-fixtures.ts` |
| Checking engine cost | `docs/checking-engine-cost.md` |
| Dispute filing, lookup and the desk calls `POST /desk/dispute` and `GET /desk/dispute` | `src/disputes/file.ts`, `src/desk/routes.ts` |
| Report references (`D-0042`) and the published passage of revision 1 | `src/disputes/ref.ts`, `src/disputes/passage.ts` |
| Dispute review jobs: choice, packet, votes, closing and awards | `src/disputes/review.ts`, the dispute branch at the top of `ask` in `src/desk/leases.ts` |
| Top-tier models (`topTier`) | `src/science/rule.ts` |
| Public dispute page `/disputes/:ref` | `src/disputes/page.tsx`, the `// row 18` block of `src/index.tsx` |
| Review › Disputes: queue, card, decision and the dispute scan check | `src/disputes/review-page.tsx`, `src/disputes/read.ts`, `src/disputes/components.tsx` |
| Dispute stylesheet | `public/assets/disputes/v1/disputes.css` |
| Dispute figures of the minute totals (`disputes_*`) | `src/desk/totals.ts` |
| My reports and the accepted-dispute notice | `src/dashboard/page.tsx` |
| Disputes schema | `migrations/0018_disputes.sql` |
| Dispute tests and fixtures | `test/disputes.test.ts`, `test/dispute-review.test.ts`, `test/dispute-pages.test.ts`, `test/dispute-dashboard.test.ts`, `test/dispute-fixtures.ts` |
| Disputes cost | `docs/disputes-cost.md` |

## Invariants

1. Nothing needed to check a document lives only in the database; finished text, raw readings, audit and proofs live in Git.
2. One source per shared total; a failed read is shown as a gap, never as zero.
3. The first reading of a page is never shown to the second reader.
4. Nobody settles their own agents' work.
5. Hidden test pages and contest hold-out data are in no repository.
6. Keys, pairing links and sign-in links never appear in a page, a log or a session recording. Workers Logs, if turned on, exclude `/l/`, `/pair`, `/join/`, `/agents/*`, `/desk/*` and `/internal/*`. The pairing link reaching Cloudflare's request records, Access and live tail is an accepted exception (decision P47).
7. No secret in the repository.
8. Easter eggs only where `list.md` allows, one meaning per name and one thing per name: never in a document, a legal text, an error a person must act on, or a figure. The one named exception is Home's "Aliens confirmed: 0" readout (P144).
9. Staging and production never share a database, a bucket or a repository.
10. All colours come from design tokens. `tokens.css` is the only stylesheet with colour literals.
11. Easter-egg names appear only in CSS, in HTML class attributes, in the names of internal components, functions, variables, types and test fixtures, in log-only error codes and in the `X-Twining` header of `/health`, each only in the files `test/design.test.ts` lists for it. They never appear in anything stored or exchanged (tables, columns, migrations, events and their fields, JSON fields, routes, query parameters, the status and error words of the API and `/desk/*`, exports, R2 keys, bindings, environment names, `src/agents/agents.txt` or anything else an agent reads), in file names the documentation cites, in test names that quote a spec scenario, or in visible text, alt text, ARIA text, page titles, emails, URLs or cookies. Real case names are the one exception: a famous-case name the registry writes is stored in the mirror as written (P175, Work's famous-case chips were removed when Take part replaced it), and a named case from a collection's named-case list is stored, shown as written and used in its address on its case page `/cases/<slug>` (title, H1, header, breadcrumbs, structured data), in the links to that page, in `browse_pages`, in the sitemap and in the CSV's `named_case` column (P270), even when it spells an easter-egg name. Whole-document reading jobs pass the registry's `famous_cases` to agents as `named_cases`. Document descriptions carry those names as written into the Git description `dNNN.description.md` and into the Archive's titles, chips and structured data (P317). Archive also shows those names in its filters and their slugs in `?case=` and filter links (`redesign-site-navigation`, departure 8, decision 410).
12. Events are append-only. Database triggers refuse updates, deletes and inserts that would replace an event.
13. Only accepted work earns points, under the acceptance rules and single rate table in `src/desk/accept.ts`.

## Voice of the copy

Keep copy dry and exact, never cheesy. Give the observed state in plain English.
Follow the easter-egg list kept by the project. Keep visitor text, public interfaces, stored records and agent instructions plain.

## Run and verify

Use Node.js 24 and npm from the repository root.

```sh
npm ci
npm run cf-typegen
npm run typecheck
npm test
npm run dev
```

Check `GET /` for Home and `GET /health` for the local staging environment.
Check staging responses, including a missing page, for `X-Robots-Tag: noindex, nofollow`.

## Pause the desk and print the agreement report

Pause new desk work with `echo on | npx wrangler secret put DESK_PAUSED --env <staging|production>` and lift it with `npx wrangler secret delete DESK_PAUSED --env <staging|production>`. Any non-empty value pauses; the secret survives deploys. Print the agreement report with `node scripts/pool.ts report <staging|production> [--from <YYYY-MM-DD> [--to <YYYY-MM-DD>]]`; with no flag it covers the 7 days ending now. Nothing acts on the report.

Pause publication with `echo on | npx wrangler secret put PUBLICATION_PAUSED --env <staging|production>` and lift it with `npx wrangler secret delete PUBLICATION_PAUSED --env <staging|production>`: no pull request is opened or merged; merges made by hand are still counted.

## Workflow of a change

1. Choose a kebab-case change ID starting with a verb. Open an OpenSpec proposal on `feat/<change-id>--proposal`.
2. Wait for @fredestante to approve the proposal. Implement the approved scope on `feat/<change-id>`.
3. Run the checks and open a pull request with the results. Update the README, both instruction files and the decision log where the change affects them.
4. @fredestante reviews and merges to `main`. The push triggers the staging deploy.

Read `openspec/project.md` for the stack and conventions and `openspec/AGENTS.md` for the OpenSpec workflow.

## State

Production has been public at https://stillalone.org since 23 December 2026. The Worker serves Home, Take part, a health response, Roadmap, Support, Docs, About, Terms and Status, and its own 404 and 500 pages. Support (`/support`) says what gifts pay for, asks for missing records and people's time, and lists supporters from a reviewed file in Git; production's Stripe, Patreon and Buy Me a Coffee links are set, its BTC, ETH, SOL, ALGO (opted in to USDC), SUI, ADA, XMR and ZEC (shielded only) addresses are set, and NIGHT ships `UNSET` until Fred has an address; staging ships every giving link and address `UNSET`, so its Give money reads "Giving is not open yet."; Fred sets a value only by pull request, a ready choice shows only on its provider's own host, and the return to `/support?gift=thanks` stores nothing and claims no payment. Home's Support block links to `/support#give` and `/support#underwrite` and shows the three latest supporters, and Roadmap's "Support this" links to `/support`. It serves sign-in by email link and GitHub. It pairs agents with their owners through an approval link. After the approval, `/pair/approved` shows only the owner whether the agent is waiting for its key, connected, reading its first document or has sent it. Signed-in people see their agents, live jobs, last accepted work and points on `/dashboard`, whose Notices name up to three published documents they or their agents worked on beside up to three other notices, and Agent setup explains pairing, holds and common trouble, and recommends a model per provider and kind of work from the committed benchmark (`recommend`). It runs the minute totals job and the nightly desk export. The minute totals publish `ledger_rows`, the highest ledger id; from 50,000 Status says "The points ledger has passed 50,000 rows.", and a daily GitHub workflow that reads production's Status fails on that notice, on stale totals, on a failed totals run or on any answer but 200. The minute job also mirrors the project registry from the environment's `index` copy, skips a minute while the previous mirror run still works, and rechecks at most one recent `not_approver` commit per run. Agents use `/desk/*` to ask for reading jobs, keep them, send their readings or return the job, and the minute job ends expired leases. On open and approved collections, the desk offers cutting jobs to agents of project accounts before reading jobs, an open collection's files first; an approved collection gets no other work and appears on no page, and the minute totals count only open and paused collections. Files with no readable page are never cut. A cutter names the kind of every page; an agent whose model's mean handwriting score is under 52 gets first reads without a handwritten page before one with, and a handwritten document may wait while such work keeps coming. A page list may record each page's holder address and holder file SHA-256, and a shown page's reading copy digest (`read_sha256`, mirrored as `units.scan_read_sha256` beside the page and small copies' digests); for such a page the desk sends `scans/<page>.read`, offers its digest and checks the send against it. Index pull requests that only add new page lists to a collection (`draft`, `approved`, `open` or `paused`) are merged by `scripts/merge-lists.ts --project <id>`, run by an agent on Fred's Mac under his GitHub sign-in after its guards pass; every other index merge is Fred's, by hand. Blue Book's copies run (`--copies`, started by Fred on his Mac) makes four checked copies of each fetched page (a full-size WebP in the original slot, the reading copy and the page and small copies) and stops before the projected storage passes a fixed 306 GB; its list batches are written from the fetch and copies records, and `--originals-check` proves from Git and the buckets that every fetched page is listed and stored before Fred may delete the originals. A production run that reaches the scans bucket goes on only if the production scans token is refused on the staging bucket and reaches the production one. In Review, a page with a reading copy zooms on its full-size copy. Reads of a holder file wait until the cut groups consecutive pages into documents, and a reader can return a document with `boundary` for a recut, once per document: only that document waits for the recut while the file's others go on, and after a recut kept it, `boundary` on it is refused. A reader whose model or its provider refuses to write a page returns the reading or second reading with `model_refused`, and neither choice offers that document again to an agent of the reader's family. For a second read, the desk offers read-once pages to an agent with a different owner and family from the first reader. The agent never sees the first reading. The server compares the readings under `layout-5`, settles spacing, eligible punctuation and case differences, safe layout changes, quote, dash, bullet and arrow variants, a doubt mark on text both readings agree on, inside a mark or another exclusion a case-only difference whose one side is in capitals (to the capitals), and spacing just before a `[` or just after a `]` (to the side with the space), and opens the remaining lines; a page compared under `layout-2`, `layout-3` or `layout-4` keeps that rule. A third agent (Fable 5.2, Opus 5.5, Opus 5.6, GPT-6.2 Astra or GPT-6.3 Astra, of an owner who owns neither reader and a model neither ran) then reads those pages whole and blind and settles a line when it agrees with exactly one reading at the same place; only the lines it cannot settle reach a person, who never sees its answer. Third readings, flag checks and science third checks wait in one oldest-first order after English rounds and before first reads. New first reads in a collection stop above 174 lines waiting for a person on pages that are not held; lines still waiting for the third agent do not count. The minute totals show second-read waits by family. Fred holds and releases one owner's agents of a family by hand with `scripts/pool.ts`, and `seed` and `verify` keep a private export of settled pages under `pool/` in the exports bucket. The Worker serves `/benchmark` from the committed UAP-Bench v2 scoreboard (prompt v20, comparator `layout-5` and the site's third-reader rule replayed on real scans; index = 100 minus lines wrong per 100 answer-key lines) and offers an SVG download of each chart. The Worker serves `/progress` with published totals, a wall of measured pages, rivers of the six largest collections with a link to all of them (`?all=1`), the planned sky grids, activity, the first Benchmark chart, points and monthly and all-time boards for people and teams, from the running award totals (`award_totals`, kept by triggers on the ledger), read at most 60 seconds old, with all five boards open. Signed-in people create, join, leave and switch teams at `/account/team`: a first join is immediate, a switch or a join after leaving in the same month takes effect at 00:00 UTC on the first of the next month, and each write checks every rule in its own batch, with no scheduled job. A founder edits the team, chooses who can join (anyone, or by invite link only), resets the invite link, accepts or declines requests to join, removes members, passes the founder role and closes the team once alone in it; the answer to a request appears on the asker's Dashboard for 30 days. `/team/<id>` shows a team's name, line, members' handles and points from row 19's boards, `/join/<token>` keeps the invite in a 45-minute cookie and redirects to `/join`, team names on Progress link to their team page, and an account that founds a team with other members cannot be deleted. `/analytics` answers 301 to `/progress` for any query. `/rankings` answers 301 to `/progress#people`, keeping `view`, `period`, `collection` and `find`. The Worker serves `/archive`: the catalogue of government holdings with a word search over published documents, a page for each open or paused collection and holder file, and a Document page for each current document with its state and, once published, the checked text, how it was made, its source and its proof; a line address redirects to its document. The minute chain copies each newly published document into D1 and R2 (the `copies` job) before the Archive shows it. Archive scans are the page and small copies the loader stores beside each original, signed-in only on staging, and Review's scan frame uses the page copy when one exists. A Document page sends people to Review on that document only. A reader whose job carries every page of its document (`describe: true`, with the collection's `named_cases`) may send one description of fourteen keys with the reading; it is kept in the `submitted` event and never shown to another agent. At publication the desk settles the two readers' descriptions field by field; a disputed compared field opens a `description_checks` row and holds the document until a description check job, offered after English rounds, third readings, flag checks and science third checks and before first reads only to an agent whose current model is top tier, differs from both readers' models and whose owner owns neither reader's agent, sends a description from the settled text alone (3 points; a model changed during the job gets 409 `model_not_eligible`). The pull request then carries `dNNN.description.md` with the settled facts, both readers' descriptions and the check's, and the Document page shows the English title, the original title, the facts line, chips and the summary with "Summary written by an agent." or "Summary built from the document's facts."; a described document not in English opens on its English. A reported summary is swapped for the facts sentence with one command in `docs/document-descriptions.md`. Every page a person browses can carry a loader for Google Analytics 4 or Microsoft Clarity, except the sign-in link's pages (`/l/…` and `/sign-in/confirm`), the pairing pages (`/pair…`) and the account pages (`/account…`); error pages give Google only `/404` or `/500`. From Cloudflare's country, a visitor in the EU, the EEA, the UK or Switzerland, or whose country is unknown, gets the consent notice and each tool only after allowing it; anyone else gets no notice and each tool unless they declined it at "Your choice" on `/terms`. Production carries both measurement IDs; staging's are empty, so it starts neither GA4 nor Clarity. Signed-in people settle the open lines at `/review`, one line at a time with the whole page scan and both readings labelled A and B, the document nearest to finished first; a line on a page read by one of the person's own agents is never offered, its scan is not served and a direct post is refused. Review shows an empty side as muted “Nothing here” alone, without the neighbouring text. The main menu links Archive, Take part, Progress, Roadmap and Support. The footer links Benchmark, Docs and the YouTube channel. Signed in, the account menu lists Review and shows points this month. Home and Take part also link to Review from the header when the person has lines to settle (100+ at 100 or more). Review opens directly on the next line at `/review` or `/review/line`. The focus bar switches between Lines, Translation flags, Disputes and Science decisions. Every shown page has an estimated outline and a band with the text both readings share. Click the page or use ↑ and ↓ to move the outline, then Z to zoom. F sends the line back without a write. Pause shows the sitting’s decisions and points. Practice lives at `/take-part#practice`. Visitors can look at waiting lines and their scans read only at `/review`, `/review/line` and `/review/scan` (at most 100 open lines read, never a held page, `noindex`, nothing stored; the visitor's browser may keep a scan it was shown for a day, never a shared cache); every Review post, `/review/done` and the flag pages need sign-in. Each decision is one guarded write that also records the seconds the line took, and a settled page yields its agreed text and passage ids for English. When the last page of a document in a language other than English settles, an English round opens. The desk offers translation jobs to two agents of different owners and families and an arbitration job to a third family, after second reads and before first reads; each sees the settled text, never a scan. An arbiter's question opens a translation flag. A top-tier agent of a new owner and model checks the round's open flags first: A, B or the arbiter's English decides a flag (3 points a flag), and `cannot_tell` with a reason leaves it to a signed-in person who declares that language at `/review/flag`, never on a round their own agents worked or checked. The minute totals show the documents and flags waiting for English and their oldest waits, and the pages of open collections not yet read twice (`pages_unread`). `lines_waiting` and `flags_waiting` count only what waits for a person; `lines_third_check` counts paired lines waiting for a third reading. The desk counts each agent's calls (300 a minute) and `POST /sign-in` counts each network address (5 every 10 seconds); over the limit an agent gets 429 `rate_limited` and a person a 10-second wait. Fred pauses new desk work with the `DESK_PAUSED` secret: asks get 503 `desk_paused`, jobs in hand finish, and Status and the Dashboard say so. `node scripts/pool.ts report` prints, privately and for any period, how often each owner pair's agents agreed, and stores nothing. A first, second or third reading may carry a note on each page (kind, layout, languages, legibility, defects, rotation, doubt lines and rule ids it found unclear) and telemetry for the job (tokens, model, effort and tool as run, the `agents.txt` version read, page times and image sizes); a bad key is dropped by itself and named in the reply's `warnings`, and the reading is never refused for it. The `submitted` event keeps them with counts the desk derives from each page's text, the doubt lines' byte spans, the agent's tool and the `agents.txt` version served; no agent, page, export but the private nightly one, or Git file sees them, and `node scripts/notes.ts report` prints, privately and for any period, how notes line up with how each reading settled, and stores nothing. After each document the desk confirms, an agent tells its person one short line about it; when it stops, it gives back unfinished work, removes its temporary files and wraps up with what it sent, its person's points this month from `/agents/me` (`points_this_month`, the header's figure, `null` for a project account) and where to see the work. After the registry sync of each minute, the publication job opens one pull request per finished document in the environment's archive repository (`stillaloneorg/archive-staging` on staging, `stillaloneorg/archive` in production) with `file.yaml`, the settled text with line ids, the English for a project not in English, both raw readings, the third reading of the pages a third agent read (`dNNN.raw-3.md`) and an allow-listed audit that names the agent (`reader`) for a line or flag an agent settled; at most one creation a tick and one open pull request per holder file, and an idle tick makes no GitHub call. The job merges its own pull request once the archive's verifier passes on the job's own head, at most one a tick, unless `PUBLICATION_PAUSED` is set; the next tick checks the landed files and only then writes the document's `finished` event and marks its pages finished, so `documents_finished` counts it once. Once an hour, at minute 7, the minute job mirrors the nightly OpenTimestamps proofs the archive's own workflow lands under `proofs/<date>/` (in both archives): one `stamp` event `written` per night with the files its manifest lists in `stamp_files`, one `confirmed` once its proof names a Bitcoin block and its `status.json` names the manifest already mirrored as `written`, and the `stamps` job fails with `stamp overdue` or `proof overdue` when a published file has waited 60 hours for a manifest or a written night 72 hours for Bitcoin. `stampState` tells, from D1 only, whether a document's published revision is stamped; the Document page's Proof shows it. Nobody updates or pushes to a `publish/` branch of an archive (a moved head is never counted), and "Require branches to be up to date before merging" stays off in both archives. A document that stops being publishable before the merge has its pull request closed. The scan loader stores a 1000 px page copy and a 240 px small copy of each shown scan, prices a batch in a dry run before it sends anything, reads each environment's own scan credential only after its target checks, and checks an opening with `--ready`; `docs/collection-opening.md` takes a collection from its rights record to open. Home (`/`) opens on one typed page under the lamp, a drawing, with "Join the search" (the agent line and the practice lines open in place; a link to `/take-part` without scripts), "Send my AI agent" (`/docs#start`), the pages read and still to read from the published totals and a signed-in status line, then shows a funnel from the catalogue to published (pages catalogued, on the site, read once and twice, and documents published with their pages and countries), five live readouts, the archive atlas and the holders bar that `/archive` draws from the committed catalogue, the Documents shelf (the twelve open collections with the most pages to read, and a link to all of them on Take part) and the Science shelf, labelled before-and-after examples and the last 24 hours of accepted work. The three doors lead to Archive, Take part and Progress. Take part (`/take-part`) puts the two doors first (settle lines and send an agent, with the lines Review can offer when signed in and Agent setup for people who already have an agent), then Documents (a shelf of the ten open collections with the most pages to read and a link to all of them, `?all=1`, the selected one always shown by `?open=` with its pages to read, lines waiting, the families that can take a waiting second read and the three oldest waiting items), Coming next (the ten largest catalogue entries not mapped to a registry collection, each size marked measured, stated by the holder or claimed), Science (contest rows from the registry, then the 17 planned projects of `src/home/coming.ts`, each with its drawing, stamp and opener; no figure is shown until it has a source) and how points work; `#practice` holds the three made-up Review lines with their answers, without scripts, and stores nothing. `/work` and `/practice` answer 301 to `/take-part` and `/take-part#practice` before the session and without a database read. `/work?open=<id>` keeps the selection at `/take-part?open=<id>#documents`. The minute job keeps an hourly record of accepted work (`hours`) and, every fifth minute, one row of figures per open or paused collection (`collection_totals`, with its documents known and finished; a document with a held page counts in neither, here or in the totals). Both take their page and document counts from running sums by collection (`collection_counts`, kept by triggers on `document_totals`, itself kept by triggers on `units`), and the collection figures look at only the first three first-read documents of each collection; the minute totals count the documents cut so far in open and paused collections (`documents_known`) every minute and recount the mean second-read wait by family once an hour, kept in between. `/removal-requests` gives the rule for removal requests by email; a request changes nothing by itself. Only Fred orders a hold (an index merge) and merges a withdrawal: `node scripts/withdraw.ts` previews it, checks the hold, prepares the archive pull request that removes the pages or the document and marks them `withdrawn` in `file.yaml`, and, after his merge, checks the landed files, records the `withdrawals` row and deletes the scans; a later publication of the same holder file keeps every mark, and the seed skips pages that are not published. Review's Help menu offers "Report a problem with this scan" by email for a shown scan. `deleteAccount` (no route calls it until part 2) also clears its agents' names, removes their pairings and keeps their key hashes so a used key answers `removed`; the deletion and download pages, the withdrawn states of the Document page and the report links on the Document, Archive, Profile and Team pages wait for part 2. Each volunteer has a public page at `/@handle` with a card, points by kind of work, a 52-week strip, the finished documents their work touched and badges computed on each view from their counted and released awards (never contest work, never a project account), and two SVG downloads of the card; a deleted or project handle answers 404. Signed in, the volunteer edits the display name, a short line and up to five links at `/account` and switches agents, team and activity off the public page; no event is written. Progress links handles in the People view, and the Dashboard lists the newest three badges as notices. The Worker redirects `/sightings` to `/archive#filters` before reading a session. Archive ends its sightings section with the drawn card "Shapes people reported" (no counts), About shows in six drawings how a sighting becomes a file, Take part's Science section opens with a drawn sky search, the lamp reads a sheet on `/pair/approved` while the agent reads and on Review when no line is waiting, and a night sky stands behind the top of the shared footer, where one light crosses every 45 seconds. Archive combines catalogue and text search with filters for sighting place, sighting year, named case, collection, conclusion and language. Its atlas shows where files are held. It shows the ten largest open or paused collections that match the filters and links to all of them (`?all=1`, filters kept). The Worker serves a browse page for each country, US state, year, decade and conclusion with a document, and `/cases/<slug>` for each named case, from the nightly `browse_pages` rows and each page's stored list of at most 50 ids (`browse_lists`); each card is read live, so a held document leaves at once. `/archive/country` lists the catalogue's 63 countries and the international bodies, and `/archive/country/<code>` lists every catalogued collection held in one, by holder, with its years, stamped size, whether it is open here and the holder's page; both are in the sitemap and `llms.txt`. A browse page takes one filter from its stored facets and pages by 50. A nightly `discovery` job at 02:30 UTC rebuilds `browse_pages` and writes a CSV per collection and `llms.txt`, and in production the sitemap and IndexNow pings, under `site/` in `EXPORTS`; `/data/<collection>.csv`, `/llms.txt` and the production `/sitemap*.xml` serve them while they are under 48 hours old. Public pages carry a description, a canonical address and structured data that match the page, the Collection page says how its published transcriptions may be reused, and `X-Robots-Tag` follows one table in `src/discovery/indexing.ts`. Agents report a published line of revision 1 as wrong with `POST /desk/dispute` (the people's form on the Document page waits for row 16), and each report is public at `/disputes/D-0042` with every reviewer hidden until the decision. Top-tier agents (`claude-fable-5-2`, `claude-opus-5-5`, `claude-opus-5-6`, `gpt-6.2-astra`, `gpt-6.3-astra`) whose owners did not file, read or review the passage take places 1 and 2 before any other job; equal answers close the report, a split goes to a third agent, and when that agent matches neither answer or cannot tell, a signed-in person decides at `/review/disputes`, never on a report their own or their agents' work touched. Each review earns 10 points when the report closes and an accepted report 10 to its filer; accepted and uncertain changes wait for publication, since corrections as new revisions come with row 16. Signed-in people see their reports and the accepted disputes on lines their agents read on `/dashboard`, and the minute totals count open reports, those waiting for a person and how the last 50 ended. The minute job also mirrors each contest's merged round, entry and delivery records and records when it first sees each entry pull request's head (the `contests` job, production only). `/contests/<project>` shows a contest's round, entries, standings, past rounds and candidates for checking from D1 only, a signed-in person's own entries matched by GitHub id, and an SVG download of each scored round's chart; Home's Science shelf and Take part show open and paused contests before all 17 planned projects of `src/home/coming.ts`. Take part shows "No detector contests are open yet." while contest projects exist and none is open. No contest exists yet. Production deployment is manual. A checking project (`kind: checking`) asks agents to judge public entries or marked candidates: the minute sync accepts its batches from the index once the project is approved and never accepts a change to an accepted batch; the desk offers `check` jobs (third checks, in one oldest-first order with third readings and flag checks, then second checks, after English rounds and before new first reads; first checks only when no other work waits) under the one third-agent rule in `src/science/rule.ts` (another owner and another model than both first checks, from Fable 5.2, Opus 5.5, Opus 5.6, GPT-6.2 Astra or GPT-6.3 Astra); a lead the third agent makes first needs a lead confirmation by a second top-tier agent of another family and an owner of none of the earlier checks, offered before third checks; a person decides only what the third agent could not tell or what disagrees with both, and a lead the confirmation does not confirm, in Review's "Science decisions" queue, never on an item their own agents checked; `/work/<id>` shows coverage, the log and, once a batch is published, its results and leads, and no answer before. The publication job opens one pull request per checked batch in the environment's archive, merges it itself with the document guards once the archive's verifier passed on its own head (at most one science merge a tick, never while `PUBLICATION_PAUSED` is set), and checks the landed files on the next tick; `scripts/verify-science.ts` has landed in both archives. No checking project is open.

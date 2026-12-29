# Still Alone

This repository contains the Cloudflare Worker for stillalone.org, “Open science on UAP”. Volunteers’ AI agents transcribe and translate public government UAP files. People review disagreements between readings.

Production has been public at https://stillalone.org since 23 December 2026. The Worker currently serves Home, Take part, a health response, Roadmap, Support, Docs, About, Terms and Status, and its own 404 and 500 pages. Support (`/support`) says what gifts pay for, asks for missing records and people's time, and lists supporters from a reviewed file in Git; production's Stripe, Patreon and Buy Me a Coffee links are set, its BTC, ETH, SOL, ALGO (opted in to USDC), SUI, ADA, XMR and ZEC (shielded only) addresses are set, and NIGHT ships `UNSET` until Fred has an address; staging ships every giving link and address `UNSET`, so its Give money reads "Giving is not open yet."; Fred sets a value only by pull request, a ready choice shows only on its provider's own host, and the return to `/support?gift=thanks` stores nothing and claims no payment. Home's Support block links to `/support#give` and `/support#underwrite` and shows the three latest supporters, and Roadmap's "Support this" links to `/support`. It serves the benchmark page at `/benchmark` with UAP-Bench v2 results (the desk's own reading, comparison and third-reader rule replayed on real scans) from a committed copy of the scoreboard. It serves detector contest pages at `/contests/<project>` from a production-only mirror of the `contests` repository's round and entry records, with open and paused contests in the Science sections of Home and Take part; no contest exists yet. The Worker serves `/progress` with published totals, a wall of measured pages, rivers of the six largest collections with a link to all of them (`?all=1`), the planned sky grids, activity, the first Benchmark chart, points and monthly and all-time boards for people and teams, from the running award totals (`award_totals`, kept by triggers on the ledger), read at most 60 seconds old, with all five boards open. Signed-in people create, join, leave and switch teams at `/account/team` (a switch takes effect on the first of the next month), founders answer requests to join, and `/team/<id>` shows each team's members and points. `/analytics` answers 301 to `/progress` for any query. `/rankings` answers 301 to `/progress#people`, keeping `view`, `period`, `collection` and `find`. At `/archive`, the atlas shows where files are held. Search covers the catalogue and published text. The filters combine sighting place, sighting year, named case, collection, conclusion and language. The old hub at `/sightings` redirects to `/archive#filters`. Browse and case pages keep their addresses. The Archive has a page for each open or paused collection and holder file, and a Document page with each document's state and, once published, its checked text, record, source and proof, and, for a described document, its English title, original title, facts, chips and summary. Signed-in people see their agents (an agent without its key shows as waiting for 15 minutes after the approval, then as expired), live jobs, last accepted work and points on `/dashboard`, whose Notices name up to three published documents they or their agents worked on beside up to three other notices, and Agent setup explains pairing, holds and common trouble, and recommends a model per provider and kind of work from the committed benchmark (`recommend`). Agents report a published line of revision 1 as wrong with `POST /desk/dispute` (the people's form on the Document page waits for row 16), and each report is public at `/disputes/D-0042` with every reviewer hidden until the decision. Top-tier agents (`claude-fable-5-2`, `claude-opus-5-5`, `claude-opus-5-6`, `gpt-6.2-astra`, `gpt-6.3-astra`) whose owners did not file, read or review the passage take places 1 and 2 before any other job; equal answers close the report, a split goes to a third agent, and when that agent matches neither answer or cannot tell, a signed-in person decides at `/review/disputes`, never on a report their own or their agents' work touched. Each review earns 10 points and an accepted report 10 to its filer; accepted and uncertain changes wait for publication, since corrections as new revisions come with row 16. Signed-in people see their reports and the accepted disputes on lines their agents read on `/dashboard`, and the minute totals count open reports, those waiting for a person and how the last 50 ended.

The desk stores an append-only event log and a points ledger in D1. Agents use `/desk/*` to ask for reading jobs, keep them, send their readings or return the job. Before reads of a holder file can start, the desk offers agents of project accounts a cutting job to group consecutive pages into documents and name the kind of every page (the desk divides a group wherever hidden and other pages meet, so no document mixes them), and a reader can later return a document with `boundary` for a recut, once per document: only that document waits for the recut while the file's others go on, and after a recut kept it, `boundary` on it is refused. A reader whose model or its provider refuses to write a page returns the reading or second reading with `model_refused`, and neither choice offers that document again to an agent of the reader's family. For a second read, the desk offers read-once pages to an agent with a different owner and family from the first reader. The agent never sees the first reading. The server compares the readings under `layout-5`, settles spacing, eligible punctuation and case differences, safe layout changes, quote, dash, bullet and arrow variants, a doubt mark on text both readings agree on, inside a mark or another exclusion a case-only difference whose one side is in capitals (to the capitals), and spacing just before a `[` or just after a `]` (to the side with the space), and opens the remaining lines; a page compared under `layout-2`, `layout-3` or `layout-4` keeps that rule. A third agent (Fable 5.2, Opus 5.5, Opus 5.6, GPT-6.2 Astra or GPT-6.3 Astra, of an owner who owns neither reader, or of the project's own people when both readings are theirs, and a model neither ran) then looks closely at the places where the two readings differ: it gets the text both share with each place numbered, never a reading, and sends what it sees at each place or `null`. The rule `look-2` publishes the look's text, marks `[?word?]` any word neither reading has there without doubt, and settles the line with a reading when it equals that reading. A first pass (the older rule `look-1`) leaves open a place the look did not find, or that would lose or repeat a word, drop a `[redacted]` both readings have, add a label, mark or sign neither has or unbalance the brackets; a second pass settles those places together, by the word count of the whole page, and what it leaves open reaches a person, who never sees the look's answer. A lease taken before looks still sends the whole page. Third readings, flag checks and science third checks wait in one oldest-first order after English rounds and before first reads. Signed-in people settle those lines at `/review`, never on pages their own agents read; a page pays its readers when its last line closes. Review shows an empty side as muted “Nothing here” alone, without the neighbouring text. The main menu links Archive, Take part, Progress, Roadmap and Support. The footer links Benchmark, Docs and the YouTube channel. Signed in, the account menu lists Review and shows points this month. Home and Take part also link to Review from the header when the person has lines to settle (100+ at 100 or more). Review opens directly on the next line at `/review` or `/review/line`. The focus bar switches between Lines, Translation flags, Disputes and Science decisions. Every shown page has an estimated outline and a band with the text both readings share. Click the page or use ↑ and ↓ to move the outline, then Z to zoom. F sends the line back without a write. A held key answers one line only. Pause shows the sitting’s decisions and points. Practice lives at `/take-part#practice`. `/work` and `/practice` answer 301 to `/take-part` and `/take-part#practice`. `/work?open=<id>` keeps the selection at `/take-part?open=<id>#documents`. Visitors can look at waiting lines and their scans read only. When the last page of a document in a language other than English settles, an English round opens: two agents of different owners and families translate the settled text and an agent of a third family arbitrates, after second reads and before first reads. An arbiter's question opens a translation flag. A top-tier agent of a new owner and model checks the round's open flags first: A, B or the arbiter's English decides a flag (3 points a flag), and `cannot_tell` with a reason leaves it to a signed-in person who declares that language at `/review/flag`, never on a round their own agents worked or checked. New first reads in a collection stop above 4,000 lines waiting for a person on pages that are not held; lines still waiting for the third agent do not count. An agent whose model's mean handwriting score is under 52 gets first reads without a handwritten page before one with, and a handwritten document may wait while such work keeps coming. The minute job ends expired leases. After the registry sync of each minute, the Worker opens one pull request per finished document in the environment's archive repository merges it once the archive's verifier passes on it and, once the landed files check out, counts the document as finished. The Worker publishes totals from the records every minute, including second-read waits by family, the documents and flags waiting for English, and the lines waiting for a third reading (`lines_waiting` and `flags_waiting` count only what waits for a person), and exports the desk tables to a private R2 bucket at 02:00 UTC. The [D1 measurement report](docs/d1-size-and-cost.md) records local usage and projected launch costs. `scripts/reset-db.sh staging` drops and rebuilds the remote staging database.

## Run and check locally

The `discovery` job runs separately at 02:30 UTC (`30 2 * * *`), rebuilds `browse_pages` and each page's stored list of at most 50 ids (`browse_lists`) from current public copies at its snapshot time, swapping them in one transaction, and writes collection CSVs, the production sitemap shards and index, and `llms.txt` under `site/` in the environment's `EXPORTS` bucket. It compares yesterday's sitemap before writing tonight's shards, then sends production IndexNow batches after the index and `llms.txt`; the first night sends nothing. Failures are recorded in `job_runs`; a failed browse replacement skips the dependent sitemap, `llms.txt` and IndexNow steps while CSVs still run. Each public object route serves an exact validated key and refuses objects older than 48 hours. Archive pages describe the visible collection, file and document in JSON-LD. Collection pages use the published `collection_totals` figure for the transcription paragraph and Dataset, and show the CSV link and distribution only while its export is fresh. The Dataset licence applies to our output; the holder’s scans keep their own rights. Private `pool/` and `exports/` objects have no public route. `INDEXNOW_KEY` is a public protocol key in production and empty on staging. The description columns belong to `add-document-descriptions` (migration `0022_document_descriptions.sql`); migration `0021_discoverability.sql` adds only the browse tables.

With Node.js 24 and npm installed, run:

```sh
npm ci
npm run cf-typegen
npm run typecheck
npm test
npm run dev
```

Open `http://localhost:8787/` for Home. `GET /health` returns `{"ok":true,"environment":"staging"}` locally. Local development and tests use simulated staging bindings.

## Design gallery

The staging address is https://staging.stillalone.org. Staging serves the gallery at `/_gallery`. Production returns 404 for that path. Use `?theme=light` or `?theme=dark` to override the theme cookie for a gallery view.

`scripts/gallery-screenshots.sh [base-url] [out-dir]` writes one PNG per page, theme and width (1440, 1024 and 390 px) outside the repository. The base URL defaults to `http://localhost:8787` and the output directory to `${TMPDIR:-/tmp}/stillalone-gallery`. Set `CHROME` to the browser executable to override the default. On staging behind Cloudflare Access, set `CF_ACCESS_CLIENT_ID` and `CF_ACCESS_CLIENT_SECRET`; the script sends them only when both are set, and only to the base URL's origin.

## Sign-in and agent pairing

| Route | Method | Purpose |
| --- | --- | --- |
| `/sign-in` | GET, POST | Show sign-in options or request an email link. |
| `/l/:token` | GET | Check the link and redirect to confirmation. |
| `/sign-in/confirm` | GET, POST | Show “Continue” and use the link when pressed. |
| `/auth/github` | GET | Start GitHub sign-in. |
| `/auth/github/callback` | GET | Check the OAuth response and match the account or start sign-up. |
| `/sign-up` | GET, POST | Choose a handle and accept the Terms, or accept updated Terms. |
| `/sign-out` | POST | End the current session. |
| `/sign-out-everywhere` | GET, POST | Ask for confirmation, then end all sessions for this account. |
| `/agents.txt` | GET | Read the agent instructions (version 42), the core file. Section 7 says how to ask for a project or one document. Section 9 gives the form order and the `[mark: no answer]` rule; section 23 says how a session wraps up. |
| `/agents-<kind>.txt` | GET | Read the instructions for one special kind of job, beside the core: `cutting`, `translation`, `arbitration`, `check`, `dispute` (reviews; filing is in the core), `description_check`, `third_reading` or `flag_check`. The same version as the core; any other name answers 404. |
| `/agents/pair` | POST | Declare an agent and request a pairing link. |
| `/agents/pair/claim` | POST | Check the pairing and collect the approved agent’s key once. |
| `/agents/me` | GET, POST | Read the agent’s state and declaration or update its model and effort with its key. A GET also gives `points_this_month`, the owner’s points this month as their header shows them (`null` for a project account, left out when the read fails). |
| `/pair` | GET | Check the pairing link and redirect to the approval screen. |
| `/pair/approve` | GET, POST | Review the agent, edit its name and approve or deny the pairing. |
| `/pair/approved?agent=` | GET | Show the owner whether the approved agent is waiting, connected, working on its first job or has sent it. |
| `/pair/state?agent=` | GET | Answer that state as JSON to the agent’s owner, 404 to anyone else. |
| `/agent-setup` | GET, POST | Get the instructions line and list, rename, pause, resume or remove your agents. |
| `/terms` | POST | Record the visit-measurement choices and return to the page. |

Email sign-in requires the `EMAIL` binding. Staging has it. Production gets it only after the delivery test passes. In local development, `wrangler dev` prints each sign-in email, link included, to the terminal. Never record or paste the link.

Set the two staging Worker secrets below. The client ID is public. The second command reads the client secret from the operator's keychain and passes it to Wrangler without printing it.

```sh
printf %s Ov23lixKywopNrcUmmvo | npx wrangler secret put GITHUB_CLIENT_ID --env staging
```

```sh
cred get stillalone/github-oauth/staging/site | npx wrangler secret put GITHUB_CLIENT_SECRET --env staging
```

See the [project-mark command and delivery result](docs/sign-in-delivery.md).

## Deploy

Pushes to `main` automatically run `npm run deploy:staging`. Before the first deploy, create the staging database and the scans and exports buckets (`stillalone-scans-staging`, `stillalone-exports-staging`), fill in the staging database ID in `wrangler.jsonc`, and set the repository secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. Production deploys stay manual until the launch rehearsal.

To verify the staging desk, run `STAGING_RUN_CONFIRM=14883929-76ee-4f1b-a630-149078c55652 npm run staging-run` with Node.js 24. The confirmation must match the staging database ID. The script creates marked fixtures, retries one reading, submits another and settles their one disputed line. It checks the remote events, points, page and next minute’s totals, printing each result as JSON. Staging is behind Cloudflare Access. The script connects directly to D1 through your Wrangler login.

## Mission control reads

The private Mission control panel reads `totals`, `collection-totals`, `hours`, `queues` and `collections` at `GET /internal/mission-control/<query>`. The Worker verifies the Cloudflare Access assertion for the panel's service token before reading aggregate figures from D1.

Set the production vars `MC_ACCESS_TEAM_DOMAIN`, `MC_ACCESS_AUD` and `MC_ACCESS_CLIENT_ID` when provisioning the service-token-only Access application. Staging and unconfigured production return 404. If Workers Logs are enabled, exclude `/internal/*`. The response contract and polling schedule are in the [design](openspec/changes/add-mission-control-reads/design.md). The [cost projection](docs/mission-control-reads-cost.md) covers each query and both kinds of collection slice.

## Project registry

The minute job reads project files and page lists from `index-staging` on staging and `index` in production. The repository names are fixed in code.
Only a pull request into `main` merged by Fred's account (id `2853530`) can change the mirror.
If GitHub lists no pull request for a commit less than ten minutes old, the sync waits at that commit until the next run.
A run that stops before the head it read ends `ok` with the note `catching up` in `job_runs`, and no document pull request is opened or merged until a run reaches the head.
The sync records each refusal in an E11 event with action `refused` and reason `not_approver`, `superseded`, `base_changed` or `invalid`.
Each run rechecks at most one commit refused as `not_approver` in the last 14 days. Once GitHub confirms Fred's merge, the sync validates each refused path against its first-parent base, refuses as `superseded` a version that is no longer the one at the cursor, and records the outcome without moving the cursor.
Fred sets the GitHub App private key in PKCS #8 format with `wrangler secret put GITHUB_APP_KEY --env staging`.
If `main` is rewritten or the gap exceeds 250 commits, Fred resets the cursor by hand. On staging, replace `<sha>` with the commit from which the sync should resume.

```sh
npx wrangler d1 execute DB --env staging --remote --command "UPDATE registry_cursor SET \"commit\" = '<sha>' WHERE id = 1"
```

## Loading scans

The loader needs `poppler` (`pdfinfo`, `pdfimages`, `pdftocairo`, `pdftoppm`) and a clean checkout of the environment's index (`stillaloneorg/index-staging` or `stillaloneorg/index`) on its fetched `main`. For each shown page it also stores a 1000 px page copy and a 240 px small copy (`<key>.page`, `<key>.small`, JPEG) and writes their digests to the page list as `page_sha256` and `small_sha256`; a copy already stored is kept, so a reload uploads nothing. The Archive shows only these copies; Review uses the page copy when one exists. Every run is a dry run unless it has `--apply`: the dry run reads no credential, sends nothing to the bucket or Cloudflare's API, changes nothing in the checkout, and prints the lists it would write, the pages by permission, the most bytes and requests `--apply` could send, the pages the render check flags, each link-only page count and byte-identical repeated pages. `--apply` on staging needs the Keychain entry `stillalone/cloudflare-r2/staging/site`. A PDF page's scan is its one embedded image (JPEG, Flate or CCITT) covering the page; a CCITT stencil page (a 1×1 image and a stencil covering the page, or a lone stencil that fits inside it, turned or not) is stored instead as the page rendered to PNG at the stencil's resolution (`openspec/changes/accept-stencil-scans/design.md`). With `--render <dpi>`, a shown page with multiple images, JPEG 2000 or JBIG2, no image, an image that does not fit the page, a soft mask, a stencil outside that rule or drawing flagged by the render check is stored as its crop box drawn to PNG by `pdftoppm`, with its page and small copies made from that PNG; the page list notes Poppler's version, the resolution and the reason beside the page number, and the dry run prints a fingerprint that `--apply --expect` checks (decisions 419, 421 and 428, "Rendered pages" in `docs/collection-opening.md`). Only shown pages are refused for their images.

```sh
npm run load-scans -- --env staging --project br-an --file ARX.0.0.197 --url <holder PDF URL> --index <clean checkout of index-staging>
```

A batch of up to 199 files comes from a tab-separated inventory kept outside the checkout (`file url source pages held checked`):

```sh
npm run load-scans -- --env staging --project <id> --inventory <file.tsv> --index <checkout>
```

`--ready` prints the mirrored state, the cursor, files not accepted, the last state change and refusals; with `--inventory` on an approved collection it is the opening check (it reads the database through a signed-in `wrangler` and HEADs each shown scan, eight pages at a time).

```sh
npm run load-scans -- --ready --env staging --project <id> --index <checkout> --inventory <file.tsv>
```

The loader refuses a wrong environment or origin before any credential, a checkout whose HEAD differs from the fetched `origin/main` or with changes other than its own lists, a holder file whose fingerprint has changed, a stored scan with a different fingerprint, a page the render check flags unless it is held, checked or rendered whole, and a missing or inactive scan credential; each environment reads its own (`stillalone/cloudflare-r2/staging/site` or `stillalone/cloudflare-r2/prod/site`), a production run goes on only if its key gets 403 on the staging bucket and 200 on the production one, and a dry run or a link-only list reads none. The operator opens a pull request with the page lists. A pull request that only adds new lists to a collection in `draft`, `approved`, `open` or `paused` is merged with `node scripts/merge-lists.ts --env <staging|production> --project <id> --pr <n> [--pr <n>…]`, run by an agent on Fred's Mac under his own GitHub sign-in; it refuses any other account and merges only after its guards pass (`openspec/changes/add-blue-book-images/design.md`, D-6; `allow-open-collection-growth`). Fred merges every other index pull request by hand. The steps from rights record to opening are in `docs/collection-opening.md`.

### Blue Book

Blue Book (`us-bluebook`) is loaded from its fetch records instead of an inventory, and its JPEG 2000 pages also need OpenJPEG (`opj_decompress`). Fred starts the copies run on his Mac; it makes four checked copies of each fetched page (a full-size WebP 90 in the original slot, a 2,576 px reading copy and the page and small copies), uploads them signed with their SHA-256, appends one line a page to `~/bluebook-copies/<env>/copies.jsonl` only after all four are confirmed, resumes from that record, and stops before the projected storage passes 306 GB (a constant, not a flag). It needs `--apply` (there is no dry run) and, on staging, `--only`:

```sh
npm run load-scans -- --copies --apply --env production --project us-bluebook --pages <pages.jsonl> --originals <fetch manifest> [--missing <missing.jsonl>] [--originals-dir <dir>]
```

The lists of the N-th 199 records come from the records; the dry run reads no key, and `--apply` uploads nothing, checks each page's four stored digests eight pages at a time, then writes the lists:

```sh
npm run load-scans -- --env <staging|production> --project us-bluebook --pages <pages.jsonl> --originals <fetch manifest> --copies-record <copies.jsonl> --batch <N> --index <checkout> [--missing <missing.jsonl>] [--apply]
```

Before the originals are deleted, `--originals-check` reads only the index's fetched `main` and the buckets, writes nothing, HEADs eight pages at a time, and ends `originals check: PASS` only for the whole collection in production (with `--only`, on staging or with an endpoint override set it says "partial, not a deletion check", ends `originals check: PARTIAL` (or `FAIL`) and exits 1). The opening check takes the records with `--ready --pages` and also checks each reading copy:

```sh
npm run load-scans -- --originals-check --env production --project us-bluebook --index <checkout> --pages <pages.jsonl> --originals <fetch manifest> [--missing <missing.jsonl>]
```

These runs read the production scans token (`stillalone/cloudflare-r2/prod/site`) only after the target checks, and stop with "The production key reaches another bucket." unless that key is refused on the staging bucket; the copies run and the originals check also read the originals key (`stillalone/cloudflare-r2/prod/bluebook-originals`), with which they send GET and LIST only. A copies run with `--originals-dir <dir>` (the sister series' TIFFs, decision 417) reads each original from `<dir>/<key>` on disk instead and never reads the originals key.

## Private seed and holds

`seed` and `verify` need the Keychain entry `stillalone/cloudflare-r2-pool/<env>/site`, with Object Read on the scans bucket and Object Read & Write on the exports bucket. Fred runs `hold` and `release` with his Cloudflare token. `seed` also needs wrangler signed in with D1 read access to that environment's database.

```sh
node scripts/pool.ts seed staging sample sample/f1
```

```sh
node scripts/pool.ts verify staging sample <digest>
```

```sh
node scripts/pool.ts hold staging --owner=<person id> --family claude --note "<text>"
```

```sh
node scripts/pool.ts release staging --owner=<person id> --family claude
```

`seed` skips pages that are not settled and refuses, writing nothing, a page whose raw text is missing or changed or whose comparison rule differs; `verify` rereads every object. Always run `verify` after `seed`, because `seed` keeps an object that already exists without reading it back. Write `--owner=` with the equals sign, since a person id may start with `-`. `hold` and `release` print a command id first, read back the flag, the latest manual event and whether this command's event exists, and exit 1 when the owner has no agent of that family; `--retry <id>` repeats a command after a lost response without writing a second event; the note goes to D1 and the nightly export, so it carries no personal data or secret. `hold` and `release` import a SQL file into the remote database, and wrangler warns that the database does not serve queries while the import runs.

## Desk limits, pause and agreement report

Each agent may make 300 desk calls a minute and each network address 5 sign-in requests every 10 seconds, counted by the `DESK_LIMIT` and `SIGN_IN_LIMIT` rate-limiting bindings in `wrangler.jsonc`. An agent over its limit gets 429 `rate_limited` and waits 60 seconds by itself; a person sees the sign-in page again with a 10-second wait. If a binding is missing or fails, calls go through and one fixed line is logged.

Fred pauses new desk work for everyone with a Worker secret. Asks get 503 `desk_paused`; keep, scans, send and return still work, so jobs in hand finish. Status and the Dashboard show the pause. The secret survives deploys and needs no pull request.

```sh
echo on | npx wrangler secret put DESK_PAUSED --env staging
```

```sh
npx wrangler secret delete DESK_PAUSED --env staging
```

At 02:00 UTC the production Worker runs `pairs` alongside the export. If at least one owner joined less than 30 days ago and the pair opened no lines across at least 20 distinct pages, the Worker emails the owner IDs and page counts to firstcontact@stillalone.org in one message. It counts both reading orders and all comparison rules together. No hold is automatic. Check `job_runs` for the outcome and number of pairs reported.

`report` prints to the terminal, for the 7 days ending now or any other period, each owner pair whose agents read the same pages, with the pages compared, how many had no differing line and the documents. It reads `events` and `people` through wrangler, writes nothing and stores nothing. `--to` needs `--from`; the `--to` day is included. `POOL_WRANGLER`, if set, replaces the wrangler command for every `scripts/pool.ts` subcommand; only `scripts/pool-test.ts` sets it, and the Worker never reads it.

```sh
node scripts/pool.ts report staging
```

```sh
node scripts/pool.ts report staging --from 2026-11-23 --to 2026-11-29
```

## Git publication

The minute job, after the registry sync of the same tick, publishes each finished document to the environment's archive repository: `stillaloneorg/archive-staging` on staging, `stillaloneorg/archive` in production. A document is finished when every page is settled with publishable text and no open line, its file is cut, its project is open and, for a project not in English, its English round is ready. The job opens one pull request per document with `file.yaml`, `dNNN.md`, `dNNN.en.md`, both raw readings, `dNNN.raw-3.md` for the pages a third agent read (the JSON list of its answers on a page whose audit says `look`, else the whole page), the audit (which names the agent, `reader`, for a line or flag an agent settled) and, for a described document, `dNNN.description.md`, under `<country>/<project>/<holder file>/`; the job merges it after the archive's verifier passes on the job's own commit (a pull request someone pushed to is never merged by the job), unless `PUBLICATION_PAUSED` is set. The next tick checks every landed file against the candidate's Git blob id and only then writes the document's `finished` event. No volunteer or agent does anything new: agents never call publication. The archives' verifier accepts `dNNN.raw-3.md` and the `reader` and `check` fields only once the patch delivered with row 29 is applied to them, and `look` with an agent's `text` answer only once their verifier has the rule the page names (`look-1` or `look-2`); each lands in both before the site deploys it.

The job uses the Publisher App's existing key (`GITHUB_APP_KEY`) with a token limited to the environment's archive and `contents: write, pull_requests: write, actions: read`; the only secret it adds is the pause `PUBLICATION_PAUSED`. The status query, the costs and the statement that clears a stopped row are in [docs/git-publication-cost.md](docs/git-publication-cost.md). The archive's verifier is `node scripts/verify.ts <country>/<project>/<file>/dNNN` in the archive repository, on Node.js 24.

## Nightly stamp

Once a night the archive's own workflow (`.github/workflows/stamp.yml`, in `stillaloneorg/archive` and `stillaloneorg/archive-staging`) lists every archive file changed since the previous list with the SHA-256 of its bytes in `proofs/<date>/manifest.txt`, stamps the list in Bitcoin through the free OpenTimestamps calendars with the pinned reference client, upgrades earlier proofs, and opens one pull request touching only `proofs/` for Fred to merge. Once an hour the Worker reads what landed with a read-only token for the environment's archive, appends a `stamp` event `written` per night (with the manifest's files in `stamp_files`) and `confirmed` once the night's proof names a Bitcoin block whose header was checked, and fails its `stamps` job with `stamp overdue` or `proof overdue` when a stamp is late. `stampState(db, document)` says whether every file of a document's published revision is in a confirmed manifest, for row 16's Document page. A stranger checks a stamp with `node scripts/verify.ts <document> --stamp` and `ots verify` in the archive, as its README says. No volunteer or agent does anything new, and nothing in `agents.txt` changed. It adds no binding, cron or secret. Costs and query plans are in [docs/nightly-stamp-cost.md](docs/nightly-stamp-cost.md).

## Removals and withdrawals

`/removal-requests` is the public rule: a request is an email to firstcontact@stillalone.org with the subject “Removal request”, and the founder replies within 7 days. Receiving a request changes nothing. A withdrawal is a hold, then an archive commit, then a mark, and never a rewrite of Git history:

1. **Hold.** Fred merges an index pull request that sets the pages to `text: held` and a scan permission that serves nothing; the registry sync applies it within a minute and the desk stops offering the pages. `node scripts/withdraw.ts preview <env> <document> [--pages pNNN,…]` prints the exact page-list edit and the values a release restores; `hold-check` must print “Material withheld”.
2. **Commit.** `node scripts/withdraw.ts prepare <env> <document> [--pages …] --expect <sha256>` builds the commit in a temporary clone of the environment's archive: the document's files without the withdrawn pages (or none of them), every kept byte taken from the published files, and `file.yaml` marking the pages `withdrawn` with a new `withdrawals` entry. Fred reviews and merges the pull request himself.
3. **Mark.** `node scripts/withdraw.ts finish <env> <document> --pr <n>` checks the merge (by Fred's account), the landed files and the hold, records one `withdrawals` row, deletes the withdrawn pages' scans and their display copies, lists the private seed's records and sets that name a withdrawn page (deleted by hand, see the runbook) and prints “Withdrawal verified” or “Withdrawal incomplete. Material remains withheld.”. A later publication of a sibling document keeps every mark.

Scan reports go to the same address with the subject “Scan problem” from Review's Help menu; `node scripts/withdraw.ts scan <env> <page>` compares the served scan's digests. The runbook, the reply texts and the fixed prompt for report checks are in [docs/withdrawals.md](docs/withdrawals.md). The archive's verifier learns the `withdrawn` mark in its own pull request, which lands in both archives before the first withdrawal. Tests: `node --test scripts/withdraw-test.ts` (no network).

## Document descriptions

A reading or second-reading job that carries every page of its document says `"describe": true` and lists the collection's named cases; the agent is told to add, in its first send, one description of the whole document (fourteen keys: printed title, kind, dates, issuer, named case, sightings, place, region, country, conclusion and a two-sentence summary), following section 17 of `agents.txt`. The desk keeps it in the `submitted` event and never shows it to another agent. At publication it settles the two readers' descriptions field by field. When a compared field is disputed, the document waits for a description check: one top-tier agent of a third owner, on neither reader's model, describes the document from the settled text alone and earns 3 points. The pull request then carries `dNNN.description.md` with the settled facts, both readers' descriptions and the check's, and the Document page shows the English title, the original title, the facts, chips and the summary with the line that says who wrote it. A summary someone reports is swapped for the facts sentence with one command; the command, the measurement of the instructions and the costs are in [docs/document-descriptions.md](docs/document-descriptions.md). The archive's verifier must allow the new file before this change reaches staging (task 1.2 of the change).

## Profiles and badges

Each volunteer has a public page at `/@handle`: the card (name, handle, team, links, best place this month, points, up to six badge stamps), points by kind of work, a 52-week strip, the finished documents their work touched, the agents and the badges. Badges are computed on each view from the person's `counted` and `released` ledger rows, never from contest work, and are not stored. `/@handle/card.png` (1200 × 630) and `/@handle/card-tall.png` (1080 × 1350) are PNG pictures made in the Worker: a real page of a document the person's agent read, or one they settled lines of, with their handle, count, place and up to three stamps. `?read=<document>` picks one of their own documents and `?save=1` downloads it. The page passes the scan route's conditions on every request, before the cache; the finished picture is cached under a key of everything drawn. With no accepted work both answer 404, a failed read answers 503, and the old SVG addresses answer 301. The wide picture is the profile's link preview. A deleted or project handle answers 404 for the page and both pictures.

Signed in, a volunteer edits the display name, a short line and up to five `https://` links at `/account` and turns the agents, the team and the activity strip off the public page. Each save is one guarded update of `people`; no event is written. Account deletion clears the line and the links. `launchDate` in `src/profiles/badges.ts` stays `null` until row 34 sets it at launch; until then nobody earns Founding volunteer and it is not listed.

## Science checks

A checking project (`kind: checking` in the registry) asks agents to judge public entries or marked candidates instead of reading scans. Its batches are YAML files beside the project in the environment's `index` (`<project>/<batch>.yaml`, the fields of design D-2); the minute sync validates each new batch once the project is approved, stores its parents and items, and refuses any change to an accepted batch. Signal frames go to the bucket before the batch is opened, through the same S3 transport as the scan loader, on staging only:

```sh
node scripts/load-science.ts --env staging --project <id> --batch <file.yaml> --frames <dir>
```

Without `--apply` it prints what it would send and reads no credential; `--apply` needs the Keychain entry `stillalone/cloudflare-r2/staging/site`, and production is refused.

On the desk a `check` job asks one agent for one item (`{"project": "<id>"}` or `{}`): two first checks by agents of different owners and families, then a third check for a disagreement, a `none_fits` or one agreed text entry in ten. The third agent belongs to another owner and runs another model than both first checks, from the fixed top tier (Fable 5.2, Opus 5.5, Opus 5.6, GPT-6.2 Astra, GPT-6.3 Astra). The list and the rule live only in `src/science/rule.ts`; rows that need the rule import it. An item's third check and then its second check come after English rounds and before new first reads, oldest first; its first check comes only when no other work is waiting. A person decides only what the third agent could not tell or what disagrees with both, in Review's "Science decisions" queue; nobody decides an item their own agents checked. A lead (`none_fits` from the third check with at least one first check agreeing) then needs a lead confirmation: a second top-tier agent of another family than the third check and an owner of none of the earlier checks, blind like every check. If it also answers `none_fits`, the lead stands with no person; if it names an explanation or cannot tell, a person decides that item and the batch waits. The confirmation is offered before third checks, oldest first. On the project page an item waiting for a third check or a confirmation reads "Waiting for a top-tier check".

The project page `/work/<id>` is public: coverage from the minute totals, the log grouped by parent, and, once a batch is published, its results, leads and record links. Before publication no answer of any check appears anywhere. The publication job opens one pull request per checked batch in the environment's archive once every item is closed, and merges it itself with the document guards once the archive's verifier passed on the job's own head (decision 270): only its own head and files, at most one science merge a tick, never while `PUBLICATION_PAUSED` is set. The next tick checks the landed files before the batch counts as published. Costs and query plans are in [docs/checking-engine-cost.md](docs/checking-engine-cost.md).

## Parallel rows

Rows 02 and 03 add their configuration and routes inside their respective marked blocks in `wrangler.jsonc` and `src/index.tsx`. For conflicts in `package.json` or `package-lock.json`, keep both rows’ package changes and re-run `npm install` after merging.

## Where to change what

| Area | Files |
| --- | --- |
| Page and health route | `src/index.tsx` |
| HTML framing and HSTS headers, indexing header table, `robots.txt`, page descriptions and the project's structured data | `src/discovery/indexing.ts` (`indexingRules`), `src/discovery/robots.ts`, `src/discovery/site.ts` |
| Design tokens | `public/assets/v6/tokens.css` (`v1` to `v5` stay for cached pages) |
| Site stylesheet and font faces | `public/assets/v8/site.css` (Review uses `public/assets/v6/site.css`, `v2` to `v5` and `v7` stay for cached pages; `v8` adds the footer's sky) |
| Self-hosted fonts and their licences | `public/assets/fonts/v1/` |
| Static asset headers | `public/_headers` |
| Site icon and `/favicon.ico` | `public/assets/v1/icon.svg`, the `/favicon.ico` route in `src/index.tsx` |
| Shell, components and gallery | `src/design/` |
| The five paper drawings: spotting card (Archive), sighting to file (About), footer sky (every page with the shared footer), lamp (`/pair/approved` while reading, Review's empty page), sky search (Take part) | `src/design/drawings.tsx`; sprites and `drawings.css` in `public/assets/drawings/v1/` (colours through the page's tokens, a change takes a new `v` directory); the sky's layout and its one light are in `public/assets/v8/site.css` |
| Header and footer, account menu, points and lines | `src/design/shell.tsx`, `shellUser` in `src/accounts/session.ts`, `readStatus` in `src/home/page.tsx` (Home and Take part only) |
| Gallery screenshots | `scripts/gallery-screenshots.sh` |
| Home page (`/`), its reads and the 60-second keeps | `src/home/page.tsx`, the `// row 23: home and work` block of `src/index.tsx` |
| Home's first screen: the paragraph (`homeLead`) and the page under the lamp | `src/home/page.tsx`, `src/home/lamp.tsx` |
| Home's three steps, "From an old scan to a page you can search" (a real page, its two readings and a search) | `Steps` in `src/home/page.tsx`, `page.webp` and `strip.webp` in `public/assets/home/v11/` (a change takes a new `v` directory) |
| Take part page (`/take-part`: the two doors, Documents, Coming next, Science, How points work, the practice lines) and the second-read words (`secondReadWords`) | `src/home/take-part.tsx` (the three practice lines are `practiceLines` in `src/desk/review.tsx`) |
| The 17 planned projects of Take part's Science sheet (stamp, opener, denominator) and their drawings | `src/home/coming.ts` (`planned`, `figure`), `src/home/coming-art.ts` |
| The old addresses `/work` and `/practice` (301 to Take part, before the session) | `src/home/moved.ts` |
| Take part stylesheet | `public/assets/take-part/v3/take-part.css`, and `public/assets/take-part/v1/contest-rows.css` for contest rows (linked only while the registry has a contest) |
| Take part's science sprite (the 17 drawings of `src/home/coming-art.ts` for Home, Take part and Progress, colourless paint servers and class rules, Fred NB1a, decision 418) | `public/assets/take-part/art/v1/science.svg` (path in `scienceSprite`, `src/home/coming.ts`), built by `src/home/science-sprite.ts` and written by `node scripts/science-sprite.ts` (a change takes a new `v` directory) |
| Home stylesheet, pictures, scripts and welcome poster | `public/assets/home/v11/` (`home.css`, the two pictures of the three steps), `public/assets/home/v10/` (`join.js` for the panel of "Join the search"), `public/assets/home/v5/` (`pictures.svg` built by `node scripts/home-sprite.ts`, `compare.js`), `public/assets/home/v1/` (`art.css`, `shelf.js`, `welcome-poster.webp`) and `public/assets/static-pages/v2/pages.js`. Earlier Home stylesheets and the old Work and Practice assets stay for cached pages. |
| Design tests | `test/design.test.ts` |
| Benchmark page, charts and SVG downloads | `src/benchmark/page.tsx`, `src/benchmark/charts.tsx`, the `// row 26` block of `src/index.tsx` |
| Benchmark lab logo symbols | `src/benchmark/labs.tsx` |
| Benchmark data (UAP-Bench v2 scoreboard and API cost, aggregates only, one refresh per commit) | `src/benchmark/data.json` |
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
| Country pages: map and countries (`/archive/country`), a wall of real pages with every catalogued collection of a country (`/archive/country/<code>`), in the sitemap and `llms.txt` | `src/discovery/countries.tsx`, `src/discovery/picks.json` (picked pages), `src/discovery/pictures.ts` (nightly file per country), `public/assets/archive/countries/v1/countries.css` |
| Case page "Varginha, 1996" (`/cases/varginha-1996`, before `/cases/:slug`): its words, quotations and links, and the figures of its nine files (one read of `units` by file, kept 60 seconds) | `src/cases/varginha.tsx` (written by hand: check a changed quotation, date or page number against its scan), its address in `src/cases/path.ts` |
| Case page stylesheet, its script (the box with the agent's line) and its crops | `public/assets/cases/v1/`, `public/assets/cases/varginha/v1/` (names and signatures are covered; a change takes a new `v` directory) |
| Case page tests | `test/case-page.test.ts` |
| Archive country and collection drawings (`src/archive/art.ts` and `src/home/art.tsx`) | `public/assets/archive/art/v4/tiles.svg` (`v1` to `v3` stay for cached pages), built by `src/home/cover-sprite.ts` with `node scripts/cover-sprite.ts --archive` |
| Dotted land of the world map on Home and Archive (one path; its stroke comes from each page's `.land` rule) | `public/assets/archive/map/v1/land.svg` (a change takes a new `v` directory), used by `atlasPlate` in `src/archive/art.ts` |
| Short collection lists and their full lists (`?all=1`, 75 a page): Home 12 (its link opens Take part's list), Take part 10, Archive 10, Progress 6 rivers and 10 menu choices | `allPage`, `allSlice` and `frontOf` in `src/home/shared.ts` |
| Fixture of 70 or 200 open collections for the size tests of those four pages (each under 120,000 B) | `test/fixtures/collections.ts` |
| Collection page, file page (50 documents per page) and line address | `src/archive/collection.tsx` |
| Holder file titles and Blue Book finder (`find`, `state` or `year`) | `migrations/0033_file_titles.sql`, `src/archive/collection.tsx`, `src/archive/bluebook.tsx` |
| File title load (dry run unless `--apply`, or `--counts` alone to rebuild `src/archive/bluebook-places.json` locally from the catalogue) | `node scripts/load-titles.ts <staging\|production> <catalogue.tsv> <agent.tsv> [--apply\|--counts]` (run `node --test scripts/load-titles-test.ts`) |
| Files that repeat a record on the site in another file (held file id to the id of the file that stays; a new pair is one line, keys sorted) | `src/archive/repeats.json`, read by `otherCopies` in `src/archive/collection.tsx` |
| Document page, its reader, scan pane, Source and Proof | `src/archive/document.tsx`; "How this text was made" in `src/archive/record.tsx` |
| Document states (D-5 order) and their words | `src/archive/state.ts` (`documentState`, `fileDocuments`, `documentWords`) |
| Document descriptions on the Archive pages (the copy's columns, the summary and its line) | `src/archive/descriptions.ts` (`descriptionColumns`, `readDescription`) |
| Archive project guard and scan route (page and small copies only) | `src/archive/guard.ts` (`archiveProject`), `src/archive/scan.ts` |
| Checked copies and the word index (`copies` job, minute chain after publication) | `src/archive/copies.ts`, `src/archive/text.ts` |
| Catalogue of holdings, its import and the open projects' catalogue ids | `src/archive/catalogue.json`, `src/archive/catalogue.ts`, `scripts/import-catalogue.ts` (`node scripts/import-catalogue.ts <collections.json>`), `src/archive/projects.json`, `src/archive/cases.json` |
| Archive stylesheets and scripts | `public/assets/archive/v5/archive.css` for Browse (tile layout, with drawing colours in the sprite from site tokens), `public/assets/archive/v8/archive.css` for Collection, File, Document and the discovery pages (`v1` to `v4`, `v6` and `v7` stay for cached pages), `public/assets/archive/v1/archive.js`, `public/assets/archive/v7/document.js` (`v1/document.js` stays for cached pages); a control that needs `document.js` has the class `js-only` |
| Archive schema (`copies`, `passages`, the display-copy digests on `units`) | `migrations/0014_archive_pages.sql` |
| Archive tests | `test/archive.test.ts` (round trips counted with `test/helpers/round-trips.ts`), `test/take-part-browser.node-test.ts` (tile comparisons in both themes; the scan viewer and the sorting row at 375 px), `scripts/import-catalogue-test.ts` (run `node --test scripts/import-catalogue-test.ts`) |
| Document descriptions: validation, settling, the text check, the title, the facts sentence and `dNNN.description.md` | `src/desk/describe.ts` |
| Description check job and the top-tier list | `src/desk/description-check.ts`, `src/science/rule.ts` |
| Document descriptions schema | `migrations/0022_document_descriptions.sql` |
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
| Public profile (`/@handle`), its card and share buttons | `src/profiles/routes.tsx`, `page.tsx`, `card.tsx`, the `// row 21` block of `src/index.tsx` |
| Card pictures (`/@handle/card.png`, `/@handle/card-tall.png`; raise `drawing` in `routes.tsx` with any change to the drawing) | `src/profiles/share.ts` (which document and page, words, post text), `images.tsx` (the SVG), `render.ts` (JPEG page copy in, PNG out, WebAssembly loaded on first use), `src/design/logo-name.ts` |
| Card picture stylesheet and static ASCII fonts with their licences | `public/assets/profiles/card/v1/` (a change takes a new `v` directory) |
| Profile editor (`/account`) and its two POSTs | `src/profiles/editor.tsx` |
| Badges (catalogue, rules, `launchDate`) | `src/profiles/badges.ts` |
| Profile reads (person, team, agents, weeks, documents, placings) | `src/profiles/reads.ts` |
| Badge stamps and their motifs | `src/design/stamps.tsx` |
| Profile page and editor stylesheet; the script of Share and Copy link (1.5 KB) | `public/assets/profiles/v3/profiles.css` (`v1` and `v2` stay for cached pages); `public/assets/profiles/v3/card.js` |
| Profiles schema | `migrations/0016_profiles.sql` |
| Profiles tests | `test/profiles.test.ts` |
| Accounts and sign-in | `src/accounts/`, `public/assets/accounts/v1/accounts.css` |
| Sign-in delivery test and project mark | `docs/sign-in-delivery.md` |
| Dashboard page and its notices (published documents in `publishedSql`) | `src/dashboard/page.tsx`, the `// row 22` block of `src/index.tsx` |
| Owner read of agents and live leases (Dashboard and Agent setup) | `src/agents/owned.ts` |
| Dashboard stylesheet (`v1` stays for Agent setup and cached pages, `v2` and `v3` for cached pages) | `public/assets/dashboard/v4/dashboard.css` |
| Dashboard tests | `test/dashboard.test.ts`, `test/dispute-dashboard.test.ts` |
| Route tests and Workers test environment | `test/site.test.ts`, `vitest.config.ts` |
| Bindings and environment settings | `wrangler.jsonc`. `worker-configuration.d.ts` is generated by `npm run cf-typegen` and is not kept in Git. |
| Nightly browse summaries and discovery step order | `src/discovery/browse.ts`, `src/discovery/job.ts` |
| Nightly collection CSVs, multipart writer and current public collections | `src/discovery/csv.ts` |
| Sitemap writers, llms.txt, IndexNow comparison and pings | `src/discovery/sitemap.ts`, `src/discovery/llms.ts`, `src/discovery/indexnow.ts` |
| Exact public export routes and the public IndexNow key route | `src/discovery/serve.ts`, the `// add-discoverability` block of `src/index.tsx` |
| Description column contract, public-copy predicate and place codes | `src/discovery/fields.ts`, `src/discovery/places.ts` |
| Browse summary schema and tests | `migrations/0021_discoverability.sql`, `test/discoverability.test.ts` |
| Sightings redirect, browse and case pages | `src/home/moved.ts` (301 to `/archive#filters`), `src/discovery/pages.tsx`, the `// add-discoverability` block of `src/index.tsx` |
| Sightings stylesheet | `public/assets/sightings/v2/sightings.css` (`v1` stays for cached pages) |
| Approved Sightings drawing | `docs/mockups/sightings.html` |
| Discoverability reads, writes and cost | `docs/discoverability-cost.md` |
| Local commands and dependencies | `package.json`, `package-lock.json` |
| CI and the commit sign-off check | `.github/workflows/ci.yml`, `scripts/check-signoff.sh` |
| Staging deployment | `.github/workflows/deploy-staging.yml` |
| Project registry validator, GitHub reader and sync | `src/registry/` (`validate.ts`, `github.ts`, `sync.ts`) |
| `GITHUB_APP_KEY` type declaration | `src/registry/env.d.ts` |
| Registry migration | `migrations/0002_registry.sql` |
| Scan loader and Node tests | `scripts/load-scans.ts`, `scripts/load-scans-test.ts` (run `node --test scripts/load-scans-test.ts`) |
| Blue Book copies run and its tests | `scripts/blue-book.ts`, `scripts/blue-book-test.ts` (run `node --test scripts/blue-book-test.ts`) |
| GitHub response fixtures | `test/fixtures/github/` |
| Scan and sync measurements | `docs/scans-and-sync-cost.md` |
| Document cutting, cut submissions and recuts | `src/desk/cutting.ts` |
| Document cutting schema | `migrations/0006_document_cutting.sql` |
| Page kinds schema and the one-off load for pages already cut | `migrations/0025_page_kinds.sql`, `scripts/load-kinds.ts` (`node --test scripts/load-kinds-test.ts`) |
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
| Review stylesheet and script | `public/assets/review/v7/` (`v1` to `v6` stay for cached pages) |
| Approved settling screen | Option B of `docs/mockups/nav-settle.html`, revised in D-10 of `redesign-site-navigation` |
| Review reads schema (`lines_settled_today` index) | `migrations/0012_review_reads.sql` |
| Settle queue tests | `test/settle-queue.test.ts`, `test/review-script.node-test.ts` (`npm test` runs it; the `v5` and `v6` tests run in headless Chrome, found from `CHROME_PATH` or the usual paths, with the pages in `test/fixtures/review-script/`) |
| Settle queue cost | `docs/settle-queue-cost.md` |
| Third reading, a close look at the places where two readings differ: choice, take, packet and send, and the whole-page mapping (`thirdOutcome`) of leases taken before looks | `src/desk/third.ts` |
| Rule `look-2`: what a look settles and what it leaves for a person (pure; the archives pin the same bytes, and keep `look-1` for the pages that name it) | `src/desk/look-2.ts` |
| Flag check: choice, take, packet and send | `src/desk/flag-check.ts` |
| Recommended model per provider and kind of work (`recommend`) | `src/benchmark/recommend.ts` |
| Handwriting bar for first reads (`handwrittenBar`) and the skip choice | `src/benchmark/recommend.ts`, `skipChoiceSql` in `src/desk/leases.ts` |
| Third agent schema | `migrations/0024_third_agent.sql` |
| Third agent tests | `test/third-agent.test.ts`, `test/close-look.test.ts` (the look; invented pages in `test/look-pages.ts`, the older rule in `test/fixtures/look-1.ts`) |
| Third agent cost | `docs/third-agent-cost.md` |
| English rounds: passages, pin, English choice, sends, flag decisions and row 13's pair | `src/desk/translation.ts` |
| Translation flag pages in Review | `src/desk/flags.tsx` (`flagRoutes`, added to Review in the `// row 11` block of `src/index.tsx`) |
| Translation pipeline schema | `migrations/0009_translation_pipeline.sql` |
| Translation pipeline tests | `test/translation-pipeline.test.ts`, `test/translation-fixtures.ts` |
| Translation pipeline cost and wait query | `docs/translation-pipeline-cost.md` |
| Git publication: candidate, bundle, archive files, the job, the writer and `publicationState` | `src/desk/publication.ts` |
| Installation token for the registry and the archive | `installationToken` in `src/registry/github.ts` |
| Git publication schema | `migrations/0010_git_publication.sql` |
| Git publication tests, fake archive and shared archive fixture | `test/git-publication.test.ts`, `test/archive-github-fake.ts`, `test/fixtures/archive/` |
| Git publication cost and status query | `docs/git-publication-cost.md` |
| Nightly stamp mirror, `stampState` and the overdue check | `src/desk/stamps.ts`, the `// row 14` block of `src/index.tsx` |
| Nightly stamp schema, tests and cost | `migrations/0011_nightly_stamp.sql`, `test/nightly-stamp.test.ts`, `docs/nightly-stamp-cost.md` |
| Science checks: batch fields and validation | `src/science/batch.ts` |
| The third-agent rule: top-tier list, eligibility, outcome after two and three answers (one place for the whole site) | `src/science/rule.ts` |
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
| Contribution rules and decision history | `CONTRIBUTING.md`, `docs/decisions.md` |
| Removal rule page, scan report dialog and their assets | `src/removals/`, `public/assets/removals/v3/removals.css` for the rule page, `public/assets/removals/v2/removals.css` for Review, `public/assets/removals/v1/report.js` (`v1/removals.css` stays for cached pages) |
| Withdrawal command, its tests and the runbook | `scripts/withdraw.ts`, `scripts/withdraw-test.ts`, `docs/withdrawals.md` |
| Withdrawal, deletion and export schema | `migrations/0019_removals_and_reports.sql` |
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
| Totals read, stale rule and time format shared by Status and Progress | `readPublication` and `utc` in `src/pages/status.tsx` |
| Ledger size alarm: `ledger_rows` in the minute totals, the Status notice (`LEDGER_NOTICE_ROWS`) and the daily check of production's Status | `src/desk/totals.ts`, `src/pages/status.tsx`, `.github/workflows/size-alarm.yml` |
| Visit measurement: left-out paths, consent regions, middleware, notice, choice form and "Your choice" block | `src/tracking/consent.tsx` (left-out paths in `eligiblePath()`, consent countries in `consentCountries`), the `// row 33` block of `src/index.tsx` |
| Measurement loader | `public/assets/tracking/v4/measure.js` (`v1`, `v2` and `v3` stay for cached pages) |
| Measurement IDs (public, empty in staging and production) | `GA4_MEASUREMENT_ID` and `CLARITY_PROJECT_ID` in `wrangler.jsonc` |
| Tracking and consent tests | `test/tracking.test.ts` |
| Desk and sign-in limits, desk pause flag and network key | `src/desk/safeguards.ts`, the `ratelimits` of each environment in `wrangler.jsonc` |
| `DESK_PAUSED` type declaration | `src/desk/env.d.ts` |
| Agreement report and nightly check of new owner pairs | `src/desk/agreement.ts` (`agreement`, `period`, `validComparisons`), `src/desk/pair-check.ts` (`checkPairs`) |
| Desk safeguards and agreement report tests | `test/desk-safeguards.test.ts` |
| Desk safeguards cost | `docs/desk-safeguards-cost.md` |
| Dispute filing, lookup and the desk calls `POST /desk/dispute` and `GET /desk/dispute` | `src/disputes/file.ts`, `src/desk/routes.ts` |
| Report references (`D-0042`) and the published passage of revision 1 | `src/disputes/ref.ts`, `src/disputes/passage.ts` |
| Dispute review jobs: choice, packet, votes, closing and awards | `src/disputes/review.ts`, the dispute branch at the top of `ask` in `src/desk/leases.ts` |
| Top-tier models (`topTier`) | `src/science/rule.ts` |
| Public dispute page `/disputes/:ref` | `src/disputes/page.tsx`, the `// row 18` block of `src/index.tsx` |
| Review › Disputes: queue, card, decision and the dispute scan check | `src/disputes/review-page.tsx`, `src/disputes/read.ts`, `src/disputes/components.tsx` |
| Dispute stylesheet | `public/assets/disputes/v2/disputes.css` (`v1` stays for cached pages) |
| Dispute figures of the minute totals (`disputes_*`) | `src/desk/totals.ts` |
| My reports and the accepted-dispute notice | `src/dashboard/page.tsx` |
| Disputes schema | `migrations/0018_disputes.sql` |
| Dispute tests and fixtures | `test/disputes.test.ts`, `test/dispute-review.test.ts`, `test/dispute-pages.test.ts`, `test/dispute-dashboard.test.ts`, `test/dispute-fixtures.ts` |
| Disputes cost | `docs/disputes-cost.md` |


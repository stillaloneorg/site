## Context

Row 11 lets a signed-in person settle the lines row 09's comparison leaves open. It extends rows 03, 04, 05, 08 and 09 and rebuilds none of them. Facts were read on `main` at `0a7a5d6`, on row 09's approved design (`feat/add-reading-pipeline`, `9043f63`) and its build (pull request 40, head `0d666e0`, in review), and on row 10's approved proposal (`feat/add-hidden-tests-and-holds`, `e9f9caf`). Nothing is archived yet (P61). Where row 09's build and its design differ, this design names the build head it read.

| Fact | Where | Consequence here |
| --- | --- | --- |
| `decideLine(db, {line, decision, person, answer})` writes E5 `decision` / `line_settled` with key `decision:<decision>` only when the line is `open` and no reading of its page (`reading_a`, `reading_b`) came from an agent the person owns (removed agents keep their row); pays 10 points as `settling` [measured: `src/desk/accept.ts`, `pointsPerUnit("settling")`]; closes the line `decided` (`a`, `b`) or `returned` with a `crypto.randomUUID()` replacement copying unit, collection, comparison and spans (`neither`); then runs `settlePage`. A failed guard leaves `idem_key` NULL, the batch aborts and `write` rethrows. | `src/desk/reading.ts` (row 09 build `0d666e0`), `src/desk/write.ts` | The Review decision reuses it (D-8); it must name a refusal instead of throwing. |
| `settlePage` pays one `reading` ledger row per non-project owner of the two E2s once no line of the page is open, and sets `read_twice` and `settled_at`. `ledger` is `UNIQUE (source, work, unit)`; `ledger_settling_line` is unique on `unit` for `settling` rows (the line id). | `src/desk/reading.ts`, `migrations/0001_desk.sql` | Pay needs no new code (D-11). |
| `lines` has `collection`, `comparison` (the E4 id), `a_start`, `a_end`, `b_start`, `b_end` (UTF-8 bytes into the raw pair), indexes `lines_unit_status` and `lines_open_collection(collection, unit) WHERE status = 'open'`. E4 `detail` is `{"rule","a","b"}` with the two E2 ids; each E2's E1 `submitted` names the private object in `detail.texts` and each page's text SHA-256 in `detail.pages`. | `migrations/0007_reading_pipeline.sql`, row 09 D-8 | The offer resolves the raw pair through E4 and E1 and checks both hashes (D-5). |
| `compare.ts` exports `compare(a, b) → {open, fromB}`, `normalize`, `agreedText(a, b, choices)` with `Choice = {span, side: "A" \| "B"}`, `excluded(raw, start, end)` and `rule = "layout-2"`. Items settled with B's span (`fromB`) are not stored; the agreed text needs them. | `src/desk/compare.ts` (row 09 build `0d666e0`; `agreedText` and `excluded` were added in its fix round) | `settledPage` re-runs `compare` (D-10). If PR 40 merges without them, this change adds them as row 09's design hand-off table names them. |
| `units` has `document`, `file`, `holder_page`, `scan_use` (`shown`, `holder_link`, `none`), `scan_sha256`, `text_use` (`publish`, `held`), `holder_url`; `readable` in `leases.ts` is `text_use = 'publish' AND (scan_use = 'shown' OR (scan_use = 'holder_link' AND holder_url IS NOT NULL))`. Scans live in `SCANS` at `scans/<file>/pNNN` with `customMetadata.sha256`; `GET /desk/scan` serves one only to an agent's live lease and checks the hash. | `migrations/0002`, `0005`, `src/desk/leases.ts`, `src/desk/routes.ts` | The Review scan route is a separate, session-checked copy of that read (D-5). |
| `session` sets `c.var.person` and `Cache-Control: private, no-store`; `requirePerson` shows a sign-in card whose `next` goes through `safeNext`, an allow-list (`/pair/approve`, `/agent-setup`, …). `postGuards` (header and same-origin checks) guard every form POST. `page()` renders `Shell` with the person's handle and points. | `src/accounts/session.ts`, `src/accounts/routes.tsx` | `/review` joins the allow-list; Review POSTs use `postGuards` (D-2). |
| The shell already links "Review" to `/review` in the signed-in menu; `/review` answers 404 today. `Notice`, `Card`, `Readout`, `Field` exist in `components.tsx`. | `src/design/shell.tsx:16`, `src/design/components.tsx` | No shell change (D-6). |
| `totals.ts` publishes `lines_waiting` (open lines on pages not held) in the minute totals; `readTotals` gives `null` for a missing value. | `src/desk/totals.ts` | The page shows that one total, or a gap (invariant 2). |
| Row 10 builds only Fred's hand hold of agents and the private seed export (`scripts/pool.ts seed`, `verify`); no test page, withheld page, person hold, redo or release exists (P92, P96). Its seed reads each line's answer and decider from E5. | row 10 `design.md` D-2, D-7, "What rows 09, 11 and 12 can rely on" | Nothing is withheld from settling. The seed must read the typed text this change adds (D-8, hand-off). |
| Staging dossier page images: 62 to 517 KB, 0.196 MB a page on average [measured: `docs/scans-and-sync-cost.md`]. | staging loader | The scan is the page's LCP element; D-6 sets the measurement and the fallback. |

Planning sources read: `12-plan/11-prompt-add-settle-queue.md` (updated 2026-12-02 after P96 and P97), `00-brief.md`, `plan-final.md` (row 11: "Whole page with zoom; nobody settles their own agents' work; seconds per line measured. Practice mode moves to 23"); `14-panel/decisoes.md` through P99; `comum-executoras.md` (Performance, P21); `08-brainstorm/decisions-2026-11-28.md` (95, 102, 176, 182, 192, 201, 202, 205, 217, 224); the mockup `docs/mockups/review.html` (approved as round 1 "A", 2026-11-30); `settle-exp/REPORT.md` ("Document replay"); `followup-results.md` section A.

## Goals / Non-Goals

Goals: a signed-in person gets the open line that brings a document nearest to finished, sees the whole page and both readings of the line, and settles it with one guarded write; nobody settles a line on their own agents' pages; seconds per line are measured; a settled page yields its agreed text and passage ids for English and Git.

Non-goals: practice settling and the Work page (23); translation flags (12); disputes (18); rankings and "your rank" (19); line positions, crops or a locator (201: only if staging timing shows finding the line is slow); claims, a server-side pending choice or a minute finalizer; checks on people (P92, P96; Question 6); agents settling lines (P75; Question 7); per-collection counts of waiting lines on the page (a second shared total).

## Decisions

### D-1. Migration `0008_settle_queue.sql`

```sql
CREATE INDEX events_decision_item ON events(item) WHERE kind = 'decision';
CREATE INDEX events_decision_person ON events(person, at) WHERE kind = 'decision';
```

- `events_decision_item` finds the E5 of each decided line of a page for the agreed text (D-10) without scanning `events`; E5 `item` is the line id.
- `events_decision_person` reads one person's decisions of today for the timing readout (D-9).
- Both are partial, so only E5 inserts pay for them. No table, no column, no backfill; the nightly export is unchanged (it copies tables, not indexes). Row 10 adds no migration (P96), so `0008` is the next free number after row 09's `0007`; if another change lands `0008` first, this one takes the next free number.

### D-2. Routes and states

All in `src/desk/review.tsx`, mounted in one row 11 block of `src/index.tsx`, behind `session` and `requirePerson`; every POST also behind `postGuards`. Every response is `private, no-store` (set by `session`) except the scan (D-5). On staging the whole site stays behind Access (P27); Review adds no Access exception.

| Route | State |
| --- | --- |
| `GET /review` signed out | **Sign-in:** `requirePerson`'s card; `safeNext` gains `/review`, so sign-in returns there. Neither reading is shown. |
| `GET /review` | **Start:** the three rules (D-6), today's readout (D-9), the waiting count from the totals, and a choice of open collection (all, or one by its registry `title`), with "Start settling" (a GET form to `/review/line`). |
| `GET /review/line?collection=&skip=` | **A line** (D-3, D-5), or **empty** ("Nothing is waiting here." with the waiting count, a gap if the totals read fails), or **own work only** when lines are waiting but none can be offered to this person ("The lines waiting are on pages your agents read. Someone else settles them."). |
| `POST /review/line` | The decision (D-8), then `303` to the next line, carrying `collection`, `skip` and an outcome notice: settled (+10), recorded text (+10), or **busy** ("Someone settled this line first. Here is the next one.") for `already_settled`, or "This line changed since it was shown" for the other refusals. |
| `GET /review/scan/<page id>?v=<scan sha256>` | The page image (D-5). |
| `GET /review/done` | **End:** today's lines settled, points from settling today and median seconds (D-9), "Resume" and "Back to the dashboard". |

The tabs of the mockup for translation flags and disputes are rows 12 and 18; this page shows only settling.

### D-3. Choosing the next line (nearest finished first)

One read per offer, in `settle.ts`:

1. **Candidate open lines:** `lines_open_collection` for the open projects (`projects.state = 'open'`), or the one chosen, joined to `units` by primary key.
2. **Open lines per document:** counted over those lines grouped by today's `units.document` (row 09 D-8), every open line of the document counted, eligible or not.
3. **Eligible lines:** a line is eligible when its page is `readable` (`leases.ts`), no reading in `reading_a` or `reading_b` came from an agent the person owns (D-4), and its id is not in `skip`.
4. **Order:** documents by fewest open lines (step 2), then the oldest `opened_at` among the document's eligible lines, then document id (Question 1); within the document, page by `holder_page`, then `a_start`, so a person moves down the page they are looking at and the scan is reused from the browser's cache.

`skip` is a comma-separated list of at most 20 line ids carried in the URL and in the form [design value]; the oldest is dropped when it is full. It is not stored; a skipped line comes back in a later sitting.

**Why nearest finished first.** In the human-only replay on the pilot's Sonnet + Sol pairs, one person finished 18 of 20 documents in a simulated hour nearest-first against 16 in the original order, and 6 instead of 2 in the first ten minutes [measured in a replay simulation, at an assumed 10 s per decision: `settle-exp/REPORT.md`, Document replay]. The order changes only which line comes next; no line is settled differently. P57's oldest-first rule governs the agents' job queue, not this one.

**Cost.** Step 2 reads every open line of the open collections, index only, on each offer. Row 09's throttle stops first reads in a collection above 174 open lines (`firstReadLimit`), so this is about 175 rows per open collection plus second reads in flight [estimated: row 09 D-11]. The build measures the plan and rows read at 1,000 and 10,000 open lines (task 6.2); if an offer reads more than 50 ms of D1 time at 10,000 [estimated budget], the proposal for a stored count comes back to Fred rather than being built here.

### D-4. Nobody settles their own agents' work

- **Who is barred:** the owners of the agents named in the page's two E2s (`events.agent` → `agents.owner`), whatever the agents' state: a removed or re-paired agent keeps its row and its owner (rows 03, 06). The test is row 03's `decideLine` guard, reused unchanged in the offer, the scan route and the POST.
- **Where it is checked:** the offer never selects the line; `GET /review/scan` serves a page only if the person has at least one eligible open line on it; the POST's E5 insert carries the same guard, so a direct POST writes nothing and is refused `own_work`.
- **Project accounts** may settle (Fred's project account owns a reader; Fred settles as himself, 216, 217). Their settling points follow the rate table like anyone's; rankings filter project accounts (row 19, row 03 carry note).

### D-5. What the page shows

- **The scan, whole page** (201). For `scan_use = 'shown'`, an `<img>` of `GET /review/scan/<page id>?v=<scan_sha256>`. The route checks the session, the person's eligibility for an open line on that page, the project's state and `readable`; reads `scans/<file>/pNNN` from `SCANS`; refuses (404, nothing written) when the object is missing or its `customMetadata.sha256` differs from `units.scan_sha256`; and answers with the stored content type and `Cache-Control: private, max-age=86400, immutable`, safe because the URL names the image's own SHA-256. No crop and no resize: the Worker has no image library, and positions are not built (201).
- **The holder's copy.** For `scan_use = 'holder_link'`, the page shows `units.holder_url` and the holder page number as a link that opens only on click (`rel="noopener noreferrer"`, `target="_blank"`); no proxy, embed or preload.
- **Withheld.** For `scan_use = 'none'`, `text_use = 'held'`, a missing or changed scan, or a missing holder link, the line is not offered (`readable` already excludes the first, second and last); a scan that fails its hash at the image route shows "The scan for this page is unavailable." and the form's A and B buttons are not rendered for that line, so it cannot be decided from text alone; the person can Skip.
- **The two readings of the line.** The offer resolves E4 `a` and `b` to their E1 `submitted` objects, reads each once from `SCANS`, checks each page text against its E1 SHA-256, and shows, for each side, the text of the lines the span touches with the span marked (`<mark>`), an empty span shown as a caret marked "nothing here". A missing object or a hash that does not match withholds the line (it stays open and waiting for repair; it is skipped for this offer and logged without text). The texts are shown as written: no folding, no normalisation.
- **Labels.** "Reading A" and "Reading B" only. No agent, owner, model, family or effort is shown before or after the choice (Question 4); attribution stays in the events.
- **Reference.** Project title, page id, document id and "line N of reading A" (the line of the first non-separator byte of A's span, or of the span start when it has none). This is a guide for the eye, not a passage id (D-10).
- **No first reading before a second.** A line exists only after both readings, so a page with a single reading is never shown (invariant 3, 182).

### D-6. Page, assets and performance (P21)

- Server-rendered with `Shell` and `Notice`, `Card`, `Readout` from `components.tsx`; no new shared component unless the build needs one, in which case it goes to the gallery and its screenshot.
- **Three rules** on the start state, from the mockup: "The page is the authority: copy what is there, mistakes included." "Nothing from knowledge: if it is cut off, it stays cut off." "Not sure? Skip. A wrong answer costs more than no answer." The mockup's line "Every tenth line or so is one we already know" is not shown: no known lines exist (P92, P96).
- **Stylesheet** `public/assets/review/v1/review.css`, loaded only by Review; colours only through `var(--…)` from `tokens.css` (invariant 10); budget 4 KB uncompressed [estimated: the static pages' sheet size].
- **Script** `public/assets/review/v1/review.js`, `defer`, loaded only on the line state, budget 2,048 bytes uncompressed, separate from the shell's 1,024 bytes [design: `openspec/changes/add-design-system/specs/site-shell/spec.md`]: the five-second Undo wait, the keys of D-7, and zoom inside the scan frame. Without it every control works as a plain form or link.
- **Zoom without scripts:** the scan frame scrolls in both directions at the image's natural size behind a "Zoom" link (`/review/scan/…` opened alone, the browser's own zoom and pan); with the script, a button toggles fit-width and natural size in place. Pinch zoom on phones is the browser's.
- **Layout shift:** the scan frame has a fixed aspect ratio (`aspect-ratio: 1 / 1.414`, `object-fit: contain`), so space is reserved without knowing the image's size; CLS ≤ 0.1 is measured.
- **LCP:** the scan is the largest element and is not lazy-loaded (it is on the first screen). The build measures authenticated mobile Lighthouse on staging with the largest ARX 0197 page (517,431 bytes [measured]). If LCP misses 2.5 s, the fallback is to render the two readings and the controls first on phones and the scan below them with `fetchpriority="low"`, and to record both measurements in the pull request; Fred decides if it still misses (P21).
- **No third-party request**, no speculative loads, self-hosted fonts only (row 02).

### D-7. Controls and Undo

- **A**, **B**: submit buttons `answer=a`, `answer=b`.
- **Neither:** a `<details>` holding a textarea, pre-filled with A's span with its edge separators trimmed, and a submit `answer=text`. Buttons insert `[illegible]` and `[?…?]` (marks `agents.txt` already uses). The text must keep the page's spelling, mistakes and gap marks (rule 1).
- **Can't read:** submit `answer=illegible`, recorded as the text `[illegible]` (Question 3).
- **Skip:** a link to the next line with this line added to `skip`; no write, no E5, no points, not timed.
- **Undo:** with the script, a submit is held for five seconds behind a notice "Settled. Undo" (key U); Undo or closing the tab in that time sends nothing. After five seconds the form posts. Without the script the form posts at once. A committed E5 is never changed; a wrong decision is a dispute (row 18).
- **Keys (script only):** 1 and 2 for A and B, N Neither, I Can't read, S Skip, U Undo, Z Zoom. Every control is a real button or link, reachable by keyboard and labelled for screen readers without the script.

### D-8. The decision write

`decideLine` gains two optional fields; existing callers pass neither and keep today's behaviour.

- **`text`** with `answer: "text"`: 1 to 2,000 characters [design value], `\r\n` and `\r` stored as `\n`, no other control character. Can't read posts `illegible`, stored as answer `text` with text `[illegible]`. The line closes `decided`, like `a` and `b`. Bare `neither` and its replacement stay for existing callers; Review never posts it.
- **`review`**: `{comparison, served_at, delay}`. When present, the E5 insert's guard also requires `l.comparison = comparison` (the pair shown is still the line's), the page `readable` (which includes `text_use = 'publish'`), and the project `open`. Row 03's guards stay: line `open`, person known, not an owner of either reading's agent.
- **E5 detail** becomes `{"answer","replacement_line"}` as today, plus, when given, `"text"`, and for Review `"comparison"`, `"served_at"`, `"seconds"`, `"delay"` (D-9). Spans are not copied into E5: the line row holds them and never changes after it closes, and the E5 names the line.
- **Refusals.** When the batch aborts, `decideLine` makes one read of the line and returns a named refusal instead of throwing: `unknown_line`, `already_settled` (not `open`), `own_work`, `changed` (comparison differs), `unavailable` (not readable), `project_paused`. A failed guard writes nothing.
- **Retries.** The page carries a random 16-byte decision id drawn when the line is served; the key is `decision:<id>` as today. `write` returns the first receipt for a repeated key; Review then reads that E5 and refuses `decision_reused` unless its person, line, answer and text match the POST, so a receipt is never reused for another answer.
- **Typed text in the agreed text.** `Choice` in `compare.ts` gains `{span, text}`. `agreedText` puts `lead + text + trail` in place of A's span, where `lead` and `trail` are the runs of spaces, tabs and line breaks at the start and end of A's span (a single space where a run is empty; when A's span is only separators, `lead` is that run and `trail` a space), then `normalize` runs once as before, so a typed word never joins its neighbours and A's line breaks at the span's edges are kept. Worked case [estimated: by hand from row 09 D-7]: A `over the  north field.`, B `over the north feild.`, item A ` field.`, B ` feild.`; typed `field.` gives `over the north field.`.
- **Raw pair at the POST.** The objects are named by their content's SHA-256 and never rewritten (row 07 audit fix), and the offer checked both hashes; the POST checks only the D1 guards above. `settledPage` checks both hashes again (D-10).

### D-9. Seconds per line (201)

- The line page carries `served_at`, the server's time when it rendered the line. On a successful POST the server stores `seconds = at − served_at`, clamped to 0 … 86,400, and `delay` (5 when the script held the post for Undo, else 0) in the E5 detail. Time to decide is `seconds − delay`.
- **Excluded:** skips, lines left without a POST, Undo (nothing is posted), refused POSTs (nothing is written) and retries (the receipt already exists).
- **The readout:** "Today: median N s a line, M lines" from the person's E5s since 00:00 UTC through `events_decision_person`; with no decision today it reads "No lines settled today". The start and end states show the same figures and today's settling points.
- `served_at` comes from the form and is not signed: a person can only distort their own timing, which pays nothing [accepted risk].
- **The cost note** records seconds per line (median, quartiles and sample size), lines per page including pages with zero lines, queue order, credit, query plans and costs, and compares with 8.7 decisions per page for Sonnet + Sol under the pilot's every-difference rule [measured: `followup-results.md` section A]; staging evidence decides whether positions are needed (201).

### D-10. The settled original for English and Git

`settledPage(db, scans, page)` in `settle.ts` returns `null` unless the page has `settled_at` and no open line. Otherwise:

1. Reads the page's E4 by its key, built from B's E2 key (`attempt:<attempt>` gives `comparison:<page>:<attempt>`, row 09 hand-off), and the two E1 objects through its `a` and `b`; checks both SHA-256s; a missing or changed text is an error, never an empty text.
2. Runs `compare(a, b)` to get the items settled with B's span (`fromB`; row 09 does not store them), checking that its `rule` equals E4's `detail.rule`.
3. Reads the decided lines of that comparison and their E5s through `events_decision_item`: `a`, `b` and `text` become choices; `returned` lines (bare `neither`) are replaced by their replacement's decision.
4. `agreedText(a, b, choices)` (D-8); a page with no item is `agreedText(a, b, fromB)`.
5. Splits the agreed text on `\n` and numbers every line from 1; each non-empty line is a passage `<page id>/lN` (row 08 D-2, row 09 D-8). Blank lines keep their number and are not passages.
6. Returns `{page, document, revision, rule, passages: [{id, text}]}`, with `revision` the id of the last event that settled the page (the last E5 of its lines, or B's E2 when it had none).

`settledDocument(db, scans, document)` returns the pages of a current document in `holder_page` order, or `null` while any page is unsettled or any line of it is open. Nothing is stored: rows 12 and 13 call the same functions, so the passage numbers are the same everywhere. A reopened line (a dispute, row 18) makes the page unsettled again by definition; row 18 owns that act.

### D-11. Settlement and pay

Unchanged: `settlePage` pays the eligible readings once, when the last line closes (224), with `effectiveTeam` and the UTC month at the accepting event; the settler's 10 points are one `settling` row per line, unique by `ledger_settling_line` (invariant 13). **Two people deciding the last two open lines of a page at the same time:** D1 runs each batch as one transaction, one after the other. The first closes its line; its `settlePage` sees the other line open and pays nothing. The second closes the last line; its `settlePage` finds none open and pays both readings. Had both batches seen no open line, `UNIQUE (source, work, unit)` would still stop a second payment. A test runs the two decisions concurrently (task 3.1).

### D-12. No checks on people at launch

P92 and P96 removed known lines, a person's hold, redo, release and check-only pay; row 10 provides none. Nothing here measures a settler's accuracy; wrong decisions reach disputes (row 18); practice settling is row 23. Question 6 asks whether Fred also wants to block a person's settling by hand.

## Expected cost (P21)

Binding calls per request [estimated: count of the calls in this design]; rows, plans, bytes and times measured in `docs/settle-queue-cost.md` at build.

| Call | D1 | R2 | Rows written |
| --- | --- | --- | --- |
| `GET /review` | session (1, row 04), totals (1), open projects (1), today's timing (1) | 0 | 0 (the session's `last_seen` hourly, row 04) |
| `GET /review/line` | session (1), next line (1), E4 and E1 of the pair (1), totals (1, empty state only), timing (1) | 1 get per distinct raw object: 1 or 2 | 0 |
| `GET /review/scan/…` | session (1), eligibility (1) | 1 get | 0 |
| `POST /review/line` | session (1), `write` lookup and batch (2), receipt check (1, retry only), refusal read (1, refusal only) | 0 | E5, ledger `settling`, line update, replacement (bare `neither` only), and on the last line the readings' ledger rows and the unit |

Raw objects hold a whole send (up to 20 pages × 64 KB [estimated: row 07's limits]); the offer reads at most two. The scan is up to 517 KB [measured]. The build measures both on staging. No query scans `units`, `lines` or `events`; the waiting count comes from the one precomputed total (P24, invariant 2).

**Pages (P21).** Review is a new signed-in page: Lighthouse mobile performance ≥ 95, LCP ≤ 2.5 s, CLS ≤ 0.1, measured on staging behind sign-in with the largest page; page script ≤ 2,048 bytes and stylesheet ≤ 4 KB uncompressed [design values], both measured and recorded. Every other page keeps its budget with 0 bytes added: the shell, tokens and shared stylesheet are not changed.

## Risks

- **Two people on one line.** Without claims, two settlers can be shown the same line; the second POST gets `already_settled`, no points and the next line, and their seconds are lost. At launch the first slice's settler is Fred (217). Staging records how often it happens [accepted: rare and recoverable at launch].
- **The scan is the LCP element.** A 517 KB page image on throttled mobile may miss 2.5 s; D-6 names the fallback.
- **Offer cost grows with open lines** (D-3). Bounded by row 09's throttle; measured at 10,000.
- **A's line breaks and the typed text.** `agreedText` keeps A's separators at the span's edges; a typed text that should change a line break at the edge cannot (it can inside the text) [accepted: the line-break cases that matter settle by rule under `layout-2`].
- **Timing can be distorted by the person** (unsigned `served_at`); it pays nothing.
- **Seed and typed text.** Row 10's seed reads `answer` from E5; a `text` answer needs its `text` in the record and the shared `agreedText`. The build of whichever row lands second makes `pool.ts` pass `{span, text}` choices (hand-off).
- **Raw object lost after an offer** leaves the line open; `settledPage` refuses the page; repair is row 13's (row 09 Risks).

## Rollback

Revert the staging Worker: `/review` answers 404 again. Keep `0008` (two indexes the old code ignores), every E5, ledger row, closed line and settled page: they are valid row 03 records, and a typed-text E5 is read only by this change's code. Do not run the full reset. The seed already exported stays in `pool/`.

## Contradictions between sources, and how each ends

| Topic | Sources | Ends as |
| --- | --- | --- |
| Migration number | prompt (`0009`, "take the next free number"); row 10 adds none (P96) | `0008` (D-1) |
| Passage addresses "assigned once at validation" | prompt item 7; row 08 D-2/D-12; row 09 D-8 ("nothing is stored", `lN` from the agreed text) | Derived, not stored (D-10), as row 09 D-8 decided |
| Scan crop in the mockup ("one line above and below") | mockup; decision 201 ("the whole page with zoom"; positions only if slow) | Whole page (D-5) |
| Known lines, slow-down note, "one we already know" | mockup; P92, P96 | Not built (D-6, D-12) |
| "Your rank in settling", "Settled today, everyone", per-collection counts | mockup; P24 and invariant 2 (one precomputed source); row 19 | Only `lines_waiting` is shown; rank is row 19 |
| A volunteer's hint from another archive | mockup; decision 93 (a credited hint later, outside the reading pair; Stage A has no Blue Book) | Not built |
| "Report a problem with this scan" | mockup | Not built: no destination exists before row 18 |

## Open Questions for Fred

Answer as "1a, 2a"; option (a) is the default and the build uses it unless Fred says otherwise.

1. **How are equally near documents ordered?** (a) the oldest eligible line first, then document id; (b) document id only.
2. **Undo as a five-second wait in the browser, with no claims?** (a) yes: nothing is stored until the post, so a second settler can meet an already settled line (D-2, Risks); (b) a short server claim per line (a table and a sweep; not designed here). The five seconds are a design value [design: `data-inventory/sources.md`, E5]; R029 leaves claim length unset.
3. **What do Neither and Can't read commit?** (a) Neither records the text the person typed and Can't read records `[illegible]`, both closing the line like A or B (D-8); (b) both reopen the line as a bare Neither does today (row 03), with no text, for someone else.
4. **Does the settler see who read A and B?** Invariant 3 and decision 182 cover only the readers; REV-15 shows families after the fact. (a) No reader, owner, model or family shown, before or after the choice; attribution stays in the events; (b) show the model family after the choice.
5. **How are seconds per line recorded?** (a) the server time when the line was served, carried in the page, subtracted at the POST and stored in the E5 (D-9); (b) a browser timer posted with the decision.
6. **What checks a person's settling at launch?** P92 and P96 removed the known lines, hold and redo of people. (a) None at launch: disputes (row 18) correct wrong decisions, and checks on settlers are designed with the tests change after the first slice measurement (P96); (b) also let Fred block a person's settling by hand, like his agent hold (P92).
7. **May an agent above a measured accuracy settle some kinds of line, and what is published when nobody settles?** (a) No change now: every open line waits for a person; item 122 stays open (P70) and agents settling lines is its own later row (P75); the settle-without-people experiment licenses no kind yet (1 to 35 lines per kind, 95% upper error bounds of 7 to 95% [measured: `settle-exp/REPORT.md`]); (b) decide 122 now.

## What rows 12, 13, 18 and 23 can rely on

| Name | File | Use |
| --- | --- | --- |
| `settledPage(db, scans, page)`, `settledDocument(db, scans, document)` | `src/desk/settle.ts` | the agreed text, passage ids `<page id>/lN` and revision of a settled page; `null` while a line is open (row 12's source; row 13's check) |
| `Choice = {span, side} \| {span, text}`, `agreedText` | `src/desk/compare.ts` | the one splice; row 10's seed passes `text` choices too |
| E5 `decision` / `line_settled` `detail` | `events` | `answer` (`a`, `b`, `text`, `neither`), `text`, `replacement_line`, and for Review `comparison`, `served_at`, `seconds`, `delay` |
| `events_decision_item`, `events_decision_person` | `0008` | decisions by line; one person's decisions by time |
| `/review` routes and states | `src/desk/review.tsx` | row 23's Work page links to `/review`; row 12 adds its flags beside it; row 18 its disputes |

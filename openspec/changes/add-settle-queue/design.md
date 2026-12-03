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
CREATE INDEX events_decision_person ON events(person, at) WHERE kind = 'decision';
```

- `events_decision_person` reads one person's decisions of a sitting for the timing readout (D-9).
- The E5 of a decided line needs no index: every E5 `line_settled` has one `settling` ledger row, unique by line (`ledger_settling_line`), whose `event` is the E5 id, so D-10 reaches it through the ledger by primary key [Fable review S6].
- The index is partial, so only E5 inserts pay for it. No table, no column, no backfill; the nightly export is unchanged (it copies tables, not indexes). Row 10 adds no migration (P96), so `0008` is the next free number after row 09's `0007`; if another change lands `0008` first, this one takes the next free number.

### D-2. Routes and states

All in `src/desk/review.tsx`, mounted in one row 11 block of `src/index.tsx`, behind `session` and `requirePerson`; every POST also behind `postGuards`. Every response, the scan included, is `private, no-store` (set by `session` after the handler) [Astra review 3]. On staging the whole site stays behind Access (P27); Review adds no Access exception.

| Route | State |
| --- | --- |
| any `/review…` route signed out | **Sign-in:** `requirePerson`'s card; `safeNext` maps every path that starts with `/review` (query included) to `/review`, so sign-in returns there from the start page and from a line URL [Astra review 15]. Neither reading is shown. |
| `GET /review` | **Start:** the three rules (D-6), the waiting count from the totals, and a choice of open collection (all, or one by its registry `title`), with "Start settling" (a GET form to `/review/line` that starts a sitting, D-9). |
| `GET /review/line?collection=&skip=&sitting=` | **A line** (D-3, D-5); or **own work only** when the chosen collections have open, readable lines and every one of them is barred by D-4 ("The lines waiting here are on pages your agents read. Someone else settles them."); or **empty** in every other case: nothing open, everything skipped or unavailable ("Nothing is waiting here for you now." with the site-wide waiting count from the totals, a gap if that read fails) [Astra review 16]. |
| `POST /review/line` | The decision (D-8), then `303` to the next line, carrying `collection`, `skip`, `sitting` and `done=settled` or `refused=<reason>`; the next page shows one notice per code: settled "Recorded. +10"; **busy** `already_settled` "Someone settled this line first. Here is the next one."; `own_work` "Your agents read this page. Someone else settles it."; `changed` "The scan of this page changed after it was shown."; `unavailable` "This page can no longer be settled."; `project_paused` "This collection is paused."; `bad_answer` and `decision_reused` "That answer was not recorded."; `unknown_line` "That line does not exist."; `no_text` "Write the highlighted part before you send it." Tests read the code [Fable review S2]. |
| `GET /review/scan?page=<page id>&v=<scan sha256>` | The page image (D-5), `private, no-store`; page ids hold slashes, so they go in the query as on `/desk/scan`. |
| `GET /review/done?sitting=` | **End**, reached by the "Stop for now" link on every line: the sitting's lines settled, its settling points and median seconds (D-9), "Resume" and "Back to the dashboard". |

The tabs of the mockup for translation flags and disputes are rows 12 and 18; this page shows only settling.

### D-3. Choosing the next line (nearest finished first)

One read per offer, in `settle.ts`:

1. **Candidate open lines:** `lines_open_collection` for the open projects (`projects.state = 'open'`), or the one chosen, joined to `units` by primary key.
2. **Open lines per document:** counted over those lines grouped by today's `units.document` (row 09 D-8), every open line of the document counted, eligible or not.
3. **Eligible lines:** a line is eligible when it has a comparison and all four offsets (a line without them, from before `0007`, is never offered and waits for repair; none exists outside tests, row 09 D-1), its page is `readable` (`leases.ts`), no reading in `reading_a` or `reading_b` came from an agent the person owns (D-4), and its id is not in `skip`.
4. **Order:** documents by fewest open lines (step 2), then the oldest `opened_at` among the document's eligible lines, then document id (Question 1); within the document, page by `holder_page`, then `a_start`, so a person moves down the page they are looking at.

`skip` is repeated `skip=` parameters, at most 20 line ids, carried in the URL and in the form [design value]; the scan route ignores it; the oldest is dropped when it is full, so a line skipped more than 20 skips ago can come back in the same sitting. It is not stored [Astra review 16].

**Why nearest finished first.** In the human-only replay on the pilot's Sonnet + Sol pairs, one person finished 18 of 20 documents in a simulated hour nearest-first against 16 in the original order, and 6 instead of 2 in the first ten minutes [measured in a replay simulation, at an assumed 10 s per decision: `settle-exp/REPORT.md`, Document replay]. The order changes only which line comes next; no line is settled differently. P57's oldest-first rule governs the agents' job queue, not this one.

**Cost.** Step 2 reads every open line of the chosen collections on each offer, through `lines_open_collection` and a primary-key probe of `units` per line. Nothing caps that number: row 09's throttle stops only new first reads, and second reads of an existing backlog keep opening lines [Astra review 12]. The build measures plan, rows read and D1 time at 1,000 and 10,000 open lines, with held pages, unavailable lines ahead of a usable one and a first-read backlog (task 6.2); if an offer takes more than 50 ms of D1 time at 10,000 [estimated budget], a stored count goes to Fred as a proposal rather than being built here.

### D-4. Nobody settles their own agents' work

- **Who is barred:** the owners of the agents named in the page's two E2s (`events.agent` → `agents.owner`), whatever the agents' state: a removed or re-paired agent keeps its row and its owner (rows 03, 06). The test is row 03's `decideLine` guard, reused in the offer, the scan route and the POST. The owners checked are those of the pair shown: a line id belongs to one second send and its `comparison` never changes (replacements copy it), and no code changes a filled slot (row 10 empties none, P92, P96) [Fable review S5; Astra review 2 withdrawn].
- **Where it is checked:** the offer never selects the line; `GET /review/scan` serves a page only if the person has at least one eligible open line on it; the POST's E5 insert carries the same guard, so a direct POST writes nothing and is refused `own_work`.
- **Project accounts** may settle (Fred's project account owns a reader; Fred settles as himself, 216, 217). Their settling points follow the rate table like anyone's; rankings filter project accounts (row 19, row 03 carry note).

### D-5. What the page shows

- **The scan, whole page** (201). For `scan_use = 'shown'`, an `<img>` of `GET /review/scan?page=<page id>&v=<scan_sha256>`. The route checks the session, the person's eligibility for an open line on that page (D-4), the project's state, `scan_use = 'shown'`, `text_use = 'publish'`, and that `v` equals the current non-null `units.scan_sha256` [Astra review 3]; reads `scans/<file>/pNNN` from `SCANS`; refuses (404, nothing written) when the object is missing or its `customMetadata.sha256` differs; and answers with the stored content type, `private, no-store`, so a rights change takes effect on the next request. Consecutive lines of one page fetch the image again; task 6.4 measures it. No crop and no resize: the Worker has no image library, positions are not built (201), and zoom needs the full resolution. This departs from P21's "Scans are served at the size shown, never the original file" (`comum-executoras.md`, Performance); Question 8 puts it to Fred [Fable review B1].
- **The holder's copy.** For `scan_use = 'holder_link'`, the page shows `units.holder_url` and the holder page number as a link that opens only on click (`rel="noopener noreferrer"`, `target="_blank"`); no proxy, embed or preload.
- **Withheld.** For `scan_use = 'none'`, `text_use = 'held'`, a missing or changed scan, or a missing holder link, the line is not offered (`readable` already excludes the first, second and last); the offer also reads the scan's R2 metadata (`head`, no body) and, when the object is missing or its hash differs, shows "The scan for this page is unavailable." with Skip only: no A, B, Neither or Can't read [Astra review 1].
- **The two readings of the line.** The offer resolves E4 `a` and `b` to their E1 `submitted` objects, reads each once from `SCANS`, checks each page text against its E1 SHA-256, and shows, for each side, the text of the lines the span touches with the span marked (`<mark>`), an empty span shown as a caret marked "nothing here". A missing object or a hash that does not match withholds the line (it stays open and waiting for repair; it is skipped for this offer and logged without text); after three such lines in one offer the person gets the empty state. The texts are shown as written: no folding, no normalisation.
- **Labels.** "Reading A" and "Reading B" only, A always being the first reading. No agent, owner, model, family or effort is shown before or after the choice (Question 4); attribution stays in the events. The mockup swaps the two at random and names both families after the choice; neither is built (contradictions table) [Fable review S8].
- **Reference.** Project title, page id, document id and "line N of reading A" (the line of the first non-separator byte of A's span, or of the span start when it has none). This is a guide for the eye, not a passage id (D-10).
- **No first reading before a second.** A line exists only after both readings, so a page with a single reading is never shown (invariant 3, 182).

### D-6. Page, assets and performance (P21)

- Server-rendered with `Shell` and `Notice`, `Card`, `Readout` from `components.tsx`; no new shared component unless the build needs one, in which case it goes to the gallery and its screenshot.
- **Three rules** on the start state, from the mockup: "The page is the authority: copy what is there, mistakes included." "Nothing from knowledge: if it is cut off, it stays cut off." "Not sure? Skip. A wrong answer costs more than no answer." The mockup's line "Every tenth line or so is one we already know" is not shown: no known lines exist (P92, P96).
- **Stylesheet** `public/assets/review/v1/review.css`, loaded only by Review; colours only through `var(--…)` from `tokens.css` (invariant 10); budget 4 KB uncompressed [estimated: the static pages' sheet size].
- **Script** `public/assets/review/v1/review.js`, `defer`, loaded only on the line state, budget 2,400 bytes uncompressed (2,048 until P149), separate from the shell's 1,024 bytes [design: `openspec/changes/add-design-system/specs/site-shell/spec.md`]: the five-second Undo wait, the keys and the two insert buttons of D-7, and zoom inside the scan frame. Without it every control works as a plain form or link.
- **Zoom without scripts:** the scan frame scrolls in both directions at the image's natural size behind a "Zoom" link (`/review/scan/…` opened alone, the browser's own zoom and pan); with the script, a button toggles fit-width and natural size in place. Pinch zoom on phones is the browser's.
- **Layout shift:** the scan frame has a fixed aspect ratio (`aspect-ratio: 1 / 1.414`, `object-fit: contain`), so space is reserved without knowing the image's size; CLS ≤ 0.1 is measured.
- **LCP:** the scan is the largest element and is not lazy-loaded (it is on the first screen). The build measures authenticated mobile Lighthouse on staging with the largest staging page image (517,431 bytes [measured: `docs/scans-and-sync-cost.md`]). If LCP misses 2.5 s, the fallback is to render the two readings and the controls first on phones and the scan below them with `fetchpriority="low"`, and to record both measurements in the pull request; Fred decides if it still misses (P21).
- **No third-party request**, no speculative loads, self-hosted fonts only (row 02).

### D-7. Controls and Undo

- **A**, **B**: submit buttons `answer=a`, `answer=b`. The POST accepts only `a`, `b`, `text` and `illegible`; any other value, bare `neither` included, is refused `bad_answer` before the writer runs [Astra review 8].
- **Neither:** a `<details>` holding a textarea, pre-filled with A's span with its edge separators trimmed, and a submit `answer=text`. Buttons insert `[illegible]` and `[?…?]` (the marks row 09's spec and tests use): `type="button"`, shown only when the script runs; `[illegible]` goes in at the cursor, `[?…?]` wraps the selection as `[?selected?]` or, with none, inserts `[??]` with the cursor between the question marks, and neither inserts while a held answer keeps the textarea read-only. Without the script the hint "Gap marks: `[illegible]` `[?word?]`" stays. Raised on the owner's word (P149, 243a) to fit the two insert buttons the mockup draws: the script budget of D-6 goes from 2,048 to 2,400 bytes. The text must keep the page's spelling, mistakes and gap marks (rule 1).
- **Can't read:** submit `answer=illegible`, recorded as the text `[illegible]` (Question 3).
- **Skip:** a link to the next line with this line added to `skip`; no write, no E5, no points, not timed.
- **Undo:** with the script, a submit is held for five seconds behind a notice "Sending in 5 s. Undo" (key U); Undo or closing the tab in that time sends nothing. After five seconds the form posts. Without the script the form posts at once. A committed E5 is never changed; a wrong decision is a dispute (row 18).
- **Keys (script only):** 1 and 2 for A and B, N Neither, I Can't read, S Skip, U Undo, Z Zoom. Every control is a real button or link, reachable by keyboard and labelled for screen readers without the script.

### D-8. The decision write

`decideLine` gains two optional fields; existing callers pass neither and keep today's behaviour, including throwing when a guard fails [Astra review 7].

- **`text`** with `answer: "text"`: 1 to 65,536 bytes of UTF-8 (row 07's page limit), `\r\n` and `\r` stored as `\n`, tabs kept, no other control character [Fable review S9]. Can't read posts `illegible`, stored as answer `text` with text `[illegible]`. The line closes `decided`, like `a` and `b`. Bare `neither` and its replacement stay for existing callers; Review never posts it.
- **`review`**: `{control, scan, sitting, served_at, delay}`. When present, the E5 insert's guard also requires the page `readable` (which includes `text_use = 'publish'`), `units.scan_sha256` equal to the `scan` shown (null for a holder-linked page; registry sync can change it), and the project `open`. Row 03's guards stay: line `open`, person known, not an owner of either reading's agent.
- **E5 detail** becomes `{"answer","replacement_line"}` as today, plus, when given, `"text"`, and for Review `"control"` (`a`, `b`, `text` or `illegible`: the button used), `"scan"`, `"sitting"`, `"served_at"`, `"seconds"`, `"delay"` (D-9). Spans are not copied into E5: the line row holds them and never changes after it closes, and the E5 names the line.
- **Refusals (Review only).** When the batch aborts and no E5 has the key, `decideLine` with `review` makes one read of the line and returns a named refusal, the first that applies in this order: `unknown_line`, `already_settled` (not `open`), `own_work`, `project_paused`, `unavailable` (not readable), `changed` (the scan fingerprint differs). If that read finds every guard still true, the error was not a guard failure and is rethrown (a 500, nothing written). A failed guard writes nothing.
- **Retries.** The page carries a random 16-byte decision id drawn when the line is served, 22 URL-safe characters (any other form is refused `bad_answer` before the writer); the key is `decision:<id>` as today. `write` returns the same `{id, at}` for a first write and a retry, so after every Review write Review reads that E5 by id and reports success only if its person, line, control and text match the POST; otherwise it answers `decision_reused` and nothing more is written. Two simultaneous POSTs with one id and different answers therefore give one success and one `decision_reused` [Astra review 7].
- **Typed text in the agreed text.** `Choice` in `compare.ts` gains `{span, text}`. `agreedText` puts `lead + text + trail` in place of A's span, where `lead` and `trail` are the runs of spaces, tabs and line breaks at the start and end of A's span (a single space where a run is empty; when A's span is only separators, `lead` is that run and `trail` a space), then `normalize` runs once as before, so a typed word never joins its neighbours and A's line breaks at the span's edges are kept. Worked case [estimated: by hand from row 09 D-7]: A `over the  north field.`, B `over the north feild.`, item A ` field.`, B ` feild.`; typed `field.` gives `over the north field.`.
- **Raw pair and scan at the POST.** The POST reads no R2 object. The raw objects are named by their content's SHA-256 and nothing in the code deletes or rewrites them (row 07 audit fix); the offer checked both hashes and the scan's; the POST binds the scan fingerprint shown through the D1 guards above, and the line id fixes the pair. An object lost by hand between offer and POST lets the decision commit; `settledPage` then refuses the page (D-10) and it waits for repair [accepted: rare, recoverable; Astra review 1, partly refused].

### D-9. Seconds per line (201)

- **A sitting** starts when the person presses "Start settling": the server puts its time in `sitting` on the URL and every form of that sitting. The line page carries `served_at`, the server's time when it rendered the line. On a successful POST the server stores `sitting`, `served_at`, `seconds = at − served_at` and `delay` (5 when the script held the post for Undo, else 0) in the E5 detail. **Time to decide** is `seconds − delay`. A choice undone and made again on the same line posts with the line's `served_at`, so its time includes the undone wait. An observation is valid when `sitting ≤ served_at ≤ at` and the time to decide is 0 to 3,600 seconds [design value]; otherwise `seconds` is stored and the observation is counted as missing [Astra review 14].
- **Excluded:** skips, lines left without a POST, Undo (nothing is posted), refused POSTs (nothing is written) and retries (the receipt already exists).
- **The readout** on the line and end states: "This sitting: median N s a line, M lines", the median time to decide over the person's valid E5 observations with that `sitting`, read through `events_decision_person` from `at ≥ sitting`; E5s without timing (older or non-Review) are not counted. With none it reads "No lines settled in this sitting". The end state adds the sitting's settling points.
- `served_at` comes from the form and is not signed: a person can only distort their own timing, which pays nothing [accepted risk].
- **The cost note** records seconds per line (median, quartiles and sample size), lines per page including pages with zero lines, queue order, credit, query plans and costs, and compares with 8.7 decisions per page for Sonnet + Sol under the pilot's every-difference rule [measured: `followup-results.md` section A]; staging evidence decides whether positions are needed (201).

### D-10. The settled original for English and Git

`settledPage(db, scans, page)` in `settle.ts` returns `null` unless the page has `settled_at`, no open line and `text_use = 'publish'` (a page put on hold after it settled gives no original) [Astra review 9]. Otherwise:

1. Reads the page's E4 by its key, built from B's E2 key (`attempt:<attempt>` gives `comparison:<page>:<attempt>`, row 09 hand-off), and the two E1 objects through its `a` and `b`; checks both SHA-256s; a missing or changed text is an error, never an empty text.
2. Runs `compare(a, b)` to get the items settled with B's span (`fromB`; row 09 does not store them), checking that its `rule` equals E4's `detail.rule`.
3. Reads the closed lines of that comparison (`lines_unit_status`) and their E5s through their `settling` ledger rows (`ledger_settling_line`, then `events` by primary key). Each item of `compare`'s `open` list must have exactly one final decision: a `decided` line with those offsets, reached directly or through a chain of `returned` lines (bare `neither`) and their replacements. `a` gives `{span, side: "A"}`, `b` gives `{span, side: "B"}`, `text` gives `{span, text}`. An item with no final decision, a line without spans, or a decision whose offsets match no item is an error, never a silent A [Astra review 4, 5].
4. `settledText(a, b, rule, items)`, a pure function in `settle.ts` doing steps 2 to 5 on texts and decisions already read, gives the agreed text: `agreedText(a, b, choices)` with `choices` = each `fromB` item as `{span, side: "B"}` plus the final decisions (D-8); a page with no item gets only the `fromB` choices.
5. Splits the agreed text on `\n` and numbers every line from 1; each non-empty line is a passage `<page id>/lN` (row 08 D-2, row 09 D-8). Blank lines keep their number and are not passages.
6. Returns `{page, document, revision, rule, text, passages: [{id, text}]}`: `text` is the agreed text, `revision` the id of the last event that settled the page (the last E5 of its lines, or B's E2 when it had none) [Astra review 4].

`settledDocument(db, scans, document)` returns the pages of a current document in `holder_page` order, or `null` while any page is unsettled or any line of it is open. Nothing is stored: rows 12 and 13 call the same functions, and row 10's seed, which reads D1 and R2 through its own Node adapter, calls `settledText` on what it read, so the text and passage numbers are the same everywhere [Fable review S4]. The numbers are those of the first settlement. How a correction after a dispute keeps or changes passage ids when it adds or removes a line is row 18's to decide; this change gives no later revision [Astra review 10].

### D-11. Settlement and pay

Unchanged: `settlePage` pays the eligible readings once, when the last line closes (224), with `effectiveTeam` and the UTC month at the accepting event; the settler's 10 points are one `settling` row per line, unique by `ledger_settling_line` (invariant 13). **Two people deciding the last two open lines of a page at the same time:** D1 runs each batch as one transaction, one after the other. The first closes its line; its `settlePage` sees the other line open and pays nothing. The second closes the last line; its `settlePage` finds none open and pays both readings. Had both batches seen no open line, `UNIQUE (source, work, unit)` would still stop a second payment. A test runs the two decisions concurrently (task 3.1).

### D-12. No checks on people at launch

P92 and P96 removed known lines, a person's hold, redo, release and check-only pay; row 10 provides none. Nothing here measures a settler's accuracy; wrong decisions reach disputes (row 18); practice settling is row 23. Question 6 asks whether Fred also wants to block a person's settling by hand.

## Expected cost (P21)

Binding calls per request [estimated: count of the calls in this design]; rows, plans, bytes and times measured in `docs/settle-queue-cost.md` at build.

| Call | D1 | R2 | Rows written |
| --- | --- | --- | --- |
| `GET /review` | session (1, row 04), totals (1), open projects (1) | 0 | 0 (the session's `last_seen` hourly, row 04) |
| `GET /review/line` | session (1), next line (1), E4 and E1 of the pair (1), totals (1, empty state only), sitting timing (1) | 1 get per distinct raw object (1 or 2), 1 head of the scan | 0 |
| `GET /review/scan/…` | session (1), eligibility (1) | 1 get | 0 |
| `POST /review/line` | session (1), `write` lookup and batch (2), E5 read by id (1, every write), refusal read (1, refusal only) | 0 | E5, ledger `settling`, line update, replacement (bare `neither` only), and on the last line the readings' ledger rows and the unit |

A raw object holds a whole send, every page of one document at up to 64 KB of text each [estimated: row 07's limit; the send has no page cap, Astra review 12]; the offer reads at most two. The scan is up to 517 KB [measured] and is fetched again for each line of a page (`no-store`). The build measures both on staging, the scan's transfer time separately from LCP. No query scans `units` or `events`. The offer reads every open line of the chosen collections (D-3): that is this change's database risk under P21, measured in task 6.2. The waiting count comes from the one precomputed total (P24, invariant 2).

**Pages (P21).** Review is a new signed-in page: Lighthouse mobile performance ≥ 95, LCP ≤ 2.5 s, CLS ≤ 0.1, measured on staging behind sign-in with the largest page; page script ≤ 2,048 bytes and stylesheet ≤ 4 KB uncompressed [design values], both measured and recorded. Every other page keeps its budget with 0 bytes added: the shell, tokens and shared stylesheet are not changed.

## Risks

- **Anyone signed in can settle** (Question 6). Nothing limits who settles before row 17's rate limits and row 18's disputes: one click on Can't read closes a line with `[illegible]` for 10 points, and a reader's owner with a second account passes invariant 4's check, which knows accounts, not people (row 09 Risks, "One owner, several accounts").
- **Two people on one line.** Without claims, two settlers can be shown the same line; the second POST gets `already_settled`, no points and the next line, and their seconds are lost. At launch the first slice's settler is Fred (217). Staging records how often it happens [accepted: rare and recoverable at launch].
- **The scan is the LCP element.** A 517 KB page image on throttled mobile may miss 2.5 s; D-6 names the fallback.
- **Offer cost grows with open lines** (D-3), with no cap; measured at 10,000 with a backlog.
- **A's line breaks and the typed text.** `agreedText` keeps A's separators at the span's edges; a typed text that should change a line break at the edge cannot (it can inside the text) [accepted: the line-break cases that matter settle by rule under `layout-2`].
- **Timing can be distorted by the person** (unsigned `served_at`); it pays nothing.
- **A forged timing is stored for good.** `served_at` and `sitting` come from the form, so a crafted POST stores any `seconds`, negative included, in the append-only E5; the readout keeps 0 to 3,600 s, but decision 201's stored measurement can be forged [accepted: no pay depends on it; signing the served time is a later change if 201's measurement needs it].
- **"Try other lines" stalls again at 23 or more withheld lines.** The link carries the last 20 skipped ids; with 23 or more withheld lines ranked ahead of every good line the window rotates and Review offers withheld lines forever (21 or 22 recover). It needs a lost or corrupt raw object of a document with at least 23 open lines at the head of the queue [accepted: rare and recoverable; row 13's repair of the object clears it].
- **Seed and typed text.** Row 10's seed reads `answer` from E5; a `text` answer needs its `text` in the record and the shared `agreedText`. Row 10 is built before the staging run of this change (task 2.1); this change's build then edits `pool.ts` to take each page's text and choices from `settledPage` and adds `text` and `control` to each line of the record, with a test comparing a seeded record with a typed answer to an expected invented record (task 3.3) [Astra review 11].
- **An insert replaces the field's value**, so the browser's own undo does not bring back typed text it replaced [accepted].
- **The insert buttons do not validate marks:** a mark can be nested or left unfilled, and the server stores the text as written; the next reader or settler sees it [accepted].
- **Raw object lost after an offer**: the decision still commits (D-8); `settledPage` refuses the page; repair is row 13's (row 09 Risks).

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
| Scan served at the size shown, never the original file | P21 (`comum-executoras.md`, Performance); decision 201 (whole page with zoom) | The original file is served; Question 8 |
| Readings A and B swapped at random on screen; both families named after the choice | mockup | Not built: A is always the first reading, so position bias cannot be told from first-reader quality later; families hidden (Question 4) |
| Number tiles for handwritten digits, the Pause key, "Documents this session helped finish", the count of own-agent lines | mockup | Not built: the editor covers numbers; "Stop for now" ends a sitting; no extra queries |

## Answers

Fred approved the proposal on 2026-12-02 with every suggested answer (P100, "172a"), in the chat of S-033, recorded in `14-panel/decisoes.md`. Every suggested answer was option (a), the default this design already builds, so nothing above changes; each question is kept with its options and the chosen one marked.

1. **How are equally near documents ordered?** (a) the oldest eligible line first, then document id; (b) document id only. **Chosen: (a)** ("172a").
2. **Undo as a five-second wait in the browser, with no claims?** (a) yes: nothing is stored until the post, so a second settler can meet an already settled line (D-2, Risks); (b) a short server claim per line (a table and a sweep; not designed here). The five seconds are a design value [design: `data-inventory/sources.md`, E5]; R029 leaves claim length unset. **Chosen: (a)** ("172a").
3. **What do Neither and Can't read commit?** (a) Neither records the text the person typed and Can't read records `[illegible]`, both closing the line like A or B (D-8); (b) both reopen the line as a bare Neither does today (row 03), with no text, for someone else. **Chosen: (a)** ("172a").
4. **Does the settler see who read A and B?** Invariant 3 and decision 182 cover only the readers; REV-15 shows families after the fact. (a) No reader, owner, model or family shown, before or after the choice; attribution stays in the events; (b) show the model family after the choice. **Chosen: (a)** ("172a").
5. **How are seconds per line recorded?** (a) the server time when the line was served, carried in the page, subtracted at the POST and stored in the E5 (D-9); (b) a browser timer posted with the decision. **Chosen: (a)** ("172a").
6. **What checks a person's settling at launch?** P92 and P96 removed the known lines, hold and redo of people. Consequence of (a): any signed-in account earns 10 points a line, Can't read included, and an owner's second account can settle that owner's lines and trigger their reading pay, until rows 17 (rate limits) and 18 (disputes). (a) None at launch: disputes (row 18) correct wrong decisions, and checks on settlers are designed with the tests change after the first slice measurement (P96); (b) also let Fred block a person's settling by hand, like his agent hold (P92). **Chosen: (a)** ("172a").
7. **May an agent above a measured accuracy settle some kinds of line, and what is published when nobody settles?** (a) No change now: every open line waits for a person; item 122 stays open (P70) and agents settling lines is its own later row (P75); the settle-without-people experiment licenses no kind yet (1 to 35 lines per kind, 95% upper error bounds of 7 to 95% [measured: `settle-exp/REPORT.md`]); (b) decide 122 now. **Chosen: (a)** ("172a").
8. **May the scan be served as its original file?** P21 says scans are served at the size shown, never the original file; decision 201 asks for the whole page with zoom, which needs the full resolution, and the Worker has no image library. (a) Serve the original (62 to 517 KB a page [measured: `docs/scans-and-sync-cost.md`]) and report task 6.4's numbers; (b) also store a smaller copy of each page when scans are loaded (row 05's loader) and serve it until the person zooms. **Chosen: (a)** ("172a").

## Open Questions for Fred

None. Questions 1 to 8 are answered above.

## What rows 12, 13, 18 and 23 can rely on

| Name | File | Use |
| --- | --- | --- |
| `settledPage(db, scans, page)`, `settledDocument(db, scans, document)` | `src/desk/settle.ts` | the agreed text, passage ids `<page id>/lN` and revision of a settled page; `null` while a line is open (row 12's source; row 13's check) |
| `Choice = {span, side} \| {span, text}`, `agreedText` | `src/desk/compare.ts` | the one splice |
| `settledText(a, b, rule, items)` | `src/desk/settle.ts` | the agreed text and passages from texts and decisions already read; row 10's seed calls it |
| E5 `decision` / `line_settled` `detail` | `events` | `answer` (`a`, `b`, `text`, `neither`), `text`, `replacement_line`, and for Review `control`, `scan`, `sitting`, `served_at`, `seconds`, `delay` |
| `events_decision_person` | `0008` | one person's decisions by time |
| `/review` routes and states | `src/desk/review.tsx` | row 23's Work page links to `/review`; row 12 adds its flags beside it; row 18 its disputes |

## Findings of the reviews

**Draft (`04871cb`).** Astra (`gpt-6.2-astra`, high, account c, read-only): not ready, 6 blockers, 11 should-fix. Gemini Neon high: not run (its quota ran out mid-run, `RESOURCE_EXHAUSTED`); the draft had one external review. One fix round; its changes were reviewed only by the final-text review below.

| Astra row | Finding | Decision | Change |
| --- | --- | --- | --- |
| 1 | A POST can commit after the scan or a raw text is lost; Neither and Can't read stayed available without a scan | Partly accepted | The offer checks the scan's R2 metadata and shows Skip only on failure; the POST binds the scan fingerprint shown. Refused: R2 reads at every POST (objects are content-named and never deleted by code; a loss is rare and recoverable, and `settledPage` refuses the page) (D-5, D-8) |
| 2 | Owner check follows the current slots, not the pair shown | Accepted, then withdrawn after Fable S5 | The line id fixes the pair and no code changes a filled slot; the check was cut (D-4) |
| 3 | Scan route admitted holder-linked pages; cache header overridden by `session`; cache skips authorization | Accepted | `scan_use = 'shown'`, publishable text, `v` equal to the current fingerprint; `private, no-store` (D-2, D-5) |
| 4 | `fromB` items are not `Choice`s; `text` missing from the return | Accepted | `fromB` wrapped as side B; `text` returned (D-10) |
| 5 | Lines without spans had no recovery path | Partly accepted | Never offered; `settledPage` fails rather than publish A. Refused: recovery logic (no such line exists outside tests, row 09 D-1) (D-3, D-10) |
| 6 | The proposal tied the staging dossier to the private seed; P97's before-run check missing | Accepted | Dossier named only for sizes; seed steps run and recorded outside the repository; task 8.2 (proposal, tasks) |
| 7 | Batch errors are not all guard failures; receipt check only on one path; legacy callers expect throws | Accepted | Refusals only with `review`, rethrow when every guard holds; receipt checked on both paths; legacy throws kept (D-8) |
| 8 | Server-side answer allow-list; typed `[illegible]` and Can't read merged | Accepted | `bad_answer`; `control` stored (D-7, D-8) |
| 9 | Original given for a page held after settling | Accepted | `settledPage` requires `text_use = 'publish'` (D-10) |
| 10 | Passage ids after a dispute | Accepted | Left to row 18 in one line (D-10) |
| 11 | Row 10 sequencing and typed answers in the seed | Accepted | Row 10 built before this build (task 2.1); `pool.ts` edit and test (task 3.3). Row 10's `kind` question is row 10's |
| 12 | Unenforced ceilings in the cost estimate | Accepted | Claims removed; measurement with a backlog (D-3, Expected cost) |
| 13 | Budget miss must gate completion; scan transfer timing | Partly accepted | Scan transfer measured separately and zoom checked without scripts (task 6.4). Refused: a hard gate, since P21's rule in `comum-executoras.md` is that a worsened budget is reported with numbers and Fred decides |
| 14 | "Today" is not a sitting; elapsed and decision time mixed; invalid inputs | Accepted | Server-issued `sitting`, time to decide, validity window, missing observations counted (D-9) |
| 15 | `safeNext` with a line URL lands on `/` | Accepted | Any `/review…` path maps to `/review` (D-2) |
| 16 | Own-work state shown for other reasons; skip bound | Accepted | Own-work only when every readable open line is barred; neutral empty state otherwise; 20-skip bound stated (D-2, D-3) |
| 17 | Scenarios that cannot show their result; 17 not 16 | Accepted | Scenarios rewritten; Undo tested under a fake clock with a positive control, real browser by hand on staging (spec, tasks) |

**Final text (`e431655`).** Fable (read-only subagent): fix first, 1 blocker, 10 should-fix, 12 nits. Fixed in one commit, re-read by the writer; not reviewed again.

| Fable | Finding | Decision | Change |
| --- | --- | --- | --- |
| B1 | Serving the original scan departs from P21 ("at the size shown") without telling Fred | Accepted | Contradictions row and Question 8 (decided: original, measured) |
| S1 | Anyone signed in can settle; Fred not told | Accepted | Question 6, Risks, proposal |
| S2 | Refusal reasons have no carrier | Accepted | `refused=<reason>` and one notice per code (D-2) |
| S3 | `write` cannot tell a retry from a first write | Accepted | E5 read by id after every Review write; cost table (D-8) |
| S4 | `settledPage` not callable from row 10's Node seed | Accepted | Pure `settledText` shared by both (D-10, hand-off, task 3.3) |
| S5 | Comparison and slot guard unreachable | Accepted | Cut; the line id fixes the pair (D-4, D-8, spec) |
| S6 | `events_decision_item` not needed | Accepted | E5 through the `settling` ledger row; `0008` is one index (D-1, D-10) |
| S7 | Self-contradictions on cost, cache and lost objects | Accepted | Reworded (D-3, Expected cost, Risks) |
| S8 | Mockup differences missing (random A/B order, families after the choice, others) | Accepted | Contradictions rows (D-5) |
| S9 | Text validation refused tabs and long spans | Accepted | Up to 65,536 bytes, tabs kept (D-8) |
| S10 | The Undo test had no runner in CI | Accepted | `test/review-script.node-test.ts` in `npm test` (tasks) |
| Nits | Scan route path; `agents.txt` claim; hand-off fields; Undo copy; re-made choice timing; fixed clock; repeated `skip`; decision id format; offer retry bound; refusal order; start-page readout; cost note aggregates | Accepted | All applied |


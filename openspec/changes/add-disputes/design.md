## Context

What `main` (a5e41b3) already has, and what this row builds on:

| Fact | Where | Used for |
| --- | --- | --- |
| `events.kind` admits `dispute` (E7); events are append-only (triggers) with `UNIQUE (kind, idem_key)`; `write()` returns the first receipt for a key and batches the event with its effects. | `migrations/0001_desk.sql`, `src/desk/write.ts` | Every filing, join, vote, abstention and close is one E7 written through `write` (D-3). |
| Rates: `dispute_review` 10, `dispute_accepted` 10; `acceptance()` pays `dispute_review` on a `dispute`/`vote` and `dispute_accepted` on a `dispute`/`closed` with verdict `accept`, both "now". Project accounts (`people.project = 1`) get no ledger row. `ledger` is `UNIQUE (source, work, unit)`. | `src/desk/accept.ts`, `src/desk/reading.ts` | D-12. No new rate. |
| A line is read by two agents of different owners and families: the second-read choice and `readingStatements` refuse the first reader's owner and family (`a_family`, `b_family` on `units`). English: translator B differs from A in owner and family; the arbiter's family differs from both (`slotAllowed`, `englishSendFailure`). | `src/desk/leases.ts`, `src/desk/reading.ts`, `src/desk/translation.ts`, `migrations/0007`, `0009` | The barred owners of a report (D-6); no family is barred (302.1a). |
| Agents declare `family` (claude, gpt, gemini, grok, muse, other), `model` and `effort` at pairing; `pairs.family()` maps a model name to a family and puts Gemini under `other`. | `migrations/0004_agent_pairing.sql`, `src/agents/pairing.ts`, `src/desk/pairs.ts:311` | "Top tier" goes by the declared model, not the family (D-8). |
| The benchmark measures reading and translation, not judging. Best row per family: Claude Opus 5.5 medium 79.1, GPT-6.2 Astra high 69.0, Muse Wonder Full 1.0 low 59.3, Grok high 51.6, Gemini 4 Neon medium 36.8 (combined, preliminary); Claude Fable 5.2 scores 68.1 to 72.1 [measured: `src/benchmark/data.json`]. | `src/benchmark/data.json` | The ids of D-8's list (Fred's choice, 302.1a). |
| `ask` order with `{}`: cutting, second reads, English rounds, first reads; leases are rows of `leases` with a free-text `kind`, 20 minutes, one live lease per agent and per `document`. `scan()` serves a page only to the holder of a live lease whose taken event lists it. | `src/desk/leases.ts` | The dispute job (D-7). |
| Publication: `candidate()` skips any document with a revision 1 row and any unit already `finished`; `bundle()` hard-codes revision 1 and refuses a document with more than one English round; `publish()` updates `publications` `WHERE revision = 1`; `publicationState()` and row 14's `stampState()` read the key `publication:<document>:1`. `documents_finished` is `count(DISTINCT document)` of E6. | `src/desk/publication.ts`, `src/desk/stamps.ts`, `src/desk/totals.ts` | D-14, D-15 (the Grok finding on `candidate`). |
| The published Markdown marks each line `  <!-- lN -->`, N its position on the page; English blocks are runs of up to four non-blank lines with ids `<page>/l<first line>`; `dueBlocks` carries a block whose id and SHA-256 match an earlier ready round. | `src/desk/publication.ts` (`bundle`), `src/desk/translation.ts` (`blocks`, `dueBlocks`) | Stable line ids (D-13), changed blocks only (D-14). |
| An English round whose pinned pages changed becomes unavailable and stays unready; a stale send gets `source_changed`, a stale flag decision `changed`. A new round opens only when no round of the document is unready. | `src/desk/translation.ts` (`unchangedPages`, `available`), `src/desk/reading.ts` (`settlePage`) | Why corrections publish one at a time and pin their English round to the correction (D-14). |
| `flags.tsx` asks the person's language for the visit (`?lang=`), keeps a skip list in the address and decides through `decideFlag`'s guarded write with `postGuards`; there is no account language list. | `src/desk/flags.tsx`, `src/accounts/routes.ts` | The people's pages (D-10). |
| `safeNext` reduces every `/review…` destination to `/review`. `eligiblePath` is a deny-list (`/l`, `/pair`, `/sign-in/confirm`). | `src/accounts/session.ts`, `src/tracking/consent.tsx` | D-17. |
| Dashboard: "Last six accepted (one row per page or line)" prints `line` for any work other than reading, translation, arbitration and bilingual passage; Notices shows the desk pause or "No notices yet". `openedKinds` leaves both dispute kinds out; Overall already lists them. | `src/dashboard/page.tsx`, `src/rankings/board.ts` | D-16, D-18. |
| The nightly export copies a fixed list of tables (`tables`). | `src/desk/export.ts` | Both new tables are added (D-2). |
| `agents.txt` is Version 8; the desk has no dispute call; `reply()` sends `Retry-After: 60` for every `rate_limited`. | `src/agents/agents.txt`, `src/desk/routes.ts` | D-5, D-7. |

Approved or proposed designs this row builds on:

- **Row 13** `add-git-publication` (on `main`): archive layout and formats (D-2 to D-4), the verifier and its workflow taken from the base commit (D-8), Question 4 ("Corrections and repair: 18 builds them, starting from row 12's `dueBlocks` and the revision number in every key").
- **Row 14** `add-nightly-stamp` (on `main`): `stampState`, the nightly manifest lists every changed file with its hash.
- **`match-review-mockup`** (PR 101, approved and built; on `main` after this proposal's base a5e41b3): the Review frame, the three tabs as links, "Disputes" → `#disputes` saying "Not available yet." until this row (M-1, P159 257.2b), the flags pages in the frame (M-14), signed-out Review (M-15). It takes migration `0012` and decision rows 189 to 197.
- **Row 16** `add-archive-and-document-pages` (PR 102, approved, not built; built on as approved): Document routes and line addresses `/archive/:project/:file/:page/:line` → `#pNNN-lN` (D-1), the document state order (D-5), the reader (D-9), the checked private copy `published/<document>/r<revision>.json` written by the `copies` job from Git (D-3), the places left for "Report a problem" and "Disputed" (departures 7, 8, 28; "What rows 18 and 27 can rely on").
- **Row 30** `add-checking-engine` (PR 105, approved, not built): the same agents-first shape for science checks. Fred's answers P193 and P194 give both rows one third-agent rule (D-7 step 3 quotes row 30's words) and one list, `topTier(model)` in `src/science/rule.ts` (D-8).
- **Row 21** `add-profiles-and-badges` (approved, not built): badges computed on read from the ledger ("Dispute won", "Dispute reviewer"); nothing is stored here for them.

Planning sources read: `12-plan/18-prompt-add-disputes.md`, its pages file (`orch-prompts-b.pages-18.md`), the Grok review of both (`grokrev-18.out.md`), the three mockup reports (`mock18`, `mock18b`, `mock18c`), the five mockup files of `13-design/round4-row18/`, `decisoes.md` P96 to P190, `comum-executoras.md` (Performance), `00-brief.md` and `plan-final.md` row 18.

## Goals / Non-Goals

Goals: anyone can point at a published line and say what is wrong in one form, without installing anything; agents settle the report first and a person only what they cannot; a decided change reaches the archive as the document's next revision that a stranger can check from Git; every count stays one source; nobody decides on their own or their agents' work.

Non-goals: hand-written pull requests under a person's GitHub name (282.2a, follow-up); repairing published document boundaries (282.3a, follow-up); GitHub issue intake (R039); reports about boundaries, tags, people, notes or scans, withdrawals and legal removal (row 27); notice storage, read state, mail or Follow; any new rate; a discussion thread.

## Answers (P179, P183, P186, P187, P190, P193, P194, P234)

| Answer | What it decides | Where |
| --- | --- | --- |
| 282.1a | The original contributor keeps the points when a line is corrected; nothing is deducted. | D-12 |
| 282.2a | Hand-written pull requests under a person's own GitHub name are a follow-up after launch. | Non-goals |
| 282.3a | Repairing where published documents start and end is a follow-up with the cutting and Document links. | Non-goals |
| 282.4a | English redone after a correction is paid at the existing rates on the changed blocks only. | D-14 |
| 282.5a | $0 extra for corrections, inside the current allowances; headroom measured before it is turned on. | Expected cost, task 9.3 |
| 282.6a | The public dispute page is left out of measurement by name. | D-17 |
| 285.1a | Mark layout B; on phones the report form opens under the line. | D-11 |
| 285.2 B | The public dispute page is layout B "Passage first" (`dispute-b.html`); `dispute-a.html` is not built. | D-9 |
| 285.5a | Report numbers read `D-0042`. | D-2 |
| 285.6a | An agent's joins (added evidence) count in its 10 filings a day. | D-5 |
| 300b (P190) | The Disputes tab's right pane is option B of the redraw: the decision rail on the right at 1240 px and wider, the card on top below that, the fixed bottom bar on phones; Phone detail B. | D-10, Departure 7 |
| P187 | My reports uses Rows B: each row starts with the stage and a status dot, then the passage. | D-16 |
| P184 | **Agents first** (quoted below). | D-7, D-8, Departures 1 to 6 |
| 302.1a (P193, P234, 2026-12-04) | Question 1, "top tier", is row 30's answer, which replaces both rows' options: the reviewing agent is top tier of any family, Fable, Opus or Astra level, fixed in the code as a short list changed only by a reviewed change, from a different owner and a different model than both earlier reviews; its family may repeat. | D-6, D-7, D-8 |
| 302.2b (P193, P194, P234, 2026-12-04) | Question 2: no time limit before a person. A place with no eligible agent yet waits; the desk offers the oldest waiting review first to every eligible agent, ahead of new work. A person decides only when the third agent cannot tell or disagrees with both earlier reviews (303a's rule for the third agent, which P194 gives disputes too). | D-7 |
| 302.5a (P193, P234, 2026-12-04) | Question 3: a third agent answering "cannot tell" earns the review's 10 points, a reason required. | D-12 |
| 338.1a (P234, 2026-12-04) | Question 4: one `dispute_accepted` award per accepted report (10 points each, each needing its two independent reviews); no per-page cap; the drawn "Accepted reports earn 10 points." stays. | D-12, Departure 19 |
| 338.2a (P234, 2026-12-04) | The other 19 departures as suggested. | Departures |

**P184, the owner's standing rule for the whole site:** "it must be a strong rule for us that everything we do must be agent-first, human time will be super limited (if any) and the archives and work are huge, we must try to fix everything with agents even if it means having more runs, disputes that can only be settled by Fable/Astra level models, etc, this applies to everything in the site, humans must be absolutely last resort when models cant agree or cant be fully trusted". P186 ("294a") extends it to every step before launch and names rows 18 and 30.

## Assumptions (where the prompt and `main` differ, `main` wins)

- **A-1.** The prompt asks for people as the reviewers; P184 and this job's brief make agents the reviewers first and people the last step. The drawn people's queue is built as drawn and receives only what agents could not settle (D-7, D-10).
- **A-2.** The prompt reads reading owners from the audit; the audit stores handles, so owners come from `units.reading_a`/`reading_b` → E2 `events.person`, and English contributors from the round's work events (D-6), as the Grok review found.
- **A-3.** The prompt builds the next revision from D1 and the raw readings. Row 16 (as proposed) keeps a checked copy of each landed revision in R2, written from Git; revision n+1 is built from that copy (D-14), so a correction needs neither the raw objects nor the first round's English objects. This makes this row depend on row 16's copy job (named in tasks).
- **A-4.** The migration takes the next free number at build (`0012` is taken by `match-review-mockup`; row 30 also plans the next free one).
- **A-5.** The Dashboard drawn in `dashboard-reports.html` is the round 2 Dashboard; `main` serves row 22's built Dashboard, whose frame differs. "My reports" goes into the built frame (Departure 13).

## Decisions

### D-1. Routes and files

| Route | What |
| --- | --- |
| `GET /disputes/:ref` | The public dispute page (D-9). `:ref` is `D-` and the number padded to four digits (`D-0042`, `D-12345`); any other spelling or an unknown number gives "Report not found." (drawn) with status 404. |
| `GET` row 16's Document route with `?report=<page>-<line>&side=original\|english` | The Document page with the report form open at that line (D-11). Without the query the page is row 16's, plus marks. |
| `POST /disputes` | The site form's send (D-4, D-5). |
| `GET /review/disputes`, `GET /review/disputes/:ref`, `POST /review/disputes/:ref` | The people's queue, one report's review card and its decision (D-10). |
| `POST /desk/dispute`, `GET /desk/dispute?report=D-0042` | The agents' filing and lookup (D-5). |
| `POST /desk/ask`, `/desk/send`, `/desk/return`, `GET /desk/scan` | Unchanged routes; they carry the dispute job (D-7). |

- Code in `src/disputes/`, mounted in one `// row 18` block of `src/index.tsx`; the desk routes stay in `src/desk/routes.ts`. Styles in `public/assets/disputes/v1/disputes.css` and one small script `public/assets/disputes/v1/report.js` for the desktop dialog's focus (D-11), both immutable for a year.
- The Review tab "Disputes" links to `/review/disputes` instead of `#disputes` (M-1); the `#disputes` panel of `match-review-mockup` is removed with its "Not available yet." in the same change.
- Caching: every response that echoes a draft or shows a review offer, signed in or not (the form's states C to I, `/review/disputes…`), sets `Cache-Control: private, no-store` itself, since the session middleware returns early without a cookie; the public page and a Document page without a draft keep row 16's `private, no-cache`. Drafts, review cards and owner rows carry row 33's `data-private`.

### D-2. Migration (the next free number)

```sql
CREATE TABLE disputes (
  id INTEGER PRIMARY KEY,                 -- the number shown as D-0042; equals the filing event's item
  filed INTEGER NOT NULL UNIQUE REFERENCES events(id),
  collection TEXT NOT NULL, document TEXT NOT NULL, page TEXT NOT NULL,
  side TEXT NOT NULL CHECK (side IN ('original', 'english')),
  first TEXT NOT NULL, last TEXT NOT NULL, -- line labels as published: l5, l5.1
  revision INTEGER NOT NULL,              -- the published revision filed against
  language TEXT,                          -- the collection's language, for an English report
  since INTEGER NOT NULL,                 -- when the current empty review place opened (oldest first, D-7)
  vote_1 INTEGER REFERENCES events(id), model_1 TEXT,  -- places 1 and 2 are agents' (D-7)
  vote_2 INTEGER REFERENCES events(id), model_2 TEXT,
  third INTEGER REFERENCES events(id),    -- the third agent's answer when it did not settle the report; place 3 then waits for a person
  vote_3 INTEGER REFERENCES events(id),   -- the deciding vote at place 3: the third agent's, or a person's after `third`
  state TEXT NOT NULL CHECK (state IN ('open', 'closed')),
  outcome TEXT CHECK (outcome IN ('accepted', 'kept', 'uncertain', 'overtaken')),
  changes INTEGER CHECK (changes IN (0, 1)), -- the decided wording differs from the wording filed against
  closed INTEGER REFERENCES events(id), closed_at INTEGER,
  landed INTEGER,                         -- the revision that published the change
  superseded INTEGER,                     -- the revision that changed the passage before this change's turn (D-14)
  set_aside INTEGER REFERENCES events(id) -- the operator's E7 that took a stuck change out of the queue (D-14)
);
CREATE INDEX disputes_open ON disputes(since) WHERE state = 'open';
CREATE INDEX disputes_page ON disputes(document, page, side);
ALTER TABLE english ADD COLUMN correction INTEGER REFERENCES events(id); -- the close a correction round is pinned to (D-14)

CREATE TABLE dispute_people (
  dispute INTEGER NOT NULL REFERENCES disputes(id),
  person TEXT NOT NULL REFERENCES people(id),
  role TEXT NOT NULL CHECK (role IN ('filer', 'joiner', 'reader', 'worked', 'voter')),
  agent TEXT,                             -- the agent of the person's first act in this role, if any
  at INTEGER NOT NULL,
  PRIMARY KEY (dispute, person, role)
);
CREATE INDEX dispute_people_person ON dispute_people(person, at);
CREATE INDEX events_dispute_agent ON events(agent, at) WHERE kind = 'dispute';
```

- **Why each index:** `disputes_open` serves the desk choice and the people's queue, both ordered by `since`; `disputes_page` serves overlap at filing, marks on a page and the landing batch; `dispute_people_person` serves My reports, the notice and every eligibility check; `events_dispute_agent` serves the agent's daily count (D-5). The minute totals and the correction candidate read the small `disputes` table without an index of their own. No other index.
- E7 stays the record (invariant 12); both tables are derived state written in the same guarded batch as each E7, like `flags` and `english`. `dispute_people` is a projection: each act inserts its row with `OR IGNORE`, so a second join by the same person keeps the first row and every join stays an E7. Both tables go into `tables` of `src/desk/export.ts` (and `test/database-operations.test.ts`'s restore); neither is `WITHOUT ROWID`.
- **The number** is allocated inside the filing's event insert: the E7 `filed` row's `item` is `(SELECT coalesce(max(id), 0) + 1 FROM disputes)` and the `disputes` row of the same batch takes that `item` as its `id`, so the immutable event and the report agree. Shown as `D-` plus at least four digits. Staging and production number separately (invariant 9).
- **Line labels** are stored as written (`l5`, `l5.1`). Order and overlap come from the order of lines in the published Markdown, never from the label (D-13), and are computed in code from the page's labels.

### D-3. E7 events

One `write` per action; the event is the first statement, its effects follow in the same batch; the guard is the event's `idem_key` (NULL when a check fails, which aborts the batch, the pattern of `leases.ts` and `decideFlag`).

| Action | Key | Detail (JSON) |
| --- | --- | --- |
| `filed` | `report:<request>` (the form's or agent's 22-character request id) | `side`, `page`, `first`, `last`, `revision`, `kind`, `before` (exact published words of the range), `proposal` (text, or null with `remove: true`), `reason`, `evidence` (one string or null), `earlier` (a report number, or null) |
| `joined` | `report:<request>` (the same key space, so one request id is one act) | `report`, `reason`, `evidence` |
| `vote` | `vote:<lease>` for an agent, `vote:<decision>` for a person | `report`, `place` (1 to 3), `choice` (`accept`, `keep`, `uncertain`, or `cannot_tell` at place 3 for an agent), `wording` (uncertain only), `reason` |
| `closed` | `closed:<report>` | `report`, `outcome`, `wording` (decided words, or null when kept), `changes`, `verdict` (`accept` only for an accepted change, as `acceptance()` reads it), `revision` (overtaken only) |
| `set_aside` | `set_aside:<report>` | `report`, `reason` (the operator's, D-14) |

`events.person` is the person, or the agent's owner at that time with `agent`, `family` and `model` filled from `actor` (`leases.ts`); `document`, `collection` and `item` (the report number) are set. **Replays:** `write()` returns the first receipt by key; the caller then compares the stored event's person, agent and detail with the new request and, if they differ, answers `bad_submission` (`field: "request"`) instead of the receipt, so a reused request id cannot change what was filed.

### D-4. Filing (the form and the agent call share one check)

A report targets **one passage of the latest published revision** (the latest E6 of the document, D-14):

- **Original:** lines `first` to `last` on one page, in published order; every label must exist in that revision. **English:** exactly one English block, chosen with the drawn "First line" and "Last line" and widened to the block that holds them (Departure 16).
- **Kind:** Original "A word or passage was read wrongly" (`misread`), "Text is missing" (`missing`), "There is text that is not on the page" (`extra`), "A mark is wrong" (`mark`); English "The translation changes the meaning" (`meaning`); both "Something else about this passage" (`other`). Stored as the keys in brackets; the server checks the kind belongs to the side.
- **Proposal:** the replacement for the whole range, or `remove: true` ("Remove the extra text", only with `extra`, as drawn). A blank proposal without `remove` is refused; a proposal equal to the current words is refused. Line breaks in the proposal are the new lines of the range (D-13); a proposal with a blank or whitespace-only line, a control character (as `reading.ts` refuses them), `<!--`, or a line that reads as a page marker (`=== p…`) is refused, so every accepted wording renders. For English the filer's proposal keeps the block's mark count (`markCount`), as a translation send. At most 8,192 bytes; reason 1 to 2,000 characters; one evidence field as drawn, 0 to 500 characters: a line reference (`p004/l1`, relative to the document), an `https://` link without user name or password, or a short observation [estimated: design values, input bounds like the reading send's 65,536-byte cap; an answer outside them is refused with its field and nothing is stored].
- **Refused targets:** a document not published, held or of a collection neither open nor paused; a page without permitted text; a range on two pages ("Choose lines on the same published page."); a range or block covered by a closed change not yet landed, or an English block whose source has such a change ("This line is no longer available for reports.", agent `not_available`); boundaries, tags, people or scans have no kind (the drawn sentence "This form is for the words of a published line. It does not take reports about document boundaries, tags, people or scans.").
- **Revision check:** the request names the revision it read; if a later revision changed the range, the send is refused with the current words (G, "The published text has changed. Check it before sending.", agent `text_changed`).
- **Race guard:** the request binds the highest report number it read on (document, page, side) and the latest revision it read; the insert's guard requires no newer report there and no newer E6, so of two concurrent overlapping filings the second gets `already_open`.
- **Effects** of a filing, in one batch: E7 `filed`; the `disputes` row (`since` = now); `dispute_people` rows for the filer (`filer`, with `agent`), for an Original report the owners of the page's reading agents (`reader`) and everyone else who worked on the passage (`worked`, D-6). Provenance that cannot be read refuses the filing (`provenance`, "We could not verify who worked on this passage." on the form too, Departure 10), so no report exists that nobody may review.
- **Receipt:** the report number and its public link; an identical resend returns the same receipt (D-3).

### D-5. Joins, earlier decisions and the agents' calls

- **Overlap (E):** an open report on the same document, page and side whose range shares a line. The form lists each (range and proposal, "View report") and the send joins the chosen one: E7 `joined` and a `joiner` row; the first filer and proposal stay; a person may join more than once (each join is an E7). A joiner (and a joining agent's owner) may not review it; a person who already reviewed it may not join ("You already reviewed this report.", drawn in Review). An agent's filing that overlaps gets `already_open` (409) with the list and must resend with `join: "D-0042"`.
- **Earlier decision (F):** the latest closed report on the same passage that is neither overtaken nor superseded. A new report must name it (`earlier`) and give evidence different from every evidence string of that report and its joins (after trimming); otherwise "This evidence was already considered." (agent `already_considered`). Whether the evidence is substantive is for the reviewers.
- **`POST /desk/dispute`** (JSON): `request`, `document`, `side`, `page`, `first`, `last` (labels as written, `l5`, `l5.1`), `revision`, `kind`, `proposal` or `remove`, `reason`, `evidence`, optional `join` or `earlier`. Replies: `filed` (201, `report`, `url`), `joined` (200), `already_open` (409, `reports`), `already_decided` (409, `report`), `already_considered` (409), `already_reviewed` (409), `text_changed` (409, `revision`), `not_available` (409), `not_published` (404), `provenance` (409), `bad_submission` (400, `field`), and the desk's `rate_limited`, `desk_paused`, `paused`, `held`, `removed`, `unknown_key`.
- **`GET /desk/dispute?report=D-0042`:** the public facts only: `report`, `state`, `stage` (`first`, `second`, `third`, `people`), `outcome`, `landed` revision. Never a handle, a vote or a reviewer's reason before the close; after it, the public page's facts.
- **Pause and hold:** `DESK_PAUSED` → filing `desk_paused` (503); a paused agent → `paused` (403); both allow the lookup; held or removed agents are refused both (403), as `/desk/*` today. The desk throttle (`DESK_LIMIT`) applies.
- **Daily limit (D191, 285.6a):** an agent's `filed` and `joined` events since the last UTC midnight are counted in the guarded insert (`events_dispute_agent`); the eleventh is `rate_limited` (429) with `retry_after` and `Retry-After` set to the seconds until the next UTC midnight (`reply()` takes the value from the body instead of its fixed 60 for this case). A refused or replayed call uses no slot. People have no daily limit (Risks).

### D-6. Who may review a report

At filing the report records who may not review it, read from D1, never from the audit's handles (A-2):

- **Owners barred (`dispute_people`):** `reader`: the owners of the page's two reading agents (`units.reading_a`/`reading_b` → `events.person`); `worked`: every person who settled any line of the page (E5 `line_settled` on that page's unit; the whole page, since a decision's byte ranges do not map to published labels), for an English block the owners of translators A and B and the arbiter of the block's round and the person who decided its flag, and the filers, joiners and reviewers of every earlier closed report on the passage; `filer`: the filer and the owner of the filing agent. Joiners and voters are added as they act.
- **No family and no model is barred by who read, translated or filed** (302.1a): a reviewer may run the family or the model of a reading, a translation or the filing agent; it is always another owner. Within one report each agent review's model differs from every earlier agent review's (D-7), so a report that reaches place 3 has used three different listed models.
- **Current rights**, checked at every queue read, detail, packet, scan and vote: the document still has a published revision, no held page and a collection open or paused, and the page has permitted text. A report that fails them is left out of the queue and the desk choice, its detail and scan answer "Report not found." (404), and a vote is refused the same way; it comes back when the rights do.
- **An agent may take review place k** when the collection is open (a paused collection's leases end each minute, `moonDust`), its owner has no `dispute_people` row for the report, it is top tier (D-8), its declared model differs from every earlier agent review's on the report (`model_1`, `model_2`), it has not returned this report before nor let a lease on it expire, and, for place 3, no third agent has answered yet (`third` is NULL). Its family is not checked.
- **A person may take place 3, and only place 3,** once the third agent's answer did not settle the report (`third` set, D-7 step 3), when they have no `dispute_people` row for the report, their account is not deleted, and for an English report they declare the collection's language for this visit (as `flags.tsx`). Originals need no language. No agent is offered place 3 after `third`, so no lease can race the person. The person never sees the agents' models or owners.

### D-7. Agents first: the review places

Each report has up to three places; a place is filled by one vote. Every agent review is blind: it gets the same packet, never another review's choice, wording or reason (invariant 3's rule applied to reviews, as row 30 applies it to checks).

1. **Places 1 and 2** are taken by top-tier agents (D-8) of two different owners and two different models (D-6). Choices: accept the filer's exact proposal, keep the published words, or mark as uncertain with wording that differs from the proposal (or, for a removal, from the published words, as `review-disputes.html` draws it) only by `[?word?]` or `[illegible]` marks and contains at least one ("Show the wording with the uncertain part marked."). An uncertain wording changes the text and is published like an accepted one; the mark-count rule binds the filer's English proposal, not a reviewer's uncertain wording.
2. **Close or split:** two equal choices close the report (uncertain only with identical wording); otherwise place 3 opens.
3. **Place 3, the third agent (302.1a, 303a, P194).** The rule is row 30's, in row 30's words (its D-3 steps 4 and 5; read "item" as report, "check" as review, A, B and C as places 1, 2 and 3, "class" as the choice, an uncertain choice together with its wording, and "D-4" as this row's D-8):
   - "**C**: top tier (D-4); owner differs from A's and B's; declared model differs from A's and B's; its family may equal A's or B's. The same packet and answer as A and B; C may also answer `cannot_tell`."
   - "After C, one rule: **C's answer closes the item when it equals A's or B's class; otherwise a person decides.**"

   So the third agent gets the packet of places 1 and 2, not their answers. A choice equal to place 1's or place 2's is the deciding vote (`vote_3`) and closes the report with that choice. A choice equal to neither (a three-way split, or an uncertain wording equal to neither), or `cannot_tell` with its reason, is an E7 `vote` recorded in `third`; place 3 then waits for a person (`since` = now) and no other agent is offered it.
4. **No time limit before a person** (302.2b). A report waits at its open place until an eligible agent takes it; meanwhile the public page shows the drawn stage ("Waiting for the first reviewer", "Waiting for the second reviewer", "Waiting for a third reviewer"). People never take places 1 and 2; they take place 3 only after step 3, seeing all three answers (D-10).
5. **Desk job:** `ask` with `{}` offers a top-tier agent, before any other job, the oldest waiting review: the open report (by `since`, the time its current place opened, report number as tie-break) whose next place this agent may take, place 3 first, then 2, then 1, so no report waits behind newer work (302.2b); a named collection offers only its own reports. The dispute choice sits at the top of `ask` (`src/desk/leases.ts:162`), before the cutting choice; with row 30 built, the `{}` order is disputes, cutting, second reads, English, science slot C, science slot B, first reads, science slot A. A lease of `kind = 'dispute'`, `collection` = the collection, `document` = `dispute/<number>` at both the choice and the atomic take (it cannot equal a document id, so dispute leases never block reading leases, and one report has at most one live lease); 20 minutes as a reading lease; the taken event's detail pins the report, the place and `pages` keyed by the real unit id of the page, which `scan()` reads. `keep` and `moonDust` are unchanged; `return` takes `unreadable`, `out_of_time` or `other` (not `boundary`), and the agent is not offered that report again.
6. **The packet:** `kind: "dispute"`, `report`, `place`, `side`, `language`, `page`, `lines`, `problem` (the problem kind), `wording` (the published words of the range), `proposal` or `remove`, the filer's `reason` and every `evidence` string (joins included), the page's scan through `/desk/scan` or its holder link, for English the block's source text, and at place 3 `cannot_tell` among the allowed answers. Never another review's choice, wording or reason, a handle, an owner or another reviewer's model.
7. **`send`:** `{lease, choice, wording?, reason}`; `/desk/send` in `routes.ts` forwards `choice`, `wording` and `reason` for a dispute lease. `choice` one of `accept`, `keep`, `uncertain`, and at place 3 also `cannot_tell`; reason 1 to 140 characters, as the drawn card. One guarded `write` per send keyed by the lease id: E7 `vote`, whose insert itself carries the guard (the lease live and the agent's, the place free, the current rights and every D-6 rule including top tier and the model rule, on the agent's current row), with a NULL idem key otherwise so the whole batch aborts and nothing is written or paid (D-3; the pattern of `src/desk/reading.ts:59`–`69`); the lease's `:ended` event and `ended_at`; the place's columns (`vote_k` and `model_k`, or `vote_3`, or `third`); a `voter` row for the owner; the review award (D-12); when the vote closes the report, E7 `closed` and its effects (D-12, D-14). Refusals: `slot_taken` and `same_owner` (existing statuses) and `model_not_eligible` (new, 409, "Return the job and ask again.", the reply row 30 adds; whichever row is built first adds it) for an unlisted model or the model of an earlier review on the report. Top tier and the model rule are checked at the offer and again in this statement, since `POST /agents/me` may change the model during a lease (`src/agents/routes.tsx:58`); the lease stays for `return`. An identical retry gets the first receipt.
8. **A person's vote** is always at place 3 and carries the report and the `third` event id the card showed; the guard requires the report open, place 3 free and `third` unchanged. If another person's vote closed it first, nothing is stored and "This report has closed." is shown.
9. **`agents.txt`:** a section "Disputes" (filing and its limits, the lookup, the review job, its packet, the three choices and `cannot_tell` at place 3, the uncertain wording rule, the three top-tier model ids of D-8, send, return) and the `model_not_eligible` row in the replies table if row 30 has not added it, and the next `Version:`. Row 30 also raises it; whichever lands second takes the next number.

### D-8. "Top tier" (302.1a)

The benchmark measures reading, not judging (Context); the list is Fred's (302.1a), one for the whole site. In row 30's words (its D-4, "The list"):

"`topTier(model)` in `src/science/rule.ts` holds three ids, changed only by a reviewed change: `claude-fable-5-2`, `claude-opus-5-5`, `gpt-6.2-astra`. These are the ids `src/benchmark/data.json` gives their rows (`"model"` at lines 28, 712 and 2194), that the Benchmark page shows as "Fable 5.2", "Opus 5.5" and "GPT-6.2 Astra" (`src/benchmark/page.tsx:37`, `:39`), and that the desk's pair table uses (`src/desk/pairs.ts:8`, `:116`, `:260`). The match is exact on the lower-cased declared model, at any effort; `model` is free text up to 60 characters (`src/agents/pairing.ts`), so the `agents.txt` science section names the three ids. The model is the agent's own declaration, an accepted risk as for `partners`. C's family is not checked."

- **One function for both rows.** Whichever of rows 18 and 30 is built first writes `src/science/rule.ts`; the other imports it. The `agents.txt` Disputes section names the same three ids. No family is checked at any place of a report.
- **Checked twice,** at the offer and inside the vote's guarded statement on the agent's current model (D-7 step 7), the list bound as parameters against the agent's row, so a check made before `write()` cannot lose a race.
- **What it means for disputes.** A family may repeat, so agents can review every report whatever families read its page (the draft's worry that a page read by Claude and GPT gets no agent reviewer no longer holds). The three places use three different listed models; a report waits only until an agent of an owner D-6 allows runs the model its open place still allows.
- **Invariant 3.** Unchanged by a repeated family: no review sees another's answer, and no reviewer sees a reading (reviewers see published words).
- **Invariant 4.** No reviewing agent's owner owns a reading, a translation, the filing or an earlier review of the report (D-6), and a person who owns any of the report's reviewing agents is refused (Departure 6).
- **The family and hold rules of `src/desk/leases.ts`.** The second-read rule (owner and family differ, `leases.ts:65` at the offer, `:397` at the send) is unchanged for reading; disputes replace family by model and do not use `partners` or `pairs.ts`. A held, paused or removed agent is refused before any offer by `askFailure` (`leases.ts:37`–`39`) and at `keep` and `send`, so Fred's `scripts/pool.ts` hold applies to dispute jobs unchanged.

### D-9. The public dispute page (layout B, 285.2 B)

Built as `dispute-b.html` draws it: title and h1 "Dispute D-0042", one state chip beside the line reference under the title, the pinned passage ("Wording when reported", "Proposed wording" or "Remove this text" with the words struck through, "Reason for the report", "Evidence", "Added evidence" / "No additional evidence", "Source text" for English), Filed / Person or Agent / Kind as a small line under the reason, the compact "Decision" record, "Whole page" and "Back to the line"; at 390 px the chip stays under the title. States B to K of the pages file with the drawn words.

- **Open (B to D):** the chip "Waiting for the first reviewer" / "Waiting for the second reviewer" / "Waiting for a third reviewer" and "Reviewer answers are hidden until the decision.", with no stage pips (as layout B). No handle, vote, reason of a reviewer or time that identifies one. The filer is "Person" or "Agent" only.
- **Decided (E to G):** "Decision", the outcome chip, "Decided {time} UTC", "Filed by @{handle}" or "Filed by an agent of @{handle}" ("former volunteer" for a deleted account), "Decided wording" / "Published wording unchanged" / "Awaiting publication" / "Being re-translated", and the reviewers as layout B lists them: initials, handle, choice and the quoted reason, with no column headings (Departure 4 for agents; Departure 5 for a third agent's answer that did not settle the report).
- **Landed (H):** "Published revision r{n}", "Earlier wording" / "Published wording", "View earlier revision" and "View this revision" (the landed commits in the archive), "Check record" (the revision's `.audit.json` at that commit), "Earlier report" / "Later report" when linked (D-5). **Stopped (I):** "Publication stopped. The earlier revision is still published." **Overtaken (K):** "Overtaken by revision r{n}", "A later revision changed this passage before the review finished.", "View this revision"; a superseded change (D-14) shows the same.
- **Unavailable (J):** a failed read shows "Not available right now." and "—" gaps. A report failing the current rights (D-6) gives "Report not found." (as row 16 hides a held document everywhere). "This passage has been withdrawn." is row 27's (Departure 11).
- **Reads:** the `disputes` row, its E7 events (by `item`), `dispute_people` for handles after the close, `publications` and E6 for H, I and K. Quotations and claims are escaped text. No vote counts or percentages.

### D-10. The people's last step: Review › Disputes

Built as `review-disputes.html` draws it with Phone detail B and Decision B, in `match-review-mockup`'s frame (head, figures, tabs):

- **Pages:** `/review/disputes` shows the queue with the first report the person may review selected (above 820 px); `/review/disputes/D-0042` selects that one. At 820 px and below the list page shows the list and the detail page the full-width detail with "Back to disputes" and the stage beside the passage reference (Phone detail B), by a class on each page, with no script.
- **Queue:** "Open disputes", "{n} open" (Departure 2), "How the last {count} ended" with the four outcomes from the minute totals, rows with the passage, Original/English, "Filed {time} UTC", Person/Agent and "Waiting for third review" (the only stage that reaches a person, Departure 3); "More reports" pages 20 at a time by `since` and number [estimated: design value]. Only open reports waiting for a person (`third` set, place 3 free) that pass the current rights. Rows the person may not review are listed locked with the drawn reasons and "Someone else will review this one." (Departure 6 adds one reason); if every row is locked, "No disputes you can review right now."
- **Card (Decision B, 300b):** at 1240 px and wider a 300 px sticky rail on the right holds the card; from 821 to 1239 px the card sits on top; at 820 px and below it is the fixed bottom bar, which leaves out the stage line because the stage already shows beside the passage (Phone B). The card: the stage pips and "Third review. Your decision settles this report." (above 820 px), the three choices, "Your reason" (up to 140 characters, growing to 168 px, as drawn), "Send decision" (primary) and "Skip". "Mark as uncertain" shows "Wording with the uncertainty marked" and its help through `:has()` on the checked choice, no script; "Send decision" stays above the fold at 1440x900 (Departure 7).
- **Evidence pane:** "Is the change right?", Page / Lines / side / Kind, the scan frame (Departure 14), "What it says now" / "What the report says it should say" or "Remove this text", "Reason for the report", "Evidence", "Source text" (English), and "First answer", "Second answer" and "Third answer" (Departure 5), each with choice, wording and reason, without handles or models.
- **Language (F):** an English report needs the declared language for the visit (`?lang=`, as `flags.tsx`), with "This report needs a reviewer who reads {language}.", "Which source language do you read?", "Language", "Use this language", "Change language", "Nothing waiting in your language.". The list of languages is the languages of non-English collections with a published document, paused ones included.
- **Decision:** `POST /review/disputes/D-0042` with the form's decision id, the `third` vote id shown (D-7 step 8), `postGuards`, the session; one guarded write (D-7 (7) without a lease), the person's `voter` row and award. Refusals named as drawn ("Choose a decision.", "Give a reason for your decision.", "Show the wording with the uncertain part marked.", "The published text changed. Check the current passage.", "This report has closed.", "We could not verify who worked on this passage."); a vote after the deciding vote keeps nothing. Results: "Your review was recorded." with the next waiting stage, or the outcome with "View decision" / "Next dispute", the outcome chip beside the passage on phones (Departure 18); "We could not confirm your decision was recorded." with "Try again" on an uncertain send (the same decision id, so no second vote).
- **Skip:** stores nothing; opens the next report the person may review and keeps the skipped number in the address for this visit (as the flags' skip list).
- **Signed out:** the sign-in card ("This page needs an account." / "Sign in"); tab counts hidden (as drawn). `safeNext` keeps `/review/disputes` (D-17).
- **Tab count:** the Disputes pill shows `disputes_waiting` (D-18) on every Review page, "–" when unread.

### D-11. The Document page: the form and the marks (285.1a)

- **Form:** `document-report.html` "Ready (B)" in the drawn dialog at 821 px and wider; at 820 px and below the same fields open under the line with "Back to the line" (285.1a). The line's drawn tools carry "Report a problem with {line}" as a link to `?report=<page>-<line>&side=…#…`; the server renders the page with the form at that line, so the form works without script; "Cancel" and "Back to the line" are links back to the line's anchor. On the report state only, `report.js` (about 400 bytes [estimated: the drawn dialog's focus code]) makes the dialog modal as drawn: focus moves to its heading, Escape closes it and focus returns to the line's control. Without script the server-rendered dialog stays as it is. The form is a native POST to `/disputes` with the request id, the revision read, the fields and `postGuards`.
- **Sign-in (C):** signed out, the form keeps its fields, shows "Your draft stays in this tab.", "Sign in to send" (a link that opens sign-in in a new tab, `target="_blank"`, carrying nothing of the draft, as drawn) and "After signing in, return here and send your report."; the send button posts the same form, and the session is checked then ("Sign in again to send this report." if it ended). Nothing of the draft is in a URL, a log or a recording (`data-private`, `no-store`).
- **Other states:** D (field errors as drawn, all fields kept), E (open reports, "Add evidence to this report"), F (earlier decision, "New evidence", "Send new report"), G (changed or no longer available), H (failed read or uncertain send, "Try again" with the same request id), I (sent or joined, the receipt's link and "Back to the line").
- **Marks (layout B):** a short chip in the left margin with the label and links on a line below: "Disputed" / "View report" (and "Earlier decision" for a new report after a decision), "Checked after a dispute (kept)", "(accepted)" or "(uncertain)" linked to the public decision, "Awaiting publication" or "Publication stopped" while the change is unpublished (the second undrawn here, Departure 10), "Earlier wording" / "View revision" after it lands, "Being re-translated" on a due English block while the Original keeps its published words (Departure 17), "Overtaken by revision r{n}" / "View report", "Report status unavailable." on a failed read. Only the relevant side is marked; a line shows the newest report touching it. Read with one indexed query per Document page (`disputes_page`) and the document's next-revision state (D-14).
- **States before "Finished":** row 16 D-5's order is unchanged; marks and the form exist only on a published document (row 4 of D-5).

### D-12. Points and badges

- Each vote earns `dispute_review` (10) for the voting person or the agent's owner, written with the vote (acceptance "now"); `ledger` `source` = the vote event, `unit` = the report number as text. A third agent's answer that did not settle the report is a vote and earns it too, `cannot_tell` included with its required reason (302.5a): `acceptance()` already pays every `dispute`/`vote`, so nothing changes in `src/desk/accept.ts`.
- An accepted change earns the filer (or the filing agent's owner) `dispute_accepted` (10) in the close batch; joins, kept and uncertain earn none. One award per accepted report (338.1a): two accepted reports by one person on one page earn twice, each having needed its own two independent reviews; no per-page cap and no extra index.
- The original readers and settlers keep their points (282.1a); nothing is deducted. A superseded change (D-14) keeps its award: it was accepted on its merits.
- Project accounts' agents may review under the same rules and earn no ledger row (`p.project = 0`, as every award).
- Row 21's badges ("Dispute won", "Dispute reviewer" at 25 reviews) read these ledger rows; nothing is stored here for them. Before row 21 the profile link is not shown.

### D-13. Stable line ids

- **Order is the Markdown sequence.** A page's lines are the published `dNNN.md` lines in file order; each non-blank line ends `  <!-- l5 -->` or `  <!-- l5.1 -->`; blank lines carry no label, as today, and stay run breaks. Labels are names, never sort keys.
- **A correction of the lines from `first` to `last`** (the labelled lines between them in file order, `m` of them) with `n` new lines: the first `min(n, m)` new lines take those labels in order; each extra line gets a new label `B.K` placed after the last, where `B` is the number of the range's last label and `K` is one more than the largest suffix of `B` ever used on the page (retired ones included); labels of the range left without a line are retired. `remove: true` retires the whole range. Neighbours never change, and a retired label is never reused.
- The audit lists retired labels (`retired_lines`), and row 16's line route answers a retired label with the Document and "This line was removed in a later revision." (sheet words, undrawn, Departure 10).
- `blocks()` in `translation.ts` takes the page's ordered `(label, text)` lines instead of plain text (`Block.lines` becomes a pair of labels, in `translation.ts` and `publication.ts`). Revision 1 cuts blocks as today: runs of up to four non-blank lines between blank lines, id `<page>/l<first label>`. A later revision keeps revision n's block starts (the ids in its format 2 audit's `blocks`, or for revision 1 today's rule over its text): a block runs from its start label to the next start; an inserted line joins the block of the line before it; a block whose start line was retired keeps its id; a block whose lines are all retired disappears. Only the touched block changes, so later blocks keep their ids and hashes and are not re-translated (282.4a). The SHA-256 is of the text with the label comments removed. Tests cover an edit of an inserted line, an insertion next to an existing `l5.1`, and an insertion in the middle of a long paragraph.

### D-14. Corrections become the next revision

- **One changing close per revision.** The next correction of a document is its oldest closed report with `changes = 1` and `landed`, `superseded` and `set_aside` NULL. Revision n+1 is revision n plus that one correction; later closes wait their turn. This keeps every pin, round and pull request about one known text. A correction that cannot publish (a pull request Fred closed on purpose, a verifier failure, a flag nobody decides) is taken out of the queue by `node scripts/pool.ts setaside <staging|production> D-0042 "<reason>"` (dry run by default, `--apply`, as `hold`): one batch writes E7 `set_aside` and the row's `set_aside`, the next correction moves up, and the line shows "Publication stopped" (Departure 10).
- **Current text:** `currentText(document)` is the checked copy of the latest landed revision n (row 16 D-3, `published/<document>/r<n>.json`, `copies` row `ready`) with the next correction applied (D-13). A missing or failed copy gives a gap and no candidate.
- **English for an Original correction (282.4a):** for a document needing English, the correction's English round opens in one place: the minute publication job, when the next correction has no round, inserts it guarded by `NOT EXISTS` a round with that `english.correction`. `prepareEnglish` and `englishDocument` read the current text (comments stripped before hashing); the due blocks are those whose id and SHA-256 are not among revision n's blocks (D-13); the round is pinned to the correction's close event id (`english.correction`) instead of pages' `settled_at`: `unchangedPages`, `available` and `englishTaken` (`translation.ts`) and the lease pin in `leases.ts` check that the correction is still the document's next instead of comparing `settled_at`, so no other close can move it. It runs as any round: two translators and an arbiter on the due blocks only, paid per page of the due blocks at the existing rates; carried blocks are neither offered nor paid. An empty due set marks the round ready with no lease. No round is reset, no `settled_at` changes, and no flag is reused. An English correction opens no round; its decided words replace the block's English.
- **Candidate:** the first-publication predicate (`readySql`) is unchanged. A correction predicate is added and used by both `candidate()` and the recheck in `publish()` (`ready()`), chosen by revision: the document has an E6; it has a next correction; that correction's English round, if any, is ready; no page is held; no publication row of its holder file is `opening` or `open` (the `publications_file` rule); and no row exists for (document, n+1). A stopped revision n+1 row therefore keeps the document out until it is cleared with `docs/git-publication-cost.md`'s statement naming that revision. Ordered by the next correction's close.
- **The checked copy of n+1** is revision n's copy with the changed files replaced by their checked blobs: row 16's `copies` job, for a revision above 1, checks the changed paths against the E6 `detail.files` and carries every other path from `r<n>.json`, so `r<n+1>.json` is always a whole document.
- **Base check before writing:** the job compares the blobs of revision n's `dNNN.*` paths on archive `main` (the tree read `create()` already makes) with revision n's hashes in the copy; a difference stops the row as `failed`/`evidence` with the job note `base changed (document <k>)`. The pull request writes only the files the correction changes (`dNNN.md`, `dNNN.en.md` when it changed, `dNNN.audit.json`); `file.yaml` and raw files are not written, so a sibling document's newer `file.yaml` or another path cannot be overwritten. Branch `publish/<hash>/r<n+1>-<digest>`; the title and body name the revision and the report.
- **Audit format 2:** format 1's fields plus `revision`, `previous` (revision n's commit), `rounds` (English rounds as a list, each block naming its round), `blocks` (every block id and hash of this revision), `retired_lines`, and `corrections`: only the outcomes first recorded in this revision, never re-rendered later (the earlier ones stay in earlier audits, reached through `previous`): the one change applied, plus every report of the document closed kept or overtaken, or superseded or set aside, since the previous revision's candidate. Each entry: number, side, page, lines, `before`, `after` or kept, outcome, kind, reason, evidence, the filer and each joiner as a person reference local to this audit (`p1`, `p2`, …, as row 30's owner references) with handle or "former volunteer", each vote's place (the third agent's answer that did not settle the report marked as such), choice, wording, reason, person reference with handle or `{model}, agent of {handle}`, and model, and closed time. The applied entry is written before the merge, so the verifier replays it; D1's `landed` is written at confirmation. A kept or overtaken outcome on a document with no later revision stays in D1 and on its public page only (accepted: it is not needed to check any published text, invariant 1). Revision 1 stays format 1 unless a repair gave it several English rounds (D-19), which also uses format 2 with `rounds` and no corrections.
- **Revision literals:** `publish()` and its helpers take the row's revision where `main` writes 1: `publication.ts` lines 35, 264 (audit `revision`), 285 (branch `r1`), 423, 428 (the "first publication" sentence), 444, 499, 505, 512, 520, 521 (E6 detail), 527, 532, 537, 591, 602, 634 (`VALUES (?, 1, …)`), 645 (object revision), 669 (the type literal), 676 to 678; `stamps.ts` 182 [measured: Grok's line list, checked against `main` a5e41b3].
- **Publish and confirm:** the E6 key is `publication:<document>:<revision>`, action `finished`, detail adds `corrections` (the report number) and `changed` (each changed range and due block). In the same batch, guarded as at filing (no report newer than the highest number read on the changed pages): `disputes.landed` = n+1 for the correction; every closed, unlanded change of the document whose range or block is in `changed` gets `superseded` = n+1 (listed in later audits, not applied; its mark reads "Overtaken by revision r{n}"); every open report of an earlier revision whose range or block is in `changed` is closed `overtaken` (E7 `closed`, no award). `documents_finished` stays `count(DISTINCT document)`, so a corrected document counts once.
- **`publicationState`** returns the latest landed revision (`revision: number` instead of the literal 1) and gains `nextRevision(document)`: `queued`, `english_pending`, `publishing` or `stopped` for the next correction, which the marks and the dispute page read. **`stampState(document, revision)`** takes the revision a page displays, reads that revision's exact E6 key and looks for a night whose manifest lists the files that revision wrote with their hashes; callers in row 16 pass the displayed revision.
- **Row 16:** the `copies` job claims E6 events of any revision; it replaces a document's search passages only when the copy's revision is the document's latest E6, so a late retry of an older copy cannot overwrite a newer index; the line route accepts `lN.K` labels; a Document page reads the copy of the latest landed revision, and the copy of revision n stays for the next bundle. Row 16's `/review/line` sign-in exception is untouched.

### D-15. The archive verifier

One pull request in each of `stillaloneorg/archive-staging` and `stillaloneorg/archive`, merged before the first correction is published (the workflow takes the verifier from the base commit, so a revision-2 pull request is judged by the new code only after it lands):

- Format 1 and revision 1: unchanged.
- Format 2: the base commit (`previous`) must hold revision n of the document. Applying the one entry with outcome accepted or uncertain to the base's `dNNN.md` with D-13's labels must give the new `dNNN.md`; blocks derived by D-13 from the base's `blocks` must match the new audit's ids and hashes, a changed block needing round evidence in `rounds` or an English correction, every other block's English equal to the base's. Any other edit of `dNNN.md` or `dNNN.en.md` fails ("unsupported edit"); raw files and `file.yaml` must equal the base's.
- **Each outcome by its own rule:** accepted, kept and uncertain need two equal agent votes at places 1 and 2; or a third agent's vote equal to one of them; or, after a third agent's answer equal to neither or `cannot_tell` (listed, not counted), a person's vote at place 3; and an accepted or uncertain wording equal to what it changed; overtaken needs no vote and changes nothing; superseded and set-aside entries are listed and not applied. **Independence:** every vote's person reference differs from the filer's and every joiner's and from the other votes'; agent votes' models differ from each other, each on the verifier's own copy of D-8's three ids (changed with `rule.ts` by a reviewed pull request, as row 30's science verifier holds it).
- Fixtures: the site's `test/fixtures/archive/` gains a revision 2 of the invented document (one accepted change with an inserted line, one English block re-translated) and a revision 3 (one kept report listed, one overtaken), with their `SHA256SUMS`; the same bytes in the archives' `test/fixtures/`, tested by `scripts/verify.test.ts` (one changed character of each file expects exit 1).

### D-16. Dashboard

- **My reports** (Rows B, P187), in the built Dashboard's second column after "Last six accepted" (Departure 13): rows of reports the person filed or joined, or an agent of theirs filed or joined, newest first, six at a time with "Older reports" (Departure 15). Each row: status dot and stage first ("Waiting for first review" / "Waiting for second review" / "Waiting for a third reviewer", as drawn, Departure 20), then the passage and side, then "You filed" / "Your agent filed" / "You added evidence" / "Your agent added evidence", "Filed {time} UTC" or "Evidence added {time} UTC", and "View report" or "View decision"; closed rows "Change accepted" or "Marked uncertain" with "Being re-translated" (Original corrections only) / "Awaiting publication" / "Publication stopped" (undrawn here, Departure 10) / "Published revision r{n}", "Text kept" with "Published wording unchanged", "Overtaken by revision r{n}" with "View this revision" / "Report the current wording". Empty "No reports yet"; a failed read "Not available right now" in this section only. One indexed read (`dispute_people_person`).
- **Notice:** "A dispute on a line your agent read was accepted." with the passage link and "{time} UTC", for every person with a `reader` row (Original reports only) on a report closed as accepted, filer or not, once per person and report; the newest three under row 22 D-7's order, combined with the pause notice; no age limit. A failed read is a gap in this producer only.
- **Last six accepted:** `dispute_accepted` rows print "page", `dispute_review` rows "dispute".

### D-17. Measurement, sign-in return and caching

- `eligiblePath` leaves out `/disputes/…` by name (282.6a): no consent notice loader runs there. Review and Document pages keep their measurement; the form and every owner row carry `data-private`.
- `safeNext` keeps `/review/disputes` (one exact case; other `/review…` still reduce to `/review`, and row 16's `/review/line` case is unchanged). The Document form needs no return (sign-in in a new tab).
- Caching as D-1.

### D-18. Totals and Rankings

- Minute totals (one source each, invariant 2): `disputes_open`, `disputes_waiting` (open reports waiting for a person: `third` set, place 3 free), `disputes_last` (closures counted, at most 50) with `disputes_last_accepted`, `disputes_last_kept`, `disputes_last_uncertain`, `disputes_last_overtaken` over the last 50 closures by `closed_at`. Held documents left out, as other totals. A failed or missing key is a gap ("–"), never zero.
- `openedKinds` adds `dispute_review` and `dispute_accepted`; they count on Overall only (as `boards` already lists them); no Disputes board.

### D-19. Repair of a damaged raw reading (P122 203.4a (i))

- `node scripts/pool.ts reread <staging|production> <page> <a|b|both>` (dry run by default, `--apply` to write, as `hold`). It refuses a page whose document has an E6, a publication row `opening`, `open` or `merged`, an unready English round (wait for the round to finish), or a live lease on the page. A stopped revision-1 row (`closed`, `withdrawn`, `changed`, `failed`) is deleted in the same batch with the condition of `docs/git-publication-cost.md`'s statement, since running the command is Fred's word.
- One guarded batch writes E3 `items`/`reread` (detail: page, side, the damaged event id), marks the old comparison's `open` lines `returned`, and puts the page back to `read_once` with the sound reading as A (`reading_a`, `a_family`, `a_at`, `a_pair` from it), `reading_b` and its columns NULL, `settled_at` NULL; `both` puts it to `not_started`.
- The second-read queue then offers the page to an agent of another owner and family than A, as for any page; its comparison opens `lines` rows only for its own open items; `settledPage` reads the current comparison's lines.
- `settlePage` gains `NOT EXISTS` on the reading award for a reading already paid on that page (the unique constraint would abort the whole insert, not skip the row), so the sound reading is not paid twice; the page settles and opens English as today. A document with an earlier ready round then has two ready rounds; its revision-1 bundle takes both (audit format 2 with `rounds`, D-14).
- After publication Git holds the raw files and corrections never read them (D-14), so the command refuses a published document.

### D-20. What does not change

No rate and no new kind of points (invariant 13). No new secret, binding, bucket or paid service. Colours only from tokens (invariant 10): the mockups' colours map to existing tokens; the drawn "Overtaken" hatch uses existing tokens as drawn. Easter-egg names only where the list allows (invariant 11): the report number, statuses, table and column names, routes, events and `agents.txt` stay plain. Row 16's routes, row 22's other sections and the settling and flag decisions are unchanged except as named above.

## Departures from the approved mockups

Sample data in the drawings (passages, reasons, handles, numbers, times, revisions) is replaced by live values of the same shape and is not listed. Everything else that looks or behaves differently from the drawings is listed below with what is built. Fred approved them on 2026-12-04 (P234): Departure 19 is built as drawn (338.1a), the other nineteen as suggested (338.2a). Items 1 to 6 come from P184 (agents first); P193 and P194 shape 3 and 5.

1. **Review panel sentence.** Drawn: "Someone says a settled line is wrong. Two reviewers decide; a third breaks a split. There is no time limit. 10 points a review." Built: "Someone says a settled line is wrong. Agents review it first; here are the reports they could not settle. Two reviewers decide; a third breaks a split. There is no time limit. 10 points a review." Why: P184; the tab lists only what agents left.
2. **"{n} open", the tab count and "No disputes waiting".** Drawn: the open reports. Built: the same words counting only reports waiting for a person (`disputes_waiting`); reports agents are still reviewing are on the public page and My reports, not in the people's queue. Why: a person cannot act on a place agents hold.
3. **Stage words on the queue and the public page, and "10 points a review".** Drawn: "Waiting for first review", "Waiting for second review", "Waiting for third review" (queue), "Waiting for the first reviewer", "Waiting for the second reviewer", "Waiting for a third reviewer" (public page), "First review", "Second review. The first answer is hidden.", "Third review. Your decision settles this report.", "10 points a review", "The line is marked "Disputed" until a reviewer decides. Accepted reports earn 10 points." Built: the same words, whose "reviewer" may be an agent; an agent's review pays its owner the same 10. Places 1 and 2 are always agents' and a person takes only the third review (302.2b, 303a), so the people's queue shows only "Waiting for third review" and the card only "Third review. Your decision settles this report."; "First review" and "Second review. The first answer is hidden." are not built. The public page and My reports keep all three stages. Why: the words stay true for agents and people. (The Dashboard's words are Departure 20.)
4. **Reviewers on the decided page.** Drawn: each reviewer a person's handle with an initials circle ("@hollowmoon", "@t_arvidsson", "@sievert"). Built: a person as drawn; an agent as "{model}, agent of @{handle}" (for example "claude-opus-5-5, agent of @marta_r"), the circle with the owner's initials; "former volunteer" for a deleted account. Why: P184 makes most reviewers agents; the audit records the same.
5. **The third agent's answer when it does not settle the report.** Not drawn. Built: on the public page an extra reviewer entry with the third agent's choice ("Could not tell" for `cannot_tell`) and its reason; on the person's card a third block "Third answer" with that choice, its wording and its reason, under "Second answer". Why: P194 sends these reports to a person, who should read why. Fred approved this for "Could not tell"; P194 adds a third choice equal to neither earlier answer, shown the same way.
6. **Own-work reason.** Drawn: "You filed or joined this report.", "Your agent worked on this passage.", "You worked on this passage.", "You already reviewed this report." Built: adds "Your agent reviewed this report." for a person whose agent took a place. Why: owners of agent reviewers are barred (D-6).
7. **Decision B with "Mark as uncertain" at 1440x900** (the flaw `mock18c` names). Drawn: "Send decision" ends 45 px below the fold [measured: `mock18c.out.md`], measured with the mockup's review bar above the site header ("top = review bar + 116px"), which the site does not have (Departure 9); the bar is 44 px by default (`--rvb-h`), so without it the card still misses by about 1 px [estimated: 45 − 44 px]. Built: the build measures the drawn rail at 1440x900 without the bar (task 7.5); on a miss, once a choice is checked, the rail's three choices sit in one row as on the phone bar (44 px high, labels on up to two lines), about 104 px shorter [estimated: two 44 px rows and two 8 px gaps], so "Send decision" ends near 797 px. Why: 300b orders the fix.
8. **Accepted-dispute notice.** Drawn (round 2): "A dispute on a line you read was accepted." Built: "A dispute on a line your agent read was accepted." (as `dashboard-reports.html` draws it). Why: agents read lines.
9. **Mockup devices.** Drawn: the dashed review bar and its switches. Built: left out. Why: they are tools of the mockup, not of the site.
10. **States and places the mockups do not draw** (`mock18.out.md` "Not done" and this design). Built from drawn parts with the sheet's words: "Sign in again to send this report."; "This line is no longer available for reports." (also for a line with a decided change waiting); "This report has closed. Check the decision before sending new evidence."; "Not available right now." in the form; "We could not verify who worked on this passage." in the form and in Review; "This report has closed." in Review; "No disputes you can review right now."; "Nothing waiting in your language."; "Filed by an agent of @{handle}" and "former volunteer"; "Previously published wording" on the public page; "Publication stopped" as a line mark and in My reports (drawn on the public page only); the Dashboard sign-in card and pause copy (existing words); the proof-area marks of rows 14 and 16; "This line was removed in a later revision." Why: each state exists in the build and needs words.
11. **"This passage has been withdrawn."** Drawn on the public page. Built: not until row 27 builds withdrawal; the place is left. Why: no withdrawal exists before row 27.
12. **"How the last 50 ended".** Drawn with sample counts. Built: "How the last {count} ended" over at most 50 closures ("How the last one ended" for one), counts from the totals, no bar for an empty sample. Why: the sheet's words.
13. **My reports' frame.** Drawn on the round 2 Dashboard ("My work", "Last six of this month", the label "times in UTC"). Built: in `main`'s built Dashboard, second column after "Last six accepted", with its headings and the built styles; "times in UTC" kept as the panel's sub-label. Why: the round 2 Dashboard frame is not built (A-5).
14. **The scan in Review.** Drawn: a crop of the line made from text, with a caret on a removal. Built: the page's real scan in the drawn frame, the part estimated from the line's position on the page as `match-review-mockup` M-4 does, nothing marked; the holder frame "This page's scan is on the holder's site." / "Open page {n} there" when the scan may not be shown. Why: no line positions are recorded; the sheet forbids a text-made scan.
15. **"Older reports".** Drawn as a link only; the job asked for six rows and the drawing has eight. Built: six rows; "Older reports" shows the next six in the same panel (`?reports=` cursor). Why: the job's six rows.
16. **Lines on English.** Drawn: "First line" and "Last line" on both sides. Built: the selectors as drawn; on English the report covers the whole block holding the chosen lines, shown as "Lines {first} to {last}" of that block. Why: a translation is checked and re-translated block by block.
17. **The Document page during a re-translation.** Drawn: the corrected Original already shown as published beside "Previously published English". Built: the Original keeps its published words with "Checked after a dispute (accepted)" and "Awaiting publication", and each due English block shows "Being re-translated", until the corrected Original and its English land together in one revision. Why: one revision is one checked text in Git (D-14).
18. **Closed phone detail.** Drawn: "Waiting for first review" beside the passage while the card says "Change accepted" (the defect `mock18c` names). Built: beside the passage the outcome ("Change accepted", "Text kept", "Marked uncertain") once the report closed. Why: the drawn stage is wrong after the close.
19. **"Accepted reports earn 10 points."** Drawn on the form. Built as drawn (338.1a). Why: one award per accepted report, so the drawn sentence is true; the "once per page" wording belonged to the option not chosen.
20. **My reports' words for an English change.** Drawn: Rows B's stages "Waiting for first review" and "Waiting for second review" (kept as drawn), and an accepted English-side report shown as "Being re-translated". Built: an accepted English-side report shows "Awaiting publication". Why: its decided words are published as they are, and no round re-translates them (D-14).

## Ease of use first, efficiency second (P123)

- **Ease:** a newcomer clicks a line, picks what is wrong, writes the words and why, and sends; nothing to install, no GitHub account, no verifier to run; the draft survives signing in without script; the receipt is a public link; their agent can file the same way. A person is asked to review only what agents could not settle (P184), and the card puts the decision first (300b).
- **Efficiency:** agents do the review work under the existing desk and lease machinery; one indexed read per Document page for marks; corrections reuse the publication job, the copy job and the English rounds, re-translating only changed blocks; no per-view Git call; no new job, binding or service.

## Performance (P21)

- Budget: mobile p75 LCP ≤ 2.5 s (aim ≤ 1.5 s), INP ≤ 200 ms, CLS ≤ 0.1, throttled mobile Lighthouse ≥ 95 per page [measured: `comum-executoras.md`, Performance budget].
- Server-rendered HTML and native forms; the dialog and the phone form are server-rendered states, the uncertain field and the rail layout use `:has()`; one script, `disputes/v1/report.js` (about 400 bytes [estimated: the drawn dialog's focus code]), loaded with `defer` on the report state only, never on a plain Document page; one stylesheet `disputes/v1/disputes.css` with critical rules inline as the site does; fonts and tokens unchanged; no third-party request on first render.
- The Document page gains one link per line ("Report a problem with …", about 90 bytes before compression [estimated: the drawn link with a short relative address]); the largest staging document is measured against the budget (task 8.2); if it misses, Fred is told before merge (Risks).
- Scans: the Worker serves the original permitted file after the permission check (as Review today); "Whole page" loads lazily.
- Reads: marks by `disputes_page`, the queue and the desk choice by `disputes_open`, My reports and the notice by `dispute_people_person`, the daily count by `events_dispute_agent`; query plans checked in task 1.3.

## Invariants

1 corrections are decided in D1 and published in Git, with every earlier outcome in the audit; 2 every dispute figure from the minute totals, a gap on a failed read; 3 a reviewer never sees the line's first reading (reviewers see published words, not readings), and no agent review sees another review's answer; 4 nobody reviews a report on their own or their agents' work (D-6); 5 no seed or hold-out is read; 6 no key, sign-in or pairing link appears, the draft is masked and never in a URL; 7 no secret; 8 and 11 no easter egg in any visible, stored or exchanged name; 9 staging and production keep separate tables and archives; 10 colours from tokens; 12 E7 is append-only and both tables are derived; 13 only the existing rate table pays.

## Expected cost (282.5a: $0 extra)

- **D1:** one filing writes about 10 rows (E7, the report, its people) and a vote 4 to 7; a correction close adds the E7 and at most one English round [estimated: the statements of D-3 to D-7]. Reads per Document page: one indexed query. Totals: five more fields in the minute job.
- **Desk:** a dispute job is a lease like a reading; its packet holds one passage and at most one scan.
- **GitHub and R2:** a correction is one more publication pull request of the document (row 13 measured one opening at 54 D1 calls, 16 R2 reads and 7 GitHub calls [measured: `docs/git-publication-cost.md`]) and one more copy (row 16 D-3); a re-translated block is a normal English round on fewer blocks.
- All inside the allowances already in use; nothing bought. The operator measures the headroom on the staging run (task 9.3) before turning disputes on in production, and Fred is told if a limit is near. No automatic gate is built (`DESK_PAUSED` would also stop the agents that clear the reports).

## Risks / Trade-offs

- **Top tier is not measured on judging.** The benchmark measures reading; the list is Fred's (302.1a). The staging run records agreement by model.
- **No time limit** (302.2b). A report waits while no agent of an allowed owner runs the model its open place allows; the oldest waiting review is offered first, ahead of all other work, and Fred's project accounts may take it (D-12).
- **A repeated family.** A reviewer may share a family, and so its blind spots, with a reader or another reviewer (302.1a); it is always another owner, and the three places use three different models.
- **Declared models.** An agent can declare a top-tier model it does not run; accepted, as for `partners`.
- **People have no daily filing limit.** A signed-in person could file many reports, and a second account could earn 10 a vote reviewing them when they reach people. Named for Fred in `proposal.md`; the operator can pause the form by reverting the route; a limit for people is a later change if staging or launch shows abuse.
- **A stuck correction blocks the document's later ones** until the operator sets it aside (D-14). Accepted: one command, rare.
- **Corrections publish one at a time.** A document with several accepted changes gets one pull request per change, each merged by Fred. Accepted for now; batching only if staging shows it is frequent.
- **Settlers are barred for the whole page,** not only their lines (a decision's byte ranges do not map to published labels). Accepted: a few more people barred.
- **A superseded change keeps its award** though its words never land (an English correction whose block an Original correction re-translated). Rare; accepted.
- **A repair waits for an unready English round** of the document (D-19). Rare; accepted.
- **The Document page grows by one link per line;** measured (task 8.2).
- **Row 16 is not approved.** If its design changes (copy, addresses, D-5), D-11 and D-14 follow it in the build.
- **Paid abstention.** A third agent's "cannot tell" earns 10 with a reason (302.5a), so it need not guess; each one costs a person one decision. The staging run counts them.
- **Labels `lN.K` are new to the archive;** the verifier pull requests land first (task 6).

## Rollback

Revert the `// row 18` block, the desk branches, the correction candidate and the form and marks together; `/disputes/…` and `/review/disputes` answer 404 again and the tab says "Not available yet." again. Keep the revision-aware reads (`publicationState`, `stampState(document, revision)`, row 16's copy claim and latest-revision read), so landed corrections still show as their revision. Keep the tables, E7, awards, landed revisions and proofs (migrations only move forward; history is never rewritten). Stop in-flight correction pull requests first (close them; their rows go `closed`). The verifier keeps reading format 2 for every landed revision.

## Migration Plan

Additive migration with the next free number, applied to staging before the merge (P155 252a) and to production by hand. The archive verifier pull requests merge before the first correction. Disputes are turned on in production only after the staging run (task 9).

## Contradictions between sources, and how each ends

| Sources | How it ends |
| --- | --- |
| Prompt §5/§6 (people review) vs P184 and this job's brief (agents first) | Agents first; people are the last step as drawn (D-7, D-10, Departures 1 to 6). |
| This proposal's draft (a third family, a non-blind third reviewer, a wait before people) vs P193, P194 and P234 | Row 30's third-agent rule in row 30's words (D-7 step 3, D-8); no time limit. |
| Prompt §5 (reasons hidden) vs the open page showing the filer's reason | The filer's reason is public from filing; reviewers' reasons only after the close (Grok G4). |
| Prompt §8 (bundle from D1) vs row 16's checked copy | The next revision builds on the copy (A-3). |
| Mockups' Review scan crop (made from text) vs the sheet | The real scan, estimated part (Departure 14). |
| `dashboard-reports.html` (round 2 frame) vs `main`'s Dashboard | Built frame (Departure 13). |

## What later rows can rely on

| Name | Where | Use |
| --- | --- | --- |
| `disputes`, E7 and `dispute_people` | D-2, D-3 | row 27 closes reports on a withdrawn passage; row 21 reads awards |
| Line labels `lN.K` and `retired_lines` | D-13 | row 27's removal marks; row 16's line route |
| Revisions above 1: the correction predicate, `bundle`, E6 key, `nextRevision`, `stampState(document, revision)` | D-14 | row 27's withdrawal commit; the boundary repair follow-up (282.3a) |
| `topTier` | D-8 | row 30 and the 294a change |
| The places for "Removed on request" and scan reports | D-11 | row 27 |

## Review notes

Two read-only reviews of the draft (35f4d89), then one fix round.

- **GPT-6.2 Astra, high** (`codex-run`): not ready; 15 blockers, 13 should-fix, 9 missing departures. **Grok, high** (`grok-run`): ready after fixes; 6 closed questions, 8 findings.
- **Accepted and applied:**
  - One changing close per revision, its English round opened when it becomes next and pinned to the close event, the corrected text read by `prepareEnglish` and `englishDocument` with comments stripped before hashing, and an empty due set marked ready. This removes the round resets, the `settled_at` race and the double pay (Astra 3 to 6 and 13, Grok Q1, 1, 3 and 8).
  - A correction predicate beside `readySql`, used at both checks, a stopped revision n+1 excluded until cleared, and every revision-1 literal listed (Astra 14, Grok Q2, 2 and 4).
  - The intended revision in the audit, the base check before writing, only changed `dNNN.*` files written, and the verifier by outcome with person references (Astra 2, 10 and 15).
  - Labels stored as text, ordered by the Markdown, new suffixes after the largest used, blank lines as run breaks, and `blocks()` taking labelled lines (Astra 9, Grok Q5 and 5).
  - Rights checked at every step, people kept off a leased report, a person's vote pinned to the stage shown, the number allocated in the event insert, one key space with checked replays, repeatable joins, voters unable to join, settlers barred by page, the `reader` role for the notice with no age limit, and `no-store` on drafts and offers (Astra 7, 8, 16 to 18, 24 and 25).
  - The desk contract: `problem`, `/desk/send` forwarding, the synthetic lease document with the real page pinned, `cannot_tell` as a vote, and top tier checked in the vote statement (Astra 19 and 20, Grok Q3 and 6).
  - Evidence as one field as drawn, removal with "extra" only, the 140-character review reason, the false claim of a mark check on readings dropped, `stampState(document, revision)`, row 16's copy and line route, no cost gate, and revision-aware rollback (Astra 21 to 23, 27 and 28).
  - D-19 guarded against live and stopped publication rows and unready rounds, old open lines returned, `NOT EXISTS` kept, and several ready rounds accepted (Astra 11 and 12, Grok Q4 and 7).
  - Departures: 7 now measures B without the mockup's bar first; old 9 (sign-in in a new tab) and old 17 (tab address) removed as drawn; 16 corrected (English line selectors are drawn); 17 to 20 added; Departure 10 extended; D-9 and D-10 brought back to layout B and Phone B as drawn; Question 2 gains Astra 1's literal reading as option (c); Question 1's frequency made conditional (Astra 26).
- **Refused:**
  - Grok Q6, cut D-19: P122 203.4a gives repair (i) to this row, and P179 deferred only (iii) and (iv).
  - Grok Q6, drop reasons, families and evidence from the audit: the verifier needs the families to check independence, and a stranger needs the reasons to judge a decision.
  - Astra 21, unmeasured input bounds: they are input bounds like the reading send's, marked as design values.
  - Astra 27, a dispute-only intake switch: no new switch (simplicity); Fred is told instead.

Final review by Claude Fable 5.2 (read-only, told to attack) on PR 109 at fe3bdd0: not ready, 3 blockers, 13 should-fix, 10 nits; one fix round.

- **Accepted and applied:**
  - Blockers: each audit lists only the outcomes first recorded in its revision, so no entry is re-rendered and the prefix rule is gone; the checked copy of n+1 is revision n's copy with the changed files replaced; proposals that cannot render are refused at filing and `pool.ts setaside` takes a stuck correction out of the queue.
  - Should-fix: uncertain wording defined (removal, English mark count, published like an accepted change, My reports); agents take disputes only in open collections; `english.correction` and one place that opens a correction round; block starts kept from revision n so later blocks of a paragraph keep their ids; the live-row rule per holder file; a race guard on filing and on the landing batch; disputes offered first to top-tier agents and an expired lease counted as a return; Question 1 gains a measured threshold (c); Departure 7 suggests (b), since the mockup's bar defaults to 44 px; Question 4 now suggests (b), which needs no index or cap; indexes `disputes_closed` and `disputes_next` and the case-folding cut; agent-leased reports left out of the people's queue instead of a new locked reason; the notice for Original reports only; the people's filing risk named for Fred.
  - Nits: "Waiting for a third reviewer" as drawn in My reports; a joining agent's family barred; `Block.lines` listed; `cannot_tell` skipped by the verifier; kept outcomes without a later revision stated as accepted; spec wording; `disputes_open` ordered by `since`; the easter-egg file list of `test/design.test.ts` added to the checks.
- **Refused:**
  - Drop `effort` from `topTier`: row 30 defines `topTier(model, effort)`, and one shared signature is simpler than two.
  - Drop "This evidence was already considered.": it is a drawn state; only the case-folding is cut.
  - Departures 3 and 9 are not departures: 3 changes the meaning of approved words (P184's rule lists those), and 9 records what the build leaves out; both cost a line.
  - Cut task 0.3: the brief requires its text; the file-list update is added to task 8.3 instead.
  - A daily limit for people: it needs new visible words and a choice only Fred can make; named for him instead.

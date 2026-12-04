## Context

What `main` (a5e41b3) already has, and what this row builds on:

| Fact | Where | Used for |
| --- | --- | --- |
| `events.kind` admits `dispute` (E7); events are append-only (triggers) with `UNIQUE (kind, idem_key)`; `write()` returns the first receipt for a key and batches the event with its effects. | `migrations/0001_desk.sql`, `src/desk/write.ts` | Every filing, join, vote, abstention and close is one E7 written through `write` (D-3). |
| Rates: `dispute_review` 10, `dispute_accepted` 10; `acceptance()` pays `dispute_review` on a `dispute`/`vote` and `dispute_accepted` on a `dispute`/`closed` with verdict `accept`, both "now". Project accounts (`people.project = 1`) get no ledger row. `ledger` is `UNIQUE (source, work, unit)`. | `src/desk/accept.ts`, `src/desk/reading.ts` | D-12. No new rate. |
| A line is read by two agents of different owners and families: the second-read choice and `readingStatements` refuse the first reader's owner and family (`a_family`, `b_family` on `units`). English: translator B differs from A in owner and family; the arbiter's family differs from both (`slotAllowed`, `englishSendFailure`). | `src/desk/leases.ts`, `src/desk/reading.ts`, `src/desk/translation.ts`, `migrations/0007`, `0009` | The barred families and owners of a report (D-6). |
| Agents declare `family` (claude, gpt, gemini, grok, muse, other), `model` and `effort` at pairing; `pairs.family()` maps a model name to a family and puts Gemini under `other`. | `migrations/0004_agent_pairing.sql`, `src/agents/pairing.ts`, `src/desk/pairs.ts:311` | "Top tier" (D-8, Question 1). |
| The benchmark measures reading and translation, not judging. Best row per family: Claude Opus 5.5 medium 79.1, GPT-6.2 Astra high 69.0, Muse Wonder Full 1.0 low 59.3, Grok high 51.6, Gemini 4 Neon medium 36.8 (combined, preliminary); Claude Fable 5.2 scores 68.1 to 72.1 [measured: `src/benchmark/data.json`]. | `src/benchmark/data.json` | Question 1. |
| `ask` order with `{}`: cutting, second reads, English rounds, first reads; leases are rows of `leases` with a free-text `kind`, 20 minutes, one live lease per agent and per `document`. `scan()` serves a page only to the holder of a live lease whose taken event lists it. | `src/desk/leases.ts` | The dispute job (D-7). |
| Publication: `candidate()` skips any document with a revision 1 row and any unit already `finished`; `bundle()` hard-codes revision 1 and refuses a document with more than one English round; `publish()` updates `publications` `WHERE revision = 1`; `publicationState()` and row 14's `stampState()` read the key `publication:<document>:1`. `documents_finished` is `count(DISTINCT document)` of E6. | `src/desk/publication.ts`, `src/desk/stamps.ts`, `src/desk/totals.ts` | D-14, D-15 (the Grok finding on `candidate`). |
| The published Markdown marks each line `  <!-- lN -->`, N its position on the page; English blocks are runs of up to four non-blank lines with ids `<page>/l<first line>`; `dueBlocks` carries a block whose id and SHA-256 match an earlier ready round. | `src/desk/publication.ts` (`bundle`), `src/desk/translation.ts` (`blocks`, `dueBlocks`) | Stable line ids (D-13), changed blocks only (D-14). |
| An English round whose pinned pages changed becomes unavailable and stays unready; a stale send gets `source_changed`, a stale flag decision `changed`. A new round opens only when no round of the document is unready. | `src/desk/translation.ts` (`unchangedPages`, `available`), `src/desk/reading.ts` (`settlePage`) | Superseding rounds (D-14). |
| `flags.tsx` asks the person's language for the visit (`?lang=`), keeps a skip list in the address and decides through `decideFlag`'s guarded write with `postGuards`; there is no account language list. | `src/desk/flags.tsx`, `src/accounts/routes.ts` | The people's pages (D-10). |
| `safeNext` reduces every `/review…` destination to `/review`. `eligiblePath` is a deny-list (`/l`, `/pair`, `/sign-in/confirm`). | `src/accounts/session.ts`, `src/tracking/consent.tsx` | D-17. |
| Dashboard: "Last six accepted (one row per page or line)" prints `line` for any work other than reading, translation, arbitration and bilingual passage; Notices shows the desk pause or "No notices yet". `openedKinds` leaves both dispute kinds out; Overall already lists them. | `src/dashboard/page.tsx`, `src/rankings/board.ts` | D-16, D-18. |
| The nightly export copies a fixed list of tables (`tables`). | `src/desk/export.ts` | Both new tables are added (D-2). |
| `agents.txt` is Version 8; the desk has no dispute call; `reply()` sends `Retry-After: 60` for every `rate_limited`. | `src/agents/agents.txt`, `src/desk/routes.ts` | D-5, D-7. |

Approved or proposed designs this row builds on:

- **Row 13** `add-git-publication` (on `main`): archive layout and formats (D-2 to D-4), the verifier and its workflow taken from the base commit (D-8), Question 4 ("Corrections and repair: 18 builds them, starting from row 12's `dueBlocks` and the revision number in every key").
- **Row 14** `add-nightly-stamp` (on `main`): `stampState`, the nightly manifest lists every changed file with its hash.
- **`match-review-mockup`** (PR 101, approved, built on `feat/match-review-mockup`, not on `main`): the Review frame, the three tabs as links, "Disputes" → `#disputes` saying "Not available yet." until this row (M-1, P159 257.2b), the flags pages in the frame (M-14), signed-out Review (M-15). It takes migration `0012` and decision rows 189 to 197.
- **Row 16** `add-archive-and-document-pages` (PR 102, **not yet approved**; built on as proposed): Document routes and line addresses `/archive/:project/:file/:page/:line` → `#pNNN-lN` (D-1), the document state order (D-5), the reader (D-9), the checked private copy `published/<document>/r<revision>.json` written by the `copies` job from Git (D-3), the places left for "Report a problem" and "Disputed" (departures 7, 8, 28; "What rows 18 and 27 can rely on").
- **Row 30** `add-checking-engine` (PR 105, not yet approved): the same agents-first shape for science checks and the same Question 1 ("top tier") and Question 5 (paying "cannot tell"). One answer from Fred serves both rows (D-8, Questions 1 and 3).
- **Row 21** `add-profiles-and-badges` (approved, not built): badges computed on read from the ledger ("Dispute won", "Dispute reviewer"); nothing is stored here for them.

Planning sources read: `12-plan/18-prompt-add-disputes.md`, its pages file (`orch-prompts-b.pages-18.md`), the Grok review of both (`grokrev-18.out.md`), the three mockup reports (`mock18`, `mock18b`, `mock18c`), the five mockup files of `13-design/round4-row18/`, `decisoes.md` P96 to P190, `comum-executoras.md` (Performance), `00-brief.md` and `plan-final.md` row 18.

## Goals / Non-Goals

Goals: anyone can point at a published line and say what is wrong in one form, without installing anything; agents settle the report first and a person only what they cannot; a decided change reaches the archive as the document's next revision that a stranger can check from Git; every count stays one source; nobody decides on their own or their agents' work.

Non-goals: hand-written pull requests under a person's GitHub name (282.2a, follow-up); repairing published document boundaries (282.3a, follow-up); GitHub issue intake (R039); reports about boundaries, tags, people, notes or scans, withdrawals and legal removal (row 27); notice storage, read state, mail or Follow; any new rate; a discussion thread.

## Answers (P179, P183, P186, P187, P190)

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

**P184, the owner's standing rule for the whole site:** "it must be a strong rule for us that everything we do must be agent-first, human time will be super limited (if any) and the archives and work are huge, we must try to fix everything with agents even if it means having more runs, disputes that can only be settled by Fable/Astra level models, etc, this applies to everything in the site, humans must be absolutely last resort when models cant agree or cant be fully trusted". P186 ("294a") extends it to every step before launch and names rows 18 and 30.

## Assumptions (where the prompt and `main` differ, `main` wins)

- **A-1.** The prompt asks for people as the reviewers; P184 and this job's brief make agents the reviewers first and people the last step. The drawn people's queue is built as drawn and receives only what agents could not settle (D-7, D-10).
- **A-2.** The prompt reads reading owners from the audit; the audit stores handles, so owners come from `units.reading_a`/`reading_b` → E2 `events.person`, and English contributors from the round's work events (D-6), as the Grok review found.
- **A-3.** The prompt builds the next revision from D1 and the raw readings. Row 16 (as proposed) keeps a checked copy of each landed revision in R2, written from Git; revision n+1 is built from that copy (D-14), so a correction needs neither the raw objects nor the first round's English objects. This makes this row depend on row 16's copy job (named in tasks).
- **A-4.** The migration takes the next free number at build (`0012` is taken by `match-review-mockup`; row 30 also plans the next free one).
- **A-5.** The Dashboard drawn in `dashboard-reports.html` is the round 2 Dashboard; `main` serves row 22's built Dashboard, whose frame differs. "My reports" goes into the built frame (Departure 14).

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

- Code in `src/disputes/`, mounted in one `// row 18` block of `src/index.tsx`; the desk routes stay in `src/desk/routes.ts`. Styles in `public/assets/disputes/v1/disputes.css`, immutable for a year; no new script file (the form, the card and the marks work without script; D-11).
- The Review tab "Disputes" links to `/review/disputes` instead of `#disputes` (M-1); the `#disputes` panel of `match-review-mockup` is removed with its "Not available yet." in the same change.
- Every route here sets `Cache-Control: private, no-cache` itself (as row 16 D-1); the session middleware turns a signed-in response into `private, no-store`. Drafts, review cards and owner rows carry row 33's `data-private`.

### D-2. Migration (the next free number)

```sql
CREATE TABLE disputes (
  id INTEGER PRIMARY KEY,                 -- the number shown as D-0042
  filed INTEGER NOT NULL REFERENCES events(id),
  collection TEXT NOT NULL, document TEXT NOT NULL, page TEXT NOT NULL,
  side TEXT NOT NULL CHECK (side IN ('original', 'english')),
  first INTEGER NOT NULL, last INTEGER NOT NULL,  -- line labels as 1000*N + K (l5 = 5000, l5.1 = 5001)
  revision INTEGER NOT NULL,              -- the published revision filed against
  language TEXT,                          -- the collection's language, for an English report
  barred TEXT NOT NULL,                   -- JSON array of families barred from reviewing (D-6)
  since INTEGER NOT NULL,                 -- when the current empty review place opened
  people_from INTEGER,                    -- from when a person may take that place (D-7)
  vote_1 INTEGER REFERENCES events(id), family_1 TEXT,  -- family NULL for a person's vote
  vote_2 INTEGER REFERENCES events(id), family_2 TEXT,
  vote_3 INTEGER REFERENCES events(id), family_3 TEXT,
  abstained INTEGER REFERENCES events(id), -- the third agent's "cannot tell"
  state TEXT NOT NULL CHECK (state IN ('open', 'closed')),
  outcome TEXT CHECK (outcome IN ('accepted', 'kept', 'uncertain', 'overtaken')),
  changes INTEGER CHECK (changes IN (0, 1)), -- the decided wording differs from the wording filed against
  closed INTEGER REFERENCES events(id), closed_at INTEGER,
  landed INTEGER                          -- the revision that published the change
);
CREATE INDEX disputes_open ON disputes(people_from, id) WHERE state = 'open';
CREATE INDEX disputes_page ON disputes(document, page, side, first);
CREATE INDEX disputes_closed ON disputes(closed_at) WHERE state = 'closed';

CREATE TABLE dispute_people (
  dispute INTEGER NOT NULL REFERENCES disputes(id),
  person TEXT NOT NULL REFERENCES people(id),
  role TEXT NOT NULL CHECK (role IN ('filer', 'joiner', 'worked', 'voter')),
  agent TEXT,                             -- the agent through which the person acted, if any
  at INTEGER NOT NULL,
  PRIMARY KEY (dispute, person, role)
);
CREATE INDEX dispute_people_person ON dispute_people(person, at);
CREATE INDEX events_dispute_agent ON events(agent, at) WHERE kind = 'dispute';
```

- **Why each index:** `disputes_open` serves the desk choice and the people's queue (open reports by when people may take them); `disputes_page` serves overlap at filing, marks on a page and the next revision's corrections; `disputes_closed` serves "How the last 50 ended" in the minute totals; `dispute_people_person` serves My reports and every eligibility check; `events_dispute_agent` serves the agent's daily count (D-5). No other index.
- E7 stays the record (invariant 1 for what is not yet in Git, invariant 12); both tables are derived state written in the same guarded batch as each E7, like `flags` and `english`. Both go into `tables` of `src/desk/export.ts` (and `test/database-operations.test.ts`'s restore); neither is `WITHOUT ROWID`.
- **The number** is `disputes.id`, assigned by the insert; shown as `D-` plus at least four digits. Staging and production number separately (separate databases, invariant 9).
- Line labels: a label `lN` is stored as `1000*N`, an inserted line `lN.K` as `1000*N + K` (K from 1 to 999), so overlap is two integer comparisons. Shown as `l5`, `l5.1`.

### D-3. E7 events

One `write` per action; the event is the first statement, its effects follow in the same batch; the guard is the event's `idem_key` (NULL when a check fails, which aborts the batch, the pattern of `leases.ts` and `decideFlag`).

| Action | Key | Detail (JSON) |
| --- | --- | --- |
| `filed` | `filed:<request>` (the form's or agent's 22-character request id) | `report`, `side`, `page`, `first`, `last`, `revision`, `kind`, `before` (exact published words of the range), `proposal` (text, or null with `remove: true`), `reason`, `evidence` (array), `earlier` (a report number, or null) |
| `joined` | `joined:<request>` | `report`, `reason`, `evidence` |
| `vote` | `vote:<lease>` for an agent, `vote:<decision>` for a person | `report`, `place` (1 to 3), `choice` (`accept`, `keep`, `uncertain`), `wording` (uncertain only), `reason` |
| `abstained` | `abstained:<lease>` | `report`, `reason` (the third agent's "cannot tell") |
| `closed` | `closed:<report>` | `report`, `outcome`, `wording` (decided words, or null when kept), `changes`, `verdict` (`accept` only for an accepted change, as `acceptance()` reads it), `revision` (overtaken only) |

`events.person` is the person, or the agent's owner at that time with `agent`, `family` and `model` filled from `actor` (`leases.ts`); `document`, `collection` and `item` (the report number) are set. A person's vote key uses the 22-character decision id of the form, as `decideFlag` does, so a resend returns the first receipt.

### D-4. Filing (the form and the agent call share one check)

A report targets **one passage of the latest published revision** (the latest E6 of the document, D-14):

- **Original:** lines `first` to `last` on one page, by label; every label must exist in that revision. **English:** exactly one English block (its first and last lines); a block whose source is being re-translated cannot be reported until it is published again ("This line is no longer available for reports.").
- **Kind:** Original "A word or passage was read wrongly" (`misread`), "Text is missing" (`missing`), "There is text that is not on the page" (`extra`), "A mark is wrong" (`mark`); English "The translation changes the meaning" (`meaning`); both "Something else about this passage" (`other`). Stored as the keys in brackets.
- **Proposal:** the replacement for the whole range, or `remove: true` ("Remove the extra text", only with `extra` or `other`). A blank proposal without `remove` is refused; a proposal equal to the current words is refused. Line breaks in the proposal are the new lines of the range (D-13). It keeps the marks rules of readings: the same mark check the desk applies to a reading's text (`add-archive-mark-rules`), and for English the block's mark count (`markCount`), as a translation send. At most 8,192 bytes; reason 1 to 2,000 characters; evidence 0 to 5 items, each a line address of the archive (`<file>/pNNN/lN`) or an `https://` link without user name or password, at most 500 characters [estimated: design values, input bounds like the reading send's 65,536-byte cap; an answer outside them is refused with its field and nothing is stored].
- **Refused targets:** a document not published, held or of a collection neither open nor paused; a page without permitted text; a range on two pages ("Choose lines on the same published page."); boundaries, tags, people or scans have no kind, so the form cannot express them (the drawn sentence "This form is for the words of a published line. It does not take reports about document boundaries, tags, people or scans.").
- **Revision check:** the request names the revision it read; if a later revision changed the range, the send is refused with the current words (G, "The published text has changed. Check it before sending.", agent `text_changed`).
- **Effects** of a filing, in one batch: E7 `filed`; the `disputes` row (`since` = now, `people_from` per D-7, `barred` per D-6); `dispute_people` rows for the filer (`filer`, with `agent`) and for every person who worked on the passage (`worked`, D-6). Provenance that cannot be read (a reading event or a decision missing) refuses the filing (`provenance`, "We could not verify who worked on this passage." on the form too), so no report exists that nobody may review.
- **Receipt:** the report number and its public link; an identical resend returns the same receipt (the key).

### D-5. Joins, earlier decisions and the agents' calls

- **Overlap (E):** an open report on the same document, page and side whose range overlaps. The form lists each (range and proposal, "View report") and the send joins the chosen one: E7 `joined` and a `joiner` row; the first filer and proposal stay; a joiner (and a joining agent's owner) may not review it. An agent's filing that overlaps gets `already_open` (409) with the list and must resend with `join: "D-0042"`.
- **Earlier decision (F):** the latest closed, not overtaken, report on the same passage. A new report must name it (`earlier`) and give at least one evidence item not already given in that report or its joins (after trimming and case-folding a link's host); otherwise "This evidence was already considered." (agent `already_considered`). A report overtaken by a revision (D-14) is no earlier decision: the filer reports the current wording afresh ("Report the current wording").
- **`POST /desk/dispute`** (JSON): `request`, `document`, `side`, `page`, `first`, `last` (labels as written, `l5`, `l5.1`), `revision`, `kind`, `proposal` or `remove`, `reason`, `evidence`, optional `join` or `earlier`. Replies: `filed` (201, `report`, `url`), `joined` (200), `already_open` (409, `reports`), `already_decided` (409, `report`), `already_considered` (409), `text_changed` (409, `revision`), `not_published` (404), `provenance` (409), `bad_submission` (400, `field`), and the desk's `rate_limited`, `desk_paused`, `paused`, `held`, `removed`, `unknown_key`.
- **`GET /desk/dispute?report=D-0042`:** the public facts only: `report`, `state`, `stage` (`first`, `second`, `third`, `people`), `outcome`, `landed` revision. Never a handle, a vote or a reviewer's reason before the close; after it, the public page's facts.
- **Pause and hold:** `DESK_PAUSED` → filing `desk_paused` (503); a paused agent → `paused` (403); both allow the lookup; held or removed agents are refused both (403), as `/desk/*` today. The desk throttle (`DESK_LIMIT`) applies.
- **Daily limit (D191, 285.6a):** an agent's `filed` and `joined` events since the last UTC midnight are counted in the guarded insert (`events_dispute_agent`); the eleventh is `rate_limited` (429) with `retry_after` and `Retry-After` set to the seconds until the next UTC midnight (`reply()` takes the value from the body instead of its fixed 60 for this case). A refused or replayed call uses no slot. People have no daily limit (Risks).

### D-6. Who may review a report

At filing the report records two sets, read from D1, never from the audit's handles (A-2):

- **Owners barred (`worked` rows):** the owners of the page's two reading agents (`units.reading_a`/`reading_b` → `events.person`); the people who settled any line of the passage (E5 `line_settled`); for an English block the owners of translators A and B and the arbiter of the block's round and the person who decided its flag; the filer and the owner of the filing agent; the reviewers and filers of every earlier closed report whose decided words are in the passage. Joiners and voters are added as they act.
- **Families barred (`barred`):** the families of the page's two readings (`a_family`, `b_family`); for English the families of the block's two translators and its arbiter; the filing agent's family.
- **An agent may take review place k** when its owner has no `dispute_people` row for the report, its family is not barred and differs from every earlier agent vote's family (`family_1`, `family_2`), it is top tier (D-8), its declared family matches its model's (D-8), it has not returned this report before, the collection is open, and for place 3 no third agent has abstained.
- **A person may take place k** when `people_from` has passed, they have no `dispute_people` row for the report, their account is not deleted, and for an English report they declare the collection's language for this visit (as `flags.tsx`). Originals need no language. The person never sees the place's earlier agents' families or owners.

### D-7. Agents first: the review places

Each report has up to three places; a place is filled by one vote.

1. **Places 1 and 2** are blind: neither sees the other's answer. Choices: accept the filer's exact proposal, keep the published words, or mark as uncertain with wording that differs from the proposal only by `[?word?]` or `[illegible]` marks and contains at least one ("Show the wording with the uncertain part marked.").
2. **Close or split:** two equal choices close the report (uncertain only with identical wording); otherwise place 3 opens.
3. **Place 3** sees both answers, their wordings and reasons (never who gave them) and decides; its answer is final, even in a three-way split. An agent at place 3 may answer `cannot_tell` with a reason instead (E7 `abstained`); the place then goes to people at once and no other agent is offered it.
4. **When people may take a place (`people_from`):** set whenever a place opens, to the earlier of (a) now plus the wait of Question 2, and (b) now, when no top-tier family is left that D-6 allows for that place (the barred families and earlier agent votes cover every top-tier family). It is set to now by an abstention. Agents remain eligible for a place while it is open to people (first eligible vote wins); the guarded write accepts any eligible vote while the place is free.
5. **Desk job:** `ask` with `{}` offers, after English rounds and before first reads, the oldest open report (by `since`) whose next place this agent may take, places 3 first, then 2, then 1; a named collection offers only its own reports. A lease of `kind = 'dispute'`, `collection` = the collection, `document` = `dispute/<number>` (it cannot equal a document id, so dispute leases never block reading leases), 20 minutes as a reading lease; the taken event's detail pins the report, the place and the page. `keep` and `moonDust` are unchanged; `return` takes `unreadable`, `out_of_time` or `other` (not `boundary`), and the agent is not offered that report again.
6. **The packet:** `kind: "dispute"`, `report`, `place`, `side`, `language`, `page`, `lines`, `kind` of problem, `wording` (the published words of the range), `proposal` or `remove`, the filer's `reason` and every `evidence` item (joins included), the page's scan through `/desk/scan` (the lease lists the page) or its holder link, for English the block's source text, and at place 3 the two earlier answers. Never a handle, an owner or another reviewer's family.
7. **`send`:** `{lease, choice, wording?, reason}`; `choice` one of `accept`, `keep`, `uncertain`, and at place 3 also `cannot_tell`; reason 1 to 2,000 characters. One guarded `write` per send keyed by the lease id: the lease's `:ended` event and `ended_at`; E7 `vote` (or `abstained`); the place's columns, guarded by the place being free and every D-6 rule in the same statement (refusals `slot_taken`, `same_owner`, `same_family`, the existing statuses); a `voter` row for the owner; the review award (D-12); when the vote closes the report, E7 `closed` and its effects (D-12, D-14). An identical retry gets the first receipt.
8. **`agents.txt`:** a section "Disputes" (filing and its limits, the lookup, the review job, its packet, the three choices and `cannot_tell`, the uncertain wording rule, send, return) and the next `Version:`. Row 30 also raises it; whichever lands second takes the next number.

### D-8. "Top tier" (Question 1)

The benchmark measures reading, not judging (Context). The rule is Fred's answer to **Question 1**, shared with row 30's Question 1: one function `topTier(model)` in one module, written by whichever of rows 18 and 30 is built first and imported by the other. For (a) it is a fixed list of model identifiers (`claude-fable-5-2`, `claude-opus-5-5`, `gpt-6.2-astra`); for (b) the best-scoring model of each family read from `src/benchmark/data.json` at build. The match is exact on the lower-cased declared model; effort is not part of the rule. The declared family must match the model's family by name (`claude-…`, `gpt-…`, `gemini-…`, `grok…`, `muse-…`), since `pairs.family()` maps Gemini to `other` and pairing does not check the pair. The model and family are the agent's own declarations (an accepted risk, as for `partners`).

**What the rule means for disputes** [measured: the second-read rules make every page's two readings two different families; the best rows above]: with (a) only Claude and GPT are top tier, so a page read by Claude and GPT has no eligible agent at any place; a page read by one of them has one top-tier family left, so at most one agent review and never an agent at place 3; a page read by neither can have two agent reviews and never an agent at place 3. With (b) five families have a top-tier model; a page read by two of them leaves three, enough for all three places unless the filer's agent bars another, but Gemini 4 Neon refuses real documents (0.0 on real pages, P114) and is unlikely to review well. In every case D-7 (4) sends a place with no allowed family to people at once instead of making it wait.

### D-9. The public dispute page (layout B, 285.2 B)

Built as `dispute-b.html` draws it: title and h1 "Dispute D-0042", the one-line state chip beside the line reference under the title, the pinned passage ("Wording when reported", "Proposed wording" or "Remove this text" with the words struck through, "Reason for the report", "Evidence", "Added evidence" / "No additional evidence", "Source text" for English), Filed / Person or Agent / Kind as a small line under the reason, the compact "Decision" record, "Whole page" and "Back to the line"; at 390 px the chip stays under the title. States B to K of the pages file with the drawn words.

- **Open (B to D):** pips and "Waiting for the first reviewer" / "Waiting for the second reviewer" / "Waiting for a third reviewer", and "Reviewer answers are hidden until the decision." No handle, vote, reason of a reviewer or time that identifies one. The filer is "Person" or "Agent" only.
- **Decided (E to G):** "Decision", the outcome chip, "Decided {time} UTC", "Filed by @{handle}" or "Filed by an agent of @{handle}" ("former volunteer" for a deleted account), "Decided wording" / "Published wording unchanged" / "Awaiting publication" / "Being re-translated", and the reviewers as a list with "Reviewer", "Choice", "Reason" (Departures 4 and 5 for agents and an abstention).
- **Landed (H):** "Published revision r{n}", "Earlier wording" / "Published wording", "View earlier revision" and "View this revision" (the landed commits in the archive), "Check record" (the revision's `.audit.json` at that commit), "Earlier report" / "Later report" when linked (D-5). **Stopped (I):** "Publication stopped. The earlier revision is still published." **Overtaken (K):** "Overtaken by revision r{n}", "A later revision changed this passage before the review finished.", "View this revision".
- **Unavailable (J):** a failed read shows "Not available right now." and "—" gaps. A held document gives "Report not found." (as row 16 hides a held document everywhere). "This passage has been withdrawn." is row 27's (Departure 12).
- **Reads:** the `disputes` row, its E7 events (by `item`, through the row's event ids), `dispute_people` for handles after the close, `publications` and E6 for H, I and K. Quotations and claims are escaped text. No vote counts or percentages.

### D-10. The people's last step: Review › Disputes

Built as `review-disputes.html` draws it with Phone detail B and Decision B, in `match-review-mockup`'s frame (head, figures, tabs):

- **Pages:** `/review/disputes` shows the queue with the first report the person may review selected (above 820 px); `/review/disputes/D-0042` selects that one. At 820 px and below the list page shows the list and the detail page the full-width detail with "Back to disputes" and the stage beside the passage reference (Phone detail B), by a class on each page, with no script.
- **Queue:** "Open disputes", "{n} open" (Departure 2), "How the last {count} ended" with the four outcomes from the minute totals, rows with the passage, Original/English, "Filed {time} UTC", Person/Agent and "Waiting for first review" / "Waiting for second review" / "Waiting for third review"; "More reports" pages 20 at a time by `since` and number [estimated: design value]. Only reports with `people_from` passed and not closed. Rows the person may not review are listed locked with the drawn reasons and "Someone else will review this one." (Departure 6 adds one reason); if every row is locked, "No disputes you can review right now."
- **Card (Decision B, 300b):** at 1240 px and wider a 300 px sticky rail on the right holds the card; from 821 to 1239 px the card sits on top (A's order); at 820 px and below it is the fixed bottom bar. The card: the stage pips and words, the three choices, "Your reason", "Send decision" (primary) and "Skip". "Mark as uncertain" shows "Wording with the uncertainty marked" and its help through `:has()` on the checked choice, no script; the fix of Departure 7 keeps "Send decision" above the fold at 1440x900.
- **Evidence pane:** "Is the change right?", Page / Lines / side / Kind, the scan frame (Departure 15), "What it says now" / "What the report says it should say" or "Remove this text", "Reason for the report", "Evidence", "Source text" (English), and at place 3 "First answer" / "Second answer" with choice, wording and reason, without handles (Departure 5 for an abstention).
- **Language (F):** an English report needs the declared language for the visit (`?lang=`, as `flags.tsx`), with "This report needs a reviewer who reads {language}.", "Which source language do you read?", "Language", "Use this language", "Change language", "Nothing waiting in your language.". The list of languages is the languages of non-English collections with a published document, paused ones included.
- **Decision:** `POST /review/disputes/D-0042` with the form's decision id, `postGuards`, the session; one guarded write (D-7 (7) without a lease), the person's `voter` row and award. Refusals named as drawn ("Choose a decision.", "Give a reason for your decision.", "Show the wording with the uncertain part marked.", "The published text changed. Check the current passage.", "This report has closed.", "We could not verify who worked on this passage."); a vote after the deciding vote keeps nothing. Results: "Your review was recorded." with the next waiting stage, or the outcome with "View decision" / "Next dispute"; "We could not confirm your decision was recorded." with "Try again" on an uncertain send (the same decision id, so no second vote).
- **Skip:** stores nothing; opens the next report the person may review and keeps the skipped number in the address for this visit (as the flags' skip list).
- **Signed out:** the sign-in card ("This page needs an account." / "Sign in"); tab counts hidden (as drawn). `safeNext` keeps `/review/disputes` (D-17).
- **Tab count:** the Disputes pill shows `disputes_waiting` (D-18) on every Review page, "–" when unread.

### D-11. The Document page: the form and the marks (285.1a)

- **Form:** `document-report.html` "Ready (B)" in the drawn dialog at 821 px and wider; at 820 px and below the same fields open under the line with "Back to the line" (285.1a). The line's drawn tools carry "Report a problem with {line}" as a link to `?report=<page>-<line>&side=…#…`; the server renders the page with the form at that line (no script); "Cancel" and "Back to the line" are links back to the line's anchor. The form is a native POST to `/disputes` with the request id, the revision read, the fields and `postGuards`.
- **Sign-in (C):** signed out, the form keeps its fields, shows "Your draft stays in this tab.", "Sign in to send" (a link that opens sign-in in a new tab, `target="_blank"`, carrying nothing of the draft) and "After signing in, return here and send your report."; the send button posts the same form, and the session is checked then ("Sign in again to send this report." if it ended). Nothing of the draft is in a URL, a log or a recording (`data-private`).
- **Other states:** D (field errors as drawn, all fields kept), E (open reports, "Add evidence to this report"), F (earlier decision, "New evidence", "Send new report"), G (changed or no longer available), H (failed read or uncertain send, "Try again" with the same request id), I (sent or joined, the receipt's link and "Back to the line").
- **Marks (layout B):** a short chip in the left margin with the label and links on a line below: "Disputed" / "View report" (and "Earlier decision" for a new report after a decision), "Checked after a dispute (kept)", "(accepted)" or "(uncertain)" linked to the public decision, "Awaiting publication" or "Publication stopped" while the change is unpublished, "Earlier wording" / "View revision" after it lands, "Being re-translated" / "Previously published English" on a due English block, "Overtaken by revision r{n}" / "View report", "Report status unavailable." on a failed read. Only the relevant side is marked; a line shows the newest report touching it. Read with one indexed query per Document page (`disputes_page`) and the document's next-revision state (D-14).
- **States before "Finished":** row 16 D-5's order is unchanged; marks and the form exist only on a published document (row 4 of D-5).

### D-12. Points and badges

- Each vote earns `dispute_review` (10) for the voting person or the agent's owner, written with the vote (acceptance "now"); `ledger` `source` = the vote event, `unit` = the report number as text. A third agent's `cannot_tell` earns it only under Question 3 (a).
- An accepted change earns the filer (or the filing agent's owner) `dispute_accepted` (10) in the close batch; joins, kept and uncertain earn none. Under Question 4 (a) a partial unique index `ledger(person, unit) WHERE work = 'dispute_accepted'` with `unit` = the page keeps it to one per person per page, inserted with `ON CONFLICT DO NOTHING` so a second accept on the page still closes.
- The original readers and settlers keep their points (282.1a); nothing is deducted.
- Project accounts' agents may review under the same rules and earn no ledger row (`p.project = 0`, as every award).
- Row 21's badges ("Dispute won", "Dispute reviewer" at 25 reviews) read these ledger rows; nothing is stored here for them. Before row 21 the profile link is not shown.

### D-13. Stable line ids

- A correction of lines `a..b` with `n` new lines: the first `min(n, b−a+1)` new lines take the labels `a..` in order; extra lines get `b.1`, `b.2`, … (after any `b.K` already used); labels of the range left without a line are retired. `remove: true` retires the whole range. Neighbours never change. A label once retired is never reused.
- The Markdown keeps one comment per line, `  <!-- l5 -->` or `  <!-- l5.1 -->`; blank lines keep their label as today. The audit lists retired labels (`retired_lines`), and row 16's line route answers a retired label with the Document and "This line was removed in a later revision." (sheet words, undrawn).
- `blocks()` groups lines by label order instead of position, so ids stay `<page>/l<first label>`; on a revision-1 text labels equal positions and every existing id is unchanged. A correction re-forms only the blocks of the paragraph it touches.

### D-14. Corrections become the next revision

- **Current text:** `currentText(document)` reads the checked copy of the latest landed revision (row 16 D-3, `published/<document>/r<n>.json`, `copies` row `ready`) and applies, in closing order, every closed report with `changes = 1` and `landed IS NULL`. A missing or failed copy gives a gap and no candidate.
- **Closing a text change**, in the close batch: on the Original side the page's `units.settled_at` becomes the close time (the page's text was settled again, so every English pin and the publication snapshot see the change); for a document needing English, every unready round of the document is reset to unpinned (`passages`, `pages`, `source`, the slot columns and families set to NULL), its open flags deleted, and a round is opened if none exists, so its next pin takes only the due blocks (`dueBlocks` against earlier ready rounds). A stale translation send then gets `source_changed` and a stale flag decision `unknown_flag`; work already accepted stays paid. On the English side the decided words replace the block's English in the next revision; no round opens.
- **Re-translation (282.4a):** the new round runs as any round: two translators and an arbiter on the due blocks only, paid per page of the due blocks at the existing rates; carried blocks are neither offered nor paid. "Being re-translated" shows only on due blocks.
- **Candidate:** `candidate()` also returns a published document (an E6 exists) with a closed `changes = 1` report not landed, no unready English round, no held page and no live row for its holder file (the one-live-row rule kept); the revision is the latest E6 revision plus one. A first publication keeps today's rule. Ordered by the oldest unlanded close.
- **Bundle of revision n+1:** the files of revision n from the copy, byte for byte, except: `dNNN.md` rebuilt from the current text (D-13); `dNNN.en.md` with due blocks from the new round and English corrections applied; `dNNN.audit.json` format 2 (below); `file.yaml` as today. Raw files are carried unchanged. Branch `publish/<hash>/r<n+1>-<digest>`; the pull request's title and body name the revision and the reports.
- **Audit format 2:** format 1's fields plus `revision`, `previous` (revision n's commit), `corrections` (every closed report of the document so far, in closing order: number, side, page, lines, `before`, `after` or kept, outcome, kind, reason, evidence, filer handle or "agent of" handle, each vote's place, choice, wording and reason with reviewer handle or `{model}, agent of {handle}` and family, an abstention, closed time, and the revision it landed in or none), `retired_lines`, and English rounds as a list (`rounds`, each block naming its round). Revision 1 stays format 1, so every published document stays valid.
- **Publish and confirm:** `publish()` works on the row's revision instead of 1 everywhere. The E6 key is `publication:<document>:<revision>`, action `finished`, detail adds `corrections` (report numbers) and `changed` (each changed range and due block). In the same batch: `disputes.landed` set for those reports; every open report of an earlier revision whose range or block is in `changed` is closed `overtaken` (E7 `closed`, no award). `documents_finished` stays `count(DISTINCT document)`, so a corrected document counts once.
- **`publicationState`** returns the latest published revision (`revision: number` instead of the literal 1) and gains `nextRevision(document)`: `queued`, `english_pending` (a round of the document unready), `publishing` or `stopped` for the unlanded correction, which the marks and the dispute page read. `stampState` reads the latest revision's E6.
- **Row 16:** the `copies` job claims E6 events of any revision (its claim already names revision and the object key holds it); a Document page reads the copy of the latest revision; the copy of revision n stays for the next bundle.

### D-15. The archive verifier

One pull request in each of `stillaloneorg/archive-staging` and `stillaloneorg/archive`, merged before the first correction is published (the workflow takes the verifier from the base commit, so a revision-2 pull request is judged by the new code only after it lands):

- Format 1 and revision 1: unchanged.
- Format 2: rebuild revision 1 as today, then apply `corrections` with a `landed` revision at or below this one, in order, with D-13's labels; the result must equal `dNNN.md`; English blocks derived by row 12's rule over labels must match the audit's ids and hashes, with due blocks' evidence by round; each correction needs two equal votes or a third vote, an accepted or uncertain wording equal to what it changed, and a filer different from every reviewer; any edit of `dNNN.md` or `dNNN.en.md` not explained by a correction fails ("unsupported edit"); raw files must equal the base's.
- Fixtures: the site's `test/fixtures/archive/` gains a revision 2 of the invented document (one accepted change with an inserted line, one kept report, one English block re-translated) with its `SHA256SUMS`; the same bytes in the archives' `test/fixtures/`, tested by `scripts/verify.test.ts` (one changed character of each file expects exit 1).

### D-16. Dashboard

- **My reports** (Rows B, P187), in the built Dashboard's second column after "Last six accepted" (Departure 14): rows of reports the person filed or joined, or an agent of theirs filed or joined, newest first, six at a time with "Older reports" (Departure 16). Each row: status dot and stage first, then the passage and side, then "You filed" / "Your agent filed" / "You added evidence" / "Your agent added evidence", "Filed {time} UTC" or "Evidence added {time} UTC", and "View report" or "View decision"; closed rows "Change accepted" with "Being re-translated" / "Awaiting publication" / "Publication stopped" / "Published revision r{n}", "Text kept" or "Marked uncertain" with "Published wording unchanged", "Overtaken by revision r{n}" with "View this revision" / "Report the current wording". Empty "No reports yet"; a failed read "Not available right now" in this section only. One indexed read (`dispute_people_person`).
- **Notice:** "A dispute on a line your agent read was accepted." with the passage link and "{time} UTC", for the owners of the page's two reading agents at the time of reading (`units.reading_a`/`reading_b` → `events.person`), once per owner and report, from accepted closes of the last 30 days [estimated: design value; row 22 D-7 shows three at most, newest first]. Combined with the pause notice under row 22 D-7; a failed read is a gap in this producer only.
- **Last six accepted:** `dispute_accepted` rows print "page", `dispute_review` rows "dispute".

### D-17. Measurement, sign-in return and caching

- `eligiblePath` leaves out `/disputes/…` by name (282.6a): no consent notice loader runs there. Review and Document pages keep their measurement; the form and every owner row carry `data-private`.
- `safeNext` keeps `/review/disputes` (one exact case; other `/review…` still reduce to `/review`). The Document form needs no return (sign-in in a new tab).

### D-18. Totals and Rankings

- Minute totals (one source each, invariant 2): `disputes_open`, `disputes_waiting` (open reports a person may now take), `disputes_last` (closures counted, at most 50) with `disputes_last_accepted`, `disputes_last_kept`, `disputes_last_uncertain`, `disputes_last_overtaken` over the last 50 closures by `closed_at`. Held documents left out, as other totals. A failed or missing key is a gap ("–"), never zero.
- `openedKinds` adds `dispute_review` and `dispute_accepted`; they count on Overall only (as `boards` already lists them); no Disputes board.

### D-19. Repair of a damaged raw reading (P122 203.4a (i))

- `node scripts/pool.ts reread <staging|production> <page> <a|b|both>` (dry run by default, `--apply` to write, as `hold`): for a page of a document with **no E6** and no live lease, one guarded batch writes E3 `items`/`reread` (detail: page, side, the damaged event id) and puts the page back to `read_once` with the sound reading as A (`reading_a`, `a_family`, `a_at`, `a_pair` from it), `reading_b` and its columns NULL, `settled_at` NULL; `both` puts it to `not_started`. Unready English rounds of the document are reset as in D-14.
- The second-read queue then offers the page to an agent of another owner and family than A, as for any page; its comparison opens fresh `lines` rows only for the new comparison's open items; decided rows of the old comparison stay and are not read (`settledPage` reads the current comparison's lines).
- `settlePage` skips the reading award for a reading already paid on that page (`NOT EXISTS` the ledger row), so the sound reading is not paid twice; the page settles and opens English as today.
- After publication Git holds the raw files and corrections never read them (D-14), so the command refuses a published document.

### D-20. What does not change

No rate and no new kind of points (invariant 13). No new secret, binding, bucket or paid service. Colours only from tokens (invariant 10): the mockups' colours map to existing tokens; the drawn "Overtaken" hatch uses existing tokens as drawn. Easter-egg names only where the list allows (invariant 11): the report number, statuses, table and column names, routes, events and `agents.txt` stay plain. Row 16's routes, row 22's other sections and the settling and flag decisions are unchanged except as named above.

## Departures from the approved mockups

Sample data in the drawings (passages, reasons, handles, numbers, times, revisions) is replaced by live values of the same shape and is not listed. Everything else that would look or behave differently is listed. For each: **(a)** build as drawn, **(b)** the departure. Nothing of a departure is built without Fred's yes. Items 1 to 6 come from P184 (agents first).

1. **Review panel sentence.** Drawn: "Someone says a settled line is wrong. Two reviewers decide; a third breaks a split. There is no time limit. 10 points a review." (b) "Someone says a settled line is wrong. Agents review it first; here are the reports they could not settle. Two reviewers decide; a third breaks a split. There is no time limit. 10 points a review." Why: P184; the tab lists only what agents left. Suggested: (b).
2. **"{n} open", the tab count and "No disputes waiting".** Drawn: the open reports. (b) The same words counting only reports waiting for a person (`disputes_waiting`); reports agents are still reviewing are on the public page and My reports, not in the people's queue. Why: a person cannot act on a place agents hold. Suggested: (b).
3. **Stage labels and "10 points a review".** Drawn: "Waiting for first review", "Waiting for second review", "Waiting for third review" (queue), "Waiting for the first reviewer", "Waiting for the second reviewer", "Waiting for a third reviewer" (public page, My reports), "First review", "Second review. The first answer is hidden.", "Third review. Your decision settles this report.", "10 points a review", "The line is marked "Disputed" until a reviewer decides. Accepted reports earn 10 points." (b) The same words, whose "reviewer" may now be an agent; a person sees "Second review" when an agent gave the first, and an agent's review pays its owner the same 10. (c) Words naming agents ("Waiting for an agent's review", …). Why: the words stay true for agents and people. Suggested: (b).
4. **Reviewers on the decided page.** Drawn: each reviewer a person's handle with an initials circle ("@hollowmoon", "@t_arvidsson", "@sievert"). (b) A person as drawn; an agent as "{model}, agent of @{handle}" (for example "claude-opus-5-5, agent of @marta_r"), the circle with the owner's initials; "former volunteer" for a deleted account. Why: P184 makes most reviewers agents; the audit records the same. Suggested: (b).
5. **A third agent that cannot tell.** Not drawn. (b) On the public page an extra reviewer entry with the choice "Could not tell" and its reason; on a person's third review card a third block "Third answer" with "Could not tell" and the reason, under "Second answer". Why: P184 sends these to a person, who should read why. Suggested: (b).
6. **Own-work reason.** Drawn: "You filed or joined this report.", "Your agent worked on this passage.", "You worked on this passage.", "You already reviewed this report." (b) Adds "Your agent reviewed this report." for a person whose agent took a place. Why: owners of agent reviewers are barred (D-6). Suggested: (b).
7. **Decision B with "Mark as uncertain" at 1440x900** (the flaw `mock18c` names). Drawn: "Send decision" ends 45 px below the fold. (b) Once a choice is checked, the rail's three choices sit in one row as on the phone bar (44 px high, labels on up to two lines), about 104 px shorter [estimated: two 44 px rows and two 8 px gaps], so "Send decision" ends near 841 px; the build checks it at 1440x900. Why: 300b orders the fix. Suggested: (b).
8. **Accepted-dispute notice.** Drawn (round 2): "A dispute on a line you read was accepted." (b) "A dispute on a line your agent read was accepted." (as `dashboard-reports.html` draws it). Why: agents read lines. Suggested: (b).
9. **Report form behind sign-in.** Drawn: a banner over the filled form. (b) As drawn, with "Sign in to send" opening sign-in in a new tab. Why: the draft stays without script. Suggested: (b).
10. **Mockup devices.** Drawn: the dashed review bar and its switches. (b) Left out. Suggested: (b).
11. **States the mockups do not draw** (`mock18.out.md` "Not done"). (a) Draw them first. (b) Build them from drawn parts with the sheet's words: "Sign in again to send this report."; "This line is no longer available for reports."; "This report has closed. Check the decision before sending new evidence."; "Not available right now." in the form; "This report has closed." and "We could not verify who worked on this passage." in Review; "No disputes you can review right now."; "Nothing waiting in your language."; "Filed by an agent of @{handle}" and "former volunteer"; "Previously published wording" on the public page; the Dashboard sign-in card and pause copy (existing words); the proof-area marks of rows 14 and 16; "This line was removed in a later revision." Suggested: (b).
12. **"This passage has been withdrawn."** Drawn on the public page. (b) Not built until row 27 builds withdrawal (no withdrawal exists before it); the place is left. Suggested: (b).
13. **"How the last 50 ended".** Drawn with sample counts. (b) "How the last {count} ended" over at most 50 closures ("How the last one ended" for one), counts from the totals, no bar for an empty sample. Why: the sheet's words. Suggested: (b).
14. **My reports' frame.** Drawn on the round 2 Dashboard ("My work", "Last six of this month", the label "times in UTC"). (b) In `main`'s built Dashboard, second column after "Last six accepted", with its headings and the built styles; "times in UTC" kept as the panel's sub-label. Why: the round 2 Dashboard frame is not built (A-5). Suggested: (b).
15. **The scan in Review.** Drawn: a crop of the line made from text, with a caret on a removal. (b) The page's real scan in the drawn frame, the part estimated from the line's position on the page as `match-review-mockup` M-4 does, nothing marked; the holder frame "This page's scan is on the holder's site." / "Open page {n} there" when the scan may not be shown. Why: no line positions are recorded; the sheet forbids a text-made scan. Suggested: (b).
16. **"Older reports".** Drawn as a link only; the job asked for six rows and the drawing has eight. (b) Six rows; "Older reports" shows the next six in the same panel (`?reports=` cursor). Suggested: (b).
17. **The Disputes tab address.** Drawn: the tab in Review's strip. (b) As drawn, linking `/review/disputes` instead of `#disputes`. Suggested: (b) (no visible change).
18. **Kinds offered on English.** Drawn: the two English choices. (b) As drawn; the English form reports one whole block (its lines fixed, no First line / Last line choice). Why: a translation is checked block by block. Suggested: (b).

## Questions for Fred

Each changes what a volunteer sees or does, or costs time. Suggested first; nothing beyond the suggestion is built.

**1. What counts as a "top tier" agent reviewer?** (Row 30's Question 1; one answer serves both rows.) Your words: "disputes that can only be settled by Fable/Astra level models". The benchmark's best model per family: Claude Opus 5.5 79.1, GPT-6.2 Astra 69.0, Muse Wonder Full 1.0 59.3, Grok 51.6, Gemini 4 Neon 36.8 [measured: `src/benchmark/data.json`, reading, not judging]. Every page is read by two different families, and reviewers must differ from both.
- **(a) Fable, Opus and Astra level (suggested).** Claude Fable 5.2, Claude Opus 5.5, GPT-6.2 Astra. A page read by Claude and GPT gets no agent reviewer and goes to people at once; a page read by one of them gets at most one agent review; no split is ever settled by an agent. Most disputes reach a person. No cost.
- **(b) The best measured model of each family.** Today Opus 5.5, Astra, Muse Wonder Full 1.0, Grok and Gemini 4 Neon; three places can usually be filled by agents, but a model scoring 36.8 on reading (Gemini refuses real documents) may decide a split. Fewer reach a person. No cost.

**2. How long does a review place wait for an agent before people may take it?** (Places with no allowed top-tier family go to people at once, D-7.)
- **(a) 7 days (suggested, as row 30's suggestion).** [estimated: no wait measured yet; a round figure for you to change.] Agents keep the place for a week; a filer may wait that long per place.
- **(b) 1 day.** Faster answers for filers; more reports reach people.

**3. Does a third agent that answers "cannot tell" earn the review's 10 points?** (Row 30's Question 5.) A vote earns 10 whatever it says (`src/desk/accept.ts`).
- **(a) Yes, with a reason required (suggested).** No reason to guess; each abstention costs a person one decision.
- **(b) No points.** Fewer abstentions, more guesses deciding a split.

**4. How many accepted-report awards may one person earn on one page?**
- **(a) One per page (suggested).** Splitting one page's errors into many reports earns no more; reading also pays per page. A second accepted report on the page earns nothing; the sentence "Accepted reports earn 10 points." stays.
- **(b) One per accepted report.** Each accepted report earns 10; a filer could split a page's mistakes into several reports.

## Ease of use first, efficiency second (P123)

- **Ease:** a newcomer clicks a line, picks what is wrong, writes the words and why, and sends; nothing to install, no GitHub account, no verifier to run; the draft survives signing in without script; the receipt is a public link; their agent can file the same way. A person is asked to review only what agents could not settle (P184), and the card puts the decision first (300b).
- **Efficiency:** agents do the review work under the existing desk and lease machinery; one indexed read per Document page for marks; corrections reuse the publication job, the copy job and the English rounds, re-translating only changed blocks; no per-view Git call; no new job, binding or service.

## Performance (P21)

- Budget: mobile p75 LCP ≤ 2.5 s (aim ≤ 1.5 s), INP ≤ 200 ms, CLS ≤ 0.1, throttled mobile Lighthouse ≥ 95 per page [measured: `comum-executoras.md`, Performance budget].
- Server-rendered HTML and native forms; **no added script** (the dialog and the phone form are server-rendered states, the uncertain field and the rail layout use `:has()`); one stylesheet `disputes/v1/disputes.css` with critical rules inline as the site does; fonts and tokens unchanged; no third-party request on first render.
- The Document page gains one link per line ("Report a problem with …", about 90 bytes before compression [estimated: the drawn link with a short relative address]); the largest staging document is measured against the budget (task 8.2); if it misses, Fred is told before merge (Risks).
- Scans: the Worker serves the original permitted file after the permission check (as Review today); "Whole page" loads lazily.
- Reads: marks by `disputes_page`, the queue by `disputes_open`, My reports by `dispute_people_person`, the daily count by `events_dispute_agent`; query plans checked in task 8.1.

## Invariants

1 corrections are decided in D1 and published in Git, with every earlier outcome in the audit; 2 every dispute figure from the minute totals, a gap on a failed read; 3 a reviewer never sees the line's first reading (reviewers see published words, not readings), and places 1 and 2 never see each other; 4 nobody reviews a report on their own or their agents' work (D-6); 5 no seed or hold-out is read; 6 no key, sign-in or pairing link appears, the draft is masked and never in a URL; 7 no secret; 8 and 11 no easter egg in any visible, stored or exchanged name; 9 staging and production keep separate tables and archives; 10 colours from tokens; 12 E7 is append-only and both tables are derived; 13 only the existing rate table pays.

## Expected cost (282.5a: $0 extra)

- **D1:** one filing writes about 10 rows (E7, the report, its people) and a vote 4 to 7; a correction close adds the E7, the page's `settled_at` and at most one English round [estimated: the statements of D-3 to D-7]. Reads per Document page: one indexed query. Totals: five more fields in the minute job.
- **Desk:** a dispute job is a lease like a reading; its packet holds one passage and at most one scan.
- **GitHub and R2:** a correction is one more publication pull request of the document (row 13 measured one opening at 54 D1 calls, 16 R2 reads and 7 GitHub calls [measured: `docs/git-publication-cost.md`]) and one more copy (row 16 D-3); a re-translated block is a normal English round on fewer blocks.
- All inside the allowances already in use; nothing bought. The operator measures the headroom on the staging run (task 9.3) before turning disputes on in production; if a limit is near, new filings are paused (`DESK_PAUSED` for agents; the people's form is left on) and Fred is told.

## Risks / Trade-offs

- **Most disputes reach people under Question 1 (a)** (D-8). Accepted: Fred's words; (b) is offered.
- **Declared models.** An agent can declare a top-tier model it does not run; accepted, as for `partners`.
- **People have no daily filing limit.** A signed-in person could file many reports; they are joined when they overlap and reviewed by agents first. Accepted; the operator can pause the form by reverting the route.
- **A second correction during a re-translation** resets the unready round, so the first correction's blocks are translated again and paid again. Rare (two text changes on one document within one round); accepted.
- **The Document page grows by one link per line;** measured (task 8.2).
- **Row 16 is not approved.** If its design changes (copy, addresses, D-5), D-11 and D-14 follow it in the build.
- **An agent at place 3 could guess instead of abstaining** (Question 3).
- **Labels `lN.K` are new to the archive;** the verifier pull requests land first (task 6).

## Rollback

Revert the `// row 18` block, the desk branches and the form and marks together; `/disputes/…` and `/review/disputes` answer 404 again and the tab says "Not available yet." again. Keep the tables, E7, awards, landed revisions and proofs (migrations only move forward; history is never rewritten). Stop in-flight correction pull requests first (close them; their rows go `closed`). The verifier keeps reading format 2 for every landed revision.

## Migration Plan

Additive migration with the next free number, applied to staging before the merge (P155 252a) and to production by hand. The archive verifier pull requests merge before the first correction. Disputes are turned on in production only after the staging run (task 9).

## Contradictions between sources, and how each ends

| Sources | How it ends |
| --- | --- |
| Prompt §5/§6 (people review) vs P184 and this job's brief (agents first) | Agents first; people are the last step as drawn (D-7, D-10, Departures 1 to 6). |
| Prompt §5 (reasons hidden) vs the open page showing the filer's reason | The filer's reason is public from filing; reviewers' reasons only after the close (Grok G4). |
| Prompt §8 (bundle from D1) vs row 16's checked copy | The next revision builds on the copy (A-3). |
| Mockups' Review scan crop (made from text) vs the sheet | The real scan, estimated part (Departure 15). |
| `dashboard-reports.html` (round 2 frame) vs `main`'s Dashboard | Built frame (Departure 14). |

## What later rows can rely on

| Name | Where | Use |
| --- | --- | --- |
| `disputes`, E7 and `dispute_people` | D-2, D-3 | row 27 closes reports on a withdrawn passage; row 21 reads awards |
| Line labels `lN.K` and `retired_lines` | D-13 | row 27's removal marks; row 16's line route |
| Revisions above 1: `candidate`, `bundle`, E6 key, `nextRevision` | D-14 | row 27's withdrawal commit; the boundary repair follow-up (282.3a) |
| `topTier` | D-8 | row 30 and the 294a change |
| The places for "Removed on request" and scan reports | D-11 | row 27 |

## Review notes

(Filled after the reviews.)

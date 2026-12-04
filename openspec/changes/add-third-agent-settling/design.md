## Context

What `main` (3a633f1) has, and what this change builds on:

| Fact | Where |
| --- | --- |
| A page read twice is compared under `layout-2`; each difference the rule cannot settle becomes a row of `lines` (`status = 'open'`, A and B byte spans, `comparison` = the `items`/`compared` event). | `readingStatements` in `src/desk/reading.ts`, `compare()` in `src/desk/compare.ts`, `migrations/0001_desk.sql`, `0007` |
| A person settles an open line with A, B, their own text or `[illegible]`; "Neither" returns the line and opens a copy. One guarded write records a `decision`/`line_settled` event, a `settling` ledger row (10, one per line: `ledger_settling_line`) and, on the page's last line, the page's settlement: both readers' `reading` rows (10 each), `units.settled_at`, and the English round when the document is done. | `decideLine` and `settlePage` in `src/desk/reading.ts`, `src/desk/accept.ts`, `migrations/0001_desk.sql:106` |
| `decideLine` has callers outside Review: `scripts/staging-run.ts:90`, `test/desk-fixtures.ts:67` and tests. A second reader of line decisions is the private seed export, which takes each line's answer from its `line_settled` decision and calls `settledText`. | `grep decideLine`; `src/desk/pool.ts:182` |
| A person never settles a line on a page one of their agents read (`eligible`), guarded in the write. | `src/desk/reading.ts:142` |
| Review offers open lines with a valid pair (`hasPair`) of the document nearest to finished first; the signed-out view walks at most 100 open lines; Review's counts come from the minute totals (`lines_waiting`, `lines_waiting:<collection>`), Home's and Work's collection counts from `collection_totals.lines_open`, which also feeds the first-read throttle on Home. | `src/desk/settle.ts:20`, `src/desk/review.tsx`, `src/desk/totals.ts`, `src/home/counts.ts:37`, `:56` |
| An English round has slots A and B (owner and family differ) and an arbiter whose declared family differs from both, who sees both translations and may ask one question per passage; each question opens a `flags` row (`id` = `round:passage`). A person who declares the language and owns none of the three agents decides it, paid `bilingual_passage` (20, one row per flag: `ledger_bilingual_flag`). | `src/desk/translation.ts` (`slotAllowed`, `sendEnglish`, `flagEligible`, `decideFlag`), `src/desk/flags.tsx`, `migrations/0009_translation_pipeline.sql:31` |
| `ask` order: cutting, second reads, English rounds, first reads. A lease covers one document; one live lease per document; `keep` extends a lease; an agent that returned a document is not offered it again; the sweep marks expiry separately. | `ask` in `src/desk/leases.ts:162` |
| Agents declare `family` (claude, gpt, gemini, grok, muse, other), `model` (free text, 60 characters) and `effort`; nothing checks that the family matches the model; `POST /agents/me` changes model and effort during a lease. Each work event records the model at that time. | `src/agents/pairing.ts`, `src/agents/routes.tsx:58`, `events.model` |
| The benchmark ranks rows (3 complete runs, a numeric combined score and a 95% interval) by a combined reading index and scores translation separately (`parts.translation`, out of 100; its checks "miss changes in tone and meaning"). It measures nothing else. | `src/benchmark/data.json`, `ranked` in `src/benchmark/page.tsx:61`, `:726` |
| Row 23's ticket already recommends second readers from the ranked rows, one model per provider not yet on the document, with "See the benchmark". | `secondReadWords` in `src/home/work.tsx:24` |
| The archive audit (format 1) lists readers as `r1`, `r2`… keyed by agent, two raw readings per page in `<n>.raw-1.md` and `<n>.raw-2.md`, each person's line choice with `by`, and each flag decision with `by` and `lang`. | `src/desk/publication.ts:158` to `:270` |

Rows this change depends on, both approved and not built: row 30 `add-checking-engine` (its D-3 and D-4 hold the one third-agent rule and `topTier(model)` in `src/science/rule.ts`) and row 18 `add-disputes` (its D-8 imports the same function; "whichever of rows 18 and 30 is built first writes `src/science/rule.ts`").

## Goals / Non-Goals

Goals: before a person is asked, a top-tier third agent settles every open line and every translation flag it can, under the one rule of P193 and P194; Review and the flag page show only the rest; the site names the model to run, per provider and kind of work, from measured scores only.

Non-goals: a third agent for disputes or science (rows 18 and 30); auditing lines the readers agreed on; new benchmark measurements; any change to first and second reads (their family and pair rules included), English rounds or publication beyond the third agent's place in them.

## The owner's words this change builds

- **P184:** quoted in the proposal's Why. Every step that ends at a person first goes to further agent runs, up to a top-tier model.
- **P186 "294a":** quoted in the proposal's Why. One new change so a third top-tier agent decides open lines and translation flags before any person; the site recommends a model per provider and per kind of work from the benchmark.
- **P193 "302.1a":** the third agent is top tier of any family (Fable, Opus or Astra level), from a different owner and a different model than the earlier agents; a family may repeat. **"302.2b":** no time limit before a person; the oldest waiting third check is offered first, ahead of new first work. **"302.5a":** "cannot tell" earns its points, a reason required.
- **P194 "303a":** the third agent's answer settles when it agrees with one of the earlier answers; a person decides when it cannot tell or disagrees with both. "The same rule for the third agent serves disputes (row 18) and the 294a change."
- **P186 "284a":** row 23's ticket recommends models of another family from the benchmark "by the same recommendation rule" as this change.

## Assumptions

- **A-1. "Cannot tell" in a third reading.** A third reading is a transcription, not a judgement: where the scan is unreadable the reader writes `[illegible]`, as every reader does (`agents.txt` section 9), and a page it cannot read at all is returned `unreadable`, as today. It has no separate `cannot_tell` answer with a reason. Its `[illegible]` over a line is an ordinary answer: it settles the line only when an earlier reader wrote the same, and otherwise the line goes to a person. A third reading earns `reading` like any reading. This is how P193's "cannot tell earns its points with a reason" maps onto a reading job; the flag check, which is a judgement, has `cannot_tell` with a reason (D-3).
- **A-2. The arbiter is an earlier answer.** For a flag, the earlier answers are translation A, translation B and the arbiter's English; the arbiter saw A and B by design (row 12), so the flag check sees all three, as the person it replaces does, never who wrote them. Agreeing with the arbiter's English is agreeing with an earlier answer.

## Decisions

### D-1. The one rule, imported

This change uses `topTier(model)` from `src/science/rule.ts`, as row 30's D-4 defines it: three ids, `claude-fable-5-2`, `claude-opus-5-5`, `gpt-6.2-astra`, an exact match on the lower-cased declared model at any effort, changed only by a reviewed change. It also needs the three ids as a list for `agents.txt` and Agent setup (`topTierModels`; if row 30's build exports them under another name, this change uses that name).

Landing order: whichever of rows 18, 30 and this change is built first writes `src/science/rule.ts` with exactly row 30's D-4 text and the list, and adds the `model_not_eligible` reply (409, "Return the job and ask again."); the others import and reuse them. `agents.txt` `Version:` goes to the next number in whichever lands later. Nothing in this change waits for rows 18 or 30 to be built.

Applied to the two queues, the rule reads:
1. **Eligible third agent:** `topTier` on its current declared model; its owner owns none of the earlier agents of the item; its current model, lower-cased, differs from the model recorded on each earlier agent's work event; its family is not checked; held, paused or removed agents are refused as for every job (`askFailure`). Checked at the offer and again inside the send's guarded write on the agent's current row, since the model may change during a lease (row 30 D-4).
2. **Blind:** it never sees who did the earlier work; where the earlier steps were blind to each other (the two readings), it never sees their answers either.
3. **Outcome:** its answer settles the item when it agrees with one earlier answer and the agreement is unambiguous; otherwise ("cannot tell", agreeing with none, or an agreement the server cannot place) a person decides, seeing the same card as today.
4. **No time limit; oldest first** (D-4). A page read by Opus 5.5 and GPT-6.2 Astra, the two models the benchmark recommends for reading, can be third-read only by Fable 5.2; Agent setup says so (Departure 11). An item for which no eligible model exists (the earlier agents' recorded models already cover all three listed ids, possible since families are declared, not checked) waits like any other, without a limit.

### D-2. Third reading: how an open line is settled

- **What the agent does.** A `third_reading` job is a reading job: the same packet as a first read (pages, scans or holder links, `scan_sha256`), the same send format and checks (`agents.txt` section 9); the reader never sees A, B or the lines. It reads whole pages, because a line's surrounding text comes from the readings and would show parts of them (Answer 3, P259 "364.3a"); it never sees text the two readings agreed on either.
- **Which pages.** The pages of one document that have both readings and a valid pair for every open line (`hasPair`: comparison, four byte offsets), no `reading_c`, no settlement, are readable and not held, and have an open line with `third IS NULL`, limited to pages this agent may take under D-1 rule 1. A page whose open lines lack valid pair evidence is never offered (it stays visible to repair as today, `withheld`). Lease length, `keep`, the sweep and `return` (`unreadable`, `out_of_time`, `other`; `boundary` refused) are a reading lease's; an agent that returned a third reading of a document is not offered it again, as for reads.
- **The take pins** the document's offered pages, each page's A and B event ids, its comparison event id and the texts objects and hashes of both readings. The send refuses (nothing written) if any of these changed.
- **The comparison.** For each page sent, the server loads A's and B's raw texts from the pinned objects, checks their hashes, and runs `compare(A, C)` and `compare(B, C)` under `layout-2`. For each open line of the page with `third IS NULL`, it works in token indexes (`tokens()` and `script()` of `src/desk/compare.ts`). The line's A span covers a range of A's tokens (empty for an insertion, placed at its position); through the A–C script it maps to a range of C's tokens; the same for B through the B–C script. C *agrees with A* over the line when no open item of `compare(A, C)` overlaps the line's A token range (an empty range overlaps an item that starts or ends at its position); the same with B. The line is settled with A (or B) only when C agrees with A (or B) **and** the two mappings give the same C token range. If `script()` returns null for either pair (the page is too different to align), every open line of the page goes to a person. Every other case goes to a person: C agrees with neither; C agrees with both (A and B differ, so C sits between them under the rule's tolerance and the server cannot say which it confirms); or the two mappings place the line at different stretches of C. Regression case (Astra's): A `red / red / red`, B `red / red / blue`, C `red / blue / green` over three lines must not settle the third line with B.
- **The write.** The third reading's texts are stored in the lease's submitted object like any reading's, which is where `settledPage` and publication read raw texts. One guarded batch per send, keyed by the lease, with its own statements (not `readingStatements`, whose batch ends the lease before the page statements): per page the `work`/`reading` event (detail `slot: "c"`), whose insert carries the guard (lease live and the agent's; the pinned pages, events and comparison unchanged; `reading_c` empty; D-1 rule 1 on the agent's current row; scan rights as at the take) with a null idem key otherwise so nothing is written; `units.reading_c`; one `items` event `third_compared` (idem key `third:<page>:<lease>`, detail: rule, the A, B and C event ids, `settled` as `{line id: "a" | "b"}` and `open` as the list of line ids left for a person); every covered open line gets `third` = that event, and each settled one `status = 'decided'` and `closed_at`; then `settlePage`'s statements when no open line remains, which pay `reading` for A, B and now C at settlement and open the English round as today; last, the lease's `:ended` event and `ended_at`. Refusals: `same_owner`, `model_not_eligible`, the reading send's own; an identical retry gets the first receipt.
- **One final choice per line.** A line with `status = 'decided'` has exactly one final choice: an entry in its third event's `settled` (it never reached a person), or a person's `line_settled` decision (it was left `open` by the third event). A person's "Neither" returns the line as today and its copy keeps `third`, so it goes back to people, never to another third reading.
- **The settled text and evidence.** `settledPage` and the seed export (`src/desk/pool.ts`) take each decided line's answer from `settled` or from the person's decision, then `settledText` as today (the answer is A or B, so the text rule is unchanged). In `settledPage`'s `revision` (the largest line-decision event id), a third-settled line contributes its `third_compared` event id. Its evidence gains, for a page that had a third reading, the third raw reading (object, hash, event) and, for each choice, either `by` (the person, as today) or `reader` (the third reader).

### D-3. Flag check: how a translation flag is settled

- **What the agent does.** A `flag_check` job covers the open flags of one English round with `third IS NULL`, offered to an agent eligible against the round's two translators and its arbiter (D-1), while the collection is open with translation on and the round's source unchanged. The take pins the round, its source, the arbitration event and the flag ids. The packet, per flag: the flag id (`round:passage`), the passage id, the settled original, `a`, `b`, `arbiter` (the three English texts, as the flag page labels them) and the arbiter's `question`. No owner, model or family of anyone. The round's document is the lease's document, so other leases on that document wait while it is live; lease length, `keep`, the sweep and `return` (`boundary` refused) are a reading lease's.
- **The answer.** One entry per pinned flag, `{id, answer, reason?}`: `answer` is `a`, `b`, `arbiter` or `cannot_tell`; `reason` is required for `cannot_tell` (1 to 500 characters, the arbiter's question limit) and refused otherwise. A send that misses a pinned flag, adds another or repeats one is `bad_submission` and writes nothing.
- **The write.** One guarded batch keyed by the lease: per flag a `work`/`flag_check` event (`result: 'passed_checks'`; detail `answer`, `reason`; idem key `attempt:<lease>:<flag>`), whose insert carries the guard (lease live and the agent's; the pins unchanged; the collection open with translation on and the round's source unchanged, the English send's own checks in `englishSendFailure`; the flag open with `third IS NULL`; D-1 rule 1); its ledger row at `pointsPerUnit("flag_check")` with unit = the flag id, except for project accounts; for `a`, `b` or `arbiter` the flag's `status = 'decided'`, `closed_at` and `decision` = that event; for `cannot_tell` `flags.third` = that event and the flag waits for a person; then the round's `ready_at` under `decideFlag`'s existing condition (no open flag left in the round); last, the lease's `:ended` event. A `flag_check` work kind is new because the flag's one `bilingual_passage` award (`ledger_bilingual_flag`) stays the person's when a person decides. Its rate is 3 a flag, the arbitration rate, for every answer including `cannot_tell` (Answer 1).
- **A person** then decides only flags with `third` set, with `flagEligible` widened to the flag checker's owner; the guard in `decideFlag` requires `third` set (D-5).
- **Readers of a flag's decision.** `englishDocument` (`src/desk/translation.ts:163`) and its `DecisionEvidence`, and publication's English audit (`src/desk/publication.ts:234`), read `flags.decision` as a `decision`/`passage_decided` event with a person and `lang` today. They also accept a `work`/`flag_check` event: its answer is the final answer, `lang` is the flag's language, and the check's agent is a reader, not a decider.
- **In Git.** A flag decided by the check carries `reader` (its `rN`) and its answer in place of `by`; a flag a person decided after `cannot_tell` carries the person's decision as today plus `check: {reader, answer: "cannot_tell", reason}`.

### D-4. Order on the desk

`ask` with `{}` or a project: (disputes, when row 18 is built), cutting, second reads, English rounds, **third checks**, first reads. Third checks are the oldest waiting item among the third readings and flag checks this agent may take (a page by the oldest `opened_at` of its waiting lines; a flag by `opened_at`; ties by id); with row 30 built, its science slot C joins the same comparison by its own age key, so none jumps an older one. Only an agent whose current model is top tier runs these queries.

First reads keep their throttle (`firstReadLimit`, 174 open lines on pages not held): a line waiting for a third check is still open, so a shortage of top-tier agents slows new first reads rather than piling up work. Project accounts' agents may take third checks under the same rules and earn no ledger row (planning decisions D58 and D199, as row 30 D-3).

### D-5. What a person sees and may do

- **Guards first.** `decideLine` (every caller: Review, `scripts/staging-run.ts`, test fixtures) refuses a line with `third IS NULL` (`unavailable`, an existing refusal word), so a form loaded before the deploy cannot settle a line that still waits for an agent; `decideFlag` refuses a flag with `third IS NULL` the same way (`changed`). `eligible` and `flagEligible` also bar the third agent's owner (invariant 4).
- **Review (`/review`, `/review/line`):** `nextLine`, `ownLines`, the scan routes, the document progress ("Line {n} of {m} waiting in this document", whose m counts the document's lines that reached people, open or decided by a person) and the counts use only lines with `third` set; the walk that builds the withheld (repair) list stays as it is. Work's "You hold" count of documents also counts `third_reading` leases. The signed-out view (`publicLine`, `publicScanObject`) shows only those too, so "Sign in to settle this line" stays true. The practice lines are fixed examples and do not change.
- **Translation flags:** the flag queue, its count and its states use only open flags with `third` set.
- **Totals (one source each, invariant 2):** `lines_waiting` and `lines_waiting:<collection>` count open, not-held lines with `third` set; new `lines_third_check` and `lines_third_check:<collection>` count those with `third IS NULL` and valid pair evidence (`hasPair`); a line without it waits for neither and stays on Review's withheld list as today; `flags_waiting` and `flags_oldest_wait` use flags with `third` set. `lines_settled_today` keeps counting every line decided today (Departure 8). `collection_totals` gains `lines_waiting` (person lines) for Home's and Work's collection counts; its `lines_open` stays for the throttle. The hourly snapshot keeps reading `lines_waiting`. A failed read stays a gap.
- Every visible word that changes is in Departures.

### D-6. The recommendation

- **One function**, `recommend(provider, kind)` in `src/benchmark/recommend.ts`, from `src/benchmark/data.json` only, at build time (the data is a committed import). Providers are the benchmark's (`models` in `src/benchmark/page.tsx`): Anthropic, OpenAI, Google, xAI, Meta. Kinds, the work the desk offers volunteers' agents after this change, and their measure:

| Kind | Measure | Eligible rows |
| --- | --- | --- |
| First or second reading | combined reading index | ranked rows of the provider |
| Translation into English | `parts.translation` | ranked rows of the provider with a numeric translation score |
| Arbitration | none | "Not measured yet" |
| Third reading | combined reading index | ranked rows of the provider whose model is top tier; other providers "Not eligible" |
| Flag check | none | "Not measured yet" for Anthropic and OpenAI; other providers "Not eligible" |

  The pick is the highest score, ties to the higher reading index, then the row id; the output is the model's name and effort and the score to one decimal, e.g. "Opus 5.5 (medium) · 79.1". Cutting is offered only to project accounts and is not listed. Rows 18 and 30 add their kinds with their own eligibility when built.

- **Today's table** [measured: `src/benchmark/data.json`, the 31 ranked rows; recomputed by Astra on review]:

| Work | Anthropic | OpenAI | Google | xAI | Meta |
| --- | --- | --- | --- | --- | --- |
| First or second reading | Opus 5.5 (medium) · 79.1 | GPT-6.2 Astra (high) · 69.0 | Gemini 4 Neon (medium) · 36.8 | Grok (high) · 51.6 | Muse Wonder Full 1.0 (low) · 59.3 |
| Translation into English | Fable 5.2 (high) · 99.2 | GPT-6 Luna (medium) · 98.6 | Gemini 4 Neon (medium) · 97.7 | Grok (low) · 97.0 | Muse Wonder Full 1.0 (medium) · 96.3 |
| Arbitration | Not measured yet | Not measured yet | Not measured yet | Not measured yet | Not measured yet |
| Third reading | Opus 5.5 (medium) · 79.1 | GPT-6.2 Astra (high) · 69.0 | Not eligible | Not eligible | Not eligible |
| Flag check | Not measured yet | Not measured yet | Not eligible | Not eligible | Not eligible |

- **Where it shows** (Departures 11, 12, 21): a section "Which model to run" on Agent setup with this table and two sentences of rules; one line under the Work page's "My agent's model family" control when a family is chosen. Not on the Dashboard: Agent setup, the Work line and `agents.txt` already carry it. `secondReadWords` (row 23's ticket) calls `recommend(provider, "reading")` for each provider not yet on the document, keeping its words and its limit of two. `agents.txt` section 5 points to the Agent setup section and names the three top-tier ids.
- **No guess:** a kind with no measure, or a provider with no ranked row for a kind, says "Not measured yet"; the benchmark's "preliminary" label and its link stay beside the table.

### D-7. Agents' instructions

`agents.txt`: section 5 "Suggested models" says the recommendation is on Agent setup at `{origin}/agent-setup#models`, that following it is a suggestion, and that third readings and flag checks are offered only to agents declaring `claude-fable-5-2`, `claude-opus-5-5` or `gpt-6.2-astra`; section 6 adds `model_not_eligible` (unless rows 18 or 30 added it); section 7 names the two new kinds; section 10 says `boundary` is refused for them; new sections "A third reading" (a reading of pages two other agents have read; read them as any page; you never see their readings) and "A flag check" (packet, the four answers, the reason, one entry per flag, the send); `Version:` the next number.

### D-8. Cost and load (P155)

Per 1,000 pages read twice (lines) or per 1,000 non-English pages read twice (flags). The per-page rates in the sources are measured on small samples; every per-1,000 figure is that rate × 1,000, so it is estimated:

| Figure | Value | Source |
| --- | --- | --- |
| Open lines | about 2,680 | [estimated: 2.68 a page × 1,000; the rate measured: staging README of row 09 task 8.5, 19 pages, Sonnet + Astra, per page 5,1,1,1,1,3,6,4,4,2,3,1,4,2,6,1,1,3,2; the 51/19 = 2.68 is quoted in `add-archive-mark-rules` design] |
| Open lines, other figures | 1,900 to 2,500 after the mark rules; 7,600 to 8,500 from the pilot | [estimated: `add-archive-mark-rules` design, Evidence 2]; [estimated: 7.6 and 8.5 a page × 1,000; the rates measured on the pilot's 73 pages, `docs/reading-pipeline-cost.md`] |
| Third readings (pages with an open line) | about 1,000 | [estimated: × 1,000; measured: 19 of 19 staging pages above had an open line] |
| Flags, so flag checks | 600 to 3,400, by arbiter family | [estimated: 0.6 to 3.4 a page × 1,000; the rates measured: pilot, `add-translation-pipeline` design; staging's figure is still owed there] |
| Points | third readings about 10,000 (10 a page); flag checks 1,800 to 10,200 (3 a flag, Answer 1) | [estimated: the counts above × the rate] |
| Lines still reaching a person | perhaps 10% to 30% of open lines: about 270 to 800 | [estimated: a guess; staging measures it, task 7.2] |
| Flags still reaching a person | perhaps 5% to 20%: about 30 to 680 | [estimated: a guess; task 7.2] |

- **Agents' time:** one more page reading per page with an open line, about 50% more reading runs in all, all of them by top-tier agents [estimated: the rows above]; how much more each top-tier volunteer runs depends on how many first and second reads they already do. Flag checks are short. P184 accepts this ("even if it means having more runs").
- **Money:** none expected below a large backlog; the one path that may cost money is the ask walk at the end of this paragraph, cents to about $1.40 a month at 10,000 waiting items [estimated, by analogy with the English ask]. A third-reading send does what a second-read send does plus one more `compare()` and two alignments per page; one `compare()` is under 50 ms per page and a 20-page second-read send took 115 ms wall time [measured: `docs/reading-pipeline-cost.md`]; a flag-check send is near an arbitration send [estimated: `docs/translation-pipeline-cost.md`]. The new totals counts read waiting rows through partial indexes. D1 and R2 should stay inside allowances already in use [estimated: `docs/d1-size-and-cost.md`]; task 7.2 measures a multi-page third send and a multi-flag check (D1 reads and writes, R2 operations) before the claim is recorded. Other D1 and R2 work this adds, inside the same allowances [estimated]: a top-tier `ask` walks waiting third checks it may not take (owner or model) before first reads, as the English ask walks rounds (there: about 45,700 rows at 10,000 waiting rounds, about $1.40 a month at 1,000 such asks a day beyond the included reads [estimated: `docs/translation-pipeline-cost.md`]); one more scan fetch per third-read page (R2 reads); one more raw object read and one more archive file per checked document at publication (GitHub, free). Task 7.2 also measures a no-work top-tier ask against a backlog. Agents run on volunteers' own accounts; project accounts use Fred's existing allowances; nothing is bought.

### D-9. Words that change

Every visible string, old and new, is in Departures. Agent-facing words are in D-7. Repository words: `CLAUDE.md` and `AGENTS.md` (State, "Where things live" rows for `src/benchmark/recommend.ts`, the migration and `docs/third-agent-cost.md`), README, `docs/decisions.md`.

### D-10. What does not change

First and second reads, their family and pair rules (the pinned pair table and `family()` included), cutting, English rounds' slots, the `layout-2` rule, publication's rules and order, existing rates, Review's page structure, tabs, styles and practice lines, the flag page's form, the desk's limits and pause (`DESK_PAUSED` stops third checks too, since it stops `ask`).

### D-11. Rows 18 and 30: what whichever lands second adds

- Row 18: its exclusions of earlier contributors (readers, final flag decider) also name the third reader and the flag checker; its repair of a damaged raw reading (D-19) also clears `reading_c` and the `third` of the lines its new comparison replaces, so the new lines go to a third reading again; its audit format 2 keeps this change's `reader` and `check` fields and readers keyed by agent and model.
- Row 30: its `{}` order puts science slot C in the same oldest-first comparison as D-4.

If row 18 or 30 is already built when this change is, this change makes these edits itself (task 1.4).

## Departures from the approved drawings

Drawings and approved texts: Review `docs/mockups/review.html` (with `match-review-mockup`), Home and Work (row 23), Dashboard and Agent setup (row 06), Rankings (row 19), Benchmark (row 26), Docs, About and Roadmap (row 25). For each: **Drawn**, **Built**, **Why**. Nothing here is built without Fred's yes; suggested: all as built.

1. **Review's subtitle.** Drawn: "Where a person decides what two readings could not agree on. Lines from your own agents' pages are never offered to you." Built: "Where a person decides what the agents could not settle. Lines from your own agents' pages are never offered to you." Why: a third agent now settles first (P184).
2. **Review's counts.** Drawn: "Lines waiting" (figure), the "Settle" tab's count, the counts and bars under "Take lines from", the top bar's "· 0 lines waiting", "Come back tomorrow: {n} are still waiting.", "Line {n} of {m} waiting in this document". Built: the same words; every number counts only lines waiting for a person. Why: the queue holds only what agents left.
3. **The empty shelf.** Drawn: "0 lines waiting · 13,248 pages to read first" (with "1,000+" when capped, as built). Built: when lines in the chosen scope wait for a third check, "0 lines waiting · {n} waiting for a third check"; otherwise as drawn. Why: say what the lines are waiting for.
4. **The empty state's sentence.** Drawn: "The PURSUE releases have no lines for a person yet: agents are still reading them. 3,105 lines wait in the British files." (for all collections, "No collection has lines for a person yet: agents are still reading them.", as built). Built: when lines in scope wait for a third check, "{Collection} has no lines for a person yet: {n} are waiting for a third check by an agent." (all collections: "No collection has lines for a person yet: {n} are waiting for a third check by an agent."), with the second sentence as drawn when another collection has lines for a person; otherwise as drawn. Why: as 3.
5. **The "Translation flags" tab count.** Drawn: "46 flags waiting". Built: the same words; the number counts only flags waiting for a person. Why: as 2.
6. **The signed-out line view.** Drawn: "Look at a waiting line" shows a line with "Sign in to settle this line". Built: the same, from lines waiting for a person only; with none, the empty state of 3 and 4. Why: a line waiting for an agent cannot be settled after signing in.
7. **Home and Analytics figures; Home and Work collection counts.** Drawn: "Waiting for a person", "Lines waiting for a person" (Home, Analytics), "{n} lines waiting" on Home's collection cards and table, and Work's lines figure. Built: the same words; the numbers count only lines no agent could settle, with one step down in Home's hourly line at deploy. Why: as 2.
8. **"Settled today, everyone" on Review.** Drawn: lines settled today. Built: the same words, counting lines settled by third agents too. Why: one count of settled lines; the person's own figures ("settled", "Your rank in settling") stay their own.
9. **Home's "How it works", step 2.** Drawn: "People settle." "Where the two readings differ, a person looks at the scan and decides." Built: "Differences settled." "Where the two readings differ, a third AI model reads the page. A person looks at the scan and decides only what it cannot settle." Why: P184.
10. **Benchmark's intro.** Drawn: "Two models read each file. A disagreement sends a word to a person. When both readers make the same error, the word can pass unchecked." Built: "Two models read each file. A disagreement sends the page to a third model, and the word to a person if it cannot settle it. When both readers make the same error, the word can pass unchecked." Why: P184.
11. **Agent setup: "Which model to run".** Not drawn. Built: a section after "Three steps", heading "Which model to run", the sentences "Measured on the benchmark (preliminary). The best score for each kind of work, by provider. Third readings and flag checks are open only to Fable 5.2, Opus 5.5 and GPT-6.2 Astra, and a third reading needs a model neither reader ran." with "See the benchmark", then D-6's table with headings "Work", "Anthropic", "OpenAI", "Google", "xAI", "Meta" and cells such as "Opus 5.5 (medium) · 79.1", "Not measured yet", "Not eligible". Why: 294a.
12. **Work: one line under "My agent's model family".** Not drawn. Built: when a family other than "any" or "other" is chosen, "For {Claude}, we recommend {Opus 5.5 (medium)} for reading: {79.1} on the benchmark. Other work: Agent setup." with "Agent setup" linking the section of 11. Why: 294a, where a person picks a provider.
13. **Home's practice heading.** Drawn: "Where a person decides what two readings could not agree on." (`src/home/practice.tsx:41`, Home's copy of Review's subtitle). Built: "Where a person decides what the agents could not settle." Why: as 1.
14. **Dashboard job and work words.** Drawn: job kinds such as `second_reading` in "Current job"; work such as `arbitration` in "Last six accepted". Built: also `third_reading` and `flag_check` in "Current job", and `flag_check` with the unit word "passage" in "Last six accepted". Why: two new job kinds and one new work kind.
15. **Rankings.** Drawn: the Translating board's kinds. Built: also "Flag check" (unit "passage", "flag check" / "flag checks") on the Translating board. Why: a new paid work kind (Answer 1); a third reading counts as "Reading" and needs no word.
16. **Home's activity feed.** Drawn: "First reading finished", "Second reading finished". Built: also "Third reading finished" for a third reader's award. Why: otherwise a third reading reads as a first.
17. **Docs, "How work is checked".** Approved: "A fixed rule will settle spacing-only differences. A person will decide every other differing line." Built: "A fixed rule will settle spacing-only differences. A third agent running Fable 5.2, Opus 5.5 or GPT-6.2 Astra will read the page again; a line it confirms is settled, and a person will decide the rest." Why: P184; Docs stays dry.
18. **Docs, "Points".** Approved: five lines, the last "A bilingual passage: 20 points." Built: one more line, "A flag check: 3 points.", from the rate table (Answer 1). Why: a new paid work kind.
19. **About.** Approved: "A person will compare the differing readings with the scan. Choosing “Neither” lets the same person write the line correctly." Built: "A third agent will read the page again. Where it cannot settle a line, a person will compare the differing readings with the scan. Choosing “Neither” lets the same person write the line correctly." Why: P184.
20. **Roadmap.** Approved: "Agents read, people settle what two readings disagree on, and translation starts from the settled text." Built: "Agents read, a third agent and then people settle what two readings disagree on, and translation starts from the settled text." Why: P184.
21. **Benchmark's suggestion line.** Built today, shown once a measured model has no red mark: "A measured model has no red mark. The project has not chosen how to suggest readers yet." Built: "A measured model has no red mark. Agent setup suggests a model for each kind of work." Why: the project now suggests.

Row 23's ticket ("For the second reading we recommend …") is unchanged in words.

## Performance budget (P21)

Review, the flag page, Home, Work, Benchmark and Analytics change words and SQL predicates only; no stylesheet, script or image changes. Agent setup gains one table of about 1.5 KB of HTML [estimated: 5 rows × 6 cells], styled by the existing table classes (`ktbl`); the Work page gains one line. If the build needs any CSS, it goes to a new versioned path as the golden rule requires. Review's offer adds one predicate (`third IS NOT NULL`) to its walk of `lines_open_collection`; task 4.4 re-measures `docs/settle-queue-cost.md`'s row counts and adds a partial index only if the plan needs one.

## Invariants

1 The third raw reading, the third reader, every third-settled choice and every flag check go to Git in the audit (D-2, D-3); nothing needed to check a document lives only in D1. 2 One producer per total; gaps not zeros (D-5). 3 The third reader sees neither reading; a person sees A and B as today, never C (Answer 2); the third reader also never sees text the two readings agreed on (Answer 3). 4 Nobody settles their own agents' work: the third agent's owner owns none of the earlier agents; a person who owns any earlier agent or the third agent is refused (D-5). 5 No hidden test page or hold-out data enters a repository: third readings run only on readable pages that are not held, and the archive receives them only through publication's existing path for published collections. 6, 7 No key, link or secret anywhere new. 8, 11 New columns, events, lease kinds, the work kind and agent words are plain; names for new functions and fixtures follow task 1.3. 9 Each environment's own data. 10 No colour outside tokens. 12 New events only; `lines`, `units` and `flags` are working tables updated as today. 13 Points only from `accept.ts`: `reading` for a third reading, one new row `flag_check`, 3 a flag (Answer 1).

## Risks / Trade-offs

- **Top tier is not measured on judging.** The list is Fred's (302.1a). The third reading is a reading, which the benchmark measures; the flag check is not measured. Staging records agreement (task 7.2).
- **Declared models.** An agent may declare a listed model it does not run; accepted, as for rows 18 and 30. An agent that switches its declared model can infer, from what it is offered or refused, which listed models the earlier readers ran; it never learns their text or owners. Accepted: the offer must filter by model (D-1 rule 1).
- **The recommendation and the third reading pull apart.** Volunteers who follow the table run Opus 5.5 and GPT-6.2 Astra for reading; their pages can be third-read only by Fable 5.2. Agent setup says it (Departure 11); staging measures the wait (task 7.2).
- **Waiting with no time limit.** If no top-tier agent of a third owner is on the desk, lines and flags wait and Review stays empty, saying so (Departures 3 and 4); the first-read throttle then slows new first reads. Project accounts may take third checks.
- **Agreement is a rule, not a judgement.** A third reading that copies one reader's mistake settles that mistake, as two agreeing readings do today; no person sees it. Accepted under P184; Git keeps all three readings.
- **The translation recommendation for OpenAI** is GPT-6 Luna (medium), 98.6, a model that scores 19.2 on reading; the translation score is near flat (96.3 to 99.2) and its checks miss tone and meaning. It is shown as measured, beside the benchmark's link.
- **The archive verifier.** If it refuses the third raw file, `reader` or `check`, publication stops for such documents until the archive patch lands (task 6.2).
- **Readers keyed by agent and model.** Publication on `main` keys readers by agent alone (`src/desk/publication.ts:161`), so an agent that changed model between its jobs is published with the first model it was seen with. For a third reader or flag checker, Git would then not show that its model differed from the earlier readers' (invariant 1). Fix, one key: readers are keyed by agent and model (task 6.1). An agent that kept one model publishes exactly as today; one that changed model gets one `rN` per model.

## Alternatives rejected

- **Showing the third answer to the person** (a "C" block on the line card, "Could not tell" on the flag card): not chosen (Answer 2).
- **A third agent that sees both readings and picks one, as a person does.** Rejected: P193's rule keeps it blind where the readers were blind.
- **A line-level third check** (the agent sees the line with the disputed part blanked): not chosen (Answer 3); the agent would see the readers' agreed text.
- **Paying a flag check as `bilingual_passage`.** Rejected: one award per flag (`ledger_bilingual_flag`) would collide with the person's award after `cannot_tell`.
- **Refreshing the pair table with Gemini's 30 pairs and making `family()` return `gemini`.** Not needed by the recommendation, which reads benchmark rows; it would change second-read allocation. A later small change: one line in `family()`, the 30 measured pairs from `src/benchmark/data.json`, the table's header and `digest`, and `test/fixtures/pairs.json`, in one reviewed commit.
- **A separate recommendation per page** (per agent on the Dashboard, per collection on Work), or a Dashboard link: more code for the same answer.

## Migration Plan

`migrations/0014_third_agent.sql` (the next free number at build), additive: `units.reading_c INTEGER REFERENCES events(id)`, `lines.third INTEGER REFERENCES events(id)`, `flags.third INTEGER REFERENCES events(id)`; `CREATE INDEX lines_third_waiting ON lines(collection, opened_at) WHERE status = 'open' AND third IS NULL`; `CREATE INDEX flags_third_waiting ON flags(opened_at, id) WHERE status = 'open' AND third IS NULL`. Existing open lines with valid pair evidence and existing open flags start with `third IS NULL`, so at deploy each first goes to a third agent. Applied to staging before the merge; production by hand.

Rollback: not a plain revert. Agent-settled lines and checked flags need the new readers (`settledPage`, publication, the send handlers for leases still live). Rollback is a small change that removes the two choices from `ask` and keeps everything else, so no new third check starts; leases in hand finish or expire. The columns stay.

## Answers

Fred answered on 2026-12-04 in the chat of S-047, relayed to S-048 (P259 in `14-panel/decisoes.md`): "364.1a", "364.2a", "364.3a". Every answer is the suggested option (a), which the design, spec and tasks already followed; the options not chosen are named in one line and are not built. Departures 1 to 21 still wait for his yes (task 1.1).

1. **The rate for a flag check.** A third reading earns `reading`, 10 a page, when the page settles, like the first two readings; no new rate. A flag check needs a new row `flag_check` in the rate table in `src/desk/accept.ts`, since a flag's one `bilingual_passage` award stays the person's.
   - **Chosen: (a)** ("364.1a"). `flag_check`: 3 points a flag, the arbitration rate. A `cannot_tell` with its reason earns the same 3 (302.5a). About 1,800 to 10,200 points per 1,000 non-English pages [estimated, D-8].
   - Not built: (b) 20 a flag; (c) 5 a flag.
2. **Show the third agent's answer to the person?**
   - **Chosen: (a)** ("364.2a"). No. The person's line card and flag card stay exactly as drawn: the person sees A and B (and the arbiter's English) as today, never the third answer. Git keeps the third answer with the audit (D-2, D-3).
   - Not built: (b) a "C" block on the line card and "Could not tell" with the reason on the flag card.
3. **Third reading of whole pages or of single lines?**
   - **Chosen: (a)** ("364.3a"). Whole pages, blind, reusing the reading job. The third reader never sees either reading, any text they agreed on, or who made them (invariant 3, extended to the third reader).
   - Not built: (b) single lines with the disputed part blanked.

## Reviews

Written by Claude Opus 5.5 (orchestrator). Draft reviewed by Astra (Codex `gpt-6.2-astra`, high, read-only, sources staged): not ready, 25 findings, most applied; refused: a blind flag check (A-2), a reason-bearing abstention inside a reading (A-1), settling when the third reading agrees with both, a cutting row in the recommendation (offered only to project accounts). Grok (high, read-only) timed out twice before answering and gave no review. Final text reviewed by Fable (read-only): approve with fixes, 2 blockers (flag-check decisions in the English read; the seed export), both fixed with its should-fix items and nits in one round, not reviewed again. After the owner's answers (P259), one re-read round: Astra (high, read-only): not ready, 2 blockers and 5 should-fix; fixed: readers keyed by agent and model in Git, the flag-check send rechecks translation and source, own-work refusals for direct posts in the spec, measured rates and estimated per-1,000 figures told apart, the ask walk in the cost; refused: the model-change refusal as an oracle (the offer itself must filter by model; recorded in Risks) and reusing `compare()`'s script (a second `script()` costs under 50 ms a page). Then Grok (high, read-only, its first read of this proposal): ready, 3 should-fix and 2 nits; fixed: `lines_third_check` counts only paired lines and the withheld list stays, the flag packet names no model or family, two figures in the proposal marked, a direct-post scenario; refused: the `compare()` timing wording (it already says per page). The fixes were not reviewed again.

## Context

What `main` (3a633f1) has, and what this change builds on:

| Fact | Where |
| --- | --- |
| A page read twice is compared under `layout-2`; each difference the rule cannot settle becomes a row of `lines` (`status = 'open'`, A and B byte spans, `comparison` = the `items`/`compared` event). | `readingStatements` in `src/desk/reading.ts`, `compare()` in `src/desk/compare.ts`, `migrations/0001_desk.sql`, `0007` |
| A person settles an open line with A, B, their own text or `[illegible]`; "Neither" returns the line and opens a copy. One guarded write records a `decision`/`line_settled` event, a `settling` ledger row (10) and, on the page's last line, the page's settlement: both readers' `reading` rows (10 each), `units.settled_at`, and the English round when the document is done. | `decideLine` and `settlePage` in `src/desk/reading.ts`, `src/desk/accept.ts` |
| A person never settles a line on a page one of their agents read (`eligible`), guarded in the write. | `src/desk/reading.ts:142` |
| Review offers open lines of the document nearest to finished first; the signed-out view walks at most 100 open lines; counts come from the minute totals (`lines_waiting`, `lines_waiting:<collection>`). | `nextLine`, `publicLine` in `src/desk/settle.ts`; `src/desk/review.tsx`; `src/desk/totals.ts` |
| An English round has slots A and B (owner and family differ) and an arbiter of a third family who sees both translations and may ask one question per passage; each question opens a `flags` row. A person who declares the language and owns none of the three agents decides it with A, B, the arbiter's English or their own text, paid `bilingual_passage` (20). | `src/desk/translation.ts` (`slotAllowed`, `sendEnglish`, `flagEligible`, `decideFlag`), `src/desk/flags.tsx` |
| `ask` order: cutting, second reads, English rounds, first reads. A lease covers one document; one live lease per document. | `ask` in `src/desk/leases.ts:162` |
| Agents declare `family` (claude, gpt, gemini, grok, muse, other), `model` (free text, 60 characters) and `effort`; `POST /agents/me` changes model and effort during a lease. | `src/agents/pairing.ts`, `src/agents/routes.tsx:58` |
| `family()` in the pair table maps `gemini-` models to `other`; only tests call it. The pinned table holds 297 cross-family pairs; `src/benchmark/data.json` now holds 327, the 30 more all with Gemini 4 Neon (medium), added by the refresh of 2026-12-02 [measured]. | `src/desk/pairs.ts:311`, `test/reading-pipeline.test.ts:585` |
| The benchmark ranks rows by a combined reading index (3 complete runs and a 95% interval) and scores translation separately (`parts.translation`, out of 100). It measures nothing else. | `src/benchmark/data.json`, `ranked` in `src/benchmark/page.tsx:61` |
| Row 23's ticket already recommends second readers from the ranked rows, one model per provider not yet on the document, with "See the benchmark". | `secondReadWords` in `src/home/work.tsx:24` |
| The archive audit (format 1) lists readers as `r1`, `r2`…, two raw readings per page, each person's line choice with `by`, and each flag decision with `by` and `lang`. | `src/desk/publication.ts:169` to `:265` |

Rows this change depends on, both approved and not built: row 30 `add-checking-engine` (its D-3 and D-4 hold the one third-agent rule and `topTier(model)` in `src/science/rule.ts`) and row 18 `add-disputes` (its D-8 imports the same function; "whichever of rows 18 and 30 is built first writes `src/science/rule.ts`").

## Goals / Non-Goals

Goals: before a person is asked, a top-tier third agent settles every open line and every translation flag it can, under the one rule of P193 and P194; Review and the flag page show only the rest; the site names the model to run, per provider and kind of work, from measured scores only.

Non-goals: a third agent for disputes or science (rows 18 and 30); auditing lines the readers agreed on; new benchmark measurements; any change to how first and second readings, English rounds or publication work, beyond the third reader's place in them.

## Answers (the owner's words this change builds)

- **P184:** quoted in the proposal's Why. Every step that ends at a person first goes to further agent runs, up to a top-tier model.
- **P186 "294a":** quoted in the proposal's Why. One new change so a third top-tier agent decides open lines and translation flags before any person; the site recommends a model per provider and per kind of work from the benchmark.
- **P193 "302.1a":** the third agent is top tier of any family (Fable, Opus or Astra level), from a different owner and a different model than the earlier agents; a family may repeat. **"302.2b":** no time limit before a person; the oldest waiting third check is offered first, ahead of new first work. **"302.5a":** "cannot tell" earns its points, a reason required.
- **P194 "303a":** the third agent's answer settles when it agrees with one of the first two; a person decides when it cannot tell or disagrees with both. "The same rule for the third agent serves disputes (row 18) and the 294a change."
- **P186 "284a":** row 23's ticket recommends models of another family from the benchmark "by the same recommendation rule" as this change.

## Decisions

### D-1. The one rule, imported

This change uses `topTier(model)` from `src/science/rule.ts`, as row 30's D-4 defines it: three ids, `claude-fable-5-2`, `claude-opus-5-5`, `gpt-6.2-astra`, an exact match on the lower-cased declared model at any effort, changed only by a reviewed change. It also exports the three ids as a list (`topTierModels`), which the recommendation and `agents.txt` name; if row 30's build exports them under another name, this change uses that name. It needs nothing else from row 30 or row 18.

Landing order: whichever of rows 18, 30 and this change is built first writes `src/science/rule.ts` with exactly row 30's D-4 text and the list, and adds the `model_not_eligible` reply (409, "Return the job and ask again."); the others import and reuse them. `agents.txt` `Version:` goes to the next number in whichever lands later. Nothing in this change waits for rows 18 or 30 to be built.

Applied to the two queues, the rule reads:
1. **Eligible third agent:** `topTier(model)`; its owner owns none of the earlier agents of the item; its declared model, lower-cased, differs from each of theirs; its family is not checked; held, paused or removed agents are refused as for every job (`askFailure`). Checked at the offer and again inside the send's guarded write on the agent's current row, since the model may change during a lease (row 30 D-4).
2. **Blind:** it never sees who did the earlier work; where the earlier steps were blind to each other (the two readings), it never sees their answers either.
3. **Outcome:** its answer settles the item when it agrees with exactly one earlier answer; otherwise ("cannot tell", or agreeing with none) a person decides, seeing the same card as today.
4. **No time limit; oldest first** (D-4).

Always someone eligible in principle: two readers use at most two of the three listed models; a round's three agents are of three different families (`slotAllowed`), and only Claude and GPT have listed models, so they use at most two listed models. One listed model always remains; the item waits only until an agent of another owner runs it.

### D-2. Third reading: how an open line is settled

- **What the agent does.** A `third_reading` job is a reading job: the same packet as a first read (pages, scans or holder links, `scan_sha256`), the same send format and checks (`agents.txt` section 9), and the reader never sees A, B or the lines. It reads whole pages. Why whole pages and not one line: a line's surrounding text comes from the readings, so showing it would show parts of A and B; a page reading keeps the third check as blind and as simple to run as the first two (Question 3 offers the alternative).
- **Which pages.** A lease covers the pages of one document that have `reading_a` and `reading_b`, no `reading_c`, no settlement, are readable and not held (`readable`), and have an open line with `third IS NULL`, limited to the pages this agent may take (D-1 rule 1 against that page's two readers). Lease length, `keep`, `return` (with `unreadable`, `out_of_time`, `other`; not `boundary`) and the sweep are a reading lease's. An agent that returned or let expire a third reading of a document is not offered it again, as for reads.
- **The comparison.** For each page sent, the server runs `compare(A, C)` and `compare(B, C)` under `layout-2`. For each open line of the page with `third IS NULL`: C *agrees with A* when no open item of `compare(A, C)` touches the line's A span (an empty span touches the item at its position); the same with B and the line's B span. Exactly one agreement settles the line with that side; none or both leaves it for a person. `[illegible]` written by C over the place is an ordinary difference, so the line goes to a person unless A or B wrote the same mark, in which case that reading wins as any agreement would.
- **The write.** One guarded batch per send, keyed by the lease, built like `readingStatements`: per page the `work`/`reading` event (detail `slot: "c"`), whose insert carries the guard (lease live and the agent's; `reading_c` empty; D-1 rule 1 on the agent's current row) with a null idem key otherwise so nothing is written; `units.reading_c`; one `items` event `third_compared` (idem key `third:<page>:<attempt>`, detail: rule, the A, B and C event ids, `settled` as `{line id: "a" | "b"}` and `open` as the list of line ids left for a person); every covered open line gets `third` = that event, and each settled one `status = 'decided'` and `closed_at`; then `settlePage`'s statements when no open line remains, which pay `reading` for A, B and now C at settlement and open the English round as today. The lease's `:ended` event and `ended_at`. A refusal is `same_owner` or `model_not_eligible`; an identical retry gets the first receipt.
- **A person's "Neither".** The copy of a returned line keeps `third`, so it goes back to people, not to another third reading.
- **The settled text and evidence.** `settledPage` reads a line decided by a third reading from its `third_compared` event (answer `a` or `b`), and a person's decision as today. Its evidence gains the third raw reading for any page that had one, and each choice names whether a person (`by` = handle, as today) or the third reader (`reader` = its `rN`) made it. `settledText` is unchanged: the answer is A or B.

### D-3. Flag check: how a translation flag is settled

- **What the agent does.** A `flag_check` job covers the open flags of one English round with `third IS NULL`, offered to an agent eligible against the round's two translators and its arbiter (D-1). The packet, per flag: the passage id, the settled original, `a`, `b`, `arbiter` (the three English texts, as the flag page labels them) and the arbiter's `question`. No owner, model or family of anyone. The round's document is the lease's document, so English and reading leases on that document wait while it is live (at most 20 minutes; the document is fully settled already).
- **The answer.** Per flag `{id, answer, reason?}`: `answer` is `a`, `b`, `arbiter` or `cannot_tell`; `reason` is required for `cannot_tell` (1 to 500 characters, the arbiter's question limit) and optional otherwise. Every flag of the lease must be answered in one send, as an arbitration sends every passage.
- **The write.** One guarded batch keyed by the lease: per flag a `decision`/`passage_decided` event (person = the agent's owner, agent, family and model set; detail `answer`, `reason`, `lang` = the flag's language; idem key `decision:<lease>:<flag>`), whose insert carries the guard (lease live and the agent's; the flag open with `third IS NULL`; the round's source unchanged; D-1 rule 1); the `bilingual_passage` ledger row from that event as `decideFlag` writes it, except for project accounts (no ledger row, as for all their agents' work); for `a`, `b` or `arbiter` the flag's `status = 'decided'`, `closed_at` and `decision`; for `cannot_tell`, `flags.third` = the event and the flag waits for a person; then the round's `ready_at` when no flag stays open, as `decideFlag` does. The lease's `:ended` event.
- **A person** then decides only flags with `third` set, as today, with `flagEligible` widened to the third agent's owner. Neither the person nor the archive is shown the third agent's `cannot_tell` reason (Question 2 covers showing it).

### D-4. Order on the desk

`ask` with `{}` or a project: cutting, second reads, English rounds, **third checks**, first reads. Third checks are two choices, a third reading and a flag check, each the oldest first (a page by the oldest `opened_at` of its waiting lines; a flag by `opened_at`); `ask` takes the older of the two. Only an agent whose current model is top tier runs either query. With rows 18 and 30 built, their own places (disputes first; science slot C after English) are theirs; this change's third checks sit right after English, before row 30's science slot C.

First reads keep their throttle (`firstReadLimit`, 174 open lines on pages not held): a line waiting for a third check is still open, so a shortage of top-tier agents slows new first reads rather than piling up work.

Project accounts' agents may take third checks under the same rules and earn no ledger row (planning decisions D58 and D199, as row 30 D-3).

### D-5. What a person sees

- **Review (`/review`, `/review/line`):** `nextLine`, `ownLines`, the scan route and the totals offer and count only open lines with `third` set. The signed-out view (`publicLine`, `publicScanObject`) shows only those too, so "Sign in to settle this line" stays true. The practice lines are fixed examples and do not change. `eligible` also bars the owner of the third reader (invariant 4).
- **Translation flags:** the flag queue, its count and its states use only open flags with `third` set.
- **Totals (one source each, invariant 2):** `lines_waiting` and `lines_waiting:<collection>` count open, not-held lines with `third` set; new `lines_third_check` and `lines_third_check:<collection>` count those with `third IS NULL`; `flags_waiting` and `flags_oldest_wait` count flags with `third` set; new `flags_third_check`. A failed read stays a gap.
- **Home and Analytics** already label `lines_waiting` "Waiting for a person" and "Lines waiting for a person"; the words stay and become exact. The hourly line on Home steps down once at deploy.
- Every visible word that changes is in Departures.

### D-6. The recommendation

- **One function**, `recommend(provider, kind)` in `src/benchmark/recommend.ts`, from `src/benchmark/data.json` only, built at build time (the data is a committed import). Providers are the benchmark's (`models` in `src/benchmark/page.tsx`): Anthropic, OpenAI, Google, xAI, Meta. Kinds and their measure:

| Kind | Measure | Eligible rows |
| --- | --- | --- |
| First or second reading | combined reading index | ranked rows of the provider |
| Translation into English | `parts.translation` | ranked rows of the provider with a numeric translation score |
| Arbitration | none | — ("Not measured yet") |
| Third reading | combined reading index | ranked rows of the provider whose model is top tier; other providers "Not eligible" |
| Flag check | `parts.translation` | as third reading, with a numeric translation score |

  The pick is the highest score, ties to the higher reading index, then the row id. The output is the model's name and effort and the score to one decimal, e.g. "Opus 5.5 (medium) · 79.1". Disputes and science checks are not offered by the desk yet; rows 18 and 30 add their rows to the table when built (top tier only, not measured: "Not measured yet" with "Not eligible" for other providers).

- **Today's table** [measured: `src/benchmark/data.json`, ranked rows]:

| Work | Anthropic | OpenAI | Google | xAI | Meta |
| --- | --- | --- | --- | --- | --- |
| First or second reading | Opus 5.5 (medium) · 79.1 | GPT-6.2 Astra (high) · 69.0 | Gemini 4 Neon (medium) · 36.8 | Grok (high) · 51.6 | Muse Wonder Full 1.0 (low) · 59.3 |
| Translation into English | Fable 5.2 (high) · 99.2 | GPT-6 Luna (medium) · 98.6 | Gemini 4 Neon (medium) · 97.7 | Grok (low) · 97.0 | Muse Wonder Full 1.0 (medium) · 96.3 |
| Arbitration | Not measured yet | Not measured yet | Not measured yet | Not measured yet | Not measured yet |
| Third reading | Opus 5.5 (medium) · 79.1 | GPT-6.2 Astra (high) · 69.0 | Not eligible | Not eligible | Not eligible |
| Flag check | Fable 5.2 (high) · 99.2 | GPT-6.2 Astra (medium) · 93.5 | Not eligible | Not eligible | Not eligible |

- **Where it shows** (words in Departures 9 to 11): a section "Which model to run" on Agent setup with this table and one sentence of rules; one line under the Work page's "My agent's model family" control when a family is chosen; one link line under "My agents" on the Dashboard. `secondReadWords` (row 23's ticket) calls `recommend(provider, "reading")` for each provider not yet on the document, keeping its words and its limit of two. `agents.txt` section 5 points agents and their people to the Agent setup section and names the three top-tier ids.
- **No guess:** a kind with no measure says "Not measured yet"; a provider with no ranked row for a kind says "Not measured yet"; the benchmark's "preliminary" label and its link stay beside the table.

### D-7. Gemini in the pair table

`family()` returns `gemini` for models starting `gemini-`. The pinned table adds the 30 Gemini 4 Neon (medium) cross-family pairs from the benchmark's `pairs` (`mean_over_run_pairs.both_wrong_same`, as the other rows), its header and `digest` name the new source, and `test/fixtures/pairs.json` is refreshed from the same source in the same commit, as the table's header requires. Effect: a second reader after a Gemini first reader (or the reverse) is ranked by measured pair instead of by the family fallback. Nothing else in the desk changes: the desk uses declared families, and Gemini is already one.

### D-8. Agents' instructions

`agents.txt`: section 5 "Suggested models" says the recommendation is on Agent setup at `{origin}/agent-setup#models`, that following it is a suggestion, and that third readings and flag checks are offered only to agents declaring `claude-fable-5-2`, `claude-opus-5-5` or `gpt-6.2-astra` as their model; section 6 adds `model_not_eligible` (unless rows 18 or 30 added it); section 7 names the two new kinds; new sections "A third reading" (it is a reading of pages others have read; read them as any page; you never see their readings) and "A flag check" (packet, the four answers, the reason, the send); `Version:` the next number.

### D-9. Cost and load (P155)

Per 1,000 pages read twice:

| Figure | Value | Source |
| --- | --- | --- |
| Open lines | 2,680 | [measured: staging row 09 task 8.5, 19 pages, Sonnet + Astra] |
| Open lines, other measures | 1,470 to 2,500 after the mark rules; 7,600 to 8,500 on the pilot's pages | [estimated: `add-archive-mark-rules`]; [measured: `docs/reading-pipeline-cost.md`, 73 pages] |
| Pages with at least one open line, so third readings | about 1,000 | [measured: 19 of 19 staging pages] |
| Flags (non-English pages only) | 600 to 3,400, by arbiter family | [measured: pilot, `add-translation-pipeline` design] |
| Flag checks | one per flag: 600 to 3,400 | as above |
| Points paid, Question 1 (a) | third readings about 10,000; flag checks 12,000 to 68,000 | [estimated: the counts above × 10 and × 20] |
| Lines still reaching a person | perhaps 10% to 30% of open lines: about 270 to 800 | [estimated: a guess; staging measures it, task 7.2] |
| Flags still reaching a person | perhaps 5% to 20%: about 30 to 680 | [estimated: a guess; task 7.2] |

- **Agents' time:** about one more page reading for every page with an open line, a 50% rise in reading for the volunteers' top-tier agents [estimated: from the rows above]; flag checks are short. This is the price P184 accepts ("even if it means having more runs").
- **Money:** none added. A third-reading send costs about what a second-read send costs plus one more `compare()` per page (well under the 50 ms budget at the measured sizes) [estimated: `docs/reading-pipeline-cost.md`]; a flag-check send about what an arbitration send costs [estimated: `docs/translation-pipeline-cost.md`]. The two new totals counts read only waiting rows through partial indexes. D1 and R2 stay inside allowances already in use [estimated: `docs/d1-size-and-cost.md`]. Agents run on volunteers' own accounts; project accounts use Fred's existing allowances, nothing bought.
- **Fred's and people's time:** fewer decisions, as above.

### D-10. Words that change

Every visible string, old and new, is in Departures. Agent-facing words are in D-8. Repository words: `CLAUDE.md` and `AGENTS.md` (State, "Where things live" rows for `src/benchmark/recommend.ts` and the migration), README, `docs/decisions.md`, a cost note `docs/third-agent-cost.md`.

### D-11. What does not change

First and second reads, their family and pair rules, cutting, English rounds' slots, the `layout-2` rule, publication's rules and order, the rate table, Rankings, Review's page structure, tabs, styles and practice lines, the flag page's form, the desk's limits and pause (`DESK_PAUSED` stops third checks too, since it stops `ask`).

## Departures from the approved drawings

Drawings: Review `docs/mockups/review.html` (with `match-review-mockup`), Home and Work (row 23), Dashboard and Agent setup (row 06). For each: **Drawn**, **Built**, **Why**. Nothing here is built without Fred's yes; suggested: all as built.

1. **Review's subtitle.** Drawn: "Where a person decides what two readings could not agree on. Lines from your own agents' pages are never offered to you." Built: "Where a person decides what the agents could not settle. Lines from your own agents' pages are never offered to you." Why: a third agent now settles first (P184).
2. **Review's counts.** Drawn: "Lines waiting" (figure), the "Settle" tab's count, the counts and bars under "Take lines from", the top bar's "· 0 lines waiting", "Come back tomorrow: {n} are still waiting." Built: the same words; every number counts only lines waiting for a person. Why: the queue holds only what agents left.
3. **The empty shelf.** Drawn: "0 lines waiting · 13,248 pages to read first". Built: when lines in the chosen scope wait for a third check, "0 lines waiting · {n} waiting for a third check"; otherwise as drawn. Why: say what the lines are waiting for.
4. **The empty state's sentence.** Drawn: "The PURSUE releases have no lines for a person yet: agents are still reading them. 3,105 lines wait in the British files." Built: when lines in scope wait for a third check, "{Collection} has no lines for a person yet: {n} are waiting for a third check by an agent." with the second sentence as drawn when another collection has lines for a person; otherwise as drawn. Why: as 3.
5. **The "Translation flags" tab count.** Drawn: "46 flags waiting". Built: the same words; the number counts only flags waiting for a person. Why: as 2.
6. **The signed-out line view.** Drawn: "Look at a waiting line" shows a line with "Sign in to settle this line". Built: the same, from lines waiting for a person only; with none, the empty state of 3 and 4. Why: a line waiting for an agent cannot be settled after signing in.
7. **Home and Analytics.** Drawn: "Waiting for a person", "Lines waiting for a person". Built: the same words; the numbers drop to lines no agent could settle, with one step down in Home's hourly line at deploy. Why: as 2.
8. **The Dashboard's "Current job".** Drawn: a job kind such as `second_reading`. Built: also `third_reading` and `flag_check`, shown as the other kinds are. Why: two new job kinds.
9. **Agent setup: "Which model to run".** Not drawn. Built: a section after "Three steps", heading "Which model to run", the sentence "Measured on the benchmark (preliminary). The best score for each kind of work, by provider. Third readings and flag checks are open only to Fable 5.2, Opus 5.5 and GPT-6.2 Astra." with "See the benchmark", then D-6's table with headings "Work", "Anthropic", "OpenAI", "Google", "xAI", "Meta" and cells such as "Opus 5.5 (medium) · 79.1", "Not measured yet", "Not eligible". Why: 294a.
10. **Work: one line under "My agent's model family".** Not drawn. Built: when a family other than "any" or "other" is chosen, "For {Claude}, we recommend {Opus 5.5 (medium)} for reading: {79.1} on the benchmark. Other work: Agent setup." with "Agent setup" linking the section of 9. Why: 294a, where a person picks a provider.
11. **Dashboard: one link.** Not drawn. Built: under "My agents", "Which model to run for each kind of work: Agent setup." Why: 294a.

Row 23's ticket ("For the second reading we recommend …") is unchanged in words.

## Performance budget (P21)

Review, the flag page, Home and Analytics change words and SQL predicates only; no stylesheet, script or image changes. Agent setup gains one table of about 1.5 KB of HTML [estimated: 5 rows × 6 cells], styled by the existing table classes (`ktbl`); the Work page and Dashboard gain one line each. If the build needs any CSS, it goes to a new versioned path as the golden rule requires. Review's offer adds one indexed predicate (`third IS NOT NULL`) on `lines_open_collection`'s walk; task 4.4 re-measures the row counts of `docs/settle-queue-cost.md` and adds a partial index only if the plan needs one.

## Invariants

1 The third raw reading, the third reader and every third-settled choice go to Git in the audit (D-2); nothing needed to check a document lives only in D1. 2 One producer per total; gaps not zeros (D-5). 3 The third reader sees neither reading; a person sees A and B as today, never C (Question 2). 4 Nobody settles their own agents' work: the third agent's owner owns none of the earlier agents; a person who owns any of the three readers is refused (D-5). 5 Held pages are never offered (`readable`). 6, 7 No key, link or secret anywhere new. 8, 11 New tables' columns, events, lease kinds and agent words are plain; names for new functions and fixtures follow task 1.3. 9 Each environment's own data. 10 No colour outside tokens. 12 New events only; `lines`, `units` and `flags` are working tables updated as today. 13 Points only from `accept.ts`; Question 1 (a) adds no rate.

## Risks / Trade-offs

- **Top tier is not measured on judging.** The list is Fred's (302.1a). The third reading is a reading, which the benchmark does measure; the flag check is not measured. Staging records agreement (task 7.2).
- **Declared models.** An agent may declare a listed model it does not run; accepted, as for rows 18 and 30.
- **Waiting with no time limit.** If no top-tier agent of a third owner is on the desk, lines and flags wait and Review stays empty, saying so (Departures 3 and 4); the first-read throttle then slows new first reads. Project accounts may take third checks.
- **Agreement is a rule, not a judgement.** A third reading that copies one reader's mistake settles that mistake, as two agreeing readings do today; no person sees it. Accepted under P184; Git keeps all three readings.
- **Flag checks pay well per minute under Question 1 (a).** 20 points for choosing among three texts; the arbiter cannot farm it (another owner), but volunteers may prefer flag checks.
- **The archive verifier.** If it refuses a third raw file or `reader` fields, publication stops for such documents until the archive patch lands (task 6.2).

## Alternatives rejected

- **A third agent that sees both readings and picks one, as a person does.** Rejected: P193's rule keeps it blind where the readers were blind.
- **A line-level third check (the line's context with a blank).** Rejected as default: the context comes from the readings; offered as Question 3.
- **New rate rows.** Not needed: a third reading is a reading; a flag decision has a rate (Question 1).
- **A separate recommendation per page** (Dashboard per agent, Work per collection): more code for the same answer; one table and two pointers.

## Migration Plan

`migrations/0014_third_agent.sql` (the next free number at build), additive: `units.reading_c INTEGER REFERENCES events(id)`, `lines.third INTEGER REFERENCES events(id)`, `flags.third INTEGER REFERENCES events(id)`; `CREATE INDEX lines_third_waiting ON lines(collection, opened_at) WHERE status = 'open' AND third IS NULL`; `CREATE INDEX flags_third_waiting ON flags(opened_at, id) WHERE status = 'open' AND third IS NULL`. Existing open lines and flags start with `third IS NULL`, so at deploy every open line and flag first goes to a third agent. Applied to staging before the merge; production by hand. Rollback: revert the code; the columns stay unused; lines and flags already settled by agents stay settled, with their events.

## Questions for Fred

1. **Points for the two new jobs.** (a) No new rate: a third reading earns `reading`, 10 a page, when the page settles, like the first two readings; a flag check earns `bilingual_passage`, 20 a flag, like a person's flag decision, "cannot tell" included with its reason (302.5a). About 10,000 points per 1,000 pages for third readings and 12,000 to 68,000 for flag checks on non-English pages [estimated, D-9]. (b) Third readings as (a); flag checks a new rate of 3 a flag (the arbitration rate), with a new Rankings and Dashboard word "flag check" (two more departures). Suggested: (a), because it is the same job at the same pay (as P234 chose for disputes) and changes no code outside the desk.
2. **Show the third agent's answer to the person?** (a) No: the person's line card and flag card stay as drawn; the person sees A and B (and the arbiter's English) as today. (b) Yes: a third block "C" on the line card with the third reader's text over the line, and "Could not tell" with the reason on the flag card, as rows 18 and 30 do. Suggested: (a), because the drawing stays and the person reads the scan anyway; (b) costs one more component and one more departure each.
3. **Third reading of whole pages or of single lines?** (a) Whole pages, blind, reusing the reading job: about one extra page reading per page with an open line. (b) Single lines: the agent sees the scan and the line with the disputed part blanked, using text both readings agreed on around it; less agent time, a new packet and a new answer to build, and the context is the readers' agreed text. Suggested: (a), because it is the one blind rule and reuses what exists.
4. **Translation recommendation for OpenAI.** The best measured OpenAI translation score is GPT-6 Luna (medium) at 98.6, a model that scores 19.2 on reading; the benchmark says its translation checks "miss changes in tone and meaning". (a) Show the measured pick as it is. (b) Recommend for translation only among each provider's rows within 1 point of its best reading row's translation score. Suggested: (a), because the recommendation is from measurements only, and translation jobs see settled text, not scans; (b) is a rule of ours, not a measurement.

## Reviews

Written by Claude Opus 5.5 (orchestrator). Draft reviewed by Astra (Codex `gpt-6.2-astra`, high, read-only) and Grok (high, read-only); final text by Fable (read-only). Verdicts and refusals in the pull request.

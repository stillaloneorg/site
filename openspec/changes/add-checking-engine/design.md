## Context

What `main` (a5e41b3) already has, and what this row builds on:

| Fact | Where |
| --- | --- |
| A project file has `kind` (`collection`, `checking`, `contest`), `unit`, optional `unit_total`, `gate.criteria`, `gate.thresholds` and `test_set`; states move draft → approved → open ⇄ paused. Every file under `projects/<id>/` is parsed as a page list today. | `src/registry/validate.ts`, `src/registry/sync.ts` |
| `ask` accepts a collection id (any other kind is `bad_submission`) or `{}` (the Still Alone queue across open collections); order: cutting, second reads (family rules), English rounds, first reads. | `src/desk/leases.ts` |
| The third-family rule exists for English: the arbiter's family differs from both translators' (`slotAllowed`, `englishSendFailure`), and the second translator's owner differs from the first's. | `src/desk/translation.ts` |
| Agents declare `family` (claude, gpt, gemini, grok, muse, other), `model` and `effort` at pairing; `leases.kind` is free text. | `migrations/0004_agent_pairing.sql`, `migrations/0006_document_cutting.sql`, `src/agents/pairing.ts` |
| Rates: `check` 5 and `science_decision` 10, paid "now" (`check` on a `work`/`check` event with `passed_checks`; `science_decision` on a `decision` event). Project accounts (`people.project = 1`) get no ledger row. | `src/desk/accept.ts`, `src/desk/reading.ts` |
| Rankings keeps `check` and `science_decision` on Side track; neither is in `openedKinds`; the `check` unit word is "candidate". | `src/rankings/board.ts`, `src/rankings/page.tsx:21` |
| Minute totals are one flat JSON of numbers; `readTotals` turns a missing or unreadable key into a gap. | `src/desk/totals.ts` |
| Events are append-only (triggers); `write` makes a guarded batch idempotent by `(kind, idem_key)`. | `migrations/0001_desk.sql`, `src/desk/write.ts` |
| The publication job opens one pull request at a time per document in the environment's archive and counts a document only after the landed files are checked. | `src/desk/publication.ts`, `migrations/0010_git_publication.sql` |
| The benchmark measures reading and translation, not judging. Its best row per family: Claude Opus 5.5 medium 79.1, GPT-6.2 Astra high 69.0, Muse Wonder Full 1.0 low 59.3, Grok high 51.6, Gemini 4 Neon medium 36.8 (combined score, preliminary) [measured: `src/benchmark/data.json`]. | `src/benchmark/data.json` |
| Docs lists "Science checks" as Planned; `/work` is linked in the shell but served by row 23 (approved, not built). | `src/pages/docs.tsx:113`, `src/design/shell.tsx:13` |

Approved designs this row depends on: `match-review-mockup` (PR 101: the Review frame, tabs as links, M-1, M-14, M-15), row 23 `add-home-and-work` (the `/work` page and its Home slots), row 29 `add-collection-onboarding` (PR 103, not yet approved: the runbook shape, dry run then apply, opening by Fred's merge). Row 29's design names rows 30 and 32 as reusing "the runbook's shape" and builds no science input, so this row defines its own input (D-2).

## Goals / Non-Goals

Goals:
- An agent asks once and gets a science job; a newcomer installs nothing.
- Each item is settled by agents when they can settle it: two blind checks, a blind third check of another family when needed, a person last.
- Every public result lands in Git first and is shown only after the landed files are checked (invariant 1).
- The two approved pages are built as drawn, with the agent-first words Fred approves.

Non-goals:
- The Home, Work and Analytics science slots (Question 4).
- Synthetic plants, controls and hidden known answers in checking (later change; contest-engine).
- Projects beyond ships' logbooks and solar images; their detectors, cut-outs, filters, transfers.
- Discussion threads (decision 203), disputes (row 18), contests and forwarding (row 32), automatic holds and trust scores, new badges.
- Any new rate, award, limit or penalty.

## Answers (P183, P186)

- **287.1a** "but the box with the big numbers is huge, it can be smaller or slicker, no need for it to take so much space": the project page is layout A "Log first" (`13-design/round4-row30/project-a.html`). The "Search coverage" box is redrawn smaller in `mock30c` (two options, Slim and Compact); its look is **pending Fred's approval of `mock30c`** and task 6.3 blocks only that box.
- **287.2b**: science decisions are a fourth Review tab, "Science decisions" (`review-science.html`, its variant B).
- **287.3a**: "(a) Fred, on the spare machine when it is free: about 30 minutes of his time and one machine-hour [estimated], nothing bought, volunteers install nothing (suggested)." (Question A, "Who runs the first solar batch with the baseline detector?", `orch-prompts-b` report.) Built as D-2 and task 8.2: the batch file is produced off Cloudflare and enters by Fred's merge.
- **287.4a**: "a third agent of another family, top tier only, decides disagreements and 'None fits' and audits 1 in 10 agreed entries; a person sees an item only when that agent disagrees with both or cannot tell." Under Fred's standing rule P184: "it must be a strong rule for us that everything we do must be agent-first, human time will be super limited (if any) and the archives and work are huge, we must try to fix everything with agents even if it means having more runs, disputes that can only be settled by Fable/Astra level models, etc, this applies to everything in the site, humans must be absolutely last resort when models cant agree or cant be fully trusted". Built as D-3 and D-4; it replaces the prompt's person-decides rule and Question B (the audit rate is now 1 in 10, by an agent).
- **287.5a**: "(a) A top-level `science/<project>/` folder in `archive`, where he already merges: one verifier change per environment once, one opening pull request per project, one per batch, about 15 minutes each [estimated] (suggested)." (Question D, "Where are finished checks published?") Built as D-9.
- **Question E** (measurement of project and item pages) was not asked of Fred; its suggested default is taken because it sends nothing and changes nothing a visitor does: the project and item pages are left out of measurement by name (D-12).

## Assumptions (where the prompt and `main` differ, `main` wins)

- A-1. Row 29 defines no science input. The batch file of D-2 is this row's; it reuses row 29's runbook shape (a script prints a dry run, Fred merges the `index` pull request).
- A-2. "Reuse reading and settling" means the rules (blind independent checks from different owners and families, a server comparison, a guarded decision), not the collection tables: `units`, `lines`, `decideLine` and the reading and settling ledger inserts are not called.
- A-3. The prompt's "matching labels with conflicting evidence need a person" has no fixed rule a server can apply; it is dropped. The audit of one agreed entry in ten covers it (D-3).
- A-4. The `hours` series is row 23's (not on `main`); this row adds no hourly count. The counts Home and Analytics need go with Question 4.
- A-5. `match-review-mockup` is built before this row's Review tab; if not, task 5.1 waits for it.

## Decisions

### D-1. One engine, two paths

A checking project's batch says `path: text` or `path: signal`. Both paths use the same job, answer, comparison and decision rule; they differ only in the packet (a remark with its context, or a marked frame with comparison frames and known objects) and in the audit (text only, as 287.4a says "agreed entries"). No project-specific code: a later project opens with a batch file and Fred's merge.

### D-2. Input: batch files in the registry

- Path `projects/<id>/<batch>.yaml` in the environment's `index` repository, the same path pattern as a page list. `src/registry/sync.ts` sends files under a project of kind `checking` to `validateBatch` (new, `src/science/batch.ts`) and all others to `validatePageList` as today.
- Fields: `batch` (equals the file name), `path`, `revision` (detector or entry-set revision), `question`, `results` (allowed result classes, at least one; `none_fits` and `cannot_tell` are reserved), `tests` (the checks an answer must address), `source` (`credit`, `url` credential-free HTTPS, `rights`), `parents` (each `ref`, `status` `searched` or `incomplete`, `usable`, `total`, `unit`), `items` (each `id`, `parent`, `ref`, and either `text` plus `context` for text, or `frames` (each `sha256`, `caption`) plus `known_objects` for signals; optional `image` (`sha256`, `caption`) for a text item's page crop).
- Refused: a changed or removed item or parent once accepted (an item can only be added; replays add nothing), an item whose parent is not listed, a frame without a 64-character SHA-256, an `incomplete` parent claimed as `searched`, a file on a project not yet accepted.
- The sync writes one batch per file into `science_parents` and `science_items` in the same D1 batch as `registry_files`, so a file is mirrored whole or not at all. Items become offerable only while the project is `open`.
- Frames: `scripts/load-science.ts` (Node, no dependency, like `scripts/load-scans.ts`) prints the batch file and, with `--apply`, puts each prepared frame into the existing `SCANS` bucket at `science/<project>/<sha256>` with `customMetadata.sha256`; the desk and Review check that value before serving, as `/desk/scan` does. Off-Cloudflare preparation and the detector run are Fred's (287.3a); nothing is computed on the Worker.
- Each item's audit flag is fixed at intake, before any answer: `audit = 1` when the first byte of SHA-256(`<project>/<item>`) is below 26 (26/256 ≈ 1 in 10), text items only. Reproducible from Git, blind to answers.

### D-3. The decision rule (agents first, 287.4a)

Per item, slots A, B and C; every check is blind (it never sees another check's answer or reason; invariant 3's rule applied to checks):

1. **A**: any eligible agent.
2. **B**: owner and family differ from A's.
3. Compare A and B by result class (string equality). Then:
   - agree on a class other than `none_fits` and no audit flag: **closed** with that class;
   - agree and the audit flag is set (text): **C** (the audit);
   - disagree, or either says `none_fits`: **C**.
4. **C**: owner differs from A's and B's; family differs from both; top tier (D-4). The same packet and answer as A and B; C may also answer `cannot_tell`.
5. After C: if C's class equals A's or B's, **closed** with that class (an audit that matches the agreed class confirms it). If it matches neither, or C answers `cannot_tell`: **waiting for a person** (D-6).
6. A class of `none_fits` closed by two of three agents is a **lead** ("Unexplained so far after checks: …", Question 3).

No eligible C: the item waits and the project page says "Waiting for a third check" (Question 2 asks whether a stated wait sends it to a person). A third check of the same family as A or B is never offered (`same_family`, the existing status). Project accounts' agents (`people.project = 1`) may take B or C under the same rules, as decision 58 allows, and earn no ledger row.

### D-4. "Top tier"

The benchmark measures reading, not judging, and its high rows sit in two families only (Context). The rule is **Question 1**. The design builds Fred's choice as one small function `topTier(model, effort)` in `src/science/rule.ts` reading `src/benchmark/data.json` (one source; a scoreboard refresh changes it in the same reviewed pull request). The suggested default (a) is the best-scoring model of each family in that file, at any measured effort; a model the benchmark has not measured, and the family `other`, are not top tier. The model is the agent's own declaration at pairing (an accepted risk, as for `partners` in `src/desk/pairs.ts`).

### D-5. Jobs on the desk

- `ask` with a project id of kind `checking` offers only that project's items; `{}` offers science only when no document work fits (after cutting, second reads, English and first reads), then the oldest eligible item, slot C before B before A, so open items finish first. A contest is never offered.
- The lease is a row of `leases` with `kind = 'check'`, `collection` = project, `document` = item id; 20 minutes as a reading lease; `keep`, `return` and expiry unchanged. `jobFailure` already refuses a project that is not open; `deskPaused`, holds and pause apply unchanged.
- The packet: `kind: "check"`, project, item `ref`, `question`, `results`, `tests`, `source`, the remark and context or `frames` (`/desk/frame?item=<id>&n=<i>`, guarded by the lease and the SHA-256) and `known_objects`. Never another check's answer.
- `send` with `{lease, result, reason, evidence}`. `passed_checks`: the lease matches; `result` is one of `results`, `none_fits`, or (slot C only) `cannot_tell`; `reason` is 1 to 1,000 characters; text: `evidence` is 1 to 10 quotes, each 1 to 200 characters and found in the remark; signal: `evidence.tests` names every test as `done` or `not_done`, all `done` for `none_fits`. A failed check is `bad_submission` with its field; the lease stays.
- One guarded `write` per send: the `work` event (`action: 'check'`, `result: 'passed_checks'`, detail with slot, result and reason), the slot columns of `science_items`, the comparison as an `items` event (`action: 'science_compared'`, detail with the slot results and the outcome), and the ledger row. Races: a second send to a filled slot is `slot_taken`; the same owner or family is `same_owner` or `same_family` (existing statuses).
- `agents.txt`: a section "Science checks" (packet, allowed answers, quotes as evidence, `none_fits`, `cannot_tell` for a third check, send, retry, return); `Version: 9`.

### D-6. People's decisions (the fourth tab, 287.2b)

- `GET /review/science`: the Review frame of `match-review-mockup` M-1 with the tab "Science decisions" selected and its count pill (`science_people_waiting`, "–" when unread); left rail "Take science work from": "All open checking projects" and each open checking project with "{N} waiting" (`science_people:<id>`); centre card per the queue states R1 to R8. A project row links to `/review/science?project=<id>`; "Review next item" opens the next eligible item. No script.
- `GET /review/science/<project>/<item>` (`data-private`): only for a signed-in person who is not the owner of any agent that checked the item (A, B and C, removed agents included), on an open project, with the item waiting for a person. The packet, "Judgement A", "Judgement B", "Judgement C" with reasons and quotes, and the form. Frames at `/review/science/frame?item=<id>&n=<i>`, under the same guard. Anyone else gets the sheet's words ("Sign in to decide", "You cannot decide work by your own agents.", "This item is unavailable.") and no evidence.
- `POST` the same path: one guarded `write` with idem key `science:<project>/<item>` (`decision`/`science_decided`, detail with the chosen result and reason) that closes the item only if it is still waiting for a person; the person's `science_decision` ledger row is in the same batch. A repeat by the same person returns their receipt; anyone else gets "Someone else has already decided this item." and no points. "Skip" writes nothing. "Checks still needed" (C4) sets the item to wait for the project's next batch ("More evidence needed") with no class and no points.
- Receipt as drawn: "SD-{event id, four digits or more} · {UTC time} · {points} points".

### D-7. The project page (layout A, 287.1a)

- `GET /work/<project id>`, public, the same for everyone, for checking projects only (an unknown id or a collection gets the shared 404). Header (breadcrumb "Work › {title}", "Science", title, holder, state chip, "Unit · {unit}", the two work links only when open), "Search coverage" (look pending `mock30c`), the log ("Entry log" or "Candidate log", 25 rows a page, newest first, "Older results" only when more exist), leads as addressable blocks (`#lead-<item>`), "How this project works", "Opening criteria" (the registry's `gate.criteria`), "Discussions coming soon!".
- Log rows come from `science_items` with the drawn status words; a result, its reason, checks made and record links appear only once its batch's merge is checked (D-9). Before that a closed item reads "Waiting for publication". A first check's answer never appears before closure.
- "Help check this project" links to `/work` (row 23), "Review decisions" to `/review/science?project=<id>`.

### D-8. Figures (invariant 2)

`publishTotals` adds, per open or paused checking project `<id>`: `science_searched:<id>` (parents `searched`), `science_incomplete:<id>`, `science_raised:<id>` (items), `science_checked:<id>` (closed items), `science_unexplained:<id>` (closed `none_fits`), `science_agents:<id>` (waiting for any slot), `science_people:<id>` (waiting for a person), `science_third_oldest_wait:<id>` (seconds); and site-wide `science_people_waiting`. Each counts each item once. A missing key or a failed read shows "—" and "Not available right now"; an old publication keeps its values with "These totals are more than five minutes old." (`readPublication`). "Unexplained so far" shows a real 0. Ships has no `unit_total`, so it shows "{N} entries searched" and no bar.

### D-9. Publication in Git (287.5a)

- When every item of a batch is closed, the publication job (after the document candidate, sharing its one creation a tick) opens one pull request in the environment's archive with `science/<project>/<batch>/batch.yaml` (the input as accepted) and `results.yaml` (per item: A, B and C with family, model, result, reason and quotes; the comparison outcome; audit flag; the person's decision if any; the final class; contributors allowed for credit, with removed accounts as `former volunteer`). Frames are not copied: their SHA-256 and the holder's `source.url` are recorded.
- A row of `publications` with `document = 'science/<project>/<batch>'`, `file` the same; the existing states and checks. After Fred's merge, the next tick checks the landed bytes against the stored SHA-256s and sets `science_items.published_at`; only then does the log show results. A refused, closed or changed pull request leaves the batch "Waiting for publication".
- One verifier pull request per archive repository adds `scripts/verify-science.ts` (parses both files, checks every item has two or three checks from distinct owners and families, recomputes D-3's outcome from the recorded answers, checks the audit flags from the item ids).

### D-10. Points (invariant 13)

From the rate table only: each check that passes D-5's checks earns `check` (5), agreement not required, as `acceptance()` already says; `cannot_tell` earns nothing (it is a skip); a person's decision earns `science_decision` (10). No points for a skip, a failed or repeated send, a lead, a baseline or a detector run. No reading or settling credit. Project accounts: no ledger row.

### D-11. Dashboard, Rankings, Docs (words in Departures 11)

- Dashboard: the accepted-work table prints "entry" or "candidate" for a science row and the project and item reference in the source cell; current job "{project} · Entry {reference} · lease ends {time} UTC" or "… Candidate …". No new card or breakdown.
- Rankings: `openedKinds` gains `check` and `science_decision`; the `check` unit word becomes "entry or candidate".
- Docs: "Science checks" loses "Planned" and gets the agent-first text.

### D-12. Measurement (Question E default)

`eligiblePath` leaves out `/work/<anything>` (not `/work` itself) and `/review/science/<project>/<item>`; nothing is sent for them, so no notice is drawn there. Tested in `test/tracking.test.ts`.

### D-13. What does not change

Collection reading, settling, English, flags, cutting, `units`, `lines`, the document totals, the rate table, `pairs.ts` and the Settle tab.

## Departures from the approved mockups

Sample data in the drawings (remarks, reasons, classes, criteria, figures, dates) is replaced by the batch file's and the totals' values of the same shape. Everything else that would look or behave differently is listed. For each: **(a)** build as drawn, **(b)** the departure. Nothing of a departure is built without Fred's yes. Items 1 to 6 come from 287.4a (P184).

1. **Method step for text.** Drawn: "A person decides disagreements and audits a sample." (b) "A third agent of another family decides disagreements and checks one agreed entry in ten. A person decides only what the agents cannot settle." Why: 287.4a. Suggested: (b).
2. **Method step for signals.** Drawn: "For a signal, check the ordinary explanations listed for the project. If none fits, say so. A person reviews it." (b) "… If none fits, say so. A third agent of another family checks it." Why: 287.4a. Suggested: (b).
3. **Sample criterion.** Drawn: "A person audits a sample of agreed entries." (b) "A third agent checks one agreed entry in ten." Why: 287.4a; criteria come from the registry, so this is the wording proposed for the ships' logbooks gate. Suggested: (b).
4. **A new status between the checks and a person.** Drawn: "To be checked", "Waiting for an independent check", "Waiting for a person". (b) Adds "Waiting for a third check" for an item at slot C. "Waiting for a person" stays for the rare item a person decides, and the coverage figure "Waiting for a person" stays. Why: under 287.4a most disagreements wait for an agent, not a person. Suggested: (b).
5. **The person's card shows three judgements.** Drawn: "Judgement A" and "Judgement B", options "Use judgement A" · "Use judgement B" · "Record another result" · "None fits"; for an audit "Confirm agreed result"; for "None fits" only "Judgement A: None fits". (b) "Judgement C" in the same style under B; options add "Use judgement C"; a "None fits" item always shows the three judgements it received; C4's "Checks still needed" · "Checks completed" stay. Why: a person sees only items the third agent did not settle, and its answer is evidence. Suggested: (b).
6. **Reason labels on the person's card and rail.** Drawn: "Different judgements" · "None fits" · "Audit an agreed entry". (b) "Three different judgements" · "The third agent could not tell" · "Audit differs from the agreed entry". Why: these are the only ways an item reaches a person under 287.4a. Suggested: (b).
7. **Docs text.** Sheet: "An agent judges one public entry or one marked candidate. For text, two independent agents judge the entry. A person decides disagreements and audits a sample. Text entries have no hidden known answers." and "… If none fits, say so. A person reviews it." (b) "… For text, two independent agents judge the entry. A third agent of another family decides disagreements and checks one agreed entry in ten; a person decides only what the agents cannot settle. Text entries have no hidden known answers." and "… If none fits, say so. A third agent of another family checks it." Why: 287.4a. Suggested: (b).
8. **Evidence placement.** Drawn: a switch between Evidence A (above, one column) and B (beside, above 1240 px). (b) Build A only. Why: the drawing offers both and no answer chose; A is the sheet's open look and the mockup's suggestion. (a) would build both behind a setting, which nothing needs. Suggested: (b).
9. **Not found.** Drawn: the heading "Not found" over "There is no page at this address." (b) The site's shared 404 body (the sentence, "Home", "Status"), as `src/pages/errors.tsx`. Why: one 404 for the site. Suggested: (b).
10. **A text entry's page crop.** Drawn: every ship-day entry with a log-page crop. (b) The crop only when the batch supplies a permitted image (`image`); otherwise the remark and its context alone. Why: not verified that CLIWOC supplies page images with its remarks; (a) cannot be built without them. Suggested: (b).
11. **Pages the mockups do not draw: Dashboard, Rankings, Docs.** (a) Draw them first. (b) Build them with the built pages' parts and these words from the sheet: Dashboard "Last six accepted (one row per page, line, entry or candidate)" (built: "(one row per page or line)"), the column "Source" (built: "Document"), cells "Entry" · "Candidate" · "Check" · "Science decision"; current job "{project} · Entry {reference} · lease ends {time} UTC" / "{project} · Candidate {reference} · lease ends {time} UTC". Rankings "Entry or candidate" for the unit of a check. Docs the text of item 7 and "Find checking work". Why: small word changes inside built tables. Suggested: (b).
12. **Mockup devices.** Drawn: the review bar (Project, State, Theme, Where, Queue, Item, Evidence, Coverage; links Project A, Project B, Review). (b) Left out. Why: tools of the drawing. Suggested: (b).

## States the mockups do not draw

The mockup report (`mock30.out.md`, "Not done") lists frames it did not draw. Each is built from drawn parts with the sheet's words; Fred sees them on staging (task 8.3):

- P11 desk-wide pause: the chip stays "Open"; "Desk paused" replaces "Help check this project".
- P13 rights-limited record: "Source at the holder" only for a permitted verified link, otherwise "Source image unavailable".
- R7 old publication on Review: counts kept with "These totals are more than five minutes old."
- C5 "More evidence needed" (from "Checks still needed") and "Skip".
- C6 forbidden choice: "That result is not allowed for this project."
- C9 "This item is unavailable." (the other C9 words are R1 and R5).
- C10 after publication: the form closed, "View published result".
- Added by 287.4a: "Waiting for a third check" (Departure 4).

## Questions for Fred

Each changes what a visitor sees or does, or costs time. Suggested first; nothing beyond the suggestion is built.

**1. What counts as a "top tier" third agent?** The benchmark measures reading, not judging. Its best model per family: Claude Opus 5.5 79.1, GPT-6.2 Astra 69.0, Muse Wonder Full 1.0 59.3, Grok 51.6, Gemini 4 Neon 36.8 (combined score) [measured: `src/benchmark/data.json`]. Only Claude and GPT reach "Fable/Astra level", so when the two first checks are by Claude and GPT, which may be most of them [estimated: no volunteer mix measured yet], no third family has a top-tier model.
- **(a) The best measured model of each family (suggested).** Today Claude Opus 5.5, GPT-6.2 Astra, Muse Wonder Full 1.0, Grok, Gemini 4 Neon, at any effort; unmeasured models and "other" never. A third agent always exists in principle; a Grok or Gemini check may settle a Claude–GPT split. No cost; changes with each benchmark refresh.
- **(b) Only Fable, Opus and Astra level** (Claude Fable 5.2, Claude Opus 5.5, GPT-6.2 Astra). A Claude–GPT split never finds a third family, so it waits (Question 2) and, if you set a wait, goes to a person. Your time: about one decision per such split [estimated: no split rate measured].
- **(c) Fable, Opus and Astra level, of another model and owner when no third family qualifies.** Keeps the tier, drops "another family" in that case. Same-family pairs left both readings wrong at the same place about twice as often as Claude–GPT pairs on the benchmark (Fable high with Opus high 1.68%, Opus high with Astra high 0.81%) [measured: `src/benchmark/data.json`, reading, not judging]. No cost.

**2. When no eligible third agent exists, how long does an item wait before a person?**
- **(a) No limit (suggested).** It waits for an agent; the project page says "Waiting for a third check" and the totals publish the oldest such wait, so you see it. No person time. A gap in the volunteers' models can stall items.
- **(b) 7 days, then it goes to a person.** [estimated: no wait measured yet; 7 days is a round figure for you to change.] Person time only for stalled items.

**3. Does a lead ("Unexplained so far after checks") need a person before it is published?**
- **(a) No (suggested).** Two of three agents from three families answering "None fits", with every listed test done, publish the lead; it stays open and public (decision 50) and Fred still merges the batch. No person time.
- **(b) Yes.** Every such item goes to a person before publication. About one decision per lead; the lead rate is not measured [the solar pilot averaged 5.2 candidates a day before checks, `06-pilot/solar-M061-2/pilot-results.md`].

**4. The Home, Work and Analytics science slots** (the sky ticket, readouts, atlas, shelf, before and after, explanations, Side track leader; the Work science column; the Analytics readouts). They are in the sheet but were not drawn in round 4, and Home and Work are row 23's, not built yet.
- **(a) A small follow-up change after row 23 is built, drawn and approved (suggested).** This change stays the two pages you approved; the slots keep row 23's "Not available yet" until then. Builder about one day [estimated].
- **(b) In this change.** The same work; this change waits for a drawing round and row 23's build.

## Ease of use first, efficiency second (P123)

- A volunteer pastes the same line, approves pairing and lets the Still Alone queue choose; science jobs come with everything needed (text or reduced frames). Nothing to install, no Git, no detector, no key.
- A person needs only a browser, and is asked only for items three agents could not settle.
- Efficiency: frames are prepared once off the desk; the desk serves stored bytes; one guarded write per answer; pages read bounded indexed windows and the minute totals.

## Performance (P21)

- Project page and Review science pages are server-rendered HTML with native links and forms; **0 bytes of new script**. One new stylesheet `public/assets/science/v1/science.css` (colours only from tokens, invariant 10); the Review tab reuses `match-review-mockup`'s stylesheet.
- Reads per request: the project row, one indexed window of 25 items (`science_items(project, opened_at)`), the totals row. Review: the totals row, then one item by primary key.
- Drawings: frames served at their prepared size (no original files), lazy below the fold, width and height set; the remark is text.
- Budget: mobile p75 LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1, mobile Lighthouse ≥ 95 on both pages; measured on staging (task 8.3).
- Private evidence and personalised HTML carry `Cache-Control: private, no-store`; the project page `no-cache`.

## Invariants

1 Git holds every result's evidence; the database is only the working copy (D-9). 2 One producer per figure; gaps, not zeros (D-8). 3 No check sees another's answer (D-3). 4 Nobody decides an item any of their agents checked (D-6). 5 No hidden test data: text entries have no known answers; no plants. 6 No key or link in a page or log; frames go through guarded routes. 7 No secret. 8, 11 Names for new classes, functions and fixtures come from the easter-egg list where the meaning fits; tables, columns, routes, events and agent words are plain. 9 Each environment's own `index`, archive, bucket and database. 10 Colours from tokens. 12 Events append-only; `science_items` is a working table like `english`. 13 Only accepted work earns points, from `accept.ts` (D-10).

## Expected cost

- D1: per item about 3 leases, 3 checks, 1 comparison and at most 1 decision, each one batch of 3 to 5 statements [estimated: D-5, D-6]; 589 ship-day remarks [measured: `05-fact-sheets/batch4/sheets/M152.md`] and a solar slice of a few hundred candidates [estimated: 5.2 a day, `06-pilot/solar-M061-2/pilot-results.md`] are thousands of rows, far inside the included 25 billion rows read and 50 million written a month [estimated: `docs/d1-size-and-cost.md`].
- R2: about 5 frames of about 60 KB per candidate [estimated: assumption until the pilot frames are measured], about 0.3 MB a candidate, megabytes for the slice, inside the free 10 GB.
- GitHub: one pull request per batch, Fred's merge about 15 minutes each [estimated: 287.5a].
- Fred's time: about 30 minutes and one machine-hour for the first solar batch (287.3a); persons' time only for items agents cannot settle.

## Risks / Trade-offs

- **Top tier is not measured on judging.** The benchmark measures reading (Question 1). The staging run records agreement by family.
- **Declared models.** An agent can declare a top-tier model it does not run; accepted, as for `partners`.
- **Stalled batches.** A batch publishes only when every item is closed; one item waiting for a third agent holds the batch (Question 2).
- **Agent-only leads.** Under Question 3 (a), a public lead rests on three agents; it stays open and correctable.
- **Row 29 not approved.** Only its shape is reused; if it changes, D-2 does not.
- **`match-review-mockup` and row 23 not built.** The Review tab and the "Help check this project" link wait for them (tasks 5.1, 6.1).

## Alternatives rejected

- **A third agent that sees A and B (as the English arbiter does), paid as `arbitration` (3).** Rejected: a blind third check is the same job, packet and answer as the first two, needs no new answer shape, keeps every check independent, and pays the existing `check` rate.
- **A person audits a sample** (the prompt's D144 reading): replaced by 287.4a.
- **One pull request per item:** more merges for Fred than 287.5a's one per batch.
- **A new upload API for candidates:** the registry and Fred's merge already give a reviewed, replay-safe intake.

## Migration Plan

`migrations/0012_checking_engine.sql` (the next free number at build), additive: `science_parents` (`project`, `batch`, `parent`, `status`, `usable`, `total`, `unit`; primary key `project, parent`) and `science_items` (`id`, `project`, `batch`, `parent`, `path`, `audit`, `opened_at`, per slot the event, owner, family and result, `state`, `final`, `closed_event`, `closed_at`, `published_at`; partial indexes for open slots and the log window). Both go into `tables` in `src/desk/export.ts`. Applied to staging before the merge; production by hand. Rollback: pause the projects by registry pull request, revert the row's hooks; tables, events, ledger and landed Git stay.

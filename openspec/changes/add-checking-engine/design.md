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

- A-1. Row 29 defines no science input and its design names rows 30 and 32 as reusing "the runbook's shape". The batch file of D-2 is this row's; it reuses that shape (a script prints a dry run, Fred merges the `index` pull request). No code of row 29 is needed.
- A-2. "Reuse reading and settling" means the rules (blind independent checks from different owners and families, a server comparison, a guarded decision), not the collection tables: `units`, `lines`, `decideLine`, the document publication machine and the reading and settling ledger inserts are not called.
- A-3. The prompt's "matching labels with conflicting evidence need a person" has no fixed rule a server can apply; it is dropped, and two checks agree when their result classes are equal. The third agent's audit of about one agreed entry in ten covers it (D-3).
- A-4. The `hours` series is row 23's (not on `main`); this row adds no hourly count. The counts Home and Analytics need go with Question 4.
- A-5. `match-review-mockup` is built before this row's Review tab; if not, task 5.2 waits for it.
- A-6. "Entries" in 287.4a are text entries: agreed signal candidates are not audited (D-3). Fred can say otherwise.

## Decisions

### D-1. One engine, two paths

A checking project's batch says `path: text` or `path: signal`. Both paths use the same job, answer, comparison and decision rule; they differ only in the packet (a remark with its context, or marked frames with comparison frames and known objects), in the evidence (quotes, or the project's tests) and in the audit (text only, A-6). No project-specific code: a later project opens with a batch file and Fred's merge.

### D-2. Input: batch files in the registry

- Path `projects/<id>/<batch>.yaml` in the environment's `index` repository, the pattern `src/registry/sync.ts` already lists (`listPath`). Project files of the same commit run first, so the project's kind is known from the stored or same-commit project; files under a project of kind `checking` go to `validateBatch` (new, `src/science/batch.ts`), all others to `validatePageList` as today.
- Fields: `batch` (equals the file name), `path`, `revision` (detector or entry-set revision), `settings` (the detector's settings; empty for text), `question`, `results` (allowed result classes, at least one; `none_fits` and `cannot_tell` are reserved), `tests` (the checks an answer must address), `source` (`credit`, `url` credential-free HTTPS, `rights`, `copy` true when the rights allow copying frames into Git), `parents` (each `ref`, `status` `searched` or `incomplete`, `units` (how many of the project's registry units this parent covers: one day for solar, the entries read in one log for ships), `usable` and `total` in the parent's own coverage unit, `unit`, `domain`), `items` (each `id`, `parent`, `ref`, `date`, optional `limitations`, and either `text` plus `context` for text, or `frames` (each `sha256`, `caption`, `role` `marked` or `comparison`) plus `known_objects` for signals; optional `image` (`sha256`, `caption`) for a text item's page crop).
- **A batch is frozen once accepted.** Any change or deletion of an accepted batch file is refused; more items or parents come in a new batch file. A replay adds nothing. Also refused: an item whose parent is not in its batch, a frame without a 64-character SHA-256, a file on a project not in the registry. A batch may be merged while the project is draft or approved (so the project page can show its method before opening); items are offered only while the project is `open`.
- A batch holds at most 1,000 items [estimated: design value, about 600 for the 589 ship remarks; measured on staging before the first real batch]. The sync writes each accepted file in the same D1 batch as `registry_files`, with one `INSERT … SELECT FROM json_each(?)` statement per table, so a batch is three statements whatever its size: one `science_batches` row (project, batch, Git blob id, the method fields as JSON), its `science_parents` rows and its `science_items` rows (each with its packet as JSON). The packet an agent or a person sees is always read from that row, so it never changes under an answer.
- Frames: `scripts/load-science.ts` (Node, no dependency, like `scripts/load-scans.ts`) prints the batch file and, with `--apply`, puts each prepared frame into the existing `SCANS` bucket at `science/<project>/<sha256>` with `customMetadata.sha256`; the desk and Review check that value before serving, as `/desk/scan` does. It writes to staging only until Fred answers row 29's Open Question 1 on production scan storage. In this change a signal batch needs `source.copy: true` (frames that may be copied into Git, as the public solar frames are) and at most 40 items (about 200 frames) [estimated: design value from about 5 frames a candidate]; a batch whose rights forbid copying waits for a later change. The detector run and the preparation are off Cloudflare and Fred's (287.3a); the runbook says a batch comes from a fresh run of the pinned detector and never carries pilot detections, plants or hold-out days.
- Each text item's audit flag is fixed at intake, before any answer: `audit = 1` when the first byte of SHA-256(`<project>/<item>`) is below 26. This is independent sampling of about one in ten (26/256 = 10.2%); a small batch may have none. Reproducible from Git, blind to answers.

### D-3. The decision rule (agents first, 287.4a)

Per item, slots A, B and C; every check is blind (it never sees another check's answer or reason; invariant 3's rule applied to checks):

1. **A**: any eligible agent.
2. **B**: owner and family differ from A's.
3. Compare A and B by result class. Then:
   - agree on a class other than `none_fits`, no audit flag: **closed** with that class;
   - agree and the audit flag is set (text only): **C** (the audit);
   - disagree, or either says `none_fits`: **C**.
4. **C**: owner differs from A's and B's (one owner never casts two of three votes); family differs from both; top tier (D-4); the declared family matches the model's family. The same packet and answer as A and B; C may also answer `cannot_tell`.
5. After C:
   - C's class equals A's or B's and A and B disagreed: **closed** with that class;
   - audit: C equals the agreed class: **closed** (confirmed); otherwise **a person** ("Audit differs from the agreed entry");
   - A and B both said `none_fits`: C says `none_fits`: **closed** as a lead; another class: **a person** ("Different judgements");
   - C matches neither A nor B: **a person** ("Different judgements");
   - C answers `cannot_tell`: **a person** ("The third agent could not tell");
   - no eligible C within the wait of Question 2 (2(a) only): **a person** ("No third agent was available"), with Judgements A and B only.
6. A class of `none_fits` closed by agents (two of three, or all three) is a **lead** ("Unexplained so far after checks: …", Question 3).

No eligible C: the item waits, the project page says "Waiting for a third check" on its log row (Question 2 asks whether a stated wait then sends it to a person). Project accounts' agents (`people.project = 1`) may take B or C under the same rules, as planning decisions D58 and D199 allow, and earn no ledger row.

### D-4. "Top tier"

The benchmark measures reading, not judging, and its high rows sit in two families only (Context). The rule is **Question 1**. It is built as one function `topTier(model, effort)` in `src/science/rule.ts` holding Fred's answer: a fixed list of models for (a), or the best-scoring model of each family read from `src/benchmark/data.json` for (b). The model and family are the agent's own declarations at pairing (an accepted risk, as for `partners` in `src/desk/pairs.ts`); The match is exact on the lower-cased declared model string against the identifiers of Fred's answer (for (a): `claude-fable-5-2`, `claude-opus-5-5`, `gpt-6.2-astra`), which the `agents.txt` science section names, since `model` is free text up to 60 characters (`src/agents/pairing.ts`). `topTier` also requires the declared family to match the model's name (`claude-…`, `gpt-…`, `gemini-…`, `grok`, `muse-…`; `pairs.family` maps Gemini to `other`, so `rule.ts` has its own map). Effort is not part of the rule.

### D-5. Jobs on the desk

- `ask` with a project id of kind `checking` offers only that project's items (today's `kind = 'collection'` check at `leases.ts:166` widens); `{}` offers, in order: cutting, second reads, English, science slot C, science slot B, first reads, science slot A; oldest item first within a slot. Third and second checks come before first reads, as second reads and English already do, so open items finish first and slot C is not starved by first reads. An agent that returned a check is not offered that item again, as for reads. A contest is never offered.
- The lease is a row of `leases` with `kind = 'check'`, `collection` = project, `document` = `science/<project>/<item>` (it cannot equal a document id `<file>/dNNN`); 20 minutes as a reading lease; `keep` and the sweep unchanged. The lease event's detail pins the slot and the batch's blob id.
- `currentJob`, `send` and `returnLease` branch on `kind === 'check'` before their page and unit code (`leases.ts:138`, `leases.ts:281`, `leases.ts:440`); `return` refuses `boundary` for a check.
- The packet: `kind: "check"`, project, item `ref`, `question`, `results`, `tests`, `source`, the remark and context, or `frames` (`/desk/frame?item=<id>&n=<i>`, guarded by the lease and the SHA-256) and `known_objects`. Never another check's answer.
- `send` with `{lease, result, reason, evidence}`. Passing the checks needs: the lease matches and is live; `result` is one of `results` or `none_fits`, or (slot C only) `cannot_tell`; `reason` is 1 to 4,096 bytes; text: `evidence.quotes`, 1 to 20 quotes of at most 1,024 bytes, each found in the remark after both are put in Unicode NFC with every run of white space made one space (case kept); signal: `evidence.tests` names every test as `done` or `not_done`, all `done` for `none_fits`. These are input bounds like the reading send's 65,536-byte cap (`leases.ts:459`), not a scoring rule [estimated: design values]; an answer outside them is `bad_submission` with its field, the lease stays and the agent may send again.
- One guarded `write` per send, keyed by the lease id: the `work` event (`action: 'check'`; `result: 'passed_checks'` (a `cannot_tell` too, under Question 5 (a)); detail with slot, class, reason and evidence); the slot columns of `science_items` and its new state, guarded by the slot being empty and the owner, family and tier rules in the same statement; when the item's outcome changes, an `items` event (`action: 'science_compared'`, idem key the lease id, detail with the classes and the outcome); the ledger row; the lease's `:ended` event (`action: 'submitted'`) and `ended_at`, as a reading send does. An identical retry gets the first receipt; a different second send is `slot_taken`; the same owner or family is `same_owner` or `same_family` (existing statuses).
- `agents.txt`: a section "Science checks" (packet, allowed answers, quotes or tests as evidence, `none_fits`, `cannot_tell` for a third check, send, retry, return); `Version: 9`.

### D-6. People's decisions (the fourth tab, 287.2b)

- `GET /review/science`: the Review frame of `match-review-mockup` M-1, with "Science decisions waiting" beside its figures and the tab "Science decisions" selected with its count pill (both `science_people_waiting`; "–" when unread, as M-1 does for the other pills). Left rail "Take science work from" with "{rate} pts a decision" (`pointsPerUnit("science_decision")`): "All open checking projects" and each open checking project with "{N} waiting" (`science_people:<id>`) and its bar as M-2 draws them; a paused project is listed with "This project is paused." and no link; signed out, the rows are not links, as drawn. The centre card follows the queue states R1 to R8. "Review next item" opens the oldest item waiting for a person that this person may decide (item id as tie-break), skipping ids carried in the link (`skip=`), as Review carries skipped lines. No script. These two GET routes render their own signed-out states (R1, "Sign in to decide") instead of `requirePerson`'s card; nothing of `match-review-mockup` M-15 is needed.
- `GET /review/science/<project>/<item>` (`data-private`): the drawn top bar ("Back to the dashboard") and right-rail thumbnail, the packet, "Judgement A", "Judgement B", "Judgement C" with reasons and evidence, and the form. Served only to a signed-in person who owns none of the agents that checked the item (A, B and C, removed agents included), on an open project, with the item waiting for a person. Frames at `/review/science/frame?item=<id>&n=<i>`, under the same guard. Anyone else gets the sheet's words ("Sign in to decide", "You cannot decide work by your own agents.", "This item is unavailable.") with no evidence and no thumbnail.
- Form choices: "Use judgement A", "Use judgement B", "Use judgement C" (only for a judgement with a class), "Record another result" (a select of the batch's `results`), and "None fits" with "Checks completed" (a lead) or "Checks still needed". "Reason" is required.
- `POST` the same path. A final result is one guarded `write` with idem key `science:<project>/<item>`: the `decision`/`science_decided` event and the person's `science_decision` ledger row are inserted only if, inside the same statements, the person is signed in, owns none of the item's agents, the project is open and the item still waits for a person. The receipt is shown only when its event's person is the caller; anyone else gets "Someone else has already decided this item." and no points. "Checks still needed" is an `items` event (`action: 'science_more_evidence'`): the item closes as "More evidence needed", with no class, no lead and no points (`acceptance` pays every `decision` event, so this is not one); a later batch may raise the candidate again with new evidence. "Skip" writes nothing.
- The decider's receipt view (C7) and the closed view (C10, "View published result" once the batch is published) read the item by id.
- Receipt as drawn: "SD-{event id, four digits or more} · {UTC time} · {points} points".

### D-7. The project page (layout A, 287.1a)

- `GET /work/<project id>`, public, the same for everyone, for checking projects only (an unknown id or a collection gets the shared 404). Header (breadcrumb "Work › {title}", "Science", title, holder, state chip, "Unit · {unit}", the two work links only when open), "Search coverage" (look pending `mock30c`; not shown in P1 and P2), the log, leads as addressable blocks (`#lead-<item>`), "How this project works" (the latest accepted batch's question, evidence captions and tests, with the fixed method steps of Departures 1 and 2), "Opening criteria" (the registry's `gate.criteria`), "Discussions coming soon!". P1 and P2 show the method and criteria only, as drawn.
- The log is grouped by parent, newest batch first, as drawn: a parent row with its source, domain, revision and usable coverage ("Searched, nothing found" for a published searched parent with no items, "Search incomplete" and "Coverage: {usable} of {total} {unit}" for an incomplete one, "Coverage not available." when no coverage is given), then its items. 25 parents a page, "Older results" only when more exist. Statuses are working state ("To be checked", "Waiting for an independent check", "Waiting for a third check", "Waiting for a person", "Waiting for publication"); a result, its reason, the checks made, the lead's date and limitations (the item's `date` and `limitations` and its parent's coverage) and the record links appear only once the batch is published (D-9): "Raw judgements" opens `results.yaml` at the landed commit, "Decision and audit" the merged pull request, "View in repository" the batch folder, "Source at the holder" `source.url`. The header chip reads "Search incomplete" while the latest published batch has an incomplete parent. Before that no answer of any check appears.
- "Help check this project" links to Docs' "Science checks" (Departure 14); "Review decisions" to `/review/science`, as drawn.

### D-8. Figures (invariant 2)

`publishTotals` adds, per open or paused checking project `<id>`: from working state, `science_people:<id>` (waiting for a person); from published batches only, `science_searched:<id>` (the sum of `units` over searched parents, in the project's registry unit), `science_raised:<id>` (items), `science_checked:<id>` (items with a final class), `science_unexplained:<id>` (leads); and site-wide `science_people_waiting` (open projects only). Each counts each item once; public results never run ahead of the log. A missing key or a failed read shows "—" and "Not available right now"; an old publication keeps its values with "These totals are more than five minutes old." (`readPublication`). "Unexplained so far" shows a real 0. Ships has no `unit_total`, so it shows "{N} entries searched" and no bar. Overall on Rankings counts check points once `check` opens (D-11).

### D-9. Publication in Git (287.5a)

- When every item of a batch is closed (a final class or "More evidence needed"), the science step (below) opens one pull request in the environment's archive with `science/<project>/<batch>/batch.yaml` (the accepted input, byte for byte), `results.yaml` and, for a signal batch, `frames/<sha256>.<ext>` (the reduced frames, so a clean checkout shows exactly what was checked; `source.url` names the holder's originals). `results.yaml` per item: A, B and C with a batch-local owner reference (`owner-1`, `owner-2`, …, distinct per owner, never an account id), family, model, effort, class, reason and evidence (quotes or tests); the outcome; the audit flag; the person's decision with its batch-local reference if any; the final class; the rule (the `topTier` list and the benchmark digest); contributors allowed for credit (handles; a deleted account as `former volunteer`). An empty batch (searched parents, no items) publishes once its file is accepted.
- The science step is its own small path in `src/science/publication.ts`, run in the minute job after `publish()` in its own `runJob` (`science`), so a failure of either never skips the other. Its state lives on `science_batches` (`branch`, `files` with blob ids, `pr`, `head`, `pub_state`), not in `publications`, whose live query and `stillPublishable` would withdraw a science row (`src/desk/publication.ts:486`, `:548`). It makes at most one pull-request creation a tick of its own. `archiveClient` (`src/desk/publication.ts:346`) is exported and given a caller-supplied title and body and binary blobs (`git/blobs`, base64) beside today's UTF-8 tree contents; the document path keeps its words. Frames are uploaded at most 20 a tick [estimated: design value under the "well under 100" subrequests of `docs/git-publication-cost.md`], their blob ids kept, then the tree, commit and pull request (its body names the science verifier). On a merge whose landed files match the stored blob ids, it sets `published_at` on the batch, its items and parents. A closed or changed pull request leaves the batch "Waiting for publication"; a restart resumes from the stored state. An idle tick makes no GitHub call.
- One verifier pull request per archive repository adds `scripts/verify-science.ts`, run by the archive's existing check: it parses both files, checks the frames' SHA-256s, that each item has two or three checks from distinct owner references and families, that C was top tier under the recorded rule, that the person's reference differs from every owner's, recomputes D-3's outcome and the audit flags from the item ids.

### D-10. Points (invariant 13)

From the rate table only: each check that passes D-5's checks earns `check` (5), agreement not required, as `acceptance()` already says; `cannot_tell` with its required reason is a passing check and earns `check` (5), as Question 5 (a) suggests (under 5 (b) it is recorded as `abstained`, which `acceptance()` does not pay); a person's final decision earns `science_decision` (10); "Checks still needed" and "Skip" earn nothing. No points for a failed or repeated send, a lead, a baseline or a detector run. No reading or settling credit. Project accounts: no ledger row.

### D-11. Dashboard, Rankings, Docs (words in Departure 11)

- Dashboard: the accepted-work table prints "entry" or "candidate" for a science row and the project and item reference in the source cell; current job "{project} · Entry {reference} · lease ends {time} UTC" or "… Candidate …", in place of the built line's "{kind} · {document}" for a check lease. No new card or breakdown.
- Rankings: `openedKinds` gains `check` and `science_decision`, so they count on Side track and Overall; the `check` unit word becomes "entry or candidate".
- Docs: a section "Science checks" (`#science-checks`) replaces the Planned item, with the agent-first text and how to give an agent a project's id.

### D-12. Measurement (Question E default)

`eligiblePath` leaves out `/work/<anything>` (not `/work` itself) and `/review/science/<project>/<item>`; nothing is sent for them, so no notice is drawn there. Tested in `test/tracking.test.ts`.

### D-13. What does not change

Collection reading, settling, English, flags, cutting, `units`, `lines`, the document publication, the document totals, the rate table, `pairs.ts`, the lease sweep and the Settle tab.

## Departures from the approved mockups

Sample data in the drawings (remarks, reasons, classes, criteria, figures, dates) is replaced by the batch file's and the totals' values of the same shape. Everything else that would look or behave differently is listed. For each: **(a)** build as drawn, **(b)** the departure. Nothing of a departure is built without Fred's yes. Items 1 to 6 come from 287.4a (P184).

1. **Method step for text.** Drawn: "A person decides disagreements and audits a sample." (b) "A third agent of another family decides disagreements and checks one agreed entry in ten. A person decides only what the agents cannot settle." Why: 287.4a. Suggested: (b).
2. **Method step for signals.** Drawn: "For a signal, check the ordinary explanations listed for the project. If none fits, say so. A person reviews it." (b) "… If none fits, say so. A third agent of another family checks it." Why: 287.4a. Suggested: (b).
3. **Sample criterion.** Drawn: "A person audits a sample of agreed entries." (b) "A third agent checks one agreed entry in ten." Why: 287.4a; criteria come from the registry, so this is the wording proposed for the ships' logbooks gate. Suggested: (b).
4. **A new status.** Drawn: "To be checked", "Waiting for an independent check", "Waiting for a person". (b) Adds "Waiting for a third check" for an item at slot C. "Waiting for a person" stays for the rare item a person decides, and the coverage figure "Waiting for a person" stays; it will usually read 0 while items wait for agents. Why: under 287.4a most disagreements wait for an agent. Suggested: (b).
5. **The person's card shows three judgements.** Drawn: "Judgement A" and "Judgement B", options "Use judgement A" · "Use judgement B" · "Record another result" · "None fits"; for an audit "Confirm agreed result"; for "None fits" only "Judgement A: None fits". (b) "Judgement C" in the same style under B ("Could not tell" and its reason when C abstained); options "Use judgement A" · "Use judgement B" · "Use judgement C" · "Record another result" · "None fits" with "Checks completed" or "Checks still needed"; "Confirm agreed result" is dropped (the agreed result is "Use judgement A"). Why: a person sees only items the third agent did not settle, and its answer is evidence. Suggested: (b).
6. **Reason labels.** Drawn: "Different judgements" · "None fits" · "Audit an agreed entry". (b) "Different judgements" (as drawn) · "The third agent could not tell" · "Audit differs from the agreed entry", and, only under Question 2 (a), "No third agent was available" with Judgements A and B only. Why: the only ways an item reaches a person under 287.4a. Suggested: (b).
7. **Docs text.** Sheet: "… For text, two independent agents judge the entry. A person decides disagreements and audits a sample. Text entries have no hidden known answers." and "… If none fits, say so. A person reviews it." (b) "… For text, two independent agents judge the entry. A third agent of another family decides disagreements and checks one agreed entry in ten; a person decides only what the agents cannot settle. Text entries have no hidden known answers." and "… If none fits, say so. A third agent of another family checks it." Why: 287.4a. Suggested: (b).
8. **Evidence placement on the person's card.** Drawn: two alternative drawings, Evidence A (above the judgements, one column) and Evidence B (beside them above 1240 px). Not yet chosen. (a) Evidence A. (b) Evidence B. Suggested: (a), the sheet's open look and the mockup's suggestion; one column reads in form order.
9. **Not found.** Drawn: the heading "Not found" over "There is no page at this address." (b) The site's shared 404 body (the sentence, "Home", "Status"), as `src/pages/errors.tsx`. Why: one 404 for the site. Suggested: (b).
10. **A text entry's page crop.** Drawn: every ship-day entry with a log-page crop (project log and Review). (b) The crop only when the batch supplies a permitted image; otherwise the remark and its context alone. Why: not verified that CLIWOC supplies page images with its remarks; (a) cannot be built without them. Suggested: (b).
11. **Pages the mockups do not draw: Dashboard, Rankings, Docs.** (a) Draw them first. (b) Build them with the built pages' parts and the sheet's words: Dashboard "Last six accepted (one row per page, line, entry or candidate)" (built: "(one row per page or line)"), the column "Source" (built: "Document"), cells "Entry" · "Candidate" · "Check" · "Science decision"; current job "{project} · Entry {reference} · lease ends {time} UTC" / "{project} · Candidate {reference} · lease ends {time} UTC". Rankings "Entry or candidate" for the unit of a check. Docs the text of item 7 and "Find checking work". Suggested: (b).
12. **Mockup devices.** Drawn: the review bar (Project, State, Theme, Where, Queue, Item, Evidence, Coverage; links Project A, Project B, Review). (b) Left out. Suggested: (b).
13. **States the mockups do not draw** (`mock30.out.md`, "Not done"). (a) Draw them first. (b) Build them from drawn parts with the sheet's words: P11 desk pause, the chip stays "Open" and "Desk paused" replaces "Help check this project"; P13 "Source at the holder" only for a permitted verified link, otherwise "Source image unavailable"; R7 an old publication keeps its counts with "These totals are more than five minutes old."; C5 "More evidence needed" (after "Checks still needed") and "Skip"; C6 "That result is not allowed for this project."; C9 "This item is unavailable."; C10 the form closed and "View published result". Suggested: (b).
14. **"Help check this project" destination.** Drawn: to Work. (b) To Docs' "Science checks" until Work has a science column (Question 4), then to Work. Why: Work's science column says "Not available yet" until then. Suggested: (b).
15. **Opening criteria marks.** Drawn: each criterion with a met or pending mark. (b) The criteria as a plain list. Why: the registry's `gate.criteria` are strings with no state; marks would need a new field Fred keeps by hand. Suggested: (b).
16. **The shared frame.** Drawn (Review, from the round 2 page): "Disputes 9" and "You read Portuguese, Spanish and English · change"; both files: footers ending at "Removal requests", and no "Review" in the signed-out menu. (b) The Review frame and the shared shell as `match-review-mockup` and the site build them: Disputes without a count, no languages line, the shared footer (adds Roadmap, Support, Terms, Privacy, Cookie choices) and the menu as built. Why: one frame for every Review tab and one shell for the site (as row 23's P168 "274.10a"). Suggested: (b).

17. **"audited" under a log row.** Drawn: "audited" under a row a person audited. (b) The same word under a row the third agent audited. Why: 287.4a. Suggested: (b).
18. **Four tabs on a phone.** Drawn: at 390 px the tab strip scrolls so the selected tab is in view. (a) As drawn: about 200 bytes of inline script on the four Review pages scroll the selected tab into view. (b) No script: the strip scrolls by hand and "Science decisions" may start partly off the screen. Suggested: (a); the bytes are inside the budget (P21), and the tab names stay whole as drawn.

## Questions for Fred

Each changes what a visitor sees or does, or costs time. Suggested first; nothing beyond the suggestion is built.

**1. What counts as a "top tier" third agent?** Your 294a (P186) asks the site to recommend a model of each family per kind of work, from the benchmark; 287.4a asks for top tier only. The benchmark measures reading, not judging. Its best model per family: Claude Opus 5.5 79.1, GPT-6.2 Astra 69.0, Muse Wonder Full 1.0 59.3, Grok 51.6, Gemini 4 Neon 36.8 (combined score) [measured: `src/benchmark/data.json`]. Only Claude and GPT reach "Fable/Astra level", so when the first two checks are by Claude and GPT, which may be most of them [estimated: no volunteer mix measured yet], no third family has a top-tier model.
- **(a) Your words: Fable, Opus and Astra level (suggested).** Claude Fable 5.2, Claude Opus 5.5 and GPT-6.2 Astra, at any effort, fixed in the code and changed only by a reviewed change. A Claude–GPT split then never has an eligible third agent: with 2(a) every such split goes to a person after 7 days. No cost.
- **(b) The best measured model of each family.** Today Opus 5.5, Astra, Muse Wonder Full 1.0, Grok and Gemini 4 Neon; it follows each benchmark refresh. A third agent always exists in principle, but a model scoring 36.8 on reading may settle a split between two models scoring near 70 to 80. No cost.

**2. When no eligible third agent exists, how long does an item wait before a person?** With 1(a) this is every Claude–GPT split.
- **(a) 7 days, then it goes to a person (suggested with 1(a)).** [estimated: no wait measured yet; 7 days is a round figure for you to change.] Person time only for items no qualifying agent took; the batch is not held for ever.
- **(b) No limit (suggested with 1(b)).** It waits for an agent; the item's log row says "Waiting for a third check". No person time; with 1(a) a Claude–GPT split and its whole batch can wait for ever.

**3. Does a lead ("Unexplained so far after checks") need a person before it is published?**
- **(a) No (suggested).** At least two of the three agents (from three families) answering "None fits", with every listed test done, close the lead; it stays open and public (decision 50) and Fred still merges the batch. No person time.
- **(b) Yes.** Every such item goes to a person before publication. About one decision per lead; the lead rate is not measured [the solar pilot averaged 5.2 candidates a day before checks, `06-pilot/solar-M061-2/pilot-results.md`].

**4. The Home, Work and Analytics science slots** (the sky ticket, readouts, atlas, shelf, before and after, explanations, Side track leader; the Work science column; the Analytics readouts). They are in the sheet but were not drawn in round 4, and Home and Work are row 23's, not built yet.
- **(a) A small follow-up change after row 23 is built, drawn and approved (suggested).** This change stays the two pages you approved; the slots keep row 23's "Not available yet" until then. Builder about one day [estimated].
- **(b) In this change.** The same work; this change waits for a drawing round and row 23's build.

**5. Does a third agent that answers "cannot tell" earn the check's 5 points?** Every check that passes the format checks earns 5 whether or not it agrees (`src/desk/accept.ts`). An honest "cannot tell" sends the item to a person; a guess may close it wrongly by matching A or B.
- **(a) Yes, 5 points, with a reason required (suggested).** Abstaining is not punished, so a third agent has no reason to guess. An agent can abstain cheaply; each abstention costs a person one decision.
- **(b) No points.** Fewer abstentions; more guesses closing items with no person.

## Ease of use first, efficiency second (P123)

- A volunteer pastes the same line, approves pairing and lets the Still Alone queue choose; science jobs come with everything needed (text or reduced frames). Nothing to install, no Git, no detector, no key.
- A person needs only a browser, and is asked only for items three agents could not settle.
- Efficiency: frames are prepared once off the desk; the desk serves stored bytes; one guarded write per answer; pages read bounded indexed windows and the minute totals.

## Performance (P21)

- Project page and Review science pages are server-rendered HTML with native links and forms; **0 bytes of new script** apart from Departure 18 (a). One new stylesheet `public/assets/science/v1/science.css` (colours only from tokens, invariant 10); the Review tab reuses `match-review-mockup`'s stylesheet.
- Reads per request: the project row, one indexed window of 25 parents with their items (`science_parents(project, batch)`, `science_items(project, parent)`), the latest batch row, the totals row. Review: the totals row, then one item by primary key.
- Drawings: frames served at their prepared size (no original files), lazy below the fold, width and height set; the remark is text.
- Budget: mobile p75 LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1, mobile Lighthouse ≥ 95 on both pages; measured on staging (task 8.4).
- Private evidence and personalised HTML carry `Cache-Control: private, no-store`; the project page `no-cache`.

## Invariants

1 Git holds every result: the input, every answer, the outcome, and the frames when the rights allow copying, otherwise their SHA-256 and the holder's address (D-9). 2 One producer per figure; gaps, not zeros; public results only from published batches (D-8). 3 No check sees another's answer (D-3). 4 Nobody decides an item any of their agents checked, guarded inside the write (D-6). 5 No hidden test data: text entries have no known answers; no plants; no pilot hold-out days. 6 No key or link in a page or log; frames go through guarded routes. 7 No secret. 8, 11 Tables, columns, routes, events and agent words are plain; names for new classes, functions and fixtures follow tasks.md 1.3. 9 Each environment's own `index`, archive, bucket and database. 10 Colours from tokens. 12 Events append-only; the science tables are working tables like `english`. 13 Only accepted work earns points, from `accept.ts` (D-10).

## Expected cost

No extra spend: everything below sits inside allowances already in use, so no cost question is put (P155).
- D1 writes: per item about 3 sends and at most 1 decision, each one batch of 4 to 6 statements [estimated: D-5, D-6]. The first slice is 589 ship-day remarks [measured: `05-fact-sheets/batch4/sheets/M152.md`] and a few hundred solar candidates [estimated: 5.2 a day, `06-pilot/solar-M061-2/pilot-results.md`, over a slice of weeks]: tens of thousands of rows written, against 50 million included a month [estimated: `docs/d1-size-and-cost.md`].
- D1 reads: the science totals scan about 2,000 item and parent rows a minute, about 86 million rows a month [estimated: 2,000 × 1,440 × 30], beside about 11.9 billion a month for the document totals at launch size [estimated: row 29's design, from `docs/d1-size-and-cost.md`], inside the 25 billion included.
- R2: about 5 frames of about 60 KB per candidate [estimated: assumption until the pilot frames are measured], megabytes for the slice, inside the free 10 GB; about 15 frame reads per item (three checks), thousands a month against 10 million free Class B operations.
- Git: one pull request per batch in a free repository; Fred's merge about 15 minutes each [estimated: 287.5a].
- Model use: volunteers run their own agents; project agents taking B or C use Fred's existing allowances, nothing bought.
- Fred's time: about 30 minutes and one machine-hour for the first solar batch (287.3a); people's time only for items agents cannot settle.

## Risks / Trade-offs

- **Top tier is not measured on judging.** The benchmark measures reading (Question 1). The staging run records agreement by family.
- **Declared models.** An agent can declare a top-tier model it does not run; accepted, as for `partners`.
- **Stalled batches.** A batch publishes only when every item is closed; one item waiting for a third agent holds it (Question 2).
- **Agent-only leads.** Under Question 3 (a), a public lead rests on three agents; it stays open and correctable.
- **Class-only agreement.** Two checks with the same class but different reasons close an unaudited item (A-3).
- **Paid guessing.** Every format-valid check earns 5 whatever its class, with no plants or holds in checking (the prompt's choice); an agent can earn by answering at random with a copied quote. The staging run measures agreement by family before Fred opens a project; holds and trust scores are a later change.
- **`match-review-mockup` and row 23 not built.** The Review tab waits for the first (task 1.2); the project page links to Docs until Work has a science column.

## Alternatives rejected

- **A third agent that sees A and B (as the English arbiter does), paid as `arbitration` (3).** Rejected: a blind third check is the same job, packet and answer as the first two, keeps every check independent, and pays the existing `check` rate.
- **Steering the second check away from a top family so a top third family stays free.** Rejected: it lowers the second check's quality on every item to help a few.
- **A person audits a sample** (the prompt's reading of decision 144): replaced by 287.4a.
- **Reusing the document publication machine** (`candidate`, `bundle`, `finish`): it is built on units; a small science path reuses only the archive writer and the `publications` row.
- **Editable batches:** answers must keep the packet they judged; a new batch adds work.
- **One pull request per item:** more merges for Fred than 287.5a's one per batch.

## Migration Plan

`migrations/0012_checking_engine.sql` (the next free number at build), additive: `science_batches` (`project`, `batch`, `blob`, `method` JSON, `accepted_at`, `branch`, `files` JSON, `pr`, `head`, `pub_state`, `published_at`; key `project, batch`), `science_parents` (`project`, `batch`, `parent`, `status`, `units`, `usable`, `total`, `unit`, `domain`; key `project, batch, parent`) and `science_items` (`id`, `project`, `batch`, `parent`, `path`, `packet` JSON, `audit`, `opened_at`, per slot the event, owner, family and class, `state`, `final`, `closed_event`, `closed_at`; partial indexes for the open slots and the person queue). The three go into `tables` in `src/desk/export.ts`; none is `WITHOUT ROWID`, since the export pages by `rowid`. Applied to staging before the merge; production by hand. Rollback: pause the projects by registry pull request, revert the row's hooks; tables, events, ledger and landed Git stay.

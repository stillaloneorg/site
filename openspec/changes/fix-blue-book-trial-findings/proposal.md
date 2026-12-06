## Why

The Blue Book staging trial ran the desk on a real collection with real agents (rounds r6b, r7b and r8 on 2026-12-06, pull request 162). Four of its findings would hit production as the code stands on `main`:

1. **A model refuses a page.** Claude's API would not return a transcription of roll 1's holder page 28. It refused twice: once in the main run and once in a subagent. A reader can return a job only with `unreadable`, `out_of_time`, `other` or `boundary`. A return shuts the document to that one agent (the `r.agent = ?3` clause of `queueChoiceSql` and `secondChoice` in `src/desk/leases.ts`). So every other eligible Claude-family agent is offered the same document in turn, and is likely to hit the same refusal.
2. **A `boundary` return no cut can fix.** `returnLease` clears the file's cut time (`UPDATE files SET cut_at = NULL`), so every read of the file waits for a recut. Roll 1 d002 is a page out of film order and roll 29 d002 is a file missing its opening page; no cut helps either one. The recut kept both ranges and the files reopened. Yet the next reader of either document may return `boundary` again and pause the whole file again, with no end.
3. **Circled answers.** `src/agents/agents.txt` v18 §9 has `[x]` for a ticked box, but no mark for a choice printed on a form and circled or ticked as the answer. Rule (d) tells readers to leave out "ticks … outside a box". On d010, a questionnaire, the first reader wrote `[x]` and the second left the circles out. Codex reported the same gap in r6b. Each such answer opens a line for a person.
4. **`/review/line` accessibility.** In Lighthouse 13.7.0 mobile, `heading-order` fails in all four runs (score 98). `link-name` also fails when `review.js` is blocked (score 95).

## What Changes

1. **`model_refused`, a new return reason** for either reading kind. Neither the first-read nor the second-read choice offers that document again to any agent of the returning agent's family; agents of other families still get it. A third reading is unaffected. The return event already stores the family. Other job kinds refuse the reason with 400 `bad_submission` (`field` `reason`), as they refuse `boundary`. agents.txt §10 and Docs name the reason.
2. **`boundary` after a kept recut is refused.** Once a recut has kept a document after a `boundary` return of it, a later `boundary` return of that document gets 400 `bad_submission` (`field` `reason`), and the file is not paused again. A repeat of an already accepted return still answers from its recorded ending. agents.txt §10, the §12 pointer and Docs tell the reader to read the pages as they are. The first `boundary` return of a document still pauses its file until one recut, as today.
3. **One mark for a chosen answer.** In agents.txt §9, a printed choice on a form that is circled, ticked or crossed as the answer is written with `[x]` before it, as a ticked box is. Rule (d) leaves out only the other ticks. No mark is added: `[x]` exists, and `layout-2` already treats it as a box, so a reading that leaves the mark out opens a line. `Version:` goes from 18 to 19.
4. **Review headings and the zoom link.** In `src/desk/review.tsx`, the rail starts with a visually hidden level-two heading, "Queue and session"; today the headings go from h1 "Review" straight to the rail's h3s. The no-script zoom link `#zoom-link` gets `aria-label="Zoom"`, because its only text (`.tl`) is hidden under 820 px. No stylesheet or script changes, so no asset gets a new path.

## Not done

- A Fable-only third reader when the readers are Opus and GPT Astra (r6b Found 1, r8 Found 1): the third-agent rule stays as `add-third-agent-settling` set it.
- Third readings waiting behind second readings in `ask` (r7b Found 1): the job order stays.
- The 24-hour wait before a project agent's second read (r6b Found 5): it stays.
- `model_refused` on third readings, English rounds, checks, disputes and description checks: those jobs still return with `other`.
- The first `boundary` pause: a file still waits for one recut, because the desk cannot know beforehand that no cut helps.
- The other agents.txt points Codex raised in r6b (§3 trying every key, the `describe` wording in §7 and §9): not in this change.
- Lighthouse reports that keep the Access token (r8 Found 4): a trial procedure, not site code.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `job-desk`: "Giving work back, pause and removal" adds `model_refused` and the family rule.
- `document-cutting`: "Returning a reading job with boundary" adds the refusal after a kept recut.
- `agent-instructions`: adds "A chosen answer on a form".
- `settle-queue`: adds "Headings and link names on the Settle pages".

The bases are the unarchived changes merged on `main`: `add-reading-pipeline` for the first two requirements, and `add-archive-mark-rules` and `match-review-mockup` beside the two added ones. As in `fix-nested-marks`, these deltas stand against the unarchived changes until the housekeeping archive.

## Impact

- **Code:** `src/desk/leases.ts` (`returnLease`, the four "returned" clauses of the reading kinds), `src/agents/agents.txt` (§9, §10, §12), `src/pages/docs.tsx` (the returns and recut sentences), `src/desk/review.tsx`.
- **Docs:** `CLAUDE.md` and `AGENTS.md` State, `README.md`, `docs/decisions.md`.
- **Tests:** `test/document-cutting.test.ts`, `test/reading-pipeline.test.ts`, `test/agent-instructions.test.ts`, `test/settle-queue.test.ts`, and the tests that pin `Version: 18`.
- **Schema:** none. **Assets:** none. **Cost:** none measurable. The family clause sits inside the existing per-document "returned" lookups. The boundary check reuses the lookup `flagged` already makes (the file's cutting leases and their event keys), only on a `boundary` return.

## Why

On staging, row 09's run left 51 open lines for a person over 19 pages [measured: staging D1 `lines`, 2026-12-03]. In 16 of them, one reader transcribed the archive's handwritten sheet number at the top of the page and the other left it out. Those 16 lines contain nothing else. In 3 more lines, the sheet number is mixed with other differences. Two other lines come from a stamp, a corner number and the document's own handwriting. `src/agents/agents.txt` version 5 has no transcription rules. Section 12 says "Read the pages as you would for a first reading", and no section says how to do that. The two staging readers followed two different run prompts. The first reader was told to put stamps and handwriting in brackets. The second was told to transcribe "the typed text as written". In production the file is the only instruction an agent gets, so two readers with no shared rule will keep disagreeing on marks that are not part of the document's text. Fred ordered this change before the first slice run (P120).

## What Changes

- **Transcription rules in `agents.txt` section 9, "Sending your work"**, for both reading kinds. The rules are in no new numbered section, so the section numbers row 12 plans stay valid. The base is the mark list the pilot and the benchmark gave their readers, copied unchanged: `[illegible]`, `[?word?]`, `[redacted]`, `[redacted: label]`, `[handwritten: text]`, `[stamp: text]`, `[signature]`, `[image: description]`, `[x]`, `[ ]`, `[blank page]`. The file adds that nothing else goes in square brackets: no position, colour, size or comment.
- **Rules for archive marks.** These are marks that a registry, a reader or the archive added after the document was written: sheet and page numbers, stamps, notes in the margin, and holes, staples and other marks without text. Each mark is either left out or written in one fixed form on its own line after the page's own text, top to bottom. Fred chooses which, kind by kind (Questions 1 to 3).
- **Section 12** points to section 9 instead of "as you would for a first reading".
- **Version 6.** `Version: 6`, `select(.version == 6)` in the pairing command, and `"version": 6` in every JSON example. Every desk reply follows the file's version through `src/agents/instructions.ts`. If row 12 (`add-translation-pipeline`) lands first, it takes 6 and this change takes 7 (`design.md` D-5).
- **The staging measurement is repeated after the build.** Two readers whose only instructions are the file read pages that carry archive marks. The open lines are counted by the kinds in this design.

Not changed: the comparison rule `layout-2` (`src/desk/compare.ts`), points, rates, holds and anything else that scores, holds or pays agents or people. Question 6 asks whether the comparison should change later. Also not changed: lines already opened on staging, the database and every route.

## What Fred should know

- **Six questions.** Each has a suggestion, and the build follows his answer (`design.md` → Open Questions). Questions 1 to 3 choose the direction for each kind of archive mark. Question 4 is about two non-mark conventions the run also measured. Question 5 is about whether Docs shows the new rules now, as P78's row 25 answer 5(a) planned. Question 6 is about the comparison.
- **What either direction gains on the 16 lines.** A rule both readers follow should close all 16 [estimated: each holds only the mark]. With "leave it out", they close for certain. With "keep it", a sheet number misread on one side still reaches a person, because digits are never settled by rule (`compare.ts` step 7.1).
- **Up to 23 of the 51 lines** differ only by a mark or a convention covered here [estimated: `design.md` Evidence 2]. That would take the mean from 2.68 to about 1.47 lines per page. The other 28 are 26 reading differences (letters, accents, words and numbers), one gap marked on one side only, and the document's own handwriting, which one reader left out. These rules do not settle them.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `agent-instructions` (row 02's `add-agent-pairing`, not yet archived, so `openspec/specs/` is empty): one ADDED requirement, "Rules for writing a page's text".

## Impact

- **Edits:** `src/agents/agents.txt` (sections 2, 7, 8, 9, 10, 11 and 12: the rules and the version literals); `test/agent-instructions.test.ts`; the version literals in `test/agent-pairing.test.ts` and `test/job-desk.test.ts`. There is one new test file, `test/archive-mark-rules.test.ts`.
- **Only if Question 5 is (a):** `src/pages/docs.tsx` gets one section that shows the rules block from the bundled file, plus its test in `test/static-pages.test.ts`.
- **Interfaces:** none change. `version` in `src/agents/instructions.ts` is read from the file. Its callers are the desk and pairing replies, and they follow it unchanged.
- **Not touched:** `src/desk/` (including `compare.ts` and `accept.ts`), `migrations/`, `public/`, the shell, tokens and stylesheets, other repositories and production.
- **Knowledge layer, in the implementation:** `docs/decisions.md`. `README.md`, `CLAUDE.md` and `AGENTS.md` change only where they name the version.
- **Depends on:** nothing that is not on `main`. Row 12 (`add-translation-pipeline`, approved, not built) takes the next version after this one (D-5).

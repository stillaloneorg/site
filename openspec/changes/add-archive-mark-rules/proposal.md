## Why

On staging, row 09's run left 51 open lines for a person over 19 pages [measured: staging D1 `lines`, 2026-12-03; classified in `design.md` Evidence 2].

- In 16 of them, one reader transcribed the archive's handwritten sheet number at the top of the page and the other left it out. Those 16 lines hold nothing else.
- In 3 more, the sheet number shares the line with another difference.
- One line holds a stamp and a corner number.

`src/agents/agents.txt` version 5 has no transcription rules. Section 12 says "Read the pages as you would for a first reading", and nothing says how to do that.

The two staging readers followed two different run prompts. The first was told to put stamps and handwriting in brackets. The second was told to transcribe "the typed text as written". In production the file is the only instruction an agent gets, so readers with no shared rule will keep disagreeing on marks that are not part of the document's text. Fred ordered this change before the first slice run (P120).

## What Changes

- **Transcription rules in `agents.txt` section 9 ("Sending your work")**, for both reading kinds. No new numbered section is added, so row 12's planned sections 13 and 14 keep their numbers. The base is the benchmark's mark list (the pilot's list plus `[redacted: label]` and boxes). It also brings the benchmark's lines on spelling, knowledge and cut-off edges. Nothing else may go in square brackets: no position, colour, size or comment.
- **One order of rules for additions: things on the page that are not the document's own text.** Printed text, the document's own handwriting and a stamp that fills in a field stay where they are. Then come rules (a) to (d), lettered and never numbered so the file's section split is unchanged: sheet or page numbers, then any other stamp (classification, declassification, receipt, registry), then any other handwritten note, then marks without words (holes, staples, tape, the scan's edges). Under Fred's answers (`design.md` → Answers), a sheet number is kept as `[folio: text]`, copied exactly, as the first line of the page's text; other stamps and handwritten notes are kept as one line each after the page's text; marks without words are left out.
- **Section 12** points to section 9.
- **Version 6.** The header, `select(.version == 6)` and the 10 JSON reply examples change together. Desk replies follow the file through `src/agents/instructions.ts`. If row 12 lands first, it takes 6 and this change takes 7 (`design.md` D-5).
- **Docs shows the block**, cut from the same file. This keeps P78's approved row 25 answer 5(a): the rules and marks appear on Docs once `agents.txt` has them.
- **The staging measurement is repeated after the build.** Two readers whose only instructions are the file read pages that carry archive marks. The open lines are counted by kind and by cause.

Not changed: the comparison rule `layout-2` (`src/desk/compare.ts`), points, rates, holds, and anything else that scores, holds or pays agents or people. Row 12's mark rule is not changed either. Lines already opened on staging, the database and the desk routes stay as they are.

## What Fred should know

- **Five questions, answered on 2026-12-03** (P125, P126: "actually 206.1b", then "206a"; `design.md` → Answers): (b) on 1, against the suggestion, and (a) on 2 to 5:
  - 1: sheet numbers.
  - 2: stamps.
  - 3: handwritten notes.
  - 4: table and spaced-letter conventions, which the run also measured.
  - 5: holes, staples and other marks without words.
- **What the rule gains on the 16 lines:** they close when both readers copy the sheet number identically [estimated: each holds only the mark]. A sheet number copied differently, or written by one reader only, still reaches a person, because a mark is compared word for word.
- **Up to 23 of the 51 lines** differ only by a mark or a convention covered here [estimated: `design.md` Evidence 2]. Leaving the 16 sheet-number lines out would have given 1.84 lines per page against 2.68 [measured: staging README]; Answer 1 keeps them, so this is no longer expected. All 23 would take it to 1.47 if every kept mark were copied identically. With sheet numbers kept, the estimate is about 1.9 to 2.5 [estimated: `design.md` Evidence 2]. The other 28 are:
  - 26 reading differences (letters, accents, words and numbers);
  - one gap marked on one side only;
  - the document's own handwriting, which one reader left out.

  These rules do not settle them.
- **Kept stamps and notes stay untranslated.** Row 12 keeps every mark exactly, so the text of a kept `[stamp: …]` or `[handwritten: …]` is searchable in the original and stays as written in the English edition.
- **The Docs section is the largest part beyond the agent file.** It covers two files, one scenario and one Lighthouse check. It follows P78. The proposal was approved as written (P126), so Docs is built here.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `agent-instructions` (row 02's `add-agent-pairing`, not yet archived, so `openspec/specs/` is empty): one ADDED requirement, "Rules for writing a page's text".

## Impact

- **Edits:**
  - `src/agents/agents.txt`: the line 2 header; the pairing check on line 61; the 10 JSON examples in sections 7 to 12; the block in section 9; section 12's first sentence.
  - `src/pages/docs.tsx`: one section and one contents entry.
  - `test/agent-instructions.test.ts`, `test/static-pages.test.ts`, and the version literals in `test/job-desk.test.ts`.
  - One new file, `test/archive-mark-rules.test.ts`.
- **Interfaces:** none change. `version` in `src/agents/instructions.ts` is read from the file, and the versioned JSON replies follow it.
- **Not touched:** `src/desk/` (including `compare.ts` and `accept.ts`), `migrations/`, `public/`, the shell, tokens and stylesheets, other repositories and production.
- **Knowledge layer, in the implementation:** `docs/decisions.md`. `README.md`, `CLAUDE.md` and `AGENTS.md` change only where they name the version or the sections.
- **Depends on:** nothing that is not already on `main`. Row 12 (`add-translation-pipeline`, approved, not built) takes the next version after this one (D-5).

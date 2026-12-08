## Why

Two readers of the same form often write the same boxes in different orders. `agents.txt` v19 §9 has one table line ("Tables: one row per line, cells separated by " | "…"). It has a rule for a chosen answer on a form, but none for the order of a form's boxes. So one reader writes a record card row across (`3. SOURCE | 10. CONCLUSION`), and the other writes it box by box. `compare()` (`layout-2`) opens items for the moved words, and a third reader or a person must then settle them. In the local trial (P330), v19 opened 59 order lines and 22 to 26 pipe lines per run on 10 form pages. None of these lines was a disagreement about the words. Fred ordered the reading order for forms fixed before production (P330). He also asked for the best rule found by the trials, for his approval (P337).

## What Changes

- `src/agents/agents.txt` §9: the reading part of the rules block (from "On a reading or second-reading job" to the line before "Then apply these rules") becomes the lab's rule `r2m+` (`RF/v20-rule.txt`, SHA-256 `1947e229…`, 671 words), word for word. Fred approved this proposal as "568a" with the rule chosen by measurement instead of `r2` (P338, P361); `design.md` gives the numbers. Against v19 it replaces the three-line table paragraph with a table rule and a box-by-box form rule, narrows `[illegible]` and widens `[?word?]` to numbers, makes `[image: description]` `[image: kind]` with each label on its own line, drops `[ ]` (an empty box is not written), says classification words are plain text even when stamped, and adds four lines: omit printed fill-in lines, a slashed zero is 0, and `[redacted]` stands alone. The block grows from 748 to 1,044 words (the reading part, which the lab sent to readers: 377 → 671).
- One change from the measured text is layout only. The example's lead-in is rewrapped so that `3. SOURCE` does not start a line, and the six example lines are indented by two spaces, as the mark list is. A §9 line that starts with a digit and a full stop reads as a section heading. `add-archive-mark-rules` forbids such a line, and `test/agent-instructions.test.ts` checks it. Such a line would also change the heading list and truncate §9 in the section splits (`test/agent-instructions.test.ts`, `test/job-desk.test.ts`). No word changes. The end-to-end staging run checks that readers do not copy the indent.
- Rule (b) reads "Any other stamp but classification words, including declassification, …" instead of naming classification stamps, so it no longer contradicts "Classification words are plain text, even when stamped." The lab's readers never saw rule (b): the lab sent only the reading part.
- `Version:` goes from 19 to 20: the header, the pairing command's check and every versioned JSON example. Docs shows the block from the same source.

The reading part, exactly as it stands in `agents.txt`:

```text
On a reading or second-reading job, write each page's text from its image,
in the page's own language. Keep the
words, spelling, errors, capitals, abbreviations, punctuation and line breaks
as they are. Do not translate, correct, summarise, explain or comment. Never
complete a word, number or line from knowledge: text you cannot see is a gap.
If a line runs off the edge of the page, stop where the ink stops.
Use only these marks, in English and exactly in this form:
  [illegible]           a stretch where you can read nothing, one per stretch
  [?word?]              a word or number you can partly read, with your best
                        reading
  [redacted]            text blacked out, whited out or cut away
  [redacted: label]     the same, with the label printed on or beside the bar
  [handwritten: text]   handwriting; the other marks apply inside it
  [stamp: text]         the text of a stamp or seal
  [folio: text]         a sheet or page number added to the page; see (a)
  [signature]           a signature whose name you cannot read; write a
                        readable one as [handwritten: name]
  [image: kind]         a photograph, drawing, map or diagram, in one or two
                        words; each label on it follows on its own line
  [x]                   a ticked or crossed box; an empty box is not written
  [blank page]          a page with nothing left to write but sheet numbers
Put nothing else in square brackets: no position, colour, size, ink or comment.
On a form, write [x] before a printed choice that is circled, ticked or
crossed as the answer, as for a ticked box. The other choices stay as printed.
Printed or typed text, including headings, the document's own page numbers
and classification words, goes where it stands as plain text. If you cannot
tell whether something is printed or stamped, treat it as printed.
Classification words are plain text, even when stamped.
The document's own handwriting, such as a handwritten letter, a filled-in
field, a signature, a correction or an insertion, goes where it stands, even
in a margin, each line as [handwritten: text] (an unreadable signature is
[signature]). A stamp that fills in a field, such as a date after "Date:",
goes there as [stamp: text].
A table is rows that all have the same columns, such as a log, a list or a
roster, with or without a printed heading row. Write one row per line with
" | " between cells. Every row keeps all its cells: an empty cell is
nothing between its separators, so a row may start or end with " | ".
Never drop or shift a cell; leave out a row with no writing in it. No
ruling row.
Everything else made of boxes or fields, a questionnaire included, is a
form. Write one box at a time: its printed label, then what is in it, with
line breaks as on the page, before the next box. Never put two boxes on
one line and never use " | " on a form. Take numbered boxes in their
printed number order, even across columns, and a question's lettered
choices in letter order, one per line, even across columns. Take
unnumbered boxes by their top edge, top to bottom, and boxes level with
each other left to right. A box inside another box goes with it. A
question keeps its answer and its printed choices. A blank with a caption
printed under it, such as Day, Month or Year, is a box: its caption, then
what is written on it. An empty box is its label alone. Text outside the
boxes, such as the form's title or number, goes where it stands.
For example, a card with boxes 1. DATE and 2. LOCATION side by
side and 3. SOURCE under box 1 is written:
  1. DATE
  3 May 52
  2. LOCATION
  Dayton, Ohio
  3. SOURCE
  Military
Write a word printed with spaces between its letters as one word.
Omit printed fill-in lines.
Write a slashed zero as 0.
[redacted] stands alone: a space before it, and after it unless
punctuation follows.
```

Not changed: `compare()`, `layout-2` and `layout-3`, the work bound, the third-agent rule, the desk, `/desk/*`, rules (a), (c) and (d), and every other line of the file.

## Evidence (five local runs, Opus 5.5 and GPT-6.2 Astra as readers, the site's own `compare()`; open lines = `compare(A,B).open.length`)

1. Local trial, 10 form pages + 1 letter: open lines on the forms went from 143 and 132 (v19, twice) to 51 (r2). Order lines went from 59 to 5 and pipe lines from 22–26 to 0. The control letter stayed at 13–14.
2. Lab round 1 (9 tuning pages, 6 hold-out, 3 repeats × 2 readers): on the hold-out, r2 35 = `all` 35, `tab` 40. On a tie the shorter rule wins, so r2 won. Coverage was 263–267 of 271 inventoried items, with the same items missed under every rule.
3. Lab round 2 (marks): five extra mark lines (`m5s`) cut the tuning pages from 116 to 93 and the hold-out from 115 to 104. They went into round 3 as `r2m`.
4. Lab round 3 (14 hard pages, none tuned on): r2 141, r2m 131, r2m+ 131. The difference lies within r2's own repeat spread of 20, so the shorter r2 was kept. Without the best page (n3note): r2m 121, r2m+ 124, r2 122.
5. Lab round 4 (12 new handwritten pages): r2 108, r2m+ 96. The gap is inside r2's spread of 20. Without the faded fax form (s4occ), 69 against 67.
6. Guard: scan spot-checks and the coverage inventories found no text lost under r2. Whole-page fallbacks: 0 on every hold-out.
7. Not fixed by any rule: the third reading of a long handwritten log settles 0 lines under v19 and v20 alike, because each script exceeds the work bound W. That fix belongs to the comparator, and P330 keeps it out of this change.

Reports: `RF/tune-form-reading-order-local.out.md`, `RF/prompt-lab-r1.out.md`, `RF/prompt-lab-r2-marks.out.md`, `RF/prompt-lab-r3.out.md`, `RF/prompt-lab-r4.out.md` in the programme folder.

## Cost

- **Money:** none. 1,368 model calls ran on existing subscriptions (Claude, Codex, Antigravity). Nothing was billed per call.
- **Readers:** 296 more words in `agents.txt` (7,371 → 7,667, +4.0%). A reader reads them once per session.
- **Settlers:** fewer open lines on forms. The control letter did not rise against v19. Tables and typed pages were measured only against other v20 candidates, not against v19.
- **Build:** one text replacement, the version raise, and the tests that pin the old text.

## Follow-up (in the build's tasks)

One end-to-end staging run at v20 on one form, one table page and one letter. Two agents of different owners and families read each page, and staging compares the readings. The run checks the order, the pipes, the example's indent, and what each reader writes for an unticked checkbox (`[ ]` or the label alone) in the stored readings.

## The rule chosen (568a)

The proposal first offered `r2` and left `r2m+` to Fred (527). Fred approved the change with the rule the prompt lab chose by measurement (rounds 5–7, P338): `r2m+`, unchanged. No later candidate met the lab's winner rule; see `design.md`. `r2` stays in the Evidence above as the rule `r2m+` was built on.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `agent-instructions`: adds "Tables and forms in reading order" and "Marks and classification words at v20". The base is `add-archive-mark-rules`, whose requirement "Rules for writing a page's text" is merged on `main` but not yet archived. Its table bullet stays true: tables are still one row per line with ` | `. The first added requirement sets the detail and adds the form rule. The second replaces that requirement's mark list (`[image: kind]`, no `[ ]`) and narrows its rule (b) to stamps other than classification words. As in `fix-blue-book-trial-findings`, this delta stands beside the unarchived change until the housekeeping archive.

## Impact

- **Text:** `src/agents/agents.txt` (§9 reading part, rule (b) and every version mark).
- **Tests:** `test/agent-instructions.test.ts` (the pinned block, the version and the card comparison), plus the version pins in `test/job-desk.test.ts`, `test/dispute-review.test.ts` and `test/translation-pipeline.test.ts`. `test/static-pages.test.ts` compares Docs with the block cut from `agents.txt` itself and needs no edit.
- **Docs:** `docs/decisions.md` gets one row. README, `CLAUDE.md` and `AGENTS.md` cite no agents.txt version or mark, so they stay unchanged.
- **Spec:** `specs/agent-instructions/spec.md` (ADDED).

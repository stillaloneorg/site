## Why

Two readers of the same form often write the same boxes in different orders. `agents.txt` v19 §9 has one table line ("Tables: one row per line, cells separated by " | "…"). It has a rule for a chosen answer on a form, but none for the order of a form's boxes. So one reader writes a record card row across (`3. SOURCE | 10. CONCLUSION`), and the other writes it box by box. `compare()` (`layout-2`) opens items for the moved words, and a third reader or a person must then settle them. In the local trial (P330), v19 opened 59 order lines and 22 to 26 pipe lines per run on 10 form pages. None of these lines was a disagreement about the words. Fred ordered the reading order for forms fixed before production (P330). He also asked for the best rule found by the trials, for his approval (P337).

## What Changes

- `src/agents/agents.txt` §9: the three-line table paragraph is replaced by the paragraph below. It is the measured rule `r2` (`rules-v20r2.txt` lines 31–57, SHA-256 of the whole file `4d8a11b9…`), word for word. The rules block grows from 748 to 999 words (the part before the additions, which the trials sent to readers: 377 → 628).
- One change from the measured text is layout only. The example's lead-in is rewrapped so that `3. SOURCE` does not start a line, and the six example lines are indented by two spaces, as the mark list is. A §9 line that starts with a digit and a full stop reads as a section heading. `add-archive-mark-rules` forbids such a line, and `test/agent-instructions.test.ts:135` checks it. Such a line would also change the heading list (`:96`) and truncate §9 in the section splits (`:121`, `:273`, `test/job-desk.test.ts:630`). No word changes. The end-to-end staging run checks that readers do not copy the indent.
- `Version:` goes from 19 to 20 (or the next free number at the build's last rebase): the header, the pairing command's check and every versioned JSON example. Docs shows the block from the same source.

The new paragraph, exactly as it will stand in `agents.txt`:

```text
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
```

Not changed: `compare()` and `layout-2`, the work bound, the third-agent rule, the desk, `/desk/*`, the mark list and every other line of the rules block.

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
- **Readers:** 251 more words in `agents.txt` (7,371 → 7,622, +3.4%). A reader reads them once per session.
- **Settlers:** fewer open lines on forms. The control letter did not rise against v19. Tables and typed pages were measured only against other v20 candidates, not against v19.
- **Build:** one text replacement, the version raise, and the tests that pin the old text.

## Follow-up (in the build's tasks)

One end-to-end staging run at v20 on one form, one table page and one letter. Two agents of different owners and families read each page, and staging compares the readings. The run checks the order, the pipes, the example's indent, and what each reader writes for an unticked checkbox (`[ ]` or the label alone) in the stored readings.

## Alternative (Fred decides, 527)

`r2m+` (`run-lab3/rules-r2m+.txt`, SHA-256 `1947e229…`, 671 words, +43) is r2 with the edits below, against the rules block. It is steadier: its repeat spread was 3, against r2's 20, in rounds 3 and 4. Opus writes about 70% fewer `[illegible]`, and figure descriptions get shorter. Most of its gain comes from the two most damaged pages (n3note −12, s4occ −10). Without those two, both rules total 115 on the 17 handwritten pages of rounds 3 and 4, and 191 on all 24 remaining pages of those rounds.

Choosing it is one decision, but the build would grow:
- `[ ]` leaves the closed mark list of `add-archive-mark-rules`, and `[image: description]` becomes `[image: kind]`.
- "Classification words are plain text, even when stamped" conflicts with rule (b), which keeps classification stamps as `[stamp: text]`. Rule (b) and its requirement would change with it.

The classification line goes after "treat it as printed."; the last four lines go after the closing letter-spaced line.

```diff
-  [illegible]           a word or stretch you cannot read, one per stretch
-  [?word?]              a word you can partly read, with your best reading
+  [illegible]           a stretch where you can read nothing, one per stretch
+  [?word?]              a word or number you can partly read, with your best
+                        reading
-  [image: description]  a photograph, drawing, map or diagram, with its labels
-  [x] and [ ]           a ticked or crossed box, and an empty box
+  [image: kind]         a photograph, drawing, map or diagram, in one or two
+                        words; each label on it follows on its own line
+  [x]                   a ticked or crossed box; an empty box is not written
+Classification words are plain text, even when stamped.
+Omit printed fill-in lines.
+Write a slashed zero as 0.
+[redacted] stands alone: a space before it, and after it unless
+punctuation follows.
```

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `agent-instructions`: adds "Tables and forms in reading order". The base is `add-archive-mark-rules`, whose requirement "Rules for writing a page's text" is merged on `main` but not yet archived. Its table bullet stays true: tables are still one row per line with ` | `. The added requirement sets the detail and adds the form rule. As in `fix-blue-book-trial-findings`, this delta stands beside the unarchived change until the housekeeping archive.

## Impact

- **Text:** `src/agents/agents.txt` (§9 rules block and every version mark).
- **Tests:** `test/agent-instructions.test.ts` (the pinned block, the version and the card comparison), plus the version pins in `test/job-desk.test.ts`, `test/dispute-review.test.ts` and `test/translation-pipeline.test.ts`. `test/static-pages.test.ts` compares Docs with the block cut from `agents.txt` itself and needs no edit.
- **Docs:** `docs/decisions.md` gets one row. README and `CLAUDE.md` cite no agents.txt version, so they stay unchanged.
- **Spec:** `specs/agent-instructions/spec.md` (ADDED).

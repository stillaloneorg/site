## Context

| Fact | Where | Consequence |
|---|---|---|
| `agents.txt` is at `Version: 5` and 19,334 bytes. Its pairing command selects `.version == 5`. The value `"version": 5` occurs 12 times in total [measured: `wc -c`, `grep -c`]. | `src/agents/agents.txt` | The version and every literal change together (D-5). |
| No section says how to write a page's text. Section 9 sets size and encoding. Section 12 line 352 says "Read the pages as you would for a first reading", and no section says how to do that. | `src/agents/agents.txt:257-265,350-353` | The rules go into section 9, and section 12 points to them (D-1). |
| Every desk and pairing reply carries the file's version, read from the file's second line. | `src/agents/instructions.ts:3` | Replies need no code change. The test literals change (D-6). |
| The `layout-2` comparison treats any span that contains `[` or `]`, or starts inside a mark, as excluded. Such a span is compared exactly, without folding case or punctuation. | `src/desk/compare.ts:222,287-292` | Two readers settle a kept mark only when they write it identically (D-3). |
| A line present in one reading and absent in the other becomes one item. Its words on one side are not equal to the empty other side. Neither side has a line-end hyphen, so `decision` returns `open`. This happens with or without brackets. | `src/desk/compare.ts:111-150,293-297` | Every mark that one reader writes and the other omits goes to a person. |
| Identical runs on both sides produce no edit and no item. A line written in a different place on each side becomes two edits, and P84 keeps "lines in another order" with a person. | `src/desk/compare.ts:76-108`; P84 | A kept mark needs a fixed place as well as a fixed form (D-3). |
| Row 12 (`add-translation-pipeline`, approved, not built) plans `agents.txt` version 6, with new sections "13. A translation" and "14. An arbitration". It also keeps marks through translation. | `origin/feat/add-translation-pipeline`, its `design.md` D-12 | This change adds no numbered section. The first of the two to land takes 6 (D-5). |
| Row 25's approved answer 5(a) (P78): Docs shows only what `agents.txt` says, and the reading rules and marks table "appear when a change adds them to `agents.txt`". | `openspec/changes/add-static-pages/design.md` Open Question 5; `src/pages/docs.tsx` | Question 5. |

## Evidence

### 1. What readers were told before

- **The pilot** (planning folder, `06-pilot/digitisation/prompts/transcribe.md`, lines 7–16) gave its readers this list: "Use only these marks, exactly as written: `[illegible]` for any word or stretch you cannot read … `[?word?]` for a word you can partly read … `[redacted]` for text that has been blacked out, whited out or cut away. `[handwritten: text]` around handwritten text (the same marks apply inside it) … `[stamp: text]` for the text of a stamp or seal. `[signature]` for a signature whose name cannot be read. `[image: short description]` …". It also said: "Forms: write each field as `label: value` on one line … Tables: one row per line, cells separated by ` | `. Stamps and marginal notes go where they appear in reading order. A page with no text: write `[blank page]`." `combined.md` in the same folder repeats this list.
- **The benchmark** (`11-benchmark/build/prompts/transcribe-and-tag.md`) ranks the models the file suggests. It uses the same list plus `[redacted: LABEL]` for a label printed on the bar and `[x]` / `[ ]` for boxes. It adds: "Copy misspellings and odd forms exactly. Never complete a word, number or line from general knowledge … If a line is cut off by the edge of the page, stop where the ink stops." `11-benchmark/build/SPEC.md` line 32 fixes the same marks for the answer key.
- **Neither prompt mentions sheet or page numbers that an archive adds.** Neither says where a mark goes, except "where they appear in reading order".
- **What the pilot learned** [measured]: "Square brackets worked" (`pilot-results.md`, design note 1). On the 15 control pages, the only residue for all six models was "one stamp placed elsewhere in reading order" (`pilot-results.md` §1). The settling experiment groups handwriting and stamps as one kind. That kind was the largest group of disputed lines: 35 of 114 for Sonnet + Sol and 26 of 101 for Opus + Astra (`settle-exp/REPORT.md`, "Set-up").
- **The staging readers.** Row 07's first reader was told: "describe a stamp or handwriting in one bracketed line such as [stamp: …]" (`14-panel/research/20261201-staging-desk-run/claude.brief.md`, step 6). Row 09's second reader was told: "the typed text as written, line by line … mark what you cannot read as the file says". The file says nothing, so the reader wrote: "Only typed text was transcribed … gives no illegibility marker. Used [ilegível]" (`14-panel/research/20261202-staging-row09/codex-reader-run-log.md`). **The 51 lines therefore measure two different run prompts as well as the file's silence.** In production the file is the only instruction (section 1).

### 2. The 51 staging lines by kind

Method: the 51 `lines` rows of the file ARX 0197 were read from staging D1 with SELECT only, on 2026-12-03. Each span was cut from the two readings by its byte offsets. The readings were fetched read-only from the staging bucket into a private scratch folder and deleted after counting. Each item was classified by reading both spans. No page text, private person's name or lease id is copied here.

| Kind | Items | Pages | Closed by these rules? |
|---|---|---|---|
| The archive's handwritten sheet number (file code and "page N of 20", top corner) in A, nothing in B | **16** | p004–p017, p019, p020 | Yes, under either answer to Question 1 [estimated: the item holds only the mark] |
| Sheet number combined with another difference in the same item: a classification stamp that B wrote as plain text (1); a heading printed with spaced letters, which B wrote spaced (2, one of them also holding A's bracketed comment on the scan's edges) | 3 | p002, p003, p018 | Yes, with Questions 1, 2 and 4 (a), and the "nothing else in brackets" rule [estimated] |
| A wrote a corner number and a classification stamp with words of position and appearance, and B left both out | 1 | p002 | Yes, with Questions 2 and 3 [estimated] |
| The document's own handwriting (routing-slip entries and signatures), which A wrote and B left out because its prompt said "typed text" | 1 | p002 | Not counted. Both readers will write it, but handwriting readings still differ. |
| Letters printed with spaces between them (A joined, B spaced) | 2 | p019 | Yes, with Question 4 (a) [estimated] |
| Table cells: A ` \| `, B spaces | 1 | p002 | Yes, with Question 4 (a) [estimated] |
| A gap marked on one side only (B wrote a gap mark in Portuguese where A read a letter) | 1 | p010 | No. The mark name becomes English, but one reader still marks a gap the other does not. |
| Reading differences: letters, accents, words, numbers | 26 | 14 pages | No |
| **Total** | **51** | 19 | **Up to 23** [estimated] |

With every suggested answer, up to 23 items would close [estimated]. That leaves about 28 lines over 19 pages, a mean of 1.47 against the measured 2.68. With Question 4 (b), up to 18 items would close. The comparison with the pilot's 5.5 to 5.9 is not like for like: the pair differs and there are 19 pages.

### 3. How `layout-2` treats a line present on one side only

See the Context rows above. Bracketed text is never folded and never settled when it differs. Text on one side only is always `open`. Identical text in the same place makes no item. So a rule closes these lines only if two readers make the same choice. They must write the same mark, in the same form, in the same place, or both leave it out. The comparison stays as it is (Question 6).

## Goals / Non-Goals

**Goals:** to give two independent readers, through the file alone, the same choice for every mark that is not part of the document's own text. To start from the pilot's list (P120). To keep the change to one block of text, its version, and its tests.

**Non-Goals:** changing `compare.ts`, its rule name, points, rates or holds. Re-reading or reopening staging's 51 lines. Adding new marks beyond `[folio: …]` if Question 1 is (b). Adding rules for reading order on forms, hyphens or zeros: the pilot's other design notes stay unmeasured on staging. Docs beyond Question 5.

## Decisions

### D-1. Where the rules go

The rules go in section 9, "Sending your work", as one block after the paragraph about the 64 KB limit and before "Save each page's text in its own file". Section 12's first sentence becomes: "Write the pages by the rules in section 9." Both reading kinds see them, and no section number changes, so row 12's planned sections 13 and 14 keep their numbers. Rejected: a new section 13, which collides with row 12's numbering, and section 7, which is about getting a job, not writing it.

### D-2. The base list is the pilot's and the benchmark's, unchanged

The block lists `[illegible]`, `[?word?]`, `[redacted]`, `[redacted: label]`, `[handwritten: text]`, `[stamp: text]`, `[signature]`, `[image: description]`, `[x]`, `[ ]` and `[blank page]`. It also lists the benchmark's rules about spelling and knowledge. The models the file suggests (section 5) were ranked under exactly this list. Row 09's D-7 names these marks as the ones the comparison keeps for a person. Row 12 keeps them through translation. Mark names are in English whatever the page's language. A Portuguese gap mark would otherwise differ from an English one. The only new name is `[folio: …]`, and only if Question 1 is (b).

### D-3. One form and one place for every kept mark

- Each kept archive mark goes on its own line, in the list's form, with the text copied exactly as it is written.
- The block says: "Put nothing else in square brackets: no position, colour, size, ink or comment." A's staging descriptions ("top right", "boxed", a note on the scan's edges) would differ even when both readers keep the mark, because bracketed text is compared exactly.
- **Place.** Kept stamps and margin notes go after the page's own text, top to bottom. At the same height, left goes before right. A kept sheet number (Question 1 (b)) is the first line. P84 keeps lines in another order with a person, and the pilot's only control residue was a stamp placed elsewhere.
- Handwriting that belongs to the document's text stays where it is, in `[handwritten: …]`. That includes a filled-in field, a signature, or a correction between the lines.
- This decision is the form. Whether each kind is kept or left out is Fred's choice (Questions 1 to 3).

### D-4. Marks with no text

The block says to leave out holes, staples, tape, stains, folds, underlining, ticks without words, and the scan's edges. It also says to write no comment. This is not put to Fred as a question: such a mark has no text to keep, and the scan stays public at the holder. On staging, one bracketed reader comment was part of an open item.

### D-5. Version: the first to land takes 6

- **If this change lands first** (expected: it is one text block, and row 12 waits for row 11's build), it takes `Version: 6`. Row 12's build must then do four things:
  - Use 7 in its `Version:` line, its `select(.version == 7)` and every JSON example.
  - Amend its spec's "version 6" to 7 in its build pull request, with one line in its design's Answers.
  - Keep its sections 13 and 14. This change adds no section.
  - Word its translation rule against section 9's list. It translates the text inside `[handwritten: …]` and `[stamp: …]`, keeps every other mark (and `[folio: …]` if Question 1 is (b)) exactly, and checks marks against the pinned original as it already plans.
- **If row 12 lands first**, this change takes 7, with the same steps in reverse.
- In either case the version and all of its literals change in one commit.

### D-6. Tests

- `test/agent-instructions.test.ts` checks two things: the second line, and that section 9 contains the rules block exactly, line for line, from one constant in the test.
- The version literals in `test/agent-pairing.test.ts` and `test/job-desk.test.ts` follow.
- `test/archive-mark-rules.test.ts` runs `compare` from `src/desk/compare.ts` on invented page texts written by the rules. These are the scenarios' readers. It checks that rule-following texts leave no item, and that the comparison is unchanged for a mark on one side only.
- No test runs a model. The behaviour of real agents is measured on staging (tasks 5).

## Performance (P21)

`/agents.txt` is a text file for agents, not a page under the site-shell budget. It grows by about 2 KB [estimated: the block's draft below]. No asset or stylesheet changes. Under Question 5 (a), Docs gains one `section` with a `pre` block of about 2 KB of HTML [estimated: the same block] and one contents link. It uses the job example's existing `pre` styling, with no new CSS, script, font or image. The build measures the Docs response bytes before and after against the budget in `openspec/changes/add-design-system/specs/site-shell/spec.md`. Under Question 5 (b), no page changes.

## Invariants

- **3.** The rules are general text written for this change. They contain no example taken from any reading. The test fixtures are invented pages, and the block contains no page, document or file id.
- **5.** No hidden test page and no contest hold-out data is used. The staging evidence is described by kind and count only.
- **6.** No key, pairing link or lease id appears in any file. The run notes of task 5 follow the same rule.
- **8.** No easter egg appears in `agents.txt` or in anything an agent reads.
- **10.** Under Question 5 (a), no colour literal is used and no stylesheet changes.
- **2, 13.** The change adds no total and no points.

## The block as it would read (suggested answers)

Lines marked with a question change with Fred's answer. The alternatives are in Open Questions.

```text
Write each page's text from its image, in the page's own language. Keep the
words, spelling, errors, capitals, abbreviations, punctuation and line breaks
as they are. Do not translate, correct, summarise, explain or comment. Never
complete a word, number or line from knowledge. Text you cannot see is a gap.
Use only these marks, in English and exactly in this form:
  [illegible]           a word or stretch you cannot read, one per stretch
  [?word?]              a word you can partly read, with your best reading
  [redacted]            text blacked out, whited out or cut away
  [redacted: label]     the same, with the label printed on or beside the bar
  [handwritten: text]   handwriting; the other marks apply inside it
  [stamp: text]         the text of a stamp or seal
  [signature]           a signature whose name you cannot read
  [image: description]  a photograph, drawing, map or diagram, with its labels
  [x] and [ ]           a ticked or crossed box, and an empty box
  [blank page]          a page with no text
Put nothing else in square brackets: no position, colour, size, ink or comment.
Handwriting in the document's text, such as a filled-in field, a signature or
a correction, goes where it stands.
Forms: one field per line as "label: value". Tables: one row per line, with  (Q4)
cells separated by " | ". Write a word printed with spaces between its        (Q4)
letters as one word.                                                         (Q4)
Some marks were added after the document was written, by a registry, a reader
or the archive:
- A sheet or page number, written or stamped in a margin or corner, alone or
  with a file code: leave it out.                                            (Q1)
- A stamp: write [stamp: text] on its own line after the page's text.        (Q2)
- A handwritten note in a margin: write [handwritten: text] on its own line  (Q3)
  after the page's text.                                                     (Q3)
Write those lines top to bottom, and left to right at the same height.
Leave out holes, staples, tape, stains, folds, underlining, ticks without
words and the edges of the scan.
```

The "(Qn)" tags are not part of the file. The text above is about 2 KB.

## Risks / Trade-offs

- **The margin boundary and the stamp boundary are judgements.** Readers can disagree on whether a note is in the margin, or whether a heading is printed or stamped. Such a disagreement opens a line, which is the case today. The re-measurement counts these items.
- **A page that prints square brackets in its own text** cannot be told apart from a mark. This is accepted as rare, and it goes to a person as it does today.
- **Readings sent under version 5 stay as they are.** Staging's 51 lines are not reopened or re-read. The slice run (row 15) reads under the new version.
- **Agents mid-job.** When the version changes, the next reply tells them to fetch the file again (section 6). An agent paired during the deploy may fail its pairing check once.

## Rejected alternatives

- Putting the rules in each run prompt, as staging did: the file is the only instruction source (section 1, invariant), and the staging run shows that two prompts diverge.
- Ignoring bracketed lines in the comparison: Fred's rules P81 and P84 keep marks with a person, and this brief forbids changing the comparison (Question 6 asks).
- One list of archive marks per holder: this adds a layer for the future that no measurement asks for.

## Open Questions

Answer as "1a, 2a…". Each question has a suggestion and its reason. The build follows the answer, and task 2.2 fits the block and the scenarios to it.

1. **Sheet or page numbers added to the page** (handwritten or stamped, in a margin or corner, alone or with a file code; not the document's own printed page number). Evidence: 16 of 51 staging lines contain only this, and 3 more contain it [measured]. Neither the pilot nor the benchmark had a rule for it.
   - (a) **Leave it out.** This costs people nothing: there is nothing to read, so it never opens a line. For someone citing the archive page, the record still has the page id, the holder's page number and the scan by its hash and link. The sheet number stays visible on the scan. What is lost: the sheet number is not in the searchable text, and a gap in the numbering (a sheet removed from the file) shows only on the scans.
   - (b) **Keep it as the first line, as `[folio: text]`,** with the text copied exactly, whether handwritten or stamped. This keeps the sheet number searchable and quotable next to the text. The cost: digits are never settled by rule, so any misread or spacing difference on either side opens a line. Numbers were 112 of the disagreement chunks on the pilot's 73 pages for Sonnet + Sol, and a handwritten "0108" read as "105" was among the errors both readers made [measured: `followup-results.md`]. This means up to one line per page when a reader misreads [estimated].
   - Suggestion: (a). The page is already located by its id, its holder page and its scan, and a rule that leaves nothing to read cannot open a line. The confidence is moderate: I have not checked whether researchers who cite these files use the sheet number or the holder's page.
2. **Stamps** (received, registry, protocol, classification, declassification, seals). Evidence: 1 staging item and part of another [measured]. Handwriting and stamps together were the largest disputed kind in the pilot's settling experiment, 35 of 114 lines, and a misplaced stamp was the only control residue [measured].
   - (a) **Keep every stamp as `[stamp: text]`, on its own line after the page's text.** This keeps the record of when a file was classified, received or released, with no judgement about who applied the stamp. The fixed place removes the placement differences. The cost: a stamp that is misread or partly legible on one side opens a line.
   - (b) **Leave out every stamp.** No stamp line ever opens. Classification and release history leave the text and stay only on the scan. Readers must still agree on whether a heading is printed or stamped.
   - (c) **Keep stamps applied when the document was issued (classification, the issuing office) where they stand, and leave out later ones.** The reader must judge when each stamp was applied, and two readers will judge differently, which opens lines.
   - Suggestion: (a). It is the only option with no judgement about time or origin, and stamps are often what a researcher cites about a UAP file's handling.
3. **Handwritten notes in the margins** (routing, filing, initials and comments added by an official or the archive). Evidence: on staging, the corner number on p002 and B's omission of handwriting [measured]. The pilot's volunteer reference dropped two handwritten notes, and the pilot counted that as a loss [measured: `followup-results.md`].
   - (a) **Keep each as `[handwritten: text]`, on its own line after the page's text.** Notes on who saw the file and what they ordered stay in the text. The cost: handwriting is misread more often. On the pilot's 2 handwritten pages, five of six models had a loose CER of 0.03 to 0.05, against 0.003 for Astra [measured: `pilot-results.md`], so misreads open lines.
   - (b) **Leave out handwriting in the margins.** These notes open no lines, and they are lost from the text. Readers must still agree on where the margin is.
   - Suggestion: (a). These notes are often the only record of who handled a file. The pilot treated losing them as an error.
4. **Two conventions that are not marks** (tables, and letters printed with spaces between them). Evidence: 5 staging items, 2 of them shared with the sheet number [measured].
   - (a) **Add both lines** (the pilot's ` | ` for table cells, and a spaced word written as one word). They ride on the same version change.
   - (b) **Leave them out of this change.**
   - Suggestion: (a). The version change is the costly part, and the pilot's prompt already had the table rule.
5. **Docs.** Row 25's approved answer 5(a) said the reading rules and marks would appear on Docs "when a change adds them to `agents.txt`".
   - (a) **Docs gains one section, "How pages are written",** that shows this block cut from the bundled file. That gives one source, which row 25's R090 asks for. It adds about 2 KB of HTML and uses no new CSS [estimated].
   - (b) **Docs is unchanged now**, and a later change does it.
   - Suggestion: (a). It keeps the promise of P78 at no cost to the budget, and it cannot drift from the file.
6. **The comparison.** Should a later change settle by rule a line whose only content, on one side, is a whole archive mark? The pilot's R3 did this for gap marks.
   - (a) **No change now.** Decide on the re-measurement after the build (task 5).
   - (b) **Open a change for it now.**
   - Suggestion: (a). With the rules in the file, a mark on one side only should become rare, and P81 and P84 were set on measurements that this change does not repeat.

## Answers

None yet.

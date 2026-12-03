## Context

| Fact | Where | Consequence |
|---|---|---|
| `agents.txt` is at `Version: 5` and 19,334 bytes [measured: `wc -c`]. The version appears at 12 sites: the header on line 2, `select(.version == 5)` on line 61, and 10 JSON reply examples [measured: `grep -o`]. | `src/agents/agents.txt` | The header, the pairing check and all 10 examples change together (D-5). |
| No section says how to write a page's text. Section 9 sets the size limit and the encoding. Section 12 line 352 says "Read the pages as you would for a first reading", and nothing says how to do that. | `src/agents/agents.txt:257-265,350-353` | The rules go into section 9, and section 12 points to them (D-1). |
| Every versioned JSON reply carries the file's version, parsed from line 2. | `src/agents/instructions.ts:3` | No reply code changes. Only test literals do (D-6). |
| Under `layout-2`, a span that contains `[` or `]`, or starts inside a mark, is **excluded**. Case and punctuation are not folded inside it. Runs of spaces and tabs are collapsed before alignment for every span, but a space present on one side only still splits a word, so `[folio: p. 4/20]` against `[folio: p.4/20]` opens an item [measured: `compare.ts` on invented text]. | `src/desk/compare.ts:14-44,222,287-292` | Two kept marks settle only when their words match exactly (D-3). |
| A line of words or marks that is present on one side and absent on the other forms an item with words on one side only. That item is `open`. The exception is a line made only of foldable punctuation, which folds to nothing and settles to A. Equal words on both sides can still settle a line-break or line-end-hyphen difference, inside a mark too. | `src/desk/compare.ts:111-151,287-300` | A sheet number or a stamp that one reader writes and the other omits goes to a person. |
| Equal runs in the same order produce no item. A line written at a different place on each side breaks the run, so it produces a deletion and an insertion. P84 leaves "lines in another order" with a person. | `src/desk/compare.ts:76-108,111-151`; P84 | A kept mark needs one place as well as one form (D-3). |
| Row 12 (`add-translation-pipeline`, approved, not built) plans `agents.txt` version 6. It adds sections "13. A translation" and "14. An arbitration". It keeps "every mark exactly as written in the original" and refuses a send whose mark count differs from the source. | `origin/feat/add-translation-pipeline` `design.md` D-6, D-12 | This change adds no numbered section, and the first change to land takes 6 (D-5). Row 12's mark rule stands unchanged. |
| P78 approved row 25's answer 5(a): Docs shows only what `agents.txt` says. Its "reading rules, the marks table and the worked scan example appear when a change adds them to `agents.txt`". | `openspec/changes/add-static-pages/design.md` Open Question 5; `src/pages/docs.tsx` | This change adds rules and marks, so Docs shows them (D-7). It adds no worked scan example, so that part stays deferred. |

## Evidence

### 1. What readers were told before

Paths are in the project's planning folder.

- **The pilot** (`06-pilot/digitisation/prompts/transcribe.md`, lines 7–16) gave readers this list: "Use only these marks, exactly as written: `[illegible]` for any word or stretch you cannot read … `[?word?]` for a word you can partly read … `[redacted]` for text that has been blacked out, whited out or cut away. `[handwritten: text]` around handwritten text (the same marks apply inside it) … `[stamp: text]` for the text of a stamp or seal. `[signature]` for a signature whose name cannot be read. `[image: short description]` …". It added: "Tables: one row per line, cells separated by ` | `. Stamps and marginal notes go where they appear in reading order. A page with no text: write `[blank page]`." `combined.md` in the same folder repeats the list.
- **The benchmark** (`11-benchmark/build/prompts/transcribe-and-tag.md`) ranks the models the file suggests. It took the pilot's list and added `[redacted: LABEL]` for a label printed on the bar and `[x]` / `[ ]` for boxes. It also says: "Copy misspellings and odd forms exactly. Never complete a word, number or line from general knowledge … If a line is cut off by the edge of the page, stop where the ink stops." Its answer key uses the same marks (`11-benchmark/build/SPEC.md` line 32).
- **Neither prompt mentions a sheet or page number that an archive adds,** or wordless and physical marks. The only placement rule is "where they appear in reading order".
- **What the pilot learned** [measured]:
  - "Square brackets worked" (`06-pilot/digitisation/pilot-results.md`, design note 1).
  - On the control pages, the residue for all six models was "one stamp placed elsewhere in reading order" (same file, line 19).
  - In the settling experiment, the kind "handwriting or stamp" was the largest group of disputed lines: 35 of 114 for Sonnet + Sol and 26 of 101 for Opus + Astra (`06-pilot/digitisation/settle-exp/REPORT.md`, line 25). Stamps and handwriting are not split there.
- **The staging readers.**
  - Row 07's first reader was told: "describe a stamp or handwriting in one bracketed line such as [stamp: …]" (`14-panel/research/20261201-staging-desk-run/claude.brief.md`, step 6).
  - Row 09's second reader was told: "the typed text as written, line by line … mark what you cannot read as the file says". The file says nothing, and the reader logged: "Only typed text was transcribed … gives no illegibility marker. Used [ilegível]" (`14-panel/research/20261202-staging-row09/codex-reader-run-log.md`).
  - So **the 51 lines measure two different run prompts as well as the file's silence.** In production, the file is the only instruction (its preamble).

### 2. The 51 staging lines by kind

**Method.** The 51 `lines` rows of the file ARX 0197 were read from staging D1 with SELECT only, on 2026-12-03. Each item's span was cut from the two readings by its byte offsets. The readings came from the staging bucket in four read-only gets: A's object and B's three. They went into a private scratch folder and were deleted after counting. This design read and classified all 51 items. The staging report used a token count and looked at 3 items. Its 17 items "with text on one side only" are the 16 sheet-number items plus the p002 item holding the corner number and the stamp. No page text, private person's name or lease id is copied here.

| Kind | Items [measured: this classification] | Pages | Closed if both readers follow the rules? [estimated: an item closes when its only differences are ones the rule removes] |
|---|---|---|---|
| The archive's handwritten sheet number (file code and "page N of 20", top corner) in A, nothing in B | **16** | p004–p017, p019, p020 | Only when both readers copy the sheet number identically (Answer 1) |
| Sheet number in the same item as another difference: a classification stamp that B wrote as plain text (1); a heading printed with spaced letters that B wrote spaced (2, one of them also holding A's bracketed comment on the scan's edges) | 3 | p002, p003, p018 | Yes, with Answers 2 and 4 and the "nothing else in brackets" rule, when both readers copy the sheet number identically |
| A wrote a corner number and a classification stamp with words of position and appearance; B left both out | 1 | p002 | Yes, with Answers 2 and 3, when both readers copy both identically |
| The document's own handwriting (routing-slip entries and signatures): A wrote it, B left it out ("typed text") | 1 | p002 | Not counted: both will write it, and handwriting readings can still differ |
| Letters printed with spaces between them (A joined, B spaced) | 2 | p019 | Yes, with Answer 4 |
| Table cells: A ` \| `, B spaces | 1 | p002 | Yes, with Answer 4 |
| A gap marked on one side only (B wrote a Portuguese gap mark where A read a letter) | 1 | p010 | No. The name becomes English, but one reader still marks a gap the other does not |
| Reading differences: letters, accents, words, numbers | 26 | 14 pages | No |
| **Total** | **51** | 19 | **Up to 23** |

**Means** (staging's 2.68 is 51/19 [measured: staging README]):
- Removing the 16 sheet-number items alone leaves 35/19 = **1.84**. That is what leaving sheet numbers out would have given. Answer 1 keeps them, so it is no longer the expected figure.
- If every kept mark were copied identically, all 23 closures would leave 28/19 = **1.47** [estimated: the closures above]. This is a floor.
- **Kept sheet numbers add back a share of a line per page.** All 19 staging pages carry one. A page opens a line whenever the two copies of its sheet number differ in any character, because a mark is compared word for word with case and punctuation kept. If `p` is the share of pages whose two copies differ, the mean is about 1.47 + `p`.
- **Estimate of `p`: about 0.4 to 1.0 for a pair like staging's** [estimated: no two readers have yet copied the same sheet number]. Confidence: low. The evidence:
  - The staging sheet number is handwritten, a file code plus "p. N/20", about 15 characters with punctuation [measured: the scan read in `14-panel/research/20261202-staging-row09/8.2-first-readings.md` line 10].
  - On the pilot's 2 handwritten pages, loose CER was 0.003 for Astra and 0.03 to 0.05 for the five other models [measured: `pilot-results.md` line 149]. Loose CER drops case and punctuation, which a mark keeps, so it understates the difference inside a mark.
  - If two readers miss a character at rates `c1` and `c2` on 15 characters, their copies differ with probability about 1 − (1 − `c1`)^15 (1 − `c2`)^15. Task 5.2 pairs readers of different families, so at most one is Astra-class: 39% for 0.003 with 0.03, 56% for 0.003 with 0.05, and 60% to 79% when neither is. Only two readers both at 0.003 give 9%. A short number may be easier to read than running handwriting, which would lower these figures.
  - A reader's choices of form repeat across a file: A wrote it in the same 8-word, 2-line pattern on each of the 16 pages [measured: `8.3-8.6-second-reads.md` line 73]. So a difference of form (a full stop, a comma or a space one reader drops) opens a line on every page of the file, which takes `p` to 1.0. The block's "copy it exactly … add, drop, expand or reorder nothing" targets that case. It does not fix spacing, which handwriting leaves unclear.
- So a staging-like file would land at about **1.9 to 2.5** open lines per page [estimated: 1.47 + `p`], against 2.68 measured. At `p` near 1.0 the 16 sheet-number lines are not gained at all. Task 5.3 measures `p`.

These means are descriptive only. The pilot's 5.5 to 5.9 [measured: staging README] came from other pairs and other pages.

### 3. How `layout-2` treats a line present on one side only

See the Context rows. A mark that one reader writes and the other omits is an `open` item. A kept mark written with different words, or at a different place, is too. Identical text in the same place makes no item. So a rule closes these lines only when the two readers make the same choice for the same mark. The comparison is not changed. This design proposes no change to it: the measurement after the build (tasks 5) shows whether one is needed.

## Goals / Non-Goals

**Goals:**
- Through the file alone, give two independent readers the same choice for every mark that is not part of the document's own text, starting from the pilot's list (P120).
- Keep the change to one block of text, its version, its tests, and the Docs display that P78 already approved.

**Non-Goals:**
- No change to `compare.ts` or its rule name, to points, rates or holds, or to row 12's translation and mark rules.
- No re-reading or reopening of staging's 51 lines.
- No new marks, except `[folio: …]` (Answer 1).
- No rules for forms, hyphens, slashed zeros or reading order: the pilot's other notes stay unmeasured on staging.
- No worked scan example on Docs.

## Decisions

### D-1. Where the rules go

The rules go in section 9, "Sending your work", as one block. It sits after the paragraph on the 64 KB limit and before "Save each page's text in its own file". Section 12's first sentence becomes "Write the pages by the rules in section 9." Both reading kinds see the rules, and no section number changes, so row 12's sections 13 and 14 keep their numbers.

Rejected:
- A new section 13: it collides with row 12.
- Section 7: it is about getting a job.

### D-2. The base list is the benchmark's

The benchmark's list is the pilot's list with `[redacted: label]` and `[x]` / `[ ]` added. It also brings the benchmark's lines on spelling, knowledge and cut-off edges. The models the file suggests were ranked under the same marks. The benchmark placed stamps "in reading order", which differs from D-3. Row 09's D-7 names these marks as the ones the comparison keeps for a person, and row 12 keeps them through translation.

The file adds one sentence: a readable signature is written `[handwritten: name]`. That follows the pilot's definition of `[signature]` as one "whose name cannot be read". Mark names are in English whatever the page's language, because a Portuguese gap mark would never match an English one.

The only new name is `[folio: …]`, for the sheet numbers that Answer 1 keeps.

### D-3. One order of rules, one form, one place

Two careful readers must reach the same choice on the same thing, so the block resolves overlaps in a fixed order. **Marks** are the bracket forms of the list. **Additions** are things on the page that are not the document's own text. Every mark not covered by an addition rule (`[signature]`, `[image: …]`, `[redacted]` and the rest) stays where it stands.

1. **Printed or typed text stays as plain text where it stands,** including headings, the document's own page numbers and classification words. If a reader cannot tell print from stamp, it is print.
2. **The document's own handwritten text stays where it stands, each line as `[handwritten: text]`,** whether the document is a handwritten letter or report, or a field, signature, correction or insertion that fills in or changes the text, even in a margin. An unreadable signature stays `[signature]`. **A stamp that fills in a field** (a date stamp after "Date:", a name block under a signature) also stays in that place, as `[stamp: text]`.
3. **Addition (a), a sheet or page number:** a number in a margin or corner that counts the sheets or pages of the file, alone or with a file code, however it was made (by hand, stamp or numbering machine). It comes before the stamp rule. It is kept as `[folio: text]` (Answer 1), in the form set by "One sheet number, one line, for every reader" below.
4. **Addition (b), any other stamp,** including classification, declassification, receipt and registry stamps. It is kept as `[stamp: text]` after the page's text (Answer 2). Inside a stamp, the only marks used are `[illegible]` and `[?word?]`. Handwriting inside it is copied as part of its text, and an unreadable signature inside it is left out.
5. **Addition (c), any other handwritten note,** wherever it is. It is kept as `[handwritten: text]` after the page's text (Answer 3).
6. **Addition (d), things without words:** holes, staples, tape, stains, folds, the scan's edges, and ticks, lines and underlining outside a box. They are left out (Answer 5). A ticked box stays `[x]`.

**Lettered, not numbered.** The addition rules are lettered and indented in the file. A line that starts with a digit and a full stop splits the file into sections in `test/job-desk.test.ts:556`, and it would make an agent's "section 4" ambiguous.

**Form.** Each kept addition of rules (a), (b) and (c) is written as one line, even when it spans several, with its parts joined by single spaces. Nothing else goes in square brackets: no position, colour, size, ink or comment. On staging, A described where marks sat and how they looked, and it commented on the scan's edges. Two readers who both keep a mark would still differ in such descriptions, because a bracketed span is compared word for word.

**Place.** Sheet numbers are the first lines of the page's text. The kept lines of rules (b) and (c) come after the page's own text, interleaved and ordered by each mark's top edge, with left before right at the same height. P84 sends lines in another order to a person, and the pilot's only control residue was a misplaced stamp.

**One sheet number, one line, for every reader.** Answer 1 keeps a sheet number, so two readers must write the same characters at the same place, or the page opens a line:
- **Where:** the first line of the page's text, before any heading or printed text.
- **What counts:** a number added in a margin or corner to count the file's sheets or pages, with or without a file code, made by hand, stamp or numbering machine. A number typed in the document's own header or footer is its page number and stays in place as print. When a reader cannot tell, it is the document's.
- **Two numberings, or a crossed-out one:** each number that counts the sheets is its own `[folio: text]` line, top to bottom and then left to right. A crossed-out number is copied like any other, with nothing saying it is crossed out. A reader does not choose which numbering is current, because that judgement would split readers.
- **Copied, not normalised:** characters, punctuation, file code and any label written with the number ("p.", "fls.") as written. Initials or a signature beside it are left out. No zero added or dropped, no abbreviation expanded, nothing reordered. A sheet number written over two lines becomes one line, under **Form**. Spacing is not fixed: a space one reader writes and the other omits opens a line (Context).
- **Partly legible:** a number not wholly legible is `[folio: [?best reading?]]`, the whole of it inside one `[?…?]`; one not legible at all is `[folio: [illegible]]`. A reader does not choose which parts to mark.
- **A page with only sheet numbers** (a blank verso) is the sheet numbers followed by `[blank page]`.

If nothing is left to write on a page, its text is `[blank page]`. Section 9 refuses empty text.

### D-4. Row 12's mark rule is unchanged

Row 12 keeps every mark exactly and counts marks against the pinned original. Nothing here changes that. `[folio: …]` is one more mark that row 12 keeps as it is.

### D-5. Version: the first to land takes 6

- **If this change lands first** (expected: it is one text block, and row 12 waits for row 11's build), it takes `Version: 6`. Row 12's build then:
  - uses 7 in its header, its `select(.version == 7)` and its 10 reply examples;
  - amends "version 6" to 7 in its spec, in its build pull request, with one line in its design's Answers;
  - keeps its sections 13 and 14.
- **If row 12 lands first,** this change takes 7, with the same steps reversed.
- The number is picked at the build's last rebase onto `main` (task 3.2), when the order of landing is known. The header, the pairing check, the 10 examples and the test literals all use it, in one commit.

### D-6. Tests

- `test/agent-instructions.test.ts` already checks the header and the sections. It gains two checks: section 9 contains the rules block exactly, from one constant, and section 12 points to section 9. The version literals are in `test/job-desk.test.ts` (lines 545, 548 (the test's title), 552, 554, 565 and 636) and change. `test/agent-pairing.test.ts` reads the version from the file and does not change.
- `test/archive-mark-rules.test.ts` runs `compare` from `src/desk/compare.ts` on short invented texts and asserts the exact spans (the scenarios). These tests do not test new code. They pin the facts the rules rely on (a fixed form at a fixed place makes no item; a one-sided or described mark does), so a later change to `layout-2` that broke the rules would fail them.
- No test runs a model. Real agents are measured on staging (tasks 5).

### D-7. Docs shows the block

P78 approved row 25's answer 5(a), so the block appears on Docs in this change. It is one `section id="marks"` headed "How pages are written", inside a `figure class="job-example"` with a `pre` cut from the bundled file between its first line and "Save each page's text". That keeps one source, as R090 asks. The section also gets one entry in the contents rail and reuses the existing `.job-example pre` rule (`public/assets/static-pages/v1/pages.css:92`). It adds no worked scan example: this change has none to show, and inventing a scan is outside its scope.

## Performance (P21)

- **`/agents.txt`** is a text file for agents, not a page under the site-shell budget. It grows by about 4.2 KB [measured: 4,277 bytes for the block below, after the build review's four added sentences].
- **Docs** gains one section with about 4.3 KB of HTML [measured: 4,353 bytes for the same block, escaped] and one contents link. It adds no CSS, script, font or image.
- The site-shell budget (`openspec/changes/add-design-system/specs/site-shell/spec.md`) sets no byte limit. It requires same-origin resources, an inline script of at most 1,024 bytes, Lighthouse mobile performance of at least 95, LCP of at most 2.5 s and CLS of at most 0.1 on staging. The Docs test checks that the section adds no script, stylesheet or other-origin request. After the deploy, task 5.1 runs Lighthouse mobile on staging `/docs` [to be measured]. A Docs page outside the budget means the change is not done.

## Ease of use, then efficiency (P123)

A volunteer installs, learns and does nothing new: the rules sit in `agents.txt`, which their agent already reads, and the version check fetches them again by itself. The person who settles lines gains most. Up to 23 of staging's 51 lines came from readers making different choices about marks, and one written rule removes that cause where the two copies match. The cost of keeping sheet numbers (Answer 1) lands on that person too: a sheet number copied differently opens a line, about 0.4 to 1.0 per page [estimated: Evidence 2]. Nothing here adds compute, storage or a request, beyond the version change and about 4.0 KB of text.

## Invariants

- **3.** The rules are general text written for this change, with no example taken from any reading. The test fixtures are invented, and the block contains no page, document or file id.
- **5.** No hidden test page or contest hold-out data is used. The staging evidence is given by kind and count only.
- **6.** No key, pairing link or lease id appears in any file. The run notes of task 5 follow the same rule.
- **8.** No easter egg appears in `agents.txt` or in the Docs section.
- **10.** No colour literal is added and no stylesheet changes.
- **2, 13.** No total and no points are added.

## The block as it will read

This is the block that task 3.2 writes into section 9, with Fred's answers applied.

```text
On a reading or second-reading job, write each page's text from its image,
in the page's own language. Keep the
words, spelling, errors, capitals, abbreviations, punctuation and line breaks
as they are. Do not translate, correct, summarise, explain or comment. Never
complete a word, number or line from knowledge: text you cannot see is a gap.
If a line runs off the edge of the page, stop where the ink stops.
Use only these marks, in English and exactly in this form:
  [illegible]           a word or stretch you cannot read, one per stretch
  [?word?]              a word you can partly read, with your best reading
  [redacted]            text blacked out, whited out or cut away
  [redacted: label]     the same, with the label printed on or beside the bar
  [handwritten: text]   handwriting; the other marks apply inside it
  [stamp: text]         the text of a stamp or seal
  [folio: text]         a sheet or page number added to the page; see (a)
  [signature]           a signature whose name you cannot read; write a
                        readable one as [handwritten: name]
  [image: description]  a photograph, drawing, map or diagram, with its labels
  [x] and [ ]           a ticked or crossed box, and an empty box
  [blank page]          a page with nothing left to write but sheet numbers
Put nothing else in square brackets: no position, colour, size, ink or comment.
Printed or typed text, including headings, the document's own page numbers
and classification words, goes where it stands as plain text. If you cannot
tell whether something is printed or stamped, treat it as printed.
The document's own handwriting, such as a handwritten letter, a filled-in
field, a signature, a correction or an insertion, goes where it stands, even
in a margin, each line as [handwritten: text] (an unreadable signature is
[signature]). A stamp that fills in a field, such as a date after "Date:",
goes there as [stamp: text].
Tables: one row per line, cells separated by " | ". No | at the start or
end of a row, and no ruling row. Write a word printed with spaces between
its letters as one word.
Then apply these rules, in this order, to additions: things on the page
that are not the document's own text. Every other mark stays where it stands.
  (a) A number added in a margin or corner to count the sheets or pages of
      the file, alone or with a file code, however it was made (by hand,
      stamp or numbering machine): write it as [folio: text], as the first
      line of the page's text. Copy it exactly as written, with its
      punctuation, any file code and any label written with it, such as
      "p." or "fls."; leave out initials or a signature beside it. Add,
      drop, expand or reorder nothing: write 0012 as 0012, not 12. If you
      cannot read all of it, write [folio: [?your best reading?]] (the
      whole number inside one [?…?]); if you can read none of it, write
      [folio: [illegible]]. A number typed in the document's own header
      or footer is its own page number, not a sheet number; if you cannot
      tell, treat it as the document's own.
      If more than one number counts the sheets, or one is crossed out,
      write each as its own [folio: text] line, top to bottom and then
      left to right. Do not say that a number is crossed out.
  (b) Any other stamp, including classification, declassification,
      receipt and registry stamps: keep it as [stamp: text]. Inside it,
      use only [illegible] and [?word?], copy handwriting as part of its
      text, and leave out an unreadable signature. A stamp you cannot read
      at all is [stamp: [illegible]]; a stamp or seal with no words is
      left out.
  (c) Any other handwritten note: keep it as [handwritten: text].
  (d) Holes, staples, tape, stains, folds, the edges of the scan, and
      ticks, lines or underlining outside a box: leave them out.
Write each kept addition as one line, joining its parts with single spaces,
top to bottom and then left to right.
Sheet numbers come first. The other kept additions come after the page's own
text, ordered by the top edge of each addition, and left before right at
the same height. If nothing is left to write, write [blank page]. If only
sheet numbers are left, write [blank page] after them.
```

## Risks / Trade-offs

- **Some boundaries are still judgements.** "Counts the sheets" against the document's own page number, "fills in or changes the text" and print versus stamp are boundaries two readers can still see differently. Each such disagreement opens a line, which is also the case today. The fallback ("treat it as printed") and the fixed order of rules narrow them. The re-measurement counts what is left.
- **A kept sheet number is read, so it can be misread** (Answer 1). A sheet number copied differently on one side, or seen by one reader only, opens a line on that page. So does one written with different spacing. On a staging-like file this is about 0.4 to 1.0 lines per page [estimated: Evidence 2]. A difference of form repeats on every page of the file. The "copy it exactly" lines narrow it, and task 5.3 measures it.
- **`[image: description]` is free text compared word for word,** so two readers describing the same emblem or letterhead logo will open a line. Task 5.3 counts these items.
- **Square brackets printed in the document's own text** cannot be told apart from marks. This is accepted as rare, and it goes to a person, as it does today.
- **Readings already sent under version 5 stay as they are.** Staging's 51 lines are not reopened or re-read. The slice run (row 15) reads under the new version.
- **Agents in the middle of a job** see the new version on their next reply and fetch the file again (section 6). An agent that is pairing during the deploy may fail its version check once.

## Rejected alternatives

- **Rules in each run prompt, as staging did:** the file is the only instruction source, and staging shows that two prompts diverge.
- **A comparison change that ignores bracketed lines:** P81 and P84 keep marks with a person, and the brief rules it out. No such change is proposed. The re-measurement decides whether one is needed.
- **One list of archive marks per holder:** this adds a layer for the future that no measurement asks for.
- **A "Forms: label: value" line:** this was in the pilot, but no staging line needed it, and no question asks for it.

## Reviews

The draft (`c79e1a8`) had one round of review on 2026-12-03, read-only and run one after the other. Astra (`gpt-6.2-astra`, high, Codex) returned **approve-with-fixes** with 6 blockers and 6 should-fix. Gemini Neon high returned **approve-with-fixes** with 6 blockers, 2 should-fix and 1 nit. Both reviewed the same bundle: the change, `agents.txt`, `compare.ts`, `instructions.ts`, `docs.tsx`, and the staging, pilot, decision and row 12 and row 25 excerpts.

**Accepted and fixed in one round:**
- The version count is 10 JSON examples, 12 sites in all (both reviewers).
- The `layout-2` claims are narrowed: punctuation-only lines settle, layout differences settle inside marks, and the line references are corrected (both).
- The scenarios now use exact invented fixtures and assert spans. The described stamp gives one item inside the stamp line, not the whole line. A new scenario checks that kept marks at the fixed place open nothing of their own. All fixtures were checked against `compare.ts` (both).
- One order of rules: the sheet number comes before the stamp rule; classification, declassification, receipt and registry stamps are named; print is the fallback; handwriting that fills in or changes the text stays in place even in a margin; a multi-line mark becomes one line; kept marks are interleaved by top edge; readable signatures, `[blank page]` after omissions and cut-off edges are covered (both).
- D-4 no longer tells row 12 to translate inside marks. Row 12 keeps every mark exactly (both).
- Marks without words became Question 5 instead of a writer's decision (both).
- Docs is no longer a question. P78 already approved it, so it is built in this change (Astra).
- The comparison question is removed. This design proposes no comparison change, and Neon's note on R3's wording no longer applies (Astra).
- The "Forms" line, which no question asked for, is dropped. Question 4 now states its costs (Neon).
- Q2 (c) states what it keeps and loses. Q3's evidence is separated from the document's own handwriting (Neon).
- Overstated costs are softened ("costs people nothing", "for certain", "no judgement"). The holder's page is distinguished from the archive's sheet number. "0108" is dropped, since an error both readers share opens no line (Astra).
- Every figure is labelled with its source. 1.84 is given as the counterfactual for sheet numbers only. The pilot figures cite their file and line (both).
- The measurement task now covers key files, causes by kind, and the 2.68 comparison as description only (Astra).
- The tasks' scenario placement, the edit locations and row 25's worked example are fixed (Neon).

**Refused:**
- Dropping Question 4 as scope creep (Astra). The 5 staging items are measured, and the owner decides scope. The question stated its cost, and Fred picked (a) (Answer 4).
- Treating the pilot figures as unverified (Astra). The reviewers saw excerpts. The writer read the full files, and the design now cites file and line for each figure.

**Fable's review of the final text** (`ba4cf0d`, adversarial, read-only) returned **approve-with-fixes**: 2 blockers, 12 should-fix, 8 nits. Fable ran the three comparison fixtures against a copy of `compare.ts`, and they hold. Fixed in one commit:
- Both blockers. The rules are lettered (a) to (d), because numbered lines split `test/job-desk.test.ts:556` and make "section 4" ambiguous. The document's own handwritten text gets a rule.
- These should-fix items:
  - the block is scoped to reading jobs;
  - the pairing test has no version literal;
  - the budget check became Lighthouse on staging, with a no-new-resource test;
  - "additions" is separated from "marks";
  - marks inside a stamp are fixed;
  - a stamp that fills in a field stays in place, with its 2-for-1 cost in Q2;
  - kept stamps and notes stay untranslated in row 12's English;
  - the fixture no longer echoes A's staging words;
  - task 5 is tied to row 15's dossier;
  - a sheet number is covered "however it was made", and the print-or-stamp cause is counted;
  - the version is picked at the last rebase.
- These nits: the `.job-example pre` rule, the 17 one-sided items reconciled, the benchmark's placement difference, `[image: …]` as a risk, the test-title rename, the proposal labels, and that Docs can be deferred.

Refused:
- Cutting the comparison scenarios (should-fix 9). The brief asks for scenarios with two readers and a marked page, and they pin the facts the rules rely on.
- Marking the pilot figures "not re-checked" (nit 3). The writer read them in the full files, which are cited by line.

This fix layer was re-read by the writer, and Fable re-read it with the answers layer below.

**Fable's review of the answers layer** (`d01afd6`, with the fix layer `ba4cf0d..72394e3`, adversarial, read-only) returned **approve-with-fixes**: no blockers, 7 should-fix, 7 nits. Fable ran all four comparison fixtures, the byte counts and the arithmetic, and they hold. Fixed in one commit:
- The block: a label written with the number ("p.", "fls.") is copied and initials beside it are left out; a partly legible number is `[folio: [?best reading?]]` and an illegible one `[folio: [illegible]]`; a page with only sheet numbers ends with `[blank page]`.
- Spacing inside a sheet number is not fixed by the block. A space on one side only opens a line [measured]; Context, Risks and Answer 1 say so.
- `p` is re-estimated for a pair of different families (0.4 to 1.0, mean about 1.9 to 2.5), with no unsupported ceiling.
- The proposal's 1.84, its garbled rules sentence (from the fix layer) and its Docs line; the "8-word, 2-line pattern"; P123's overclaim; the "zeros" non-goal; tasks 1.6 and 2.2; D-3 item 3 now points to the sheet-number list instead of restating it.

Refused:
- A spacing rule ("one space after a full stop or comma …"). It would change "copied exactly", Fred's own words, so it is left to him.
- Cutting the scenario "A sheet number copied differently opens a line". It pins the cost of Answer 1 that the design states.
- Reflowing the block's short second line, which would only change the byte figures.

## Open Questions

None. Fred answered all five questions on 2026-12-03; see Answers. The block, D-3, the spec and the tasks follow the answers.

## Answers

Fred answered in chat S-037 on 2026-12-03, where this proposal's questions were numbered 206.1 to 206.5 (decisions P125 and P126 in the planning folder's `14-panel/decisoes.md`).

- At about 11:20, on Question 1: **"actually 206.1b"** (P125). This goes against the writer's suggestion (a).
- At about 11:25: **"206a"** (P126). The proposal is approved, with 206.1b and (a) on 206.2 to 206.5. The decision log records it as: "206.1b (P125: sheet numbers kept as `[folio: text]`) and (a) on 206.2 to 206.5 (every stamp kept as `[stamp: text]` after the page's text; officials' and archive's handwritten notes kept as `[handwritten: text]`; the two layout rules added; things without words left out)".

What each answer fixes, and what it costs:

1. **(b) Sheet or page numbers added to the page are kept** as `[folio: text]`, the first line of the page's text, copied exactly, however they were made. The archive's sheet number stays searchable and quotable next to the text, and a gap in the numbering shows in the text. The cost: a sheet number copied differently on one side, written with different spacing, or seen by one reader only, opens a line. On a staging-like file that is about 0.4 to 1.0 lines per page [estimated: Evidence 2], where leaving it out would have cost none. D-3 makes the form exact: where it goes, what counts, two numberings or a crossed-out one, partial legibility, a blank verso, and copying without normalising. Not chosen: (a), leave it out.
2. **(a) Every other stamp is kept** as `[stamp: text]` after the page's text: classification, declassification, receipt, registry and seals. The handling history stays in the text, and no reader has to date a stamp. The cost: a stamp misread or partly legible on one side opens a line. A stamp that one reader takes for print and keeps in place, while the other moves it to the end, opens two items instead of one [measured: Fable's run of `compare.ts` on an invented page]. Row 12 keeps every mark exactly, so a stamp's text stays untranslated in the English edition. Not chosen: (b), leave every stamp out; (c), keep only stamps applied at issue, in place.
3. **(a) Other handwritten notes are kept** as `[handwritten: text]` after the page's text: routing, filing, initials and comments by an official or the archive. Handwriting that fills in or changes the text stays in place in any case. The cost: handwriting is misread more often (pilot loose CER 0.03 to 0.05 for five of six models, 0.003 for Astra [measured: `pilot-results.md` line 149]), and a misread on one side opens a line. The note stays untranslated in the English edition. Not chosen: (b), leave them out.
4. **(a) Both layout lines are added:** table cells separated by ` | `, one row per line, and a word printed with spaces between its letters written as one word. This removes the cause of 5 staging items [estimated: Evidence 2]. The cost: ` | ` is compared as a word, so a missed cell boundary opens a line, and readers must tell a spaced word from initials. Not chosen: (b), leave them out of this change.
5. **(a) Things without words are left out:** holes, staples, tape, stains, folds, the scan's edges, and ticks, lines or underlining outside a box. They open no line. That a sheet was punched, stapled or taped shows only on the images. Not chosen: (b), keep holes, staples and tape as `[physical: …]`.

Added on the owner's word (P148, 239a) after the build review: the parts of a kept addition joined top to bottom and then left to right; a stamp you cannot read at all as `[stamp: [illegible]]`, and a stamp or seal with no words left out; no `|` at the start or end of a table row and no ruling row; the whole of a partly read sheet number inside one `[?…?]`.

## Why

Fred chose item 652a (P479). On UAP-Bench v2's check page he found a line (check item 31, a telegram covered in stamps with a grid of boxes) where the models agreed on what the page says and disagreed only on the order they wrote it in. Under `layout-5`, lines in another order open lines ("word order (lines in another order included)"), unless another test already settles them. On a cluttered page, two readers who copy the same stamps and boxes in a different order send a person lines on which they agree.

`agents.txt` already orders everything: sheet numbers first, numbered boxes in number order, other boxes by their top edge, and additions after the page's own text by their top edge. On a cluttered page, "top edge" is still a judgement, and readers make it differently.

This proposal measures how much of the problem a comparator rule could settle and specifies the narrowest rule the reviews reached, as `layout-6`. It recommends not building it: on the v2 readings that rule settles no line at all, and it still has known open findings.

## Measured effect

The measurement ran on Fred's Mac with a local copy of the comparator in `~/.config/stillalone/layout6/` (`layout-6.ts`, SHA-256 `4bb1d685…`; `exact.ts`, whose output `exact9.json` carries the open-line totals below; `moves.ts`, whose output `pairs.json` carries the moved-line counts; `scen3.mjs`), outside every repository. It used the UAP-Bench v2 readings (prompt v20, 24 configurations, 68 pages, three runs each) and made no model call. The readings against the key cover the 54 pages whose key is in that set: 54 × 24 × 3 = 3,888. Counts only: the hold-out's words stay out of Git (invariant 5).

**How much of the problem is order.** Of the 118,647 lines `layout-5` opens between two readers of different families (run 1, 12,272 page pairs), about 7,300 (6%) are a line one reader has in one place and the other in another place, with the same text. About 1,000 more hold the same words in another order within one open line, such as a row read across against a column read down. The remaining 110,390, which `pairs.json` labels "other", differ in some other way.

| Kind of moved line, between two readers | Open lines |
| --- | --- |
| A whole stamp, folio or signature mark on its own line | about 950 |
| Another whole mark on its own line (handwriting, `[redacted]`, `[illegible]`, `[image: …]`) | about 1,470 |
| A run of two or more lines moved together | about 450 |
| One ordinary line (a label, a value, a heading) | about 4,390 |

**Why most of it cannot be settled by a rule.** A moved ordinary line cannot be told apart from a value moved into another box. In the made-up `H\n00\nM\n452` against `H\n452\nM\n00`, each reader has the same four lines, and the two readings give hour and minute opposite values. The same holds for labels: in check item 31's grid (page ES03-p03, a public v1 page), one reader put the label "El Operador" before the empty boxes "Mes" and "Año" and the other after them. A signature and a stamp that fills a field "go where they stand" (`agents.txt`), so their place carries meaning too. Handwriting fills fields. `[illegible]` and `[redacted]` stand for words at a place. Whether a reader moved a box or detached a value from its box is something only the scan shows.

**What might be settled, and how much that is.** Two marks usually carry their meaning wherever they stand:
- **sheet numbers** (`[folio: …]`, which `agents.txt` puts first);
- **stamps among the closing additions**, which `agents.txt` puts after the page's own text.

"Closing" is a test of where a stamp stands in the transcription, and it cannot prove which field a stamp filled. Under "Left out" and "Known open findings", the cases where order still matters are listed as risks of this rule.

The rule below settles a page only under three conditions:
- both readings hold the same lines, in the same order, blank lines included, once the sheet numbers and closing stamps that both hold with equal text are taken out (text compared after the glyph fold, words joined by single spaces; blank lines count only between words);
- at least one such mark was taken out;
- `layout-5` took nothing from the second reading on that page.

The agreed text is then the first reading's. This does not make the rule safe: the known open findings below include a stamp moved across a handwritten note at the end of the page, which changes which note the stamp dates.

| Set | `layout-5` open | `layout-6` open | change |
| --- | --- | --- | --- |
| Two readers of different families, run 1 (12,272 page pairs) | 118,647 | 118,647 | 0 |
| Each reading against the answer key (3,888 readings) | 32,268 | 32,268 | 0 |

On no real page pair or reading did the rule settle a line. The measurement records that outcome only; it does not record why each page was refused.

**How the draft got here.** Fable 5.2 reviewed the proposal in rounds 1 to 5, then GPT-6.2 Astra in rounds 6 to 8.
- **Round 1.** The first draft settled each open line on its own and gave 1,179 fewer open lines between readers. Fable found four ways it could publish a wrong text without a person:
  - a moved value line settled whenever the token alignment matched its words;
  - a stamp could be duplicated or lost;
  - a signature or a field stamp moved to another box settled;
  - one scenario's outcome was not what the rule gave.
- **Round 2.** The second draft (152 fewer) still settled a value moved to another box whenever a sheet number moved beside it, and could still duplicate a repeated mark.
- **Round 3.** The third draft settled a page when its readings, without the paired marks, compared with no open line. Fable found that such a comparison may still take a doubt mark, capitals, a line-end hyphen or a mark's space from the second reading, which the page-wide settling then dropped. This version also requires that the comparison takes nothing from the second reading. It settles no line on the v2 readings either.
- **Round 4** found no counterexample in the rule, and one sentence of this proposal that still described the round-3 rule, now corrected.
- **Round 5** found no blocking finding.
- **Astra, round 6.** It found three blocking findings, all fixed in this version:
  - The comparison without the paired marks dropped blank lines, so a table entry moved across rows settled beside a folio that did not move.
  - A choice `layout-5` had already made for the second reading survived, which could duplicate a stamp.
  - Three inherited "outside the test" scenarios no longer held.

  This version drops that second comparison. It asks instead for the same lines in the same order, blank lines included, and for no choice taken from the second reading. It settles no line on the v2 readings either.
- **Astra, round 7** found five more blocking findings. Three are risks of the rule itself and two are wording inherited from `layout-5`'s delta. They are listed below as known open findings instead of being fixed. Several rounds found new ways for the rule to go wrong, and the final rule settled no additional line on the measured v2 comparisons, so more fixes would refine a rule nobody should build. Astra's round 8 found no blocking finding in the proposal as recorded. The numbered findings of every round are in the pull request.

## Recommendation

**Do not build `layout-6`.** Close this proposal unbuilt and record the measurement in `docs/decisions.md`.
- **No gain:** the narrowest rule settles no line on the 12,272 reader page pairs or the 3,888 readings against the key. The per-line versions that did settle lines (1,179, then 152) could publish a wrong text without a person.
- **Real cost:** a sixth pinned rule, about 40 lines of comparison code, a check of each page's lines that, as built, grows with the number of lines times the number of sheet-number and stamp lines, the known open findings below, two archive pull requests, and a verifier that exits 2 on `layout-6` until both are merged.
- **The project's simplicity rule** asks for new machinery only when the gain is worth it, and it is not.
- **Where the problem stays:** moved boxes and labels remain with the third agent, who reads the whole page, and with a person, who sees the scan.

If Fred prefers to build it anyway, "What Changes" below is the change, but the known open findings must be resolved first.

## Known open findings (if built)

These are from Astra's round 7. None is fixed in the delta, which records the last reviewed rule, not a rule ready to build.

1. **A stamp moved across a closing handwritten note settles.** In `DECISION\n[handwritten: Approved]\n[stamp: 4 MAY]\n[handwritten: Rejected]`, against the same page with the stamp after `Rejected`, both open lines settle. The stamp then dates the other decision. A whole handwritten mark extends a reading's closing run (only a line that is not a whole mark ends it), so the stamp counts as a closing stamp. (Astra round 7, finding 1.)
2. **The other lines are compared through the glyph fold.** So `x<-2` against `x←2` beside a moved sheet number settles, and `[folio: x<-2]` pairs with `[folio: x←2]`. Elsewhere `layout-5`'s glyph fold already makes these equal; the rule checks equality after the fold, not word for word. (Round 7, finding 2.)
3. **Other limits** (round 7, finding 3).
   - When `layout-5` itself takes a stamp's text from the second reading, the page keeps its open lines, and a person choosing A or B can still publish one stamp twice. That comes from `layout-5`, and this rule only refuses to publish it automatically.
   - Over the work bound, nothing settles.
4. **Inherited scenario wording** (round 7, findings 4, 5 and 9; also in `add-comparator-layout-5`'s delta on `main`; a separate follow-up there):
   - the preconditions of "Outside the four changes" and "Outside the capitals test" also need "the mark-spacing test settles no item";
   - the seven-line scenario's inputs allow a sixth open item;
   - a combining mark counts as a letter in the punctuation test;
   - the runtime's Unicode version is not the 15.1 the text names.
5. **Smaller points** (round 7, findings 6 and 8; finding 7, on the measurement's wording, is fixed above).
   - Pairing as built rescans the lines for each sheet-number and stamp line, so its cost grows with the square of their number.
   - The mark grammar accepts names `agents.txt` does not use, such as `[status: …]`.
   - `scen3.mjs` prints outcomes and asserts none.

## What Changes

These apply only if Fred chooses to build the rule.

- **New rule `layout-6` for every comparison made after the build.** It is `layout-5` plus one test and nothing else.
- **The moved-marks test**, once per page with an open item, after every item has been decided:
  - **Movable lines.** A movable line is a whole `[folio: …]` line anywhere, or a whole `[stamp: …]` line among its reading's closing marks: the run of whole mark lines that ends the reading.
  - **Pairing.** A movable line is paired when its text is a movable line as many times in each reading.
  - **Settling.** All open items settle with the first reading's span under three conditions: at least one line is paired; `layout-5` settled no item with the second reading's span; and the two readings' lines that are not paired are the same, in the same order, blank lines included. Otherwise this test settles nothing.
- **Pages keep their rule.** Pages compared under `layout-5`, `layout-4`, `layout-3` or `layout-2` keep it, through `src/desk/rules.ts` as today. Nothing is compared again.
- **Code layout for the build.** `src/desk/layout-5.ts`, `layout-4.ts`, `layout-3.ts` and `compare.ts` stay byte for byte (pinned by SHA-256 and copied into the archives). The new `src/desk/layout-6.ts` is a self-contained copy of `layout-5.ts` with the test. `src/desk/rules.ts` adds `layout-6` and names it as current. No caller changes.
- **Archives.** One pull request each to `stillaloneorg/archive-staging` and `stillaloneorg/archive` adds `scripts/rules/layout-6.ts` as a byte copy, with its line in `scripts/rules/SHA256SUMS`. Fred merges both before the first `layout-6` document is published.
- **Words.** The comparison-rules row and the State lines in the README, `CLAUDE.md` and `AGENTS.md`, and one row in `docs/decisions.md`.

## Left out

- **Ordinary lines, signatures, handwriting, `[illegible]`, `[redacted]` and stamps inside the page's own text in another place**, for the reasons above.
- **A mark that shares its line with other words**, such as `Date: [stamp: 3 MAY]`.
- **Two copies of one stamp in one reading against one copy in the other.** Which copy is extra is a question for the scan.
- **Closing marks whose order carries meaning.** Two closing stamps or two sheet numbers whose order among the other closing marks pairs them with something would settle in another order under this rule. Examples: handwritten notes `Approved` and `Rejected` at the end of the page, each followed by a stamp, or two sheet numbers used as values. (Labels such as `Received:` are not whole marks, so they end the closing run and those stamps stay open.) This is a known open finding, not an accepted risk.
- **Any `agents.txt` change.** The ordering rules are already written. The disagreement is in applying "top edge" to a cluttered page, and more words would not settle that.
- **Comparing older pages again**, for the reasons in `add-comparator-layout-3`.
- **Rescoring UAP-Bench v2.** The published scoreboard stays on `layout-5`; this rule changes no key comparison.

## Review

- **Fable 5.2** reviewed the proposal and the delta independently, given only the files, in rounds: 4 blocking findings in round 1, 2 in round 2 (both against the rule as built), 2 in round 3 (one against the rule as built, one against two false sentences in this proposal), 1 in round 4 (a sentence of this proposal), and none in round 5. From round 2 on it agreed with closing the proposal unbuilt. The rounds and their answers are in the pull request.
- **GPT-6.2 Astra** reviewed it on 10 December 2026 on Codex account A, since account C is out of quota until the 15th.
  - Round 6: 3 blocking findings, fixed.
  - Round 7: 5 blocking findings, recorded under "Known open findings".
  - Round 8: no blocking finding; its seven text points are fixed.
  - It agreed that closing unbuilt is supported.

## Ease of use and efficiency (P123)

If built, no measured change in open lines between two readers on the v2 readings. Readers, `/desk/*`, Review and stored records do not change. The test checks the page's lines only on pages with an open item, no item taken from the second reading, and no work-bound fallback.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `reading-pipeline`, only if built: the requirement "Comparison by the spacing, punctuation, case and layout rule" names `layout-6` and adds the moved-marks test and the `layout-5` carry-over. New scenarios:
  - a sheet number and closing stamps in another order settle, either reading first;
  - a line moved with a different word stays open;
  - any other difference on the page keeps every line open, either reading first;
  - a difference the second reading would win, a blank line or a line break keeps every line open (one listed page, whose readings hold the same lines when swapped, settles);
  - a signature, a stamp inside the text, handwriting or a label in another place stays open;
  - outside the test the outcome is `layout-5`'s.

  The carry-over scenario covers four older rules. The base is `add-comparator-layout-5`'s delta, merged on `main` and not yet archived.

## Impact

- **If closed unbuilt:** one row in `docs/decisions.md`; this change folder is archived without applying its delta.
- **If built:**
  - **Code:** new `src/desk/layout-6.ts`; one line each for the import, the map entry and `current` in `src/desk/rules.ts`.
  - **Tests:** one test per new or changed scenario; a SHA-256 pin; a carry-over test with a `layout-5` page; the local replay (task 1.5).
  - **Archives:** two pull requests.
  - **Agent instructions, data, routes, bindings:** none.
  - **Risk if built:** on a page that differs only in where marks stand, a sheet number or closing stamp that one reader put in the wrong place, or one whose order among the closing marks carries meaning, is published in the first reader's place without a person. Its words are checked either way.

## Why

Fred chose item 652a (P479). On UAP-Bench v2's check page he found a line (check item 31, a telegram covered in stamps with a grid of boxes) where the models agreed on what the page says and disagreed only on the order they wrote it in. Under `layout-5`, lines in another order always open lines ("word order (lines in another order included)"). On a cluttered page, two readers who copy the same stamps and boxes in a different order send a person lines on which they agree.

`agents.txt` already orders everything: sheet numbers first, numbered boxes in number order, other boxes by their top edge, and additions after the page's own text by their top edge. On a cluttered page, "top edge" is still a judgement, and readers make it differently.

This proposal measures how much of the problem a comparator rule can settle safely and specifies the safe rule as `layout-6`. It recommends not building it: on the v2 readings, the safe rule settles no line at all.

## Measured effect

The measurement ran on Fred's Mac with a local copy of the comparator in `~/.config/stillalone/layout6/` (`layout-6.ts`, SHA-256 `a65ae498…`; `exact.ts`, whose output `exact8.json` carries the figures below; `moves.ts`; `scen3.mjs`), outside every repository. It used the UAP-Bench v2 readings (prompt v20, 24 configurations, 68 pages, three runs each) and made no model call. Counts only: the hold-out's words stay out of Git (invariant 5).

**How much of the problem is order.** Of the 118,647 lines `layout-5` opens between two readers of different families (run 1, 12,272 page pairs), about 7,300 (6%) are a line one reader has in one place and the other in another place, with the same text. The rest are different text.

| Kind of moved line, between two readers | Open lines |
| --- | --- |
| A whole stamp, folio or signature mark on its own line | about 950 |
| Another whole mark on its own line (handwriting, `[illegible]`, `[redacted]`) | about 1,470 |
| A run of two or more lines moved together | about 450 |
| One ordinary line (a label, a value, a heading) | about 4,390 |

**Why most of it cannot be settled by a rule.** A moved ordinary line cannot be told apart from a value moved into another box. In the made-up `H\n00\nM\n452` against `H\n452\nM\n00`, each reader has the same four lines, and the two readings give hour and minute opposite values. The same holds for labels: in check item 31's grid, one reader put the label "El Operador" before the empty boxes "Mes" and "Año" and the other after them. A signature and a stamp that fills a field "go where they stand" (`agents.txt`), so their place carries meaning too. Handwriting fills fields. `[illegible]` and `[redacted]` stand for words at a place. Whether a reader moved a box or detached a value from its box is something only the scan shows.

**What can be settled safely, and how much that is.** Two marks carry their meaning wherever they stand:
- **sheet numbers** (`[folio: …]`, which `agents.txt` puts first);
- **stamps among the closing additions**, which `agents.txt` puts after the page's own text.

The rule below settles a page only when its two readings agree once the sheet numbers and closing stamps that both copied word for word are taken out: comparing what is left opens no line and takes nothing from the second reading. Every open line on the page is then one of those marks in another place, and the first reading's text is the agreed text. Fable's third round found no counterexample beyond the one fixed in this version (below); the accepted risks are listed under Impact.

| Set | `layout-5` open | `layout-6` open | change |
| --- | --- | --- | --- |
| Two readers of different families, run 1 (12,272 page pairs) | 118,647 | 118,647 | 0 |
| Each reading against the answer key (3,888 readings) | 32,268 | 32,268 | 0 |

No real page pair differs only by moved marks: wherever marks moved, something else differs too.

**How the draft got here.** Fable 5.2 reviewed the proposal in five rounds.
- **Round 1.** The first draft settled each open line on its own and gave 1,179 fewer open lines between readers. Fable found four ways it could publish a wrong text without a person:
  - a moved value line settled whenever the token alignment matched its words;
  - a stamp could be duplicated or lost;
  - a signature or a field stamp moved to another box settled;
  - one scenario's outcome was not what the rule gave.
- **Round 2.** The second draft (152 fewer) still settled a value moved to another box whenever a sheet number moved beside it, and could still duplicate a repeated mark.
- **Round 3.** The third draft settled a page when its readings, without the paired marks, compared with no open line. Fable found that such a comparison may still take a doubt mark, capitals, a line-end hyphen or a mark's space from the second reading, which the page-wide settling then dropped. This version also requires that the comparison takes nothing from the second reading. It settles no line on the v2 readings either.
- **Round 4** found no counterexample in the rule, and one sentence of this proposal that still described the round-3 rule, now corrected.
- **Round 5** found no blocking finding.

## Recommendation

**Do not build `layout-6`.** Close this proposal unbuilt and record the measurement in `docs/decisions.md`.
- **No gain:** the safe rule settles no line on the 12,272 reader page pairs or the 3,888 readings against the key. The per-line versions that did settle lines (1,179, then 152) could publish a wrong text without a person.
- **Real cost:** a sixth pinned rule, about 50 lines of comparison code, a second comparison of each page with a paired mark, two archive pull requests, and a verifier that exits 2 on `layout-6` until both are merged.
- **The project's simplicity rule** asks for new machinery only when the gain is worth it, and it is not.
- **Where the problem stays:** moved boxes and labels remain with the third agent, who reads the whole page, and with a person, who sees the scan.

If Fred prefers to build it anyway, "What Changes" below is the whole change.

## What Changes

These apply only if Fred chooses to build the rule.

- **New rule `layout-6` for every comparison made after the build.** It is `layout-5` plus one test and nothing else.
- **The moved-marks test**, once per page with an open item, after every item has been decided:
  - **Movable lines.** A movable line is a whole `[folio: …]` line anywhere, or a whole `[stamp: …]` line among its reading's closing marks: the run of whole mark lines that ends the reading.
  - **Pairing.** A movable line is paired when its text is a movable line as many times in each reading.
  - **Second comparison.** The two readings are compared again with their paired lines taken out.
  - **Settling.** When that comparison leaves no item open and settles none with the second reading's span, every open item settles with the first reading's span. Otherwise this test settles nothing.
- **Pages keep their rule.** Pages compared under `layout-5`, `layout-4`, `layout-3` or `layout-2` keep it, through `src/desk/rules.ts` as today. Nothing is compared again.
- **Code layout for the build.** `src/desk/layout-5.ts`, `layout-4.ts`, `layout-3.ts` and `compare.ts` stay byte for byte (pinned by SHA-256 and copied into the archives). The new `src/desk/layout-6.ts` is a self-contained copy of `layout-5.ts` with the test. `src/desk/rules.ts` adds `layout-6` and names it as current. No caller changes.
- **Archives.** One pull request each to `stillaloneorg/archive-staging` and `stillaloneorg/archive` adds `scripts/rules/layout-6.ts` as a byte copy, with its line in `scripts/rules/SHA256SUMS`. Fred merges both before the first `layout-6` document is published.
- **Words.** The comparison-rules row and the State lines in the README, `CLAUDE.md` and `AGENTS.md`, and one row in `docs/decisions.md`.

## Left out

- **Ordinary lines, signatures, handwriting, `[illegible]`, `[redacted]` and stamps inside the page's own text in another place**, for the reasons above.
- **A mark that shares its line with other words**, such as `Date: [stamp: 3 MAY]`.
- **Two copies of one stamp in one reading against one copy in the other.** Which copy is extra is a question for the scan.
- **Closing marks whose order carries meaning.** Two closing stamps or two sheet numbers whose order among the other closing marks pairs them with something would settle in another order under this rule. Examples: labels `Received:` and `Approved:` followed by their date stamps, handwritten notes `Approved` and `Rejected` each followed by a stamp, or two sheet numbers used as values. This risk is accepted under Impact if the rule is built.
- **Any `agents.txt` change.** The ordering rules are already written. The disagreement is in applying "top edge" to a cluttered page, and more words would not settle that.
- **Comparing older pages again**, for the reasons in `add-comparator-layout-3`.
- **Rescoring UAP-Bench v2.** The published scoreboard stays on `layout-5`; this rule changes no key comparison.

## Review

- **Fable 5.2** reviewed the proposal and the delta independently, given only the files, in rounds: 4 blocking findings in round 1, 2 in round 2 (both against the rule as built), 2 in round 3 (one against the rule as built, one against two false sentences in this proposal), 1 in round 4 (a sentence of this proposal), and none in round 5. From round 2 on it agreed with closing the proposal unbuilt. The rounds and their answers are in the pull request.
- **GPT-6.2 Astra** has not reviewed it yet. Astra runs on Codex account C, which is out of quota until 15 December 2026. Astra's read happens on the 15th, before Fred decides.

## Ease of use and efficiency (P123)

If built, no measured change in open lines between two readers on the v2 readings. Readers, `/desk/*`, Review and stored records do not change. The test costs one more comparison of the page, only on pages with a paired mark and an open item.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `reading-pipeline`, only if built: the requirement "Comparison by the spacing, punctuation, case and layout rule" names `layout-6` and adds the moved-marks test and the `layout-5` carry-over. New scenarios:
  - a sheet number and closing stamps in another order settle, either reading first;
  - a line moved with a different word stays open;
  - any other difference on the page keeps every line open, either reading first;
  - a difference the second reading would win keeps every line open;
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
  - **Risk, accepted:** on a page that differs only in where marks stand, a sheet number or closing stamp that one reader put in the wrong place, or one whose order among the closing marks carries meaning, is published in the first reader's place without a person. Its words are checked either way.

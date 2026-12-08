## Why

Fred chose item 595b (P392) after the layout-4 measurement (P390, P391). Under `layout-3`, a line whose two readings differ only in case still goes to a person when it sits inside a mark such as `[handwritten: …]` or `[stamp: …]`. Every exclusion turns the case fold off, and a mark is one. All 11 case lines open in the hold-out's r2m+ repeat 1 sit inside a mark. Outside marks, `layout-3` already settles case-only lines to the first reading.

The image is the only way to know which reading kept the printed case. The prompt asks readers for "capitals as printed", so a reading in all capitals is the safe pick when the other reading lowered some letters. When both readings hold lowercase letters, nothing in the text says which is right, and the line stays open.

## Measured effect

The measurement ran on Fred's Mac with a local copy of the comparator in `~/.config/stillalone/layout4/` (`layout-4.ts`, `replay.ts`, `replay.json`), outside every repository. It made no model call. The figures below are for this rule ("caps": settle only to the side with no lowercase letter). Open lines, pairs deduplicated by text within a set:

| Set (pairs) | `layout-3` | `layout-4` | change |
| --- | --- | --- | --- |
| hold-out r2m+ repeat 1 (14) | 145 | 139 | −4.1% |
| hold-out, all rules and repeats, lab7 and lab9 (95) | 928 | 896 | −3.4% |
| stage 2, lab8 and lab9 (283) | 2,784 | 2,747 | −1.3% |
| run-lab6, 13 pages (239) | 2,991 | 2,978 | −0.4% |
| stage 0, run-lab1–5 and run-501/501x (454) | 3,727 | 3,691 | −1.0% |

- **Repeat 1.** It settles 6 lines. One was a line a person settled (61 → 60), and 5 were among the third agent's 84 settles.
- **The 138 and the 1.1–4.3% in P391.** Those figures also count the case-and-doubt line x04#21, where one reading has a doubt mark the other lacks. Neither side of that line is in all capitals. Settling it needs a second rule that picks the side with more doubt, so this change leaves it open (see Left out).
- **Settled against a person or the third agent: 5 lines.**
  - x07#2 is a month abbreviation in capitals against the same word capitalized. Fred and the third agent chose the capitalized side, while the checker reads the capitals. It is the only settle that goes against Fred.
  - x15#21–24 are four lines of one handwritten note in capitals against the same words in lowercase. The third agent chose lowercase, and the checker sides with the capitals. Fred said both are right.
  - The checker agrees with the settle on all 5 of these lines.
- **Meaning.** Across all sets, 44 short word pairs differ only in case, such as IT/it and AS/as, and each means the same either way. No mark name differs in case, and no settle changes a word.

The hold-out's own words stay out of the repository (invariant 5). Lines are named here by page and item, and the tests use made-up lines of the same shapes.

## What Changes

- **New rule `layout-4` for every comparison made after the build.** It is `layout-3` plus one test and nothing else.
- **The capitals test** runs on an item still open after the doubt test. Each side's word tokens inside its span are joined by single spaces, with line breaks left out and marks, punctuation and doubt marks kept. The test settles the item when two things hold:
  - the two joined texts are equal once lowercased, through the same Unicode simple lowercase mapping the case fold uses;
  - one side holds a letter but no lowercase letter, and the other side holds a lowercase letter.

  The item settles to the side with no lowercase letter, taking that side's raw span. Every other case-only pair stays open: two mixed-case sides, and a case difference that comes with a doubt mark, a letter or punctuation. The test only reaches items that an exclusion sent to a person, because the case fold already settles the rest. On the measured sets every such item was inside a mark.
- **Pages keep their rule.** Pages compared under `layout-3` keep `layout-3`, and pages compared under `layout-2` keep `layout-2`. Each page uses the rule named by its E4 event, through `src/desk/rules.ts` as today. Nothing is compared again.
- **Code layout for the build.**
  - `src/desk/layout-3.ts` and `src/desk/compare.ts` stay byte for byte as they are. Both are pinned by SHA-256 and copied into the archives.
  - The new `src/desk/layout-4.ts` is a self-contained copy of `layout-3.ts` with the capitals test, a few lines more.
  - `src/desk/rules.ts` adds `layout-4` and names it as current.
  - No caller changes, because every step after the comparison already reads the page's rule from `rules.ts`.
- **Archives.** One pull request each to `stillaloneorg/archive-staging` and `stillaloneorg/archive` adds `scripts/rules/layout-4.ts` as a byte copy, with its line in `scripts/rules/SHA256SUMS`. Fred merges both before the first `layout-4` document is published. Until then the verifier exits 2 on the unknown rule, so nothing wrong is published.
- **Words.** The comparison-rules row and the State lines in the README, `CLAUDE.md` and `AGENTS.md` change. One row goes in `docs/decisions.md`.

## Left out

- **Doubt-mark rule (b).** It removes 0 lines on repeat 1 and 1 to 8 elsewhere, because C1 already settles doubt-only lines. Where (b) fires, the two readings put doubt on different words. Taking the side with more doubt drops a doubt mark the other reader made, which is the opposite of cautious.
- **The case-and-doubt line x04#21.** Settling it needs (b)'s doubt pick, a second rule. Neither of its sides is in all capitals.
- **Taking the first reading's case.** That is `layout-3`'s habit outside marks. Inside marks the checker finds it wrong on 2 of 8 lines (x04#7 and x04#14).
- **Mixed-case pairs**, such as an abbreviation capitalized against lowercase. Without the image there is no safe pick, so they stay with the third reader or a person.
- **A Review display change.** Fred's bigger complaint is mixed lines, where a case or doubt difference sits next to a real one: 19 of the 134 other open lines on repeat 1. Greying out those differences inside an open line is a Review change, not a settle rule, and needs its own proposal.
- **Comparing `layout-2` or `layout-3` pages again**, for the reasons in `add-comparator-layout-3`: append-only E4 events (invariant 12) and the spans of decided lines.

## Ease of use and efficiency (P123)

People settle 60 lines instead of 61 on repeat 1. On the larger sets, 0.4–3.4% fewer lines open. The lines that go are capitals against lowercase inside a mark, where the capitals side is the printed text. Readers, `/desk/*`, Review and the shape of stored records do not change. The work bound stays at 4,000,000, and the new test is one string comparison per open item.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `reading-pipeline`: the requirement "Comparison by the spacing, punctuation, case and layout rule" names `layout-4` and adds the capitals test and the `layout-3` carry-over. The changes to scenarios are:
  - three new scenarios: capitals settle, mixed case stays open, and outside the capitals test the outcome is `layout-3`'s;
  - the carry-over scenario now covers both older rules;
  - the nested-mark scenario now uses a mixed-case pair, so it stays a case line that opens.

  The base is `add-comparator-layout-3`'s delta. It is merged on `main` and not yet archived, so this delta stands against it until the housekeeping archive.

## Impact

- **Code:** new `src/desk/layout-4.ts`. One line each for the import, the map entry and `current` in `src/desk/rules.ts`. `layout-3.ts` and `compare.ts` do not change.
- **Tests:**
  - one test per new or changed scenario;
  - a SHA-256 pin of `layout-4.ts` beside the other two;
  - a carry-over test with three pages, one under each rule;
  - the replay check against the measurement (task 1.6), run locally.
- **Archives:** two pull requests, each adding `scripts/rules/layout-4.ts` and its sum.
- **Data, routes, bindings, agent instructions:** none.
- **Risk, accepted:**
  - When a reader writes in capitals what the page prints in mixed case, and the other reader copies the page correctly, the line settles to the capitals with no person. x07#2 is the one measured case, and the checker read the capitals there. The words and their meaning do not change.
  - The test reaches every excluded item, not only marks: a box, a sign beside a digit, or a mathematical or currency sign. `[X]` against `[x]` settles to `[X]`, and `JUN. 1952` against `Jun. 1952` settles to `JUN.`. No such line was measured outside a mark.

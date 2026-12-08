## Context

The proposal measured `r2` and left the steadier `r2m+` to Fred (527). Before the build, the prompt lab ran rounds 5 to 7 (P338) to look for a better rule. Fred approved the proposal as "568a" with the rule the lab chose by measurement (P361).

## Decisions

### D1. The reading part is `r2m+`, chosen by the lab

`r2m+` (`RF/v20-rule.txt`, 671 words, SHA-256 `1947e2292eb3c3dc30b44668ca542ba97837eb84b2d493d60cb830ad00b155ac`) stayed the winner: no challenger met the winner rule of rounds 3 to 5. On the hold-out (layout 3; Opus A and Astra B, median of two repeats; Fable as third reader):

| Rule | Open after two readers | Settled by the third | Left for a person | Wrong agreements (audit) | Doubtful (audit) | Coverage |
| --- | --- | --- | --- | --- | --- | --- |
| `r2m+` | 145 | 84 | 61 | 0/34 | 3/34 | 478.5/490 |
| `cand-13` | 130 | 74 | 55 | 0/33 | 1/33 | 477.25/490 |
| `cand-11` (not eligible) | 124.5 | 69 | 55 | 0/35 | 3/35 | 477/490 |

On all 29 pages `cand-13` opened 266 lines against `r2m+`'s 260 (stage 2: 136 against 115). It won the hold-out and lost stage 2, so it did not meet the winner rule. `cand-10` and `cand-11` were not eligible: all three GPT models flagged them unsafe, because their bar rule drops visible letters, and eight of eight voters agreed. Open lines are the median of two repeats; the third reader ran on the first repeat only, so the columns do not subtract. Earlier rounds: `r2m+`'s repeat spread was 3 against `r2`'s 20 (rounds 3 and 4), and Opus wrote about 70% fewer `[illegible]`.

Rejected: `r2` (the proposal's text), which the lab measured as less steady; `cand-13`, which did not win on all pages; `cand-10` and `cand-11`, unsafe.

### D2. Layout only, so the section rules hold

The words are the lab's, byte for byte, except the card example: its lead-in is rewrapped and its six lines are indented by two spaces. Lines `1. DATE` and `3. SOURCE` at the start of a line would read as section headings, which `add-archive-mark-rules` forbids and the section splits in the tests rely on. Indenting only the three numbered labels would restore the value lines but give one box two indents; all six stay indented, as in the approved proposal. The staging run checks that readers do not copy the indent.

### D3. Rule (b) no longer names classification stamps

`r2m+` says "Classification words are plain text, even when stamped." Rule (b) kept classification stamps as `[stamp: text]`. The lab sent readers only the reading part, so it never measured rule (b). The build changes (b)'s opening to "Any other stamp but classification words, including declassification,": one line, so readers get what the lab measured and a classification stamp added later is not read as falling under (b). Declassification, receipt and registry stamps stay `[stamp: text]`.

## Risks

- `[ ]` leaves the closed mark list, so an empty box is now written as its label alone. The staging run records what each reader writes for an unticked box.
- A reader may copy the example's indent. The staging run checks it.

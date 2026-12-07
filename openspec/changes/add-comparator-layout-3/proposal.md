## Why

Fred chose item 532a (P338): fix the reading comparator as its own proposal. Stage 0 of the prompt lab replayed every saved reading pair under today's `layout-2` and under a local `layout-3` that adds three things: a work bound of 4,000,000 (W 4M), a doubt fold (C1) and a quote, dash, bullet and arrow fold (C2). The local `layout-3` opened 18.1% fewer lines, and none of 30 random settlements it made changed a letter or digit.

Most of the lines it closes are ones a person settles the same way every time. Examples are `[?am?]` against `am`, `doesn’t` against `doesn't`, and `–` against `-` inside a `[handwritten: …]` mark. `layout-2` opens them because a mark, an apostrophe inside a word, or any difference inside a mark goes to a person.

## Stage 0 figures

Sources are in `~/.config/stillalone/run-lab6/` on Fred's Mac, outside every repository. The harness is `stage0.ts`, the pair list is `stage0-pairs.jsonl`, the per-pair output is `stage0-old.jsonl`, the per-page medians are `agg-L2.json` and `agg-L3.json`, and the hand audit is `audit30.json`. The local rule is `cmp3.ts` with `src3/compare.ts`, and `src/compare.ts` there is byte-identical to `main`'s `src/desk/compare.ts`.

| | `layout-2` | local `layout-3` | change |
| --- | --- | --- | --- |
| Open lines, all 1,976 saved pairs (LAB, LAB2–LAB5) | 23,192 | 18,989 | −18.1% |
| Whole-page fallbacks (line pairs) | 31 (d011p19 18, d011p20 13) | 0 | |
| Open lines, the 1,945 pairs with no fallback under either rule (C1 and C2 alone) | 20,931 | 17,225 | −17.7% |
| Pairs with more open lines under `layout-3` | | 0 | |
| By lab: LAB / LAB2 / LAB3 / LAB4 / LAB5 | | | −15.4 / −18.2 / −24.8 / −19.7 / −18.0% |
| Sum of per-page medians, 12 tuning pages: r2m+ / v19 | 152 / 182 | 112 / 143.5 | order unchanged |

**Audit.** The lab drew 30 random `layout-3` settlements, each a line `layout-2` left open and `layout-3` closed. In all 30 the two sides have the same letters and digits once marks, quotes, dashes and spacing are set aside: **0 differ by a letter or digit**. The 30 are 18 doubt folds and 12 quote, apostrophe or dash folds. Three of them also move a line break. The audit covers C1 and C2 only. The 31 fallback pairs are not in it, because W changes how they are aligned, not what may settle.

The lab's sched log line of 11:05 says "fallbacks 40->0". The per-pair file counts 31; this proposal uses the file.

## What Changes

- **New rule `layout-3`** for every comparison made after the build. It is `layout-2` with three changes and nothing else:
  - **W 4M.** The work bound W goes from 2,000,000 to 4,000,000. A page falls back to line pairs only when the shortest edit script length D times N + M exceeds 4,000,000. The Myers trace holds about D²/2 integers, so the worst case moves from about 4 MB to about 8 MB of Worker memory, with at most 4,000,000 steps.
  - **C2 glyph fold.** Every step that compares token text compares it through one fixed fold. It maps curly quotes to straight quotes, the hyphen and dash family to `-`, eight bullet dots to `•`, and `->`, `-->`, `<-`, `=>` and their arrow glyphs to `→`, `←` and `⇒`. Nothing else is folded: `⊕`, `◑`, every other symbol, every letter and every digit are compared as written.
  - **C1 doubt test.** An item still open after the layout test settles when either side holds `[?` and the two sides are exactly equal once `[?` and `?]` are removed. It settles to the side whose doubt covers every character the other side doubts. A letter, digit or case difference stays open, and so do two doubts that only overlap.
- **The fold is for comparison only.** Every test reads the folded text, the exclusions included. Raw texts, byte spans and the agreed text are untouched, and a settled item takes its chosen side's raw span. This differs from the lab, which folded the raw texts before comparing. That is fine for counting lines but would publish folded glyphs. The built rule must give the lab's open-line counts on the same pairs, as task 1.6 checks pair by pair.
- **Pages already compared under `layout-2` keep `layout-2`. Nothing is recompared.** Every later step on such a page uses the rule its E4 event names: the third reading's mapping, settlement, the pool export, publication, the Archive record and withdrawal. Today all of these call `compare.ts`'s functions directly.
- **Code layout for the build.**
  - `src/desk/compare.ts` stays byte for byte as it is. It is `layout-2`, pinned by SHA-256 in `test/git-publication.test.ts` and copied as the archives' `scripts/rules/layout-2.ts`.
  - The new `src/desk/layout-3.ts` is a self-contained copy with the three changes, about 30 lines more than `compare.ts`.
  - A small `src/desk/rules.ts` maps a rule name to its module and names `layout-3` as current.
  - Callers that move to it: `src/desk/reading.ts` and `src/desk/leases.ts` (new comparisons, current rule), `src/desk/third.ts` (both of its comparisons and the rule in its `third_compared` event), `src/desk/settle.ts`, `src/desk/pool.ts`, `src/archive/record.tsx`, `scripts/withdraw.ts` and `scripts/staging-run.ts`, which today writes `layout-2` literally (the page's rule, read from its E4 event).
- **Archives.** One pull request each to `stillaloneorg/archive-staging` and `stillaloneorg/archive` adds `scripts/rules/layout-3.ts` as a byte copy, with its line in `scripts/rules/SHA256SUMS`. It must land before the first `layout-3` document is published. Without it, the verifier exits 2 on the unknown rule and the publication job does not merge, so nothing wrong is published. Fred merges both.
- **Benchmark pair table: no change.** `src/desk/pairs.ts` and `test/fixtures/pairs.json` come from the UAP-Bench scoreboard ("real pages with truth, loose words"), which does not use `compare.ts`.
- **Words.** The README, `CLAUDE.md` and `AGENTS.md` State lines say `layout-3`. One row goes in `docs/decisions.md`.

## Left out

- **Recomparing `layout-2` pages.** It would rewrite append-only E4 events (invariant 12) and the spans of decided lines. Staging holds only test data and production holds no comparisons, so keeping the rule costs nothing.
- **Folding the raw text, as the lab did.** It would publish glyphs no reader wrote.
- **Keeping the name `layout-2`, as P148 did for nested marks.** P148 restored what the rule always said. This change moves the outcome on 18% of lines, and row 352 says a change in behaviour takes a new rule name.
- **More folds**, such as `⊕` or `◑`, other symbols, accents, or case inside marks. They were not measured, and 532a names only C1 and C2.
- **Changes to agent instructions.** Readers keep writing `[?…?]` as today.

## Ease of use and efficiency (P123)

People get about 18% fewer lines to settle on the measured pages. The lines that go are the ones with one obvious answer: the doubt, the curly quote, the long dash. Long handwritten logs (d011p19, d011p20) are compared item by item instead of line by line. Readers, `/desk/*`, Review and the stored records' shape do not change. The Worker's worst-case comparison memory and time double, still within one request (estimated from the bound, to be measured by the build, task 1.7).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `reading-pipeline`: the requirement "Comparison by the spacing, punctuation, case and layout rule" names `layout-3` and adds the glyph fold, the doubt test, W 4,000,000 and the `layout-2` carry-over. Seven scenarios are added. The base is `fix-nested-marks`' delta on `add-reading-pipeline`'s spec. Both are merged on `main` and not yet archived, so this delta stands against them until the housekeeping archive, as `fix-nested-marks` did.

## Impact

- **Code:** new `src/desk/layout-3.ts` and `src/desk/rules.ts`. Rule-by-page in `reading.ts`, `leases.ts`, `third.ts`, `settle.ts`, `pool.ts`, `src/archive/record.tsx` and `scripts/withdraw.ts`. `compare.ts` is unchanged.
- **Tests:** one test per new scenario. A pin of `layout-3.ts`'s SHA-256 beside `layout-2`'s. A carry-over test with a two-page document, one page under each rule.
- **Archives:** two pull requests, each adding `scripts/rules/layout-3.ts` and its sum.
- **Data, routes, bindings, agent instructions:** none.
- **Risk, accepted:**
  - A doubt-marked word settles with no person when both readings agree on it. The published text keeps the `[?…?]`, so the doubt stays visible to a reader.
  - A line-end en or em dash after a letter counts as a hyphen break, because the fold makes it `-`. The lab measured this. It keeps the dashed side's lines and never rejoins a word.
  - Exclusions read the folded text, as the lab did, so a few lines move both ways. `A⋅` against `a•` settles by case because `⋅`, a mathematical sign, folds to `•`. `A➜` against `a➜` now opens because `➜` folds to `→`, a mathematical sign, while `layout-2` settled it. No saved pair had more open lines under `layout-3`.
  - The case fold is `layout-2`'s. A character that lowercases to the same letter, such as the Kelvin sign (U+212A) against the letter K (U+004B), still settles. Once an apostrophe differs as well, such a line can now settle: Kelvin sign, then `’s`, against `K's`.

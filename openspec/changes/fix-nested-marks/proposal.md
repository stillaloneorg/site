## Why

The comparison sends every difference inside a bracketed mark to a person (P83). The code ends a mark at the first `]` after its `[`. In `[stamp: [illegible] FILE COPY]` the stamp therefore "ends" after `[illegible]`, and a case difference in `FILE` or a comma after it is settled by the rule with no person. The review of pull request 83 found it. The archive-mark rules being added make a mark inside a mark common (`[folio: [?…?]]`, `[stamp: [illegible] …]`).

Fred ordered on 2026-12-03 that this be fixed now, as a small change of its own with tests, before the first slice run ("240a", P148). He decided that the rule keeps its name `layout-2` and that staging's test data stays ("244a", P149).

## What Changes

- `src/desk/compare.ts`: a mark is tracked by depth instead of a flag. Each `[` opens a mark, inside any mark already open. Each `]` closes the innermost open mark. A `]` with no mark open closes nothing, so the depth never goes below zero. A line break still ends every open mark, as today: an unclosed mark runs to the line's end. `clause()` reads marks the same way, so a seed record calls such a line a `mark` line.
- The comparison requirement's definition of a mark: "to the first `]` after it on that line" becomes "to the `]` that closes it on that line", with the nesting spelled out. One scenario is added for the nested case.
- Tests: `test/nested-marks.test.ts` (14 cases, 3 red before the fix) and the new scenario's test in `test/reading-pipeline.test.ts`.
- `docs/decisions.md`: one row, with the dated note on earlier comparisons.

For a reader nothing changes. For a settler, more lines reach a person and none fewer: a difference after an inner mark, while the outer mark is still open, now opens a line. Every other item opens as before; an item inside a mark after an inner mark may settle by the layout step instead of the punctuation step, and so take the hyphenated side. The pilot's 146 page pairs (Sonnet + Sol and Opus + Astra, 1,747 items) and the 320 seeded pairs of the tests were compared before and after: no item changes outcome, because each nested-mark difference there was already open for another reason (a digit, a changed word). Three of those open items, each after an inner mark inside a stamp or a handwritten note, now have the line kind `mark` instead of none on one or both sides; that kind is what a seed record keeps.

Not changed: the rule's name, the word tokens, the alignment, the item spans, folding, the layout step, the work bound, `/desk/*`, the agent instructions and the stored records' shape. `design.md` D-7 (b) of `add-reading-pipeline` keeps its first wording as a record of the design; the requirement as modified here is the rule.

## The rule's name

`layout-2` is written into every E4 `items` / `compared` event, copied by the nightly export, and checked by `scripts/pool.ts` `seed` and `verify`. Comparisons stored before this change, on staging only, were made under the flat reading of a mark: text after an inner mark could settle without a person. Fred chose to keep the name, because the fix restores what the rule always said (P83), nothing is published and production holds no comparisons. The decision row records the date of the change, so a later reader can tell the two apart. Staging's test data from the row 09 run stays as it is; nothing is reset.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `reading-pipeline`: the requirement "Comparison by the spacing, punctuation, case and layout rule" (one sentence and one new scenario). The base is row 09's spec, `openspec/changes/add-reading-pipeline/specs/reading-pipeline/spec.md`, merged on `main` and not yet archived. As in `improve-sign-in-email`, this delta stands against the unarchived change until the housekeeping archive.

## Impact

- **Code:** `src/desk/compare.ts` (`spanReader` only).
- **Tests:** `test/nested-marks.test.ts`, `test/reading-pipeline.test.ts`.
- **Spec:** `specs/reading-pipeline/spec.md` (MODIFIED).
- **Cost:** none measurable; the reader still walks each page once.

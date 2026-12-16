## Why

`layout-5` drops a printed dash that only the second reading has, and opens no line. Its punctuation and case test folds a word made only of dashes to nothing, finds the two sides equal and keeps the first reading. On the Danish form, `— Stilling:` against `Stilling:` was published without the dash in 18 places on 20 pages (prompt v30). Fred approved one narrow fix (G3b, 2026-12-16).

This is not the `add-comparator-layout-6` of decision 378, which was about lines in another order and was never built.

## What Changes

- **New rule `layout-6` for new comparisons:** `layout-5` plus the lone-dash test. When only the second reading has a word made only of dashes, the other words are equal as written and no exclusion applies, the item takes the second reading's side. When the first reading has the dash, `layout-5` already keeps it.
- **One dash in two places:** on a page where each reading has a dash the other lacks, the test does nothing. Without this condition the same dash was kept twice on 86 of 95,932 UAP-Bench v2 page pairs and on one round-1 page.
- **Only the side changes.** The test never opens or closes a line.
- **Pages keep their rule.** `layout-2` to `layout-5` stay byte for byte.
- **Archives:** `scripts/rules/layout-6.ts` as a byte copy and its `SHA256SUMS` line, merged before the first `layout-6` document is published.

## The sign list: dashes only

`-` `‐` `‑` `‒` `–` `—` `―`, alone or in a run (`-----`).

- **Why dashes:** all 18 lost signs are dashes.
- **Points and brackets are left out.** `layout-5` drops them too, but on UAP-Bench v2 they are mostly form leaders (`. . .`) and loose brackets that the answer key also leaves out.
- **Bullets and other symbols are left out.** They do not fold to nothing, so they already open a line and nothing is lost silently.

## Measured effect

| Set | Page pairs | Open lines, `layout-5` and `layout-6` | Dashes now kept |
| --- | --- | --- | --- |
| T1, prompt v30 | 45 | 514, 514 | 18 |
| T1, prompt v29 | 45 | 606, 606 | 35 |
| Round 1, prompt v30 | 180 | 1,402, 1,402 | 1 |
| Round 1, prompt v29 | 45 | 393, 393 | 1 |
| UAP-Bench v2, readings against the key | 10,406 | 86,647, 86,647 | 64 |
| UAP-Bench v2, readers of different families | 95,932 | 910,535, 910,535 | 413 |

The 1,076 person lines of round 1 are the same under both rules.

## Left out

- Digits split by a space, spaced dashes between numbers, line-end hyphens and order: the difference can be real.
- A lone dash on an item that also differs in case or punctuation: it settles as under `layout-5`, which can still drop the dash.
- A dash inside a mark or beside a digit: it opens a line, as before.

## Risks, accepted

- A dash one reading invented, or a stray stroke read as a dash, stays. In the v29 readings, `— Alder:` on two Danish pages is the end of a fill-in line.
- One dash in two places can still be kept twice when its other place also differs in case or punctuation (8 of 95,932 pairs).

## Capabilities

### Modified Capabilities

- `reading-pipeline`: the comparison requirement names `layout-6`, adds the lone-dash test and the `layout-5` carry-over. The base is `fix-comparator-spec-wording`'s delta.

## Impact

`src/desk/layout-6.ts` (new), `src/desk/rules.ts`, tests, the README, `CLAUDE.md`, `AGENTS.md` and `docs/decisions.md`. No data, route, binding or agent instruction changes.

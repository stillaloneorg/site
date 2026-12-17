## Why

`layout-5` drops a printed dash that only the second reading has, and opens no line. Its punctuation and case test folds a word made only of dashes to nothing, finds the two sides equal and keeps the first reading. On the Danish form, `— Stilling:` against `Stilling:` was published without the dash in 18 places on 20 pages (prompt v30). Fred approved one narrow fix (G3b, 2026-12-16) and deferred it to Denmark's opening (G3a): `layout-5` stays the rule for new comparisons until a later decision makes `layout-6` current.

The first build took the whole item of the second reading. Astra's recheck found that it joined two lines (`Navn:\nStilling:` against `Navn: — Stilling:`), kept a moved dash twice and changed a third reading's answer from a person to the second reading. This change keeps only the narrow rule Astra proposed.

This is not the `add-comparator-layout-6` of decision 378, which was about lines in another order and was never built.

## What Changes

- **New rule `layout-6`, not current:** `layout-5` plus the lone-dash insertion. An item `layout-5` settled to the first reading takes the second reading's span when the first reading's span holds no token and the second's holds exactly one word made only of dashes (`-` `‐` `‑` `‒` `–` `—` `―`). When the first reading has the dash, `layout-5` already keeps it.
- **The veto:** no insertion on a page where a word of the first reading that the alignment leaves unmatched holds a dash without a letter or digit on each side (`—`, `—Stilling:`, `lys-`, `-]`). So a dash moved from one place to another is never kept twice. Inner hyphens (`INT-20209`) do not veto.
- **Nothing else moves:** no item opens or closes, no line break is added, removed or moved, no other word of the agreed text changes and no third reading's answer changes.
- **`src/desk/rules.ts` keeps `layout-5` current.** A page whose E4 event names `layout-6` uses it; none does yet.
- **Pages keep their rule.** `layout-2` to `layout-5` stay byte for byte.
- **Archives:** `scripts/rules/layout-6.ts` as a byte copy and its `SHA256SUMS` line, merged before the first `layout-6` document is published.

## Measured effect

Readings replayed outside Git; T1 in both reader orders, third answers with each reading as the third reading where no third reading exists.

| Set | Page pairs | Open lines, `layout-5` and `layout-6` | Dashes kept | Line boundaries changed | Third answers changed | Other text changed |
| --- | --- | --- | --- | --- | --- | --- |
| T1, prompt v30 | 90 | 1,046, 1,046 | 15 | 0 | 0 | 0 |
| T1, prompt v29 | 90 | 1,235, 1,235 | 25 | 0 | 0 | 0 |
| Round 1, prompt v30 | 180 | 1,402, 1,402 | 1 | 0 | 0 | 0 |
| Round 1, prompt v29 | 45 | 393, 393 | 1 | 0 | 0 | 0 |
| UAP-Bench v2, readings against the key | 10,406 | 86,647, 86,647 | 38 | 0 | 0 | 0 |
| UAP-Bench v2, readers of different families | 95,932 | 910,535, 910,535 | 169 | 0 | 0 (changed pairs) | 0 |

Of the 18 lost Danish dashes, 15 are kept; the 3 on del-1/p058 are held back because its first reading leaves `[handwritten: 2135 -]` unmatched.

## Left out

- A dash on an item that also differs in another word, or next to a line break only one reading has: it settles as under `layout-5`.
- Digits split by a space, spaced dashes between numbers, line-end hyphens, points, brackets and bullets.

## Risks, accepted

- A dash one reading invented, or a stray stroke read as a dash, stays: `— Alder:` on del-1/p038 with prompt v29, and 1 of the 38 dashes kept against the v2 key.

## Capabilities

### Modified Capabilities

- `reading-pipeline`: the comparison requirement keeps `layout-5` for new comparisons, adds `layout-6` with the lone-dash insertion and lets a page keep `layout-6`. The base is `fix-comparator-spec-wording`'s delta.

## Impact

`src/desk/layout-6.ts` (new), `src/desk/rules.ts` (registers it), tests, the README, `CLAUDE.md`, `AGENTS.md` and `docs/decisions.md`. No data, route, binding or agent instruction changes.

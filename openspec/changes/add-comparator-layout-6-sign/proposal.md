## Why

`layout-5` drops a printed dash that only the second reading has, and opens no line. Its punctuation and case test folds a word made only of dashes to nothing, finds the two sides equal and keeps the first reading. On the Danish form, `— Stilling:` against `Stilling:` was published without the dash in 18 places on 20 pages (prompt v30). Fred approved one narrow fix (G3b, 2026-12-16) and deferred it to Denmark's opening (G3a): `layout-5` stays the rule for new comparisons until a later decision makes `layout-6` current.

The first build took the whole item of the second reading. Astra's recheck found that it joined two lines (`Navn:\nStilling:` against `Navn: — Stilling:`), kept a moved dash twice and changed a third reading's answer from a person to the second reading. This change keeps only the narrow rule Astra proposed. Astra's second recheck found that its first veto, which let a dash between letters or digits pass, still kept a moved dash twice (`Navn—Stilling:` against `— Alder:`) and still turned a person's line into the second reading's (`Stilling: — lærer` against `-` and `— Alder:`), because the alignment matched `—` with `-` while the third reading's word count compares words as written. The veto now asks for a byte-for-byte match.

This is not the `add-comparator-layout-6` of decision 378, which was about lines in another order and was never built.

## What Changes

- **New rule `layout-6`, not current:** `layout-5` plus the lone-dash insertion. An item `layout-5` settled to the first reading takes the second reading's span when the first reading's span holds no token and the second's holds exactly one word made only of dashes (`-` `‐` `‑` `‒` `–` `—` `―`). When the first reading has the dash, `layout-5` already keeps it.
- **The veto:** no insertion on a page unless every word of the first reading that holds a dash or a minus sign (`−`) is aligned with a word of the second reading that is the same byte for byte. An unmatched `—`, `Navn—Stilling:`, `lys-` or `INT-20209`, or `—` matched with `-`, holds every insertion on the page back. At the gap itself, a dash or minus sign at the end of the preceding token or the start of the next one blocks insertion there. The insertion introduces no additional duplication. With a moved dash at the start of a line, a third reading can already double or lose the dash under `layout-5`. Both rules give the same result in each order.
- **Why no third answer changes:** under the veto every dash word of the first reading sits on both sides of any item that covers it, so the text the third reading's word count checks holds at least as many of each dash word as the first reading, under `layout-5` and `layout-6` alike, and a dash word never reopens a line. The open lines and every other word's count are the same under both rules.
- **Nothing else moves:** no item opens or closes, no line break is added, removed or moved, no other word of the agreed text changes and no third reading's answer changes.
- **`src/desk/rules.ts` keeps `layout-5` current.** A page whose E4 event names `layout-6` uses it; none does yet.
- **Pages keep their rule.** `layout-2` to `layout-5` stay byte for byte.
- **Archives:** `scripts/rules/layout-6.ts` as a byte copy and its `SHA256SUMS` line, merged before the first `layout-6` document is published.

## Measured effect

These measurements predate the check for a dash beside the gap; that check can only remove insertions, so "Dashes kept" is an upper bound. Readings replayed outside Git; T1 in both reader orders, third answers with each reading as the third reading where no third reading exists.

| Set | Page pairs | Open lines, `layout-5` and `layout-6` | Dashes kept | Line boundaries changed | Third answers changed | Other text changed |
| --- | --- | --- | --- | --- | --- | --- |
| T1, prompt v30 | 90 | 1,046, 1,046 | 4 | 0 | 0 | 0 |
| T1, prompt v29 | 90 | 1,235, 1,235 | 9 | 0 | 0 | 0 |
| Round 1, prompt v30 | 180 | 1,402, 1,402 | 0 | 0 | 0 | 0 |
| Round 1, prompt v29 | 45 | 393, 393 | 0 | 0 | 0 | 0 |
| UAP-Bench v2, readings against the key | 10,406 | 86,647, 86,647 | 26 | 0 | 0 | 0 |
| UAP-Bench v2, readers of different families | 95,932 | 910,535, 910,535 | 155 | 0 | 0 (changed pairs) | 0 |

Of the 18 lost Danish dashes, 4 are kept (del-2 p014 and p035). On del-1 p001, p002 and p052 and del-2 p021 one reading has `INT-20209)` and the other `INT-2o2o9)`, so the unmatched word holds the page's 11 dashes back; the 3 on del-1 p058 are held back by `[handwritten: 2135 -]`. Fred accepted losing the `INT-20209` dashes for the byte-for-byte veto (2026-12-17).

## Left out

- A dash on an item that also differs in another word, or next to a line break only one reading has: it settles as under `layout-5`.
- Dashes on a page where any dash-bearing word differs between the readings, including a misread code such as `INT-2o2o9`.
- Digits split by a space, spaced dashes between numbers, line-end hyphens, points, brackets and bullets.

## Risks, accepted

- A dash one reading invented, or a stray stroke read as a dash, stays when nothing on the page vetoes it: 1 of the 26 dashes kept against the v2 key (BB04-p04). The `— Alder:` on del-1/p038 with prompt v29 is now held back.
- A page where the two readings write any dash-bearing word differently keeps no inserted dash, as under `layout-5`.

## Capabilities

### Modified Capabilities

- `reading-pipeline`: the comparison requirement keeps `layout-5` for new comparisons, adds `layout-6` with the lone-dash insertion and lets a page keep `layout-6`. The base is `fix-comparator-spec-wording`'s delta.

## Impact

`src/desk/layout-6.ts` (new), `src/desk/rules.ts` (registers it), tests, the README, `CLAUDE.md`, `AGENTS.md` and `docs/decisions.md`. No data, route, binding or agent instruction changes.

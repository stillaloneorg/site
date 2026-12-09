## Why

Fred chose item 619b (P450). Under `layout-4`, two readings that differ only in the spaces beside a mark still open a line: `([redacted])` against `( [redacted])`, `A[redacted]` against `A [redacted]`. A mark is an exclusion, so the space fold never reaches it, and the space changes the word tokens, so the layout test does not either. Both readings say the same thing. `agents.txt` v22 already says how to write it ("[redacted] stands alone: a space before it, and after it unless punctuation follows"), so the line goes to the third agent or a person over a space.

Fred found the case on UAP-Bench v2's check page, where a line of the answer key and the models' readings differed only in that space.

## Measured effect

The measurement ran on Fred's Mac with a local copy of the comparator in `~/.config/stillalone/layout5/` (`layout-5.ts`, `measure.ts`, `pairs.ts`), outside every repository, on the UAP-Bench v2 readings (prompt v20, 24 configurations, 68 pages). It made no model call. Counts only: the hold-out's words stay out of Git (invariant 5).

| Set | `layout-4` open | `layout-5` open | change |
| --- | --- | --- | --- |
| Two readers of different families, run 1 (12,272 page pairs) | 119,323 | 118,647 | −676 (−0.57%) |
| Each reading against the answer key (2,258 readings) | 24,126 | 23,916 | −210 (−0.87%) |
| The 482 disputed lines of the check page | 482 | 479 | −3 |

- **The 482 disputed lines.** On 3 the key and every reading become equal, so the line is no longer disputed. On 7 (those 3 included), at least two of the options become one.
- **No word changes.** On every pair of options the rule made equal, the two sides' characters other than spaces were identical. The rule can only delete spaces, so it cannot make two different words equal.

## What Changes

- **New rule `layout-5` for every comparison made after the build.** It is `layout-4` plus one test and nothing else.
- **The mark-spacing test** runs on an item still open after the capitals test. Each side's word tokens inside its span are joined by single spaces, with line breaks left out. The item settles when the two joined texts differ and are equal once every space just before a `[` and just after a `]` is deleted. It takes the side with more spaces, the first reading's on a tie, so the agreed text keeps `[redacted]` standing alone as `agents.txt` asks.
- **Pages keep their rule.** Pages compared under `layout-4`, `layout-3` or `layout-2` keep it, through `src/desk/rules.ts` as today. Nothing is compared again.
- **Code layout for the build.** `src/desk/layout-4.ts`, `layout-3.ts` and `compare.ts` stay byte for byte (pinned by SHA-256 and copied into the archives). The new `src/desk/layout-5.ts` is a self-contained copy of `layout-4.ts` with the test, about ten lines more. `src/desk/rules.ts` adds `layout-5` and names it as current. No caller changes.
- **Archives.** One pull request each to `stillaloneorg/archive-staging` and `stillaloneorg/archive` adds `scripts/rules/layout-5.ts` as a byte copy, with its line in `scripts/rules/SHA256SUMS`. Fred merges both before the first `layout-5` document is published; until then the verifier exits 2 on the unknown rule.
- **Agent instructions v23 (622a).** `src/agents/agents.txt` §9 adds three lines after the line on `[redacted]` standing alone, and `Version:` rises to 23 (the header, the pairing command's check and every versioned JSON example):

  ```
  Text that is typed over or struck through is copied as you read it; if you
  cannot read it, write [illegible]. It is never [redacted], which is only for
  text blacked out, whited out or cut away.
  ```

  On the check page's line, readers wrote `[redacted]` and `[?Restricted?]` for the same overtyped word; the rule gives them one answer. No other line of `agents.txt` changes.
- **Words.** The comparison-rules row and the State lines in the README, `CLAUDE.md` and `AGENTS.md`, and one row in `docs/decisions.md`.

## Left out

- **`[redacted: X]` against `[?X?]`**, a bar's label written as a label by one reader and as a doubtful word by the other. Fred left it for after the launch (P450).
- **Any other `agents.txt` change.**
- **Spaces beside other punctuation**, such as `( word)` against `(word)`: the punctuation fold already settles those outside marks.
- **Comparing older pages again**, for the reasons in `add-comparator-layout-3`.

## Ease of use and efficiency (P123)

About 0.6% fewer open lines between two readers, each one a line where both readers agree on every character. Readers, `/desk/*`, Review and stored records do not change. The work bound stays at 4,000,000; the test is two string replacements per open item.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `agent-instructions`: a new requirement for text typed over or struck through, at version 23.
- `reading-pipeline`: the requirement "Comparison by the spacing, punctuation, case and layout rule" names `layout-5` and adds the mark-spacing test and the `layout-4` carry-over. New scenarios: spacing next to a mark settles, different characters next to a mark never settle by spacing, and outside the test the outcome is `layout-4`'s. The carry-over scenario now covers three older rules. The base is `add-comparator-layout-4`'s delta, merged on `main` and not yet archived.

## Impact

- **Code:** new `src/desk/layout-5.ts`; one line each for the import, the map entry and `current` in `src/desk/rules.ts`.
- **Tests:** one test per new or changed scenario; a SHA-256 pin of `layout-5.ts`; a carry-over test with a `layout-4` page; the local replay check (task 1.5).
- **Archives:** two pull requests, each adding `scripts/rules/layout-5.ts` and its sum.
- **Agent instructions:** `agents.txt` v23, three new lines and the version.
- **Data, routes, bindings:** none.
- **Risk, accepted:** a reader who writes `foo[x]bar` where the page has `foo [x] bar` settles to the other reading's spaces with no person. The words are the same either way.

## Why

In rehearsal, three readers placed the same form's answers on different sides of printed qualifiers and drew different conclusions about strokes through fields. On Danish p003 the comparison opened 15 lines, the third reader settled six and nine went to a person. In a separate reproduction, when A omitted a field and B and C gave different answers, the third check could choose A and lose the answer. Review could also display the next field as the empty choice.

Fred approved plan v2 on 2026-12-15 (787 sim, D1a, D2a, decision 388).

## What Changes

- Give first, second and third readers one order for form labels, drawings and answers in version 30. Use `[mark: no answer]` for an explicit no-answer stroke.
- Require the third reading to agree with exactly one side at an unambiguous location. Keep each page's pinned comparison rule.
- Show an empty choice in Review as muted “Nothing here” alone.
- Measure isolated signs, moved answers and the human workload before launch. Keep each collection that misses a staging threshold closed at S1. Publication stays paused.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `agent-instructions` adds the version 30 exceptions to the order and marks in `add-form-reading-order`.
- `third-agent-settling` specifies how to establish the same place in `add-third-agent-settling`.
- `settle-queue` specifies the empty case for “The page scan and the two readings” in `match-review-mockup`.

These changes add requirements alongside the merged, unarchived deltas above.

## Impact

`src/agents/agents.txt` supplies the instructions, Docs rules and desk version. `src/desk/third.ts` applies the location check at send. `src/desk/settle.ts` and `src/desk/review.tsx` supply and render both choices. No schema, route, points, client script or pinned comparator changes. The private audit, replays and staging run are release checks. Only the site changes and public tests belong in this build.

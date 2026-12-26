## Context

`add-third-agent-settling` D-2 kept the third agent blind to everything, the text the two readings share included. Showing that text tells the agent where to look; it still never sees what either reader wrote at a place, who they were or how far apart they were.

## Decisions

### D-1. The take pins the places

The lease's `taken` event says `look: "look-1"` and pins, for each page, `places`: the ids of its open lines by `a_start`, then `b_start`, then id. Line ids sort as text (10 before 2), so the order is stored once and used by the packet and the send.

### D-2. The packet

`text` is `agreedText` of the two pinned readings under the page's own comparison rule, with the n-th place as `⟦n⟧`. Both texts come from the pinned objects, and their digests are checked. When one cannot be read, `ask` answers `reading_missing` with the lease, so the agent can return it.

### D-3. The send

`places` has one entry for each pinned place, a string or `null`; anything else is `bad_submission` with field `places`. The page's stored text is the JSON of that list, so its digest, the 64 KB limit, the receipts and everything that reads a third reading by digest stay as they are.

### D-4. The rule

`look-1` is pure and imports nothing, so the archives' verifier replays the same bytes from the three raw files. Its result for a place is `a`, `b`, `text` or none. `third_compared` keeps `settled` (line id to `a`, `b` or `text`) and `open`, and gains `look` and `texts` (line id to the published text). A line with an answer is `decided`; the others wait for a person.

### D-5. Leases in flight

A `taken` event without `look` takes the old path in full. A later change removes it.

### D-6. Public files

A page a look read says `look: "look-1"` in the audit, whoever settled its lines. Only there may a choice by `reader` have `answer: "text"`; the Document page's audit reader checks the same.

## Risks

- The look's model may share a family with one reader, as today. On the pages with a key, places settled to one reader were wrong 7.7% of the time and to the other 4.9% with a look by Opus 5.6 (the first of the first reader's family), 6.5% and 5.1% with one by Fable 5.2.
- An ask reads the two text objects once more (`docs/third-agent-cost.md`).
- The private counts of a look's send (`counts` in the `submitted` event) are those of its answers, not of the page.
- A page with so many places that their JSON passes 65,536 bytes cannot be answered and waits as today.
- A look that moves only a line break at the edge of a place takes the first reading's.

## Left out

- The lines already waiting for a person, and pages already read by a third agent.
- A fourth agent, crops made by the server, a condition on the look's family.

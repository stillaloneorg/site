## MODIFIED Requirements

### Requirement: Roadmap
`/roadmap` SHALL show "What we are building toward" with the film using the plan settings, "Support this" as text and not a link while `/support` is not served, and the three future tools drawn inline with the ids `vp-timeline`, `vp-map` and `vp-search`, each labelled as a future tool. It SHALL show sticky links Now (`#now`), Next (`#next`) and Later (`#later`) above sections with those ids, each holding the areas "The record and the site", "Documents" and "Science" in that order, so that the links work without JavaScript. Its items SHALL come from one ordered list in the page source; each planned item SHALL name what it needs before it can open; no item SHALL carry a date; an area with no item in a stage SHALL say so in plain words. An item tied to a registry project SHALL be shown under Now labelled "Open" or "Paused" when the project's `state` is `open` or `paused`, read by primary key in one query; otherwise it SHALL stay in its listed stage labelled "Planned" (Next) or "Later"; when the read fails, those items SHALL be labelled "State unavailable".

#### Scenario: Roadmap distinguishes planned, open, paused and unavailable
- **GIVEN** the roadmap list, whose Brazil item is tied to `br-an`
- **WHEN** `br-an` is `open` and `/roadmap` is requested
- **THEN** the Brazil item appears inside `#now` labelled "Open"
- **AND** an item with no project appears in `#next` labelled "Planned" with its need, the nightly Algorand stamp "A post-quantum stamp for the record, on Algorand" appears in `#next` labelled "Planned" with its need, the Algorand stamp "From every night to every event" appears in `#later` labelled "Later" with its need, and the old title "An Algorand stamp for every event" is not on the page
- **AND** when `br-an` is `paused`, the Brazil item appears inside `#now` labelled "Paused"
- **AND** when `br-an` is `approved` or has no row, the Brazil item appears in `#next` labelled "Planned"
- **AND** when the `projects` read throws, the page is 200 and the Brazil item shows "State unavailable" and neither "Open" nor "Planned"
- **AND** the page contains `id="vp-timeline"`, `id="vp-map"` and `id="vp-search"`, links to each from the Later section, and inside `main` the text "Support this" is not inside a link and no link targets `/support`
- **AND** the Science area of `#now` says "Nothing open yet."

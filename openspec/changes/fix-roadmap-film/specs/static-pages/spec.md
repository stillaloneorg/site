## MODIFIED Requirements

### Requirement: Static pages in the shell
The Worker SHALL serve `GET /roadmap`, `/docs`, `/about`, `/terms` and `/status` as HTML rendered with the shared shell, passing the theme from the `theme` cookie, the menu label of the page where the main menu has one (Roadmap, Docs, About), and the signed-in person's handle and points, without any database lookup beyond the session middleware's and the page's own reads. Each page SHALL set `Cache-Control: private, no-cache` unless the session middleware sets `private, no-store`. Its copy SHALL live in the page's JSX, SHALL show no invented figure, and SHALL link only to pages and anchors that exist or to the shell's agreed targets. Each page SHALL start its content with the same-origin versioned stylesheet `/assets/static-pages/v2/pages.css`, a page that needs a script SHALL load at most one same-origin versioned deferred script after it, and no page SHALL request anything from another origin on first render. After the visitor has allowed at least one measurement tool, the page MAY also carry the measurement loader of the tracking-and-consent capability (`/assets/tracking/v2/measure.js`, deferred, same-origin; pages cached with `/assets/tracking/v1/measure.js` keep it), which this limit does not count; it SHALL start no request before the page has painted. Every page SHALL keep the performance budget of the site-shell capability.

#### Scenario: Each page renders readable HTML with the correct account and menu state
- **GIVEN** each of `/roadmap`, `/docs`, `/about`, `/terms` and `/status`
- **WHEN** it is requested signed out with the cookie `theme=dark`, and again with a valid session for `marta_r` holding 48,210 points this month
- **THEN** both replies are 200 HTML with one `h1`, `data-theme="dark"`, and `Cache-Control` containing `private`
- **AND** the signed-out header shows "Sign in" and the signed-in header shows "@marta_r" and "48,210 pts"
- **AND** Roadmap, Docs and About mark their own main-menu link `aria-current="page"` and Terms and Status mark none
- **AND** the first element of `main` is a stylesheet link to `/assets/static-pages/v2/pages.css`
- **AND** every script, stylesheet, image and preload URL in the page resolves to the page's origin, and the page has the shell's inline script plus at most one deferred script under `/assets/static-pages/v1/`, not counting the measurement loader of a consenting visitor

### Requirement: Roadmap
`/roadmap` SHALL show "What we are building toward" with the film using the plan settings, placed beside the page heading on screens wider than 1100 px (text on the left, film on the right, tops aligned) and directly under the heading, before the opening paragraph, on narrower screens, "Support this" as text and not a link while `/support` is not served, and the three future tools drawn inline with the ids `vp-timeline`, `vp-map` and `vp-search`, each labelled as a future tool. It SHALL show sticky links Now (`#now`), Next (`#next`) and Later (`#later`) above sections with those ids, each holding the areas "The record and the site", "Documents" and "Science" in that order, so that the links work without JavaScript. Its items SHALL come from one ordered list in the page source; each planned item SHALL name what it needs before it can open; no item SHALL carry a date; an area with no item in a stage SHALL say so in plain words. An item tied to a registry project SHALL be shown under Now labelled "Open" or "Paused" when the project's `state` is `open` or `paused`, read by primary key in one query; otherwise it SHALL stay in its listed stage labelled "Planned" (Next) or "Later"; when the read fails, those items SHALL be labelled "State unavailable".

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

#### Scenario: The Roadmap film follows the title in the source, before the paragraph and the stops
- **WHEN** `/roadmap` is requested
- **THEN** the intro comes before the stops of "What every page builds toward"
- **AND** the intro holds, in this order, the kicker "What we are building toward", the `h1`, the film, the paragraph starting "We are gathering the world’s scattered UAP records" and "Support this"
- **AND** at 1440 px the film is to the right of the heading with its top level with the top of the text, and at 1100 px it is under the heading

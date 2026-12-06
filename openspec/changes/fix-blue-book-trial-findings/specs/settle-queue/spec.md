## ADDED Requirements

### Requirement: Headings and link names on the Settle pages
On every Settle state of `/review`, signed in or out, the headings SHALL run without a skipped level: the rail SHALL begin with a visually hidden level-two heading "Queue and session" before its level-three headings. The scan frame's no-script zoom link SHALL carry the accessible name "Zoom" at every width. No stylesheet or script SHALL change for this.

#### Scenario: The line page's headings and links pass without scripts
- **GIVEN** a waiting line a visitor may see, on a page whose scan is shown and available
- **WHEN** a visitor requests `/review/line`
- **THEN** in document order the first heading is the h1 "Review", the next is the h2 "Queue and session", and no heading is more than one level below the heading before it
- **AND** the link `#zoom-link` has `aria-label="Zoom"`
- **AND** a Lighthouse mobile run of the page on staging, with `review.js` and with it blocked, passes `heading-order` and `link-name`

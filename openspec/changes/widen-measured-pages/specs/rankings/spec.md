## MODIFIED Requirements

### Requirement: Rankings page
The site SHALL serve `GET /rankings` to anyone, in the shell with the menu item "Rankings" marked current: a short intro, the season chip (month, day of the season and "closes 00:00 UTC", computed in UTC), the controls, the leaders strip, Overall (twenty places) and the Reading, Settling, Translating and Side track boards (ten places each), a handle finder, a pinned "You" row for a signed-in volunteer, and "How points work". The controls SHALL be links and GET forms: People or Teams, This month or All time, and a collection; an unknown value, including a well-formed collection that is not an open or paused collection, SHALL fall back to the default (People, This month, all collections). A collection SHALL match `[a-z0-9-]+` and be escaped wherever it is printed; a handle searched SHALL be trimmed, lose one leading `@`, be lowercased and match the handle pattern. Each board SHALL be a labelled table; each kind board SHALL sit in a disclosure that is open by default. The collection choice SHALL list every registry project of kind `collection` in state `open` or `paused`, including those with no awards. At 1440 × 900 the boards SHALL start within 380 px of the top, checked in the staging captures. The page SHALL load no page script apart from the same-origin measurement loader of the tracking-and-consent capability, for a visitor who allowed at least one measurement tool, which starts no request before the page has painted, and no third-party resource on first render, its stylesheet SHALL take colours only from tokens, and no egg name SHALL appear in visible text, ARIA text or URLs. A visitor's response SHALL carry `Cache-Control: private, no-cache` and a signed-in person's `private, no-store`.

#### Scenario: The page works without script
- **WHEN** `/rankings?view=teams&period=all` is requested with JavaScript disabled
- **THEN** the response is 200, "Rankings" carries `aria-current="page"`, the boards are team boards for All time, and every control is a link or a GET form
- **AND** with no measurement ID configured, the HTML has no `script` element other than the shell's inline script

#### Scenario: Unknown filters fall back
- **WHEN** `/rankings?view=x&period=y&collection=Z<b>` is requested
- **THEN** the page shows People, This month and all collections, and the malformed value is not printed unescaped
- **AND** when the collections read fails, a well-formed collection in the URL is still applied, never widened to all collections


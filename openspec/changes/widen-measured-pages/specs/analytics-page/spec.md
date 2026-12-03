## MODIFIED Requirements

### Requirement: Analytics page in the shell
The Worker SHALL serve `GET /analytics` as HTML rendered with the shared shell through the static-page helper. The page SHALL carry the cookie theme, the menu label Analytics marked current, and the signed-in person's handle and points. `Cache-Control` SHALL contain `private`. It SHALL have one `h1`, "Mission control", and a `nav` labelled "Analytics views" with the two views "The archive and the sky" (`/analytics`) and "The work" (`/analytics?view=work`). The view not shown SHALL be a link. The view shown SHALL NOT be a link and SHALL carry `aria-current="true"`. The query `view=work` SHALL select "The work"; any other value or none SHALL select "The archive and the sky". The page SHALL add no script beyond the shell's inline script, apart from the same-origin measurement loader of the tracking-and-consent capability, for a visitor who allowed at least one measurement tool, which starts no request before the page has painted, SHALL load its own styles only from `/assets/analytics/v1/`, SHALL request nothing from another origin on first render, and SHALL keep the performance budget of the site-shell capability.

#### Scenario: Both views render without JavaScript and mark the current view
- **WHEN** `/analytics` and `/analytics?view=work` are requested signed out with the cookie `theme=dark`
- **THEN** both replies are 200 HTML with one `h1` "Mission control", `data-theme="dark"` and `Cache-Control` containing `private`
- **AND** both copies of the main-menu Analytics link carry `aria-current="page"` and no other link carries `aria-current`
- **AND** on `/analytics` "The work" is a link to `/analytics?view=work` and "The archive and the sky" is a non-link with `aria-current="true"`, and on `/analytics?view=work` the reverse holds
- **AND** with no measurement ID configured, neither page has a `<script src` or a second inline script, and every stylesheet, image and preload URL resolves to the page's origin

#### Scenario: A signed-in visitor sees the account header
- **GIVEN** a valid session for `marta_r` holding 48,210 points this month
- **WHEN** `/analytics` is requested
- **THEN** the reply is 200 with "@marta_r" and "48,210 pts" in the header and `Cache-Control` containing `private`

#### Scenario: An unknown view falls back to the archive view
- **WHEN** `/analytics?view=nonsense` is requested
- **THEN** the reply is 200, "The archive and the sky" is the non-link view, and the page contains "What exists" and not "From scans to checked text"

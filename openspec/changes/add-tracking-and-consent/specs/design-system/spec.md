## MODIFIED Requirements

### Requirement: Server-rendered pages without a client framework
The site SHALL render pages on the server with Hono JSX and style them with plain CSS built from the tokens. No client framework or script bundle SHALL ship to the browser. The shell's only JavaScript SHALL be one small inline script, and its only jobs SHALL be the theme switch and closing the menus. A page that needs behaviour the shell does not give (a film player, a Copy button) MAY add one same-origin, versioned, deferred script of its own; that script SHALL NOT be needed to read the page or follow its links. An eligible page of the tracking-and-consent capability MAY also load that capability's measurement loader, and only after the visitor has allowed at least one measurement tool; it SHALL be the only script that starts a measurement request, it SHALL start nothing before the page has painted, and it SHALL NOT be needed to read the page or follow its links. A film's own script still loads its player only when Play is pressed, whatever the measurement choices. Every page rendered with the shared shell SHALL link the token stylesheet and the site stylesheet, both served as static assets. On staging the stylesheets SHALL carry the same `X-Robots-Tag: noindex, nofollow` header as Worker responses.

#### Scenario: A page renders with the shell and the stylesheets
- **WHEN** a client requests a page built with the shell
- **THEN** the response is HTML with the header, a `main` element and the footer
- **AND** it links the current versioned URLs of both stylesheets (initially `/assets/v1/tokens.css` and `/assets/v1/site.css`)

#### Scenario: A page reads correctly with scripts turned off
- **WHEN** a page built with the shell loads with JavaScript disabled and no `theme` cookie, at 1440 px and at 390 px
- **THEN** all content is visible in the light theme
- **AND** at 390 px the compact menu, and on a signed-in page at 1440 px the avatar menu, open and close with Enter

#### Scenario: Staging stylesheets are not indexed
- **WHEN** a client requests the linked site stylesheet on staging
- **THEN** the response carries `X-Robots-Tag: noindex, nofollow`

#### Scenario: No framework bundle ships
- **WHEN** the HTML of the shell is inspected with no measurement ID configured for either tool
- **THEN** it contains no `<script src` element and one inline script within the site-shell performance budget

#### Scenario: The measurement loader appears only after consent
- **GIVEN** both measurement IDs are configured
- **WHEN** an eligible page is requested with no choice cookies, with both `denied`, and with both `granted`
- **THEN** only the `granted` response contains a `<script src` for the measurement loader, and none of the three has a `src` attribute or a stylesheet, preload, preconnect or DNS-prefetch `link` naming another origin

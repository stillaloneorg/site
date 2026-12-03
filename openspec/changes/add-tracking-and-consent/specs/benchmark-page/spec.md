## MODIFIED Requirements

### Requirement: Benchmark page route
The Worker SHALL answer `GET /benchmark` with status 200 and an HTML page rendered on the server inside the shared shell, with `current="Benchmark"`, the cookie theme and, for a signed-in person, the signed-in header. The page SHALL read its figures only from the committed `src/benchmark/data.json`; rendering it for an anonymous visitor SHALL make no D1 query, no R2 read and no fetch. The page SHALL load no script of its own, apart from the same-origin measurement loader of the tracking-and-consent capability for a visitor who allowed at least one measurement tool, which starts no request before the page has painted, SHALL load no resource from another origin on first render, SHALL link `/assets/v1/benchmark.css` as the first element of its content, and SHALL keep the shell's single inline script and single font preload. A signed-in response SHALL carry `Cache-Control: private, no-store`. On staging every response, a missing chart included, SHALL carry `X-Robots-Tag: noindex, nofollow`.

#### Scenario: The served agent link opens /benchmark as HTML with status 200
- **GIVEN** the benchmark address written in section 5 of the served `/agents.txt`
- **WHEN** that address is requested
- **THEN** the response is 200 with `Content-Type` `text/html`
- **AND** the page's `<h1>` reads "Which two models should read together?"

#### Scenario: Both themes mark Benchmark current and staging sends noindex
- **WHEN** `/benchmark` is requested on staging with no theme cookie, with `theme=dark`, and with a signed-in session
- **THEN** the root carries `data-theme="light"`, then `data-theme="dark"`, and in each the Benchmark links of the main and compact menus carry `aria-current="page"`
- **AND** the signed-in response shows the handle and carries `Cache-Control: private, no-store`
- **AND** every response, and `GET /benchmark/chart/unknown.svg` (404), carries `X-Robots-Tag: noindex, nofollow`

#### Scenario: Anonymous rendering needs no D1 and stays within D-16
- **GIVEN** an environment whose `DB`, `SCANS` and `EXPORTS` bindings and global `fetch` throw on any use
- **WHEN** `/benchmark` is requested without a session cookie
- **THEN** the response is 200
- **AND** the HTML passes the shell resource check (one inline script of at most 1,024 bytes, at most one font preload, every resource on the page's origin) and links `/assets/v1/benchmark.css` before any other element of the content
- **AND** with no measurement ID configured for either tool, the HTML contains no `<script src>`, no inline script other than the shell's, and none of the data file's source keys such as `per_run` or `range_over_run_pairs`

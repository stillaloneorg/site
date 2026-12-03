## MODIFIED Requirements

### Requirement: Footer
Every page rendered with the shared shell SHALL end with the footer of `home.html`, without the mockup bar, with its column titles as headings that keep the page's heading order:
- the logo and "Open science on UAP";
- The project: About, Method, How to verify a document, Roadmap, Support, Status;
- The work: Archive, Work, Docs, Rankings, Benchmark, Analytics;
- Elsewhere: GitHub, X;
- Contact: the contact address, Removal requests, Terms, Privacy, Cookie choices;
- the small print "Scans as released by their holders. Text and translations are open."

Terms SHALL link to `/terms`, Privacy to `/terms#privacy` and Cookie choices to `/terms#cookie-choices`; the other links keep the targets of `design.md` D-11 of `add-design-system`.

#### Scenario: The footer matches the approved mockup
- **WHEN** a page built with the shell is rendered
- **THEN** the footer shows the four columns and the small print as listed, and no "Mockup" bar

#### Scenario: Footer links reach the agreed paths and About anchors
- **WHEN** the signed-out shell is rendered
- **THEN** the footer links Roadmap to `/roadmap`, Docs to `/docs`, Support to `/support`, Terms to `/terms`, Privacy to `/terms#privacy`, Cookie choices to `/terms#cookie-choices`, Method to `/about#method` and How to verify a document to `/about#verify`, and keeps every other footer link and the small print
- **AND** `/about` contains elements with `id="method"` and `id="verify"`, and `/terms` contains elements with `id="privacy"` and `id="cookie-choices"`

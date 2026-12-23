## ADDED Requirements

### Requirement: Static pages in the shell
The Worker SHALL serve `GET /roadmap`, `/docs`, `/about`, `/terms` and `/status` as HTML rendered with the shared shell, passing the theme from the `theme` cookie, the menu label of the page where the main menu has one (Roadmap, Docs, About), and the signed-in person's handle and points, without any database lookup beyond the session middleware's and the page's own reads. Each page SHALL set `Cache-Control: private, no-cache` unless the session middleware sets `private, no-store`. Its copy SHALL live in the page's JSX, SHALL show no invented figure, and SHALL link only to pages and anchors that exist or to the shell's agreed targets. Each page SHALL start its content with the same-origin versioned stylesheet `/assets/static-pages/v1/pages.css`, a page that needs a script SHALL load at most one same-origin versioned deferred script after it, and no page SHALL request anything from another origin on first render. Every page SHALL keep the performance budget of the site-shell capability.

#### Scenario: Each page renders readable HTML with the correct account and menu state
- **GIVEN** each of `/roadmap`, `/docs`, `/about`, `/terms` and `/status`
- **WHEN** it is requested signed out with the cookie `theme=dark`, and again with a valid session for `marta_r` holding 48,210 points this month
- **THEN** both replies are 200 HTML with one `h1`, `data-theme="dark"`, and `Cache-Control` containing `private`
- **AND** the signed-out header shows "Sign in" and the signed-in header shows "@marta_r" and "48,210 pts"
- **AND** Roadmap, Docs and About mark their own main-menu link `aria-current="page"` and Terms and Status mark none
- **AND** the first element of `main` is a stylesheet link to `/assets/static-pages/v1/pages.css`
- **AND** every script, stylesheet, image and preload URL in the page resolves to the page's origin, and the page has the shell's inline script plus at most one deferred script under `/assets/static-pages/v1/`

### Requirement: Roadmap
`/roadmap` SHALL show "What we are building toward" with the film using the plan settings, "Support this" as text and not a link while `/support` is not served, and the three future tools drawn inline with the ids `vp-timeline`, `vp-map` and `vp-search`, each labelled as a future tool. It SHALL show sticky links Now (`#now`), Next (`#next`) and Later (`#later`) above sections with those ids, each holding the areas "The record and the site", "Documents" and "Science" in that order, so that the links work without JavaScript. Its items SHALL come from one ordered list in the page source; each planned item SHALL name what it needs before it can open; no item SHALL carry a date; an area with no item in a stage SHALL say so in plain words. An item tied to a registry project SHALL be shown under Now labelled "Open" or "Paused" when the project's `state` is `open` or `paused`, read by primary key in one query; otherwise it SHALL stay in its listed stage labelled "Planned" (Next) or "Later"; when the read fails, those items SHALL be labelled "State unavailable".

#### Scenario: Roadmap distinguishes planned, open, paused and unavailable
- **GIVEN** the roadmap list, whose Brazil item is tied to `br-an`
- **WHEN** `br-an` is `open` and `/roadmap` is requested
- **THEN** the Brazil item appears inside `#now` labelled "Open"
- **AND** an item with no project appears in `#next` labelled "Planned" with its need, and the Algorand stamp appears in `#later` labelled "Later"
- **AND** when `br-an` is `paused`, the Brazil item appears inside `#now` labelled "Paused"
- **AND** when `br-an` is `approved` or has no row, the Brazil item appears in `#next` labelled "Planned"
- **AND** when the `projects` read throws, the page is 200 and the Brazil item shows "State unavailable" and neither "Open" nor "Planned"
- **AND** the page contains `id="vp-timeline"`, `id="vp-map"` and `id="vp-search"`, links to each from the Later section, and inside `main` the text "Support this" is not inside a link and no link targets `/support`
- **AND** the Science area of `#now` says "Nothing open yet."

### Requirement: Docs
`/docs` SHALL offer the choice "I am a person" (a link to `#start`) and "I am an agent" (a link to `/agents.txt`), the selectable line `Read {origin}/agents.txt and follow it.` built from the request's origin with a Copy button, three Start cards, a contents rail and one example labelled as an example. It SHALL describe only what the served `agents.txt` states: the project filter, the lease and its keeping, one job at a time, sending every page once and the first receipts on a retry, the return reasons including `boundary`, and cutting jobs for project agents. It SHALL say that the first reading is hidden until the second arrives, that pages held for rights are not offered for reading or counted in totals, and that a cutting job lists them by position only. It SHALL label second readings, settling, translation, tagging, science checks and contests "Planned" until each opens, and SHALL show no tag, contest kit, entry rule, closing time, sample rate, hidden-test odds or model ranking. It SHALL NOT render the contract's text or a "Copy all" control.

#### Scenario: Docs links to the current-origin contract
- **WHEN** `https://docs.example.test/docs` is requested
- **THEN** the page has a link to `/agents.txt` labelled "I am an agent" and a link to `#start` labelled "I am a person", and an element with `id="start"`
- **AND** a read-only input holds exactly `Read https://docs.example.test/agents.txt and follow it.`
- **AND** the page mentions `boundary` and `out_of_time`, says the first reading is hidden until the second arrives, labels how work is checked, translation and contests "Planned", and contains neither "Copy all" nor the text "Version: 4"

### Requirement: About
`/about` SHALL contain "What this is", "The question", the method with `id="method"`, verification with `id="verify"`, what the project does not claim, private names and third-party material with the removal rule, credits, the founder paragraph and contact. Each method step that is not built SHALL be labelled "Planned". It SHALL state the licences: CC BY 4.0 on rights the project holds with a possible later CC0 for records and tags, holders' terms kept, Apache 2.0 with sign-off for code, and the name and logo reserved. The illustrated example SHALL be labelled as not a real document. "Neither" SHALL be described as letting the same person correct the line. The page SHALL explain citing by holder file, page and line, and how to compare released readings, rebuild the settled text, match file fingerprints to the nightly list and verify its OpenTimestamps proof, without commands or block heights until verification checks exist. It SHALL quote "Still Alone has no company of its own; gifts are received by the founder's company in Brazil and spent only on the project." exactly, show no company count, and give the project address with the subjects "Verification failed" and "Removal request".

#### Scenario: About labels its example and links to available evidence
- **WHEN** `/about` is requested
- **THEN** the page has elements with `id="method"` and `id="verify"` and the text "Illustrated example. Not a real document."
- **AND** it contains decision 194's sentence exactly and not "There is no company behind the project"
- **AND** every same-origin link on the page targets a path the Worker answers 200, an anchor on the page, or a target of the shell's agreed paths, and every other link is the project address, GitHub or X
- **AND** the page contains no `$ `-prefixed command and no Bitcoin block number
- **AND** it says "Neither" lets the same person correct the line, labels the second reading, settling, translation and stamping steps "Planned", names the comparison of released readings, the rebuilt settled text, the fingerprints matched to the nightly list and the OpenTimestamps proof, says copies may persist after a removal, names CC BY 4.0 and Apache 2.0, and gives the subjects "Verification failed" and "Removal request"

#### Scenario: About draws how a sighting becomes a file
- **WHEN** `/about` is requested
- **THEN** right after "What this is" it shows six same-origin drawings captioned Seen, Checked, Typed, Stamped, Boxed and Read, hidden from assistive technology with their captions as text

### Requirement: Terms page and launch check
`/terms` SHALL render the same `Terms` component that sign-up renders, unchanged and with its version, and SHALL place any draft label outside it. A GET SHALL record no acceptance and add no query of its own. A draft is Terms whose visible text, inside the section headed "Terms, version", contains a bracketed placeholder; while the Terms are a draft, the page SHALL show "Draft for staging. These Terms are not in force; a lawyer reviews them before launch." A launch check SHALL report every bracketed placeholder in the visible Terms text of `/terms` and of the sign-up form, and a missing Terms section as a failure, and production promotion SHALL wait until it reports none on both. The Terms version SHALL change only in the commit that changes the accepted wording.

#### Scenario: The launch check rejects draft Terms on either surface
- **GIVEN** the current Terms, which contain `[Company legal name]`
- **WHEN** the launch check reads `/terms` and the sign-up form of a pending sign-up
- **THEN** it reports `[Company legal name]` for each of the two surfaces, and both surfaces show the same version
- **AND** for a fixture Terms section without placeholders it reports nothing, and for a page without a Terms section it reports a failure
- **AND** `/terms` shows the draft label outside the `section` that holds the Terms

### Requirement: Privacy
The Terms page SHALL hold, outside the accepted Terms, a privacy section with `id="privacy"` that says: the email address is private and used today only for sign-in, and later also for account-deletion confirmations and gift receipts; the handle is public, and after deletion past Git commits keep it with a project no-reply address; each cookie the site sets, by name, purpose and lifetime (theme, session, email link, sign-up, GitHub sign-in, pairing); and that playing a film loads YouTube (Google) while the poster loads nothing from YouTube.

#### Scenario: Privacy explains current and later email uses, cookies and YouTube
- **WHEN** `/terms` is requested
- **THEN** a section with `id="privacy"` follows the Terms and is not inside them
- **AND** it names `theme`, `__Host-sa_session`, `__Host-sa_link`, `__Host-sa_signup`, `__Host-sa_oauth` and `__Host-sa_pair`, says the email is used today only to sign in, names deletion and receipts as later uses, says the handle is public, and says that playing a film loads YouTube (Google)

### Requirement: Film player
The film player SHALL take an id, a title, a poster and a caption and render, on the server, a keyboard-operable link to the film on YouTube holding the site's own poster with its width and height set and lazy loading, the visible title, the caption and the sentence "Playing loads YouTube (Google)." It SHALL refuse an id that is not 11 characters of letters, digits, `-` or `_`. On activation the page's script SHALL insert a titled `https://www.youtube-nocookie.com/embed/<id>` iframe in the same box, move focus to it and keep a fallback link to the film. Before activation, the page SHALL load nothing from YouTube or Google, including thumbnails and connection hints. Roadmap SHALL use the plan settings: id `qvFXCYx2BhQ`, title "The plan", the poster `/assets/static-pages/v1/plan-poster.webp` (1280 × 720) and the caption "The plan · about 2½ min".

#### Scenario: The film has a watch link and loads only local resources before Play
- **WHEN** `/roadmap` is requested
- **THEN** the film is an `a` element with `href="https://www.youtube.com/watch?v=qvFXCYx2BhQ"` containing an `img` with `src="/assets/static-pages/v1/plan-poster.webp"`, `width="1280"`, `height="720"` and `loading="lazy"`
- **AND** the HTML contains no `iframe`, no `youtube-nocookie.com` resource, no `ytimg.com` URL, and no `preconnect` or `dns-prefetch` link
- **AND** the deferred script under `/assets/static-pages/v1/` contains `youtube-nocookie.com/embed/`, `title` and `focus`
- **AND** rendering the player with the id `bad id` throws

### Requirement: Status
`/status` SHALL link to `/health` for the Worker's environment. It SHALL read the shared totals only through `readTotals` and the totals job's row in `job_runs` by primary key, never its note. When totals are published it SHALL show "Totals last published" with `as_of` in UTC and "Finished documents", a published zero as `0` and a missing value as blank; without a publication it SHALL show "No totals available" and no values. It SHALL mark the totals stale when `as_of` is older than one constant, five minutes by default, and SHALL report a failed last run even when an older publication is shown. It SHALL show no uptime figure.

#### Scenario: Status distinguishes measured zero, absent data, stale totals and a failed run
- **GIVEN** no totals row
- **WHEN** `/status` is requested
- **THEN** it shows "No totals available" and no total, and links to `/health`
- **AND GIVEN** a totals row published 60 seconds ago with `documents_finished` 0, and a totals run with outcome `ok`
- **THEN** it shows "Totals last published" with that time in UTC and the live dot, "Finished documents" with the value `0`, and no stale or failure notice
- **AND GIVEN** a totals row without `documents_finished`
- **THEN** "Finished documents" has a blank value and not `0`
- **AND GIVEN** the same row published 301 seconds ago
- **THEN** it shows "These totals are more than five minutes old." and no live dot
- **AND GIVEN** a totals run with outcome `failed` and a note `secret detail`
- **THEN** it shows "The last totals run failed at" with the attempt time in UTC, still shows the older publication, and does not contain `secret detail`
- **AND GIVEN** a `job_runs` read that throws
- **THEN** the page is 200 and says "Last run: not available"

### Requirement: Error pages
For any path other than the machine paths (`/desk` and `/agents` and their subpaths, `/agents.txt`, `/health` and `/assets/`), a missing route SHALL answer 404 with the page "Page not found" in the shell, offering Home and Status, and an unhandled error that is not an HTTP exception SHALL answer 500 with the page "Something went wrong" in the shell, with plain retry advice and Home and Status. Neither page SHALL make a session or database lookup of its own, echo the path, query or exception, or carry an easter egg while Open Question 4 stands at (b). Both SHALL send `Cache-Control: no-store` and `Referrer-Policy: no-referrer` and no header or cookie queued by the failed handler, staging SHALL keep `X-Robots-Tag: noindex, nofollow` on both, and the error log SHALL carry only the error's name, never its message, path or query. Machine paths SHALL keep Hono's plain `404 Not Found` and `Internal Server Error` replies, an HTTP exception SHALL keep its own response, and the health, agent, desk, Home and gallery replies SHALL keep their contracts.

#### Scenario: Missing pages return the agreed 404 and staging noindex
- **WHEN** `/no-such-page?token=abc` is requested on staging, signed out and then with a valid session
- **THEN** both replies are 404 HTML in the shell titled "Page not found · Still Alone", with links to `/` and `/status`, `Cache-Control` containing `no-store` and `X-Robots-Tag: noindex, nofollow`
- **AND** neither contains `no-such-page` or `abc`, and the signed-in one shows the person's handle
- **AND** `/agents/no-such-call` answers 404 with the text body `404 Not Found`, and `/desk/no-such-call` keeps the desk's own JSON reply

#### Scenario: A session lookup failure returns a plain 500 and staging noindex
- **GIVEN** a request to `/about` with a session cookie, and a database whose session query throws `D1 broke`
- **WHEN** the request is handled on staging
- **THEN** the reply is 500 HTML in the shell titled "Something went wrong · Still Alone" with the signed-out header, links to `/` and `/status`, `Cache-Control` containing `no-store`, `Referrer-Policy: no-referrer` and `X-Robots-Tag: noindex, nofollow`
- **AND** neither the body nor the console output contains `D1 broke` or the cookie value
- **AND** the same failure on `POST /desk/ask` answers 500 with the text body `Internal Server Error`

#### Scenario: Health, agent replies, Home and the production gallery keep their contracts
- **WHEN** `/health`, `/agents.txt`, `/` and, in production, `/_gallery` are requested
- **THEN** `/health` is 200 JSON with the environment, `/agents.txt` is 200 plain text starting "Still Alone agent instructions", `/` is 200 with "Still Alone is being built.", and the production `/_gallery` is 404
- **AND** `POST /desk/ask` without a key keeps the status and JSON body it had before this change, and a route that throws an `HTTPException` with status 403 still answers 403 with its own body

### Requirement: Gallery specimens
The staging gallery SHALL show a row 25 section with the film player using the plan settings and the 404 and 500 page bodies, without their `h1`, under the gallery's own headings, in both themes, loading the row 25 stylesheet and script like a page.

#### Scenario: Both gallery themes render and the shell meets its script budget
- **WHEN** `/_gallery?theme=light` and `/_gallery?theme=dark` are requested on staging
- **THEN** each is 200 with the matching `data-theme`, a film link to `qvFXCYx2BhQ`, and the headings "404 page" and "500 page"
- **AND** each has one `h1`, exactly one inline script of at most 1,024 UTF-8 bytes, and a deferred script at `/assets/static-pages/v1/pages.js`, and every other script is same-origin and deferred

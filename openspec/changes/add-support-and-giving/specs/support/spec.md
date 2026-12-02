## ADDED Requirements

### Requirement: Support page
The site SHALL serve `GET /support` in the shell with the menu item "Support" marked current, to anyone, in this order: the first screen with the heading "Help build the three tools this subject has never had: one timeline, one map, one search."; "What we are building" with the timeline, the map of connections and the full search drawn as server-rendered SVG and each labelled a future tool; "Why keep looking?" with the film "The plan", a "Support this" link to Give money, and the line "0 aliens confirmed. We publish that too."; Give money; Bring us the missing file (Documents, Archivists, Translators and Scientists with data; the checks of provenance and rights; no classified material or private details never released); Give time; What money never buys (no influence on results, no early access to data, no place in the rankings, no order on this page); Supporters. Drawn pages and results SHALL be labelled as illustrations and SHALL carry no archive reference, date or result presented as real. The page SHALL quote "Still Alone has no company of its own; gifts are received by the founder's company in Brazil and spent only on the project." exactly.

#### Scenario: The page answers in order
- **WHEN** `/support` is requested, signed in or not
- **THEN** the response is 200, "Support" carries `aria-current="page"`, the sections appear in the order above, and the four groups, the checks, the exclusions and the four things money never buys are present
- **AND** a visitor's response carries `Cache-Control: private, no-cache` and a signed-in person's `private, no-store`
- **AND** the film link targets `https://www.youtube.com/watch?v=qvFXCYx2BhQ` and no element loads anything from YouTube before Play

#### Scenario: The page reads without JavaScript
- **WHEN** `/support` loads with JavaScript disabled at 390 px and 1440 px
- **THEN** every section is visible, both tab groups can be switched, and every same-origin link inside `main` answers 200 or is an in-page anchor

### Requirement: Giving rails and placeholders
Every payment destination SHALL come from one file of entries per environment, each initialised to `UNSET` and marked `PLACEHOLDER — UNSET`: the one-off Stripe Payment Link, the three monthly Stripe Payment Links (5, 20, 100), the Stripe customer portal link, the Patreon link and one address for each of BTC, ETH, SOL, ALGO, SUI, ADA, XMR and ZEC. A set entry SHALL carry what Fred verified it to be: environment; for monthly links amount, currency and frequency; for addresses the network, and for ZEC the receiver type. The page SHALL print amount, currency and period from the entry itself. The change SHALL NOT write any real or sample link, key, price id, product id, account id or address. An entry that is `UNSET`, empty, for the other environment, missing a verified field, not an `https:` URL (links) or containing white space (addresses) SHALL make only its own choice read "Not available yet" with no button, link, address or QR code; the other choices SHALL keep working. Staging and production SHALL NOT share a value. No request parameter SHALL choose a destination. The page SHALL load no Stripe or Patreon script and SHALL hold no secret.

#### Scenario: Every rail unset
- **GIVEN** every value is `UNSET`
- **WHEN** `/support` is requested
- **THEN** the one-off choice, each monthly preset, "Manage my monthly gift", the Patreon link and all eight crypto rows read "Not available yet"
- **AND** the page has no link to a payment provider, no QR code, and no crypto row shows an address

#### Scenario: One rail set
- **GIVEN** a test configuration for the running environment with only the monthly 20 entry set (a test URL on an example domain, amount 20, currency EUR, monthly)
- **WHEN** `/support` is requested
- **THEN** the monthly 20 preset links to that URL and reads "20 EUR a month"
- **AND** every other choice reads "Not available yet"

#### Scenario: Wrong environment or missing field
- **GIVEN** a test configuration whose monthly 5 entry is set for the other environment and whose monthly 100 entry has no currency
- **WHEN** `/support` is requested
- **THEN** both presets read "Not available yet" and a correctly set monthly 20 still works

#### Scenario: A malformed value is refused
- **GIVEN** a test configuration whose one-off link is `http://` instead of `https://` and whose ETH value contains a space
- **WHEN** `/support` is requested
- **THEN** both choices read "Not available yet"

#### Scenario: No third party on first render
- **WHEN** the HTML of `/support` is inspected
- **THEN** every `script` with a `src`, and every `link`, `img`, `source` and `iframe` element, points to the same origin
- **AND** the scripts are the shell's inline script and the one deferred `pages.js`

### Requirement: Crypto rows
The crypto section SHALL list BTC, ETH, SOL, ALGO, SUI, ADA, XMR and ZEC in that order. A ready row SHALL show the network's name and ticker, the address as selectable monospace text, a QR code drawn on the server as inline SVG from the same value as the text, and one line "Send only <coin> on the <network> network.". The section SHALL say that crypto gifts are one-off and cannot be refunded and that most of these networks show every gift publicly. The ZEC row SHALL be ready only when its entry says the receiver is shielded.

#### Scenario: The encoder round-trips
- **WHEN** the QR wrapper encodes an inert sentence and the test decodes it
- **THEN** the decoded text equals the sentence

#### Scenario: A ready row draws its QR from its own text
- **GIVEN** a test configuration with the BTC entry set to an inert test string
- **WHEN** `/support` is requested
- **THEN** the BTC row's QR decodes to the text the row shows, with "Send only BTC on the Bitcoin network."

### Requirement: Return after giving
`/support?gift=thanks` SHALL show a notice that thanks the visitor without asserting that a payment was made, says that Stripe emails a receipt if the payment went through, and points to "Manage my monthly gift", above Give money. The request SHALL write no payment, event, ledger or acknowledgement row, log nothing about the visitor and show no payer detail; any other value of `gift` SHALL be ignored. The page SHALL say beside the Stripe buttons that Stripe shows the result on its own page and that a donor unsure of the result should check for a receipt before trying again. The page SHALL NOT say "Nothing was charged".

#### Scenario: A forged return records nothing
- **WHEN** `/support?gift=thanks` is requested twice by a visitor who never paid
- **THEN** both responses show the same notice, which does not say a payment was made
- **AND** the counts of `events` and `ledger` rows are unchanged and no line is logged

### Requirement: Mail drafts for large gifts and records
"Underwrite a build" SHALL offer four links "Write to the founder about <subject>" (the timeline, the map, the search, one country's archive), each a `mailto:firstcontact@stillalone.org` link with the subject "Underwrite a build: <subject>" and a short body that names the subject again. "Tell us what you have" SHALL be a `mailto:` link to the same address with the subject "Records for Still Alone" and a body asking for the reference, the rights and a contact. No bank detail SHALL appear on the page.

#### Scenario: The chosen subject reaches the draft
- **WHEN** the "map" subject link is inspected
- **THEN** its `href` is a `mailto:` to the project address whose subject decodes to "Underwrite a build: map" and whose body names the map

### Requirement: Give time and the published total
Give time SHALL link "Connect an agent" to `/agent-setup` (row 06's page, behind sign-in) and SHALL show "Settle a line" with "Settling is not open yet." and no link until a settling route is served. It SHALL show the published `lines_waiting` total read through `readTotals` with its time in UTC; a published 0 SHALL show as 0 with its time, and a missing or failed read SHALL show "Not available right now", never 0.

#### Scenario: Zero and a gap differ
- **GIVEN** a published totals row with `lines_waiting` 0
- **WHEN** `/support` is requested
- **THEN** Give time shows 0 lines waiting with the totals' time
- **AND** when the totals read fails, Give time shows "Not available right now" and no number

### Requirement: Supporters list
The supporters list SHALL come from one reviewed file in the repository, compiled into the Worker, rendered in file order (order of arrival): the date, the name the supporter asked to be listed under or "anonymous" ("anonymous · crypto" for an unnamed crypto gift), and how they helped (money, documents, knowledge or time). A supporter who asked not to be listed SHALL have no row. It SHALL show no amount, email, payment reference, customer id or handle, and no ranking. An empty file SHALL show "No supporters listed yet." The page SHALL offer the project email for being listed, changing or removing a line, for every kind of help, and SHALL say that listed names are kept in the project's public history.

#### Scenario: Empty at first
- **WHEN** `/support` is requested with the file as this change ships it
- **THEN** the Supporters section reads "No supporters listed yet."

#### Scenario: Order and anonymity
- **GIVEN** a test list with a named money gift, an unnamed crypto gift and a named documents contribution, on two dates
- **WHEN** `/support` is requested
- **THEN** the rows appear in file order and the crypto row reads "anonymous · crypto"

### Requirement: Money handling reviewed alone
The rails file and its checks, the rendering of every rail, the return notice, the QR wrapper, the supporters list, the mail drafts and their passing tests SHALL be built in their own commit and reviewed by a reviewer other than their writer before the rest of the page; findings, fixes and Fred's acceptance SHALL be recorded in the pull request. No rail SHALL be enabled by this change; a rail is enabled by a pull request that sets its entry, with Fred's recorded acceptance.

#### Scenario: The money commit stands alone
- **WHEN** the build's commits are listed
- **THEN** one commit contains the rails file, the rail rendering, the return notice, the QR wrapper, the supporters list, the mail drafts and their tests, and no page layout or drawing

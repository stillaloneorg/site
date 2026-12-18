## ADDED Requirements

### Requirement: Support page
The site SHALL serve `GET /support` in the shell with the menu item "Support" marked current, to anyone, in this order: the first screen with the heading "Help build the three tools this subject has never had: one timeline, one map, one search."; "What we are building" with the timeline, the map of connections and the full search drawn as server-rendered SVG and each labelled a future tool; "Why keep looking?" with the film "The plan", a "Support this" link to Give money, and the line "0 aliens confirmed. We publish that too."; Give money (`id="give"`); Bring us the missing file (`id="missing"`; Documents, Archivists, Translators and Scientists with data; the checks of provenance and rights; no classified material or private details never released); Give time (`id="time"`); What money never buys (no influence on results, no early access to data, no place in the rankings, no order on this page); Supporters. Drawn pages and results SHALL be labelled as illustrations and SHALL carry no archive reference, date or result presented as real. Until the catalogue (row 16) can be cited, the page SHALL show no catalogue figure and no gap list. The page SHALL quote "Still Alone has no company of its own; gifts are received by the founder's company in Brazil and spent only on the project." exactly. No colour literal SHALL appear in the rendered HTML, including inline SVG `fill`, `stroke` and `style`. The page SHALL name no tier and no price of Patreon or Buy Me a Coffee.

#### Scenario: The page answers in order
- **WHEN** `/support` is requested, signed in or not
- **THEN** the response is 200, "Support" carries `aria-current="page"`, the sections appear in the order above, and the four groups, the checks, the exclusions and the four things money never buys are present
- **AND** a visitor's response carries `Cache-Control: private, no-cache` and a signed-in person's `private, no-store`
- **AND** the film link targets `https://www.youtube.com/watch?v=qvFXCYx2BhQ` and no element loads anything from YouTube before Play
- **AND** no `fill`, `stroke` or `style` attribute in the HTML holds a colour literal
- **AND** the page shows no count of collections or countries and no gap list

#### Scenario: The page reads without JavaScript
- **WHEN** `/support` loads with JavaScript disabled at 390 px and 1440 px
- **THEN** every section is visible, every tab group shown can be switched, and every same-origin link inside `main` answers 200 or is an in-page anchor

### Requirement: Giving rails and placeholders
Every payment destination SHALL come from one file of entries per environment (`staging`, `production`), the Worker using the block named by `ENVIRONMENT`. Each entry SHALL be initialised to `UNSET` and marked `PLACEHOLDER — UNSET`: the one-off Stripe Payment Link, the Patreon link, the Buy Me a Coffee link and one address for each of the nine coin-and-network entries of the Crypto rows requirement. A set entry SHALL carry what Fred verified it to be: for the Stripe link, that the donor types the amount; for an address, that it receives that entry's coin and the stablecoins its row lists on that entry's network, which for ALGO includes that the address has opted in to the USDC asset and for ZEC that the address has no transparent receiver. The Patreon and Buy Me a Coffee entries of the staging block SHALL stay `UNSET`. The build SHALL NOT write into the code or tests any real or real-looking provider link, key, price id, product id, account id or address, and as shipped every entry of both blocks SHALL be `UNSET`; tests SHALL use inert values on example domains. The same file SHALL hold the allowed hosts of each provider, shipped as `patreon.com` and `www.patreon.com` for Patreon, `buymeacoffee.com` for Buy Me a Coffee and none for Stripe. A link SHALL parse as a URL with the `https:` scheme, no user name or password, no port, and a host name equal in full to one of its own provider's hosts; this host rule SHALL apply to the Stripe, Patreon and Buy Me a Coffee links only. An address SHALL be ASCII letters and digits only, at most 256 characters, and a ZEC address SHALL start with `zs1` or `u1`. An entry that is `UNSET`, empty, missing a verified field or refused by these checks SHALL be hidden with its choice; the other choices SHALL keep working. The provider tabs SHALL show only the ready providers, one ready provider SHALL show without tabs, and when no money choice is ready Give money SHALL read "Giving is not open yet." Every set entry in the shipped file SHALL pass the checks, and no set value SHALL appear in both environments' blocks. No request parameter SHALL choose a destination, amount or currency. The page SHALL load no Stripe, Patreon or Buy Me a Coffee script and SHALL hold no secret.

#### Scenario: Every rail unset
- **GIVEN** the rails file as this change ships it
- **WHEN** `/support` is requested
- **THEN** Give money reads "Giving is not open yet." and shows no payment choice, no tab and no crypto section
- **AND** inside `main` the page has no off-origin link except the film's watch link and `mailto:` links

#### Scenario: One rail set
- **GIVEN** the Give money render function called with rails where only the Buy Me a Coffee entry is set to a URL on its example host
- **WHEN** it is rendered
- **THEN** "Open our Buy Me a Coffee page" links to that URL, shown without the provider tabs
- **AND** the Stripe and Patreon choices and the crypto section are absent

#### Scenario: Two providers set
- **GIVEN** the Give money render function called with rails where the Stripe and Patreon entries are set on their example hosts
- **WHEN** it is rendered
- **THEN** the tabs read "Stripe" and "Patreon" and no Buy Me a Coffee tab is shown
- **AND** the Stripe side reads "Card payments by Stripe. For a monthly gift, use Patreon."

#### Scenario: A missing field or malformed value is refused
- **GIVEN** the Give money render function called with rails whose Stripe link has no verified field, whose Patreon link is `http://` or carries a user name, whose Buy Me a Coffee link is on the Patreon host, whose ETH value contains a space and whose ZEC value starts with `t1`, with a correct BTC entry
- **WHEN** it is rendered
- **THEN** only the BTC row is shown

#### Scenario: A look-alike host is refused
- **GIVEN** the Give money render function called with allowed Patreon hosts `give.example` and `www.give.example`, and a Patreon link on `give.example.net`, then on `xgive.example`, then on `give.example:8443`
- **WHEN** it is rendered
- **THEN** no Patreon choice is shown in any of the three cases
- **AND** with the link on `www.give.example` the Patreon choice is shown

#### Scenario: The shipped file is consistent
- **WHEN** the rails file is checked by the test suite
- **THEN** every entry of both blocks is `UNSET` (the rails pull request that sets an entry changes this expectation), every set entry passes the checks, the staging block's Patreon and Buy Me a Coffee entries are `UNSET`, and no set value appears in both the staging and the production block

#### Scenario: No third party on first render
- **WHEN** the HTML of `/support` is inspected
- **THEN** with both measurement IDs empty, as in staging and production, every `script` with a `src`, and every `link`, `img`, `source` and `iframe` element, points to the same origin
- **AND** the page's own scripts are the shell's inline script and the one deferred `pages.js`

### Requirement: Provider choices
The Stripe choice SHALL be one button "Give once" to the Stripe link, with no amount, currency or period printed by the site, followed by "Card payments by Stripe." and, naming only the ready ones, "For a monthly gift, use Patreon or Buy Me a Coffee.", "For a monthly gift, use Patreon." or "For a monthly gift, use Buy Me a Coffee.", or nothing when neither is ready. The Patreon choice SHALL read "Already on Patreon? Give there, monthly or yearly. The tiers and what each one gives are on Patreon; what Still Alone publishes stays public for everyone." with the button "Open our Patreon" and the note "Opens patreon.com in a new tab." The Buy Me a Coffee choice SHALL read "Already on Buy Me a Coffee? Give there, once or as a membership. The levels and what each one gives are on Buy Me a Coffee; what Still Alone publishes stays public for everyone." with the button "Open our Buy Me a Coffee page" and the note "Opens buymeacoffee.com in a new tab." The provider tabs SHALL be "Stripe", "Patreon" and "Buy Me a Coffee" in that order, as native radio inputs that switch without JavaScript.

#### Scenario: All three ready
- **GIVEN** the Give money render function called with the Stripe, Patreon and Buy Me a Coffee entries set on their example hosts
- **WHEN** it is rendered, and when that fixture is opened in a browser with JavaScript disabled
- **THEN** the tabs read "Stripe", "Patreon", "Buy Me a Coffee", each can be selected by keyboard, and each panel shows its button and words above
- **AND** no "Monthly" switch, amount preset or customer portal link appears

### Requirement: Crypto rows
The crypto section SHALL list the ready rows among these nine entries, each one coin on one network, in this order: BTC on Bitcoin, ETH on Ethereum, SOL on Solana, ALGO on Algorand, SUI on Sui, ADA on Cardano, NIGHT on Cardano (named "Midnight"), XMR on Monero and ZEC on Zcash. Every ready row SHALL show the coin's name and ticker, the address as selectable monospace text, and the line "Send only <coins> on <network words>.", where <coins> is the row's coin followed by the stablecoins it also accepts ("ETH, USDC or USDT", "ALGO or USDC") and the network words are "Ethereum mainnet, not a layer-2 network" for Ethereum and "the <network> network" for every other network. The ETH and SOL rows SHALL also accept USDC and USDT, and the ALGO and SUI rows USDC, on the same address, with no row of their own; such a row SHALL add, in the same note style, "Also accepts <stablecoins>." ("Also accepts USDC and USDT.", "Also accepts USDC.") with one small single-colour mark per stablecoin, labelled "USDC" or "USDT". Every ready row SHALL show its network's single-colour mark from `public/assets/support/marks/v3/networks.svg` (Simple Icons path data, and the project's own filled mark for Midnight), hidden from assistive technology beside the coin's name. The section SHALL stay closed by default; its summary SHALL read "Or send crypto" over one mark per network with a ready address, in the list's order, NIGHT counting as Cardano and showing Cardano's mark, grouped as one image labelled "<networks>: N networks" ("Cardano: 1 network"), with no visible count (Fred CR1a, decision 413). An ALGO entry SHALL be hidden unless it records that the address has opted in to the USDC asset. The section SHALL say that crypto gifts are one-off and cannot be refunded and that most of these networks show every gift publicly. A ZEC entry whose address does not start with `zs1` or `u1`, which covers every transparent address, SHALL be refused; whether a unified address holds a transparent receiver is Fred's check before he sets it. QR codes are not part of this change.

#### Scenario: A ready row shows its own text
- **GIVEN** the Give money render function called with rails where only the BTC entry is set to an inert test string of letters and digits
- **WHEN** it is rendered
- **THEN** the crypto section shows one row, BTC, with that string and "Send only BTC on the Bitcoin network."

#### Scenario: Stablecoins ride on their network's native row
- **GIVEN** the Give money render function called with rails where only the ETH entry and the ALGO entry, recorded as opted in to USDC, are set to inert test strings
- **WHEN** it is rendered
- **THEN** the crypto section shows two rows, reading "Send only ETH, USDC or USDT on Ethereum mainnet, not a layer-2 network." with "Also accepts USDC and USDT." and marks labelled "USDC" and "USDT", and "Send only ALGO or USDC on the Algorand network." with "Also accepts USDC." and one mark labelled "USDC"

### Requirement: Return after giving
`/support?gift=thanks` SHALL show above Give money the notice "Thank you. If you are not sure your payment went through, write to firstcontact@stillalone.org before trying again.", which asserts no payment. The page SHALL NOT state that Stripe sends a receipt until Fred has confirmed it in his account. The confirmation address SHALL carry no session or payer reference. The request SHALL write no payment, event, ledger or acknowledgement row, the Worker SHALL log nothing about the visitor, and the page SHALL show no payer detail; row 33's measurement applies as on every page; any other value of `gift` SHALL be ignored. The page SHALL say beside the Stripe choice "If you are not sure a payment went through, write to firstcontact@stillalone.org before trying again." The page SHALL NOT say "Nothing was charged".

#### Scenario: A forged return records nothing
- **WHEN** `/support?gift=thanks` is requested twice by a visitor who never paid
- **THEN** both responses show the same notice, which does not say a payment was made or a receipt was sent
- **AND** the counts of `events` and `ledger` rows are unchanged and the Worker logs no line

### Requirement: Mail drafts for large gifts and records
"Underwrite a build" SHALL open in place under the id `underwrite` and offer four links "Write to the founder about <subject>" for the subjects "the timeline", "the map", "the search" and "one country's archive", each a `mailto:firstcontact@stillalone.org` link with the subject "Underwrite a build: <subject>" and a short body that names the subject again. "Tell us what you have" SHALL be a `mailto:` link to the same address with the subject "Records for Still Alone" and a body asking for the reference, the rights and a contact. No bank detail SHALL appear on the page.

#### Scenario: The chosen subject reaches the draft
- **WHEN** the link for "the map" is inspected
- **THEN** its `href` is a `mailto:` to the project address whose subject decodes to "Underwrite a build: the map" and whose body names the map

### Requirement: Give time and the published totals
Give time SHALL link "Connect an agent" to `/agent-setup` (row 06's page, behind sign-in) with the published `agents_24h` as "N agents in the last 24 h", and "Settle a line" to `/practice` with the published `lines_waiting` as "N lines waiting for a person" ("1 agent", "1 line" at one). Both SHALL come from one `readTotals` read and carry its time in UTC; a published 0 SHALL show as 0 with its time, and a missing or failed read SHALL show "Not available right now", never 0.

#### Scenario: Zero and a gap differ
- **GIVEN** a published totals row with `lines_waiting` 0 and `agents_24h` 0
- **WHEN** `/support` is requested
- **THEN** Give time shows "0 lines waiting for a person" and "0 agents in the last 24 h" with the totals' time
- **AND** when the totals read fails, Give time shows "Not available right now" in both places and no number

### Requirement: Supporters list
The supporters list SHALL come from one reviewed file in the repository, compiled into the Worker, rendered in file order (order of arrival): the date, the name the supporter asked to be listed under or "anonymous" ("anonymous · crypto" for an unnamed crypto gift), and how they helped (money, documents, knowledge or time). A supporter who asked not to be listed SHALL have no row. It SHALL show no amount, tier, platform, email, payment reference, customer id or handle, and no ranking. An empty file SHALL show "No supporters listed yet." The page SHALL offer the project email for being listed, changing or removing a line, for every kind of help, and SHALL say that listed names are kept in the project's public history.

#### Scenario: Empty at first
- **WHEN** `/support` is requested with the file as this change ships it
- **THEN** the Supporters section reads "No supporters listed yet."

#### Scenario: Order and anonymity
- **GIVEN** the supporters render function called with a list of a named money gift, an unnamed crypto gift and a named documents contribution, on two dates
- **WHEN** the page is rendered
- **THEN** the rows appear in file order, the crypto row reads "anonymous · crypto", and no amount, tier, email or reference appears

### Requirement: Home's Support block
Home's Support block SHALL show the heading "Support", the line "Paid for by its founder and by donations. No advertising, nothing for sale.", the buttons "Donate" to `/support#give` and "Become a sponsor" to `/support#underwrite`, and the three latest rows of the supporters list, oldest of the three first, each the name (or "anonymous") and its date; with an empty list it SHALL show "No supporters listed yet." and no list. It SHALL read the same compiled list as `/support`.

#### Scenario: Home with no supporters
- **WHEN** `/` is requested with the supporters file as this change ships it
- **THEN** the Support block reads "Support Paid for by its founder and by donations. No advertising, nothing for sale. Donate Become a sponsor No supporters listed yet."
- **AND** "Donate" targets `/support#give` and "Become a sponsor" targets `/support#underwrite`

#### Scenario: Home shows the latest three
- **GIVEN** the Home render called with a supporters list of four rows
- **WHEN** Home is rendered
- **THEN** the block lists the last three rows, oldest of the three first, each with its name or "anonymous" and its date, and no amount, tier or platform

## Context

On `main` (3a633f1, merged into this branch on 2026-12-04; the first draft was written against 0a7a5d6): the shell's menu and footer link "Support" to `/support` (`src/design/shell.tsx:15`, `:23`, `:101`); `.github/FUNDING.yml` points the GitHub "Sponsor" button to `https://stillalone.org/support`; `/support` answers row 25's 404 page. Row 25 gives `staticPage` (`src/pages/page.tsx`: shell, theme, signed-in header, `private, no-cache`, `pages.css`, and optionally the one deferred script `/assets/static-pages/v1/pages.js`, which plays films and copies one line bound to `#line`), the `Film` player with `planFilm` (`src/design/film.tsx`: `qvFXCYx2BhQ`, "The plan · about 2½ min", local poster, nothing from YouTube before Play), and Roadmap's "Support this" as text (`src/pages/roadmap.tsx:126`; its spec forbids the link while `/support` is not served). `readTotals` (`src/desk/totals.ts:63`) reads the one published totals row with its `as_of` time and returns a gap (null) for a failed read; the row holds `lines_waiting` and `agents_24h` (agents that called in the last 24 hours), which Home labels "Agents in the last 24 h" (`src/home/page.tsx:422`). The `events` table accepts the kind `gift` (`migrations/0001_desk.sql:6`); nothing writes it. No giving table exists.

Landed since the first draft, and used here:

- Home and Work (row 23). Home's band "What comes next, and how to help" has a Support block that shows "Not available yet" and waits for this row (`src/home/page.tsx:467`; `add-home-and-work` design, "Support (Home) | 28"). Home's "Settle a line" goes to `/practice`. Work has no Support entry besides the shell's.
- `/review` (row 11) and `/practice` (row 23) are served; `/agent-setup` is row 06's page behind sign-in (`src/agents/routes.tsx:345`).
- The tokens are `public/assets/v4/tokens.css`.
- Row 33's middleware (`measurement` in `src/tracking/consent.tsx`) adds the consent notice and, once a visitor allows it, `/assets/tracking/v2/measure.js` to every page a person browses. It adds nothing while both measurement IDs are empty, as they are in staging and production.

Sources: `13-design/round2/support.html` and `spec-support.md` (option B "Follow one line", approved: decisions 158 and 166; Fred's round-2 note: heading from option A, smaller document drawing); `13-design/round3-row23/home-fold-a.html` (Home's Support block, lines 1535–1540, P162); `08-brainstorm/giving-provider/results.md` (Part 3 and its open questions); `08-brainstorm/giving-accounts/` (`status.md`, `drafts.md`, `patreon-brazil.md`, `setup-pack.md`: the owner's giving accounts, P239); `08-brainstorm/easter-eggs/list.md`; decisions 45, 154, 164, 170, 194, 197 and 199 in `08-brainstorm/decisions-2026-11-28.md`; P21, P78, P80, P91, P93, P123, P155, P184, P223 (SD10b), P239, P260 and P261 in `14-panel/decisoes.md`; `14-panel/INTEGRACAO.md` ("The plan" film); `12-plan/walkthrough/results.md` (R091 to R093, R095); `12-plan/data-inventory/` (E12, F-34, SUPP rows of `figures.md`). The prompt is `12-plan/28-prompt-add-support-and-giving.md`.

## Goals / Non-Goals

**Goals:** a Support page that is honest with every rail unset and every counter at zero; the smallest money surface (links out to the providers, no money code on the site); placeholders nobody can mistake for real values; a supporters list that only shows names people asked for; Home's Support block filled; the P21 budget.

**Non-Goals:** taking card data, creating Stripe objects, a Stripe secret, webhooks, a giving table, monthly giving on Stripe (answer 1), Pix, per-gift crypto addresses, tax receipts, budget figures, perks on this site, the platforms' tiers and prices on this site (answer 9), catalogue figures (answer 6), X Subscriptions and YouTube memberships (P239), a launch switch, an admin screen.

## Decisions

### D-1. Route, page and the one script

`GET /support` is registered in a `// row 28` block of `src/index.tsx` and rendered by `src/support/page.tsx` through row 25's `staticPage` with `current: "Support"` and `script: true`, so the page loads `pages.css` and the one deferred script `pages.js` for the film; `staticPage` has no stylesheet option, so the page links its own `public/assets/support/v1/support.css` from its content. Row 25's design-system delta allows one same-origin, versioned, deferred script per page; Support adds none. Row 33's middleware adds its notice and loader as on every page (Context).

Options weighed for Copy on crypto rows: (a) reuse `pages.js` unchanged, addresses as selectable text, no Copy button; (b) render in `Shell` directly with one Support script carrying film Play and per-row Copy; (c) a new versioned copy of `pages.js` with per-row Copy. Chosen: (a). Every address is unset at first, selectable text works everywhere, and the page stays at 0 added script bytes.

### D-2. Page order and copy

In the order of option B, with Fred's round-2 changes:

1. **First screen.** Heading "Help build the three tools this subject has never had: one timeline, one map, one search." Sub-line from the mockup. Buttons "Give to the archive" (to `#give`), "Bring us documents or data" (to `#missing`), link "Give time" (to `#time`). Beside it the drawn government page, smaller, labelled "Illustration": typed lines, a stamp, one underlined date, no archive reference presented as real.
2. **"What we are building."** One static SVG, server-rendered, that follows the underlined date into the Timeline, the Map of connections and the full search, each with its two sentences from `spec-support.md`, each labelled a future tool. No mock dates, references or search results presented as evidence. The mockup's client drawing and scroll script is not built.
3. **"Why keep looking?"** `<Film {...planFilm} />` with its notice and no-JS watch link, then a "Support this" link to `#give` (the film's call to action), and the line "0 aliens confirmed. We publish that too." (editorial copy, `spec-support.md`).
4. **Give money** (`id="give"`, D-3 to D-5), with "What gifts pay for": "Keeping online, for good, every scan and line of text the project may publish." (the mockup's line with the rights limit: scans keep their holders' terms, as About's licences say, and pages marked `text_use = 'held'` are not published) · "The project's own readers, for pages no volunteer's agent has taken after a day." · "Building the timeline, the map and the search." (the mockup's words; the project's readers are Fred's agents on his own subscriptions, decision 199; paid server readers come only after launch if waiting grows, `12-plan/plan-final.md`). Then decision 194 word for word: "Still Alone has no company of its own; gifts are received by the founder's company in Brazil and spent only on the project." (P239 confirms the company receives, Answers 1.) No tax claim, no cost per page.
5. **Bring us the missing file** (`id="missing"`): the four cards (Documents, Archivists, Translators, Scientists with data), "What happens next" in three steps, the line on classified and never-released private material, and "Tell us what you have" (D-8). The mockup's catalogue figures ("676 collections in 56 countries", the gap list's sizes, "+ 660 more") and its gap list are not built until the catalogue (row 16) can cite them (answer 6).
6. **Give time** (`id="time"`): "Connect an agent" to `/agent-setup`, with the published `agents_24h` as "N agents in the last 24 h" (Home's label for the same total; the mockup's "agents working now" is not a total anyone publishes); "Settle a line" to `/practice`, as Home's "Settle a line" does, with the published `lines_waiting` as "N lines waiting for a person" (the mockup's words). Both come from one `readTotals` read and carry its time with `utc()` from `src/pages/status.tsx`; 0 shows as 0 with its time ("1 agent", "1 line" at one); a missing or failed read shows "Not available right now", never 0.
7. **What money never buys**, boxed with the yellow rule: no influence on results · no early access to data · no place in the rankings · no order on this page.
8. **Supporters, in order of arrival** (D-7).

The three ways to help and optional naming follow decision 154; "What money never buys" follows option B (158, 166); supporters by date with no ranking follow decision 45.

### D-3. The placeholder file

`src/support/rails.ts` holds, per environment (`staging`, `production`), one entry per choice. Each entry starts as the exported constant `UNSET` and carries, on its own line, the comment `PLACEHOLDER — UNSET`. When Fred sets an entry, it holds the destination together with what he verified it to be:

| Choice | What Fred supplies and verifies |
| --- | --- |
| Give once (Stripe) | a one-off Stripe Payment Link and that the donor types the amount |
| Patreon | the project's Patreon page, where its tiers are (P239); at launch the page P223 SD10b names, `patreon.com/cw/stillaloneorg` (`https://www.patreon.com/cw/stillaloneorg` in the integrator's brief) |
| Buy Me a Coffee | the project's Buy Me a Coffee page, where its one-off gifts and memberships are (P239); at launch `buymeacoffee.com/stillaloneorg` (P223 SD10b) |
| Each of the nine addresses of D-6 | one receiving address, and that it receives that entry's coin, and the stablecoins its row lists, on that entry's network (for ALGO, that the address has opted in to the USDC asset; for ZEC, that the address has no transparent receiver) |

Monthly giving goes through Patreon and Buy Me a Coffee, which carry Fred's monthly tiers; Stripe takes one-off gifts only (answer 1). Patreon and Buy Me a Coffee have one public page each and no test mode, so only production's entries are ever set; staging's stay `UNSET`, which hides those tabs on staging and keeps the test below. Both pages go public on launch day with this page (P239): Fred sets production's entries in the launch rails pull request, not before.

The Worker picks the block for `ENVIRONMENT`. Staging and production never share a value (this row's rule, in the spirit of invariant 9, which names databases, buckets and repositories): a test fails if a set value appears in both blocks; whether a Stripe link is test or live mode is checked by Fred in the rails pull request, since the Worker cannot see it. Checks: a link parses with `URL`, has the `https:` scheme, no user name or password, and its own provider's host (below); an address is ASCII letters and digits only, at most 256 characters [estimated: room above the long address formats of these networks], and a ZEC address must start `zs1` (Sapling, shielded by its form) or `u1` (unified), so every transparent address (`t1…`, `t3…`, `tex1…`) is refused (answer 7). An entry that is `UNSET`, empty, refused by the checks, or lacking a field of the table is hidden with its choice; the other choices keep working. R093 asks to show only what is ready and hide the rest: the provider tabs show only the ready providers, one ready provider shows without tabs, and with no money choice ready Give money reads "Giving is not open yet." A test fails if any set entry in the shipped file fails the checks, so a bad value stops the rails pull request instead of hiding a choice silently. As this change ships it, the same test also asserts that every entry of both blocks is `UNSET`; Fred's rails pull request changes that expectation for the entries it sets. The site does not try to prove an address valid: Fred's verification in the rails pull request does (D-10); a unified ZEC address may hide a transparent receiver, which only his check can rule out. Hosts (answer 8): `rails.ts` also holds the allowed hosts of each provider, Patreon `patreon.com` and `www.patreon.com`, Buy Me a Coffee `buymeacoffee.com` (P223 SD10b names the addresses without `www`; Patreon serves both). The link's host name is compared whole with that list, with no port allowed, so a Patreon address in the Stripe entry and a look-alike such as `patreon.com.example.net` or `www-patreon.com` are refused like a malformed link. Stripe's host is empty until the pull request of Fred's first Stripe link writes it from that link as his dashboard shows it; until then a set Stripe entry fails the shipped-file test. The check takes the hosts with the entries, so tests pass example domains. The host rule covers these three links only: the film's link and the `mailto:` drafts are fixed in the code, and addresses have no host.

Rejected: Worker variables in `wrangler.jsonc` (a shared file; values set in the dashboard bypass review), a D1 table (nothing to query; the values are public text). None of these values is a secret: they are printed on the public page. Field names are the build's; the table above is the contract.

### D-4. The three providers

The provider tabs "Stripe | Patreon | Buy Me a Coffee" are native radio inputs with labels and CSS, so they work without JavaScript; with CSS off, all panels show. The mockup draws two tabs; the third follows P239.

- **Stripe:** one button "Give once" opens the Stripe-hosted Payment Link, where the donor types the amount, as the giving research recommends. The mockup's local amount field, currency select and presets, and its "One time | Monthly" switch, are not built (answers 1 and 4; the switch is a departure, recorded there): the amount is typed at Stripe, so the site validates nothing and holds no price id. Under the button: "Card payments by Stripe.", then, naming only the ready platforms, "For a monthly gift, use Patreon or Buy Me a Coffee.", "For a monthly gift, use Patreon." or "For a monthly gift, use Buy Me a Coffee." (none when neither is ready), and the result line of D-5.
- **Patreon:** "Already on Patreon? Give there, monthly or yearly. The tiers and what each one gives are on Patreon; what Still Alone publishes stays public for everyone." Button "Open our Patreon" (as drawn); note "Opens patreon.com in a new tab." The drawn words "One plain membership, no tiers and no perks" and "Monthly only." are no longer true (P239).
- **Buy Me a Coffee:** "Already on Buy Me a Coffee? Give there, once or as a membership. The levels and what each one gives are on Buy Me a Coffee; what Still Alone publishes stays public for everyone." Button "Open our Buy Me a Coffee page"; note "Opens buymeacoffee.com in a new tab."

These are new visible words for Fred to approve, plain, with no nudge. The page names no tier and no price of either platform (answer 9). No Stripe, Patreon or Buy Me a Coffee script, card form, secret key or webhook.

### D-5. Return state

Fred sets the Stripe Payment Link's confirmation page to `/support?gift=thanks` on the site's own origin (staging: the staging host), with no session placeholder, so no payer reference reaches the URL or request records [whether the link supports this setting is to confirm in his account (owner tasks); the staging run records it, task 6.3]. That request shows, above Give money, a tinted notice that asserts no payment: "Thank you. If you are not sure your payment went through, write to firstcontact@stillalone.org before trying again." Whether Stripe emails receipts depends on Fred's account settings, so the page says nothing about receipts until he confirms them (owner tasks); a donor who found no promised receipt could pay twice. The notice is the only effect: no payment, event, ledger or acknowledgement row is written and the Worker shows or logs nothing about the payer; a forged, repeated or refreshed request shows the same notice. Row 33's measurement applies here as on every page: a visitor who allowed it is counted as a page view of `/support?gift=thanks`, which carries no payer reference; excluding the return from measurement is not built (both IDs are empty, and the address says nothing about a payment). Other values of `gift` are ignored. Patreon and Buy Me a Coffee keep their donors on their own pages; nothing returns to the site from them.

What Stripe does on Back, on cancel and on failure is not assumed: the page says beside the Stripe choice only "If you are not sure a payment went through, write to firstcontact@stillalone.org before trying again." "Nothing was charged" is never shown, because the site cannot know it with Payment Links. The staging run records what Stripe actually does (task 6.3) and Fred reads it before launch.

### D-6. Crypto rows and QR codes

Each address entry holds one coin on one network, both fixed in `rails.ts`, and one rule serves them all: a ready row shows the coin's name and ticker, the address in monospace, selectable (not marked `data-private`: it is public), and the line "Send only <coins> on <network>.", where <coins> is the row's coin followed by the stablecoins it also accepts ("ETH, USDC or USDT") and <network> is the network's words from the same file. A row that accepts stablecoins adds, in the same note style, "Also accepts <stablecoins>." with a small single-colour mark for each stablecoin (`public/assets/support/marks/v1/stablecoins.svg`, drawn in `currentColor`, labelled "USDC" or "USDT"; P284 dropped the "on <network name>" ending). Every row shows its network's mark from `public/assets/support/marks/v3/networks.svg`, drawn in `currentColor` and hidden from assistive technology beside the coin's name: Simple Icons path data (`simple-icons@16.41.0`, CC0; Monero CC BY-SA 4.0), and for Midnight the project's own ring with three squares redrawn filled. The closed summary shows one mark per network with a ready address, NIGHT counting as Cardano, as one image labelled "<networks>: N networks" (Fred CR1a, decision 413, replacing the line drawings of P284). The nine entries, in page order (answers 2 and 7, P260, P261, P280, P284):

| Coin | Network | Network's words | Also accepts |
| --- | --- | --- | --- |
| BTC | Bitcoin | the Bitcoin network | |
| ETH | Ethereum | Ethereum mainnet, not a layer-2 network | USDC and USDT |
| SOL | Solana | the Solana network | USDC and USDT |
| ALGO | Algorand | the Algorand network | USDC |
| SUI | Sui | the Sui network | USDC |
| ADA | Cardano | the Cardano network | |
| NIGHT (shown as "Midnight", P280) | Cardano (NIGHT is issued as a Cardano native token [not checked here; Fred checks it with the address]) | the Cardano network | |
| XMR | Monero | the Monero network | |
| ZEC | Zcash, shielded address only | the Zcash network | |

So ETH's lines read "Send only ETH, USDC or USDT on Ethereum mainnet, not a layer-2 network." and "Also accepts USDC and USDT.", ALGO's "Send only ALGO or USDC on the Algorand network." and "Also accepts USDC.", and BTC's "Send only BTC on the Bitcoin network." A stablecoin goes to its network's native address, so it has no row or entry of its own (P280; until then four USDC-only rows, P261). USDT is listed on Ethereum and Solana only: Tether no longer issues on Algorand and has no native token on Sui. ADA and NIGHT share Cardano and may hold the same address. An Algorand address must opt in to the USDC asset before it can receive it, so the ALGO entry carries `optedInToUsdc: true`, which Fred sets only after that opt-in, and without it the ALGO row stays hidden, since its card says it accepts USDC (D-3). ZEC: answer 7 and D-3's check.

A `<details>` "Or send crypto" is shown only when at least one row is ready, with the ready rows in the order above. Above the rows: "Crypto gifts are one-off and cannot be refunded. On most of these networks anyone can see every gift; Monero hides amounts."

QR codes are not part of this change: all nine addresses start unset, and selectable text is enough.

### D-7. Supporters

`src/support/supporters.ts` exports one list, oldest first. Each row gives what the page prints and nothing else: the day (YYYY-MM-DD); the name the supporter asked to be listed under, or anonymous; how they helped (money, documents, knowledge or time); and, for an unnamed crypto gift, that it came by crypto. Field names are the build's.

Rows render in file order (arrival order, same-day order kept): date, the name or "anonymous", how they helped; an unnamed crypto gift reads "anonymous · crypto". No amount, tier, platform, email, payment reference, customer id or handle ("the site's supporters list shows no tier", `giving-accounts/drafts.md`). Empty list: "No supporters listed yet." The list is compiled into the Worker, so there is no failed read to show.

Three outcomes per supporter, decided by them: named (only on their request, decision 154), anonymous, or not listed at all. Fred adds a row by pull request after checking the gift or contribution privately: from Stripe's optional "Name to list" field if he adds it to the Payment Link (R092), from a Patreon or Buy Me a Coffee message, or from an email to the project address, which the page offers for every rail ("To be listed, or to change or remove your line, write to firstcontact@stillalone.org."). Fred reconciles repeats and lists a name only when it holds no amount, tier, platform or email, otherwise he agrees a plain name with the supporter or lists "anonymous"; a correction or removal changes the row only. A name in Git stays in its history; the page says so beside the offer. No handle is linked to a row here; a later Sponsor badge needs its own verified consent.

Rejected: a Stripe webhook writing `gift` events (a secret, signature checks and a public endpoint, for a list Fred reviews anyway), a D1 table with a private form (answer 5). The `gift` event kind stays unused.

### D-8. Mail drafts

"Discuss a major gift" opens "Underwrite a build" in place (a `<details id="underwrite">`). The mockup's four chips and one "Write to the founder" button need a script to carry the choice into the mail; without one, the choice and the action are one link per subject: "Write to the founder about the timeline" (and the map, the search, one country's archive), each a `mailto:firstcontact@stillalone.org` whose subject is "Underwrite a build: <subject>" and whose body names the subject again and asks who you are, what you would fund and how to reach you (R095). "We write down what the money does and publish the agreement before any wire." Bank details are never on the page. "Tell us what you have" is a `mailto:` with the subject "Records for Still Alone" and a body asking for the reference or where the files are, the rights, and a contact (R095).

### D-9. Look and budget

`public/assets/support/v1/support.css`, under 8 KiB raw [estimated: the mockup's layout rules without its illustration classes, against row 25's `pages.css`, 7,837 bytes [measured]]. No colour literal (invariant 10): the mockup's paper, ink and stamp shades and its `--pic-bg` are written with `var(--band)`, `var(--surface)`, `var(--text)`, `var(--venus)` and `color-mix()` of existing tokens; its yellow, action and hairline match `--venus`, `--action` and `--angel-hair`. The drawings use `currentColor` and plain class names, with the token references only in `support.css`: `test/design.test.ts` reads every attribute but `class` (and SVG classes) for egg names, and `--venus` and `--angel-hair` are egg names allowed in CSS and `src/design/` only (`test/design.test.ts:21`, `:84`–`:93`). Inline SVG for the drawings under 30 KiB raw in all [estimated: three tool drawings and the page, simplified from the mockup's file, 160,258 bytes [measured]]; measured in the build. No image besides row 25's poster (lazy). No egg names in copy, URLs or figures (invariants 8 and 11; the tier names, "Invariants").

Home's Support block (D-11) uses Home's existing `.support p` and `.support .btns` rules (`public/assets/home/v1/home.css`). The two drawn `.sponsors` rules (`home-fold-a.html:398`–`:399`, 161 bytes [measured: their text]) are not in it, so they go in `public/assets/home/v2/home.css`, a copy of v1 plus those rules; Home links v2 and v1 stays for cached pages (the repository's versioned-asset rule).

### D-10. Money handling reviewed alone

The build puts the whole money surface in one diff, reviewed by itself before the page: `rails.ts` and its checks; the rendering of every rail (ready, unset, malformed); the return notice; the supporters list and its rendering; the mail drafts; and their passing tests. A reviewer other than its writer checks it for: no secret; no invented value; each bad entry hiding only its own choice; no request able to choose a destination, amount or currency; the return writing nothing and asserting no payment or receipt; no private field in the supporters list. Findings, fixes and Fred's acceptance are recorded in the pull request. The page layout and drawings follow in later commits.

No rail is enabled by this change. Fred enables a rail by a pull request that sets its entry after he has checked the value in the provider's dashboard or wallet; his acceptance is recorded in that pull request before merge.

### D-11. Home's Support block

Home on `main` shows its Support block as "Not available yet" until this row (Context). This row fills it as drawn in `13-design/round3-row23/home-fold-a.html:1535`–`:1540`: the h3 "Support"; "Paid for by its founder and by donations. No advertising, nothing for sale."; the buttons "Donate", to `/support#give`, and "Become a sponsor", to `/support#underwrite` (D-8; the drawn links are `#`, so the targets are this row's choice); and the three latest rows of the supporters list, oldest of the three first, each the name (or "anonymous") and its date, or "No supporters listed yet." and no list. It reads the same compiled list as `/support` (D-7), so it has no failed read. Nothing else on Home or Work changes; `test/home-and-work.test.ts:1211` changes from "Support Not available yet" to the filled block.

## Answers

### The giving accounts (P239, 2026-12-04)

The owner decided the giving accounts on 2026-12-04 in the app session "SA · giving accounts research", relayed to the integrator at about 14:51 (P239 in `14-panel/decisoes.md`). His exact words are in that session and were not checked by the integrator; the decisions are recorded without his words under "Decided (Fred)" in `08-brainstorm/giving-accounts/status.md`, with the ladder in `drafts.md` ("Chosen ladder (Fred, 2026-12-02)"). The addresses are his SD10b answer (P223). Each changes the design as follows.

1. **The receiver is the founder's Brazilian company, not him personally.** `status.md`: "Receiver: the Brazilian company (CNPJ, activity 6319-4/00). Not Fred personally." The sentence of decision 194 stands as written (D-2 item 4) and now covers Stripe, Patreon and Buy Me a Coffee alike.
2. **Two giving platforms beside Stripe, Patreon and Buy Me a Coffee, with the same tiers in USD, yearly = 10 times monthly.** The Patreon tab becomes one link to the Patreon page with all its tiers (the first draft had "one outbound link to one plain membership with no perks"); Buy Me a Coffee is a new tab and a new `rails.ts` entry (D-3, D-4). The tiers and their prices live on the platforms only (answer 9 below); this change uses nothing of the ladder.
3. **The official addresses** (P223 SD10b): `patreon.com/cw/stillaloneorg` and `buymeacoffee.com/stillaloneorg` (the integrator's brief writes them `https://www.patreon.com/cw/stillaloneorg` and `https://buymeacoffee.com/stillaloneorg`). Patreon is not launched; Buy Me a Coffee's page is configured and its memberships stay unpublished until payouts connect (`status.md`, "Done" and To do 1); both go public with the Support page at launch (`status.md`, "Go public"). Until then both entries stay `UNSET` in `src/support/rails.ts` in both environments; at launch Fred sets production's (D-3).
4. **X Subscriptions and YouTube memberships: not now.** Nothing of them is built or linked here.
5. **The Support page goes public at launch.** Nothing in this change switches it: the page is served wherever the Worker is, and the Worker reaches the public when `stillalone.org` moves from the coming-soon Worker to production (P228). Until then the GitHub "Sponsor" link is expected to meet the coming-soon page's 404 [not observed], and the repository is private.

### The nine questions (P260, P261, 2026-12-04)

Fred answered the nine Open Questions on 2026-12-04 in the chat of S-048: at 18:41 (P260 in `14-panel/decisoes.md`) "361.1c", "361.2b plus the other cryptocurrencies I mentioned before BTC SOL SUI XMR ZEC ADA NIGHT", "361.3a", "361.4a", "361.5a", "361.6a", "361.7a", "361.9a"; at about 19:12 (P261) "361.8b" and "367a" (USDC on Ethereum, Solana, Algorand and Sui, the networks question 2 (b) asked him to confirm). Each answer below is what the design, spec and tasks now build; the options not chosen are named in one line and are not built.

1. **Monthly giving on Stripe.** **Chosen: (c)** ("361.1c"). Stripe takes one-off gifts only, through one Payment Link; monthly giving goes through Patreon and Buy Me a Coffee (D-3, D-4). Departure from the approved drawing (`13-design/round2/support.html`):
   - Drawn: a "One time | Monthly" switch above the Stripe amounts.
   - Built: one "Give once" button, then "Card payments by Stripe." and the sentence that sends a monthly giver to the ready platforms (D-4); no switch, monthly link or customer portal.
   - Why: donors see one set of monthly prices, the tiers kept on the platforms, and Fred sets and checks four fewer links (three monthly Stripe links and the customer portal of option (a)); the cost is Stripe's lower fee on monthly gifts.
   - Not built: (a) monthly Stripe links with Stripe's customer portal; (b) any monthly amount through Checkout Sessions.
2. **Stablecoins and coins.** **Chosen: (b)** ("361.2b", "367a"), with the coins of P260. Besides the native coins BTC, ETH, SOL, SUI, XMR, ZEC, ADA, NIGHT and ALGO, the page offers USDC on Ethereum, Solana, Algorand and Sui and USDT on Ethereum and Solana, each sent to its network's native address and named on that row (P280 replaced the four USDC-only rows): nine address entries, each one coin on one network under one rule (D-6). An Algorand address must opt in to USDC before it can receive it, so the ALGO entry is set only after the opt-in. Every address stays `UNSET` until Fred's launch rails pull request. NIGHT is on Cardano (D-6). Not built: (a) native coins only.
3. **Currency printed beside the monthly amounts.** Moot under answer 1 ("361.3a"): the site prints no amount or currency; the donor picks them at Stripe.
4. **Payment Links or Checkout Sessions.** **Chosen: (a)** ("361.4a"). Stripe Payment Links: the donor types the amount at Stripe, the Worker holds no Stripe secret and has no money code, and the page explains results in words (D-4, D-5). Not built: (b) Checkout Sessions created by the Worker.
5. **Where the supporters list lives.** **Chosen: (a)** ("361.5a"). A reviewed file in Git, `src/support/supporters.ts`, edited by pull request; the page says listed names stay in the project's history (D-7). Not built: (b) a D1 table with a private form.
6. **The mockup's catalogue figures.** **Chosen: (a)** ("361.6a"). "676 collections in 56 countries", the gap list's sizes, "+ 660 more" and the gap list itself are left out until the catalogue (row 16) can cite them (D-2 item 5). Not built: (b) "Not available yet" in their places.
7. **ZEC.** **Chosen: (a)** ("361.7a"). ZEC only to a shielded address: the check refuses a transparent one, and Fred's check rules out a transparent receiver inside a unified address (D-3, D-6). Not built: (b) a transparent address labelled public.
8. **Provider hosts.** **Chosen: (b)** ("361.8b"). Each giving link must be on its own provider's host: `patreon.com` or `www.patreon.com`, `buymeacoffee.com`, and Stripe's host written from Fred's first link; the whole host name is compared, so tests refuse a look-alike (D-3). The rule covers these three links and nothing else. Not built: (a) no host check.
9. **The tiers on the Support page.** **Chosen: (a)** ("361.9a"). No tier name or price appears on the site; each platform's tab says the tiers are on that platform and links there (D-4). Not built: (b) a hand-typed table of tiers.

## Invariants and P123

- **Colours only from tokens** (invariant 10): `support.css` and Home's v2 stylesheet hold no colour literal; the inline SVG uses `currentColor` and plain classes styled from `support.css`; a test reads the rendered `fill`, `stroke` and `style`.
- **One source per shared total; a gap is never zero** (invariant 2): `lines_waiting` and `agents_24h` come from the one published totals row, as on Home; a failed read shows "Not available right now".
- **No secret** (invariant 7): none is needed; every link and address is public text.
- **Easter eggs** (invariants 8 and 11): none in copy, URLs, figures or identifiers. The build adds `/support` to the rendered-page check of `test/design.test.ts` ("Rendered pages and their headers carry no egg").
- **The tier names.** No tier name or price appears anywhere this change adds: not in visible text, code, tests, file names, routes or stored data (answer 9). Project Blue Book stays where it already is, as a collection on Roadmap and About.
- **"0 aliens confirmed. We publish that too."** is the approved editorial line of option B (`spec-support.md`, "The current result, once, as its own quiet line"; decisions 158 and 166), a sentence about the project's result, not a name on the easter-egg list; invariant 8's named exception (P144) is Home's figure readout. If Fred reads invariant 8 as covering this sentence too, it is cut.
- **P123:** a giver presses one button and lands on a provider they may already use; there is nothing to install, sign up for on this site or understand. Efficiency: no money code, no request to any provider on first load, no database write, one primary-key read.
- **P184:** the only human work is Fred's: one reviewed pull request at launch that sets the rails he has checked (several entries, each checked on its own), and one per change to the supporters list.

## Performance budget (P21)

Budget from `14-panel/comum-executoras.md`, Performance: mobile p75 LCP at most 2.5 s (aim 1.5 s), INP at most 200 ms, CLS at most 0.1, throttled mobile Lighthouse at least 95; the shell's inline script at most 1,024 raw bytes; one preloaded body font. How Support keeps it: server-rendered HTML; no client framework; no added script (row 25's `pages.js`, 1,312 bytes [measured], deferred); four stylesheets on a cold load (listed below); the LCP element is expected to be the heading text (recorded on staging); the film's poster is lazy and sized; nothing from Stripe, Patreon, Buy Me a Coffee, YouTube or any QR service on first render; inline SVG with fixed sizes. With measurement IDs set, row 33's notice and loader are added as on every page, and the loader fetches nothing before a visitor allows it. Database: one primary-key read of `totals`, plus the session lookup for a signed-in visitor (row 04). The response is `private, no-cache` for a visitor and `private, no-store` when signed in (the session middleware). Stylesheets on a cold load: the shell's two, `pages.css` and `support.css`. Lighthouse is run locally before the pull request and on staging; field INP is owed until there is traffic. Home: its stylesheet grows by 161 bytes [measured: the two drawn rules] and its HTML by the block's few lines [estimated: under 1 KiB, from the drawn block, `home-fold-a.html:1535`–`:1540`, 455 bytes [measured] with three rows]; Home's own Lighthouse is re-run in the build.

## Risks / Trade-offs

- **Every rail unset at first.** Give money reads "Giving is not open yet." until Fred adds values, as R093 asks (show only what is ready). On staging Patreon and Buy Me a Coffee never show (D-3).
- **Public crypto totals.** Gifts on Bitcoin, Ethereum, Solana, Algorand, Sui and Cardano, USDC and USDT included, are public [estimated: `08-brainstorm/giving-provider/results.md`, not checked network by network]; accepted by Fred (decision 164, and P260 for the coins it adds) until per-gift addresses.
- **Hand-kept supporters list.** Slow if gifts are many; the list is small at the start (answer 5).
- **Payment Links' limits** (no recurring custom amount, no cancel address) are accepted with answers 1 and 4.
- **Platform fees.** Patreon and Buy Me a Coffee keep a larger share of a gift than a Stripe link [estimated: `giving-accounts/research.md`]; the donor chooses. This change adds no binding, secret, migration or cron (Migration Plan).

## Open Questions

None: Fred answered all nine on 2026-12-04 (Answers, P260 and P261).

## Owner tasks before launch

The accountant, before money builds up (`giving-accounts/status.md`, To do 5): Simples Anexo III (6%) or V (15.5%) for activity 6319-4/00; export of services or not (Cosit 185/2025); an NFS-e per payout; the W-8BEN-E statuses for Patreon; DeCripto if crypto is received; and whether memberships that give something (the night log, calls) can still be called "gifts" and "donations" on this page and on Home, and whether Home's drawn "No advertising, nothing for sale." still holds (`patreon-brazil.md` reads them as income for a service). Whether the crypto addresses belong to the company or to you. Patreon tax and payout (W-8BEN-E for the company, bank transfer) and Buy Me a Coffee's pending payout check. In Stripe: whether the site's Payment Link uses the Stripe account opened for Buy Me a Coffee or another one; the Payment Link, its confirmation page address of D-5, whether receipt emails are on (only then may the page mention a receipt), Adaptive Pricing and the optional "Name to list" field. For crypto: the nine addresses (D-6); the Algorand address opted in to the USDC asset before the ALGO entry; NIGHT received on Cardano; a ZEC address with no transparent receiver. Each value checked before its `rails.ts` pull request.

## Migration Plan

No migration, binding, secret or cron. Deploy with the Worker. Rollback: set an entry back to `UNSET` to close one rail; revert the row to remove the page (Roadmap's "Support this" returns to text, Home's block returns to "Not available yet"). The supporters list and its history are kept. Memberships already made stay with Patreon and Buy Me a Coffee; Fred handles them there. Versioned assets stay.

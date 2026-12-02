## Context

On `main` (0a7a5d6): the shell's header and footer link "Support" to `/support`; `.github/FUNDING.yml` points the GitHub "Sponsor" button to `https://stillalone.org/support`; `/support` answers row 25's 404 page. Row 25 gives `staticPage` (shell, theme, signed-in header, `private, no-cache`, `pages.css`, and optionally the one deferred script `pages.js`, which plays films and copies one line bound to `#line`), the `Film` player with `planFilm` (`qvFXCYx2BhQ`, "The plan · about 2½ min", local poster, nothing from YouTube before Play), and Roadmap's "Support this" as text (its spec forbids the link while `/support` is not served). `readTotals` in `src/desk/totals.ts` reads the one published totals row, including `lines_waiting`, with its `as_of` time, and returns a gap for a failed read. The `events` table already accepts the kind `gift`; nothing writes it. No giving table exists.

Sources: `13-design/round2/support.html` and `spec-support.md` (option B "Follow one line", approved: decisions 158 and 166; Fred's round-2 note: heading from option A, smaller document drawing), `08-brainstorm/giving-provider/results.md` (Part 3 and its open questions), decisions 45, 154, 164, 170, 194, 197 and 199 in `08-brainstorm/decisions-2026-11-28.md`, P21, P78, P80, P91 and P93 in `14-panel/decisoes.md`, `14-panel/INTEGRACAO.md` ("The plan" film), `12-plan/walkthrough/results.md` (R091 to R093, R095), `12-plan/data-inventory/` (E12, F-34, SUPP rows of `figures.md`). The prompt is `12-plan/28-prompt-add-support-and-giving.md`.

## Goals / Non-Goals

**Goals:** a Support page that is honest with every rail unset and every counter at zero; the smallest money surface (links out to the providers, no money code on the site); placeholders nobody can mistake for real values; a supporters list that only shows names people asked for; the P21 budget.

**Non-Goals:** taking card data, creating Stripe objects, webhooks, a giving table, Pix, per-gift crypto addresses, tax receipts, budget figures, perks, a launch switch, an admin screen.

## Decisions

### D-1. Route, page and the one script

`GET /support` is registered in a `// row 28` block of `src/index.tsx` and rendered by `src/support/page.tsx` through row 25's `staticPage` with `current: "Support"` and `script: true`, so the page loads `pages.css` and the one deferred script `pages.js` for the film; `staticPage` has no stylesheet option, so the page links its own `public/assets/support/v1/support.css` from its content. Row 25's design-system delta allows one same-origin, versioned, deferred script per page; Support adds none.

Options weighed for Copy on crypto rows: (a) reuse `pages.js` unchanged, addresses as selectable text, no Copy button; (b) render in `Shell` directly with one Support script carrying film Play and per-row Copy; (c) a new versioned copy of `pages.js` with per-row Copy. Chosen: (a). Every address is unset at first, selectable text works everywhere, and the page stays at 0 added script bytes. (c) is the step if Fred asks for Copy once addresses exist; `pages.js` v1 is never edited in place.

### D-2. Page order and copy

In the order of option B, with Fred's round-2 changes:

1. **First screen.** Heading "Help build the three tools this subject has never had: one timeline, one map, one search." Sub-line from the mockup. Buttons "Give to the archive" (to `#give`), "Bring us documents or data" (to `#missing`), link "Give time" (to `#time`). Beside it the drawn government page, smaller, labelled "Illustration": typed lines, a stamp, one underlined date, no archive reference presented as real.
2. **"What we are building."** One static SVG, server-rendered, that follows the underlined date into the Timeline, the Map of connections and the full search, each with its two sentences from `spec-support.md`, each labelled a future tool. No mock dates, references or search results presented as evidence. The mockup's client drawing and scroll script is not built.
3. **"Why keep looking?"** `<Film {...planFilm} />` with its notice and no-JS watch link, then a "Support this" link to `#give` (the film's call to action), and the line "0 aliens confirmed. We publish that too." (editorial copy, `spec-support.md`).
4. **Give money** (`id="give"`, D-3 to D-5), with "What gifts pay for": "Keeping online, for good, every scan and line of text the project may publish." (the mockup's line with the rights limit: scans keep their holders' terms, as About's licences say, and pages marked `text_use = 'held'` are not published) · "The project's own readers, for pages no volunteer's agent has taken after a day." · "Building the timeline, the map and the search." (the mockup's words; the project's readers are Fred's agents on his own subscriptions, decision 199; paid server readers come only after launch if waiting grows, `12-plan/plan-final.md`). Then decision 194 word for word: "Still Alone has no company of its own; gifts are received by the founder's company in Brazil and spent only on the project." No tax claim, no cost per page.
5. **Bring us the missing file** (`id="missing"`): the four cards (Documents, Archivists, Translators, Scientists with data), "What happens next" in three steps, the line on classified and never-released private material, and "Tell us what you have" (D-8). The gap list is shown without sizes or the "+ 660 more" remainder until the catalogue is in the repository (Open Question 6).
6. **Give time** (`id="time"`): "Connect an agent" to `/agent-setup`; "Settle a line" with "Settling is not open yet." and no link until row 11 serves `/review`; the published `lines_waiting` with "as of HH:MM UTC" from `readTotals` (0 shows as 0 with its time; a missing or failed read shows "Not available right now", never 0). No "agents working now": no published total holds it.
7. **What money never buys**, boxed with the yellow rule: no influence on results · no early access to data · no place in the rankings · no order on this page.
8. **Supporters, in order of arrival** (D-7).

The three ways to help and optional naming follow decision 154; "What money never buys" follows option B (158, 166); supporters by date with no ranking follow decision 45.

### D-3. The placeholder file

`src/support/rails.ts` holds, per environment (`staging`, `production`), one entry per choice. Each entry starts as the exported constant `UNSET` and carries, on its own line, the comment `PLACEHOLDER — UNSET`. When Fred sets an entry, it holds the destination together with what he verified it to be:

| Choice | What Fred supplies and verifies |
| --- | --- |
| One-off gift | a Stripe Payment Link and that the donor types the amount |
| Monthly 5, 20, 100 | one Stripe Payment Link each, its amount, currency and "monthly" |
| Manage my monthly gift | the Stripe customer portal link [whether one portal link serves every donor is to confirm in his account] |
| Patreon | the Patreon page |
| BTC, ETH, SOL, ALGO, SUI, ADA, XMR, ZEC | one receiving address each, the network it is on, and for ZEC whether the address is shielded only (no transparent receiver) |

The page prints amount, currency and "a month" from the entry, never from a shared setting, so two links in different currencies stay correct. The Worker picks the block for `ENVIRONMENT`. Staging and production never share a value (invariant 9): a test fails if a set value appears in both blocks; whether a link is Stripe's test or live mode is checked by Fred in the rails pull request, since the Worker cannot see it. Checks: a link parses with `URL`, has the `https:` scheme and no user name or password; an address is ASCII letters and digits only, at most 256 characters [estimated: room above the long address formats of these networks; the build checks each network's documented length]. An entry that is `UNSET`, empty, refused by the checks, or lacking a field of the table is hidden with its choice; the other choices keep working. R093 asks to show only what is ready and hide the rest: a tab group with one ready side shows that side without tabs, a group with no ready choice is not shown, and with no money choice ready Give money reads "Giving is not open yet." A test fails if any set entry in the shipped file fails the checks, so a bad value stops the rails pull request instead of hiding a choice silently. The site does not try to prove an address valid: Fred's verification in the rails pull request does (D-10). A provider host allow-list is Open Question 8.

Rejected: Worker variables in `wrangler.jsonc` (a shared file; values set in the dashboard bypass review), a D1 table (nothing to query; the values are public text). None of these values is a secret: they are printed on the public page. Field names are the build's; the table above is the contract.

### D-4. Stripe, the smallest integration

Stripe-hosted Payment Links, as the giving research recommends: "One time" opens one link where the donor types any amount at Stripe; "Monthly" offers 5, 20 and 100, each its own link, each labelled with the currency and "a month", drawn as equals (the research: donor-chosen amounts cannot recur, Open Question 1). The local amount field and currency select of the mockup are not built: the amount is typed at Stripe, so the site validates nothing and holds no price id (Open Question 4). "Manage my monthly gift" opens the portal link. The tabs "One time | Monthly" and "Stripe | Patreon" are native radio inputs with labels and CSS, so they work without JavaScript; with CSS off, both panels show.

Under the button: "Card payments by Stripe." Monthly donors cancel in the portal.

No Stripe script, card form, secret key or webhook.

### D-5. Return states

Fred sets each Payment Link's confirmation page to `/support?gift=thanks` on the site's own origin (staging: the staging host), with no session placeholder, so no payer reference reaches the URL or request records [whether every link supports this setting is to confirm in his account; Open Question 4]. That request shows, above Give money, a tinted notice that asserts no payment: "Thank you. If you are not sure your payment went through, write to firstcontact@stillalone.org before trying again." and, when the portal choice is ready, "To change or stop a monthly gift, use Manage my monthly gift." Whether Stripe emails receipts depends on Fred's account settings, so the page says nothing about receipts until he confirms them (owner tasks); a donor who found no promised receipt could pay twice. The notice is the only effect: no payment, event, ledger or acknowledgement row is written and nothing about the payer is shown or logged; a forged, repeated or refreshed request shows the same notice. Other values of `gift` are ignored.

What Stripe does on Back, on cancel and on failure is not assumed: the page says beside the Stripe choices, "Stripe shows the result of a payment on its own page. If you are not sure it went through, write to firstcontact@stillalone.org before trying again." "Nothing was charged" is never shown, because the site cannot know it with Payment Links. The staging run records what Stripe actually does (tasks 5.3) and Fred decides on Open Question 4 with it.

### D-6. Crypto rows and QR codes

A `<details>` "Or send crypto", shown only when at least one row is ready, with the ready rows in the order BTC, ETH, SOL, ALGO, SUI, ADA, XMR, ZEC. A ready row: name and ticker; the address in monospace, selectable (not marked `data-private`: it is public); "Send only <coin> on the <network> network." (for ETH: "Send only ETH on Ethereum mainnet, not a layer-2 network."). Above the rows: "Crypto gifts are one-off and cannot be refunded. On most of these networks anyone can see every gift; Monero hides amounts." ZEC is shown only when its entry says the address is shielded only (Open Question 7); a unified address with a transparent receiver does not guarantee a shielded transfer.

QR codes are cut from this change: all eight addresses start unset, so an encoder, its colours and a decoding test would ship unused. They come with the change that sets the first address, as a server-drawn inline SVG from the same value as the text, from one pinned encoder, with its own test and money review.

### D-7. Supporters

`src/support/supporters.ts` exports one list, oldest first. Each row gives what the page prints and nothing else: the day (YYYY-MM-DD); the name the supporter asked to be listed under, or anonymous; how they helped (money, documents, knowledge or time); and, for an unnamed crypto gift, that it came by crypto. Field names are the build's.

Rows render in file order (arrival order, same-day order kept): date, the name or "anonymous", how they helped; an unnamed crypto gift reads "anonymous · crypto". No amount, email, payment reference, customer id or handle. Empty list: "No supporters listed yet." The list is compiled into the Worker, so there is no failed read to show.

Three outcomes per supporter, decided by them: named (only on their request, decision 154), anonymous, or not listed at all. Fred adds a row by pull request after checking the gift or contribution privately: from Stripe's optional "Name to list" field if he adds it to the Payment Links (R092), from a Patreon message, or from an email to the project address, which the page offers for every rail ("To be listed, or to change or remove your line, write to firstcontact@stillalone.org."). Fred reconciles repeats before publishing; a correction or removal changes the row only. A name in Git stays in its history; the page says so beside the offer. No handle is linked to a row here; a later Sponsor badge needs its own verified consent.

Rejected: a Stripe webhook writing `gift` events (a secret, signature checks and a public endpoint, for a list Fred reviews anyway), a D1 table (Open Question 5). The `gift` event kind stays unused.

### D-8. Mail drafts

"Discuss a major gift" opens "Underwrite a build" in place (a `<details>`). The mockup's four chips and one "Write to the founder" button need a script to carry the choice into the mail; without one, the choice and the action are one link per subject: "Write to the founder about the timeline" (and the map, the search, one country's archive), each a `mailto:firstcontact@stillalone.org` whose subject is "Underwrite a build: <subject>" and whose body names the subject again and asks who you are, what you would fund and how to reach you (R095). "We write down what the money does and publish the agreement before any wire." Bank details are never on the page. "Tell us what you have" is a `mailto:` with the subject "Records for Still Alone" and a body asking for the reference or where the files are, the rights, and a contact (R095).

### D-9. Look and budget

`public/assets/support/v1/support.css`, under 8 KiB raw [estimated: the mockup's layout rules without its illustration classes, against row 25's `pages.css` at 7,837 bytes, measured]. No colour literal (invariant 10): the mockup's paper, ink and stamp shades and its `--pic-bg` are written with `var(--band)`, `var(--surface)`, `var(--text)`, `var(--venus)` and `color-mix()` of existing tokens; its yellow, action and hairline match `--venus`, `--action` and `--angel-hair`. The drawings use `currentColor` and token variables in both themes. Inline SVG for the drawings under 30 KiB raw in all [estimated: three tool drawings and the page, simplified from the mockup's file, 160,258 bytes measured]; measured in the build. No image besides row 25's poster (lazy). No egg names in copy, URLs or figures (invariants 8 and 11).

### D-10. Money handling reviewed alone

The build puts the whole money surface in one diff, reviewed by itself before the page: `rails.ts` and its checks; the rendering of every rail (ready, unset, malformed); the return notice; the supporters list and its rendering; the mail drafts; and their passing tests. A reviewer other than its writer checks it for: no secret; no invented value; each bad entry hiding only its own choice; no request able to choose a destination, amount or currency; the return writing nothing and asserting no payment or receipt; no private field in the supporters list. Findings, fixes and Fred's acceptance are recorded in the pull request. The page layout and drawings follow in later commits.

No rail is enabled by this change. Fred enables a rail by a pull request that sets its entry after he has checked the value in the provider's dashboard or wallet; his acceptance is recorded in that pull request before merge.

## Performance budget (P21)

Budget from `14-panel/comum-executoras.md`, Performance: mobile p75 LCP at most 2.5 s (aim 1.5 s), INP at most 200 ms, CLS at most 0.1, throttled mobile Lighthouse at least 95; the shell's inline script at most 1,024 raw bytes; one preloaded body font. How Support keeps it: server-rendered HTML; no client framework; no added script (row 25's `pages.js`, 1,312 bytes measured, deferred); two small stylesheets; the LCP element is expected to be the heading text (recorded on staging); the film's poster is lazy and sized; nothing from Stripe, Patreon, YouTube or any QR service on first render; inline SVG with fixed sizes. Database: one primary-key read of `totals`, plus the session lookup for a signed-in visitor (row 04). The response is `private, no-cache` for a visitor and `private, no-store` when signed in (the session middleware). Stylesheets on a cold load: the shell's two, `pages.css` and `support.css`. Lighthouse is run locally before the pull request and on staging; field INP is owed until there is traffic.

## Risks / Trade-offs

- **Every rail unset at first.** Give money reads "Giving is not open yet." until Fred adds values, as R093 asks (show only what is ready).
- **Public crypto totals.** Six of the eight networks show every gift [estimated: `08-brainstorm/giving-provider/results.md`, not checked network by network]; accepted by Fred (decision 164) until per-gift addresses.
- **Hand-kept supporters list.** Slow if gifts are many; the list is small at the start and a webhook can be added when the volume asks for it.
- **Payment Links' limits** (no recurring custom amount, no cancel address) shape the page; Open Questions 1 and 4.

## Open Questions

1. Is preset-only monthly giving on Stripe acceptable, given the design shows "5 · 20 · 100 · other"? "Other" would then work for one-off gifts only. (a) Yes. (b) Require custom monthly amounts, which needs Worker-created Checkout Sessions (a secret key and server validation). Proposed: (a). Reason: the research found donor-chosen amounts cannot recur on Payment Links.
2. For ETH, SOL and ALGO, accept stablecoins (USDC) as well, or only the native coin? (a) Only the native coin. (b) USDC too, on networks Fred confirms (on Algorand the receiving wallet must opt in first). Proposed: (a), the smaller page and the safer instruction.
3. Which currencies should the Stripe amount field offer by default (USD, EUR, BRL)? With Payment Links the donor's currency is set at Stripe; this decides the currency printed beside the monthly presets. (a) USD, with Stripe showing local currency where Adaptive Pricing is on; EUR and BRL links only if Fred creates them; GBP, shown in the mockup, is left out unless configured. (b) USD only. (c) BRL first, then USD and EUR. Proposed: (a). Reason: most donors are expected outside Brazil (research Part 3).
4. With Payment Links the amount is typed at Stripe, not on the site, and a separate cancel return may not exist [to confirm in Fred's account; the staging run records it]. (a) Keep Payment Links; the page explains results in words (D-5). (b) A local amount field and distinct paid and cancelled returns, with the Worker creating Checkout Sessions: a Stripe secret key as a Worker secret; one POST that accepts only a choice from a fixed list and an amount; the server checks the amount's format, decimal places for the currency and the limits Stripe states (verified before they are written), rejects blank, malformed, unknown or out-of-range input, and never takes a price id or return address from the request; fixed return addresses; creation safe to retry; its own money review. Proposed: (a).
5. Where the supporters list lives. (a) A reviewed file in Git that Fred edits by pull request, with the persistence of names stated on the page. (b) A D1 table with a private operator form. Proposed: (a): no new write path, and the list is public anyway.
6. The mockup's catalogue figures ("676 collections in 56 countries", the gap list's sizes and "+ 660 more", "agents working now") have no source in the repository until the catalogue lands (row 16) and an active-agent total exists. (a) Omit those figures; keep the gap list's collection names only where the catalogue file can be cited; keep lines waiting with its time. (b) Show labelled empty slots ("Not available yet") in their places. Proposed: (a).
7. ZEC: (a) Wait for a shielded receiving address before showing the ZEC row as ready. (b) Allow a transparent address, labelled "gifts to this address are public". Proposed: (a); the research suggests a shielded address if privacy matters.
8. Provider hosts. (a) No host check: Fred verifies each link in its pull request. (b) Each link must be on a host in a short list kept in `rails.ts` (Stripe's Payment Link and portal hosts, Patreon), written with Fred's first link from what his dashboard shows. Proposed: (b); it costs one line per host and refuses a pasted look-alike link.

**Owner tasks before launch (not build questions):** the accountant on how the company books gifts and on DeCripto reporting for crypto; whether the crypto addresses belong to the company or to Fred; Patreon payout to Brazil and its method, acceptance of a no-benefit membership, hidden patron count and earnings; in Stripe, the Payment Links, the confirmation page address of D-5, the customer portal link, whether receipt emails are on and whether they link to the portal (only then may the page mention a receipt), Adaptive Pricing and the optional "Name to list" field; each value checked before its `rails.ts` pull request.

## Migration Plan

No migration, binding, secret or cron. Deploy with the Worker. Rollback: set an entry back to `UNSET` to close one rail; revert the row to remove the page (Roadmap's "Support this" returns to text). The supporters list and its history are kept. Subscriptions already made stay with Stripe and Patreon; Fred handles them there. Versioned assets stay.

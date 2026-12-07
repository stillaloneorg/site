## Why

Row 33 (`add-tracking-and-consent`, widened by `widen-measured-pages`) asks every visitor before GA4 or Microsoft Clarity starts: an undecided visitor sees the consent notice on their first page, and nothing is counted until they tick a box. The audience is global and Fred wants as few cookie popups as possible. Decision 510a (2026-12-06): show the notice only where the law expects consent first, in the EU and EEA, the UK and Switzerland. Count everyone else by default, and keep their choice to turn either tool off at "Your choice" (`/terms#cookie-choices`).

## What Changes

- **Region decided on the server.** The middleware reads Cloudflare's `request.cf.country`. One constant in `src/tracking/consent.tsx` lists the consent regions: the 27 EU countries, the EU regions Cloudflare may report under their own code (AX, GF, GP, MF, MQ, RE, YT), Iceland, Liechtenstein, Norway, the UK (GB), Switzerland (CH), and SJ (Jan Mayen is in the EEA, Svalbard is not; one code for both). The full list is in the spec. A missing country, `XX` (unknown) or `T1` (Tor) counts as a consent region. A request without `cf`, as in every existing test, counts as one too.
- **In a consent region, nothing changes.** The same notice, the same opt-in for each tool, the same cookies.
- **Elsewhere, no notice.** A configured tool whose cookie holds no choice is *on*. The loader starts it after paint, as it would after a yes. A `denied` cookie keeps the tool off everywhere. `granted` is honoured everywhere.
- **Loader, version 3.** `/assets/tracking/v3/measure.js` is `v2` with one rule added. When the tag carries `data-default="on"` (outside the consent regions only), a tool starts unless its cookie reads `denied`. Its withdrawal check uses the same rule, so an undecided visitor's tab does not reload in a loop. `v1` and `v2` stay for cached pages.
- **Error pages.** Outside the consent regions, a 404 or 500 still gives GA4 only `/404` or `/500` unless analytics is declined. Clarity never records an error page.
- **Caching stays correct without `Vary`.** Every eligible page is already `Cache-Control: private` (`no-cache` or `no-store`) whenever an ID is set, so no shared cache stores HTML that differs by country. No Worker code uses the Cache API. The visitor's browser revalidates on every visit (`no-cache`), so a visitor's next page after changing country is decided afresh (a page restored from the back/forward cache keeps its first decision). `Vary: CF-IPCountry` would add nothing, because no browser sends that header.
- **Privacy text.** Four sentences now say counting waits for consent; each changes from "if you allow" to "while … is on". "Your choice" gains one paragraph saying where each tool stays off until allowed and that elsewhere each is on until declined. The saved-choice line outside the consent regions reads "on until you decline". The exact text is below.

Not built: a config flag, a country file, a table, an IP lookup, honouring Global Privacy Control (`Sec-GPC`), a different notice text, per-country rules beyond the one list.

## What Fred should know

- **Legal risk (accepted, 510a):** Brazil's LGPD and some US state laws lean toward consent or a clear opt-out for analytics cookies. This change counts visitors there by default and offers the opt-out at "Your choice".
- **Speed budget:** outside the consent regions most visitors now run GA4 and Clarity after paint, so the budget for a counted visitor (row 33 task 6.4, still owed before any ID is set) is the budget that matters. No ID is set in either environment today. Nothing changes until one is.
- **Exact text to approve (`/terms`, dry, no nudge):**
  1. "Set by Google Analytics, only if you allow page counting:" → "Set by Google Analytics, only while page counting is on:"
  2. "Set by Microsoft Clarity, only if you allow recordings:" → "Set by Microsoft Clarity, only while recordings are on:"
  3. "If you allow page counting, this site counts page views …" → "While page counting is on, this site counts page views …" (rest unchanged)
  4. "If you allow recordings, Microsoft Clarity records …" → "While recordings are on, Microsoft Clarity records …" (rest unchanged)
  5. New, first in "Your choice" when a tool is configured: "In the European Union, Iceland, Liechtenstein, Norway, the United Kingdom and Switzerland, and wherever the site cannot tell your country, each tool listed below stays off until you allow it. Elsewhere each is on until you decline it here."
  6. The saved-choice line for a tool with no choice, outside the consent regions: "Counting page views: on until you decline." and "Recording visits: on until you decline." The consent regions keep "you have not chosen".
- **Not in the list:** Jersey, Guernsey, the Isle of Man and Gibraltar (GDPR-like laws of their own, not legally the UK). Four codes if Fred wants them; not a gate.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `tracking-and-consent` (row 33, as widened by `widen-measured-pages`):
  - one added requirement: consent regions, the *on* rule, `data-default`, the cache rule;
  - the page rule: notice only in a consent region, error-page loader when GA4 is on, loader `v3`;
  - each tool's choice: loaded when *on*;
  - the privacy page: the region paragraph and wording;
  - the loader: the `data-default` rule and withdrawal.
- `static-pages`: "Static pages in the shell" (as last modified by `fix-roadmap-film`): the loader exception reads "on" instead of "allowed", and the path becomes `v3`; "Privacy" (as last modified by `add-tracking-and-consent`): vendor cookies are set while that tool is on, not only after the visitor allows it.

## Impact

- **Code (in the build):** `src/tracking/consent.tsx` (country constant, `consentRegion()`, `on` rule, `data-default`, `v3` path, `CookieChoices` paragraph and state line), `public/assets/tracking/v3/measure.js` (new; `v1`, `v2` untouched), `src/pages/terms.tsx` (four sentences), `test/tracking.test.ts`. The `v2` path also changes to `v3` in `test/dispute-pages.test.ts` and `test/science-project.test.ts`.
- **Callers of changed exports:** `CookieChoices` (`src/pages/terms.tsx`) keeps its signature. `measurement`, `choose`, `eligiblePath` and `ConsentNotice` are unchanged.
- **Not touched:** `src/index.tsx`, `wrangler.jsonc` (both IDs stay empty), the notice text, the choice cookies, `POST /terms`, `eligiblePath()`, the error-page rule, `migrations/`, `TERMS_VERSION`, `public/_headers`.
- **Database:** none.
- **Knowledge layer (in the build):** `README.md`, `CLAUDE.md`, `AGENTS.md` ("State": notice only in consent regions), `docs/decisions.md` (510a).
- **Depends on:** `add-tracking-and-consent` and `widen-measured-pages` (code on `main`, not yet archived). Archive this change after both, and after `fix-roadmap-film`, whose `static-pages` text it copies. Both copied blocks were checked against those changes on 2026-12-06.

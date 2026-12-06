## Context

Read on `origin/main` at `3a87998`. Row 33's middleware `measurement` (`src/tracking/consent.tsx`) runs after every handler. It acts on a GET for which `eligiblePath()` holds, with status 200, 404 or 500, HTML content and at least one non-empty ID. It makes the response `private`, appends the notice for configured tools with no saved choice (200 pages that are not `/terms` and do not send `no-referrer`), and appends `/assets/tracking/v2/measure.js` for granted tools. The loader rechecks `__Host-sa_analytics` / `__Host-sa_recordings` for `granted` before it starts each tool. After Clarity starts, it reloads the tab whenever the recordings cookie no longer reads `granted`. `CookieChoices` on `/terms` prints "allowed", "declined" or "you have not chosen" per configured tool. Tests call `app.request(url, init, env)`, which builds a `Request` with no `cf`.

## Goals / Non-Goals

Goals:
- the notice only in the EU/EEA, the UK and Switzerland (and where the country is unknown);
- default counting everywhere else, with the same opt-out;
- the smallest diff;
- caching that cannot serve one country's HTML to another.

Non-goals:
- new notice text or new cookies;
- a region setting or flag;
- Global Privacy Control;
- any change to which pages are measured.

## Decisions

### D-1. `request.cf.country`, read once per response, on the server

```ts
const consentCountries = new Set(["SJ","AT","BE","BG","CY","CZ","DE","DK","EE","ES","FI","FR","GR","HR","HU","IE","IT","LT","LU","LV","MT","NL","PL","PT","RO","SE","SI","SK","AX","GF","GP","MF","MQ","RE","YT","IS","LI","NO","GB","CH"]);
function consentRegion(c: Context) {
  const country = c.req.raw.cf?.country;
  return typeof country !== "string" || !/^[A-Z]{2}$/.test(country) || country === "XX" || consentCountries.has(country);
}
```

Cloudflare sets `cf.country` on every request at no cost. It is ISO 3166-1 alpha-2, `XX` when unknown and `T1` for Tor. Anything the Worker cannot place counts as a consent region, so the costly mistake (no notice where one is owed) needs a positive, known, non-listed country.

The EU's outermost regions and Åland are in the EU, but ISO gives them their own codes, so they are listed. The Canary Islands, Ceuta, Melilla, the Azores and Madeira come under ES and PT. `SJ` covers Svalbard (outside the EEA) and Jan Mayen (inside), so it asks. Jersey, Guernsey, the Isle of Man and Gibraltar are not in Fred's words and are left out (proposal → What Fred should know).

Rejected: a country file or a wrangler var (Fred: one constant, no flag); `Accept-Language` or time zone (not location); a client-side check (the notice must be in the server HTML, with no script before a choice).

### D-2. One rule, "on", used by the server and the loader

A configured tool is *on* when its cookie reads `granted`, or when the request is outside the consent regions and the cookie holds no choice (absent or unknown, as today). `denied` is off everywhere.

The middleware's loop changes from "granted → load, no choice → offer" to:
- on → load;
- no choice and in a consent region → offer;
- otherwise nothing.

Everything downstream of `ga` / `clarity` is unchanged: the error-page branch, the notice placement rules, the `private` header.

A visitor's saved choice travels with them: a European who declined is not counted in Brazil, and a Brazilian who declined is not asked in Paris. An undecided visitor who travels into a consent region is asked there.

### D-3. `measure.js` version 3: `data-default="on"`

The loader rechecks the cookie right before it starts a tool, so a decline in another tab wins. That recheck reads `granted`, which an undecided visitor outside the consent regions never has. `v3` adds one function:

```js
var byDefault = current.dataset.default === "on" && window.top === window.self;
function on(name) {
  var c = document.cookie.split("; ");
  return c.indexOf(name + "=granted") !== -1 || (byDefault && c.indexOf(name + "=denied") === -1);
}
```

`beginGa`, `beginClarity` and `withdraw` call `on()` where they called `granted()`. Without the change, `withdraw` would reload an undecided visitor's tab on every `visibilitychange`, because the cookie never reads `granted`. A test pins this.

The default applies only in the top window (`window.top === window.self`). In a cross-site frame the browser withholds the `SameSite=Lax` choice cookies from both the request and the page, so a visitor's decline would be invisible; there a tool starts only on `granted` (Codex Astra build review).

The server adds `data-default="on"` only outside the consent regions, on the 200 loader and on the error-page loader. The asset rule in `CLAUDE.md` requires a new path. `v1` and `v2` stay, so pages cached with them keep working.

Rejected:
- the server setting `granted` cookies on the visitor's behalf: it records a choice nobody made, `/terms` would then say "allowed", and a `Set-Cookie` on every page;
- per-tool default attributes: the default is regional, not per tool.

### D-4. Caching

Today, whenever an ID is set, every eligible page carries `Cache-Control: private, no-cache` or `private, no-store`, whatever the cookies (widened page rule). With the notice also varying by cookie, the page was already per-visitor.
- A `private` response is never stored by a shared cache.
- Cloudflare does not cache a Worker's own responses unless the Worker uses the Cache API, and none does.
- `no-cache` makes the visitor's browser revalidate every time.

So HTML that differs by country cannot reach another visitor, and every new request from the same visitor is decided afresh. A page restored from the back/forward cache keeps its first decision until the next request; accepted, as for any page state. This change restates that as a requirement tied to the country. No `Vary` is added: `Vary: CF-IPCountry` names a header browsers never send, so it would change nothing.

With both IDs empty the middleware returns before reading the country, so nothing depends on it and caching is untouched.

### D-5. Privacy text and "Your choice"

The privacy text changes only where it says counting waits for consent: four sentences, from "if you allow" to "while … is on". `CookieChoices` adds one paragraph, before the per-tool lines, when at least one tool is configured. The paragraph is the same for every visitor, so the legal text does not depend on where it is read. The per-tool state line, for a tool with no saved choice, reads "on until you decline" outside the consent regions; the consent regions keep "you have not chosen". The exact text is in `proposal.md` → What Fred should know. The Terms text and `TERMS_VERSION` do not change: the Privacy section is not part of the accepted Terms text (`src/accounts/terms.tsx`), as in row 33 and `widen-measured-pages`.

### D-6. Other capabilities' "allowed at least one tool" exception

`design-system`, `benchmark-page`, `rankings`, `analytics-page` and `dashboard` allow the loader "for a visitor who allowed at least one measurement tool". The added requirement says that a tool that is on counts as allowed for those exceptions. That one sentence replaces copying five long requirements to change one word each. `static-pages` is modified in full: "Static pages in the shell" names the `v2` path, and "Privacy" says vendor cookies are set only after the visitor allows them, which the new text contradicts.

The `design-system` scenario "The measurement loader appears only after consent" names no country. A request without `cf` is a consent region under the rule itself, not only under a test convention, so that scenario stays true and is not copied.

### D-7. Tests

Existing tests use `app.request` without `cf`. Under D-1 that is a consent region, so they keep their meaning unchanged; only the `v2` path becomes `v3`. Country tests pass a `Request` built with `{ cf: { country: "BR" } }` (the Workers runtime accepts `cf` in `RequestInit`) to `app.request(request, undefined, env)`. Loader tests reuse row 33's fake `document` and `window` with `data-default="on"`.

## Approval

Fred approved the proposal and the exact `/terms` text in `proposal.md` ("517a", 2026-12-06), on pull request #169.

## Risks / Trade-offs

- [Legal: LGPD and some US states lean toward consent or a clear opt-out] → Fred accepted counting by default outside the consent regions (510a); "Your choice" is the opt-out.
- [A VPN or a wrong geolocation places a European outside the list] → accepted. Cloudflare's country is the best signal the Worker has at no cost; "unknown" already falls on the safe side.
- [Crown dependencies and Gibraltar are not in Fred's words] → left out; four codes if Fred asks.
- [A counted visitor's speed] → GA4 and Clarity start after paint as today, but most visitors are now counted; row 33 task 6.4 measures it before any ID is set.

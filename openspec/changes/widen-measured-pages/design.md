## Context

Read on `main` at `73a36c2` (rows 01 to 10, 19, 22, 24, 25, 26, 33). Row 33's middleware `measurement` (`src/tracking/consent.tsx`) runs after every handler, through `app.use("*", measurement)` in the `// row 33` block of `src/index.tsx`, before row 04. It acts on a GET whose `c.req.path` is in `eligible` (six paths), with status 200, `text/html`, and at least one non-empty ID. It then makes the response `private`, appends the notice for undecided configured tools, and appends the loader for granted ones.

| Fact on `main` | Where | Consequence here |
| --- | --- | --- |
| `/l/:token` answers 303: to `/sign-in/confirm` with the token moved into the `__Host-sa_link` cookie, or to `/sign-in?link=…`. `GET /pair?t=…` answers 303: to `/pair/approve`, with the token in `__Host-sa_pair`. Only a thrown error (500) gives either address an HTML page. | `src/accounts/routes.tsx:184-190`, `src/agents/routes.tsx:28-41`, `src/pages/routes.tsx:35-46` | The pages a person sees after the link are `/sign-in/confirm` and `/pair/approve` (D-2). Left-out paths get nothing at any status. |
| `/sign-in/confirm` renders "Sign in as {email}" in its `<title>` and `h1`, and the email in a hidden input. It sends `Referrer-Policy: same-origin`. | `src/accounts/routes.tsx:192-204`, `:17-18` | Left out by name (D-2). |
| Apart from `/sign-in/confirm`, no page's `<title>` holds a handle or an email: titles are fixed strings or "Error: " plus one. The account menu's `aria-label` is "Account menu"; the handle is visible text. | `src/design/shell.tsx:63,149`, every `Shell`/`page()` call | D-5, D-6. |
| 404 and 500 pages answer `no-store` and `Referrer-Policy: no-referrer`, and the static-pages requirement forbids them to echo the path, query or exception; `/desk`, `/agents`, `/agents.txt`, `/health` and `/assets/` answer plain text instead. An unknown chart file (`/benchmark/chart/x.svg`) gets the HTML 404. | `src/pages/page.tsx:20-31`, `src/pages/routes.tsx:20-46`, `src/benchmark/page.tsx:636`, `add-static-pages/specs/static-pages/spec.md` (error pages) | Error pages are HTML; they get the loader only, with a label and no path (D-3). |
| `postGuards` refuse a form posted with `Origin: null`, which a browser sends from a `no-referrer` page; `test/agent-pairing.test.ts` ("No page holding a guarded form sends no-referrer") checks it. | `src/accounts/routes.tsx:14-24`, `test/agent-pairing.test.ts:432-466` | No notice on error pages (D-3). |
| Cache headers: static pages, `/analytics` and `/rankings` send `private, no-cache`; any signed-in response `private, no-store`; account pages, `/pair…`, the sign-in prompt and errors `no-store`; `/` and signed-out `/benchmark` send none; `/dashboard` sets none itself. No Worker code uses the Cache API. `/assets/*` is `public, immutable`. | `src/pages/page.tsx:20`, `src/rankings/page.tsx:303`, `src/accounts/session.ts:109,132`, `src/accounts/routes.tsx:16`, `src/agents/routes.tsx:30,128`, `public/_headers` | D-8. |
| `/` is row 02's placeholder: no shell, no `tokens.css`. | `src/index.tsx:31-43` | The notice there is unstyled until row 23 (Risks). |
| `measure.js` stops when `location.pathname` differs from `data-route` and gives GA4 `page_location` = origin + `data-route`, `page_title` = `data-route`. Clarity starts only on an address without `?` and with an empty or in-page fragment, after marking the root `data-clarity-mask="true"`. | `public/assets/tracking/v1/measure.js` | An error page cannot be labelled without a new file (D-9). |
| `destination(back)` redirects only to a path in `eligible`. | `src/tracking/consent.tsx:35-40` | D-10. |
| `/rankings?find=…` takes a handle (or whatever is typed) in its query; `/sign-in?next=…` a site path. No 200 page sets a `Referrer-Policy`, so a link from such a page to a clean page leaves the full address in `document.referrer`. | `src/rankings/page.tsx:314`, `src/accounts/routes.tsx:52` | Clarity checks the referrer too (D-9). |
| Rankings, Analytics and Dashboard requirements allow no script beyond the shell's. | `add-rankings/specs/rankings`, `add-analytics-page/specs/analytics-page`, `add-dashboard-and-agent-setup/specs/dashboard` | Each gains row 33's after-consent exception (deltas here). |

Sources read besides the code: `openspec/changes/add-tracking-and-consent/` (proposal, design D-2, D-4, D-5, D-6, D-10, D-11, Risks, the review sections), `14-panel/decisoes.md` (P21, P47, P78, P107, P109, P118, P123, P130, P131, P132), `14-panel/comum-executoras.md` (Performance), the row 33 build reviews (`reva-…`, `revf-…`, `revf2-…` in `14-panel/prompts/review-fixes/`), the commit that removed `/` and `/analytics` from the allowlist (`0519d7e`).

## Goals / Non-Goals

Goals: every page a person can browse is measured after a yes, with no list a new page must join; the secret-link pages are never measured; no tool ever receives a typed address, a query, a fragment, a token or an email; the notice never sits on a page where its form would fail; nothing changes before a yes. Decision 362 (P341) later lets each vendor send its default address and query, title and referrer; keys, tokens, sign-in links, session ids and email addresses stay out.

Non-goals: new vendor settings, IDs, events, labels for person pages (rows 20 and 21 decide), a run-time token detector, changes to consent, to the notice's text or to the choice cookies.

## Decisions

### D-1. A short list of paths left out, not a list of pages

`eligible` (a set of six paths) is replaced by:

```ts
const underneath = ["/l", "/pair"];
export function eligiblePath(path: string) {
  return path !== "/sign-in/confirm" && !underneath.some(p => path === p || path.startsWith(p + "/"));
}
```

`/l` and `/pair` are left out with everything under them; `/sign-in/confirm` (Answer 4) exactly. The middleware acts when the method is GET, `eligiblePath(c.req.path)` holds, the content type is HTML, the status is 200, 404 or 500, and at least one ID is set. `c.req.path` is the decoded path Hono routed on, so the check sees what the router saw.

Row 33's D-2 rejected a denylist because "a new route would be tracked by inheritance". That is now what Fred asks for (P131, P132). What replaces the allowlist's safety:

1. **By construction, nothing after the path leaves the site.** GA4 receives `origin + path` and the path as its title, never the query, the fragment or the referrer (row 33 D-5). Clarity does not start on an address with `?`, nor with a fragment that is not an `id` on the page, nor (Answer 2) after a page whose address had `?` or `#` (D-9). A token in a query, like `/pair?t=…`, cannot reach either tool on any page.
2. **A secret in the path is caught by a test.** A new test reads Hono's `app.routes` and, for every route registered for GET or for all methods whose pattern has `:` or `*`, requires it to be left out (`eligiblePath` false) or listed in the test's reviewed list. `app.routes` also lists `app.use` middleware, which cannot be told apart from an `all()` handler, so the reviewed list holds today's wildcard entries with a reason each: `/*` (the site-wide middleware), `/agents/*` and `/desk/*` (JSON or text only), `/benchmark/chart/:file` (an SVG, or the HTML 404, which sends no path). `/l/:token` is left out. A row that adds `/@:handle` or `/team/:id` gets a failing test and must decide; a row that adds a page with a fixed path does nothing. This is one short array, not a page list.
3. **Error pages never send their path** (D-3), so a pasted token or email in a mistyped address goes nowhere.
4. **Page text and inputs stay masked** for Clarity on every page (D-6). Attribute values (hidden inputs, link targets) are the one other way, held back by invariant 6 and by the marker run (task 5.5).
5. **The notice never sits where its form would fail.** It is added only to a 200 response that does not send `Referrer-Policy: no-referrer` (D-3), so a future page that sends `no-referrer` gets the loader only, without anyone remembering the rule.

Rejected: a run-time detector of token-like path segments (a regular expression on every response; it guesses, and a handle of 20 characters looks like a token); keeping a list with the new pages added (Fred asked for no list).

### D-2. What is left out, and `/sign-in/confirm`

P132 leaves out "the two pages whose address is a secret link, `/l/…` and `/pair…`". Neither address answers a page: both redirect at once, unless an error makes it a 500 (Context). The pages a person actually sees there are `/sign-in/confirm` and `/pair/approve`. `/pair/approve` is under `/pair…`. `/sign-in/confirm` is the same step of the sign-in link: it exists only while the link's token sits in the `__Host-sa_link` cookie, and it shows the email address in its title and heading. GA4 would get only `/sign-in/confirm`, but whether Clarity's script sends `document.title` unmasked is not verified [to check in task 6.4]. P132 does not name it, so Open Question 4 put it to Fred, and he left it out of both tools (Answer 4), which costs one count per email sign-in and needs no check. `/sign-in` and `/sign-up` are measured as Fred listed. GitHub's return, `/auth/github/callback`, only redirects; if it fails with a 500 that page counts as `/500`.

`/_gallery` is not left out: only staging serves it, and staging never holds an ID ("176.6a"); production answers 404 there, counted as `/404` like any other. The integrator's brief listed it with the things that stay out, and that holds in every environment that can measure, without an entry.

### D-3. Error pages: the loader only, under a fixed label

A 404 or 500 HTML response on an eligible path gets the loader only when GA4 is granted, with `data-label` = `/404` or `/500`, `data-ga`, and no `data-route` or `data-clarity`: the static-pages requirement forbids an error page to echo the path, and the typed path may hold a pasted secret. With `data-label`, `v2` skips its path check and gives GA4 `origin + label` and the label as its title. Clarity does not record error pages (Answer 1). It is not offered there (no `data-clarity`, and `v2` would not start it beside a label anyway), because Clarity reads the address itself, and no setting changes the URL it records. A visitor who granted only Clarity gets no loader on an error page.

No notice is shown on an error page. The rule is general: the notice is added only to a 200 response that does not send `Referrer-Policy: no-referrer`, because such a page posts its forms with `Origin: null` and `postGuards` answer 403. Error pages send `no-referrer` (row 25 keeps a mistyped link out of referrers), and a visitor on a broken address should not be asked about measurement there anyway.

A 404 or 500 on a left-out path gets nothing. A 500 can come from row 04's session middleware on any path, typed or not, so no error address is ever known to be clean; that is why all of them get the label.

### D-4. `/terms`: measured after a yes, never the notice

Row 33 left `/terms` out because it is where a visitor withdraws. That reason holds for the notice and not for counting: its own "Your choice" section is the form, and a notice on top would repeat it. So `/terms` gets the loader for a granted tool and never the notice. A decline there posts to `/terms` and answers 303 to `/terms#cookie-choices`; that page carries no loader for the declined tool, and an open tab running Clarity still reloads when shown (row 33 D-5).

### D-5. What each tool receives on a page

| Page | GA4 `page_location` / `page_title` | Clarity |
| --- | --- | --- |
| Any eligible 200 page | origin + path / path | masked recording, only on an address with no `?` and an empty or in-page fragment, reached from an address with no `?` or `#` |
| `/sign-in?next=/dashboard`, `/analytics?view=work` | origin + `/sign-in`, origin + `/analytics` | does not start (query) |
| 404, 500 | origin + `/404`, `/500` | does not start (Answer 1) |
| `/l/…`, `/pair…`, `/sign-in/confirm` | nothing | nothing |

No measured page on `main` has a path or title that names a person. Profiles (row 21, drawn as `stillalone.org/@marta_r`) and team pages (row 20) will. Handles are public under the Terms, but the privacy text says "The site sends no handle". Under this rule such a page is measured like any other: GA4 gets its path with the handle, and Clarity records it masked at its address. Its route has a parameter, so the route check (D-1) stops rows 20 and 21 until they decide, with Fred, whether to send the path, send a fixed label as error pages do, or leave the page out, and change the privacy sentence to match. A handle typed into Rankings' finder stays in the query, which GA4 never receives, and Clarity does not start on a page reached from that address (Answer 2).

### D-6. Signed-in pages and masking

`/dashboard`, `/agent-setup` and `/sign-out-everywhere` are measured signed in or out; signed out, the "Sign in to continue" card counts as a view of the page asked for, as row 33 already counts `/agent-setup`. Masking does not depend on the page: `measure.js` sets `data-clarity-mask="true"` on the root before adding Clarity's tag, on top of the project's Strict mode (row 33 D-1, D-5). Tests that prove it:

- `test/tracking.test.ts` "Clarity starts masked, only on a clean address" (the root is masked before the tag is added; unchanged);
- "A signed-in page is eligible and private", extended to `/dashboard`: a signed-in `/dashboard` with both cookies granted carries one loader with `data-clarity` and `private, no-store`.

What a real recording holds is proved only by row 33's marker run (task 6.4), now on `/dashboard` as well as `/agent-setup`. The handle is visible text in the account menu (its `aria-label` is now "Account menu"), so it is masked like all text; the marker run's "no handle in any request" rule checks the served script.

### D-7. Sign-in and sign-up

`/sign-in` and `/sign-up` are measured on GET. Their email field (`/sign-in`) is an input, masked like every input. `/sign-up` holds the email in a hidden input, whose masking is not verified [to check in task 6.4, which now visits `/sign-up`]. Nothing is measured after a form posts: every POST, whatever it answers, is outside the rule (method GET only), and the pages that hold a link's token are left out (D-2). `/sign-in?link=expired` and `/sign-in?next=…` count as `/sign-in` and are not recorded (query). The notice's `back` now keeps the query (D-10). Without that, a newcomer pairing an agent would break: `/pair/approve` sends them to `/sign-in?next=%2Fpair%2Fapprove`, the first page with the notice; answering it returned them to bare `/sign-in`, `safeNext` turned the referrer into `/`, and after signing in they never saw the approval screen.

### D-8. Caching (P21)

Measured responses are made `private` exactly as row 33 does it: `private, no-cache` when the response has no `no-store`, `private, no-store` when it has `no-store` without `private`. Only while an ID is set.

| Response | Today | With an ID set |
| --- | --- | --- |
| `/roadmap`, `/docs`, `/about`, `/terms`, `/status`, `/analytics`, `/rankings` | `private, no-cache` | unchanged |
| Any signed-in page | `private, no-store` | unchanged |
| `/sign-in`, `/sign-up`, `/sign-out-everywhere`, the sign-in prompt, 404, 500 | `no-store` | `private, no-store` |
| `/`, signed-out `/benchmark` | none | `private, no-cache` |

Nothing at the edge holds a Worker's HTML today: the Worker uses no Cache API, and Cloudflare does not cache Worker responses by default [estimated: Cloudflare Workers cache documentation; zone cache rules not checked]. A browser could reuse `/` or `/benchmark` only by a heuristic, and none of them sends `Last-Modified` [estimated: RFC 9111 section 4.2.2]. So `no-cache` adds no request, no byte and no wait [estimated], and does not stop the back-forward cache (only `no-store` can). The pages that already send `no-store` are unchanged by adding `private`. No shared cache can hold a consent-specific response. Not changed here: signed-out `/benchmark` and the chart SVGs vary by the theme cookie and send no cache header while no ID is set; that is row 26's and outside this change.

### D-9. `measure.js` version 2

`public/assets/tracking/v2/measure.js` is `v1` with two changes:

- **`data-label`.** When present, the path check is skipped (there is no `data-route`), GA4 uses the label for `page_location` (origin + label) and `page_title`, and Clarity does not start.
- **The referrer (Answer 2).** Clarity does not start when `document.referrer` contains `?` or `#`. A link from `/rankings?find=marta_r` to a clean page would otherwise hand Microsoft the previous address with a handle in it, and the privacy text says the site sends no handle. Row 33 left the referrer unchecked because pages that carry a token send `no-referrer` and `next` is an allowlisted path; Rankings' finder (row 19) arrived after it, and Rankings is now measured. No query on `main` holds a secret, so this protects only a typed handle. GA4 already sends an empty referrer.

Everything else is unchanged. `v1` stays for cached pages (repository rule for `public/assets/`). About 200 more bytes raw [estimated: five lines]; `v1` is 3,087 bytes raw and 1,220 gzip [measured: row 33 build, task R.14].

A visitor whose browser holds a page carrying `v1` keeps `v1`'s behaviour for that page: `v1` is only ever on the six old pages.

### D-10. Where `back` can return

Built from the raw request path and query: the notice must return the visitor to the address they typed, and the routed path is decoded (`/%61bout` routes as `/about`), so a decoded `back` would send them to a different spelling than the one they are on; the value is escaped and goes only back to that visitor.

The notice's hidden `back` is the request path with its query. `destination(back)` cuts the fragment, then returns the parsed pathname and query when `back` starts with `/`, `URL.canParse(back, origin)` holds, and `new URL(back, origin)` has the site's origin and the same pathname as `back` before its query; otherwise `/terms#cookie-choices`. This refuses `//other.example/`, `/\other.example/` (another origin), `//[` (cannot be parsed) and `/a/../x` (the pathname changes). Keeping the query fixes the pairing break of D-7 and row 33's accepted loss on `/benchmark?model=x`; the query only travels inside the site's own redirect, and no tool receives it. A crafted same-origin post could send its author to a left-out page; that leaks nothing, and `postGuards` refuse other sites' posts. Before, only six exact paths could pass, so the check is new.

### D-11. Privacy text and the Terms version

In `src/pages/terms.tsx`, inside `section#privacy`, the first sentence of the shared paragraph after "Session recordings" changes from "Sign-in, agent pairing, the desk, this page and error pages send nothing to either tool." to:

> "The page an emailed sign-in link opens, agent pairing and the desk send nothing to either tool. On an error page Google receives only “/404” or “/500”, never the address you typed, and nothing is recorded."

No other sentence names pages. The rest of the privacy text is unchanged.

The privacy section is outside the accepted Terms (row 25 static-pages requirement "Privacy"), and row 33 changed it without raising `TERMS_VERSION` ("1"). This change does not raise it either: the Terms keep their version (Answer 3).

### D-12. Performance (P21) and ease of use (P123)

- First render, every visitor: unchanged except the notice, now also on `/`, `/analytics`, `/rankings`, `/dashboard`, `/sign-in`, `/sign-up` and `/sign-out-everywhere` while a choice is missing. The notice with both tools adds 1,555 to 1,559 bytes raw and 578 to 605 gzip, no request [measured: row 33 build, task 4.2, on `/about`, `/roadmap`, `/benchmark`]. It is fixed at the bottom and pads the body, so nothing shifts; on a short page it may be the LCP element. The lab run (task 5.1, row 33's 4.3) now also covers `/`, `/rankings`, `/analytics`, `/sign-in` and `/sign-up`, where the notice must cover no form control at 390 px.
- JavaScript before consent: 0 bytes. After consent: the loader tag (128 to 132 bytes [measured, row 33 task 4.2]) and `v2` (about 3.2 KB raw [estimated]); vendor scripts unchanged and still unmeasured (row 33 task 6.4).
- Ease of use first (P123): one notice, the same everywhere, asked once per tool on whichever page a newcomer reaches first; a newcomer who never answers can still use every page. No new control, cookie or step. Efficiency second: no database read, no new request; one comparison against three paths per response.

### D-13. Invariants

- 6: no link, key or token reaches a tool: `/l/…` and `/pair…` are left out with their landing pages; a query never leaves, nor a previous page's query; error pages send a label; the route check guards new parameters. Workers Logs are unchanged; nothing new is logged.
- 2 and 13: no total or points are read or shown.
- 8 and 11: no easter egg in the notice, the label, the privacy text or any public interface.
- 10: no new style.
- P80: no local path or user name in any file.

## Row 33's reasons, one by one

| Reason in row 33 | Where | Still holds? | Answer here |
| --- | --- | --- | --- |
| "A denylist: a new route would be tracked by inheritance" | D-2 | No: inheritance is what Fred asks for. | The route check and the by-construction rules (D-1). |
| `/terms` "never starts a tool and never shows the notice; its own form does the job" | D-2, D-4 | For the notice, yes; for counting, no. | Loader after a yes, no notice (D-4). |
| `/` out: "the placeholder has no shell" | `0519d7e`, Fable final-text review | Partly: still the placeholder. | Measured; the notice is unstyled there until row 23 (Risks). |
| `/analytics` out: "not on `main`" | same | No: row 24 is on `main`. | Measured. |
| Every 404 and 500 gets nothing | D-2, requirement scenario | The path risk holds. | Fixed label; no notice; Clarity off (D-3, Answer 1). |
| "Every eligible response is `private`" | D-2, D-10 | Yes. | Same rule on more pages (D-8). |
| Sign-in, sign-up and OAuth send nothing | D-2, privacy text | No: Fred named sign-in and sign-up. | Measured on GET, masked; the link's pages left out (D-2, D-7). |
| Eligible pages and `/terms` must not send `no-referrer` | D-2 Context, privacy requirement | Yes. | Turned around: a page that sends `no-referrer` never gets the notice (D-1 item 5, D-3). |
| "New public pages are not measured until their row adds the path" | Risks | No. | Removed. |

## Risks

- A future page whose path names a person would be measured with its path; the route check stops its row until that row decides with Fred (D-5).
- Whether Clarity sends `document.title` unmasked is not verified; no measured page's title names a person or holds a secret today. Task 6.4 checks it.
- Home's placeholder shows the notice without the site's styles until row 23 replaces it. Accepted: no environment holding an ID serves it now.
- An error page reached by a visitor who has not chosen asks nothing, so it is counted only for visitors who said yes elsewhere.
- A secret placed by a later row in an attribute (a hidden input, a link target) on a measured page would not be masked by text masking; invariant 6 forbids such a page and the marker run checks attributes.
- Pages reached from a search or a filtered view are not recorded (Answer 2); GA4 still counts them.
- A measured page sets no Referrer-Policy of its own: on a browser whose default is no-referrer-when-downgrade, requests to the measurement tools from an address with a query (for example /rankings?find=<handle>) carry that address in Referer. It can hold a public handle or a next path, never a secret link. Accepted (review row 8); current Chrome, Firefox and Safari default to strict-origin-when-cross-origin.

## Rollback

Revert the build commit: `eligible` returns, the loader tag points to `v1` again, and `v2` stays in `public/assets/` for cached pages. No data, cookie or setting changes.

## Draft review

Astra high (Codex, account a, read-only), Gemini Neon high (read-only) and Grok (read-only) read the draft at `1f69bd1`, one after the other. All three said "ready after fixes". Applied in one round:

- Rankings, Analytics and Dashboard requirements forbade the loader; each gains row 33's after-consent exception (Astra 5, Neon 5).
- Error pages carry no `data-route`: the static-pages requirement forbids echoing the path, and the typed path can hold a secret. `v2` skips its path check when `data-label` is present (Astra 2, Neon 2).
- Clarity does not start when the previous page's address had a query: `/rankings?find=…` and `/sign-in?next=…` would otherwise reach Microsoft through `document.referrer` (Astra 1, Neon 1).
- The notice is added only to a 200 response that does not send `no-referrer`, a rule that also covers future pages; the agent-pairing form check visits every page that can show it (Astra 3, Neon 7 and 11).
- `back` is parsed without throwing and checked after percent-decoding, with encoded and malformed cases in its scenario (Astra 9, Neon 3, Grok C and 4).
- The route check also reads routes registered for all methods, with today's wildcard entries reviewed (Astra 10, Neon 4).
- `/sign-in/confirm` becomes Open Question 4 (Astra 14, Neon 9, Grok 2). `/sign-in/confirm` and `/_gallery` are left out exactly, not with everything under them (Astra 14).
- Facts corrected: `/_gallery`'s production 404 is not counted; an unknown chart file gets the HTML 404; `/l/…` and `/pair` can answer 500; the account menu's `aria-label` no longer holds the handle; the hidden email on `/sign-up` is not proved masked (Astra 7 and 8, Neon 6, 8 and 12, Grok 1 and 6).
- The `/terms` referrer rule applies to its 200 page only (Astra 6). Open Questions 1 and 2 state their costs in full; Question 3 notes the requirement line that (b) changes (Astra 15, Neon 10). `/sign-out-everywhere` and `data-ga` join the scenarios (Neon 13, Grok 7). The `back` rule moves to the form-post requirement (Neon 13). Home and pending sign-up join the lab run (Astra 12, Neon 11).

Refused, with reasons:

- Keeping a validated `next` across the choice (Astra 11): a special case in `back` for one page; the visitor is one click from the Dashboard. Recorded as a risk.
- Letting Clarity record 500s at "known clean" addresses (Astra 13): row 04's session middleware runs on every path, so a 500 can come at any typed address; no error address is known clean.
- Fixing the theme-dependent responses without a cache header (Astra 4): row 26's, present without any ID, not changed by this change; noted in D-8.
- Removing Open Question 3 (Astra 15, Neon 10): the integrator's brief asks for it; it keeps a suggestion that costs nothing.
- Closing Open Question 1 now (Grok 3): it is Fred's choice; the spec is written at the suggested answer, as task 2.1 says.
- Dropping `/_gallery` from the left-out list (Grok E): the integrator's brief keeps it out with the things that are not pages.
- Running the lab checks before the build pull request instead of before an ID (Astra 12): with no ID nothing changes on any page; row 33 set the same point.
- Keeping `v1` (Neon 14): `v1` is deployed to staging, and the repository rule gives every changed asset a new path.

## Final-text review

Fable (read-only) read `042bad3` and said "approve-with-fixes": one blocker, nine should-fix, eight nits. It found no way for a link, token, key or email to reach either vendor. Fixed in one commit:

- Blocker: answering the notice on `/sign-in?next=%2Fpair%2Fapprove` dropped `next`, so a newcomer pairing an agent landed on Home and never saw the approval screen. `back` now keeps the query (D-7, D-10). This also answers Astra 11 from the draft round, refused there as rare.
- `destination()` is cut to the same-origin and same-pathname check; the left-out and decoding steps protected nothing.
- `/_gallery` leaves the left-out list (D-2).
- The Clarity referrer check becomes Open Question 2, with its cost; the former Question 2 (pages that name a person) becomes a rule for rows 20 and 21, stopped by the route check (D-5).
- Error pages: the loader only for GA4, without `data-clarity`.
- Dashboard and Analytics deltas say "on first render" for other origins; task 3.1 matches the spec's route check; Question 4 states the `/sign-up` hidden email and the notice mid-sign-in; task 5.5 names the referrer and hard-stop cases; row 33's referrer reasons are stated correctly; risks, markers and file lists.

Refused: removing Question 3 (the integrator's brief asks for it); cutting the `no-referrer` notice rule (one condition that keeps a later page from showing a broken form); the `CLAUDE.md` nit (its "Where things live" row exists at line 89).

## Answers

Fred approved the proposal on 2026-12-03, about 13:20 (chat S-038), with "226a": (a) on 226.1 to 226.4, which are Open Questions 1 to 4 below (decision P142). The decision log records the four answers as:

1. **Clarity on error pages:** "error pages counted by GA4 as /404 and /500 and not recorded by Clarity" (D-3, D-5, D-11).
2. **Clarity after a page whose address had a query:** "Clarity does not record a page reached from an address with a query or fragment" (D-1, D-5, D-9).
3. **Terms version:** "the Terms keep their version": `TERMS_VERSION` stays "1" (D-11).
4. **`/sign-in/confirm`:** "`/sign-in/confirm` stays out of both tools" (D-1, D-2).

The spec was written at these answers, so no requirement or scenario changes.

## Open Questions, as they were put to Fred

Each was answered (a); see Answers.

1. **Clarity on error pages.** Clarity reads the page address itself, so on a 404 it would record whatever the visitor typed, which can be a pasted link or an email address.
   - (a) GA4 counts error pages as `/404` and `/500`; Clarity does not record them. Costs: no recordings of error pages.
   - (b) Clarity records error pages too. Costs: Microsoft receives the typed address, which breaks invariant 6 whenever a visitor pastes a sign-in or pairing link with a typo, and the privacy text can no longer say the site sends no email address.
   - Suggestion: (a). The address is the only thing on an error page that can hold a secret, and GA4's count already shows how often visitors hit one.
2. **Clarity after a page whose address had a query.** Clarity records the previous address (`document.referrer`). Today only one query carries something personal: a handle typed into Rankings' finder (`/rankings?find=marta_r`). No query holds a secret.
   - (a) Clarity does not record a page reached from an address with `?` or `#`. Costs: no recordings of pages reached from a Rankings search or filter, `/analytics?view=work`, `/benchmark?model=…` or `/sign-in?next=…`; GA4 still counts them.
   - (b) Clarity records them. Costs: Microsoft can receive a typed handle in the previous address, and the privacy sentence "The site sends no handle" must say that a previous page's address may hold one.
   - Suggestion: (a). Handles are public, but the privacy text promises none is sent, and the lost recordings are a small share of visits.
3. **Terms version.** The privacy section sits outside the accepted Terms, and row 33 changed it without a new version.
   - (a) Keep `TERMS_VERSION` at "1". Costs: none; the privacy page changes as row 33's did.
   - (b) Raise it to "2". Costs: every person with an account must accept the Terms again at next sign-in (row 04's "The Terms have changed" page) for a change that is not in the Terms, and the privacy requirement's line "The accepted Terms text and its version SHALL NOT change" is changed here too.
   - Suggestion: (a). Nobody accepts the privacy section, and nothing is published yet.
4. **`/sign-in/confirm`, the page the emailed sign-in link opens.** P132 leaves out `/l/…`, which only redirects there. This page lives only while the link's token sits in a cookie, and it shows the email address in its title and heading. For comparison, `/sign-up` is measured by both tools under P132 and holds the same email in a hidden input, whose masking task 5.5 must prove.
   - (a) Leave it out of both tools. Costs: no count of confirmed email sign-ins.
   - (b) GA4 counts it under its fixed path; Clarity does not record it. Costs: one more exception in the loader rule; the notice can appear there in the middle of signing in.
   - (c) Both tools, after its title becomes "Confirm sign-in" (the email stays in the masked heading). Costs: a change to row 04's page; the notice mid-sign-in; Microsoft records a masked page that held an email address, which task 5.5 must check.
   - Suggestion: (a). It is the sign-in link's own page in all but address, it keeps the notice out of the middle of signing in, and its count adds nothing that `/sign-in` and the Dashboard do not show.

## Context

Read on `main` at `73a36c2` (rows 01 to 10, 19, 22, 24, 25, 26, 33). Row 33's middleware `measurement` (`src/tracking/consent.tsx`) runs after every handler, through `app.use("*", measurement)` in the `// row 33` block of `src/index.tsx`, before row 04. It acts on a GET whose `c.req.path` is in `eligible` (six paths), with status 200, `text/html`, and at least one non-empty ID. It then makes the response `private`, appends the notice for undecided configured tools, and appends the loader for granted ones.

| Fact on `main` | Where | Consequence here |
| --- | --- | --- |
| `/l/:token` always answers 303: to `/sign-in/confirm` with the token moved into the `__Host-sa_link` cookie, or to `/sign-in?link=…`. `GET /pair?t=…` always answers 303: to `/pair/approve`, with the token in `__Host-sa_pair`. | `src/accounts/routes.tsx:184-190`, `src/agents/routes.tsx:28-41` | No HTML page is ever served at a secret address. The pages a person sees after the link are `/sign-in/confirm` and `/pair/approve` (D-2). |
| `/sign-in/confirm` renders "Sign in as {email}" in its `<title>` and `h1`, and the email in a hidden input. It sends `Referrer-Policy: same-origin`. | `src/accounts/routes.tsx:192-204`, `:17-18` | Left out by name (D-2). |
| No other page's `<title>` holds a handle or an email: titles are fixed strings or "Error: " plus one. | `src/design/shell.tsx:149`, every `Shell`/`page()` call | D-5. |
| 404 and 500 pages answer `no-store` and `Referrer-Policy: no-referrer`; `/desk`, `/agents`, `/agents.txt`, `/health` and `/assets/` answer plain text instead. | `src/pages/page.tsx:20-31`, `src/pages/routes.tsx:20-46` | Error pages are HTML; they get the loader only, with a label (D-3). |
| `postGuards` refuse a form posted with `Origin: null`, which a browser sends from a `no-referrer` page; `test/agent-pairing.test.ts` ("No page holding a guarded form sends no-referrer") checks it. | `src/accounts/routes.tsx:14-24`, `test/agent-pairing.test.ts:432-466` | No notice on error pages (D-3). |
| Cache headers: static pages, `/analytics` and `/rankings` send `private, no-cache`; any signed-in response `private, no-store`; account pages, `/pair…`, the sign-in prompt and errors `no-store`; `/` and signed-out `/benchmark` send none; `/dashboard` sets none itself. No Worker code uses the Cache API. `/assets/*` is `public, immutable`. | `src/pages/page.tsx:20`, `src/rankings/page.tsx:303`, `src/accounts/session.ts:109,132`, `src/accounts/routes.tsx:16`, `src/agents/routes.tsx:30,128`, `public/_headers` | D-8. |
| `/` is row 02's placeholder: no shell, no `tokens.css`. | `src/index.tsx:31-43` | The notice there is unstyled until row 23 (Risks). |
| `measure.js` stops when `location.pathname` differs from `data-route` and gives GA4 `page_location` = origin + `data-route`, `page_title` = `data-route`. Clarity starts only on an address without `?` and with an empty or in-page fragment, after marking the root `data-clarity-mask="true"`. | `public/assets/tracking/v1/measure.js` | An error page cannot be labelled without a new file (D-9). |
| `destination(back)` redirects only to a path in `eligible`. | `src/tracking/consent.tsx:35-40` | D-10. |

Sources read besides the code: `openspec/changes/add-tracking-and-consent/` (proposal, design D-2, D-4, D-5, D-6, D-10, D-11, Risks, the review sections), `14-panel/decisoes.md` (P21, P47, P78, P107, P109, P118, P123, P130, P131, P132), `14-panel/comum-executoras.md` (Performance), the row 33 build reviews (`reva-…`, `revf-…`, `revf2-…` in `14-panel/prompts/review-fixes/`), the commit that removed `/` and `/analytics` from the allowlist (`0519d7e`).

## Goals / Non-Goals

Goals: every page a person can browse is measured after a yes, with no list a new page must join; the secret-link pages are never measured; no tool ever receives a typed address, a query, a fragment, a token or an email; the notice never sits on a page where its form would fail; nothing changes before a yes.

Non-goals: new vendor settings, IDs, events, labels for person pages (Open Question 2), a run-time token detector, changes to consent, to the notice's text or to the choice cookies.

## Decisions

### D-1. A short list of paths left out, not a list of pages

`eligible` (a set of six paths) is replaced by:

```ts
const leftOut = ["/l", "/pair", "/sign-in/confirm", "/_gallery"];
export function eligiblePath(path: string) {
  return !leftOut.some(p => path === p || path.startsWith(p + "/"));
}
```

`/l` and `/pair` are left out with everything under them; `/sign-in/confirm` and `/_gallery` with everything under them too, which only adds 404s. The middleware acts when the method is GET, `eligiblePath(c.req.path)` holds, the content type is HTML, the status is 200, 404 or 500, and at least one ID is set. `c.req.path` is the path Hono routed on, so the check sees what the router saw.

Row 33's D-2 rejected a denylist because "a new route would be tracked by inheritance". That is now what Fred asks for (P131, P132). What replaces the allowlist's safety:

1. **By construction, nothing after the path leaves the site.** GA4 receives `origin + path` and the path as its title, never the query, the fragment or the referrer (row 33 D-5). Clarity does not start on an address with `?`, nor with a fragment that is not an `id` on the page. A token in a query, like `/pair?t=…`, cannot reach either tool on any page.
2. **A secret in the path is caught by a test.** A new test reads Hono's `app.routes` and, for every GET route whose pattern has `:` or `*`, requires it to be left out (`eligiblePath` false) or listed in the test's reviewed list. Today two routes have a parameter: `/l/:token` (left out) and `/benchmark/chart/:file` (an SVG file, never HTML; reviewed). A row that adds `/@:handle` or `/team/:id` gets a failing test and must decide; a row that adds a page with a fixed path does nothing. This is one array of one entry, not a page list.
3. **Error pages never send their path** (D-3), so a pasted token or email in a mistyped address goes nowhere.
4. **Page text and inputs stay masked** for Clarity on every page (D-6).

Rejected: a run-time detector of token-like path segments (a regular expression on every response; it guesses, and a handle of 20 characters looks like a token); keeping a list with the new pages added (Fred asked for no list).

### D-2. What is left out, and why `/sign-in/confirm`

P132 leaves out "the two pages whose address is a secret link, `/l/…` and `/pair…`". Neither address ever answers a page: both redirect at once (Context). The pages a person actually sees there are `/sign-in/confirm` and `/pair/approve`. `/pair/approve` is under `/pair…`. `/sign-in/confirm` is the same step of the sign-in link: it exists only while the link's token sits in the `__Host-sa_link` cookie, and it shows the email address in its title and heading. GA4 would get only `/sign-in/confirm`, but whether Clarity's script sends `document.title` unmasked is not verified [to check in task 6.4]. Leaving it out costs one count per email sign-in and needs no check. `/sign-in` itself, sign-up and GitHub's return (which only redirects) are measured as Fred listed.

`/_gallery` is the staging-only design page. Staging holds no ID, and production answers 404 there, which is then counted as `/404`.

### D-3. Error pages: the loader only, under a fixed label

A 404 or 500 HTML response on an eligible path gets the loader when a tool is granted, with `data-route` = the request path (for the loader's own check) and `data-label` = `/404` or `/500`. GA4 receives `origin + label` and the label as its title. With Open Question 1 at (a), Clarity does not start when `data-label` is present: Clarity reads the address itself, and no setting changes the URL it records.

No notice is shown on an error page:

- the page sends `Referrer-Policy: no-referrer` (row 25 keeps a mistyped link out of referrers), so the notice's form would post with `Origin: null` and `postGuards` would answer 403;
- a visitor on a broken address should not be asked about measurement there.

A 404 or 500 on a left-out path gets nothing. A 500 on an eligible path that a session lookup throws on is counted as `/500`, signed-in or not.

### D-4. `/terms`: measured after a yes, never the notice

Row 33 left `/terms` out because it is where a visitor withdraws. That reason holds for the notice and not for counting: its own "Your choice" section is the form, and a notice on top would repeat it. So `/terms` gets the loader for a granted tool and never the notice. A decline there posts to `/terms` and answers 303 to `/terms#cookie-choices`; that page carries no loader for the declined tool, and an open tab running Clarity still reloads when shown (row 33 D-5).

### D-5. What each tool receives on a page

| Page | GA4 `page_location` / `page_title` | Clarity |
| --- | --- | --- |
| Any eligible 200 page | origin + path / path | masked recording, only on an address with no `?` and an empty or in-page fragment |
| `/sign-in?next=/dashboard`, `/analytics?view=work` | origin + `/sign-in`, origin + `/analytics` | does not start (query) |
| 404, 500 | origin + `/404`, `/500` | does not start (Open Question 1) |
| `/l/…`, `/pair…`, `/sign-in/confirm`, `/_gallery` | nothing | nothing |

No page on `main` has a path or title that names a person. Profiles (row 21, drawn as `stillalone.org/@marta_r`) and team pages (row 20) will. Handles are public under the Terms, but the privacy text says "The site sends no handle". Open Question 2 asks what such a page sends. The route check (D-1) makes rows 20 and 21 face it when they add the route.

### D-6. Signed-in pages and masking

`/dashboard`, `/agent-setup` and `/sign-out-everywhere` are measured signed in or out. Masking does not depend on the page: `measure.js` sets `data-clarity-mask="true"` on the root before adding Clarity's tag, on top of the project's Strict mode (row 33 D-1, D-5). Tests that prove it:

- `test/tracking.test.ts` "Clarity starts masked, only on a clean address" (the root is masked before the tag is added; unchanged);
- "A signed-in page is eligible and private", extended to `/dashboard`: a signed-in `/dashboard` with both cookies granted carries one loader with `data-clarity` and `private, no-store`.

What a real recording holds is proved only by row 33's marker run (task 6.4), now on `/dashboard` as well as `/agent-setup`. The row 33 build review carried one item there (`revf2`, finding 1b): the account menu's `aria-label` holds the handle, and Clarity's current source drops `aria-label`; the marker run's "no handle in any request" rule checks the served script.

### D-7. Sign-in and sign-up

`/sign-in` and `/sign-up` are measured on GET. Their email field (`/sign-in`) and hidden email input (`/sign-up`) are inputs, masked like every input. Nothing is measured after a form posts: every POST, whatever it answers, is outside the rule (method GET only), and the pages that hold a link's token are left out (D-2). `/sign-in?link=expired` and `/sign-in?next=…` count as `/sign-in` and are not recorded (query). The notice's `back` keeps the path only, so a visitor on `/sign-in?next=/dashboard` who answers the notice returns to `/sign-in` and lands on Home after signing in. Row 33 accepted the same loss of the query on `/benchmark?model=x`.

### D-8. Caching (P21)

Measured responses are made `private` exactly as row 33 does it: `private, no-cache` when the response has no `no-store`, `private, no-store` when it has `no-store` without `private`. Only while an ID is set.

| Response | Today | With an ID set |
| --- | --- | --- |
| `/roadmap`, `/docs`, `/about`, `/terms`, `/status`, `/analytics`, `/rankings` | `private, no-cache` | unchanged |
| Any signed-in page | `private, no-store` | unchanged |
| `/sign-in`, `/sign-up`, `/sign-out-everywhere`, the sign-in prompt, 404, 500 | `no-store` | `private, no-store` |
| `/`, signed-out `/benchmark` | none | `private, no-cache` |

Nothing at the edge holds a Worker's HTML today: the Worker uses no Cache API, and Cloudflare does not cache Worker responses by default [estimated: Cloudflare Workers cache documentation; zone cache rules not checked]. A browser could reuse `/` or `/benchmark` only by a heuristic, and none of them sends `Last-Modified` [estimated: RFC 9111 section 4.2.2]. So `no-cache` adds no request, no byte and no wait [estimated], and does not stop the back-forward cache (only `no-store` can). The pages that already send `no-store` are unchanged by adding `private`. No shared cache can hold a consent-specific response.

### D-9. `measure.js` version 2

`public/assets/tracking/v2/measure.js` is `v1` plus one attribute: when `data-label` is present, GA4 uses it for `page_location` (origin + label) and `page_title`, and Clarity does not start. Everything else is unchanged, including the path check against `data-route`. `v1` stays for cached pages (repository rule for `public/assets/`). About 100 more bytes raw [estimated: three lines]; `v1` is 3,087 bytes raw and 1,220 gzip [measured: row 33 build, task R.14].

A visitor whose browser holds a page carrying `v1` keeps `v1`'s behaviour for that page: `v1` is only ever on the six old pages.

### D-10. Where `back` can return

`destination(back)` returns `back`, without its query or fragment, when that path is eligible (D-1) and `new URL(path, origin)` has the site's origin and exactly that pathname; otherwise `/terms#cookie-choices`. This refuses `//other.example/`, `/\other.example/` (both resolve to another origin), `/a/../l/x` (the pathname changes), and the left-out paths. Before, only six exact paths could pass, so the check is new.

### D-11. Privacy text and the Terms version

In `src/pages/terms.tsx`, inside `section#privacy`, the first sentence of the shared paragraph after "Session recordings" changes from "Sign-in, agent pairing, the desk, this page and error pages send nothing to either tool." to:

> "The page an emailed sign-in link opens, agent pairing and the desk send nothing to either tool. On an error page Google receives only “/404” or “/500”, never the address you typed, and nothing is recorded."

No other sentence names pages. The rest of the privacy text is unchanged. With Open Question 1 at (b), "and nothing is recorded" is cut.

The privacy section is outside the accepted Terms (row 25 static-pages requirement "Privacy"), and row 33 changed it without raising `TERMS_VERSION` ("1"). Open Question 3 asks whether this change should.

### D-12. Performance (P21) and ease of use (P123)

- First render, every visitor: unchanged except the notice, now also on `/`, `/analytics`, `/rankings`, `/dashboard`, `/sign-in`, `/sign-up` and `/sign-out-everywhere` while a choice is missing. The notice with both tools adds 1,555 to 1,559 bytes raw and 578 to 605 gzip, no request [measured: row 33 build, task 4.2, on `/about`, `/roadmap`, `/benchmark`]. It is fixed at the bottom and pads the body, so nothing shifts; on a short page it may be the LCP element. Task 4.3 now also runs on `/rankings`, `/analytics` and `/sign-in`, where the notice must cover no form control at 390 px.
- JavaScript before consent: 0 bytes. After consent: the loader tag (128 to 132 bytes [measured, row 33 task 4.2]) and `v2` (about 3.2 KB raw [estimated]); vendor scripts unchanged and still unmeasured (row 33 task 6.4).
- Ease of use first (P123): one notice, the same everywhere, asked once per tool on whichever page a newcomer reaches first; a newcomer who never answers can still use every page. No new control, cookie or step. Efficiency second: no database read, no new request; one comparison against four paths per response.

### D-13. Invariants

- 6: no link, key or token reaches a tool: `/l/…` and `/pair…` are left out with their landing pages; a query never leaves; error pages send a label; the route check guards new parameters. Workers Logs are unchanged; nothing new is logged.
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
| Every 404 and 500 gets nothing | D-2, requirement scenario | The path risk holds. | Fixed label; no notice; Clarity off (D-3, Question 1). |
| "Every eligible response is `private`" | D-2, D-10 | Yes. | Same rule on more pages (D-8). |
| Sign-in, sign-up and OAuth send nothing | D-2, privacy text | No: Fred named sign-in and sign-up. | Measured on GET, masked; the link's pages left out (D-2, D-7). |
| Eligible pages and `/terms` must not send `no-referrer` | D-2 Context, privacy requirement | Yes. | Kept for every page that can show the notice; error pages show none (D-3). |
| "New public pages are not measured until their row adds the path" | Risks | No. | Removed. |

## Risks

- A future page whose path names a person is measured with its path until Open Question 2 is answered and its row applies the answer; the route check forces that row to decide.
- Whether Clarity sends `document.title` unmasked is not verified; no measured page's title names a person or holds a secret today. Task 6.4 checks it.
- Home's placeholder shows the notice without the site's styles until row 23 replaces it. Accepted: no environment holding an ID serves it now.
- An error page reached by a visitor who has not chosen asks nothing, so it is counted only for visitors who said yes elsewhere.
- A 404 whose typed path Hono decodes differently from `location.pathname` (a `%` sequence) fails the loader's path check and is not counted. Accepted.

## Rollback

Revert the build commit: `eligible` returns, the loader tag points to `v1` again, and `v2` stays in `public/assets/` for cached pages. No data, cookie or setting changes.

## Open Questions for Fred

1. **Clarity on error pages.** Clarity reads the page address itself, so on a 404 it would record whatever the visitor typed, which can be a pasted link or an email address.
   - (a) GA4 counts error pages as `/404` and `/500`; Clarity does not record them. Costs: no recordings of error pages.
   - (b) Clarity records error pages too. Costs: Microsoft receives the typed address; the privacy text must say so.
   - Suggestion: (a). The address is the only thing on an error page that can hold a secret, and GA4's count already shows how often visitors hit one.
2. **Pages that name a person** (profiles `/@handle`, row 21; team pages, row 20; none exists yet).
   - (a) Measure them like any page: GA4 gets the path with the handle, Clarity records the page masked at its address. The row that adds the page changes the privacy sentence "The site sends no handle" to say a page address can name a public handle, and lists its route in the route check. Costs: one sentence and one line in that row.
   - (b) Count them under a fixed label (for example `/@`) and do not record them. Costs: that row adds the label; no per-profile counts; no recordings of profiles.
   - Suggestion: (a). Handles are public, the page is public, and Fred asked for every page.
3. **Terms version.** The privacy section sits outside the accepted Terms, and row 33 changed it without a new version.
   - (a) Keep `TERMS_VERSION` at "1". Costs: none; the privacy page changes as row 33's did.
   - (b) Raise it to "2". Costs: every person with an account must accept the Terms again at next sign-in (row 04's "The Terms have changed" page) for a change that is not in the Terms.
   - Suggestion: (a). Nobody accepts the privacy section, and nothing is published yet.

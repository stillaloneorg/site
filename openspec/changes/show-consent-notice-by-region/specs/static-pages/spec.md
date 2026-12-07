## MODIFIED Requirements

### Requirement: Static pages in the shell
The Worker SHALL serve `GET /roadmap`, `/docs`, `/about`, `/terms` and `/status` as HTML rendered with the shared shell, passing the theme from the `theme` cookie, the menu label of the page where the main menu has one (Roadmap, Docs, About), and the signed-in person's handle and points, without any database lookup beyond the session middleware's and the page's own reads. Each page SHALL set `Cache-Control: private, no-cache` unless the session middleware sets `private, no-store`. Its copy SHALL live in the page's JSX, SHALL show no invented figure, and SHALL link only to pages and anchors that exist or to the shell's agreed targets. Each page SHALL start its content with the same-origin versioned stylesheet `/assets/static-pages/v2/pages.css`, a page that needs a script SHALL load at most one same-origin versioned deferred script after it, and no page SHALL request anything from another origin on first render. When at least one measurement tool is on for the visitor under the tracking-and-consent capability (allowed, or not declined outside the consent regions), the page MAY also carry that capability's measurement loader (`/assets/tracking/v4/measure.js`, deferred, same-origin; pages cached with `/assets/tracking/v1/measure.js` or `/assets/tracking/v2/measure.js` keep it), which this limit does not count; it SHALL start no request before the page has painted. Every page SHALL keep the performance budget of the site-shell capability.

#### Scenario: Each page renders readable HTML with the correct account and menu state
- **GIVEN** each of `/roadmap`, `/docs`, `/about`, `/terms` and `/status`
- **WHEN** it is requested signed out with the cookie `theme=dark`, and again with a valid session for `marta_r` holding 48,210 points this month
- **THEN** both replies are 200 HTML with one `h1`, `data-theme="dark"`, and `Cache-Control` containing `private`
- **AND** the signed-out header shows "Sign in" and the signed-in header shows "@marta_r" and "48,210 pts"
- **AND** Roadmap, Docs and About mark their own main-menu link `aria-current="page"` and Terms and Status mark none
- **AND** the first element of `main` is a stylesheet link to `/assets/static-pages/v2/pages.css`
- **AND** every script, stylesheet, image and preload URL in the page resolves to the page's origin, and the page has the shell's inline script plus at most one deferred script under `/assets/static-pages/v1/`, not counting the measurement loader of a visitor for whom a tool is on

### Requirement: Privacy
The Terms page SHALL hold, outside the accepted Terms, a privacy section with `id="privacy"` that says: the email address is private and used today only for sign-in, and later also for account-deletion confirmations and gift receipts; the handle is public, and after deletion past Git commits keep it with a project no-reply address; each cookie the site sets, by name, purpose and lifetime (theme, session, email link, sign-up, GitHub sign-in, pairing, the two visit-measurement choices); the cookies Google Analytics and Microsoft Clarity set, each only while that tool is on under the tracking-and-consent capability (allowed, or not declined outside the consent regions), in separate lists; the visit-measurement and session-recording text and the choices of the tracking-and-consent capability; and that playing a film loads YouTube (Google) while the poster loads nothing from YouTube, whatever the measurement choices.

#### Scenario: Privacy explains current and later email uses, cookies and YouTube
- **WHEN** `/terms` is requested
- **THEN** a section with `id="privacy"` follows the Terms and is not inside them
- **AND** it names `theme`, `__Host-sa_session`, `__Host-sa_link`, `__Host-sa_signup`, `__Host-sa_oauth`, `__Host-sa_pair`, `__Host-sa_analytics` and `__Host-sa_recordings`, says the email is used today only to sign in, names deletion and receipts as later uses, says the handle is public, and says that playing a film loads YouTube (Google)
- **AND** it lists `_ga` and `_clck` apart from the site's own cookies and contains the element with `id="cookie-choices"`
- **AND** with a measurement ID set, it says Google Analytics's cookies are set "only while page counting is on" and Microsoft Clarity's "only while recordings are on"

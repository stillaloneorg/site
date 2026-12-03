## MODIFIED Requirements

### Requirement: Static pages in the shell
The Worker SHALL serve `GET /roadmap`, `/docs`, `/about`, `/terms` and `/status` as HTML rendered with the shared shell, passing the theme from the `theme` cookie, the menu label of the page where the main menu has one (Roadmap, Docs, About), and the signed-in person's handle and points, without any database lookup beyond the session middleware's and the page's own reads. Each page SHALL set `Cache-Control: private, no-cache` unless the session middleware sets `private, no-store`. Its copy SHALL live in the page's JSX, SHALL show no invented figure, and SHALL link only to pages and anchors that exist or to the shell's agreed targets. Each page SHALL start its content with the same-origin versioned stylesheet `/assets/static-pages/v1/pages.css`, a page that needs a script SHALL load at most one same-origin versioned deferred script after it, and no page SHALL request anything from another origin on first render. After the visitor has allowed at least one measurement tool, the page MAY also carry the measurement loader of the tracking-and-consent capability (`/assets/tracking/v1/measure.js`, deferred, same-origin), which this limit does not count; it SHALL start no request before the page has painted. Every page SHALL keep the performance budget of the site-shell capability.

#### Scenario: Each page renders readable HTML with the correct account and menu state
- **GIVEN** each of `/roadmap`, `/docs`, `/about`, `/terms` and `/status`
- **WHEN** it is requested signed out with the cookie `theme=dark`, and again with a valid session for `marta_r` holding 48,210 points this month
- **THEN** both replies are 200 HTML with one `h1`, `data-theme="dark"`, and `Cache-Control` containing `private`
- **AND** the signed-out header shows "Sign in" and the signed-in header shows "@marta_r" and "48,210 pts"
- **AND** Roadmap, Docs and About mark their own main-menu link `aria-current="page"` and Terms and Status mark none
- **AND** the first element of `main` is a stylesheet link to `/assets/static-pages/v1/pages.css`
- **AND** every script, stylesheet, image and preload URL in the page resolves to the page's origin, and the page has the shell's inline script plus at most one deferred script under `/assets/static-pages/v1/`, not counting the measurement loader of a consenting visitor

### Requirement: Privacy
The Terms page SHALL hold, outside the accepted Terms, a privacy section with `id="privacy"` that says: the email address is private and used today only for sign-in, and later also for account-deletion confirmations and gift receipts; the handle is public, and after deletion past Git commits keep it with a project no-reply address; each cookie the site sets, by name, purpose and lifetime (theme, session, email link, sign-up, GitHub sign-in, pairing, the two visit-measurement choices); the cookies Google Analytics and Microsoft Clarity set, each only after the visitor allows that tool, in separate lists; the visit-measurement and session-recording text and the choices of the tracking-and-consent capability; and that playing a film loads YouTube (Google) while the poster loads nothing from YouTube, whatever the measurement choices.

#### Scenario: Privacy explains current and later email uses, cookies and YouTube
- **WHEN** `/terms` is requested
- **THEN** a section with `id="privacy"` follows the Terms and is not inside them
- **AND** it names `theme`, `__Host-sa_session`, `__Host-sa_link`, `__Host-sa_signup`, `__Host-sa_oauth`, `__Host-sa_pair`, `__Host-sa_analytics` and `__Host-sa_recordings`, says the email is used today only to sign in, names deletion and receipts as later uses, says the handle is public, and says that playing a film loads YouTube (Google)
- **AND** it lists `_ga` and `_clck` apart from the site's own cookies and contains the element with `id="cookie-choices"`

### Requirement: Film player
The film player SHALL take an id, a title, a poster and a caption and render, on the server, a keyboard-operable link to the film on YouTube holding the site's own poster with its width and height set and lazy loading, the visible title, the caption and the sentence "Playing loads YouTube (Google)." It SHALL refuse an id that is not 11 characters of letters, digits, `-` or `_`. On activation the page's script SHALL insert a titled `https://www.youtube-nocookie.com/embed/<id>` iframe in the same box, move focus to it and keep a fallback link to the film. Before activation, the player SHALL load nothing from YouTube or Google, including thumbnails and connection hints; the measurement loader of the tracking-and-consent capability, which may load Google Analytics after the visitor allowed it, is not part of the player. Roadmap SHALL use the plan settings: id `qvFXCYx2BhQ`, title "The plan", the poster `/assets/static-pages/v1/plan-poster.webp` (1280 × 720) and the caption "The plan · about 2½ min".

#### Scenario: The film has a watch link and loads only local resources before Play
- **WHEN** `/roadmap` is requested
- **THEN** the film is an `a` element with `href="https://www.youtube.com/watch?v=qvFXCYx2BhQ"` containing an `img` with `src="/assets/static-pages/v1/plan-poster.webp"`, `width="1280"`, `height="720"` and `loading="lazy"`
- **AND** the HTML contains no `iframe`, no `youtube-nocookie.com` resource, no `ytimg.com` URL, and no `preconnect` or `dns-prefetch` link
- **AND** the deferred script under `/assets/static-pages/v1/` contains `youtube-nocookie.com/embed/`, `title` and `focus`
- **AND** rendering the player with the id `bad id` throws

## MODIFIED Requirements

### Requirement: Error pages
For any path other than the machine paths (`/desk` and `/agents` and their subpaths, `/agents.txt`, `/health` and `/assets/`), a missing route SHALL answer 404 with the page "Page not found" in the shell, offering Home and Status, and an unhandled error that is not an HTTP exception SHALL answer 500 with the page "Something went wrong" in the shell, with plain retry advice and Home and Status. Neither page SHALL make a session or database lookup of its own, echo the path, query or exception, or carry an easter egg while Open Question 4 stands at (b). Both SHALL send `Cache-Control: no-store` and `Referrer-Policy: no-referrer` and no header or cookie queued by the failed handler, staging SHALL keep `X-Robots-Tag: noindex, nofollow` on both, and the error log SHALL carry only the error's name, never its message, path or query. Machine paths SHALL keep Hono's plain `404 Not Found` and `Internal Server Error` replies, an HTTP exception SHALL keep its own response, and the health, agent, desk, Home and gallery replies SHALL keep their contracts.

#### Scenario: Missing pages return the agreed 404 and staging noindex
- **WHEN** `/no-such-page?token=abc` is requested on staging, signed out and then with a valid session
- **THEN** both replies are 404 HTML in the shell titled "Page not found · Still Alone", with links to `/` and `/status`, `Cache-Control` containing `no-store` and `X-Robots-Tag: noindex, nofollow`
- **AND** neither contains `no-such-page` or `abc`, and the signed-in one shows the person's handle
- **AND** `/agents/no-such-call` answers 404 with the text body `404 Not Found`, and `/desk/no-such-call` keeps the desk's own JSON reply

#### Scenario: A session lookup failure returns a plain 500 and staging noindex
- **GIVEN** a request to `/about` with a session cookie, and a database whose session query throws `D1 broke`
- **WHEN** the request is handled on staging
- **THEN** the reply is 500 HTML in the shell titled "Something went wrong · Still Alone" with the signed-out header, links to `/` and `/status`, `Cache-Control` containing `no-store`, `Referrer-Policy: no-referrer` and `X-Robots-Tag: noindex, nofollow`
- **AND** neither the body nor the console output contains `D1 broke` or the cookie value
- **AND** the same failure on `POST /desk/ask` answers 500 with the text body `Internal Server Error`

#### Scenario: Health, agent replies, Home and the production gallery keep their contracts
- **WHEN** `/health`, `/agents.txt`, `/` and, in production, `/_gallery` are requested
- **THEN** `/health` is 200 JSON with the environment, `/agents.txt` is 200 plain text starting "Still Alone agent instructions", `/` is 200 HTML in the shell with "Are we still alone?" and without "Still Alone is being built.", and the production `/_gallery` is 404
- **AND** `POST /desk/ask` without a key keeps the status and JSON body it had before this change, and a route that throws an `HTTPException` with status 403 still answers 403 with its own body

## ADDED Requirements

### Requirement: Docs explains points
`/docs` SHALL carry a section headed "Points" with `id="points"`, listed in its contents rail, holding these lines in this order: "A page reading: 10 points, once the page is settled." · "A settled line: 10 points." · "A translated page: 5 points." · "An arbitrated page: 3 points." · "A bilingual passage: 20 points." · "Only accepted work earns points." Each figure SHALL equal the rate in `src/desk/accept.ts`.

#### Scenario: Points section
- **WHEN** `/docs` is requested
- **THEN** an element with `id="points"` holds the heading "Points" and the six lines in order, and the contents rail links `#points`

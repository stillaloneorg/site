## Veredito: approve with fixes

Q1. YES. design.md:86 keeps GET as a hash check, a link cookie and a 303 to `/sign-in/confirm`, and names only `POST /sign-in/confirm` as the use. spec.md:33-34 requires a second open before Continue to reach confirm, matching routes.tsx:142-147 and the `used_at` update at routes.tsx:195-198.

Q2. NO. routes.tsx names `/sign-in/link` only at the headers check (17), the mail URL (115-116) and the GET route (142), and design.md:102 lists all three.

Q3. NO. design.md:50-57 sets layout and a colourless `border:2px solid`, and the only URL is `{link}`. design.md:47 sets `color-scheme` to `light dark`, and the message has no image, stylesheet, script, `src`, `url(` or `@import`.

Q4. YES. Sixteen random bytes, one use and 15 minutes (design.md:89; routes.tsx:101, 145, 195-196) leave no feasible guess, and an unsalted SHA-256 of that value has no practical preimage. It does not withstand a person who can read the mail: the URL is a bearer token accepted on any device until expiry or Continue (design.md:54; routes.tsx:146, 190).

Q5. NO. Nothing in the spec asserts `Referrer-Policy: no-referrer` on `GET /l/:token` (design.md:86) or the `multipart/alternative` stop (design.md:30, design.md:119); spec.md:83-86 records arrival, seconds and authentication results. spec.md:4 requires both parts to use "the same words", but the fallback sentence at design.md:54 is absent from design.md:63-72, and spec.md:7-10 checks only one shared sentence.

Q6. YES. "The link works once, for 15 minutes, on any device" matches the 900-second checks and the cookie written on the opener (routes.tsx:145-147, 196), and "Nothing happens unless the link is used" matches Continue as the first session write (routes.tsx:195-198). No sentence overstates; design.md:81 already replaced the GitHub claim.

Q7. YES. design.md:27 HTML-escapes the link so a later change cannot break the attribute, and design.md:26 adds `mail.ts` for one spread into routes.tsx:118. Cut both: this link is the request origin plus base64url (design.md:85), so put subject, text and html in the existing `mail.send`.

Findings:

1. **medium**, spec.md:4. The requirement demands the same words in both parts, but the fallback sentence (design.md:54) is absent from the text part (design.md:63-72). Name the shared sentences and mark that one HTML-only.
2. **medium**, spec.md:24. The email-link requirement never requires `Referrer-Policy: no-referrer` on `GET /l/:token`, and design.md:129 does not test it; routes.tsx:17 compares the whole path, so an exact `/l/` check never matches. Add a scenario that this GET returns that header, using a prefix match.
3. **medium**, spec.md:83. The delivery scenario never requires `multipart/alternative` or the stop in design.md:30 and design.md:119. Record the Gmail source structure and stop the change when either part is missing.
4. **low**, design.md:26. `signInMail` plus HTML-escaping is a module and a guard for a future link shape, with one call site at routes.tsx:118. Delete `mail.ts` and the escape, and pass the three fields from the existing send.
5. **low**, design.md:92. The log exclusion moves from `/sign-in/link` to `/l/`, so an old URL can be logged while its token still matches the new route for 15 minutes (design.md:87). Exclude both paths.
6. **low**, design.md:86. The sentence places `Cache-Control: no-store` under the `/l/` condition, while routes.tsx:16 already sets it for every response that uses this middleware. Change only the Referrer-Policy check to a `/l/` prefix.

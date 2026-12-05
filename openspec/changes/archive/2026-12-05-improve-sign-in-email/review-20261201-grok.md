# Review of the proposal, 2026-12-01

One round by Grok high (`grok-run`, read-only, three files: `design.md`, `specs/sign-in/spec.md` and `src/accounts/routes.tsx`). Astra was skipped because Codex is near its weekly cap (decision P52). Verdict: **approve with fixes**. The raw answer is in `review-20261201-grok-raw.md`.

The closed questions: the scanner-safe rule holds (Q1); D-4 misses no use of the old path (Q2); the HTML breaks neither invariant 10 nor the no-external-resource rule (Q3); 128 bits is enough, and the residual risk is that anyone who reads the mail holds the link (Q4, the same as before); scenarios missed two behaviours (Q5, findings 2 and 3); the copy is accurate (Q6); `mail.ts` and the escape are more than needed (Q7, finding 4).

| # | Severity | Finding | Decision | What changed |
| --- | --- | --- | --- | --- |
| 1 | medium | The spec demands "the same words" in both parts, but the fallback sentence is HTML-only | Accepted | The spec names the two differences (button as "Sign in:" plus the link; no fallback sentence in text); D-2 says the same |
| 2 | medium | No scenario requires `Referrer-Policy: no-referrer` on `GET /l/:token` | Accepted | Added to "A new address gets a link and reaches sign-up"; D-3 says the check becomes a `/l/` prefix |
| 3 | medium | The delivery scenario does not record the `multipart/alternative` structure | Accepted | The "Delivery test" requirement and its scenario record it for Gmail; the stop stays in D-1 and task 5.2 |
| 4 | low | `mail.ts` and HTML escaping guard a future link shape and have one caller | Accepted | No new module; the existing `mail.send` gains the fields; no escaping (D-1) |
| 5 | low | Workers Logs should exclude both `/sign-in/link` and `/l/` | Rejected | Workers Logs are off, the old path is no longer served, and any change that turns logs on comes long after the 15-minute window |
| 6 | low | D-3 placed `Cache-Control: no-store` under the `/l/` condition, but the middleware already sets it everywhere | Accepted | D-3 says that only the Referrer-Policy check changes |

`openspec validate improve-sign-in-email --strict` was green after the edits.

After the review, Fred added the page layout (decision P56). It is D-8 and the requirement "Sign-in pages use a narrow column". Grok did not review it, and it goes to the integrator's review with the rest.

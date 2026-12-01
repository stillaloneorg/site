# Final review: Fable, 2026-12-01

Checked against the merged row 02 and 03 source snapshot. The final reviewer judged the first review's findings 8 (concurrent Terms-only posts) and 10 (staging admission through Cloudflare Access) correctly rejected. The Astra matrix records that earlier review.

| # | Decision | File and section changed |
|---|---|---|
| 1 | accepted and applied | `tasks.md` §§3–5 put session and cookie creation in 3.3. The session and GitHub deletion checks are separate scenarios in `specs/sign-in/spec.md`. |
| 2 | accepted and applied | `design.md` A2, D-1 and D-6 list the optional Field props, rendering test and error-notice wrapper. `proposal.md` Impact and `tasks.md` §3 name the shared edit. |
| 3 | accepted and applied | `design.md` A1, A8 and D-11 use the shell’s optional user, displayed @ and current UTC ledger month. `specs/sign-in/spec.md` Header and task 4.1 check the figure. |
| 4 | accepted and applied | `design.md` D-6, D-15 and Q4 reserve both project names and the role and route names. `specs/accounts/spec.md` Handle, `specs/sign-in/spec.md` Delivery and tasks 7.3, 7.5 and 8.3 cover the operator assignment. |
| 5 | accepted and applied | `design.md` D-1 and D-5 distinguish handle, email and GitHub id conflicts. `specs/accounts/spec.md` Handle and tasks 3.1 and 3.3 check rollback and the neutral restart. |
| 6 | accepted and applied | `design.md` D-12, `specs/sign-in/spec.md` Sessions and task 4.3 delete links and pending rows before the email is cleared. |
| 7 | accepted and applied | `design.md` D-1 and D-11, `specs/sign-in/spec.md` Signed-out card and task 4.3 restrict return addresses and test the referrer fallback. |
| 8 | accepted and applied | `design.md` D-11, `proposal.md` Impact and task 4.3 type the optional person through Hono module augmentation in the accounts directory. |
| 9 | accepted and applied | `design.md` D-1 and D-9, `specs/sign-in/spec.md` Sessions and task 4.2 include pending rows in sign-out everywhere and use the same Origin check for all form POSTs. |
| 10 | accepted and applied | `design.md` Context cites task 7.2 for secrets and D-8 cites 8.3 for the production launch condition. D-14 still points to the Lighthouse check in 6.4. |
| 11 | accepted and applied | `design.md` Risks / Trade-offs records Terms history, forwarded links, recycled addresses and unlimited requests across addresses. |
| 12 | accepted and applied | `design.md` A5 and D-5 and task 3.3 put the caller-prepared event insert with its receipt first in the statement array. |
| 13 | accepted and applied | `design.md` A6, D-9 and D-14 and task 4.2 await the hourly last-seen write in the request. |
| 14 | accepted and applied | `design.md` A7, `proposal.md` Impact and tasks 3.2 and 9.2 start at 0002 and give renumbering to the second change to merge. |
| 15 | accepted and applied | `design.md` Context, D-11 and D-12, `proposal.md` Impact and tasks §§3–4 locate the row 04 block and the three deletes in the desk's deleteAccount function. |
| 16 | accepted and applied | `design.md` D-11, `specs/sign-in/spec.md` Signed-out card and task 4.3 use a guard without a return-path option. Row 06 owns pairing. |
| 17 | accepted and applied | `design.md` D-4 and D-5, `specs/sign-in/spec.md` GitHub sign-in and task 5.1 link at match time and leave the GitHub id out of Terms-only state. |
| 18 | accepted and applied | `design.md` D-12 drops the email/creation-time index from the proposed link schema. |
| 19 | accepted and applied | `design.md` D-1 and D-4, `proposal.md` What Changes, `specs/sign-in/spec.md` GitHub sign-in and tasks 5.1 and 5.2 refuse an unmatched user without a verified email. |
| 20 | accepted and applied | `design.md` Open Questions records the seven defaults for Fred to confirm. Tasks 2.1 and 7.4 scope the company-name and inbox dependencies to production and the delivery test respectively. |
| 21 | accepted and applied | `design.md` D-14 accepts the back/forward cache cost of private, no-store on signed-in pages. Tasks 4.1 and 6.3 check the header. |

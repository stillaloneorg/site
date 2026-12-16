## 1. Sign-in flow
- [x] 1.1 Draw three layouts, pick one and note why; the owner may switch.
- [x] 1.2 Rebuild the flow's pages with the accounts stylesheet; keep one Terms component for sign-up and `/terms`.
- [x] 1.3 Test the layout class, its stylesheet and the error notice; the equal-Terms and no-script tests stay green.

## 2. Review's scan frame
- [x] 2.1 Decide in `pairedLine` whether the place can be trusted (kind, length, agreement of the readings).
- [x] 2.2 Show the strip with a band, or the whole page with "place uncertain"; ship `review/v5`.
- [x] 2.3 Test the trusted and untrusted cases, the zoom's centre, the size limits and the cached versions' bytes.

## 3. Review's rail
- [x] 3.1 Count by collection, in one statement, the lines Review can offer a signed-in person.
- [x] 3.2 Test signed in, signed out, a paused collection, a scan that cannot be shown and own lines.

## 4. Close
- [x] 4.1 Update `CLAUDE.md`, `AGENTS.md`, `README.md`, `docs/decisions.md` and `docs/settle-queue-cost.md`.
- [x] 4.2 Screenshots before and after at 1440 px and 390 px.
- [ ] 4.3 On staging, check the default view on real forms and typed pages and adjust the limits if the line is out of sight.

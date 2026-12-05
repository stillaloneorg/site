# Cross-review matrix: `add-design-system`, Astra high, 2026-12-01

- **Reviewer.** `codex/gpt-6.2-astra/high` on Codex account C, in one read-only round.
- **Files.** The prompt is kept in the planning folder, outside this repository; the raw output is in `review-20261201-astra-raw.md`.
- **Grok.** Skipped, because it had no quota until 2026-12-03 (board decision P6).
- **Verdict.** Approved with changes.
- **Count.** 15 findings, 2 of them high. After the final review, 12 were accepted, 2 were accepted in part and 1 was rejected. The evidence for every finding was checked against the disk before it was decided.

| # | Sev | Finding (short) | Decision | What changed or why not |
|---|---|---|---|---|
| 1 | high | Static assets bypass the Worker, so staging stylesheets lose `noindex`. | Accepted | `public/_headers` sets `X-Robots-Tag` on `/assets/*` (D-2). A new scenario covers it, and task 5.4 checks it with `curl -sI`. |
| 2 | high | The "every page" wording catches the placeholder at `/`. | Accepted | R1, R5 and the shell requirements now cover "every page rendered with the shared shell". |
| 3 | medium | At 390 px the handle is hidden, so the ellipsis case cannot occur there. | Accepted | Truncation is checked at 1440 px. At 390 px the check uses the open compact menu and a table card. Task 4.1 was extended. |
| 4 | medium | Copying `.fi:focus` removes the keyboard outline. | Accepted | Fields also draw `--ice-crystal-halo` on `:focus-visible` (D-8 and the Form fields requirement). |
| 5 | medium | The scripts-off and query-parameter scenarios are imprecise. | Accepted | The scenarios now name the cookie and the viewport. With scripts off, Enter opens and closes the menus. With scripts on, Escape closes them. The gallery test checks that the query parameter wins over a cookie. |
| 6 | medium | The raw glob is underspecified, and the fallback splits the tests. | Accepted | D-14 now names the glob options, the test-local types and a non-empty glob assertion. Task 3.1 reports a fallback only if the raw glob fails. |
| 7 | medium | The contrast scenario pairs white on white, and the error minimum is 5.39, not 5.4. | Accepted | The scenario lists D-14's exact pairs and compares unrounded ratios. Open Question 1 now says 5.39:1. |
| 8 | medium | The skip link's activation and the heading order are not checked. The footer uses `h4`. | Accepted | The Tab scenario activates the skip link. The footer titles become `h2` styled as the mockup's `h4` (D-11). Task 4.1 was extended. |
| 9 | medium | "The totals" would pull in "0 aliens confirmed" and stale counts. | Accepted | D-13 lists the exact fixtures, and the gallery requirement points to that list. |
| 10 | medium | `/about#method` has no approved anchor, and "Profile" is not the same page as "Profile and team". | Accepted in part | "Profile and team" and the avatar's "Profile" now go to `/account`, which leaves `/profile` free for row 21. The shell test checks every D-11 target. The fragments stay `#method` and `#verify`: `about.html`'s own footer links both to `#`, and `#s1` is the walkthrough, not "Method". Row 25 sets the anchors. |
| 11 | medium | Screenshots could be cropped, or could capture an error page. | Accepted | The script checks for a 200 with `curl -f` before capturing. Fred's review confirms that each image shows the footer. |
| 12 | low | Use one CSS file with a token section, and drop the measurement of the second request. | Rejected | R2 requires one tokens file, and the raw-colour check needs file-level separation without a build step. R8 asks for the request count anyway. The broken reference to task 6.4 is fixed (now 4.3). |
| 13 | low | Dark `--shadow` is 35 % black, not 7 %. The literal count is overstated. | Accepted | A new token, `--shadow-btn` (`rgba(0,0,0,.06)` in both themes), keeps the approved value. The Context row now limits the count to the rules this change copies. |
| 14 | low | `setka` should go on a real grid, not on `.wrap`. | Accepted (rejection overturned) | D-12 places `setka` on the footer's `.foot-grid` CSS grid. The page container keeps `.wrap`. |
| 15 | low | Drop the Open Questions gate, the per-box timing and the guard mutation. | Accepted in part | The guard-mutation step was dropped, because the 404 test already exercises the guard. The Open Questions stay: the prompt asks for each of them by name (error colour, fonts, staging address). Their defaults hold until Fred answers, so implementation is not blocked. Per-box timing is the programme's `[measured]` rule. |

## Final review, 2026-12-01 (Fable)

| # | Decision | File and section changed |
| --- | --- | --- |
| 1 | Accepted and applied | `specs/design-system/spec.md`, Buttons, Form fields and Staging-only gallery; `design.md` D-13; `tasks.md` 4.1. The gallery shows static examples and the manual check exercises the controls. |
| 2 | Accepted and applied | `design.md` D-14 and `tasks.md` 3.1. The gallery test covers missing, dark and unknown cookies and query precedence. |
| 3 | Accepted and applied | `design.md` D-13 and `tasks.md` 3.5. The gallery import and registration share the marked row 02 block. |
| 4 | Accepted and applied | `specs/site-shell/spec.md`, Current page marking; `design.md` D-14; `tasks.md` 3.1. Only the two copies of the current main item carry `aria-current`. |
| 5 | Accepted and applied | `specs/design-system/spec.md`, Tokens match the approved values; `design.md` D-14; `tasks.md` 3.1 and 4.5. Token values are tested before implementation. |
| 6 | Accepted and applied | `proposal.md`, Deviations from the prompt. Both the class-attribute exception and the spacing exception have reasons. |
| 7 | Accepted and applied | `design.md` D-13; `specs/design-system/spec.md`, Gallery screenshot script; `tasks.md` 5.4. The script defaults to localhost and takes an explicit staging URL. |
| 8 | Accepted and applied | `design.md` D-6. The script has three jobs. CSS switches the menu label. |
| 9 | Accepted and applied | `tasks.md` 3.7. Check both phone PNGs are 390 pixels wide. |
| 10 | Accepted and applied | `design.md` D-14 and `tasks.md` 3.1. Try the glob first and report a fallback only on failure. |
| 11 | Accepted and applied | `proposal.md`, What Changes; `design.md` D-4 and D-14; `specs/design-system/spec.md`, Design tokens. The raw-colour scan covers CSS only. |
| 12 | Accepted and applied | `design.md` D-9. Row 04 decides how to announce its first real error. |
| 13 | Accepted and applied | `design.md` D-12; `specs/design-system/spec.md`, Easter eggs stay in the source; `tasks.md` 3.3; Astra finding 14 above. The footer grid carries `setka` and the container keeps `.wrap`. |
| 14 | Accepted and applied | `proposal.md`, Notes for the owner. The hairline is visible before scrolling. |
| 15 | Accepted and applied | `design.md`, Open Questions; `tasks.md` 2.1. The staging binding is confirmed. Error colour and fonts stay open, with deferred font hosting a row 33 launch blocker. |

## Owner's answers, 2026-12-01

| Decision | Files and sections changed |
| --- | --- |
| Error colour (P20). Fred accepted `#B42318` in light and `#F97066` in dark. | `proposal.md`, What Changes and Notes for the owner. `design.md`, D-3, D-14 and Open Questions. `specs/design-system/spec.md`, Error colour. `tasks.md`, 2.1, 3.2 and 4.5. |
| Fonts self-hosted (P21). All four families load from the site's origin. | `proposal.md`, What Changes and Impact. `design.md`, D-14, D-15 and Open Questions. `specs/design-system/spec.md`, Self-hosted fonts. `tasks.md`, 3.1–3.3 and 4.1–4.3. |
| Performance budget (P21). Every page must meet the budget. | `proposal.md`, What Changes, Capabilities and Impact. `design.md`, D-2, D-6, D-14 and D-16. `specs/site-shell/spec.md`, Performance budget. `specs/design-system/spec.md`, Server-rendered pages without a client framework and Design tokens. `tasks.md`, 3.1–3.2, 4.1, 4.6 and 5.4. |

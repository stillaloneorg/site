# Cross-review matrix: `add-design-system`, Astra high, 2026-12-01

- **Reviewer.** `codex/gpt-6.2-astra/high` on Codex account C, in one read-only round.
- **Files.** The prompt is in `review-20261201-astra-prompt.md`; the raw output is in `review-20261201-astra-raw.md`.
- **Grok.** Skipped, because it had no quota until 2026-12-03 (board decision P6).
- **Verdict.** Approved with changes.
- **Count.** 15 findings, 2 of them high. 12 were accepted, 1 was accepted in part and 2 were rejected. The evidence for every finding was checked against the disk before it was decided.

| # | Sev | Finding (short) | Decision | What changed or why not |
|---|---|---|---|---|
| 1 | high | Static assets bypass the Worker, so staging stylesheets lose `noindex`. | Accepted | `public/_headers` sets `X-Robots-Tag` on `/assets/*` (D-2). A new scenario covers it, and task 5.4 checks it with `curl -sI`. |
| 2 | high | The "every page" wording catches the placeholder at `/`. | Accepted | R1, R5 and the shell requirements now cover "every page rendered with the shared shell". |
| 3 | medium | At 390 px the handle is hidden, so the ellipsis case cannot occur there. | Accepted | Truncation is checked at 1440 px. At 390 px the check uses the open compact menu and a table card. Task 4.1 was extended. |
| 4 | medium | Copying `.fi:focus` removes the keyboard outline. | Accepted | Fields also draw `--ice-crystal-halo` on `:focus-visible` (D-8 and the Form fields requirement). |
| 5 | medium | The scripts-off and query-parameter scenarios are imprecise. | Accepted | The scenarios now name the cookie and the viewport. With scripts off, Enter opens and closes the menus. With scripts on, Escape closes them. The gallery test checks that the query parameter wins over a cookie. |
| 6 | medium | The raw glob is underspecified, and the fallback splits the tests. | Accepted | D-14 now names the glob options, the test-local types and a non-empty glob assertion. The fallback keeps all four checks inside `npm test`. |
| 7 | medium | The contrast scenario pairs white on white, and the error minimum is 5.39, not 5.4. | Accepted | The scenario lists D-14's exact pairs and compares unrounded ratios. Open Question 1 now says 5.39:1. |
| 8 | medium | The skip link's activation and the heading order are not checked. The footer uses `h4`. | Accepted | The Tab scenario activates the skip link. The footer titles become `h2` styled as the mockup's `h4` (D-11). Task 4.1 was extended. |
| 9 | medium | "The totals" would pull in "0 aliens confirmed" and stale counts. | Accepted | D-13 lists the exact fixtures, and the gallery requirement points to that list. |
| 10 | medium | `/about#method` has no approved anchor, and "Profile" is not the same page as "Profile and team". | Accepted in part | "Profile and team" and the avatar's "Profile" now go to `/account`, which leaves `/profile` free for row 21. The shell test checks every D-11 target. The fragments stay `#method` and `#verify`: `about.html`'s own footer links both to `#`, and `#s1` is the walkthrough, not "Method". Row 25 sets the anchors. |
| 11 | medium | Screenshots could be cropped, or could capture an error page. | Accepted | The script checks for a 200 with `curl -f` before capturing. Fred's review confirms that each image shows the footer. |
| 12 | low | Use one CSS file with a token section, and drop the measurement of the second request. | Rejected | R2 requires one tokens file, and the raw-colour check needs file-level separation without a build step. R8 asks for the request count anyway. The broken reference to task 6.4 is fixed (now 4.3). |
| 13 | low | Dark `--shadow` is 35 % black, not 7 %. The literal count is overstated. | Accepted | A new token, `--shadow-btn` (`rgba(0,0,0,.06)` in both themes), keeps the approved value. The Context row now limits the count to the rules this change copies. |
| 14 | low | `setka` should go on a real grid, not on `.wrap`. | Rejected | `.wrap` is the page's layout grid: the 1440 px column with gutters that every section sits on. The footer grid is one local grid among many. |
| 15 | low | Drop the Open Questions gate, the per-box timing and the guard mutation. | Accepted in part | The guard-mutation step was dropped, because the 404 test already exercises the guard. The Open Questions stay: the prompt asks for each of them by name (error colour, fonts, staging address). Their defaults hold until Fred answers, so implementation is not blocked. Per-box timing is the programme's `[measured]` rule. |

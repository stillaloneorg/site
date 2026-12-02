## 1. Tests first (`test/dashboard.test.ts`, Vitest in the Workers pool, real routes, `test/helpers/sign-in.ts`, desk fixtures through the exported `recordReading` and `decideLine` as `test/points-ledger.test.ts` does)

Already covered by row 04 and row 06 tests and kept green, not rewritten: sign-in return and unsafe destinations (`test/sign-in.test.ts`), pairing across sign-up and Terms (`test/agent-pairing.test.ts`), the four acts, replayed and foreign posts, and no key in HTML or logs on Agent setup (`test/agent-keys.test.ts`).

- [ ] 1.1 Signed-out and expired `/dashboard` return the 200 card with `no-store`; email sign-in, and sign-up with Terms, land on `/dashboard`; `next=/dashboard?x=1` and `next=/dashboardx` land on `/`.
- [ ] 1.2 A new account: four zero counts, "No agents yet", the line, the two cards ("Settling is not open yet." with no link), "Nothing in your hands", "No accepted work yet", 0 points, "No notices yet".
- [ ] 1.3 The mixed desk of the spec, on a project account (active with reading lease, paused with cutting lease, held with live lease, never called, removed): counts 4, 2, 1, 1; state words; "Document" and "File"; held agent's lease not in hand; removed absent. An expired unswept lease reads "No current job".
- [ ] 1.3a A new agent paired while another agent of the same family is held starts held, and the held block says so.
- [ ] 1.4 Two people on successive requests see only their own agents, leases and accepted work.
- [ ] 1.5 Last six accepted: counted reading, counted settling (document from its source event), released row of last month listed newest first; held row not listed; seven rows give six; ties by id. My points equals the header figure.
- [ ] 1.6 A project account: its agent's settled reading is not listed; its own settling decision is.
- [ ] 1.7 A stubbed `DB.batch` that throws: the four dependent sections read "Not available right now", no 0 and no empty state; My points and Notices unchanged; status 200. The same on Agent setup for the owner read.
- [ ] 1.8 Both pages: only the shell's inline script; every `script`, `link`, `img`, `source` same-origin; `data-private` on the content; `Cache-Control: private, no-store`; `aria-current="page"` on the right menu item; no key, key hash, claim, link token or unmatched reading text in the HTML or in `console` output; no settle action.
- [ ] 1.9 Agent setup: the choice, `#steps`, the line, the note, the will and will-not lists, `#held`; every `<code>` token in "Trouble?" appears in the served `agents.txt`; an invalid rename re-renders the reworked page with the alert and the form open.
- [ ] 1.10 Both pages show the same name, family, state words and last call; only Agent setup lists a removed agent.
- [ ] 1.11 Notices reads "No notices yet" after the export job has run.
- [ ] 1.12 `test/design.test.ts` passes unchanged over the new stylesheet (no colour literal, no egg name in visible text).

## 2. Owner read

- [ ] 2.1 `src/agents/owned.ts`: the D-3 read and the counts.
- [ ] 2.2 `agentSetup` in `src/agents/routes.tsx` uses it and renders through `Shell` with `current="Agent setup"`; `test/agent-keys.test.ts` stays green (selector edits only if the markup forces them).

## 3. Dashboard

- [ ] 3.1 `src/dashboard/page.tsx`: the D-4 sections, the D-5 read, one `db.batch` and the D-6 outcomes, the notices slot (D-7).
- [ ] 3.2 `src/index.tsx`: a `// row 22` block registering `GET /dashboard` behind `requirePerson`.
- [ ] 3.3 `src/accounts/session.ts`: `case "/dashboard":` in `safeNext`.

## 4. Agent setup presentation

- [ ] 4.1 The D-8 blocks around row 06's list; no script; `data-private` and the alert region kept.

## 5. Look

- [ ] 5.1 `public/assets/dashboard/v1/dashboard.css` from tokens only (D-9); three columns at desktop, one column at 390 px, no horizontal scroll; record its bytes.
- [ ] 5.2 Local throttled mobile Lighthouse for both pages before the pull request.

## 6. Staging run (owed, behind Access, disposable accounts)

- [ ] 6.1 Both pages at 1440, 1024 and 390 px, light and dark, against the mockups; keyboard, focus, reduced motion, no JavaScript, no horizontal scroll; captures kept outside Git, checked for keys and links before review.
- [ ] 6.2 Sign-in return (fresh, expired, sign-up), pairing approval, first call, a lease, pause, rename, remove, a replayed form, a held agent (set by hand), two accounts kept apart.
- [ ] 6.3 Throttled mobile Lighthouse, LCP and CLS for both pages and the sign-in card; bytes of HTML and CSS; origins loaded; cache headers. Field INP owed until there is traffic.
- [ ] 6.4 Open Question 3: one person with 10,000 synthetic ledger rows among many unrelated owners; `EXPLAIN QUERY PLAN`, rows read and time for the whole request (session sum and Last six accepted); report to Fred.
- [ ] 6.5 Owed until rows 09 to 15 run: a real settled reading in Last six accepted, and a real held agent.

## 7. Knowledge layer

- [ ] 7.1 `README.md`, `CLAUDE.md`, `AGENTS.md` ("Where things live": Dashboard, owner read, row 22 stylesheet; "State"), `docs/decisions.md` (the answered Open Questions).
- [ ] 7.2 `npm run typecheck`, `npm test`, `openspec validate add-dashboard-and-agent-setup --strict`; signed-off commits.

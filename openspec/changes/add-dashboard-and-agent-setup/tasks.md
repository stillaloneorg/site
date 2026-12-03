## 1. Tests first (`test/dashboard.test.ts`, Vitest in the Workers pool, real routes, `test/helpers/sign-in.ts`, desk fixtures through the exported `recordReading` and `decideLine` as `test/points-ledger.test.ts` does)

Already covered by row 04 and row 06 tests and kept green, not rewritten: sign-in return and unsafe destinations (`test/sign-in.test.ts`), pairing across sign-up and Terms (`test/agent-pairing.test.ts`), the four acts, replayed and foreign posts, and no key in HTML or logs on Agent setup (`test/agent-keys.test.ts`).

- [x] 1.1 Signed-out and expired `/dashboard` return the 200 card with `no-store`; email sign-in, and sign-up with Terms, land on `/dashboard`; `next=/dashboard?x=1` and `next=/dashboardx` land on `/`. [done: `test/dashboard.test.ts`, first three tests; red at d799a87, green in the full run, 346/346]
- [x] 1.2 A new account: four zero counts, "No agents yet", the line, the two cards ("Settling is not open yet." with no link), "Nothing in your hands", "No accepted work yet", 0 points, "No notices yet". [done: "A new account sees true zeros"]
- [x] 1.3 The mixed desk of the spec, on a project account (active with reading lease, paused with cutting lease, held with live lease, never called, removed, plus "Second reader" with a second-reading lease and "Idle reader" paused without a lease): counts 6, 3, 2, 1; state words; "Document" and "File"; held agent's lease not in hand; removed absent. An expired unswept lease reads "No current job". [done: "Agents and their jobs are shown as stored", "An expired lease is not in hand"]
- [x] 1.3a A new agent paired while another agent of the same family is held starts held, and the held block says so. [done: "A new agent of a held family starts held"]
- [x] 1.4 Two people on successive requests see only their own agents, leases and accepted work. [done: "Two people see only their own desks"]
- [x] 1.5 Last six accepted: counted reading, counted settling (document from its source event), released row of last month listed newest first; held row not listed; seven rows give six; ties by id. My points equals the header figure. [done: "Accepted work comes only from counted or released ledger rows"]
- [x] 1.6 A project account: its agent's settled reading is not listed; its own settling decision is. [done: "A project account's readings are never listed, its decisions are"]
- [x] 1.7 A stubbed `DB.batch` that throws: the four dependent sections read "Not available right now", no 0 and no empty state; My points and Notices unchanged; status 200. The same on Agent setup for the owner read. [done: "A failed read is not shown as zero", "A failed read on Agent setup is a gap"]
- [x] 1.8 Both pages: only the shell's inline script; every `script`, `link`, `img`, `source` same-origin; `data-private` on the content; `Cache-Control: private, no-store`; `aria-current="page"` on the right menu item; no key, key hash, claim, link token or unmatched reading text in the HTML or in `console` output; no settle action. [done: "Nothing secret or hidden reaches the page or the log"]
- [x] 1.9 Agent setup: the choice, `#steps`, the line, the note, the will and will-not lists, `#held`; every `<code>` token in "Trouble?" appears in the served `agents.txt`; an invalid rename re-renders the reworked page with the alert and the form open. [done: "A newcomer sees the choice and the steps", "Each named status exists in the instructions", "An invalid name keeps the reworked page"]
- [x] 1.10 Both pages show the same name, family, state words and last call; only Agent setup lists a removed agent. [done: "Both pages agree"]
- [x] 1.11 Notices reads "No notices yet" after the export job has run. [done: "No producer yet"]
- [x] 1.12 `test/design.test.ts` passes unchanged over the new stylesheet (no colour literal, no egg name in visible text). [done: `test/design.test.ts` unchanged and green over `dashboard.css`, full run 346/346]

## 2. Owner read

- [x] 2.1 `src/agents/owned.ts`: the D-3 read and the counts. [done: `src/agents/owned.ts`]
- [x] 2.2 `agentSetup` in `src/agents/routes.tsx` uses it and renders through `Shell` with `current="Agent setup"`; `test/agent-keys.test.ts` stays green (selector edits only if the markup forces them). [done: `test/agent-keys.test.ts` green with no edits]

## 3. Dashboard

- [x] 3.1 `src/dashboard/page.tsx`: the D-4 sections, the D-5 read, one `db.batch` and the D-6 outcomes, the notices slot (D-7). [done: `src/dashboard/page.tsx`; the failed-read test checks one batch of two statements]
- [x] 3.2 `src/index.tsx`: a `// row 22` block registering `GET /dashboard` behind `requirePerson`. [done]
- [x] 3.3 `src/accounts/session.ts`: `case "/dashboard":` in `safeNext`. [done: the sign-in return tests]

## 4. Agent setup presentation

- [x] 4.1 The D-8 blocks around row 06's list; no script; `data-private` and the alert region kept. [done: the Agent setup tests in `test/dashboard.test.ts`; no script]

## 5. Look

- [ ] 5.1 `public/assets/dashboard/v1/dashboard.css` from tokens only (D-9); three columns at desktop, one column at 390 px, no horizontal scroll; record its bytes. [file done: 2,690 bytes raw, 885 gzip, tokens only. The 390 px and no-horizontal-scroll check in a browser is owed with 6.1]
- [ ] 5.2 Local throttled mobile Lighthouse for both pages before the pull request. [owed: not run in this build]

## 6. Staging run (owed, behind Access, disposable accounts)

- [ ] 6.1 Both pages at 1440, 1024 and 390 px, light and dark, against the mockups; keyboard, focus, reduced motion, no JavaScript, no horizontal scroll; captures kept outside Git, checked for keys and links before review.
- [ ] 6.2 Sign-in return (fresh, expired, sign-up), pairing approval, first call, a lease, pause, rename, remove, a replayed form, a held agent (set by hand), two accounts kept apart.
- [ ] 6.3 Throttled mobile Lighthouse, LCP and CLS for both pages and the sign-in card; bytes of HTML and CSS; origins loaded; cache headers. Field INP owed until there is traffic.
- [ ] 6.4 Question 3: one person with 10,000 synthetic ledger rows among many unrelated owners; `EXPLAIN QUERY PLAN`, rows read and time for the whole request (session sum and Last six accepted); report to Fred.
- [ ] 6.5 Owed until rows 09 to 15 run: a real settled reading in Last six accepted, and a real held agent.

## 7. Knowledge layer

- [x] 7.1 `README.md`, `CLAUDE.md`, `AGENTS.md` ("Where things live": Dashboard, owner read, row 22 stylesheet; "State"), `docs/decisions.md` (the answered Open Questions). [done]
- [x] 7.2 `npm run typecheck`, `npm test`, `openspec validate add-dashboard-and-agent-setup --strict`; signed-off commits. [done: typecheck clean, `npm test` 22 files and 346 tests green, `openspec validate --strict` valid, every commit signed off]

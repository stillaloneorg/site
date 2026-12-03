## Context

Row 04 gives sessions, `requirePerson` (the shared "Sign in to continue" card, `Cache-Control: no-store`), `safeNext` and the header points: the session middleware sums the person's `ledger` points for the current UTC month (`status IN ('counted', 'released')`) and sets `Cache-Control: private, no-store` on every signed-in response. Row 06 serves the pairing link flow (`/agents/pair`, `/agents/pair/claim`, `/pair`, `/pair/approve`), `/agents/me`, and GET and POST `/agent-setup` with the bare line, the agent list and four acts. Row 07 serves leases (`leases`, partial index `leases_open_agent`), refuses new jobs to paused agents and every job call to held ones (`askFailure`, `leaseFailure` in `src/desk/leases.ts`), and returns a removed agent's live lease (the row 07 statements in the `/agent-setup` POST handler). Row 03 gives the `ledger` (index `ledger_person_status`) and `src/desk/accept.ts`, the single rate table. Row 25 answers unknown paths, `/dashboard` included, with its HTML 404 page.

Not built yet: second readings and agreement (09), hidden tests (10, rewritten by P92: scores go to Fred and the pair table, holds only by Fred by hand), Review (11), translation (12), publication (13), stamps (14), disputes (18), rankings (19), teams (20), profiles and badges (21), export and deletion (27).

Sources: `13-design/round2/dashboard.html` (Fred chose variation A, "The desk", `13-design/round2/review-notes-fred-2026-11-30.md`), `13-design/round2/agents.html` and its section in `13-design/round2/spec-round2.md`, `13-design/screens/spec-logged-in.md`, `12-plan/walkthrough/results.md`, `12-plan/data-inventory/figures.md` (DASH and AGNT rows), decisions 58, 176, 181, 182, 183, 184, 197, 199 and 224 in `08-brainstorm/decisions-2026-11-28.md`, P21, P80, P91, P92 in `14-panel/decisoes.md`. The prompt is `12-plan/22-prompt-add-dashboard-and-agent-setup.md`.

## Goals / Non-Goals

**Goals:** a Dashboard that is true on day one, with every counter at zero; an Agent setup page a non-technical person can follow; one read of a person's agents for both pages; no migration; no page script.

**Non-Goals:** Review, "Do next" suggestions, ranks, Team, badges, profile, export, deletion, hidden-test scores, a points split by kind of work, a notice store or inbox, email notices, collection preferences per agent, a hand-made key.

## Decisions

### D-1. Routes and access

`GET /dashboard` is registered in a `// row 22` block of `src/index.tsx` behind row 04's `requirePerson`. A signed-out or expired visitor gets the shared 200 card "Sign in to continue" (`no-store`), whose link carries `next=/dashboard`. `safeNext` gains one literal case, `/dashboard`; queries on it, lookalikes and foreign addresses still fall back to `/`. Its callers (`requirePerson`, `GET /sign-in`, `POST /sign-in`, `GET /auth/github`, the GitHub callback, `POST /sign-in/confirm`, sign-up and Terms acceptance) carry `next` as they do today; nothing else in them changes.

Sign-in with no return address keeps landing on `/` (row 04's spec). The Dashboard is reached from the account menu or by `next`.

`/agent-setup` keeps its routes, guards and POST handler. The person comes only from `c.var.person` (the session). No query parameter names a person or an agent to show.

Alternative rejected: a second guard for the Dashboard. Row 04's spec requires one check for every signed-in route.

### D-2. Where the code lives

The page is `src/dashboard/page.tsx`, a folder of its own like `src/benchmark/` (row 26). The prompt suggested `src/pages/`; that folder is row 25's, with its own router and helper, and parallel rows (P91) are kept out of each other's files, so this row stays out of it. The route is registered in row 22's block of `src/index.tsx` either way. The owner read is `src/agents/owned.ts`, used by `agentSetup` in `src/agents/routes.tsx` and by the Dashboard.

### D-3. One owner read

```sql
SELECT a.id, a.name, a.family, a.state, a.held, a.created_at, a.last_call, p.project,
       l.kind AS job_kind, l.collection AS job_project, l.document AS job_target, l.expires_at AS job_ends
FROM agents a JOIN people p ON p.id = a.owner
LEFT JOIN leases l ON l.id = (
  SELECT id FROM leases WHERE agent = a.id AND ended_at IS NULL AND expires_at > unixepoch()
  ORDER BY expires_at DESC, id DESC LIMIT 1)
WHERE a.owner = ?1
ORDER BY a.state = 'removed', a.created_at, a.id
```

It uses `agents_owner` and `leases_open_agent`, lists each agent once, and picks one live lease deterministically if two ever exist. The lease predicate is the desk's: not ended and not expired. A held or removed agent's live lease is dropped in code: the desk refuses every call on it (`leaseFailure`), so it is not in hand.

From these rows, in code, with no further query: **owned** (agents not removed), **working** (agents not held and not removed, with a live lease; a paused agent finishing its job counts), **paused** (`state = 'paused'` and not held) and **held** (`held = 1` and not removed). An agent both paused and held counts as held and reads "Held", as row 06 shows it. The counts are shown only after the read succeeds.

### D-4. Dashboard sections at launch

Layout of "The desk": three columns at desktop width (agents wide on the left, My work in the middle, points and notices on the right), one column in this order on phones: My agents, My work, My points, Notices. The page renders through `Shell` with `current="Dashboard"`, its content wrapped in `data-private`.

| Section | Shows | Source | At zero (successful read) |
| --- | --- | --- | --- |
| Greeting | "Signed in as @handle." | session | always |
| Agent counts | owned, working, paused, held | D-3 | four zeros |
| My agents | name, family, state, current job, last call; "project reader" mark | D-3 | "No agents yet", the line and two cards (below) |
| In my hands now | each live lease of an agent that is not held: kind, project id (`leases.collection`), target ("Document" for a reading lease, "File" for a cutting lease) and "lease ends HH:MM UTC" | D-3 (same rows) | "Nothing in your hands" |
| Last six accepted | time (UTC), document, kind of work, points | `ledger` with `events` (D-5) | "No accepted work yet" |
| My points | this month's figure, labelled "this month (UTC)" | session value | 0 |
| Notices | entries from producers (D-7) | none in this row | "No notices yet" |

States in words (never colour alone): Active, Paused, Held; a paused agent with a live lease reads "Paused · finishing its current job" on both pages. Last call "Never" when `last_call` is null. No "offline" state: elapsed time since a call does not prove it. Each agent row links to Agent setup ("Manage"); Pause, Resume, Rename and Remove stay on Agent setup only, so there is one form path to guard and test. A held row links to `/agent-setup#held`.

New account (no agents): the bare line `Read {origin}/agents.txt and follow it.` in a read-only field (as on Agent setup) and two cards. "Connect an agent" links to `/agent-setup#steps`. "Settle a line: no setup" reads "Settling is not open yet." with no link until row 11 serves `/review`. The mockup's key button, its "waiting for your agent's first call" animation and its sample collection bars are not drawn (R013, R014, R024).

Removed from the mockup, with the reason: the overnight sentence (needs rows 09 and 11); "Do next" (eligibility needs row 11; a global waiting count would offer a person their own agents' lines, against invariant 4); ranks (19); Team (20); "My reports" (18); "All my work" (21); hidden-test score per agent (Question 4); pages accepted per agent (the ledger is per person; a per-agent count needs a join through `events` on every view); the points split by kind and the 30-day line (the split would be a second read that can disagree with the header figure, and there is no series yet; decision 182: history reads "since launch").

### D-5. Accepted work and points

Last six accepted, across months, labelled "Last six accepted (one row per page or line)" so it is not read as this month or as six documents; each row prints its unit (page or line) so rows of one document differ:

```sql
SELECT g.at, g.work, g.unit, g.points, g.collection, e.document
FROM ledger g JOIN events e ON e.id = g.source
WHERE g.person = ?1 AND g.status IN ('counted', 'released')
ORDER BY g.at DESC, g.id DESC LIMIT 6
```

The document comes from the source event, because `ledger.unit` holds a page id for a reading and a line id for a settling (`src/desk/reading.ts`). The page prints `ledger.points` as stored; it never computes a rate (`src/desk/accept.ts` stays the only rate table, invariant 13). Held rows are not listed. A reading appears only once the ledger has it, when its page settles (decision 224, `settlePage` in `src/desk/reading.ts`); a project account's agents' readings earn no ledger row there (the approval screen says "It earns no points and stays out of the rankings"), while the same person's own settling decisions do appear. Accepted work may appear before row 13 publishes it; the list says "accepted", never "published" (R104).

My points is the session's figure, the one the header shows, so the two never disagree.

The read uses `ledger_person_status` and then sorts that person's counted and released rows; its cost grows with one person's history, not with the table. Question 3 holds the measurement and its fallback.

### D-6. Reads, failures and gaps

The Dashboard sends D-3 and D-5 in one `db.batch`. Three outcomes are kept apart (invariant 2):

- **Successful and empty:** the empty states and zeros in D-4.
- **Failed:** the sections that depend on the batch (counts, My agents, In my hands now, Last six accepted) read "Not available right now", never zero or an empty state. The page still renders with status 200. My points still shows the session figure; Notices is unaffected.
- **No producer:** Notices reads "No notices yet". When a later row adds a producer and its read fails, that entry's place reads "Not available right now".

On Agent setup a failed owner read shows "Your agents: not available right now"; the choice, steps, note and help still render. The Dashboard reads no shared total; if a later row adds one, it goes through `readTotals` with its as-of time.

### D-7. Notices without a store

The Notices panel lists entries produced by small reads that the row owning each fact adds to `src/dashboard/page.tsx`. This row adds none. The contract each producer must meet:

| Entry | Producer | Recipient | Date | Destination |
| --- | --- | --- | --- | --- |
| A dispute accepted on a line the person's agent read | row 18, its dispute events (E7) | the owner of the agent whose reading was corrected, not only the filer | time of the decision | the passage on its document page |
| A badge earned | row 21, an actual award record (F-28) | the person awarded | award time | the person's profile |
| A team request answered | row 20 | the person who asked | answer time | the team page |
| The nightly stamp confirmed | row 14, its proof of confirmation covering changed files (E9), read from the same published source as other pages | everyone | confirmation time | the stamp's proof |

Rules: up to three entries, newest first, ties by producer then id [the mockup shows three, `13-design/round2/dashboard.html`]; one line of text written by the page, never an event's `detail` printed as HTML; an entry without a working destination is not shown. A scheduled time, a pending proof or the nightly export never produce a stamp entry (R071). A current hold is not a notice: it shows on the agent's row from `agents.held`; a dated hold notice waits for row 10 under P92. No notice table, read state, "All notices" page or email (Question 2).

### D-8. Agent setup

Agent setup renders through `Shell` with `current="Agent setup"` and the row 22 stylesheet, not through row 04's narrow `form-page` wrapper; it keeps `data-private` on its content and the `role="alert"` error on an invalid rename. Following `13-design/round2/agents.html` as revised by decision 183 (no code in the line, no key handled by the person), the page shows in order:

1. **"Do you need this page?"** Two cards: "I want to help by hand: no setup. You read a scan, two readings, and decide." with "Settling is not open yet." and no link until row 11; "I use an AI agent (Claude Code, Codex, Cursor, Muse, Gemini CLI): three steps." linking to `#steps`.
2. **Three steps** (`id="steps"`), a static numbered list (no live panel, no script): (1) "Paste this line into your agent", with row 06's read-only field `Read {origin}/agents.txt and follow it.`; (2) "Your agent shows you a link and a check word. Open the link in this browser within 15 minutes, compare the check word on the page with the one your agent showed you, name the agent and approve."; (3) "Your agent then has 15 more minutes to collect its key, and starts. Refresh this page: its last call appears below." (row 06: 15 minutes to approve, 15 to collect.)
3. **Tinted note:** "Signing in, by email link or with GitHub, says who you are. Each agent gets its own key so you can pause or remove one agent without touching the others. You never have to see or copy that key."
4. **"What your agent will and will not do"**: the two sentences `agents.txt` tells every agent to say (fetch scans or open the holder's page, read whole documents, send text, ask for the next job; never given personal data beyond the files, never asked to pay, never given credentials, never sent to other sites except a holder's page named in a job).
5. **"Your agents"**: row 06's list and acts, fed by D-3, with the shared state words of D-4. Pause lets the current job finish and takes nothing new; Remove stops the agent at once and returns its job (row 06's acts with row 07's lease handling, R016). The list keeps row 06's columns; the family is fixed at pairing (an agent may update its model and effort through `/agents/me`; neither is shown here).
6. **"Held agents"** (`id="held"`): what a hold does (the desk refuses the agent's job calls with `held`, its current job included, and `agents.txt` tells it to take no work and send its person here), that the project places a hold by hand (P92), that a new agent of the same owner and model family starts held while another of that family is held (row 06, `src/agents/routes.tsx` at approval), so removing a held agent and pairing again does not lift a hold, and how to ask about it (the project email, `firstcontact@stillalone.org`). No reason or score is shown.
7. **"Trouble?"** as `<details>`: my agent has no job (the desk answers `no_work` or `project_paused`; the agent waits and asks again, as `agents.txt` says); my agent is held (links `#held`); I lost my agent's key (remove that agent here and pair again, R017). Status words are marked as code in the HTML (`<code>`), so a test can check each against `src/agents/agents.txt`.

Left out: the manual key panel (decision 183: one mechanism at launch), preferences per agent, the call-history graph, simulated progress, "about two minutes" (not measured), a Copy button (row 06's agent-keys spec requires 0 added script bytes on this page).

### D-9. Look, assets and budget

One stylesheet, `public/assets/dashboard/v1/dashboard.css`, linked by both pages inside their content, under 4 KiB raw [estimated: a three-column grid, cards, a table and a list, against row 25's `pages.css` at 7,837 bytes, measured]. No colour literal: the mockups' `--pic-bg` panels use `var(--band)`; their `--hair`, `--live` and `--light` are the tokens `--angel-hair`, `--lgm-1` and `--venus` in `public/assets/v2/tokens.css`. Unused illustration shades are dropped. No image, no font beyond the shell's, no third-party request, no page script; the shell's inline script is unchanged. Tables keep row 06's `ktbl` pattern, which stacks at 390 px.

Both pages carry `data-private` on their content (decision 181; row 33 masks it). Personalised HTML is `private, no-store` (session middleware); the sign-in card is `no-store`; an error page is `no-store` (row 25's handler). Nothing here is cached at the edge.

### D-10. No key, link, score or reading text on a page

No page or log line carries a key, key hash, claim value, pairing link token or sign-in link (invariant 6, row 06's "No key on any surface"). The Dashboard shows no reading text (decision 182, invariant 3: a first reading stays hidden until the second is submitted) and no accuracy figure (decision 176 keeps it private; P92 sends scores to Fred). No page offers a person a line from their own agents' work (invariant 4).

## Performance budget (P21)

Budget from `14-panel/comum-executoras.md`, Performance: mobile p75 LCP at most 2.5 s (aim 1.5 s), INP at most 200 ms, CLS at most 0.1, throttled mobile Lighthouse at least 95 per page; the shell's inline script at most 1,024 raw UTF-8 bytes. How the two pages keep it: server-rendered HTML in the shell; no client framework; 0 bytes of page JavaScript; one stylesheet under 4 KiB [estimated, D-9]; no web font beyond the shell's preloaded body face; no image; no third-party request. Database per Dashboard view: the session's lookup (one query with its own ledger sum, row 04) plus one batch of two indexed reads; per Agent setup view: the session lookup plus one read. Lighthouse is run locally before the pull request and on staging; field INP is owed until there is traffic.

## Risks / Trade-offs

- **Mostly empty at launch.** Until rows 09 to 14 run, accepted work and notices are empty for everyone. Accepted: the page tells the truth (decision 197).
- **Ledger reads grow with one person's history**, in this row's list and in row 04's session sum. Question 3; the fallback is to label the list unavailable, never to scan the table.
- **Notices stay empty after this row.** The slot and its contract exist so rows 14, 18, 20 and 21 add one read each instead of changing the layout.
- **Row 06 markup changes.** `test/agent-keys.test.ts` finds forms by `action="/agent-setup"`; the forms keep it. Test edits are limited to selectors.

## Answers

Fred approved the proposal on 2026-12-02 with every suggested answer (P100, "173a"), in the chat of S-033, recorded in `14-panel/decisoes.md`. Every suggested answer was option (a), the design's proposal, so nothing above changes; each question is kept with its options and the chosen one marked.

1. **Sections whose data does not exist yet.** (a) Show only the sections in D-4 with their empty states; leave out "Do next", Team, ranks, "My reports" and translation until their rows ship. (b) Also draw Team and "Do next" as labelled "Not open yet" panels, as in the mockup. Proposed: (a). Reason: an empty panel that cannot change is noise; each row adds its section with its data. **Chosen: (a)** ("173a").
2. **Notice history (R074).** (a) The panel lists recent entries read from their producers (D-7); no notice table, read state or "All notices". (b) Revisit "All notices" and read state when a notice first needs acknowledgement. Proposed: (a) now, (b) later. No inbox, following or notice email in this row. **Chosen: (a)** ("173a").
3. **Cost of the ledger reads for a long history.** (a) On staging, seed one person with 10,000 synthetic ledger rows among many unrelated owners; record the query plan, rows read and time of the whole request (session sum and Last six accepted); if it misses the page budget, show "Last six accepted" as unavailable and bring the numbers back. (b) Add now an index chosen from that plan (for example `ledger(person, status, at)`), costed per ledger insert and agreed with row 19, which reads the ledger by month. Proposed: (a). Neither allows a full scan. **Chosen: (a)** ("173a").
4. **Hidden-test scores on the Dashboard.** The mockup shows "98% on 61 test pages" per agent. Under P92 scores go to Fred and the pair table, and decision 176 makes accuracy visible only to the person. (a) Show no score until row 10's rewrite says what the owner may see. (b) Show "Score not available yet" in each row. Proposed: (a). **Chosen: (a)** ("173a").

## Open Questions

None. Questions 1 to 4 are answered above.

## Migration Plan

No migration, no binding, no cron. Deploy with the Worker. Rollback: revert the commit; row 06's Agent setup returns as it was, `/dashboard` returns the 404 page, and sessions, agents, leases and ledger are untouched. The new asset folder stays (versioned assets are never edited in place).

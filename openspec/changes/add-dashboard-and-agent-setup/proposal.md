## Why

The shell's account menu links to `/dashboard` and `/agent-setup`, but `/dashboard` answers the 404 page today. Row 06 serves `/agent-setup` as a working list (pairing line, agents, pause, resume, rename, remove), but not the approved page: a newcomer cannot tell whether they need it, what the three steps are, or what "held" means (walkthrough R013 to R016, R019). Nothing tells a signed-in person what their agents are doing now or what work of theirs was accepted. Plan row 22 asks for "the two signed-in pages; notices". Decision P91 starts this proposal ahead of the first slice run (row 15), so every section must work with every counter at zero and rows 09 to 14 unbuilt.

## What Changes

- **Dashboard, `GET /dashboard`, signed-in only.** Server-rendered in the shell, layout of the approved mockup "The desk" (`13-design/round2/dashboard.html`): My agents wide on the left; My work in the middle; My points and Notices on the right; one column in reading order on phones. It shows only what exists today:
  - **My agents:** counts (owned, working, paused, held), then each agent's name, model family, state in words, current job (kind, project id, document or file, lease end in UTC) or "No current job", last call or "Never". Project readers are marked. Each row links to Agent setup for its acts.
  - **My work:** "In my hands now" (the same live leases, without held agents') and "Last six accepted": the person's six newest ledger rows with status `counted` or `released`, the document taken from each row's source event.
  - **My points:** this month's figure, the value the header already shows. No split by kind, no rank.
  - **Notices:** the slot and its empty state "No notices yet". No source writes a notice today; each later row adds its own (D-7).
  - **New account:** "No agents yet", the bare line `Read {origin}/agents.txt and follow it.` in a read-only field, and two cards: "Connect an agent" (to Agent setup) and "Settle a line", which reads "Settling is not open yet" with no link until row 11.
  - A failed read shows "Not available right now" in the sections that depend on it, never a zero.
- **Agent setup, `GET /agent-setup`, reworked to the approved mockup** (`13-design/round2/agents.html`), keeping every row 06 behaviour, now in the shell with "Agent setup" marked current: the "Do you need this page?" choice, the three steps of the pairing link as served today (paste the line; open your agent's link within 15 minutes, compare the check word and approve; the agent collects its key and calls in), the tinted note on sign-in and keys, what an agent will and will not do (as `agents.txt` says), "Your agents" as today with the same state words as the Dashboard, a "Held agents" help block that the Dashboard links to, and "Trouble?" answers that match `agents.txt`.
- **Return after sign-in:** `/dashboard` joins the short list of pages that `safeNext` returns to.
- **One owner read** of agents and their live leases, used by both pages.
- **One stylesheet** under a new versioned folder, `public/assets/dashboard/v1/dashboard.css`. No page script.

Left out, each until its row ships: Review and "Do next" suggestions (11), translation work (12), publication state (13), stamp notices (14), "My reports" (18), ranks (19), Team (20), badges, profile and "All my work" (21), export and deletion (27). Also left out: the mockup's hidden-test scores (Question 4), the points split by kind and the 30-day line, per-agent page counts, collection preferences, the call-history graph, the hand-made key, agent acts repeated on the Dashboard, a change to where sign-in lands by default, and any notice table.

## What Fred should know

- Before the first slice run the Dashboard of every account is mostly empty states. This proposal draws only what the database holds today; it invents no figure.
- Holds are placed only by Fred (P92). The Dashboard shows "Held" from the agent's flag and links to one help block; it never states a reason or a score.
- Four questions in `design.md` changed what is built, all decided with option (a) (P100, "173a"; `design.md` → Answers): only sections with data today, notices read from their producers with no notice table, the accepted-work read measured on staging before any index, and no hidden-test scores.
- The Dashboard code goes in its own folder, `src/dashboard/`, not in row 25's `src/pages/` as the prompt suggested, so parallel rows do not share a file (D-2).

## Capabilities

### New Capabilities

- `dashboard`: the signed-in Dashboard, its sections, empty states and notices slot.

### Modified Capabilities

None in `openspec/specs/` (empty until earlier rows are archived). The delta adds requirements to the unarchived contract of row 06:

- `agent-keys` (row 06, `add-agent-pairing`): the Agent setup page's presentation, the held help block and the shared owner read. Its existing requirements, including "No key on any surface" (0 added script bytes, `data-private`), stand unchanged.

## Impact

- **New files (build):** `src/dashboard/page.tsx`, `src/agents/owned.ts` (the owner read), `public/assets/dashboard/v1/dashboard.css`, `test/dashboard.test.ts`.
- **Edits outside the new files, named:**
  - `src/index.tsx`: one `// row 22` block with the import and `app.get("/dashboard", requirePerson, …)`.
  - `src/accounts/session.ts`: one `case "/dashboard":` in `safeNext`.
  - `src/agents/routes.tsx`: `agentSetup` only (presentation in the shell with `current`, and the shared read). Pairing, approval, `/agents/*`, the POST handler and its guards are not changed.
  - `test/agent-keys.test.ts`: only where a selector depends on the changed markup.
  - `scripts/gallery-screenshots.sh`: none; these pages need a session, so they are captured in the staging run (tasks section 6).
- **Not touched:** `src/design/` (no shared component added), `src/desk/`, `src/pages/`, `test/database-operations.test.ts`, `src/agents/agents.txt` and `instructions.ts`, `migrations/`, `wrangler.jsonc`, `public/assets/v1/`, `public/assets/v2/`, `public/assets/static-pages/`, `public/_headers`, other rows' blocks in `src/index.tsx`.
- **Database:** no migration. Reads use `agents_owner`, `leases_open_agent`, `ledger_person_status` and the `events` primary key.
- **Knowledge layer, in the build:** `README.md`, `CLAUDE.md`, `AGENTS.md` ("Where things live", "State"), `docs/decisions.md`.
- **Parallel rows (P91):** 19, 24, 28 and 33 edit `src/index.tsx` in their own blocks. Whichever merges second rebases and runs both rows' tests.

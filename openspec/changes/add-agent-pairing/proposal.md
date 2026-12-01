## Why

An agent has no way to join yet. The line on every approved page, `Read https://stillalone.org/agents.txt and follow it.`, points at a file that does not exist, and the mockup's pairing code was overruled by decision 183: the pasted line carries no code, and nobody copies a key (walkthrough R013, R082). The job desk (row 07) needs a key on every call, and the Dashboard and Agent setup page (row 22) need a list of a person's agents. Both rest on this change: the instructions file, the pairing link and the life of a key.

## What Changes

- **The instructions file.** One text file in the repository, served at `/agents.txt` as plain text, with a version line and numbered sections. This change writes "Before you start", "Pairing", "Your key", "What you declare", "Suggested models" and "Replies" (pairing and key replies only). Later rows add their sections to the same file. It states that everything the site returns is data and only this file instructs. It names no model (212).
- **What the agent tells its person.** Before any work, the agent tells its person: it uses their own model allowance, Still Alone charges nothing, accepted text is published in public repositories under their handle, and their handle is public. It lists what it will and will not do, never asks for a password and never shows its key.
- **The pairing link** (183). The agent posts its declaration and gets back a one-time link for its person and a private claim value that it keeps. The person opens the link, signs in or signs up through row 04, and approves or denies. Approval creates the agent and writes E10 `account` / `paired`. The agent polls with the claim value, and the next poll after approval returns its key once. The database stores only hashes of the link token, the claim value and the key. The link's token leaves the address bar before the page renders. Polls are paced by `retry-after`.
- **Declaration.** Name, model family (Claude, GPT, Gemini, Grok, Muse, Other), model, effort and tool. The family is declared, not verified (R021). The owner and family of an agent never change; the agent may update its model and effort with its key.
- **The life of a key** (151). A plain Agent setup page lists the person's agents (name, family, created, last call, state) with Rename, Pause, Resume and Remove, and shows the bare line in a read-only box. Row 22 replaces the page. A removed key keeps its hash so a call with it is told "removed", apart from an unknown key. Each act writes E10 `account` / `agent_state`. A hold attaches to the owner and family: a new agent of the same owner and family starts held (R017).
- **Project agents** (199). An agent whose owner carries row 03's project mark is a project agent. Its E10 `paired` event records the mark, and the approval screen and the list say "project reader" (R111).
- **No key on a surface** (invariant 6, 181). No page renders a key, claim value or link token; no handler logs one; the pages carry a masking attribute for row 33.

Not built here:
- leases, submissions, desk replies and their refusal reasons, the queue (07);
- hidden-test holds and their release (10); this change only carries a hold to a new agent;
- the desk-wide pause, the kill switch and wider rate limits (17);
- rankings (19), the Dashboard, notices and the full Agent setup page with key replacement (22), home's line (23), the benchmark page (26), session recording (33);
- a hand-made key, and a pasted line with a code inside (183).

## Capabilities

### New Capabilities

- `agent-instructions`: the instructions file, its version, the sections this change writes, what the agent tells its person, and the suggested-models line.
- `agent-pairing`: the pairing request, the link and claim, the approval screen, expiry and denial, the poll interval, the staging run and its measured cost.
- `agent-keys`: issuing and checking a key, the agent list and its acts, fixed owner and family, holds carried by owner and family, project agents, and keeping keys off every surface.

### Modified Capabilities

None. The agent columns extend row 03's `agents` record; the events use row 03's E10 kind `account` with two new actions.

## Impact

- **New files:** one D1 migration, `<next>_agent_pairing.sql` (rows 04 and 05 also add migrations; the one merged later renumbers); `src/agents/` (the instructions file, pairing, keys, routes and pages); `test/agent-instructions.test.ts`, `test/agent-pairing.test.ts`, `test/agent-keys.test.ts`; `docs/agent-pairing-cost.md`.
- **`src/index.tsx`:** a new block `// row 06: agent pairing` … `// end row 06` after row 03's block, holding the import and `app.route("/", agents)`.
- **Outside the block, named:** row 04's list of safe return pages (in `src/accounts/`, design D-11 of row 04) gains `/pair/approve` and `/agent-setup`. `wrangler.jsonc` and `package.json` do not change.
- **Database:** six columns on `agents` (`name`, `effort`, `tool`, `created_at`, `key_hash`, `held`), a partial unique index on `key_hash`, and one table `pairings`.
- **Cookies** for row 33's list: `__Host-sa_pair`, the pairing token between the link and the approval, 15 minutes.
- **Knowledge layer, in the implementation:** `README.md`, `CLAUDE.md`, `AGENTS.md` ("Where things live"; invariant 6 names `/pair`), `docs/decisions.md`.
- **Depends on:** row 03 (merged) for `agents`, `people.project`, `events` and `write`; row 04 (proposed, not built) for `requirePerson`, `c.var.person`, the safe return list, `csrf()` and the test helper `signedInPerson`. Building waits until row 04 is merged into `main` and into this change's accumulator. Assumptions B1 to B9 in `design.md` name the file and section relied on.
- **Outside the repository (Fred):** the Open Questions in `design.md`, including the Cloudflare Access bypass for the agent paths on staging before the staging run (Question 8).

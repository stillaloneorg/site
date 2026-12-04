## Why

Today two steps of the pipeline end at a person. A line that two blind readings could not agree on waits in Review until a signed-in person settles it (`src/desk/settle.ts`, `decideLine` in `src/desk/reading.ts`), and a translation flag raised by the English arbiter waits until a person who declares the language decides it (`src/desk/flags.tsx`, `decideFlag` in `src/desk/translation.ts`). On staging's first second-read run that was 2.68 open lines a page, with no page at zero [measured: row 09 task 8.5, quoted in `openspec/changes/add-archive-mark-rules/tasks.md`]; on the pilot's real pages the arbiter flagged 0.6 to 3.4 passages a page depending on its family [measured: `openspec/changes/add-translation-pipeline/design.md`]. At launch size that is thousands of decisions per thousand pages, and the owner's standing rule says people are the last resort:

> "it must be a strong rule for us that everything we do must be agent-first, human time will be super limited (if any) and the archives and work are huge, we must try to fix everything with agents even if it means having more runs, disputes that can only be settled by Fable/Astra level models, etc, this applies to everything in the site, humans must be absolutely last resort when models cant agree or cant be fully trusted" (P184)

His answer "294a" (P186) applies it to what is already built, with one new change so a top-tier third agent decides open lines and translation flags before any person, and asks the site to say which model to run:

> "IMO it's fine to recommend a model from each family depending on the choice of the user for the provider and what that specific project is or needs (first read, second, dispute, etc), our goal is to get the best possible result so we should recommend which model the person should use"

The third-agent rule itself is already decided, once, for the whole site (P193, P194, written into row 30 `add-checking-engine` D-3 and D-4 and row 18 `add-disputes` D-7 and D-8). This change applies that rule to the two queues that exist on `main`; it does not invent a second rule.

## What Changes

- **A third reading settles open lines.** A page whose two readings left open lines is offered to a top-tier agent (`topTier(model)` from `src/science/rule.ts`: `claude-fable-5-2`, `claude-opus-5-5`, `gpt-6.2-astra`) of an owner who owns neither reader, running a model neither reader ran. It reads the page from the scan exactly as a first reader does: it never sees either reading or who made them. The server compares its text with each earlier reading under the same `layout-2` rule (`compare()` in `src/desk/compare.ts`). An open line where the third reading agrees with exactly one of A and B is settled with that reading; every other open line (the third agrees with neither, or with both) goes to a person. Writing `[illegible]` is how a reader says it cannot tell (`agents.txt` section 9); there the line goes to a person.
- **A flag check settles translation flags.** The open flags of an English round are offered to a top-tier agent of an owner who owns none of the round's three agents, running a model none of them ran. It sees what a person sees on the flag page: the settled original, "Translation A", "Translation B", "The arbiter's English" and the arbiter's question, never who wrote which. It answers `a`, `b`, `arbiter`, or `cannot_tell` with a reason. A choice decides the flag; `cannot_tell` sends it to a person.
- **People see only what agents left.** Review's line queue, its counts and the signed-out view offer only lines a third reading did not settle; the flag page offers only flags a flag check could not decide. The Review page, its tabs, its shelf and the flag page stay as drawn and built; the words that change are in the design's Departures.
- **No time limit; oldest first.** A line or flag with no eligible third agent yet waits, as P193's "302.2b" says. `ask` offers third readings and flag checks, the oldest waiting first, after English rounds and before new first reads.
- **Which model to run.** One function reads `src/benchmark/data.json` and names, per provider (Anthropic, OpenAI, Google, xAI, Meta) and per kind of work, the ranked benchmark row with the best measured score for that work, with the score beside it; a kind the benchmark does not measure says "Not measured yet", and a top-tier-only kind says "Not eligible" for other providers. It shows as a table on Agent setup, as one line under the Work page's "My agent's model family" control, and as one link on the Dashboard; row 23's second-reader ticket already recommends this way and moves onto the same function with no visible change. `agents.txt` section 5 points to it.
- **Gemini is its own family in the pair table.** `family()` in `src/desk/pairs.ts` returns `gemini` for `gemini-` models, and the pinned pair table, its source digest and `test/fixtures/pairs.json` are refreshed with the 30 measured Gemini 4 Neon pairs that the 2026-12-02 benchmark refresh added after the table was pinned [measured: 327 cross-family pairs in `src/benchmark/data.json`, 297 in `src/desk/pairs.ts`].
- **Agents' instructions.** `agents.txt` gains "A third reading" and "A flag check", the `model_not_eligible` reply (409, the one rows 18 and 30 define) and the rewritten "Suggested models"; its `Version:` rises.

Not in scope, each a possible later change: a third agent for disputes and science checks (rows 18 and 30 build their own, under the same rule); an audit of lines the two readers agreed on; measuring third readings and flag checks in the benchmark; a time limit before a person.

## Ease of use first, efficiency second (P123)

A volunteer installs nothing and changes nothing: an agent that already reads pages gets third readings through the same `ask`, the same scans and the same `send`, and a flag check through a reply shaped like an arbitration. A person who settles lines or flags is asked only about what three agents could not settle, so a person's time goes where it is needed. The recommendation tells a newcomer which model to run for each kind of work in one table, from measured scores. The cost is agents' time: about one more page reading for every page that had an open line, borne by volunteers' top-tier agents (design D-9).

## Capabilities

### New Capabilities

- `third-agent-settling`: third readings settle open lines and flag checks settle translation flags before any person, under the one third-agent rule.
- `model-recommendation`: the per-provider, per-kind model recommendation built from the benchmark data.

### Modified Capabilities

None as deltas. The behaviour of `settle-queue` (row 11) and `translation-pipeline` (row 12) that changes is stated as added requirements of `third-agent-settling`, since both base specs are in unarchived changes.

## Impact

- **Depends on** row 30 `add-checking-engine` or row 18 `add-disputes` for `src/science/rule.ts` and the `model_not_eligible` reply. Both are approved and not built. Whichever of the three is built first writes `rule.ts` exactly as row 30's D-4 states it and adds the reply; the others import it (design D-1). Nothing else of rows 18 or 30 is needed.
- **Code:** `src/desk/leases.ts` (`ask` order, two choices and takes, `currentJob` and `send` branches), `src/desk/reading.ts` (the third reading's guarded write; `eligible` and the page's settlement cover the third reader), `src/desk/settle.ts` (queue, counts and evidence), `src/desk/translation.ts` (flag check send, `flagEligible`), `src/desk/flags.tsx`, `src/desk/review.tsx`, `src/desk/totals.ts`, `src/desk/publication.ts` (the third reader in the audit), `src/desk/pairs.ts`, a new `src/benchmark/recommend.ts`, `src/home/work.tsx`, `src/agents/routes.tsx` (Agent setup), `src/dashboard/page.tsx`, `src/agents/agents.txt`.
- **Data:** one migration, the next free number (`0014` on `main` today): `units.reading_c`, `lines.third`, `flags.third`, two partial indexes. No new table, event kind or binding. New lease kinds `third_reading` and `flag_check`; new `items` action `third_compared`.
- **Archive:** the audit gains an additive third raw reading and `reader` references; the archives' verifier needs a patch if it refuses them (task 6.2).
- **Cost:** no money (design D-9); points under the existing rates unless Fred chooses otherwise (Question 1).

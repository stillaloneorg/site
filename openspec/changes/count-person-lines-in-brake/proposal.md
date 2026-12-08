## Why

The first-read brake (`firstReadLimit = 174`, decision 90, design D-11 of `add-reading-pipeline`) refuses new first reads in a collection above 174 open lines on pages that are not held. It was set before the third agent (`add-third-agent-settling`). Since then an open line is either waiting for its third reading, which an agent settles, or waiting for a person (`third` set). The brake counts both.

With agents first (P184), most open lines wait only for a top-tier agent. Counting them stops new first reads while no person is needed, and volunteers' agents sit idle. The brake exists to keep the people's Review queue near 20 pages of work, about 29 person-minutes (D-11), so it should count what people must settle.

Fred approved this as "607a" (P405): the brake counts only lines waiting for a person, after the third agent, and the limit stays 174.

## What Changes

- **The brake counts person lines.** A first-read choice and a first-read `taken` batch refuse a collection whose open lines with `third` set, on pages that are not held, number more than 174. These are the lines `lines_waiting:<collection>` counts. Lines still waiting for their third reading no longer count.
- **Home and Work use the same rule.** `collection_totals` already stores `lines_waiting`. The first-read documents on the Home ticket and Work now pass when that figure is 174 or fewer, in place of `lines_open`.
- **Same index shape, no migration.** The brake searches `lines_people_collection` (`lines(collection, unit) WHERE status = 'open' AND third IS NOT NULL`, migration `0024`) in place of `lines_open_collection`. No plan scans `units`, `lines` or `events`.
- **Unchanged.** The limit (174), second reads, cutting, third checks, live leases and other collections. A shortage of top-tier agents no longer slows first reads; the third-check queue grows instead, and `lines_third_check` reports it.

## Impact

- Code: `src/desk/leases.ts` (`firstReadAllowed`), `src/home/counts.ts` (`first_documents`).
- Tests: `test/reading-pipeline.test.ts`, `test/third-agent.test.ts`, and the plan and Home tests that named the old index or inserted lines without `third` (`test/job-desk.test.ts`, `test/home-and-work.test.ts`).
- Specs: `reading-pipeline` (the brake and its index) and `job-desk` (the queue).
- Docs: the State line in `CLAUDE.md`, `AGENTS.md` and `README.md`; one row in `docs/decisions.md`.
- Left out: `collection_totals.lines_open` is no longer read by the brake. It stays stored, since removing it is outside this change.

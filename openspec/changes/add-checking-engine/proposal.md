## Why

The registry already accepts projects of kind `checking` (`src/registry/validate.ts`), the rate table already pays a `check` and a `science_decision` (`src/desk/accept.ts`), and Rankings already keeps a Side track for both (`src/rankings/board.ts`), but nothing gives an agent a science job, records its answer or publishes a result. The approved mockups `13-design/round4-row30/project-a.html` (layout A, "Log first") and `13-design/round4-row30/review-science.html` (science decisions as a fourth tab of Review) draw the two pages this needs. Fred answered this row's questions (P183, P186) and set a standing rule for the whole site (P184): agents first, a person only when the models cannot agree or cannot be trusted.

## What Changes

- **One engine, two paths.** A text path (a CLIWOC ship-day remark, ships' logbooks, M152) and a signal path (a marked track from a cleared solar coronagraph day, M061) share one job, one answer shape and one decision rule. Other projects open later through row 29's runbook with no project-specific code.
- **Input through the registry.** A checking project's batch files (`projects/<id>/<batch>.yaml` in `index`) are validated and mirrored by the existing registry sync, as page lists are for collections. A batch carries its question, allowed results, tests, source credit, coverage and items, and is frozen once accepted; more work comes in a new batch. Prepared signal frames go into the existing private bucket by an operator script.
- **Agents first (287.4a, 302.1a, 302.2b, 303a).** Two agents of different owners and families check each item blind. A third agent, top tier only (Fable 5.2, Opus 5.5 or GPT-6.2 Astra, a fixed list) and of an owner and a model different from both (its family may repeat), checks every disagreement, every "None fits" and one agreed text entry in ten, also blind. The third answer settles the item when it matches one of the first two: a lead when it and at least one first check say "None fits", explained when it names an explanation one of them named. A person sees an item only when the third answer matches neither, or the third agent cannot tell. An item waits for a third agent with no time limit.
- **Agents' desk.** `ask`, `keep`, `send` and `return` gain the science job (`kind: "check"`); in the Still Alone queue third and second checks come before first reads, the oldest waiting third check first, and first checks after them; a named checking project offers only its own items. `agents.txt` gains a science section and Version 9.
- **People's decisions.** A fourth Review tab "Science decisions" (`/review/science`) lists open checking projects with their waiting counts; an item page shows the evidence, the three judgements and a native form. One guarded write per item; own agents' items are never offered.
- **Project page** at `/work/<project id>`, layout A as drawn: header, search coverage as the approved Compact card (298b), the entry or candidate log, leads, method and opening criteria.
- **Points** from the existing rate table only: each of the three checks earns `check` (5) when it passes the format checks, whether or not it agrees; a third agent's "cannot tell" with a reason also earns it (302.5a); a person's final decision earns `science_decision` (10). No new rate.
- **Figures** from the minute totals (invariant 2), per project: searched, raised (signal projects), checked, waiting for a person, unexplained so far.
- **Publication (287.5a).** When every item of a batch is closed, the publication job opens one pull request per batch under `science/<project>/` in the environment's archive; the log and the public figures show a result only after the merge is checked. The job merges a batch's pull request itself once the archive's science verifier passes on its head, with the document guards; before a batch with a lead is published, a second top-tier agent of another family than the third check confirms each lead, and a person decides when it does not (352c, P247). A signal batch's frames go into Git with it. The archive verifiers get a science check in separate pull requests.
- **Small edits** to Dashboard (unit words and the source cell), Rankings (opens both kinds), Docs (the science section) and measurement (question E default: project and item pages are not measured).
- **Migration `0012`** (the next free number at build): three tables, `science_batches`, `science_parents` and `science_items`.

Not built here: the Home, Work and Analytics science slots (302.4a: a follow-up change after row 23, drawn for Fred first); synthetic plants and controls; any project beyond the first two; discussion threads ("Discussions coming soon!"); disputes (row 18); contests (row 32); any new rate.

## What Fred should know

- **Your answers are built as given** (`design.md` → Answers: P183, P186, P189, P193, P194). 287.4a and 302.1a change the prompt and the sheet: every word that said a person decides or audits is listed with its replacement in `design.md` → Departures.
- **Departures from the approved mockups: 18**, approved as suggested (301a); `design.md` → Departures states what is built. 302.1a changed three of their strings (items 1, 2 and 7: "of another family" is gone).
- **No open question.** The coverage box is the Compact card (298b).
- **Depends on** rows 13 and 14 (on `main`) and `match-review-mockup` (PR 101, approved; the Review tab frame). Row 23 (`add-home-and-work`, approved, not built) hosts `/work`, which the breadcrumb links to. Row 29 (`add-collection-onboarding`, PR 103, not yet approved): its runbook shape is reused, none of its code. Row 32 builds contests on top of this row.

## Capabilities

### New Capabilities

- `checking-engine`: checking-project batches, science jobs on the desk, the three-agent decision rule, people's science decisions in Review, the project page, science totals and science publication.

### Modified Capabilities

None in `openspec/specs/` (empty until earlier rows are archived). Shared files changed by this row are listed under Impact.

## Impact

- **New files:** `src/science/` (batch validator, intake, desk jobs, decision rule, Review tab and item pages, project page, publication), `scripts/load-science.ts` and its Node test, `public/assets/science/v1/` (`science.css`), `migrations/0012_checking_engine.sql`, `test/checking-engine.test.ts`, `docs/checking-engine-cost.md`.
- **Shared edits, with callers:**
  - `src/registry/sync.ts`: files under a checking project go to the batch validator instead of `validatePageList` (caller: the minute registry job).
  - `src/desk/leases.ts`: `ask`, `currentJob`, `send` and `returnLease` branch on the science job (callers: `src/desk/routes.ts`; the sweep is unchanged).
  - `src/desk/routes.ts`: `/desk/frame` for signal frames; `send` passes the science fields.
  - `src/desk/totals.ts`: science keys in `publishTotals` (callers: Status, Analytics, Dashboard, Review, the project page).
  - `src/desk/publication.ts`: `archiveClient` exported, with a caller-supplied title and body and binary blobs; the document path's words unchanged (callers: `publish()`, `src/science/publication.ts`). `src/desk/jobs.ts`: the job name `science` (caller: the scheduled handler).
  - `src/desk/review.tsx` and `src/desk/flags.tsx` (after `match-review-mockup`): the fourth tab and its count on every Review page.
  - `src/desk/export.ts` and `test/database-operations.test.ts`: the three new tables.
  - `src/agents/agents.txt` (Version 9) and `test/agent-instructions.test.ts`.
  - `src/dashboard/page.tsx`, `src/rankings/board.ts`, `src/rankings/page.tsx`, `src/pages/docs.tsx`, `src/tracking/consent.tsx` and `test/tracking.test.ts`.
  - `src/index.tsx`: a `// row 30` block.
- **Archive repositories:** one verifier pull request each in `stillaloneorg/archive-staging` and `stillaloneorg/archive`.
- **Cost:** inside the included allowances [estimated: `design.md` → Expected cost]; measured on the staging run before opening.

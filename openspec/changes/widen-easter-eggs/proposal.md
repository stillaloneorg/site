## Why

Only 10 of the 166 names on the project's easter-egg list are in the code, all from row 02, and the design-system requirement "Easter eggs stay in the source" allows exactly those ten. Fred decided on 2026-12-02 that builds take names from the list wherever a new class, component, function, fixture or internal error code needs one (P109). He extended this to the source-code places as well as the browser-visible ones, keeping the list's own exclusions (P110). He then accepted the allocation map, asked for one small change that widens the rule and does the renames, and asked that the good fits held back because an approved design text names them be renamed too, with those texts amended ("190b", P111).

The allocation map gives each name one meaning and names one thing with it across `main` and tonight's build branches. Fable reviewed it, and this change revised it again for P111. It sits outside the repository, in the integrator's planning folder (`14-panel/prompts/review-fixes/easter-eggs-map.md`).

## What Changes

- **The rule.** The requirement "Easter eggs stay in the source" stops listing ten names. Names come from the list, one meaning and one thing per name. They may appear only in CSS, HTML `class` attributes, internal identifiers and test fixtures, log-only error codes and the `X-Twining` header of `/health`, and only in the files that a table in `test/design.test.ts` lists for each name. Every exclusion stays: nothing stored or exchanged, nothing visible, and never in a document, a legal text, an error a person must act on or a figure (D-1).
- **Invariants 8 and 11** get new text in `CLAUDE.md` and `AGENTS.md`, and invariant 8 changes in `openspec/project.md` too (D-2).
- **The enforcing test** becomes a table from name to allowed files, with everything else denied by default. File paths are checked too. Every row must be used, and the rendered pages and response headers carry no name (D-3).
- **Five renames on `main`**, all internal identifiers, plus one new header (D-4, D-5):
  - `person` → `crashTestDummy` (test fixture);
  - `agent` → `fooFighter` (test fixture);
  - `sweepLeases` → `moonDust` (function);
  - `LiveDot` → `GreenFireball` (component);
  - Status's `stale` → `fataMorgana` (variable);
  - `X-Twining: real-and-not-visionary` on `GET /health`.

  The same change amends the approved lines of `openspec/changes/**` that name the old symbols.
- **Order (D-6).** The build pull requests of rows 10, 19 and 22 each carry one rename of their own (`mj12`, `tic-tac`, `WhereIsEverybody`) and land first. This change's build lands after them on `main`. It adds their rows to the table and renames the `main` symbols wherever `main` then uses them.

Not changed: CSS, `tokens.css`, `site.css` and every served asset path; every class name; page text; routes, JSON, tables, events, exports, `agents.txt`; the theme values `light` and `dark`; "Voice of the copy". Left out of the map on purpose (D-4): `keepOriginalSign`, the `// foo, as in fighter` comment, `ERR_701_UNIDENTIFIED`, and names for `seedSet`, `verifySet` and `readPublication`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `design-system`: the requirement "Easter eggs stay in the source". The base is row 02's spec, `openspec/changes/add-design-system/specs/design-system/spec.md`, merged on `main` and not yet archived. As in `improve-sign-in-email`, this delta stands against the unarchived change until the housekeeping archive.

## Impact

- **Code:** `src/index.tsx` (`/health` header; the `moonDust` call and import), `src/desk/leases.ts`, `src/design/components.tsx`, `src/pages/status.tsx`.
- **Tests:** `test/design.test.ts` (the table and its checks), `test/desk-fixtures.ts` and its importers (`test/points-ledger.test.ts`, `test/reading-pipeline.test.ts`, `test/registry-sync.test.ts`, `test/document-cutting.test.ts`, `test/agent-pairing.test.ts`, `test/database-operations.test.ts`, `test/job-desk.test.ts`), `test/static-pages.test.ts`. The files merged from rows 10, 19, 24 and 33 by then are listed in D-6.
- **Approved texts amended (symbol tokens only):**
  - `add-reading-pipeline`: `design.md:18`, `proposal.md:54`, `tasks.md:20`;
  - `add-job-desk`: `design.md:130`;
  - `add-document-cutting`: `design.md:11,73,74`;
  - `add-hidden-tests-and-holds` (row 10, merged first): `design.md:20`;
  - `add-design-system`: `design.md:150`, `tasks.md:36`;
  - `add-static-pages`: `design.md:177`;
  - `add-analytics-page`, if merged first: `design.md:68,128`.
- **Documents:** `CLAUDE.md`, `AGENTS.md`, `openspec/project.md` and `docs/decisions.md`. `README.md` names none of these symbols.
- **Performance:** no page gains a byte. Every rename is an identifier that never reaches HTML. `/health` gains one header line of 35 bytes [measured on the string `X-Twining: real-and-not-visionary` with its CRLF; on-the-wire size with HTTP/2 header compression estimated until built] (D-7).
- **Process:** the standing easter-egg paragraph of the build briefs (`14-panel/prompts/review-fixes/easter-eggs-brief-line.md`, in the planning folder outside the repository) is how future builds pick names. It is cited here and is not copied into the repository.
- **Review:** written by Opus 5.5. Fable reviews the final text because the rule in the instruction files changes (P107, P110). Fred approved it with all three suggested answers (P112). Astra reviewed the final text on 2026-12-03 (approve-with-fixes), and the fixes are applied.

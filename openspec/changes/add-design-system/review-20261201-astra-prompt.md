# Cross-review of the OpenSpec proposal `add-design-system` (one round, read-only)

You are reviewing an OpenSpec proposal written by another model. Read only; do not edit any file. Work inside `/Users/dmc88/FluxCapacitor/stillalone/.claude/worktrees/add-design-system-1-s006`.

## Read

- `openspec/changes/add-design-system/proposal.md`, `design.md`, `tasks.md`, `specs/design-system/spec.md`, `specs/site-shell/spec.md`
- `CLAUDE.md`, `openspec/project.md`, `package.json`, `wrangler.jsonc`, `vitest.config.ts`, `src/index.tsx`, `test/site.test.ts`
- The approved mockups (copies of the planning originals): `docs/mockups/home.html` (`:root` tokens lines 11-37; CSS for header, `.btn*`, `.ro`, `.tbl`, `.dot`, footer, responsive at 1240/1100/820 px), `docs/mockups/agents.html` (signed-in header `.pts`, `.me-btn`, `.me-menu`, `.subnav`; `.fi`, `.fi-l`, `.tnote`, `.ktbl`; collapse at 1340 px), `docs/mockups/review.html` (`.field`, `.lbl`), `docs/mockups/account.html` (`.fld`, `.lbl`), `docs/mockups/spec-screens-shared.md`

## Facts from files outside the worktree (pasted)

- Easter-egg list, section 1, the only names this change may use: `--venus` (yellow token for the single point of interest), `--lgm-1` (green live token), `green-fireball` (live dot), `twinkle` (live dot blink keyframes), `angel-hair` (1px hairline, `--angel-hair`), `ice-crystal-halo` (focus ring), `saucer-skip` (skip-to-content link), `setka` (layout grid), `--font-blue-book` (typewriter face for transcriptions), `--motion-go-fast` (shortest transition duration). Also in the list but not to be used here: `nocturnal-light`/`daylight-disc` as theme names.
- "Where easter eggs must not go": public API (fields, routes, query parameters, response shapes, error codes); database names; anything agents parse; anything a visitor sees: page text, alt text, ARIA labels, URLs, emails.
- Logo README: the name in the logo is live text in Fraunces 600 (Google Fonts); ink is `currentColor`; accent `#F2C230` for the beam (45% opacity) and three rim lights; the symbol still needs a finishing pass before launch (Fred's task).
- Board decision P12: staging resources include `staging.stillalone.org`. Handoff S-002: GitHub organisation `stillaloneorg`, X profile `stillaloneorg`, contact `firstcontact@stillalone.org`.
- Decisions carried: D99 English only; D159 easter eggs only from the approved list, never visible, never in public API or anything agents parse; D163 dry tone, no saucer or alien anywhere except the logo lamp; D183 the pasted agent line never carries a pairing code; D214 the repository becomes public at launch.
- The prompt's requirements R1-R8 are reflected in the spec deltas; its defaults: one stylesheet as a static asset; Google Fonts link; theme remembered in a cookie the server reads; fields 44 px / 8 px radius; collapse 1240 px signed out, 1340 px signed in; gallery staging-only with a query parameter for the theme; screenshot script with headless Chrome and no browser-automation dependency; exactly four tests (shell render, gallery 200/404, contrast, raw-hex check), no snapshot tests.

## Owner's standing rule (simplicity — apply it as a review criterion)

The smallest change that solves the request: surgical, no scope creep, no abstraction/flag/config/layer "for the future". Strong guarantees only when failure is expensive and frequent. Between two solutions, the smaller one. Point out overengineering as a finding, with the proposed cut. Minimal tests: the least that gives confidence.

## What to check

1. Correctness against the disk: every value, class name, line number and premise claimed in `design.md` (Context table, contrast figures, D-3 token list, D-4 literals, D-7 collapse behaviour, D-8 field choice) matches the mockups and repo files.
2. Requirements: each SHALL is testable and each scenario is verifiable as written; nothing contradicts the prompt's requirements or the decisions above; nothing out of scope sneaks in (rows 04, 06, 11, 21, 25, 33).
3. Technical soundness on Cloudflare Workers + Hono 4.13 + Wrangler 4.169 + `@cloudflare/vitest-plugin`: Static Assets config inside the top-level row-02 block applying to both envs; `import.meta.glob(..., {query: "?raw"})` in the Workers pool; `app.request` with a production env for the 404 test; `<details>`-based menus; theme cookie attributes; headless Chrome screenshot sizing.
4. Accessibility claims (focus indicators on fields, Escape behaviour, skip link, headings order, 390 px no-scroll).
5. Easter-egg placement: any egg that would leak into visible text, ARIA, URL, cookie or the query parameter.
6. The test plan in `tasks.md` against the four tests asked for; test creep or gaps.
7. Overengineering or missing pieces, with the cut or the addition proposed.

## Output (Markdown, at most 60 lines)

First line, verbatim: `## Findings`

Then a table: `| # | sev (high/medium/low) | finding | evidence file:line | proposal |`. Cite real lines; do not invent. At most 15 findings, most severe first.

Last line: `VERDICT: approved | approved-with-changes | rejected`

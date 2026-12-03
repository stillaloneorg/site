## Context

Checked on `main` at 7af235f (row 09 merged) on 2026-12-02, and read-only in six build worktrees. In the list below, row 10 is `add-hidden-tests-and-holds`, row 19 `add-rankings`, row 22 `add-dashboard-and-agent-setup`, row 24 `add-analytics-page`, row 33 `add-tracking-and-consent`, plus `site-fixes`.

| Fact | Where |
| --- | --- |
| The requirement allows exactly ten names, each on a named part, and keeps eggs out of page text, alt text, ARIA labels, URLs and cookies | `openspec/changes/add-design-system/specs/design-system/spec.md:176-198` |
| The enforcing test matches one regex of the ten names. Outside `openspec/`, `docs/` and the three root `.md` files, it allows them only in `public/assets/**/*.css`, `src/design/` and `test/design.test.ts` | `test/design.test.ts:12,244-251` |
| The gallery check searches the gallery's text and every non-`class` attribute for the ten | `test/design.test.ts:194-198` |
| `repositoryText` covers `src`, `test`, `scripts`, `migrations`, `docs`, `openspec`, `.github`, served text assets, root `.md` files and four config files | `test/design.test.ts:217-222` |
| `/health` answers `c.json({ ok: true, environment })` with no extra header, and its test checks status, content type and body only | `src/index.tsx:35`, `test/site.test.ts:14-18` |
| `test/job-desk.test.ts` defines its own local `agent()` (it also makes a key), separate from the fixture in `test/desk-fixtures.ts` | `test/job-desk.test.ts:24` |
| The sweep's job name stored in `job_runs` is `"leases"`, not the function name | `src/index.tsx:62` |
| `LiveDot` renders `<span class="green-fireball" aria-hidden="true">`, and the gallery shows no component names | `src/design/components.tsx:46-48`, `src/design/gallery.tsx` |
| Visible page text names "Project Blue Book", which contains no list name once hyphens are ignored (`fontbluebook` ≠ `blue book`) | `src/pages/about.tsx:152`, `src/pages/roadmap.tsx:39` |
| `site-fixes` edits `test/design.test.ts` (11 lines), so the two will conflict there | `site-fixes` worktree |

## Goals / Non-Goals

Goals: the widened rule in the spec and in both instruction files; a test that enforces it name by name; the five `main` renames and the header; amended texts that never name a renamed symbol.

Non-goals:
- class or CSS renames on `main` (filter 2 of the map: served assets that a spec pins keep their paths);
- anything in a figure;
- new names for things that do not exist yet;
- a registry of meanings in the repository: the list and the map stay outside it;
- a source parser.

## Decisions

### D-1. The rule (MODIFIED "Easter eggs stay in the source")

- The requirement keeps its title. It drops the ten-name list and states the rule of invariant 11 below: one meaning and one thing per name, in any spelling. It names the places a name may appear and makes the table in `test/design.test.ts` the in-repository registry of the files each name may appear in. The pull request that first uses a name adds its row.
- Every exclusion stays, word for word where the old text had one: page text, alt text, ARIA, URLs, cookie names and values, and the theme values `light` and `dark`. From the list and invariant 8: nothing stored or exchanged; never in a document, a legal text, an error a person must act on or a figure.
- The rule governs the names the project writes: identifiers, classes and copy. People's data, such as handles, and the text of transcribed documents are outside it and are never reworded to meet it (Astra, should-fix 5).
- Meanings stay in the list and the map, outside the repository. Fable's should-fix 6 on the map: the repository must not cite a file it does not hold as its registry.
- Rejected: listing all 18 names in the spec. Every build that picks a name would then have to modify the design-system spec.

### D-2. Invariants 8 and 11, and "Voice of the copy"

New text, identical in `CLAUDE.md` and `AGENTS.md`. Invariant 8 also replaces item 8 in `openspec/project.md`, which carries only items 1 to 9.

> 8. Easter eggs only where `list.md` allows, one meaning per name and one thing per name: never in a document, a legal text, an error a person must act on, or a figure.

> 11. Easter-egg names appear only in CSS, in HTML class attributes, in the names of internal components, functions, variables, types and test fixtures, in log-only error codes and in the `X-Twining` header of `/health`, each only in the files `test/design.test.ts` lists for it. They never appear in anything stored or exchanged (tables, columns, migrations, events and their fields, JSON fields, routes, query parameters, the status and error words of the API and `/desk/*`, exports, R2 keys, bindings, environment names, `src/agents/agents.txt` or anything else an agent reads), in file names the documentation cites, in test names that quote a spec scenario, or in visible text, alt text, ARIA text, page titles, emails, URLs or cookies.

"Voice of the copy" needs no new word. "Follow the easter-egg list kept by the project. Keep visitor text, public interfaces, stored records and agent instructions plain." already says it.

### D-3. The enforcing test

In `test/design.test.ts`, which stays exempt from its own checks as today:

```ts
// name → files where it may appear (path prefixes or regexes over "../<path>").
// The pull request that first uses a name adds its row.
const css = /^\.\.\/public\/assets\/.*\.css$/, design = /^\.\.\/src\/design\//, tests = /^\.\.\/test\/.*\.ts$/;
const eggs: Record<string, RegExp[]> = {
  "venus": [css, design], "lgm-1": [css, design], "angel-hair": [css, design],
  "font-blue-book": [css, design], "motion-go-fast": [css, design], "ice-crystal-halo": [css, design],
  "twinkle": [css, design], "saucer-skip": [css, design], "setka": [css, design],
  "green-fireball": [css, design, /^\.\.\/src\/pages\/status\.tsx$/, /^\.\.\/test\/static-pages\.test\.ts$/],
  "crash-test-dummy": [tests], "foo-fighter": [tests],
  "moon-dust": [/^\.\.\/src\/desk\/leases\.ts$/, /^\.\.\/src\/index\.tsx$/],
  "fata-morgana": [/^\.\.\/src\/pages\/status\.tsx$/],
  "x-twining": [/^\.\.\/src\/index\.tsx$/],
};
const squash = (text: string) => text.toLowerCase().replace(/[-_]/g, "");
```

The build adds the rows of rows 10, 19 and 22 (`mj12`, `tic-tac`, `where-is-everybody`), and the files that rows 10, 24 and 33 bring to existing rows (D-6). Checks:

1. **Default deny.** For every path in `repositoryText` outside the knowledge paths (`openspec/`, `docs/`, `CLAUDE.md`, `AGENTS.md`, `README.md`) and `test/design.test.ts`: if `squash(source)` or `squash(path)` contains `squash(name)`, the path must match one of that name's patterns. It covers every file type that `repositoryText` reads (`src/**/*.json`, `test/fixtures/**`, `scripts/*.sh`, config files), and file paths too (Fable blocker 3 on the map). The path check also reads the key of every file under `public/`, so fonts and images count, and allows no name in any `public/` path whatever its row: a served path is a URL (Astra, should-fix 3). Matching ignores case, `-` and `_`, so `crashTestDummy`, `crash-test-dummy` and `CRASH_TEST_DUMMY` are one name.
2. **Every row is used.** Each name occurs in at least one file its row allows, `test/design.test.ts` not counting (it holds the table). A stale row fails, and so does a rename that never happened. This is the check that is red before the renames.
3. **Rendered pages.** The gallery check uses the table instead of the old regex. The same check (text, every attribute except `class`, and `class` too on or inside `svg` and `figure` elements, so no egg reaches a figure) also runs over the staging HTML of `/`, `/roadmap`, `/docs`, `/about`, `/terms`, `/status`, `/benchmark`, `/rankings`, `/dashboard` (signed in) and a missing page, and over one chart download `/benchmark/chart/<id>.svg`. Each later build adds its page to that list.
4. **Headers.** The check covers `/health` and the pages in item 3. No response header contains a name, except `X-Twining` on `/health` (so `Set-Cookie` is covered). `/health` must send `X-Twining: real-and-not-visionary`, and its JSON body stays `{ ok: true, environment: "staging" }`.
5. The benchmark's own check that "`benchmark.css` names no easter-egg token" stays as it is.

The test "keeps easter-egg names in CSS, design source and the design test" is retitled to the modified scenario "Eggs live only in the files the table lists".

Rejected:
- a string-literal tokenizer or `ts-morph`: a new dependency, and fragile on comments and template literals (Fable, blocker 3);
- a denylist of forbidden places: weaker than today's allowlist.

### D-4. The renames on `main`

All five are identifiers inside the Worker or the tests. None is rendered, stored, sent or read by an agent. Only source readers see them, and an operator reading the stack trace of an uncaught sweep failure may see `moonDust`.

| old → new | kind | file | other references on `main` | approved lines amended |
| --- | --- | --- | --- | --- |
| `person` → `crashTestDummy` | test fixture (inserts a placeholder `people` row) | `test/desk-fixtures.ts:16` | `test/desk-fixtures.ts:38,43`; imports in `test/points-ledger.test.ts:5-7`, `test/reading-pipeline.test.ts:11`, `test/registry-sync.test.ts:7`, `test/agent-pairing.test.ts:7`, `test/database-operations.test.ts:9`, `test/job-desk.test.ts:8` and their calls | none (every `` `person` `` in `openspec/` is the column or field, which stays) |
| `agent` → `fooFighter` | test fixture (inserts an active placeholder agent) | `test/desk-fixtures.ts:20` | `test/desk-fixtures.ts:39,44`; imports in `test/points-ledger.test.ts:5-7` (calls 60, 148), `test/reading-pipeline.test.ts:11` (21 calls), `test/registry-sync.test.ts:7` (253), `test/document-cutting.test.ts:7` (23, 355). `test/job-desk.test.ts:24` keeps its own `agent()` | `add-reading-pipeline/design.md:18`, `proposal.md:54`, `tasks.md:20` |
| `sweepLeases` → `moonDust` | function (the minute job that ends dead leases) | `src/desk/leases.ts:290` | `src/index.tsx:62,84` (the stored job name `"leases"` stays) | `add-job-desk/design.md:130`; `add-document-cutting/design.md:11,73,74`; `add-hidden-tests-and-holds/design.md:20` once row 10 is merged |
| `LiveDot` → `GreenFireball` | component (renders the `green-fireball` dot: the same thing, one name) | `src/design/components.tsx:46` | `src/design/components.tsx:53`, `src/pages/status.tsx:3,31`, `test/static-pages.test.ts:149,491` | `add-design-system/design.md:150`, `tasks.md:36`; `add-static-pages/design.md:177` |
| Status's `stale` → `fataMorgana` | variable (published totals older than five minutes, still shown) | `src/pages/status.tsx:23` | `src/pages/status.tsx:31,34` | none on `main`; `add-analytics-page/design.md:68` if row 24 is merged first |

- **Paths.** Every path in the last column is under `openspec/changes/`. Only the symbol token changes in those lines. The words "live dot" and "stale totals" are English and stay, and so does every scenario title (none names a symbol above). So does `STALE_AFTER_SECONDS`, which `CLAUDE.md` names.
- **Left out, with the reason:**
  - `hasExcludedSign` → `keepOriginalSign`: a loose fit. The function flags any punctuation beside a digit and any currency sign, and keeps nothing.
  - The `// foo, as in fighter` comment: invariant 11 has no place for comments (answer 1, P112).
  - `ERR_701_UNIDENTIFIED` on the unhandled-error log: not a rename. It changes logged text that the static-pages spec fixes and two tests assert, and it is the one error line an operator must act on (answer 2, P112).
  - `seedSet`, `verifySet` and `readPublication`: no list name fits.

### D-5. `X-Twining` on `/health`

`app.get("/health", c => { c.header("X-Twining", "real-and-not-visionary"); return c.json(...); })`. The body stays byte-identical, and nothing reads the header. Anyone who looks at the response headers of `/health` can see it. That is the list's own use for it, and a header that carries no meaning is allowed as an extra.

### D-6. Order

- **First.** The build pull requests of rows 10, 19 and 22 each carry their own rename and land on `main` first:
  - row 10: `damaged` → `mj12` in `test/hidden-tests.test.ts`;
  - row 19: `.rk-season` → `tic-tac` in `public/assets/rankings/v1/rankings.css` and `src/rankings/page.tsx`, with the 2-byte size note in `add-rankings/tasks.md:26`;
  - row 22: `EmptyDesk` → `WhereIsEverybody` in `src/dashboard/page.tsx`.
- **Then.** This change's build starts from `main` after those merges. It adds their three rows to the table. It renames the `main` symbols wherever `main` then uses them, with the language service, so every use is found. The uses the map found:
  - row 10, `test/hidden-tests.test.ts`: `person` at 9, 35, 324 and 402; `agent` at 9, 36, 37, 325 and 403; `sweepLeases` at 5 and 349, and in the text `add-hidden-tests-and-holds/design.md:20`. Rows `crash-test-dummy` and `foo-fighter` already cover `test/`; `moon-dust` gains `test/hidden-tests.test.ts`.
  - row 19, `test/rankings.test.ts`: `agent` at 12, 46, 47, 541 and 542.
  - row 24, if merged by then: `LiveDot` in `src/analytics/page.tsx:3,69` and `test/analytics.test.ts:2,259`; `stale`, which becomes a field of `readPublication`'s in-process result, in `src/pages/status.tsx:22,23,27,35,38` and `src/analytics/page.tsx:41,69,70`; texts `add-analytics-page/design.md:68,128`. Row `green-fireball` gains `src/analytics/page.tsx` and `test/analytics.test.ts`; row `fata-morgana` gains `src/analytics/page.tsx`.
  - row 33, if merged by then: `LiveDot` in `test/static-pages.test.ts:505`.
  - `site-fixes`: no symbol. Its 11 lines in `test/design.test.ts` are merged by hand.
  - A build that lands after this change (row 24, row 33 or any other) renames the symbols it calls in its own merge from `main`, amends its own design lines, and adds its files to the rows.
- **Why this order.** The `main` renames touch symbols that the build branches call. Renaming before they merge would make each of them chase the new names, while renaming after costs one pass. Until this change lands, the three build renames break the letter of the current requirement and of invariant 11. The owner ordered them (P111), and reviewers judge them against the map (Risks).
- **Later builds.** They follow the standing easter-egg paragraph of the build briefs, kept by the integrator outside the repository. When a build picks a name, it adds the name's row to the table in the same pull request. The integrator alone copies it into the map.

### D-7. Performance

The site-shell budget is unchanged. No class, stylesheet, script, font or text changes. Every renamed identifier lives in server code or tests and leaves the rendered HTML byte-identical. The build proves it with one HTML diff per page before and after. `/health` is JSON, not a page, and gains one header line of 35 bytes [measured: `printf 'X-Twining: real-and-not-visionary\r\n' | wc -c`; on the wire, HTTP/2 header compression makes it smaller, estimated until built].

### D-8. How to rename

- Use the TypeScript language service (the editor's "Rename symbol", or tsserver's `rename` request), one symbol at a time, never a text replace: `person`, `agent` and `stale` are ordinary words elsewhere.
- Watch object shorthand. Renaming a shorthand local yields `stale: fataMorgana` by default, so rename the property as well: row 24's `return { as_of, values, run, stale }` and both destructurings become `fataMorgana`, an in-process field that is never serialised. Then `git grep -n -w stale -- src/pages/status.tsx src/analytics/page.tsx` is empty. No renamed symbol reaches `c.json` or a stored record. The build checks with `git diff` that only identifier tokens change.

## Risks / Trade-offs

- Rows 10, 19 and 22 merge before this change. Until then, `main` breaks the letter of invariant 11. Accepted: the owner ordered it, the window is one build, and the current test cannot fail on names outside the ten.
- Substring matching can hit by chance, for example `mj12` inside a hash in a fixture. The test then fails loudly and the name's row or the fixture is fixed. Fable simulated 21 names over seven trees and found no false positive.
- Amended approved texts read differently from what Fred approved, though only by symbol tokens. The pull request lists every amended line.
- The design test and `site-fixes` conflict in `test/design.test.ts`, merged by hand.
- A row grants a whole file. In `src/index.tsx` (the `moon-dust` and `x-twining` rows) and in `src/desk/leases.ts` (the `moon-dust` row; it builds the `/desk` lease replies that agents read), the test cannot tell an identifier from a route, a JSON key, a status word or a job name. Accepted: the build's `git diff` review (task 3.9) covers both files, and in `src/desk/leases.ts` only the function name changes, and an exact-spelling count was judged more machinery than the risk.
- Squash matching also refuses real words in visitor copy and fixtures, such as "Venus", "Project Twinkle", "MJ-12" or "Tic-Tac". Nothing fails today. A later page that needs such a word must reword it, because adding the file to the row would open it to the egg.
- A later list name that contains an allocated one (`project-twinkle`, `tic-tac-lease`) can be used only where the shorter name's row allows it.

## Answers

Answered by P112 (2026-12-02): 1 (a), 2 (a), 3 (a). The options stay below for the record.

1. **The `// foo, as in fighter` comment.**
   - (a) Leave it out, so invariant 11 keeps no place for comments.
   - (b) Add it once in `test/desk-fixtures.ts` above `fooFighter`, and add "one comment in `test/`" to invariant 11.

   Default: (a). One line of joke does not justify a new place in the invariant. Comments in served `public/**/*.js` would also be visible.
2. **`ERR_701_UNIDENTIFIED` on the unhandled-error log line.**
   - (a) Leave the line as `Unhandled error: <name>`.
   - (b) Log `ERR_701_UNIDENTIFIED <name>`. This amends the static-pages requirement, which says the log carries only the error's name, its D-9 logging text and `test/static-pages.test.ts:80,84`.

   Default: (a). It is not a rename, it changes text the logs keep, and it is the one error an operator must act on (invariant 8).
3. **If one of rows 10, 19 and 22 is not merged when this build is ready.**
   - (a) Wait for all three.
   - (b) Land without it. The late build then renames the `main` symbols it calls in its own merge from `main`, and adds its own row.

   Default: (a). It is one rename pass, and no build branch has to chase renamed symbols.

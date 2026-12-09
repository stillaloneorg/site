## Why

`/benchmark` and Agent setup's recommended models show UAP-Bench v1: a character-error and faithfulness index measured with the old prompt on 18 documents. Since then the desk changed how it reads and settles: prompt v20 (rules-r2m+, SHA-256 `1947e229…`), comparator `layout-4` and the third-agent rule (`src/science/rule.ts`). v1 no longer measures what the site does. UAP-Bench v2 replays the site's own pipeline on real scans, so the question the page answers, "which two models should read together?", is measured the way the desk works today (P403, P411; Fred's D1 to D6, 2026-12-08; plan 4a, 2026-12-09).

The v2 run is outside this repository (`~/.config/stillalone/bench-v2`, copied to `11-benchmark/build-v2/`). As of 2026-12-09:
- 24 reader configurations read 54 scored pages and 14 hold-out pages blind: four Claude models at three efforts, Astra and Sol (high), Grok, Muse Wonder Full and Muse Spark at three efforts, and Ember. Every call failed none [measured: `calls.jsonl`, 1,436 calls].
- Runs 2 and 3 of every Claude configuration are under way.
- The answer key is being judged by three top-tier models against the scans, then checked by Fred.

## What Changes

- **Same page, new measure.** The v1 page frame stays: the pairs scatter with its frontier, the pair matrix and heatmap, the ladders with brackets and run ticks, the board counts, the time chart, the full table, GET controls, "Save as image" and the CSV. It is fed v2 figures, all labelled "UAP-Bench v2 · preliminary".
- **The v2 index** is 100 minus the lines the site's comparator (`layout-4`) opens between a reading and the answer key, per 100 answer-key lines. Its 95% range resamples documents. A reader's runs are its ticks. Higher is better, as in v1, so `ranked`, `recommend` and Work's `secondReadWords` keep their order.
- **The v2 pair figures** replay the desk on each page:
  - two blind readings compared with `layout-4`;
  - the third reader the site's rule picks (the first of Fable 5.2, Opus 5.5 and GPT-6.2 Astra that is neither reader) settles what it can.
  - The scatter then plots lines left to a person per 100 lines (x) against wrong lines published per 100 lines (y).
- **Two sections change subject, built on the existing grid and bar charts:**
  - "By kind of page" (form, typed, teletype, handwritten, other) replaces "Clean generated pages flatter every model". v2 reads only real scans.
  - "What goes wrong" (words, punctuation, lines left out, lines added) replaces the trap bars.
- **Removed, because v2 does not measure them:** "Three things every model does well", "Translation into English", "The hall of invented words", the money chart frame and the red mark with its suggestion line. In their place, one line points to Agent setup's suggestions.
- **Ranking needs one complete run, not three.** Runs show as ticks, and "unstable" needs two runs. Otherwise only the Claude rows would be ranked, and Agent setup would show "Not measured yet" for OpenAI, xAI and Meta.
- **One source file.** `scripts/import-benchmark.ts` reads one `scoreboard.json`, which the v2 harness writes in the page's shape. It records its name and SHA-256, validates everything before writing, and gives byte-identical output. One refresh is one commit.
- **Recommendations.** `recommend` is unchanged in code: the best ranked index per provider. Translation reads "Not measured yet", since v2 has no translation part. The model-recommendation scenarios move to v2 fixtures.

Not built here: new runs, Gemini, Terra and Luna (outside the repository, Codex C at its stop); translation, arbitration and flag-check measures; per-page or hold-out figures of any kind (invariant 5); a v1 archive view (v1 stays in Git history); a new drawing.

## What Fred should know

- **The answer key.**
  - 47% of the errors on v1 pages sat on 287 lines that at least 20 of 24 models missed: old-convention leftovers and stamp or illegible calls.
  - The page will use the key after the judges and your check. Until then the figures are inflated and the gaps compressed. The model order was the same under both scorings [measured: `scores/tables.md`, `scores/norm/tables.md`].
- **Effort.** On today's data, low effort scores the same as high for every Claude, Meta and Grok model, inside every range, and is 1.5 to 4 times faster. `recommend` already picks the best median, which today is Opus 5.5 (low). Whether to prefer the fastest configuration inside the leader's bracket is Open Question 3.
- **Removed sections.** Four approved sections and the money frame disappear. That is Open Question 1.
- **Translation.** Agent setup's translation cell becomes "Not measured yet" (Open Question 2).
- **Data size.** The data file shrinks: 24 to 30 rows and about 300 pairs, against v1's 30 rows and 405 pairs.

## Capabilities

### Modified Capabilities

- `benchmark-page`: the import, the labels and section order, ranking, pair figures, missing values, controls and the chart list change. The red-mark requirement is removed, and one suggestion line is added. Base: `add-benchmark-page`, merged on `main` and not yet archived.
- `model-recommendation`: the translation measure and the scenario figures. Base: `add-third-agent-settling`.

## Impact

- **Code:**
  - `src/benchmark/page.tsx` (data types, chart list, section copy, CSV columns);
  - `src/benchmark/recommend.ts` (translation reads "Not measured yet");
  - `scripts/import-benchmark.ts`;
  - `src/benchmark/data.json`;
  - no stylesheet change expected: the new grid and bars reuse the existing chart classes in `public/assets/v1/benchmark.css`; a needed change gets a new versioned path.
- **Callers of `Row` and `Data`** (field names kept where the meaning carries):
  - `src/home/work.tsx` (`secondReadWords`, recommendations);
  - `src/home/page.tsx` (`minutes_per_page_median`);
  - `src/agents/routes.tsx` (`recommend`);
  - `src/index.tsx` (`/benchmark`, chart and CSV routes unchanged);
  - tests `test/benchmark.test.ts`, `test/home-and-work.test.ts`, `test/third-agent.test.ts`, `test/discoverability.test.ts`.
- **Database, routes, tokens:** none. No new route; chart ids change (D-4).
- **Knowledge layer:** `README.md`, `CLAUDE.md` and `AGENTS.md` ("Where things live", "State"), `docs/decisions.md`.

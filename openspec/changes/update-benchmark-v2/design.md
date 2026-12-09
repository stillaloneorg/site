## Context

This change keeps row 26's page and swaps its measure. The facts were read on `main` at 1d1b3de and in the v2 run folder on 2026-12-09.

| Fact | Where | Consequence |
| --- | --- | --- |
| `page.tsx` draws ten charts from `Data` (`rows[]` with `combined`, `combined_ci95`, `per_run[]`, `parts`, `invents_text`, `trap_failures_by_kind`, `minutes_per_page_median`; `pairs[]` with `run1`, `mean_over_run_pairs`, `range_over_run_pairs`). | `src/benchmark/page.tsx:12-36` | v2 fills the same row and pair shape where the meaning carries, and drops the rest (D-2). |
| `ranked` needs three complete runs. `recommend`, `secondReadWords` and the ladder sort by `combined`, highest first. | `page.tsx:62`, `recommend.ts`, `src/home/work.tsx:31-44` | The v2 index keeps "higher is better" (D-1). Ranking needs one run (D-3). |
| Home reads `minutes_per_page_median` from every row. The CSV at `/benchmark/scoreboard.csv` names v1 columns. | `src/home/page.tsx:137`, `page.tsx:817-828` | The field is kept; the CSV columns follow the v2 row (D-2). |
| v2 scorer: the site's `layout-4` `compare` and `agreedText` and `thirdOutcome`, copied byte for byte from `main` 8868e04. It replays 145→84→61 under `layout-3`, exactly as the lab measured. | `bench-v2/site/SOURCE`, `replay-check.ts` | The pair figures are the desk's own arithmetic, not a proxy. |
| v2 rep 1: 24 configurations × 54 scored pages, 0 failed calls; 25,982 pair-page replays; 95% ranges ±3.5 points; low effort scores the same as high for Claude, Meta and Grok. | `bench-v2/scores/tables.md` [measured 2026-12-09] | Today's figures; final ones after the answer key is checked (D-5). |
| 47% of rep-1 errors are on 287 to 343 answer-key lines that at least 20 of 24 readers miss. A three-judge panel (Opus 5.5, Fable 5.2, GPT-6.2 Astra, with the scan) is deciding them for Fred's check. | `bench-v2/judge/` | The page waits for the checked key (D-5). |

## Goals / Non-Goals

Goals:
- Every v2 figure traces to one hashed file made by the v2 harness.
- The page and Agent setup show v2 with the fewest code changes.
- Nothing about a hold-out page reaches the repository.

Non-goals:
- New runs, models or measures (translation, arbitration, flag check).
- A v1 archive view.
- A new drawing.
- Publishing the harness.

## Decisions

### D-1. The v2 index
- **Index:** 100 − (lines `layout-4` opens between the reading and the answer key) × 100 / (non-empty answer-key lines). The answer key is the v1 truth converted to v20 marks, plus the judged and checked hold-out pages.
- **Disputed spans:** lines where the two conversions of the key disagree are left out of both counts.
- **Per row:** the median over the row's runs. Its range is a 2,000-draw bootstrap over documents. `combined_min` and `combined_max` are its lowest and highest run.
- Higher is better, so every caller's sort stays.
- The caption reads: "100 minus lines wrong per 100 lines, against the checked answer key; 95% range, resampled documents".

### D-2. The data file

One input, `scoreboard.json`, written by the harness's export. `bench` is "UAP-Bench v2". `sources[]` records its name and SHA-256.

**Rows** keep these fields:
- `row`, `model`, `effort`, `runs`;
- `combined`, `combined_ci95`, `combined_min`, `combined_max`;
- `per_run[].{run, combined, complete}`;
- `minutes_per_page_median` (median seconds ÷ 60);
- `usd_reported_per_run`.

Rows add:
- `kinds` (the index per kind of page: form, typed, teletype, handwritten, other; null when the row has no page of that kind);
- `errors` (lines per 100 answer-key lines for each of words, punctuation, omitted and added).

Rows drop `parts`, `invents_text`, `trap_failures_by_kind`, `usd_list_price_per_run` and the per-run translation and cost.

**Pairs** keep `a`, `b`, `run1` and `mean_over_run_pairs`, `range_over_run_pairs`, `run_pairs`. They rename the two rates to:
- `person`: lines left to a person per 100 lines;
- `wrong`: wrong lines published per 100 lines.

Pairs add `third` (the model the site's rule picks), `pages` and `documents`. A pair is shown with at least 50 pages over at least 10 documents.

The import validates before it writes:
- one `bench` value;
- every pair names two rows of different families;
- runs are distinct and match `runs`;
- every figure is a number or null.

On failure it writes nothing. Rows are sorted by id and pairs by `a` then `b`, so the output is byte-identical for the same input.

Rejected:
- Keeping three sources: v2 has no `status.md`, and completeness is in the export.
- Reading the run folder live.

### D-3. Ranks and runs
- A row is ranked with at least one complete run and a numeric median and range. The bracket leader rule is unchanged.
- Ticks are drawn per run, and "unstable" needs two or more runs spread over 1.5 points.
- The sub-header names the runs present ("runs: 1 to 3").
- Rejected: three runs for every row. Only Claude has them, and runs 2 and 3 of the other routes are slow (Grok) or out of quota (Codex C).

### D-4. Sections and charts

Sections, in HTML order:
- `#q` with `#mxH`: pairs scatter, matrix and heatmap.
- `#nowBandH`.
- `#ladH`: ladders.
- `#dbH`, "By kind of page": a model × kind heat grid at the selected effort.
- `#ledH`, "What goes wrong": four bars per model at the selected effort.
- `#costH`, "What a good reading costs in minutes": the time chart; the table keeps the tool-reported cost per run.
- `#tbH`, `#runH`, `#cantH`.

Removed: `#stH`, `#trH` and `#hallH`.

Eight charts, each with "Save as image":
- `pairs`, `pair-matrix`, `pair-heatmap-high`;
- `index-best`, `index-all`;
- `kinds`, `errors`;
- `index-time`.

The file name is `uap-bench-v2-<id>.svg`, built from `bench`.

No stylesheet or token change is expected: the kinds grid reuses the translation grid's classes and the error bars the trap bars'. A needed CSS change gets a new versioned path.

### D-5. Order of work
1. Proposal.
2. Build on today's rep-1 data, marked preliminary.
3. After Fred's check, one data commit: runs 2 and 3, the checked key and the hold-out pages.

The import makes the refresh mechanical.

### D-6. Invariant 5

The export writes aggregates only: no page id, page text or per-page figure. The import refuses any key outside D-2's list, so a per-page field cannot slip through.

## Open Questions

1. **Remove "Three things every model does well", "Translation into English", "The hall of invented words" and the money frame?** v2 measures none of them. Default: remove them; v1 stays in Git history.
2. **Agent setup's translation cell.** Default: "Not measured yet". Alternative: keep the v1 translation figure with a "UAP-Bench v1" label, which needs a second data file.
3. **Should `recommend` pick the fastest configuration inside the provider's top bracket, instead of the best median?** Default: no change in this proposal. It would pick Opus 5.5 (low) today either way.
4. **The two new headings, "By kind of page" and "What goes wrong".** Default: as written. Fred may reword them.

## Answers

Fred, 2026-12-09, "5a": all four defaults. The four unmeasured sections and the money frame are removed; translation reads "Not measured yet"; `recommend` keeps the best median; the headings stay as written.

## 1. T0 — Preserve C6 before C9

- [x] 1.1 SA saved the private rehearsal export before reset (2,274 lines, 22,556 events and 529 reading files, per approved plan v2).
- [x] 1.2 Verify the joins, hashes, spans, recorded outcomes and scan references before discarding any rehearsal state.

## 2. T1 — Blind offline readings

- [x] 2.1 Have the three rehearsal models reread the same 20 Danish and 10 Blue Book forms and 15 controls (five typed or teletype, five table, five card) under draft v30. Keep p003 for testing.
- [x] 2.2 Replay through layout-5 and the patched third check. Compare with v29 on the same pages, including zero differences. Allow at most two text revisions before freezing v30. (15/12: v29 → v30 person lines per page: Danish handwritten forms 7.5 → 4.5, Blue Book forms 2.8 → 2.2, tables 5.2 → 1.8; a fuller v30b measured the same over two samples, so only its margin-text and `%` sentences were kept.)

## 3. T2 — Site and tests

- [x] 3.1 Fix third agreement unconditionally. In `test/third-agent.test.ts` test seven field cases with “Alpha beta:”, omission, Nej beside the label and Ja on its own line. Cover mirrors, spaces, tabs, one to three breaks, CRLF, page edges, UTF-8, repeats and overflow. For every fixture triple rule out choosing a wordless side when C has words in the other side's range.
- [x] 3.2 Reproduce p003 (15 open, six third, nine person). With marks agreed, check that exactly lines 3–6 remain open.
- [x] 3.3 Measure isolated typed signs and empty table cells under layout-5 in `test/reading-pipeline.test.ts`. A blank A wins over a lone `-` or `?` in B in both synthetic examples.
- [x] 3.4 Apply the v30 rules, invented card and all version references. Pin the block, check for contradictory wording and update desk and reply tests.
- [x] 3.5 Render empty A and B choices as “Nothing here” alone. Add tests for live lines, punctuation, whitespace and signed-out views. Keep practice and script behaviour.
- [x] 3.6 Update README, CLAUDE, AGENTS and decision 388. Validate OpenSpec strictly.
- [ ] 3.7 Run typecheck, the full Worker and browser suites and page budgets. Have Astra review the exact integrated head before Fred merges.

## 4. T3 — Scan audit and replay

- [x] 4.1 Audit all 104 empty-side settlements and expand to whitespace-only spans in both directions and human decisions. Classify true omission, moved text or wrong against scans. Count adjacent opposite-empty pairs and how they were decided.
- [ ] 4.2 Replay the 227 rehearsal pages with old and new third checks. List every changed outcome. Require every T3 wrong third settlement open, no new empty-side settlement and at most 2% more person lines. (15/12, 86 pages with a third reading: all 13 wrong settles open, 0 flips, 0 new empty-side settles, person lines 310 → 334, +7.7%: above this 2% limit, for Fred to accept.)
- [ ] 4.3 Replay saved UAP-Bench v2 triples for all pairs. Require no rise in wrong lines published overall and at most one more wrong line per pair. Keep each desk model's non-form v30 index within 1.0 point.
- [ ] 4.4 Check the rehearsal replay's isolated sign candidates against scans. Only confirmed loss in rehearsal calls for a narrow pinned layout-6 and both archive verifiers. (15/12: T1 found the printed "—" before a sub-label kept from the reader who omitted it, 32 places under v29 and 18 under v30; no answer sign lost. Not fixed here; for Fred to decide.)

## 5. Staging and S1 go/no-go

- [ ] 5.1 After Fred merges and staging deploys, read the 45 pages afresh with GPT-6.3 Astra and Haiku 5.5, Fable third. Count only pages with instructions 30 in all three submitted events. Walk 20 Review lines by hand, check no neighbour appears on an empty side, and verify publication through archive-staging and its verifier.
- [ ] 5.2 Compare v29 and v30 on the same pages per collection. Require mean person lines per form page ≤ 2.0 and at least 60% lower, no page above six and p003 ≤ 2.
- [ ] 5.3 Check every empty-side third settlement and 50 random others against scans. Require zero wrong. Require both readers to agree on at least 90% of no-answer marks and controls to open at most 10% more lines per page.
- [ ] 5.4 Require at most one opposite-empty neighbour pair reaching a person per ten pages. If exceeded, withhold those pairs from volunteers until a joint decision exists.
- [ ] 5.5 Send results to Fred. Keep any failing collection closed at S1 (D2a). C9 and production deployment with S1 await his word. Keep publication paused pending the follow-up duplication and omission check. Defer S2 if needed.

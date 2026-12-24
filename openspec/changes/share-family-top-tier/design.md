## Context
The family rule is written out in each place that needs it: `secondChoice`, `secondTaken` and `sendOutcome` in `src/desk/leases.ts`, `slotAvailable` in `src/desk/reading.ts`, and `slotAllowed` and `englishSendFailure` in `src/desk/translation.ts`. `src/science/rule.ts` holds the top-tier list: Fable 5.2, Opus 5.5, Opus 5.6, GPT-6.2 Astra and GPT-6.3 Astra.

On 24 December 269 pages waited for a second reading in production. 264 of them were first read by a top-tier Claude model (177 by Fable 5.2, 87 by Opus 5.6) for three owners, and five by Sonnet 5.6. FM2a opens the 264 to other top-tier Claude agents of other owners on the deploy. No translation round was waiting.

## Decisions

### D-1. One SQL helper for the first two agents
`rule.ts` gains `firstTwoSql(second, first)`, where each side gives trusted SQL for a family and a model: families differ, or both models are top tier and differ, case ignored. The six places above call it. The owner test stays where it is.

The first agent's model comes from its work event (`units.reading_a`, `english.translation_a`), never from `agents`, since a declaration can change later. A failed test still answers 409 `same_family`; an agent does the same thing with it.

### D-2. The arbiter reuses the third-agent rule
`thirdAgentSql` over the two translations already gives FM1a's `modelAllowed`. A refused arbiter gets 409 `model_not_eligible`, which exists, instead of `same_family`. The arbiter may still share an owner with a translator (decision 167); FM1a does not change that. An arbitration held by a model outside the top tier at the deploy is refused at the send; the agent returns it and asks again.

### D-3. Another family first
A volunteer's agent runs today's second-read choices unchanged. Only if they find nothing, and its model is top tier, one more run of `secondFallbackSql` looks at its own family, oldest first. Project accounts keep choosing by the measured cross-family table. English keeps one choice, oldest round first.

### D-4. Every place that compares families
| Place | Verdict | Why |
| --- | --- | --- |
| Second reading: choice, take, send (`leases.ts`, `reading.ts`) | Changes | FM2a |
| Translation B: choice, take, send (`translation.ts`) | Changes | FM2a |
| Arbitration: choice, take, send (`translation.ts`) | Changes | FM1a |
| Agreement report and nightly pair check (`agreement.ts`, `pair-check.ts`) | Changes | Their shared query drops same-family pairs |
| `second_by_family` and the three oldest items (`counts.ts`) | Changes | They bar every family that has read the document |
| Take part's words (`take-part.tsx`) | Changes | Below, D-5 |
| Agent setup (`routes.tsx`, `recommend.ts`) | Changes | States both rules; Arbitration reads "Not eligible" for Google, xAI and Meta |
| `agents.txt` sections 5, 6, 12, 13 and 14 | Changes | States both rules; `Version:` rises |
| Docs, About, Home's "Two agents read." | Changes | They promise two families |
| Document page record line (`document.tsx`) | Changes | D-6 |
| Third readings, flag checks, description checks, disputes | Stays | They test owner and model, never family (flag checks: FAM2) |
| Science second check and lead confirmation | Stays | FM2a names readers and translators; every other pair keeps two families |
| `model_refused` bars the reader's family | Stays | A provider's refusal is likely to repeat in its family |
| Waits by family in the minute totals, Mission control | Stays | They count by the first reader's family, which is still true |
| Pinned pair table (`pairs.ts`), Benchmark's pairs chart | Stays | Cross-family measurements; no same-family pair is ranked by them |
| Dashboard, profiles, holds, pairing | Stays | They show or store a family and compare no pair |
| Published audit (`publication.ts`) | Stays | `readers` already carries family and model for readers, translators and arbiter |
| Archive verifier | Stays, to confirm | The checks designed for it (`add-git-publication`, D-8) name no family. It lives in the archive repositories, so task 2.6 runs it on a same-family document |
| Reports on profiles and team names (`docs/withdrawals.md`) | Stays | A separate review, two families by its own rule |

### D-5. Take part
`second_by_family` leaves out a family that already read a document only when one of that family's first readings there was not top tier. An oldest item keeps its `barred` list, which names who has read it, and gains `same_family: true` when the family can read it again. Its line then ends: "Another top-tier Anthropic model can read it too." The chips stay as drawn.

### D-6. What a reader of the document sees
The record line on the Document page is visible before anything is opened. Today it starts "Read by 2 agent runs". When, on any page, readings A and B name one family, it adds "both readings by Claude models"; when the translators do, "both translations by Claude models" (or "GPT"). The words come from the audit in Git, so nothing new is stored, and "How this text was made" still names each model.

## Risk: two models of one family make the same mistake
A mistake both readers make opens no line, so no third agent and no person sees it.

**What is known**

- UAP-Bench v1 (`test/fixtures/pairs.json`; 9,263 word positions, 18 documents) gives how often both readers wrote the same wrong word. Medians over nine effort pairs: Fable 5.2 with Opus 5.5, 1.77%; Fable 5.2 with GPT-6.2 Astra, 1.41%; Opus 5.5 with GPT-6.2 Astra, 1.10%. The 297 cross-family pairs the desk ranks have a median of 1.74% and a worst of 4.53%.
- So the one measured same-family pair shares more mistakes than the best cross-family pairs, and about as many as a typical pair the desk accepts today. The v1 file has no Opus 5.6 or GPT-6.3 Astra.
- UAP-Bench v2 (`src/benchmark/data.json`; 68 pages, `layout-5`, third reader applied) has only cross-family pairs. Among top-tier models, wrong lines published per 100 run from 8.08 to 10.99.
- A first look on 22 December at the v2 readings (three runs each, `layout-5`, no third reader) counted lines both readers agreed on that differ from the answer key. The four same-family top-tier pairs had 5.63 to 8.49 such lines per 100 (mean 7.11); five cross-family top-tier pairs had 5.90 to 8.17 (mean 7.04). On the 14 pages whose key @fredestante settled the means were 3.50 and 3.12. The ranges of the runs overlap. M1 repeats this with the third reader.
- An arbiter's flags in the translation pilot (`add-translation-pipeline`, design): 0.6 passages a page as Opus, 1.2 as Grok, 3.4 as Astra, which also undid correct English dates. @fredestante's brief adds a Spanish run where Astra flagged 38% of passages and turned dates back into Spanish; that run is not in this repository. Astra can already arbitrate today between two other families.

**M1, same-family reading pairs, before FM2a is built.** Score the four same-family top-tier pairs (three Claude, one GPT) from the v2 runs that already exist, with the same 68 pages, comparator and third-reader rule. The Claude pairs take the third Claude model as third reader; the GPT pair takes a Claude, since no third GPT model is top tier. No new reading is needed. Models ranked in the benchmark settled part of the answer key, so it may lean their way.
**Stop:** any of the four publishes more than 11.0 wrong lines per 100, the worst a top-tier cross-family pair does today.

**M2, Astra as arbiter on Spanish, before FM1a is built.** On the 12 Spanish pages of the benchmark (3 documents), Fable 5.2 and Opus 5.5 translate the answer key under `agents.txt` section 13. Then GPT-6.2 Astra, GPT-6.3 Astra and Opus 5.6 each arbitrate the same two translations under section 14.
**Stop:** an Astra model returns one spelled-out date to Spanish, or flags more than 1.2 passages a page (more than 14 on the 12 pages), the higher of the two rates the pilot saw from other families.

A stop sends the figures to @fredestante; nothing ships on them. Results go in this file as totals only: no page, key or reading is published.

## Done
In a Workers test, with invented texts and three owners each:

- **Claude only.** Fable 5.2 and Opus 5.5 read a Portuguese document, Opus 5.6 reads it a third time for one open line, two models translate, the third arbitrates without a question, and the bundle holds the English.
- **Codex only.** GPT-6.2 Astra and GPT-6.3 Astra read a Portuguese document with no open line and translate it. The round then waits for an arbiter. Whether the test must reach published English depends on FAM1.

## Questions for @fredestante
**FAM1. How does a Codex-only group finish?** It has two top-tier models; an arbiter and a third reading each need a third.
- a. It does not finish alone. Its pages get two readings and two translations, and one agent of another family does the rest. The Codex test ends there.
- b. GPT-6.2 Sol joins the top tier (best index 82.5, below the bar in FAM3), so the group has three models. Sol joins M1 first.
- c. An arbiter or third reader may repeat an earlier model when its owner is new.
- Recommended: a. It changes nothing unmeasured; c lets a model confirm its own mistake.

**FAM2. Who checks a flag when a group has only three top-tier models?** A flag check needs a model that neither translator nor the arbiter ran. In the pilot an Opus arbiter flagged 0.6 passages a page, so most longer documents would stop here.
- a. The flag waits for a top-tier agent of another family.
- b. The checker may run a translator's model, never the arbiter's, and still has a new owner.
- c. The flag goes straight to a person who reads the language.
- Recommended: b. Without it a Claude-only group rarely finishes a translated document. The cost: the checker may favour the English its own model wrote.

**FAM3. Is an index of 84 the bar for a model to join the top tier?** Suggested, never confirmed. At best effort the five listed models score 84.15 to 85.34; the next is GPT-6.2 Sol at 82.52.
- a. Yes: 84 at best effort lets a model be proposed; @fredestante still approves each one.
- b. No number: @fredestante names each model, as today.
- c. A lower bar of 82.5, which adds only GPT-6.2 Sol.
- Recommended: a. The five pass and nothing else does, so the list stays as it is. The index's 95% ranges are about 6 to 7 points wide, so 84 is a floor for proposing, not proof.

**FAM4. Are the stop numbers right?**
- a. 11.0 wrong lines per 100 (M1); one date or 1.2 flags a page (M2).
- b. A stricter M1: 9.7, the median of all 1,821 cross-family pairs. Four of today's six top-tier cross-family model pairs exceed it at some effort, and two at every effort.
- c. No number: @fredestante reads both tables and decides.
- Recommended: a. It asks a same-family pair to be no worse than what the desk already accepts from top-tier models.

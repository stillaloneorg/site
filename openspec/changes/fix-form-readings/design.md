## Context

A form can place a time between a label and its qualifier. Moving it after the qualifier can produce two adjacent lines, each empty on a different side. Independent decisions can duplicate or remove the time. A separate error arises when two alignments assign a break to different sides of the same field.

## Goals / Non-Goals

Reduce avoidable differences while retaining uncertain readings for a person. Keep blind readings, the 174-line brake and past decisions. No approximate agreement, fourth reader, collection-specific transcription rules, broad layout change or recomparison. Keep p003 out of the instructions.

## Decisions

1. **D1a.** Keep ink distinct from a blank, a literal dash and a selected choice. A dedicated mark records a stroke that only means no answer. The scan preserves the glyph. Keep possible letters, digits and words. Put the whole label first and the answer on a new line, with any printed parts of the answer. Fix the order of a printed drawing. Use one invented English card.
2. **Third check.** Widening by one break fails with multiple breaks. Locate both spans between anchors common to all three readings, including complete adjoining runs of whitespace. If the location is ambiguous, repeated or beyond the work bound, leave the line open. Apply this on future third sends, independently of the audit. The E4 rule still supplies tokenisation and comparison.
3. **Review.** Suppress surrounding text on the empty side, including in punctuation fragments. Keep scan position and submitted spans. The label helps a person see the omission but cannot prevent incompatible decisions. Do not show a neighbour's outcome or group decisions here.
4. **D2a.** Apply all staging thresholds per collection. A failure keeps that collection closed at S1. If opposite-empty pairs exceed the limit, withhold those pairs from volunteers until a joint decision exists. S2 may slip. Fred decides when to proceed.

## Risks / Trade-offs

- Conservative matching can increase the queue. Compare all changed answers and bound the increase in the private replay. A scan audit also catches readers agreeing on the wrong text.
- A lone typed sign can disappear before the third check. Measure this separately. Only confirmed loss in the rehearsal warrants a narrow new `layout-6` with a new pin and both archive verifiers. Leave layouts 2–5 intact.
- Publication stays paused at S1. A follow-up must check for duplicated or dropped text before Fred lifts the pause. No rehearsal exports, private scans or benchmark keys go into Git.

## Known limit of the third rule (Fable's recheck, 15/12)

The guard against dropping an answer C also wrote counts words over the whole page, so an unrelated difference elsewhere on the page can cancel it (for example, C writes one bracket or word fewer elsewhere). None of the 91 empty-side settles left on the rehearsal replay has this shape. Task 5.3's scan check of every empty-side third settle is the gate that would catch it, and publication stays paused until then.

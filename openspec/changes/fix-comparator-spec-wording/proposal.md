## Why

GPT-6.2 Astra's review of pull request 201 (`add-comparator-layout-6`, recommended closed unbuilt) found four places where the `layout-5` requirement says something the pinned code in `src/desk/layout-5.ts` does not do. The code is the rule: it is pinned byte for byte and must not change. The spec text has to match it.

Each finding was checked against `src/desk/layout-5.ts`, `src/desk/layout-4.ts`, `src/desk/layout-3.ts` and `src/desk/compare.ts` (`layout-2`) with small made-up texts (2026-12-10, Node 26.10, ICU 78.3, Unicode 17.0):

1. **Two "outside the test" scenarios miss the mark-spacing test.** "Outside the four changes the outcome is layout-2's" and "Outside the capitals test the outcome is layout-3's" were copied from `layout-4`'s delta. Under `layout-5`, `sent by A[redacted] to` against `sent by A [redacted] to` opens no line (the mark-spacing test settles it to the second reading), while `layout-2`, `layout-3` and `layout-4` each leave one line open. Both pages meet the scenarios' stated preconditions.
2. **The seven-line scenario's count can be wrong.** It describes its inputs instead of giving them. A page that fits the description, A = `a é\nb red blue\nc 1\nd [illegible]\ne co\nsign f HERE\nFiled, 4 copies` and B = `a e\nb blue red\nc 2\nd ink\ne cosign f here\nFiled 4 copies`, opens six lines, not five: the comma in `Filed,` is a punctuation character whose nearest character, skipping the space, is the digit `4`, so the number exclusion keeps it open. The test in `test/reading-pipeline.test.ts` already uses inputs that open five (`Clear, sky above`); the scenario now gives those inputs and their spans.
3. **"Between two letters" leaves out combining marks.** The fold keeps an apostrophe, hyphen or dash run when the code point on each side is a letter or a combining mark (`letterOrMark = /[\p{L}\p{M}]/u`). `á-b`, written `a` + U+0301 + `-b`, against `áb` keeps one line open, as `a-b` against `ab` does; read literally, "between two letters" would drop the hyphen, because U+0301 is not a letter.
4. **The Unicode version is not pinned.** The text names "Unicode 15.1 simple lowercase mapping", but the code lowercases with `String.prototype.toLowerCase` and tests classes with `\p{…}` property escapes, which follow the Unicode version of the runtime running it (17.0 on the Node used here). Pinning a version would mean changing the code, which is pinned; the text now says the runtime's version applies.

## What Changes

- The `reading-pipeline` requirement "Comparison by the spacing, punctuation, case and layout rule", as `add-comparator-layout-5` wrote it, is restated with:
  - the fold's run clause: "a letter or a combining mark (`\p{L}` or `\p{M}`) on each side" instead of "between two letters", with `á-b` as the example;
  - "simple lowercase mapping" without "Unicode 15.1" in both places, and one sentence saying the lowercase mappings and character classes are the runtime's own, with no Unicode version pinned;
  - the seven-line scenario with literal inputs, the five open spans and "`North` on line 6 and `Clear,` on line 7";
  - "Outside the four changes" renamed "Outside the five changes", and it and "Outside the capitals test" given the precondition "on which the mark-spacing test settles no item".

Not changed: `src/desk/layout-5.ts` or any other rule's code, the tests, `src/agents/agents.txt`, any stored record, and every other sentence and scenario of the requirement.

The same "between two letters", "Unicode 15.1" and seven-line wording also stands in the deltas of `add-reading-pipeline`, `fix-nested-marks`, `add-comparator-layout-3` and `add-comparator-layout-4`. Those rules' code reads the same way (`letterOrMark`, `toLowerCase`). They are superseded by `layout-5`'s requirement and kept as records of each rule; this change does not rewrite them.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `reading-pipeline`: the requirement "Comparison by the spacing, punctuation, case and layout rule". The base is `openspec/changes/add-comparator-layout-5/specs/reading-pipeline/spec.md`, merged on `main` and not yet archived; as in `fix-nested-marks`, this delta stands against the unarchived change until the housekeeping archive.

## Impact

- **Spec:** `specs/reading-pipeline/spec.md` (MODIFIED). Text only.
- **Code, tests, data, cost:** none.

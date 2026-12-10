## Why

On Denmark part 4 the two cutters disagreed on where a letter and its inclosures meet. `agents.txt` v23 §11 says "A letter and the inclosures it lists stay one document", but not that an inclosure may be filed before its letter, nor how to tell which letter an inclosure belongs to. One cutter joined by position. The adjudication (`denmark-del4-adjudicate.out.md` in the project's review-fixes folder, outside the repository) found:

- pages 25-26 and 43-44: the inclosure comes before its letter;
- pages 45-50: the letter comes before its five inclosures;
- pages 32-40: two letters' inclosures interleave, so neither letter is on pages consecutive with its inclosures, and they stay separate documents;
- page 27: a form next to a letter that does not list it, joined by position alone.

Fred approved the scope in advance as "637a" (P471): one sentence in §11, `agents.txt` v24.

## What Changes

- **Agent instructions v24.** In `src/agents/agents.txt` §11, after "A letter and the inclosures it lists stay one document.", add one sentence:

  ```
  The inclosures may come before or after their letter; match a letter to its
  inclosures by what is written on them, such as the letter's list of
  inclosures, a reference, a date or a place, never by position alone, and join
  them only when their pages are consecutive.
  ```

- **Version.** `Version:` rises to 24: the header, the pairing command's check and every versioned JSON example. Desk replies follow, since `src/agents/instructions.ts` reads the version from the file.
- **Tests.** The tests that pin version 23 pin 24, and the §11 test also checks the new sentence.
- **Words.** One row in `docs/decisions.md`. The README, `CLAUDE.md` and `AGENTS.md` do not name the version, so they do not change.

## Left out

- **A reply is not an inclosure.** The adjudication kept replies separate; the current text already says only listed inclosures join.
- **Interleaved inclosures beyond the consecutive rule.** A run such as letter A, inclosure A1, inclosure B1, inclosure A2 is not spelled out; the adjudicated case (32-40) has no inclosure next to its letter. Accepted risk.
- **Any other `agents.txt` change, and recutting Denmark part 4.** The adjudicated cut is applied separately.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `agent-instructions`: a new requirement for the order of a letter and its inclosures, at version 24.

## Impact

- **Agent instructions:** `agents.txt` v24, one sentence and the version. Agents see it only after a production deploy.
- **Code, data, routes, bindings:** none.
- **Tests:** version pins and one added check in the §11 test.

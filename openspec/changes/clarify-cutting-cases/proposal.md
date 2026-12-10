## Why

A recut check of 19 Blue Book files on production found the cutters disagreeing on cases that `agents.txt` v24 §11 does not settle. The check (`bluebook-recut-check.out.md` in the project's review-fixes folder, outside the repository) lists four gaps:

1. **A sheet filmed twice versus a separate copy.** In `us-bluebook/302565646` pages 2 and 3 are the same teletype sheet ("identical '5 MAY 67 04 11z', 'Astro (Venus)' circle"); in `302563990` page 14 "is the same filled page 6 filmed again ('AGE 18 SEX F')"; in `302552935` the printed pages run "1,2,3,3,5,6,5,6,7". By contrast `302544343` pages 12-17 are a "second copy of msg 21", and `302540609` page 7 is an "unsigned carbon of the 1st Ind".
2. **Pieces of one item interleaved with another.** In `302582611` the questionnaire's page 1 is page 3 and its "PAGE 2 OF 9" to "PAGE 9 OF 9" are pages 5-12, with a letter on page 4: "Interleaved: can't join." In `302553623` two statements interleave, "A 30->29->32, B 31->34->33". In `302565342` a filled form and a blank form alternate.
3. **"(Next page.)" when the next holder page is another item.** In `302553623` page 60 ends "(Next page.)", but the next page of that report is page 63; "the continued rule read literally joins the wrong page."
4. **Covering pieces and returned forms.** A routing slip in `28979175` says only "The analysis is attached"; an envelope in `302544703` ("SEP 21 1965") follows a witness letter of 20 September; covers in `302583021` ("WEEKLY SERIES JULY 28-AUGUST 3, 1969") head their maps, while the cover "JULY 21-27" has no maps after it; a filled questionnaire is joined in `28947885` because a 1st Indorsement says "Forwarded is questionnaire", but not in `302544703` and `302563990`, where nothing forwards it.

Fred approved the scope as "644a" (P477): "Yes, draft v25 with all 4".

## What Changes

- **Agent instructions v25.** In `src/agents/agents.txt` §11, add "(next page)" to the words that mark a continued page, and after "even when the next page repeats the blank header of a form." add one sentence:

  ```
  If the text goes on not on the next page but on a later page, after another
  item, end the document on the page that says it continues.
  ```

  After the inclosure sentence, add one paragraph:

  ```
  A sheet filmed twice, with the same handwriting and stamps, stays in its item;
  a separate copy, with different marks, is its own document. When pieces of one
  item are interleaved with another, each consecutive run is its own document. A
  routing slip or disposition form stays with what it says is attached, as a
  letter with its inclosures. An envelope stays with the letter it carried. A
  cover stays with the pages it covers, before or after them; a cover with none
  of its pages next to it is its own document. A questionnaire filled in and
  sent back is not the blank one a letter sent as an inclosure: it joins only a
  letter or indorsement that forwards it, and is otherwise its own document.
  ```

  The rest of that paragraph is re-wrapped, with the same words.

- **Version.** `Version:` rises to 25: the header, the pairing command's check and every versioned JSON example. Desk replies follow, since `src/agents/instructions.ts` reads the version from the file.
- **Tests.** The tests that pin version 24 pin 25, and the §11 test also checks the new sentences.
- **Words.** One row in `docs/decisions.md`. The README, `CLAUDE.md` and `AGENTS.md` do not name the version, so they do not change.

## Left out

- **Linking interleaved runs.** The brief asked for the link between runs to go in the reading notes, but no job has a notes field, and a cut sends only ranges. Recording the link would need a code change; the runs stay separate documents without it.
- **Recutting the 12 Blue Book files.** The check's target cuts are applied separately, after Fred's approval.
- **Mixed copies of several pages.** In `302552366` two copies of page 1 and of page 3 are mixed, and the text does not say which copy is the separate one; the check kept the current cut at moderate confidence. Accepted risk.
- **A letter listing an inclosure "in dup".** The inclosure rule joins both copies, the copy rule would cut the second apart. None of the 19 files has it. Accepted risk.
- **Any other `agents.txt` change.**

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `agent-instructions`: a new requirement for re-filmed sheets, interleaved items, a continuation that is not on the next page, and covering pieces and returned forms, at version 25.

## Impact

- **Agent instructions:** `agents.txt` v25, two additions in §11 and the version. Agents see it only after a production deploy.
- **Code, data, routes, bindings:** none.
- **Tests:** version pins and added checks in the §11 test.

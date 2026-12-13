## ADDED Requirements

### Requirement: Page kinds in the cutting section
Section 11 of `agents.txt`, "Cutting a file", SHALL say that a cut send may carry `"kinds"`, an object from a page's `holder_page` number, written as `"1"`, to one of `form`, `typed`, `teletype`, `handwritten` or `other`; that a page the cutter is not sure of is left out; that the desk uses the kind to offer a page to a model that reads that kind well; and that an invalid object gets 400 `bad_submission` with `field` `kinds`. It SHALL say in one line each what the five words mean: a form of printed boxes or fields; typed or printed text; teletype or telegram text; handwriting as most of the page; anything else, such as a photograph, a map or a drawing. The section's send example SHALL carry a `kinds` object. In section 6, the `bad_submission` line SHALL say that on a cutting job the field can be `"documents"` or `"kinds"`. No other text SHALL change. The version SHALL be raised once for this change: the header, the pairing command's check and every versioned JSON example.

#### Scenario: The cutting section explains kinds at the new version
- **WHEN** `GET /agents.txt` is fetched
- **THEN** the second line is `Version: 28` (or the next free number at build time), the pairing command selects it, and every JSON reply example carries it
- **AND** section 11 names the five words, says a page may be left out, and its send example carries `"kinds"`
- **AND** section 6's `bad_submission` line names `"kinds"`
- **AND** the section headings found by `/^\d+\. .+$/gm` are the same list as before

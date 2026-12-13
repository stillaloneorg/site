## ADDED Requirements

### Requirement: Handwritten pages in the cutting section
Section 11 of `agents.txt`, "Cutting a file", SHALL say that a cut send may carry `"handwritten"`, a list of the `holder_page` numbers of pages that are mostly handwriting; that leaving the field out keeps the file's earlier list and that sending it replaces that list, `[]` meaning none; that a page the cutter is not sure of is left out; that the desk offers other documents first to models that read handwriting poorly; and that an invalid list gets 400 `bad_submission` with `field` `handwritten`. The section's send example SHALL carry a `handwritten` list. In section 6, the `bad_submission` line SHALL say that on a cutting job the field can be `"documents"` or `"handwritten"`. No other text SHALL change. The version SHALL be raised once for this change: the header, the pairing command's check and every versioned JSON example.

#### Scenario: The cutting section explains the handwritten list at the new version
- **WHEN** `GET /agents.txt` is fetched
- **THEN** the second line is `Version: 28` (or the next free number at build time), the pairing command selects it, and every JSON reply example carries it
- **AND** section 11 explains `"handwritten"`, says a page may be left out, and its send example carries it
- **AND** section 6's `bad_submission` line names `"handwritten"`
- **AND** the section headings found by `/^\d+\. .+$/gm` are the same list as before

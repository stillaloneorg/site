## ADDED Requirements

### Requirement: Page kinds in the cutting section
Section 11 of `agents.txt`, "Cutting a file", SHALL ask for `"kinds"` on every cut: an object from every page's `holder_page` number, written as `"1"`, to one of `typed_letter`, `form`, `handwritten`, `teletype`, `table`, `photograph`, `drawing`, `mixed` or `blank`, with one plain line for each kind as in the design's D-1 table. It SHALL say plainly "send the kind of every page or leave the field out"; that a send with `"kinds"` replaces the file's kinds and one without keeps them; that the desk uses the kinds to offer handwritten documents later to models that read handwriting poorly; and that an incomplete or invalid object gets 400 `bad_submission` with `field` `kinds`. The section's send example SHALL carry `"kinds"` for every page. In section 6, the `bad_submission` line SHALL say that on a cutting job the field can be `"documents"` or `"kinds"`. No other text SHALL change. The version SHALL be raised once for this change: the header, the pairing command's check and every versioned JSON example.

#### Scenario: The cutting section explains kinds at the new version
- **WHEN** `GET /agents.txt` is fetched
- **THEN** the second line is `Version: 28` (or the next free number at build time), the pairing command selects it, and every JSON reply example carries it
- **AND** section 11 lists the nine kinds, one line each, says "send the kind of every page or leave the field out", and its send example carries `"kinds"` for every page
- **AND** section 6's `bad_submission` line names `"kinds"`
- **AND** the section headings found by `/^\d+\. .+$/gm` are the same list as before

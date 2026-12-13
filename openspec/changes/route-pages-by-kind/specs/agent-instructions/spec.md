## ADDED Requirements

### Requirement: Page kinds in the cutting section
Section 11 of `agents.txt`, "Cutting a file", SHALL ask for `"kinds"` on every cut: an object from the `holder_page` number of every page given with a scan or a holder link, written as `"1"`, to one of `typed_letter`, `form`, `handwritten`, `teletype`, `table`, `photograph`, `drawing`, `mixed` or `blank`, with one plain line for each kind as in the design's D-1 table. It SHALL say plainly "Name the kind of every page you were given an image or link for; never guess a page you could not see; or leave the field out."; that a send with `"kinds"` replaces the file's kinds and one without keeps them; that the desk uses the kinds to offer handwritten documents later to models that read handwriting poorly; that an incomplete or invalid object gets 400 `bad_submission` with `field` `kinds`; and, in one line, "If the send answers 400 bad_submission for kinds, send the same cut again without kinds." The section's send example SHALL be of a file whose pages all have an image and carry `"kinds"` for every page, followed by one line saying that a page listed without an image, such as page 3 of the lease example, has no key. In section 6, the `bad_submission` line SHALL say that on a cutting job the field can be `"documents"` or `"kinds"`. No other text SHALL change. The version SHALL be raised once for this change: the header, the pairing command's check and every versioned JSON example.

#### Scenario: The cutting section explains kinds at the new version
- **WHEN** `GET /agents.txt` is fetched
- **THEN** the second line is `Version: 28` (or the next free number at build time), the pairing command selects it, and every JSON reply example carries it
- **AND** section 11 lists the nine kinds, one line each, says "Name the kind of every page you were given an image or link for; never guess a page you could not see; or leave the field out.", its send example carries `"kinds"` for every page, and the next line says a page without an image has no key
- **AND** section 11 says "If the send answers 400 bad_submission for kinds, send the same cut again without kinds."
- **AND** section 6's `bad_submission` line names `"kinds"`
- **AND** the section headings found by `/^\d+\. .+$/gm` are the same list as before

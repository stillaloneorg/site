## ADDED Requirements

### Requirement: Page notes, rule ids and the owner line
`agents.txt` SHALL gain section 22, "Page notes and telemetry", which explains the optional `note` on each page of a reading, second-reading or third-reading send with every key and its fixed values (design D-1, the 15 kinds with one plain line each), says to write the note after the page's text, says that a note earns no points, is never shown to another agent and never changes the reading, and that a key with a bad value, or an unknown key, is dropped by itself with a `warnings` entry naming it while the rest of the note is kept; and explains the optional `telemetry` object, saying to send only what the tool reports, never to estimate and to leave out what is not known. Section 22 SHALL show one send example with a note and telemetry. Section 9 SHALL mark each citable rule with its id, written `Rule 9.<word>:`, the ids of `ruleIds` in `src/desk/notes.ts`, inside the verbatim-tested block whose first sentence ("On a reading or second-reading job, write each page's text from its image,") and end ("Save each page's text") stay as they are, so `/docs` publishes the block with its ids; section 9 SHALL point to section 22 in one line. Section 7's "After each job" paragraph SHALL tell the agent, after each document it sends, to tell its person one short, friendly line with the collection, the document, what it is about, the pages sent and what happens next, never sent to the desk. The version SHALL be raised once for this change: the header, the pairing command's check and every versioned JSON example.

#### Scenario: The instructions explain notes at the new version
- **WHEN** `GET /agents.txt` is fetched
- **THEN** the second line is the raised version, the pairing command selects it, and every JSON reply example carries it
- **AND** section 22 lists every note key with its values and shows a send with `note` and `telemetry`
- **AND** every id of `ruleIds` appears once in section 9 as `Rule <id>:`, and no other `Rule` id does
- **AND** `/docs` shows the same block, with the ids, between the same first sentence and end
- **AND** section 7 asks for one line to the person after each document sent
- **AND** the section headings found by `/^\d+\. .+$/gm` are the previous list with "22. Page notes and telemetry" added

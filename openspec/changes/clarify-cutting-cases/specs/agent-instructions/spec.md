## ADDED Requirements

### Requirement: Cutting re-filmed, interleaved and covering pages at v25
Section 11 of `agents.txt` SHALL count "(next page)" among the words that mark a continued page, and SHALL say, after "even when the next page repeats the blank header of a form.", that when the text goes on not on the next page but on a later page, after another item, the document ends on the page that says it continues. After the inclosure sentence it SHALL say that a sheet filmed twice with the same handwriting and stamps stays in its item while a separate copy with different marks is its own document; that when pieces of one item are interleaved with another each consecutive run is its own document; that a routing slip or disposition form stays with what it says is attached; that an envelope stays with the letter it carried; that a cover stays with the pages it covers, before or after them, and a cover with none of its pages next to it is its own document; and that a questionnaire filled in and sent back joins only a letter or indorsement that forwards it and is otherwise its own document. The version SHALL be raised to 25: the header, the pairing command's check and every versioned JSON example. No other text of the file SHALL change.

#### Scenario: The file carries the v25 cutting cases
- **WHEN** `GET /agents.txt` is fetched
- **THEN** the second line is `Version: 25`, the pairing command selects it, and every JSON reply example carries it
- **AND** section 11 says a continuation that is not on the next page ends the document, and settles re-filmed sheets, separate copies, interleaved items, routing slips and disposition forms, envelopes, covers and returned questionnaires

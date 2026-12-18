## MODIFIED Requirements

### Requirement: The flag pages in the Review frame
The flag pages SHALL use the settling screen's frame (`settle-queue`'s "The settling screen") with the queue label "TRANSLATION FLAG", and the queue menu showing Translation flags with its count from the totals ("–" when unread). The settled original SHALL be shown in the page pane, and the cards beside it. A flag SHALL show the arbiter's question in the drawn question box with the line "<Language> → English · <passage id> · Waiting <age>" and "20 pts", the sentence "The original is settled; only the English is in question.", the settled original under "Settled original · <Language>", and translation A, translation B and the arbiter's English as cards in which the words absent from both other cards are underlined, with the answers as a row of buttons under them, "Write it" opening the drawn editor with "Cancel", and Skip; a decision or a Skip SHALL be followed by the drawn toast on the next page. A written answer refused as `bad_answer` SHALL show the flag again with the person's text kept in the editor. A page load SHALL read a broken round at most once, the round check SHALL refuse a round whose two translation slots name one event, and the translations read for a flag SHALL belong to its round and role. The flag pages SHALL load no script of their own; the same-origin measurement loader of the tracking-and-consent capability, for a visitor who allowed a measurement tool, is the only script they may carry.

#### Scenario: A flag in the settling screen
- **GIVEN** one open Portuguese flag whose arbiter asked "translate it or keep the local name?", whose translation A reads "the sucker" where B and the arbiter's English read "chupa-chupa"
- **WHEN** an eligible person requests `/review/flag?lang=pt`, then skips it, then answers another flag with A
- **THEN** the page shows the focus bar with "TRANSLATION FLAG", the queue menu with Translation flags and its count, the question box with "Portuguese → English", the passage id, the age and "20 pts", "Settled original · Portuguese", the three cards with "sucker" underlined in A, and, with no measurement ID configured, no script; the page after Skip shows "Skipped. The flag goes to someone else."; the page after the answer shows "Recorded: translation A · +20"

#### Scenario: A refused written answer keeps the typed text
- **GIVEN** an open flag whose original has one mark
- **WHEN** the person writes English with no mark and records it
- **THEN** nothing is written and the response shows the same flag with the editor open, the person's text in it and "That answer was not recorded. A written answer keeps the original's number of marks."

#### Scenario: Broken rounds cost one pass each
- **GIVEN** two open flags of one round whose translation object is missing, older than one healthy flag
- **WHEN** an eligible person requests the next flag
- **THEN** the healthy flag is shown and the broken round's flags were chosen at most once in that request

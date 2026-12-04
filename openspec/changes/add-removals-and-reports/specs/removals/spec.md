## ADDED Requirements

### Requirement: The removal rule page
`GET /removal-requests` SHALL render, in the shell, the published removal rule and its contact card as the approved drawing's layout A: the three rule lines, the history sentence, a link to the Terms, a mail link to firstcontact@stillalone.org with the subject "Removal request", the address and subject as selectable text, what to include, and "What happens next" with the four quoted replies. The page SHALL read no database or storage and SHALL work without scripts.

#### Scenario: A visitor without scripts
- **GIVEN** a browser with JavaScript off
- **WHEN** a visitor opens `/removal-requests`
- **THEN** the three rule lines, "Write a removal request" linking `mailto:firstcontact@stillalone.org?subject=Removal%20request`, and the selectable address and subject are shown, and no copy button is shown

### Requirement: A hold hides material before any decision
Receipt of a removal request or a report SHALL change nothing on the site, and nothing in this change SHALL hold, hide or remove material automatically. A protective hold SHALL be the index page-list permission `text: held` merged by the owner and applied by the sync; while it stands, every page of the affected document SHALL answer the shared missing page, and the document SHALL be absent from search, shelves, excerpts, the citation example and every count. The operator command SHALL read the applied permissions back, and request the affected Document, line and scan addresses, before reporting the material as withheld.

#### Scenario: A hold is applied
- **GIVEN** a published document and a merged page-list change holding one of its pages
- **WHEN** the next sync has run and a visitor opens the document, a line address on it and a search for one of its words
- **THEN** the document and the line address answer the shared missing page, the search returns none of its passages, and `withdraw.ts hold-check` prints "Material withheld"

### Requirement: A withdrawal is a later archive commit with a public mark
A granted removal SHALL be carried out by a later commit in the environment's archive that deletes the document's files (whole document) or rewrites them without the withdrawn pages (pages), and that marks the withdrawn pages `withdrawn` and appends an entry `{document, pages, date, revision}` to `file.yaml`'s `withdrawals`. A withdrawal SHALL cover a page or a whole document, never a single line, and SHALL require the hold first. Only the owner SHALL merge a withdrawal pull request; the publication job SHALL NOT merge it. Git history SHALL NOT be rewritten, no mark SHALL be removed, and accepted points and awards SHALL NOT change. The archive's verifier SHALL accept a withdrawn page outside its document's checks and a whole withdrawn document without files, and SHALL check everything else as before. Later publications SHALL keep every mark. The site SHALL record a withdrawal only after the operator command has checked the merged commit, its surviving files' SHA-256 and the applied hold.

#### Scenario: A withdrawal merged by another account
- **GIVEN** a withdrawal pull request merged into the archive by an account other than the owner's
- **WHEN** the operator runs `withdraw.ts finish`
- **THEN** the command refuses, no `withdrawals` row is written and the page stays held

#### Scenario: A stale preview
- **GIVEN** a preview printed `file.yaml` digest X and a sibling document was published since
- **WHEN** the operator runs `withdraw.ts prepare` with `--expect X`
- **THEN** the command prints "Revision changed. Preview again." and changes nothing

#### Scenario: A later sibling publication
- **GIVEN** a verified withdrawal of page p006 of a holder file
- **WHEN** the publication job publishes another document of the same holder file
- **THEN** its `file.yaml` lists p006 as `withdrawn` and keeps the `withdrawals` entry

### Requirement: Every controlled copy follows a withdrawal
After a verified withdrawal, the site SHALL serve only the copy of the document's latest revision, SHALL delete the earlier revision's copy object and its search passages and replace its card excerpt (a whole withdrawal keeps only a text-free copy record), and SHALL delete the withdrawn pages' scan objects and any prepared download that lists the document. Until the latest revision's copy is ready, the Document page SHALL show "— Published text unavailable." and never the earlier text. The operator command SHALL print "Withdrawal verified" only when every controlled copy has been checked, and otherwise "Withdrawal incomplete. Material remains withheld." with the copies it could not check, keeping the hold.

#### Scenario: A revision 1 copy finishing late
- **GIVEN** a revision 1 copy job that started before a withdrawal of the document was recorded
- **WHEN** it finishes after the withdrawal row exists
- **THEN** it writes nothing, and the Document page never shows revision 1's text

#### Scenario: Interior page withdrawn
- **GIVEN** a verified withdrawal of p006 of a published seven-page document
- **WHEN** the copy job has run and a visitor searches for a word that appeared only on p006
- **THEN** no passage is returned, the Document page reads from the revision 2 copy, and the revision 1 object no longer exists

### Requirement: A withdrawn address shows the mark
A document withdrawn whole SHALL show "Removed on request" with "This document was withdrawn on {date} UTC. Earlier downloads and clones may persist.", "Revision r{N}" and "View change history", hide its scan, tags, text tools and discussion, and keep a closed record holding the change history, the proof of the withdrawal and the contacts. A document with withdrawn pages SHALL show its remaining text with, in place of each withdrawn page, "Removed on request", "This page was withdrawn on {date} UTC." and "View change history", and "A page was withdrawn on {date} UTC." in its status line. No withdrawn wording, image or difference SHALL appear. A verified whole-document withdrawal SHALL be shown as above before any other rule; any other document with a held page not covered by a verified page withdrawal SHALL keep answering the shared missing page, and every reader and the totals SHALL use that same rule; a failed read of it SHALL hide the document. Counts SHALL include a document whose only held pages are withdrawn pages once and SHALL exclude a document withdrawn whole. Awards SHALL NOT change.

#### Scenario: Whole document withdrawn
- **GIVEN** a verified whole-document withdrawal dated 2026-11-28 at revision 2
- **WHEN** a visitor opens the document's address
- **THEN** the page shows "Removed on request" and "This document was withdrawn on 2026-11-28 UTC. Earlier downloads and clones may persist.", the record holds "2026-11-28 UTC · {address} · Whole document · Revision r2 · Removed on request", and the response contains no text of the document

#### Scenario: Proof of a withdrawal
- **GIVEN** a whole-document withdrawal whose `file.yaml` digest no mirrored night lists yet
- **WHEN** a visitor opens its record
- **THEN** the Bitcoin row says "Waiting for the nightly stamp since {time} UTC." and never shows the earlier revision's stamp

### Requirement: Reports go by email and are checked by agents first
"Report a scan problem" on the Document record and line tools (scan shown), on the Archive band and as "Report a problem with this scan" in Review's menu (scan shown) SHALL open a dialog with a mail link to firstcontact@stillalone.org with the subject "Scan problem" and only the safe reference, built from validated public ids and never from the request URL or field text, in the body, the address and subject as selectable text, and a pointer to Removal requests; opening it SHALL record nothing. Profile and Team pages SHALL link "Report this profile" and "Report this team name" by mail with the subjects "Profile report" and "Team name report". A complaint about a scan's bytes SHALL be checked by comparing digests. A wrong-page, profile or team-name report SHALL be checked by the owner, with the runbook's fixed prompt, on two top-tier models of different families: the same answer from both, other than "cannot tell", SHALL be the result; otherwise a third top-tier model, a different model from both, SHALL settle it when it agrees with one of the two; a person SHALL decide only when the third cannot tell or disagrees with both. No desk job kind SHALL exist for it; "cannot tell" SHALL never settle a report; reports SHALL earn no points.

#### Scenario: A holder-link page in Review
- **GIVEN** a Review line on a page whose scan is only at the holder
- **WHEN** a signed-in person opens the line's menu
- **THEN** the menu has no "Report a problem with this scan" item

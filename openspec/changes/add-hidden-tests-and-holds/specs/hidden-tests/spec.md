## ADDED Requirements

### Requirement: Private seed export
The operator commands `seed`, `verify` and `copy` SHALL keep the seed only in private storage under `pool/<project>/` in the environment's `EXPORTS` bucket, as one immutable record per settled page and one immutable revision listing them, each named by the SHA-256 of its bytes. A record SHALL hold the page's settled text under row 09's rule, both raw readings with each reader's agent, owner, family, model and effort (null when not recorded), every line of the page with its spans, its kind (`same`, `checkbox`, `mark` or `text`), its status, answer, decider and replacement, the scan fingerprint (null without a shown scan) and the rule name. `seed` SHALL skip and count pages that are not settled, and SHALL refuse a page whose raw text is missing or does not match its E1 hash, or whose comparison rule differs from the imported rule. `copy` SHALL copy a revision and its records byte for byte into another bucket. The Worker SHALL neither read nor write `pool/`, and no record, revision or `pool/` object name SHALL be stored in D1 or written by the nightly export.

#### Scenario: The seed keeps both readings and every decision of a settled page
- **GIVEN** an invented whole file settled in D1 and `SCANS`, with one page settled with no item and one page whose items hold a checkbox, a mark and a word, decided `a`, `b`, and `neither` then `b`; a second file with one settled page and one page not settled; and a page whose raw text was changed after its send
- **WHEN** `seedSet` builds a revision from the first two files, and is then asked for the changed page's file
- **THEN** the unsettled page is skipped and counted; the changed page is refused; the first page's record has no line; the second page's record holds row 09's agreed text, both raw texts with their E1 hashes, each reader's model, effort and family, lines of kinds `checkbox`, `mark` and `text` with their spans, answers and decider, the `neither` line with its replacement, the scan fingerprint and the rule name

#### Scenario: The seed reads back and copies into another bucket
- **GIVEN** a revision written by `seedSet`
- **WHEN** `verifySet` reads it back, `copySet` writes it into an empty bucket, and one byte of a record in the copy is then changed
- **THEN** `verifySet` gives the same page count and digest on both before the change, the copied objects equal the source byte for byte, and after the change `verifySet` on the copy fails

#### Scenario: Nothing of the seed is in D1 or the nightly export
- **GIVEN** a seed written for a settled file
- **WHEN** every table of D1 is read and the nightly export runs
- **THEN** no row or exported line contains a record's text, a `pool/` object name or the revision digest, and the seed wrote no D1 row

### Requirement: A hold placed and lifted by Fred
A hold SHALL be placed and lifted only by the operator commands `hold` and `release`, run by Fred, for one owner and family with at least one agent row (removed included). Each SHALL write at most one E3 `hold` event (`held` or `released`) with the owner, the family and `detail {"reason":"manual","note","sources":[]}`, only when no event has that command's key and the subject's latest manual hold event is not already that action, and SHALL set `agents.held` for that owner's agents of that family from the latest manual hold event, so a rerun or a replay changes nothing more. A held agent SHALL be refused as rows 06 and 07 already define, its live leases SHALL be ended by the minute sweep, and an agent the owner pairs later in that family SHALL be held. The hold SHALL leave readings in their slots and the ledger unchanged. Release SHALL never revive a removed agent.

#### Scenario: Fred's hold stops one owner's agents of a family and his release restores them
- **GIVEN** an owner with two `claude` agents, one holding a live lease and one with a first reading in a slot, a `gpt` agent, and another owner with no `muse` agent
- **WHEN** the hold statements run for the first owner and `claude` twice, a hold is tried for the other owner and `muse`, the minute sweep runs, the owner pairs a new `claude` agent, the page of the slotted reading settles, the release statements run twice, the first hold's statements are replayed, and a release is run for the `gpt` family, never held
- **THEN** one E3 `held` and one E3 `released` are written and the `muse` hold and the `gpt` release write nothing; while held the `claude` agents get 403 `held`, the live lease ended with E1 `returned` reason `held`, the new agent was held from pairing, and the `gpt` agent works
- **AND** the slotted reading kept its slot and was paid at settlement, no ledger row changed status, and after release and the replay the `claude` agents ask normally

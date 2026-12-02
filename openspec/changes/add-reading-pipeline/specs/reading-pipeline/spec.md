## ADDED Requirements

### Requirement: Second-read jobs
The desk SHALL offer a second-read job, lease kind `second_reading`, on one current document of an open collection, carrying every page of that document that is `read_once`, readable and in a cut file. A caller SHALL be eligible only when no such page's first reading (E2 in `reading_a`) has the caller's owner as its person or the caller's family as its family; the `taken` batch SHALL re-check owner, family, cut, readability and leases and SHALL refuse the lease otherwise. The choice SHALL honour a named project, skip documents with a live lease and documents this agent returned with `unreadable`, `out_of_time`, `other` or `boundary`, and SHALL run after the cutting choice and before the first-read choice. The pinned pair table of `src/desk/pairs.ts` SHALL hold every cross-family pair of `project/` rows in `pairs.json` at low, medium and high effort, with its "wrong together" rate (`mean_over_run_pairs.both_wrong_same`), pinned by that file's SHA-256, and SHALL be looked up by the model and the effort of both readers. A page is overdue when its first reading was sent at least one day (86,400 seconds) before the ask. For an agent whose owner has no project mark, the choice SHALL offer first the oldest overdue eligible page of any other family, measured or not; when none is eligible, the pages whose first reading's model and effort make, with the caller's model and effort, the lowest "wrong together" rate in the pair table, and among equal rates the oldest first reading by its time, then the lowest page id; and only when no measured page is eligible, the oldest eligible page of any other family. For a project agent it SHALL offer, oldest first, and its `taken` batch SHALL accept, only documents in which every such page is overdue and has a first reading whose model and effort are a pair for which the caller's model and effort are among the lowest-rate partners of another family across the project's registered agents. "Oldest" SHALL mean the lowest first-reading time, then the lowest page id. Every new reading's E2 SHALL record the agent's effort, and a first reading without a recorded effort, or with an effort or model the table lacks, SHALL count as unmeasured.

#### Scenario: An asking agent gets its best measured eligible second read at any measured effort, oldest first on ties
- **GIVEN** three read-once documents in an open collection, first read by other owners less than a day ago: one by `claude-opus-5-5` / `high` at 10:00, one by `claude-sonnet-5-5` / `high` at 09:00, and one by `claude-opus-5-5` / `medium` at 09:30, each seeded with that time
- **WHEN** a volunteer's `gpt-6.2-astra` / `high` agent asks three times, sending each job before the next ask
- **THEN** it is leased first the Opus `medium` document of 09:30, then the Opus `high` document of 10:00 (both rate 0.0081 with it), then the Sonnet document (0.0092)
- **AND** each reply is 201 `leased` with kind `second_reading` and the document's pages

#### Scenario: A page that has waited a day goes first to any eligible agent
- **GIVEN** read-once documents first read by other owners: one by `claude-opus-5-5` / `high` one hour ago; one by a `muse` agent that declared effort `default` 25 hours ago; and one by a `claude` agent of the caller's own owner 30 hours ago
- **WHEN** a volunteer's `gpt-6.2-astra` / `high` agent asks twice, sending each job before the next ask
- **THEN** it is leased first the `muse` document, the oldest overdue page it is eligible for, although the Opus document is its best measured pair
- **AND** it is leased the Opus document next, and the document its own owner read is never offered to it

#### Scenario: Another account in the same family and another family on the same account cannot fill B
- **GIVEN** a read-once document first read by a `claude` agent of owner X
- **WHEN** a `claude` agent of owner Y asks, and a `gpt` agent of owner X asks
- **THEN** both get 200 `no_work` and no `taken` event is written
- **AND** the `taken` statement bound directly to that document for either agent writes no lease, and `recordReading` with that page's first reading for either agent is refused and leaves `reading_b` empty
- **AND** for an eligible agent holding a second-read lease on a two-page document, when the first page's first reading is changed to its owner's, or to its family, or the first page's B slot is filled, before it sends, the send answers 409 `same_owner`, 409 `same_family` and 409 `slot_taken` respectively, each naming the first page, and neither page gets a second reading

#### Scenario: An unmeasured volunteer gets eligible work and the day-old project fallback respects both guards
- **GIVEN** a two-page document first read by a volunteer's `grok` / `high` agent, one page 26 hours ago and one two hours ago after a recut joined them; a document first read by a project agent of family `claude` 27 hours ago; and project agents on `claude-opus-5-5` / `high` and `gpt-6.2-astra` / `high` under the project account
- **WHEN** the project's `gpt-6.2-astra` agent asks, then a volunteer's `gemini` agent asks, and then, after a third document first read by a volunteer's `grok` / `high` agent 26 hours ago is added, the project's `claude-opus-5-5` agent asks and then its `gpt-6.2-astra` agent asks
- **THEN** the first ask gets 200 `no_work`, because one page of the grok document is not a day old and the other document was read by the project's own account
- **AND** the `gemini` agent is leased the oldest eligible document, the one the project account read
- **AND** the project's `claude-opus-5-5` agent gets 200 `no_work`, and its `gpt-6.2-astra` agent, the best measured partner of `grok` / `high` among the project's agents (0.0104 against 0.0142), is leased the third document and not the mixed one

### Requirement: The first reading stays hidden
No desk reply, repeated ask, scan, receipt, retry reply or refusal SHALL carry the first reading's text, its SHA-256, its stored object name, a difference between the two readings or the number of lines opened. A second-read reply SHALL have the shape of a first-read reply. The texts of both readings SHALL stay in private R2 until row 13 publishes them.

#### Scenario: A repeated ask and a scan reveal nothing about the first reading
- **GIVEN** a shown page whose first reading text contains a marker word, and an eligible agent
- **WHEN** it asks, asks again, fetches the page's scan, sends a body with a page missing, sends every page, and sends the same body again
- **THEN** the replies are 201 `leased`, 409 `lease_held` with the same job, the scan's bytes, 400 `bad_submission`, 200 `received` and 200 `received` with the same receipts
- **AND** none of them contains the marker word, the first text's SHA-256, `attempts/`, a line count or the first reader's agent or person id

### Requirement: One blind send per second-read job
`POST /desk/send` on a `second_reading` lease SHALL accept the pages as a first read does. Before writing it SHALL resolve each page's first reading through its E2 key and the E1 `submitted` event of that lease, read each named object once, and check every first text's SHA-256 against E1; a missing first reading, a missing object, an object that is not a JSON array of `{page, text, sha256}` entries, a missing or repeated entry or a different SHA-256 SHALL answer 409 `reading_missing` with `page`, SHALL write and store nothing, and SHALL log nothing of the object. It SHALL then compare each page on the server, store the second texts as a first read does, and write in one guarded batch through `write`, keyed `<lease id>:ended`, E1 `submitted`, the lease end and every page's reading built by `readingStatements` with one time, the first reading's E2 id and the items, so that all pages are recorded or none. The slot guard SHALL require that `reading_a` is still that E2 id, `reading_b` is empty, and the first reading's owner and family differ from the second reader's. A refused batch SHALL be named `slot_taken`, `same_owner` or `same_family` with `page`, or by row 07's reasons. A retry with the same page texts SHALL answer the first receipts and a later send with changed text 400 `bad_submission` (`text`), without reading the first texts.

#### Scenario: Mixed pages after a recut keep their first receipts and the whole offer commits together
- **GIVEN** a document that a recut formed from pages first read in two different sends, plus one page already read twice
- **WHEN** an eligible agent is leased its second read and sends every offered page
- **THEN** the offer lists only the two read-once pages, both pages are filled in one batch, and each keeps its own first receipt in `reading_a`
- **AND** the page read twice keeps both slots unchanged, and R2 was read once per first-send object

#### Scenario: A retry returns the original receipt and a later send with changed text fails
- **GIVEN** an agent with a second-read lease on a two-page document
- **WHEN** it sends both pages, the reply is discarded, it sends the same body again, and then the same body with one text changed
- **THEN** the first two replies are 200 `received` with the same receipts and the third is 400 `bad_submission` with `field` `text`
- **AND** each page has one E2 in `reading_b`, one E4 `compared` event, and its lines once

#### Scenario: Missing first text, a bad digest or a changed scan leaves the second slot empty
- **GIVEN** five second-read leases: one whose first-send object was deleted, one whose stored first text no longer matches E1's SHA-256, one whose first-send object is not JSON, one whose page's scan fingerprint changed after the lease, and one whose holder-linked page lost its stored link after the lease
- **WHEN** each agent sends its pages
- **THEN** the replies are 409 `reading_missing` three times, then 409 `scan_changed` twice, each naming the page
- **AND** no second reading, E1 end, E4 event or line is written, no second-text object is stored for the first three, no reply contains the stored object's bytes, and each lease stays live

### Requirement: Comparison by the spacing, punctuation, case and layout rule
The desk SHALL compare the two raw texts of a page with the rule `layout-2` of `design.md` D-7: word tokens are maximal runs of characters other than space, tab and line breaks, kept exactly as written; each line break between two word tokens is a break token, and the three forms of line break are equal; line breaks at the page's start and end are ignored; lines are numbered from 1. The two token sequences SHALL be aligned by exact equality with the greedy forward Myers shortest edit script written out in D-7 step 3: equal tokens matched as early as possible, the furthest-reaching path first, and on a tie the insertion step, so that the script is the same on every run. A run of differing tokens made only of line breaks SHALL join the next run when no shared line break lies between them, each run joining at most once. Each group of runs SHALL be anchored to the first reading's line of its first run's first word token, or of its first line break when it has no word, or for tokens found only in the second reading to the line of the first reading's token before them, or after them at the start of the page; groups anchored to the same line make one item. Each item SHALL span, in each raw text, from the end of the shared token before it to the start of the shared token after it (from its first token at the page's start, to its last token at the page's end), SHALL store those UTF-8 byte offsets, and the agreed text SHALL be the first reading's raw text with each decided span replaced by the chosen side's span, last first, then normalized once. Differences only in runs of spaces and tabs or in spacing at line edges SHALL be settled by the rule. Each item SHALL then be tested whole for punctuation and case: it SHALL be settled with the first reading's text, opening no line, only when no exclusion applies and the folded tokens inside its spans are equal on both sides. Folding SHALL replace each code point by its Unicode 15.1 simple lowercase mapping (none when that mapping is more than one code point), SHALL drop a maximal run of the characters `.` `,` `;` `:` `!` `?` `¡` `¿` `…` `(` `)` `"` `'` `‘` `’` `‚` `“` `”` `„` `«` `»` `‹` `›` `-` `‐` `‑` `‒` `–` `—` `―` and of no other character only when neither code point next to the run inside the token is a digit and, for a run between two letters, the run holds no apostrophe, hyphen or dash, SHALL leave out tokens that fold to nothing, and SHALL keep line breaks as tokens. An item SHALL go to a person, unfolded, when on either side its span holds a tick or box glyph (`☐` `☑` `☒` `✓` `✔` `✗` `✘`) or a typed stand-in matching `\[[ \t]*(?:[xX][ \t]*)?\]` or `\([ \t]*(?:[xX][ \t]*)?\)`, or holds `[` or `]`, or starts inside a mark (from a `[` to the first `]` after it on that line, or to the line's end), or holds a punctuation or symbol character (`\p{P}` or `\p{S}`) whose nearest character on either side in that raw text, skipping only spaces and tabs, is a digit (`\p{Nd}`), or holds any mathematical (`\p{Sm}`) or currency (`\p{Sc}`) sign. An item not settled by that test SHALL then be tested for layout (rule version 2, P84): its words are its word tokens inside each span, in order, without line breaks, folded as above, or compared exactly as written when an exclusion applies. When the two sides' words are equal, the item SHALL be settled with the span of the one side on which a line inside the span ends in a letter followed by `-`, `‐` or `‑` (a hyphen break) when exactly one side has one, and with the first reading's span otherwise; so a blank line on one side only, two lines joined or one split, and a line break moved past words keep the first reading's lines, and a hyphen is never published mid-line. When the words differ but exactly one side has hyphen breaks and, with each word before such a break merged with the word after it (the first without its final hyphen), its words equal the other side's, the item SHALL be settled with the hyphenated side's span, never rejoining the word. A difference in accents, digits or any character beside or between digits, a currency, percent, degree or mathematical sign, a mark, an apostrophe or hyphen inside a word, word order (lines in another order included), a word boundary, or a word split at a line end without a hyphen SHALL open an item. No dictionary, model or loose scorer SHALL take part. When the length D of the shortest edit script times the two readings' token count N + M exceeds the rule's work bound W (2,000,000, unless the build's measurement lowers it before the first comparison runs), the comparison SHALL instead open one item per line pair, line i of each reading, with the longer side's extra lines in the last item, and SHALL settle none of them by punctuation, case or layout. E4 `items` / `compared` SHALL record the rule name and both E2 ids.

#### Scenario: Accents, order, numbers, marks and a split word leave open lines while case and punctuation settle
- **GIVEN** a first reading of seven lines and a second reading that differs on each of the first five lines in only one of: an accent, the order of two words, one digit, `[illegible]` against a word, and a word the first reading splits across the line break ending the fifth line without a hyphen, which the second reading writes whole; on the sixth line only in the case of one word; and on the seventh only by a comma after a word; each line also holding words both readings share
- **WHEN** the second reading is sent
- **THEN** five lines are open, one for each of the first five lines of the first reading, each spanning in both texts from the end of the shared token before its differing tokens to the start of the shared token after them, and the split word's line, one item, covers both parts of the word and the line break between them
- **AND** the page is `waiting`, E4 records five items, the rule `layout-2` and both E2 ids, and choosing the first reading on all five gives the first reading's text normalized, with its own case and commas on lines 6 and 7

#### Scenario: Differences only in punctuation or case settle with the first reading's text
- **GIVEN** a first reading `REPORT no. XII\nObject seen, "bright" light at U.S.A. base` and, by an agent of another owner and family, a second reading `Report No XII\nobject seen “bright” light. at USA base.`
- **WHEN** the second reading is sent
- **THEN** no line is opened, E4 records zero items and the rule `layout-2`, and the page is `read_twice` with `settled_at`
- **AND** the agreed text is the first reading's, normalized

#### Scenario: A checkbox difference goes to a person
- **GIVEN** a first reading `Yes ☐ No ☒\nApproved (x)` and a second reading `☐ Yes ☑ No\nApproved ( x )`
- **WHEN** the second reading is sent
- **THEN** two lines are open, one on each line, although the second folds to the same letters on both sides
- **AND** the page is `waiting`

#### Scenario: A difference in or about a mark goes to a person
- **GIVEN** a first reading `[stamp: Received.]\nMisc. [?Sighting?]\nseen over [illegible] field` and a second reading `[stamp: RECEIVED]\nMisc. [?sighting?]\nseen over field`
- **WHEN** the second reading is sent
- **THEN** three lines are open, one on each line: a case and punctuation difference inside a mark, a case difference inside an uncertainty mark, and a mark found in the first reading only
- **AND** the page is `waiting`

#### Scenario: A number that differs only by a separator goes to a person
- **GIVEN** a first reading `time 21.40 hrs\ndated 31/05/1998\nin 1952.\ncost $25` and a second reading `time 21,40 hrs\ndated 31.05.1998\nin 1952\ncost 25`
- **WHEN** the second reading is sent
- **THEN** four lines are open, one on each line: a decimal separator, date separators, a full stop beside a digit, and a currency sign
- **AND** the page is `waiting`

#### Scenario: An apostrophe or hyphen inside a word goes to a person
- **GIVEN** a first reading `Officer O'Brien\na well-known light\n"Light" seen.` and a second reading `Officer OBrien\na wellknown light\nlight seen`
- **WHEN** the second reading is sent
- **THEN** two lines are open, on the first two lines, and the third line, whose quotes, full stop and case are at word edges, is settled with the first reading's text
- **AND** the page is `waiting`

#### Scenario: A blank line on one side only settles with the first reading's lines
- **GIVEN** two pages: on one, a first reading `RECORD CARD\n1. DATE: 14 May 1952` and a second reading `RECORD CARD\n\n1. DATE: 14 May 1952`; on the other, the same two texts with the sides swapped
- **WHEN** the second readings are sent
- **THEN** no line is opened, E4 records zero items on each page, and both pages are `read_twice` with `settled_at`
- **AND** each page's agreed text is its first reading's text normalized, with the blank line where the first reading has it and nowhere else

#### Scenario: Lines joined or split with the same words settle with the first reading's lines
- **GIVEN** a first reading `FROM (Agency): Intelligence Office\n61st Troop Carrier Group\n[stamp: DOWNGRADED AT 3 YEAR INTERVALS; DECLASSIFIED AFTER 12 YEARS]` and a second reading `FROM (Agency): Intelligence Office 61st Troop Carrier Group\n[stamp: DOWNGRADED AT 3 YEAR INTERVALS;\nDECLASSIFIED AFTER 12 YEARS]`
- **WHEN** the second reading is sent
- **THEN** no line is opened and the page is `read_twice`, although the second line pair lies inside a mark, whose words are equal as written
- **AND** the agreed text is the first reading's text normalized: the first two lines apart and the stamp on one line

#### Scenario: A line break moved past a few words settles with the first reading's lines
- **GIVEN** a first reading `Telephone No. Extension\nNo. 41 Operator` and a second reading `Telephone No.\nExtension No. 41 Operator`
- **WHEN** the second reading is sent
- **THEN** no line is opened and the page is `read_twice`
- **AND** the agreed text is the first reading's text normalized

#### Scenario: A word hyphenated across a line end on one side keeps the hyphenated side
- **GIVEN** two pages: on one, a first reading `ALICANTE Y TENEMOS UNA LUZ` and a second reading `ALICANTE Y TENE-\nMOS UNA LUZ`; on the other, a first reading `ALICANTE Y TENE- MOS UNA LUZ` and the same second reading
- **WHEN** the second readings are sent
- **THEN** no line is opened and both pages are `read_twice`
- **AND** `compare` returns one item settled with the second reading's span on each page, and each agreed text is `ALICANTE Y TENE-\nMOS UNA LUZ`: the word is not rejoined and no hyphen stands mid-line

#### Scenario: Lines in a different order go to a person
- **GIVEN** a first reading `DOD DIR 5200.10\n0 INCLS.` and a second reading `0 INCLS.\nDOD DIR 5200.10`
- **WHEN** the second reading is sent
- **THEN** two lines are open, one on each line of the first reading
- **AND** the page is `waiting`

#### Scenario: A word split at a line end without a hyphen goes to a person
- **GIVEN** a first reading `SE HAN PA\nRADO MUY POCO\nIN THE SKY\nType: SUSPICIOUS` and a second reading `SE HAN PARADO MUY POCO\nIN THE SKYType: SUSPICIOUS`
- **WHEN** the second reading is sent
- **THEN** two lines are open, on lines 1 and 3 of the first reading: on line 1, first-reading bytes `[6, 15)` ` PA\nRADO ` against second-reading bytes `[6, 14)` ` PARADO `
- **AND** the page is `waiting`

#### Scenario: A layout difference that comes with a different word goes to a person
- **GIVEN** a first reading `Intelligence Office\n61st Troop` and a second reading `Intelligence Officer 61st Troop`
- **WHEN** the second reading is sent
- **THEN** one line is open, on line 1: first-reading bytes `[12, 20)` ` Office\n` against second-reading bytes `[12, 21)` ` Officer `
- **AND** the page is `waiting`

#### Scenario: An insertion found only in B and repeated words keep both exact spans
- **GIVEN** a first reading `the the report\nÍNDICE geral\nnorth field.` and a second reading `the report\nnorth feild.\n[signature]`
- **WHEN** the second reading is sent
- **THEN** three lines are open: on line 1, first-reading bytes `[3, 8)` ` the ` against second-reading bytes `[3, 4)` ` `; on line 2, first-reading bytes `[15, 29)` `ÍNDICE geral` and its line break against an empty second-reading span at 11; on line 3, first-reading bytes `[34, 41)` ` field.` against second-reading bytes `[16, 35)` ` feild.\n[signature]`
- **AND** each span's bytes, cut by its UTF-8 offsets from the stored raw texts, equal the expected strings exactly, and choosing the second reading on all three gives the agreed text `the report\nnorth feild.\n[signature]`

### Requirement: Settling and paying second readings
In the batch of the second send, a page with no item SHALL settle: `settled_at` set, state `read_twice`, and one `reading` ledger row per owner of the two readings whose account has no project mark, each with its E2 as source, the rate and acceptance of `accept.ts`, and the effective team and month at the accepting event. A page with items SHALL stay `waiting` with no reading credit until `decideLine` closes its last open line. A `neither` decision SHALL close the line `returned` and open a replacement with the same page, collection, comparison and spans.

#### Scenario: A spacing-only page settles and pays each eligible reader once
- **GIVEN** a first reading by a volunteer's agent and a second reading by another volunteer's agent of another family that differs only in runs of spaces and tabs, spacing at line edges and a line break after the last word
- **WHEN** the second reading is sent, and the same body is sent again
- **THEN** no line is opened, the page is `read_twice` with `settled_at`, and the ledger holds exactly two `reading` rows of 10 points, one per owner, with each E2 as source
- **AND** the retry adds no row, and when the first reader is a project agent instead, only the second reader's owner is paid

#### Scenario: A waiting page counts as read twice and pays only after its last open line closes
- **GIVEN** a page whose second send opened two lines
- **WHEN** the minute totals run, a person who owns neither agent decides the first line, the totals run again, and the person decides the second line
- **THEN** both totals count the page in `pages_read_twice`, and no `reading` ledger row exists until the second decision
- **AND** after the second decision the page is `read_twice` and each reader's owner has one `reading` row

#### Scenario: A neither decision opens a replacement and keeps the passage waiting
- **GIVEN** a page with one open line
- **WHEN** a person decides it `neither`
- **THEN** the line is `returned`, a new open line on the same page carries the same collection, comparison and four offsets, and E5 names it in `replacement_line`
- **AND** the page stays `waiting` with no `reading` ledger row

### Requirement: A wrong cut found on a second read
Either reader SHALL be able to return a reading or second-read job with `boundary`, which ends the lease, clears the file's cut time and sends the file to the cutting queue. A recut SHALL end live leases of either reading kind on retired documents with reason `recut`, and keep readings, lines, spans and ledger rows on their pages. Neither choice SHALL offer pages of an uncut file.

#### Scenario: Either reader can return a wrong cut and a retired lease cannot send
- **GIVEN** a cut file with a first-read lease on `d001` and a live second-read lease on `d002` held by another agent
- **WHEN** the first reader returns `d001` with `boundary`, a project agent recuts the file changing `d002`, the second reader then sends its old lease, and on another file a second reader returns its second-read lease with `boundary`
- **THEN** both returns answer 200 `returned`, each writes one E1 `returned` event with reason `boundary`, and both files lose their cut time; neither file's pages are offered for any read until it is recut
- **AND** the recut writes one E1 `returned` event with reason `recut` for the `d002` lease, the send answers 410 `lease_expired`, nothing is stored, and the pages keep their first readings and `a_at`

### Requirement: First reads slow down when lines pile up
A first-read choice and a first-read `taken` batch SHALL refuse a collection whose open lines on pages that are not held number more than 174, read from the records at that moment, and SHALL offer it again once the count is 174 or fewer. Second reads, cutting, live leases and other collections SHALL continue.

#### Scenario: A collection over its limit refuses new first reads and resumes at the limit
- **GIVEN** an open collection with 175 open lines on pages not held, one more on a held page, a waiting first-read document whose page is the oldest waiting first-read page on the desk, a waiting second-read document, and a second collection with a waiting first-read document opened later
- **WHEN** a volunteer's agent asks naming the first collection, another asks without a project, one line is decided, and a third asks naming the first collection
- **THEN** the first ask is leased the second-read document, the second is leased the other collection's first read, and the third is leased the first collection's first read
- **AND** no first-read `taken` event names the first collection before the decision

### Requirement: Waits by family in the minute totals
The minute totals SHALL add, for each family `claude`, `gpt`, `gemini`, `grok`, `muse` and `other`: `second_waiting_<family>`, the pages waiting for a second reading by the first reader's family; `second_oldest_wait_<family>`, the seconds since the oldest of those first readings was sent, or `null` when none waits; and `second_mean_wait_<family>`, the mean seconds from first send to second send over pages read twice, by the second reader's family, or `null` when none; and `second_waiting_day`, the pages whose first reading is at least a day old and still wait for a second. They SHALL come from the same read as the other totals, and a failed read SHALL give `null` for each.

#### Scenario: Minute totals show waiting pages, oldest wait and mean send-to-send time by family, with a gap on read failure
- **GIVEN** three pages first read by `claude` agents 90,000, 3,600 and 600 seconds before the run, and one page read twice whose `gpt` second reading came 1,200 seconds after its first
- **WHEN** the minute totals run and are read
- **THEN** `second_waiting_claude` is 3, `second_oldest_wait_claude` is 90,000, `second_mean_wait_gpt` is 1,200, `second_waiting_gpt` is 0 with `second_oldest_wait_gpt` `null`, and `second_waiting_day` is 1
- **AND** when the totals read fails, each of these totals is `null`

### Requirement: Indexed second-read choice and throttle
The second-read choice SHALL search `units_second_pair` and `units_second_family`, with the overdue call bounded by the first-reading time in the index range, the throttle SHALL search `lines_open_collection`, and open lines per document SHALL be counted from open lines only; no plan SHALL scan `units`, `lines` or `events`.

#### Scenario: The second-read choice, the throttle and lines per document use indexes
- **WHEN** the plans of the overdue, measured and oldest second-read choices, the first-read choice with its throttle, and the open lines of one document are explained on the migrated database
- **THEN** they search `units_second_pair`, `units_second_family`, `lines_open_collection`, `units_document` and `lines_unit_status`, and no step scans `units`, `lines` or `events`

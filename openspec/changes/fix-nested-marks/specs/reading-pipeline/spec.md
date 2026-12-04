## MODIFIED Requirements

### Requirement: Comparison by the spacing, punctuation, case and layout rule
The desk SHALL compare the two raw texts of a page with the rule `layout-2` of `design.md` D-7: word tokens are maximal runs of characters other than space, tab and line breaks, kept exactly as written; each line break between two word tokens is a break token, and the three forms of line break are equal; line breaks at the page's start and end are ignored; lines are numbered from 1. The two token sequences SHALL be aligned by exact equality with the greedy forward Myers shortest edit script written out in D-7 step 3: equal tokens matched as early as possible, the furthest-reaching path first, and on a tie the insertion step, so that the script is the same on every run. A run of differing tokens made only of line breaks SHALL join the next run when no shared line break lies between them, each run joining at most once. Each group of runs SHALL be anchored to the first reading's line of its first run's first word token, or of its first line break when it has no word, or for tokens found only in the second reading to the line of the first reading's token before them, or after them at the start of the page; groups anchored to the same line make one item. Each item SHALL span, in each raw text, from the end of the shared token before it to the start of the shared token after it (from its first token at the page's start, to its last token at the page's end), SHALL store those UTF-8 byte offsets, and the agreed text SHALL be the first reading's raw text with each decided span replaced by the chosen side's span, last first, then normalized once. Differences only in runs of spaces and tabs or in spacing at line edges SHALL be settled by the rule. Each item SHALL then be tested whole for punctuation and case: it SHALL be settled with the first reading's text, opening no line, only when no exclusion applies and the folded tokens inside its spans are equal on both sides. Folding SHALL replace each code point by its Unicode 15.1 simple lowercase mapping (none when that mapping is more than one code point), SHALL drop a maximal run of the characters `.` `,` `;` `:` `!` `?` `¡` `¿` `…` `(` `)` `"` `'` `‘` `’` `‚` `“` `”` `„` `«` `»` `‹` `›` `-` `‐` `‑` `‒` `–` `—` `―` and of no other character only when neither code point next to the run inside the token is a digit and, for a run between two letters, the run holds no apostrophe, hyphen or dash, SHALL leave out tokens that fold to nothing, and SHALL keep line breaks as tokens. An item SHALL go to a person, unfolded, when on either side its span holds a tick or box glyph (`☐` `☑` `☒` `✓` `✔` `✗` `✘`) or a typed stand-in matching `\[[ \t]*(?:[xX][ \t]*)?\]` or `\([ \t]*(?:[xX][ \t]*)?\)`, or holds `[` or `]`, or starts inside a mark (from a `[` to the `]` that closes it on that line, or to the line's end: each `[` opens a mark, inside any mark already open, each `]` closes the innermost open mark, and a `]` with no mark open on its line closes nothing), or holds a punctuation or symbol character (`\p{P}` or `\p{S}`) whose nearest character on either side in that raw text, skipping only spaces and tabs, is a digit (`\p{Nd}`), or holds any mathematical (`\p{Sm}`) or currency (`\p{Sc}`) sign. An item not settled by that test SHALL then be tested for layout (rule version 2, P84): its words are its word tokens inside each span, in order, without line breaks, folded as above, or compared exactly as written when an exclusion applies. When the two sides' words are equal, the item SHALL be settled with the span of the one side on which a line inside the span ends in a letter followed by `-`, `‐` or `‑` (a hyphen break) when exactly one side has one, and with the first reading's span otherwise; so a blank line on one side only, two lines joined or one split, and a line break moved past words keep the first reading's lines, and a hyphen is never published mid-line. When the words differ but exactly one side has hyphen breaks and, with each word before such a break merged with the word after it (the first without its final hyphen), its words equal the other side's, the item SHALL be settled with the hyphenated side's span, never rejoining the word. A difference in accents, digits or any character beside or between digits, a currency, percent, degree or mathematical sign, a mark, an apostrophe or hyphen inside a word, word order (lines in another order included), a word boundary, or a word split at a line end without a hyphen SHALL open an item. No dictionary, model or loose scorer SHALL take part. When the length D of the shortest edit script times the two readings' token count N + M exceeds the rule's work bound W (2,000,000, unless the build's measurement lowers it before the first comparison runs), the comparison SHALL instead open one item per line pair, line i of each reading, with the longer side's extra lines in the last item, and SHALL settle none of them by punctuation, case or layout. E4 `items` / `compared` SHALL record the rule name and both E2 ids.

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

#### Scenario: A difference after a mark inside a mark goes to a person
- **GIVEN** a first reading `[stamp: [illegible] FILE COPY]\n[handwritten: [?Smith?] noted, filed]\nsee note] Received here` and a second reading `[stamp: [illegible] file COPY]\n[handwritten: [?Smith?] noted filed]\nsee note] received here`
- **WHEN** the second reading is sent
- **THEN** two lines are open, on the first two lines: a case difference and a punctuation difference, each after an inner mark has closed but while the outer mark is still open
- **AND** the third line, whose `]` closes no mark, is settled with the first reading's text, and the page is `waiting`

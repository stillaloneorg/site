## MODIFIED Requirements

### Requirement: Comparison by the spacing, punctuation, case and layout rule
The desk SHALL compare the two raw texts of a page with the rule `layout-6`, which is the rule `layout-5` with the moved-marks test, that is the rule `layout-2` of `design.md` D-7 with the glyph fold, the doubt test, a work bound of 4,000,000, the capitals test, the mark-spacing test and the moved-marks test, as written here: word tokens are maximal runs of characters other than space, tab and line breaks, kept exactly as written; each line break between two word tokens is a break token, and the three forms of line break are equal; line breaks at the page's start and end are ignored; lines are numbered from 1. Wherever the rule compares the text of word tokens (the alignment, the punctuation and case test, the layout test with its line-end hyphen, the doubt test, the capitals test, the mark-spacing test and the moved-marks test), it SHALL compare them through the glyph fold, which replaces, in this order, `‘` `’` `‚` `‛` by `'`; `“` `”` `„` `‟` by `"`; `‐` `‑` `‒` `–` `—` `―` by `-`; `•` `∙` `⋅` `●` `◦` `▪` `‣` `·` by `•`; `-` or `--` before `>`, and `⟶` `➔` `➝` `➞` `➜` `⇾`, by `→`; `<` before `-` or `--`, and `⟵`, by `←`; `=>` and `⟹` by `⇒`; and changes no other character, so `⊕`, `◑`, every other symbol, every letter and every digit are compared as written. The exclusions below SHALL read each side's text through the glyph fold too. The fold SHALL NOT change the stored raw texts, the item spans or the agreed text: spans are UTF-8 byte offsets into the raw texts, and a settled item takes its chosen side's raw span. The two token sequences SHALL be aligned by exact equality with the greedy forward Myers shortest edit script written out in D-7 step 3: equal tokens matched as early as possible, the furthest-reaching path first, and on a tie the insertion step, so that the script is the same on every run. A run of differing tokens made only of line breaks SHALL join the next run when no shared line break lies between them, each run joining at most once. Each group of runs SHALL be anchored to the first reading's line of its first run's first word token, or of its first line break when it has no word, or for tokens found only in the second reading to the line of the first reading's token before them, or after them at the start of the page; groups anchored to the same line make one item. Each item SHALL span, in each raw text, from the end of the shared token before it to the start of the shared token after it (from its first token at the page's start, to its last token at the page's end), SHALL store those UTF-8 byte offsets, and the agreed text SHALL be the first reading's raw text with each decided span replaced by the chosen side's span, last first, then normalized once. Differences only in runs of spaces and tabs or in spacing at line edges SHALL be settled by the rule. Each item SHALL then be tested whole for punctuation and case: it SHALL be settled with the first reading's text, opening no line, only when no exclusion applies and the folded tokens inside its spans are equal on both sides. Folding SHALL replace each code point by its Unicode 15.1 simple lowercase mapping (none when that mapping is more than one code point), SHALL drop a maximal run of the characters `.` `,` `;` `:` `!` `?` `¡` `¿` `…` `(` `)` `"` `'` `‘` `’` `‚` `“` `”` `„` `«` `»` `‹` `›` `-` `‐` `‑` `‒` `–` `—` `―` and of no other character only when neither code point next to the run inside the token is a digit and, for a run between two letters, the run holds no apostrophe, hyphen or dash, SHALL leave out tokens that fold to nothing, and SHALL keep line breaks as tokens. An item SHALL go to a person, unfolded, when on either side its span holds a tick or box glyph (`☐` `☑` `☒` `✓` `✔` `✗` `✘`) or a typed stand-in matching `\[[ \t]*(?:[xX][ \t]*)?\]` or `\([ \t]*(?:[xX][ \t]*)?\)`, or holds `[` or `]`, or starts inside a mark (from a `[` to the `]` that closes it on that line, or to the line's end: each `[` opens a mark, inside any mark already open, each `]` closes the innermost open mark, and a `]` with no mark open on its line closes nothing), or holds a punctuation or symbol character (`\p{P}` or `\p{S}`) whose nearest character on either side in that side's text through the glyph fold, skipping only spaces and tabs, is a digit (`\p{Nd}`), or holds any mathematical (`\p{Sm}`) or currency (`\p{Sc}`) sign. An item not settled by that test SHALL then be tested for layout (rule version 2, P84): its words are its word tokens inside each span, in order, without line breaks, folded as above, or compared exactly as written through the glyph fold, case and punctuation kept, when an exclusion applies. When the two sides' words are equal, the item SHALL be settled with the span of the one side on which a line inside the span ends in a letter followed by `-`, `‐` or `‑` (a hyphen break) when exactly one side has one, and with the first reading's span otherwise; so a blank line on one side only, two lines joined or one split, and a line break moved past words keep the first reading's lines, and a hyphen is never published mid-line. When the words differ but exactly one side has hyphen breaks and, with each word before such a break merged with the word after it (the first without its final hyphen), its words equal the other side's, the item SHALL be settled with the hyphenated side's span, never rejoining the word. An item the layout test leaves open SHALL then be tested for doubt: when either side's span holds `[?`, and each side's word tokens inside its span, joined by single spaces with line breaks left out and with every `[?` and `?]` removed, are equal exactly, the item SHALL be settled with the span of the first side, the first reading's before the second's, whose characters inside `[?` … `?]` include every character the other side has inside them, at the same places of that joined text; otherwise it stays open. So a line where one reading marks doubt and the other agrees on the text settles to the marked side, and the agreed text keeps the doubt mark. An item the doubt test leaves open SHALL then be tested for capitals: when each side's word tokens inside its span, joined by single spaces with line breaks left out and with marks, punctuation and doubt marks kept, are equal once each code point is replaced by its Unicode 15.1 simple lowercase mapping, and one side's joined text holds a letter (`\p{L}`) and no lowercase letter (`\p{Ll}`) while the other side's holds a lowercase letter, the item SHALL be settled with the span of the side with no lowercase letter; otherwise it stays open. So inside a mark, where the exclusions keep the case fold off, a word in capitals on one side and in lower or mixed case on the other settles to the capitals, and two sides that both hold a lowercase letter, or that also differ in a doubt mark, a letter or a punctuation character, stay open. An item the capitals test leaves open SHALL then be tested for mark spacing: when each side's word tokens inside its span, joined by single spaces with line breaks left out, differ, and are equal once every space just before a `[` and every space just after a `]` is deleted, the item SHALL be settled with the span of the side whose joined text has more spaces, and with the first reading's span when both have as many; otherwise it stays open. So `([redacted])` against `( [redacted])`, `A[redacted]` against `A [redacted]` and `at[?night?]` against `at [?night?]` settle to the side with the space, as `agents.txt` writes `[redacted]` standing alone, while deleting spaces never changes a character other than a space, so two sides whose other characters differ stay open. Once every item has been decided, when at least one item is open and no item was settled with the second reading's span, the page SHALL be tested for moved marks. A reading's lines run from the line of its first word token to the line of its last, blank lines included; a line's text is its word tokens, through the glyph fold, joined by single spaces, and a blank line's text is empty. A whole mark line is a line whose text starts with `[`, then one or more lowercase ASCII letters, then `:` or `]`, ends with `]`, and whose first `[` is closed, counting each `[` and `]`, by its last character. A reading's closing marks are the longest run of whole mark lines that ends with its last line. A movable line is a whole mark line whose text starts with `[folio:`, wherever it stands, or a whole mark line whose text starts with `[stamp:` and that is one of its reading's closing marks. A movable line is paired when its text is the text of a movable line as many times in the first reading as in the second. When at least one line is paired and the texts of each reading's lines that are not paired, in order, are the same sequence in both readings, every open item of the page SHALL be settled with the first reading's span; otherwise no item SHALL settle by this test. So a page whose two readings differ only in where sheet numbers stand and in the order of their closing stamps, each copied word for word, opens no line, and the agreed text is the first reading's; while a page with any other difference, a moved label, value, heading, signature, handwriting, `[illegible]`, `[redacted]`, a stamp inside the page's own text, a mark sharing its line with other words, a blank line, a line break or a difference this rule would settle with the second reading's span included, keeps every line `layout-5` opens. Apart from what the glyph fold makes equal and the doubt, capitals, mark-spacing and moved-marks tests settle, a difference in accents, letters, digits or any character beside or between digits, a currency, percent, degree or mathematical sign, a mark, an apostrophe or hyphen inside a word, word order (lines in another order included), a word boundary, or a word split at a line end without a hyphen SHALL open an item. No dictionary, model or loose scorer SHALL take part. When the length D of the shortest edit script times the two readings' token count N + M exceeds the rule's work bound W (4,000,000), the comparison SHALL instead open one item per line pair, line i of each reading, with the longer side's extra lines in the last item, and SHALL settle none of them by punctuation, case, layout, doubt, capitals, mark spacing or moved marks. E4 `items` / `compared` SHALL record the rule name and both E2 ids. A page whose E4 event names `layout-2`, `layout-3`, `layout-4` or `layout-5` SHALL keep that rule: every later step on it (the third reading's mapping, settlement, the pool export, publication, the Archive record and a withdrawal) SHALL use the rule its E4 event names exactly as it stood before this rule, and no page SHALL be compared again.

#### Scenario: Accents, order, numbers, marks and a split word leave open lines while case and punctuation settle
- **GIVEN** a first reading of seven lines and a second reading that differs on each of the first five lines in only one of: an accent, the order of two words, one digit, `[illegible]` against a word, and a word the first reading splits across the line break ending the fifth line without a hyphen, which the second reading writes whole; on the sixth line only in the case of one word; and on the seventh only by a comma after a word; each line also holding words both readings share
- **WHEN** the second reading is sent
- **THEN** five lines are open, one for each of the first five lines of the first reading, each spanning in both texts from the end of the shared token before its differing tokens to the start of the shared token after them, and the split word's line, one item, covers both parts of the word and the line break between them
- **AND** the page is `waiting`, E4 records five items, the rule `layout-6` and both E2 ids, and choosing the first reading on all five gives the first reading's text normalized, with its own case and commas on lines 6 and 7

#### Scenario: Differences only in punctuation or case settle with the first reading's text
- **GIVEN** a first reading `REPORT no. XII\nObject seen, "bright" light at U.S.A. base` and, by an agent of another owner and family, a second reading `Report No XII\nobject seen “bright” light. at USA base.`
- **WHEN** the second reading is sent
- **THEN** no line is opened, E4 records zero items and the rule `layout-6`, and the page is `read_twice` with `settled_at`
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
- **GIVEN** a first reading `[stamp: [illegible] File COPY]\n[handwritten: [?Smith?] noted, filed]\nsee note] Received here` and a second reading `[stamp: [illegible] file COPY]\n[handwritten: [?Smith?] noted filed]\nsee note] received here`
- **WHEN** the second reading is sent
- **THEN** two lines are open, on the first two lines: a case difference and a punctuation difference, each after an inner mark has closed but while the outer mark is still open
- **AND** the third line, whose `]` closes no mark, is settled with the first reading's text, and the page is `waiting`

#### Scenario: A doubt mark on text both readings agree on settles to the marked side
- **GIVEN** a first reading `I am here\n24 333487.\nfiled 2[?1?] May` and a second reading `I [?am?] here\n24 [?333487?].\nfiled [?21?] May`
- **WHEN** the second reading is sent
- **THEN** no line is opened, E4 records zero items and the rule `layout-6`, and the page is `read_twice` with `settled_at`
- **AND** the agreed text is `I [?am?] here\n24 [?333487?].\nfiled [?21?] May`: the marked side on the first two lines, and on the third the side whose mark covers every character the other marks

#### Scenario: Neither the doubt test nor the glyph fold settles a different letter, digit or case, or doubts that only overlap
- **GIVEN** a first reading `[?Smith?] signed\nform 24 [?333487?]\n[?Sighting?] seen\n[?Smi?]th wrote\nArnold’s – 1952` and a second reading `Smyth signed\nform 24 333489\nsighting seen\nSm[?ith?] wrote\nArnald's - 1953`
- **WHEN** the second reading is sent
- **THEN** five lines are open, one on each line: a different letter, a different digit, a different case, two doubt marks of which neither covers the other, and a different letter and digit beside quote and dash differences that fold
- **AND** the page is `waiting`

#### Scenario: Quote, dash, bullet and arrow differences settle with the first reading's text
- **GIVEN** a first reading `Arnold’s report — 3 lights\n• Item one\nA -> B\n[handwritten: – only of lights]` and a second reading `Arnold's report - 3 lights\n· Item one\nA → B\n[handwritten: - only of lights]`
- **WHEN** the second reading is sent
- **THEN** no line is opened, inside the mark on the last line included, and the page is `read_twice` with `settled_at`
- **AND** the agreed text is the first reading's text normalized, with its own `’`, `—`, `•`, `->` and `–`

#### Scenario: ⊕, ◑ and other symbols never fold
- **GIVEN** a first reading `Mark ⊕ here\nPhase ◑ seen\nStar ★ one` and a second reading `Mark ● here\nPhase ● seen\nStar * one`
- **WHEN** the second reading is sent
- **THEN** three lines are open, one on each line
- **AND** the page is `waiting`

#### Scenario: The work bound is 4,000,000
- **GIVEN** a first reading of 1,500 tokens `a` on one line, a second reading equal to it but with its first 500 tokens `A` (script length 1,000; 1,000 × 3,000 = 3,000,000, above `layout-2`'s bound), and on another page the same first reading against one with its first 700 tokens `A` (script length 1,400; 4,200,000)
- **WHEN** each second reading is sent
- **THEN** the first page opens no line: its items come from the token alignment and settle by case
- **AND** the second page opens one item for its one line pair and settles none of it

#### Scenario: Outside the four changes the outcome is layout-2's
- **GIVEN** a page whose readings hold no `[?`, whose every word token the glyph fold leaves unchanged, on which no two differing word tokens are equal once lowercased, whose shortest edit script length times the token count is at most 2,000,000, and on which the moved-marks test settles nothing
- **WHEN** the second reading is sent
- **THEN** the same items open, at the same spans, as under `layout-2`, and every settled item takes the same side

#### Scenario: Outside the capitals test the outcome is layout-3's
- **GIVEN** a page on which no item that the doubt test leaves open has sides equal once lowercased with exactly one side holding no lowercase letter, and on which the moved-marks test settles nothing
- **WHEN** the second reading is sent
- **THEN** the same items open, at the same spans, as under `layout-3`, and every settled item takes the same side

#### Scenario: A capitals-only difference inside a mark settles to the capitals
- **GIVEN** a first reading `[handwritten: received JUN. 1952]\n[stamp: dark band.]` and a second reading `[handwritten: received Jun. 1952]\n[stamp: DARK BAND.]`
- **WHEN** the second reading is sent
- **THEN** no line is opened, E4 records zero items and the rule `layout-6`, and the page is `read_twice` with `settled_at`
- **AND** `compare` returns one item settled with the second reading's span, and the agreed text is `[handwritten: received JUN. 1952]\n[stamp: DARK BAND.]`

#### Scenario: A mixed-case difference inside a mark stays open
- **GIVEN** a first reading `[handwritten: Ref.]\n[handwritten: seen.]\n[stamp: Copy here]\n[handwritten: [?Lima?] 3 May [?1952?]]` and a second reading `[handwritten: ref.]\n[handwritten: Seen.]\n[stamp: copy here]\n[handwritten: [?lima?] 3 May 1952]`
- **WHEN** the second reading is sent
- **THEN** four lines are open, one on each line: on the first three both sides hold a lowercase letter, and on the fourth the case difference comes with a doubt mark on one side only
- **AND** the page is `waiting`

#### Scenario: Outside the mark-spacing test the outcome is layout-4's
- **GIVEN** a page on which no item that the capitals test leaves open has sides that differ but are equal once every space just before a `[` and just after a `]` is deleted, and on which the moved-marks test settles nothing
- **WHEN** the second reading is sent
- **THEN** the same items open, at the same spans, as under `layout-4`, and every settled item takes the same side

#### Scenario: Spacing next to a mark settles to the side with the space
- **GIVEN** a first reading `due to darkness. ([redacted])\nsent by A[redacted] to\nseen at [?night?]` and a second reading `due to darkness. ( [redacted])\nsent by A [redacted] to\nseen at[?night?]`
- **WHEN** the second reading is sent
- **THEN** no line is opened, E4 records zero items and the rule `layout-6`, and the page is `read_twice` with `settled_at`
- **AND** `compare` returns the first two items settled with the second reading's span and the third with the first reading's, and the agreed text is `due to darkness. ( [redacted])\nsent by A [redacted] to\nseen at [?night?]`

#### Scenario: Different characters next to a mark never settle by spacing
- **GIVEN** a first reading `seen at 9 [redacted]\nthe dogs [x] ran\na [redacted] b` and a second reading `seen at 8[redacted]\nthe dog s[x] ran\na [illegible] b`
- **WHEN** the second reading is sent
- **THEN** three lines are open, one on each line: a different digit next to a mark, a space moved inside a word next to a mark, and a different mark
- **AND** the page is `waiting`

#### Scenario: Outside the moved-marks test the outcome is layout-5's
- **GIVEN** a page on which an item is settled with the second reading's span, or no line is paired, or the two readings' lines that are not paired differ
- **WHEN** the second reading is sent
- **THEN** the same items open, at the same spans, as under `layout-5`, and every settled item takes the same side

#### Scenario: A sheet number and closing stamps in another order settle with the first reading's order
- **GIVEN** a first reading `[folio: 12]\nREPORT OF SIGHTING\nObject seen at dusk\n[stamp: RECEIVED 3 MAY 1952]\n[stamp: SECRET FILE]` and a second reading `REPORT OF SIGHTING\n[folio: 12]\nObject seen at dusk\n[stamp: SECRET FILE]\n[stamp: RECEIVED 3 MAY 1952]`, and a second page with the same two texts, the readings swapped
- **WHEN** the second readings are sent
- **THEN** no line is opened on either page, E4 records zero items and the rule `layout-6`, and both pages are `read_twice` with `settled_at`
- **AND** each page's agreed text is its first reading's text normalized

#### Scenario: A line moved with a different word keeps its lines open
- **GIVEN** two pages: on one, a first reading `Hour\ntime 21 hrs\nMinute` and a second reading `Hour\nMinute\ntime 27 hrs`; on the other, a first reading `Pilot:\nJ. Smith jr\nObserver:` and a second reading `Pilot:\nObserver:\nJ. Smyth jr`
- **WHEN** the second readings are sent
- **THEN** each page opens the same three lines as under `layout-5`, `Minute` and `Observer:` among them
- **AND** both pages are `waiting`

#### Scenario: Any other difference on the page keeps every line open
- **GIVEN** five pages: a first reading `Seen at dusk\n[stamp: RECEIVED]\n[stamp: FILE]` and a second reading `Seen at dusk\nnear the field\n[stamp: FILE]\n[stamp: RECEIVED]`; a first reading `H\n00\nM\n452\n[stamp: X]\n[stamp: Y]` and a second reading `H\n452\nM\n00\n[stamp: Y]\n[stamp: X]`; a first reading `Seen\n[stamp: FILE]\n[stamp: RECEIVED]\n[stamp: FILE]` and a second reading `Seen\n[stamp: RECEIVED]\n[stamp: FILE]`; a first reading `Hour\n[folio: 1]\n00\nMinute` and a second reading `Hour\nMinute\n[folio: 1]\n00`; and a first reading `APPROVED:\n[folio: 7]\n[signature]\nDISAPPROVED:\nfiled` and a second reading `APPROVED:\nDISAPPROVED:\n[folio: 7]\n[signature]\nfiled`
- **WHEN** the second readings are sent, and again on five more pages with each pair of readings swapped
- **THEN** each page opens the same lines as under `layout-5`
- **AND** each page is `waiting`

#### Scenario: A difference the second reading would win, a blank line or a line break keeps every line open
- **GIVEN** seven pages: a first reading `[folio: 1]\nI am here` and a second reading `I [?am?] here\n[folio: 1]`; a first reading `Seen\n[stamp: FILE]\n[handwritten: received jun.]` and a second reading `Seen\n[handwritten: received JUN.]\n[stamp: FILE]`; a first reading `[folio: 1]\nALICANTE Y TENE- MOS UNA LUZ` and a second reading `ALICANTE Y TENE-\nMOS UNA LUZ\n[folio: 1]`; a first reading `[folio: 1]\nsent by A[redacted] to` and a second reading `sent by A [redacted] to\n[folio: 1]`; a first reading `[folio: 1]\nNorth | Ann\n\nLee | West` and a second reading `[folio: 1]\nNorth | Ann Lee\n\n| West`; a first reading `[folio: 9]\nHead\n[stamp: ok]\n[stamp: OK]` and a second reading `Head\n[folio: 9]\n[stamp: OK]\n[stamp: ok]`; and a first reading `[folio: 1]\nHead\nText\nco\nsign` and a second reading `Head\n[folio: 1]\nText\nco-\n\nsign`
- **WHEN** the second readings are sent, and again on seven more pages with each pair of readings swapped
- **THEN** each page opens the same lines as under `layout-5`, except the swapped sixth page, whose readings hold the same lines and on which no item is settled with the second reading's span: it opens no line, and its agreed text is `Head\n[folio: 9]\n[stamp: OK]\n[stamp: ok]`

#### Scenario: A signature, a stamp inside the text, handwriting or a label in another place stays open
- **GIVEN** four pages: on one, a first reading `APPROVED:\n[signature]\nDISAPPROVED:\nfiled` and a second reading `APPROVED:\nDISAPPROVED:\n[signature]\nfiled`; on another, a first reading `Date received:\n[stamp: 3 MAY]\nfiled here` and a second reading `Date received:\nfiled here\n[stamp: 3 MAY]`; on the third, a first reading `Object seen\n[handwritten: 61]\nat dusk` and a second reading `Object seen\nat dusk\n[handwritten: 61]`; on the fourth, a first reading `Día\nMes\nAño\nEl Operador` and a second reading `Día\nEl Operador\nMes\nAño`
- **WHEN** the second readings are sent
- **THEN** each page opens the same two lines as under `layout-5`
- **AND** each page is `waiting`

#### Scenario: A page compared under layout-2, layout-3, layout-4 or layout-5 keeps its rule
- **GIVEN** four pages whose E4 events, written before this rule, name `layout-2`, `layout-3`, `layout-4` and `layout-5`: on the first an open line where the first reading has `[?am?]` and the second `am`, on the second an open line where the first reading has `[stamp: JUN.]` and the second `[stamp: Jun.]`, on the third an open line where the first reading has `([redacted])` and the second `( [redacted])`, and on the fourth the open lines where the first reading has `[folio: 12]` before `seen` and the second after it
- **WHEN** a third reading is mapped on each, the lines are settled, and the pages are exported and published
- **THEN** each step uses the page's own rule: each line stays a line to settle, its spans are unchanged, and the audit names `layout-2`, `layout-3`, `layout-4` and `layout-5` for the four pages
- **AND** a page compared after this rule records `layout-6` in E4 and in the audit

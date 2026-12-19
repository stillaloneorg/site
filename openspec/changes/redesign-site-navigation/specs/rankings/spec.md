## REMOVED Requirements

### Requirement: Rankings page
**Reason**: The boards move into Progress's "The people" section. `/rankings` answers 301.
**Migration**: "Boards on Progress" and "Old address of Rankings" below.

## ADDED Requirements

### Requirement: Boards on Progress
Progress SHALL show the boards under "The boards", inside the section `#people`. The section holds:
- a short intro;
- the season chip (month, day of the season and "closes 00:00 UTC", computed in UTC);
- the controls;
- the leaders strip;
- Overall (twenty places) and the Reading, Settling, Translating and Side track boards (ten places each);
- a handle finder;
- a pinned "You" row for a signed-in volunteer.

"How points work" is Progress's own section `#points`, listing every kind of accepted work with its points, unit and board from `src/desk/accept.ts`.

The controls SHALL be links and GET forms to `/progress` ending in `#people`: People or Teams, This month or All time, and a collection. An unknown value, including a well-formed collection that is not an open or paused collection, SHALL fall back to the default (People, This month, all collections). A collection SHALL match `[a-z0-9-]+` and be escaped wherever it is printed. A handle searched SHALL be trimmed, lose one leading `@`, be lowercased and match the handle pattern. Each board SHALL be a labelled table, and each kind board SHALL sit in a disclosure that is open by default. The collection choice SHALL list every registry project of kind `collection` in state `open` or `paused`, including those with no awards. With no accepted work, the section SHALL say "First place on every board is open." and list the boards as open.

The season chip, the boards and their controls SHALL be rendered by Progress; `src/rankings/page.tsx` keeps only the exports other capabilities import. Team boards SHALL describe a team in this capability's words, never as people "on the same address". `rankingsUrl` SHALL return `/progress` addresses ending in `#people`. Where other requirements of this capability name `/rankings`, they name `/progress` with the same parameters. No egg name SHALL appear in visible text, ARIA text or URLs.

#### Scenario: The boards work without script
- **WHEN** `/progress?view=teams&period=all` is requested with JavaScript disabled
- **THEN** the response is 200, the boards in `#people` are team boards for All time, and every control is a link or a GET form whose target is `/progress` with `#people`

#### Scenario: Unknown filters fall back
- **WHEN** `/progress?view=x&period=y&collection=Z<b>` is requested
- **THEN** the boards show People, This month and all collections, and the malformed value is not printed unescaped

#### Scenario: A team page links back to its board
- **WHEN** `/team/<id>` is rendered
- **THEN** every board link on it starts with `/progress?` or is `/progress#people`, never `/rankings`

### Requirement: Old address of Rankings
`GET /rankings` SHALL answer 301 to `/progress#people`, carrying `view`, `period`, `collection` and `find` when present, in that order, and dropping any other parameter, before `#people`. Its handler SHALL be registered before the session middleware and SHALL read and write nothing.

#### Scenario: A shared board link keeps its scope
- **WHEN** `/rankings?period=all&view=teams&utm=x` is requested
- **THEN** the response is 301 with `Location` `/progress?view=teams&period=all#people`

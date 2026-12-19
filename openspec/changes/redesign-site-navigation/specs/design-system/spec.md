## MODIFIED Requirements

### Requirement: Easter eggs stay in the source
Easter-egg names SHALL come from the project's easter-egg list, only where the list's meaning fits the thing named, with one meaning and one thing per name; a name keeps that meaning in every spelling (`kebab-case`, `camelCase`, `PascalCase`, `SCREAMING_CASE`). A name SHALL appear only in CSS, in HTML `class` attributes, in the names of internal components, functions, variables, types and test fixtures, in log-only error codes and in the `X-Twining` header of `/health`, and, outside the knowledge paths and the table's own file, only in the files that the easter-egg table in `test/design.test.ts` lists for it. The pull request that first uses a name SHALL add its row to that table.

No name SHALL appear in anything stored or exchanged (tables, columns, migrations, events and their fields, JSON fields, routes, query parameters, the status and error words of the API and `/desk/*`, exports, R2 keys, bindings, environment names, `src/agents/agents.txt` or anything else an agent reads), in a file name the documentation cites, in a test name that quotes a spec scenario, in a document, a legal text, an error a person must act on or a figure, or in page text, alt text, ARIA labels, page titles, emails, URLs, cookie names or cookie values. The theme values SHALL stay `light` and `dark`. The rule governs the names the project writes (identifiers, classes and copy); people's data, such as handles, and the text of transcribed documents are outside it and SHALL never be reworded to meet it. Real case names written by the registry or a document description, and their slugs, are outside it where invariant 11 lists them: their case page's address, links and data (P270), document descriptions (P317), and the `case` filter parameter of `/archive` and its filter links (`redesign-site-navigation` departure 8).

`GET /health` SHALL send the header `X-Twining: real-and-not-visionary`. The header carries no meaning, and the health body SHALL stay as it is.

#### Scenario: The rendered gallery carries no egg
- **WHEN** the text and the attribute values of the rendered gallery are searched for each name in the table, ignoring case, hyphens and underscores, excluding `class` attributes that are not on or inside `svg` and `figure` elements
- **THEN** none is found

#### Scenario: Rendered pages and their headers carry no egg
- **WHEN** staging renders `/`, `/roadmap`, `/docs`, `/about`, `/terms`, `/status`, `/benchmark`, one chart download `/benchmark/chart/<id>.svg`, `/progress`, `/take-part`, `/archive?case=<slug>` for a case whose name spells a name in the table, `/dashboard` for a signed-in person and a missing page, and answers `GET /health`
- **THEN** no page's text, attribute value other than `class`, or `class` on or inside an `svg` or `figure` element contains a name in the table, ignoring case, hyphens and underscores, except a real case name and its slug where invariant 11 allows them (P270, P317, and the `case` filter of `/archive`)
- **AND** no response header other than `X-Twining` on `/health` contains a name

#### Scenario: Health carries its extra header
- **WHEN** a client requests `GET /health` on staging
- **THEN** the response carries `X-Twining: real-and-not-visionary`
- **AND** the JSON body is `{ "ok": true, "environment": "staging" }` as before

#### Scenario: Eggs live only in the files the table lists
- **WHEN** the repository text and file paths outside `openspec/`, `docs/`, the knowledge-layer documents and `test/design.test.ts` are searched for each name in the table, ignoring case, hyphens and underscores
- **THEN** each name appears only in the files its row lists, and every other file is refused for it
- **AND** no name appears in the path of any file under `public/`
- **AND** each name appears in at least one of the files its row lists, `test/design.test.ts` not counting
- **AND** the footer's `.foot-grid` carries `setka` and the layout container keeps `.wrap`

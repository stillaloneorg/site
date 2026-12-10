## MODIFIED Requirements

### Requirement: Recommendation from measured scores only
The site SHALL recommend, per provider and per kind of work, the ranked benchmark row with the best measured score for that work, showing the model, its effort and the score; a kind or provider with no measured score SHALL show "Not measured yet", and a top-tier-only kind SHALL show "Not eligible" for providers without a listed model. Reading and third reading SHALL use the row's UAP-Bench v2 index; translation, arbitration and flag check have no v2 measure. It MUST NOT recommend from any figure that is not in `src/benchmark/data.json`.

#### Scenario: Reading for Anthropic
- **GIVEN** fixture rows Opus 5.5 (low) with index 82.4 and one complete run, Opus 5.5 (high) with 80.4, and Fable 5.2 (medium) with 81.0
- **WHEN** Agent setup renders the reading row from those rows
- **THEN** the reading cell for Anthropic reads "Opus 5.5 (low) · 82.4"

#### Scenario: A kind without a measure
- **WHEN** the table shows arbitration or translation
- **THEN** every provider's cell reads "Not measured yet"

#### Scenario: Flag check
- **WHEN** the table shows flag check
- **THEN** Anthropic's and OpenAI's cells read "Not measured yet" and the other providers' "Not eligible"

#### Scenario: Third reading for Google
- **WHEN** the table shows third reading
- **THEN** Google's cell reads "Not eligible"

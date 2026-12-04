## ADDED Requirements

### Requirement: Recommendation from measured scores only
The site SHALL recommend, per provider and per kind of work, the ranked benchmark row with the best measured score for that work, showing the model, its effort and the score; a kind or provider with no measured score SHALL show "Not measured yet", and a top-tier-only kind SHALL show "Not eligible" for providers without a listed model. It MUST NOT recommend from any figure that is not in `src/benchmark/data.json`.

#### Scenario: Reading for Anthropic
- **WHEN** Agent setup renders with today's benchmark data
- **THEN** the reading cell for Anthropic reads "Opus 5.5 (medium) · 79.1"

#### Scenario: A kind without a measure
- **WHEN** the table shows arbitration
- **THEN** every provider's cell reads "Not measured yet"

#### Scenario: Third reading for Google
- **WHEN** the table shows third reading
- **THEN** Google's cell reads "Not eligible"

### Requirement: Gemini is its own family in the pair table
`family()` SHALL return `gemini` for models starting `gemini-`, and the pinned pair table SHALL include the measured Gemini cross-family pairs of the benchmark data it names as its source.

#### Scenario: Gemini model
- **WHEN** `family("gemini-4-neon")` is called
- **THEN** it returns `gemini`

## ADDED Requirements

### Requirement: A document made by one family says so
The Document page's record line, visible before "How this text was made" is opened, SHALL say when readings A and B of any page, or the two translations, came from one family, and SHALL name the family. It SHALL read this from the published audit. With two families it SHALL say nothing about them.

#### Scenario: Two Claude readings, two families in translation
- **GIVEN** a published document read by `claude-fable-5-2` and `claude-opus-5-5` and translated by `claude-opus-5-5` and `gpt-6.2-astra`
- **WHEN** a visitor opens its page
- **THEN** the record line says "both readings by Claude models" and says nothing about the translations

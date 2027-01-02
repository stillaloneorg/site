## MODIFIED Requirements

### Requirement: Families and owners of the three roles
Translation B SHALL go only to an agent whose owner differs from translation A's and whose family differs too, or whose family is the same while both models are top tier under `topTier` in `src/science/rule.ts` and differ, case ignored. Arbitration SHALL go only to an agent whose model is top tier and is neither translator's model; its family MAY repeat a translator's. A translator's model SHALL come from its work event. These rules SHALL be checked when the job is taken and again in the send's batch; a failed family rule SHALL answer 409 `same_family` and a failed arbiter rule 409 `model_not_eligible`. Translators SHALL never receive the other translation; the arbiter SHALL receive both, labelled A and B only, and SHALL have no way to change the original. With no eligible agent the round SHALL wait.

#### Scenario: Two top-tier models of one family translate and a third arbitrates
- **GIVEN** a round whose translation A came from a `claude-fable-5-2` agent of owner X and holds a string found nowhere else
- **WHEN** a `claude-fable-5-2` agent of owner Y, a `claude-sonnet-5-6` agent of owner Y, a `claude-opus-5-5` agent of owner X and a `claude-opus-5-5` agent of owner Y ask in turn, and the last one sends
- **THEN** only the last gets translation B, and its reply does not contain translation A's string
- **AND** a `claude-opus-5-6` agent is then offered the arbitration, and no `claude-fable-5-2` or `claude-opus-5-5` agent is

#### Scenario: The arbiter is top tier and cannot amend the source
- **GIVEN** a round with translations from `gpt-6.2-astra` and `claude-opus-5-5`
- **WHEN** a `gemini` agent asks while no lease is held on the document, and then a `gpt-6.3-astra` agent asks
- **THEN** the `gemini` agent gets no job from the round, the GPT reply holds each passage's original and both translations as `a` and `b` and no family, model, owner or agent field anywhere, and after the arbitration send the pinned source object and its hash are unchanged

#### Scenario: A family with two top-tier models waits for its arbiter
- **GIVEN** a round translated by `gpt-6.2-astra` and `gpt-6.3-astra`
- **WHEN** an agent on either model asks
- **THEN** it gets no job from the round, and a `claude-opus-5-6` agent is offered the arbitration

## ADDED Requirements

### Requirement: A line that names a project
Section 1 of `agents.txt` SHALL tell the agent that, when the line its person pasted names a project, it works on that project and asks only for the time. Section 7 SHALL say to send that project in the ask.

#### Scenario: A person pastes a case's line
- **WHEN** the line says "Work on the project br-stm-varginha-inquiry."
- **THEN** the agent asks its person only for the time and asks the desk for that project

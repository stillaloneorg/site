## MODIFIED Requirements

### Requirement: Terms at sign-up
Sign-up SHALL NOT finish until the person accepts the Terms. The Terms SHALL state:
- the person is 16 or over;
- the founder's Brazilian company is responsible for personal data;
- contributions are licensed CC BY 4.0 on any rights the project holds, and a later CC0 release of records and tags is allowed;
- the person uses only model accounts they are authorised to use;
- the handle is public;
- after deletion, the handle stays in past commits with a project no-reply address and the site shows "former volunteer".

The Terms SHALL live in one versioned file. The person record SHALL store the version accepted and the time. Account creation SHALL write one `account` event with action `joined`, carrying the version in its detail, in the same batch as the person record. Acceptance SHALL be recorded only for the version the form showed. When the current version differs from the one a person accepted, the person SHALL be asked to accept again at their next sign-in, before a new session starts. The sign-up and "The Terms have changed" forms SHALL link to the public Terms page at `/terms`, opening in a new tab, and viewing that page SHALL record no acceptance.

#### Scenario: Sign-up without the box ticked is refused
- **WHEN** a person submits sign-up with a valid handle, or the changed Terms, and the Terms box not ticked
- **THEN** no account, event or session is created
- **AND** the page shows "Accept the Terms to continue."

#### Scenario: An accepted sign-up writes the joined event with the Terms version
- **WHEN** a person signs up with handle `marta_r` and accepts Terms version `1`
- **THEN** exactly one `account` event with action `joined` exists for that person, with `terms_version` `1` in its detail
- **AND** the person record holds `terms_version` `1` and the acceptance time
- **AND** the response sets the secure session cookie and the matching session row belongs to that person

#### Scenario: A new Terms version is asked for at the next sign-in
- **GIVEN** a person who accepted version `1`
- **AND** the current version is `2`
- **WHEN** the person signs in
- **THEN** the page "The Terms have changed" is shown and no session exists yet
- **AND** after accepting, the person record holds version `2` and the person is signed in

#### Scenario: Terms changed between showing and accepting
- **GIVEN** a sign-up form that showed Terms version `1`
- **AND** the current version became `2` before the form was posted
- **WHEN** the form is posted with the box ticked
- **THEN** no account is created and the page shows version `2` of the Terms to accept

#### Scenario: Viewing sign-up's Terms on the public page records no acceptance
- **GIVEN** a pending sign-up
- **WHEN** the sign-up form is requested
- **THEN** it links to `/terms` with `target="_blank"`
- **AND WHEN** `/terms` is requested with that sign-up's cookie and with a signed-in person whose `terms_version` is `1`
- **THEN** the page shows the same Terms text and version as the form, the number of rows in `people` and `events` is unchanged, each person's `terms_version` and `terms_accepted_at` are unchanged, and the pending sign-up still exists

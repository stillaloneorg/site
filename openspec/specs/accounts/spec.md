# accounts Specification

## Purpose
Each person has one account with a public handle, and accepts the current Terms when signing up.
## Requirements
### Requirement: Handle
A person SHALL choose a handle at sign-up. A handle SHALL be 3 to 20 characters of lowercase letters, digits and underscore. It SHALL be unique and fixed for public accounts. The operator’s one-time assignment of `stillalone` to the verified project account SHALL be the only exception. A handle once taken SHALL never be taken again, even after its account is deleted. Public sign-up SHALL refuse the reserved handles in design Open Question 4, including the project names `stillalone` and `still_alone`. A refused handle SHALL show why: the rule when the characters or length are wrong, and "That handle is not available." when it is taken, once used or reserved. The sign-up form SHALL NOT ask for a display name.

#### Scenario: A valid handle is accepted
- **WHEN** a person signing up chooses `marta_r` and accepts the Terms
- **THEN** the account is created with handle `marta_r`

#### Scenario: A handle with capitals or a hyphen is refused with the rule shown
- **WHEN** a person signing up chooses `Marta-R`
- **THEN** no account is created
- **AND** the field shows "Use 3 to 20 characters: lowercase letters, digits and underscore."

#### Scenario: A reserved word is refused
- **WHEN** a person signing up chooses a name on the reserved list, including `admin`, `stillalone`, `still_alone`, `api`, `agents`, `moderator` and `staff`
- **THEN** no account is created
- **AND** the field shows "That handle is not available."

#### Scenario: A handle held by a deleted account is refused
- **GIVEN** an account with handle `old_hand` that was later deleted, its handle blanked on the person record
- **WHEN** a new person signing up chooses `old_hand`
- **THEN** no account is created
- **AND** the field shows "That handle is not available."

#### Scenario: A concurrent sign-up claims the email or GitHub id first
- **GIVEN** a pending sign-up with an available handle
- **WHEN** sign-up is posted after another account has claimed its email or its GitHub id
- **THEN** the failed batch creates no person, handle, joined event or session
- **AND** an email conflict gives the same "Sign-up could not finish. Sign in again to continue." notice and return to sign-in as a stale sign-up
- **AND** a GitHub id conflict instead asks the person to sign in with GitHub again

### Requirement: Terms at sign-up
Sign-up SHALL NOT finish until the person accepts the Terms. The Terms SHALL state:
- the person is 16 or over;
- the founder's Brazilian company is responsible for personal data;
- contributions are licensed CC BY 4.0 on any rights the project holds, and a later CC0 release of records and tags is allowed;
- the person uses only model accounts they are authorised to use;
- the handle is public;
- after deletion, the handle stays in past commits with a project no-reply address and the site shows "former volunteer".

The Terms SHALL live in one versioned file. The person record SHALL store the version accepted and the time. Account creation SHALL write one `account` event with action `joined`, carrying the version in its detail, in the same batch as the person record. Acceptance SHALL be recorded only for the version the form showed. When the current version differs from the one a person accepted, the person SHALL be asked to accept again at their next sign-in, before a new session starts.

#### Scenario: Sign-up without the box ticked is refused
- **WHEN** a person submits sign-up with a valid handle and the Terms box not ticked
- **THEN** no account, event or session is created
- **AND** the page shows "Accept the Terms to create your account."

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


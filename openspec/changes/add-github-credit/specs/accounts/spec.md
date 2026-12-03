## ADDED Requirements

### Requirement: GitHub credit is the person's choice
A signed-in person who is not a project account SHALL find on the Dashboard a "GitHub credit" section with one button, which says in one sentence that turning it on shows publicly, and permanently, which GitHub account belongs to their handle. Turning it on SHALL start only from a same-origin POST, SHALL pass once through the existing GitHub OAuth app, and SHALL store the address `<id>+<login>@users.noreply.github.com` from GitHub's answer only when that GitHub account is the one linked to the person, or no account is linked to the person and no other live account holds it, in which case it SHALL also be linked. Any other outcome SHALL change nothing and show one fixed line. Turning it off SHALL clear the address at once. The choice SHALL be a setting on the person, not an event. No OAuth code, state, token, login or address SHALL appear in a log line or a URL.

#### Scenario: A person who signed in with GitHub turns credit on with one click
- **GIVEN** a signed-in person whose account is linked to GitHub id 583231, credit off
- **WHEN** they press "Credit my GitHub account" and the fake GitHub returns id 583231 and login `octo-cat` without an authorisation page
- **THEN** `people.github_credit` is `583231+octo-cat@users.noreply.github.com`
- **AND** the Dashboard shows the section On with `octo-cat` and the button "Stop crediting"
- **AND** no event is written and no log line contains the login or the address

#### Scenario: A person who signed in by email connects GitHub in the same step
- **GIVEN** a signed-in person with no linked GitHub id, and no live account linked to GitHub id 77
- **WHEN** they turn credit on and the fake GitHub returns id 77 and login `marta-r`
- **THEN** their `github_id` is 77 and `github_credit` is `77+marta-r@users.noreply.github.com`

#### Scenario: Another GitHub account changes nothing
- **GIVEN** a signed-in person linked to GitHub id 583231, and another live account linked to GitHub id 77
- **WHEN** the person turns credit on and GitHub returns id 77, and separately a person with no link turns it on and GitHub returns id 77
- **THEN** neither person's `github_id` nor `github_credit` changes
- **AND** the Dashboard shows "GitHub signed in as another account than the one linked to @<handle>. Nothing changed." and "That GitHub account belongs to another Still Alone account. Nothing changed." respectively

#### Scenario: Credit cannot be turned on without the person's POST
- **WHEN** a signed-in person follows a link to `/auth/github` and GitHub returns their linked id
- **THEN** the callback signs them in as today and `github_credit` stays null
- **AND** a `POST /account/github-credit` without the site's own Origin header answers 403

#### Scenario: Turning credit off clears the address only
- **GIVEN** a person with credit on
- **WHEN** they press "Stop crediting"
- **THEN** `github_credit` is null, `github_id` is unchanged, and the section shows Off

#### Scenario: A project account has no switch
- **WHEN** a project account opens the Dashboard and posts `on=1` to `/account/github-credit`
- **THEN** the page has no "GitHub credit" section and the POST answers 403

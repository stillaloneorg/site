## ADDED Requirements

### Requirement: GitHub credit is the person's choice
A signed-in person who is not a project account SHALL find on the Dashboard a "GitHub credit" section with one button, which says in one sentence that turning it on shows publicly, and permanently, which GitHub account belongs to their handle. Turning it on SHALL start only from a same-origin POST that records the person in the OAuth cookie, SHALL pass once through the existing GitHub OAuth app, and SHALL act only if the same person is signed in when GitHub returns. It SHALL store the address `<id>+<login>@users.noreply.github.com` from GitHub's answer only when that GitHub account is the one linked to the person, or when no account is linked to the person and no other account holds it, in which case it SHALL also link it; each write SHALL change exactly one row of that live, non-project person. Any other outcome SHALL change nothing and show one fixed line. Turning it off SHALL clear the address at once. Deleting an account SHALL clear it. The choice SHALL be a setting on the person, not an event. Apart from the `state` and `code` that GitHub's authorise and callback URLs carry, no code, state, token, login or address SHALL appear in a log line, a page or a redirect the site makes. The Terms SHALL say that commits made after the choice name the person's GitHub no-reply address.

#### Scenario: A person who signed in with GitHub turns credit on with one click
- **GIVEN** a signed-in person whose account is linked to GitHub id 583231, credit off
- **WHEN** they press "Credit my GitHub account" and the fake GitHub returns id 583231 and login `octo-cat` without an authorisation page
- **THEN** `people.github_credit` is `583231+octo-cat@users.noreply.github.com`
- **AND** the Dashboard shows the section On with `octo-cat`, the link "Fork the archive on GitHub" and the button "Stop crediting"
- **AND** no event is written and no log line contains the login or the address

#### Scenario: A person who signed in by email connects GitHub in the same step
- **GIVEN** a signed-in person with no linked GitHub id, whose Dashboard says that turning credit on also connects GitHub for signing in, and no account linked to GitHub id 77
- **WHEN** they turn credit on and the fake GitHub returns id 77 and login `marta-r`
- **THEN** their `github_id` is 77 and `github_credit` is `77+marta-r@users.noreply.github.com`

#### Scenario: Another GitHub account changes nothing
- **GIVEN** a signed-in person linked to GitHub id 583231, and another live account linked to GitHub id 77
- **WHEN** the person turns credit on and GitHub returns id 77, and separately a person with no link turns it on and GitHub returns id 77
- **THEN** neither person's `github_id` nor `github_credit` changes
- **AND** the Dashboard shows "GitHub signed in as another account than the one linked to @<handle>. Nothing changed." and "That GitHub account belongs to another Still Alone account. Nothing changed." respectively

#### Scenario: A link or a foreign POST cannot turn credit on
- **WHEN** a signed-in person follows a link to `/auth/github` and GitHub returns their linked id, and separately a `POST /account/github-credit` arrives without the site's own Origin header
- **THEN** the first signs them in as today with `github_credit` still null, and the second answers 403

#### Scenario: A credit flow returning to another person or a signed-out browser changes nothing
- **WHEN** person A posts `on=1`, signs out, person B signs in in the same browser, and GitHub returns; and in another browser a credit flow returns after its person signed out
- **THEN** the first exchanges no code, changes neither account and shows "GitHub credit could not be turned on. Try again."
- **AND** the second redirects to `/sign-in?next=/dashboard` and changes nothing

#### Scenario: A cancelled or failed GitHub step changes nothing
- **WHEN** GitHub returns `error=access_denied` to a credit flow, and in another flow the fake GitHub fails the code exchange
- **THEN** no person changes, no sign-in or sign-up starts, and the Dashboard shows "GitHub credit was not turned on." and "GitHub credit could not be turned on. Try again." respectively

#### Scenario: Turning credit off clears the address only
- **GIVEN** a person with credit on
- **WHEN** they press "Stop crediting"
- **THEN** `github_credit` is null, `github_id` is unchanged, and the section shows Off

#### Scenario: A project account has no switch and a deleted account keeps no address
- **WHEN** a project account opens the Dashboard and posts `on=1` to `/account/github-credit`, and a person with credit on deletes their account
- **THEN** the project account's page has no "GitHub credit" section and its POST answers 403
- **AND** the deleted person's `github_id` and `github_credit` are null

#### Scenario: The Terms name the choice
- **WHEN** a person reads the Terms
- **THEN** they say that commits made after choosing GitHub credit carry the person's GitHub no-reply address with their handle, publicly and permanently, and that turning it off changes only later commits

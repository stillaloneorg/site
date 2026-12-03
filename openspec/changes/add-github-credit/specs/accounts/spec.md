## ADDED Requirements

### Requirement: GitHub credit is the person's choice
A signed-in person who is not a project account SHALL find on the Dashboard a "GitHub credit" section with one button, which says in one sentence that turning it on puts the person's GitHub account on the documents they help with, publicly and permanently. On the Dashboard, turning it on SHALL start only from a same-origin POST that records the person in the OAuth cookie, SHALL pass once through the existing GitHub OAuth app, and SHALL act only if the same person is signed in when GitHub returns. It SHALL store the address `<id>+<login>@users.noreply.github.com` from GitHub's answer only when that GitHub account is the one linked to the person, or when no account is linked to the person and no other account holds it, in which case it SHALL also link it; each write SHALL change exactly one row of that live, non-project person. Any other outcome SHALL change nothing and show one fixed line. The only other way credit turns on is the sign-up box of the next requirement. Turning it off SHALL clear the address at once. Deleting an account SHALL clear it. The choice SHALL be a setting on the person, not an event. Apart from the `state` and `code` that GitHub's authorise and callback URLs carry, no code, state or token SHALL appear in a log line, a page or a redirect the site makes; the login and the address SHALL appear in no log line or redirect, and in no page except the person's own Dashboard and GitHub sign-up page, which show the login. The Terms SHALL say that commits made after the choice name the person's GitHub account, publicly and permanently, and that turning it off changes only later commits; the Terms' and the Privacy text's deletion lines SHALL name the GitHub account for commits made while credit was on; `TERMS_VERSION` SHALL be `"2"`.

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
- **WHEN** a person reads `/terms`
- **THEN** the Terms, version 2, say that commits made after choosing GitHub credit name the person's GitHub account with their handle, publicly and permanently, and that turning it off changes only later commits
- **AND** the Terms' deletion line and the Privacy text's deletion sentence both say that past commits keep the handle with a project address, or with the person's GitHub account on commits made while GitHub credit was on
- **AND** a person who accepted version 1 sees "The Terms have changed" at their next sign-in

### Requirement: GitHub sign-up offers credit in one unticked box
A person signing up with GitHub for a new account SHALL see on the sign-up page, after the handle field and before the Terms, one checkbox for GitHub credit that names the GitHub login it would credit and is not ticked when the page first renders; a re-render after a taken or invalid handle, Terms not accepted or a stale Terms version SHALL keep what the person submitted, and the re-render for a form from another sign-in SHALL show it unticked. Only when the box is ticked SHALL the new account be created with `github_credit` set to the address built from GitHub's answer at that sign-up's callback, in the same INSERT that creates the person; unticked, `github_credit` SHALL be null. The box SHALL NOT appear on an email sign-up or on the "The Terms have changed" page, and a posted `github_credit` there SHALL be ignored. Ticking it SHALL make no GitHub call and write no event.

#### Scenario: The GitHub sign-up page offers credit unticked
- **GIVEN** the fake GitHub returns id 583231, login `octo-cat` and a verified address that no account holds
- **WHEN** the person reaches `/sign-up`
- **THEN** the page has one checkbox named `github_credit`, without `checked`, between the handle field and the Terms
- **AND** its label names `octo-cat` and its note has the link "Fork the archive on GitHub"

#### Scenario: Ticked, credit starts with the account
- **GIVEN** that GitHub sign-up
- **WHEN** the person submits a free handle, accepts the Terms and ticks the box
- **THEN** the new person has `github_id` 583231 and `github_credit` `583231+octo-cat@users.noreply.github.com`
- **AND** the `joined` event's detail is `{"terms_version":"2"}`, no other event is written, and the fake GitHub received no call after the callback
- **AND** the Dashboard shows the GitHub credit section On

#### Scenario: Unticked, credit stays off
- **GIVEN** that GitHub sign-up
- **WHEN** the person submits a free handle and accepts the Terms without ticking the box
- **THEN** the new person has `github_id` 583231 and `github_credit` null, and the Dashboard shows the section Off

#### Scenario: A re-render keeps the person's own choice
- **GIVEN** that GitHub sign-up
- **WHEN** the person ticks the box and submits a handle that is taken; separately submits without ticking it and without accepting the Terms; and separately ticks it and posts an `email` that is not the pending sign-up's
- **THEN** the first re-rendered page has the box ticked, the second has it unticked, and the third ("This form was for another sign-in") has it unticked

#### Scenario: Email sign-up and changed Terms show no box
- **GIVEN** a person signing up by email link, and an existing account linked to GitHub id 77 whose Terms version is 1
- **WHEN** each reaches `/sign-up` and posts the form with `github_credit=on`
- **THEN** neither page has a `github_credit` checkbox
- **AND** the email account is created with `github_credit` null and the existing account's `github_credit` is unchanged

### Requirement: Every place that offers credit names the fork step
The Dashboard section SHALL show Off while `github_credit` is null or does not match the address pattern, and On otherwise. While On it SHALL show the credited login, a link "Fork the archive on GitHub" to `https://github.com/stillaloneorg/<archive>/fork` for the environment's archive, and "Stop crediting", whatever the person has done on GitHub, since the site makes no GitHub call to check. The sign-up box's note, one paragraph on Agent setup and a "Credit on GitHub" section on Docs SHALL name the same step, and the Off words SHALL say that one click on GitHub follows; Agent setup and Docs SHALL link to `/dashboard#github-credit`, and Docs SHALL also link to the fork page. The words of each place SHALL be the ones the owner chose (P140), and none of them SHALL contain an exclamation mark, "co-author", "trailer" or "no-reply".

#### Scenario: The On state names the one step left
- **GIVEN** a person with credit on, on staging
- **WHEN** they fetch `/dashboard`
- **THEN** the section `github-credit` shows their login, the link "Fork the archive on GitHub" to `https://github.com/stillaloneorg/archive-staging/fork` and the button "Stop crediting"
- **AND** the fake GitHub received no call

#### Scenario: The Off state says a step on GitHub follows
- **GIVEN** a person linked to GitHub with credit off
- **WHEN** they fetch `/dashboard`
- **THEN** the section shows "Unidentified? You don't have to be. Turn this on and the documents you help with carry your GitHub account, publicly and for good. After that, GitHub needs one click from you before it shows on your profile." and the button "Credit my GitHub account"

#### Scenario: Docs and Agent setup lead to the switch
- **WHEN** anyone fetches `/docs`, and a signed-in person fetches `/agent-setup`
- **THEN** Docs lists "Credit on GitHub" in its contents, and that section links to `/dashboard#github-credit` and to the environment's fork page
- **AND** Agent setup has one paragraph linking to `/dashboard#github-credit`

#### Scenario: The words carry no jargon
- **WHEN** the text of the sign-up box, the Dashboard section in both states, the Agent setup paragraph and the Docs section is read
- **THEN** none contains "!", "co-author", "trailer" or "no-reply"

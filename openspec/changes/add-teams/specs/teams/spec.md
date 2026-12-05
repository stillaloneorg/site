## ADDED Requirements

### Requirement: Team membership timing
A person SHALL belong to at most one effective team at any instant, computed at the request time from `people.team`, `team_next` and `team_next_from`. A join SHALL take effect at once when the person has no effective team, no booking, and has not left or been removed from a team in the current UTC month; a switch, or a join to another team after leaving or being removed in the current UTC month, SHALL be booked for 00:00 UTC on the first day of the next month. Returning to the team the person left this month SHALL take effect at once. Every rule SHALL be checked inside the write's own batch against the database at commit, with the request's time, for live accounts only and against the state the form was drawn from, so a stale page, a second tab, a deletion or a concurrent write cannot break it, and a retried request with the same form intent SHALL return the first result without repeating the change. Each change SHALL append one `account` event naming the actor, the team, any other person affected and the instant the change takes effect, and no name, description, invite token or email.

#### Scenario: First join, leave, and join elsewhere
- **GIVEN** a person with no team who has not left a team this month
- **WHEN** they join team A on 10 December, leave it on 12 December, and join team B on 14 December
- **THEN** they are in A from 10 December, in no team from 12 December, and booked for B from 00:00 UTC on 1 January
- **AND** a person removed from A on 12 December who joins B on 14 December is booked the same way
- **AND** an award accepted on 13 December carries no team, and one accepted at 00:00:30 UTC on 1 January carries team B

#### Scenario: Switch is booked and effective at midnight
- **GIVEN** a member of team A who switches to team B on 20 December
- **WHEN** the team page of B is read at 00:00:10 UTC on 1 January
- **THEN** the person is listed on B and not on A
- **AND** no scheduled job changes the person's row; their next team write after 00:10 UTC copies B into `people.team` and clears the booking once
- **AND** an award whose request time is 23:59:59 UTC on 31 December and which commits after midnight is credited to A

#### Scenario: Concurrent or replayed writes keep the rule
- **WHEN** two tabs of the same person, both showing no team, submit joins to teams A and B at the same moment
- **THEN** one join takes effect and the other is refused with a sentence saying why
- **AND** resubmitting the accepted form returns the same result and appends no second event

### Requirement: Founding and managing a team
A signed-in person with no effective team, no booking and no departure from a team this month SHALL be able to create a team with a name (2 to 30 characters after trimming, any script), an optional one-line description (up to 100 characters) and a choice of who can join (anyone, or by invite link only), and SHALL become its founder and first member at once and see the founder view. Two teams SHALL NOT have names equal after NFKC normalisation, lower-casing and collapsing spaces, closed teams included, and a name matching a reserved handle once spaces, `-` and `_` are removed SHALL be refused. The team id SHALL be fixed at creation and survive renames. Only the founder SHALL be able to edit the name, description and who can join, see and reset the invite link, remove a member, make another member founder, and close the team. A founder SHALL NOT be able to switch or leave while another person is an effective member; a team SHALL be closable only when the founder is its only effective member, and the founder view SHALL show the close control disabled with its reason otherwise; closing SHALL clear the invite link and every booking into the team not yet due, and the founder SHALL leave it. A closed team SHALL accept no joins and keep its page and past points.

#### Scenario: A retried create makes one team
- **WHEN** a person submits "Create team" for "Southern Cross" twice with the same form intent
- **THEN** one team exists with id `southern-cross`, the person is its founder and member, and the page shows the founder view with the invite link

#### Scenario: Names stay unique
- **WHEN** two people submit "Night Shift" and "night  shift" at the same moment
- **THEN** one team is created and the other person reads "That name is taken."
- **AND** a later team named "Still Alone" is refused

#### Scenario: Founder departure
- **GIVEN** a founder with two other members
- **WHEN** the founder opens the Team tab
- **THEN** "Switch team", "Leave team" and "Close the team" are not offered, and the page reads "Pass the founder role or remove the other members first."
- **AND** after the founder makes another member founder, they may leave or switch

### Requirement: Public team page
The site SHALL serve `GET /team/<id>` to anyone: the name, the description, the founding date when known, a closed team's line, the action open to this visitor, This month and All time points and Overall place out of the number of ranked teams, the season and the observation time, a link to the Teams board of the same period, and the current members (handle, role, and points earned for this team this month), at most 200 then "and more members". Every team figure SHALL come from row 19's kept board rows and lookup, never from a sum of current members. A failed board read SHALL show "Not available right now" with no zero; a successful read with no awards SHALL show 0 and "No place yet", and "No points yet" when both periods are zero. "No current members" SHALL appear only after a successful empty roster read. An unknown id SHALL answer the site's 404 page. The page SHALL show no email, language, accuracy, booking or join date, list no deleted account, list project accounts without points, load no page script, and take colours only from tokens.

#### Scenario: A team with no awards at launch
- **GIVEN** an empty ledger and a team with its founder only
- **WHEN** `/team/<id>` is requested
- **THEN** the page shows the founder, 0 points and "No place yet" for both periods and "No points yet"
- **AND** with the board read failing, the same page shows "Not available right now" for points and places and no 0

#### Scenario: Credit stays after moves
- **GIVEN** a member of team A with 30 points accepted in November who switched to team B for December and was then deleted
- **WHEN** team A's page is read in December
- **THEN** All time for A still includes the 30 points and the person is not listed
- **AND** the figures equal row 19's Teams boards at the same observation time

### Requirement: Invite links
Each team that is not closed and has a founder SHALL have an invite link `/join/<token>` that the founder can see and reset. `GET /join/<token>` SHALL keep the token in a short-lived HTTP-only cookie and redirect to `/join`, sending `Referrer-Policy: no-referrer` and `X-Robots-Tag: noindex, nofollow` in every environment. `GET /join` SHALL write nothing and SHALL say what joining would do for this visitor: sign in first, join now, join or switch on the first of next month, already a member, a booking already made, a founder who must hand over first, or a link that no longer works (reset, or the team closed). A signed-out visitor SHALL return to the same landing after either sign-in without the token appearing in any sign-in address or stored return value. Joining SHALL happen only on `POST /join`, which SHALL re-check the cookie's token inside the write. No page holding a join or team form SHALL send `Referrer-Policy: no-referrer`, so the browser's `Origin` reaches the same-origin check.

#### Scenario: Signed out, then back
- **WHEN** a signed-out visitor opens a valid invite link and signs in from it by email link or GitHub
- **THEN** they return to the same invite landing and see "Join <team>" with when it takes effect, and nothing was written before they press it
- **AND** no sign-in link, `next` value or GitHub sign-in state contains the token

#### Scenario: Reset and closed links
- **WHEN** the founder resets the link and someone posts the old form
- **THEN** the join is refused and the old link reads "This invite link no longer works."
- **AND** a closed team's old link reads the same

### Requirement: Team tab
`GET /account/team` SHALL require a signed-in person and show the no-team, member or founder view from the person's effective team and the team's founder, with the mockup's three rule lines, a team search over teams not closed (at most 20 results), up to five teams to join (most points this month on the Teams Overall board, then the newest open teams), the booking strip with Cancel while a move is booked, and the top five teams this month with "and N more teams". The content SHALL be marked private for session recording. Every control SHALL be a link, a GET form or a POST form bound to the session and the site's origin; a cross-origin or signed-out POST SHALL change nothing.

#### Scenario: Clean launch
- **WHEN** a new person opens the Team tab with no teams in the database
- **THEN** it reads "You have no team.", offers Create and an empty search, lists no team and shows no sample figure

#### Scenario: Private controls are refused
- **WHEN** a member who is not the founder posts "Remove", or a page on another origin posts "Leave"
- **THEN** nothing changes and no event is written

### Requirement: Asking to join an invite-only team
A signed-in person SHALL be able to ask to join a team that is not closed, is open by invite link only and has a founder, with one button, when they could join or switch to it under the timing rule apart from the invite, and SHALL be able to cancel the request. The confirmation SHALL say in one sentence that the founder accepts or declines and that the answer appears on the Dashboard, and when an accepted request would take effect. A person SHALL hold at most one open request per team and at most three open requests, and SHALL NOT ask a team that declined them again before 00:00 UTC on the first of the next month. Only the team's founder SHALL be able to accept or decline, with one button each, from a list of live askers on the founder view ("No one is waiting." when empty). An accepted request SHALL make exactly the change a join by the asker at the moment of acceptance would make under "Team membership timing", including a booking for the first of next month. A person's open requests SHALL be withdrawn when they create, join or book any team or their account is deleted, and a team's open requests SHALL end when it closes or its founder opens it to anyone; each of these SHALL happen in the batch of the write that causes it. Ask, cancel, accept and decline SHALL each be one write with the guards of every other team write and SHALL append one `account` event (`team_asked`, `team_ask_cancelled`, `team_ask_accepted`, `team_ask_declined`); no event SHALL be changed. The asker's Dashboard SHALL list each answer given in the last 30 days as the entry "A team request answered" of the Dashboard's Notices slot, dated at the answer and linking to the team page, through one indexed read outside the Dashboard's own batch, and a failed read SHALL show "Not available right now" in its place. A team with no founder SHALL show no join or ask control.

#### Scenario: Ask, cancel and accept at once
- **GIVEN** a person with no team who has not left a team this month, and an invite-only team X
- **WHEN** they press "Ask to join" on X's page
- **THEN** the page reads "You asked to join X. Its founder accepts or declines; the answer appears on your Dashboard." and "If they accept, you join at once."
- **AND** X's founder sees them under "Asked to join" with Accept and Decline, and after Cancel request the founder's list reads "No one is waiting."
- **AND** after they ask again and the founder presses Accept, they are a member of X at once, and their Dashboard lists "X accepted your request." linking to `/team/x`

#### Scenario: An accepted switch waits for the first of next month
- **GIVEN** a member of team Y who asked to join invite-only team X
- **WHEN** X's founder accepts on 20 December
- **THEN** the person is booked for X from 00:00 UTC on 1 January and stays in Y until then
- **AND** the founder reads "Accepted @a. They join X on 1 January 2027 (00:00 UTC), as anyone changing team mid-month does."
- **AND** the person's Dashboard reads "X accepted your request. You join it on 1 January 2027 (00:00 UTC)." and their Team tab shows "Moving to X on 1 January 2027 (00:00 UTC) · Cancel"
- **AND** the event `team_ask_accepted` names the founder, X, the asker and the instant 00:00 UTC on 1 January

#### Scenario: Limits stop flooding
- **WHEN** a person with three open requests asks a fourth team, or asks a team that declined them this month
- **THEN** nothing changes, no event is written, and the page says why in one sentence ("You have asked three teams. Cancel a request to ask another." or "You can ask again from 1 January 2027.")
- **AND** submitting the same ask form twice leaves one open request and one event

#### Scenario: Requests end with the team or with another join
- **GIVEN** a person with open requests to invite-only teams X and Z
- **WHEN** X's founder opens X to anyone, and then the person joins team W with one button
- **THEN** their Dashboard lists "X is now open to everyone. Join it from its page.", and their request to Z is gone from Z's founder's list
- **AND** when a founder closes a team with open requests, each asker's Dashboard lists "<team> closed, so your request ended."
- **AND** when an asker's account is deleted, their requests leave every founder's list and a later Accept of theirs changes nothing

#### Scenario: Only the founder answers
- **WHEN** a member who is not the founder, a signed-out visitor or a page on another origin posts Accept or Decline
- **THEN** nothing changes and no event is written

#### Scenario: No answer yet
- **WHEN** a person with no answered request opens the Dashboard
- **THEN** the team request read adds no entry, and with no other producer the panel still reads "No notices yet"

### Requirement: Team links and deletion
Team names on the Rankings Teams boards SHALL link to `/team/<id>`, and the Teams view's empty line SHALL read "No team has accepted work yet." followed by a "Create or join a team" link to `/account/team`, so the Team tab is reachable from the menu at a clean launch. Deleting an account SHALL be refused while the person founds a team that is not closed and has another effective member; otherwise it SHALL clear the person's team, booking, join date and last departure and delete their requests to join in the same batch, close a team whose only member was its founder, and leave every award's team unchanged.

#### Scenario: Deleting a sole founder
- **GIVEN** a founder who is the only member of a team with past awards
- **WHEN** the account is deleted
- **THEN** the team is closed, its page keeps its past points, and the deleted person is not listed

#### Scenario: Restore keeps teams and moves
- **WHEN** the nightly export of a database with teams, a booked move, team awards, and an open and an answered request to join is restored into an empty database
- **THEN** the team pages, the booking, the Teams boards, the founder's waiting list and the asker's notice read the same as before

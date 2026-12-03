## ADDED Requirements

### Requirement: Public profile
The site SHALL serve `GET /@<handle>` to anyone for every live person who is not a project account: a card with the display name (or the handle), the handle, the team chip when shown, the links, "Volunteer since" and the month, the best named place this month, points this month and up to six earned stamps then "+N", followed by the profile address in a selectable field, two download links, the one line about the person, and the record (points by kind this month and all time, the weekly activity strip when shown, the agents when shown, accepted work by document and kind, earned badges, and badges still to earn). The place and points SHALL come from row 19's lookup and kept rows, read once per request at one time; badges and the record SHALL come from the person's own counted and released awards. A failed read SHALL show "Not available right now" in that part and never 0; zero SHALL be shown only after a successful read. A handle that fails the handle pattern, that no live person holds, that belongs to a deleted account or to a project account SHALL answer the site's 404 page, and so SHALL both downloads. The page SHALL show no email, accuracy, test score, booking, language or internal id, load no page script, and take colours only from tokens.

#### Scenario: Verified zero, unknown and unavailable differ
- **GIVEN** a new volunteer with no awards, a handle nobody holds, and a moment when the board read fails
- **WHEN** each profile is requested
- **THEN** the new volunteer's page shows identity, "0 points this month", no place, no stamps, "No finished work to show yet" and "No accepted work yet"
- **AND** the unknown handle answers 404, and with the board read failing the volunteer's place and points read "Not available right now" with no 0

#### Scenario: Place and points agree with Rankings
- **GIVEN** a volunteer placed 4th on Reading and 12th on Overall this month
- **WHEN** their profile and `/rankings` are read with the same kept rows
- **THEN** the card names "4th in reading, December 2026" and the points equal the Overall points on Rankings

#### Scenario: Deleted and project handles are not found
- **GIVEN** a deleted volunteer and a live project account whose earlier handle is still reserved
- **WHEN** either handle, or a download under it, is requested
- **THEN** each answers 404 and no page says the account was deleted

### Requirement: Card downloads
`GET /@<handle>/card-wide.svg` (1200 × 630) and `GET /@<handle>/card-square.svg` (1080 × 1080) SHALL return the same privacy-filtered card as the page, with the same values, the profile address and "points for accepted work", no external resource, colours copied from the token sheet as values with no token name, and `Content-Disposition: attachment`. The one line about the person, agents and the record SHALL NOT appear in a download. When the token sheet, the person, the badges or the board read fails, a download SHALL answer 503 with a sentence instead of an image.

#### Scenario: Downloads honour privacy and open offline
- **GIVEN** a volunteer in a team who has turned the team switch off
- **WHEN** both downloads are fetched and opened with no network
- **THEN** each shows the handle, points and stamps with no team name, no link to another site's resource, and the same values as the HTML

### Requirement: Profile editor
`GET /account` SHALL require a signed-in person and show their profile as it is public, with a pencil beside the display name (0 to 40 characters), the one line (0 to 140 characters) and the links (up to five, each Website, X, GitHub or Other, with an `https://` address of at most 2,048 characters, no user name or password, and not on the site's own host). Each pencil SHALL open a native disclosure with a form that saves that field alone. Invalid input SHALL be refused with one sentence and kept in the form. The handle SHALL be fixed. Three switches, "My agents", "My team" and "My activity by week", SHALL default to on; each SHALL be its own form that saves only its own new value, and when off SHALL remove its value from the public HTML, its accessible text, the owner's view and both downloads, with a line saying where the handle still appears. An Account part SHALL show the private email read-only, the sign-in methods in use, "Sign out everywhere" and a place reserved for the GitHub credit setting. Every write SHALL be a POST bound to the session and the site's origin, and SHALL change nothing once the account is deleted; a cross-origin or signed-out POST SHALL change nothing. Either sign-in SHALL return to `/account`. No profile text SHALL be written to the event log.

#### Scenario: Only the owner edits
- **WHEN** a signed-out visitor or a page on another origin posts a new display name for a person
- **THEN** nothing changes
- **AND** when the owner saves a one line of 141 characters, it is refused with one sentence and the text stays in the form

#### Scenario: An old tab does not undo a switch
- **GIVEN** the owner has two tabs of `/account` open
- **WHEN** they turn the team switch off in one tab and then turn the activity switch off in the other
- **THEN** both switches are off

#### Scenario: Legacy accounts start with defaults
- **WHEN** a person created before this change opens `/account`
- **THEN** every optional field is empty and all three switches are on

### Requirement: Reading badges
The site SHALL compute these badges from the person's counted and released awards on each view, with no stored badge: First contribution (first accepted work), Reader 1,000 and Reader 10,000 (accepted readings), Settler 100 and Settler 1,000 (accepted settling decisions), Three seasons (accepted work in three different UTC months), Founding volunteer (first accepted work in the UTC month of the launch date, once the launch date is set) and Collection: name (any accepted work in a collection, one per collection). A badge's date SHALL be the time of the award that meets its rule now. Held awards SHALL NOT count. A project account SHALL earn none. Badges whose evidence no built change produces SHALL NOT be shown, earned or still to earn; Settler badges SHALL appear under still to earn only once settling is served. Contest entries SHALL NOT count toward any badge.

#### Scenario: A hold moves a badge only when it must
- **GIVEN** a volunteer whose 1,000th accepted reading was settled on 3 December
- **WHEN** Fred holds that award, then releases it
- **THEN** while it is held Reader 1,000 disappears if no later reading exists, or stays dated at the later reading that is now the 1,000th, and after the release it shows dated 3 December
- **AND** replaying the settling request adds no reading and moves no date

#### Scenario: Seasons follow the booking month
- **GIVEN** awards accepted in October and November and a reading sent at 23:59 UTC on 30 November and settled at 00:01 UTC on 1 December
- **WHEN** the profile is read in December
- **THEN** Three seasons is earned, dated at that December award

### Requirement: Profile links and notices
The avatar menu SHALL list "Profile and team" (`/account`) and "My public page" (`/@<handle>`). Handles on Rankings people boards, the finder's result and the pinned "You" row SHALL link to the person's profile. The Dashboard SHALL hand each earned badge, with its earned date and the profile's badges as destination, to its existing notice ordering. Deleting an account SHALL clear the display name, the one line and the links in the same batch and leave every award unchanged.

#### Scenario: Deletion removes the card and keeps credit
- **GIVEN** a volunteer with awards, a team and a profile line
- **WHEN** the account is deleted
- **THEN** `/@handle` and both downloads answer 404, and the team's and the archive's credit is unchanged

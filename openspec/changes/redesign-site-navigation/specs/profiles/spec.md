## MODIFIED Requirements

### Requirement: Profile links and notices
The avatar menu SHALL list "Profile and team" (`/account`) and SHALL NOT list "My public page"; the public page is reached from `/account`. Handles on Progress's people boards, the finder's result and the pinned "You" row SHALL link to the person's profile. The profile's breadcrumb SHALL start at "Progress" (`/progress#people`), and the card's "See on Progress" SHALL link the board address `rankingsUrl` returns. The Dashboard SHALL hand each earned badge, with its earned date and the profile's badges as destination, to its existing notice ordering. Deleting an account SHALL clear the display name, the one line and the links in the same batch and leave every award unchanged. Where requirements of this capability name `/rankings` or Rankings, they name `/progress` and its boards.

#### Scenario: Deletion removes the card and keeps credit
- **GIVEN** a volunteer with awards, a team and a profile line
- **WHEN** the account is deleted
- **THEN** `/@handle` and both downloads answer 404, and the team's and the archive's credit is unchanged

#### Scenario: Profile links point at Progress
- **GIVEN** a volunteer placed on this month's board
- **WHEN** their profile, its card download and the profile editor are rendered
- **THEN** the breadcrumb links `/progress#people`, the card reads "See on Progress" and links a `/progress?` address ending in `#people`, the editor names Progress, and none names `/rankings` or Rankings

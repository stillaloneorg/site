# project-registry Specification

## Purpose
The project registry: one validated file per project, changed only by Fred's merge and mirrored by the site every minute.
## Requirements
### Requirement: Each project has one validated file
Each collection or science project SHALL have one file `projects/<id>.yaml` in the environment's `index` repository (`index` for production, `index-staging` for staging). The file SHALL hold exactly these fields: `id` (equal to the file name), `kind` (`collection`, `checking` or `contest`), `title`, `holder`, `language`, `translation`, `unit`, `state`, `gate` (`criteria` and `thresholds`), `test_set` (`sha256` and `size` only), and optionally `credit` (the wording the holder asked for, shown on the collection, file and document pages with its `https` address as a link), `unit_total`, `holder_units` and `famous_cases`; a `contest` SHALL also hold `kit` with its `sha256`. A validator SHALL refuse a file with a missing required field, a field not in this list at any level or a malformed value. `test_set.size` SHALL be an integer of 0 or more; `test_set.sha256` SHALL be `null` when the size is 0 and 64 lowercase hexadecimal characters otherwise; a kit's `sha256` SHALL be 64 lowercase hexadecimal characters. The validator SHALL refuse a state change other than a new file in `draft`, `draft` to `approved`, `approved` to `open`, `open` to `paused` and `paused` to `open`, and SHALL refuse the deletion of a project file. A threshold the planning files give no number for SHALL be left `null`.

#### Scenario: A valid collection file passes
- **GIVEN** a new file `projects/br-an.yaml` with every required field and `state: draft`
- **WHEN** the validator checks it with no previous version
- **THEN** it passes

#### Scenario: A jump from draft to open fails
- **GIVEN** an accepted version of a project in `draft`
- **WHEN** the validator checks a new version with `state: open`
- **THEN** it refuses the file and names the transition

#### Scenario: A file with an answers field fails
- **GIVEN** an otherwise valid project file with an `answers` field under `test_set`
- **WHEN** the validator checks it
- **THEN** it refuses the file and names the unknown field

### Requirement: Only Fred's merge changes the registry
The site SHALL apply a change under `projects/` only from a first-parent commit on `main` that is the merge commit of a pull request into `main` of that same repository, merged by the GitHub account whose numeric id is `2853530` (Fred's account). After verifying the merge, the site SHALL first skip a file whose blob at the commit equals the last accepted blob (including absence), without a mirror write or registry event. For each other changed file, the site SHALL require that the file's content before that merge equals the content the site last accepted, so a later merge by Fred never applies an earlier change made by anyone else. A successful approval lookup with no matching pull request, a null `merged_by` or a malformed body SHALL be recorded as a refusal for each affected path. A transport failure or non-2xx approval response SHALL fail the run and leave the cursor at the preceding commit for retry. The sync SHALL advance the cursor with any recorded refusals and continue. A commit pushed without a pull request, a merge by any other account, and a file that fails either rule SHALL change nothing in the mirror and SHALL be recorded as one registry event with action `refused`, the path and the reason. A check SHALL run the validator on every pull request to `main` in both `index` repositories.

#### Scenario: Fred's merge changes the state
- **GIVEN** the mirror holds `br-an` as `draft`
- **WHEN** the sync reads a pull request merged by Fred that sets `state: approved`
- **THEN** the mirror holds `br-an` as `approved`

#### Scenario: A change by another account is ignored and recorded
- **GIVEN** the mirror holds `br-an` as `approved`
- **WHEN** the sync reads a commit that sets `state: open`, pushed without a pull request, merged by another account, or merged by Fred into another base branch
- **THEN** the mirror still holds `approved`
- **AND** one registry event with action `refused` and reason `not_approver` names that commit and path

#### Scenario: A later merge by Fred does not carry an earlier unapproved change
- **GIVEN** an accepted `br-an` in `approved`, then a commit by another account that sets `state: open`
- **WHEN** the sync reads a later pull request merged by Fred that changes only the title of `br-an`
- **THEN** the mirror still holds `approved` and the old title
- **AND** one registry event with action `refused` and reason `base_changed` names Fred's commit

#### Scenario: Restoring the accepted blob clears a divergent base
- **GIVEN** the last accepted `br-an` is open and a refused edit has changed its title on `main`
- **WHEN** Fred merges a pause on that base
- **THEN** the sync records `base_changed` and keeps the project open
- **WHEN** Fred merges the exact last accepted file
- **THEN** the sync advances the cursor without writing the mirror, accepted blob or an E11 event, even though the first parent's blob differs
- **WHEN** Fred merges the pause again on the restored base
- **THEN** the sync applies the pause and records one state change

#### Scenario: An unverifiable merge does not block a later pause
- **GIVEN** GitHub returns a null `merged_by` or malformed approval data in a 2xx response for a changed project file
- **WHEN** the sync processes that commit and then Fred's valid pause of another open project
- **THEN** one E11 `refused` with reason `not_approver` names the first commit and path, and its mirror row stays unchanged
- **AND** the second project is paused, the cursor reaches the pause and R8 records success

#### Scenario: The pull request check fails an invalid file
- **WHEN** a pull request to `index-staging` adds a project file with an unknown field
- **THEN** its check fails and names the field

### Requirement: The site syncs the registry every minute
A job SHALL run every minute and SHALL read the head of `main` of its own environment's `index` repository only (`index-staging` for staging, `index` for production, fixed in code), with a token minted per run and limited to that repository and to read access. It SHALL walk every first-parent commit since the last one synced, oldest first, and SHALL apply each commit's accepted changes to the mirror of projects, to the unit inventory and to its last-synced commit together or not at all, so that a project never shows a new state before the page permissions merged with it. It SHALL write one registry event (E11) for each state change with the old state, the new state, the reason and the merge time, keyed by the commit SHA and the project id. It SHALL keep the last good state of a project whose new file is invalid and record the refusal. It SHALL record each run in the job-run record (R8). A function SHALL answer whether a project is open, and SHALL answer no for a project that is unknown or in any state but `open`.

#### Scenario: A merged pause shows as paused within two minutes
- **GIVEN** `br-an` is `open` in the mirror
- **WHEN** Fred's merge sets `state: paused` and the next sync runs
- **THEN** the mirror holds `paused`, the open check answers no for `br-an`, one E11 event records `open` to `paused` with the pull request title as reason, and the R8 row `registry` records a success

#### Scenario: Running the same commit twice writes nothing new
- **GIVEN** the sync has applied a commit that changed a state
- **WHEN** the same commit is processed again, by a second run that read the same cursor
- **THEN** no event, mirror row, unit row or cursor is added or changed

#### Scenario: An invalid file keeps the last good state
- **GIVEN** `br-an` is `approved` in the mirror
- **WHEN** Fred's merge sets `state: draft`
- **THEN** the mirror still holds `approved`
- **AND** one registry event with action `refused` and reason `invalid` names the commit and path

#### Scenario: Staging never reads the production index
- **WHEN** the sync runs in the staging environment
- **THEN** the token it requests is limited to `index-staging` with read access
- **AND** every repository request it sends names `stillaloneorg/index-staging`


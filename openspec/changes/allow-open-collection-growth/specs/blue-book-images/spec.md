## MODIFIED Requirements

### Requirement: Page-list pull requests merge only under guards
`merge-lists` SHALL be run on Fred's Mac under his own GitHub sign-in, by an agent there (P261 "368a"). It SHALL take `--project <id>` exactly once and refuse, before any GitHub call, a missing or repeated id or one that is not `[a-z0-9-]+` whose first hyphen comes after its first character. It SHALL refuse any signed-in GitHub account other than the mirror's approver before any request about a pull request and use that one checked token for every later call, SHALL name the environment's index repository in every call, and SHALL merge an index pull request of that project (P347 "545a") only when its base repository is the environment's index repository fixed in the script and its base branch is `main`; its head repository is that same repository; its complete list of changed paths has 1 to 199 entries, each an added regular page list under `projects/<id>/`; `projects/<id>.yaml` on `main` has `kind: collection` and state `draft`, `approved`, `open` or `paused` when read immediately before the merge; and the latest completed run of the index's `check.yml` workflow for the `pull_request` event on the pull request's head concluded `success`. It SHALL print each pull request's number, head and count of added lists before merging it, SHALL merge with a merge commit pinned to the head its guards checked, and otherwise SHALL merge nothing more and name the first failed guard.

#### Scenario: Run under another GitHub sign-in
- **WHEN** the signed-in GitHub user's id is not the mirror's approver id
- **THEN** nothing is merged and the sign-in guard is named, before any other request about the pull request

#### Scenario: A missing or malformed project id
- **WHEN** `--project` is missing or given twice, or is `bluebook`, `-a-b` or `us_bluebook`
- **THEN** nothing is merged and no GitHub call is made

#### Scenario: A pull request from another repository
- **WHEN** a pull request's base repository is not the environment's index repository, or its head comes from a fork
- **THEN** nothing is merged and the repository guard is named

#### Scenario: A list of another project
- **WHEN** the run names `--project us-bluebook` and the pull request adds a list under `projects/us-pursue/`
- **THEN** nothing is merged and the guard on added paths is named

#### Scenario: A list-only addition to an open collection
- **WHEN** the run names `--project us-pursue`, `projects/us-pursue.yaml` on `main` is an `open` collection, and the pull request only adds new regular page lists under `projects/us-pursue/` with a passing check on its head
- **THEN** both project reads are of `projects/us-pursue.yaml` and it is merged with a merge commit pinned to that head

#### Scenario: A list-only addition to a paused collection
- **WHEN** the project file on `main` is a `paused` collection, and the pull request only adds new page lists that pass every other guard
- **THEN** it is merged

#### Scenario: A pull request that changes or removes an existing list of an open collection
- **WHEN** the project is `open` and a pull request modifies or removes one page list, alone or beside added ones
- **THEN** nothing is merged and the guard on added paths is named

#### Scenario: A pull request that changes the project's state
- **WHEN** a pull request changes `projects/<id>.yaml`, alone or beside added lists
- **THEN** nothing is merged and the guard on added paths is named

#### Scenario: Draft and approved collections as before
- **WHEN** the project file on `main` is a `draft` or `approved` collection, and the pull request passes every guard
- **THEN** it is merged as before this change

#### Scenario: Not a collection
- **WHEN** the project file on `main` has kind `checking`, at the first read or at the reread immediately before the merge
- **THEN** nothing is merged and the project guard is named

#### Scenario: A head that moved after the check or after it was shown
- **WHEN** the check passed on an earlier head than the pull request's current one, or the head moved after the guards checked it
- **THEN** that pull request is not merged

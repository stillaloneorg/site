# Withdrawals and reports

The runbook for removal requests, holds, withdrawals and reports (row 27, `add-removals-and-reports`). The rule the public reads is `/removal-requests`. Nothing here is automatic: a request or a report changes nothing until the founder acts.

## Who does what

| Step | Who |
| --- | --- |
| Read a removal request, check the privacy or rights issue against the holder’s release, decide | the founder (decisions 189, 208) |
| Order a hold | the founder, by merging an index pull request |
| Prepare a withdrawal | the operator, with `node scripts/withdraw.ts prepare` |
| Merge a withdrawal | the founder’s GitHub account only |
| Record and check a withdrawal | the operator, with `node scripts/withdraw.ts finish` |
| Check a scan report | `node scripts/withdraw.ts scan`, no model, no person |
| Check a profile, team-name or wrong-page report | two top-tier models of different families, a third when they split, run by the founder with the fixed prompt below; a person only when the third cannot tell or disagrees with both |
| Apply a profile edit or team rename | the founder, as an operator step |

## Why bad-faith reports cannot remove work

1. A request or a report is an email. There is no form, no stored list, and opening a report dialog records nothing.
2. Receiving one changes nothing on the site.
3. The founder decides each removal request himself, from the holder’s release, not the sender’s claim, and replies only in the requester’s thread.
4. Only the founder orders a hold, by merging an index pull request; the registry sync applies an index commit only when its pull request was merged by his account. A hold only hides; the opposite index change restores the exact values.
5. A withdrawal needs the hold first (`prepare` refuses without it). The founder merges each withdrawal pull request himself. Only his account and the site’s GitHub App can write to either archive (checked 2026-12-04: one collaborator, `fredestante`, admin; one App, `still-alone-publisher`; no team, outside collaborator, deploy key or invitation). That is access, not a rule GitHub enforces on these private repositories: recheck it before each withdrawal with the commands under “Access check”. `finish` records a withdrawal only for a pull request merged by his account.
6. A withdrawal removes only the named page or document. Every other byte of the document’s files is the published revision’s, checked by `prepare` and again by `finish`.
7. A scan, profile or team-name report never holds or withdraws a page.
8. Nothing leaves the record: Git history is not rewritten; earlier commits, private readings and events keep the work. Points earned on a withdrawn page stay.

A withdrawal cannot be reversed: the registry sync keeps every page in `withdrawals` held with no scan, whatever a later page list says. A hold can be released.

## Holds

1. `node scripts/withdraw.ts preview <env> <document> [--pages pNNN,…]` prints the current revision with the `file.yaml` SHA-256 to pass as `--expect`, the affected copies, the siblings sharing the holder file’s `file.yaml`, and the exact page-list edit for the hold with the current values (keep them: the release restores them).
2. Open an index pull request with that edit (`text: held`; scan `none`, or `holder_link` where the index requires it; `sha256`, `page_sha256`, `small_sha256` and `read_sha256` removed, because the registry refuses them on a page whose scan is not shown). The founder merges it. The registry sync applies it at its next successful minute.
3. `node scripts/withdraw.ts hold-check <env> <document> [--pages …]` must print “Material withheld” before anyone says the material is protected. It asks the site, signed out, for the document, each page’s first line and each stored scan copy (Archive and Review); the scan digests come from the stored copies, because the hold clears them in D1. It prints the first address that does not answer 404. “Hold check incomplete.” with “— Could not check …” lines proves nothing about what it names: on staging the Archive’s scans show only to signed-in people, so open those addresses signed in; each must answer 404.

A held document answers the shared 404. The desk stops offering reads of its pages and Review stops offering its lines. A browser that already loaded a Review scan may keep it for up to a day. No case detail goes into Git, D1 or a log: the founder’s dated instruction lives in his mail thread.

Release: the opposite index pull request, restoring the values `preview` printed.

## Withdrawals

1. The hold is applied and `hold-check` printed “Material withheld” (on staging, or every address it could not check was opened signed in and answered 404).
2. If a publication pull request of the same holder file is open and the hold turned it red, close it; leave its stopped `publications` row until `finish` has printed “Withdrawal verified”.
3. `node scripts/withdraw.ts prepare <env> <document> [--pages …] --expect <sha256>` clones the archive, builds the commit (the document’s files, the third raw reading included, without the withdrawn pages, or none of them for a whole document; `file.yaml` marks the pages `withdrawn` and adds a `withdrawals` entry), signs it off, pushes `withdraw/<document>-r<N>` and opens the pull request. It prints “Awaiting approval”. It refuses without the hold, with a stale `--expect` (“Revision changed. Preview again.”) and while a publication of the same file is open. It is safe to repeat.
4. The archive’s verifier runs on the pull request. The founder reads the files changed and merges.
5. Right after the merge, `node scripts/withdraw.ts finish <env> <document> --pr <n>` (a sibling published between the merge and `finish` carries no mark, and the archive refuses it until its stopped row is cleared) checks the merge (by the founder’s account, the branch `prepare` pushed), the archive’s current files against the bytes `prepare` built, the mark and the hold; writes the `withdrawals` row; deletes the withdrawn pages’ scan objects (the original and the `.page`, `.small` and `.read` copies the bucket has) with your own `wrangler` login; then checks every copy and prints “Withdrawal verified”, or “Withdrawal incomplete. Material remains withheld.” with one “— Could not check {copy}.” line per copy. It reads the seed’s set manifests and prints each `pool/` page record that names a withdrawn page and each set that lists one. Delete each printed key yourself with `npx wrangler r2 object delete stillalone-exports-<env>/<key> --remote` (the seed has no delete command); a set that loses a record no longer passes `pool.ts verify`, so seed the project again afterwards. It is safe to repeat.
6. Only after “Withdrawal verified”: clear a stopped sibling publication row with the statement in `docs/git-publication-cost.md`, so the next tick publishes the sibling with the mark.
7. Reply to the requester: “The material was withdrawn from the site and the current archive files. Earlier downloads and clones may persist. View the change.” with the document’s address.

A page withdrawal that would leave a document with no page is prepared as a whole-document withdrawal. A single line cannot be withdrawn (327.2a).

### What stays and where

| Copy | After a withdrawal |
| --- | --- |
| Archive head: document files, `file.yaml` | removed or rewritten by the commit |
| Open publication pull requests of the holder file | refused by `prepare` while open; a later one carries the mark |
| Scan objects of withdrawn pages: the original and its `.page`, `.small` and `.read` copies | deleted by `finish` |
| Seed `pool/` page records and the sets naming them | listed by `finish`; deleted by the operator with `wrangler r2 object delete`; a later seed skips pages not published |
| Private `attempts/` and `english/` objects, typed text in events, nightly exports (30 days), D1 Time Travel (30 days) | kept private, never served while the hold stands |
| Git history, closed pull requests, downloads, clones | not controlled: “Earlier downloads and clones may persist.” |

Row 16’s published copies (`published/<document>/r*.json`, `passages`, `copies`) and the account downloads are added to this table and to `finish` when those parts are built (row 27 part 2).

## Replies

Removal requests (sent from the inbox, only to the requester):

1. Received: “We received your removal request for {reference}. The founder will review it.”
2. Under review: “The founder is reviewing your removal request for {reference}.”
3. Granted: “Your request for {reference} was granted. We will reply when the material has been withdrawn.”
4. Done: “The material was withdrawn from the site and the current archive files. Earlier downloads and clones may persist. View the change.”

Reports (subjects “Scan problem”, “Profile report”, “Team name report”):

1. “We received your report about {reference}. We will check it and reply.”
2. “We are checking your report about {reference}.”
3. “Your report was resolved. {safe description}.” or “We checked your report. No change was made. {reason}. You can reply with more information.”

A report about private material is answered with the rule page; a report about a reading or a translation with the document.

## Reports

Forward to the check only the reference, never the reporter’s address or words beyond the claim.

**Scan.** `node scripts/withdraw.ts scan <env> <page>` compares the served original’s SHA-256 with the page list’s and the stored one, and the holder file’s when it is reachable. Reply “No change was made. The scan matches the holder’s copy.” only when it prints “Scan matches the holder’s copy.” (every digest, the holder’s included, checked and equal). Otherwise the case stays open: reload the page with `scripts/load-scans.ts` and run `scan` again before replying. A complaint that the wrong page, side or crop is shown goes to the image check below.

**Profile field, team name, wrong page shown.** The packet is the public value (the field, the name, or the served page image beside the holder’s page) and the public rule it may break (the Terms; the team-name rule). Never the reporter. Run this prompt, unchanged, on two top-tier models of different families:

> You check one public value against one public rule for an open-science archive. Answer with exactly one of “breaks the rule”, “does not”, “cannot tell”, then one sentence of reason. Do not guess: if the value or the rule is not enough to decide, answer “cannot tell”.
>
> Rule: {the rule, quoted}
>
> Value: {the field, the team name, or the two page images}

Both give the same answer other than “cannot tell”: that is the result. Otherwise run it on a third top-tier model (Fable, Opus or Astra level, a different model from both); it settles when it agrees with one of the two. A person decides only when the third cannot tell or disagrees with both. “Cannot tell” never settles a case.

**Apply.** A profile edit or team rename changes another person’s account, so the founder applies it as an operator step; a team rename goes through the team-name validation so its name and key change together. Then read the live value back and reply. No points, award or sanction for a report or for the reported person.

## Access check

Before each withdrawal (read only):

```bash
gh api "repos/stillaloneorg/archive/collaborators?affiliation=all" --jq '.[] | "\(.login) \(.role_name)"'
```

```bash
gh api "orgs/stillaloneorg/installations" --jq '.installations[] | "\(.app_slug) \(.permissions.contents)"'
```

The same for `stillaloneorg/archive-staging`. Anything beyond `fredestante` and `still-alone-publisher`: stop and remove it first.

## Restore

Before a restored database serves anyone, re-apply every `account`/`deleted` event and every withdrawal recorded after the snapshot, from a source written after it (the live database’s events; the archive for withdrawals: each `withdrawals` entry of each `file.yaml`, recorded again with `finish`). If that source is incomplete, the restored site stays closed.

## Measured timings

Owed: the staging run (task 9.2) records here the timings, bytes and quota of a hold, an interior-page and a whole-document withdrawal, a scan report and a profile report, without personal data.

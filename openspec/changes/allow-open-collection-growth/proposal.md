## Why

On 2026-12-07 Fred chose "545a" (P347): "it's possible that blue book is fully ready when we finally go to soft launch but i think an infra like this that allows collections to go up in batches is useful, specially in other collections that we will request FOIA and may eventually receive new documents to be added". So an open or paused collection grows by list batches without Fred merging each pull request by hand, for any collection.

The staging trial showed the path works once merged and showed where it stops (`test-525-staging`, `test-525-staging-2`, 2026-12-07). The open staging `us-bluebook` grew by 2 files (18 pages): the list `--apply` wrote only the 2 new lists, the mirror took them in one tick, the 146 old units and 5 old cuts stayed byte-identical, cutting and the totals worked. The one stop: `merge-lists --env staging --pr 17` refused with `project guard: Project must be a draft or approved collection`, so Fred merged index-staging#17 by hand.

## What Changes

- **`merge-lists` accepts every collection state.** `scripts/merge-lists.ts`'s project guard takes `draft`, `approved`, `open` or `paused` (today `draft` or `approved`). `paused` is in: a delivery can arrive during a pause, its lists wait like the rest, and pause already stops every job until resume.
- **No new guard is needed for "lists only".** The added-paths guard already refuses any changed file that is not an added regular file under `projects/<id>/`. A modified, removed or renamed list fails it, and so does `projects/<id>.yaml` (a state change), which is outside that folder. This change keeps that guard as it is and adds scenarios that pin it for an open collection.
- **The guard stops being Blue-Book-only.** A required `--project <id>`, given exactly once, replaces the fixed `us-bluebook`. It is checked like the loader's (`[a-z0-9-]+` whose first hyphen comes after its first character) before any GitHub call, and the project file and the list folder come from it. The project file must still be `kind: collection`. The command becomes `node scripts/merge-lists.ts --env <staging|production> --project <id> --pr <n> [--pr <n>…]`. That is about six lines in the script. Callers: the README's merge line, `docs/collection-opening.md` (Blue Book step 2 and the new section), the `CLAUDE.md`/`AGENTS.md` table row, and `scripts/merge-lists-test.ts`. No code calls it.
- **Runbook.** A new section "Grow an open collection" in `docs/collection-opening.md`, text below. The opening paragraph ("every merge is Fred's") and step 4 ("Fred merges one list pull request at a time") will say that pull requests that only add new lists go through `merge-lists`.
- **Index instruction files.** A separate pull request in `stillaloneorg/index-staging` and in `stillaloneorg/index` replaces line 8 of `AGENTS.md` with the text below. Fred merges each one by hand.
- **Words follow.** README, `CLAUDE.md`, `AGENTS.md` (row "Blue Book list merges" becomes "Collection list merges"), and one row in `docs/decisions.md` (545a) that amends row 257.

### Runbook section (exact text)

> ## Grow an open collection
>
> An `open` or `paused` collection grows by list batches, one pull request at a time, as in step 4. The project file is untouched.
>
> 1. **Lists.** The new files' rows in the rights record (step 1). Then the batch's dry run, price (step 3) and `--apply`. For an inventory collection, repeat the `--apply` before committing its lists (the loader refuses a checkout whose HEAD is not `main`): it uploads nothing and HEADs every stored page against its digest. Then one signed-off pull request with only the new lists. For Blue Book, step 2 of its section (`--batch N`).
> 2. **Holder check.** If the batch adds `holder_link` files of a viewer pattern not yet checked, do step 6 on a sample before the merge.
> 3. **Guarded merge.** `node scripts/merge-lists.ts --env <env> --project <id> --pr <n>`. It merges only new lists, and refuses a changed or removed list or a project file change. Those stay Fred's, by hand.
> 4. **Mirror.** `--ready` until `cursor … equal`, with no `differs` line and no `refused` line timed after the merge. In `paused` the batch ends here. Steps 5 and 6 run after the resume (step 9, which keeps its holder retest).
> 5. **Cut.** Project agents cut the new files that have readable pages, by themselves.
> 6. **Check.** After the last cut, run `--ready --inventory <file.tsv>` with exactly the files listed so far, this batch included. For Blue Book, use `--pages` with the catalogue records through this batch, as the staging slice did. The run ends `opening check: FAIL`, and `fail state open` must be its only `fail` line. Any other `fail` line stops the next batch until it is fixed. In `open` the check runs uncut, d000, missing-list/row, url and path. It skips the scan and `.read` HEADs, which run only in `approved`. Blue Book's batch `--apply` checks every stored digest. For an inventory collection, the repeated `--apply` of step 1 does the same.
>
> Expected before the cut: the new pages already count as "to read" on Home, Work and the Archive, and the Archive's file table shows each uncut file as 0 pages. Among the first reads an agent may take, older `opened_at` values come first, so new pages usually wait.

### Index `AGENTS.md`, line 8 (exact text, both repositories)

> - Agents never merge here, with one exception: pull requests that only add new page lists to a collection (`draft`, `approved`, `open` or `paused`) are merged with `merge-lists` (`scripts/merge-lists.ts` in `stillaloneorg/site`), run by an agent on Fred's Mac under his own GitHub sign-in, after the check passes. Only Fred merges a project file, and changes to existing lists stay merged by hand.

### Left out

- **The "to read" miscount before the cut.** The fix would filter uncut files out of `pages_to_read`/`pages_unread`. That touches the totals for an error that lasts a few minutes and corrects itself after the cut, so the runbook names it instead.
- **Reading order by `opened_at`.** Among eligible first reads, older `opened_at` values come first. That is the desk's order by design, and changing the queue for growth is a separate decision.

## Ease of use and efficiency (P123)

Fred stops merging each growth batch by hand. On staging that was one merge per batch (#17). No volunteer sees anything new, and `agents.txt` does not change. No new GitHub call: the guard reads the same project file.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `blue-book-images`: the requirement "Page-list pull requests merge only under guards" (any collection named by `--project`, any collection state). The base is `openspec/changes/add-blue-book-images/specs/blue-book-images/spec.md`. That change is merged on `main` but not yet archived, so this delta stands against it until the housekeeping archive, as `fix-nested-marks` and `automate-archive-merge` do.

## Impact

- **Code:** `scripts/merge-lists.ts` (state list; `--project`); `scripts/merge-lists-test.ts`.
- **Docs:** `docs/collection-opening.md`, `README.md`, `CLAUDE.md`, `AGENTS.md`, `docs/decisions.md`; two index pull requests (the line above).
- **Data, routes, bindings, cost:** none.
- **Risk, accepted:** an added list in an open collection goes live at the next mirror tick with no person reading it. That is the same trust the draft/approved path already gives: `check.yml`, the loader's digest checks, and the opening check after the cut. A bad list is corrected by a forward pull request (step 10).

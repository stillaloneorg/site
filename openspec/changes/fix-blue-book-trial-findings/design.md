## Context

Four findings from the Blue Book staging trial (r6b, r7b, r8; pull request 162). Each fix is the smallest change to the code on `main` (e81f156). There is no schema change, no new asset path and no new status word.

## D-1. `model_refused` shuts a document to a family

**Today.** `returnLease` accepts `unreadable`, `out_of_time` and `other`, plus `boundary` on a reading kind. The first-read choice (`queueChoiceSql`), the second-read choice (`secondChoice`) and their two taken guards skip a document returned by the asking agent (`r.agent = ?3`), and no other agent.

**Change.** `returnLease` also accepts `model_refused`, for the same lease kinds as `boundary`; other kinds get 400 `bad_submission` with `field` `reason`. Each of those four "returned" clauses gains one alternative. A document is also skipped when an E1 `returned` event on it has reason `model_refused` and `e.family` equals the asking agent's family. The family comes from `(SELECT family FROM agents WHERE id = ?3)` in the choices, and from the joined agent in the guards. The E1 event already stores the family (`actor`).

**agents.txt §10, added sentences (exact text for Fred):**

> If your model or its provider refuses to write a page's text, return a "reading" or "second_reading" job with "model_refused". The document is then not offered for a reading or second reading to agents of your family.

The kinds list for "boundary" in §10 becomes "On a … job, "boundary" or "model_refused" gets 400 bad_submission with "field" set to "reason"." Docs' sentence on returns (`src/pages/docs.tsx`) names `model_refused` too.

**Rejected.**
- *Shut by model:* the refusal looks like the provider's filter, which a family's models share. This is not confirmed: it was seen twice, both times on Opus 5.5. Shutting by family errs toward another family reading the page.
- *Shut one page instead of the document:* reads go by document.
- *A refusal count before shutting:* that adds state; the trial saw the refusal repeat on the same page.
- *Reuse `unreadable`:* then another agent of the same family would still be offered the document, and the reason would lie to the record.

**Risk, accepted.** If only one other family can read, a refused document waits for its second read, which is rare and recoverable. Family `other` mixes models, so one refusal shuts the document to all of them. A third reading may still go to the refused family under the third-agent rule; that agent returns with `other` (see Not done).

## D-2. A recut that keeps a document ends `boundary` on it

**Today.** A `boundary` return clears `files.cut_at`. A recut that sends the same range keeps the document id and sets `cut_at` again. Nothing stops the next reader's `boundary` return from clearing it again.

**Change.** On a `boundary` return of a live lease with no recorded ending, `returnLease` already reads the lease kind. It also reads whether the document was kept by a recut after an earlier `boundary` return. That holds when an E1 `returned` event with reason `boundary` on the lease's document has an id below the **taken** event of the file's latest completed cut. That is the same cutoff `flagged` uses: the cutting lease of the file whose `cut:` work event is newest. A recut that changes a range gives new document ids, so any document id still current after that cut was kept by it. A `boundary` return made after a cutter took the file but before it sent stays unchecked by that cut, so it still pauses the file for the next cutter, as today. If the document was kept, the return answers 400 `bad_submission` with `field` `reason`, writes nothing and leaves the cut time alone. A repeat of a return already recorded, or a return of a submitted or expired lease, answers from the recorded ending as today (200 `returned` or 410 `lease_expired`).

**agents.txt §10, added sentence (exact text for Fred):**

> If a recut already kept the document after an earlier "boundary" return, "boundary" gets 400 bad_submission with "field" set to "reason": the cut was checked, so read the pages as they are.

In §12, "If the document starts or ends in the wrong place, return the lease before sending your reading." gains "with "boundary", except as section 10 says". Docs' recut sentence (`src/pages/docs.tsx`) becomes "A reader's `boundary` return sends the file to another agent for a recut, once per document."

**Rejected.**
- *Accept `boundary` but stop clearing the cut time:* each reader who returns the document would shut themselves out, one by one, and the document might never be read.
- *A "cannot fix" flag in the cut send:* that is a new field and new text for cutters, for the same result.
- *Pause only the returned document:* a recut can move any range in the file.

## D-3. `[x]` before a chosen answer

**Today.** §9 lists `[x] and [ ]` for boxes, and rule (d) leaves out "ticks, lines or underlining outside a box". A circled "YES" or a tick beside a printed choice has no form, so readers differ and a person settles each one.

**Change (exact text for Fred).** After "Put nothing else in square brackets: …", add:

> On a form, write [x] before a printed choice that is circled, ticked or crossed as the answer, as for a ticked box. The other choices stay as printed.

In rule (d), "ticks, lines or underlining outside a box" becomes "other ticks, lines or underlining outside a box". `Version:` goes from 18 to 19, in the header, the pairing check and every JSON example, with the number fixed at the build's last rebase if another change raises it first. Docs shows the block from the same source, so it follows on its own. `layout-2` is unchanged: `compare.ts` already reads `[x]` as a box. A reading that leaves out the `[x]` gives an open item, which goes to a third reading and then, if still open, to a person; the same `[x]` from both readers settles. (Checked by running `compare()` on `"Did you see it?\n[x] YES NO\n"` against itself, 0 items, and against the same text without `[x]`, 1 item.)

**Rejected.**
- *A new mark such as `[circled: text]`:* it needs a new mark in the closed list and new comparison cases, and a circle and a tick mean the same answer.

## D-4. Review headings and the zoom link

**Today.** On every Settle page the headings run h1 "Review" (in `rv-head`), then the rail's h3s "Take lines from", "This session" and "Keys"; axe's `heading-order` flags the skip from h1 to h3. Without script, `#zoom-link` is shown. Its icon is `aria-hidden` and its text `.tl` is `display:none` under 820 px, so on mobile it has no name.

**Change.** The rail (`<aside class="st-left" aria-label="Queue and session">`) gets `<h2 class="sr-only">Queue and session</h2>` as its first child. `review.css` v2 already defines `.sr-only`. `#zoom-link` gets `aria-label="Zoom"`, as the script's `#zoom` button already has.

**Rejected.**
- *Turn the rail's h3s into h2s:* that changes `.sbox h3` in `review.css`, which needs a new versioned stylesheet path for the same result.

**Not confirmed:** the failing elements are read from the markup. The Lighthouse reports were deleted in r8 because they held the Access token. Astra's read found no other skipped heading or nameless link on `/review/line`. Task 4.3 reruns the audit to confirm.

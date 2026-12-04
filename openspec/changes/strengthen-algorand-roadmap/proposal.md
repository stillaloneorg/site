## Why

Fred ordered on 2026-12-03 that the Roadmap's one Algorand entry become two: the stamp starts nightly, funded by him, and its frequency rises with ALGO donations, up to every event (P146). He approved the words ("238a", P147). They replace "An Algorand stamp for every event" (Later) and are used exactly:

- Next. **A post-quantum stamp for the record, on Algorand**: Every night, the fingerprint of everything added to the record is written to Algorand, a chain whose history is sealed with post-quantum signatures. A copy can be deleted. The proof that it existed cannot: not by a government, not by an AI, not by anyone visiting from further away. Needs: the nightly stamp to be running first.
- Later. **From every night to every event**: The more ALGO the project receives, the more often it stamps: every hour, then every minute, then every single event. 1 ALGO pays for hundreds of stamps. Needs: ALGO donations, and an Algorand developer to check the design.

The project's fact sheet supports the claims: Algorand's state proofs are Falcon-signed, so the chain's history is sealed with post-quantum signatures, and the minimum fee of 0.001 ALGO gives about a thousand stamps per ALGO. Neither entry says the project stamps anything yet or that accounts are post-quantum.

## What Changes

- `src/pages/roadmap.tsx`: the Next entry is added after the area's other Next entries; the Later entry takes the old entry's place. Neither entry has a picture or an anchor, as before.
- The Roadmap scenario named "the Algorand stamp" in `#later`, which became ambiguous with two Algorand entries. Its delta names both entries by title with their stage and need and says the old title is gone. The scenario's test in `test/static-pages.test.ts` checks each entry's full text, label and need in its stage, that each title appears once, and that the old title is gone.
- `docs/decisions.md`: row 139.

Not changed: every other word of the page, the stylesheet and assets, and the Roadmap requirement's own text. The nightly Algorand stamp itself is a later change of its own, after row 14, and is not built here.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `static-pages`: one line of the scenario "Roadmap distinguishes planned, open, paused and unavailable" in the requirement "Roadmap". The base is row 25's spec, `openspec/changes/add-static-pages/specs/static-pages/spec.md`, merged on `main` and not yet archived. As in `improve-sign-in-email`, this delta stands against the unarchived change until the housekeeping archive.

## Impact

- **Code:** `src/pages/roadmap.tsx` (copy only).
- **Tests:** `test/static-pages.test.ts` (the Roadmap scenario's test).
- **Spec:** `specs/static-pages/spec.md` (MODIFIED "Roadmap").
- **Size:** `/roadmap` HTML goes from 37,413 to 37,934 bytes uncompressed.

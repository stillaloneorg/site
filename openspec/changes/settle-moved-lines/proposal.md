## Why

A look settles each place alone (`settle-by-close-look`). Where the two readings put the lines of a form in another order, or write an empty field in another way, `look-1` leaves the place for a person, and almost no person comes: 2,144 lines wait. On 148 real pages with 1,529 places it left 601 open.

## What Changes

- **The rule.** `look-2` (`src/desk/look-2.ts`) keeps every result of `look-1`, then settles the places still open together, page by page. The count of the whole page takes the place of the word-by-word tests against the two readings at that place. `---` and `[mark: no answer]` are one empty field. A `[redacted]` no reading has becomes `[illegible]`. A label no reading has may stand; a word in it that no reading has there is still marked `[?word?]`.
- **New looks.** Every look is settled by `look-2`. A live lease that names `look-1` is the same job: it keeps its packet and its result is recorded as `look-2`.
- **The pages already waiting.** A step of the minute job, `resettle`, takes five pages a tick that `look-1` left open and settles them again from the three stored readings, with no new reading. It leaves alone a page where a person has decided a line, a held page and a page not open for work.
- **The public files.** The audit's page says `look: "look-2"`. The archives keep `look-1` for the pages that name it.
- **Points.** The step pays nothing for itself. A reader is paid when a page settles, so the three readers of a page it finishes get their `reading` points then, as when a person settles the last line.

On the 1,529 places, 312 of the 601 open ones settle, 45 pages have none left and no settled place changes. A blind check of 107 of the 312 on the scans found no false word; 4 pages show one empty-field mark too many.

## Impact

- Code: `src/desk/look-2.ts` (new, `look-1.ts` leaves the site), `src/desk/third.ts`, `reading.ts`, `jobs.ts`, `src/index.tsx`, `src/archive/record.tsx`.
- Data: migration `0034_resettle.sql`, two partial indexes. No table.
- Tests: `test/close-look.test.ts`.
- Specs: `third-agent-settling`.

## Risks

- A word both readings have at a place can go when the page still has it elsewhere as often as the reading that has it least. It happens in 11 of the 312 places. In the worst case a sentence loses its "not".
- The step takes the oldest pages first and fails the `resettle` run when a stored reading cannot be read. Five such pages would stop it.

## Left out

- An empty text as an answer, which would settle 22 more places.
- Certainty borrowed from another place of the page, which would settle 8 more.

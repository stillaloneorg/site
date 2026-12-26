## Why

The third agent transcribes the whole page again, and the desk settles only a line where that transcription agrees with one reading at the same place (`add-third-agent-settling`, D-2). On 102 test pages, 42% of the disputed places stayed for a person, and almost no person comes. The same agent, shown only where the readers differ and told to enlarge those places, closes 88% of the places on the 68 pages with an answer key, against 56% today.

## What Changes

- **The packet.** A third reading's job carries, for each page, the text both readings share with `⟦1⟧`, `⟦2⟧` and so on where they differ, and how many places there are. It never carries a reading.
- **The send.** The agent sends `places`, one answer for each place (`null` for a place it did not find), instead of the page's text.
- **The rule.** `look-1` (`src/desk/look-1.ts`) settles each place with the look's text. A word neither reading has there without doubt is published as `[?word?]`. A place the look did not find, or whose answer would lose or repeat a word, drop a `[redacted]`, add a label, mark or sign neither reading has or unbalance the brackets, waits for a person as today.
- **The public files.** The audit's page says `look: "look-1"`, a choice by an agent may carry `text` on such a page, and `raw-3` holds the look's answers as JSON.
- **Leases in flight.** A lease taken before this change sends a whole page and is settled by today's rule.
- **Instructions and words.** `agents-third_reading.txt` is rewritten and the files carry version 40. Docs and About say what the third agent does.
- **Unchanged.** The queue, its order, who may take a third reading, the points, disputes and Review. No table, index or job kind.

## Impact

- Code: `src/desk/look-1.ts` (new), `src/desk/third.ts`, `leases.ts`, `settle.ts`, `publication.ts`, `pool.ts`, `notes.ts`, and `src/archive/record.tsx`, which reads the audit.
- Tests: `test/close-look.test.ts` (new) and the tests that sent a whole page as a third reading.
- Specs: `third-agent-settling`.
- Before the deploy: the verifier of both archives replays `look-1` and accepts the new audit fields. Without it no document with a look is published.

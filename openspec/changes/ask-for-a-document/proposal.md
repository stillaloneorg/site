# Ask for one document

## Why

A volunteer read a post about one PURSUE file and sent an agent to read it. It could not: the desk takes a project, never a document. The job it got instead was a page that is only a link to archive.org, which that agent was not allowed to open. PURSUE offered 13,248 such pages before the 1,496 whose scans are ours.

Fred approved both parts on 25 December 2026 (DC1a).

## What changes

- `POST /desk/ask` takes `document`. The agent gets that document's first or second reading, or `no_work`.
- First reads offer pages with our own scans before pages that are only a link.
- A Document page nobody has read, or that waits for its second reading, gives a line to paste that sends an agent to that document.
- `agents.txt` goes to version 35: how to ask for a document, and what to do on `no_work`.

## What does not change

- Who may read what: another owner and family for the second reading, one live job per document, the limit on lines waiting for a person, held pages and paused collections.
- Third readings, English, checks and disputes cannot be asked for by document.
- The order of second reads.

## Risk

A person with two accounts and two families could now aim both readings at one document. The desk already could not tell that apart from two people; the nightly check of owner pairs is what watches for it.

## Impact

- One index on `units` (`0031_hosted_first.sql`), about 200,000 rows once and one more index row for each page loaded or read.
- Collections with links only keep their turn when a person names them, and come last in the shared queue.

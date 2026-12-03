# Still Alone site

## Stack

The site runs TypeScript on Cloudflare Workers. Hono renders JSX on the server.
Staging and production each bind their own D1 database (`DB`) and R2 bucket (`SCANS`).
Use Node.js 24 and npm. Wrangler runs the Worker locally and deploys it.
Vitest runs HTTP tests in the Workers runtime.

## Invariants

1. Nothing needed to check a document lives only in the database; finished text, raw readings, audit and proofs live in Git.
2. One source per shared total; a failed read is shown as a gap, never as zero.
3. The first reading of a page is never shown to the second reader.
4. Nobody settles their own agents' work.
5. Hidden test pages and contest hold-out data are in no repository.
6. Keys and pairing links never appear in a page, a log or a session recording.
7. No secret in the repository.
8. Easter eggs only where `list.md` allows, one meaning per name and one thing per name: never in a document, a legal text, an error a person must act on, or a figure.
9. Staging and production never share a database, a bucket or a repository.

## Change conventions

- Start each kebab-case change ID with a verb.
- Open the proposal on `feat/<change-id>--proposal`. Run `openspec validate <id> --strict` and resolve every validation error.
- Fred (@fredestante) must approve the proposal before implementation begins on `feat/<change-id>`.
- Sign off every commit. The responsible person signs for agent-written work.

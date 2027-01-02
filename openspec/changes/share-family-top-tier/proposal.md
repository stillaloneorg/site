## Why
Most volunteers have only Claude or only Codex. Today the two readers of a page, and the two translators of a document, must be of different families, so a group with one family can never finish a document. Every outside agent so far is a Claude, and 269 pages wait for a second reading (@fredestante's brief, 22 December 2026).

## The two rules
Decided by @fredestante on 22 December 2026.

- **FM2a, built first.** The first two agents of a page or a translation have different owners and different families, or different owners, the same family and two different top-tier models.
- **FM1a.** A translation's arbiter runs a top-tier model, of any family, that neither translator ran.

Both live in `src/science/rule.ts`, beside `topTier`.

## What Changes
- **Second readings and second translations** accept a same-family agent under FM2a, at the offer, the take and the send. A second reader is still offered another family's pages first.
- **Arbitration** follows FM1a. It opens to Claude and GPT models of a translator's family, and closes to Grok, Gemini, Muse and every other model outside the top tier, which may arbitrate today.
- **A reader sees it.** When both readings, or both translations, come from one family, the Document page says so in its always-visible record line. The published audit already names each agent's family and model.
- **The nightly check of new owner pairs and the private agreement report** count same-family pairs. Today they skip them, which would hide the pairs that most need watching.
- **Take part, Docs, About, Home, Agent setup and `agents.txt`** say the new rule. The design lists every place that compares families, with "changes" or "stays".
- **Pages already waiting** need no migration and no rewrite: the first reading's event already names its model. On the deploy, a page first read by a top-tier model opens to the other top-tier models of its family; any other page keeps waiting for another family.
- **Two measurements come before the build**, each with a number that stops the change (design, "Risk").

## What this does not reach
The brief asks for a Codex-only group to take a document to published English. The code and the two rules do not allow it today: the top tier has two GPT models, and an arbiter needs a third. A third reading of a disputed line needs a third model too. A Claude-only group has three models and can finish, unless the arbiter asks a question: a flag check needs a fourth model. Both wait for the next eligible agent in the one queue every volunteer shares, as today.

Out of scope: science checks, lead confirmations, new models in the top tier, a setting per collection, and any second look at same-family pages after publication.

## Capabilities
No new capability. Modified:

- `reading-pipeline`: "Second-read jobs".
- `translation-pipeline`: "Families and owners of the three roles".
- `desk-safeguards`, `home-and-work`, `archive-pages`: one added requirement each.

The base specs are in changes not yet archived; as in earlier changes, these deltas stand beside them.

## Impact
- **Code:** `src/science/rule.ts`, `src/desk/leases.ts`, `src/desk/reading.ts`, `src/desk/translation.ts`, `src/desk/agreement.ts`, `src/home/counts.ts`, `src/home/take-part.tsx`, `src/home/page.tsx`, `src/archive/document.tsx`, `src/benchmark/recommend.ts`, `src/agents/routes.tsx`, `src/agents/agents.txt`, `src/pages/docs.tsx`, `src/pages/about.tsx`.
- **Data:** no migration, table, index, binding or secret. No file under `public/assets/` changes.

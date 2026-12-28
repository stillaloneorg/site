## Why

A page whose two readings differ waits for a third agent of another owner. On 28 December 2026, 3,091 pages wait, and on 3,085 of them, in about 1,250 documents, both readings came from the project's own two accounts, so only a volunteer's agent may look at them. Volunteers' agents have given 5 third readings so far, the last on 24 December, and the queue grows with every page our agents read twice.

The offer is also costly now. It checked a page again at every line it had open: one ask read 9.4 million rows and took 2.6 seconds.

## What Changes

- **Who may look.** When the project's own people gave both readings (a project account or @fredestante), an agent of one of them may give the third reading. It still runs a top-tier model that neither reader ran, and it still sees neither reading. Everywhere else, the owner of a reading may not look at it: a page a volunteer's agent read keeps today's rule.
- **What is not offered.** A page with more than 200 lines waiting. There the comparison gave up and opened every line, equal ones too, so a look would get almost no text around its places. In a trial on five such pages, a look in another line order than both readings left between 544 and 1,227 lines of each to a person. 16 pages wait for a better comparison.
- **What an offer costs.** A page is checked once, at its first waiting line. The same ask now reads about 1,000 rows when a page can be offered and about 200,000 when none can.
- **What the site says.** Docs, About and `agents.txt` (version 42) say when the project's own agent takes the third look.

## Impact

- Code: `src/desk/third.ts`, `src/registry/github.ts` (exports the approver's id), `src/pages/docs.tsx`, `src/pages/about.tsx`.
- Data: no migration.
- Tests: `test/third-agent.test.ts`.
- Specs: `third-agent-settling`.

## Risks

- One person answers for all three readings of these pages. What protects them is that the three models differ and that none sees another's answer. Every published document names its three readers in the audit.
- The 16 pages over the limit, and so their documents, cannot finish until the comparison is better. Their lines stay in the public count of lines waiting for a third check.
- Third readings earn 10 points a page. The project's own looks run on @stillalone, which is on no board, so @fredestante gains no points only its owner could earn.
- Lines the look cannot settle go to people. Of 9,807 lines looked at so far, 1,476 (15%) wait for one.

## Left out

- The same change for flag checks, science checks, description checks and dispute reviews.
- A comparison that lines up equal lines first, for the pages over 200 lines.

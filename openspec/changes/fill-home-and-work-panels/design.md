## Context

Home and Work were built before row 16 (the archive) reached `main`, so their row 16 slots were drawn frames with "Not available yet" ("Slots of other rows show Not available yet", `add-home-and-work`). Row 16 is on `main`: `/archive` draws the archive atlas and the holders bar from `src/archive/catalogue.json`, which is already in the Worker bundle, and both pages already read the open collections. The fix is to call what exists.

**The drawing.** `docs/mockups/` holds `home.html`, superseded; the approved Home drawing is `home-fold-a.html` (P162, kept in `SA/13-design/round3-row23/`), and Work's is `work.html` of the same round. Both draw these panels:

- Home, atlas section: two `apanel` figures side by side. "The archive atlas" has the key "open now" and "catalogued", the dotted world map (`viewBox 0 0 630 300`) with one circle per country, a hover card, and the strip "676 collections · 56 countries · ● 6 open now" with "Browse the archive". "The sky atlas" draws the searches from Earth out to the Sun with markers for open, contest and coming projects, and the strip "17 projects · 17 open now" with "See the searches". Under them, "Who holds the files / Catalogued collections, by kind of holder": one stacked bar, a leader line per segment and nine labelled counts.
- Work, Documents column: "Catalogued, not yet open", ten `crow` rows (country, name, size line, "catalogued"; one "paused" variant), then the `bmore` line "+ 652 more collections in 56 countries" with "Open the catalogue".

`/archive` draws the same atlas and bar from the real catalogue (its own approved drawing, row 16), so the build reuses `/archive`'s code rather than porting the Home mockup's script.

## Goals / Non-Goals

**Goals:** no fixed "Not available yet" in a slot whose data exists on `main`; no panel promising data that no project produces; the files line on a collection page true for any count.

**Non-Goals:** the sky drawing; the atlas hover card on Home; the other sky slots on Home; a classification of entries without `kind`; any new table, job, read or script.

## Decisions

### D-1. Home "The archive atlas": `/archive`'s map, called from Home

`src/archive/browse.tsx` exports the map, the `<svg id="worldMap">` with the plate, circles, titles and labels, as one function taking the ids of the open collections and the selected country. `/archive`'s `Atlas` keeps its own panel (description, cards, "Show all open") around it, so `/archive`'s markup does not change. Home wraps it in the drawn panel: `h3` "The archive atlas", the key "open now" and "catalogued", the map, and the strip with `/archive`'s words, "676 collections · 55 countries · international bodies · N open now", and "Browse the archive" to `/archive`. N is the published `collections_open`, the source the shelves already use (one source per shared total), so the strip and the shelves never disagree; a missing or null value shows Home's gap, "Not available right now", never 0.

- **Open state.** Home passes the ids from its existing `readProjects` (open collections only); a circle is filled when one of them belongs to that country by `/archive`'s `countryOf` (the mapping in `src/archive/projects.json`, else the id's country prefix). When that read fails (`null`), every circle is drawn as catalogued and its title says "— Collection status unavailable.", `/archive`'s own words for the same failure; the strip still follows the publication. Each of the two reads fails on its own.
- **No hover card, no script.** The drawing's card needs `archive.js` (6,254 B) or a port. Each circle's `<title>` already carries the card's words (country, collections catalogued, the largest, "Open now · x of y"), and each circle is a link to `/archive?country=<code>`, where the full card and list are. Without script the panel works as drawn minus the card.
- **Alternative rejected:** the Home mockup's own script and data (sample figures, and a second copy of the map logic).

### D-2. Home "Who holds the files": the catalogue's `kind`, drawn by `/archive`'s bar

The catalogue records `kind` for 657 of 676 entries, one of the nine `kindLabels` in `src/archive/catalogue.ts` (193 national archives and presidential libraries down to 17 intelligence services); 19 have none [measured: `src/archive/catalogue.json`, release 2026-11-29]. That is the drawn classification, so Home draws it. `browse.tsx` exports the bar (the stacked `svg.hbar`, the leaders and the nine labels) as one function; `/archive`'s `Holders` keeps its section and `h2` around it, and Home keeps its drawn `div.holders` with its `h3`. The 19 entries without a kind stay out of the bar, as on `/archive`; nothing is invented for them.

### D-3. Home "The sky atlas": removed

No sky project exists on `main`. The drawing places each search at a place in the sky (Earth orbit, Moon, Mars, the Sun), and no registry or contest record holds such a place, so "show it only when one exists" would still need a new drawing fed by new data: not free. Removing the figure is the smaller change. The detector contests keep their places on the science shelf and in the table.

- **Layout.** With one panel the grid becomes one column at every width and the panel keeps the drawn height (440 px, 410 px and `auto` at the drawn breakpoints); the map scales inside it as on `/archive`. The copied map rules keep the phone labels; `/archive`'s phone rule that hides `.ap-key` is not copied, so the drawn key stays visible.
- **Heading.** "Where the work is, on Earth and off it." would promise a sky panel the section no longer has. It becomes "Where the files are." (new words; Fred approves them with this proposal). Rejected: keeping the drawn heading (inexact), and "Where the work is" (already the heading of a later Home section).

### D-4. Work "Catalogued, not yet open": the nine largest, then the rest as a count

The drawing lists ten rows and a "+ N more" line, not the catalogue: 676 rows would add about 170 KB to a page already above its byte target (`docs/home-and-work-cost.md`, "Byte targets") [estimated: 676 × about 250 B]. The build lists the nine largest catalogue entries by `/archive`'s page figure (measured, else stated, else claimed; children included, as `/archive` lists them), through one exported function that `/archive`'s table also calls.

- **Which entries are "not yet open".** An entry is left out when it, or its parent, is mapped in `src/archive/projects.json` to a registry collection, whatever that collection's state. A paused or draft collection is then not mislabelled "catalogued", and the list needs no D1 read and cannot fail: it is static per release and built once per isolate. `projects.json` maps only `br-an` today (to `C0047`), so a registry collection such as `us-bluebook`, whose Blue Book entries rank first by pages, would be listed as not open. The build adds the mapping of every collection in the staging registry, each checked against the collection's registry file list and the catalogue's entries, and lists the mappings in the pull request; `/archive`'s table and atlas read the same file and gain the same correction. A collection added to the registry later shows as catalogued until its mapping is added; recorded as a risk.
- **Rows.** The drawn `crow` markup: `cc` the country name (`catalogue.countries`), `cn` the entry's English title, `cf` "<holder> · <size>", where size is the catalogue's page figure as written, followed by " pages" when it ends in a digit or "+" ("≈128,700 pages", "about 100,000 pages", but "8,984 digital objects" as written), `cs` "catalogued".
- **The rest.** The list's last item, a `li.bmore` inside `#docsComing`, reads "+ N more collections in M countries" with "Open the catalogue" to `/archive`; N counts the other entries the rule keeps and M their countries, not counting international bodies (`INT`), and the line ends "in M countries and international bodies" when those include `INT`. Being inside `#docsComing`, it hides with the list.
- **Filters.** The list ignores language and model family, as drawn (neither applies to a collection nobody can join yet). A search, or a filter that matches no open collection, still hides the heading and the list, on the server and in `work.js`, unchanged.
- **Styles.** `work.css` v1 has `.crow` but not its parts. `home/v2/work.css` adds the drawn `.crow .cc`, `.cn`, `.cf`, `.cs`, the phone rule that spans the country across the row, and `.bmore` with its phone padding, from the approved `work.html` (lines 942 to 950, 1110 to 1112).

### D-5. Collection pages: the files line counts what it shows

| Files | Page | Line |
| --- | --- | --- |
| 1 | 1 | "One file." |
| 2 to 8 | 1 | "All N files. Click a heading to sort." |
| more than 8 | 1 | "The first eight of N. Click a heading to sort." (as drawn) |
| more than 8 | p > 1 | "Files A to B of N. Click a heading to sort." (A = 8(p − 1) + 1, B = min(8p, N)) |
| any | past the last | "No files on this page.", with "Previous" |

Numbers use the page's `number()` formatting.

## Reads and cost per view

| Page | New D1 reads | New bytes in the bundle | CPU per view |
| --- | --- | --- | --- |
| Home | none: the open ids come from the `readProjects` Home already runs, the strip's count from the publication it already reads | no new data: `catalogue.json`, `art.ts` and `projects.json` are already bundled for `/archive`; a few hundred bytes of code [estimated; measured at build] | the map over 56 countries and the bar over 676 entries per view; measured at build and reported |
| Work | none: the list depends only on the committed catalogue and `projects.json` | as Home | one filter and sort over 676 entries, once per isolate; measured at build |
| Collection | none | none | none |

## Performance check

Budget: `openspec/specs/site-shell/spec.md` "Performance budget" and the per-page targets of `add-home-and-work` (Home HTML ≤ 90 KB raw, `home.css` ≤ 30 KB raw; Lighthouse mobile ≥ 95, LCP ≤ 2.5 s, CLS ≤ 0.1 are the release gates; byte caps are targets reported to Fred).

- **Home HTML** gains the map: plate 19,625 B raw (1,402 B gzip) and 56 linked circles with titles, about 27.5 KB raw (3.6 KB gzip), together about 47 KB raw and 5 KB gzip [estimated: the plate measured from `art.ts`, the circles from a string built like the component's]; the bar about 3 KB raw. The map cannot move to an external SVG without losing the token colours in the dark theme (the same reason as Work's drawings, `docs/home-and-work-cost.md`). Home's raw target will likely be missed; the figure is measured at build and reported. The section sits below the fold at 390 and 1440 px, so it is not an LCP candidate, and every element has a fixed height (the panel's drawn height, the bar's 28 px), so it adds no layout shift.
- **Home CSS**: `home/v3/home.css` = `v2` plus about 2.5 KB raw of rules copied from `archive/v3/archive.css` (about 1.7 KB for the map, 0.8 KB for the bar) and the one-column grid [measured: the rules' bytes in `archive.css`]; about 32.3 KB raw, against the 30 KB target, reported.
- **Work HTML** gains nine rows and one line, about 2.5 KB raw [estimated]. `home/v2/work.css` adds the drawn `crow` part rules and `bmore` rules, about 1 KB raw [estimated].
- **Collection page**: a few bytes of copy either way [estimated].
- **Gate.** Lighthouse mobile on Home and Work before the pull request and again on staging; the command and values go in the pull request. A miss before the pull request stops it and goes to Fred with the figure; a miss on staging, after the merge, goes to Fred with the figure and keeps the change from being archived until a follow-up fixes it.
- **Other rules.** No new script, no other origin. Colours only from tokens: the copied rules use `var(--…)` only. Changed stylesheets get new versioned paths. No easter egg is added; the atlas and the holders are figures (invariant 8). The indexing table is unchanged: no route is added or changed.

## Build measurements

Fred approved the proposal on 2026-12-08 as "570a: approve, budget wins": the build passes the page budget or drops the Home map. It passes, so the map stays.

- **Local set-up [measured, 2026-12-08]:** `wrangler dev --local --env staging` on this Mac with a scratch D1 (all migrations, `br-an` open, a publication with `collections_open` 1); `gzip -c` for the compressed sizes; machine load average 24 to 45 during the runs.
- **HTML:** Home 33,859 B raw and 8,929 B gzip at `d8a9090`, 83,504 B and 17,021 B after (+49,645 B raw, +8,092 B gzip), under the 90 KB raw target. Work 22,567 B and 6,338 B before, 25,094 B and 6,980 B after.
- **Stylesheets:** `home/v3/home.css` 32,153 B raw (7,222 B gzip; `v2` 29,815 B), over the 30 KB target by 2,153 B; `home/v2/work.css` 23,718 B (`v1` 23,136 B).
- **Worker bundle** (`wrangler deploy --dry-run`): `index.js` 2,832,408 B before, 2,836,361 B after (+3,953 B); upload 2,816.70 KiB to 2,820.56 KiB (gzip 583.19 to 584.06 KiB).
- **Render:** the map and the holders bar take 1.5 ms per render in Node on this Mac (esbuild bundle of `WorldMap` and `HolderBar`, 500 runs); Work's ranking 0.07 ms, once per isolate. Local time to first byte was too noisy under the machine's load to separate a difference of this size. Whole-page CPU for Home and Work waits for staging's Workers metrics (task 5.6).
- **Lighthouse 13.7.0 mobile** (performance only, simulated throttling, headless Chrome, three runs, median): Home 98, LCP 2.25 s, CLS 0 (runs 98/2.25 s, 97/2.40 s, 100/1.27 s); Work 100, LCP 0.94 s, CLS 0 (100/0.94 s, 100/0.94 s, 99/2.00 s). Both meet the release gate (at least 95, LCP at most 2.5 s, CLS at most 0.1). Staging values stay owed (task 5.6).
- **`/archive` unchanged by the refactor:** with `br-an` and `us-bluebook` open and `uk-paper` paused, `/archive` and `/archive?by=collection` were byte-identical before and after task 1.1 (122,460 B and 66,784 B); the parent rule removed no row there, since no child of `C0047` is among the six largest. The new mappings then take `C0586` out of "Catalogued, not open" when `us-bluebook` is open.
- **Mappings (task 1.2):** the staging registry (`stillaloneorg/index-staging`, `projects/`) holds `br-an` (kept at `C0047`), `us-bluebook` and `us-bluebook-load` (a draft load test of the same records). Both Blue Book collections map to `C0586`, the sanitized case files (series 597821, ≈128,700 pages measured; the registry's 128,733 pages). `us-bluebook` also draws on series 595175 (`C0592`, administrative files, no page figure) and 23857152 (`C0579`, OSI records, 8,984 digital objects): one entry per collection is all `projects.json` holds, so those two stay listed as catalogued; `C0579` is fifth on Work's list.

## Build review

One read-only review by GPT-6.2 Astra (high, account C) of the build diff; output in the job's `build-fill-home-and-work-panels.astra.out.md`.

- Accepted: test the exclusion of mapped entries and their children against the whole ranking, not the nine shown (6); check the copied map rules by their declarations and breakpoints, not as strings (7); task 5.4 stays open until whole-page render CPU is read on staging, since the build measured the added parts alone (8); keep the file table on a page past the last, so its "File reference" sort link stays (9).
- Diff-only re-read: 6 and 9 resolved, declines 1 and 2 judged sound; 7 tightened after it (the desktop rules must sit outside every breakpoint) and 8 left task 5.4 open. It held its view on 3 to 5; they stay declined for the reasons below and go to Fred as findings.
- Declined: `/archive` ranking with every mapping (1): `/archive` reads the registry and lists a draft or approved collection's entry as "Catalogued, not open", which is true, and task 1.1 keeps `/archive` byte-identical; Work uses every mapping only because it makes no read. Page 2 of a collection with no files (2): "No files listed yet." stays as the unchanged zero-files state. Count and rows in one batch (3): a file landing between two reads is rare and a reload corrects it, the same as before. `work.js` with contests present or a failed project read (4, 5): those paths are unchanged since `add-home-and-work`, the server hides the list on a submitted search, and the design changes no script; the test proves what this change adds, that the rows and the "+ N more" line sit inside the list the script hides.

## Risks / Trade-offs

- [Home's raw HTML grows about 50 KB] → about 5 KB gzip, below the fold, fixed heights; Lighthouse decides, and a miss goes to Fred before merge.
- [Without the hover card, a pointer user sees the circle's native title, not the drawn card] → accepted; the circle's link leads to `/archive`'s full card.
- [A collection added to the registry without a `projects.json` mapping is listed as catalogued on Work and `/archive`] → visible, recoverable by adding the mapping; recorded here.
- [A registry collection drawn from several catalogue entries keeps all but one listed as catalogued (`us-bluebook`: `C0579` and `C0592`)] → accepted for this change; a list-valued mapping is a follow-up for Fred.
- [The 19 entries without a kind are not in the bar] → same as `/archive`; the bar's aria label lists the nine counts it draws.

## Review

One read-only review by GPT-6.2 Astra (high, account C) of the proposal diff; output in the job's `propose-fill-home-and-work-panels.astra.out.md`.

- Accepted: the strip counts the published `collections_open`, not the project rows (1); `projects.json` maps only `br-an`, so registry collections would be listed as unopened; mappings added and parents excluded (2); "Pages built as the approved mockups" modified to admit these departures (3); the "+ N more" line moved inside `#docsComing` so it hides with the list (5); the missing `crow` part rules and the visible key on phones (6); "No files on this page." past the last page (7); " pages" after a bare figure and "and international bodies" with `INT` out of M (8); measured CPU and code bytes instead of promises (9); `/archive?by=collection` in the comparison and the old test assertions updated (10); `archive.js` is 6,254 B, `check-signoff.sh` takes its base and head, Lighthouse again on staging (11).
- Declined in part: reading paused collections on Work (4). Excluding every entry mapped to a registry collection, whatever its state, fixes the paused case with no read at all, which is smaller.
- Diff-only re-read: 1 to 7, 10 and 11 resolved, and the decline of 4 judged sound. Fixed after it: the size line keeps the holder's own unit and adds " pages" only to a bare figure, and `INT` is out of M (8); unmeasured bytes are tagged as estimates (9); catalogue figures that equal mockup numbers are real data under "No sample data" (12); the proposal's impact line matches task 1.1 (13); what a staging Lighthouse miss blocks (14).

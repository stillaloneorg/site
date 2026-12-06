import { ContestBody, RoundStrip } from "./page";
import type { Batch, Entry, Round } from "./validate";
import type { ContestProject, EntryRow, PublicKit, SavedRound, StripRead } from "./read";
import kitFile from "../../test/fixtures/contests/kits/radio-m072/kit.json";
import announced from "../../test/fixtures/contests/rounds/announced.json";
import open from "../../test/fixtures/contests/rounds/open.json";
import preparing from "../../test/fixtures/contests/rounds/preparing.json";
import scoring from "../../test/fixtures/contests/rounds/scoring.json";
import paused from "../../test/fixtures/contests/rounds/paused.json";
import empty from "../../test/fixtures/contests/rounds/empty.json";
import scored from "../../test/fixtures/contests/rounds/scored.json";
import corrected from "../../test/fixtures/contests/rounds/corrected.json";
import entry1 from "../../test/fixtures/contests/entries/1.json";
import entry2 from "../../test/fixtures/contests/entries/2.json";
import entry3 from "../../test/fixtures/contests/entries/3.json";
import batch from "../../test/fixtures/contests/checking/batch-001.json";

// Staging only: invented public fixtures, never production or private result records.
export function ContestGallery() {
  const kit = kitFile as PublicKit;
  const fixtures = [null, announced, open, preparing, scoring, paused, empty, scored, corrected] as (Round | null)[];
  const authors = { "80001": "invented-author-1", "80002": "invented-author-2", "80003": "invented-author-3" };
  const project: ContestProject = { id: open.project, state: "open", data: { title: "Invented radio contest", kit: { sha256: open.kit_sha256 } } };
  const rows: EntryRow[] = ([entry1, entry2, entry3] as Entry[]).map((entry, index) => ({ entry, pr: entry.pr,
    author_id: 80001 + index, login: authors[String(80001 + index) as keyof typeof authors],
    heads: [{ id: index + 1, pr: entry.pr, head: entry.revisions[0].revision, base: "a".repeat(40), state: "open", closed_at: null,
      project: project.id, kit: open.kit, author_id: 80001 + index, observed_at: 1796601001 + index }] }));
  const variants: { project: ContestProject; strip: StripRead | null; kit: PublicKit | null; rounds: SavedRound[] | null }[] = fixtures.map(round => ({
    project: round ? project : { ...project, state: "approved" },
    strip: { round, received: round?.received.length ?? 0, updated: 1796601480, refused: null }, kit: round ? kit : null,
    rounds: round ? [{ value: round, commit: "e".repeat(40), refused: null, authors }] : [],
  }));
  variants.push({ ...variants[2], project: { ...project, state: "paused" } }, { ...variants[2], strip: null },
    { ...variants[2], kit: null }, { ...variants[2], project: { ...project, data: { ...project.data, kit: { sha256: "9".repeat(64) } } } });
  return <section><h2 class="wrap">Detector contests</h2><p class="wrap">Mockup · design fixtures, not real results</p>
    <link rel="stylesheet" href="/assets/contests/v1/contests.css" />
    {variants.map((variant, i) => <div class="wrap contest-page" id={`contest-fixture-${i}`}><RoundStrip {...variant}
      at={i === 2 ? 1796601400 : 1796601660} /></div>)}
    <ContestBody {...variants[8]} rows={rows} history={{ state: "out", login: "", author: null, rows: [], more: false }}
      batches={[batch as Batch]} at={1796601660} heading="h3" />
  </section>;
}

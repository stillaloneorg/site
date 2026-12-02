export type Kind = "reading" | "settling" | "translation" | "arbitration" | "bilingual_passage"
  | "check" | "science_decision" | "dispute_review" | "dispute_accepted";
export type BoardId = "overall" | "reading" | "settling" | "translating" | "side_track";
export type Part = Exclude<BoardId, "overall"> | "disputes";
export type View = "people" | "teams";
export type Period = "month" | "all";
export type Scope = { view: View; period: Period; collection: string | null };

export const openedKinds: readonly Kind[] = ["reading", "settling"];
export const boards: readonly { id: BoardId; title: string; kinds: readonly Kind[]; places: number }[] = [
  { id: "overall", title: "Overall", places: 20, kinds: [
    "reading", "settling", "translation", "arbitration", "bilingual_passage",
    "check", "science_decision", "dispute_review", "dispute_accepted",
  ] },
  { id: "reading", title: "Reading", places: 10, kinds: ["reading"] },
  { id: "settling", title: "Settling", places: 10, kinds: ["settling"] },
  { id: "translating", title: "Translating", places: 10, kinds: ["translation", "arbitration", "bilingual_passage"] },
  { id: "side_track", title: "Side track", places: 10, kinds: ["check", "science_decision"] },
];

export type GroupedRow = {
  person: string;
  handle: string | null;
  deleted: number;
  team: string | null;
  team_name: string | null;
  work: string;
  collection: string;
  this_month: number;
  points: number;
  units: number;
};
export type Kept = { month: string; asOf: number; rows: GroupedRow[] };

export function clearKept(): void {
  throw new Error("not built");
}

export async function readBoards(db: D1Database, at: number): Promise<Kept | null> {
  throw new Error("not built");
}

export type Entry = {
  id: string;
  name: string;
  place: number;
  points: number;
  units: Partial<Record<Kind, number>>;
  parts?: Partial<Record<Part, number>>;
};
export type Board = {
  id: BoardId;
  title: string;
  open: boolean;
  entries: Entry[];
  moreTied: number;
  ranking: Entry[];
};

export function buildBoards(kept: Kept, scope: Scope, opened?: readonly Kind[]): Board[] {
  throw new Error("not built");
}

export function leader(board: Board): { first: Entry; tied: number } | null {
  throw new Error("not built");
}

export function normaliseHandle(find: string): string | null {
  throw new Error("not built");
}

export type Season = { month: string; start: number; end: number };
export type Placing = {
  status: "placed" | "no_place" | "unknown" | "unavailable";
  boards: Partial<Record<BoardId, { place: number; points: number; toNext?: number }>>;
  kinds: Partial<Record<Kind, { points: number; units: number }>>;
  season: Season;
  asOf: number | null;
  url: string;
};

export async function placing(db: D1Database, target: {
  period: Period; collection: string | null; at: number; opened?: readonly Kind[];
} & ({ person: string } | { handle: string } | { team: string })): Promise<Placing> {
  throw new Error("not built");
}

import { personLines } from "../desk/settle";
import { languages } from "../desk/flags";
import { utc } from "../pages/status";

export const n = (value: number) => value.toLocaleString("en-US");
export const words = (value: number, word: string) => `${n(value)} ${word}${value === 1 ? "" : "s"}`;
export const time = (at: number) => utc(at).slice(11);
// The desk's rule (`needsEnglish` in src/desk/reading.ts): "en" or "en-*", in any case, opens no English round.
export const isEnglish = (code?: string) => /^en(?:-|$)/i.test(code ?? "");
export const languageName = (code: string) => ({ en: "English", da: "Danish", ...languages })[code] ?? code;
export const documentName = (id: string) => id.replace(/\/(d\d+)$/, " · $1");

export const isNew = (opened: number | null, at: number) => opened !== null && at >= opened && at - opened < 14 * 86400;
export const agentLine = (url: string) => `Read ${new URL(url).origin}/agents.txt and follow it.`;

// Review already excludes pages read by the person's own agents. Keep an unread count distinct from zero.
export async function readLines(db: D1Database, person: string) {
  const result = await personLines(db, person, null).catch(() => null);
  if (!result) return { lines: null, collections: null };
  const offered = Object.values(result.by);
  return { lines: offered.reduce((sum, value) => sum + value, 0), collections: offered.filter(value => value > 0).length };
}

export type Project = { id: string; data: { title?: string; holder?: string; language?: string; holder_units?: string;
  unit_total?: number; unit?: string; famous_cases?: string[] }; opened: number | null };
export async function readProjects(db: D1Database): Promise<Project[] | null> {
  try {
    const { results } = await db.prepare(`SELECT p.id, p.data,
      (SELECT unixepoch(json_extract(e.detail, '$.merged_at')) FROM events e
        WHERE e.kind = 'registry' AND e.action = 'open' AND e.collection = p.id ORDER BY e.id LIMIT 1) AS opened
      FROM projects p WHERE p.kind = 'collection' AND p.state = 'open' ORDER BY opened, p.id`)
      .all<{ id: string; data: string; opened: number | null }>();
    return results.map(row => ({ ...row, data: JSON.parse(row.data) }));
  } catch { return null; }
}

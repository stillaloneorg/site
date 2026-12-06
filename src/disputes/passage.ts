import { settledPage } from "../desk/settle";
import { englishDocument } from "../desk/translation";

export const publishedRights = `u.text_use = 'publish' AND p.state IN ('open', 'paused')
  AND NOT EXISTS (SELECT 1 FROM units held INDEXED BY units_document
    WHERE held.document = u.document AND held.text_use = 'held')
  AND EXISTS (SELECT 1 FROM events e WHERE e.kind = 'finished'
    AND e.idem_key = 'publication:' || u.document || ':1')`;

type Target = { document: string; side: "original" | "english"; page: string; first: string; last: string };
type EnglishBlock = NonNullable<Awaited<ReturnType<typeof englishDocument>>>[number];
type Passage = { revision: 1; collection: string; language: string | null; lines: [string, string];
  labels: string[]; before: string; source?: string; block?: string; english?: EnglishBlock };
type Refusal = { status: "not_published" } | { status: "bad_submission"; field: "first" | "last" };

export async function publishedPassage(db: D1Database, scans: R2Bucket, input: Target): Promise<Passage | Refusal> {
  const unit = await db.prepare(`SELECT u.collection, p.data ->> '$.language' AS language
    FROM units u JOIN projects p ON p.id = u.collection
    WHERE u.id = ? AND u.document = ? AND ${publishedRights}`)
    .bind(input.page, input.document).first<{ collection: string; language: string | null }>();
  if (!unit) return { status: "not_published" };
  const page = await settledPage(db, scans, input.page);
  if (!page) return { status: "not_published" };
  const lines = page.text.split("\n");
  const labels = lines.map((line, i) => line.trim() ? "l" + (i + 1) : null);
  const first = labels.indexOf(input.first), last = labels.indexOf(input.last);
  if (first < 0) return { status: "bad_submission", field: "first" };
  if (last < first) return { status: "bad_submission", field: "last" };
  const base = { revision: 1 as const, ...unit, labels: labels.filter(label => label !== null) };
  if (input.side === "original") return { ...base, lines: [input.first, input.last], before: lines.slice(first, last + 1).join("\n") };
  const english = await englishDocument(db, scans, input.document);
  if (english === null) return { status: "not_published" };
  const block = english.find(b => b.page === input.page && b.lines[0] <= first + 1 && b.lines[1] >= first + 1);
  if (!block) return { status: "bad_submission", field: "first" };
  if (last + 1 > block.lines[1]) return { status: "bad_submission", field: "last" };
  return { ...base, lines: ["l" + block.lines[0], "l" + block.lines[1]], before: block.english, source: block.source, block: block.id, english: block };
}

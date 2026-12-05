// After add-document-descriptions lands, check its column names against this file;
// title_en is the printed title until that change renames it to printed_title.
export const descriptionColumns = [
  "title", "title_en", "date", "issuer", "summary", "facts_sentence", "summary_reported_at",
  "doc_type", "event_date", "place", "region", "sighting_country", "named_case", "sightings", "conclusion",
] as const;

export type DescriptionRow = {
  [Column in Exclude<typeof descriptionColumns[number], "summary_reported_at">]: string | null;
} & { summary_reported_at: number | null };

// Alias the copy as c and bind the snapshot S to the single placeholder.
export const currentPublicCopy = `c.state = 'ready' AND c.finished_at <= ?
  AND c.revision = (SELECT max(revision) FROM copies r WHERE r.document = c.document AND r.state = 'ready')
  AND NOT EXISTS (SELECT 1 FROM units h WHERE h.document = c.document AND h.text_use = 'held')
  AND EXISTS (SELECT 1 FROM projects p WHERE p.id = c.collection AND p.kind = 'collection'
    AND p.state IN ('open', 'paused'))`;

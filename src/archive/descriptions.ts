export const descriptionColumns = ["title", "printed_title", "date", "issuer", "tags", "summary", "summary_source", "facts_sentence", "summary_reported_at"] as const;

export type DescriptionRow = Record<Exclude<typeof descriptionColumns[number], "summary_reported_at">, string | null> & {
  summary_reported_at: number | null;
};
export type Description = {
  title: string | null;
  printed_title: string | null;
  date: string | null;
  issuer: string | null;
  tags: { kind: "date" | "place" | "organisation" | "case"; text: string }[] | null;
  summary: string | null;
  summaryLine: string | null;
};

export function readDescription(row: DescriptionRow | null): Description {
  let tags: Description["tags"] = null;
  try {
    const value = JSON.parse(row?.tags ?? "null");
    if (Array.isArray(value) && value.every(tag => tag !== null && typeof tag === "object" &&
        ["date", "place", "organisation", "case", "person"].includes(tag.kind) && typeof tag.text === "string")) {
      tags = value.filter(tag => tag.kind !== "person").map(({ kind, text }) => ({ kind, text }));
    }
  } catch { /* A malformed description leaves its place empty. */ }
  let summary: string | null = null, summaryLine: string | null = null;
  if (row && (row.summary_reported_at !== null || row.summary_source === "facts")) {
    summary = row.facts_sentence;
    summaryLine = "Summary built from the document's facts.";
  } else if (row && (row.summary_source === "r1" || row.summary_source === "r2") && row.summary?.trim()) {
    summary = row.summary;
    summaryLine = "Summary written by an agent.";
  }
  return {
    title: row?.title ?? null, printed_title: row?.printed_title ?? null,
    date: row?.date && /^\d{4}(-\d{2}(-\d{2})?)?$/.test(row.date) ? row.date : null,
    issuer: row?.issuer ?? null, tags, summary, summaryLine,
  };
}

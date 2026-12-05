export const descriptionColumns = ["title", "title_en", "date", "issuer", "tags"] as const;

export type Description = {
  title: string | null;
  title_en: string | null;
  date: string | null;
  issuer: string | null;
  tags: { kind: "date" | "place" | "organisation" | "case" | "person"; text: string }[] | null;
};

export function readDescription(row: Record<typeof descriptionColumns[number], string | null>): Description {
  let tags: Description["tags"] = null;
  try {
    const value = JSON.parse(row.tags ?? "null");
    if (Array.isArray(value) && value.every(tag => tag !== null && typeof tag === "object" &&
        ["date", "place", "organisation", "case", "person"].includes(tag.kind) && typeof tag.text === "string")) {
      tags = value.map(({ kind, text }) => ({ kind, text }));
    }
  } catch { /* A malformed description leaves its place empty. */ }
  return {
    title: row.title, title_en: row.title_en,
    date: row.date !== null && /^\d{4}(-\d{2}(-\d{2})?)?$/.test(row.date) ? row.date : null,
    issuer: row.issuer, tags,
  };
}

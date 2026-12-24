// A document returned with 'boundary' waits for its file's next cut; the file's other documents do not (RC1a).
// `document` is a SQL expression. Files never cut, or that gained pages, wait whole on files.cut_at IS NULL.
export const waitsForRecut = (document: string) => `EXISTS (SELECT 1 FROM recuts rc WHERE rc.document = ${document})`;

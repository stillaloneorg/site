-- Each page's kind as its cutter named it (route-pages-by-kind D-1, D-2), NULL when no cut named it.
-- document_handwritten is 1 on every page of a document with a handwritten_text or form_handwritten page,
-- so the first-read skip tests the candidate's own row instead of walking its document's pages.
ALTER TABLE units ADD COLUMN page_kind TEXT CHECK (page_kind IN ('typed_text', 'typeset_text', 'computer_printout',
  'teletype', 'form_typed', 'form_handwritten', 'handwritten_text', 'table', 'card', 'cover_sheet', 'photograph',
  'drawing', 'map', 'blank', 'mixed'));
ALTER TABLE units ADD COLUMN document_handwritten INTEGER NOT NULL DEFAULT 0
  CHECK (document_handwritten IN (0, 1));

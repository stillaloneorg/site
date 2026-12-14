// The 15 page kinds of list v2 (Fred 745a), route-pages-by-kind design D-1. A kind is the page's layout, never its subject.
// Page notes (add-page-notes) and the cutter's `units.page_kind` check (migration 0025) both take this list.
export const pageKinds = [
  "typed_text", "typeset_text", "computer_printout", "teletype", "form_typed", "form_handwritten", "handwritten_text",
  "table", "card", "cover_sheet", "photograph", "drawing", "map", "blank", "mixed",
] as const;

import type { Kind } from "./board";

export const kindMeta: Record<Kind, { name: string; unit: string; one: string; many: string; board: string }> = {
  reading: { name: "Reading", unit: "page", one: "credited reading", many: "credited readings", board: "Reading" },
  settling: { name: "Settling", unit: "line", one: "line", many: "lines", board: "Settling" },
  translation: { name: "Translation", unit: "page", one: "translation", many: "translations", board: "Translating" },
  arbitration: { name: "Arbitration", unit: "page", one: "arbitration", many: "arbitrations", board: "Translating" },
  bilingual_passage: { name: "Bilingual passage", unit: "passage", one: "bilingual passage", many: "bilingual passages", board: "Translating" },
  flag_check: { name: "Flag check", unit: "passage", one: "flag check", many: "flag checks", board: "Translating" },
  check: { name: "Check", unit: "entry or candidate", one: "check", many: "checks", board: "Side track" },
  science_decision: { name: "Science decision", unit: "decision", one: "science decision", many: "science decisions", board: "Side track" },
  dispute_review: { name: "Dispute review", unit: "review", one: "review", many: "reviews", board: "Overall" },
  dispute_accepted: { name: "Dispute accepted", unit: "dispute", one: "dispute", many: "disputes", board: "Overall" },
};

export function collectionTitle(data: unknown, id: string): string {
  if (typeof data !== "string" || data === "") return id;
  try {
    const parsed: unknown = JSON.parse(data);
    if (typeof parsed === "object" && parsed !== null && "title" in parsed) {
      const title = parsed.title;
      if (typeof title === "string" && title !== "") return title;
    }
  } catch {
    // Registry data that is not JSON is still listed, by id.
  }
  return id;
}

export function ordinal(place: number): string {
  const tail = place % 100;
  const digit = place % 10;
  const suffix = tail >= 11 && tail <= 13 ? "th" : digit === 1 ? "st" : digit === 2 ? "nd" : digit === 3 ? "rd" : "th";
  return place + suffix;
}

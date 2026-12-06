const rates = {
  reading: 10,
  settling: 10,
  translation: 5,
  arbitration: 3,
  flag_check: 3,
  description_check: 3,
  bilingual_passage: 20,
  dispute_review: 10,
  dispute_accepted: 10,
  check: 5,
  science_decision: 10,
  contest: 0,
} as const;

export type Work = keyof typeof rates;

export function pointsPerUnit(work: Work): number {
  return rates[work];
}

type WorkEvent = { kind: string; action: string; result?: string; verdict?: string; programHash?: string };

export function acceptance(work: Work, event: WorkEvent): "on_settlement" | "now" | "none" {
  switch (work) {
    case "reading":
    case "translation":
    case "arbitration":
    case "description_check":
    case "check":
    case "flag_check":
      if (event.kind !== "work" || event.action !== work || event.result !== "passed_checks") return "none";
      return work === "reading" ? "on_settlement" : "now";
    case "settling":
      return event.kind === "decision" && event.action === "line_settled" ? "now" : "none";
    case "bilingual_passage":
      return event.kind === "decision" && event.action === "passage_decided" ? "now" : "none";
    case "dispute_review":
      return event.kind === "dispute" && event.action === "vote" ? "on_settlement" : "none";
    case "dispute_accepted":
      return event.kind === "dispute" && event.action === "closed" && event.verdict === "accept" ? "now" : "none";
    case "science_decision":
      return event.kind === "decision" ? "now" : "none";
    case "contest":
      return event.kind === "work" && event.action === "contest" && event.programHash ? "now" : "none";
  }
}

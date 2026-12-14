import benchmark from "./data.json";
import { models, name, ranked, type Row } from "./page";
import { topTier, topTierModels } from "../science/rule";

export type Provider = "Anthropic" | "OpenAI" | "Google" | "xAI" | "Meta";
export type Kind = "reading" | "translation" | "arbitration" | "third_reading" | "flag_check";

export function recommend(provider: Provider, kind: Kind, rows: Row[] = benchmark.rows): string {
  const eligible = topTierModels.some(model => models.get(model)?.[1] === provider);
  if ((kind === "third_reading" || kind === "flag_check") && !eligible) return "Not eligible";
  // UAP-Bench v2 measures reading only; translation, arbitration and flag checks have no measure yet.
  if (kind === "arbitration" || kind === "flag_check" || kind === "translation") return "Not measured yet";
  const score = (row: Row) => row.combined;
  const candidates = rows.filter(row => ranked(row) && models.get(row.model)?.[1] === provider
    && (kind !== "third_reading" || topTier(row.model))
    && typeof score(row) === "number" && Number.isFinite(score(row)));
  candidates.sort((a, b) => score(b)! - score(a)! || b.combined! - a.combined! || a.row.localeCompare(b.row));
  const best = candidates[0];
  return best ? `${name(best.model)} (${best.effort}) · ${score(best)!.toFixed(1)}` : "Not measured yet";
}

// route-pages-by-kind D-3 (Fred 735a): changed only by a reviewed change.
export const handwrittenBar = 52;

// A model is below the bar when its rows' mean handwritten index, every effort counted once, is under it.
// A model with no rows is never below it; the declared effort does not matter.
export function belowHandwrittenBar(model: string | null | undefined, rows: Row[] = benchmark.rows): boolean {
  const scores = rows.filter(row => model != null && row.model === model.toLowerCase())
    .map(row => row.kinds?.handwritten).filter((score): score is number => typeof score === "number");
  return scores.length > 0 && scores.reduce((sum, score) => sum + score, 0) / scores.length < handwrittenBar;
}

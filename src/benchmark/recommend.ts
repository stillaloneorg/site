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

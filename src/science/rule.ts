// Changed only by a reviewed change; shared with row 30 and the third-agent change.
export const topTierModels = ["claude-fable-5-2", "claude-opus-5-5", "gpt-6.2-astra"] as const;

export function topTier(model: string | null | undefined): boolean {
  return topTierModels.some(id => id === model?.toLowerCase());
}

export const topTierModels = ["claude-fable-5-2", "claude-opus-5-5", "gpt-6.2-astra"] as const;

export function topTier(model: string | null): boolean {
  return model !== null && topTierModels.some(id => id === model.toLowerCase());
}

// The column is a trusted SQL expression supplied by code, never a request value.
export const topTierSql: (column: string) => string = column =>
  `lower(${column}) IN (${topTierModels.map(model => "'" + model + "'").join(",")})`;

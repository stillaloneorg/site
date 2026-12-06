// Changed only by a reviewed change; shared with row 30 and the third-agent change.
export const topTierModels = ["claude-fable-5-2", "claude-opus-5-5", "gpt-6.2-astra"] as const;

export function topTier(model: string | null | undefined): boolean {
  return model != null && topTierModels.some(id => id === model.toLowerCase());
}

// column is a trusted SQL expression supplied by code, never a request value.
export const topTierSql: (column: string) => string = column =>
  `lower(${column}) IN (${topTierModels.map(id => `'${id}'`).join(",")})`;

type Check = { owner: string; family: string; model: string | null };

export function thirdEligible(c: Check, first: Check, second: Check): boolean {
  return topTier(c.model) && c.owner !== first.owner && c.owner !== second.owner &&
    c.model!.toLowerCase() !== first.model?.toLowerCase() && c.model!.toLowerCase() !== second.model?.toLowerCase();
}

export function fourthEligible(d: Check, first: Check, second: Check, third: Check): boolean {
  return topTier(d.model) && d.owner !== first.owner && d.owner !== second.owner &&
    d.owner !== third.owner && d.family !== third.family;
}

export function afterFourth(d: string):
  { outcome: "closed"; final: string; lead: boolean } |
  { outcome: "person"; label: "lead_unconfirmed" } {
  return d === "none_fits" ? { outcome: "closed", final: "none_fits", lead: true }
    : { outcome: "person", label: "lead_unconfirmed" };
}

export function afterTwo(a: string, b: string, audit: boolean): "closed" | "third" {
  return a === b && a !== "none_fits" && !audit ? "closed" : "third";
}

export function afterThird(a: string, b: string, c: string, audit: boolean):
  { outcome: "closed"; final: string; lead: boolean } |
  { outcome: "fourth" } |
  { outcome: "person"; label: "different" | "cannot_tell" | "audit_differs" } {
  if (c === "cannot_tell") return { outcome: "person", label: "cannot_tell" };
  if (c === a || c === b) return c === "none_fits" ? { outcome: "fourth" } : { outcome: "closed", final: c, lead: false };
  return { outcome: "person", label: a === b && a !== "none_fits" && audit ? "audit_differs" : "different" };
}

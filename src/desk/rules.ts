import * as layout2 from "./compare";
import * as layout3 from "./layout-3";
import * as layout4 from "./layout-4";
import * as layout5 from "./layout-5";
import * as layout6 from "./layout-6";
import type { Closed } from "./compare";

// A page keeps the rule its E4 event names; new comparisons use the current rule.
export type Rule = Omit<typeof layout2, "rule" | "W"> & { rule: string; W: number };
const rules: Record<string, Rule> = { "layout-2": layout2, "layout-3": layout3, "layout-4": layout4, "layout-5": layout5, "layout-6": layout6 };
export const current: Rule = layout6;

export function ruleOf(name: string | null | undefined): Rule | undefined {
  return typeof name === "string" && Object.hasOwn(rules, name) ? rules[name] : undefined;
}

export function ruleNamed(name: string | null | undefined): Rule {
  const found = ruleOf(name);
  if (!found) throw new Error("comparison rule unknown: " + name);
  return found;
}

export function settledText(a: string, b: string, given: string, lines: Closed[]) {
  return ruleNamed(given).settledText(a, b, given, lines);
}

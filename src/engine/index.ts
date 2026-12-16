// Public entry point of the rules engine. UI code calls computeSheet() and
// renders the result using the ruleset's layout; it never does rules math.
import { Calc, type Breakdown } from "./calc";
import type { Character } from "./character";
import type { Ruleset } from "./ruleset";
import { dc20_0_10_5 } from "./rulesets/dc20-0.10.5";

export const RULESETS: Record<string, Ruleset> = {
  [dc20_0_10_5.id]: dc20_0_10_5,
};
export const LATEST_RULESET = dc20_0_10_5.id;

export interface ComputedSheet {
  ruleset: Ruleset;
  values: Record<string, number>;
  breakdown: Record<string, Breakdown>;
  warnings: string[];
}

export function getRuleset(id: string): Ruleset {
  return RULESETS[id] ?? RULESETS[LATEST_RULESET];
}

export function computeSheet(c: Character): ComputedSheet {
  const ruleset = getRuleset(c.ruleset);
  const calc = new Calc(c.modifiers, c.overrides);
  const warnings = ruleset.derive(c, calc);
  if (!RULESETS[c.ruleset]) warnings.unshift(`Unknown ruleset "${c.ruleset}", showing ${ruleset.label}.`);
  return { ruleset, values: calc.values, breakdown: calc.breakdown, warnings };
}

export type { Modifier, Breakdown } from "./calc";
export type { Ruleset } from "./ruleset";

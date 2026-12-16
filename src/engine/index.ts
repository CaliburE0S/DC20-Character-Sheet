// Public entry point of the rules engine. UI code calls computeSheet() and
// renders the result using the ruleset's layout; it never does rules math.
import { Calc, type Breakdown, type Modifier } from "./calc";
import type { Character } from "./character";
import type { Ruleset } from "./ruleset";
import { dc20_0_10_5 } from "./rulesets/dc20-0.10.5";
import { dc20_0_11 } from "./rulesets/dc20-0.11";

export const RULESETS: Record<string, Ruleset> = {
  [dc20_0_10_5.id]: dc20_0_10_5,
  [dc20_0_11.id]: dc20_0_11,
};
/** Default for new characters. Preview rulesets are never the default. */
export const LATEST_RULESET = dc20_0_10_5.id;
/** Rulesets players can pick: stable ones, plus previews when the GM allows them. */
export function selectableRulesets(allowPreview: boolean): Ruleset[] {
  return Object.values(RULESETS).filter((r) => allowPreview || !r.preview);
}

export interface ComputedSheet {
  ruleset: Ruleset;
  values: Record<string, number>;
  breakdown: Record<string, Breakdown>;
  warnings: string[];
  attacks: Attack[];
}

export function getRuleset(id: string): Ruleset {
  return RULESETS[id] ?? RULESETS[LATEST_RULESET];
}

/** Equipped gear becomes ordinary modifiers, labeled with the item name. */
export function equipmentModifiers(c: Character): Modifier[] {
  const out: Modifier[] = [];
  for (const e of c.equipment) {
    if (!e.equipped) continue;
    const label = e.name || e.kind;
    if (e.pdBonus) out.push({ id: `eq-${e.id}-pd`, label, target: "pd", op: "add", value: e.pdBonus, enabled: true });
    if (e.adBonus) out.push({ id: `eq-${e.id}-ad`, label, target: "ad", op: "add", value: e.adBonus, enabled: true });
  }
  return out;
}

export interface Attack {
  id: string;
  name: string;
  /** total modifier for the attack check */
  attack: number;
  /** the character's attack check before the weapon's own bonus */
  base: number;
  weaponBonus: number;
  damage: string;
}

export function computeSheet(c: Character): ComputedSheet {
  const ruleset = getRuleset(c.ruleset);
  const calc = new Calc([...equipmentModifiers(c), ...c.modifiers], c.overrides);
  const warnings = ruleset.derive(c, calc);
  if (!RULESETS[c.ruleset]) warnings.unshift(`Unknown ruleset "${c.ruleset}", showing ${ruleset.label}.`);
  const attacks: Attack[] = c.equipment
    .filter((e) => e.kind === "weapon" && e.equipped)
    .map((e) => ({ id: e.id, name: e.name || "Weapon", attack: calc.values.attack + e.attackBonus, base: calc.values.attack, weaponBonus: e.attackBonus, damage: e.damage }));
  return { ruleset, values: calc.values, breakdown: calc.breakdown, warnings, attacks };
}

export type { Modifier, Breakdown } from "./calc";
export type { Ruleset } from "./ruleset";
export { attackOutcome, flatDamage, type AttackOutcome } from "./attack";
export { switchRuleset } from "./switchRuleset";

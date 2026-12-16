import type { Calc } from "./calc";
import type { Character } from "./character";

export interface AttackRules {
  /** natural d20 at or above this is a critical hit (hits, extra damage) */
  critOn: number;
  critDamage: number;
  /** natural d20 at or below this is a critical miss */
  critMissOn: number;
  /** +1 damage for every this many points the attack beats the defense (Heavy, Brutal, ...) */
  extraDamageEvery: number;
}

/** Everything version-specific lives behind this interface. */
export interface Ruleset {
  id: string;
  label: string;
  attributes: { key: string; label: string }[];
  skills: { key: string; label: string; attribute: string }[];
  /** UI layout: groups of stat keys with labels. The UI renders whatever this lists. */
  /** `columns` fixes the number of tiles per row (e.g. a stat and its tiers). */
  layout: { group: string; columns?: number; stats: { key: string; label: string; span?: number }[] }[];
  /** Rests and which resources each one refills to max (ported, not invented). */
  rests: { key: string; label: string; refill: ("hp" | "sp" | "mp" | "grit" | "restPoints")[] }[];
  /** Combat quick view: stats for its top row, then whole layout groups. */
  combat: { stats: string[]; groups: string[] };
  /** Condition names (and whether they stack), for the conditions tracker. No rules text. */
  conditions: { key: string; label: string; stackable: boolean }[];
  /** Attack outcome rules (ported from dc20rpg, not invented). */
  attackRules: AttackRules;
  /** Compute every derived stat. Must only call calc.stat / calc.get. */
  derive(c: Character, calc: Calc): string[];
}

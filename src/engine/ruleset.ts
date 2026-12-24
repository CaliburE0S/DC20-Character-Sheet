import type { Calc } from "./calc";
import type { EquipmentCatalog } from "./equipment";
import type { Character } from "./character";
import type { BuildRules, Pack } from "./build";

export interface AttackRules {
  /** natural d20 at or above this is a critical hit (hits, extra damage) */
  critOn: number;
  /** natural d20 at or below this is a critical miss */
  critMissOn: number;
  /** extra damage on a critical hit */
  critDamage(level: number): number;
  /** beat the defense by this much for a Heavy hit, twice this for a Brutal hit */
  tierStep: number;
  /** extra damage for a Heavy (1) or Brutal (2) hit */
  tierDamage(tier: 1 | 2, level: number): number;
  /** what a natural 1 means, shown after the roll */
  critMissNote?: string;
  /** if set: one more damage per this many points beyond Brutal */
  beyondBrutalEvery?: number;
}

/**
 * Where a condition's own-roll effect applies. Checks and saves by attribute
 * (`check.mig`, `save.agi`, `check.prime`), or `attack` for attack checks.
 */
export type RollScope = string;

/** One automatic effect of a condition (ported from dc20rpg status-config.mjs). */
export type ConditionEffect =
  /** add perStack x stacks to a stat (e.g. Doomed: max HP) */
  | { stat: string; perStack: number }
  /** ADV/DisADV on your own rolls in these scopes; X = stacks for stacking conditions */
  | { edge: "adv" | "dis"; on: RollScope[]; when?: string }
  /** you automatically fail rolls in these scopes */
  | { autoFail: RollScope[]; when?: string }
  /** your Speed is 0 */
  | { noMove: true };

export interface ConditionDef {
  key: string;
  label: string;
  stackable: boolean;
  /** one-line summary in our own words (not rulebook text) */
  summary?: string;
  effects?: ConditionEffect[];
}

export type ResourceKey = "hp" | "tempHp" | "sp" | "mp" | "grit" | "restPoints";

/** A stat change or roll edge from a "while active" state (Rage, a Monk Stance). */
export interface StateEffect {
  stats?: { stat: string; value: number }[];
  edges?: { edge: "adv" | "dis"; on: RollScope[]; label?: string }[];
  /** what the sheet can't apply, in our words */
  note?: string;
}
/** A state the player switches on and off during play. Shown when the character has one of `needs`. */
export interface StateDef extends StateEffect {
  key: string;
  label: string;
  needs: string[];
  /** only one state of a group at a time (Monk Stances) */
  group?: string;
  /** more effects while another feature is also active (Mystic Soul's Expert feature in a Stance) */
  addons?: (StateEffect & { needs: string })[];
}

/** Everything version-specific lives behind this interface. */
export interface Ruleset {
  id: string;
  label: string;
  /** a draft ruleset: only offered when the GM turns on preview rules */
  preview?: boolean;
  /** short notes on what this ruleset changes or still needs checking */
  notes?: string[];
  attributes: { key: string; label: string }[];
  skills: { key: string; label: string; attribute: string }[];
  /** Trade skills: mastery stored in `skills` under `trade.<key>`; several attributes = use the highest. */
  trades: { key: string; label: string; attributes: string[] }[];
  /** Languages: mastery (1 Limited, 2 Fluent) stored in `skills` under `lang.<key>`; `free` = known Fluent by everyone. */
  languages?: { key: string; label: string; group: string; free?: boolean }[];
  /** Resource tracks shown on the sheet, in order, with the stat holding each maximum. */
  /** `optional`: shown only while its max is above 0 (Grit from the Grit Talent). */
  resources: { key: ResourceKey; label: string; max?: string; optional?: boolean }[];
  /** Save points: extra points players put into attribute saves (0.11). */
  savePoints?: { perAttributeMax: number };
  /** UI layout: groups of stat keys with labels. The UI renders whatever this lists. */
  /** `columns` fixes the number of tiles per row (e.g. a stat and its tiers). */
  layout: { group: string; columns?: number; stats: { key: string; label: string; span?: number }[] }[];
  /** Rests and which resources each one refills to max (ported, not invented). */
  rests: { key: string; label: string; refill: ResourceKey[]; note?: string; clearTempHp?: boolean; clear?: string[] }[];
  /** Combat quick view: stats for its top row, then whole layout groups. */
  combat: { stats: string[]; groups: string[] };
  /** Conditions for the tracker, with a one-line summary and their automatic effects. */
  conditions: ConditionDef[];
  /** Compendium index for the character creator (names and numbers only). */
  pack?: Pack;
  /** one-line explanation of a stat or resource, for new players */
  help?: (key: string) => string | undefined;
  /** weapons, armor, shields and focuses from the rulebook's tables */
  equipment?: EquipmentCatalog;
  buildRules?: BuildRules;
  /** Attack outcome rules (ported from dc20rpg, not invented). */
  attackRules: AttackRules;
  /** Death's Door (0.11 p. 35-36): what happens at 0 HP, and what a Death Save roll means. */
  deathsDoor?: { exhaustion: number; note: string; saveOutcome(total: number, natural: number): string };
  /** "While active" states (Rage, Monk Stances) the player toggles; their numbers apply while on. */
  states?: StateDef[];
  /** ADV/DisADV that equipped gear puts on your own rolls (0.11 Heavy Armor: DisADV on Agility Saves). */
  gearEdges?: (c: Character) => { label: string; edge: "adv" | "dis"; on: RollScope[] }[];
  /** Compute every derived stat. Must only call calc.stat / calc.get. */
  derive(c: Character, calc: Calc): string[];
}

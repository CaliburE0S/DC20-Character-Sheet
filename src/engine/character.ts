// Character data model: stored INPUTS only. Derived values (defenses, saves,
// skill modifiers, resource maximums) are computed by the rules engine and
// never saved, which keeps stored sheets small and never stale.
//
// Rules-version-specific constants live under src/engine/rulesets/<id>/
// (added in chunk 2). The UI and Owlbear code must not hard-code rules.

import { CURRENT_SCHEMA, migrateSchema } from "./migrations";
import { normBuild, type Build } from "./build";
import type { Modifier } from "./calc";

export { CURRENT_SCHEMA };
/** Rules for new characters. */
export const DEFAULT_RULESET = "dc20-0.11";
/** Saved sheets with no ruleset recorded were made under 0.10.5. */
const LEGACY_RULESET = "dc20-0.10.5";

export type AttributeKey = "mig" | "agi" | "cha" | "int";
export const ATTRIBUTE_KEYS: AttributeKey[] = ["mig", "agi", "cha", "int"];

export interface Character {
  schema: number;
  ruleset: string;
  id: string;
  kind: "pc" | "npc";
  name: string;
  level: number;
  ancestry: string;
  className: string;
  attributes: Record<AttributeKey, number>;
  /** Skill mastery level by skill key (0 = untrained). */
  skills: Record<string, number>;
  resources: Resources;
  /** Bonuses/penalties from items, features or homebrew. */
  modifiers: Modifier[];
  /** Manual overrides by stat key; always win over calculated values. */
  overrides: Record<string, number>;
  /** Armor, shields and weapons that can be equipped. */
  equipment: Equipment[];
  /** Class/ancestry features, talents, maneuvers, spells: free text for now. */
  features: Feature[];
  /** Free-text inventory slots, in order. Empty strings are trimmed on save. */
  items: string[];
  notes: string;
  /**
   * Active conditions by key (ruleset condition key, or "custom:<name>").
   * Names and stack counts only; the sheet applies no condition rules.
   * An object (not a list) so two people toggling different conditions merge.
   */
  conditions: Record<string, ActiveCondition>;
  /** Save Points assigned per attribute (rulesets that have them, e.g. 0.11). */
  savePoints: Record<string, number>;
  /** Character creator choices (class, ancestry, traits, picked features). */
  build?: Build;
  /** Condition effects apply automatically unless this is false. */
  conditionEffects?: boolean;
  /** Fields from other schema/ruleset versions are preserved, never dropped. */
  [extra: string]: unknown;
}

export interface Equipment {
  id: string;
  name: string;
  kind: "armor" | "shield" | "weapon" | "other";
  equipped: boolean;
  /** bonuses entered from the item's stats; applied only while equipped */
  pdBonus: number;
  adBonus: number;
  /** weapons: extra bonus to the attack check, damage dice and type */
  attackBonus: number;
  damage: string;
  notes: string;
}

export interface ActiveCondition {
  stacks: number;
  note: string;
}

export interface Feature {
  id: string;
  name: string;
  source: string;
  text: string;
}

export interface Resources {
  /** class/ancestry contributions entered by hand until class data exists */
  hpBase: number;
  spBase: number;
  mpBase: number;
  hp: number;
  tempHp: number;
  sp: number;
  mp: number;
  grit: number;
  restPoints: number;
}

export const DEFAULT_RESOURCES: Resources = {
  hpBase: 0, spBase: 0, mpBase: 0, hp: 0, tempHp: 0, sp: 0, mp: 0, grit: 0, restPoints: 0,
};

export function newId(): string {
  return crypto.randomUUID().replace(/-/g, "").slice(0, 12);
}

export function createCharacter(kind: Character["kind"] = "pc"): Character {
  return {
    schema: CURRENT_SCHEMA,
    ruleset: DEFAULT_RULESET,
    id: newId(),
    kind,
    name: kind === "pc" ? "New character" : "New NPC",
    level: 1,
    ancestry: "",
    className: "",
    attributes: { mig: 0, agi: 0, cha: 0, int: 0 },
    skills: {},
    resources: { ...DEFAULT_RESOURCES },
    modifiers: [],
    overrides: {},
    equipment: [],
    features: [],
    items: [],
    notes: "",
    conditions: {},
    savePoints: {},
  };
}

/**
 * Accepts anything (imported JSON, old saves) and returns a valid Character.
 * Unknown fields are carried through untouched so no data is ever lost.
 */
export function normalizeCharacter(raw: unknown): Character {
  if (!raw || typeof raw !== "object") throw new Error("Not a character");
  const { data, fromNewerApp } = migrateSchema(raw as Record<string, unknown>);
  if (fromNewerApp) throw new NewerVersionError();
  const r = data as Partial<Character>;
  if (typeof r.id !== "string" || !r.id) throw new Error("Character has no id");
  const base = createCharacter(r.kind === "npc" ? "npc" : "pc");
  const num = (v: unknown, d: number) =>
    typeof v === "number" && Number.isFinite(v) ? v : d;
  const str = (v: unknown, d: string) => (typeof v === "string" ? v : d);
  const attrs = (r.attributes ?? {}) as Partial<Record<AttributeKey, number>>;
  return {
    ...base,
    ...(r as Record<string, unknown>),
    schema: CURRENT_SCHEMA,
    ruleset: str(r.ruleset, LEGACY_RULESET),
    id: r.id,
    name: str(r.name, base.name),
    level: num(r.level, 1),
    ancestry: str(r.ancestry, ""),
    className: str(r.className, ""),
    attributes: {
      mig: num(attrs.mig, 0),
      agi: num(attrs.agi, 0),
      cha: num(attrs.cha, 0),
      int: num(attrs.int, 0),
    },
    skills: numMap(r.skills),
    resources: { ...DEFAULT_RESOURCES, ...numMap(r.resources) } as Resources,
    modifiers: Array.isArray(r.modifiers) ? r.modifiers.filter(isModifier) : [],
    overrides: numMap(r.overrides),
    equipment: Array.isArray(r.equipment) ? r.equipment.map(normEquipment).filter((e) => e.id) : [],
    features: Array.isArray(r.features) ? r.features.map(normFeature).filter((f) => f.id) : [],
    items: Array.isArray(r.items)
      ? r.items.filter((i): i is string => typeof i === "string")
      : [],
    notes: str(r.notes, ""),
    conditions: normConditions(r.conditions),
    savePoints: numMap(r.savePoints),
    build: normBuild(r.build),
  };
}

function normConditions(v: unknown): Record<string, ActiveCondition> {
  const out: Record<string, ActiveCondition> = {};
  if (v && typeof v === "object" && !Array.isArray(v)) {
    for (const [k, c] of Object.entries(v as Record<string, Partial<ActiveCondition>>)) {
      if (!k || k.length > 60 || !c || typeof c !== "object") continue;
      const stacks = typeof c.stacks === "number" && Number.isFinite(c.stacks) ? Math.max(1, Math.min(99, Math.trunc(c.stacks))) : 1;
      out[k] = { stacks, note: typeof c.note === "string" ? c.note : "" };
    }
  }
  return out;
}

/** Strip values that only exist for editing (e.g. trailing empty item slots). */
export function compactForSave(c: Character): Character {
  return { ...c, items: c.items.map((i) => i.trim()).filter(Boolean) };
}

export class NewerVersionError extends Error {
  constructor() {
    super("This character was saved by a newer version of the sheet. Reload the extension to update it.");
  }
}

function numMap(v: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (v && typeof v === "object") {
    for (const [k, n] of Object.entries(v)) if (typeof n === "number" && Number.isFinite(n)) out[k] = n;
  }
  return out;
}

function isModifier(m: unknown): m is Modifier {
  const x = m as Modifier;
  return (
    !!x && typeof x.id === "string" && typeof x.target === "string" &&
    (x.op === "add" || x.op === "set") && typeof x.value === "number" &&
    typeof x.enabled === "boolean" && typeof x.label === "string"
  );
}

function normEquipment(raw: unknown): Equipment {
  const e = (raw ?? {}) as Partial<Equipment>;
  const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
  const kinds = ["armor", "shield", "weapon", "other"];
  return {
    ...(e as object),
    id: typeof e.id === "string" ? e.id : "",
    name: typeof e.name === "string" ? e.name : "",
    kind: kinds.includes(e.kind as string) ? (e.kind as Equipment["kind"]) : "other",
    equipped: !!e.equipped,
    pdBonus: n(e.pdBonus),
    adBonus: n(e.adBonus),
    attackBonus: n(e.attackBonus),
    damage: typeof e.damage === "string" ? e.damage : "",
    notes: typeof e.notes === "string" ? e.notes : "",
  };
}

function normFeature(raw: unknown): Feature {
  const f = (raw ?? {}) as Partial<Feature>;
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  return { ...(f as object), id: str(f.id), name: str(f.name), source: str(f.source), text: str(f.text) };
}

export function newEquipment(kind: Equipment["kind"]): Equipment {
  return { id: newId(), name: "", kind, equipped: true, pdBonus: 0, adBonus: 0, attackBonus: 0, damage: "", notes: "" };
}

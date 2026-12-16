// Character data model: stored INPUTS only. Derived values (defenses, saves,
// skill modifiers, resource maximums) are computed by the rules engine and
// never saved, which keeps stored sheets small and never stale.
//
// Rules-version-specific constants live under src/engine/rulesets/<id>/
// (added in chunk 2). The UI and Owlbear code must not hard-code rules.

import { CURRENT_SCHEMA, migrateSchema } from "./migrations";

export { CURRENT_SCHEMA };
export const DEFAULT_RULESET = "dc20-0.10.5";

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
  /** Free-text inventory slots, in order. Empty strings are trimmed on save. */
  items: string[];
  notes: string;
  /** Fields from other schema/ruleset versions are preserved, never dropped. */
  [extra: string]: unknown;
}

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
    items: [],
    notes: "",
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
    ruleset: str(r.ruleset, DEFAULT_RULESET),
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
    items: Array.isArray(r.items)
      ? r.items.filter((i): i is string => typeof i === "string")
      : [],
    notes: str(r.notes, ""),
  };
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

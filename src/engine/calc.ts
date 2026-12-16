// Version-agnostic calculation core. A ruleset computes each stat by calling
// `calc.stat(key, base)`. That applies, in order:
//   1. every enabled "add" modifier targeting the key (items, features, homebrew)
//   2. the last enabled "set" modifier targeting the key, if any
//   3. a manual override from the player, if any (always wins)
// Because modifiers are applied the moment a stat is computed, anything
// derived from it later (e.g. defenses from Combat Mastery) picks up the change.

export interface Modifier {
  id: string;
  /** where it comes from, shown in breakdowns, e.g. "Ring of Protection" */
  label: string;
  /** stat key, e.g. "pd", "attr.mig", "skill.ath" */
  target: string;
  op: "add" | "set";
  value: number;
  enabled: boolean;
}

export type Part = { label: string; value: number };

/** A base value with the steps that produced it, shown in the stat's breakdown. */
export interface Formula {
  value: number;
  steps: Part[];
  /** how the steps combine when it isn't a plain sum, e.g. "highest of" */
  note?: string;
}

/** Plain sum of labelled steps. Zero steps are kept out of the display. */
export function sum(...steps: Part[]): Formula {
  return { value: steps.reduce((t, p) => t + p.value, 0), steps };
}

/** The highest of several labelled values. */
export function highest(...steps: Part[]): Formula {
  return { value: Math.max(...steps.map((p) => p.value)), steps, note: "highest of" };
}

/** A value computed some other way, with a note on how. */
export function noted(value: number, note: string, ...steps: Part[]): Formula {
  return { value, steps, note };
}

export interface Breakdown {
  key: string;
  base: number;
  /** how the base was worked out, if the ruleset said */
  steps?: Part[];
  note?: string;
  parts: { label: string; value: number }[];
  set?: { label: string; value: number };
  override?: number;
  value: number;
}

export class Calc {
  readonly values: Record<string, number> = {};
  readonly breakdown: Record<string, Breakdown> = {};

  constructor(
    private modifiers: Modifier[] = [],
    private overrides: Record<string, number> = {},
  ) {}

  /** `extra` are rule-driven parts (e.g. Exhaustion) shown in the breakdown. */
  stat(key: string, baseIn: number | Formula, extra: Part[] = []): number {
    const f = typeof baseIn === "number" ? undefined : baseIn;
    const base = f ? f.value : (baseIn as number);
    const mods = this.modifiers.filter((m) => m.enabled && m.target === key);
    const parts = [
      ...extra.filter((p) => p.value !== 0),
      ...mods.filter((m) => m.op === "add").map((m) => ({ label: m.label, value: m.value })),
    ];
    let value = base + parts.reduce((s, p) => s + p.value, 0);
    const sets = mods.filter((m) => m.op === "set");
    const set = sets.length ? { label: sets[sets.length - 1].label, value: sets[sets.length - 1].value } : undefined;
    if (set) value = set.value;
    const ov = this.overrides[key];
    const override = typeof ov === "number" && Number.isFinite(ov) ? ov : undefined;
    if (override !== undefined) value = override;
    this.values[key] = value;
    this.breakdown[key] = { key, base, parts, set, override, value, ...(f ? { steps: f.steps, note: f.note } : {}) };
    return value;
  }

  get(key: string): number {
    if (!(key in this.values)) throw new Error(`Stat ${key} used before it was computed`);
    return this.values[key];
  }
}

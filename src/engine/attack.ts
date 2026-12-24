// Attack math: what a rolled attack check means for hits and damage.
// The numbers come from the ruleset's attackRules; this file only applies them.
import type { AttackRules } from "./ruleset";

/** Flat damage at the start of a weapon's damage text ("2 slashing" -> 2), or null for dice/none. */
export function flatDamage(damage: string): number | null {
  const m = /^\s*(\d+)(?!\s*d\d)\b/i.exec(damage);
  return m ? Number(m[1]) : null;
}

export interface AttackOutcome {
  crit: boolean;
  critMiss: boolean;
  /** damage lines: the highest defense each tier still beats, and the damage */
  tiers: { label: string; maxDefense: number; damage: string }[];
}

/**
 * Outcome of an attack check total against an unknown defense. The player
 * doesn't know the target's PD/AD, so list what each tier needs.
 */
export function attackOutcome(rules: AttackRules, total: number, natural: number, damage: string, level = 1): AttackOutcome {
  const crit = natural >= rules.critOn;
  const critMiss = !crit && natural <= rules.critMissOn;
  const base = flatDamage(damage);
  const critExtra = crit ? rules.critDamage(level) : 0;
  const dmg = (extra: number) => {
    const plus = extra + critExtra;
    if (base !== null) return `${base + plus}${damage.trim().replace(/^\d+/, "")}`;
    const text = damage.trim() || "damage";
    return plus ? `${text} +${plus}` : text;
  };
  const step = rules.tierStep;
  const tiers = critMiss
    ? []
    : [
        { label: crit ? "Critical hit" : "Hit", maxDefense: total, damage: dmg(0) },
        { label: crit ? "Critical Heavy" : "Heavy hit", maxDefense: total - step, damage: dmg(rules.tierDamage(1, level)) },
        { label: crit ? "Critical Brutal" : "Brutal hit", maxDefense: total - 2 * step, damage: dmg(rules.tierDamage(2, level)) },
      ];
  return { crit, critMiss, tiers };
}

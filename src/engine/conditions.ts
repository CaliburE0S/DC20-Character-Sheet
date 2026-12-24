// Automatic condition effects: stat changes, ADV/DisADV on your own rolls,
// automatic failures and Speed 0. Data comes from the ruleset; this file only
// applies it. A sheet can turn all of it off (character.conditionEffects === false).
import type { Character } from "./character";
import type { ConditionDef, Ruleset } from "./ruleset";
import { activeStateEffects } from "./build";

type Part = { label: string; value: number };

export function effectsOn(c: Character): boolean {
  return c.conditionEffects !== false;
}

export function activeConditions(c: Character, rs: Ruleset): { def: ConditionDef; stacks: number }[] {
  const out: { def: ConditionDef; stacks: number }[] = [];
  for (const [key, a] of Object.entries(c.conditions ?? {})) {
    const def = rs.conditions.find((d) => d.key === key);
    if (def) out.push({ def, stacks: def.stackable ? a.stacks : 1 });
  }
  return out;
}

/** Breakdown parts that conditions add to a stat. */
export function conditionParts(c: Character, rs: Ruleset, stat: string): Part[] {
  if (!effectsOn(c)) return [];
  const parts: Part[] = [];
  for (const { def, stacks } of activeConditions(c, rs)) {
    for (const e of def.effects ?? []) {
      if ("stat" in e && e.stat === stat) parts.push({ label: def.label + (def.stackable ? ` ${stacks}` : ""), value: e.perStack * stacks });
    }
  }
  return parts;
}

/** The condition that stops you moving, if any. */
export function cantMove(c: Character, rs: Ruleset): string | null {
  if (!effectsOn(c)) return null;
  return activeConditions(c, rs).find(({ def }) => def.effects?.some((e) => "noMove" in e))?.def.label ?? null;
}

export interface RollEffects {
  /** net ADV (+) / DisADV (−) from conditions that always apply */
  edge: number;
  /** why, e.g. "Hindered: DisADV 2" */
  reasons: string[];
  /** situational effects the player has to judge, e.g. "Intimidated: DisADV if this is against the source" */
  ask: string[];
  /** automatic failure that always applies */
  autoFail: string | null;
}

/** Condition effects on one of your own rolls. `scopes` say what kind of roll it is. */
export function rollEffects(c: Character, rs: Ruleset, scopes: string[]): RollEffects {
  const out: RollEffects = { edge: 0, reasons: [], ask: [], autoFail: null };
  for (const { label, effect } of activeStateEffects(c, rs)) {
    for (const e of effect.edges ?? []) {
      if (!e.on.some((s) => scopes.includes(s))) continue;
      out.edge += e.edge === "adv" ? 1 : -1;
      out.reasons.push(`${label}: ${e.edge === "adv" ? "ADV" : "DisADV"}`);
    }
  }
  for (const g of rs.gearEdges?.(c) ?? []) {
    if (!g.on.some((s) => scopes.includes(s))) continue;
    out.edge += g.edge === "adv" ? 1 : -1;
    out.reasons.push(`${g.label}: ${g.edge === "adv" ? "ADV" : "DisADV"}`);
  }
  if (!effectsOn(c)) return out;
  for (const { def, stacks } of activeConditions(c, rs)) {
    for (const e of def.effects ?? []) {
      if ("edge" in e && e.on.some((s) => scopes.includes(s))) {
        const word = `${e.edge === "adv" ? "ADV" : "DisADV"}${stacks > 1 ? ` ${stacks}` : ""}`;
        if (e.when) out.ask.push(`${def.label}: ${word} ${e.when}`);
        else {
          out.edge += (e.edge === "adv" ? 1 : -1) * stacks;
          out.reasons.push(`${def.label}: ${word}`);
        }
      }
      if ("autoFail" in e && e.autoFail.some((s) => scopes.includes(s))) {
        if (e.when) out.ask.push(`${def.label}: automatic failure ${e.when}`);
        else out.autoFail ??= `${def.label}: automatic failure`;
      }
    }
  }
  return out;
}

/**
 * What kind of roll a sheet stat is, for condition effects. Skills count as
 * checks of their attribute; trades as checks of the attribute they use.
 */
export function rollScopes(rs: Ruleset, key: string, values: Record<string, number>): string[] {
  if (key === "attack") return ["attack"];
  if (key === "initiative") return [];
  let m = /^(?:attr|check)\.(\w+)$/.exec(key);
  if (m) return [`check.${m[1]}`];
  m = /^save\.(\w+)$/.exec(key);
  if (m) {
    if (m[1] === "physical") return ["save.mig", "save.agi"];
    if (m[1] === "mental") return ["save.int", "save.cha"];
    return [`save.${m[1]}`];
  }
  m = /^skill\.(\w+)$/.exec(key);
  if (m) {
    const s = rs.skills.find((x) => x.key === m![1]);
    return s ? [`check.${s.attribute}`] : [];
  }
  m = /^trade\.(\w+)$/.exec(key);
  if (m) {
    const t = rs.trades.find((x) => x.key === m![1]);
    if (!t) return [];
    const best = t.attributes.reduce((a, b) => ((values[`attr.${b}`] ?? 0) > (values[`attr.${a}`] ?? 0) ? b : a));
    return [`check.${best}`];
  }
  return [];
}

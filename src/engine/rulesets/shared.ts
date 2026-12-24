// Helpers shared by DC20 rulesets. Only mechanics that are identical in every
// ruleset that uses them live here; anything version-specific stays in the
// ruleset's own folder.
import { sum, type Calc } from "../calc";
import type { Character } from "../character";
import type { Ruleset } from "../ruleset";
import { activeTraits, budgets, missingReq, optionChoices, pickGrants, type BuildRules } from "../build";

export type Part = { label: string; value: number };

/** Stacks of a condition on the sheet (conditions tracker), 0 if absent. */
export function conditionStacks(c: Character, key: string): number {
  return c.conditions?.[key]?.stacks ?? 0;
}

/**
 * Exhaustion: in dc20rpg (0.10.7.1 and the 0.11 branch) each stack lowers
 * attribute checks, saves, skills, attack/spell checks, Save DC and Speed by 1.
 */
export function exhaustionPart(c: Character): Part[] {
  if (c.conditionEffects === false) return [];
  const n = conditionStacks(c, "exhaustion");
  return n ? [{ label: "Exhaustion", value: -n }] : [];
}

/** Skill/trade mastery limit: 1 + 1 per 5 levels, capped at Grandmaster (5). */
export function masteryLimit(level: number): number {
  return Math.min(1 + Math.floor(level / 5), 5);
}

/**
 * Trade skills: attribute (or the highest of several) + 2 x mastery.
 * Mastery is stored in `c.skills["trade.<key>"]`.
 */
export function deriveTrades(
  c: Character,
  calc: Calc,
  trades: { key: string; label: string; attributes: string[] }[],
  attrValue: (k: string) => number,
  exhaustion: Part[],
  warnings: string[],
  /** per-trade Mastery Limit (0.11 lets it be raised by 1); default: the level's limit */
  limitOf: (key: string) => number = () => masteryLimit(c.level),
) {
  for (const t of trades) {
    const mastery = c.skills[`trade.${t.key}`] ?? 0;
    const limit = limitOf(`trade.${t.key}`);
    if (mastery > limit) warnings.push(`${t.label} mastery ${mastery} is above its Mastery Limit of ${limit}.`);
    const NAMES: Record<string, string> = { mig: "Might", agi: "Agility", cha: "Charisma", int: "Intelligence" };
    const attrs = t.attributes.map((k) => ({ label: NAMES[k] ?? k, value: attrValue(k) }));
    const best = attrs.reduce((a, b) => (b.value > a.value ? b : a));
    calc.stat(`trade.${t.key}`, sum(best, { label: `Mastery ${mastery} × 2`, value: 2 * mastery }), exhaustion);
  }
}

/** Trades in dc20rpg 0.10.7.1 (settings/skillConfig.mjs); 0.11 adds Animal Handling. */
export const TRADES_0_10 = [
  { key: "arc", label: "Arcana", attributes: ["int"] },
  { key: "his", label: "History", attributes: ["int"] },
  { key: "nat", label: "Nature", attributes: ["int"] },
  { key: "occ", label: "Occultism", attributes: ["int"] },
  { key: "rel", label: "Religion", attributes: ["int"] },
  { key: "eng", label: "Engineering", attributes: ["int"] },
  { key: "alc", label: "Alchemy", attributes: ["int", "agi"] },
  { key: "bla", label: "Blacksmithing", attributes: ["mig"] },
  { key: "bre", label: "Brewing", attributes: ["int", "agi", "cha"] },
  { key: "cap", label: "Carpentry", attributes: ["mig", "agi"] },
  { key: "car", label: "Cartography", attributes: ["int", "agi"] },
  { key: "coo", label: "Cooking", attributes: ["int", "agi", "cha"] },
  { key: "cry", label: "Cryptography", attributes: ["int"] },
  { key: "dis", label: "Disguise", attributes: ["cha", "agi"] },
  { key: "gam", label: "Gaming", attributes: ["int", "cha"] },
  { key: "gla", label: "Glassblower", attributes: ["mig", "agi"] },
  { key: "her", label: "Herbalism", attributes: ["int"] },
  { key: "ill", label: "Illustration", attributes: ["agi"] },
  { key: "jew", label: "Jeweler", attributes: ["agi"] },
  { key: "lea", label: "Leatherworking", attributes: ["agi"] },
  { key: "loc", label: "Lockpicking", attributes: ["int", "agi"] },
  { key: "mas", label: "Masonry", attributes: ["mig"] },
  { key: "mus", label: "Musician", attributes: ["agi", "cha"] },
  { key: "scu", label: "Sculpting", attributes: ["agi"] },
  { key: "the", label: "Theatre", attributes: ["cha"] },
  { key: "tin", label: "Tinkering", attributes: ["agi", "int"] },
  { key: "wea", label: "Weaving", attributes: ["agi"] },
  { key: "veh", label: "Vehicles", attributes: ["int", "agi", "mig"] },
];

/** Creator point budgets as stats (`points.<kind>.left`, with the max as steps). */
export function deriveBudgets(c: Character, calc: Calc, rs: Ruleset, rules: BuildRules, int: number, warnings: string[]) {
  if (!c.build) return;
  const b = budgets(c, rs, rules, int);
  if (!b) return;
  const NAMES: Record<string, string> = { attr: "Attribute", skill: "Skill", trade: "Trade", language: "Language", ancestry: "Ancestry", maneuvers: "Maneuver", spells: "Spell", talents: "Talent", techniques: "Technique" };
  for (const [k, v] of Object.entries(b)) {
    calc.stat(`points.${k}.max`, sum(...v.maxParts));
    calc.stat(`points.${k}.left`, sum({ label: "Available", value: v.max }, { label: "Spent", value: -v.spent }));
    if (v.spent > v.max && (v.max > 0 || k !== "techniques")) warnings.push(`${v.spent - v.max} more ${NAMES[k]} point${v.spent - v.max > 1 ? "s" : ""} spent than available.`);
  }
  const base = c.build.base;
  if (base) {
    const keys = rs.attributes.map((a) => a.key);
    if (keys.some((k) => base.values[k] === undefined)) warnings.push(`Enter all four ${base.method === "array" ? "Standard Array" : "rolled"} values under Build > Attributes.`);
    else if (base.method === "array" && [...keys.map((k) => base.values[k])].sort((a, b) => b - a).join() !== "3,1,0,-2") warnings.push("The Standard Array is 3, 1, 0 and −2, each used once.");
    if (base.method === "array") for (const a of rs.attributes) {
      const v = (c.attributes as Record<string, number>)[a.key];
      if (base.values[a.key] !== undefined && v < base.values[a.key]) warnings.push(`${a.label} is below its starting value of ${base.values[a.key]}.`);
    }
  }
  for (const t of activeTraits(c, rs)) {
    const need = missingReq(c, rs, t);
    if (need) warnings.push(`${rs.pack?.items[t]?.n} needs the ${need} trait.`);
  }
  for (const id of c.build.picks) {
    const it = rs.pack?.items[id];
    if (it?.t === "talent" && it.lv && c.level < it.lv) warnings.push(`${it.n} requires level ${it.lv}.`);
  }
  for (const o of optionChoices(c, rs)) {
    for (const id of o.picked) {
      const it = rs.pack?.items[id];
      if (it?.lv && c.level < it.lv) warnings.push(`${it.n} (${rs.pack?.items[o.id]?.n}) requires level ${it.lv}.`);
    }
    if (o.count > o.max) warnings.push(`${rs.pack?.items[o.id]?.n}: ${o.count} ${o.label}s chosen, ${o.max} allowed.`);
  }
  // Picks that none of the character's spell/maneuver features allow.
  for (const kind of ["spells", "maneuvers"] as const) {
    const { grants, unassigned } = pickGrants(c, rs, kind);
    const room = grants.reduce((t, g) => t + g.n - g.used.length, 0);
    if (room === 0) continue; // already reported as too many picks
    for (const id of unassigned) warnings.push(`${rs.pack?.items[id]?.n ?? id} isn't allowed by any of your ${kind === "spells" ? "spell" : "maneuver"} features.`);
  }
}

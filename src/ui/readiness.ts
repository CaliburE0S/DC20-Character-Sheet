// What's still left to do on a character made with the creator: shown as a
// "ready to play" card on Main.
import type { ComputedSheet } from "../engine";
import type { Character } from "../engine/character";
import { optionChoices, pickGrants } from "../engine/build";

export function leftToDo(c: Character, sheet: ComputedSheet): string[] {
  const rs = sheet.ruleset;
  if (!rs.pack || !c.build) return [];
  const v = sheet.values;
  const out: string[] = [];
  if (!c.build.class) out.push("choose a class");
  if (!c.build.ancestry) out.push("choose an ancestry");
  const NAMES: Record<string, string> = { attr: "Attribute", skill: "Skill", trade: "Trade", language: "Language", ancestry: "Ancestry" };
  for (const [k, n] of Object.entries(NAMES)) {
    const left = v[`points.${k}.left`];
    if (left > 0) out.push(`${left} ${n} Point${left > 1 ? "s" : ""} to spend`);
  }
  for (const [k, n] of [["talents", "Talent"], ["maneuvers", "Maneuver"], ["spells", "Spell"]] as const) {
    const left = v[`points.${k}.left`];
    if (left > 0) out.push(`${left} ${n}${left > 1 ? "s" : ""} to pick`);
  }
  for (const o of optionChoices(c, rs)) if (o.count < o.max && !o.optional) out.push(`choose your ${o.label}${o.max - o.count > 1 ? "s" : ""}`);
  for (const k of ["spells", "maneuvers"] as const) if (pickGrants(c, rs, k).unassigned.length) out.push(`some ${k} aren't allowed by your features`);
  if (!c.equipment.length) out.push("add your starting equipment (Gear)");
  if (sheet.warnings.length) out.push(`${sheet.warnings.length} warning${sheet.warnings.length > 1 ? "s" : ""} at the top of the sheet`);
  return out;
}

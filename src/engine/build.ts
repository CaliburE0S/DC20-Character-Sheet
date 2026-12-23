// Character creator data and math, version-agnostic. A ruleset that has a
// compendium index (`ruleset.pack`) lets a sheet pick a class, ancestry,
// traits and features. 0.10.5's index is built by scripts/build-pack.mjs from
// the dc20rpg Foundry system, and its rules text is fetched live from that
// repository (src/ui/rulesText.ts). 0.11's index is built by
// scripts/build-pack-0.11.py from the rulebook and points to rulebook pages.
// Only names, ids, numbers and page numbers are bundled.
import type { Part } from "./calc";
import type { Character } from "./character";
import type { Ruleset } from "./ruleset";

export type PackEffect = [target: string, value: number, when?: "noArmor"];
export interface PackItem {
  n: string;
  /** dc20rpg file to fetch the text from */
  f?: string;
  /** rulebook page */
  p?: number;
  e?: PackEffect[];
  t?: string;
  src?: string;
  school?: string;
  sources?: string;
}
export interface PackClass {
  id: string; name: string; key: string; martial: boolean; spellcaster: boolean;
  /** per-level gains, index 0 = level 1 */
  scaling: Record<"hp" | "sp" | "mp" | "skill" | "trade" | "attr" | "maneuvers" | "spells", number[]>;
  levels: { level: number; name: string; choose: number; talent: boolean; items: string[] }[];
  /** features each subclass grants by level, once it's picked */
  subclasses?: { id: string; features: { level: number; items: string[] }[] }[];
}
export interface PackAncestry { id: string; name: string; points: number; traits: { id: string; cost: number; mandatory: boolean }[] }
export interface Pack {
  /** dc20rpg repository and ref (text loads from there), or a rulebook (page numbers) */
  source: { repo?: string; ref?: string; book?: string };
  classes: PackClass[];
  ancestries: PackAncestry[];
  talents: string[];
  maneuvers: string[];
  techniques: string[];
  spells: string[];
  items: Record<string, PackItem>;
}

/** Version rules the creator needs beyond the pack (from the class tables). */
export interface BuildRules {
  attributePoints: number;
  skillPoints: number;
  tradePoints: number;
  /** extra ancestry points by level reached */
  ancestryPointsAt: Record<number, number>;
  /** levels that grant a Talent */
  talentLevels: number[];
}

export interface Build {
  class?: string;
  ancestry?: string;
  /** chosen ancestry traits (mandatory ones are added automatically) */
  traits: string[];
  /** chosen features, talents, maneuvers, techniques, spells */
  picks: string[];
}

export function normBuild(v: unknown): Build | undefined {
  if (!v || typeof v !== "object") return undefined;
  const b = v as Partial<Build>;
  const ids = (x: unknown) => (Array.isArray(x) ? [...new Set(x.filter((i): i is string => typeof i === "string" && i.length < 40))] : []);
  return {
    ...(typeof b.class === "string" && b.class ? { class: b.class } : {}),
    ...(typeof b.ancestry === "string" && b.ancestry ? { ancestry: b.ancestry } : {}),
    traits: ids(b.traits),
    picks: ids(b.picks),
  };
}

export const emptyBuild = (): Build => ({ traits: [], picks: [] });

export function buildClass(c: Character, rs: Ruleset): PackClass | undefined {
  return c.build?.class ? rs.pack?.classes.find((x) => x.id === c.build!.class) : undefined;
}
export function buildAncestry(c: Character, rs: Ruleset): PackAncestry | undefined {
  return c.build?.ancestry ? rs.pack?.ancestries.find((x) => x.id === c.build!.ancestry) : undefined;
}

const upTo = (arr: number[], level: number) => arr.slice(0, Math.max(0, Math.min(level, arr.length))).reduce((t, n) => t + n, 0);

/** Class table total up to the character's level, as a labelled step. */
export function classStep(c: Character, rs: Ruleset, key: keyof PackClass["scaling"], label: string): Part | null {
  const cls = buildClass(c, rs);
  if (!cls) return null;
  return { label: `${cls.name} ${label} (level${c.level > 1 ? `s 1–${c.level}` : " 1"})`, value: upTo(cls.scaling[key], c.level) };
}

/** Features of the picked subclass, up to `level`. */
export function subclassFeatures(c: Character, rs: Ruleset, level = c.level): { level: number; items: string[] }[] {
  const cls = buildClass(c, rs);
  const sub = cls?.subclasses?.find((s) => c.build?.picks.includes(s.id));
  return sub ? sub.features.filter((f) => f.level <= level) : [];
}

/** Class features the character gets without choosing (by level), and those of the picked subclass. */
export function grantedFeatures(c: Character, rs: Ruleset): string[] {
  const cls = buildClass(c, rs);
  if (!cls) return [];
  return [...cls.levels.filter((l) => l.level <= c.level && !l.choose).flatMap((l) => l.items), ...subclassFeatures(c, rs).flatMap((f) => f.items)];
}

/** All traits in effect: chosen ones plus the ancestry's mandatory ones. */
export function activeTraits(c: Character, rs: Ruleset): string[] {
  const anc = buildAncestry(c, rs);
  const mandatory = anc?.traits.filter((t) => t.mandatory).map((t) => t.id) ?? [];
  return [...new Set([...mandatory, ...(c.build?.traits ?? [])])];
}

/** Every item whose always-on effects apply. */
export function activeItems(c: Character, rs: Ruleset): string[] {
  return [...new Set([...activeTraits(c, rs), ...grantedFeatures(c, rs), ...(c.build?.picks ?? [])])];
}

const hasArmor = (c: Character) => c.equipment.some((e) => e.kind === "armor" && e.equipped);

/** Breakdown parts from traits and features for one stat or budget key. */
export function buildParts(c: Character, rs: Ruleset, target: string): Part[] {
  const pack = rs.pack;
  if (!pack || !c.build) return [];
  const out: Part[] = [];
  for (const id of activeItems(c, rs)) {
    const it = pack.items[id];
    for (const [t, v, when] of it?.e ?? []) {
      if (t !== target) continue;
      if (when === "noArmor" && hasArmor(c)) continue;
      out.push({ label: it.n, value: v });
    }
  }
  return out;
}

export interface Budget { max: number; spent: number; maxParts: Part[] }
export interface Budgets {
  attr: Budget; skill: Budget; trade: Budget; ancestry: Budget;
  maneuvers: Budget; spells: Budget; talents: Budget; techniques: Budget;
}

const total = (parts: Part[]) => parts.reduce((t, p) => t + p.value, 0);
const budget = (maxParts: Part[], spent: number): Budget => ({ max: total(maxParts), spent, maxParts: maxParts.filter((p) => p.value) });

/** Points to spend and what's spent, per kind. `intValue` is the final Intelligence. */
export function budgets(c: Character, rs: Ruleset, rules: BuildRules, intValue: number): Budgets | null {
  const pack = rs.pack;
  if (!pack) return null;
  const cls = buildClass(c, rs);
  const anc = buildAncestry(c, rs);
  const lvl = c.level;
  const fromClass = (k: keyof PackClass["scaling"]) => (cls ? [{ label: cls.name, value: upTo(cls.scaling[k], lvl) }] : []);
  const skillSpent = Object.entries(c.skills).filter(([k]) => !k.startsWith("trade.")).reduce((t, [, m]) => t + m, 0);
  const tradeSpent = Object.entries(c.skills).filter(([k]) => k.startsWith("trade.")).reduce((t, [, m]) => t + m, 0);
  const attrSpent = Object.values(c.attributes).reduce((t, v) => t + v + 2, 0);
  const traitCost = (c.build?.traits ?? []).reduce((t, id) => {
    const own = anc?.traits.find((x) => x.id === id);
    const any = own ?? pack.ancestries.flatMap((a) => a.traits).find((x) => x.id === id);
    return t + (any?.cost ?? 0);
  }, 0);
  const picks = c.build?.picks ?? [];
  const count = (list: string[]) => picks.filter((id) => list.includes(id)).length;
  const levelBonus = Object.entries(rules.ancestryPointsAt).filter(([l]) => Number(l) <= lvl).reduce((t, [, n]) => t + n, 0);
  return {
    attr: budget([{ label: "Starting", value: rules.attributePoints }, ...fromClass("attr"), ...buildParts(c, rs, "points.attr")], attrSpent),
    skill: budget([{ label: "Background", value: rules.skillPoints }, ...fromClass("skill"), { label: "Intelligence", value: intValue }, ...buildParts(c, rs, "points.skill")], skillSpent),
    trade: budget([{ label: "Background", value: rules.tradePoints }, ...fromClass("trade"), ...buildParts(c, rs, "points.trade")], tradeSpent),
    ancestry: budget([...(anc ? [{ label: anc.name, value: anc.points }] : []), ...(levelBonus ? [{ label: "Levels", value: levelBonus }] : [])], traitCost),
    maneuvers: budget([...fromClass("maneuvers"), ...buildParts(c, rs, "known.maneuvers")], count(pack.maneuvers)),
    spells: budget([...fromClass("spells"), ...buildParts(c, rs, "known.spells")], count(pack.spells)),
    talents: budget(cls ? [{ label: "Levels", value: rules.talentLevels.filter((l) => l <= lvl).length }] : [], count(pack.talents)),
    techniques: budget([], count(pack.techniques)),
  };
}

/** What a level brings, for the level-up summary. */
export function levelGains(c: Character, rs: Ruleset, rules: BuildRules, level: number) {
  const cls = buildClass(c, rs);
  if (!cls) return null;
  const i = level - 1;
  const s = cls.scaling;
  const g = {
    hp: s.hp[i] ?? 0, sp: s.sp[i] ?? 0, mp: s.mp[i] ?? 0,
    attr: s.attr[i] ?? 0, skill: s.skill[i] ?? 0, trade: s.trade[i] ?? 0,
    maneuvers: s.maneuvers[i] ?? 0, spells: s.spells[i] ?? 0,
    ancestry: rules.ancestryPointsAt[level] ?? 0,
    talent: rules.talentLevels.includes(level),
    features: [
      ...cls.levels.filter((l) => l.level === level && !l.choose).flatMap((l) => l.items),
      ...subclassFeatures(c, rs, level).filter((f) => f.level === level).flatMap((f) => f.items),
    ],
    choices: cls.levels.filter((l) => l.level === level && l.choose).map((l) => l.name),
  };
  return g;
}

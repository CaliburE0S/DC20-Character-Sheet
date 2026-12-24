// Character creator data and math, version-agnostic. A ruleset that has a
// compendium index (`ruleset.pack`) lets a sheet pick a class, ancestry,
// traits and features. 0.10.5's index is built by scripts/build-pack.mjs from
// the dc20rpg Foundry system, and its rules text is fetched live from that
// repository (src/ui/rulesText.ts). 0.11's index is built by
// scripts/build-pack-0.11.py from the rulebook and points to rulebook pages.
// Only names, ids, numbers and page numbers are bundled.
import type { Part } from "./calc";
import type { Character } from "./character";
import type { Ruleset, StateDef, StateEffect } from "./ruleset";

/** `when`: "noArmor" only without armor equipped, "armor" only with armor equipped. */
export type PackEffect = [target: string, value: number, when?: "noArmor" | "armor"];
/** What a spell or maneuver grant (or a class Spell List) allows; any key that matches is enough. */
export interface PickFilter {
  sources?: string[];
  schools?: string[];
  tags?: string[];
  names?: string[];
  /** maneuver types (Attack, Defense, Grapple, Utility) */
  types?: string[];
  /** from the character's Spell List */
  list?: boolean;
  /** a limit the sheet can't check (shown to the player) */
  note?: string;
  /** the schools are the options picked under the granting feature (Spell School Initiate) */
  optSchools?: boolean;
  /** a Spell List where the player picks sources or schools */
  choose?: { kind: "sources" | "schools"; n: number };
}
export type PackGrant = [kind: "spells" | "maneuvers", n: number, filter?: PickFilter];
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
  tags?: string[];
  /** Spell Attacks: damage on a Hit, as printed ("1 fire") */
  dmg?: string;
  /** spells/maneuvers: cost and range as printed */
  cost?: string;
  range?: string;
  /** spells/maneuvers this item lets you learn, with their limits */
  g?: PackGrant[];
  /** options to pick inside this feature (Monk Stances, Divine Domains...); `plain` = names only, no text */
  o?: { n: number; label: string; items: string[]; plain?: boolean; /** nothing has to be picked */ optional?: boolean };
  /** an option: the feature it belongs to */
  of?: string;
  /** more picks for another feature's options: [feature id, n] */
  ox?: [string, number][];
  /** a trait that needs another trait (by name, or the start of its name) */
  req?: string;
  /** an option that needs this character level */
  lv?: number;
  /** can be taken more than once (talents, some options) */
  r?: boolean;
  /** raises the Mastery Limit by 1 for these keys ("skill.*" = every Skill, "trade.arc" = one Trade) */
  ml?: string[];
  /** languages this item makes you Fluent in for free (language keys) */
  fl?: string[];
}
export interface PackClass {
  id: string; name: string; key: string; martial: boolean; spellcaster: boolean;
  /** per-level gains, index 0 = level 1 */
  scaling: Record<"hp" | "sp" | "mp" | "skill" | "trade" | "attr" | "maneuvers" | "spells", number[]>;
  levels: { level: number; name: string; choose: number; talent: boolean; items: string[] }[];
  /** features each subclass grants by level, once it's picked */
  subclasses?: { id: string; features: { level: number; items: string[] }[] }[];
  spellList?: PickFilter;
  /** pack item whose text is the class's Starting Equipment */
  start?: string;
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
  /** combat actions by group, for a quick reference */
  actions?: { group: string; items: string[] }[];
  items: Record<string, PackItem>;
}

/** Version rules the creator needs beyond the pack (from the class tables). */
export interface BuildRules {
  attributePoints: number;
  skillPoints: number;
  tradePoints: number;
  /** Language Points from the Background */
  languagePoints?: number;
  /** extra ancestry points by level reached */
  ancestryPointsAt: Record<number, number>;
  /** levels that grant a Talent */
  talentLevels: number[];
  /** 0.11 (p. 21-23): a Skill or Trade's Mastery Limit can be raised by 1 for 1 of its points */
  buyLimit?: boolean;
}

export interface Build {
  class?: string;
  ancestry?: string;
  /** chosen ancestry traits (mandatory ones are added automatically) */
  traits: string[];
  /** chosen features, talents, maneuvers, techniques, spells */
  picks: string[];
  /** point conversions (p. 22-23): 1 Skill Point -> 2 Trade Points, 1 Trade Point -> 2 Language Points */
  conv?: { skillToTrade?: number; tradeToLang?: number };
  /** how many times a repeatable pick is taken, when more than once */
  n?: Record<string, number>;
  /** "while active" states switched on right now (ruleset `states` keys) */
  on?: string[];
  /**
   * Starting attributes from the Standard Array or rolls (p. 12): each
   * attribute's starting value before the 2 bonus points. Absent = Point Buy
   * (everything starts at −2 with 12 points).
   */
  base?: { method: "array" | "roll"; values: Record<string, number> };
  /** Spell List choices: sources or schools for classes that pick them, or a class whose list a martial class uses */
  opts?: { sources?: string[]; schools?: string[]; listClass?: string };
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
    ...(b.conv && typeof b.conv === "object" ? { conv: Object.fromEntries((["skillToTrade", "tradeToLang"] as const)
      .map((k) => [k, Number(b.conv![k]) || 0] as const).filter(([, x]) => Number.isInteger(x) && x > 0 && x <= 20)) } : {}),
    ...(b.n && typeof b.n === "object" ? { n: Object.fromEntries(Object.entries(b.n).filter(([k, x]) => k.length < 40 && Number.isInteger(x) && x >= 2 && x <= 9)) } : {}),
    ...(Array.isArray(b.on) ? { on: ids(b.on) } : {}),
    ...(b.base && typeof b.base === "object" && (b.base.method === "array" || b.base.method === "roll") && b.base.values && typeof b.base.values === "object"
      ? { base: { method: b.base.method, values: Object.fromEntries(Object.entries(b.base.values).filter(([k, x]) => k.length < 8 && Number.isInteger(x) && x >= -2 && x <= 3)) } } : {}),
    ...(b.opts && typeof b.opts === "object" ? { opts: {
      ...(Array.isArray(b.opts.sources) ? { sources: ids(b.opts.sources) } : {}),
      ...(Array.isArray(b.opts.schools) ? { schools: ids(b.opts.schools) } : {}),
      ...(typeof b.opts.listClass === "string" ? { listClass: b.opts.listClass } : {}),
    } } : {}),
  };
}

export const emptyBuild = (): Build => ({ traits: [], picks: [] });

/** Start the creator. On an untouched sheet (all attributes 0) attributes go to −2, where the creator's points start. */
export function startBuild(c: Character): Character {
  const fresh = Object.values(c.attributes).every((v) => v === 0);
  return { ...c, build: emptyBuild(), ...(fresh ? { attributes: Object.fromEntries(Object.keys(c.attributes).map((k) => [k, -2])) as Character["attributes"] } : {}) };
}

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

/** How many times a pick is taken (repeatable talents and options); 1 for everything else. */
export function copies(c: Character, id: string): number {
  return c.build?.n?.[id] ?? 1;
}

/** For a trait that needs another one: the missing trait's name, or null when it's met. */
export function missingReq(c: Character, rs: Ruleset, id: string): string | null {
  const req = rs.pack?.items[id]?.req;
  if (!req) return null;
  const have = activeTraits(c, rs).map((t) => rs.pack!.items[t]?.n ?? "");
  return have.some((n) => n === req || n.startsWith(req)) ? null : req;
}

/** All traits in effect: chosen ones plus the ancestry's mandatory ones. */
export function activeTraits(c: Character, rs: Ruleset): string[] {
  const anc = buildAncestry(c, rs);
  const mandatory = anc?.traits.filter((t) => t.mandatory).map((t) => t.id) ?? [];
  return [...new Set([...mandatory, ...(c.build?.traits ?? [])])];
}

/** Every item whose always-on effects apply. Options count only while their feature is active. */
export function activeItems(c: Character, rs: Ruleset): string[] {
  const items = rs.pack?.items ?? {};
  const picks = c.build?.picks ?? [];
  const base = new Set([...activeTraits(c, rs), ...grantedFeatures(c, rs), ...picks.filter((id) => !items[id]?.of)]);
  return [...base, ...picks.filter((id) => { const of = items[id]?.of; return !!of && base.has(of); })];
}

export interface OptionChoice { id: string; label: string; max: number; picked: string[]; /** picks counting repeats */ count: number; /** nothing has to be picked */ optional?: boolean }

/** Options to pick inside the character's features and talents, with how many each allows. */
export function optionChoices(c: Character, rs: Ruleset): OptionChoice[] {
  const pack = rs.pack;
  if (!pack || !c.build) return [];
  const active = activeItems(c, rs);
  const extra = new Map<string, number>();
  for (const id of active) for (const [f, n] of pack.items[id]?.ox ?? []) extra.set(f, (extra.get(f) ?? 0) + n * copies(c, id));
  const picks = c.build.picks;
  return active.filter((id) => pack.items[id]?.o).map((id) => {
    const o = pack.items[id].o!;
    const picked = picks.filter((p) => o.items.includes(p));
    return { id, label: o.label, max: o.n * copies(c, id) + (extra.get(id) ?? 0), picked, count: picked.reduce((t, p) => t + copies(c, p), 0), ...(o.optional ? { optional: true } : {}) };
  });
}

/** Names of the options picked under a feature. */
export function pickedOptions(c: Character, rs: Ruleset, feature: string): string[] {
  const o = rs.pack?.items[feature]?.o;
  return o ? (c.build?.picks ?? []).filter((p) => o.items.includes(p)) : [];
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
      if (when === "armor" && !hasArmor(c)) continue;
      const k = copies(c, id);
      out.push({ label: k > 1 ? `${it.n} ×${k}` : it.n, value: v * k });
    }
  }
  for (const { label, effect } of activeStateEffects(c, rs)) {
    for (const s of effect.stats ?? []) if (s.stat === target) out.push({ label, value: s.value });
  }
  return out;
}

/** States the character can switch on (they have a feature that `needs` names). */
export function availableStates(c: Character, rs: Ruleset): StateDef[] {
  if (!rs.states || !c.build) return [];
  const have = new Set(activeItems(c, rs));
  return rs.states.filter((s) => s.needs.some((id) => have.has(id)));
}

/** Effects of the states that are on, with their add-ons, each labelled for breakdowns. */
export function activeStateEffects(c: Character, rs: Ruleset): { label: string; effect: StateEffect }[] {
  const on = new Set(c.build?.on ?? []);
  if (!on.size) return [];
  const have = new Set(activeItems(c, rs));
  const out: { label: string; effect: StateEffect }[] = [];
  for (const s of availableStates(c, rs)) {
    if (!on.has(s.key)) continue;
    out.push({ label: s.label, effect: s });
    for (const a of s.addons ?? []) if (have.has(a.needs)) out.push({ label: `${s.label}: ${rs.pack?.items[a.needs]?.n ?? a.needs}`, effect: a });
  }
  return out;
}

/** Languages a feature makes the character Fluent in, with the feature's name. */
export function featureLanguages(c: Character, rs: Ruleset): Map<string, string> {
  const out = new Map<string, string>();
  const pack = rs.pack;
  if (!pack || !c.build) return out;
  for (const id of activeItems(c, rs)) for (const l of pack.items[id]?.fl ?? []) out.set(l, pack.items[id].n);
  return out;
}

// ---------------------------------------------------------------- mastery limits

/** Normal Skill/Trade Mastery Limit by level: Novice (1), +1 every 5 levels, at most Grandmaster (5). */
export function baseMasteryLimit(level: number): number {
  return Math.min(1 + Math.floor(level / 5), 5);
}

/** A trait or feature raises this Skill/Trade's Mastery Limit by 1 (`key` like "acr" or "trade.arc"). */
export function freeLimitUp(c: Character, rs: Ruleset, key: string): string | null {
  const pack = rs.pack;
  if (!pack || !c.build) return null;
  const k = key.startsWith("trade.") ? key : `skill.${key}`;
  for (const id of activeItems(c, rs)) {
    const ml = pack.items[id]?.ml;
    if (ml && (ml.includes(k) || (k.startsWith("skill.") && ml.includes("skill.*")))) return pack.items[id].n;
  }
  return null;
}

/**
 * Mastery Limit for one Skill or Trade. A Skill or Trade can only be raised
 * once above the normal limit (p. 21-22): by a trait or feature, or in 0.11
 * by spending 1 of its points (`bought` when the mastery needs that).
 */
export function masteryCap(c: Character, rs: Ruleset, key: string): { base: number; max: number; free: string | null; bought: boolean } {
  const base = baseMasteryLimit(c.level);
  const free = freeLimitUp(c, rs, key);
  const canRaise = !!free || !!rs.buildRules?.buyLimit;
  const max = Math.min(base + (canRaise ? 1 : 0), 5);
  const bought = !free && !!rs.buildRules?.buyLimit && (c.skills[key] ?? 0) > base;
  return { base, max, free, bought };
}

export interface Budget { max: number; spent: number; maxParts: Part[] }
export interface Budgets {
  attr: Budget; skill: Budget; trade: Budget; language?: Budget; ancestry: Budget;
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
  const skillSpent = Object.entries(c.skills).filter(([k]) => !k.startsWith("trade.") && !k.startsWith("lang.")).reduce((t, [, m]) => t + m, 0);
  const free = new Set([...(rs.languages ?? []).filter((l) => l.free).map((l) => `lang.${l.key}`), ...[...featureLanguages(c, rs).keys()].map((k) => `lang.${k}`)]);
  const langSpent = Object.entries(c.skills).filter(([k]) => k.startsWith("lang.") && !free.has(k)).reduce((t, [, m]) => t + m, 0);
  const tradeSpent = Object.entries(c.skills).filter(([k]) => k.startsWith("trade.")).reduce((t, [, m]) => t + m, 0);
  const attrSpent = Object.values(c.attributes).reduce((t, v) => t + v + 2, 0);
  const traitCost = (c.build?.traits ?? []).reduce((t, id) => {
    const own = anc?.traits.find((x) => x.id === id);
    const any = own ?? pack.ancestries.flatMap((a) => a.traits).find((x) => x.id === id);
    return t + (any?.cost ?? 0) * copies(c, id);
  }, 0);
  const picks = c.build?.picks ?? [];
  const count = (list: string[]) => picks.filter((id) => list.includes(id)).reduce((t, id) => t + copies(c, id), 0);
  const s2t = c.build?.conv?.skillToTrade ?? 0;
  const t2l = c.build?.conv?.tradeToLang ?? 0;
  // Raising a Mastery Limit costs 1 point of that kind (counted as spent).
  const boughtSkill = rs.skills.filter((s) => masteryCap(c, rs, s.key).bought).length;
  const boughtTrade = rs.trades.filter((t) => masteryCap(c, rs, `trade.${t.key}`).bought).length;
  const levelBonus = Object.entries(rules.ancestryPointsAt).filter(([l]) => Number(l) <= lvl).reduce((t, [, n]) => t + n, 0);
  return {
    attr: budget([...startingAttr(c, rules), ...fromClass("attr"), ...buildParts(c, rs, "points.attr")], attrSpent),
    skill: budget([{ label: "Background", value: rules.skillPoints }, ...fromClass("skill"), { label: "Intelligence", value: intValue }, ...buildParts(c, rs, "points.skill"),
      { label: "Converted to Trade Points", value: -s2t }], skillSpent + boughtSkill),
    trade: budget([{ label: "Background", value: rules.tradePoints }, ...fromClass("trade"), ...buildParts(c, rs, "points.trade"),
      { label: `From ${s2t} Skill Point${s2t === 1 ? "" : "s"}`, value: 2 * s2t }, { label: "Converted to Language Points", value: -t2l }], tradeSpent + boughtTrade),
    ...(rules.languagePoints !== undefined ? { language: budget([{ label: "Background", value: rules.languagePoints }, ...buildParts(c, rs, "points.language"),
      { label: `From ${t2l} Trade Point${t2l === 1 ? "" : "s"}`, value: 2 * t2l }], langSpent) } : {}),
    ancestry: budget([...(anc ? [{ label: anc.name, value: anc.points }] : []), ...(levelBonus ? [{ label: "Levels", value: levelBonus }] : []), ...buildParts(c, rs, "points.ancestry")], traitCost),
    maneuvers: budget([...fromClass("maneuvers"), ...buildParts(c, rs, "known.maneuvers")], count(pack.maneuvers)),
    spells: budget([...fromClass("spells"), ...buildParts(c, rs, "known.spells"), ...firstSpellList(c, rs)], count(pack.spells)),
    talents: budget([...(cls ? [{ label: "Levels", value: rules.talentLevels.filter((l) => l <= lvl).length }] : []), ...buildParts(c, rs, "known.talents")], count(pack.talents)),
    techniques: budget([], count(pack.techniques)),
  };
}

/** Standard Array values (p. 12) and the bonus points the array and roll methods add. */
export const STANDARD_ARRAY = [3, 1, 0, -2];
const METHOD_BONUS = 2;

/**
 * Attribute points to start with, counted from −2 like Point Buy: the array or
 * rolled values are worth (value + 2) each, plus 2 bonus points.
 */
function startingAttr(c: Character, rules: BuildRules): Part[] {
  const base = c.build?.base;
  if (!base) return [{ label: "Point Buy", value: rules.attributePoints }];
  const worth = Object.values(base.values).reduce((t, v) => t + v + 2, 0);
  return [{ label: base.method === "array" ? "Standard Array" : "Rolled", value: worth }, { label: "Bonus points", value: METHOD_BONUS }];
}

/**
 * p. 201: a class without a Spell List that takes the Spellcaster Path for the
 * first time gains a Spell List and learns 1 more Spell.
 */
function firstSpellList(c: Character, rs: Ruleset): Part[] {
  const cls = buildClass(c, rs);
  if (!cls || cls.spellList || !(c.build?.picks ?? []).some((id) => id.startsWith("path.spellcaster"))) return [];
  return [{ label: "Spellcaster Path, first time", value: 1 }];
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

// ---------------------------------------------------------------- spells and maneuvers you may pick

export type PickKind = "spells" | "maneuvers";
export interface Grant { from: string; n: number; filter: PickFilter | null; used: string[] }

/** The character's Spell List, with the player's source/school choices filled in. */
export function spellList(c: Character, rs: Ruleset): PickFilter | null {
  const pack = rs.pack;
  let cls = buildClass(c, rs);
  if (cls && !cls.spellList && c.build?.opts?.listClass) cls = pack?.classes.find((x) => x.key === c.build!.opts!.listClass);
  const l = cls?.spellList;
  if (!l) return null;
  const { choose, ...fixed } = l;
  const out: PickFilter = { ...fixed };
  if (choose) {
    const picked = (c.build?.opts?.[choose.kind] ?? []).slice(0, choose.n);
    if (picked.length) out[choose.kind] = [...(out[choose.kind] ?? []), ...picked];
    else if (!fixed.sources && !fixed.schools && !fixed.tags) return { note: `choose your Spell List's ${choose.kind === "sources" ? "Spell Source" : "Spell Schools"} under Class` };
  }
  return out;
}

/** Whether a pack item fits a filter (a `list` filter uses the character's Spell List). */
export function fits(rs: Ruleset, id: string, f: PickFilter | null, list: PickFilter | null): boolean {
  if (!f) return true;
  const it = rs.pack?.items[id];
  if (!it) return false;
  if (f.list) return list ? fits(rs, id, { ...list, list: false }, null) : true;
  let checked = false;
  const any = (want: string[] | undefined, have: string[]) => {
    if (!want) return false;
    checked = true;
    return want.some((w) => have.includes(w));
  };
  const srcs = (it.sources ?? "").split(",").map((x) => x.trim());
  const hit = any(f.names, [it.n]) || any(f.types, [it.school ?? ""]) || any(f.sources, srcs) || any(f.schools, [it.school ?? ""]) || any(f.tags, it.tags ?? []);
  return hit || !checked;
}

/** Short description of a filter, for the player. */
export function filterLabel(f: PickFilter | null, list: PickFilter | null): string {
  if (!f) return "any";
  if (f.list) return list ? `your Spell List: ${filterLabel({ ...list, list: false }, null)}` : "your Spell List";
  const or = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} or ${xs[xs.length - 1]}` : xs[0]);
  const parts: string[] = [];
  if (f.names) parts.push(or(f.names));
  if (f.types) parts.push(`${or(f.types)} maneuvers`);
  if (f.sources) parts.push(`${or(f.sources)} Source`);
  if (f.schools) parts.push(`${or(f.schools)} School`);
  if (f.tags) parts.push(`${or(f.tags)} tag`);
  if (f.note) parts.push(f.note);
  return parts.join(", or ") || "any";
}

/** Every grant of spells or maneuvers the character has, and which picks fill which grant. */
export function pickGrants(c: Character, rs: Ruleset, kind: PickKind): { grants: Grant[]; unassigned: string[]; list: PickFilter | null } {
  const pack = rs.pack;
  const list = kind === "spells" ? spellList(c, rs) : null;
  if (!pack || !c.build) return { grants: [], unassigned: [], list };
  const grants: Grant[] = [];
  const cls = buildClass(c, rs);
  if (cls) {
    const n = upTo(cls.scaling[kind], c.level);
    if (n) grants.push({ from: `${cls.name} (class table)`, n, filter: kind === "spells" ? { list: true } : null, used: [] });
  }
  for (const id of activeItems(c, rs)) {
    const it = pack.items[id];
    if (!it) continue;
    const g = (it.g ?? []).filter((x) => x[0] === kind);
    const k = copies(c, id);
    if (g.length) for (const [, n, f] of g) grants.push({ from: k > 1 ? `${it.n} ×${k}` : it.n, n: n * k, filter: f?.optSchools ? schoolsFromOptions(c, rs, id, f) : f ?? null, used: [] });
    else {
      const n = (it.e ?? []).filter((e) => e[0] === `known.${kind}`).reduce((t, e) => t + e[1], 0);
      if (n) grants.push({ from: k > 1 ? `${it.n} ×${k}` : it.n, n: n * k, filter: null, used: [] });
    }
  }
  if (kind === "spells") for (const p of firstSpellList(c, rs)) grants.push({ from: p.label, n: p.value, filter: { list: true }, used: [] });
  const all = kind === "spells" ? pack.spells : pack.maneuvers;
  const picked = (c.build.picks ?? []).filter((id) => all.includes(id));
  // Fill the narrowest grants first so a pick that fits a narrow grant isn't wasted on a broad one.
  const width = (g: Grant) => all.filter((id) => fits(rs, id, g.filter, list)).length;
  const order = [...grants].sort((a, b) => width(a) - width(b));
  const left = new Set(picked);
  for (const g of order) {
    for (const id of picked) {
      if (g.used.length >= g.n) break;
      if (left.has(id) && fits(rs, id, g.filter, list)) { g.used.push(id); left.delete(id); }
    }
  }
  return { grants, unassigned: [...left], list };
}

function schoolsFromOptions(c: Character, rs: Ruleset, feature: string, f: PickFilter): PickFilter {
  const schools = pickedOptions(c, rs, feature).map((id) => rs.pack!.items[id].n);
  const { optSchools: _o, ...rest } = f;
  return schools.length ? { schools } : { ...rest, note: `pick your ${rs.pack!.items[feature].o?.label ?? "option"} under Class` };
}

/** Unpicked items that some grant with room left would allow. */
export function pickable(c: Character, rs: Ruleset, kind: PickKind): Set<string> {
  const { grants, list } = pickGrants(c, rs, kind);
  const all = kind === "spells" ? rs.pack?.spells ?? [] : rs.pack?.maneuvers ?? [];
  const open = grants.filter((g) => g.used.length < g.n);
  return new Set(all.filter((id) => !c.build?.picks.includes(id) && open.some((g) => fits(rs, id, g.filter, list))));
}

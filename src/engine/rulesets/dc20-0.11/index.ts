// DC20 Beta 0.11 ruleset.
//
// Rules from the DC20 Core Rules Beta 0.11 rulebook (Dale's copy, 2026-12-22),
// page numbers in comments. Formula structure ported from the DC20 Foundry VTT
// system (https://github.com/pazindorb/dc20rpg, MIT, (c) 2024 Patryk Błoniarz).
// docs/RULES-0.11.md lists every difference from 0.10.5.

import type { Ruleset } from "../../ruleset";
import { CONDITIONS_0_11 } from "./conditions";
import { STATES_0_11 } from "./states";
import { cantMove, conditionParts } from "../../conditions";
import { highest, noted, sum, type Part } from "../../calc";
import { deriveBudgets, deriveTrades, exhaustionPart, TRADES_0_10 } from "../shared";
import { buildParts, classStep, masteryCap, type BuildRules, type Pack } from "../../build";
import PACK from "./pack.json";
import EQUIPMENT from "./equipment.json";
import { help0_11 } from "./help";
import type { EquipmentCatalog } from "../../equipment";

// 0.11 presents Intelligence before Charisma (changelog p. 284).
const ATTRS = [
  { key: "mig", label: "Might" },
  { key: "agi", label: "Agility" },
  { key: "int", label: "Intelligence" },
  { key: "cha", label: "Charisma" },
];

// 0.11 skills (p. 13-15, 27): Animal moved to trades as Animal Handling;
// Medicine and Trickery are gone.
const SKILLS = [
  { key: "awa", label: "Awareness", attribute: "prime" },
  { key: "acr", label: "Acrobatics", attribute: "agi" },
  { key: "ath", label: "Athletics", attribute: "mig" },
  { key: "inf", label: "Influence", attribute: "cha" },
  { key: "inm", label: "Intimidation", attribute: "mig" },
  { key: "ins", label: "Insight", attribute: "cha" },
  { key: "inv", label: "Investigation", attribute: "int" },
  { key: "ste", label: "Stealth", attribute: "agi" },
  { key: "sur", label: "Survival", attribute: "int" },
];

// Trades list and attributes (p. 15-19): the 0.10 list, Glassblower renamed
// Glassblowing, plus Animal Handling.
const TRADES = [
  ...TRADES_0_10.map((t) => (t.key === "gla" ? { ...t, label: "Glassblowing" } : t)),
  { key: "ani", label: "Animal Handling", attributes: ["cha"] },
].sort((a, b) => a.label.localeCompare(b.label));

// Languages (p. 19-20); everyone is Fluent in Common (p. 23).
const LANGUAGES = [
  ...["Common", "Common Sign", "Human", "Dwarvish", "Elvish", "Gnomish", "Halfling", "Orcish"].map((l) => ({ group: "Mortal", label: l })),
  ...["Giant", "Draconic", "Fey", "Elemental"].map((l) => ({ group: "Exotic", label: l })),
  ...["Celestial", "Fiendish"].map((l) => ({ group: "Divine", label: l })),
  { group: "Outer", label: "Deep Speech" },
].map((l) => ({ ...l, key: l.label.toLowerCase().replace(/\W+/g, "-"), ...(l.label === "Common" ? { free: true } : {}) }));

const MAX_MASTERY = 5; // Grandmaster

// Creator (p. 186-189): 12 attribute points from -2 each; the class tables
// (in pack.json) hold 4 + INT skill points and 3 trade points at level 1 and
// the gains at 3, 5, 6, 8 and 10; 5 ancestry points at level 1 and 2 more at
// level 5; Talents at 2, 4, 6 and 8.
const BUILD_RULES: BuildRules = {
  attributePoints: 12,
  skillPoints: 0,
  tradePoints: 0,
  languagePoints: 2, // p. 23: Background grants Common Fluency and 2 Language Points
  ancestryPointsAt: { 1: 5, 5: 2 },
  talentLevels: [2, 4, 6, 8],
  buyLimit: true,
};
const SAVE_POINTS_PER_ATTRIBUTE = 3; // p. 28

// Tier (p. 38): 1 to level 4, 2 at 5-9, 3 at 10-14, 4 at 15-19, 5 at 20.
const tierOf = (level: number) => 1 + Math.floor(level / 5);
// Attribute Limit (p. 12): +3 at level 1, +4 at 5, +5 at 10, ...
const attributeLimit = (level: number) => 3 + Math.floor(level / 5);

export const dc20_0_11: Ruleset = {
  id: "dc20-0.11",
  label: "DC20 Beta 0.11",
  notes: [
    "Grit is gone (it's now a Talent).",
    "Save Points: 2 + Charisma, up to +3 on each attribute save.",
    "Physical and Mental saves are gone; only the four attribute saves.",
    "Max HP: class HP + Might.",
    "Tier = 1 + level ÷ 5: Heavy hit +Tier damage, Brutal +2 × Tier, Critical +Tier.",
    "Skills: Medicine, Trickery and Animal removed; Animal Handling is a trade.",
    "Passive skills: 10 + the skill's bonus.",
    "No Initiative roll: PCs go first unless half or more are Surprised.",
    "Starting Movement: 2 + Agility. Stamina has a spend limit like Mana.",
    "Conditions: Disoriented, Frightened, Incapacitated, Invisible, Paralyzed, Petrified, Terrified and Weakened removed.",
  ],
  attributes: ATTRS,
  skills: SKILLS,
  trades: TRADES,
  languages: LANGUAGES,
  resources: [
    { key: "hp", label: "HP", max: "hp.max" },
    { key: "tempHp", label: "Temp HP" },
    { key: "sp", label: "Stamina", max: "sp.max" },
    { key: "mp", label: "Mana", max: "mp.max" },
    { key: "restPoints", label: "Rest Points", max: "restPoints.max" },
    // Grit Talent (p. 191): 4 Grit Points, back on a Long Rest.
    { key: "grit", label: "Grit", max: "grit.max", optional: true },
  ],
  savePoints: { perAttributeMax: SAVE_POINTS_PER_ATTRIBUTE },
  layout: [
    {
      group: "Core",
      stats: [
        { key: "prime", label: "Prime" },
        { key: "cm", label: "Combat Mastery" },
        { key: "tier", label: "Tier" },
        { key: "attack", label: "Attack / Spell Check" },
        { key: "saveDC", label: "Save DC" },
        { key: "languageCheck", label: "Language Check" },
      ],
    },
    {
      group: "Saves",
      columns: 4,
      stats: ATTRS.map((a) => ({ key: `save.${a.key}`, label: a.label })),
    },
    {
      group: "Defenses",
      columns: 3,
      stats: [
        { key: "pd", label: "Precision Defense" },
        { key: "pd.heavy", label: "PD Heavy" },
        { key: "pd.brutal", label: "PD Brutal" },
        { key: "ad", label: "Area Defense" },
        { key: "ad.heavy", label: "AD Heavy" },
        { key: "ad.brutal", label: "AD Brutal" },
      ],
    },
    {
      group: "Resources",
      stats: [
        { key: "hp.max", label: "Max HP" },
        { key: "hp.bloodied", label: "Bloodied at" },
        { key: "hp.wellBloodied", label: "Well-Bloodied at" },
        { key: "deathThreshold", label: "Death Threshold" },
        { key: "sp.max", label: "Max Stamina" },
        { key: "mp.max", label: "Max Mana" },
        { key: "spendLimit", label: "Stamina / Mana spend limit" },
        { key: "restPoints.max", label: "Max Rest Points" },
        { key: "savePoints.max", label: "Save Points" },
      ],
    },
    {
      group: "Movement",
      stats: [
        { key: "speed", label: "Speed" },
        { key: "startingMovement", label: "Starting Movement" },
        { key: "jump", label: "Jump Distance" },
        { key: "breath", label: "Breath Duration" },
      ],
    },
    { group: "Skills", stats: SKILLS.map((s) => ({ key: `skill.${s.key}`, label: s.label })) },
  ],

  combat: { stats: ["attack", "saveDC", "speed", "startingMovement"], groups: ["Defenses", "Saves"] },
  // Conditions (p. 177-178) plus Prone (p. 163) and Grappled (p. 45): ./conditions.ts
  conditions: CONDITIONS_0_11,
  pack: PACK as unknown as Pack,
  equipment: EQUIPMENT as EquipmentCatalog,
  help: help0_11,
  buildRules: BUILD_RULES,
  states: STATES_0_11,
  // Death's Door (p. 35-36): Exhaustion 1 on dropping to 0 HP, −3 AP, a DC 10 Death Save each turn.
  deathsDoor: {
    exhaustion: 1,
    note: "Your current and max AP are 3 lower. At the start of each of your turns, make a DC 10 Death Save (a plain d20). Healing to 1 HP or more ends it.",
    saveOutcome: (total, natural) =>
      natural === 20 ? "Critical success: you're restored to 1 HP."
      : natural === 1 ? "Critical failure: you gain Bleeding 2 and fall Unconscious until you're restored to 1 HP."
      : total >= 15 ? "Success by 5: you regain 1 HP."
      : total >= 10 ? "Success: no change."
      : total <= 5 ? "Failure by 5: you gain Bleeding 2."
      : "Failure: you gain Bleeding 1.",
  },
  // p. 165 Rigid: while wearing Heavy Armor you have DisADV on Agility Saves.
  gearEdges: (c) => c.equipment.some((e) => e.kind === "armor" && e.equipped && /heavy armor/i.test(`${e.name} ${e.notes}`))
    ? [{ label: "Heavy Armor", edge: "dis", on: ["save.agi"] }] : [],
  // p. 32, 38: Heavy (beat by 5) adds Tier, Brutal (beat by 10) adds Tier again,
  // a natural 20 is a Critical Hit (always hits, +Tier); a natural 1 misses.
  attackRules: {
    critOn: 20,
    critMissOn: 1,
    // p. 32: a Critical Failure on an Attack misses and leaves you Exposed for 1 Round.
    critMissNote: "Natural 1: critical failure. The attack misses, and you're Exposed for 1 Round (attacks against you have ADV) or until you're attacked. Your GM may use Hindered instead.",
    critDamage: (level) => tierOf(level),
    tierStep: 5,
    tierDamage: (tier, level) => tier * tierOf(level),
  },
  // Rest refills (dataModel/fields/actor/resources.mjs): grit removed.
  // Rests (p. 181, 35, 42-43): spend Rest Points for HP during any rest; SP
  // comes back on a Short or Long Rest, MP and Rest Points on a Long Rest.
  // A Long Rest ends Doomed and Temp HP; a Full Rest also ends Exhaustion.
  rests: [
    { key: "quick", label: "Quick Rest", refill: [], note: "10 minutes. Spend Rest Points to regain HP." },
    { key: "short", label: "Short Rest", refill: ["sp"], note: "1 hour, at most 2 a day. Spend Rest Points to regain HP." },
    { key: "long", label: "Long Rest", refill: ["sp", "mp", "restPoints", "grit"], clearTempHp: true, clear: ["doomed"],
      note: "8 hours. Spend leftover Rest Points first (they refill after 4 hours). Each 4 hours of sleep removes 1 Exhaustion: lower it yourself." },
    { key: "full", label: "Full Rest", refill: ["sp", "mp", "restPoints", "grit"], clearTempHp: true, clear: ["doomed", "exhaustion"], note: "24 hours somewhere safe." },
  ],

  derive(c, calc) {
    const warnings: string[] = [];
    const level = c.level;

    // Attributes: characters can't go below -2.
    for (const a of ATTRS) calc.stat(`attr.${a.key}`, noted(Math.max(c.attributes[a.key as keyof typeof c.attributes] ?? 0, -2), "entered value (lowest −2)"), buildParts(c, dc20_0_11, `attr.${a.key}`));
    const attr = (k: string) => calc.get(`attr.${k}`);
    const lim = attributeLimit(level);
    for (const a of ATTRS) if (calc.get(`attr.${a.key}`) > lim) warnings.push(`${a.label} is above the level ${level} Attribute Limit of +${lim}.`);
    const A = (k: string): Part => ({ label: k === "prime" ? "Prime" : ATTRS.find((a) => a.key === k)!.label, value: k === "prime" ? calc.get("prime") : attr(k) });
    const exh = exhaustionPart(c);
    for (const a of ATTRS) calc.stat(`check.${a.key}`, sum(A(a.key)), exh);

    const cm = calc.stat("cm", noted(Math.ceil(level / 2), "half your level, rounded up", { label: "Level", value: level }));
    const CM: Part = { label: "Combat Mastery", value: cm };
    const prime = calc.stat("prime", highest(...ATTRS.map((a) => A(a.key))));
    const PRIME: Part = { label: "Prime", value: prime };
    calc.stat("tier", noted(tierOf(level), "1 + level ÷ 5, rounded down", { label: "Level", value: level }));

    // Save Points (p. 28): 2 + Charisma, at most +3 on each save.
    const spMax = calc.stat("savePoints.max", sum({ label: "Base", value: 2 }, A("cha")));
    let spent = 0;
    for (const a of ATTRS) {
      const raw = c.savePoints?.[a.key as keyof typeof c.savePoints] ?? 0;
      const pts = Math.max(0, Math.min(SAVE_POINTS_PER_ATTRIBUTE, raw));
      spent += pts;
      const parts = [...(pts ? [{ label: "Save Points", value: pts }] : []), ...exh];
      calc.stat(`save.${a.key}`, sum(A(a.key), CM), [...parts, ...buildParts(c, dc20_0_11, `save.${a.key}`)]);
    }
    calc.stat("savePoints.left", sum({ label: "Save Points", value: spMax }, { label: "Assigned", value: -spent }));
    if (spent > spMax) warnings.push(`${spent} Save Points are assigned but only ${spMax} are available.`);
    // No Physical/Mental saves and no Initiative roll in 0.11 (p. 28, 148).
    calc.stat("attack", sum(PRIME, CM), exh);
    calc.stat("saveDC", sum({ label: "Base", value: 10 }, PRIME, CM), exh);
    calc.stat("languageCheck", highest({ label: "Intelligence check", value: calc.get("check.int") }, { label: "Charisma check", value: calc.get("check.cha") }));

    // Defenses: same standard formulas as 0.10 (config.mjs), then Heavy/Brutal thresholds.
    const pd = calc.stat("pd", sum({ label: "Base", value: 8 }, CM, A("agi"), A("int")), buildParts(c, dc20_0_11, "pd"));
    calc.stat("pd.heavy", sum({ label: "Precision Defense", value: pd }, { label: "Heavy", value: 5 }));
    calc.stat("pd.brutal", sum({ label: "Precision Defense", value: pd }, { label: "Brutal", value: 10 }));
    const ad = calc.stat("ad", sum({ label: "Base", value: 8 }, CM, A("mig"), A("cha")), buildParts(c, dc20_0_11, "ad"));
    calc.stat("ad.heavy", sum({ label: "Area Defense", value: ad }, { label: "Heavy", value: 5 }));
    calc.stat("ad.brutal", sum({ label: "Area Defense", value: ad }, { label: "Brutal", value: 10 }));

    // Resources. Max HP (p. 35): class HP + Might (+ traits and talents).
    const r = c.resources;
    // With the creator, the class table gives the base; anything typed in is added as "Other".
    const typed = (label: string, value: number, cls: Part | null) => (cls ? [cls, ...(value ? [{ label: `Other ${label}`, value }] : [])] : [{ label: `${label} from class`, value }]);
    const hpStart = [...typed("HP", r.hpBase, classStep(c, dc20_0_11, "hp", "HP")), A("mig")];
    const hpTemp = conditionParts(c, dc20_0_11, "hp.max");
    const hpMax = calc.stat("hp.max", sum(...hpStart), [...buildParts(c, dc20_0_11, "hp.max"), ...hpTemp]);
    // p. 35: thresholds use max HP before temporary changes such as Doomed.
    const hpBase = hpMax - hpTemp.reduce((t, p) => t + p.value, 0);
    calc.stat("hp.bloodied", noted(Math.floor(hpBase / 2), "half of max HP (before Doomed), rounded down", { label: "Max HP", value: hpBase }));
    calc.stat("hp.wellBloodied", noted(Math.floor(hpBase / 4), "a quarter of max HP (before Doomed), rounded down", { label: "Max HP", value: hpBase }));
    calc.stat("deathThreshold", noted(-(prime + cm), "minus (Prime + Combat Mastery)", PRIME, CM));
    calc.stat("sp.max", sum(...typed("Stamina", r.spBase, classStep(c, dc20_0_11, "sp", "Stamina"))), buildParts(c, dc20_0_11, "sp.max"));
    calc.stat("mp.max", sum(...typed("Mana", r.mpBase, classStep(c, dc20_0_11, "mp", "Mana"))), buildParts(c, dc20_0_11, "mp.max"));
    // Mana Spend Limit and the new Stamina Spend Limit both equal Combat Mastery (p. 42-43).
    calc.stat("spendLimit", sum(CM));
    calc.stat("restPoints.max", sum({ label: "Max HP", value: hpMax }));
    calc.stat("grit.max", sum(...buildParts(c, dc20_0_11, "grit.max")));

    // Speed 5. Exhausted lowers it; Immobilized etc. stop you.
    const stop = cantMove(c, dc20_0_11);
    const speedParts = [...exh, ...buildParts(c, dc20_0_11, "speed")];
    if (stop) speedParts.push({ label: `${stop}: can't move`, value: -5 - speedParts.reduce((t, p) => t + p.value, 0) });
    calc.stat("speed", sum({ label: "Base", value: 5 }), speedParts);
    calc.stat("startingMovement", sum({ label: "Base", value: 2 }, A("agi")), buildParts(c, dc20_0_11, "startingMovement"));
    // Jump Distance (p. 153): Agility, minimum 1.
    calc.stat("jump", noted(Math.max(1, attr("agi")), "Agility, minimum 1", A("agi")), buildParts(c, dc20_0_11, "jump"));
    // Breath Duration (p. 188): Might, minimum 1.
    calc.stat("breath", noted(Math.max(1, attr("mig")), "Might, minimum 1", A("mig")), buildParts(c, dc20_0_11, "breath"));

    // Skills: attribute + 2 x mastery, passive = modifier + 10. The Mastery
    // Limit can be raised by 1 per Skill/Trade by a feature or 1 point (p. 21-23).
    const limitOf = (key: string) => Math.min(masteryCap(c, dc20_0_11, key).max, MAX_MASTERY);
    for (const s of SKILLS) {
      const mastery = c.skills[s.key] ?? 0;
      const limit = limitOf(s.key);
      if (mastery > limit) warnings.push(`${s.label} mastery ${mastery} is above its Mastery Limit of ${limit}.`);
      const mod = calc.stat(`skill.${s.key}`, sum(A(s.attribute), { label: `Mastery ${mastery} × 2`, value: 2 * mastery }), exh);
      calc.stat(`passive.${s.key}`, sum({ label: s.label, value: mod }, { label: "Base", value: 10 }));
    }
    deriveTrades(c, calc, TRADES, attr, exh, warnings, limitOf);
    deriveBudgets(c, calc, dc20_0_11, BUILD_RULES, attr("int"), warnings);
    return warnings;
  },
};

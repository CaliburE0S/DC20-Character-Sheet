// DC20 Beta 0.11 ruleset.
//
// Rules from the DC20 Core Rules Beta 0.11 rulebook (Dale's copy, 2026-12-22),
// page numbers in comments. Formula structure ported from the DC20 Foundry VTT
// system (https://github.com/pazindorb/dc20rpg, MIT, (c) 2024 Patryk Błoniarz).
// docs/RULES-0.11.md lists every difference from 0.10.5.

import type { Ruleset } from "../../ruleset";
import { CONDITIONS_0_11 } from "./conditions";
import { cantMove, conditionParts } from "../../conditions";
import { highest, noted, sum, type Part } from "../../calc";
import { deriveBudgets, deriveTrades, exhaustionPart, masteryLimit, TRADES_0_10 } from "../shared";
import { buildParts, classStep, type BuildRules, type Pack } from "../../build";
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
  ...["Common", "Common Sign", "Human", "Dwarven", "Elvish", "Gnomish", "Halfling", "Orcish"].map((l) => ({ group: "Mortal", label: l })),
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
        { key: "deathThreshold", label: "Death's Door" },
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
  // subsystems/target/target.mjs (features branch): Heavy adds Tier, Brutal
  // adds 2 x Tier, a Critical adds Tier; a natural 1 misses.
  attackRules: {
    critOn: 20,
    critMissOn: 1,
    critDamage: (level) => tierOf(level),
    tierStep: 5,
    tierDamage: (tier, level) => tier * tierOf(level),
  },
  // Rest refills (dataModel/fields/actor/resources.mjs): grit removed.
  rests: [
    { key: "short", label: "Short Rest", refill: ["sp"] },
    { key: "long", label: "Long Rest", refill: ["sp", "mp", "restPoints"] },
    { key: "full", label: "Full Rest", refill: ["sp", "mp", "restPoints"] },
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
      calc.stat(`save.${a.key}`, sum(A(a.key), CM), parts);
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
    const hpMax = calc.stat("hp.max", sum(...typed("HP", r.hpBase, classStep(c, dc20_0_11, "hp", "HP")), A("mig")),
      [...buildParts(c, dc20_0_11, "hp.max"), ...conditionParts(c, dc20_0_11, "hp.max")]);
    calc.stat("hp.bloodied", noted(Math.floor(hpMax / 2), "half of max HP, rounded down", { label: "Max HP", value: hpMax }));
    calc.stat("hp.wellBloodied", noted(Math.floor(hpMax / 4), "a quarter of max HP, rounded down", { label: "Max HP", value: hpMax }));
    calc.stat("deathThreshold", noted(-(prime + cm), "minus (Prime + Combat Mastery)", PRIME, CM));
    calc.stat("sp.max", sum(...typed("Stamina", r.spBase, classStep(c, dc20_0_11, "sp", "Stamina"))), buildParts(c, dc20_0_11, "sp.max"));
    calc.stat("mp.max", sum(...typed("Mana", r.mpBase, classStep(c, dc20_0_11, "mp", "Mana"))), buildParts(c, dc20_0_11, "mp.max"));
    // Mana Spend Limit and the new Stamina Spend Limit both equal Combat Mastery (p. 42-43).
    calc.stat("spendLimit", sum(CM));
    calc.stat("restPoints.max", sum({ label: "Max HP", value: hpMax }));

    // Speed 5. Exhausted lowers it; Immobilized etc. stop you.
    const stop = cantMove(c, dc20_0_11);
    const speedParts = [...exh, ...buildParts(c, dc20_0_11, "speed")];
    if (stop) speedParts.push({ label: `${stop}: can't move`, value: -5 - speedParts.reduce((t, p) => t + p.value, 0) });
    calc.stat("speed", sum({ label: "Base", value: 5 }), speedParts);
    calc.stat("startingMovement", sum({ label: "Base", value: 2 }, A("agi")), buildParts(c, dc20_0_11, "startingMovement"));
    // Jump Distance (p. 153): Agility, minimum 1.
    calc.stat("jump", noted(Math.max(1, attr("agi")), "Agility, minimum 1", A("agi")), buildParts(c, dc20_0_11, "jump"));

    // Skills: attribute + 2 x mastery, passive = modifier + 10.
    const limit = Math.min(masteryLimit(level), MAX_MASTERY);
    for (const s of SKILLS) {
      const mastery = c.skills[s.key] ?? 0;
      if (mastery > limit) warnings.push(`${s.label} mastery ${mastery} is above the level ${level} limit of ${limit}.`);
      const mod = calc.stat(`skill.${s.key}`, sum(A(s.attribute), { label: `Mastery ${mastery} × 2`, value: 2 * mastery }), exh);
      calc.stat(`passive.${s.key}`, sum({ label: s.label, value: mod }, { label: "Base", value: 10 }));
    }
    deriveTrades(c, calc, TRADES, attr, exh, warnings);
    deriveBudgets(c, calc, dc20_0_11, BUILD_RULES, attr("int"), warnings);
    return warnings;
  },
};

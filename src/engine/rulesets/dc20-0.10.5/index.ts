// DC20 Beta 0.10.5, PRELIMINARY ruleset.
//
// Core math, skills, trades, conditions and attack tiers as implemented in
// dc20rpg 0.10.7.1. Class/ancestry data and equipment properties are entered
// by hand (HP/SP/MP bases, modifiers) rather than looked up.
//
// Formulas are ported from the DC20 Foundry VTT system
// (https://github.com/pazindorb/dc20rpg, MIT, (c) 2024 Patryk Błoniarz),
// mainly module/documents/actor/actor-calculations.mjs, actor-copyItemData.mjs
// and module/settings/skillConfig.mjs, and were cross-checked against
// CharKeeper's DC20 0.10.5 implementation (formulas only, no code copied).

import type { Ruleset } from "../../ruleset";
import { deriveTrades, exhaustionPart, masteryLimit, TRADES_0_10 } from "../shared";

const ATTRS = [
  { key: "mig", label: "Might" },
  { key: "agi", label: "Agility" },
  { key: "cha", label: "Charisma" },
  { key: "int", label: "Intelligence" },
];

// Base attribute per skill (skillConfig.mjs). "prime" = Prime Modifier.
const SKILLS = [
  { key: "awa", label: "Awareness", attribute: "prime" },
  { key: "ath", label: "Athletics", attribute: "mig" },
  { key: "inm", label: "Intimidation", attribute: "mig" },
  { key: "acr", label: "Acrobatics", attribute: "agi" },
  { key: "tri", label: "Trickery", attribute: "agi" },
  { key: "ste", label: "Stealth", attribute: "agi" },
  { key: "inv", label: "Investigation", attribute: "int" },
  { key: "med", label: "Medicine", attribute: "int" },
  { key: "sur", label: "Survival", attribute: "int" },
  { key: "ani", label: "Animal", attribute: "cha" },
  { key: "ins", label: "Insight", attribute: "cha" },
  { key: "inf", label: "Influence", attribute: "cha" },
];

const MAX_MASTERY = 5; // Grandmaster

export const dc20_0_10_5: Ruleset = {
  id: "dc20-0.10.5",
  label: "DC20 Beta 0.10.5 (preliminary)",
  attributes: ATTRS,
  skills: SKILLS,
  trades: TRADES_0_10,
  resources: [
    { key: "hp", label: "HP", max: "hp.max" },
    { key: "tempHp", label: "Temp HP" },
    { key: "sp", label: "Stamina", max: "sp.max" },
    { key: "mp", label: "Mana", max: "mp.max" },
    { key: "grit", label: "Grit", max: "grit.max" },
    { key: "restPoints", label: "Rest Points", max: "restPoints.max" },
  ],
  layout: [
    {
      group: "Core",
      stats: [
        { key: "prime", label: "Prime" },
        { key: "cm", label: "Combat Mastery" },
        { key: "initiative", label: "Initiative" },
        { key: "attack", label: "Attack / Spell Check" },
        { key: "saveDC", label: "Save DC" },
        { key: "languageCheck", label: "Language Check" },
      ],
    },
    {
      group: "Saves",
      // Physical under Might + Agility, Mental under Charisma + Intelligence
      columns: 4,
      stats: [
        ...ATTRS.map((a) => ({ key: `save.${a.key}`, label: a.label })),
        { key: "save.physical", label: "Physical", span: 2 },
        { key: "save.mental", label: "Mental", span: 2 },
      ],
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
        { key: "spendLimit", label: "SP/MP spend limit" },
        { key: "grit.max", label: "Max Grit" },
        { key: "restPoints.max", label: "Max Rest Points" },
      ],
    },
    {
      group: "Movement",
      stats: [
        { key: "speed", label: "Speed" },
        { key: "jump", label: "Jump" },
      ],
    },
    { group: "Skills", stats: SKILLS.map((s) => ({ key: `skill.${s.key}`, label: s.label })) },
  ],

  // Which resources each rest refills, from the Foundry system's resource
  // `refresh` defaults (dataModel/fields/actor/resources.mjs). HP is not
  // refilled automatically by any rest there.
  combat: { stats: ["initiative", "attack", "saveDC", "speed"], groups: ["Defenses", "Saves"] },
  // Names and stackability from dc20rpg 0.10.7.1 (config.mjs, status-config.mjs).
  conditions: [
    ...[
      "Bleeding", "Burning", "Dazed", "Disoriented", "Doomed", "Exhaustion", "Exposed", "Hindered",
      "Impaired", "Slowed", "Stunned", "Weakened",
    ].map((label) => ({ key: label.toLowerCase(), label, stackable: true })),
    ...[
      "Blinded", "Charmed", "Deafened", "Frightened", "Grappled", "Immobilized", "Incapacitated",
      "Intimidated", "Invisible", "Paralyzed", "Petrified", "Poisoned", "Prone", "Restrained", "Surprised", "Taunted",
      "Tethered", "Terrified", "Unconscious",
    ].map((label) => ({ key: label.toLowerCase(), label, stackable: false })),
  ].sort((a, b) => a.label.localeCompare(b.label)),
  // dc20rpg 0.10.7.1 target.mjs: +1 damage per 5 over the defense (Heavy 5,
  // Brutal 10, ...), Critical on a natural 20 adds +2, a natural 1 misses.
  attackRules: {
    critOn: 20,
    critMissOn: 1,
    critDamage: () => 2,
    tierStep: 5,
    tierDamage: (tier) => tier,
    beyondBrutalEvery: 5,
  },
  rests: [
    { key: "short", label: "Short Rest", refill: ["sp"] },
    { key: "long", label: "Long Rest", refill: ["sp", "mp", "grit", "restPoints"] },
    { key: "full", label: "Full Rest", refill: ["sp", "mp", "grit", "restPoints"] },
  ],

  derive(c, calc) {
    const warnings: string[] = [];
    const level = c.level;

    // Attributes: characters can't go below -2.
    for (const a of ATTRS) calc.stat(`attr.${a.key}`, Math.max(c.attributes[a.key as keyof typeof c.attributes] ?? 0, -2));
    const attr = (k: string) => calc.get(`attr.${k}`);
    // Exhaustion (conditions tracker) lowers checks and saves.
    const exh = exhaustionPart(c);
    for (const a of ATTRS) calc.stat(`check.${a.key}`, attr(a.key), exh);

    const cm = calc.stat("cm", Math.ceil(level / 2));
    const prime = calc.stat("prime", Math.max(...ATTRS.map((a) => attr(a.key))));

    // Saves: attribute + Combat Mastery (save mastery is on by default for characters).
    for (const a of ATTRS) calc.stat(`save.${a.key}`, attr(a.key) + cm, exh);
    calc.stat("save.physical", Math.max(calc.get("save.mig"), calc.get("save.agi")));
    calc.stat("save.mental", Math.max(calc.get("save.int"), calc.get("save.cha")));

    calc.stat("initiative", attr("agi") + cm);
    calc.stat("attack", prime + cm, exh);
    calc.stat("languageCheck", Math.max(calc.get("check.int"), calc.get("check.cha")));
    calc.stat("saveDC", 10 + prime + cm);

    // Defenses: standard formulas, then Heavy/Brutal thresholds.
    const pd = calc.stat("pd", 8 + cm + attr("agi") + attr("int"));
    calc.stat("pd.heavy", pd + 5);
    calc.stat("pd.brutal", pd + 10);
    const ad = calc.stat("ad", 8 + cm + attr("mig") + attr("cha"));
    calc.stat("ad.heavy", ad + 5);
    calc.stat("ad.brutal", ad + 10);

    // Resources. Class/ancestry contributions are entered manually until the
    // class progression data is added with the 0.11 ruleset.
    const r = c.resources;
    const hpMax = calc.stat("hp.max", r.hpBase + attr("mig"));
    calc.stat("hp.bloodied", Math.floor(hpMax / 2));
    calc.stat("hp.wellBloodied", Math.floor(hpMax / 4));
    calc.stat("deathThreshold", -(prime + cm));
    calc.stat("sp.max", r.spBase);
    calc.stat("mp.max", r.mpBase);
    calc.stat("spendLimit", cm);
    calc.stat("grit.max", 2 + attr("cha"));
    calc.stat("restPoints.max", hpMax);

    calc.stat("speed", 5);
    calc.stat("jump", Math.max(attr("agi"), 1));

    // Skills: attribute + 2 x mastery. Mastery cap rises every 5 levels.
    const limit = Math.min(masteryLimit(level), MAX_MASTERY);
    for (const s of SKILLS) {
      const mastery = c.skills[s.key] ?? 0;
      if (mastery > limit) warnings.push(`${s.label} mastery ${mastery} is above the level ${level} limit of ${limit}.`);
      const base = s.attribute === "prime" ? prime : attr(s.attribute);
      calc.stat(`skill.${s.key}`, base + 2 * mastery, exh);
    }
    deriveTrades(c, calc, TRADES_0_10, attr, exh, warnings);
    return warnings;
  },
};

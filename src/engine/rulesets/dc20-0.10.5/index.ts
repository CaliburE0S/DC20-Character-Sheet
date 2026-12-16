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
import { CONDITIONS_0_10 } from "./conditions";
import { cantMove, conditionParts } from "../../conditions";
import { highest, noted, sum, type Part } from "../../calc";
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
  // Names, summaries and automatic effects: ./conditions.ts
  conditions: CONDITIONS_0_10,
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
    for (const a of ATTRS) calc.stat(`attr.${a.key}`, noted(Math.max(c.attributes[a.key as keyof typeof c.attributes] ?? 0, -2), "entered value (lowest −2)"));
    const attr = (k: string) => calc.get(`attr.${k}`);
    const A = (k: string): Part => ({ label: k === "prime" ? "Prime" : ATTRS.find((a) => a.key === k)!.label, value: k === "prime" ? calc.get("prime") : attr(k) });
    // Exhaustion (conditions tracker) lowers checks and saves.
    const exh = exhaustionPart(c);
    for (const a of ATTRS) calc.stat(`check.${a.key}`, sum(A(a.key)), exh);

    const cm = calc.stat("cm", noted(Math.ceil(level / 2), "half your level, rounded up", { label: "Level", value: level }));
    const CM: Part = { label: "Combat Mastery", value: cm };
    const prime = calc.stat("prime", highest(...ATTRS.map((a) => A(a.key))));
    const PRIME: Part = { label: "Prime", value: prime };

    // Saves: attribute + Combat Mastery (save mastery is on by default for characters).
    for (const a of ATTRS) calc.stat(`save.${a.key}`, sum(A(a.key), CM), exh);
    calc.stat("save.physical", highest({ label: "Might save", value: calc.get("save.mig") }, { label: "Agility save", value: calc.get("save.agi") }));
    calc.stat("save.mental", highest({ label: "Intelligence save", value: calc.get("save.int") }, { label: "Charisma save", value: calc.get("save.cha") }));

    calc.stat("initiative", sum(A("agi"), CM));
    calc.stat("attack", sum(PRIME, CM), exh);
    calc.stat("languageCheck", highest({ label: "Intelligence check", value: calc.get("check.int") }, { label: "Charisma check", value: calc.get("check.cha") }));
    calc.stat("saveDC", sum({ label: "Base", value: 10 }, PRIME, CM), exh);

    // Defenses: standard formulas, then Heavy/Brutal thresholds.
    const pd = calc.stat("pd", sum({ label: "Base", value: 8 }, CM, A("agi"), A("int")));
    calc.stat("pd.heavy", sum({ label: "Precision Defense", value: pd }, { label: "Heavy", value: 5 }));
    calc.stat("pd.brutal", sum({ label: "Precision Defense", value: pd }, { label: "Brutal", value: 10 }));
    const ad = calc.stat("ad", sum({ label: "Base", value: 8 }, CM, A("mig"), A("cha")));
    calc.stat("ad.heavy", sum({ label: "Area Defense", value: ad }, { label: "Heavy", value: 5 }));
    calc.stat("ad.brutal", sum({ label: "Area Defense", value: ad }, { label: "Brutal", value: 10 }));

    // Resources. Class/ancestry contributions are entered manually until the
    // class progression data is added with the 0.11 ruleset.
    const r = c.resources;
    const hpMax = calc.stat("hp.max", sum({ label: "Class & ancestry HP", value: r.hpBase }, A("mig")), conditionParts(c, dc20_0_10_5, "hp.max"));
    calc.stat("hp.bloodied", noted(Math.floor(hpMax / 2), "half of max HP, rounded down", { label: "Max HP", value: hpMax }));
    calc.stat("hp.wellBloodied", noted(Math.floor(hpMax / 4), "a quarter of max HP, rounded down", { label: "Max HP", value: hpMax }));
    calc.stat("deathThreshold", noted(-(prime + cm), "minus (Prime + Combat Mastery)", PRIME, CM));
    calc.stat("sp.max", sum({ label: "Stamina from class", value: r.spBase }));
    calc.stat("mp.max", sum({ label: "Mana from class", value: r.mpBase }));
    calc.stat("spendLimit", sum(CM));
    calc.stat("grit.max", sum({ label: "Base", value: 2 }, A("cha")));
    calc.stat("restPoints.max", sum({ label: "Max HP", value: hpMax }));

    // Speed: Exhaustion lowers it (actor-calculations.mjs _movement); Immobilized etc. stop you.
    const stop = cantMove(c, dc20_0_10_5);
    const speedParts = [...exh];
    if (stop) speedParts.push({ label: `${stop}: can't move`, value: -5 - exh.reduce((t, p) => t + p.value, 0) });
    calc.stat("speed", sum({ label: "Base", value: 5 }), speedParts);
    calc.stat("jump", noted(Math.max(attr("agi"), 1), "Agility, at least 1", A("agi")));

    // Skills: attribute + 2 x mastery. Mastery cap rises every 5 levels.
    const limit = Math.min(masteryLimit(level), MAX_MASTERY);
    for (const s of SKILLS) {
      const mastery = c.skills[s.key] ?? 0;
      if (mastery > limit) warnings.push(`${s.label} mastery ${mastery} is above the level ${level} limit of ${limit}.`);
      calc.stat(`skill.${s.key}`, sum(A(s.attribute), { label: `Mastery ${mastery} × 2`, value: 2 * mastery }), exh);
    }
    deriveTrades(c, calc, TRADES_0_10, attr, exh, warnings);
    return warnings;
  },
};

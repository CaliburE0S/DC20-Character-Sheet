// DC20 0.11, DRAFT ruleset (preview).
//
// Built before the official 0.11 release from the in-progress 0.11 work in the
// DC20 Foundry VTT system (https://github.com/pazindorb/dc20rpg, MIT,
// (c) 2024 Patryk Błoniarz), branch `features` at commit bb5ca52
// ("0.11.0.0 changes - part 19", 2026-12-15). Every difference from the 0.10.5
// ruleset is listed in `notes` below and in docs/RULES-0.11.md so it can be
// checked line by line against the official changelog.
//
// Not offered to players until the GM turns on preview rules.

import type { Ruleset } from "../../ruleset";
import { CONDITIONS_0_11 } from "./conditions";
import { cantMove, conditionParts } from "../../conditions";
import { highest, noted, sum, type Part } from "../../calc";
import { deriveTrades, exhaustionPart, masteryLimit, TRADES_0_10 } from "../shared";

const ATTRS = [
  { key: "mig", label: "Might" },
  { key: "agi", label: "Agility" },
  { key: "cha", label: "Charisma" },
  { key: "int", label: "Intelligence" },
];

// 0.11 skill list (settings/skillConfig.mjs): Animal moved to trades as
// Animal Handling; Medicine and Trickery are gone.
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

const TRADES = [...TRADES_0_10, { key: "ani", label: "Animal Handling", attributes: ["cha"] }].sort((a, b) =>
  a.label.localeCompare(b.label),
);

const MAX_MASTERY = 5; // Grandmaster
const SAVE_POINTS_PER_ATTRIBUTE = 3; // actor-helpers.mjs _increaseSave

const tierOf = (level: number) => 1 + Math.floor(level / 5);

export const dc20_0_11: Ruleset = {
  id: "dc20-0.11",
  label: "DC20 0.11 (draft)",
  preview: true,
  notes: [
    "Grit is gone as a resource.",
    "Save Points: 2 + Charisma points to add to attribute saves (up to 3 per attribute).",
    "Max HP: class HP + 2 × Might (from level 1) instead of + Might.",
    "Tier = 1 + level ÷ 5 (rounded down).",
    "Heavy hit adds Tier damage, Brutal hit adds 2 × Tier, nothing extra beyond Brutal.",
    "Critical hit adds Tier damage (was +2).",
    "Skills: Animal became the trade Animal Handling; Medicine and Trickery removed.",
    "Passive skills: skill modifier + 10.",
    "Starting Movement: 2 + Agility.",
    "Jump distance is no longer tracked.",
    "Conditions removed: Disoriented, Frightened, Incapacitated, Paralyzed, Petrified, Terrified, Weakened.",
    "UNVERIFIED: the 0.11 code has no Initiative check; the sheet keeps Agility + Combat Mastery until the changelog says otherwise.",
  ],
  attributes: ATTRS,
  skills: SKILLS,
  trades: TRADES,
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
        { key: "restPoints.max", label: "Max Rest Points" },
        { key: "savePoints.max", label: "Save Points" },
      ],
    },
    {
      group: "Movement",
      stats: [
        { key: "speed", label: "Speed" },
        { key: "startingMovement", label: "Starting Movement" },
      ],
    },
    { group: "Skills", stats: SKILLS.map((s) => ({ key: `skill.${s.key}`, label: s.label })) },
  ],

  combat: { stats: ["initiative", "attack", "saveDC", "speed"], groups: ["Defenses", "Saves"] },
  // 0.11 condition list (helpers/config.mjs DROPDOWN_DATA.conditions) plus the
  // statuses Prone, Grappled and Invisible; stackability from status-config.mjs.
  // Names, summaries and automatic effects: ./conditions.ts
  conditions: CONDITIONS_0_11,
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
    for (const a of ATTRS) calc.stat(`attr.${a.key}`, noted(Math.max(c.attributes[a.key as keyof typeof c.attributes] ?? 0, -2), "entered value (lowest −2)"));
    const attr = (k: string) => calc.get(`attr.${k}`);
    const A = (k: string): Part => ({ label: k === "prime" ? "Prime" : ATTRS.find((a) => a.key === k)!.label, value: k === "prime" ? calc.get("prime") : attr(k) });
    const exh = exhaustionPart(c);
    for (const a of ATTRS) calc.stat(`check.${a.key}`, sum(A(a.key)), exh);

    const cm = calc.stat("cm", noted(Math.ceil(level / 2), "half your level, rounded up", { label: "Level", value: level }));
    const CM: Part = { label: "Combat Mastery", value: cm };
    const prime = calc.stat("prime", highest(...ATTRS.map((a) => A(a.key))));
    const PRIME: Part = { label: "Prime", value: prime };
    calc.stat("tier", noted(tierOf(level), "1 + level ÷ 5, rounded down", { label: "Level", value: level }));

    // Save Points (actorData.mjs savePoints: max "2 + @chaValue"; spent = sum of points).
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
    calc.stat("save.physical", highest({ label: "Might save", value: calc.get("save.mig") }, { label: "Agility save", value: calc.get("save.agi") }));
    calc.stat("save.mental", highest({ label: "Intelligence save", value: calc.get("save.int") }, { label: "Charisma save", value: calc.get("save.cha") }));

    calc.stat("initiative", sum(A("agi"), CM));
    calc.stat("attack", sum(PRIME, CM), exh);
    calc.stat("saveDC", sum({ label: "Base", value: 10 }, PRIME, CM), exh);
    calc.stat("languageCheck", highest({ label: "Intelligence check", value: calc.get("check.int") }, { label: "Charisma check", value: calc.get("check.cha") }));

    // Defenses: same standard formulas as 0.10 (config.mjs), then Heavy/Brutal thresholds.
    const pd = calc.stat("pd", sum({ label: "Base", value: 8 }, CM, A("agi"), A("int")));
    calc.stat("pd.heavy", sum({ label: "Precision Defense", value: pd }, { label: "Heavy", value: 5 }));
    calc.stat("pd.brutal", sum({ label: "Precision Defense", value: pd }, { label: "Brutal", value: 10 }));
    const ad = calc.stat("ad", sum({ label: "Base", value: 8 }, CM, A("mig"), A("cha")));
    calc.stat("ad.heavy", sum({ label: "Area Defense", value: ad }, { label: "Heavy", value: 5 }));
    calc.stat("ad.brutal", sum({ label: "Area Defense", value: ad }, { label: "Brutal", value: 10 }));

    // Resources. Max HP uses migHpBonus (actor-roll.mjs): 2 x Might from level 1.
    const r = c.resources;
    const migHp = level > 0 ? 2 * attr("mig") : attr("mig");
    const hpMax = calc.stat("hp.max", sum({ label: "Class & ancestry HP", value: r.hpBase }, { label: level > 0 ? "2 × Might" : "Might", value: migHp }), conditionParts(c, dc20_0_11, "hp.max"));
    calc.stat("hp.bloodied", noted(Math.floor(hpMax / 2), "half of max HP, rounded down", { label: "Max HP", value: hpMax }));
    calc.stat("hp.wellBloodied", noted(Math.floor(hpMax / 4), "a quarter of max HP, rounded down", { label: "Max HP", value: hpMax }));
    calc.stat("deathThreshold", noted(-(prime + cm), "minus (Prime + Combat Mastery)", PRIME, CM));
    calc.stat("sp.max", sum({ label: "Stamina from class", value: r.spBase }));
    calc.stat("mp.max", sum({ label: "Mana from class", value: r.mpBase }));
    calc.stat("spendLimit", sum(CM));
    calc.stat("restPoints.max", sum({ label: "Max HP", value: hpMax }));

    // Speed: Exhaustion lowers it (actor-calculations.mjs _movement); Immobilized etc. stop you.
    const stop = cantMove(c, dc20_0_11);
    const speedParts = [...exh];
    if (stop) speedParts.push({ label: `${stop}: can't move`, value: -5 - exh.reduce((t, p) => t + p.value, 0) });
    calc.stat("speed", sum({ label: "Base", value: 5 }), speedParts);
    calc.stat("startingMovement", sum({ label: "Base", value: 2 }, A("agi")));

    // Skills: attribute + 2 x mastery, passive = modifier + 10.
    const limit = Math.min(masteryLimit(level), MAX_MASTERY);
    for (const s of SKILLS) {
      const mastery = c.skills[s.key] ?? 0;
      if (mastery > limit) warnings.push(`${s.label} mastery ${mastery} is above the level ${level} limit of ${limit}.`);
      const mod = calc.stat(`skill.${s.key}`, sum(A(s.attribute), { label: `Mastery ${mastery} × 2`, value: 2 * mastery }), exh);
      calc.stat(`passive.${s.key}`, sum({ label: s.label, value: mod }, { label: "Base", value: 10 }));
    }
    deriveTrades(c, calc, TRADES, attr, exh, warnings);
    return warnings;
  },
};

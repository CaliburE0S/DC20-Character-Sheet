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
  conditions: [
    ...["Bleeding", "Burning", "Dazed", "Doomed", "Exhaustion", "Exposed", "Hindered", "Impaired", "Slowed", "Stunned"].map(
      (label) => ({ key: label.toLowerCase(), label, stackable: true }),
    ),
    ...[
      "Blinded", "Charmed", "Deafened", "Grappled", "Immobilized", "Intimidated", "Invisible", "Poisoned", "Prone",
      "Restrained", "Surprised", "Taunted", "Tethered", "Unconscious",
    ].map((label) => ({ key: label.toLowerCase(), label, stackable: false })),
  ].sort((a, b) => a.label.localeCompare(b.label)),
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
    for (const a of ATTRS) calc.stat(`attr.${a.key}`, Math.max(c.attributes[a.key as keyof typeof c.attributes] ?? 0, -2));
    const attr = (k: string) => calc.get(`attr.${k}`);
    const exh = exhaustionPart(c);
    for (const a of ATTRS) calc.stat(`check.${a.key}`, attr(a.key), exh);

    const cm = calc.stat("cm", Math.ceil(level / 2));
    const prime = calc.stat("prime", Math.max(...ATTRS.map((a) => attr(a.key))));
    calc.stat("tier", tierOf(level));

    // Save Points (actorData.mjs savePoints: max "2 + @chaValue"; spent = sum of points).
    const spMax = calc.stat("savePoints.max", 2 + attr("cha"));
    let spent = 0;
    for (const a of ATTRS) {
      const raw = c.savePoints?.[a.key as keyof typeof c.savePoints] ?? 0;
      const pts = Math.max(0, Math.min(SAVE_POINTS_PER_ATTRIBUTE, raw));
      spent += pts;
      const parts = [...(pts ? [{ label: "Save Points", value: pts }] : []), ...exh];
      calc.stat(`save.${a.key}`, attr(a.key) + cm, parts);
    }
    calc.stat("savePoints.left", spMax - spent);
    if (spent > spMax) warnings.push(`${spent} Save Points are assigned but only ${spMax} are available.`);
    calc.stat("save.physical", Math.max(calc.get("save.mig"), calc.get("save.agi")));
    calc.stat("save.mental", Math.max(calc.get("save.int"), calc.get("save.cha")));

    calc.stat("initiative", attr("agi") + cm);
    calc.stat("attack", prime + cm, exh);
    calc.stat("saveDC", 10 + prime + cm);
    calc.stat("languageCheck", Math.max(calc.get("check.int"), calc.get("check.cha")));

    // Defenses: same standard formulas as 0.10 (config.mjs), then Heavy/Brutal thresholds.
    const pd = calc.stat("pd", 8 + cm + attr("agi") + attr("int"));
    calc.stat("pd.heavy", pd + 5);
    calc.stat("pd.brutal", pd + 10);
    const ad = calc.stat("ad", 8 + cm + attr("mig") + attr("cha"));
    calc.stat("ad.heavy", ad + 5);
    calc.stat("ad.brutal", ad + 10);

    // Resources. Max HP uses migHpBonus (actor-roll.mjs): 2 x Might from level 1.
    const r = c.resources;
    const migHp = level > 0 ? 2 * attr("mig") : attr("mig");
    const hpMax = calc.stat("hp.max", r.hpBase + migHp);
    calc.stat("hp.bloodied", Math.floor(hpMax / 2));
    calc.stat("hp.wellBloodied", Math.floor(hpMax / 4));
    calc.stat("deathThreshold", -(prime + cm));
    calc.stat("sp.max", r.spBase);
    calc.stat("mp.max", r.mpBase);
    calc.stat("spendLimit", cm);
    calc.stat("restPoints.max", hpMax);

    calc.stat("speed", 5);
    calc.stat("startingMovement", 2 + attr("agi"));

    // Skills: attribute + 2 x mastery, passive = modifier + 10.
    const limit = Math.min(masteryLimit(level), MAX_MASTERY);
    for (const s of SKILLS) {
      const mastery = c.skills[s.key] ?? 0;
      if (mastery > limit) warnings.push(`${s.label} mastery ${mastery} is above the level ${level} limit of ${limit}.`);
      const base = s.attribute === "prime" ? prime : attr(s.attribute);
      const mod = calc.stat(`skill.${s.key}`, base + 2 * mastery, exh);
      calc.stat(`passive.${s.key}`, mod + 10);
    }
    deriveTrades(c, calc, TRADES, attr, exh, warnings);
    return warnings;
  },
};

// "While active" states for DC20 Beta 0.11: Rage (p. 227) and the Monk
// Stances (p. 256). Numbers the sheet can apply are listed as stats and
// roll edges; everything else is a short note in our own words.
import type { StateDef } from "../../ruleset";

const stance = (key: string, label: string, extra: Partial<StateDef> = {}): StateDef => ({
  key: `stance.${key}`, label, group: "stance", needs: [`o.monk-stance.${key}`],
  // Mystic Soul, Expert (p. 258): while in a Stance, +2 Speed and Jump Distance, 2 Temp HP each turn.
  addons: [{ needs: "sf.monk.mystic-soul.expert", stats: [{ stat: "speed", value: 2 }, { stat: "jump", value: 2 }], note: "Gain 2 Temp HP at the start of each of your turns." }],
  ...extra,
});

export const STATES_0_11: StateDef[] = [
  {
    key: "rage", label: "Raging", needs: ["c.berserker.rage"],
    stats: [{ stat: "pd", value: -5 }, { stat: "ad", value: -5 }],
    edges: [{ edge: "adv", on: ["save.mig", "save.agi"] }],
    note: "+1 damage on Martial Attacks with Unarmed Strikes or Melee Weapons. Resistance to all damage except True.",
    addons: [
      { needs: "t.berserker.unfathomable-strength", edges: [{ edge: "adv", on: ["check.mig"] }], note: "You can wield Two-Handed Weapons in one hand." },
      { needs: "sf.berserker.spirit-guardian.ancestral-guardian", edges: [{ edge: "adv", on: ["save.int", "save.cha"] }], note: "ADV on Death Saves." },
    ],
  },
  stance("bear-stance", "Bear Stance", { note: "Heavy, Brutal and Critical Martial hits deal +1 damage and ignore Physical Resistance." }),
  stance("bull-stance", "Bull Stance"),
  stance("cobra-stance", "Cobra Stance", { note: "+1 Melee Martial damage against creatures that damaged you since your last turn." }),
  stance("eagle-stance", "Eagle Stance"),
  stance("gazelle-stance", "Gazelle Stance", {
    stats: [{ stat: "speed", value: 3 }, { stat: "jump", value: 3 }],
    edges: [{ edge: "adv", on: ["save.agi"] }],
    note: "ADV on Acrobatics Checks. You ignore Difficult Terrain.",
  }),
  stance("mantis-stance", "Mantis Stance"),
  stance("mongoose-stance", "Mongoose Stance"),
  stance("scorpion-stance", "Scorpion Stance"),
  stance("turtle-stance", "Turtle Stance", { edges: [{ edge: "adv", on: ["save.mig"] }], note: "You're Slowed 2. Limited Physical Resistance and Prone Resistance." }),
  stance("wolf-stance", "Wolf Stance", { note: "+1 Melee Martial damage against Flanked or Prone targets." }),
];

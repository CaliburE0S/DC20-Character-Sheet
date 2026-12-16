// Conditions for the 0.11 DRAFT, from the dc20rpg `features` branch
// (status-config.mjs at bb5ca52). Starts from the 0.10 list, drops the seven
// removed conditions and applies the changed effects. Summaries are our own.
import type { ConditionDef } from "../../ruleset";
import { ALL_CHECKS, CONDITIONS_0_10, MENTAL_CHECKS, PHYS_SAVES } from "../dc20-0.10.5/conditions";

const REMOVED = ["disoriented", "frightened", "incapacitated", "paralyzed", "petrified", "terrified", "weakened"];

const CHANGED: Record<string, Partial<ConditionDef>> = {
  bleeding: { summary: "Take X true damage at the start of each of your turns. Patch Wound (1 AP, DC 10 Survival) removes stacks; healing can be traded for stacks." },
  burning: { summary: "Take X fire damage at the start of each of your turns. Treat Burn (1 AP, DC 10 Survival) removes stacks; water ends it." },
  dazed: {
    summary: "DisADV X on Charisma, Intelligence and Spell Checks; you can't Sustain effects.",
    effects: [{ edge: "dis", on: MENTAL_CHECKS }, { edge: "dis", on: ["attack"], when: "if this is a Spell Check" }],
  },
  stunned: { summary: "Current and max AP lowered by X." },
  charmed: { summary: "Your charmer has ADV on Checks against you (not Attacks or Checks that force a Save); you can't target them with harmful effects." },
  immobilized: { summary: "You can't move.", effects: [{ noMove: true }] },
  grappled: { summary: "Immobilized. Spend 1 AP on a Might or Agility Save vs the grappler's Save DC to escape.", effects: [{ noMove: true }] },
  restrained: { summary: "You can't move; your Attacks have DisADV and attacks against you have ADV.", effects: [{ noMove: true }, { edge: "dis", on: ["attack"] }] },
  taunted: {
    summary: "DisADV on Attacks and Save-forcing Checks against anyone other than the source.",
    effects: [{ edge: "dis", on: ALL_CHECKS, when: "if the target isn't the source of the taunt" }],
  },
  unconscious: {
    summary: "Drop what you hold and fall Prone; unaware, can't move, speak or spend AP; fail Physical Saves; attacks within 1 Space auto-hit and crit.",
    effects: [{ noMove: true }, { autoFail: PHYS_SAVES, when: "unless it's against a poison or disease" }],
  },
};

export const CONDITIONS_0_11: ConditionDef[] = CONDITIONS_0_10.filter((c) => !REMOVED.includes(c.key)).map((c) => ({
  ...c,
  ...CHANGED[c.key],
}));

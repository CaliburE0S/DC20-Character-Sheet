// Conditions for 0.10.5. Effects are ported from the dc20rpg Foundry system
// 0.10.7.1 (module/statusEffects/status-config.mjs, MIT). Summaries are short
// paraphrases written for this sheet, not rulebook text.
import type { ConditionDef } from "../../ruleset";

export const PHYS_CHECKS = ["check.mig", "check.agi"];
export const MENTAL_CHECKS = ["check.int", "check.cha"];
export const PHYS_SAVES = ["save.mig", "save.agi"];
export const MENTAL_SAVES = ["save.int", "save.cha"];
export const ALL_CHECKS = [...PHYS_CHECKS, ...MENTAL_CHECKS, "check.prime", "attack"];

const stack = (key: string, label: string, summary: string, effects: ConditionDef["effects"] = []): ConditionDef =>
  ({ key, label, stackable: true, summary, effects });
const single = (key: string, label: string, summary: string, effects: ConditionDef["effects"] = []): ConditionDef =>
  ({ key, label, stackable: false, summary, effects });

export const CONDITIONS_0_10: ConditionDef[] = [
  stack("bleeding", "Bleeding", "Take X true damage at the start of each of your turns. Ends when you regain HP; Medicine can remove stacks."),
  stack("burning", "Burning", "Take X fire damage at the start of each of your turns. Water puts it out; an adjacent creature can spend 1 AP to remove a stack."),
  stack("dazed", "Dazed", "DisADV X on Mental Checks (Charisma, Intelligence, Spell).", [
    { edge: "dis", on: MENTAL_CHECKS },
    { edge: "dis", on: ["attack"], when: "if this is a Spell Check" },
  ]),
  stack("disoriented", "Disoriented", "DisADV X on Mental Saves.", [{ edge: "dis", on: MENTAL_SAVES }]),
  stack("doomed", "Doomed", "Current and max HP lowered by X; healing restores X less.", [{ stat: "hp.max", perStack: -1 }]),
  stack("exhaustion", "Exhaustion", "−X on all Checks and Saves; Speed and Save DC −X. Six stacks: you die."),
  stack("exposed", "Exposed", "Attacks against you have ADV X."),
  stack("hindered", "Hindered", "DisADV X on Attacks.", [{ edge: "dis", on: ["attack"] }]),
  stack("impaired", "Impaired", "DisADV X on Physical Checks (Might, Agility, Martial).", [
    { edge: "dis", on: PHYS_CHECKS },
    { edge: "dis", on: ["attack"], when: "if this is a Martial Check" },
  ]),
  stack("slowed", "Slowed", "Each Space you move costs X extra Spaces."),
  stack("stunned", "Stunned", "Current and max AP lowered by X. At 4+: Incapacitated, attacks against you have ADV, you fail Physical Saves."),
  stack("weakened", "Weakened", "DisADV X on Physical Saves.", [{ edge: "dis", on: PHYS_SAVES }]),

  single("blinded", "Blinded", "You can't see: DisADV on Attacks, attacks against you have ADV, all terrain is difficult, sight-based Awareness fails.", [
    { edge: "dis", on: ["attack"] },
    { autoFail: ["check.prime"], when: "if this Awareness Check relies on sight" },
  ]),
  single("charmed", "Charmed", "Your charmer has ADV on Charisma Checks against you, and you can't target them with harmful effects."),
  single("deafened", "Deafened", "You can't hear: hearing-based Awareness fails, melee attacks against you have ADV.", [
    { autoFail: ["check.prime"], when: "if this Awareness Check relies on hearing" },
  ]),
  single("frightened", "Frightened", "DisADV on all Checks against the source; you can't willingly move closer to it.", [
    { edge: "dis", on: ALL_CHECKS, when: "if this is against the source" },
  ]),
  single("grappled", "Grappled", "Immobilized (Speed 0, DisADV on Agility Saves). Spend 1 AP on a Martial Check vs their Athletics to escape.", [
    { noMove: true },
    { edge: "dis", on: ["save.agi"] },
  ]),
  single("immobilized", "Immobilized", "You can't move and have DisADV on Agility Saves.", [{ noMove: true }, { edge: "dis", on: ["save.agi"] }]),
  single("incapacitated", "Incapacitated", "You can't move or speak, spend AP or take Minor Actions.", [{ noMove: true }]),
  single("intimidated", "Intimidated", "DisADV on all Checks against the source.", [
    { edge: "dis", on: ALL_CHECKS, when: "if this is against the source" },
  ]),
  single("invisible", "Invisible", "Creatures can't see you unless they can see the invisible: you count as Unseen.", [
    { edge: "adv", on: ["attack"], when: "if the target can't see you" },
  ]),
  single("paralyzed", "Paralyzed", "Incapacitated; you fail Physical Saves (except vs poison/disease); attacks against you have ADV and crit within 1 Space.", [
    { noMove: true },
    { autoFail: PHYS_SAVES, when: "unless it's against a poison or disease" },
  ]),
  single("petrified", "Petrified", "Turned to stone: Incapacitated, unaware, fail Physical Saves, attacks against you have ADV, resist all damage but bludgeoning (vulnerable).", [
    { noMove: true },
    { autoFail: PHYS_SAVES },
  ]),
  single("poisoned", "Poisoned", "Effects depend on the poison; check its source."),
  single("prone", "Prone", "DisADV on Attacks; melee attacks against you have ADV, ranged have DisADV. Crawling costs 1 extra Space; standing up costs 2.", [
    { edge: "dis", on: ["attack"] },
  ]),
  single("restrained", "Restrained", "Immobilized; your Attacks have DisADV and attacks against you have ADV.", [
    { noMove: true },
    { edge: "dis", on: ["save.agi"] },
    { edge: "dis", on: ["attack"] },
  ]),
  single("surprised", "Surprised", "Current and max AP lowered by 2."),
  single("taunted", "Taunted", "DisADV on Attacks against anyone other than the source.", [
    { edge: "dis", on: ["attack"], when: "if the target isn't the source of the taunt" },
  ]),
  single("tethered", "Tethered", "You can't move farther than the stated distance from your tether."),
  single("terrified", "Terrified", "You must use your turns to get as far from the source as you can (Move, or Dodge if you can't)."),
  single("unconscious", "Unconscious", "Drop what you hold and fall Prone; Incapacitated and unaware; fail Physical Saves; attacks against you have ADV and crit within 1 Space.", [
    { noMove: true },
    { autoFail: PHYS_SAVES, when: "unless it's against a poison or disease" },
  ]),
].sort((a, b) => a.label.localeCompare(b.label));

// Conditions for DC20 Beta 0.11: the Conditions List (rulebook p. 177-178)
// plus the statuses Prone and Invisible (p. 163) and Grappled (p. 45).
// Summaries are our own short wording; see the rulebook for full text.
// Keys stay the same as 0.10 so switching rules keeps a sheet's conditions
// (Exhaustion is now called Exhausted but keeps the key "exhaustion").
import type { ConditionDef } from "../../ruleset";
import { ALL_CHECKS, MENTAL_CHECKS, PHYS_CHECKS, PHYS_SAVES } from "../dc20-0.10.5/conditions";

const stack = (key: string, label: string, summary: string, effects: ConditionDef["effects"] = []): ConditionDef =>
  ({ key, label, stackable: true, summary, effects });
const single = (key: string, label: string, summary: string, effects: ConditionDef["effects"] = []): ConditionDef =>
  ({ key, label, stackable: false, summary, effects });

export const CONDITIONS_0_11: ConditionDef[] = [
  stack("bleeding", "Bleeding", "Take X true damage at the start of each of your turns. Patch Wound (1 AP, DC 10 Survival) ends stacks; you can give up healing to end stacks."),
  stack("burning", "Burning", "Take X fire damage at the start of each of your turns. Treat Burn (1 AP, DC 10 Survival) ends stacks; a gallon of water ends it."),
  stack("dazed", "Dazed", "DisADV X on Charisma, Intelligence and Spell Checks. You can't Sustain effects.", [
    { edge: "dis", on: MENTAL_CHECKS },
    { edge: "dis", on: ["attack"], when: "if this is a Spell Check" },
  ]),
  stack("doomed", "Doomed", "Current and max HP lowered by X; healing restores X less. Ends on a Long Rest.", [{ stat: "hp.max", perStack: -1 }]),
  stack("exhaustion", "Exhausted", "−X on all Checks and Saves; Speed and Save DC −X. Exhausted 6: you die."),
  stack("exposed", "Exposed", "Attack Checks against you have ADV X."),
  stack("hindered", "Hindered", "DisADV X on Attack Checks.", [{ edge: "dis", on: ["attack"] }]),
  stack("impaired", "Impaired", "DisADV X on Agility, Might and Martial Checks.", [
    { edge: "dis", on: PHYS_CHECKS },
    { edge: "dis", on: ["attack"], when: "if this is a Martial Check" },
  ]),
  stack("slowed", "Slowed", "Each Space you move costs X extra Spaces."),
  stack("stunned", "Stunned", "Current and max AP lowered by X."),

  single("blinded", "Blinded", "You can't see (others are Unseen to you: they have ADV attacking you, you have DisADV attacking them). All terrain is difficult unless guided.", [
    { edge: "dis", on: ["attack"], when: "if the target is Unseen by you" },
    { autoFail: ["check.prime"], when: "if this Awareness Check relies on sight" },
  ]),
  single("charmed", "Charmed", "Your charmer has ADV on Checks against you (not Attacks or Checks that force a Save)."),
  single("deafened", "Deafened", "You can't hear (creatures can be Unheard by you).", [
    { autoFail: ["check.prime"], when: "if this Awareness Check relies on hearing" },
  ]),
  single("grappled", "Grappled", "You're Immobilized. Spend 1 AP on a Might or Agility Save against the grappler's Save DC to escape.", [{ noMove: true }]),
  single("immobilized", "Immobilized", "You can't move.", [{ noMove: true }]),
  single("intimidated", "Intimidated", "DisADV on all Checks against the source of the intimidation.", [
    { edge: "dis", on: ALL_CHECKS, when: "if this is against the source" },
  ]),
  single("invisible", "Invisible", "You're Unseen by creatures that can't see the invisible: ADV on your Attacks against them, DisADV on theirs against you.", [
    { edge: "adv", on: ["attack"], when: "if the target can't see you" },
  ]),
  single("prone", "Prone", "DisADV on your Attacks; Ranged Attacks against you have DisADV, Melee ADV. You can only Crawl; standing up costs 2 Spaces.", [
    { edge: "dis", on: ["attack"] },
  ]),
  single("restrained", "Restrained", "You can't move; your Attacks have DisADV and Attacks against you have ADV.", [
    { noMove: true },
    { edge: "dis", on: ["attack"] },
  ]),
  single("surprised", "Surprised", "Current and max AP lowered by 2."),
  single("taunted", "Taunted", "DisADV on Attack Checks, and Checks that force a Save, against anyone other than the source.", [
    { edge: "dis", on: ALL_CHECKS, when: "if the target isn't the source of the taunt" },
  ]),
  single("tethered", "Tethered", "You can't move farther than the stated distance from your Tether."),
  single("unconscious", "Unconscious", "Drop what you hold and fall Prone; unaware, can't move, speak, spend AP or take Minor Actions; fail Might and Agility Saves (not vs poison/disease); attacks within 1 Space auto-hit and crit.", [
    { noMove: true },
    { autoFail: PHYS_SAVES, when: "unless it's against a poison or disease" },
  ]),
].sort((a, b) => a.label.localeCompare(b.label));

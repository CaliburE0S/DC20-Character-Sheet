import { describe, expect, it } from "vitest";
import { computeSheet, getRuleset } from "../src/engine";
import { createCharacter, normalizeCharacter, type Character } from "../src/engine/character";
import { cantMove, rollEffects, rollScopes } from "../src/engine/conditions";

const rs10 = getRuleset("dc20-0.10.5");
const rs11 = getRuleset("dc20-0.11");
function hero(conds: Record<string, number>, patch: Partial<Character> = {}): Character {
  const conditions = Object.fromEntries(Object.entries(conds).map(([k, stacks]) => [k, { stacks, note: "" }]));
  return {
    ...createCharacter(),
    level: 3,
    attributes: { mig: 3, agi: 1, cha: 0, int: -1 },
    resources: { ...createCharacter().resources, hpBase: 8 },
    conditions,
    ...patch,
  };
}

describe("condition effects", () => {
  it("every condition has a summary", () => {
    for (const rs of [rs10, rs11]) for (const d of rs.conditions) expect(d.summary, d.key).toBeTruthy();
  });

  it("exhaustion lowers Save DC and Speed too", () => {
    const base = computeSheet(hero({})).values;
    const v = computeSheet(hero({ exhaustion: 2 })).values;
    expect(v.saveDC).toBe(base.saveDC - 2);
    expect(v.speed).toBe(3);
  });

  it("doomed lowers max HP per stack", () => {
    expect(computeSheet(hero({ doomed: 2 })).values["hp.max"]).toBe(computeSheet(hero({})).values["hp.max"] - 2);
  });

  it("immobilized and friends set Speed to 0, even with exhaustion", () => {
    expect(computeSheet(hero({ grappled: 1, exhaustion: 1 })).values.speed).toBe(0);
    expect(cantMove(hero({ restrained: 1 }), rs10)).toBe("Restrained");
    expect(computeSheet(hero({ prone: 1 })).values.speed).toBe(5);
  });

  it("ADV/DisADV on your own rolls, stacking and cancelling", () => {
    const c = hero({ hindered: 2, dazed: 1 });
    expect(rollEffects(c, rs10, ["attack"]).edge).toBe(-2);
    expect(rollEffects(c, rs10, ["attack"]).ask.join()).toMatch(/Dazed.*Spell Check/);
    expect(rollEffects(c, rs10, rollScopes(rs10, "skill.ins", {})).edge).toBe(-1); // Insight is a CHA check
    expect(rollEffects(c, rs10, rollScopes(rs10, "skill.ath", {})).edge).toBe(0);
    expect(rollEffects(hero({ weakened: 1 }), rs10, rollScopes(rs10, "save.physical", {})).edge).toBe(-1);
  });

  it("situational effects are notes, not preselected", () => {
    const e = rollEffects(hero({ intimidated: 1 }), rs10, ["check.mig"]);
    expect(e.edge).toBe(0);
    expect(e.ask[0]).toMatch(/against the source/);
    expect(rollEffects(hero({ petrified: 1 }), rs10, ["save.agi"]).autoFail).toMatch(/Petrified/);
  });

  it("0.11 changes: immobilized no longer gives DisADV on Agility Saves", () => {
    const c = hero({ immobilized: 1 }, { ruleset: "dc20-0.11" });
    expect(rollEffects(c, rs10, ["save.agi"]).edge).toBe(-1);
    expect(rollEffects(c, rs11, ["save.agi"]).edge).toBe(0);
    expect(computeSheet(c).values.speed).toBe(0);
  });

  it("trades use the attribute they roll with", () => {
    const v = computeSheet(hero({})).values;
    expect(rollScopes(rs10, "trade.alc", v)).toEqual(["check.agi"]); // INT -1 vs AGI 1
  });

  it("can be switched off per sheet, and the switch is saved", () => {
    const off = hero({ exhaustion: 2, grappled: 1, hindered: 1 }, { conditionEffects: false });
    const v = computeSheet(off).values;
    expect(v.speed).toBe(5);
    expect(v["save.mig"]).toBe(computeSheet(hero({})).values["save.mig"]);
    expect(rollEffects(off, rs10, ["attack"]).edge).toBe(0);
    expect(normalizeCharacter(JSON.parse(JSON.stringify(off))).conditionEffects).toBe(false);
  });
});

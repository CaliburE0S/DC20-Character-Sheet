import { describe, expect, it } from "vitest";
import { attackOutcome, computeSheet, LATEST_RULESET, RULESETS, selectableRulesets, switchRuleset } from "../src/engine";
import { createCharacter, normalizeCharacter, type Character } from "../src/engine/character";
import { adjustResource, applyRest } from "../src/engine/resources";
import { dc20_0_11 } from "../src/engine/rulesets/dc20-0.11";

// Worked examples for the DC20 Beta 0.11 ruleset (rulebook page numbers in the ruleset).
function hero(patch: Partial<Character> = {}): Character {
  return {
    ...createCharacter(),
    ruleset: "dc20-0.11",
    level: 3,
    attributes: { mig: 3, agi: 1, cha: 2, int: -1 },
    resources: { ...createCharacter().resources, hpBase: 8, spBase: 2, mpBase: 0 },
    ...patch,
  };
}

describe("dc20-0.11", () => {
  it("is the default for new characters; old saves without a ruleset stay on 0.10.5", () => {
    expect(dc20_0_11.preview).toBeFalsy();
    expect(LATEST_RULESET).toBe("dc20-0.11");
    expect(createCharacter().ruleset).toBe("dc20-0.11");
    expect(selectableRulesets(false).map((r) => r.id)).toEqual(["dc20-0.10.5", "dc20-0.11"]);
    const { ruleset: _drop, ...legacy } = createCharacter();
    expect(normalizeCharacter(JSON.parse(JSON.stringify(legacy))).ruleset).toBe("dc20-0.10.5");
  });

  it("max HP is class HP + Might (p. 35)", () => {
    expect(computeSheet(hero()).values["hp.max"]).toBe(11);
    expect(computeSheet(hero({ level: 0 })).values["hp.max"]).toBe(11);
  });

  it("no Physical/Mental saves, no Initiative; Jump and spend limit are there", () => {
    const v = computeSheet(hero()).values;
    expect(v["save.physical"]).toBeUndefined();
    expect(v["save.mental"]).toBeUndefined();
    expect(v.initiative).toBeUndefined();
    expect(v.jump).toBe(1);
    expect(computeSheet(hero({ attributes: { mig: 0, agi: 3, cha: 0, int: 0 } })).values.jump).toBe(3);
    expect(v.spendLimit).toBe(2);
    expect(dc20_0_11.layout.flatMap((g) => g.stats.map((s) => s.key))).not.toContain("initiative");
  });

  it("warns above the Attribute Limit (3 + level ÷ 5)", () => {
    expect(computeSheet(hero({ attributes: { mig: 4, agi: 0, cha: 0, int: 0 } })).warnings.join()).toMatch(/Attribute Limit of \+3/);
    expect(computeSheet(hero({ level: 5, attributes: { mig: 4, agi: 0, cha: 0, int: 0 } })).warnings.join()).not.toMatch(/Attribute Limit/);
  });

  it("the official condition list (Exhausted keeps its key)", () => {
    const keys = dc20_0_11.conditions.map((c) => c.key);
    for (const k of ["frightened", "incapacitated", "paralyzed", "petrified", "terrified", "weakened", "disoriented", "poisoned"]) expect(keys).not.toContain(k);
    expect(dc20_0_11.conditions.find((c) => c.key === "exhaustion")?.label).toBe("Exhausted");
    expect(keys).toEqual(expect.arrayContaining(["prone", "grappled", "invisible", "tethered", "surprised"]));
  });

  it("tier from level", () => {
    expect([1, 4, 5, 9, 10, 20].map((level) => computeSheet(hero({ level })).values.tier)).toEqual([1, 1, 2, 2, 3, 5]);
  });

  it("save points: 2 + Charisma, up to 3 per attribute", () => {
    const v = computeSheet(hero({ savePoints: { agi: 2, int: 9 } })).values;
    expect(v["savePoints.max"]).toBe(4);
    expect(v["save.agi"]).toBe(1 + 2 + 2); // AGI + CM + points
    expect(v["save.int"]).toBe(-1 + 2 + 3); // capped at 3
    expect(v["savePoints.left"]).toBe(-1);
    expect(computeSheet(hero({ savePoints: { agi: 2, int: 3 } })).warnings.join()).toMatch(/Save Points/);
  });

  it("passive skills, starting movement, Grit only from the Grit Talent", () => {
    const v = computeSheet(hero({ skills: { awa: 1 } })).values;
    expect(v["skill.awa"]).toBe(5); // prime 3 + 2
    expect(v["passive.awa"]).toBe(15);
    expect(v.startingMovement).toBe(3);
    expect(v["grit.max"]).toBe(0);
    expect(dc20_0_11.resources.find((r) => r.key === "grit")?.optional).toBe(true);
    expect(v["skill.med"]).toBeUndefined();
  });

  it("Animal Handling is a trade", () => {
    const v = computeSheet(hero({ skills: { "trade.ani": 1 } })).values;
    expect(v["trade.ani"]).toBe(4); // CHA 2 + 2
  });

  it("exhaustion lowers checks, saves and skills", () => {
    const v = computeSheet(hero({ conditions: { exhaustion: { stacks: 2, note: "" } } })).values;
    expect(v["check.mig"]).toBe(1);
    expect(v["save.mig"]).toBe(3);
    expect(v["skill.ath"]).toBe(1);
  });

  it("attacks: heavy +tier, brutal +2 x tier, crit +tier", () => {
    const rules = dc20_0_11.attackRules;
    const at = (level: number, natural: number) => attackOutcome(rules, 20, natural, "2", level).tiers.map((t) => t.damage);
    expect(at(1, 12)).toEqual(["2", "3", "4"]);
    expect(at(5, 12)).toEqual(["2", "4", "6"]);
    expect(at(5, 20)).toEqual(["4", "6", "8"]);
    expect(rules.beyondBrutalEvery).toBeUndefined();
  });

  it("rests and resource buttons; Grit has no points without the talent", () => {
    const c = hero({ resources: { ...hero().resources, sp: 0, grit: 1 } });
    const r = applyRest(c, "long").resources;
    expect(r.sp).toBe(2);
    expect(r.grit).toBe(0); // grit.max is 0 without the Grit Talent
    expect(adjustResource(c, "grit", 5).resources.grit).toBe(1); // can't go above max (kept if already above)
    expect(adjustResource(c, "sp", 5).resources.sp).toBe(2);
  });
});

describe("switching rules versions", () => {
  const old = (): Character => ({
    ...createCharacter(),
    ruleset: "dc20-0.10.5",
    level: 3,
    skills: { ani: 2, med: 1, tri: 1, awa: 1 },
    resources: { ...createCharacter().resources, grit: 2 },
  });

  it("moves Animal to the Animal Handling trade and keeps everything else", () => {
    const up = switchRuleset(old(), "dc20-0.11");
    expect(up.ruleset).toBe("dc20-0.11");
    expect(up.skills).toEqual({ ani: 2, med: 1, tri: 1, awa: 1, "trade.ani": 2 });
    expect(up.resources.grit).toBe(2);
  });

  it("round trip changes nothing", () => {
    const back = switchRuleset(switchRuleset(old(), "dc20-0.11"), "dc20-0.10.5");
    expect(back.ruleset).toBe("dc20-0.10.5");
    expect(back.skills.ani).toBe(2);
    expect(computeSheet(back).values).toEqual(computeSheet(old()).values);
  });

  it("does not overwrite a trade already set", () => {
    const c = { ...old(), skills: { ani: 2, "trade.ani": 1 } };
    expect(switchRuleset(c, "dc20-0.11").skills["trade.ani"]).toBe(1);
  });

  it("save points survive storage and are ignored by 0.10.5", () => {
    const c = normalizeCharacter(JSON.parse(JSON.stringify({ ...old(), savePoints: { mig: 2 } })));
    expect(c.savePoints).toEqual({ mig: 2 });
    expect(computeSheet(c).values["save.mig"]).toBe(computeSheet(old()).values["save.mig"]);
    expect(() => switchRuleset(c, "nope")).toThrow();
    expect(Object.keys(RULESETS)).toEqual(["dc20-0.10.5", "dc20-0.11"]);
  });
});

import { describe, expect, it } from "vitest";
import { computeSheet } from "../src/engine";
import { createCharacter, type Character } from "../src/engine/character";

// Worked examples using the 0.10.5 formulas ported from the DC20 Foundry system.
function hero(patch: Partial<Character> = {}): Character {
  return {
    ...createCharacter(),
    level: 3,
    attributes: { mig: 3, agi: 1, cha: 0, int: -1 },
    resources: { ...createCharacter().resources, hpBase: 8, spBase: 2, mpBase: 0 },
    ...patch,
  };
}

describe("dc20-0.10.5 fundamentals", () => {
  const v = computeSheet(hero()).values;

  it("core numbers", () => {
    expect(v.cm).toBe(2); // ceil(3/2)
    expect(v.prime).toBe(3); // highest attribute
    expect(v.initiative).toBe(3); // AGI 1 + CM 2
    expect(v.attack).toBe(5); // Prime 3 + CM 2
    expect(v.saveDC).toBe(15); // 10 + 3 + 2
  });

  it("saves", () => {
    expect(v["save.mig"]).toBe(5);
    expect(v["save.int"]).toBe(1);
    expect(v["save.physical"]).toBe(5); // max(MIG, AGI)
    expect(v["save.mental"]).toBe(2); // max(INT, CHA)
  });

  it("defenses", () => {
    expect(v.pd).toBe(10); // 8 + 2 + 1 + (-1)
    expect(v["pd.heavy"]).toBe(15);
    expect(v["pd.brutal"]).toBe(20);
    expect(v.ad).toBe(13); // 8 + 2 + 3 + 0
  });

  it("resources", () => {
    expect(v["hp.max"]).toBe(11); // 8 + MIG 3
    expect(v["hp.bloodied"]).toBe(5);
    expect(v["hp.wellBloodied"]).toBe(2);
    expect(v.deathThreshold).toBe(-5); // -(3 + 2)
    expect(v["grit.max"]).toBe(2); // 2 + CHA 0
    expect(v["restPoints.max"]).toBe(11);
    expect(v.spendLimit).toBe(2);
  });

  it("movement", () => {
    expect(v.speed).toBe(5);
    expect(v.jump).toBe(1);
  });

  it("skills use attribute + 2 x mastery, Awareness uses Prime", () => {
    const s = computeSheet(hero({ skills: { ath: 1, awa: 1 } })).values;
    expect(s["skill.ath"]).toBe(5);
    expect(s["skill.awa"]).toBe(5);
    expect(s["skill.inv"]).toBe(-1);
  });

  it("warns when mastery is above the level limit", () => {
    expect(computeSheet(hero({ skills: { ath: 2 } })).warnings.length).toBe(1); // level 3 cap is 1
    expect(computeSheet(hero({ level: 5, skills: { ath: 2 } })).warnings.length).toBe(0);
  });

  it("clamps attributes at -2", () => {
    expect(computeSheet(hero({ attributes: { mig: -4, agi: 0, cha: 0, int: 0 } })).values["attr.mig"]).toBe(-2);
  });
});

describe("modifiers and overrides", () => {
  const mod = (target: string, value: number, op: "add" | "set" = "add", enabled = true) => ({
    id: target + value, label: "Test", target, op, value, enabled,
  });

  it("an add modifier changes the stat and everything derived from it", () => {
    const v = computeSheet(hero({ modifiers: [mod("attr.agi", 1)] })).values;
    expect(v["attr.agi"]).toBe(2);
    expect(v.pd).toBe(11);
    expect(v.initiative).toBe(4);
  });

  it("set replaces the calculated value; disabled modifiers are ignored", () => {
    const v = computeSheet(hero({ modifiers: [mod("speed", 6, "set"), mod("pd", 5, "add", false)] })).values;
    expect(v.speed).toBe(6);
    expect(v.pd).toBe(10);
  });

  it("a manual override always wins and flows into dependents", () => {
    const r = computeSheet(hero({ overrides: { cm: 4 }, modifiers: [mod("cm", 1)] }));
    expect(r.values.cm).toBe(4);
    expect(r.values.pd).toBe(12);
    expect(r.breakdown.cm).toMatchObject({ base: 2, override: 4 });
  });

  it("breakdown lists each contribution", () => {
    const b = computeSheet(hero({ modifiers: [mod("pd", 1), mod("pd", 2)] })).breakdown.pd;
    expect(b.base).toBe(10);
    expect(b.parts.map((p) => p.value)).toEqual([1, 2]);
    expect(b.value).toBe(13);
  });

  it("an unknown ruleset falls back with a warning instead of failing", () => {
    expect(computeSheet(hero({ ruleset: "dc20-9.9" })).warnings[0]).toMatch(/Unknown ruleset/);
  });
});

describe("layering", () => {
  it("the engine imports nothing from UI, storage or Owlbear code", async () => {
    const { readdirSync, readFileSync, statSync } = await import("node:fs");
    const { join } = await import("node:path");
    const walk = (d: string): string[] =>
      readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
    for (const f of walk("src/engine")) {
      const src = readFileSync(f, "utf8");
      expect(src, f).not.toMatch(/from\s+["'](\.\.\/)+(ui|storage|obr)\b|@owlbear-rodeo|svelte/);
    }
  });
});

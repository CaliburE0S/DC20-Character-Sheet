import { describe, expect, it } from "vitest";
import { computeSheet, getRuleset } from "../src/engine";
import { createCharacter, normalizeCharacter, type Character } from "../src/engine/character";
import { activeTraits, buildParts, grantedFeatures, levelGains } from "../src/engine/build";
import { cleanFoundry } from "../src/ui/rulesText";

const rs = getRuleset("dc20-0.10.5");
const pack = rs.pack!;
const byName = <T extends { name: string }>(list: T[], n: string) => list.find((x) => x.name === n)!;
const item = (n: string) => Object.entries(pack.items).find(([, i]) => i.n === n)![0];
const barb = byName(pack.classes, "Barbarian");
const human = byName(pack.ancestries, "Human");
const dwarf = byName(pack.ancestries, "Dwarf");

function hero(patch: Partial<Character> = {}): Character {
  return {
    ...createCharacter(),
    ruleset: "dc20-0.10.5",
    level: 3,
    attributes: { mig: 3, agi: 1, cha: 0, int: -1 },
    build: { class: barb.id, ancestry: human.id, traits: [], picks: [] },
    ...patch,
  };
}

describe("character creator (0.10.5)", () => {
  it("pack has the 13 classes and 12 ancestries, names and numbers only", () => {
    expect(pack.classes).toHaveLength(13);
    expect(pack.ancestries).toHaveLength(12);
    expect(JSON.stringify(pack)).not.toMatch(/<p>|description/);
  });

  it("HP, Stamina and Mana come from the class table", () => {
    const v = computeSheet(hero()).values;
    expect(v["hp.max"]).toBe(8 + 2 + 2 + 3); // Barbarian 8, +2, +2, Might 3
    expect(v["sp.max"]).toBe(3); // +2 at 1, +1 at 3
    expect(v["mp.max"]).toBe(0);
    // typed values are added on top and labelled
    const b = computeSheet(hero({ resources: { ...createCharacter().resources, hpBase: 1 } })).breakdown["hp.max"];
    expect(b.steps!.map((s) => s.label)).toEqual(["Barbarian HP (levels 1–3)", "Other HP", "Might"]);
  });

  it("point budgets", () => {
    const v = computeSheet(hero({ skills: { ath: 1, "trade.bla": 2 } })).values;
    expect(v["points.attr.max"]).toBe(12 + 1); // +1 at level 3 (index 2)
    expect(v["points.attr.left"]).toBe(13 - (5 + 3 + 2 + 1));
    expect(v["points.skill.max"]).toBe(5 + 1 + -1); // background, class, INT
    expect(v["points.skill.left"]).toBe(4);
    expect(v["points.trade.left"]).toBe(3 + 1 - 2);
    expect(v["points.ancestry.max"]).toBe(5);
    expect(v["points.talents.max"]).toBe(1); // level 2 talent
  });

  it("traits: mandatory ones apply, costs count, effects change numbers", () => {
    const tough = dwarf.traits.find((t) => pack.items[t.id].n === "Tough")!;
    const c = hero({ build: { class: barb.id, ancestry: dwarf.id, traits: [tough.id], picks: [] } });
    expect(activeTraits(c, rs)).toContain(dwarf.traits.find((t) => t.mandatory)!.id);
    const v = computeSheet(c).values;
    expect(v["hp.max"]).toBe(15 + 1);
    expect(v["points.ancestry.left"]).toBe(5 - tough.cost);
  });

  it("class features by level, and no-armor effects", () => {
    expect(grantedFeatures(hero({ level: 1 }), rs).map((id) => pack.items[id].n)).toContain("Rage");
    expect(grantedFeatures(hero({ level: 1 }), rs).map((id) => pack.items[id].n)).not.toContain("Battlecry");
    const speed = computeSheet(hero()).values.speed;
    expect(speed).toBe(6); // Berserker +1 without armor
    const armored = hero({ equipment: [{ id: "a", name: "Mail", kind: "armor", equipped: true, pdBonus: 0, adBonus: 0, attackBonus: 0, damage: "" }] as Character["equipment"] });
    expect(computeSheet(armored).values.speed).toBe(5);
    expect(buildParts(hero(), rs, "pd")).toEqual([]); // Rage is a toggle, never automatic
  });

  it("picks count against what's known", () => {
    const v = computeSheet(hero({ build: { class: barb.id, traits: [], picks: [item("Parry"), pack.talents[0]] } })).values;
    expect(v["points.maneuvers.max"]).toBe(2 + 1); // Barbarian table: 2 at level 1, +1 at 3
    expect(v["points.maneuvers.left"]).toBe(v["points.maneuvers.max"] - 1);
    expect(v["points.talents.left"]).toBe(0);
  });

  it("level-up summary", () => {
    const g = levelGains(hero(), rs, rs.buildRules!, 4)!;
    expect(g.hp).toBe(2);
    expect(g.ancestry).toBe(2);
    expect(g.talent).toBe(true);
  });

  it("build survives save/load; junk is dropped", () => {
    const c = normalizeCharacter(JSON.parse(JSON.stringify({ ...hero(), build: { class: barb.id, traits: ["a", 3, "a"], picks: null } })));
    expect(c.build).toEqual({ class: barb.id, traits: ["a"], picks: [] });
    expect(normalizeCharacter({ id: "x" }).build).toBeUndefined();
    expect(computeSheet(normalizeCharacter({ id: "x" })).values["points.attr.max"]).toBeUndefined();
  });

  it("Foundry links become plain names", () => {
    expect(cleanFoundry("See @UUID[Compendium.dc20rpg.classes.Item.x]{Rage} and [[/r 1d4]]")).toBe("See Rage and 1d4");
  });
});

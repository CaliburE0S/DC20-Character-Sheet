import { describe, expect, it } from "vitest";
import { computeSheet } from "../src/engine";
import { createCharacter, type Character } from "../src/engine/character";
import { grantedFeatures, levelGains, optionChoices } from "../src/engine/build";
import { dc20_0_11 } from "../src/engine/rulesets/dc20-0.11";

// Worked examples for the 0.11 creator, from the rulebook class tables (p. 222-283).
const pack = dc20_0_11.pack!;
const cls = (name: string) => pack.classes.find((c) => c.name === name)!;
const anc = (name: string) => pack.ancestries.find((a) => a.name === name)!;
function hero(patch: Partial<Character> = {}, build: Partial<NonNullable<Character["build"]>> = {}): Character {
  return {
    ...createCharacter(),
    level: 1,
    attributes: { mig: 2, agi: 1, int: 0, cha: -1 },
    build: { class: cls("Berserker").id, traits: [], picks: [], ...build },
    ...patch,
  };
}
const v = (c: Character) => computeSheet(c).values;

describe("0.11 creator data", () => {
  it("has the 13 classes and 15 ancestries of the rulebook", () => {
    expect(pack.classes.map((c) => c.name)).toContain("Berserker");
    expect(pack.classes.map((c) => c.name)).not.toContain("Barbarian");
    expect(pack.classes).toHaveLength(13);
    expect(pack.ancestries.map((a) => a.name)).toEqual(expect.arrayContaining(["Furborn", "Featherborn", "Finborn", "Scaleborn", "Chitinborn"]));
    expect(pack.source.book).toMatch(/0\.11/);
    for (const it of Object.values(pack.items)) expect(it.p).toBeGreaterThan(0);
  });

  it("class tables: HP, Stamina/Mana and known counts for levels 1 to 10", () => {
    expect(cls("Berserker").scaling.hp).toEqual([9, 1, 2, 1, 2, 1, 2, 1, 2, 2]);
    expect(cls("Wizard").scaling.mp).toEqual([6, 0, 3, 0, 3, 0, 3, 0, 3, 3]);
    expect(cls("Wizard").scaling.spells).toEqual([4, 0, 1, 0, 1, 0, 1, 0, 1, 1]);
    expect(cls("Spellblade").scaling.hp).toEqual([8, 1, 1, 1, 2, 1, 1, 1, 2, 1]);
    expect(cls("Spellblade").scaling.sp).toEqual([1, 0, 0, 0, 1, 0, 0, 0, 1, 0]);
    for (const c of pack.classes) {
      expect(c.scaling.skill).toEqual([4, 0, 1, 0, 2, 1, 0, 1, 0, 2]);
      expect(c.scaling.trade).toEqual([3, 0, 1, 0, 1, 0, 0, 1, 0, 1]);
      expect(c.scaling.attr).toEqual([0, 0, 1, 0, 1, 0, 0, 1, 0, 1]);
    }
  });
});

describe("0.11 creator math", () => {
  it("level 1 Berserker: class HP + Might + Primal Strength, AD without armor", () => {
    const x = v(hero());
    expect(x["hp.max"]).toBe(9 + 2 + 3);
    expect(x["sp.max"]).toBe(2);
    expect(x.ad).toBe(8 + 1 + 2 - 1 + 2);
    expect(x.speed).toBe(6);
    expect(x.jump).toBe(2);
  });

  it("points at level 1 and level 5", () => {
    const one = v(hero());
    expect(one["points.attr.max"]).toBe(12);
    expect(one["points.skill.max"]).toBe(4); // 4 + INT 0
    expect(one["points.trade.max"]).toBe(3);
    expect(one["points.ancestry.max"]).toBe(5);
    expect(one["points.talents.max"]).toBe(0);
    const five = v(hero({ level: 5, attributes: { mig: 2, agi: 1, int: 2, cha: -1 } }));
    expect(five["points.attr.max"]).toBe(14);
    expect(five["points.skill.max"]).toBe(4 + 1 + 2 + 2);
    expect(five["points.trade.max"]).toBe(5);
    expect(five["points.ancestry.max"]).toBe(7);
    expect(five["points.talents.max"]).toBe(2);
    expect(five["points.maneuvers.max"]).toBe(4);
  });

  it("Path Progression and subclass features", () => {
    const c = hero({ level: 7 }, { picks: ["path.martial.2", "path.spellcaster.4", "sub.berserker.elemental-fury"] });
    const x = v(c);
    expect(x["sp.max"]).toBe(2 + 1 + 1 + 1 + 1); // table to 7 + Martial Path
    expect(x["mp.max"]).toBe(3);
    // p. 201: a class without a Spell List learns 1 more Spell the first time it takes the Spellcaster Path.
    expect(x["points.spells.max"]).toBe(2);
    const names = grantedFeatures(c, dc20_0_11).map((id) => pack.items[id].n);
    expect(names).toEqual(expect.arrayContaining(["Rage", "Expert Berserker", "Raging Elements", "Expert Elemental Fury"]));
    expect(names).not.toContain("Master Elemental Fury");
    expect(levelGains(c, dc20_0_11, dc20_0_11.buildRules!, 10)!.features.map((id) => pack.items[id].n)).toContain("Master Elemental Fury");
  });

  it("ancestry traits change numbers and cost points", () => {
    const elf = anc("Elf");
    const quick = elf.traits.find((t) => pack.items[t.id].n === "Quick")!;
    const x = v(hero({}, { ancestry: elf.id, traits: [quick.id] }));
    expect(x.speed).toBe(6 + 2);
    expect(x.startingMovement).toBe(2 + 1 + 2);
    expect(x["points.ancestry.left"]).toBe(4);
    const human = anc("Human");
    const inc = human.traits.find((t) => pack.items[t.id].n === "Attribute Increase")!;
    expect(v(hero({}, { ancestry: human.id, traits: [inc.id] }))["points.attr.max"]).toBe(13);
  });

  it("only general talents and the class's own are offered", () => {
    const berserker = pack.talents.filter((id) => !pack.items[id].src || pack.items[id].src === "berserker").map((id) => pack.items[id].n);
    expect(berserker).toContain("Healthy");
    expect(berserker).toContain("Empowered Rage");
    expect(berserker).not.toContain("Twinned Spell");
    expect(v(hero({ level: 6 }, { picks: ["t.general.healthy"] }))["hp.max"]).toBe(9 + 1 + 2 + 1 + 2 + 1 + 2 + 3 + 1 + 6);
  });
});

import { pickable, pickGrants } from "../src/engine/build";
const id = (kind: "spells" | "maneuvers", n: string) => (kind === "spells" ? pack.spells : pack.maneuvers).find((x) => pack.items[x].n === n)!;

describe("0.11 spell and maneuver limits", () => {
  it("a Cleric's class spells come from the Divine list", () => {
    const c = hero({}, { class: cls("Cleric").id, picks: [id("spells", "Heal"), id("spells", "Fire Bolt")] });
    const g = pickGrants(c, dc20_0_11, "spells");
    expect(g.grants[0].used.map((x) => pack.items[x].n)).toEqual(["Heal"]);
    expect(g.unassigned.map((x) => pack.items[x].n)).toEqual(["Fire Bolt"]);
    expect(computeSheet(c).warnings.join()).toMatch(/Fire Bolt isn't allowed/);
    expect(pickable(c, dc20_0_11, "spells").has(id("spells", "Fire Bolt"))).toBe(false);
  });

  it("a narrow grant (High Elf Magic, Arcane) is filled before the broad one", () => {
    const elf = anc("Elf");
    const high = elf.traits.find((t) => pack.items[t.id].n === "High Elf Magic")!.id;
    const c = hero({}, { class: cls("Cleric").id, ancestry: elf.id, traits: [high], picks: [id("spells", "Fire Bolt"), id("spells", "Heal")] });
    const g = pickGrants(c, dc20_0_11, "spells");
    expect(g.unassigned).toEqual([]);
    expect(g.grants.find((x) => x.from === "High Elf Magic")!.used.map((x) => pack.items[x].n)).toEqual(["Fire Bolt"]);
  });

  it("Sorcerer picks a Spell Source; ancestry maneuvers are limited to their list", () => {
    const sorc = hero({}, { class: cls("Sorcerer").id, opts: { sources: ["Primal"] }, picks: [id("spells", "Fire Bolt")] });
    expect(pickGrants(sorc, dc20_0_11, "spells").unassigned.length).toBe(pack.items[id("spells", "Fire Bolt")].sources!.includes("Primal") ? 0 : 1);
    const dwarf = anc("Dwarf");
    const dm = dwarf.traits.find((t) => pack.items[t.id].n === "Dwarven Maneuvers")!.id;
    const c = hero({}, { class: cls("Wizard").id, ancestry: dwarf.id, traits: [dm], picks: [id("maneuvers", "Cleave")] });
    expect(pickGrants(c, dc20_0_11, "maneuvers").unassigned.length).toBe(1);
    expect([...pickable(c, dc20_0_11, "maneuvers")].length).toBe(3); // the wrong pick doesn't use up the grant
    const ok = hero({}, { class: cls("Wizard").id, ancestry: dwarf.id, traits: [dm] });
    expect([...pickable(ok, dc20_0_11, "maneuvers")].map((x) => pack.items[x].n).sort()).toEqual(["Brace", "Recover", "Resolve"]);
  });
});

describe("0.11 options inside features", () => {
  it("features that ask for a choice list their options", () => {
    const stance = pack.items["c.monk.monk-stance"].o!;
    expect(stance.n).toBe(2);
    expect(stance.items.map((id) => pack.items[id].n)).toEqual(["Bear Stance", "Bull Stance", "Cobra Stance", "Eagle Stance", "Gazelle Stance",
      "Mantis Stance", "Mongoose Stance", "Scorpion Stance", "Turtle Stance", "Wolf Stance"]);
    expect(pack.items["c.cleric.divine-domain"].o!.n).toBe(2);
    expect(pack.items["c.warlock.pact-boon"].o!.items).toHaveLength(4);
    expect(pack.items["c.spellblade.spellblade-disciplines"].o!.items).toHaveLength(8);
    expect(pack.items["c.hunter.favored-terrain"].o!.items).toHaveLength(10);
    for (const it of Object.values(pack.items)) for (const id of it.o?.items ?? []) expect(id.length).toBeLessThan(40);
  });

  it("only picked options' numbers apply; stance benefits never do", () => {
    const monk = hero({}, { class: cls("Monk").id, picks: ["o.monk-stance.gazelle-stance", "o.monk-stance.wolf-stance"] });
    const base = hero({}, { class: cls("Monk").id });
    expect(v(monk).speed).toBe(v(base).speed);
    const cleric = (picks: string[]) => hero({}, { class: cls("Cleric").id, picks });
    expect(v(cleric(["o.divine-domain.peace"]))["hp.max"]).toBe(v(cleric([]))["hp.max"] + 1);
    expect(v(cleric(["o.divine-domain.knowledge"]))["points.skill.max"]).toBe(v(cleric([]))["points.skill.max"] + 4);
    // An option of a feature the character doesn't have does nothing.
    expect(v(hero({}, { picks: ["o.divine-domain.peace"] }))["hp.max"]).toBe(v(hero())["hp.max"]);
  });

  it("limits, talents that add picks, and warnings", () => {
    const c = hero({ level: 4 }, { class: cls("Monk").id, picks: ["o.monk-stance.bear-stance", "o.monk-stance.bull-stance", "o.monk-stance.cobra-stance"] });
    expect(optionChoices(c, dc20_0_11).find((o) => o.id === "c.monk.monk-stance")).toMatchObject({ max: 2 });
    expect(computeSheet(c).warnings.join(" ")).toMatch(/Monk Stance: 3 Monk Stances chosen, 2 allowed/);
    const t = { ...c, build: { ...c.build!, picks: [...c.build!.picks, "t.monk.expanded-stances"] } };
    expect(optionChoices(t, dc20_0_11).find((o) => o.id === "c.monk.monk-stance")).toMatchObject({ max: 6 });
    expect(computeSheet(t).warnings.join(" ")).not.toMatch(/Monk Stance/);
  });

  it("option grants: Pact Weapon maneuvers, Wizard school spells", () => {
    const w = hero({}, { class: cls("Warlock").id, picks: ["o.pact-boon.pact-weapon"] });
    const g = pickGrants(w, dc20_0_11, "maneuvers").grants.find((x) => x.from === "Pact Weapon")!;
    expect(g).toMatchObject({ n: 2, filter: { types: ["Attack"] } });
    const wiz = hero({}, { class: cls("Wizard").id, picks: ["o.spell-school-ini.astromancy"] });
    expect(pickGrants(wiz, dc20_0_11, "spells").grants.find((x) => x.from === "Spell School Initiate")!.filter).toEqual({ schools: ["Astromancy"] });
  });

  it("repeatable talents and options count each time they're taken", () => {
    expect(pack.items["t.general.origin-increase"].r).toBe(true);
    expect(pack.items["t.monk.expanded-stances"].r).toBeUndefined();
    expect(pack.items["o.divine-domain.magic"].r).toBe(true);
    const picks = ["t.general.origin-increase", "o.origin-increase.1-attribute-point"];
    const once = hero({ level: 4 }, { picks });
    const twice = hero({ level: 4 }, { picks, n: { "o.origin-increase.1-attribute-point": 2 } });
    expect(v(twice)["points.attr.max"]).toBe(v(once)["points.attr.max"] + 1);
    expect(optionChoices(twice, dc20_0_11)[0]).toMatchObject({ max: 2, count: 2 });
    // Taking the talent twice: 2 talents spent and 4 options allowed.
    const t2 = hero({ level: 4 }, { picks, n: { "t.general.origin-increase": 2 } });
    expect(v(t2)["points.talents.left"]).toBe(0);
    expect(optionChoices(t2, dc20_0_11)[0]).toMatchObject({ max: 4, count: 1 });
    // Magic domain twice: +2 MP and 2 spells.
    const cl = (n?: Record<string, number>) => hero({}, { class: cls("Cleric").id, picks: ["o.divine-domain.magic"], ...(n ? { n } : {}) });
    expect(v(cl({ "o.divine-domain.magic": 2 }))["mp.max"]).toBe(v(cl())["mp.max"] + 1);
    expect(pickGrants(cl({ "o.divine-domain.magic": 2 }), dc20_0_11, "spells").grants.find((g) => g.from.startsWith("Magic"))!.n).toBe(2);
  });
});

describe("0.11 option level requirements", () => {
  it("warns when an option needs a higher level", () => {
    expect(pack.items["o.pact-boon-expans.improve-2-pact-boo"].lv).toBe(6);
    const w = (level: number) => hero({ level }, { class: cls("Warlock").id, picks: ["t.warlock.pact-boon-expansion", "o.pact-boon-expans.improve-2-pact-boo"] });
    expect(computeSheet(w(4)).warnings.join(" ")).toMatch(/requires level 6/);
    expect(computeSheet(w(6)).warnings.join(" ")).not.toMatch(/requires level/);
  });
});

describe("0.11 languages", () => {
  it("Common is free; 2 Language Points to spend", () => {
    expect(dc20_0_11.languages!.find((l) => l.key === "common")!.free).toBe(true);
    const c = hero({ skills: { "lang.common": 2, "lang.elvish": 2 } });
    expect(v(c)["points.language.max"]).toBe(2);
    expect(v(c)["points.language.left"]).toBe(0);
    expect(v(c)["points.skill.left"]).toBe(v(hero())["points.skill.left"]);
    expect(computeSheet(hero({ skills: { "lang.elvish": 2, "lang.draconic": 1 } })).warnings.join(" ")).toMatch(/1 more Language point/);
  });
});

describe("0.11 point conversions", () => {
  it("1 Skill Point -> 2 Trade Points, 1 Trade Point -> 2 Language Points", () => {
    const base = v(hero());
    const c = v(hero({}, { conv: { skillToTrade: 1, tradeToLang: 1 } }));
    expect(c["points.skill.max"]).toBe(base["points.skill.max"] - 1);
    expect(c["points.trade.max"]).toBe(base["points.trade.max"] + 1);
    expect(c["points.language.max"]).toBe(base["points.language.max"] + 2);
  });
});

describe("0.11 equipment tables", () => {
  it("weapons, armor and shields from p. 165-171 fill in their numbers", async () => {
    const { fromCatalog } = await import("../src/engine/equipment");
    const cat = dc20_0_11.equipment!;
    expect(cat.weapons.length).toBeGreaterThan(50);
    const i = cat.weapons.findIndex((w) => w.n === "Greataxe");
    expect(fromCatalog(cat, `weapons:${i}`)).toMatchObject({ kind: "weapon", damage: "2 slashing" });
    const sh = cat.shields.findIndex((s) => s.n === "Heater Shield");
    const c = hero({ equipment: [fromCatalog(cat, `shields:${sh}`)!] });
    expect(v(c).pd).toBe(v(hero()).pd + 1);
    expect(dc20_0_11.pack!.classes.every((x) => x.start && pack.items[x.start])).toBe(true);
  });
});

describe("0.11 ancestry checks", () => {
  it("Orc Defense Decrease lowers PD and AD; Skill Increase can be taken twice", () => {
    const orc = hero({}, { ancestry: anc("Orc").id, traits: ["a.orc.defense-decrease"] });
    expect(v(orc).pd).toBe(v(hero()).pd - 1);
    expect(v(orc).ad).toBe(v(hero()).ad - 1);
    const h = (n?: Record<string, number>) => hero({}, { ancestry: anc("Human").id, traits: ["a.human.skill-increase"], ...(n ? { n } : {}) });
    expect(v(h({ "a.human.skill-increase": 2 }))["points.skill.max"]).toBe(v(h())["points.skill.max"] + 2);
    expect(v(h({ "a.human.skill-increase": 2 }))["points.ancestry.left"]).toBe(v(h())["points.ancestry.left"] - 1);
  });
});

describe("0.11 trait requirements", () => {
  it("warns when a trait needs another one", () => {
    const g = (traits: string[]) => computeSheet(hero({}, { ancestry: anc("Gnome").id, traits })).warnings.join(" ");
    expect(g(["a.gnome.thorough-analysis"])).toMatch(/Thorough Analysis needs the Rapid Analysis trait/);
    expect(g(["a.gnome.thorough-analysis", "a.gnome.rapid-analysis"])).not.toMatch(/needs the/);
  });
});

describe("0.11 full rules pass", () => {
  it("raising a Skill or Trade's Mastery Limit costs 1 point unless a feature raises it (p. 21-23)", () => {
    const adept = hero({ skills: { ath: 2 } });
    expect(computeSheet(adept).warnings.join(" ")).not.toMatch(/Mastery Limit/);
    expect(v(adept)["points.skill.left"]).toBe(v(hero())["points.skill.left"] - 3);
    expect(computeSheet(hero({ skills: { ath: 3 } })).warnings.join(" ")).toMatch(/Athletics mastery 3 is above its Mastery Limit of 2/);
    const rogue = hero({ skills: { ath: 2 } }, { class: cls("Rogue").id });
    expect(v(rogue)["points.skill.left"]).toBe(v(hero({}, { class: cls("Rogue").id }))["points.skill.left"] - 2);
    const elf = (skills: Record<string, number>) => hero({ skills }, { ancestry: anc("Elf").id, traits: ["a.elf.elven-trades"] });
    expect(v(elf({ "trade.arc": 2 }))["points.trade.left"]).toBe(v(elf({}))["points.trade.left"] - 2);
    expect(v(elf({ "trade.bla": 2 }))["points.trade.left"]).toBe(v(elf({}))["points.trade.left"] - 3);
  });

  it("talent numbers: Champion's Resolve saves, Swift Berserker Speed, Paragon talents", () => {
    const champ = hero({}, { class: cls("Champion").id, picks: ["t.champion.champions-resolve"] });
    expect(v(champ)["save.agi"]).toBe(v(hero({}, { class: cls("Champion").id }))["save.agi"] + 1);
    expect(v(hero({ level: 2 }, { picks: ["t.berserker.swift-berserker"] })).speed).toBe(v(hero()).speed + 2);
    const para = hero({ level: 3 }, { picks: ["sub.paragon"] });
    expect(v(para)["points.talents.max"]).toBe(2);
    expect(computeSheet(hero({ level: 2 }, { picks: ["t.general.healthy"] })).warnings.join(" ")).toMatch(/Healthy requires level 6/);
  });

  it("Bloodied ignores Doomed, Breath Duration, rests", async () => {
    const { applyRest, spendRestPoints } = await import("../src/engine/resources");
    const doomed = hero({ conditions: { doomed: { stacks: 2, note: "" } } });
    expect(v(doomed)["hp.max"]).toBe(v(hero())["hp.max"] - 2);
    expect(v(doomed)["hp.bloodied"]).toBe(v(hero())["hp.bloodied"]);
    expect(v(hero()).breath).toBe(2);
    const tired = { ...doomed, resources: { ...doomed.resources, tempHp: 3 }, conditions: { ...doomed.conditions, exhaustion: { stacks: 1, note: "" } } } as Character;
    const long = applyRest(tired, "long");
    expect(long.conditions.doomed).toBeUndefined();
    expect(long.conditions.exhaustion).toBeDefined();
    expect(long.resources.tempHp).toBe(0);
    expect(applyRest(tired, "full").conditions.exhaustion).toBeUndefined();
    const hurt = { ...hero(), resources: { ...hero().resources, hp: 3, restPoints: 5 } };
    const r = spendRestPoints(hurt, 4);
    expect(r.character.resources.hp).toBe(7);
    expect(r.character.resources.restPoints).toBe(1);
  });

  it("Grit Talent, languages from features, Heavy Armor, Standard Array and Roll", async () => {
    const { rollEffects } = await import("../src/engine/conditions");
    const { applyRest } = await import("../src/engine/resources");
    const grit = hero({ level: 2 }, { picks: ["t.general.grit"] });
    expect(v(grit)["grit.max"]).toBe(4);
    expect(applyRest({ ...grit, resources: { ...grit.resources, grit: 0 } }, "long").resources.grit).toBe(4);
    const rogue = hero({}, { class: cls("Rogue").id });
    expect(v(rogue)["points.language.max"]).toBe(4);
    const heavy = hero({ equipment: [{ id: "a", name: "Heavy Armor (Tempered)", kind: "armor", equipped: true, pdBonus: 0, adBonus: 0, attackBonus: 0, damage: "", notes: "" }] });
    expect(rollEffects(heavy, dc20_0_11, ["save.agi"]).edge).toBe(-1);
    expect(rollEffects(heavy, dc20_0_11, ["save.mig"]).edge).toBe(0);
    const arr = hero({ attributes: { mig: 3, agi: 1, int: 0, cha: -2 } }, { base: { method: "array", values: { mig: 3, agi: 1, int: 0, cha: -2 } } });
    expect(v(arr)["points.attr.left"]).toBe(2);
    expect(computeSheet(arr).warnings.join(" ")).not.toMatch(/Standard Array/);
    const rolled = hero({ attributes: { mig: 2, agi: 0, int: -1, cha: -2 } }, { base: { method: "roll", values: { mig: 2, agi: 0, int: -1, cha: -2 } } });
    expect(v(rolled)["points.attr.max"]).toBe(4 + 2 + 1 + 0 + 2);
  });

  it("Rage and Monk Stances apply only while on; Death's Door; spell damage; Sorcerer flavor option", async () => {
    const { rollEffects } = await import("../src/engine/conditions");
    const { onDeathsDoor, applyDamage } = await import("../src/engine/resources");
    const { availableStates, optionChoices: oc } = await import("../src/engine/build");
    const zerk = hero();
    expect(availableStates(zerk, dc20_0_11).map((s) => s.key)).toEqual(["rage"]);
    const raging = hero({}, { on: ["rage"] });
    expect(v(raging).pd).toBe(v(zerk).pd - 5);
    expect(rollEffects(raging, dc20_0_11, ["save.mig"]).edge).toBe(1);
    const monk = (on: string[] = []) => hero({}, { class: cls("Monk").id, picks: ["o.monk-stance.gazelle-stance", "o.monk-stance.bear-stance"], on });
    expect(v(monk(["stance.gazelle-stance"])).speed).toBe(v(monk()).speed + 3);
    expect(v(monk(["stance.bear-stance"])).speed).toBe(v(monk()).speed);
    const up = { ...zerk, resources: { ...zerk.resources, hp: 5 } };
    const hit = onDeathsDoor(up, applyDamage(up, 7));
    expect(hit.conditions.exhaustion?.stacks).toBe(1);
    expect(dc20_0_11.deathsDoor!.saveOutcome(16, 12)).toMatch(/regain 1 HP/);
    expect(dc20_0_11.deathsDoor!.saveOutcome(4, 3)).toMatch(/Bleeding 2/);
    expect(pack.items["s.fire-bolt"].dmg).toBe("1 fire");
    const sorc = hero({ level: 3 }, { class: cls("Sorcerer").id, picks: ["sub.sorcerer.chaos"] });
    const o = oc(sorc, dc20_0_11).find((x) => x.id === "sf.sorcerer.chaos.surge-of-chaos")!;
    expect(o.optional).toBe(true);
    const withJack = { ...sorc, build: { ...sorc.build!, picks: [...sorc.build!.picks, "o.chaos.jack"] } };
    expect(v(withJack)["points.trade.max"]).toBe(v(sorc)["points.trade.max"] + 1);
  });

  it("casting pays the base MP/SP cost, with spend-limit and not-enough notes", async () => {
    const { payCost, resourceCost } = await import("../src/engine/resources");
    expect(resourceCost("1 AP + 2 MP")).toEqual({ mp: 2, sp: 0 });
    expect(resourceCost("1 AP + X MP (minimum of 1)")).toEqual({ mp: 1, sp: 0 });
    expect(resourceCost("2 AP")).toEqual({ mp: 0, sp: 0 });
    const wiz = hero({}, { class: cls("Wizard").id });
    const full = { ...wiz, resources: { ...wiz.resources, mp: 6 } };
    const r = payCost(full, "1 AP + 2 MP");
    expect(r.character.resources.mp).toBe(4);
    expect(r.notes.join(" ")).toMatch(/over your spend limit of 1/);
    const broke = payCost({ ...wiz, resources: { ...wiz.resources, mp: 0 } }, "1 AP + 1 MP");
    expect(broke.character.resources.mp).toBe(0);
    expect(broke.notes.join(" ")).toMatch(/Not enough MP/);
  });
});

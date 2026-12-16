// Builds the names-and-numbers index of the DC20 compendium used by the
// character creator, from a local checkout of pazindorb/dc20rpg (MIT code).
//
//   node scripts/build-pack.mjs <path-to-dc20rpg> <git-ref> <out.json>
//
// Only names, ids, file paths and numbers are written. Rules text is never
// copied: the sheet fetches it per item from the dc20rpg repository at <git-ref>.
import fs from "node:fs";
import path from "node:path";

const [root, ref, out] = process.argv.slice(2);
if (!root || !ref || !out) throw new Error("usage: build-pack.mjs <dc20rpg> <ref> <out.json>");

const read = (pack) =>
  fs.readdirSync(path.join(root, "packs", pack, "_source"))
    .filter((f) => f.endsWith(".json"))
    .map((f) => ({ file: `${pack}/_source/${f}`, d: JSON.parse(fs.readFileSync(path.join(root, "packs", pack, "_source", f), "utf8")) }))
    .filter((x) => x.d.type && x.d.type !== "Item");

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const table = (s) => Array.from({ length: 20 }, (_, i) => num(s?.values?.[String(i)]));

// Foundry effect keys that map onto sheet stats or creator budgets.
const TARGETS = {
  "system.resources.health.bonus": "hp.max",
  "system.resources.mana.bonus": "mp.max",
  "system.resources.stamina.bonus": "sp.max",
  "system.movement.ground.bonus": "speed",
  "system.defences.precision.bonuses.always": "pd",
  "system.defences.area.bonuses.always": "ad",
  "system.jump.bonus": "jump",
  "system.attributes.mig.bonuses.value": "attr.mig",
  "system.attributes.agi.bonuses.value": "attr.agi",
  "system.attributes.cha.bonuses.value": "attr.cha",
  "system.attributes.int.bonuses.value": "attr.int",
  "system.attributePoints.bonus": "points.attr",
  "system.skillPoints.skill.bonus": "points.skill",
  "system.skillPoints.trade.bonus": "points.trade",
  "system.known.spells.max": "known.spells",
  "system.known.maneuvers.max": "known.maneuvers",
};
function effects(d) {
  if (d.system?.effectsConfig?.toggleable) return undefined; // situational: not automatic
  const outFx = [];
  for (const e of d.effects ?? []) {
    // Only always-on effects of an owned item: not ones applied to targets
    // (transfer false), timed ones, or ones tied to a toggle (Rage).
    if (e.disabled || !e.transfer || e.duration?.value || d.system?.effectsConfig?.linkWithToggle) continue;
    const off = e.flags?.dc20rpg?.disableWhen;
    let when;
    if (off?.path === "system.details.armor.armorEquipped" && off.value === "true") when = "noArmor";
    else if (off?.path) continue;
    for (const ch of e.system?.changes ?? []) {
      const target = TARGETS[ch.key];
      const value = Number(ch.value);
      if (target && ch.type === "add" && Number.isFinite(value) && value) outFx.push(when ? [target, value, when] : [target, value]);
    }
  }
  return outFx.length ? outFx : undefined;
}

const items = {};
const add = (x, extra = {}) => {
  items[x.d._id] = { n: x.d.name, f: x.file, ...(effects(x.d) ? { e: effects(x.d) } : {}), ...extra };
};

const classes = read("classes");
for (const x of classes) if (x.d.type === "feature") add(x, { t: x.d.system.featureType, src: x.d.system.featureSourceItem || undefined });
const classList = classes.filter((x) => x.d.type === "class").map((x) => {
  const s = x.d.system;
  add(x);
  return {
    id: x.d._id, name: x.d.name, key: s.itemKey, martial: !!s.martial, spellcaster: !!s.spellcaster,
    scaling: {
      hp: table(s.scaling.maxHpBonus), sp: table(s.scaling.bonusStamina), mp: table(s.scaling.bonusMana),
      skill: table(s.scaling.skillPoints), trade: table(s.scaling.tradePoints), attr: table(s.scaling.attributePoints),
      maneuvers: table(s.scaling.maneuversKnown), spells: table(s.scaling.spellsKnown),
    },
    levels: Object.values(s.advancements).sort((a, b) => a.level - b.level).map((a) => ({
      level: a.level, name: a.name, choose: a.mustChoose ? a.pointAmount : 0, talent: !!a.talent,
      items: Object.entries(a.items).map(([id]) => id),
    })),
  };
}).sort((a, b) => a.name.localeCompare(b.name));

const anc = read("ancestries");
for (const x of anc) if (x.d.type === "feature") add(x);
const ancestries = anc.filter((x) => x.d.type === "ancestry").map((x) => {
  add(x);
  const adv = Object.values(x.d.system.advancements)[0];
  return {
    id: x.d._id, name: x.d.name, points: adv?.pointAmount ?? 0,
    traits: Object.entries(adv?.items ?? {}).map(([id, i]) => ({ id, cost: num(i.pointValue), mandatory: !!i.mandatory })),
  };
}).sort((a, b) => a.name.localeCompare(b.name));

const list = (pack, type, more = () => ({})) => read(pack).filter((x) => x.d.type === type).map((x) => {
  add(x, more(x.d));
  return x.d._id;
}).sort((a, b) => items[a].n.localeCompare(items[b].n));

const talents = list("talents", "feature");
const maneuvers = list("maneuvers", "maneuver");
const techniques = list("techniques", "technique");
const spells = list("spells", "spell", (d) => ({ school: d.system.magicSchool || undefined }));

// Trait cost/mandatory live on the ancestry; check every referenced id exists.
for (const c of classList) for (const l of c.levels) for (const id of l.items) if (!items[id]) console.warn("missing", c.name, id);
for (const a of ancestries) for (const t of a.traits) if (!items[t.id]) console.warn("missing", a.name, t.id);

const result = { source: { repo: "pazindorb/dc20rpg", ref }, classes: classList, ancestries, talents, maneuvers, techniques, spells, items };
fs.writeFileSync(out, JSON.stringify(result));
console.log(`wrote ${out}: ${classList.length} classes, ${ancestries.length} ancestries, ${Object.keys(items).length} items, ${fs.statSync(out).size} bytes`);

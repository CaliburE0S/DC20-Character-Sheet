// Equipment from a rulebook's tables (0.11: scripts/build-equipment-0.11.py),
// turned into sheet equipment rows with their numbers filled in.
import { newEquipment, type Equipment } from "./character";

export interface CatalogWeapon { n: string; style: string; hands: string; ranged: boolean; damage: string; props: string; range: string; p: number }
export interface CatalogArmor { n: string; heavy: boolean; pd: number; ad: number; res?: string; p: number }
export interface CatalogShield { n: string; pd: number; ad: number; props?: string; p: number }
export interface CatalogFocus { n: string; props: string; p: number }
export interface EquipmentCatalog { source: string; weapons: CatalogWeapon[]; armor: CatalogArmor[]; shields: CatalogShield[]; focuses: CatalogFocus[] }

export type CatalogRef = `${"weapons" | "armor" | "shields" | "focuses"}:${number}`;

/** A sheet equipment row for a catalog entry ("weapons:3"). */
export function fromCatalog(cat: EquipmentCatalog, ref: CatalogRef): Equipment | null {
  const [list, i] = ref.split(":") as [keyof Omit<EquipmentCatalog, "source">, string];
  const it = cat[list]?.[Number(i)];
  if (!it) return null;
  const page = `p. ${it.p}`;
  if (list === "weapons") {
    const w = it as CatalogWeapon;
    return { ...newEquipment("weapon"), name: w.n, damage: w.damage,
      notes: [`${w.hands} ${w.style}`, w.props, w.range && w.range !== "1" ? `Range ${w.range}` : w.range === "1" ? "Melee" : "", page].filter(Boolean).join(" · ") };
  }
  if (list === "armor") {
    const a = it as CatalogArmor;
    return { ...newEquipment("armor"), name: a.n, pdBonus: a.pd, adBonus: a.ad,
      notes: [a.heavy ? "Heavy Armor training; DisADV on Agility Saves" : "Light Armor training", a.res, page].filter(Boolean).join(" · ") };
  }
  if (list === "shields") {
    const s = it as CatalogShield;
    return { ...newEquipment("shield"), name: s.n, pdBonus: s.pd, adBonus: s.ad, notes: [s.props, page].filter(Boolean).join(" · ") };
  }
  const f = it as CatalogFocus;
  return { ...newEquipment("other"), name: `${f.n} (Spell Focus)`, notes: [f.props, page].join(" · ") };
}

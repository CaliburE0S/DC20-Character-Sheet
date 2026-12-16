import type { Calc } from "./calc";
import type { Character } from "./character";

/** Everything version-specific lives behind this interface. */
export interface Ruleset {
  id: string;
  label: string;
  attributes: { key: string; label: string }[];
  skills: { key: string; label: string; attribute: string }[];
  /** UI layout: groups of stat keys with labels. The UI renders whatever this lists. */
  layout: { group: string; stats: { key: string; label: string }[] }[];
  /** Rests and which resources each one refills to max (ported, not invented). */
  rests: { key: string; label: string; refill: ("hp" | "sp" | "mp" | "grit" | "restPoints")[] }[];
  /** Compute every derived stat. Must only call calc.stat / calc.get. */
  derive(c: Character, calc: Calc): string[];
}

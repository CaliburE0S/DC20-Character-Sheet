// Version-agnostic resource actions. Pure functions: they return a new
// character and never touch storage or UI.
import type { Character } from "./character";
import { computeSheet } from "./index";
import type { ResourceKey } from "./ruleset";

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

/** Damage comes off temporary HP first. HP may go negative (Death's Door). */
export function applyDamage(c: Character, amount: number): Character {
  const n = Math.max(0, Math.trunc(amount));
  const fromTemp = Math.min(c.resources.tempHp, n);
  return {
    ...c,
    resources: { ...c.resources, tempHp: c.resources.tempHp - fromTemp, hp: c.resources.hp - (n - fromTemp) },
  };
}

/** Healing never goes above max HP. */
export function applyHealing(c: Character, amount: number): Character {
  const max = computeSheet(c).values["hp.max"];
  const n = Math.max(0, Math.trunc(amount));
  return { ...c, resources: { ...c.resources, hp: Math.min(c.resources.hp + n, Math.max(max, c.resources.hp)) } };
}

/** Change a tracked resource by delta, clamped between 0 and its max (HP may go negative). */
export function adjustResource(c: Character, key: ResourceKey, delta: number): Character {
  const sheet = computeSheet(c);
  const track = sheet.ruleset.resources.find((r) => r.key === key);
  // Tracks without a max (Temp HP), or a max this ruleset doesn't compute, are unbounded above.
  const max = track?.max !== undefined ? (sheet.values[track.max] ?? Infinity) : Infinity;
  const lo = key === "hp" ? -Infinity : 0;
  const cur = c.resources[key] ?? 0;
  const next = clamp(cur + delta, lo, Math.max(max, cur));
  return { ...c, resources: { ...c.resources, [key]: next } };
}

/** Apply a rest defined by the character's ruleset. */
export function applyRest(c: Character, restKey: string): Character {
  const sheet = computeSheet(c);
  const rest = sheet.ruleset.rests.find((r) => r.key === restKey);
  if (!rest) throw new Error(`Unknown rest ${restKey}`);
  const res = { ...c.resources };
  for (const k of rest.refill) {
    const max = sheet.values[`${k}.max`];
    if (max !== undefined) res[k] = max;
  }
  return { ...c, resources: res };
}

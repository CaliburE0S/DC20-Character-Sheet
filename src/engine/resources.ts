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
  if (rest.clearTempHp) res.tempHp = 0;
  let conditions = c.conditions;
  if (rest.clear?.some((k) => conditions?.[k])) {
    conditions = { ...conditions };
    for (const k of rest.clear) delete conditions[k];
  }
  // Max HP can change (Doomed ends); keep HP that was full, full.
  const next = { ...c, resources: res, ...(conditions !== c.conditions ? { conditions } : {}) };
  if (conditions !== c.conditions) {
    const before = sheet.values["hp.max"];
    const after = computeSheet(next).values["hp.max"];
    if (after > before && c.resources.hp >= before) next.resources = { ...next.resources, hp: c.resources.hp + (after - before) };
  }
  return next;
}

/** Spend up to `amount` Rest Points to regain 1 HP each (p. 181), never above max HP. Returns the points spent too. */
export function spendRestPoints(c: Character, amount: number): { character: Character; spent: number } {
  const max = computeSheet(c).values["hp.max"];
  const spent = Math.max(0, Math.min(Math.trunc(amount), c.resources.restPoints ?? 0, max - c.resources.hp));
  if (!spent) return { character: c, spent: 0 };
  return { character: { ...c, resources: { ...c.resources, hp: c.resources.hp + spent, restPoints: c.resources.restPoints - spent } }, spent };
}

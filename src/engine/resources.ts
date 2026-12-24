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

/**
 * Dropping from above 0 HP to 0 or lower puts you on Death's Door: in 0.11
 * you gain Exhaustion 1 (p. 35). Call with the character before and after.
 */
export function onDeathsDoor(before: Character, after: Character): Character {
  const dd = computeSheet(after).ruleset.deathsDoor;
  if (!dd || before.resources.hp <= 0 || after.resources.hp > 0) return after;
  const cur = after.conditions.exhaustion;
  return { ...after, conditions: { ...after.conditions, exhaustion: { stacks: (cur?.stacks ?? 0) + dd.exhaustion, note: cur?.note || "Death's Door" } } };
}

/** MP and SP in a printed spell/maneuver cost ("1 AP + 2 MP"; "X MP (minimum of 1)" counts its minimum). */
export function resourceCost(cost: string | undefined): { mp: number; sp: number } {
  const get = (unit: string) => {
    const m = new RegExp(`(\\d+|X) ${unit}\\b(?:\\s*\\(minimum of (\\d+)\\))?`).exec(cost ?? "");
    return m ? (m[1] === "X" ? Number(m[2] ?? 1) : Number(m[1])) : 0;
  };
  return { mp: get("MP"), sp: get("SP") };
}

/**
 * Pay a spell or maneuver's base MP/SP cost. Nothing is taken if there isn't
 * enough; `notes` say what happened (and if the cost is over the spend limit).
 */
export function payCost(c: Character, cost: string | undefined): { character: Character; notes: string[] } {
  const { mp, sp } = resourceCost(cost);
  if (!mp && !sp) return { character: c, notes: [] };
  const v = computeSheet(c).values;
  const limit = v.spendLimit;
  const notes: string[] = [];
  const res = { ...c.resources };
  for (const [key, n, name] of [["mp", mp, "MP"], ["sp", sp, "SP"]] as const) {
    if (!n) continue;
    if (limit !== undefined && n > limit) notes.push(`${n} ${name} is over your spend limit of ${limit}.`);
    if ((res[key] ?? 0) < n) { notes.push(`Not enough ${name}: you have ${res[key] ?? 0}, it costs ${n}. Nothing was taken.`); continue; }
    res[key] -= n;
    notes.push(`Took ${n} ${name} (now ${res[key]}/${v[`${key}.max`] ?? "?"}). Spending more on enhancements? Lower it with − on the sheet.`);
  }
  return { character: { ...c, resources: res }, notes };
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

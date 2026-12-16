import { Dice, isDice } from "../types/Dice";
import { DiceRoll } from "../types/DiceRoll";
import { isDie } from "../types/Die";
import { getCombinedDiceValue } from "../helpers/getCombinedDiceValue";
import { getDieFromDice } from "../helpers/getDieFromDice";

/** Party roll log, recorded by the always-open popover, shown in the Dice window */
export const LOG_KEY = "io.github.calibure0s.dc20-dice/log";
export const LOG_SIZE = 10;

export interface LogEntry {
  /** id of the roll's first die, so a roll is only logged once */
  key: string;
  name: string;
  color: string;
  /** What the roll was for, e.g. "Initiative" */
  label?: string;
  /** e.g. "d20 Adv ×2 (4, 17, 9) +5" */
  text: string;
  total: number;
  at: number;
}

export function loadLog(): LogEntry[] {
  try {
    const log = JSON.parse(localStorage.getItem(LOG_KEY) || "[]");
    return Array.isArray(log) ? log : [];
  } catch {
    return [];
  }
}

/** Add a finished roll; returns false if it was already logged */
export function addToLog(entry: LogEntry): boolean {
  const log = loadLog();
  if (log.some((e) => e.key === entry.key)) return false;
  log.unshift(entry);
  localStorage.setItem(LOG_KEY, JSON.stringify(log.slice(0, LOG_SIZE)));
  return true;
}

function dieValue(type: string, value: number) {
  return value === 0 && type === "D10" ? 10 : value;
}

/** Readable summary of a roll and its die values */
export function describeRoll(roll: Dice, values: Record<string, number>): string {
  const parts: string[] = [];
  for (const entry of roll.dice) {
    if (isDie(entry)) {
      parts.push(`${entry.type.toLowerCase()} (${dieValue(entry.type, values[entry.id])})`);
    } else if (isDice(entry)) {
      const dice = getDieFromDice(entry);
      const kept = getCombinedDiceValue(entry, values);
      if (entry.combination === "HIGHEST" || entry.combination === "LOWEST") {
        const type = dice[0]?.type.toLowerCase() ?? "";
        const steps = entry.dice.length - 1;
        const name = entry.combination === "HIGHEST" ? "Adv" : "Dis";
        const each = entry.dice.map((d) =>
          isDie(d) ? dieValue(d.type, values[d.id]) : getCombinedDiceValue(d as Dice, values)
        );
        parts.push(`${type} ${name}${steps > 1 ? ` ×${steps}` : ""} (${each.join(", ")} → ${kept})`);
      } else {
        parts.push(`${dice.map((d) => d.type.toLowerCase()).join("+")} (${kept})`);
      }
    }
  }
  const bonus = roll.bonus ?? 0;
  if (bonus) parts.push(bonus > 0 ? `+${bonus}` : `${bonus}`);
  return parts.join(" ");
}

/** Log entry for a finished, visible roll, or null */
export function entryFor(
  name: string,
  color: string,
  roll: DiceRoll | undefined,
  values: Record<string, number | null> | undefined
): LogEntry | null {
  if (!roll || !values || roll.hidden) return null;
  const dice = getDieFromDice(roll);
  if (dice.length === 0) return null;
  if (dice.some((d) => values[d.id] === null || values[d.id] === undefined)) return null;
  const finished = values as Record<string, number>;
  return {
    key: dice[0].id,
    name,
    color,
    ...(typeof roll.label === "string" && roll.label ? { label: roll.label.slice(0, 60) } : {}),
    text: describeRoll(roll, finished),
    total: getCombinedDiceValue(roll, finished) ?? 0,
    at: Date.now(),
  };
}

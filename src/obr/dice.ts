// Client for the roll API of our patched official Dice extension (dice/).
// Both are served from https://calibure0s.github.io, so they can talk over a
// same-origin BroadcastChannel. The sheet never rolls dice itself: if the
// Dice extension isn't running, the caller shows the modifier instead.

const API_CHANNEL = "io.github.calibure0s.dc20-dice/api";
const DIE_TYPES = ["D4", "D6", "D8", "D10", "D12", "D20", "D100"] as const;
type DieType = (typeof DIE_TYPES)[number];

export interface RequestedDice {
  dice: (DieType | RequestedDice)[];
  combination?: "HIGHEST" | "LOWEST" | "SUM";
  bonus?: number;
}

export type RollOutcome =
  | { ok: true; total: number; values: number[] }
  | { ok: false; reason: "no-dice" | "error"; message: string };

let channel: BroadcastChannel | null = null;
const waiting = new Map<string, (msg: any) => void>();

function ch(): BroadcastChannel | null {
  if (typeof BroadcastChannel === "undefined") return null;
  if (!channel) {
    channel = new BroadcastChannel(API_CHANNEL);
    channel.onmessage = (e) => {
      const m = e.data;
      if (m && typeof m.id === "string") {
        waiting.get(m.id)?.(m);
        if (m.type === "result") waiting.get(`result:${m.id}`)?.(m);
      }
    };
  }
  return channel;
}

function request(msg: Record<string, unknown>, timeoutMs: number, id: string = crypto.randomUUID()): Promise<any | null> {
  const c = ch();
  if (!c) return Promise.resolve(null);
  return new Promise((resolve) => {
    const t = setTimeout(() => { waiting.delete(id); resolve(null); }, timeoutMs);
    waiting.set(id, (m) => {
      const reply = msg.type === "ping" ? m.type === "pong" : msg.type === "prepare" ? m.type === "prepared" : m.type === "result" || m.type === "error";
      if (reply) {
        clearTimeout(t);
        waiting.delete(id);
        resolve(m);
      }
    });
    c.postMessage({ ...msg, id });
  });
}

export async function diceAvailable(): Promise<boolean> {
  return !!(await request({ type: "ping" }, 1500));
}

/**
 * DC20 d20 check. `edge` > 0 is advantage, < 0 disadvantage; DC20 stacks
 * them, so each step adds one more d20 and keeps the highest (or lowest).
 */
export function checkDice(modifier: number, edge: number): RequestedDice {
  const n = 1 + Math.min(Math.abs(edge), 5);
  return {
    dice: [n === 1 ? "D20" : { dice: Array(n).fill("D20"), combination: edge > 0 ? "HIGHEST" : "LOWEST" }],
    bonus: modifier,
  };
}

/** Parse damage like "1d8 slashing", "2d6+3", "1d6 + 1d4 + 2". Returns null if no dice. */
export function parseFormula(formula: string): RequestedDice | null {
  const dice: DieType[] = [];
  let bonus = 0;
  const re = /([+-])?\s*(\d*)\s*d\s*(\d+)|([+-])\s*(\d+)(?!\s*d)/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(formula))) {
    if (m[3]) {
      const type = `D${m[3]}` as DieType;
      if (!DIE_TYPES.includes(type) || m[1] === "-") return null;
      const count = m[2] ? Number(m[2]) : 1;
      for (let i = 0; i < count; i++) dice.push(type);
    } else if (m[5]) {
      bonus += (m[4] === "-" ? -1 : 1) * Number(m[5]);
    }
  }
  if (!dice.length || dice.length > 20) return null;
  return { dice: [{ dice, combination: "SUM" }], bonus };
}

export async function roll(dice: RequestedDice, hidden = false): Promise<RollOutcome> {
  if (!(await diceAvailable())) {
    return { ok: false, reason: "no-dice", message: "The DC20 Dice extension isn't running in this room." };
  }
  const res = await request({ type: "roll", roll: dice, hidden }, 25000);
  if (!res) return { ok: false, reason: "error", message: "The roll didn't finish." };
  if (res.type === "error") return { ok: false, reason: "error", message: String(res.message) };
  return { ok: true, total: res.total, values: res.values };
}

export type DiceCounts = Partial<Record<DieType, number>>;

/** Count the dice of a request by type (nested groups flattened). */
export function countDice(req: RequestedDice): DiceCounts {
  const counts: DiceCounts = {};
  const walk = (r: RequestedDice) => {
    for (const d of r.dice) {
      if (typeof d === "string") counts[d] = (counts[d] ?? 0) + 1;
      else walk(d);
    }
  };
  walk(req);
  return counts;
}

/**
 * Open the Dice window with these dice, bonus and advantage selected, without
 * rolling: the player presses Roll there. False if Dice isn't running.
 */
export async function prepare(
  counts: DiceCounts,
  bonus: number,
  advantage: "ADVANTAGE" | "DISADVANTAGE" | null,
  advantageLevel = 1,
  hidden = false,
  label = "",
): Promise<string | null> {
  // Answered by the Dice background page, which opens the Dice window if needed
  const id = crypto.randomUUID();
  const ok = await request({ type: "prepare", counts, bonus, advantage, advantageLevel: Math.min(Math.max(advantageLevel, 1), 3), hidden, label: label.slice(0, 60) }, 1500, id);
  return ok ? id : null;
}

/**
 * Result of the roll the player makes after a prepare (they press Roll in the
 * Dice window). `values[0]` is the kept die of the first entry. Null on timeout.
 */
export function waitForResult(id: string, timeoutMs = 10 * 60 * 1000): Promise<{ total: number; values: number[] } | null> {
  const c = ch();
  if (!c) return Promise.resolve(null);
  return new Promise((resolve) => {
    const key = `result:${id}`;
    const t = setTimeout(() => { waiting.delete(key); resolve(null); }, timeoutMs);
    waiting.set(key, (m) => {
      if (m.type !== "result") return;
      clearTimeout(t);
      waiting.delete(key);
      resolve({ total: m.total, values: m.values });
    });
  });
}

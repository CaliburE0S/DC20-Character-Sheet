import { Dice, isDice } from "../types/Dice";
import { isDie } from "../types/Die";

export type Critical = "CRIT" | "FUMBLE" | null;

/**
 * Natural 20 or 1 on a d20 that counts: a plain d20, or the kept d20 of an
 * Adv/Dis group. A 20 wins over a 1 if a roll has both.
 */
export function getCritical(roll: Dice, values: Record<string, number | null>): Critical {
  const kept: number[] = [];
  for (const entry of roll.dice) {
    if (isDie(entry)) {
      if (entry.type === "D20" && typeof values[entry.id] === "number") {
        kept.push(values[entry.id] as number);
      }
    } else if (isDice(entry)) {
      const d20s = entry.dice.filter((d) => isDie(d) && d.type === "D20");
      if (d20s.length === 0 || d20s.length !== entry.dice.length) continue;
      const vals = d20s.map((d) => values[(d as { id: string }).id]);
      if (vals.some((v) => typeof v !== "number")) continue;
      const nums = vals as number[];
      if (entry.combination === "HIGHEST") kept.push(Math.max(...nums));
      else if (entry.combination === "LOWEST") kept.push(Math.min(...nums));
      else kept.push(...nums);
    }
  }
  if (kept.includes(20)) return "CRIT";
  if (kept.includes(1)) return "FUMBLE";
  return null;
}

let context: AudioContext | null = null;
function audio(): AudioContext | null {
  try {
    context ??= new AudioContext();
    if (context.state === "suspended") context.resume();
    return context;
  } catch {
    return null;
  }
}

/** Synthesized (no sound files): a rising, shimmering choir-like chord, ~1.8 s */
function playCrit(ctx: AudioContext, volume: number) {
  const now = ctx.currentTime;
  const master = ctx.createGain();
  master.gain.setValueAtTime(0, now);
  master.gain.linearRampToValueAtTime(0.22 * volume, now + 0.25);
  master.gain.setValueAtTime(0.22 * volume, now + 1.0);
  master.gain.exponentialRampToValueAtTime(0.0001, now + 1.8);
  master.connect(ctx.destination);
  // C major add9 voiced high, each note slightly detuned in pairs for a choir shimmer
  const notes = [523.25, 659.25, 783.99, 1046.5, 1174.66];
  notes.forEach((freq, i) => {
    for (const detune of [-7, 7]) {
      const osc = ctx.createOscillator();
      osc.type = i < 3 ? "triangle" : "sine";
      osc.frequency.setValueAtTime(freq * 0.5, now);
      osc.frequency.exponentialRampToValueAtTime(freq, now + 0.35 + i * 0.05);
      osc.detune.value = detune;
      const g = ctx.createGain();
      g.gain.value = 1 / (notes.length * 2);
      osc.connect(g).connect(master);
      osc.start(now + i * 0.04);
      osc.stop(now + 1.85);
    }
  });
  // sparkle: quick high bell pings
  for (let i = 0; i < 6; i++) {
    const t = now + 0.3 + i * 0.12;
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.value = 2093 * (1 + (i % 3) * 0.25);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.06 * volume, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.4);
  }
}

/** Synthesized: a low hit thud plus a falling, buzzy "hurt" tone, ~1 s */
function playFumble(ctx: AudioContext, volume: number) {
  const now = ctx.currentTime;
  // thud
  const thud = ctx.createOscillator();
  thud.type = "sine";
  thud.frequency.setValueAtTime(150, now);
  thud.frequency.exponentialRampToValueAtTime(45, now + 0.3);
  const tg = ctx.createGain();
  tg.gain.setValueAtTime(0.5 * volume, now);
  tg.gain.exponentialRampToValueAtTime(0.0001, now + 0.4);
  thud.connect(tg).connect(ctx.destination);
  thud.start(now);
  thud.stop(now + 0.45);
  // buzzy descending tone, two beats like a damage blink
  const buzz = ctx.createOscillator();
  buzz.type = "square";
  buzz.frequency.setValueAtTime(330, now + 0.05);
  buzz.frequency.exponentialRampToValueAtTime(90, now + 0.9);
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 1200;
  const bg = ctx.createGain();
  bg.gain.setValueAtTime(0, now);
  bg.gain.linearRampToValueAtTime(0.12 * volume, now + 0.06);
  bg.gain.linearRampToValueAtTime(0.03 * volume, now + 0.3);
  bg.gain.linearRampToValueAtTime(0.1 * volume, now + 0.4);
  bg.gain.exponentialRampToValueAtTime(0.0001, now + 1.0);
  buzz.connect(filter).connect(bg).connect(ctx.destination);
  buzz.start(now + 0.05);
  buzz.stop(now + 1.05);
}

export function playCriticalSound(critical: Critical, volume = 1) {
  if (!critical || volume <= 0) return;
  const ctx = audio();
  if (!ctx) return;
  if (critical === "CRIT") playCrit(ctx, volume);
  else playFumble(ctx, volume);
}

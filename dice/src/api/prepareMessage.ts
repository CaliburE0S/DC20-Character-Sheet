// Shared by the Dice window and the background page (keep this file light).
import OBR from "@owlbear-rodeo/sdk";
import { DiceType } from "../types/DiceType";
import { API_CHANNEL, API_VERSION, ApiMessage, MAX_REQUESTED_DICE } from "./protocol";

export type PrepareMessage = Extract<ApiMessage, { type: "prepare" }>;

/** Request waiting for the Dice window to open (same-origin localStorage) */
export const PENDING_KEY = "io.github.calibure0s.dc20-dice/pending";
export const PENDING_MAX_AGE_MS = 20000;
const DICE_TYPES: DiceType[] = ["D4", "D6", "D8", "D10", "D12", "D20", "D100"];

export function isPrepare(message: unknown): message is PrepareMessage {
  const m = message as PrepareMessage;
  if (!m || m.type !== "prepare" || typeof m.id !== "string" || typeof m.counts !== "object" || !m.counts) {
    return false;
  }
  let total = 0;
  for (const [type, count] of Object.entries(m.counts)) {
    if (!DICE_TYPES.includes(type as DiceType) || !Number.isInteger(count) || count! < 0) {
      return false;
    }
    total += count!;
  }
  if (total === 0 || total > MAX_REQUESTED_DICE) return false;
  if (m.bonus !== undefined && (!Number.isInteger(m.bonus) || Math.abs(m.bonus) > 999)) {
    return false;
  }
  if (m.label !== undefined && (typeof m.label !== "string" || m.label.length > 60)) {
    return false;
  }
  if (
    m.advantageLevel !== undefined &&
    (!Number.isInteger(m.advantageLevel) || m.advantageLevel < 1 || m.advantageLevel > 3)
  ) {
    return false;
  }
  return [undefined, null, "ADVANTAGE", "DISADVANTAGE"].includes(m.advantage);
}

/**
 * Background page (always running while the extension is installed): answer
 * pings, and open the Dice window when a prepare request arrives and it is closed.
 */
export function startPrepareOpener() {
  if (!window.BroadcastChannel) return;
  const channel = new BroadcastChannel(API_CHANNEL);
  const send = (message: ApiMessage) => channel.postMessage(message);
  channel.onmessage = async (event: MessageEvent) => {
    const m = event.data as ApiMessage;
    if (m && m.type === "ping" && typeof m.id === "string") {
      send({ type: "pong", id: m.id, version: API_VERSION });
      return;
    }
    if (!isPrepare(m)) return;
    send({ type: "prepared", id: m.id });
    if (await OBR.action.isOpen()) return; // the open window applies it itself
    localStorage.setItem(PENDING_KEY, JSON.stringify({ at: Date.now(), message: m }));
    await OBR.action.open();
  };
}

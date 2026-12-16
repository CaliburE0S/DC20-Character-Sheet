import { useDiceControlsStore } from "../controls/store";
import { useDiceRollStore } from "../dice/store";
import { API_CHANNEL } from "./protocol";
import { DiceType } from "../types/DiceType";
import { isPrepare, PENDING_KEY, PENDING_MAX_AGE_MS, PrepareMessage } from "./prepareMessage";

/** Select the requested dice, bonus and advantage in the dice picker */
function applyPrepare(m: PrepareMessage) {
  const controls = useDiceControlsStore.getState();
  controls.resetDiceCounts();
  const used = new Set<DiceType>();
  for (const die of controls.diceSet.dice) {
    // Put the whole count on the first die of each type in the current set
    if (used.has(die.type)) continue;
    used.add(die.type);
    const count = m.counts[die.type];
    if (count) controls.changeDieCount(die.id, count);
  }
  controls.setDiceBonus(m.bonus ?? 0);
  controls.setDiceAdvantage(m.advantage ?? null);
  controls.setDiceAdvantageLevel(m.advantage ? m.advantageLevel ?? 1 : 1);
  if (m.hidden !== undefined && Boolean(m.hidden) !== controls.diceHidden) {
    controls.toggleDiceHidden();
  }
  const rollStore = useDiceRollStore.getState();
  if (rollStore.roll) rollStore.clearRoll();
}

/** Dice window: apply prepare requests while open, and any left pending while it opened */
export function startPrepareListener() {
  try {
    const raw = localStorage.getItem(PENDING_KEY);
    localStorage.removeItem(PENDING_KEY);
    if (raw) {
      const pending = JSON.parse(raw);
      if (Date.now() - pending.at < PENDING_MAX_AGE_MS && isPrepare(pending.message)) {
        applyPrepare(pending.message);
      }
    }
  } catch {
    // ignore unreadable pending requests
  }
  if (!window.BroadcastChannel) return () => {};
  const channel = new BroadcastChannel(API_CHANNEL);
  channel.onmessage = (event: MessageEvent) => {
    if (isPrepare(event.data)) {
      localStorage.removeItem(PENDING_KEY);
      channel.postMessage({ type: "prepared", id: event.data.id });
      applyPrepare(event.data);
    }
  };
  return () => channel.close();
}

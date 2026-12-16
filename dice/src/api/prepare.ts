import { useDiceControlsStore } from "../controls/store";
import { useDiceRollStore } from "../dice/store";
import { API_CHANNEL, ApiMessage } from "./protocol";
import { getDieFromDice } from "../helpers/getDieFromDice";
import { getCombinedDiceValue } from "../helpers/getCombinedDiceValue";
import { getEntryValues } from "./rollRequests";
import { DiceType } from "../types/DiceType";
import { isPrepare, PENDING_KEY, PENDING_MAX_AGE_MS, PrepareMessage } from "./prepareMessage";

/** Select the requested dice, bonus and advantage in the dice picker */
/** Request id whose dice are set up but not rolled yet */
let preparedId: string | null = null;

function applyPrepare(m: PrepareMessage) {
  preparedId = m.id;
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
  controls.setDiceLabel(m.label?.trim() || null);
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
  // Report the result of the next roll after a prepare to the requester
  let active: { id: string; dieIds: string[] } | null = null;
  const unsubscribe = useDiceRollStore.subscribe((state) => {
    if (!state.roll) return;
    const ids = getDieFromDice(state.roll).map((die) => die.id);
    const same =
      active && ids.length === active.dieIds.length && ids.every((id, i) => id === active!.dieIds[i]);
    if (!same) {
      active = preparedId ? { id: preparedId, dieIds: ids } : null;
      preparedId = null;
    }
    if (!active) return;
    const values = Object.values(state.rollValues);
    if (values.length === 0 || values.some((v) => v === null)) return;
    const finished = state.rollValues as Record<string, number>;
    const message: ApiMessage = {
      type: "result",
      id: active.id,
      total: getCombinedDiceValue(state.roll, finished) ?? 0,
      values: getEntryValues(state.roll, finished),
    };
    channel.postMessage(message);
    active = null;
  });
  channel.onmessage = (event: MessageEvent) => {
    if (isPrepare(event.data)) {
      localStorage.removeItem(PENDING_KEY);
      channel.postMessage({ type: "prepared", id: event.data.id });
      applyPrepare(event.data);
    }
  };
  return () => {
    unsubscribe();
    channel.close();
  };
}

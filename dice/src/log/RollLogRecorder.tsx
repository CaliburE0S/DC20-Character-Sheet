import OBR, { Player } from "@owlbear-rodeo/sdk";
import { useEffect } from "react";
import { getPluginId } from "../plugin/getPluginId";
import { DiceRoll } from "../types/DiceRoll";
import { addToLog, entryFor } from "./rollLog";

function record(name: string, color: string, metadata: Record<string, unknown>) {
  try {
    const entry = entryFor(
      String(name ?? ""),
      String(color ?? ""),
      metadata[getPluginId("roll")] as DiceRoll | undefined,
      metadata[getPluginId("rollValues")] as Record<string, number | null> | undefined
    );
    if (entry) addToLog(entry);
  } catch {
    // malformed roll from another client: skip it
  }
}

/** Log every finished roll of the party (and this player) to localStorage */
export function RollLogRecorder() {
  useEffect(() => {
    const onParty = (players: Player[]) => {
      for (const p of players) record(p.name, p.color, p.metadata);
    };
    const onSelf = (p: { name: string; color: string; metadata: Record<string, unknown> }) =>
      record(p.name, p.color, p.metadata);
    OBR.party.getPlayers().then(onParty);
    const offParty = OBR.party.onChange(onParty);
    const offSelf = OBR.player.onChange(onSelf);
    return () => {
      offParty();
      offSelf();
    };
  }, []);
  return null;
}

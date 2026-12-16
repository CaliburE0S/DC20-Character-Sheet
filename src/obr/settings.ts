import OBR from "@owlbear-rodeo/sdk";
import { EXT_ID } from "./room";

// Room-wide feature switches, set by the GM. Both are OFF by default; the
// code paths stay dormant until the GM turns them on in the Party tab.
export interface RoomSettings {
  npcs: boolean;
  tokens: boolean;
}
export const DEFAULT_SETTINGS: RoomSettings = { npcs: false, tokens: false };
const KEY = `${EXT_ID}/settings`;

export function settingsFromMeta(meta: Record<string, unknown>): RoomSettings {
  const s = meta[KEY] as Partial<RoomSettings> | undefined;
  return { npcs: !!s?.npcs, tokens: !!s?.tokens };
}

export async function getSettings(): Promise<RoomSettings> {
  if (!OBR.isAvailable) return { ...DEFAULT_SETTINGS };
  return settingsFromMeta((await OBR.room.getMetadata()) as Record<string, unknown>);
}

export async function setSettings(s: RoomSettings): Promise<void> {
  await OBR.room.setMetadata({ [KEY]: s });
}

export function onSettingsChange(cb: (s: RoomSettings) => void): () => void {
  return OBR.room.onMetadataChange((m) => cb(settingsFromMeta(m as Record<string, unknown>)));
}

import OBR from "@owlbear-rodeo/sdk";
import { EXT_ID } from "./room";
import { DEFAULT_PARTY_SIZE } from "../storage/budget";

// Room-wide feature switches, set by the GM. All are OFF by default; the
// code paths stay dormant until the GM turns them on in the Party tab.
export interface RoomSettings {
  npcs: boolean;
  tokens: boolean;
  /** Let sheets switch to preview (draft) rules versions, e.g. DC20 0.11 draft */
  previewRules: boolean;
  /** Sheets the room space is shared between (room budget) */
  partySize: number;
}
export const DEFAULT_SETTINGS: RoomSettings = { npcs: false, tokens: false, previewRules: false, partySize: DEFAULT_PARTY_SIZE };
const KEY = `${EXT_ID}/settings`;

export function settingsFromMeta(meta: Record<string, unknown>): RoomSettings {
  const s = meta[KEY] as Partial<RoomSettings> | undefined;
  const size = Number(s?.partySize);
  return {
    npcs: !!s?.npcs,
    tokens: !!s?.tokens,
    previewRules: !!s?.previewRules,
    partySize: Number.isInteger(size) && size >= 1 && size <= 12 ? size : DEFAULT_PARTY_SIZE,
  };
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

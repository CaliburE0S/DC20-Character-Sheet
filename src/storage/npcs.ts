import { encodeCharacter, isRecord, type StoredRecord } from "./record";
import type { Character } from "../engine/character";

// NPCs are GM-private, so they are NEVER written to room metadata (which
// every player's browser can read). They live in the GM's browser storage and
// are included in the GM's "Back up everything" file.
const key = (roomId: string) => `dc20sheet:${roomId}:npcs`;

export function loadNpcs(roomId: string): Record<string, StoredRecord> {
  try {
    const raw = JSON.parse(localStorage.getItem(key(roomId)) || "{}");
    const out: Record<string, StoredRecord> = {};
    for (const [k, v] of Object.entries(raw)) if (isRecord(v)) out[k] = v;
    return out;
  } catch {
    return {};
  }
}

export function saveNpc(roomId: string, c: Character, gm: { id: string; name: string }): StoredRecord {
  const all = loadNpcs(roomId);
  const prev = all[c.id];
  const rec: StoredRecord = {
    id: c.id,
    ownerId: gm.id,
    ownerName: "NPC",
    rev: (prev?.rev ?? 0) + 1,
    updatedAt: Date.now(),
    data: encodeCharacter({ ...c, kind: "npc" }),
  };
  all[c.id] = rec;
  localStorage.setItem(key(roomId), JSON.stringify(all));
  return rec;
}

export function removeNpc(roomId: string, id: string) {
  const all = loadNpcs(roomId);
  delete all[id];
  localStorage.setItem(key(roomId), JSON.stringify(all));
}

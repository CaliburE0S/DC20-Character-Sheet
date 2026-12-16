import { strToU8, strFromU8, deflateSync, inflateSync } from "fflate";
import { compactForSave, normalizeCharacter, type Character } from "../engine/character";

/**
 * A saved character as it is stored in every location (Owlbear room,
 * player browser, GM backup). `rev` increases by one on every save so the
 * newest copy always wins when copies disagree.
 */
export interface StoredRecord {
  id: string;
  ownerId: string;
  ownerName: string;
  rev: number;
  updatedAt: number;
  /** deflate + base64 of the Character JSON */
  data: string;
}

function toBase64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(s);
}

function fromBase64(b64: string): Uint8Array {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

export function encodeCharacter(c: Character): string {
  return toBase64(deflateSync(strToU8(JSON.stringify(compactForSave(c))), { level: 9 }));
}

export function decodeCharacter(data: string): Character {
  return normalizeCharacter(JSON.parse(strFromU8(inflateSync(fromBase64(data)))));
}

export function makeRecord(
  c: Character,
  owner: { id: string; name: string },
  prev?: StoredRecord,
): StoredRecord {
  return {
    id: c.id,
    ownerId: prev?.ownerId ?? owner.id,
    ownerName: prev?.ownerName ?? owner.name,
    rev: (prev?.rev ?? 0) + 1,
    updatedAt: Date.now(),
    data: encodeCharacter(c),
  };
}

export function isRecord(v: unknown): v is StoredRecord {
  if (!v || typeof v !== "object") return false;
  const r = v as StoredRecord;
  return (
    typeof r.id === "string" &&
    typeof r.ownerId === "string" &&
    typeof r.rev === "number" &&
    typeof r.updatedAt === "number" &&
    typeof r.data === "string"
  );
}

/** Newest wins: higher rev, then later timestamp. */
export function newer(a?: StoredRecord, b?: StoredRecord): StoredRecord | undefined {
  if (!a) return b;
  if (!b) return a;
  if (a.rev !== b.rev) return a.rev > b.rev ? a : b;
  return a.updatedAt >= b.updatedAt ? a : b;
}

/**
 * Merge two sets of records (e.g. room + browser). Returns the merged set
 * plus which ids each side is missing or has older, so the caller can push
 * the newer copy back and repair the other location.
 */
export function reconcile(
  room: Record<string, StoredRecord>,
  local: Record<string, StoredRecord>,
): {
  merged: Record<string, StoredRecord>;
  pushToRoom: StoredRecord[];
  pushToLocal: StoredRecord[];
} {
  const merged: Record<string, StoredRecord> = {};
  const pushToRoom: StoredRecord[] = [];
  const pushToLocal: StoredRecord[] = [];
  for (const id of new Set([...Object.keys(room), ...Object.keys(local)])) {
    const win = newer(room[id], local[id])!;
    merged[id] = win;
    if (room[id] !== win && (!room[id] || room[id].rev !== win.rev || room[id].updatedAt !== win.updatedAt)) {
      pushToRoom.push(win);
    }
    if (local[id] !== win && (!local[id] || local[id].rev !== win.rev || local[id].updatedAt !== win.updatedAt)) {
      pushToLocal.push(win);
    }
  }
  return { merged, pushToRoom, pushToLocal };
}

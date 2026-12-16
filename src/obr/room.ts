import OBR from "@owlbear-rodeo/sdk";
import { isRecord, type StoredRecord } from "../storage/record";
import { CHAR_PREFIX, ROOM_LIMIT_BYTES } from "../storage/budget";
export { ROOM_LIMIT_BYTES, recordBytes } from "../storage/budget";

export const EXT_ID = "io.github.calibure0s.dc20";
/** Room fill levels: warn early, since other extensions share the space. */
export const ROOM_WARN = 0.7;
export const ROOM_DANGER = 0.88;
export function roomLevel(bytes: number): "ok" | "warn" | "danger" {
  const f = bytes / ROOM_LIMIT_BYTES;
  return f >= ROOM_DANGER ? "danger" : f >= ROOM_WARN ? "warn" : "ok";
}


type Meta = Record<string, unknown>;

export function recordsFromMeta(meta: Meta): Record<string, StoredRecord> {
  const out: Record<string, StoredRecord> = {};
  for (const [k, v] of Object.entries(meta)) {
    if (k.startsWith(CHAR_PREFIX) && isRecord(v)) out[v.id] = v;
  }
  return out;
}

export function metaBytes(meta: Meta): number {
  return new TextEncoder().encode(JSON.stringify(meta)).length;
}

export async function readRoom(): Promise<{ records: Record<string, StoredRecord>; bytes: number }> {
  const meta = (await OBR.room.getMetadata()) as Meta;
  return { records: recordsFromMeta(meta), bytes: metaBytes(meta) };
}

export async function writeRoomRecords(recs: StoredRecord[]): Promise<void> {
  if (!recs.length) return;
  const update: Meta = {};
  for (const r of recs) update[CHAR_PREFIX + r.id] = r;
  await OBR.room.setMetadata(update);
}

export async function deleteRoomRecord(id: string): Promise<void> {
  await OBR.room.setMetadata({ [CHAR_PREFIX + id]: undefined });
}

export function onRoomChange(
  cb: (records: Record<string, StoredRecord>, bytes: number) => void,
): () => void {
  return OBR.room.onMetadataChange((meta) => cb(recordsFromMeta(meta as Meta), metaBytes(meta as Meta)));
}

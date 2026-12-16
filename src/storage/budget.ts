import type { StoredRecord } from "./record";

// Room space budget (Dale's decision, 2026-12-16): every sheet stays fully in
// the Owlbear room, and each gets a fair share of the space left over by other
// extensions. A sheet over its share keeps saving in the browser (nothing is
// lost) and the player is told what to trim.

export const CHAR_PREFIX = "io.github.calibure0s.dc20/c/";
export const ROOM_LIMIT_BYTES = 16 * 1024;
/** Kept free for settings and small writes by other extensions */
export const ROOM_RESERVE_BYTES = 768;
export const DEFAULT_PARTY_SIZE = 6;

const enc = new TextEncoder();

/** Bytes one character record takes in room metadata (key + value). */
export function recordBytes(r: StoredRecord): number {
  return enc.encode(JSON.stringify({ [CHAR_PREFIX + r.id]: r })).length - 2;
}

/**
 * Fair share per sheet: room space not used by other extensions, minus a
 * reserve, divided by the expected number of sheets (or the actual number if
 * more sheets exist).
 */
export function sheetBudget(
  roomBytes: number,
  records: Record<string, StoredRecord>,
  partySize: number = DEFAULT_PARTY_SIZE,
): number {
  const mine = Object.values(records).reduce((n, r) => n + recordBytes(r), 0);
  const others = Math.max(0, roomBytes - mine);
  const sheets = Math.max(1, Math.round(partySize) || DEFAULT_PARTY_SIZE, Object.keys(records).length);
  return Math.max(0, Math.floor((ROOM_LIMIT_BYTES - ROOM_RESERVE_BYTES - others) / sheets));
}

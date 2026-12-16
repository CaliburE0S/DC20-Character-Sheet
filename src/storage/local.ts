import { isRecord, newer, type StoredRecord } from "./record";

// Browser copies. Everything is namespaced by Owlbear room id so characters
// from different rooms never mix.
const NS = "dc20sheet";
const MAX_SNAPSHOTS = 30;

let backend: Storage | undefined;
/** Run `fn` with a specific browser storage (tests simulate several browsers). */
export function withStorage<T>(s: Storage | undefined, fn: () => T): T {
  const prev = backend;
  backend = s ?? prev;
  try {
    return fn();
  } finally {
    backend = prev;
  }
}
const ls = () => backend ?? localStorage;

function read<T>(key: string, fallback: T): T {
  try {
    const raw = ls().getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): boolean {
  try {
    ls().setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function cleanMap(map: unknown): Record<string, StoredRecord> {
  const out: Record<string, StoredRecord> = {};
  if (map && typeof map === "object") {
    for (const [k, v] of Object.entries(map)) if (isRecord(v)) out[k] = v;
  }
  return out;
}

// ---- Player's own characters -------------------------------------------
// A browser copy may carry sync bookkeeping: `dirty` while an edit has not
// reached the room yet, and the room revision/data the edit was based on.

export interface LocalRecord extends StoredRecord {
  dirty?: boolean;
  baseRev?: number;
  baseData?: string;
}

export function stripLocal(r: LocalRecord): StoredRecord {
  const { dirty: _d, baseRev: _r, baseData: _b, ...rest } = r;
  return rest;
}

export function clean(r: StoredRecord): LocalRecord {
  return { ...stripLocal(r), dirty: false };
}

const mineKey = (roomId: string) => `${NS}:${roomId}:mine`;

export function loadMine(roomId: string): Record<string, LocalRecord> {
  return cleanMap(read(mineKey(roomId), {})) as Record<string, LocalRecord>;
}

/** The latest local state always replaces the previous one (the store decides ordering). */
export function saveMine(roomId: string, rec: LocalRecord): boolean {
  const all = loadMine(roomId);
  all[rec.id] = rec;
  return write(mineKey(roomId), all);
}

export function removeMine(roomId: string, id: string): void {
  const all = loadMine(roomId);
  delete all[id];
  write(mineKey(roomId), all);
}

// ---- GM backup ------------------------------------------------------------
// `latest` keeps the newest copy of every character the GM has ever seen in
// this room, even if it is later deleted from the room. `snapshots` keeps a
// rolling history of the whole party.

export interface Snapshot {
  takenAt: number;
  records: Record<string, StoredRecord>;
}

const latestKey = (roomId: string) => `${NS}:${roomId}:gm-latest`;
const snapKey = (roomId: string) => `${NS}:${roomId}:gm-snapshots`;

export function loadGmLatest(roomId: string): Record<string, StoredRecord> {
  return cleanMap(read(latestKey(roomId), {}));
}

export function loadGmSnapshots(roomId: string): Snapshot[] {
  const raw = read<Snapshot[]>(snapKey(roomId), []);
  return Array.isArray(raw)
    ? raw
        .filter((s) => s && typeof s.takenAt === "number")
        .map((s) => ({ takenAt: s.takenAt, records: cleanMap(s.records) }))
    : [];
}

/** Returns true if anything changed. */
export function gmBackup(
  roomId: string,
  records: Record<string, StoredRecord>,
  minSnapshotGapMs = 5 * 60 * 1000,
): boolean {
  const latest = loadGmLatest(roomId);
  let changed = false;
  for (const rec of Object.values(records)) {
    const win = newer(latest[rec.id], rec)!;
    if (win !== latest[rec.id]) {
      latest[rec.id] = win;
      changed = true;
    }
  }
  if (!changed) return false;
  write(latestKey(roomId), latest);

  const snaps = loadGmSnapshots(roomId);
  const last = snaps[snaps.length - 1];
  const now = Date.now();
  if (last && now - last.takenAt < minSnapshotGapMs) {
    last.records = { ...latest };
    last.takenAt = now;
  } else {
    snaps.push({ takenAt: now, records: { ...latest } });
  }
  while (snaps.length > MAX_SNAPSHOTS) snaps.shift();
  write(snapKey(roomId), snaps);
  return true;
}

// ---- Merge conflict log (this browser only) ------------------------------

const conflictKey = (roomId: string) => `${NS}:${roomId}:conflicts`;

export function logConflicts(roomId: string, conflicts: { path: string; kept: unknown; discarded: unknown }[]) {
  const log = read<{ at: number; path: string; kept: unknown; discarded: unknown }[]>(conflictKey(roomId), []);
  for (const c of conflicts) log.push({ at: Date.now(), ...c });
  write(conflictKey(roomId), log.slice(-50));
}

export function loadConflicts(roomId: string) {
  return read<{ at: number; path: string; kept: unknown; discarded: unknown }[]>(conflictKey(roomId), []);
}

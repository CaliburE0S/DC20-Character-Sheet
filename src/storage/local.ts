import { isRecord, newer, type StoredRecord } from "./record";

// Browser copies. Everything is namespaced by Owlbear room id so characters
// from different rooms never mix.
const NS = "dc20sheet";
const MAX_SNAPSHOTS = 30;

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function clean(map: unknown): Record<string, StoredRecord> {
  const out: Record<string, StoredRecord> = {};
  if (map && typeof map === "object") {
    for (const [k, v] of Object.entries(map)) if (isRecord(v)) out[k] = v;
  }
  return out;
}

// ---- Player's own characters -------------------------------------------

const mineKey = (roomId: string) => `${NS}:${roomId}:mine`;

export function loadMine(roomId: string): Record<string, StoredRecord> {
  return clean(read(mineKey(roomId), {}));
}

export function saveMine(roomId: string, rec: StoredRecord): boolean {
  const all = loadMine(roomId);
  all[rec.id] = newer(all[rec.id], rec)!;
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
  return clean(read(latestKey(roomId), {}));
}

export function loadGmSnapshots(roomId: string): Snapshot[] {
  const raw = read<Snapshot[]>(snapKey(roomId), []);
  return Array.isArray(raw)
    ? raw
        .filter((s) => s && typeof s.takenAt === "number")
        .map((s) => ({ takenAt: s.takenAt, records: clean(s.records) }))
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

import type { Character } from "../engine/character";
import { decodeCharacter, encodeCharacter, type StoredRecord } from "./record";
import { threeWayMerge, type MergeConflict } from "./merge";
import * as local from "./local";

/**
 * Saving model
 * ------------
 * - The Owlbear ROOM copy is the single authoritative record.
 * - Browser copies are backups/recovery: a player's own browser holds their
 *   character (with a "dirty" flag while an edit hasn't reached the room),
 *   and the GM's browser holds backups of everyone.
 * - Every record has a revision number. A save is built on top of the room
 *   revision it started from (its "base"). If the room moved on meanwhile
 *   (someone else saved), the two edits are merged field by field.
 * - A browser copy only overrides the room when the room is missing the
 *   character or the browser has unsynced edits (e.g. the tab closed before
 *   the room save finished).
 */

export interface RoomAdapter {
  read(): Promise<{ records: Record<string, StoredRecord>; bytes: number }>;
  write(recs: StoredRecord[]): Promise<void>;
  remove(id: string): Promise<void>;
  onChange(cb: (records: Record<string, StoredRecord>, bytes: number) => void): () => void;
}

export interface Me {
  id: string;
  name: string;
  isGM: boolean;
}

export type SaveStatus = "saved" | "saving" | "local-only" | "error";

export interface StoreState {
  /** room records, overlaid with edits not yet saved to the room */
  records: Record<string, StoredRecord>;
  roomBytes: number;
  status: SaveStatus;
  message: string;
  conflicts: MergeConflict[];
}

const ROOM_DEBOUNCE_MS = 700;

export class CharacterStore {
  state: StoreState = { records: {}, roomBytes: 0, status: "saved", message: "", conflicts: [] };
  private listeners = new Set<(s: StoreState) => void>();
  /** latest authoritative room records */
  private room: Record<string, StoredRecord> = {};
  /** edits not yet written to the room, by character id */
  private pending = new Map<string, StoredRecord>();
  /** room revision each pending edit is based on */
  private bases = new Map<string, StoredRecord | undefined>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private unsub: (() => void) | null = null;
  private writing: Promise<void> = Promise.resolve();

  constructor(
    private roomId: string,
    private me: Me,
    private adapter: RoomAdapter | null,
  ) {}

  subscribe(fn: (s: StoreState) => void): () => void {
    this.listeners.add(fn);
    fn(this.state);
    return () => this.listeners.delete(fn);
  }

  private emit(patch: Partial<StoreState>) {
    this.state = { ...this.state, ...patch };
    for (const l of this.listeners) l(this.state);
  }

  private view(): Record<string, StoredRecord> {
    const out = { ...this.room };
    for (const [id, r] of this.pending) out[id] = r;
    return out;
  }

  async init(): Promise<void> {
    const mine = local.loadMine(this.roomId);
    if (!this.adapter) {
      this.room = Object.fromEntries(Object.values(mine).map((r) => [r.id, local.stripLocal(r)]));
      this.emit({ records: this.view(), status: "local-only", message: "Not in Owlbear: saving in this browser only." });
      return;
    }
    const { records, bytes } = await this.adapter.read();
    this.room = records;

    // Recover anything the room is missing or that never finished saving.
    for (const lr of Object.values(mine)) {
      const roomRec = records[lr.id];
      const rec = local.stripLocal(lr);
      if (!roomRec) {
        this.queue(rec, undefined);
      } else if (lr.dirty) {
        const base = lr.baseData ? { ...roomRec, rev: lr.baseRev ?? 0, data: lr.baseData } : undefined;
        this.queue(rec, base);
      } else if (rec.rev > roomRec.rev) {
        this.queue(rec, roomRec);
      } else if (roomRec.rev > rec.rev || roomRec.data !== rec.data) {
        local.saveMine(this.roomId, local.clean(roomRec));
      }
    }
    if (this.me.isGM) local.gmBackup(this.roomId, records);
    this.emit({ records: this.view(), roomBytes: bytes });
    if (this.pending.size) await this.flush();

    this.unsub = this.adapter.onChange((recs, b) => this.onRoomChange(recs, b));
  }

  private onRoomChange(recs: Record<string, StoredRecord>, bytes: number) {
    this.room = recs;
    for (const r of Object.values(recs)) {
      // Keep my browser backup in step with edits made on another device.
      if (r.ownerId === this.me.id && !this.pending.has(r.id)) {
        const cur = local.loadMine(this.roomId)[r.id];
        if (!cur?.dirty && (!cur || cur.rev !== r.rev || cur.data !== r.data)) {
          local.saveMine(this.roomId, local.clean(r));
        }
      }
    }
    if (this.me.isGM) local.gmBackup(this.roomId, recs);
    this.emit({ records: this.view(), roomBytes: bytes });
  }

  dispose() {
    this.unsub?.();
    if (this.timer) clearTimeout(this.timer);
  }

  character(id: string): Character | null {
    const r = this.state.records[id];
    try {
      return r ? decodeCharacter(r.data) : null;
    } catch {
      return null;
    }
  }

  decode(r: StoredRecord): Character | null {
    try {
      return decodeCharacter(r.data);
    } catch {
      return null;
    }
  }

  canEdit(id: string): boolean {
    const r = this.state.records[id];
    return !r || r.ownerId === this.me.id || this.me.isGM;
  }

  private queue(rec: StoredRecord, base: StoredRecord | undefined) {
    if (!this.bases.has(rec.id)) this.bases.set(rec.id, base);
    this.pending.set(rec.id, rec);
    if (rec.ownerId === this.me.id) {
      const b = this.bases.get(rec.id);
      local.saveMine(this.roomId, { ...rec, dirty: true, baseRev: b?.rev ?? 0, baseData: b?.data });
    }
  }

  /** Save: browser copy written immediately, room copy shortly after. */
  save(c: Character): void {
    // GM-private data must never reach room metadata (see docs/ARCHITECTURE.md).
    if (c.kind === "npc") throw new Error("NPCs are stored privately, not in the room");
    const prev = this.state.records[c.id];
    const rec: StoredRecord = {
      id: c.id,
      ownerId: prev?.ownerId ?? this.me.id,
      ownerName: prev?.ownerName ?? this.me.name,
      rev: (prev?.rev ?? 0) + 1,
      updatedAt: Date.now(),
      data: encodeCharacter(c),
    };
    this.queue(rec, this.room[c.id]);
    this.emit({ records: this.view(), status: this.adapter ? "saving" : "local-only" });
    if (!this.adapter) {
      this.room[c.id] = rec;
      this.pending.clear();
      this.bases.clear();
      local.saveMine(this.roomId, local.clean(rec));
      return;
    }
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), ROOM_DEBOUNCE_MS);
  }

  /** Write pending edits to the room now. */
  flush(): Promise<void> {
    if (this.timer) clearTimeout(this.timer);
    this.writing = this.writing.then(() => this.doFlush());
    return this.writing;
  }

  private async doFlush() {
    if (!this.adapter || !this.pending.size) return;
    const batch = [...this.pending.values()];
    const bases = new Map(batch.map((r) => [r.id, this.bases.get(r.id)]));
    try {
      // Re-read so we merge against what is really in the room right now.
      const { records: current } = await this.adapter.read();
      const conflicts: MergeConflict[] = [];
      const out = batch.map((ours) => {
        const theirs = current[ours.id];
        const base = bases.get(ours.id);
        if (!theirs || theirs.rev <= (base?.rev ?? 0) || theirs.data === base?.data) {
          return { ...ours, rev: Math.max(ours.rev, (theirs?.rev ?? 0) + 1) };
        }
        // Someone else saved since our edit started: merge field by field.
        const merged = threeWayMerge(
          base ? decodeCharacter(base.data) : {},
          decodeCharacter(ours.data),
          decodeCharacter(theirs.data),
        );
        conflicts.push(...merged.conflicts);
        return {
          ...ours,
          ownerId: theirs.ownerId,
          ownerName: theirs.ownerName,
          rev: theirs.rev + 1,
          data: encodeCharacter(merged.value as Character),
        };
      });
      await this.adapter.write(out);
      for (const r of out) {
        // Only clear if no newer edit arrived while we were writing.
        if (this.pending.get(r.id) === batch.find((b) => b.id === r.id)) {
          this.pending.delete(r.id);
          this.bases.delete(r.id);
          if (r.ownerId === this.me.id) local.saveMine(this.roomId, local.clean(r));
        } else {
          this.bases.set(r.id, r);
        }
        this.room[r.id] = r;
      }
      if (conflicts.length) local.logConflicts(this.roomId, conflicts);
      this.emit({
        records: this.view(),
        status: this.pending.size ? "saving" : "saved",
        message: conflicts.length
          ? `Merged with someone else's edit; ${conflicts.length} field(s) overlapped and your version was kept.`
          : "",
        conflicts,
      });
    } catch (e) {
      this.emit({
        status: "error",
        message:
          "Couldn't save to Owlbear room storage (it may be full). Your browser copy is safe and will be retried. " +
          String((e as Error)?.message ?? e),
      });
    }
  }

  async remove(id: string): Promise<void> {
    if (!this.canEdit(id)) return;
    local.removeMine(this.roomId, id);
    this.pending.delete(id);
    this.bases.delete(id);
    delete this.room[id];
    this.emit({ records: this.view() });
    await this.adapter?.remove(id);
  }

  /** Restore a backup/imported record as a new revision on top of the room copy. */
  restore(rec: StoredRecord): void {
    const c = decodeCharacter(rec.data);
    const cur = this.state.records[rec.id];
    const ownerId = cur?.ownerId ?? (this.me.isGM && rec.ownerId ? rec.ownerId : this.me.id);
    const ownerName = cur?.ownerName ?? (this.me.isGM && rec.ownerId ? rec.ownerName : this.me.name);
    const next: StoredRecord = {
      id: c.id,
      ownerId,
      ownerName,
      rev: Math.max(cur?.rev ?? 0, rec.rev) + 1,
      updatedAt: Date.now(),
      data: encodeCharacter(c),
    };
    // A restore deliberately replaces the current content, so its base is the current room copy.
    this.bases.delete(c.id);
    this.queue(next, this.room[c.id]);
    this.emit({ records: this.view() });
    void this.flush();
  }

  gmLatest() {
    return local.loadGmLatest(this.roomId);
  }
  gmSnapshots() {
    return local.loadGmSnapshots(this.roomId);
  }

  /** Saved versions of one character from the GM's backups, newest first. */
  history(id: string): StoredRecord[] {
    const seen = new Map<string, StoredRecord>();
    const add = (r?: StoredRecord) => { if (r) seen.set(`${r.rev}:${r.updatedAt}`, r); };
    for (const s of local.loadGmSnapshots(this.roomId)) add(s.records[id]);
    add(local.loadGmLatest(this.roomId)[id]);
    return [...seen.values()].sort((a, b) => b.rev - a.rev || b.updatedAt - a.updatedAt);
  }

  conflictLog() {
    return local.loadConflicts(this.roomId);
  }
}

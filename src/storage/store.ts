import type { Character } from "../engine/character";
import { decodeCharacter, makeRecord, newer, reconcile, type StoredRecord } from "./record";
import * as local from "./local";

/** Room storage, abstracted so the store can run (and be tested) without Owlbear. */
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
  /** every character record in the room, plus mine from the browser */
  records: Record<string, StoredRecord>;
  roomBytes: number;
  status: SaveStatus;
  message: string;
}

const ROOM_DEBOUNCE_MS = 700;

export class CharacterStore {
  state: StoreState = { records: {}, roomBytes: 0, status: "saved", message: "" };
  private listeners = new Set<(s: StoreState) => void>();
  private pending = new Map<string, StoredRecord>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private unsub: (() => void) | null = null;

  constructor(
    private roomId: string,
    private me: Me,
    private room: RoomAdapter | null,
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

  /** Load from room and browser, repair whichever copy is missing or older. */
  async init(): Promise<void> {
    const mine = local.loadMine(this.roomId);
    if (!this.room) {
      this.emit({ records: mine, status: "local-only", message: "Not in Owlbear: saving in this browser only." });
      return;
    }
    const { records: roomRecs, bytes } = await this.room.read();
    const roomMine: Record<string, StoredRecord> = {};
    for (const r of Object.values(roomRecs)) if (r.ownerId === this.me.id) roomMine[r.id] = r;
    const { merged, pushToRoom, pushToLocal } = reconcile(roomMine, mine);
    for (const r of pushToLocal) local.saveMine(this.roomId, r);
    if (this.me.isGM) local.gmBackup(this.roomId, { ...roomRecs, ...merged });
    this.emit({ records: { ...roomRecs, ...merged }, roomBytes: bytes });
    if (pushToRoom.length) await this.flushRoom(pushToRoom);

    this.unsub = this.room.onChange((recs, b) => {
      // Keep my browser copy up to date with edits made on another device.
      for (const r of Object.values(recs)) {
        if (r.ownerId !== this.me.id) continue;
        const cur = local.loadMine(this.roomId)[r.id];
        if (newer(cur, r) === r && r !== cur) local.saveMine(this.roomId, r);
      }
      const next: Record<string, StoredRecord> = { ...recs };
      // Never drop my own records just because the room lost them.
      for (const r of Object.values(local.loadMine(this.roomId))) next[r.id] = newer(next[r.id], r)!;
      for (const r of this.pending.values()) next[r.id] = r;
      if (this.me.isGM) local.gmBackup(this.roomId, recs);
      this.emit({ records: next, roomBytes: b });
    });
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

  canEdit(id: string): boolean {
    const r = this.state.records[id];
    return !r || r.ownerId === this.me.id || this.me.isGM;
  }

  /** Save: browser copy is written immediately, room copy is debounced. */
  save(c: Character): void {
    const prev = this.state.records[c.id];
    const rec = makeRecord(c, this.me, prev);
    if (rec.ownerId === this.me.id) {
      if (!local.saveMine(this.roomId, rec)) this.emit({ message: "Browser storage is full or blocked." });
    }
    this.emit({ records: { ...this.state.records, [c.id]: rec }, status: this.room ? "saving" : "local-only" });
    if (!this.room) return;
    this.pending.set(c.id, rec);
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      const batch = [...this.pending.values()];
      this.pending.clear();
      void this.flushRoom(batch);
    }, ROOM_DEBOUNCE_MS);
  }

  /** Save immediately (e.g. before the panel closes). */
  async flush(): Promise<void> {
    if (this.timer) clearTimeout(this.timer);
    const batch = [...this.pending.values()];
    this.pending.clear();
    await this.flushRoom(batch);
  }

  private async flushRoom(batch: StoredRecord[]) {
    if (!this.room || !batch.length) return;
    try {
      await this.room.write(batch);
      this.emit({ status: "saved", message: "" });
    } catch (e) {
      this.emit({
        status: "error",
        message:
          "Couldn't save to Owlbear room storage (it may be full). Your browser copy is safe. " +
          String((e as Error)?.message ?? e),
      });
    }
  }

  async remove(id: string): Promise<void> {
    if (!this.canEdit(id)) return;
    local.removeMine(this.roomId, id);
    const records = { ...this.state.records };
    delete records[id];
    this.pending.delete(id);
    this.emit({ records });
    await this.room?.remove(id);
  }

  /** Import/restore: always lands as a new revision owned by the importer unless GM restores. */
  restore(rec: StoredRecord): void {
    const c = decodeCharacter(rec.data);
    const cur = this.state.records[rec.id];
    const owner = this.me.isGM && rec.ownerId ? { id: rec.ownerId, name: rec.ownerName } : this.me;
    const base = cur ?? { ...rec, ownerId: owner.id, ownerName: owner.name, rev: rec.rev };
    const next = makeRecord(c, owner, { ...base, rev: Math.max(base.rev, rec.rev) });
    if (next.ownerId === this.me.id) local.saveMine(this.roomId, next);
    this.emit({ records: { ...this.state.records, [c.id]: next } });
    this.pending.set(c.id, next);
    void this.flush();
  }

  gmLatest() {
    return local.loadGmLatest(this.roomId);
  }
  gmSnapshots() {
    return local.loadGmSnapshots(this.roomId);
  }
}

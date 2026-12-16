import type { Character } from "../engine/character";
import { decodeCharacter, encodeCharacter, type StoredRecord } from "./record";
import { threeWayMerge, type MergeConflict } from "./merge";
import * as local from "./local";
import { DEFAULT_PARTY_SIZE, ROOM_LIMIT_BYTES, ROOM_RESERVE_BYTES, recordBytes, sheetBudget } from "./budget";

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

export type SaveStatus = "saved" | "saving" | "local-only" | "error" | "over-budget";

export interface StoreState {
  /** room records, overlaid with edits not yet saved to the room */
  records: Record<string, StoredRecord>;
  roomBytes: number;
  status: SaveStatus;
  message: string;
  conflicts: MergeConflict[];
  /** fair share of room space per sheet, in bytes */
  budget: number;
  /** sheets whose latest edit is too big for their share (kept in the browser) */
  overBudget: Record<string, { bytes: number; budget: number }>;
  /** the browser backup copy could not be written (storage full or blocked) */
  browserCopyFailed: boolean;
}

const ROOM_DEBOUNCE_MS = 700;
const RETRY_MS = 15000;
const VERIFY_MS = 500;
const VERIFY_JITTER_MS = 400;

/**
 * Merge two edits of one sheet made from the same base. Where both changed
 * the same field, the later save wins (every client picks the same winner,
 * so simultaneous saves settle on one result); the other value is logged.
 */
function mergeRecords(base: StoredRecord | undefined, ours: StoredRecord, theirs: StoredRecord) {
  const theirsWins =
    theirs.updatedAt > ours.updatedAt || (theirs.updatedAt === ours.updatedAt && theirs.data > ours.data);
  const b = base ? decodeCharacter(base.data) : {};
  const o = decodeCharacter(ours.data);
  const t = decodeCharacter(theirs.data);
  const m = theirsWins ? threeWayMerge(b, t, o) : threeWayMerge(b, o, t);
  return { data: encodeCharacter(m.value as Character), conflicts: m.conflicts };
}

function sameCharacter(a: string, b: string) {
  return a === b || JSON.stringify(decodeCharacter(a)) === JSON.stringify(decodeCharacter(b));
}

export class CharacterStore {
  state: StoreState = { records: {}, roomBytes: 0, status: "saved", message: "", conflicts: [], budget: 0, overBudget: {}, browserCopyFailed: false };
  private partySize = DEFAULT_PARTY_SIZE;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private verifyTimers = new Set<ReturnType<typeof setTimeout>>();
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
    /** browser storage; tests give each simulated player their own */
    private storage?: Storage,
  ) {}

  /** Browser-copy helpers bound to this store's storage */
  private get loc(): typeof local {
    const s = this.storage;
    return new Proxy(local, {
      get: (t, k) => {
        const v = (t as Record<string | symbol, unknown>)[k];
        return typeof v === "function" ? (...a: unknown[]) => local.withStorage(s, () => (v as (...x: unknown[]) => unknown)(...a)) : v;
      },
    });
  }

  /** Number of sheets the room space is shared between (GM setting). */
  setPartySize(n: number) {
    this.partySize = n;
    this.emit({ budget: sheetBudget(this.state.roomBytes, this.room, n) });
    if (this.pending.size) void this.flush();
  }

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
    const mine = this.loc.loadMine(this.roomId);
    if (!this.adapter) {
      this.room = Object.fromEntries(Object.values(mine).map((r) => [r.id, this.loc.stripLocal(r)]));
      this.emit({ records: this.view(), status: "local-only", message: "Not in Owlbear: saving in this browser only." });
      return;
    }
    const { records, bytes } = await this.adapter.read();
    this.room = records;

    // Recover anything the room is missing or that never finished saving.
    for (const lr of Object.values(mine)) {
      const roomRec = records[lr.id];
      const rec = this.loc.stripLocal(lr);
      if (!roomRec) {
        this.queue(rec, undefined);
      } else if (lr.dirty) {
        const base = lr.baseData ? { ...roomRec, rev: lr.baseRev ?? 0, data: lr.baseData } : undefined;
        this.queue(rec, base);
      } else if (rec.rev > roomRec.rev) {
        this.queue(rec, roomRec);
      } else if (roomRec.rev > rec.rev || roomRec.data !== rec.data) {
        this.loc.saveMine(this.roomId, this.loc.clean(roomRec));
      }
    }
    if (this.me.isGM) this.loc.gmBackup(this.roomId, records);
    this.emit({ records: this.view(), roomBytes: bytes, budget: sheetBudget(bytes, records, this.partySize) });
    if (this.pending.size) await this.flush();

    this.unsub = this.adapter.onChange((recs, b) => this.onRoomChange(recs, b));
  }

  private onRoomChange(recs: Record<string, StoredRecord>, bytes: number) {
    this.room = recs;
    for (const r of Object.values(recs)) {
      // Keep my browser backup in step with edits made on another device.
      if (r.ownerId === this.me.id && !this.pending.has(r.id)) {
        const cur = this.loc.loadMine(this.roomId)[r.id];
        if (!cur?.dirty && (!cur || cur.rev !== r.rev || cur.data !== r.data)) {
          this.loc.saveMine(this.roomId, this.loc.clean(r));
        }
      }
    }
    if (this.me.isGM) this.loc.gmBackup(this.roomId, recs);
    this.emit({ records: this.view(), roomBytes: bytes, budget: sheetBudget(bytes, recs, this.partySize) });
    // Space may have freed up (another sheet shrank or was removed): retry held edits.
    if (this.pending.size && Object.keys(this.state.overBudget).length) this.scheduleRetry(ROOM_DEBOUNCE_MS);
  }

  private scheduleRetry(ms: number) {
    if (this.retryTimer) return;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      void this.flush();
    }, ms);
  }

  dispose() {
    this.unsub?.();
    if (this.timer) clearTimeout(this.timer);
    if (this.retryTimer) clearTimeout(this.retryTimer);
    for (const t of this.verifyTimers) clearTimeout(t);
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
      const ok = this.loc.saveMine(this.roomId, { ...rec, dirty: true, baseRev: b?.rev ?? 0, baseData: b?.data });
      if (ok !== this.state.browserCopyFailed) return;
      this.emit({ browserCopyFailed: !ok });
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
      this.loc.saveMine(this.roomId, this.loc.clean(rec));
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
      const { records: current, bytes: currentBytes } = await this.adapter.read();
      const conflicts: MergeConflict[] = [];
      const out = batch.map((ours) => {
        const theirs = current[ours.id];
        const base = bases.get(ours.id);
        // Nobody else touched it since our edit's base: write ours as is.
        if (!theirs || theirs.data === base?.data || theirs.data === ours.data) {
          return { ...ours, rev: Math.max(ours.rev, (theirs?.rev ?? 0) + 1) };
        }
        // Someone else saved since our edit started: merge field by field.
        const merged = mergeRecords(base, ours, theirs);
        conflicts.push(...merged.conflicts);
        return {
          ...ours,
          ownerId: theirs.ownerId,
          ownerName: theirs.ownerName,
          rev: Math.max(ours.rev, theirs.rev + 1),
          updatedAt: Math.max(ours.updatedAt, theirs.updatedAt),
          data: merged.data,
        };
      });
      // Room budget: hold back edits that would push a sheet past its share
      // (or the room past its limit). They stay in the browser until trimmed.
      const projected = { ...current };
      for (const r of out) projected[r.id] = r;
      const budget = sheetBudget(currentBytes, projected, this.partySize);
      const overBudget: StoreState["overBudget"] = {};
      let total = currentBytes;
      const toWrite = out.filter((r) => {
        const size = recordBytes(r);
        const before = current[r.id] ? recordBytes(current[r.id]) : 0;
        const grows = size > before;
        if (grows && (size > budget || total + size - before > ROOM_LIMIT_BYTES - ROOM_RESERVE_BYTES)) {
          overBudget[r.id] = { bytes: size, budget };
          return false;
        }
        total += size - before;
        return true;
      });
      const out2 = toWrite;
      if (out2.length) await this.adapter.write(out2);
      for (const r of out2) {
        // Only clear if no newer edit arrived while we were writing.
        if (this.pending.get(r.id) === batch.find((b) => b.id === r.id)) {
          this.pending.delete(r.id);
          this.bases.delete(r.id);
          if (r.ownerId === this.me.id) this.loc.saveMine(this.roomId, this.loc.clean(r));
        } else {
          this.bases.set(r.id, r);
        }
        this.room[r.id] = r;
        // Room writes are not atomic: someone may have written the same sheet
        // at the same moment from the same base. Check shortly after, and
        // merge again if our edit was overwritten.
        const mine = batch.find((b) => b.id === r.id)!;
        this.scheduleVerify(r, mine, bases.get(r.id));
      }
      if (conflicts.length) this.loc.logConflicts(this.roomId, conflicts);
      const held = Object.keys(overBudget).length > 0;
      this.emit({
        records: this.view(),
        status: held ? "over-budget" : this.pending.size ? "saving" : "saved",
        message: held
          ? "This sheet is over its share of Owlbear room space. It is saved in this browser; shorten notes or feature text to save it to the room."
          : conflicts.length
            ? `Merged with someone else's edit; ${conflicts.length} field(s) were changed by both of you and the later change was kept.`
            : "",
        conflicts,
        budget,
        overBudget,
      });
    } catch (e) {
      this.scheduleRetry(RETRY_MS);
      this.emit({
        status: "error",
        message:
          "Couldn't save to Owlbear room storage (it may be full). Your browser copy is safe and will be retried. " +
          String((e as Error)?.message ?? e),
      });
    }
  }

  private scheduleVerify(written: StoredRecord, ours: StoredRecord, base: StoredRecord | undefined) {
    const delay = VERIFY_MS + Math.floor(Math.random() * VERIFY_JITTER_MS);
    const t = setTimeout(async () => {
      this.verifyTimers.delete(t);
      if (!this.adapter || this.pending.has(written.id)) return; // a newer edit will merge anyway
      try {
        const { records } = await this.adapter.read();
        const theirs = records[written.id];
        if (!theirs || theirs.data === written.data) return;
        // Does the room copy already include our edit?
        const merged = mergeRecords(base, ours, theirs);
        if (merged.conflicts.length) this.loc.logConflicts(this.roomId, merged.conflicts);
        if (sameCharacter(merged.data, theirs.data)) return;
        if (this.pending.has(written.id)) return;
        this.bases.set(written.id, base);
        this.pending.set(written.id, { ...ours, rev: Math.max(ours.rev, theirs.rev + 1) });
        void this.flush();
      } catch {
        // offline: the next save or retry merges against the room anyway
      }
    }, delay);
    this.verifyTimers.add(t);
  }

  async remove(id: string): Promise<void> {
    if (!this.canEdit(id)) return;
    this.loc.removeMine(this.roomId, id);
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
    return this.loc.loadGmLatest(this.roomId);
  }
  gmSnapshots() {
    return this.loc.loadGmSnapshots(this.roomId);
  }

  /** Saved versions of one character from the GM's backups, newest first. */
  history(id: string): StoredRecord[] {
    const seen = new Map<string, StoredRecord>();
    const add = (r?: StoredRecord) => { if (r) seen.set(`${r.rev}:${r.updatedAt}`, r); };
    for (const s of this.loc.loadGmSnapshots(this.roomId)) add(s.records[id]);
    add(this.loc.loadGmLatest(this.roomId)[id]);
    return [...seen.values()].sort((a, b) => b.rev - a.rev || b.updatedAt - a.updatedAt);
  }

  conflictLog() {
    return this.loc.loadConflicts(this.roomId);
  }
}

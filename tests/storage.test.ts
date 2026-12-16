import { beforeEach, describe, expect, it, vi } from "vitest";
import { createCharacter } from "../src/engine/character";
import { decodeCharacter, encodeCharacter, makeRecord, reconcile, type StoredRecord } from "../src/storage/record";
import { CharacterStore, type RoomAdapter } from "../src/storage/store";
import { fromExportFile, toExportFile } from "../src/storage/files";
import * as local from "../src/storage/local";

class MemStorage {
  m = new Map<string, string>();
  getItem(k: string) { return this.m.has(k) ? this.m.get(k)! : null; }
  setItem(k: string, v: string) { this.m.set(k, String(v)); }
  removeItem(k: string) { this.m.delete(k); }
  clear() { this.m.clear(); }
}

class FakeRoom implements RoomAdapter {
  records: Record<string, StoredRecord> = {};
  fail = false;
  cbs: ((r: Record<string, StoredRecord>, b: number) => void)[] = [];
  async read() { return { records: { ...this.records }, bytes: JSON.stringify(this.records).length }; }
  async write(recs: StoredRecord[]) {
    if (this.fail) throw new Error("metadata too large");
    for (const r of recs) this.records[r.id] = r;
    this.fire();
  }
  async remove(id: string) { delete this.records[id]; this.fire(); }
  onChange(cb: (r: Record<string, StoredRecord>, b: number) => void) { this.cbs.push(cb); return () => {}; }
  fire() { for (const cb of this.cbs) cb({ ...this.records }, JSON.stringify(this.records).length); }
}

const player = { id: "p1", name: "Ana", isGM: false };
const gm = { id: "gm", name: "Dale", isGM: true };

beforeEach(() => {
  (globalThis as any).localStorage = new MemStorage();
  vi.useFakeTimers();
});

describe("codec", () => {
  it("round-trips and drops empty item slots", () => {
    const c = { ...createCharacter(), name: "Tess", items: ["Rope", "", "  ", "Torch "] };
    const back = decodeCharacter(encodeCharacter(c));
    expect(back.name).toBe("Tess");
    expect(back.items).toEqual(["Rope", "Torch"]);
  });

  it("keeps a full character small", () => {
    const c = {
      ...createCharacter(),
      name: "Brannoc the Unbroken",
      items: Array.from({ length: 40 }, (_, i) => `Item number ${i} with a short description`),
      notes: "Backstory ".repeat(80),
    };
    const size = JSON.stringify(makeRecord(c, player)).length;
    console.log(`full test character record: ${size} bytes`);
    expect(size).toBeLessThan(2000);
  });
});

describe("reconcile", () => {
  it("pushes local-only and newer local copies to the room", () => {
    const c = createCharacter();
    const r1 = makeRecord(c, player);
    const r2 = makeRecord({ ...c, name: "x" }, player, r1);
    const out = reconcile({ [c.id]: r1 }, { [c.id]: r2 });
    expect(out.pushToRoom).toEqual([r2]);
    expect(out.pushToLocal).toEqual([]);
    const out2 = reconcile({}, { [c.id]: r1 });
    expect(out2.pushToRoom).toEqual([r1]);
  });
});

describe("CharacterStore", () => {
  it("saves to the browser immediately and to the room after a short delay", async () => {
    const room = new FakeRoom();
    const s = new CharacterStore("room1", player, room);
    await s.init();
    const c = createCharacter();
    s.save(c);
    expect(local.loadMine("room1")[c.id]).toBeTruthy();
    expect(room.records[c.id]).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1000);
    expect(room.records[c.id]).toBeTruthy();
    expect(s.state.status).toBe("saved");
  });

  it("restores the room copy from the browser if the room lost it", async () => {
    const room = new FakeRoom();
    const s = new CharacterStore("room1", player, room);
    await s.init();
    const c = { ...createCharacter(), name: "Survivor" };
    s.save(c);
    await vi.advanceTimersByTimeAsync(1000);
    room.records = {}; // e.g. another extension or a bug wiped room storage
    const s2 = new CharacterStore("room1", player, room);
    await s2.init();
    expect(decodeCharacter(room.records[c.id].data).name).toBe("Survivor");
  });

  it("keeps the browser copy and reports an error if the room write fails", async () => {
    const room = new FakeRoom();
    room.fail = true;
    const s = new CharacterStore("room1", player, room);
    await s.init();
    const c = createCharacter();
    s.save(c);
    await vi.advanceTimersByTimeAsync(1000);
    expect(s.state.status).toBe("error");
    expect(local.loadMine("room1")[c.id]).toBeTruthy();
  });

  it("picks up edits made on another device", async () => {
    const room = new FakeRoom();
    const s = new CharacterStore("room1", player, room);
    await s.init();
    const c = createCharacter();
    s.save(c);
    await vi.advanceTimersByTimeAsync(1000);
    const other = makeRecord({ ...c, name: "Edited elsewhere" }, player, room.records[c.id]);
    await room.write([other]);
    expect(decodeCharacter(local.loadMine("room1")[c.id].data).name).toBe("Edited elsewhere");
  });

  it("GM backup keeps characters even after they are deleted from the room", async () => {
    const room = new FakeRoom();
    const ps = new CharacterStore("room1", player, room);
    await ps.init();
    const gs = new CharacterStore("room1", gm, room);
    await gs.init();
    const c = { ...createCharacter(), name: "Mira" };
    ps.save(c);
    await vi.advanceTimersByTimeAsync(1000);
    await ps.remove(c.id);
    expect(room.records[c.id]).toBeUndefined();
    expect(decodeCharacter(gs.gmLatest()[c.id].data).name).toBe("Mira");
    expect(gs.gmSnapshots().length).toBeGreaterThan(0);
    gs.restore(gs.gmLatest()[c.id]);
    await vi.advanceTimersByTimeAsync(10);
    expect(room.records[c.id].ownerId).toBe("p1");
  });

  it("only owners and the GM can edit", async () => {
    const room = new FakeRoom();
    const c = createCharacter();
    room.records[c.id] = makeRecord(c, { id: "someone-else", name: "B" });
    const s = new CharacterStore("room1", player, room);
    await s.init();
    expect(s.canEdit(c.id)).toBe(false);
    const g = new CharacterStore("room1", gm, room);
    await g.init();
    expect(g.canEdit(c.id)).toBe(true);
  });
});

describe("JSON export/import", () => {
  it("round-trips", () => {
    const c = { ...createCharacter(), name: "Exported", items: ["Shield"] };
    const rec = makeRecord(c, player);
    const back = fromExportFile(JSON.stringify(toExportFile([rec])));
    expect(decodeCharacter(back[0].data)).toMatchObject({ name: "Exported", items: ["Shield"] });
    expect(back[0].ownerId).toBe("p1");
  });
  it("rejects unrelated files", () => {
    expect(() => fromExportFile('{"hello":1}')).toThrow();
  });
});

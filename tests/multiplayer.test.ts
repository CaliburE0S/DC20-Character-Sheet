// Multiplayer sync simulation: several players and the GM, each with their own
// browser storage, sharing one fake Owlbear room. The room behaves like
// OBR.room metadata: per-key merge on write, change events to every client
// (delivered asynchronously), a 16 kB limit, and clients that can drop offline.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createCharacter, type Character } from "../src/engine/character";
import { decodeCharacter, type StoredRecord } from "../src/storage/record";
import { CharacterStore, type Me, type RoomAdapter } from "../src/storage/store";
import { CHAR_PREFIX, ROOM_LIMIT_BYTES, recordBytes } from "../src/storage/budget";
import * as local from "../src/storage/local";

class MemStorage {
  m = new Map<string, string>();
  get length() { return this.m.size; }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  getItem(k: string) { return this.m.has(k) ? this.m.get(k)! : null; }
  setItem(k: string, v: string) { this.m.set(k, String(v)); }
  removeItem(k: string) { this.m.delete(k); }
  clear() { this.m.clear(); }
}

/** Shared room metadata, like OBR.room */
class Room {
  meta: Record<string, unknown> = {};
  clients = new Set<Conn>();
  bytes() { return new TextEncoder().encode(JSON.stringify(this.meta)).length; }
  records(): Record<string, StoredRecord> {
    const out: Record<string, StoredRecord> = {};
    for (const [k, v] of Object.entries(this.meta)) if (k.startsWith(CHAR_PREFIX)) out[(v as StoredRecord).id] = v as StoredRecord;
    return out;
  }
  connect() { const c = new Conn(this); this.clients.add(c); return c; }
  /** Every connected client hears about changes after a tick, like a websocket */
  broadcast() {
    const recs = this.records();
    const bytes = this.bytes();
    for (const c of this.clients) if (c.online) setTimeout(() => c.cbs.forEach((cb) => cb({ ...recs }, bytes)), 5);
  }
  set(update: Record<string, unknown>) {
    const next = { ...this.meta };
    for (const [k, v] of Object.entries(update)) if (v === undefined) delete next[k]; else next[k] = v;
    if (new TextEncoder().encode(JSON.stringify(next)).length > ROOM_LIMIT_BYTES) {
      throw new Error("Metadata is too large");
    }
    this.meta = next;
    this.broadcast();
  }
  wipe() { this.meta = {}; this.broadcast(); }
}

/** One client's connection to the room */
class Conn implements RoomAdapter {
  online = true;
  cbs: ((r: Record<string, StoredRecord>, b: number) => void)[] = [];
  constructor(private room: Room) {}
  private check() { if (!this.online) throw new Error("Network error: offline"); }
  async read() {
    await Promise.resolve();
    this.check();
    return { records: this.room.records(), bytes: this.room.bytes() };
  }
  async write(recs: StoredRecord[]) {
    await new Promise((r) => setTimeout(r, 3));
    this.check();
    const u: Record<string, unknown> = {};
    for (const r of recs) u[CHAR_PREFIX + r.id] = r;
    this.room.set(u);
  }
  async remove(id: string) { this.check(); this.room.set({ [CHAR_PREFIX + id]: undefined }); }
  onChange(cb: (r: Record<string, StoredRecord>, b: number) => void) {
    this.cbs.push(cb);
    return () => { this.cbs = this.cbs.filter((x) => x !== cb); };
  }
}

const ROOM_ID = "room1";
const GM: Me = { id: "gm", name: "Dale", isGM: true };
const player = (n: number): Me => ({ id: `p${n}`, name: `Player ${n}`, isGM: false });

/** A person at a computer: their browser storage persists across reloads */
class Person {
  storage = new MemStorage() as unknown as Storage;
  conn!: Conn;
  store!: CharacterStore;
  constructor(public room: Room, public me: Me) {}
  async open() {
    this.store?.dispose();
    if (this.conn) this.room.clients.delete(this.conn);
    this.conn = this.room.connect();
    this.store = new CharacterStore(ROOM_ID, this.me, this.conn, this.storage);
    const ready = this.store.init();
    await vi.advanceTimersByTimeAsync(50);
    await ready;
    return this;
  }
  close() { this.store.dispose(); this.room.clients.delete(this.conn); }
  get(id: string): Character { return this.store.character(id)!; }
  edit(id: string, fn: (c: Character) => Character) { this.store.save(fn(this.get(id))); }
  browserCopy(id: string) { return local.withStorage(this.storage, () => local.loadMine(ROOM_ID)[id]); }
  gmBackup(id: string) { return local.withStorage(this.storage, () => local.loadGmLatest(ROOM_ID)[id]); }
}

const settle = () => vi.advanceTimersByTimeAsync(3000);
const roomChar = (room: Room, id: string) => decodeCharacter(room.records()[id].data);

async function party(n: number) {
  const room = new Room();
  const gm = await new Person(room, GM).open();
  const players: Person[] = [];
  const ids: string[] = [];
  for (let i = 1; i <= n; i++) {
    const p = await new Person(room, player(i)).open();
    const c = { ...createCharacter(), name: `Hero ${i}` };
    p.store.save(c);
    players.push(p);
    ids.push(c.id);
  }
  await settle();
  return { room, gm, players, ids };
}

beforeEach(() => {
  (globalThis as { localStorage?: unknown }).localStorage = new MemStorage();
  vi.useFakeTimers();
});

describe("multiplayer sync", () => {
  it("five players save at the same moment and every sheet reaches the room and the GM", async () => {
    const { room, gm, ids } = await party(5);
    expect(Object.keys(room.records())).toHaveLength(5);
    for (const id of ids) {
      expect(gm.get(id)).toBeTruthy();
      expect(gm.gmBackup(id)).toBeTruthy();
    }
  });

  it("a player and the GM edit different parts of one sheet at once: both edits survive", async () => {
    const { room, gm, players, ids } = await party(1);
    const [p] = players;
    const id = ids[0];
    p.edit(id, (c) => ({ ...c, resources: { ...c.resources, hp: 7 } }));
    gm.edit(id, (c) => ({ ...c, notes: "Owes the guild 50gp" }));
    await settle();
    const c = roomChar(room, id);
    expect(c.resources.hp).toBe(7);
    expect(c.notes).toBe("Owes the guild 50gp");
    expect(p.get(id).notes).toBe("Owes the guild 50gp");
    expect(gm.get(id).resources.hp).toBe(7);
  });

  it("the same field edited by two people at once: one value is kept and the other is logged", async () => {
    const { room, gm, players, ids } = await party(1);
    const id = ids[0];
    players[0].edit(id, (c) => ({ ...c, name: "Ser Aldric" }));
    gm.edit(id, (c) => ({ ...c, name: "Aldric the Bold" }));
    await settle();
    const name = roomChar(room, id).name;
    expect(["Ser Aldric", "Aldric the Bold"]).toContain(name);
    const logged = [...players[0].store.conflictLog(), ...gm.store.conflictLog()];
    expect(logged.some((c) => c.path === "name")).toBe(true);
  });

  it("a player who drops offline keeps editing; nothing is lost when they come back", async () => {
    const { room, gm, players, ids } = await party(2);
    const [p] = players;
    const id = ids[0];
    p.conn.online = false;
    p.edit(id, (c) => ({ ...c, items: ["Rope", "Lantern"] }));
    await settle();
    p.edit(id, (c) => ({ ...c, resources: { ...c.resources, hp: 3 } }));
    await settle();
    expect(p.store.state.status).toBe("error");
    expect(p.browserCopy(id).dirty).toBe(true);
    // Meanwhile the GM changes something else on that sheet.
    gm.edit(id, (c) => ({ ...c, notes: "Cursed" }));
    await settle();
    // Back online: the automatic retry merges the offline edits in.
    p.conn.online = true;
    await vi.advanceTimersByTimeAsync(20000);
    const c = roomChar(room, id);
    expect(c.items).toEqual(["Rope", "Lantern"]);
    expect(c.resources.hp).toBe(3);
    expect(c.notes).toBe("Cursed");
    expect(p.browserCopy(id).dirty).toBeFalsy();
  });

  it("a player closes Owlbear while offline: their edit is saved when they open it again", async () => {
    const { room, players, ids } = await party(1);
    const [p] = players;
    const id = ids[0];
    p.conn.online = false;
    p.edit(id, (c) => ({ ...c, level: 4 }));
    await settle();
    p.close();
    await new Person(room, p.me).open().then(() => undefined); // someone else's browser: nothing to recover
    p.conn = room.connect();
    await p.open(); // same browser, back online
    await settle();
    expect(roomChar(room, id).level).toBe(4);
  });

  it("room storage wiped: each player's browser puts their sheet back on next open", async () => {
    const { room, players, ids } = await party(3);
    room.wipe();
    await settle();
    for (const p of players) await p.open();
    await settle();
    for (const id of ids) expect(room.records()[id]).toBeTruthy();
  });

  it("room wiped AND a player's browser cleared: the GM's backup restores the sheet", async () => {
    const { room, gm, players, ids } = await party(2);
    const id = ids[0];
    players[0].edit(id, (c) => ({ ...c, notes: "Important backstory" }));
    await settle();
    room.wipe();
    (players[0].storage as unknown as MemStorage).clear();
    await settle();
    await players[0].open();
    await settle();
    expect(room.records()[id]).toBeUndefined();
    // GM opens the sheet: their backup lists it as missing and restores it.
    await gm.open();
    const backup = gm.gmBackup(id);
    expect(backup).toBeTruthy();
    gm.store.restore(backup);
    await settle();
    const c = roomChar(room, id);
    expect(c.notes).toBe("Important backstory");
    expect(room.records()[id].ownerId).toBe(players[0].me.id);
    expect(players[0].get(id).notes).toBe("Important backstory");
  });

  it("a player's browser cleared: the room copy is still there and refills the browser", async () => {
    const { room, players, ids } = await party(1);
    const id = ids[0];
    (players[0].storage as unknown as MemStorage).clear();
    await players[0].open();
    expect(players[0].get(id).name).toBe("Hero 1");
    room.broadcast();
    await settle();
    expect(players[0].browserCopy(id)).toBeTruthy();
  });

  it("the GM restores an older version while the player is online: the player sees it", async () => {
    const { gm, players, ids } = await party(1);
    const id = ids[0];
    players[0].edit(id, (c) => ({ ...c, level: 2 }));
    await vi.advanceTimersByTimeAsync(6 * 60 * 1000);
    players[0].edit(id, (c) => ({ ...c, level: 9 }));
    await settle();
    const old = gm.store.history(id).find((r) => decodeCharacter(r.data).level === 2)!;
    expect(old).toBeTruthy();
    gm.store.restore(old);
    await settle();
    expect(players[0].get(id).level).toBe(2);
  });
});

describe("fuzz", () => {
  it.each([1, 7, 42, 99, 1234, 31337])("random simultaneous edits by a player and the GM to different fields all end up in the room (seed %i)", async (startSeed) => {
    const { room, gm, players, ids } = await party(2);
    const id = ids[0];
    const people = [players[0], gm, players[1]];
    // each person owns one field; the owner of the sheet, the GM, and another device of... the GM edits too
    const fields: ((c: Character, v: number) => Character)[] = [
      (c, v) => ({ ...c, resources: { ...c.resources, hp: v } }),
      (c, v) => ({ ...c, attributes: { ...c.attributes, mig: v } }),
      (c, v) => ({ ...c, level: v }),
    ];
    const last = [0, 0, 0];
    let seed = startSeed;
    const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let step = 0; step < 40; step++) {
      const who = Math.floor(r() * 2) === 0 ? 0 : 1; // player 1 and the GM edit
      const v = 1 + Math.floor(r() * 20);
      last[who] = v;
      people[who].edit(id, (c) => fields[who](c, v));
      await vi.advanceTimersByTimeAsync(Math.floor(r() * 900));
    }
    await vi.advanceTimersByTimeAsync(30000);
    const c = roomChar(room, id);
    expect(c.resources.hp).toBe(last[0]);
    expect(c.attributes.mig).toBe(last[1]);
    expect(players[0].get(id).attributes.mig).toBe(last[1]);
    expect(gm.get(id).resources.hp).toBe(last[0]);
  });
});

describe("room space budget", () => {
  const bigText = (n: number) => {
    let seed = n + 1;
    const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    return Array.from({ length: n }, () => Math.floor(r() * 36 ** 5).toString(36)).join(" ");
  };

  it("a sheet that outgrows its share stays in the browser and the room copy is untouched", async () => {
    const { room, players, ids } = await party(3);
    const id = ids[0];
    const before = room.records()[id];
    players[0].edit(id, (c) => ({ ...c, notes: bigText(900) }));
    await settle();
    expect(players[0].store.state.status).toBe("over-budget");
    expect(players[0].store.state.overBudget[id]).toBeTruthy();
    expect(room.records()[id]).toEqual(before);
    expect(players[0].browserCopy(id).dirty).toBe(true);
    expect(decodeCharacter(players[0].browserCopy(id).data).notes.length).toBeGreaterThan(1000);
    // The player trims the notes: the sheet saves to the room again.
    players[0].edit(id, (c) => ({ ...c, notes: "Shorter notes" }));
    await settle();
    expect(players[0].store.state.status).toBe("saved");
    expect(roomChar(room, id).notes).toBe("Shorter notes");
  });

  it("other players keep saving normally while one sheet is over budget", async () => {
    const { room, players, ids } = await party(3);
    players[0].edit(ids[0], (c) => ({ ...c, notes: bigText(900) }));
    players[1].edit(ids[1], (c) => ({ ...c, level: 5 }));
    await settle();
    expect(roomChar(room, ids[1]).level).toBe(5);
    expect(players[1].store.state.status).toBe("saved");
  });

  it("six full-share sheets fit in the room with space left for other extensions", async () => {
    const { room, players, ids } = await party(6);
    const budget = players[0].store.state.budget;
    expect(budget).toBeGreaterThan(2000);
    // Grow every sheet to just under its share.
    for (let i = 0; i < 6; i++) {
      let words = 10;
      while (true) {
        const c = { ...players[i].get(ids[i]), notes: bigText(words + 10) };
        players[i].store.save(c);
        await settle();
        if (players[i].store.state.status !== "saved") {
          players[i].store.save({ ...c, notes: bigText(words) });
          await settle();
          break;
        }
        words += 10;
      }
    }
    for (const id of ids) expect(recordBytes(room.records()[id])).toBeLessThanOrEqual(budget);
    expect(room.bytes()).toBeLessThan(ROOM_LIMIT_BYTES - 500);
  });

  it("another extension filling the room shrinks the shares instead of failing writes", async () => {
    const { room, players, ids } = await party(2);
    room.set({ "some.other.extension/data": "x".repeat(9000) });
    await settle();
    players[0].edit(ids[0], (c) => ({ ...c, notes: bigText(250) }));
    await settle();
    // Either it fit, or it was held back cleanly; it never errors or corrupts the room.
    expect(["saved", "over-budget"]).toContain(players[0].store.state.status);
    expect(room.bytes()).toBeLessThanOrEqual(ROOM_LIMIT_BYTES);
    expect(decodeCharacter(players[0].browserCopy(ids[0]).data).notes.length).toBeGreaterThan(100);
  });
});

describe("conditions", () => {
  it("a player and the GM adding different conditions at once keeps both", async () => {
    const { room, gm, players, ids } = await party(1);
    const id = ids[0];
    players[0].edit(id, (c) => ({ ...c, conditions: { ...c.conditions, bleeding: { stacks: 2, note: "" } } }));
    gm.edit(id, (c) => ({ ...c, conditions: { ...c.conditions, prone: { stacks: 1, note: "trip" } } }));
    await settle();
    expect(roomChar(room, id).conditions).toEqual({ bleeding: { stacks: 2, note: "" }, prone: { stacks: 1, note: "trip" } });
  });
});

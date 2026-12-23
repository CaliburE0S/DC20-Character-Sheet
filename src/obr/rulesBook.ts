// Full rulebook text for the 0.11 creator. The text is NOT in this repository:
// the GM loads a private text file (made from their rulebook PDF by
// scripts/build-pack-0.11.py) once, it's kept in that browser's IndexedDB, and
// players' sheets get a copy from the GM's browser over Owlbear broadcast the
// first time they open a rules text. The GM's background page answers, so the
// GM's sheet panel doesn't have to be open.
import OBR from "@owlbear-rodeo/sdk";
import { EXT_ID } from "./room";

import { decode, encode, parseBookFile, type RulesBook } from "./rulesBookCodec";
export { parseBookFile, type RulesBook };

const CHANNEL = `${EXT_ID}/rules-text`;
const DB = "io.github.calibure0s.dc20-rules";
const STORE = "books";
const CHUNK = 48_000; // under Owlbear's 64 kB broadcast limit

type Msg =
  | { t: "req"; book: string }
  | { t: "part"; book: string; id: string; i: number; n: number; d: string };

// ---------------------------------------------------------------- IndexedDB

function db(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function idb<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const d = await db();
  return new Promise((res, rej) => {
    const r = fn(d.transaction(STORE, mode).objectStore(STORE));
    r.onsuccess = () => res(r.result as T);
    r.onerror = () => rej(r.error);
  });
}

const memory = new Map<string, RulesBook>();
const listeners = new Set<() => void>();
export function onBookChange(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export async function getBook(book: string): Promise<RulesBook | null> {
  if (memory.has(book)) return memory.get(book)!;
  try {
    const b = await idb<RulesBook | undefined>("readonly", (s) => s.get(book));
    if (b) { memory.set(book, b); return b; }
  } catch { /* fall through */ }
  return fromSite(book);
}

/**
 * The owner can also put the file on the site itself, as
 * public/rules/rules-text.json in the repository (their choice to publish it).
 * Checked once per page; used when its book matches.
 */
export const SITE_FILE = "rules/rules-text.json";
let siteTried: Promise<RulesBook | null> | null = null;
let siteAt = 0;
function fromSite(book: string): Promise<RulesBook | null> {
  // A miss is tried again after 30 s (the file may have just been added).
  if (!siteTried || Date.now() - siteAt > 30_000) {
    siteAt = Date.now();
    siteTried = fetch(new URL(SITE_FILE, document.baseURI).href, { cache: "no-cache" })
      .then((r) => (r.ok ? r.text() : null))
      .then((t) => (t ? parseBookFile(t) : null))
      .catch(() => null);
  }
  return siteTried.then((b) => {
    if (!b || b.book !== book) return null;
    memory.set(book, b);
    return b;
  });
}

async function saveBook(b: RulesBook) {
  memory.set(b.book, b);
  try { await idb("readwrite", (s) => s.put(b, b.book)); } catch { /* kept in memory for this session */ }
  for (const l of listeners) l();
}

export async function removeBook(book: string) {
  memory.delete(book);
  try { await idb("readwrite", (s) => s.delete(book)); } catch { /* nothing stored */ }
  for (const l of listeners) l();
}

/** GM: load the file into this browser and send it to everyone in the room. */
export async function loadBookFile(json: string): Promise<RulesBook> {
  const b = parseBookFile(json);
  await saveBook(b);
  void sendBook(b.book).catch(() => {});
  return b;
}

// ---------------------------------------------------------------- sharing over Owlbear

let lastSent = 0;
/** Send the whole book to everyone (chunked). */
export async function sendBook(book: string) {
  const b = await getBook(book);
  if (!b || !OBR.isAvailable) return;
  lastSent = Date.now();
  const data = encode(b);
  const n = Math.ceil(data.length / CHUNK);
  const id = Math.random().toString(36).slice(2);
  for (let i = 0; i < n; i++) {
    const msg: Msg = { t: "part", book, id, i, n, d: data.slice(i * CHUNK, (i + 1) * CHUNK) };
    await OBR.broadcast.sendMessage(CHANNEL, msg, { destination: "REMOTE" });
  }
}

const parts = new Map<string, string[]>();
const requested = new Map<string, number>();

/** Ask the GM's browser for a book we don't have (at most every 20 s). */
export async function requestBook(book: string) {
  const at = requested.get(book) ?? 0;
  if (Date.now() - at < 20_000) return;
  requested.set(book, Date.now());
  await OBR.broadcast.sendMessage(CHANNEL, { t: "req", book } satisfies Msg, { destination: "REMOTE" });
}

/**
 * Listen for books sent by the GM and, when `answer` is set (the GM's
 * background page), answer players' requests.
 */
export function listenForBooks(answer: boolean): () => void {
  return OBR.broadcast.onMessage(CHANNEL, async (e) => {
    const m = e.data as Msg;
    if (!m || typeof m !== "object") return;
    if (m.t === "req" && answer && typeof m.book === "string") {
      if (Date.now() - lastSent < 10_000) return; // just sent it
      if (await getBook(m.book)) await sendBook(m.book);
    } else if (m.t === "part" && typeof m.d === "string" && m.n > 0 && m.n < 100) {
      const got = parts.get(m.id) ?? new Array<string>(m.n);
      got[m.i] = m.d;
      parts.set(m.id, got);
      if (got.filter((x) => typeof x === "string").length === m.n) {
        parts.delete(m.id);
        try {
          const b = decode(got.join(""));
          if (b.book === m.book) await saveBook(b);
        } catch { /* bad copy: a later request gets a new one */ }
      }
    }
  });
}

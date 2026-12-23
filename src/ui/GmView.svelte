<script lang="ts">
  import type { CharacterStore, StoreState } from "../storage/store";
  import { decodeCharacter, type StoredRecord } from "../storage/record";
  import { download, fromExportFile, toExportFile } from "../storage/files";
  import { ROOM_LIMIT_BYTES, recordBytes, roomLevel } from "../obr/room";
  import { computeSheet, RULESETS, selectableRulesets, switchRuleset } from "../engine";
  import { createCharacter } from "../engine/character";
  import { setSettings, type RoomSettings } from "../obr/settings";
  import { loadNpcs, saveNpc } from "../storage/npcs";
  import type { Me } from "../storage/store";
  import { getBook, loadBookFile, onBookChange, removeBook, sendBook } from "../obr/rulesBook";
  import { dc20_0_11 } from "../engine/rulesets/dc20-0.11";

  let { store, data, onopen, roomId, me, settings, npcTick, onopennpc, onnpcchange }: {
    store: CharacterStore;
    data: StoreState;
    onopen: (id: string) => void;
    roomId: string;
    me: Me;
    settings: RoomSettings;
    npcTick: number;
    onopennpc: (id: string) => void;
    onnpcchange: () => void;
  } = $props();

  const npcs = $derived.by(() => (void npcTick, Object.values(loadNpcs(roomId))));
  function newNpc() {
    const c = createCharacter("npc");
    saveNpc(roomId, c, me);
    onnpcchange();
    onopennpc(c.id);
  }
  async function toggle(key: keyof RoomSettings) {
    try { await setSettings({ ...settings, [key]: !settings[key] }); } catch (e) { importMsg = String(e); }
  }

  // Switch every party sheet to one rules version (reversible: nothing is deleted).
  // Rules text file (made from the GM's rulebook; kept in this browser, shared to players over Owlbear).
  const BOOK = dc20_0_11.pack!.source.book!;
  let bookCount = $state<number | null>(null);
  let bookMsg = $state("");
  const refreshBook = () => getBook(BOOK).then((b) => (bookCount = b ? Object.keys(b.text).length : 0));
  $effect(() => { void refreshBook(); return onBookChange(() => void refreshBook()); });
  async function pickBook(e: Event & { currentTarget: HTMLInputElement }) {
    const f = e.currentTarget.files?.[0];
    e.currentTarget.value = "";
    if (!f) return;
    try {
      const b = await loadBookFile(await f.text());
      bookMsg = b.book === BOOK ? `Loaded ${Object.keys(b.text).length} entries and sent them to everyone in the room.` : `Loaded, but this file is for "${b.book}", not "${BOOK}".`;
    } catch (err) { bookMsg = String((err as Error).message ?? err); }
  }
  let bulkTo = $state("");
  let bulkConfirm = $state(false);
  function switchAll() {
    let n = 0;
    for (const p of party) {
      if (p.c.ruleset === bulkTo) continue;
      store.save(switchRuleset(p.c, bulkTo));
      n++;
    }
    importMsg = `Switched ${n} sheet(s) to ${RULESETS[bulkTo]?.label}.`;
    bulkConfirm = false;
  }

  const pct = $derived(Math.round((data.roomBytes / ROOM_LIMIT_BYTES) * 100));

  // Party summary: live numbers for every player character in the room.
  const party = $derived(
    Object.values(data.records)
      .map((r) => {
        try {
          const c = decodeCharacter(r.data);
          const sheet = computeSheet(c);
          return { r, c, v: sheet.values, rs: sheet.ruleset, bytes: recordBytes(r) };
        } catch {
          return null;
        }
      })
      .filter((x) => !!x)
      .sort((a, b) => a.r.ownerName.localeCompare(b.r.ownerName)),
  );

  // Re-read the browser backups whenever room data changes.
  const latest = $derived.by(() => (void data.records, store.gmLatest()));
  const snapshots = $derived.by(() => (void data.records, store.gmSnapshots()));
  const conflicts = $derived.by(() => (void data.records, store.conflictLog()));
  const missing = $derived(Object.values(latest).filter((r) => !data.records[r.id]));

  function name(r: StoredRecord) {
    try { return decodeCharacter(r.data).name; } catch { return "(unreadable)"; }
  }
  const stamp = () => new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
  const ago = (t: number) => {
    const m = Math.round((Date.now() - t) / 60000);
    return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : new Date(t).toLocaleDateString();
  };
  let fileInput: HTMLInputElement | undefined = $state();
  let importMsg = $state("");
  // Restores every character in a backup file (keeps each original owner).
  async function restoreFile(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const f = input.files?.[0];
    input.value = "";
    if (!f) return;
    try {
      const recs = fromExportFile(await f.text());
      let n = 0;
      for (const r of recs) {
        const c = store.decode(r);
        // NPCs go back into the GM's private storage, never into the room.
        if (c?.kind === "npc") { saveNpc(roomId, c, me); n++; }
        else store.restore(r);
      }
      if (n) onnpcchange();
      importMsg = `Restored ${recs.length} character(s)${n ? `, including ${n} NPC(s)` : ""}.`;
    } catch (err) {
      importMsg = `Restore failed: ${(err as Error).message}`;
    }
  }
  function backupAll() {
    const merged: Record<string, StoredRecord> = { ...latest, ...data.records, ...loadNpcs(roomId) };
    download(`dc20-party-backup-${stamp()}.json`, toExportFile(Object.values(merged)));
  }
</script>

<section>
  {#if roomLevel(data.roomBytes) !== "ok"}
    <p class="banner" class:danger={roomLevel(data.roomBytes) === "danger"}>
      Owlbear room storage is {pct}% full ({(data.roomBytes / 1024).toFixed(1)} of 16 kB, shared with other extensions).
      {roomLevel(data.roomBytes) === "danger" ? "New edits may only save in browsers. Back up now and trim long notes or feature text." : "Keep an eye on long notes and feature text."}
      See Room storage below for each sheet's size.
    </p>
  {/if}
  <h2>Party</h2>
  {#if party.length}
    <table>
      <thead><tr><th>Character</th><th>HP</th><th>PD</th><th>AD</th><th>SP</th><th>MP</th><th>Grit</th><th>Rules</th></tr></thead>
      <tbody>
        {#each party as p (p.r.id)}
          <tr onclick={() => onopen(p.r.id)} title="Open sheet">
            <td><b>{p.c.name}</b><br /><span class="muted small">{p.r.ownerName || "unknown"} · {ago(p.r.updatedAt)}</span>{#if Object.keys(p.c.conditions).length}<br /><span class="cond small" title={Object.keys(p.c.conditions).map((k) => { const d = p.rs.conditions.find((x) => x.key === k); return d?.summary ? `${d.label}: ${d.summary}` : ""; }).filter(Boolean).join("\n")}>{Object.entries(p.c.conditions).map(([k, c]) => (k.startsWith("custom:") ? k.slice(7) : (p.rs.conditions.find((x) => x.key === k)?.label ?? k)) + (c.stacks > 1 ? ` ${c.stacks}` : "")).join(", ")}</span>{/if}</td>
            <td class:low={p.c.resources.hp <= p.v["hp.bloodied"]}>{p.c.resources.hp}{p.c.resources.tempHp ? `+${p.c.resources.tempHp}` : ""}/{p.v["hp.max"]}</td>
            <td>{p.v.pd}</td>
            <td>{p.v.ad}</td>
            <td>{p.c.resources.sp}/{p.v["sp.max"]}</td>
            <td>{p.c.resources.mp}/{p.v["mp.max"]}</td>
            <td>{p.v["grit.max"] === undefined ? "–" : `${p.c.resources.grit}/${p.v["grit.max"]}`}</td>
            <td class="small">{p.rs.id.replace("dc20-", "")}{p.rs.preview ? " draft" : ""}</td>
          </tr>
        {/each}
      </tbody>
    </table>
    <p class="muted small">Click a row to open that sheet. Sheets open read-only; press Edit to change one.</p>
  {:else}
    <p class="muted">No characters in this room yet.</p>
  {/if}

  {#if settings.npcs}
    <h2>NPCs <span class="muted small">(private: stored only in this browser and your backups)</span></h2>
    {#each npcs as r (r.id)}
      <div class="line row">
        <span class="grow">{name(r)}</span>
        <button onclick={() => onopennpc(r.id)}>Open</button>
      </div>
    {/each}
    <button onclick={newNpc}>+ New NPC</button>
  {/if}

  <h2>Backups</h2>
  <div class="row">
    <button class="primary" onclick={backupAll}>Back up everything</button>
    <button onclick={() => fileInput?.click()}>Restore from backup file</button>
  </div>
  {#if importMsg}<p class="muted">{importMsg}</p>{/if}
  <input type="file" accept="application/json,.json" hidden bind:this={fileInput} onchange={restoreFile} />

  {#if missing.length}
    <h2>In your backup but not in the room</h2>
    {#each missing as r (r.id)}
      <div class="line row">
        <span class="grow">{name(r)} <span class="muted">· {r.ownerName}</span></span>
        <button onclick={() => store.restore(r)}>Restore to room</button>
      </div>
    {/each}
  {/if}

  <details>
    <summary>Automatic backups in this browser ({snapshots.length})</summary>
    {#each [...snapshots].reverse() as s (s.takenAt)}
      <div class="line row">
        <span class="grow">{new Date(s.takenAt).toLocaleString()} <span class="muted">· {Object.keys(s.records).length} characters</span></span>
        <button onclick={() => download(`dc20-snapshot-${s.takenAt}.json`, toExportFile(Object.values(s.records)))}>Download</button>
      </div>
    {:else}
      <p class="muted">Backups are taken automatically whenever a sheet changes while you have this open.</p>
    {/each}
  </details>

  <details>
    <summary>Room storage: {(data.roomBytes / 1024).toFixed(1)} kB of 16 kB ({pct}%)</summary>
    <div class="meter"><div class="fill" class:warn={pct >= 70} class:bad={pct >= 90} style:width="{Math.min(pct, 100)}%"></div></div>
    <p class="muted small">Shared with every extension in the room.</p>
    <p class="muted small">Each sheet's share: {(data.budget / 1024).toFixed(1)} kB (room space left by other extensions, split between {Math.max(settings.partySize, party.length)} sheets).</p>
    {#each party as p (p.r.id)}
      <div class="small" class:muted={p.bytes <= data.budget} class:over={p.bytes > data.budget}>{p.c.name}: {(p.bytes / 1024).toFixed(1)} kB{p.bytes > data.budget ? " (over its share)" : ""}</div>
    {/each}
    {#each Object.keys(data.overBudget) as id}
      <div class="small over">A recent edit to {data.records[id] ? name(data.records[id]) : "a sheet"} is too big for its share and is waiting in your browser.</div>
    {/each}
    <label class="opt">Sheets sharing the room
      <input type="number" min="1" max="12" style="width: 60px" value={settings.partySize}
        onchange={async (e) => { const n = Math.trunc(Number(e.currentTarget.value)); if (n >= 1 && n <= 12) { try { await setSettings({ ...settings, partySize: n }); } catch (err) { importMsg = String(err); } } else e.currentTarget.value = String(settings.partySize); }} />
    </label>
    <p class="muted small">Set this to the number of players plus you if you have a sheet. Fewer sheets means a bigger share each.</p>
  </details>

  <details>
    <summary>Rules text {bookCount ? `(loaded, ${bookCount} entries)` : "(not loaded)"}</summary>
    <p class="muted small">The full text of traits, features, talents, maneuvers and spells for the 0.11 creator comes from a rules text file made from your rulebook. Load it once here: it stays in this browser, and players' sheets get a copy from you the first time they open a text while you're in the room. (If the file is on the site as rules/rules-text.json, every sheet uses that and you don't need to load anything.)</p>
    <div class="row opt">
      <label class="btn">Load rules text file <input type="file" accept=".json,application/json" hidden onchange={pickBook} /></label>
      {#if bookCount}
        <button onclick={() => sendBook(BOOK).then(() => (bookMsg = "Sent to everyone in the room."), (e) => (bookMsg = String(e)))}>Send to players now</button>
        <button onclick={() => removeBook(BOOK).then(() => (bookMsg = "Removed from this browser."))}>Remove</button>
      {/if}
    </div>
    {#if bookMsg}<p class="small">{bookMsg}</p>{/if}
  </details>

  <details>
    <summary>Optional features</summary>
    <label class="opt"><input type="checkbox" checked={settings.npcs} onchange={() => toggle("npcs")} /> NPC sheets (GM only, kept private in your browser)</label>
    <label class="opt"><input type="checkbox" checked={settings.tokens} onchange={() => toggle("tokens")} /> Token links (right-click a token to link or open a sheet)</label>
    <label class="opt"><input type="checkbox" checked={settings.previewRules} onchange={() => toggle("previewRules")} /> Preview rules (DC20 0.11 draft; players can switch their sheet at the bottom of it)</label>
    {#if party.length}
      <div class="row opt">
        Switch every party sheet to
        <select bind:value={bulkTo}>
          <option value="">choose rules…</option>
          {#each selectableRulesets(settings.previewRules) as r}<option value={r.id}>{r.label}</option>{/each}
        </select>
        {#if bulkTo && !bulkConfirm}<button onclick={() => (bulkConfirm = true)}>Switch all</button>{/if}
        {#if bulkTo && bulkConfirm}<button class="primary" onclick={switchAll}>Confirm: switch {party.filter((p) => p.c.ruleset !== bulkTo).length} sheet(s)</button><button onclick={() => (bulkConfirm = false)}>Cancel</button>{/if}
      </div>
      <p class="muted small">Switching keeps all data. Anything the new rules don't use stays saved and returns if you switch back. Take a backup first anyway.</p>
    {/if}
  </details>

  {#if conflicts.length}
    <details>
      <summary>Merged edits ({conflicts.length})</summary>
      <p class="muted small">When two people changed the same field at the same moment, the later save was kept. The other value is listed here.</p>
      {#each [...conflicts].reverse() as c}
        <div class="small line">{new Date(c.at).toLocaleString()} · <b>{c.path}</b>: kept {JSON.stringify(c.kept)}, replaced {JSON.stringify(c.discarded)}</div>
      {/each}
    </details>
  {/if}
</section>

<style>
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th { text-align: left; color: var(--muted); font-weight: 500; font-size: 11px; padding: 4px; }
  td { padding: 6px 4px; border-top: 1px solid var(--line); vertical-align: top; }
  tbody tr { cursor: pointer; }
  tbody tr:hover { background: var(--panel); }
  td.low { color: var(--bad); }
  details { margin-top: 14px; }
  .btn { display: inline-block; border: 1px solid var(--line); border-radius: 6px; padding: 4px 10px; cursor: pointer; background: var(--panel); }
  .btn:hover { border-color: var(--accent); }
  summary { cursor: pointer; color: var(--muted); }
  .meter { height: 10px; background: #171a26; border: 1px solid var(--line); border-radius: 6px; overflow: hidden; margin: 6px 0; }
  .fill { height: 100%; background: var(--good); }
  .fill.warn { background: var(--warn); }
  .fill.bad { background: var(--bad); }
  .banner { background: color-mix(in srgb, var(--warn) 18%, transparent); border: 1px solid var(--warn); border-radius: 6px; padding: 8px; font-size: 13px; }
  .banner.danger { background: color-mix(in srgb, var(--bad) 18%, transparent); border-color: var(--bad); }
  .line { padding: 6px 0; border-bottom: 1px solid var(--line); }
  .grow { flex: 1; }
  .small { font-size: 11px; }
  .opt { display: flex; gap: 6px; align-items: center; margin: 6px 0; font-size: 13px; }
  .opt input { width: auto; }
  .over { color: var(--bad); }
  .cond { color: var(--warn); }
</style>

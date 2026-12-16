<script lang="ts">
  import type { CharacterStore, StoreState } from "../storage/store";
  import { decodeCharacter, type StoredRecord } from "../storage/record";
  import { download, fromExportFile, toExportFile } from "../storage/files";
  import { ROOM_LIMIT_BYTES } from "../obr/room";
  import { computeSheet } from "../engine";

  let { store, data, onopen }: {
    store: CharacterStore;
    data: StoreState;
    onopen: (id: string) => void;
  } = $props();

  const pct = $derived(Math.round((data.roomBytes / ROOM_LIMIT_BYTES) * 100));

  // Party summary: live numbers for every player character in the room.
  const party = $derived(
    Object.values(data.records)
      .map((r) => {
        try {
          const c = decodeCharacter(r.data);
          return { r, c, v: computeSheet(c).values, bytes: JSON.stringify(r).length };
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
      for (const r of recs) store.restore(r);
      importMsg = `Restored ${recs.length} character(s).`;
    } catch (err) {
      importMsg = `Restore failed: ${(err as Error).message}`;
    }
  }
  function backupAll() {
    const merged: Record<string, StoredRecord> = { ...latest, ...data.records };
    download(`dc20-party-backup-${stamp()}.json`, toExportFile(Object.values(merged)));
  }
</script>

<section>
  <h2>Party</h2>
  {#if party.length}
    <table>
      <thead><tr><th>Character</th><th>HP</th><th>PD</th><th>AD</th><th>SP</th><th>MP</th><th>Grit</th></tr></thead>
      <tbody>
        {#each party as p (p.r.id)}
          <tr onclick={() => onopen(p.r.id)} title="Open sheet">
            <td><b>{p.c.name}</b><br /><span class="muted small">{p.r.ownerName || "unknown"} · {ago(p.r.updatedAt)}</span></td>
            <td class:low={p.c.resources.hp <= p.v["hp.bloodied"]}>{p.c.resources.hp}{p.c.resources.tempHp ? `+${p.c.resources.tempHp}` : ""}/{p.v["hp.max"]}</td>
            <td>{p.v.pd}</td>
            <td>{p.v.ad}</td>
            <td>{p.c.resources.sp}/{p.v["sp.max"]}</td>
            <td>{p.c.resources.mp}/{p.v["mp.max"]}</td>
            <td>{p.c.resources.grit}/{p.v["grit.max"]}</td>
          </tr>
        {/each}
      </tbody>
    </table>
    <p class="muted small">Click a row to open that sheet. Sheets open read-only; press Edit to change one.</p>
  {:else}
    <p class="muted">No characters in this room yet.</p>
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
    {#each party as p (p.r.id)}<div class="muted small">{p.c.name}: {(p.bytes / 1024).toFixed(1)} kB</div>{/each}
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
  summary { cursor: pointer; color: var(--muted); }
  .meter { height: 10px; background: #171a26; border: 1px solid var(--line); border-radius: 6px; overflow: hidden; margin: 6px 0; }
  .fill { height: 100%; background: var(--good); }
  .fill.warn { background: var(--warn); }
  .fill.bad { background: var(--bad); }
  .line { padding: 6px 0; border-bottom: 1px solid var(--line); }
  .grow { flex: 1; }
  .small { font-size: 11px; }
</style>

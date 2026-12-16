<script lang="ts">
  import type { CharacterStore, StoreState } from "../storage/store";
  import { decodeCharacter, type StoredRecord } from "../storage/record";
  import { download, fromExportFile, toExportFile } from "../storage/files";
  import { ROOM_LIMIT_BYTES } from "../obr/room";

  let { store, data, onopen }: {
    store: CharacterStore;
    data: StoreState;
    onopen: (id: string) => void;
  } = $props();

  const pct = $derived(Math.round((data.roomBytes / ROOM_LIMIT_BYTES) * 100));
  const all = $derived(Object.values(data.records).sort((a, b) => a.ownerName.localeCompare(b.ownerName)));
  // Characters the GM has backed up that are no longer in the room.
  // Re-read the browser backups whenever room data changes.
  const latest = $derived.by(() => (void data.records, store.gmLatest()));
  const snapshots = $derived.by(() => (void data.records, store.gmSnapshots()));
  const missing = $derived(Object.values(latest).filter((r) => !data.records[r.id]));

  function name(r: StoredRecord) {
    try { return decodeCharacter(r.data).name; } catch { return "(unreadable)"; }
  }
  const stamp = () => new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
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
  <h2>Owlbear room storage</h2>
  <div class="meter"><div class="fill" class:warn={pct >= 70} class:bad={pct >= 90} style:width="{Math.min(pct, 100)}%"></div></div>
  <p class="muted">{(data.roomBytes / 1024).toFixed(1)} kB of 16 kB used ({pct}%). This limit is shared with every extension in the room.</p>

  <div class="row">
    <button class="primary" onclick={backupAll}>Back up everything</button>
    <button onclick={() => fileInput?.click()}>Restore from backup file</button>
  </div>
  {#if importMsg}<p class="muted">{importMsg}</p>{/if}
  <input type="file" accept="application/json,.json" hidden bind:this={fileInput} onchange={restoreFile} />

  <h2>Party</h2>
  {#each all as r (r.id)}
    <div class="char row">
      <span class="grow">{name(r)} <span class="muted">· {r.ownerName || "unknown player"}</span></span>
      <span class="muted small">saved {new Date(r.updatedAt).toLocaleString()}</span>
      <button onclick={() => onopen(r.id)}>Open</button>
    </div>
  {:else}
    <p class="muted">No characters in this room yet.</p>
  {/each}

  {#if missing.length}
    <h2>In your backup but not in the room</h2>
    {#each missing as r (r.id)}
      <div class="char row">
        <span class="grow">{name(r)} <span class="muted">· {r.ownerName}</span></span>
        <button onclick={() => store.restore(r)}>Restore to room</button>
      </div>
    {/each}
  {/if}

  <h2>Automatic backups in this browser</h2>
  {#each [...snapshots].reverse() as s (s.takenAt)}
    <div class="char row">
      <span class="grow">{new Date(s.takenAt).toLocaleString()} <span class="muted">· {Object.keys(s.records).length} characters</span></span>
      <button onclick={() => download(`dc20-snapshot-${s.takenAt}.json`, toExportFile(Object.values(s.records)))}>Download</button>
    </div>
  {:else}
    <p class="muted">Backups are taken automatically whenever a sheet changes while you're in the room.</p>
  {/each}
</section>

<style>
  .meter { height: 10px; background: #171a26; border: 1px solid var(--line); border-radius: 6px; overflow: hidden; }
  .fill { height: 100%; background: var(--good); }
  .fill.warn { background: var(--warn); }
  .fill.bad { background: var(--bad); }
  .char { padding: 6px 0; border-bottom: 1px solid var(--line); }
  .grow { flex: 1; }
  .small { font-size: 11px; }
</style>

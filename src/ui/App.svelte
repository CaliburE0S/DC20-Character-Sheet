<script lang="ts">
  import { onDestroy } from "svelte";
  import { getContext, type Context } from "../obr/context";
  import { CharacterStore, type StoreState } from "../storage/store";
  import { createCharacter, type Character } from "../engine/character";
  import { download, fromExportFile, safeFileName, toExportFile } from "../storage/files";
  import Sheet from "./Sheet.svelte";
  import GmView from "./GmView.svelte";

  let ctx = $state<Context | null>(null);
  let store = $state<CharacterStore | null>(null);
  let st = $state<StoreState | null>(null);
  let selectedId = $state<string | null>(null);
  let tab = $state<"sheet" | "gm">("sheet");
  let confirmDelete = $state(false);
  let error = $state("");
  let fileInput: HTMLInputElement | undefined = $state();

  let unsub: (() => void) | undefined;
  getContext()
    .then(async (c) => {
      ctx = c;
      const s = new CharacterStore(c.roomId, c.me, c.room);
      unsub = s.subscribe((v) => (st = v));
      await s.init();
      store = s;
      selectedId = mine()[0]?.id ?? null;
      // Don't lose a pending room save if the panel is closed.
      window.addEventListener("pagehide", () => void s.flush());
      document.addEventListener("visibilitychange", () => { if (document.hidden) void s.flush(); });
    })
    .catch((e) => (error = String(e?.message ?? e)));
  onDestroy(() => { unsub?.(); store?.dispose(); });

  function mine() {
    if (!st || !ctx) return [];
    return Object.values(st.records).filter((r) => r.ownerId === ctx!.me.id);
  }
  const myRecords = $derived(st && ctx ? Object.values(st.records).filter((r) => r.ownerId === ctx!.me.id) : []);
  const selected: Character | null = $derived(st && store && selectedId ? store.character(selectedId) : null);
  const selectedRec = $derived(st && selectedId ? st.records[selectedId] : undefined);
  const editable = $derived(!!(store && selectedId && st && store.canEdit(selectedId)));

  function nameOf(id: string) {
    return store?.character(id)?.name ?? "?";
  }
  function newCharacter() {
    if (!store) return;
    const c = createCharacter("pc");
    store.save(c);
    selectedId = c.id;
    tab = "sheet";
  }
  function exportSelected() {
    if (selectedRec && selected) download(`${safeFileName(selected.name)}.json`, toExportFile([selectedRec]));
  }
  async function importFile(e: Event) {
    const f = (e.currentTarget as HTMLInputElement).files?.[0];
    if (!f || !store) return;
    try {
      const recs = fromExportFile(await f.text());
      for (const r of recs) store.restore(r);
      selectedId = recs[0]?.id ?? selectedId;
      tab = "sheet";
      error = "";
    } catch (err) {
      error = `Import failed: ${(err as Error).message}`;
    }
    (e.currentTarget as HTMLInputElement).value = "";
  }
  async function deleteSelected() {
    if (!store || !selectedId) return;
    await store.remove(selectedId);
    confirmDelete = false;
    selectedId = mine()[0]?.id ?? null;
  }
  const statusText: Record<string, string> = {
    saved: "Saved to room",
    saving: "Saving…",
    "local-only": "Saved in this browser",
    error: "Room save failed (browser copy kept)",
  };
</script>

<main>
  {#if error}<p class="err">{error}</p>{/if}
  {#if !store || !st || !ctx}
    <p class="muted">Loading…</p>
  {:else}
    <header class="row">
      <select bind:value={selectedId} onchange={() => { tab = "sheet"; confirmDelete = false; }}>
        {#if selectedId && !myRecords.some((r) => r.id === selectedId)}
          <option value={selectedId}>{nameOf(selectedId)} (viewing)</option>
        {/if}
        {#each myRecords as r (r.id)}<option value={r.id}>{nameOf(r.id)}</option>{/each}
        {#if !myRecords.length && !selectedId}<option value={null}>No characters yet</option>{/if}
      </select>
      <button onclick={newCharacter}>New</button>
      {#if ctx.me.isGM}
        <button class:primary={tab === "gm"} onclick={() => (tab = tab === "gm" ? "sheet" : "gm")}>GM</button>
      {/if}
    </header>
    <div class="status row">
      <span class="dot {st.status}"></span>
      <span class="muted">{statusText[st.status]}</span>
      {#if st.message}<span class="warn">{st.message}</span>{/if}
    </div>

    {#if tab === "gm" && ctx.me.isGM}
      <GmView {store} data={st} onopen={(id) => { selectedId = id; tab = "sheet"; }} />
    {:else if selected}
      <Sheet character={selected} {editable} onchange={(c) => store!.save(c)} />
      <footer class="row">
        <button onclick={exportSelected}>Export JSON</button>
        <button onclick={() => fileInput?.click()}>Import JSON</button>
        <span class="grow"></span>
        {#if editable}
          {#if confirmDelete}
            <span class="muted">Delete for good?</span>
            <button class="danger" onclick={deleteSelected}>Yes, delete</button>
            <button onclick={() => (confirmDelete = false)}>Cancel</button>
          {:else}
            <button class="danger" onclick={() => (confirmDelete = true)}>Delete</button>
          {/if}
        {/if}
      </footer>
    {:else}
      <p class="muted">Create a character with <b>New</b>, or import a JSON file.</p>
      <button onclick={() => fileInput?.click()}>Import JSON</button>
    {/if}
    <input type="file" accept="application/json,.json" hidden bind:this={fileInput} onchange={importFile} />
  {/if}
</main>

<style>
  main { padding: 12px; }
  header select { flex: 1; }
  .status { margin: 6px 0 4px; font-size: 12px; }
  .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--good); }
  .dot.saving { background: var(--warn); }
  .dot.local-only { background: var(--warn); }
  .dot.error { background: var(--bad); }
  .warn { color: var(--warn); }
  .err { color: var(--bad); }
  footer { margin-top: 16px; }
  .grow { flex: 1; }
</style>

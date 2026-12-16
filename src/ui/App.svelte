<script lang="ts">
  import { onDestroy } from "svelte";
  import { getContext, type Context } from "../obr/context";
  import { CharacterStore, type StoreState } from "../storage/store";
  import { createCharacter } from "../engine/character";
  import { decodeCharacter } from "../storage/record";
  import { download, fromExportFile, safeFileName, toExportFile } from "../storage/files";
  import Sheet from "./Sheet.svelte";
  import GmView from "./GmView.svelte";
  import RollBar from "./RollBar.svelte";
  import type { RollRequest } from "./roll";
  import { checkDice, parseFormula, roll as rollDice } from "../obr/dice";

  // One character per player. The GM also gets a Party tab to view, back up
  // and restore everyone's sheets.
  let ctx = $state<Context | null>(null);
  let store = $state<CharacterStore | null>(null);
  let st = $state<StoreState | null>(null);
  let tab = $state<"mine" | "party">("mine");
  /** Sheet the GM opened from the Party tab (null = party list). */
  let viewingId = $state<string | null>(null);
  let confirmDelete = $state(false);
  /** GM must press Edit before changing another player's sheet. */
  let gmEdit = $state(false);
  let showHistory = $state(false);
  let error = $state("");
  let fileInput: HTMLInputElement | undefined = $state();

  /** My character: if older tests left several, use the most recently saved one. */
  const myId = $derived.by(() => {
    if (!st || !ctx) return null;
    const mine = Object.values(st.records).filter((r) => r.ownerId === ctx!.me.id);
    mine.sort((a, b) => b.updatedAt - a.updatedAt);
    return mine[0]?.id ?? null;
  });

  let unsub: (() => void) | undefined;
  getContext()
    .then(async (c) => {
      ctx = c;
      const s = new CharacterStore(c.roomId, c.me, c.room);
      unsub = s.subscribe((v) => (st = v));
      await s.init();
      store = s;
      // First time in this room: create the player's character automatically.
      if (!Object.values(s.state.records).some((r) => r.ownerId === c.me.id)) {
        s.save({ ...createCharacter("pc"), name: c.me.isGM ? "GM character" : c.me.name });
      }
      // Don't lose a pending room save if the panel is closed.
      window.addEventListener("pagehide", () => void s.flush());
      document.addEventListener("visibilitychange", () => { if (document.hidden) void s.flush(); });
    })
    .catch((e) => (error = String(e?.message ?? e)));
  onDestroy(() => { unsub?.(); store?.dispose(); });

  const shownId = $derived(tab === "mine" ? myId : viewingId);
  const shown = $derived(st && store && shownId ? store.character(shownId) : null);
  const editable = $derived(!!(store && shownId && st && store.canEdit(shownId)) && (tab === "mine" || gmEdit));
  const history = $derived(store && viewingId && showHistory ? (void st?.records, store.history(viewingId)) : []);
  function closeViewed() { viewingId = null; confirmDelete = false; gmEdit = false; showHistory = false; }

  function exportShown() {
    const rec = shownId && st ? st.records[shownId] : undefined;
    if (rec && shown) download(`${safeFileName(shown.name)}.json`, toExportFile([rec]));
  }

  // Importing on a sheet replaces that sheet's contents (it never adds a
  // second character). The previous version stays in the GM's backups.
  async function importIntoShown(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const f = input.files?.[0];
    input.value = "";
    if (!f || !store || !shownId) return;
    try {
      const recs = fromExportFile(await f.text());
      if (!recs.length) throw new Error("The file has no characters.");
      store.save({ ...decodeCharacter(recs[0].data), id: shownId });
      error = "";
    } catch (err) {
      error = `Import failed: ${(err as Error).message}`;
    }
  }

  async function deleteViewed() {
    if (!store || !viewingId) return;
    await store.remove(viewingId);
    confirmDelete = false;
    viewingId = null;
  }

  // Rolling: the sheet asks the patched Dice extension to throw real dice.
  // If it isn't running, we only show what to roll (no dice are faked).
  let edge = $state(0);
  let hiddenRoll = $state(false);
  let lastRoll = $state<{ label: string; text: string; ok: boolean } | null>(null);
  const sgn = (n: number) => (n >= 0 ? `+${n}` : `${n}`);
  async function onroll(r: RollRequest) {
    const label = r.label.replace(/^.*?: /, "");
    let req;
    let manual: string;
    if (r.kind === "check") {
      const n = 1 + Math.abs(edge);
      manual = `${n > 1 ? `${n}d20 keep ${edge > 0 ? "highest" : "lowest"}` : "d20"} ${sgn(r.modifier)}`;
      req = checkDice(r.modifier, edge);
      edge = 0;
    } else {
      manual = r.formula;
      req = parseFormula(r.formula);
      if (!req) { lastRoll = { label, text: `Roll ${manual}`, ok: false }; return; }
    }
    lastRoll = { label, text: "rolling…", ok: true };
    const res = await rollDice(req, hiddenRoll);
    lastRoll = res.ok
      ? { label, text: String(res.total), ok: true }
      : { label, text: res.reason === "no-dice" ? `Roll ${manual} (DC20 Dice not running)` : `Roll ${manual} (${res.message})`, ok: false };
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
    {#if ctx.me.isGM}
      <nav class="tabs">
        <button class:active={tab === "mine"} onclick={() => { tab = "mine"; confirmDelete = false; }}>My sheet</button>
        <button class:active={tab === "party"} onclick={() => { tab = "party"; closeViewed(); }}>Party</button>
      </nav>
    {/if}
    <div class="status row">
      <span class="dot {st.status}"></span>
      <span class="muted">{statusText[st.status]}</span>
      {#if st.message}<span class="warn">{st.message}</span>{/if}
    </div>

    {#if tab === "party" && !viewingId}
      <GmView {store} data={st} onopen={(id) => { closeViewed(); viewingId = id; }} />
    {:else if shown}
      {#if tab === "party"}
        <div class="row back">
          <button onclick={closeViewed}>← Back to party</button>
          <span class="grow"></span>
          <button class:primary={gmEdit} onclick={() => (gmEdit = !gmEdit)}>{gmEdit ? "Editing" : "Edit"}</button>
          <button onclick={() => (showHistory = !showHistory)}>History</button>
          {#if confirmDelete}
            <span class="muted">Delete this character?</span>
            <button class="danger" onclick={deleteViewed}>Yes, delete</button>
            <button onclick={() => (confirmDelete = false)}>Cancel</button>
          {:else}
            <button class="danger" onclick={() => (confirmDelete = true)}>Delete</button>
          {/if}
        </div>
      {/if}
      {#if tab === "party" && showHistory}
        <div class="history">
          {#each history as h (h.rev + ":" + h.updatedAt)}
            <div class="row hline">
              <span class="grow">Version {h.rev} · {new Date(h.updatedAt).toLocaleString()}</span>
              <button onclick={() => { store!.restore(h); showHistory = false; }}>Restore this version</button>
            </div>
          {:else}
            <p class="muted">No earlier versions in this browser's backups yet.</p>
          {/each}
        </div>
      {/if}
      {#if tab === "mine"}<RollBar bind:edge bind:hidden={hiddenRoll} last={lastRoll} />{/if}
      <Sheet character={shown} {editable} onchange={(c) => store!.save(c)} onroll={tab === "mine" ? onroll : undefined} />
      <footer class="row">
        <button onclick={exportShown}>Export JSON</button>
        {#if editable}<button onclick={() => fileInput?.click()}>Import JSON</button>{/if}
      </footer>
    {:else if shownId}
      <p class="warn">This sheet was saved by a newer version of the extension. Reload the extension in Owlbear to open it. Nothing has been changed.</p>
    {:else}
      <p class="muted">Loading sheet…</p>
    {/if}
    <input type="file" accept="application/json,.json" hidden bind:this={fileInput} onchange={importIntoShown} />
  {/if}
</main>

<style>
  main { padding: 12px; }
  .tabs { display: flex; gap: 6px; margin-bottom: 6px; }
  .tabs button { flex: 1; }
  .tabs button.active { background: var(--accent); color: #1b1530; border-color: var(--accent); }
  .back { margin-bottom: 8px; }
  .history { background: var(--panel); border: 1px solid var(--line); border-radius: 8px; padding: 8px; margin-bottom: 10px; max-height: 220px; overflow: auto; }
  .hline { padding: 4px 0; font-size: 12px; }
  .status { margin: 4px 0 6px; font-size: 12px; }
  .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--good); }
  .dot.saving, .dot.local-only { background: var(--warn); }
  .dot.error { background: var(--bad); }
  .warn { color: var(--warn); }
  .err { color: var(--bad); }
  footer { margin-top: 16px; }
  .grow { flex: 1; }
</style>

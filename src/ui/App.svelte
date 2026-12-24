<script lang="ts">
  import { onDestroy } from "svelte";
  import { getContext, type Context } from "../obr/context";
  import { listenForBooks } from "../obr/rulesBook";
  import { setInOwlbear } from "./bookState.svelte";
  import { CharacterStore, type StoreState } from "../storage/store";
  import { createCharacter } from "../engine/character";
  import { decodeCharacter } from "../storage/record";
  import { recordBytes, roomLevel } from "../obr/room";
  import { download, fromExportFile, safeFileName, toExportFile } from "../storage/files";
  import Sheet from "./Sheet.svelte";
  import GmView from "./GmView.svelte";
  import RollBar from "./RollBar.svelte";
  import type { RollRequest } from "./roll";
  import { countDice, parseFormula, prepare as prepareDice, waitForResult, type DiceCounts } from "../obr/dice";
  import { attackOutcome, getRuleset, LATEST_RULESET, selectableRulesets } from "../engine";
  import type { LastRoll } from "./RollBar.svelte";
  import { DEFAULT_SETTINGS, getSettings, onSettingsChange, type RoomSettings } from "../obr/settings";
  import { onOpenRequest, setLastOpened, takeOpenRequest, type TokenLink } from "../obr/tokens";
  import { loadNpcs, removeNpc, saveNpc } from "../storage/npcs";
  import type { Character } from "../engine/character";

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
  let settings = $state<RoomSettings>({ ...DEFAULT_SETTINGS });
  /** NPC open in the Party tab (GM only; NPCs never leave the GM's browser). */
  let viewingNpc = $state<string | null>(null);
  let npcTick = $state(0);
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
      // Optional features (off unless the GM switches them on).
      if (c.inOwlbear) {
        setInOwlbear(true, c.me.isGM);
        listenForBooks(false);
        settings = await getSettings();
        onSettingsChange((v) => { settings = v; store?.setPartySize(v.partySize); });
        store?.setPartySize(settings.partySize);
        const handle = (l: TokenLink) => {
          if (c.me.isGM) { tab = "party"; closeViewed(); if (l.kind === "npc") viewingNpc = l.id; else viewingId = l.id; }
          else if (l.kind === "pc") { tab = "mine"; }
        };
        const pending = takeOpenRequest();
        if (pending) handle(pending);
        onOpenRequest(handle);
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
  function closeViewed() { viewingId = null; viewingNpc = null; confirmDelete = false; gmEdit = false; showHistory = false; }
  const npc = $derived.by(() => {
    void npcTick;
    if (!ctx || !viewingNpc) return null;
    const r = loadNpcs(ctx.roomId)[viewingNpc];
    return r ? store?.decode(r) ?? null : null;
  });
  function saveNpcChar(c: Character) {
    if (!ctx) return;
    saveNpc(ctx.roomId, c, ctx.me);
    npcTick++;
  }
  $effect(() => {
    if (ctx?.me.isGM && (viewingId || viewingNpc)) setLastOpened(ctx.roomId, viewingNpc ? { id: viewingNpc, kind: "npc" } : { id: viewingId!, kind: "pc" });
  });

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

  // Rolling: clicking a stat opens the patched Dice extension with the dice,
  // modifier and advantage already picked; the player presses Roll there and
  // the result comes back here. If Dice isn't running, we only show what to
  // roll (no dice are faked).
  let edge = $state(0);
  let hiddenRoll = $state(false);
  let lastRoll = $state<LastRoll | null>(null);
  let currentRollId: string | null = null;
  const sgn = (n: number) => (n >= 0 ? `+${n}` : `${n}`);
  async function onroll(r: RollRequest) {
    const label = r.label.replace(/^.*?: /, "");
    let counts: DiceCounts;
    let bonus: number;
    let advantage: "ADVANTAGE" | "DISADVANTAGE" | null = null;
    let advantageLevel = 1;
    let manual: string;
    let notes: string[] = [];
    if (r.kind === "check" || r.kind === "attack") {
      // ADV and DisADV cancel out; the total stays within the Dice limit (×3).
      const total = Math.max(-3, Math.min(3, edge + (r.edge ?? 0)));
      notes = r.notes ?? [];
      const n = 1 + Math.abs(total);
      const keep = total > 0 ? "highest" : "lowest";
      manual = `${n > 1 ? `${n}d20 keep ${keep}` : "d20"} ${sgn(r.modifier)}`;
      bonus = r.modifier;
      // The Dice window keeps only the best (or worst) d20 of the group
      counts = { D20: 1 };
      advantage = total > 0 ? "ADVANTAGE" : total < 0 ? "DISADVANTAGE" : null;
      advantageLevel = Math.abs(total) || 1;
      edge = 0;
    } else {
      manual = r.formula;
      const req = parseFormula(r.formula);
      if (!req) { lastRoll = { label, text: `Roll ${manual}`, ok: false }; return; }
      counts = countDice(req);
      bonus = req.bonus ?? 0;
    }
    const id = await prepareDice(counts, bonus, advantage, advantageLevel, hiddenRoll, label);
    currentRollId = id;
    if (!id) {
      lastRoll = { label, text: `Roll ${manual} (couldn't reach the DC20 Dice extension, is it added to this room?)`, ok: false, detail: notes.length ? notes : undefined };
      return;
    }
    lastRoll = { label, text: `${manual} is set in Dice. Press Roll there.`, ok: true, detail: notes.length ? notes : undefined };
    const res = await waitForResult(id);
    if (!res || currentRollId !== id) return;
    if (r.kind === "damage") {
      lastRoll = { label, text: String(res.total), ok: true, detail: [manual] };
      return;
    }
    const natural = res.values[0];
    if (r.kind === "check") {
      const dd = r.deathSave ? getRuleset(shown?.ruleset ?? LATEST_RULESET).deathsDoor : undefined;
      lastRoll = { label, text: String(res.total), ok: true, detail: [`d20 ${natural} ${sgn(r.modifier)}`, ...(dd ? [dd.saveOutcome(res.total, natural)] : []), ...notes] };
      return;
    }
    const rules = getRuleset(shown?.ruleset ?? LATEST_RULESET).attackRules;
    const out = attackOutcome(rules, res.total, natural, r.damage, shown?.level ?? 1);
    const detail = [`d20 ${natural} ${sgn(r.modifier)}${out.crit ? ", natural 20: critical" : ""}`];
    if (out.critMiss) detail.push(rules.critMissNote ?? "Natural 1: critical miss, no damage.");
    for (const [i, t] of out.tiers.entries()) detail.push(out.crit && i === 0 ? `${t.label} (hits whatever the defense): ${t.damage} damage` : `${t.label} (defense ${t.maxDefense} or less): ${t.damage} damage`);
    if (!out.critMiss && rules.beyondBrutalEvery) detail.push(`+1 more damage for every further ${rules.beyondBrutalEvery} over.`);
    detail.push(...notes);
    lastRoll = { label, text: String(res.total), ok: true, detail };
  }

  const statusText: Record<string, string> = {
    saved: "Saved to room",
    saving: "Saving…",
    "local-only": "Saved in this browser",
    error: "Room save failed (browser copy kept)",
    "over-budget": "Saved in this browser only (sheet too big for its room share)",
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
      {#if tab === "mine" && myId && st.records[myId] && st.budget > 0}
        {@const used = recordBytes(st.records[myId])}
        {@const frac = used / st.budget}
        <span class="space" title="This sheet's share of Owlbear room storage. Long notes and feature text use the most.">
          <span class="bar"><span class="fill" class:warn={frac >= 0.85} class:bad={frac > 1} style:width="{Math.min(frac, 1) * 100}%"></span></span>
          <span class="muted small">{(used / 1024).toFixed(1)}/{(st.budget / 1024).toFixed(1)} kB</span>
        </span>
      {/if}
      {#if st.browserCopyFailed}<span class="warn">This browser couldn't store its backup copy (storage full or blocked). The room copy still saves; ask your GM to back up.</span>{/if}
      {#if roomLevel(st.roomBytes) === "danger"}<span class="warn">Room storage is almost full; tell your GM.</span>{/if}
    </div>

    {#if tab === "party" && viewingNpc}
      <div class="row back">
        <button onclick={closeViewed}>← Back to party</button>
        <span class="muted">NPC (private to you)</span>
        <span class="grow"></span>
        {#if confirmDelete}
          <button class="danger" onclick={() => { removeNpc(ctx!.roomId, viewingNpc!); npcTick++; closeViewed(); }}>Yes, delete NPC</button>
          <button onclick={() => (confirmDelete = false)}>Cancel</button>
        {:else}
          <button class="danger" onclick={() => (confirmDelete = true)}>Delete</button>
        {/if}
      </div>
      {#if npc}<Sheet character={npc} editable={true} onchange={saveNpcChar} />{/if}
    {:else if tab === "party" && !viewingId}
      <GmView {store} data={st} roomId={ctx.roomId} me={ctx.me} {settings} {npcTick}
        onopen={(id) => { closeViewed(); viewingId = id; }}
        onopennpc={(id) => { closeViewed(); viewingNpc = id; }}
        onnpcchange={() => npcTick++} />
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
      <Sheet character={shown} {editable} onchange={(c) => store!.save(c)} onroll={tab === "mine" ? onroll : undefined}
        rulesets={selectableRulesets(settings.previewRules)} />
      <footer class="row">
        <button onclick={exportShown}>Export JSON</button>
        {#if editable}<button onclick={() => fileInput?.click()}>Import JSON</button>{/if}
      </footer>
    {:else if shownId}
      <p class="warn">This sheet was saved by a newer version of the extension. Reload the extension in Owlbear to open it. Nothing has been changed.</p>
    {:else if tab === "mine"}
      <!-- No character of mine in this room (e.g. it was deleted): offer a fresh one. -->
      <div class="empty">
        <p>You don't have a character in this room.</p>
        <button class="primary" onclick={() => store!.save({ ...createCharacter("pc"), name: ctx!.me.isGM ? "GM character" : ctx!.me.name })}>Create my character</button>
        {#if ctx.me.isGM}<p class="muted small">To bring a deleted sheet back instead, look under Party > "In your backup but not in the room".</p>{/if}
      </div>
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
  .dot.error, .dot.over-budget { background: var(--bad); }
  .space { margin-left: auto; display: inline-flex; align-items: center; gap: 6px; }
  .space .bar { width: 60px; height: 6px; border-radius: 3px; background: #171a26; border: 1px solid var(--line); overflow: hidden; display: inline-block; }
  .space .fill { display: block; height: 100%; background: var(--good); }
  .space .fill.warn { background: var(--warn); }
  .space .fill.bad { background: var(--bad); }
  .small { font-size: 11px; }
  .warn { color: var(--warn); }
  .err { color: var(--bad); }
  footer { margin-top: 16px; }
  .grow { flex: 1; }
  .empty { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; margin-top: 12px; }
</style>

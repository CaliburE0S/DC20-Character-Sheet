<script lang="ts">
  import type { Breakdown } from "../engine";

  // One derived number. Click to see how it was calculated and to set or
  // clear a manual override.
  let { label, b, editable, onoverride, onroll }: {
    label: string;
    b: Breakdown | undefined;
    editable: boolean;
    onoverride: (value: number | null) => void;
    onroll?: () => void;
  } = $props();

  let open = $state(false);
  let draft = $state("");
  const fmt = (n: number) => (n > 0 ? `+${n}` : `${n}`);
</script>

{#if b}
  <div class="tile" class:overridden={b.override !== undefined} class:modded={b.parts.length > 0 || !!b.set}>
    <button class="face" onclick={() => { open = !open; draft = b.override !== undefined ? String(b.override) : ""; }}>
      <span class="val">{b.value}</span>
      <span class="lbl">{label}</span>
    </button>
    {#if onroll}<button class="roll" title="Roll {label}" onclick={onroll}>🎲</button>{/if}
    {#if open}
      <div class="pop">
        <div>Calculated: <b>{b.base}</b></div>
        {#each b.parts as p}<div>{p.label}: {fmt(p.value)}</div>{/each}
        {#if b.set}<div>{b.set.label}: set to {b.set.value}</div>{/if}
        {#if b.override !== undefined}<div class="ov">Manual override: {b.override}</div>{/if}
        {#if editable}
          <div class="row">
            <input type="number" placeholder="override" bind:value={draft} />
            <button onclick={() => { const n = Number(draft); if (draft !== "" && Number.isFinite(n)) { onoverride(Math.trunc(n)); open = false; } }}>Set</button>
            {#if b.override !== undefined}<button onclick={() => { onoverride(null); open = false; }}>Clear</button>{/if}
          </div>
        {/if}
      </div>
    {/if}
  </div>
{/if}

<style>
  .tile { position: relative; }
  .face { width: 100%; display: flex; flex-direction: column; align-items: center; padding: 6px 4px; gap: 2px; }
  .val { font-size: 18px; font-weight: 600; }
  .lbl { font-size: 11px; color: var(--muted); text-align: center; }
  .roll { position: absolute; top: 2px; right: 2px; padding: 0 3px; font-size: 11px; border: none; background: none; opacity: 0.7; }
  .roll:hover { opacity: 1; }
  .modded .val { color: var(--accent); }
  .overridden .face { border-color: var(--warn); }
  .overridden .val { color: var(--warn); }
  .pop {
    position: absolute; z-index: 5; top: 100%; left: 0; min-width: 200px; margin-top: 4px;
    background: var(--panel); border: 1px solid var(--line); border-radius: 8px; padding: 8px;
    display: flex; flex-direction: column; gap: 4px; font-size: 12px; box-shadow: 0 6px 20px #0008;
  }
  .ov { color: var(--warn); }
  .pop input { width: 90px; }
</style>

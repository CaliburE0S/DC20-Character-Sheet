<script lang="ts">
  import type { Breakdown } from "../engine";

  // One derived number. Click to see how it was calculated and to set or
  // clear a manual override.
  let { label, b, editable, onoverride, onroll, help }: {
    label: string;
    help?: string;
    b: Breakdown | undefined;
    editable: boolean;
    onoverride: (value: number | null) => void;
    onroll?: () => void;
  } = $props();

  import { openTile } from "./state/openTile.svelte";
  const me = Symbol();
  const open = $derived(openTile.current === me);
  let draft = $state("");
  let el: HTMLDivElement | undefined = $state();
  let alignRight = $state(false);
  function toggle() {
    if (open) return openTile.set(null);
    draft = b?.override !== undefined ? String(b.override) : "";
    // keep the box inside the panel: open it leftwards near the right edge
    const r = el?.getBoundingClientRect();
    alignRight = !!r && r.left + 240 > window.innerWidth;
    openTile.set(me);
  }
  const close = () => openTile.set(null);
  const fmt = (n: number) => (n > 0 ? `+${n}` : `${n}`);
</script>

{#if b}
  <div class="tile" bind:this={el} class:open class:overridden={b.override !== undefined} class:modded={b.parts.length > 0 || !!b.set}>
    <button class="face" onclick={toggle} title={help ? `${help} Click to see how it's worked out.` : undefined}>
      <span class="val">{b.value}</span>
      <span class="lbl">{label}</span>
    </button>
    {#if onroll}<button class="roll" title="Roll {label}" onclick={onroll}>🎲</button>{/if}
    {#if open}
      <div class="pop" class:right={alignRight}>
        <div class="head"><b>{label}</b><button class="x" title="Close" onclick={close}>×</button></div>
        {#if help}<div class="help">{help}</div>{/if}
        {#if b.steps?.length}
          {#if b.note}<div class="muted">{b.note[0].toUpperCase() + b.note.slice(1)}:</div>{/if}
          {#each b.steps as s, i}<div class="line"><span>{s.label}</span><span>{!b.note && i > 0 ? fmt(s.value) : s.value}</span></div>{/each}
          <div class="line sub"><span>{b.parts.length || b.set ? "Subtotal" : "Total"}</span><span>{b.base}</span></div>
        {:else}
          <div class="line sub"><span>Base</span><span>{b.base}</span></div>
        {/if}
        {#each b.parts as p}<div class="line"><span>{p.label}</span><span>{fmt(p.value)}</span></div>{/each}
        {#if b.set}<div class="line"><span>{b.set.label}: set to</span><span>{b.set.value}</span></div>{/if}
        {#if b.parts.length || b.set}<div class="line sub"><span>Total</span><span>{b.override !== undefined ? (b.set ? b.set.value : b.base + b.parts.reduce((t, p) => t + p.value, 0)) : b.value}</span></div>{/if}
        {#if b.override !== undefined}<div class="line ov"><span>Manual override</span><span>{b.override}</span></div>{/if}
        {#if editable}
          <div class="row edit">
            <input type="number" placeholder="override" bind:value={draft} onkeydown={(e) => e.key === "Escape" && close()} />
            <button onclick={() => { const n = Number(draft); if (draft !== "" && Number.isFinite(n)) { onoverride(Math.trunc(n)); close(); } }}>Set</button>
            {#if b.override !== undefined}<button onclick={() => { onoverride(null); close(); }}>Clear</button>{/if}
          </div>
          <div class="muted hint">Add lasting bonuses in Modifiers; an override replaces the result.</div>
        {/if}
      </div>
    {/if}
  </div>
{/if}

<style>
  .help { font-size: 11px; color: var(--muted); margin: 2px 0 6px; line-height: 1.35; }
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
    position: absolute; z-index: 20; top: 100%; left: 0; width: 230px; margin-top: 4px; box-sizing: border-box;
    background: var(--panel); border: 1px solid var(--line); border-radius: 8px; padding: 8px;
    display: flex; flex-direction: column; gap: 4px; font-size: 12px; box-shadow: 0 6px 20px #0008;
  }
  .pop.right { left: auto; right: 0; }
  .tile.open { z-index: 20; }
  .head { display: flex; justify-content: space-between; align-items: center; }
  .x { border: none; background: none; padding: 0 4px; font-size: 14px; }
  .line { display: flex; justify-content: space-between; gap: 8px; }
  .line.sub { border-top: 1px solid var(--line); padding-top: 3px; font-weight: 600; }
  .ov { color: var(--warn); }
  .edit { gap: 4px; margin-top: 4px; }
  .pop input { flex: 1; min-width: 0; width: auto; }
  .hint { font-size: 10px; }
</style>

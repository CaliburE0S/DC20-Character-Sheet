<script lang="ts" module>
  export interface LastRoll { label: string; text: string; ok: boolean; detail?: string[] }
</script>

<script lang="ts">
  // Advantage/disadvantage picker and the result of the last roll.
  let { edge = $bindable(0), hidden = $bindable(false), last }: {
    edge: number;
    hidden: boolean;
    last: LastRoll | null;
  } = $props();
  const OPTIONS = [
    { v: -3, t: "Dis ×3" }, { v: -2, t: "Dis ×2" }, { v: -1, t: "Dis" }, { v: 0, t: "Normal" },
    { v: 1, t: "Adv" }, { v: 2, t: "Adv ×2" }, { v: 3, t: "Adv ×3" },
  ];
</script>

<div class="bar">
  <div class="row seg">
    {#each OPTIONS as o}
      <button class:active={edge === o.v} class:adv={o.v > 0} class:dis={o.v < 0} onclick={() => (edge = o.v)}>{o.t}</button>
    {/each}
    <label class="hid" title="Only you see the result"><input type="checkbox" bind:checked={hidden} /> hidden</label>
  </div>
  {#if last}
    <div class="last" class:fail={!last.ok}><span class="muted">{last.label}</span> <b>{last.text}</b>
      {#if last.detail}{#each last.detail as d}<div class="detail">{d}</div>{/each}{/if}
    </div>
  {/if}
</div>

<style>
  .bar { position: sticky; top: 0; z-index: 4; background: var(--bg); padding: 6px 0; border-bottom: 1px solid var(--line); margin-bottom: 6px; }
  .seg { gap: 3px; flex-wrap: wrap; }
  .detail { font-size: 12px; color: var(--muted); }
  .seg button { padding: 3px 6px; font-size: 12px; }
  .seg button.active { background: var(--accent); color: #1b1530; border-color: var(--accent); }
  .seg button.adv.active { background: var(--good); border-color: var(--good); }
  .seg button.dis.active { background: var(--bad); border-color: var(--bad); }
  .hid { margin-left: auto; display: flex; align-items: center; gap: 4px; font-size: 12px; color: var(--muted); }
  .hid input { width: auto; }
  .last { margin-top: 6px; font-size: 13px; }
  .last b { font-size: 14px; color: var(--accent); }
  .last.fail b { color: var(--warn); font-size: 13px; }
</style>

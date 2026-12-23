<script lang="ts">
  // An item's name that expands to its full rules text (loaded from dc20rpg),
  // or, for a rulebook index, shows the page to read.
  import type { Pack } from "../engine/build";
  import { rulesText } from "./rulesText";
  let { pack, id, label }: { pack: Pack; id: string; label?: string } = $props();
  let open = $state(false);
  let text = $state<string | null>(null);
  let err = $state("");
  function toggle() {
    open = !open;
    if (open && text === null) rulesText(pack, id).then((t) => (text = t || "<p>(No text in the source.)</p>"), (e) => (err = String(e?.message ?? e)));
  }
</script>

{#if pack.source.book}
  <span class="name">{label ?? pack.items[id]?.n ?? id}</span>{#if pack.items[id]?.p}<span class="page" title={pack.source.book}> p. {pack.items[id].p}</span>{/if}
{:else}
<button class="link name" onclick={toggle} title="Show rules text">{label ?? pack.items[id]?.n ?? id} <span class="caret">{open ? "▾" : "▸"}</span></button>
{#if open}
  <div class="text">
    {#if err}<p class="muted">Couldn't load the text ({err}). Check your connection; it comes from the dc20rpg GitHub repository.</p>
    {:else if text === null}<p class="muted">Loading…</p>
    {:else}{@html text}{/if}
  </div>
{/if}
{/if}

<style>
  .name { text-align: left; padding: 0; border: none; background: none; color: var(--text); font-weight: 600; cursor: pointer; }
  .page { color: var(--muted); font-size: 11px; margin-left: 4px; }
  .caret { color: var(--muted); font-size: 10px; }
  .text { font-size: 12px; line-height: 1.4; margin: 4px 0 6px 8px; padding: 6px 8px; border-left: 2px solid var(--line); }
  .text :global(table) { border-collapse: collapse; font-size: 11px; }
  .text :global(td), .text :global(th) { border: 1px solid var(--line); padding: 2px 4px; }
  .text :global(p) { margin: 4px 0; }
</style>

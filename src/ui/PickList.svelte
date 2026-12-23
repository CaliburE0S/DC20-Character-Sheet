<script lang="ts">
  // Picked spells / maneuvers / talents, plus a grouped checklist to add more.
  // Only items some feature still allows are offered, unless "show all" is on.
  import { untrack } from "svelte";
  import type { Pack } from "../engine/build";
  import RulesText from "./RulesText.svelte";
  let { pack, ids, picked, allowed = null, notAllowed = [], group, noun, editable, full = false, onpick }: {
    pack: Pack;
    ids: string[];
    picked: string[];
    /** ids that can still be picked; null = all */
    allowed?: Set<string> | null;
    /** picked ids no feature allows */
    notAllowed?: string[];
    group: (id: string) => string;
    noun: string;
    editable: boolean;
    /** nothing left to pick */
    full?: boolean;
    onpick: (id: string, on: boolean) => void;
  } = $props();
  let showAll = $state(false);
  // Open at first only when nothing is picked yet; after that the player decides.
  let addOpen = $state(untrack(() => !full && picked.length === 0));
  const bad = $derived(new Set(notAllowed));
  const offer = $derived(ids.filter((id) => !picked.includes(id) && (showAll || !allowed || allowed.has(id))));
  const groups = $derived.by(() => {
    const m = new Map<string, string[]>();
    for (const id of offer) {
      const g = group(id) || "Other";
      if (!m.has(g)) m.set(g, []);
      m.get(g)!.push(id);
    }
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  });
  const extra = (id: string) => { const it = pack.items[id]; return [it?.school, it?.tags?.join(", ")].filter(Boolean).join(" · "); };
</script>

<div class="list">
  {#each picked as id (id)}
    <div class="item">
      <div class="grow">
        {#if bad.has(id)}<span class="warn" title="None of your features allow this {noun}">⚠</span>{/if}
        <RulesText {pack} {id} /><span class="muted small extra">{extra(id)}</span>
        {#if bad.has(id)}<div class="warn small">None of your features allow this {noun}.</div>{/if}
      </div>
      {#if editable}<button class="mini" title="Remove" onclick={() => onpick(id, false)}>×</button>{/if}
    </div>
  {/each}
</div>
{#if editable}
  <details class="add" bind:open={addOpen}>
    <summary>{full ? `Browse ${noun}s` : `Choose ${noun}s`} <span class="muted small">({offer.length}{allowed && !showAll ? " you can take" : ""})</span></summary>
    {#if allowed}<label class="inline small"><input type="checkbox" bind:checked={showAll} /> show {noun}s your features don't allow too</label>{/if}
    {#each groups as [g, list] (g)}
      <details class="grp">
        <summary>{g} <span class="muted small">{list.length}</span></summary>
        {#each list as id (id)}
          {@const ok = !allowed || allowed.has(id)}
          <div class="item" class:dim={!ok}>
            <input type="checkbox" checked={false} onchange={(e) => { if (e.currentTarget.checked) onpick(id, true); }} />
            <div class="grow">{#if !ok}<span class="warn" title="None of your features with room left allow this {noun}">⚠ </span>{/if}<RulesText {pack} {id} /><span class="muted small extra">{extra(id)}</span></div>
          </div>
        {/each}
      </details>
    {/each}
  </details>
{/if}

<style>
  .list { display: flex; flex-direction: column; gap: 2px; margin: 4px 0 6px; }
  .item { display: flex; gap: 6px; align-items: flex-start; }
  .item input { width: auto; margin-top: 3px; }
  .grow { flex: 1; min-width: 0; }
  .dim { opacity: .65; }
  .warn { color: var(--warn); }
  .small { font-size: 11px; }
  .extra { margin-left: 6px; }
  .mini { padding: 0 6px; }
  .add > summary, .grp > summary { cursor: pointer; font-size: 12px; }
  .grp { margin: 4px 0 4px 10px; }
  .grp > summary { color: var(--text); font-weight: 600; }
  .inline { display: flex; gap: 4px; align-items: center; margin: 4px 0; }
  .inline input { width: auto; }
</style>

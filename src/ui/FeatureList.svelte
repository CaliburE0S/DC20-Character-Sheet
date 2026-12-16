<script lang="ts">
  import { newId, type Feature } from "../engine/character";

  let { features, editable, onchange }: {
    features: Feature[];
    editable: boolean;
    onchange: (f: Feature[]) => void;
  } = $props();
  let open = $state<Record<string, boolean>>({});

  function update(i: number, patch: Partial<Feature>) {
    onchange(features.map((f, j) => (j === i ? { ...f, ...patch } : f)));
  }
  function add() {
    const f = { id: newId(), name: "", source: "", text: "" };
    open[f.id] = true;
    onchange([...features, f]);
  }
</script>

{#each features as f, i (f.id)}
  <div class="feat">
    <div class="row">
      <button class="tog" onclick={() => (open[f.id] = !open[f.id])}>{open[f.id] ? "▾" : "▸"}</button>
      <input class="name" placeholder="Feature, talent, maneuver or spell" value={f.name} disabled={!editable} oninput={(e) => update(i, { name: e.currentTarget.value })} />
      <input class="src" placeholder="Source" value={f.source} disabled={!editable} oninput={(e) => update(i, { source: e.currentTarget.value })} />
      {#if editable}<button title="Remove" onclick={() => onchange(features.filter((_, j) => j !== i))}>✕</button>{/if}
    </div>
    {#if open[f.id]}
      <textarea rows="3" placeholder="What it does (your own words or page reference)" value={f.text} disabled={!editable} oninput={(e) => update(i, { text: e.currentTarget.value })}></textarea>
    {/if}
  </div>
{/each}
{#if editable}<button onclick={add}>+ Add feature</button>{/if}

<style>
  .feat { margin-bottom: 6px; display: flex; flex-direction: column; gap: 4px; }
  .tog { padding: 2px 8px; }
  .name { flex: 2; }
  .src { flex: 1; }
</style>

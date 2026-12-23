<script lang="ts">
  // Options inside one feature (Monk Stances, Divine Domains, ...): a
  // checklist limited to how many the feature (and talents) allow. Each
  // option expands to its own rules text; plain options are just names.
  import type { OptionChoice, Pack } from "../engine/build";
  import RulesText from "./RulesText.svelte";
  let { pack, choice, editable, onpick }: {
    pack: Pack;
    choice: OptionChoice;
    editable: boolean;
    onpick: (id: string, on: boolean) => void;
  } = $props();
  const o = $derived(pack.items[choice.id]?.o);
  const full = $derived(choice.picked.length >= choice.max);
  const left = $derived(choice.max - choice.picked.length);
  // Once all are picked, only the picked ones are listed (unfold to change).
  let showAll = $state(false);
  const list = $derived(o ? (full && !showAll ? o.items.filter((id) => choice.picked.includes(id)) : o.items) : []);
</script>

{#if o}
  <div class="opts">
    <div class="head small">
      <b>{o.label}</b>: choose {choice.max}
      {#if left > 0}<span class="warn"> ({left} to choose)</span>{:else if left < 0}<span class="warn"> ({-left} too many)</span>{/if}
      {#if full && editable}<button class="link" onclick={() => (showAll = !showAll)}>{showAll ? "hide others" : "change"}</button>{/if}
    </div>
    {#if o.plain}
      <div class="chips">
        {#each list as id (id)}
          {@const on = choice.picked.includes(id)}
          <label class="chip"><input type="checkbox" checked={on} disabled={!editable || (!on && full)} onchange={(e) => onpick(id, e.currentTarget.checked)} /> {pack.items[id]?.n}</label>
        {/each}
      </div>
    {:else}
      {#each list as id (id)}
        {@const on = choice.picked.includes(id)}
        <div class="item">
          <input type="checkbox" checked={on} disabled={!editable || (!on && full)} onchange={(e) => onpick(id, e.currentTarget.checked)} />
          <div class="grow"><RulesText {pack} {id} /></div>
        </div>
      {/each}
    {/if}
  </div>
{/if}

<style>
  .opts { margin: 2px 0 6px 18px; padding-left: 8px; border-left: 2px solid var(--line); }
  .head { margin-bottom: 2px; }
  .item { display: flex; gap: 6px; align-items: flex-start; }
  .item input, .chip input { width: auto; margin-top: 3px; }
  .grow { flex: 1; min-width: 0; }
  .chips { display: flex; flex-wrap: wrap; gap: 2px 10px; }
  .chip { display: flex; gap: 3px; align-items: center; font-size: 12px; }
  .warn { color: var(--warn); }
  .small { font-size: 11px; }
  .link { border: none; background: none; color: var(--accent); padding: 0 0 0 6px; cursor: pointer; font-size: 11px; }
</style>

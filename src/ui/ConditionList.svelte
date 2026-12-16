<script lang="ts">
  // Conditions tracker: names, stack counts and a short note. No rules are
  // applied; the ruleset only supplies the list of names.
  import type { ActiveCondition } from "../engine/character";
  import type { Ruleset } from "../engine";

  let { conditions, ruleset, editable, onchange, compact = false }: {
    conditions: Record<string, ActiveCondition>;
    ruleset: Ruleset;
    editable: boolean;
    onchange: (c: Record<string, ActiveCondition>) => void;
    compact?: boolean;
  } = $props();

  const info = (key: string) =>
    ruleset.conditions.find((c) => c.key === key) ??
    { key, label: key.startsWith("custom:") ? key.slice(7) : key, stackable: true };
  const active = $derived(Object.entries(conditions).sort(([a], [b]) => info(a).label.localeCompare(info(b).label)));
  let custom = $state("");

  function set(key: string, c: ActiveCondition | null) {
    const next = { ...conditions };
    if (c) next[key] = c; else delete next[key];
    onchange(next);
  }
  function add(key: string) {
    if (!key) return;
    const cur = conditions[key];
    if (cur && info(key).stackable) set(key, { ...cur, stacks: Math.min(99, cur.stacks + 1) });
    else if (!cur) set(key, { stacks: 1, note: "" });
  }
  function addCustom() {
    const name = custom.trim().slice(0, 40);
    if (name) add(`custom:${name}`);
    custom = "";
  }
</script>

<div class="conds">
  {#each active as [key, c] (key)}
    {@const i = info(key)}
    <div class="chip" class:compact>
      <b>{i.label}</b>
      {#if i.stackable}
        {#if editable && !compact}<button class="mini" title="One less" onclick={() => (c.stacks > 1 ? set(key, { ...c, stacks: c.stacks - 1 }) : set(key, null))}>−</button>{/if}
        <span class="stacks">{c.stacks}</span>
        {#if editable && !compact}<button class="mini" title="One more" onclick={() => set(key, { ...c, stacks: Math.min(99, c.stacks + 1) })}>+</button>{/if}
      {/if}
      {#if !compact}
        <input class="note" placeholder="note (source, duration…)" value={c.note} disabled={!editable}
          onchange={(e) => set(key, { ...c, note: e.currentTarget.value.slice(0, 80) })} />
      {:else if c.note}<span class="muted">{c.note}</span>{/if}
      {#if editable}<button class="mini x" title="Remove {i.label}" onclick={() => set(key, null)}>×</button>{/if}
    </div>
  {:else}
    <p class="muted small">No conditions.</p>
  {/each}
  {#if editable && !compact}
    <div class="row add">
      <select value="" onchange={(e) => { add(e.currentTarget.value); e.currentTarget.value = ""; }}>
        <option value="">Add condition…</option>
        {#each ruleset.conditions as o}<option value={o.key}>{o.label}{o.stackable ? " (stacks)" : ""}</option>{/each}
      </select>
      <input placeholder="or a custom one" bind:value={custom} onkeydown={(e) => e.key === "Enter" && addCustom()} />
      <button onclick={addCustom} disabled={!custom.trim()}>Add</button>
    </div>
  {/if}
</div>

<style>
  .conds { display: flex; flex-direction: column; gap: 4px; }
  .chip { display: flex; align-items: center; gap: 6px; padding: 4px 8px; border: 1px solid var(--line); border-radius: 6px; background: var(--panel); }
  .chip.compact { display: inline-flex; }
  .stacks { min-width: 14px; text-align: center; font-weight: 600; color: var(--warn); }
  .note { flex: 1; min-width: 0; font-size: 12px; padding: 2px 6px; }
  .mini { padding: 0 6px; font-size: 13px; line-height: 18px; }
  .x { margin-left: auto; }
  .add { gap: 4px; margin-top: 2px; }
  .add select { flex: 1; }
  .add input { flex: 1; }
  .small { font-size: 11px; margin: 0; }
</style>

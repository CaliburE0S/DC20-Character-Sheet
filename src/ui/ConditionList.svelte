<script lang="ts">
  // Conditions tracker: names, stack counts, a short note and a one-line
  // summary. The engine applies the automatic effects (see engine/conditions.ts).
  import type { ActiveCondition } from "../engine/character";
  import type { Ruleset } from "../engine";
  import type { ConditionDef } from "../engine/ruleset";

  let { conditions, ruleset, editable, onchange, compact = false, auto = true, onauto }: {
    conditions: Record<string, ActiveCondition>;
    ruleset: Ruleset;
    editable: boolean;
    onchange: (c: Record<string, ActiveCondition>) => void;
    compact?: boolean;
    /** whether automatic effects are on for this sheet */
    auto?: boolean;
    onauto?: (on: boolean) => void;
  } = $props();

  const info = (key: string): ConditionDef =>
    ruleset.conditions.find((c) => c.key === key) ??
    { key, label: key.startsWith("custom:") ? key.slice(7) : key, stackable: true };
  /** What the sheet does by itself for this condition, in a few words. */
  function autoText(d: ConditionDef): string {
    const out: string[] = [];
    for (const e of d.effects ?? []) {
      if ("noMove" in e) out.push("Speed 0");
      else if ("stat" in e) out.push(e.stat === "hp.max" ? "max HP" : e.stat);
      else if ("edge" in e && !e.when) out.push(`${e.edge === "adv" ? "ADV" : "DisADV"} preselected`);
      else if ("autoFail" in e && !e.when) out.push("auto-fail noted");
    }
    if (d.key === "exhaustion") out.push("checks, saves, Save DC, Speed");
    return [...new Set(out)].join(", ");
  }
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
    <div class="chip" class:compact title={i.summary}>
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
    {#if !compact && i.summary}
      <p class="summary">{i.summary.replaceAll("X", i.stackable ? String(c.stacks) : "X")}{#if auto && autoText(i)} <span class="auto">Auto: {autoText(i)}</span>{/if}</p>
    {/if}
  {:else}
    <p class="muted small">No conditions.</p>
  {/each}
  {#if editable && !compact}
    <div class="row add">
      <select value="" onchange={(e) => { add(e.currentTarget.value); e.currentTarget.value = ""; }}>
        <option value="">Add condition…</option>
        {#each ruleset.conditions as o}<option value={o.key} title={o.summary}>{o.label}{o.stackable ? " (stacks)" : ""}</option>{/each}
      </select>
      <input placeholder="or a custom one" bind:value={custom} onkeydown={(e) => e.key === "Enter" && addCustom()} />
      <button onclick={addCustom} disabled={!custom.trim()}>Add</button>
    </div>
  {/if}
  {#if !compact && onauto}
    <label class="toggle"><input type="checkbox" checked={auto} disabled={!editable} onchange={(e) => onauto(e.currentTarget.checked)} />
      Apply condition effects automatically (numbers, and ADV/DisADV preselected when you roll)</label>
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
  .summary { margin: -2px 0 2px 10px; font-size: 11px; color: var(--muted); }
  .auto { color: var(--accent); white-space: nowrap; margin-left: 4px; }
  .toggle { display: flex; flex-direction: row; align-items: center; justify-content: flex-start; gap: 6px; font-size: 11px; color: var(--muted); margin-top: 2px; }
  .toggle input { width: auto; flex: none; }
</style>

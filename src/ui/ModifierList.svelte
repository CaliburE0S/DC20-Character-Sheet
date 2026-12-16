<script lang="ts">
  import type { Modifier, Ruleset } from "../engine";
  import { newId } from "../engine/character";

  // Homebrew / item / feature modifiers. Each adds to or sets one stat.
  let { modifiers, ruleset, editable, onchange }: {
    modifiers: Modifier[];
    ruleset: Ruleset;
    editable: boolean;
    onchange: (m: Modifier[]) => void;
  } = $props();

  const targets = $derived([
    ...ruleset.attributes.map((a) => ({ key: `attr.${a.key}`, label: a.label })),
    ...ruleset.layout.flatMap((g) => g.stats.map((s) => ({ key: s.key, label: `${g.group}: ${s.label}` }))),
  ]);

  function update(i: number, patch: Partial<Modifier>) {
    onchange(modifiers.map((m, j) => (j === i ? { ...m, ...patch } : m)));
  }
  function add() {
    onchange([...modifiers, { id: newId(), label: "", target: "pd", op: "add", value: 1, enabled: true }]);
  }
</script>

{#each modifiers as m, i (m.id)}
  <div class="mod row">
    <input type="checkbox" checked={m.enabled} disabled={!editable} onchange={(e) => update(i, { enabled: e.currentTarget.checked })} title="On/off" />
    <input class="name" placeholder="Source (e.g. Ring of Protection)" value={m.label} disabled={!editable} oninput={(e) => update(i, { label: e.currentTarget.value })} />
    <select value={m.target} disabled={!editable} onchange={(e) => update(i, { target: e.currentTarget.value })}>
      {#each targets as t}<option value={t.key}>{t.label}</option>{/each}
    </select>
    <select class="op" value={m.op} disabled={!editable} onchange={(e) => update(i, { op: e.currentTarget.value as Modifier["op"] })}>
      <option value="add">+/-</option>
      <option value="set">set</option>
    </select>
    <input class="num" type="number" value={m.value} disabled={!editable}
      oninput={(e) => { const n = Number(e.currentTarget.value); if (Number.isFinite(n)) update(i, { value: Math.trunc(n) }); }} />
    {#if editable}<button title="Remove" onclick={() => onchange(modifiers.filter((_, j) => j !== i))}>✕</button>{/if}
  </div>
{/each}
{#if editable}<button onclick={add}>+ Add modifier</button>{/if}

<style>
  .mod { margin-bottom: 6px; }
  .mod input[type="checkbox"] { width: auto; }
  .name { flex: 2; }
  select { flex: 2; width: auto; min-width: 0; }
  .op { flex: 0 0 64px; }
  .num { flex: 0 0 60px; }
</style>

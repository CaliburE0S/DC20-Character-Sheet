<script lang="ts">
  import { newEquipment, type Equipment } from "../engine/character";
  import { fromCatalog, type CatalogRef, type EquipmentCatalog } from "../engine/equipment";

  // Equipped gear. Bonuses entered here feed the rules engine while equipped.
  let { equipment, editable, onchange, catalog }: {
    catalog?: EquipmentCatalog;
    equipment: Equipment[];
    editable: boolean;
    onchange: (e: Equipment[]) => void;
  } = $props();

  function update(i: number, patch: Partial<Equipment>) {
    onchange(equipment.map((e, j) => (j === i ? { ...e, ...patch } : e)));
  }
  const num = (raw: string) => { const n = Number(raw); return Number.isFinite(n) ? Math.trunc(n) : 0; };
  const KINDS: Equipment["kind"][] = ["armor", "shield", "weapon", "other"];
  function addFrom(ref: string) {
    if (!catalog || !ref) return;
    const e = fromCatalog(catalog, ref as CatalogRef);
    if (e) onchange([...equipment, e]);
  }
  const weaponGroups = $derived(catalog ? [...new Set(catalog.weapons.map((w) => `${w.ranged ? "Ranged" : "Melee"}, ${w.hands}`))] : []);
</script>

{#each equipment as e, i (e.id)}
  <div class="eq" class:off={!e.equipped}>
    <div class="row">
      <input type="checkbox" checked={e.equipped} disabled={!editable} title="Equipped" onchange={(ev) => update(i, { equipped: ev.currentTarget.checked })} />
      <input class="name" placeholder="Name" value={e.name} disabled={!editable} oninput={(ev) => update(i, { name: ev.currentTarget.value })} />
      <select value={e.kind} disabled={!editable} onchange={(ev) => update(i, { kind: ev.currentTarget.value as Equipment["kind"] })}>
        {#each KINDS as k}<option value={k}>{k}</option>{/each}
      </select>
      {#if editable}<button title="Remove" onclick={() => onchange(equipment.filter((_, j) => j !== i))}>✕</button>{/if}
    </div>
    <div class="row sub">
      {#if e.kind === "weapon"}
        <label>Attack +<input type="number" value={e.attackBonus} disabled={!editable} oninput={(ev) => update(i, { attackBonus: num(ev.currentTarget.value) })} /></label>
        <label class="dmg">Damage<input placeholder="e.g. 1d8 slashing" value={e.damage} disabled={!editable} oninput={(ev) => update(i, { damage: ev.currentTarget.value })} /></label>
      {:else}
        <label>PD +<input type="number" value={e.pdBonus} disabled={!editable} oninput={(ev) => update(i, { pdBonus: num(ev.currentTarget.value) })} /></label>
        <label>AD +<input type="number" value={e.adBonus} disabled={!editable} oninput={(ev) => update(i, { adBonus: num(ev.currentTarget.value) })} /></label>
      {/if}
      <label class="notes">Properties / notes<input value={e.notes} disabled={!editable} oninput={(ev) => update(i, { notes: ev.currentTarget.value })} /></label>
    </div>
  </div>
{/each}
{#if editable && catalog}
  <select class="pick" value="" onchange={(e) => { addFrom(e.currentTarget.value); e.currentTarget.value = ""; }}>
    <option value="">+ Add from the rulebook (damage and defenses filled in)…</option>
    {#each weaponGroups as g}
      <optgroup label="Weapons: {g}">
        {#each catalog.weapons as w, i}{#if `${w.ranged ? "Ranged" : "Melee"}, ${w.hands}` === g}<option value="weapons:{i}">{w.n} ({w.damage}{w.props ? `; ${w.props}` : ""})</option>{/if}{/each}
      </optgroup>
    {/each}
    <optgroup label="Armor">{#each catalog.armor as a, i}<option value="armor:{i}">{a.n} (PD +{a.pd}, AD +{a.ad}{a.res ? `; ${a.res}` : ""})</option>{/each}</optgroup>
    <optgroup label="Shields">{#each catalog.shields as s, i}<option value="shields:{i}">{s.n} (PD +{s.pd}, AD +{s.ad}{s.props ? `; ${s.props}` : ""})</option>{/each}</optgroup>
    <optgroup label="Spell Focuses">{#each catalog.focuses as f, i}<option value="focuses:{i}">{f.n} ({f.props})</option>{/each}</optgroup>
  </select>
{/if}
{#if editable}
  <div class="row">
    <button onclick={() => onchange([...equipment, newEquipment("weapon")])}>+ Weapon</button>
    <button onclick={() => onchange([...equipment, newEquipment("armor")])}>+ Armor</button>
    <button onclick={() => onchange([...equipment, newEquipment("shield")])}>+ Shield</button>
    <button onclick={() => onchange([...equipment, newEquipment("other")])}>+ Other</button>
  </div>
{/if}

<style>
  .eq { background: var(--panel); border: 1px solid var(--line); border-radius: 8px; padding: 8px; margin-bottom: 6px; }
  .eq.off { opacity: 0.6; }
  .eq input[type="checkbox"] { width: auto; }
  .name { flex: 1; }
  select { width: 90px; }
  .sub { margin-top: 6px; align-items: flex-end; }
  label { display: flex; flex-direction: column; font-size: 11px; color: var(--muted); gap: 2px; }
  label input[type="number"] { width: 60px; }
  .dmg { flex: 1; }
  .notes { flex: 1.4; }
  .pick { width: 100%; margin-bottom: 6px; }
</style>

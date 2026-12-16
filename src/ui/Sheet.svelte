<script lang="ts">
  import { ATTRIBUTE_KEYS, type AttributeKey, type Character } from "../engine/character";
  import ItemSlots from "./ItemSlots.svelte";

  let { character, editable, onchange }: {
    character: Character;
    editable: boolean;
    onchange: (c: Character) => void;
  } = $props();

  // Labels only; rules math arrives with the rules engine (chunk 2).
  const LABELS: Record<AttributeKey, string> = { mig: "Might", agi: "Agility", cha: "Charisma", int: "Intelligence" };

  function set<K extends keyof Character>(key: K, value: Character[K]) {
    onchange({ ...character, [key]: value });
  }
  function setAttr(key: AttributeKey, raw: string) {
    const n = Number(raw);
    if (!Number.isFinite(n)) return;
    onchange({ ...character, attributes: { ...character.attributes, [key]: Math.trunc(n) } });
  }
</script>

<section>
  <div class="grid2">
    <label class="wide">Name<input value={character.name} disabled={!editable} oninput={(e) => set("name", e.currentTarget.value)} /></label>
    <label>Ancestry<input value={character.ancestry} disabled={!editable} oninput={(e) => set("ancestry", e.currentTarget.value)} /></label>
    <label>Class<input value={character.className} disabled={!editable} oninput={(e) => set("className", e.currentTarget.value)} /></label>
    <label>Level<input type="number" min="0" max="20" value={character.level} disabled={!editable}
      oninput={(e) => { const n = Number(e.currentTarget.value); if (Number.isFinite(n)) set("level", Math.trunc(n)); }} /></label>
  </div>

  <h2>Attributes</h2>
  <div class="attrs">
    {#each ATTRIBUTE_KEYS as key}
      <label class="attr">
        <span>{LABELS[key]}</span>
        <input type="number" value={character.attributes[key]} disabled={!editable} oninput={(e) => setAttr(key, e.currentTarget.value)} />
      </label>
    {/each}
  </div>

  <h2>Notes</h2>
  <textarea rows="3" value={character.notes} disabled={!editable} oninput={(e) => set("notes", e.currentTarget.value)}></textarea>

  <h2>Items</h2>
  <ItemSlots items={character.items} {editable} onchange={(items) => set("items", items)} />
</section>

<style>
  label { display: flex; flex-direction: column; gap: 3px; font-size: 12px; color: var(--muted); }
  .grid2 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px; }
  .wide { grid-column: span 3; }
  .attrs { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
  .attr { align-items: center; background: var(--panel); border: 1px solid var(--line); border-radius: 8px; padding: 8px; }
  .attr input { text-align: center; font-size: 18px; font-weight: 600; }
</style>

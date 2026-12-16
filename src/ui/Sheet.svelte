<script lang="ts">
  import { computeSheet } from "../engine";
  import { type AttributeKey, type Character, type Resources } from "../engine/character";
  import ItemSlots from "./ItemSlots.svelte";
  import StatTile from "./StatTile.svelte";
  import ModifierList from "./ModifierList.svelte";

  let { character, editable, onchange }: {
    character: Character;
    editable: boolean;
    onchange: (c: Character) => void;
  } = $props();

  // All rules math happens in the engine; this component only displays it.
  const sheet = $derived(computeSheet(character));
  const rs = $derived(sheet.ruleset);

  function set<K extends keyof Character>(key: K, value: Character[K]) {
    onchange({ ...character, [key]: value });
  }
  const int = (raw: string) => { const n = Number(raw); return Number.isFinite(n) ? Math.trunc(n) : null; };
  function setAttr(key: string, raw: string) {
    const n = int(raw); if (n === null) return;
    onchange({ ...character, attributes: { ...character.attributes, [key as AttributeKey]: n } });
  }
  function setRes(key: keyof Resources, raw: string) {
    const n = int(raw); if (n === null) return;
    onchange({ ...character, resources: { ...character.resources, [key]: n } });
  }
  function setSkill(key: string, mastery: number) {
    onchange({ ...character, skills: { ...character.skills, [key]: mastery } });
  }
  function setOverride(key: string, value: number | null) {
    const o = { ...character.overrides };
    if (value === null) delete o[key]; else o[key] = value;
    onchange({ ...character, overrides: o });
  }
  const groups = $derived(rs.layout.filter((g) => g.group !== "Skills" && g.group !== "Resources"));
  const resourceTracks: { key: keyof Resources; label: string; max?: string }[] = [
    { key: "hp", label: "HP", max: "hp.max" },
    { key: "tempHp", label: "Temp HP" },
    { key: "sp", label: "Stamina", max: "sp.max" },
    { key: "mp", label: "Mana", max: "mp.max" },
    { key: "grit", label: "Grit", max: "grit.max" },
    { key: "restPoints", label: "Rest Points", max: "restPoints.max" },
  ];
  const MASTERY = ["—", "Novice", "Adept", "Expert", "Master", "Grandmaster"];
</script>

<section>
  <div class="grid3">
    <label class="wide">Name<input value={character.name} disabled={!editable} oninput={(e) => set("name", e.currentTarget.value)} /></label>
    <label>Ancestry<input value={character.ancestry} disabled={!editable} oninput={(e) => set("ancestry", e.currentTarget.value)} /></label>
    <label>Class<input value={character.className} disabled={!editable} oninput={(e) => set("className", e.currentTarget.value)} /></label>
    <label>Level<input type="number" min="0" max="20" value={character.level} disabled={!editable}
      oninput={(e) => { const n = int(e.currentTarget.value); if (n !== null) set("level", n); }} onblur={(e) => (e.currentTarget.value = String(character.level))} /></label>
  </div>

  {#if sheet.warnings.length}
    <ul class="warnings">{#each sheet.warnings as w}<li>{w}</li>{/each}</ul>
  {/if}

  <h2>Attributes</h2>
  <div class="attrs">
    {#each rs.attributes as a}
      {@const final = sheet.values[`attr.${a.key}`]}
      <label class="attr">
        <span>{a.label}</span>
        <input type="number" value={character.attributes[a.key as AttributeKey]} disabled={!editable} oninput={(e) => setAttr(a.key, e.currentTarget.value)} onblur={(e) => (e.currentTarget.value = String(character.attributes[a.key as AttributeKey]))} />
        {#if final !== character.attributes[a.key as AttributeKey]}<span class="final">→ {final}</span>{/if}
      </label>
    {/each}
  </div>

  {#each groups as g}
    <h2>{g.group}</h2>
    <div class="tiles">
      {#each g.stats as s}
        <StatTile label={s.label} b={sheet.breakdown[s.key]} {editable} onoverride={(v) => setOverride(s.key, v)} />
      {/each}
    </div>
  {/each}

  <h2>Resources</h2>
  <div class="tiles">
    {#each rs.layout.find((g) => g.group === "Resources")?.stats ?? [] as s}
      <StatTile label={s.label} b={sheet.breakdown[s.key]} {editable} onoverride={(v) => setOverride(s.key, v)} />
    {/each}
  </div>
  <div class="tracks">
    {#each resourceTracks as t}
      <label class="track">
        <span>{t.label}</span>
        <span class="row"><input type="number" value={character.resources[t.key]} disabled={!editable} oninput={(e) => setRes(t.key, e.currentTarget.value)} onblur={(e) => (e.currentTarget.value = String(character.resources[t.key]))} />
        {#if t.max}<span class="muted">/ {sheet.values[t.max]}</span>{/if}</span>
      </label>
    {/each}
  </div>
  <div class="tracks base">
    <label class="track"><span>HP from class & ancestry</span><input type="number" value={character.resources.hpBase} disabled={!editable} oninput={(e) => setRes("hpBase", e.currentTarget.value)} onblur={(e) => (e.currentTarget.value = String(character.resources.hpBase))} /></label>
    <label class="track"><span>Stamina from class</span><input type="number" value={character.resources.spBase} disabled={!editable} oninput={(e) => setRes("spBase", e.currentTarget.value)} onblur={(e) => (e.currentTarget.value = String(character.resources.spBase))} /></label>
    <label class="track"><span>Mana from class</span><input type="number" value={character.resources.mpBase} disabled={!editable} oninput={(e) => setRes("mpBase", e.currentTarget.value)} onblur={(e) => (e.currentTarget.value = String(character.resources.mpBase))} /></label>
  </div>

  <h2>Skills</h2>
  <div class="skills">
    {#each rs.skills as s}
      <div class="skill row">
        <span class="grow">{s.label} <span class="muted">({s.attribute === "prime" ? "Prime" : s.attribute.toUpperCase()})</span></span>
        <select value={character.skills[s.key] ?? 0} disabled={!editable} onchange={(e) => setSkill(s.key, Number(e.currentTarget.value))}>
          {#each MASTERY as m, i}<option value={i}>{m}</option>{/each}
        </select>
        <span class="skillval" class:ov={sheet.breakdown[`skill.${s.key}`]?.override !== undefined}>{sheet.values[`skill.${s.key}`] >= 0 ? "+" : ""}{sheet.values[`skill.${s.key}`]}</span>
      </div>
    {/each}
  </div>

  <h2>Modifiers</h2>
  <ModifierList modifiers={character.modifiers} ruleset={rs} {editable} onchange={(m) => set("modifiers", m)} />

  <h2>Notes</h2>
  <textarea rows="3" value={character.notes} disabled={!editable} oninput={(e) => set("notes", e.currentTarget.value)}></textarea>

  <h2>Items</h2>
  <ItemSlots items={character.items} {editable} onchange={(items) => set("items", items)} />
  <p class="muted small">Rules: {rs.label}. Click any number to see how it's calculated or to override it.</p>
</section>

<style>
  label { display: flex; flex-direction: column; gap: 3px; font-size: 12px; color: var(--muted); }
  .grid3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px; }
  .wide { grid-column: span 3; }
  .attrs { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
  .attr { align-items: center; background: var(--panel); border: 1px solid var(--line); border-radius: 8px; padding: 8px; }
  .attr input { text-align: center; font-size: 18px; font-weight: 600; }
  .final { color: var(--accent); font-weight: 600; }
  .tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(92px, 1fr)); gap: 6px; }
  .tracks { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-top: 8px; }
  .track input { width: 70px; }
  .base { opacity: 0.85; }
  .skills { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 12px; }
  .skill select { width: 108px; }
  .skillval { width: 32px; text-align: right; font-weight: 600; }
  .skillval.ov { color: var(--warn); }
  .grow { flex: 1; font-size: 13px; }
  .warnings { color: var(--warn); font-size: 12px; margin: 8px 0; padding-left: 18px; }
  .small { font-size: 11px; margin-top: 12px; }
</style>

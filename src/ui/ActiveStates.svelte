<script lang="ts">
  // On/off switches for "while active" features (Rage, Monk Stances). Their
  // numbers and ADV/DisADV apply only while switched on.
  import type { ComputedSheet } from "../engine";
  import type { Character } from "../engine/character";
  import { activeStateEffects, availableStates, emptyBuild } from "../engine/build";

  let { character, sheet, editable, onchange }: {
    character: Character; sheet: ComputedSheet; editable: boolean; onchange: (c: Character) => void;
  } = $props();

  const rs = $derived(sheet.ruleset);
  const states = $derived(availableStates(character, rs));
  const on = $derived(new Set(character.build?.on ?? []));
  const effects = $derived(activeStateEffects(character, rs));

  function toggle(key: string, value: boolean) {
    const s = states.find((x) => x.key === key);
    let next = (character.build?.on ?? []).filter((k) => k !== key);
    // Only one state of a group at a time (one Monk Stance).
    if (value && s?.group) next = next.filter((k) => states.find((x) => x.key === k)?.group !== s.group);
    if (value) next.push(key);
    onchange({ ...character, build: { ...(character.build ?? emptyBuild()), on: next } });
  }
  const describe = (e: (typeof effects)[number]["effect"]) => [
    ...(e.stats ?? []).map((s) => `${s.stat === "pd" ? "PD" : s.stat === "ad" ? "AD" : s.stat === "jump" ? "Jump" : s.stat === "speed" ? "Speed" : s.stat} ${s.value > 0 ? "+" : ""}${s.value}`),
    ...(e.edges ?? []).map((x) => `${x.edge === "adv" ? "ADV" : "DisADV"} on ${x.on.map((o) => o.replace("save.", "").replace("check.", "").replace("mig", "Might").replace("agi", "Agility").replace("int", "Intelligence").replace("cha", "Charisma") + (o.startsWith("save.") ? " Saves" : " Checks")).join(", ")}`),
    ...(e.note ? [e.note] : []),
  ].join(" · ");
</script>

{#if states.length}
  <div class="states">
    <span class="muted small">Active now:</span>
    {#each states as s (s.key)}
      <label class="chip" class:on={on.has(s.key)}><input type="checkbox" checked={on.has(s.key)} disabled={!editable} onchange={(e) => toggle(s.key, e.currentTarget.checked)} /> {s.label}</label>
    {/each}
  </div>
  {#each effects as e (e.label)}
    {@const text = describe(e.effect)}
    {#if text}<p class="muted small effect"><b>{e.label}:</b> {text}</p>{/if}
  {/each}
{/if}

<style>
  .states { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin: 6px 0; }
  .chip { display: inline-flex; gap: 4px; align-items: center; border: 1px solid var(--line); border-radius: 999px; padding: 2px 8px; font-size: 12px; cursor: pointer; }
  .chip.on { border-color: var(--accent); }
  .effect { margin: 2px 0; }
</style>

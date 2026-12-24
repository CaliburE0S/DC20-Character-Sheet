<script lang="ts">
  import type { ComputedSheet } from "../engine";
  import type { Character, Resources } from "../engine/character";
  import { adjustResource, applyDamage, applyHealing, applyRest, onDeathsDoor, spendRestPoints } from "../engine/resources";
  import type { RollRequest } from "./roll";

  let { character, sheet, editable, onchange, onroll }: {
    character: Character;
    sheet: ComputedSheet;
    editable: boolean;
    onchange: (c: Character) => void;
    onroll?: (r: RollRequest) => void;
  } = $props();


  // The ruleset decides which resources exist (0.11 has no Grit).
  const tracks = $derived(sheet.ruleset.resources.filter((t) => !t.optional || (t.max && (sheet.values[t.max] ?? 0) > 0)));
  let amount = $state("");
  let confirmRest = $state<string | null>(null);
  const v = $derived(sheet.values);
  const dd = $derived(sheet.ruleset.deathsDoor);
  const onDoor = $derived(!!dd && v["hp.max"] > 0 && character.resources.hp <= 0 && character.resources.hp > v.deathThreshold);
  const hpState = $derived(
    v["hp.max"] <= 0 ? "" // blank sheet: nothing to warn about yet
    : character.resources.hp <= v.deathThreshold ? "Dead"
    : character.resources.hp <= 0 ? "Death's Door"
    : character.resources.hp <= v["hp.wellBloodied"] ? "Well-Bloodied"
    : character.resources.hp <= v["hp.bloodied"] ? "Bloodied" : "",
  );
  function setRes(key: keyof Resources, raw: string) {
    const n = Number(raw);
    if (Number.isFinite(n)) onchange({ ...character, resources: { ...character.resources, [key]: Math.trunc(n) } });
  }
  const amt = () => Math.max(0, Math.trunc(Number(amount) || 0));
</script>

<div class="tracks">
  {#each tracks as t}
    <div class="track" class:hp={t.key === "hp"}>
      <span class="lbl">{t.label}</span>
      <div class="row">
        {#if editable}<button class="pm" onclick={() => onchange(t.key === "hp" ? onDeathsDoor(character, adjustResource(character, t.key, -1)) : adjustResource(character, t.key, -1))}>−</button>{/if}
        <input type="number" value={character.resources[t.key]} disabled={!editable}
          oninput={(e) => setRes(t.key, e.currentTarget.value)}
          onblur={(e) => (e.currentTarget.value = String(character.resources[t.key]))} />
        {#if t.max}<span class="max">/ {v[t.max]}</span>{/if}
        {#if editable}<button class="pm" onclick={() => onchange(adjustResource(character, t.key, 1))}>+</button>{/if}
      </div>
    </div>
  {/each}
</div>
{#if hpState}<p class="hpstate">{hpState}</p>{/if}
{#if onDoor && dd}
  <div class="door">
    <b>Death's Door.</b> {dd.note} You gained Exhausted {dd.exhaustion} when you dropped to 0 (shown under Conditions). You die at {v.deathThreshold} HP.
    {#if onroll}<button class="primary" onclick={() => onroll({ kind: "check", label: `${character.name}: Death Save`, modifier: 0, deathSave: true, notes: ["DC 10. Success by 5 regains 1 HP; failure gives Bleeding."] })}>🎲 Death Save</button>{/if}
  </div>
{/if}

{#if editable}
  <div class="row actions">
    <input class="amt" type="number" min="0" placeholder="amount" bind:value={amount} />
    <button onclick={() => { onchange(onDeathsDoor(character, applyDamage(character, amt()))); amount = ""; }}>Damage</button>
    <button onclick={() => { onchange(applyHealing(character, amt())); amount = ""; }}>Heal</button>
    {#if tracks.some((t) => t.key === "restPoints")}
      <button title="Spend this many Rest Points during a rest to regain 1 HP each" onclick={() => { onchange(spendRestPoints(character, amt()).character); amount = ""; }}>Spend Rest Points</button>
    {/if}
    <span class="grow"></span>
    {#each sheet.ruleset.rests as r}
      {#if confirmRest === r.key}
        <button class="primary" onclick={() => { onchange(applyRest(character, r.key)); confirmRest = null; }}>Confirm {r.label}</button>
      {:else}
        <button onclick={() => (confirmRest = r.key)} title={r.note ?? `Refills: ${r.refill.join(", ")}`}>{r.label}</button>
      {/if}
    {/each}
  </div>
  {#if confirmRest}
    {@const r = sheet.ruleset.rests.find((x) => x.key === confirmRest)}
    {@const what = [
      ...(r?.refill.length ? [`refills ${r.refill.map((k) => tracks.find((t) => t.key === k)?.label).join(", ")} to max`] : []),
      ...(r?.clearTempHp ? ["ends Temp HP"] : []),
      ...(r?.clear ?? []).map((k) => `ends ${sheet.ruleset.conditions.find((x) => x.key === k)?.label ?? k}`),
    ]}
    <p class="muted small">{r?.label}{what.length ? `: ${what.join(", ")}.` : "."} {r?.note ?? ""} <button class="link" onclick={() => (confirmRest = null)}>Cancel</button></p>
  {/if}
{/if}

<style>
  .tracks { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
  .track { background: var(--panel); border: 1px solid var(--line); border-radius: 8px; padding: 6px; display: flex; flex-direction: column; gap: 4px; }
  .lbl { font-size: 11px; color: var(--muted); }
  .track input { width: 52px; text-align: center; padding: 4px; }
  .pm { padding: 2px 8px; }
  .max { color: var(--muted); font-size: 12px; white-space: nowrap; }
  .hp { border-color: var(--accent); }
  .door { border: 1px solid var(--bad); border-radius: 8px; padding: 6px 8px; margin-top: 6px; font-size: 12px; display: flex; flex-direction: column; gap: 6px; align-items: flex-start; }
  .hpstate { color: var(--bad); font-weight: 600; margin: 6px 0 0; }
  .actions { margin-top: 8px; flex-wrap: wrap; }
  .amt { width: 80px; }
  .grow { flex: 1; }
  .small { font-size: 11px; }
  .link { background: none; border: none; color: var(--accent); padding: 0; }
</style>

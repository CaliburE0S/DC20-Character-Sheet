<script lang="ts">
  // What the character creator gave this character, as read-only lists with
  // their rules text. Spells and maneuvers get a roll button (Spell Check or
  // Martial Check), plus their cost and range.
  import type { ComputedSheet } from "../engine";
  import type { Character } from "../engine/character";
  import { activeTraits, grantedFeatures, pickedOptions, subclassFeatures } from "../engine/build";
  import RulesText from "./RulesText.svelte";
  let { character, sheet, only = null, onroll }: {
    character: Character;
    sheet: ComputedSheet;
    /** show just these groups */
    only?: string[] | null;
    onroll?: (label: string, kind: "spell" | "maneuver", id: string) => void;
  } = $props();
  const rs = $derived(sheet.ruleset);
  const pack = $derived(rs.pack);
  const picks = $derived(character.build?.picks ?? []);
  const groups = $derived.by(() => {
    if (!pack || !character.build) return [];
    const subs = new Set(subclassFeatures(character, rs).flatMap((f) => f.items));
    const granted = grantedFeatures(character, rs);
    const of = (t: (id: string) => boolean) => picks.filter((id) => pack.items[id] && t(id));
    const all = [
      { key: "class", label: "Class features", ids: [...granted.filter((id) => !subs.has(id)), ...of((id) => /^(class|path)$/.test(pack.items[id].t ?? "") || pack.items[id].t === "subclass")] },
      { key: "subclass", label: "Subclass features", ids: granted.filter((id) => subs.has(id)) },
      { key: "traits", label: "Ancestry traits", ids: activeTraits(character, rs) },
      { key: "talents", label: "Talents", ids: of((id) => pack.talents.includes(id)) },
      { key: "maneuvers", label: "Maneuvers", ids: of((id) => pack.maneuvers.includes(id)) },
      { key: "techniques", label: "Techniques", ids: of((id) => pack.techniques.includes(id)) },
      { key: "spells", label: "Spells", ids: of((id) => pack.spells.includes(id)) },
    ];
    return all.filter((g) => g.ids.length && (!only || only.includes(g.key)));
  });
  const sign = (n: number) => (n >= 0 ? `+${n}` : `${n}`);
  const check = $derived(sheet.values.attack ?? 0);
</script>

{#each groups as g (g.key)}
  <h3>{g.label}</h3>
  <div class="list">
    {#each g.ids as id (id)}
      {@const it = pack!.items[id]}
      <div class="item">
        <div class="grow">
          <RulesText pack={pack!} {id} />{#if (character.build?.n?.[id] ?? 1) > 1}<span class="small"> ×{character.build?.n?.[id]}</span>{/if}
          {#if it.cost || it.range}<span class="muted small meta">{[it.cost, it.range].filter(Boolean).join(" · ")}</span>{/if}
          {#if it.o}
            {@const opts = pickedOptions(character, rs, id)}
            <div class="opts">
              {#if it.o.plain}<span class="small"><span class="muted">{it.o.label}:</span> {opts.map((o) => pack!.items[o].n + ((character.build?.n?.[o] ?? 1) > 1 ? ` ×${character.build?.n?.[o]}` : "")).join(", ") || "not chosen"}</span>
              {:else}
                <div class="small muted">{it.o.label}{opts.length === 1 ? "" : "s"}:{#if !opts.length}&nbsp;not chosen yet (Build tab){/if}</div>
                {#each opts as o (o)}<div><RulesText pack={pack!} id={o} />{#if (character.build?.n?.[o] ?? 1) > 1}<span class="small"> ×{character.build?.n?.[o]}</span>{/if}</div>{/each}
              {/if}
            </div>
          {/if}
        </div>
        {#if onroll && (g.key === "spells" || g.key === "maneuvers")}
          <button class="roll" title="Opens the Dice window with the {g.key === "spells" ? "Spell" : "Martial"} Check ready{/MP|SP/.test(it.cost ?? "") ? ` and takes the ${it.cost?.replace(/^\d+ AP \+ /, "")}` : ""}" onclick={() => onroll(it.n, g.key === "spells" ? "spell" : "maneuver", id)}>
            🎲 {g.key === "spells" ? "Spell" : "Martial"} {sign(check)}
          </button>
        {/if}
      </div>
    {/each}
  </div>
{/each}

<style>
  h3 { font-size: 13px; margin: 12px 0 4px; }
  .list { display: flex; flex-direction: column; gap: 3px; }
  .item { display: flex; gap: 6px; align-items: flex-start; }
  .grow { flex: 1; min-width: 0; }
  .meta { margin-left: 6px; }
  .opts { margin: 1px 0 4px 12px; padding-left: 8px; border-left: 2px solid var(--line); }
  .small { font-size: 11px; }
  .roll { padding: 1px 8px; font-size: 12px; white-space: nowrap; }
</style>

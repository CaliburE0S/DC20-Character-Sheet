<script lang="ts">
  // Character creator and level up. All numbers come from the ruleset's
  // compendium index; rules text loads on demand from dc20rpg, or (0.11)
  // each item shows its rulebook page.
  import type { ComputedSheet } from "../engine";
  import type { Character } from "../engine/character";
  import { activeTraits, buildAncestry, buildClass, emptyBuild, grantedFeatures, levelGains, subclassFeatures, type Build } from "../engine/build";
  import RulesText from "./RulesText.svelte";

  let { character, sheet, editable, onchange, ongo }: {
    character: Character;
    sheet: ComputedSheet;
    editable: boolean;
    onchange: (c: Character) => void;
    ongo: (tab: "Main" | "Skills") => void;
  } = $props();

  const rs = $derived(sheet.ruleset);
  const pack = $derived(rs.pack!);
  const b = $derived(character.build);
  const cls = $derived(buildClass(character, rs));
  const anc = $derived(buildAncestry(character, rs));
  const v = $derived(sheet.values);
  const name = (id: string) => pack.items[id]?.n ?? id;

  function setBuild(patch: Partial<Build>) {
    onchange({ ...character, build: { ...(character.build ?? emptyBuild()), ...patch } });
  }
  // Picking also fills the Ancestry / Class name fields at the top of the sheet.
  function pickAncestry(id: string) {
    const a = pack.ancestries.find((x) => x.id === id);
    onchange({ ...character, ...(a ? { ancestry: a.name } : {}), build: { ...(character.build ?? emptyBuild()), ancestry: id || undefined } });
  }
  function pickClass(id: string) {
    const c = pack.classes.find((x) => x.id === id);
    onchange({ ...character, ...(c ? { className: c.name } : {}), build: { ...(character.build ?? emptyBuild()), class: id || undefined } });
  }
  function togglePick(id: string, on: boolean) {
    const picks = new Set(b?.picks ?? []);
    if (on) picks.add(id); else picks.delete(id);
    setBuild({ picks: [...picks] });
  }
  function toggleTrait(id: string, on: boolean) {
    const t = new Set(b?.traits ?? []);
    if (on) t.add(id); else t.delete(id);
    setBuild({ traits: [...t] });
  }
  let allTraits = $state(false);
  const traitRows = $derived(
    allTraits
      ? pack.ancestries.flatMap((a) => a.traits.map((t) => ({ ...t, from: a.name })))
      : (anc?.traits ?? []).map((t) => ({ ...t, from: anc!.name })),
  );
  const active = $derived(new Set(activeTraits(character, rs)));
  const granted = $derived(grantedFeatures(character, rs));
  const typedBases = $derived(cls && (character.resources.hpBase || character.resources.spBase || character.resources.mpBase));

  const POINT_ROWS: { k: string; label: string; tab: "Main" | "Skills" | null }[] = [
    { k: "attr", label: "Attributes", tab: "Main" }, { k: "skill", label: "Skills", tab: "Skills" },
    { k: "trade", label: "Trades", tab: "Skills" }, { k: "ancestry", label: "Ancestry", tab: null },
  ];
  const left = (k: string) => v[`points.${k}.left`];
  const max = (k: string) => v[`points.${k}.max`];

  // Pickers: talents, maneuvers, techniques, spells.
  const LISTS = $derived([
    { key: "talents", label: "Talents", ids: [...pack.talents.filter((id) => !pack.items[id]?.src || pack.items[id].src === cls?.key), ...Object.entries(pack.items).filter(([, i]) => i.t === "class" && i.src === cls?.key && /talent/i.test(i.n)).map(([id]) => id)] },
    { key: "maneuvers", label: "Maneuvers", ids: pack.maneuvers },
    { key: "techniques", label: "Techniques", ids: pack.techniques },
    { key: "spells", label: "Spells", ids: pack.spells },
  ]);
  const picked = (ids: string[]) => (b?.picks ?? []).filter((id) => ids.includes(id));
  const subFeatures = $derived(subclassFeatures(character, rs));
  const fromBook = $derived(!!pack.source.book);

  let confirmLevel = $state(false);
  const next = $derived(character.level + 1);
  const gains = $derived(levelGains(character, rs, rs.buildRules!, next));
</script>

{#if !b}
  <p>The creator fills in HP, Stamina and Mana from your class, tracks the points you can spend, and lists your class features, traits, talents, maneuvers and spells{fromBook ? " with their rulebook pages" : " with their full rules text"}.</p>
  {#if editable}<button class="primary" onclick={() => setBuild({})}>Use the character creator</button>{/if}
  <p class="muted small">Your current numbers stay as they are until you pick a class.</p>
{:else}
  <h2>Points</h2>
  <div class="points">
    {#each POINT_ROWS as { k, label, tab }}
      <div class="pt" class:over={left(k) < 0} class:done={left(k) === 0}>
        <b>{left(k)}</b> <span>of {max(k)} {label} left</span>
        {#if tab && editable}<button class="link" onclick={() => tab && ongo(tab)}>spend</button>{/if}
      </div>
    {/each}
  </div>
  <p class="muted small">Attributes start at −2; each point raises one by 1 (max +3 at level 1). Skill points add Intelligence.</p>

  <h2>Ancestry</h2>
  <div class="row">
    <select value={b.ancestry ?? ""} disabled={!editable} onchange={(e) => pickAncestry(e.currentTarget.value)}>
      <option value="">Choose ancestry…</option>
      {#each pack.ancestries as a}<option value={a.id}>{a.name}</option>{/each}
    </select>
    <label class="inline"><input type="checkbox" bind:checked={allTraits} /> traits from all ancestries</label>
  </div>
  {#if traitRows.length}
    <div class="list">
      {#each traitRows as t (t.id + t.from)}
        <div class="item">
          <input type="checkbox" checked={active.has(t.id)} disabled={!editable || t.mandatory} onchange={(e) => toggleTrait(t.id, e.currentTarget.checked)} />
          <span class="cost" title="Ancestry points">{t.cost}</span>
          <div class="grow"><RulesText {pack} id={t.id} />{#if allTraits}<span class="muted small"> {t.from}</span>{/if}{#if t.mandatory}<span class="muted small"> (always)</span>{/if}</div>
        </div>
      {/each}
    </div>
  {/if}

  <h2>Class</h2>
  <div class="row">
    <select value={b.class ?? ""} disabled={!editable} onchange={(e) => pickClass(e.currentTarget.value)}>
      <option value="">Choose class…</option>
      {#each pack.classes as c}<option value={c.id}>{c.name}</option>{/each}
    </select>
    {#if cls}<RulesText {pack} id={cls.id} label="Class text" />{/if}
  </div>
  {#if typedBases}
    <p class="note">You also have HP {character.resources.hpBase}, Stamina {character.resources.spBase}, Mana {character.resources.mpBase} typed in under "Maximums and thresholds". They're added on top of the class values.
      {#if editable}<button onclick={() => onchange({ ...character, resources: { ...character.resources, hpBase: 0, spBase: 0, mpBase: 0 } })}>Clear typed values</button>{/if}</p>
  {/if}
  {#if cls}
    <p class="muted small">From your class at level {character.level}: HP {cls.scaling.hp.slice(0, character.level).reduce((t, n) => t + n, 0)}, Stamina {cls.scaling.sp.slice(0, character.level).reduce((t, n) => t + n, 0)}, Mana {cls.scaling.mp.slice(0, character.level).reduce((t, n) => t + n, 0)}.</p>
    <h3>Class features</h3>
    {#each cls.levels.filter((l) => l.level <= character.level) as l}
      <div class="lvl muted small">Level {l.level}{l.choose ? `: ${l.name !== "Class Features" ? `${l.name}, ` : ""}choose ${l.choose}` : ""}</div>
      <div class="list">
        {#each l.items as id}
          <div class="item">
            {#if l.choose}<input type="checkbox" checked={b.picks.includes(id)} disabled={!editable || (!b.picks.includes(id) && picked(l.items).length >= l.choose)} onchange={(e) => togglePick(id, e.currentTarget.checked)} />{/if}
            <div class="grow"><RulesText {pack} id={id} /></div>
          </div>
        {/each}
      </div>
    {/each}
    {#each subFeatures as f}
      <div class="lvl muted small">Level {f.level} (subclass)</div>
      <div class="list">
        {#each f.items as id}<div class="item"><div class="grow"><RulesText {pack} id={id} /></div></div>{/each}
      </div>
    {/each}
    {#if character.level > Math.max(...cls.levels.map((l) => l.level), ...(cls.subclasses ?? []).flatMap((s) => s.features.map((f) => f.level)))}
      <p class="muted small">The {rs.label} data lists class features up to level {Math.max(...cls.levels.map((l) => l.level))}. Add later features in the Features tab.</p>
    {/if}
  {/if}

  {#each LISTS as list}
    {@const mine = picked(list.ids)}
    {#if mine.length || max(list.key) > 0}
      <h3>{list.label} <span class="muted small">{mine.length} of {max(list.key)}</span></h3>
      <div class="list">
        {#each mine as id (id)}
          <div class="item"><div class="grow"><RulesText {pack} {id} />{#if pack.items[id]?.school}<span class="muted small"> {pack.items[id].school}</span>{/if}</div>
            {#if editable}<button class="mini" title="Remove" onclick={() => togglePick(id, false)}>×</button>{/if}</div>
        {/each}
      </div>
      {#if editable}
        <select value="" onchange={(e) => { if (e.currentTarget.value) togglePick(e.currentTarget.value, true); e.currentTarget.value = ""; }}>
          <option value="">Add {list.label.toLowerCase().replace(/s$/, "")}…</option>
          {#each list.ids.filter((id) => !b.picks.includes(id)) as id}<option value={id}>{name(id)}{pack.items[id]?.school ? ` (${pack.items[id].school})` : ""}</option>{/each}
        </select>
      {/if}
    {/if}
  {/each}

  {#if cls && editable && character.level < 20}
    <h2>Level up</h2>
    {#if !confirmLevel}
      <button class="primary" onclick={() => (confirmLevel = true)}>Level up to {next}</button>
    {:else if gains}
      <div class="note">
        <b>Level {next} gives:</b>
        <ul>
          {#if gains.hp}<li>+{gains.hp} max HP</li>{/if}
          {#if gains.sp}<li>+{gains.sp} max Stamina</li>{/if}
          {#if gains.mp}<li>+{gains.mp} max Mana</li>{/if}
          {#if gains.attr}<li>{gains.attr} Attribute point{gains.attr > 1 ? "s" : ""}</li>{/if}
          {#if gains.skill}<li>{gains.skill} Skill point{gains.skill > 1 ? "s" : ""}</li>{/if}
          {#if gains.trade}<li>{gains.trade} Trade point{gains.trade > 1 ? "s" : ""}</li>{/if}
          {#if gains.ancestry}<li>{gains.ancestry} Ancestry points</li>{/if}
          {#if gains.maneuvers}<li>{gains.maneuvers} more Maneuver{gains.maneuvers > 1 ? "s" : ""} known</li>{/if}
          {#if gains.spells}<li>{gains.spells} more Spell{gains.spells > 1 ? "s" : ""} known</li>{/if}
          {#if gains.talent}<li>A Talent</li>{/if}
          {#each gains.features as id}<li>{name(id)}</li>{/each}
          {#each gains.choices as c}<li>Choose: {c}</li>{/each}
          {#if next === 5 || next === 10 || next === 15 || next === 20}<li>Skill mastery limit goes up</li>{/if}
        </ul>
        <p class="muted small">Your current HP goes up by the max HP gained. Spend the new points afterwards.</p>
        <button class="primary" onclick={() => { onchange({ ...character, level: next, resources: { ...character.resources, hp: character.resources.hp + (gains?.hp ?? 0) } }); confirmLevel = false; }}>Confirm level {next}</button>
        <button onclick={() => (confirmLevel = false)}>Cancel</button>
      </div>
    {/if}
  {/if}

  {#if editable}
    <details class="small stop"><summary>Stop using the creator</summary>
      <p class="muted">Your class, ancestry and picks are removed and HP/Stamina/Mana go back to the typed values. Attributes, skills and everything else stay.</p>
      <button onclick={() => { const { build: _drop, ...rest } = character; onchange(rest as Character); }}>Stop using the creator</button>
    </details>
  {/if}
  {#if fromBook}
    <p class="muted small">Names, numbers and page numbers from the {pack.source.book}. Numbers that depend on an option you pick (such as a Divine Domain or Favored Terrain) aren't added automatically; use Modifiers for those.</p>
  {:else}
    <p class="muted small">Names and numbers from the DC20 Foundry system (dc20rpg {pack.source.ref}); text loads from its GitHub repository.</p>
  {/if}
{/if}

<style>
  .points { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
  .pt { border: 1px solid var(--line); border-radius: 8px; padding: 6px 8px; font-size: 12px; background: var(--panel); display: flex; gap: 6px; align-items: baseline; }
  .pt b { font-size: 16px; }
  .pt.done b { color: var(--muted); }
  .pt.over { border-color: var(--warn); }
  .pt.over b { color: var(--warn); }
  .pt .link { margin-left: auto; }
  .list { display: flex; flex-direction: column; gap: 2px; margin: 4px 0 8px; }
  .item { display: flex; gap: 6px; align-items: flex-start; }
  .item input { width: auto; margin-top: 3px; }
  .cost { min-width: 18px; text-align: center; font-size: 11px; border: 1px solid var(--line); border-radius: 4px; color: var(--muted); }
  .grow { flex: 1; min-width: 0; }
  .inline { flex-direction: row; align-items: center; gap: 4px; font-size: 11px; white-space: nowrap; }
  .inline input { width: auto; }
  .row { display: flex; gap: 8px; align-items: center; }
  .row select { flex: 1; }
  .note { border: 1px solid var(--line); border-radius: 8px; padding: 8px; font-size: 12px; }
  .lvl { margin-top: 6px; }
  h3 { font-size: 13px; margin: 12px 0 4px; }
  .mini { padding: 0 6px; }
  .small { font-size: 11px; }
  .stop { margin-top: 16px; }
  .link { border: none; background: none; color: var(--accent); padding: 0; cursor: pointer; font-size: 11px; }
</style>

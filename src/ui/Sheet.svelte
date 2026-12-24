<script lang="ts">
  import { computeSheet } from "../engine";
  import { type AttributeKey, type Character, type Resources } from "../engine/character";
  import ItemSlots from "./ItemSlots.svelte";
  import StatTile from "./StatTile.svelte";
  import ModifierList from "./ModifierList.svelte";
  import ResourcePanel from "./ResourcePanel.svelte";
  import EquipmentList from "./EquipmentList.svelte";
  import FeatureList from "./FeatureList.svelte";
  import CreatorItems from "./CreatorItems.svelte";
  import RulesText from "./RulesText.svelte";
  import { featureLanguages, startBuild } from "../engine/build";
  import { leftToDo } from "./readiness";
  import type { RollRequest } from "./roll";
  import ConditionList from "./ConditionList.svelte";
  import ActiveStates from "./ActiveStates.svelte";
  import { payCost } from "../engine/resources";
  import HelpTab from "./HelpTab.svelte";
  import BuildTab from "./BuildTab.svelte";
  import { switchRuleset, type Ruleset } from "../engine";
  import { rollEffects, rollScopes } from "../engine/conditions";

  let { character, editable, onchange, onroll, rulesets = [] }: {
    character: Character;
    editable: boolean;
    onchange: (c: Character) => void;
    onroll?: (r: RollRequest) => void;
    /** Rules versions this sheet may switch to (more than one only when the GM allows preview rules). */
    rulesets?: Ruleset[];
  } = $props();

  // All rules math happens in the engine; this component only displays it.
  const sheet = $derived(computeSheet(character));
  const rs = $derived(sheet.ruleset);
  const TABS = $derived(["Main", "Combat", "Skills", ...(rs.pack ? ["Build"] : []), "Features", "Modifiers", "Gear", "Help"] as const);
  let tab = $state<string>("Main");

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
  function setOverride(key: string, value: number | null) {
    const o = { ...character.overrides };
    if (value === null) delete o[key]; else o[key] = value;
    onchange({ ...character, overrides: o });
  }
  const stats = (group: string) => rs.layout.find((g) => g.group === group)?.stats ?? [];
  const allStats = $derived(rs.layout.flatMap((g) => g.stats));
  const mainGroups = $derived(rs.layout.filter((g) => !["Skills", "Resources"].includes(g.group)));
  // Which stats can be rolled with a d20 (checks and saves; not defenses or maxima).
  const rollable = (key: string) => /^(save\.|skill\.|attr\.)/.test(key) || ["initiative", "attack"].includes(key);
  const MASTERY = ["—", "Novice", "Adept", "Expert", "Master", "Grandmaster"];
  const sign = (n: number) => (n >= 0 ? `+${n}` : `${n}`);
  // Conditions on the character can add ADV/DisADV (preselected in Dice) and notes.
  function conds(key: string) {
    const e = rollEffects(character, rs, rollScopes(rs, key, sheet.values));
    return { edge: e.edge, notes: [...(e.autoFail ? [e.autoFail] : []), ...e.reasons, ...e.ask] };
  }
  const attack = (label: string, modifier: number, damage: string) =>
    onroll?.({ kind: "attack", label: `${character.name}: ${label}`, modifier, damage, ...conds("attack") });
  // Spells and maneuvers roll the Spell Check / Martial Check as an attack (shows Hit/Heavy/Brutal).
  // Spell Attacks carry their Hit damage so the result shows Heavy/Brutal damage too.
  // Rolling also pays the base MP/SP cost (enhancements are adjusted by hand).
  const castOrPerform = (name: string, kind: "spell" | "maneuver", id: string) => {
    if (!onroll) return;
    const it = rs.pack?.items[id];
    const paid = editable ? payCost(character, it?.cost) : { character, notes: [] };
    if (paid.character !== character) onchange(paid.character);
    const label = `${name} (${kind === "spell" ? "Spell" : "Martial"} Check)`;
    const c = conds("attack");
    onroll({ kind: "attack", label: `${character.name}: ${label}`, modifier: sheet.values.attack ?? 0, damage: (kind === "spell" ? it?.dmg : undefined) ?? "", edge: c.edge, notes: [...paid.notes, ...c.notes] });
  };
  const hasPicks = $derived(!!rs.pack && !!character.build && (character.build.picks ?? []).some((id) => rs.pack!.spells.includes(id) || rs.pack!.maneuvers.includes(id)));
  const roll = (label: string, modifier: number, key: string) =>
    onroll?.({ kind: "check", label: `${character.name}: ${label}`, modifier, ...conds(key) });
  // Rules versions offered in the header: the allowed ones, plus this sheet's own.
  const rulesChoices = $derived(rulesets.some((r) => r.id === rs.id) ? rulesets : [rs, ...rulesets]);
  let confirmRules = $state<string | null>(null);
  function setSavePoints(key: string, n: number) {
    const sp = { ...character.savePoints };
    if (n) sp[key] = n; else delete sp[key];
    set("savePoints", sp);
  }
</script>


{#snippet tile(s: { key: string; label: string })}
  <StatTile label={s.label} help={rs.help?.(s.key)} b={sheet.breakdown[s.key]} {editable} onoverride={(v) => setOverride(s.key, v)}
    onroll={onroll && rollable(s.key) ? () => (s.key === "attack" ? attack(s.label, sheet.values[s.key], "") : roll(s.label + (s.key.startsWith("save.") ? " save" : ""), sheet.values[s.key], s.key)) : undefined} />
{/snippet}

{#snippet groupTiles(g: Ruleset["layout"][number])}
  <h2>{g.group}</h2>
  <div class="tiles" style={g.columns ? `grid-template-columns: repeat(${g.columns}, 1fr)` : undefined}>
    {#each g.stats as s}
      <div class="cell" style={s.span ? `grid-column: span ${s.span}` : undefined}>{@render tile(s)}</div>
    {/each}
  </div>
{/snippet}

{#snippet conditionsBlock()}
  <ConditionList conditions={character.conditions} ruleset={rs} {editable} onchange={(c) => set("conditions", c)}
    auto={character.conditionEffects !== false}
    onauto={(on) => onchange({ ...character, conditionEffects: on ? undefined : false })} />
  <ActiveStates {character} {sheet} {editable} {onchange} />
{/snippet}

{#snippet attacksBlock()}
    <h2>Attacks</h2>
  {#each sheet.attacks as a (a.id)}
    <div class="attack row">
      <span class="grow"><b>{a.name}</b> {#if a.damage}<span class="muted">{a.damage}</span>{/if}
        <span class="muted small math">Attack check {sign(a.base)}{#if a.weaponBonus} {sign(a.weaponBonus)} weapon{/if}</span></span>
      {#if onroll}
        <button onclick={() => attack(`${a.name} attack`, a.attack, a.damage)}>🎲 Attack {sign(a.attack)}</button>
        {#if a.damage && /\d\s*d\s*\d/i.test(a.damage)}<button onclick={() => onroll?.({ kind: "damage", label: `${character.name}: ${a.name} damage`, formula: a.damage })}>Damage</button>{/if}
      {:else}
        <span>Attack {sign(a.attack)}</span>
      {/if}
    </div>
  {:else}
    <p class="muted small">Equip a weapon in Gear (with its damage, like "2 slashing") to list it here. The Attack tile above rolls a plain attack check.</p>
  {/each}
  {#if onroll}<p class="muted small">After you roll, the result shows which defense each hit tier beats and the damage.</p>{/if}
{/snippet}

<section>
  <div class="grid3">
    <label class="wide">Name<input value={character.name} disabled={!editable} oninput={(e) => set("name", e.currentTarget.value)} /></label>
    <label>Ancestry<input value={character.ancestry} disabled={!editable} oninput={(e) => set("ancestry", e.currentTarget.value)} /></label>
    <label>Class<input value={character.className} disabled={!editable} oninput={(e) => set("className", e.currentTarget.value)} /></label>
    <label>Level<input type="number" min="0" max="20" value={character.level} disabled={!editable}
      oninput={(e) => { const n = int(e.currentTarget.value); if (n !== null) set("level", n); }}
      onblur={(e) => (e.currentTarget.value = String(character.level))} /></label>
  </div>

  {#if sheet.warnings.length}
    <ul class="warnings">{#each sheet.warnings as w}<li>{w}</li>{/each}</ul>
  {/if}

  <nav class="subtabs">
    {#each TABS as t}<button class:active={tab === t} onclick={() => (tab = t)}>{t}</button>{/each}
  </nav>

  {#if tab === "Main"}
    {#if rs.pack && !character.build && editable}
      <div class="starthere">
        <b>New character?</b> The creator walks you through it step by step, in the rulebook's order, and fills in the numbers for you.
        <button class="primary" onclick={() => { onchange(startBuild(character)); tab = "Build"; }}>Build my character</button>
      </div>
    {/if}
    {#if rs.pack && character.build}
      {@const todo = leftToDo(character, sheet)}
      {#if todo.length}
        <div class="ready todo">
          <b>Not ready to play yet:</b> {todo.join(", ")}.
          {#if editable}<button onclick={() => (tab = "Build")}>Finish in Build</button>{/if}
        </div>
      {:else if character.level === 1}
        <div class="ready ok"><b>✓ Ready to play.</b> Everything is spent and chosen.</div>
      {/if}
    {/if}
    <h2>Attributes</h2>
    <div class="attrs">
      {#each rs.attributes as a}
        {@const final = sheet.values[`attr.${a.key}`]}
        {@const check = sheet.values[`check.${a.key}`] ?? final}
        <div class="attr">
          <span class="lbl">{a.label}</span>
          <input type="number" value={character.attributes[a.key as AttributeKey]} disabled={!editable}
            oninput={(e) => setAttr(a.key, e.currentTarget.value)}
            onblur={(e) => (e.currentTarget.value = String(character.attributes[a.key as AttributeKey]))} />
          {#if final !== character.attributes[a.key as AttributeKey]}<span class="final">→ {final}</span>{/if}
          {#if onroll}<button class="die" title="Roll {a.label} check" onclick={() => roll(`${a.label} check`, check, `check.${a.key}`)}>🎲 {sign(check)}</button>{/if}
          {#if rs.savePoints}
            <label class="sp" title="Save Points on this attribute's save (up to {rs.savePoints.perAttributeMax})">Save pts
              <select value={character.savePoints[a.key] ?? 0} disabled={!editable} onchange={(e) => setSavePoints(a.key, Number(e.currentTarget.value))}>
                {#each Array.from({ length: rs.savePoints.perAttributeMax + 1 }, (_, i) => i) as i}<option value={i}>{i}</option>{/each}
              </select></label>
          {/if}
        </div>
      {/each}
    </div>

    {#if rs.savePoints}
      <p class="muted small" class:over={sheet.values["savePoints.left"] < 0}>Save Points left: {sheet.values["savePoints.left"]} of {sheet.values["savePoints.max"]}</p>
    {/if}

    <h2>Resources</h2>
    <ResourcePanel {character} {sheet} {editable} {onchange} {onroll} />

    <h2>Conditions</h2>
    {@render conditionsBlock()}

    {#each mainGroups as g}
      {@render groupTiles(g)}
    {/each}

    {@render attacksBlock()}

    {#if rs.help}
      <details class="derived glossary">
        <summary>What do these numbers mean?</summary>
        <dl>
          {#each [...rs.resources.filter((r) => !r.optional || (r.max && (sheet.values[r.max] ?? 0) > 0)).map((r) => ({ key: r.key as string, label: r.label })), ...rs.layout.flatMap((g) => g.stats)].filter((x, i, all) => all.findIndex((y) => rs.help?.(y.key) === rs.help?.(x.key)) === i) as t (t.key)}
            {@const h = rs.help(t.key)}
            {#if h}<dt>{t.key.startsWith("save.") ? "Saves" : t.key.endsWith(".heavy") ? "Heavy" : t.key.endsWith(".brutal") ? "Brutal" : t.label}</dt><dd>{h}</dd>{/if}
          {/each}
        </dl>
        <p class="muted small">Tap any number on the sheet to see this line and how the number is worked out.</p>
      </details>
    {/if}
    <details class="derived">
      <summary>Maximums and thresholds</summary>
      <div class="tiles">
        {#each stats("Resources") as s}
          <StatTile label={s.label} help={rs.help?.(s.key)} b={sheet.breakdown[s.key]} {editable} onoverride={(v) => setOverride(s.key, v)} />
        {/each}
      </div>
      <div class="bases">
        <label>HP from class & ancestry<input type="number" value={character.resources.hpBase} disabled={!editable} oninput={(e) => setRes("hpBase", e.currentTarget.value)} onblur={(e) => (e.currentTarget.value = String(character.resources.hpBase))} /></label>
        <label>Stamina from class<input type="number" value={character.resources.spBase} disabled={!editable} oninput={(e) => setRes("spBase", e.currentTarget.value)} onblur={(e) => (e.currentTarget.value = String(character.resources.spBase))} /></label>
        <label>Mana from class<input type="number" value={character.resources.mpBase} disabled={!editable} oninput={(e) => setRes("mpBase", e.currentTarget.value)} onblur={(e) => (e.currentTarget.value = String(character.resources.mpBase))} /></label>
      </div>
    </details>
  {:else if tab === "Combat"}
    <ResourcePanel {character} {sheet} {editable} {onchange} {onroll} />
    <h2>Conditions</h2>
    {@render conditionsBlock()}
    <div class="tiles combat-top" style="grid-template-columns: repeat({rs.combat.stats.length}, 1fr)">
      {#each rs.combat.stats as key}
        {@const s = allStats.find((x) => x.key === key)}
        {#if s}<div class="cell">{@render tile(s)}</div>{/if}
      {/each}
    </div>
    {#each rs.combat.groups as name}
      {@const g = rs.layout.find((x) => x.group === name)}
      {#if g}{@render groupTiles(g)}{/if}
    {/each}
    {@render attacksBlock()}
    {#if rs.pack?.actions}
      <details class="trades turn">
        <summary>Your turn: what you can do</summary>
        <p class="muted small">You have 4 AP each round and get them back at the end of your turn{sheet.values["sp.max"] > 0 ? `, along with half your max Stamina (${Math.ceil(sheet.values["sp.max"] / 2)})` : ""}. On your first turn you can also move your Starting Movement ({sheet.values.startingMovement} Spaces) for free.</p>
        {#each rs.pack.actions as g (g.group)}
          <div class="agroup"><span class="muted small">{g.group}:</span>
            {#each g.items as id, i (id)}{i ? " · " : ""}<RulesText pack={rs.pack} {id} />{/each}</div>
        {/each}
        <p class="muted small">Click an action to read how it works.</p>
      </details>
    {/if}
    {#if hasPicks}
      <h2>Spells & maneuvers</h2>
      <CreatorItems {character} {sheet} only={["maneuvers", "spells"]} onroll={onroll ? castOrPerform : undefined} />
    {/if}
  {:else if tab === "Skills"}
    <div class="skills">
      {#each rs.skills as s}
        {@const val = sheet.values[`skill.${s.key}`]}
        <div class="skill row">
          <span class="grow">{s.label} <span class="muted">({s.attribute === "prime" ? "Prime" : s.attribute.toUpperCase()})</span></span>
          <select value={character.skills[s.key] ?? 0} disabled={!editable}
            onchange={(e) => set("skills", { ...character.skills, [s.key]: Number(e.currentTarget.value) })}>
            {#each MASTERY as m, i}<option value={i}>{m}</option>{/each}
          </select>
          {#if sheet.values[`passive.${s.key}`] !== undefined}<span class="passive" title="Passive {s.label}">{sheet.values[`passive.${s.key}`]}</span>{/if}
          {#if onroll}
            <button class="skillval" class:ov={sheet.breakdown[`skill.${s.key}`]?.override !== undefined} title="Roll {s.label}" onclick={() => roll(s.label, val, `skill.${s.key}`)}>{sign(val)}</button>
          {:else}
            <span class="skillval" class:ov={sheet.breakdown[`skill.${s.key}`]?.override !== undefined}>{sign(val)}</span>
          {/if}
        </div>
      {/each}
    </div>
    {#if rs.skills.some((s) => sheet.values[`passive.${s.key}`] !== undefined)}<p class="muted small">The small number is the passive value (modifier + 10).</p>{/if}
    {#if rs.trades.length}
      {@const trained = rs.trades.filter((t) => (character.skills[`trade.${t.key}`] ?? 0) > 0)}
      <details class="trades" open={trained.length > 0}>
        <summary>Trades{trained.length ? ` (${trained.length} trained)` : ""}</summary>
        <div class="skills">
          {#each rs.trades as t}
            {@const val = sheet.values[`trade.${t.key}`]}
            <div class="skill row">
              <span class="grow">{t.label} <span class="muted">({t.attributes.map((x) => x.toUpperCase()).join("/")})</span></span>
              <select value={character.skills[`trade.${t.key}`] ?? 0} disabled={!editable}
                onchange={(e) => set("skills", { ...character.skills, [`trade.${t.key}`]: Number(e.currentTarget.value) })}>
                {#each MASTERY as m, i}<option value={i}>{m}</option>{/each}
              </select>
              {#if rs.skills.some((x) => sheet.values[`passive.${x.key}`] !== undefined)}<span class="passive" style="visibility: hidden">00</span>{/if}
              {#if onroll}
                <button class="skillval" title="Roll {t.label}" onclick={() => roll(t.label, val, `trade.${t.key}`)}>{sign(val)}</button>
              {:else}
                <span class="skillval">{sign(val)}</span>
              {/if}
            </div>
          {/each}
        </div>
      </details>
    {/if}
    {#if rs.languages?.length}
      {@const given = featureLanguages(character, rs)}
      {@const known = rs.languages.filter((l) => l.free || given.has(l.key) || (character.skills[`lang.${l.key}`] ?? 0) > 0)}
      {@const left = sheet.values["points.language.left"]}
      <details class="trades" open>
        <summary>Languages ({known.map((l) => l.label).join(", ")}){#if left !== undefined && left !== 0}<span class="warn">&nbsp;· {left > 0 ? `${left} Language Point${left > 1 ? "s" : ""} left` : `${-left} too many`}</span>{/if}</summary>
        <div class="skills">
          {#each rs.languages as l}
            <div class="skill row">
              <span class="grow">{l.label} <span class="muted">({l.group})</span></span>
              {#if l.free}<span class="muted small">Fluent (everyone)</span>
              {:else if given.has(l.key)}<span class="muted small">Fluent ({given.get(l.key)})</span>
              {:else}
                <select value={character.skills[`lang.${l.key}`] ?? 0} disabled={!editable}
                  onchange={(e) => set("skills", { ...character.skills, [`lang.${l.key}`]: Number(e.currentTarget.value) })}>
                  <option value={0}>—</option><option value={1}>Limited (1)</option><option value={2}>Fluent (2)</option>
                </select>
              {/if}
            </div>
          {/each}
        </div>
        <p class="muted small">Limited: you can make a Language Check to understand or be understood. Fluent: no check needed. Each level costs 1 Language Point.</p>
      </details>
    {/if}
    <p class="muted small">To add a bonus to a skill, use the Modifiers tab.</p>
  {:else if tab === "Build" && rs.pack}
    <BuildTab {character} {sheet} {editable} {onchange} ongo={(t) => (tab = t)} />
  {:else if tab === "Features"}
    {#if rs.pack && character.build}
      <CreatorItems {character} {sheet} onroll={onroll ? castOrPerform : undefined} />
      <h2>Other features</h2>
    {/if}
    <FeatureList features={character.features} {editable} onchange={(f) => set("features", f)} />
    <h2>Notes</h2>
    <textarea rows="5" value={character.notes} disabled={!editable} oninput={(e) => set("notes", e.currentTarget.value)}></textarea>
  {:else if tab === "Modifiers"}
    <p class="muted small">Bonuses and penalties from items, features or homebrew. They flow into everything calculated from the stat.</p>
    <ModifierList modifiers={character.modifiers} ruleset={rs} {editable} onchange={(m) => set("modifiers", m)} />
  {:else if tab === "Gear"}
    {#if rs.pack && character.build?.class}
      {@const startId = rs.pack.classes.find((x) => x.id === character.build?.class)?.start}
      {#if startId}<div class="start"><RulesText pack={rs.pack} id={startId} /> <span class="muted small">what you begin with: add it below</span></div>{/if}
    {/if}
    <h2>Equipped</h2>
    <EquipmentList equipment={character.equipment} {editable} onchange={(e) => set("equipment", e)} catalog={rs.equipment} />
    <h2>Items</h2>
    <ItemSlots items={character.items} {editable} onchange={(items) => set("items", items)} />
  {:else if tab === "Help"}
    <HelpTab />
  {/if}

  <p class="muted small">
    Rules: {#if editable && rulesChoices.length > 1}
      <select class="rulespick" value={rs.id} onchange={(e) => { confirmRules = e.currentTarget.value === rs.id ? null : e.currentTarget.value; }}>
        {#each rulesChoices as r}<option value={r.id}>{r.label}</option>{/each}
      </select>
    {:else}{rs.label}{/if}. Click a number to see how it's calculated or to override it.
  </p>
  {#if confirmRules}
    {@const to = rulesChoices.find((r) => r.id === confirmRules)}
    <div class="rulesconfirm">
      <p>Switch this sheet to <b>{to?.label}</b>? Nothing is deleted: anything the new rules don't use is kept and comes back if you switch back.</p>
      {#if to?.notes?.length}<ul>{#each to.notes as n}<li>{n}</li>{/each}</ul>{/if}
      <button class="primary" onclick={() => { onchange(switchRuleset(character, confirmRules!)); confirmRules = null; }}>Switch</button>
      <button onclick={() => (confirmRules = null)}>Cancel</button>
    </div>
  {/if}
  {#if rs.preview && rs.notes?.length}
    <details class="small"><summary>What's different in {rs.label}</summary><ul>{#each rs.notes as n}<li>{n}</li>{/each}</ul></details>
  {/if}
</section>

<style>
  label { display: flex; flex-direction: column; gap: 3px; font-size: 12px; color: var(--muted); }
  .grid3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px; }
  .wide { grid-column: span 3; }
  .subtabs { display: flex; gap: 4px; margin: 12px 0 4px; border-bottom: 1px solid var(--line); }
  .subtabs button { border: none; border-bottom: 2px solid transparent; border-radius: 0; background: none; color: var(--muted); padding: 6px 8px; }
  .subtabs button.active { color: var(--text); border-bottom-color: var(--accent); }
  .attrs { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
  .attr { display: flex; flex-direction: column; align-items: center; gap: 4px; background: var(--panel); border: 1px solid var(--line); border-radius: 8px; padding: 8px; }
  .attr .lbl { font-size: 12px; color: var(--muted); }
  .attr input { text-align: center; font-size: 18px; font-weight: 600; }
  .die { font-size: 12px; padding: 2px 6px; width: 100%; }
  .final { color: var(--accent); font-weight: 600; font-size: 12px; }
  .cell { display: grid; }
  .tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(92px, 1fr)); gap: 6px; }
  .derived { margin-top: 14px; }
  .derived summary { cursor: pointer; color: var(--muted); margin-bottom: 8px; }
  .bases { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-top: 8px; }
  .skills { display: flex; flex-direction: column; gap: 4px; }
  .skill select { width: 130px; }
  .skillval { min-width: 44px; text-align: center; font-weight: 600; }
  .skillval.ov { color: var(--warn); }
  .passive { min-width: 26px; text-align: center; font-size: 11px; color: var(--muted); border: 1px solid var(--line); border-radius: 4px; }
  .glossary dl { display: grid; grid-template-columns: max-content 1fr; gap: 3px 10px; font-size: 12px; margin: 6px 0; }
  .glossary dt { font-weight: 600; }
  .glossary dd { margin: 0; color: var(--muted); }
  .ready { border-radius: 8px; padding: 6px 10px; margin: 8px 0; font-size: 12px; display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
  .ready.todo { border: 1px solid var(--warn); }
  .ready.ok { border: 1px solid var(--ok, #4caf50); }
  .agroup { font-size: 12px; margin: 3px 0; line-height: 1.6; }
  .starthere { border: 1px solid var(--accent); border-radius: 8px; padding: 8px 10px; margin: 8px 0; font-size: 12px; display: flex; flex-direction: column; gap: 6px; align-items: flex-start; }
  .start { border: 1px solid var(--line); border-radius: 8px; padding: 6px 8px; margin: 8px 0; font-size: 12px; }
  .trades { margin-top: 12px; }
  .trades summary { cursor: pointer; color: var(--muted); margin-bottom: 6px; }
  .attr .sp { flex-direction: row; align-items: center; gap: 4px; font-size: 11px; white-space: nowrap; }
  .attr .sp select { padding: 1px 2px; width: auto; }
  .rulespick { display: inline-block; width: auto; padding: 1px 4px; }
  .over { color: var(--warn); }
  .rulesconfirm { border: 1px solid var(--warn); border-radius: 8px; padding: 8px; font-size: 12px; }
  .attack { padding: 6px 0; border-bottom: 1px solid var(--line); }
  .attack .math { display: block; }
  .combat-top { margin-top: 12px; }
  .grow { flex: 1; font-size: 13px; }
  .warnings { color: var(--warn); font-size: 12px; margin: 8px 0; padding-left: 18px; }
  .small { font-size: 11px; margin-top: 12px; }
</style>

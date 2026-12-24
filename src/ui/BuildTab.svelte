<script lang="ts">
  // Character creator and level up. All numbers come from the ruleset's
  // compendium index; rules text loads on demand from dc20rpg, or (0.11)
  // each item shows its rulebook page.
  import { computeSheet, type ComputedSheet } from "../engine";
  import type { Character } from "../engine/character";
  import { STANDARD_ARRAY, baseMasteryLimit, featureLanguages, masteryCap, startBuild, missingReq, activeTraits, buildAncestry, buildClass, emptyBuild, filterLabel, grantedFeatures, levelGains, optionChoices, pickable, pickGrants, subclassFeatures, type Build } from "../engine/build";
  import RulesText from "./RulesText.svelte";
  import Fold from "./Fold.svelte";
  import PickList from "./PickList.svelte";
  import OptionPicker from "./OptionPicker.svelte";

  let { character, sheet, editable, onchange: save, ongo }: {
    character: Character;
    sheet: ComputedSheet;
    editable: boolean;
    onchange: (c: Character) => void;
    ongo: (tab: "Main" | "Skills" | "Gear") => void;
  } = $props();

  // Resources that were full stay full when the creator raises their maximum
  // (so a brand new character starts with full HP, Stamina, Mana and Rest Points).
  const RES = [["hp", "hp.max"], ["sp", "sp.max"], ["mp", "mp.max"], ["restPoints", "restPoints.max"]] as const;
  function onchange(next: Character) {
    const after = computeSheet(next).values;
    const r = { ...next.resources } as Record<string, number>;
    let changed = false;
    for (const [k, m] of RES) {
      const was = sheet.values[m] ?? 0;
      if ((character.resources as unknown as Record<string, number>)[k] === was && r[k] === was && after[m] !== undefined && after[m] !== was) { r[k] = after[m]; changed = true; }
    }
    save(changed ? { ...next, resources: r as unknown as Character["resources"] } : next);
  }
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
    if (on) picks.add(id);
    const n = { ...(b?.n ?? {}) };
    if (!on) {
      picks.delete(id);
      delete n[id];
      for (const o of pack.items[id]?.o?.items ?? []) { picks.delete(o); delete n[o]; } // its options go with it
    }
    setBuild({ picks: [...picks], n });
  }
  // Repeatable talents and options: how many times they're taken.
  function setCount(id: string, k: number) {
    const n = { ...(b?.n ?? {}) };
    if (k > 1) n[id] = Math.min(k, 9); else delete n[id];
    setBuild({ n });
  }
  function toggleTrait(id: string, on: boolean) {
    const t = new Set(b?.traits ?? []);
    const n = { ...(b?.n ?? {}) };
    if (on) t.add(id); else { t.delete(id); delete n[id]; }
    setBuild({ traits: [...t], n });
  }
  let allTraits = $state(false);
  // Traits grouped by ancestry: yours first; a trait shared by several (the
  // general Beast traits) is listed once.
  const traitGroups = $derived.by(() => {
    const list = allTraits ? [...(anc ? [anc] : []), ...pack.ancestries.filter((a) => a.id !== anc?.id)] : anc ? [anc] : [];
    const seen = new Set<string>();
    return list.map((a) => ({ a, traits: a.traits.filter((t) => !seen.has(t.id) && (seen.add(t.id), true)) })).filter((g) => g.traits.length);
  });
  const active = $derived(new Set(activeTraits(character, rs)));
  const granted = $derived(grantedFeatures(character, rs));
  // Options inside features and talents (Monk Stances, Divine Domains...).
  const choices = $derived(new Map(optionChoices(character, rs).map((o) => [o.id, o])));
  const tooLow = (talents: boolean) => [...[...choices.values()].filter((o) => pack.talents.includes(o.id) === talents).flatMap((o) => o.picked),
    ...(talents ? (b?.picks ?? []).filter((id) => pack.talents.includes(id)) : [])]
    .filter((id) => (pack.items[id]?.lv ?? 0) > character.level).map((id) => `${name(id)} needs level ${pack.items[id].lv}`);
  const openOptions = (talents: boolean) => [...choices.values()].filter((o) => o.count < o.max && !o.optional && pack.talents.includes(o.id) === talents).map((o) => `choose ${o.label}${o.max - o.count > 1 ? "s" : ""}`);
  const typedBases = $derived(cls && (character.resources.hpBase || character.resources.spBase || character.resources.mpBase));

  const left = (k: string) => v[`points.${k}.left`];
  const sign = (n: number) => (n >= 0 ? `+${n}` : `${n}`);
  const MASTERY = ["—", "Novice", "Adept", "Expert", "Master", "Grandmaster"];
  const attrLimit = $derived(3 + Math.floor(character.level / 5)); // Attribute Limit (p. 186)
  const skillLimit = $derived(baseMasteryLimit(character.level));
  /** Marks the mastery step that's above the normal limit: what raises it. */
  function limitNote(key: string, i: number): string {
    const cap = masteryCap(character, rs, key);
    if (i <= cap.base) return "";
    return cap.free ? ` (${cap.free})` : " (+1 point for the limit)";
  }
  const METHODS = [{ k: "buy", label: "Point Buy" }, { k: "array", label: "Standard Array" }, { k: "roll", label: "Roll" }] as const;
  const method = $derived(b?.base?.method ?? "buy");
  /** Switch method: attributes reset to the method's starting values. */
  function setMethod(m: string) {
    const keys = rs.attributes.map((a) => a.key);
    if (m === "buy") {
      const { base: _drop, ...rest } = character.build ?? emptyBuild();
      onchange({ ...character, build: rest, attributes: Object.fromEntries(keys.map((k) => [k, -2])) as Character["attributes"] });
    } else {
      const values = m === "array" ? Object.fromEntries(keys.map((k, i) => [k, STANDARD_ARRAY[i]])) : {};
      onchange({ ...character, build: { ...(character.build ?? emptyBuild()), base: { method: m as "array" | "roll", values } },
        attributes: Object.fromEntries(keys.map((k) => [k, values[k] ?? -2])) as Character["attributes"] });
    }
  }
  /** Set one starting value (array: swaps with the attribute that had it). Bonus points already spent stay on top. */
  function setBase(k: string, n: number) {
    const base = character.build?.base;
    if (!base) return;
    const values = { ...base.values };
    const attrs = { ...character.attributes } as Record<string, number>;
    const old = values[k];
    if (base.method === "array" && old !== undefined) {
      const other = Object.keys(values).find((x) => x !== k && values[x] === n);
      if (other) { attrs[other] += old - values[other]; values[other] = old; }
    }
    attrs[k] += n - (old ?? -2);
    values[k] = n;
    onchange({ ...character, attributes: attrs as Character["attributes"], build: { ...(character.build ?? emptyBuild()), base: { ...base, values } } });
  }
  function setAttr(k: string, n: number) { onchange({ ...character, attributes: { ...character.attributes, [k]: n } }); }
  function setSkill(k: string, n: number) { onchange({ ...character, skills: { ...character.skills, [k]: n } }); }
  const bgSummary = $derived([
    ...rs.skills.filter((x) => (character.skills[x.key] ?? 0) > 0).map((x) => x.label),
    ...rs.trades.filter((x) => (character.skills[`trade.${x.key}`] ?? 0) > 0).map((x) => x.label),
    ...(rs.languages ?? []).filter((x) => !x.free && (character.skills[`lang.${x.key}`] ?? 0) > 0).map((x) => x.label),
  ].join(", "));
  const bgAlert = $derived(["skill", "trade", "language"].filter((k) => v[`points.${k}.left`] !== undefined && left(k) !== 0)
    .map((k) => left(k) > 0 ? `${left(k)} ${k}` : `${k} over by ${-left(k)}`).join(", ") + (["skill", "trade", "language"].some((k) => (left(k) ?? 0) > 0) ? " to spend" : ""));
  const max = (k: string) => v[`points.${k}.max`];

  // Pickers: talents, maneuvers, techniques, spells.
  const LISTS = $derived([
    { key: "talents", label: "Talents", noun: "talent", ids: [...pack.talents.filter((id) => !pack.items[id]?.src || pack.items[id].src === cls?.key), ...Object.entries(pack.items).filter(([, i]) => i.t === "class" && i.src === cls?.key && /talent/i.test(i.n)).map(([id]) => id)] },
    { key: "maneuvers", label: "Maneuvers", noun: "maneuver", ids: pack.maneuvers },
    { key: "techniques", label: "Techniques", noun: "technique", ids: pack.techniques },
    { key: "spells", label: "Spells", noun: "spell", ids: pack.spells },
  ]);
  const grants = $derived({ spells: pickGrants(character, rs, "spells"), maneuvers: pickGrants(character, rs, "maneuvers") });
  const allowedFor = (key: string) => (key === "spells" || key === "maneuvers" ? pickable(character, rs, key) : null);
  const groupFor = (key: string) => (id: string) => {
    const it = pack.items[id];
    if (key === "talents") return it?.src ? `${cls?.name ?? "Class"} talents` : "General talents";
    if (key === "maneuvers") return it?.school ? `${it.school} maneuvers` : "Maneuvers";
    if (key === "spells") return it?.school || "Other";
    return "";
  };
  // Spell List choices (Sorcerer source, Spellblade/Warlock schools, or a martial class on the Spellcaster Path).
  const SOURCES = ["Arcane", "Divine", "Primal"];
  const SCHOOLS = $derived([...new Set(pack.spells.map((id) => pack.items[id]?.school).filter((x): x is string => !!x))].sort());
  const listChoice = $derived(cls?.spellList?.choose ?? null);
  const needsListClass = $derived(!!cls && !cls.spellList && (b?.picks ?? []).some((id) => id.startsWith("path.spellcaster")));
  function setOpt(kind: "sources" | "schools", value: string, on: boolean, n: number) {
    const cur = new Set(b?.opts?.[kind] ?? []);
    if (on) cur.add(value); else cur.delete(value);
    setBuild({ opts: { ...(b?.opts ?? {}), [kind]: [...cur].slice(0, n) } });
  }
  const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
  // Yellow notes for folded sections.
  const ancestryAlert = $derived(!b?.ancestry ? "choose an ancestry" : left("ancestry") > 0 ? `${plural(left("ancestry"), "point")} to spend` : left("ancestry") < 0 ? `over by ${-left("ancestry")}` : "");
  const openChoices = $derived(cls ? cls.levels.filter((l) => l.level <= character.level && l.choose && picked(l.items).length < l.choose).map((l) => l.name.toLowerCase()) : []);
  const classAlert = $derived(!b?.class ? "choose a class" : [
    ...openChoices.map((n) => `choose ${n}`),
    ...openOptions(false),
    ...tooLow(false),
    ...((listChoice && (b?.opts?.[listChoice.kind]?.length ?? 0) < listChoice.n) || (needsListClass && !b?.opts?.listClass) ? ["choose your Spell List"] : []),
  ].join(", "));
  function listAlert(key: string): string {
    const l = left(key) ?? 0;
    const bad = key === "spells" || key === "maneuvers" ? grants[key].unassigned.length : 0;
    return [l > 0 ? `${l} to pick` : l < 0 ? `${-l} too many` : "", bad ? `${bad} not allowed` : "", ...(key === "talents" ? [...openOptions(true), ...tooLow(true)] : [])].filter(Boolean).join(", ");
  }
  const picked = (ids: string[]) => (b?.picks ?? []).filter((id) => ids.includes(id));
  const subFeatures = $derived(subclassFeatures(character, rs));
  const fromBook = $derived(!!pack.source.book);

  // Steps in the rulebook's order (Player Character Creation, p. 186-188).
  const openFold = (id: string) => window.dispatchEvent(new CustomEvent("dc20-open-fold", { detail: id }));
  const listsLeft = $derived(LISTS.filter((l) => (left(l.key) ?? 0) > 0 || ((l.key === "spells" || l.key === "maneuvers") && grants[l.key].unassigned.length)).map((l) => l.label.toLowerCase()));
  const steps = $derived.by(() => {
    const bg = ["skill", "trade", "language"].filter((k) => v[`points.${k}.left`] !== undefined && left(k) !== 0);
    return [
      { n: "1", label: "Attributes", done: left("attr") === 0, todo: left("attr") > 0 ? `${plural(left("attr"), "point")} to spend` : left("attr") < 0 ? `over by ${-left("attr")}` : "", go: () => openFold("attributes") },
      { n: "2", label: "Ancestry", done: !!b?.ancestry && left("ancestry") === 0, todo: ancestryAlert, go: () => openFold("ancestry") },
      { n: "3", label: "Background: skills, trades, languages", done: bg.length === 0, todo: bg.map((k) => `${left(k)} ${k === "skill" ? "skill" : k === "trade" ? "trade" : "language"}`).join(", ") + (bg.length ? " points" : ""), go: () => openFold("background") },
      { n: "4", label: "Class, features, spells and maneuvers", done: !!b?.class && !classAlert && listsLeft.length === 0, todo: [classAlert, ...listsLeft.map((l) => `pick ${l}`)].filter(Boolean).join(", "), go: () => openFold(classAlert || !listsLeft.length ? "class" : LISTS.find((l) => listsLeft.includes(l.label.toLowerCase()))!.key) },
      { n: "5", label: "Starting equipment", done: character.equipment.length > 0, todo: character.equipment.length ? "" : "add your gear", go: () => ongo("Gear") },
      { n: "6–9", label: "HP, saves, defenses and combat numbers", done: true, todo: "", note: "worked out for you", go: () => ongo("Main") },
      { n: "10", label: "Name and look", done: !!character.name.trim(), todo: character.name.trim() ? "" : "type a name at the top", go: () => ongo("Main") },
    ];
  });
  const stepsDone = $derived(steps.filter((s) => s.done).length);

  let confirmLevel = $state(false);
  const next = $derived(character.level + 1);
  const gains = $derived(levelGains(character, rs, rs.buildRules!, next));
</script>

{#if !b}
  <p>The creator fills in HP, Stamina and Mana from your class, tracks the points you can spend, and lists your class features, traits, talents, maneuvers and spells{fromBook ? " with their rulebook pages" : " with their full rules text"}.</p>
  {#if editable}<button class="primary" onclick={() => onchange(startBuild(character))}>Use the character creator</button>{/if}
  <p class="muted small">Your current numbers stay as they are until you pick a class.</p>
{:else}
  <Fold id="steps" title="Steps" summary={stepsDone === steps.length ? "✓ all done: ready to play" : `${stepsDone} of ${steps.length} done`} alert={stepsDone === steps.length ? "" : `${steps.length - stepsDone} to go`}>
    <ol class="steps">
      {#each steps as s (s.n)}
        <li class:done={s.done}>
          <button class="step" onclick={s.go}>
            <span class="num">{s.done ? "✓" : s.n}</span>
            <span class="lbl">{s.label}</span>
            {#if s.todo}<span class="todo">{s.todo}</span>{:else if s.note}<span class="muted small">{s.note}</span>{/if}
          </button>
        </li>
      {/each}
    </ol>
    <p class="muted small">The steps follow Player Character Creation in the rulebook (p. 186). Click a step to go to it.</p>
  </Fold>
  <Fold id="attributes" title="1. Attributes" summary={rs.attributes.map((a) => `${a.label.slice(0, 3)} ${sign(character.attributes[a.key as keyof Character["attributes"]])}`).join(" · ")} alert={left("attr") > 0 ? `${plural(left("attr"), "point")} to spend` : left("attr") < 0 ? `over by ${-left("attr")}` : ""}>
    <div class="row small">
      <span class="muted">Method (p. 12):</span>
      {#each METHODS as m}<label class="inline"><input type="radio" name="attr-method" checked={method === m.k} disabled={!editable} onchange={() => setMethod(m.k)} /> {m.label}</label>{/each}
    </div>
    <div class="attrs">
      {#each rs.attributes as a}
        {@const val = character.attributes[a.key as keyof Character["attributes"]]}
        <div class="attr">
          <span class="lbl">{a.label}</span>
          {#if b.base}
            <select class="small" value={b.base.values[a.key] ?? ""} disabled={!editable} title={b.base.method === "array" ? "Standard Array value" : "Your roll: 1d6 − 3"} onchange={(e) => setBase(a.key, Number(e.currentTarget.value))}>
              {#if b.base.values[a.key] === undefined}<option value="">roll…</option>{/if}
              {#each b.base.method === "array" ? STANDARD_ARRAY : [3, 2, 1, 0, -1, -2] as n}<option value={n}>{sign(n)}</option>{/each}
            </select>
          {/if}
          <div class="stepper">
            {#if editable}<button class="mini" disabled={val <= (b.base?.method === "array" ? (b.base.values[a.key] ?? -2) : -2)} onclick={() => setAttr(a.key, val - 1)}>−</button>{/if}
            <b>{sign(val)}</b>
            {#if editable}<button class="mini" disabled={val >= attrLimit || left("attr") <= 0} onclick={() => setAttr(a.key, val + 1)}>+</button>{/if}
          </div>
        </div>
      {/each}
    </div>
    <p class="muted small"><b>{left("attr")}</b> of {max("attr")} point{max("attr") === 1 ? "" : "s"} left. {#if method === "array"}Give each attribute one of 3, 1, 0 and −2 (choosing a value swaps it), then spend the 2 bonus points{:else if method === "roll"}Roll 1d6 − 3 four times and enter each result, then spend the 2 bonus points. If your highest is still below 3, you may lower another attribute to raise it by the same amount{:else}Each attribute starts at −2 and each point raises it by 1{/if}, up to {sign(attrLimit)} at level {character.level}. Your highest attribute is your Prime.</p>
  </Fold>

  <Fold id="ancestry" title="2. Ancestry" summary={[anc?.name, ...(b.traits ?? []).map(name)].filter(Boolean).join(" · ")} alert={ancestryAlert}>
    <div class="row">
      <select value={b.ancestry ?? ""} disabled={!editable} onchange={(e) => pickAncestry(e.currentTarget.value)}>
        <option value="">Choose ancestry…</option>
        {#each pack.ancestries as a}<option value={a.id}>{a.name}</option>{/each}
      </select>
      <label class="inline"><input type="checkbox" bind:checked={allTraits} /> traits from all ancestries</label>
    </div>
    {#each traitGroups as { a, traits }, gi (a.id)}
      <details class="anc" open={gi === 0 && a.id === anc?.id}>
        <summary>{a.name} traits <span class="muted small">{traits.filter((t) => active.has(t.id)).length ? `${traits.filter((t) => active.has(t.id)).length} taken` : ""}</span></summary>
        <div class="list">
          {#each traits as t (t.id)}
            <div class="item">
              <input type="checkbox" checked={active.has(t.id)} disabled={!editable || t.mandatory} onchange={(e) => toggleTrait(t.id, e.currentTarget.checked)} />
              <span class="cost" title="Ancestry points">{t.cost}</span>
              <div class="grow"><RulesText {pack} id={t.id} />{#if t.mandatory}<span class="muted small"> (always)</span>{/if}
                {#if pack.items[t.id]?.req && missingReq(character, rs, t.id)}<span class="warn small"> needs {pack.items[t.id].req}</span>{/if}</div>
              {#if active.has(t.id) && pack.items[t.id]?.r}
                <span class="times small" title="This trait can be taken more than once">
                  {#if editable}<button class="mini" disabled={(b.n?.[t.id] ?? 1) <= 1} onclick={() => setCount(t.id, (b.n?.[t.id] ?? 1) - 1)}>−</button>{/if}
                  ×{b.n?.[t.id] ?? 1}
                  {#if editable}<button class="mini" disabled={left("ancestry") < t.cost} onclick={() => setCount(t.id, (b.n?.[t.id] ?? 1) + 1)}>+</button>{/if}
                </span>
              {/if}
            </div>
          {/each}
        </div>
      </details>
    {/each}
  </Fold>

  <Fold id="background" title="3. Background" summary={bgSummary} alert={bgAlert}>
    <p class="muted small">Your Background is what you did before adventuring (p. 187): spend Skill, Trade and Language Points on what fits. Skills and Trades can go up to {MASTERY[skillLimit]} at level {character.level}. One step higher ({MASTERY[Math.min(skillLimit + 1, 5)]}) costs 1 extra point to raise that Skill or Trade's limit (p. 21-23), or is free if a trait or feature raises it.</p>
    <h3>Skills <span class="muted small">{left("skill")} of {max("skill")} points left</span></h3>
    <div class="mgrid">
      {#each rs.skills as sk}
        <label class="mrow"><span>{sk.label}</span>
          <select value={character.skills[sk.key] ?? 0} disabled={!editable} onchange={(e) => setSkill(sk.key, Number(e.currentTarget.value))}>
            {#each MASTERY.slice(0, Math.max(masteryCap(character, rs, sk.key).max, character.skills[sk.key] ?? 0) + 1) as m, i}<option value={i}>{m}{limitNote(sk.key, i)}</option>{/each}
          </select></label>
      {/each}
    </div>
    <details class="sub" open={left("trade") > 0}>
      <summary>Trades <span class="muted small">{left("trade")} of {max("trade")} points left</span></summary>
      <div class="mgrid">
        {#each rs.trades as t}
          <label class="mrow"><span>{t.label}</span>
            <select value={character.skills[`trade.${t.key}`] ?? 0} disabled={!editable} onchange={(e) => setSkill(`trade.${t.key}`, Number(e.currentTarget.value))}>
              {#each MASTERY.slice(0, Math.max(masteryCap(character, rs, `trade.${t.key}`).max, character.skills[`trade.${t.key}`] ?? 0) + 1) as m, i}<option value={i}>{m}{limitNote(`trade.${t.key}`, i)}</option>{/each}
            </select></label>
        {/each}
      </div>
    </details>
    {#if rs.languages?.length}
      <details class="sub" open={(left("language") ?? 0) > 0}>
        <summary>Languages <span class="muted small">{left("language")} of {max("language")} points left · Common is free{#each [...featureLanguages(character, rs)] as [k, from]} · {rs.languages?.find((l) => l.key === k)?.label} from {from}{/each}</span></summary>
        <div class="mgrid">
          {#each rs.languages.filter((l) => !l.free && !featureLanguages(character, rs).has(l.key)) as l}
            <label class="mrow"><span>{l.label}</span>
              <select value={character.skills[`lang.${l.key}`] ?? 0} disabled={!editable} onchange={(e) => setSkill(`lang.${l.key}`, Number(e.currentTarget.value))}>
                <option value={0}>—</option><option value={1}>Limited</option><option value={2}>Fluent</option>
              </select></label>
          {/each}
        </div>
      </details>
    {/if}
    <div class="conv small">
      {#each [{ k: "skillToTrade", text: "Skill Points turned into 2 Trade Points each" }, ...(v["points.language.max"] !== undefined ? [{ k: "tradeToLang", text: "Trade Points turned into 2 Language Points each" }] : [])] as row (row.k)}
        {@const n = b.conv?.[row.k as "skillToTrade"] ?? 0}
        <div class="item">
          {#if editable}<button class="mini" disabled={n <= 0} onclick={() => setBuild({ conv: { ...(b.conv ?? {}), [row.k]: n - 1 } })}>−</button>{/if}
          <b>{n}</b>
          {#if editable}<button class="mini" disabled={left(row.k === "skillToTrade" ? "skill" : "trade") <= 0} onclick={() => setBuild({ conv: { ...(b.conv ?? {}), [row.k]: n + 1 } })}>+</button>{/if}
          <span class="muted">{row.text} (p. {row.k === "skillToTrade" ? 22 : 23}; can't be turned back)</span>
        </div>
      {/each}
    </div>
  </Fold>

  <Fold id="class" title="4. Class" summary={[cls?.name, ...(b.picks ?? []).filter((id) => pack.items[id]?.t === "subclass").map(name)].filter(Boolean).join(" · ")} alert={classAlert}>
    <div class="row">
      <select value={b.class ?? ""} disabled={!editable} onchange={(e) => pickClass(e.currentTarget.value)}>
        <option value="">Choose class…</option>
        {#each pack.classes as c}<option value={c.id}>{c.name}</option>{/each}
      </select>
      {#if cls}<RulesText {pack} id={cls.id} label="Class text" />{/if}
    </div>
    <details class="compare" open={!b.class}>
      <summary>{b.class ? "Compare classes" : "Not sure? Compare the classes"}</summary>
      <div class="cards">
        {#each pack.classes as c (c.id)}
          {@const l1 = c.levels.filter((l) => l.level === 1 && !l.choose).flatMap((l) => l.items)}
          <div class="card" class:mine={c.id === b.class}>
            <div class="ctitle"><b>{c.name}</b> <span class="muted small">{c.martial && c.spellcaster ? "martial and spellcaster" : c.spellcaster ? "spellcaster" : "martial"}</span>
              {#if editable && c.id !== b.class}<button class="mini" onclick={() => pickClass(c.id)}>Choose</button>{/if}</div>
            <div class="small">HP {c.scaling.hp[0]} · Stamina {c.scaling.sp[0]} · Mana {c.scaling.mp[0]}{c.scaling.maneuvers[0] ? ` · ${plural(c.scaling.maneuvers[0], "maneuver")}` : ""}{c.scaling.spells[0] ? ` · ${plural(c.scaling.spells[0], "spell")}` : ""}</div>
            {#if c.spellList}<div class="small muted">Spells: {filterLabel(c.spellList.choose ? { ...c.spellList, choose: undefined, note: `${c.spellList.choose.n} ${c.spellList.choose.kind === "sources" ? "Spell Source" : "Spell Schools"} you choose` } : c.spellList, null)}</div>{/if}
            <div class="small">Level 1: {#each l1 as id, i (id)}{i ? ", " : ""}<RulesText {pack} {id} />{/each}</div>
            <div class="small"><RulesText {pack} id={c.id} label="About the class" /></div>
          </div>
        {/each}
      </div>
    </details>
    {#if typedBases}
      <p class="note">You also have HP {character.resources.hpBase}, Stamina {character.resources.spBase}, Mana {character.resources.mpBase} typed in under "Maximums and thresholds". They're added on top of the class values.
        {#if editable}<button onclick={() => onchange({ ...character, resources: { ...character.resources, hpBase: 0, spBase: 0, mpBase: 0 } })}>Clear typed values</button>{/if}</p>
    {/if}
    {#if cls}
      <p class="muted small">From your class at level {character.level}: HP {cls.scaling.hp.slice(0, character.level).reduce((t, n) => t + n, 0)}, Stamina {cls.scaling.sp.slice(0, character.level).reduce((t, n) => t + n, 0)}, Mana {cls.scaling.mp.slice(0, character.level).reduce((t, n) => t + n, 0)}.</p>
      {#if listChoice}
        <div class="lvl muted small">Spell List: choose {listChoice.n} Spell {listChoice.kind === "sources" ? "Source" : "Schools"}{cls.spellList?.tags ? ` (plus ${cls.spellList.tags.join(" and ")} tag spells)` : ""}</div>
        <div class="chips">
          {#each listChoice.kind === "sources" ? SOURCES : SCHOOLS as o}
            {@const on = (b.opts?.[listChoice.kind] ?? []).includes(o)}
            <label class="chip"><input type="checkbox" checked={on} disabled={!editable || (!on && (b.opts?.[listChoice.kind]?.length ?? 0) >= listChoice.n)} onchange={(e) => setOpt(listChoice.kind, o, e.currentTarget.checked, listChoice.n)} /> {o}</label>
          {/each}
        </div>
      {:else if needsListClass}
        <div class="lvl muted small">Spellcaster Path: use the Spell List of</div>
        <select value={b.opts?.listClass ?? ""} disabled={!editable} onchange={(e) => setBuild({ opts: { ...(b.opts ?? {}), listClass: e.currentTarget.value || undefined } })}>
          <option value="">Choose a class's Spell List…</option>
          {#each pack.classes.filter((c) => c.spellList) as c}<option value={c.key}>{c.name}</option>{/each}
        </select>
      {/if}
      <h3>Class features</h3>
      {#each cls.levels.filter((l) => l.level <= character.level) as l}
        <div class="lvl muted small">Level {l.level}{l.choose ? `: ${l.name !== "Class Features" ? `${l.name}, ` : ""}choose ${l.choose}` : ""}{#if l.choose && picked(l.items).length < l.choose}<span class="warn"> (not chosen yet)</span>{/if}</div>
        <div class="list">
          {#each l.items as id}
            <div class="item">
              {#if l.choose}<input type="checkbox" checked={b.picks.includes(id)} disabled={!editable || (!b.picks.includes(id) && picked(l.items).length >= l.choose)} onchange={(e) => togglePick(id, e.currentTarget.checked)} />{/if}
              <div class="grow"><RulesText {pack} id={id} />
                {#if choices.get(id)}<OptionPicker {pack} choice={choices.get(id)!} {editable} onpick={togglePick} counts={b.n} oncount={setCount} level={character.level} />{/if}</div>
            </div>
          {/each}
        </div>
      {/each}
      {#each subFeatures as f}
        <div class="lvl muted small">Level {f.level} (subclass)</div>
        <div class="list">
          {#each f.items as id}<div class="item"><div class="grow"><RulesText {pack} id={id} />
            {#if choices.get(id)}<OptionPicker {pack} choice={choices.get(id)!} {editable} onpick={togglePick} counts={b.n} oncount={setCount} level={character.level} />{/if}</div></div>{/each}
        </div>
      {/each}
      {#if character.level > Math.max(...cls.levels.map((l) => l.level), ...(cls.subclasses ?? []).flatMap((s) => s.features.map((f) => f.level)))}
        <p class="muted small">The {rs.label} data lists class features up to level {Math.max(...cls.levels.map((l) => l.level))}. Add later features in the Features tab.</p>
      {/if}
    {/if}
  </Fold>

  {#each LISTS as list (list.key)}
    {@const mine = picked(list.ids)}
    {#if mine.length || max(list.key) > 0}
      <Fold id={list.key} title={`${list.label} ${mine.length}/${max(list.key)}`} summary={mine.map(name).join(", ")} alert={listAlert(list.key)}>
        {#if list.key === "spells" || list.key === "maneuvers"}
          {@const gr = grants[list.key]}
          <div class="grants muted small">
            {#each gr.grants as g}<div>{g.from}: {g.used.length} of {g.n}{g.filter ? ` (${filterLabel(g.filter, gr.list)})` : ""}</div>{/each}
          </div>
        {/if}
        <PickList {pack} ids={list.ids} picked={mine} allowed={allowedFor(list.key)} notAllowed={list.key === "spells" || list.key === "maneuvers" ? grants[list.key].unassigned : []}
          group={groupFor(list.key)} noun={list.noun} {editable} full={left(list.key) <= 0} onpick={togglePick} />
        {#if list.key === "talents" && mine.some((id) => pack.items[id]?.r)}
          <div class="lvl small muted">Talents you can take more than once:</div>
          {#each mine.filter((id) => pack.items[id]?.r) as id (id)}
            <div class="item small">
              <span class="grow">{name(id)}</span>
              {#if editable}<button class="mini" disabled={(b.n?.[id] ?? 1) <= 1} onclick={() => setCount(id, (b.n?.[id] ?? 1) - 1)}>−</button>{/if}
              <span>×{b.n?.[id] ?? 1}</span>
              {#if editable}<button class="mini" disabled={left("talents") <= 0} onclick={() => setCount(id, (b.n?.[id] ?? 1) + 1)}>+</button>{/if}
            </div>
          {/each}
        {/if}
        {#each mine.filter((id) => choices.has(id)) as id (id)}
          <div class="lvl small">{name(id)}</div>
          <OptionPicker {pack} choice={choices.get(id)!} {editable} onpick={togglePick} counts={b.n} oncount={setCount} level={character.level} />
        {/each}
      </Fold>
    {/if}
  {/each}

  {#if cls && editable && character.level < 20}
    <Fold id="levelup" title="Level up">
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
          {#if next === 5 || next === 10 || next === 15 || next === 20}<li>Attribute Limit and Skill/Trade Mastery Limit go up by 1</li>{/if}
        </ul>
        <p class="muted small">Your current HP goes up by the max HP gained. Spend the new points afterwards.</p>
        <button class="primary" onclick={() => { onchange({ ...character, level: next, resources: { ...character.resources, hp: character.resources.hp + (gains?.hp ?? 0) } }); confirmLevel = false; }}>Confirm level {next}</button>
        <button onclick={() => (confirmLevel = false)}>Cancel</button>
      </div>
    {/if}
    </Fold>
  {/if}

  {#if editable}
    <details class="small stop"><summary>Stop using the creator</summary>
      <p class="muted">Your class, ancestry and picks are removed and HP/Stamina/Mana go back to the typed values. Attributes, skills and everything else stay.</p>
      <button onclick={() => { const { build: _drop, ...rest } = character; onchange(rest as Character); }}>Stop using the creator</button>
    </details>
  {/if}
  {#if fromBook}
    <p class="muted small">Names, numbers and page numbers from the {pack.source.book}. Numbers in the options you pick (such as a Divine Domain or Favored Terrain) are added for you; benefits that only apply sometimes (a Monk Stance, a Concoction) are left to you.</p>
  {:else}
    <p class="muted small">Names and numbers from the DC20 Foundry system (dc20rpg {pack.source.ref}); text loads from its GitHub repository.</p>
  {/if}
{/if}

<style>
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
  .warn { color: var(--warn); }
  .anc { margin: 4px 0; }
  .anc > summary { cursor: pointer; font-size: 12px; font-weight: 600; }
  .grants { margin: 2px 0 4px; }
  .chips { display: flex; flex-wrap: wrap; gap: 4px 10px; margin: 2px 0 6px; }
  .chip { display: flex; gap: 3px; align-items: center; font-size: 12px; }
  .chip input { width: auto; }
  h3 { font-size: 13px; margin: 12px 0 4px; }
  .small { font-size: 11px; }
  .stop { margin-top: 16px; }
  .mini { padding: 0 6px; }
  .times { display: flex; gap: 3px; align-items: center; white-space: nowrap; }
  .steps { list-style: none; padding: 0; margin: 4px 0; display: flex; flex-direction: column; gap: 3px; }
  .step { display: flex; gap: 8px; align-items: baseline; width: 100%; text-align: left; background: var(--panel); border: 1px solid var(--line); border-radius: 8px; padding: 5px 8px; cursor: pointer; color: inherit; font-size: 12px; }
  .num { min-width: 22px; font-weight: 700; color: var(--accent); }
  .done .num { color: var(--ok, #4caf50); }
  .done .lbl { color: var(--muted); }
  .lbl { flex: 1; }
  .todo { color: var(--warn); font-size: 11px; white-space: nowrap; }
  .attrs { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
  .attr { border: 1px solid var(--line); border-radius: 8px; padding: 6px; background: var(--panel); display: flex; flex-direction: column; align-items: center; gap: 4px; font-size: 12px; }
  .stepper { display: flex; gap: 6px; align-items: center; }
  .stepper b { font-size: 16px; min-width: 24px; text-align: center; }
  .mgrid { display: grid; grid-template-columns: 1fr 1fr; gap: 3px 10px; margin: 4px 0 8px; }
  .mrow { display: flex; justify-content: space-between; align-items: center; gap: 6px; font-size: 12px; }
  .mrow select { width: 96px; }
  .sub > summary { cursor: pointer; font-size: 12px; font-weight: 600; margin: 6px 0 2px; }
  .compare > summary { cursor: pointer; font-size: 12px; font-weight: 600; margin: 6px 0; }
  .cards { display: flex; flex-direction: column; gap: 6px; }
  .card { border: 1px solid var(--line); border-radius: 8px; padding: 6px 8px; background: var(--panel); display: flex; flex-direction: column; gap: 2px; }
  .card.mine { border-color: var(--accent); }
  .ctitle { display: flex; gap: 6px; align-items: baseline; }
  .ctitle .mini { margin-left: auto; }
  .conv { display: flex; flex-direction: column; gap: 3px; margin-top: 4px; }
  .conv .item { align-items: center; }
</style>

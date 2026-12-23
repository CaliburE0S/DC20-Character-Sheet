<script lang="ts">
  // A creator section that folds to its title, a short summary and an
  // optional yellow note (something left to pick or spend). Folded state is
  // remembered per browser.
  import type { Snippet } from "svelte";
  let { id, title, summary = "", alert = "", children }: { id: string; title: string; summary?: string; alert?: string; children: Snippet } = $props();
  const KEY = "io.github.calibure0s.dc20/fold/";
  const read = () => { try { return localStorage.getItem(KEY + id) === "1"; } catch { return false; } };
  let folded = $state(read());
  let el: HTMLElement | undefined = $state();
  // The step list at the top of the creator opens a section and scrolls to it.
  $effect(() => {
    const open = (e: Event) => {
      if ((e as CustomEvent<string>).detail !== id) return;
      folded = false;
      try { localStorage.removeItem(KEY + id); } catch { /* storage blocked */ }
      setTimeout(() => el?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
    };
    window.addEventListener("dc20-open-fold", open);
    return () => window.removeEventListener("dc20-open-fold", open);
  });
  function toggle() {
    folded = !folded;
    try { if (folded) localStorage.setItem(KEY + id, "1"); else localStorage.removeItem(KEY + id); } catch { /* storage blocked */ }
  }
</script>

<section class="fold" bind:this={el}>
  <button class="head" onclick={toggle} aria-expanded={!folded} title={folded ? "Expand" : "Minimize"}>
    <span class="caret">{folded ? "▸" : "▾"}</span>
    <h2>{title}</h2>
    {#if folded && summary}<span class="summary">{summary}</span>{/if}
    {#if alert}<span class="alert">{alert}</span>{/if}
  </button>
  {#if !folded}<div class="body">{@render children()}</div>{/if}
</section>

<style>
  .fold { margin-top: 10px; }
  .head { display: flex; align-items: baseline; gap: 6px; width: 100%; text-align: left; background: none; border: none; border-bottom: 1px solid var(--line); border-radius: 0; padding: 4px 0; cursor: pointer; color: inherit; }
  .head h2 { margin: 0; }
  .caret { color: var(--muted); font-size: 11px; width: 10px; }
  .summary { color: var(--muted); font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; flex: 1; }
  .alert { color: var(--warn); font-size: 12px; margin-left: auto; white-space: nowrap; }
  .body { padding-top: 4px; }
</style>

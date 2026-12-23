<script lang="ts">
  // An item's name that expands to its full rules text: loaded from dc20rpg
  // (0.10.5), or from the rulebook text file the GM loaded (0.11). Without
  // that file, the rulebook page is shown.
  import type { Pack } from "../engine/build";
  import { rulesText, sanitize } from "./rulesText";
  import { getBook, onBookChange, requestBook } from "../obr/rulesBook";
  import { amGM, inOwlbear } from "./bookState.svelte";
  let { pack, id, label }: { pack: Pack; id: string; label?: string } = $props();
  let open = $state(false);
  let text = $state<string | null>(null);
  let err = $state("");
  let waiting = $state(false);
  const book = $derived(pack.source.book);
  const page = $derived(pack.items[id]?.p);

  async function fromBook() {
    const b = await getBook(book!);
    const html = b?.text[id];
    if (html !== undefined) { text = sanitize(html) || "<p>(No text for this entry.)</p>"; waiting = false; return true; }
    if (b) { text = `<p>(No text for this entry in the rules file; see p. ${page}.)</p>`; return true; }
    return false;
  }
  async function load() {
    if (!book) return rulesText(pack, id).then((t) => (text = t || "<p>(No text in the source.)</p>"), (e) => (err = String(e?.message ?? e)));
    if (await fromBook()) return;
    if (inOwlbear() && !amGM()) { waiting = true; void requestBook(book).catch(() => {}); }
    else err = "nobook";
  }
  function toggle() {
    open = !open;
    if (open && text === null) void load();
  }
  $effect(() => {
    if (!open || !book || text !== null) return;
    return onBookChange(() => void fromBook());
  });
  // Waiting for the GM's copy: check again now and then (another page may have saved it).
  $effect(() => {
    if (!waiting) return;
    const t = setInterval(() => void fromBook(), 2000);
    const stop = setTimeout(() => { if (text === null) { waiting = false; err = "nobook"; } }, 15000);
    return () => { clearInterval(t); clearTimeout(stop); };
  });
</script>

<button class="link name" onclick={toggle} title="Show rules text">{label ?? pack.items[id]?.n ?? id} <span class="caret">{open ? "▾" : "▸"}</span></button>{#if book && page}<span class="page" title={book}>p. {page}</span>{/if}
{#if open}
  <div class="text">
    {#if err === "nobook"}<p class="muted">The rules text isn't loaded in this browser yet. Read it on page {page} of the {book}{amGM() ? ", or load the rules text file in Party › Rules text" : inOwlbear() ? ", or ask your GM to load the rules text file (Party tab) while you're both in the room" : ""}.</p>
    {:else if err}<p class="muted">Couldn't load the text ({err}). Check your connection; it comes from the dc20rpg GitHub repository.</p>
    {:else if text === null}<p class="muted">{waiting ? "Getting the text from your GM…" : "Loading…"}</p>
    {:else}{@html text}{/if}
  </div>
{/if}

<style>
  .name { text-align: left; padding: 0; border: none; background: none; color: var(--text); font-weight: 600; cursor: pointer; }
  .caret { color: var(--muted); font-size: 10px; }
  .page { color: var(--muted); font-size: 11px; margin-left: 4px; }
  .text { font-size: 12px; line-height: 1.4; margin: 4px 0 6px 8px; padding: 6px 8px; border-left: 2px solid var(--line); }
  .text :global(table) { border-collapse: collapse; font-size: 11px; }
  .text :global(td), .text :global(th) { border: 1px solid var(--line); padding: 2px 4px; }
  .text :global(p) { margin: 4px 0; }
  .text :global(ul) { margin: 4px 0; padding-left: 18px; }
  .text :global(h4) { margin: 8px 0 2px; font-size: 12px; color: var(--accent); }
</style>

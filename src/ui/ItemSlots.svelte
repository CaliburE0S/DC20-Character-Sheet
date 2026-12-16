<script lang="ts">
  // Free-text inventory slots, two per row. There is always one empty slot
  // at the end; typing in it and pressing Enter (or clicking away) keeps the
  // item and adds a fresh empty slot. Emptying a slot removes it.
  let { items, editable, onchange }: {
    items: string[];
    editable: boolean;
    onchange: (items: string[]) => void;
  } = $props();

  let draft = $state("");
  let emptyInput: HTMLInputElement | undefined = $state();

  // The empty input stays last, so after committing, focus is already on
  // the new empty slot.
  function commitDraft() {
    const v = draft.trim();
    if (!v) return;
    onchange([...items, v]);
    draft = "";
  }

  function editItem(i: number, value: string) {
    const next = [...items];
    next[i] = value;
    onchange(next);
  }

  function blurItem(i: number) {
    if (!items[i]?.trim()) onchange(items.filter((_, j) => j !== i));
  }
</script>

<div class="slots">
  {#each items as item, i (i)}
    <input
      value={item}
      disabled={!editable}
      oninput={(e) => editItem(i, e.currentTarget.value)}
      onblur={() => blurItem(i)}
      onkeydown={(e) => { if (e.key === "Enter") emptyInput?.focus(); }}
    />
  {/each}
  {#if editable}
    <input
      bind:this={emptyInput}
      class="empty"
      placeholder="+ add item"
      bind:value={draft}
      onblur={() => commitDraft()}
      onkeydown={(e) => { if (e.key === "Enter") commitDraft(); }}
    />
  {/if}
</div>

<style>
  .slots { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
  .empty { border-style: dashed; }
</style>

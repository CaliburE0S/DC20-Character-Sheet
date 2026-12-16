// Only one stat breakdown box is open at a time across the whole sheet.
let current = $state<symbol | null>(null);
export const openTile = {
  get current() { return current; },
  set(id: symbol | null) { current = id; },
};

// Three-way merge used when two people (e.g. a player and the GM, or one
// player on two devices) edit the same character at the same time.
//
// For each field: if only one side changed it, that change is kept. If both
// changed it to different values, `ours` (the save happening now) wins and
// the other value is reported so it can be logged rather than silently lost.
// Plain objects (e.g. attributes) are merged per key; arrays (e.g. items)
// are treated as single values.

type Json = unknown;
const isObj = (v: Json): v is Record<string, Json> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const same = (a: Json, b: Json) => JSON.stringify(a) === JSON.stringify(b);

export interface MergeConflict {
  path: string;
  kept: Json;
  discarded: Json;
}

export function threeWayMerge(
  base: Json,
  ours: Json,
  theirs: Json,
  path = "",
  conflicts: MergeConflict[] = [],
): { value: Json; conflicts: MergeConflict[] } {
  if (same(ours, theirs)) return { value: ours, conflicts };
  if (same(base, ours)) return { value: theirs, conflicts };
  if (same(base, theirs)) return { value: ours, conflicts };
  if (isObj(ours) && isObj(theirs)) {
    const b = isObj(base) ? base : {};
    const out: Record<string, Json> = {};
    for (const k of new Set([...Object.keys(ours), ...Object.keys(theirs)])) {
      const r = threeWayMerge(b[k], ours[k], theirs[k], path ? `${path}.${k}` : k, conflicts);
      if (r.value !== undefined) out[k] = r.value;
    }
    return { value: out, conflicts };
  }
  conflicts.push({ path, kept: ours, discarded: theirs });
  return { value: ours, conflicts };
}

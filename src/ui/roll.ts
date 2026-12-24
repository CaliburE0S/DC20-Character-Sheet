// What the sheet asks the dice layer to roll. The dice integration (stage 5)
// turns these into actual rolls; the sheet never rolls dice itself.
export type RollRequest =
  | { kind: "check"; label: string; modifier: number; edge?: number; notes?: string[]; /** explain the result: a Death Save */ deathSave?: boolean }
  | { kind: "attack"; label: string; modifier: number; damage: string; edge?: number; notes?: string[] }
  | { kind: "damage"; label: string; formula: string };

/** Condition effects for a roll: net ADV(+)/DisADV(−) and lines explaining it. */
export interface RollConditions { edge: number; notes: string[] }

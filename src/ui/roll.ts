// What the sheet asks the dice layer to roll. The dice integration (stage 5)
// turns these into actual rolls; the sheet never rolls dice itself.
export type RollRequest =
  | { kind: "check"; label: string; modifier: number }
  | { kind: "attack"; label: string; modifier: number; damage: string }
  | { kind: "damage"; label: string; formula: string };

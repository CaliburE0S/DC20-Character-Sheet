import { Dice } from "./Dice";

/**
 * The roll of a set of dice.
 * See `Dice` type for examples of usage
 */
export interface DiceRoll extends Dice {
  hidden?: boolean;
  /** What the roll is for, e.g. "Initiative" (set by the DC20 sheet) */
  label?: string;
}

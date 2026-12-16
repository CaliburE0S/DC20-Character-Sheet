import { describe, expect, it } from "vitest";
import { checkDice, parseFormula } from "../src/obr/dice";

describe("dice requests", () => {
  it("plain check", () => expect(checkDice(5, 0)).toEqual({ dice: ["D20"], bonus: 5 }));
  it("advantage stacks as extra d20s keeping the highest", () =>
    expect(checkDice(2, 2)).toEqual({ dice: [{ dice: ["D20", "D20", "D20"], combination: "HIGHEST" }], bonus: 2 }));
  it("disadvantage keeps the lowest", () =>
    expect(checkDice(-1, -1)).toEqual({ dice: [{ dice: ["D20", "D20"], combination: "LOWEST" }], bonus: -1 }));
  it("parses damage formulas", () => {
    expect(parseFormula("1d8 slashing")).toEqual({ dice: [{ dice: ["D8"], combination: "SUM" }], bonus: 0 });
    expect(parseFormula("2d6+3")).toEqual({ dice: [{ dice: ["D6", "D6"], combination: "SUM" }], bonus: 3 });
    expect(parseFormula("1d6 + 1d4 - 1")).toEqual({ dice: [{ dice: ["D6", "D4"], combination: "SUM" }], bonus: -1 });
    expect(parseFormula("3 fire")).toBeNull();
    expect(parseFormula("1d7")).toBeNull();
  });
});

import { countDice } from "../src/obr/dice";
describe("countDice", () => {
  it("flattens nested groups by type", () => {
    const req = parseFormula("2d6 + 1d4 + 3")!;
    expect(countDice(req)).toEqual({ D6: 2, D4: 1 });
    expect(countDice({ dice: [{ dice: ["D20", "D20"], combination: "HIGHEST" }] })).toEqual({ D20: 2 });
  });
});

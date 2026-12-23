import { describe, expect, it } from "vitest";
import { decode, encode, parseBookFile } from "../src/obr/rulesBookCodec";

describe("rules text file", () => {
  it("is checked on load", () => {
    expect(() => parseBookFile("{}")).toThrow();
    expect(() => parseBookFile(JSON.stringify({ book: "B", text: {} }))).toThrow();
    expect(parseBookFile(JSON.stringify({ book: "B", text: { a: "<p>x</p>", b: 3 } }))).toEqual({ book: "B", text: { a: "<p>x</p>" } });
  });
  it("survives the trip to players (compressed, base64, chunked)", () => {
    const text: Record<string, string> = {};
    for (let i = 0; i < 600; i++) text[`s.spell-${i}`] = `<p>Spell ${i}: You’re Unseen — “quoted” ${"x".repeat(i % 50)}</p>`;
    const data = encode({ book: "DC20", text });
    const parts = data.match(/.{1,48000}/gs)!;
    expect(decode(parts.join(""))).toEqual({ book: "DC20", text });
  });
});

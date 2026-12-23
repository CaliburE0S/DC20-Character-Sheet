// Rules text file format and its compressed form for sending over Owlbear.
import { deflateSync, inflateSync, strFromU8, strToU8 } from "fflate";

export interface RulesBook { book: string; text: Record<string, string> }

/** Check a loaded file: {book, text: {id: html}} with string values only. */
export function parseBookFile(json: string): RulesBook {
  const v = JSON.parse(json) as Partial<RulesBook>;
  if (!v || typeof v.book !== "string" || !v.text || typeof v.text !== "object") throw new Error("This isn't a rules text file.");
  const text: Record<string, string> = {};
  for (const [k, h] of Object.entries(v.text)) if (typeof h === "string") text[k] = h;
  if (!Object.keys(text).length) throw new Error("The file has no entries.");
  return { book: v.book, text };
}

export const encode = (b: RulesBook) => btoa(Array.from(deflateSync(strToU8(JSON.stringify(b)), { level: 9 }), (c) => String.fromCharCode(c)).join(""));
export const decode = (s: string): RulesBook => parseBookFile(strFromU8(inflateSync(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)))));


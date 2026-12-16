import { decodeCharacter, encodeCharacter, isRecord, type StoredRecord } from "./record";
import { normalizeCharacter, type Character } from "../engine/character";

// JSON export/import: readable files (characters are stored decoded).
export interface ExportFile {
  format: "dc20-owlbear-sheet";
  version: 1;
  exportedAt: string;
  characters: { ownerId: string; ownerName: string; rev: number; updatedAt: number; character: Character }[];
}

export function toExportFile(records: StoredRecord[]): ExportFile {
  return {
    format: "dc20-owlbear-sheet",
    version: 1,
    exportedAt: new Date().toISOString(),
    characters: records.map((r) => ({
      ownerId: r.ownerId,
      ownerName: r.ownerName,
      rev: r.rev,
      updatedAt: r.updatedAt,
      character: decodeCharacter(r.data),
    })),
  };
}

export function fromExportFile(text: string): StoredRecord[] {
  const json = JSON.parse(text);
  // Also accept a single bare character object.
  if (json && json.format !== "dc20-owlbear-sheet" && json.id) {
    const c = normalizeCharacter(json);
    return [{ id: c.id, ownerId: "", ownerName: "", rev: 0, updatedAt: Date.now(), data: encodeCharacter(c) }];
  }
  if (!json || json.format !== "dc20-owlbear-sheet" || !Array.isArray(json.characters)) {
    throw new Error("This file isn't a DC20 sheet export.");
  }
  return json.characters.map((e: ExportFile["characters"][number]) => {
    const c = normalizeCharacter(e.character);
    const rec = {
      id: c.id,
      ownerId: String(e.ownerId ?? ""),
      ownerName: String(e.ownerName ?? ""),
      rev: Number(e.rev) || 0,
      updatedAt: Number(e.updatedAt) || Date.now(),
      data: encodeCharacter(c),
    };
    if (!isRecord(rec)) throw new Error("Bad character entry");
    return rec;
  });
}

export function download(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function safeFileName(s: string) {
  return s.replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-") || "character";
}

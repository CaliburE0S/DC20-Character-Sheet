import OBR from "@owlbear-rodeo/sdk";
import { EXT_ID } from "./room";

// Token <-> sheet links (only active when the GM turns on "Token links").
// A token stores just the character id and kind in its metadata.
export const LINK_KEY = `${EXT_ID}/link`;
export const OPEN_CHANNEL = `${EXT_ID}/open`;
export interface TokenLink { id: string; kind: "pc" | "npc" }

export async function linkTokens(itemIds: string[], link: TokenLink | null) {
  await OBR.scene.items.updateItems(itemIds, (items) => {
    for (const item of items) {
      if (link) item.metadata[LINK_KEY] = link;
      else delete item.metadata[LINK_KEY];
    }
  });
}

/** Ask the sheet panel (opening it if needed) to show a character. */
export async function requestOpen(link: TokenLink) {
  localStorage.setItem(`dc20sheet:open-request`, JSON.stringify({ ...link, at: Date.now() }));
  await OBR.broadcast.sendMessage(OPEN_CHANNEL, link, { destination: "LOCAL" });
  await OBR.action.open();
}

/** Called by the sheet panel on start: a pending request from the last few seconds. */
export function takeOpenRequest(): TokenLink | null {
  try {
    const r = JSON.parse(localStorage.getItem(`dc20sheet:open-request`) || "null");
    localStorage.removeItem(`dc20sheet:open-request`);
    return r && typeof r.id === "string" && (r.kind === "pc" || r.kind === "npc") && Date.now() - r.at < 10000
      ? { id: r.id, kind: r.kind }
      : null;
  } catch {
    return null;
  }
}

export function onOpenRequest(cb: (l: TokenLink) => void): () => void {
  return OBR.broadcast.onMessage(OPEN_CHANNEL, (e) => {
    localStorage.removeItem(`dc20sheet:open-request`);
    const l = e.data as TokenLink;
    if (l && typeof l.id === "string" && (l.kind === "pc" || l.kind === "npc")) cb({ id: l.id, kind: l.kind });
  });
}

/** The GM's "last opened sheet", used by the GM's "Link to last opened sheet" menu. */
export function setLastOpened(roomId: string, link: TokenLink) {
  localStorage.setItem(`dc20sheet:${roomId}:last-opened`, JSON.stringify(link));
}
export function getLastOpened(roomId: string): TokenLink | null {
  try { return JSON.parse(localStorage.getItem(`dc20sheet:${roomId}:last-opened`) || "null"); } catch { return null; }
}

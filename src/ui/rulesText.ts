// Full rules text for creator items, loaded live from the dc20rpg repository
// (Dale's choice: never bundled in this repo). Each browser fetches an item's
// JSON from GitHub on demand and keeps the cleaned text in localStorage.
import type { Pack } from "../engine/build";

const CACHE = "io.github.calibure0s.dc20/text/";
const ALLOWED = new Set(["P", "STRONG", "B", "EM", "I", "U", "UL", "OL", "LI", "BR", "H2", "H3", "H4", "TABLE", "TBODY", "THEAD", "TR", "TD", "TH", "SPAN", "DIV"]);

/** Foundry markup to plain HTML: links become their names, inline rolls their formula. */
export function cleanFoundry(html: string): string {
  return html
    .replace(/@\w+\[[^\]]*\]\{([^}]*)\}/g, "$1")
    .replace(/@\w+\[[^\]]*\]/g, "")
    .replace(/\[\[\/\w+\s+([^\]]*)\]\]/g, "$1")
    .replace(/\[\[([^\]]*)\]\]/g, "$1");
}

/** Keep only simple formatting tags, no attributes, links, images or scripts. */
export function sanitize(html: string): string {
  const doc = new DOMParser().parseFromString(`<div>${cleanFoundry(html)}</div>`, "text/html");
  const out = document.createElement("div");
  const copy = (from: Node, to: Node) => {
    for (const n of Array.from(from.childNodes)) {
      if (n.nodeType === Node.TEXT_NODE) to.appendChild(document.createTextNode(n.textContent ?? ""));
      else if (n.nodeType === Node.ELEMENT_NODE) {
        const el = n as Element;
        if (ALLOWED.has(el.tagName)) {
          const tag = el.tagName === "DIV" || el.tagName === "SPAN" ? null : document.createElement(el.tagName.toLowerCase());
          copy(el, tag ?? to);
          if (tag) to.appendChild(tag);
        } else if (!["SCRIPT", "STYLE", "IMG", "IFRAME", "OBJECT"].includes(el.tagName)) copy(el, to);
      }
    }
  };
  copy(doc.body.firstChild!, out);
  return out.innerHTML;
}

const inflight = new Map<string, Promise<string>>();

/** Sanitized description of a pack item, or throws if it can't be loaded. */
export function rulesText(pack: Pack, id: string): Promise<string> {
  const item = pack.items[id];
  if (!item || !item.f || !pack.source.repo || !pack.source.ref) return Promise.reject(new Error("No online text for this item"));
  const key = `${CACHE}${pack.source.ref}/${id}`;
  try {
    const hit = localStorage.getItem(key);
    if (hit !== null) return Promise.resolve(hit);
  } catch { /* storage blocked: just fetch */ }
  if (inflight.has(key)) return inflight.get(key)!;
  const url = `https://raw.githubusercontent.com/${pack.source.repo}/${encodeURIComponent(pack.source.ref)}/packs/${item.f!.split("/").map(encodeURIComponent).join("/")}`;
  const p = fetch(url)
    .then((r) => { if (!r.ok) throw new Error(`GitHub answered ${r.status}`); return r.json(); })
    .then((d) => {
      const text = sanitize(String(d?.system?.description ?? ""));
      try { localStorage.setItem(key, text); } catch { /* full: fine, keep in memory only */ }
      return text;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

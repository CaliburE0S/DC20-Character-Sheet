// Background script: registers token context-menu items, but only while the
// GM has "Token links" switched on for the room. Otherwise it does nothing.
import OBR from "@owlbear-rodeo/sdk";
import { EXT_ID, readRoom } from "./obr/room";
import { getSettings, onSettingsChange } from "./obr/settings";
import { listenForBooks } from "./obr/rulesBook";
import { LINK_KEY, getLastOpened, linkTokens, requestOpen, type TokenLink } from "./obr/tokens";

const ICON = new URL("icon.svg", document.baseURI).href;
const MENU = { link: `${EXT_ID}/menu-link`, open: `${EXT_ID}/menu-open`, unlink: `${EXT_ID}/menu-unlink` };
const TOKEN_LAYERS = [{ key: "layer", value: "CHARACTER", coordinator: "||" as const }, { key: "layer", value: "MOUNT" }];

async function myCharacterId(): Promise<string | null> {
  const { records } = await readRoom();
  const mine = Object.values(records).filter((r) => r.ownerId === OBR.player.id).sort((a, b) => b.updatedAt - a.updatedAt);
  return mine[0]?.id ?? null;
}

async function enable() {
  await OBR.contextMenu.create({
    id: MENU.link,
    icons: [
      { icon: ICON, label: "Link to my DC20 sheet", filter: { roles: ["PLAYER"], min: 1, max: 1, every: TOKEN_LAYERS } },
      { icon: ICON, label: "Link to last opened DC20 sheet", filter: { roles: ["GM"], every: TOKEN_LAYERS } },
    ],
    async onClick(ctx) {
      const ids = ctx.items.map((i) => i.id);
      if ((await OBR.player.getRole()) === "GM") {
        const link = getLastOpened(OBR.room.id);
        if (!link) return OBR.notification.show("Open a sheet first (Party tab), then link the token.", "WARNING");
        await linkTokens(ids, link);
      } else {
        const id = await myCharacterId();
        if (!id) return OBR.notification.show("Open the DC20 sheet once to create your character first.", "WARNING");
        await linkTokens(ids, { id, kind: "pc" });
      }
    },
  });
  await OBR.contextMenu.create({
    id: MENU.open,
    icons: [
      { icon: ICON, label: "Open DC20 sheet", filter: { min: 1, max: 1, every: [{ key: ["metadata", LINK_KEY, "kind"], value: "pc" }] } },
      { icon: ICON, label: "Open DC20 NPC sheet", filter: { roles: ["GM"], min: 1, max: 1, every: [{ key: ["metadata", LINK_KEY, "kind"], value: "npc" }] } },
    ],
    async onClick(ctx) {
      const link = ctx.items[0]?.metadata[LINK_KEY] as TokenLink | undefined;
      if (link) await requestOpen(link);
    },
  });
  await OBR.contextMenu.create({
    id: MENU.unlink,
    icons: [{ icon: ICON, label: "Unlink DC20 sheet", filter: { roles: ["GM"], every: [{ key: ["metadata", LINK_KEY], value: undefined, operator: "!=" }] } }],
    async onClick(ctx) {
      await linkTokens(ctx.items.map((i) => i.id), null);
    },
  });
}

async function disable() {
  await Promise.all(Object.values(MENU).map((id) => OBR.contextMenu.remove(id)));
}

OBR.onReady(async () => {
  // Rules text: everyone keeps copies the GM sends; the GM's browser answers requests.
  listenForBooks((await OBR.player.getRole()) === "GM");
  let on = false;
  const apply = async (tokens: boolean) => {
    if (tokens === on) return;
    on = tokens;
    await (tokens ? enable() : disable());
  };
  await apply((await getSettings()).tokens);
  onSettingsChange((s) => void apply(s.tokens));
});

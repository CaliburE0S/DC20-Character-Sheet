import OBR from "@owlbear-rodeo/sdk";
import type { Me } from "../storage/store";
import type { RoomAdapter } from "../storage/store";
import { deleteRoomRecord, onRoomChange, readRoom, writeRoomRecords } from "./room";

export interface Context {
  roomId: string;
  me: Me;
  room: RoomAdapter | null;
  inOwlbear: boolean;
}

const roomAdapter: RoomAdapter = {
  read: readRoom,
  write: writeRoomRecords,
  remove: deleteRoomRecord,
  onChange: onRoomChange,
};

/** Resolves once Owlbear is ready, or falls back to a browser-only mode outside Owlbear. */
export async function getContext(): Promise<Context> {
  if (!OBR.isAvailable) {
    return { roomId: "local", me: { id: "local", name: "Me", isGM: true }, room: null, inOwlbear: false };
  }
  await new Promise<void>((res) => (OBR.isReady ? res() : OBR.onReady(() => res())));
  const [name, role] = await Promise.all([OBR.player.getName(), OBR.player.getRole()]);
  return {
    roomId: OBR.room.id,
    me: { id: OBR.player.id, name, isGM: role === "GM" },
    room: roomAdapter,
    inOwlbear: true,
  };
}

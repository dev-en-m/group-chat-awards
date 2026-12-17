import { del, get, set } from "idb-keyval";
import type { CurrentReport } from "./current";

// IndexedDB keeps the report in this browser. Memory is not enough: sign-in and checkout
// leave our site, and the page that comes back is a new page with empty memory.
// Real names live only here and in memory. The server gets the coded payload.
export type SavedReport = Omit<CurrentReport, "id">;

const PENDING = "pending"; // the report that waits for sign-in
const key = (serverId: string) => `report:${serverId}`;

export function strip(report: CurrentReport): SavedReport {
  const { source, title, messages, awards, hidden } = report; // everything but the memory id
  return { source, title, messages, awards, hidden };
}

export const savePending = (report: CurrentReport) =>
  set(PENDING, strip(report));
export const loadPending = () => get<SavedReport>(PENDING);

// After the server saves the report, the browser copy moves under the server's id.
export async function keepAs(serverId: string, report: SavedReport) {
  await set(key(serverId), report);
  await del(PENDING);
}
export const loadSaved = (serverId: string) => get<SavedReport>(key(serverId));

export async function saveHidden(serverId: string, hidden: string[]) {
  const saved = await loadSaved(serverId);
  if (saved) await set(key(serverId), { ...saved, hidden: hidden as SavedReport["hidden"] });
}

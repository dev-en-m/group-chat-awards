import { useSyncExternalStore } from "react";
import type { AwardKey } from "../awards/meta";
import type { Message } from "../parser/types";
import type { Awards } from "../stats/types";

// The report that is open right now, kept in memory while the user moves between pages.
// Case 11 also saves it in IndexedDB, because sign-in and checkout reload the page.
export type CurrentReport = {
  id: number; // changes with every new chat, so the story starts again from card 1
  source: "sample" | "upload";
  title: string | null; // the group's name, if the export has it
  messages: Message[];
  awards: Awards;
  hidden: AwardKey[]; // cards the user hid: never on a share link or in a download
};

let current: CurrentReport | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

export function setCurrentReport(report: Omit<CurrentReport, "id">) {
  current = { ...report, id: Date.now() };
  notify();
}
export function setHidden(hidden: AwardKey[]) {
  if (current) current = { ...current, hidden };
  notify();
}
export const getCurrentReport = () => current;

// useCurrentReport re-renders a page when the report changes, even a page that Next.js kept alive.
export function useCurrentReport(): CurrentReport | null {
  return useSyncExternalStore(
    (listener) => { listeners.add(listener); return () => listeners.delete(listener); },
    () => current,
    () => null, // on the server there is never a report
  );
}
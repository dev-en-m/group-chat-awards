import type { Message } from "../parser/types";
import type { Awards } from "../stats/types";

// The report that is open right now, kept in memory while the user moves between pages.
// Case 11 also saves it in IndexedDB, because sign-in and checkout reload the page.
export type CurrentReport = {
  source: "sample" | "upload";
  messages: Message[];
  awards: Awards;
};

let current: CurrentReport | null = null;

export const setCurrentReport = (report: CurrentReport) => {
  current = report;
};
export const getCurrentReport = () => current;

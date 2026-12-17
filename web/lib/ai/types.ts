import type { Awards } from "../stats/types";

// The awards that get a speech: every award in the stats (the final card uses the personality instead).
export type SpeechKey = keyof Awards;

// What the model returns (Case 13 checks it against a strict schema). Names are codes: "Member A".
export type ModelOutput = {
  promptVersion: string;
  speeches: Record<SpeechKey, string>; // 2 to 3 short sentences each, with real numbers
  moments: { candidateId: number; title: string; caption: string }[]; // 5 moments of the year
  personality: string; // the group personality paragraph for the final card
};
import type { Message } from "../parser/types";

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

// People's messages only: system lines ("Kabir added Riya") are not anyone's message.
export const byPeople = (messages: Message[]) =>
  messages.filter(
    (m): m is Message & { author: string } =>
      m.type !== "system" && m.author !== null,
  );

export const wordCount = (text: string) =>
  text.split(/\s+/).filter(Boolean).length;

// "2026-03-14" in the phone's local time, so a message at 23:59 stays on its own day.
export function dayKey(time: number): string {
  const d = new Date(time);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// The same order every time: the highest value first, then names A to Z, so ties never flip.
export type Ranked = { name: string; value: number };
export function rank(
  counts: Map<string, number>,
  lowestFirst = false,
): Ranked[] {
  return [...counts.entries()]
    .map(([name, value]) => ({ name, value }))
    .sort(
      (a, b) =>
        (lowestFirst ? a.value - b.value : b.value - a.value) ||
        a.name.localeCompare(b.name),
    );
}

export function add(counts: Map<string, number>, key: string, by = 1) {
  counts.set(key, (counts.get(key) ?? 0) + by);
}

export function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

// Laughing replies from the brief: 😂 🤣 😭, haha, hahaha, lol, lmao.
export const LAUGH = /😂|🤣|😭|\b(?:ha){2,}h?\b|\blol\b|\blmao\b/i;

// Each emoji as the person sees it, so 👍🏽 and 👨‍👩‍👧 count as one emoji each.
const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
const PICTURE = /\p{Extended_Pictographic}/u;
export function emojisIn(text: string): string[] {
  if (!PICTURE.test(text)) return []; // fast exit: most messages have no emoji
  return [...segmenter.segment(text)].map((s) => s.segment).filter((g) => PICTURE.test(g));
}
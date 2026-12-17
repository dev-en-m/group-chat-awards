import type { Awards } from "../stats/types";

export type AwardKey = keyof Awards;

// The order of the show. The first 3 are free; the rest wait behind the paywall,
// with "The group, certified" (the final card) as number 12.
export const ORDER: AwardKey[] = [
  "yearInNumbers",
  "topTalker",
  "nightOwl",
  "comedian",
  "fastestReplier",
  "conversationStarter",
  "ghost",
  "essayWriter",
  "voiceNoteChampion",
  "emojiOfTheYear",
  "peakHour",
];
export const FREE: AwardKey[] = ["yearInNumbers", "topTalker", "nightOwl"];
export const FINAL_TITLE = "The group, certified";

export const TITLES: Record<AwardKey, string> = {
  yearInNumbers: "The year in numbers",
  topTalker: "Top talker",
  nightOwl: "Night owl",
  comedian: "The comedian",
  fastestReplier: "Fastest replier",
  conversationStarter: "Conversation starter",
  ghost: "The ghost",
  essayWriter: "Essay writer",
  voiceNoteChampion: "Voice note champion",
  emojiOfTheYear: "Emoji of the year",
  peakHour: "Peak hour",
};

// The short reason on the "before your awards" note, when an award is skipped.
export const SKIP_REASONS: Record<AwardKey, string> = {
  yearInNumbers: "no messages",
  topTalker: "no messages",
  nightOwl: "nobody up at night",
  comedian: "needs 3 people",
  fastestReplier: "too few replies",
  conversationStarter: "never quiet",
  ghost: "needs 3 people",
  essayWriter: "under 50 messages",
  voiceNoteChampion: "no voice notes",
  emojiOfTheYear: "no emoji",
  peakHour: "too few messages",
};

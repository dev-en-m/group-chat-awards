// Every award either has a result or a friendly reason why it is skipped. Never an empty award.
export type Result<T> = { ok: true; value: T } | { ok: false; skip: string };

export type Awards = {
  yearInNumbers: Result<{
    messages: number;
    words: number;
    activeDays: number;
    members: number;
    busiestDay: string;
    busiestDayMessages: number;
  }>;
  topTalker: Result<{
    ranking: { name: string; value: number }[];
    share: number;
  }>;
  nightOwl: Result<{ name: string; count: number; latest: string }>;
  comedian: Result<{ name: string; count: number; rate: number }>;
  fastestReplier: Result<{ name: string; medianSeconds: number }>;
  conversationStarter: Result<{ name: string; count: number }>;
  ghost: Result<{ name: string; days: number; from: number; to: number }>;
  essayWriter: Result<{
    name: string;
    averageWords: number;
    groupAverageWords: number;
  }>;
  voiceNoteChampion: Result<{ name: string; count: number }>;
  emojiOfTheYear: Result<{
    emoji: string;
    count: number;
    topSender: string;
    topSenderCount: number;
  }>;
  peakHour: Result<{
    grid: number[][];
    weekday: number;
    hour: number;
    count: number;
  }>;
};

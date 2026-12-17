import type { Awards } from "../stats/types";

// The 3 free cards come before any payment, so their speeches are templates with the real numbers.
// They use real names: this text is made in the browser and never sent anywhere.
const fmt = (n: number) => n.toLocaleString("en-US");

export function shortDate(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
  });
}

type Value<K extends keyof Awards> = Extract<Awards[K], { ok: true }>["value"];

export const freeSpeech = {
  yearInNumbers: (v: Value<"yearInNumbers">) =>
    `${fmt(v.messages)} messages and ${fmt(v.words)} words. The group was active on ${fmt(v.activeDays)} days, and the busiest day was ${shortDate(v.busiestDay)}, with ${fmt(v.busiestDayMessages)} messages.`,
  topTalker: (v: Value<"topTalker">) => {
    const others = v.ranking.length - 1;
    const audience =
      others === 1
        ? "The other one was the audience."
        : `The other ${others} of you were the audience.`;
    return `${v.ranking[0].name} sent ${Math.round(v.share * 100)}% of everything this group said. ${audience}`;
  },
  nightOwl: (v: Value<"nightOwl">) =>
    `${fmt(v.count)} messages after midnight, and the latest one at ${v.latest}. For ${v.name}, sleep is a suggestion, not a rule.`,
};

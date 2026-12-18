import type { Message } from "../parser/types";
import { dayKey, LAUGH, MINUTE } from "../stats/helpers";

export const MAX_CANDIDATES = 120;
export const NARROW_CANDIDATES = 40;
export const MAX_CHARACTERS = 200;

// A candidate is a message the model may choose as a "moment of the year".
// id is the message's place in the chat, so the browser can find the real message again.
export type Candidate = { id: number; author: string; time: number; text: string };

const usable = (m: Message) => (m.type === "text" || m.type === "edited") && m.author !== null && m.text.split(/\s+/).length >= 3;

// The 3 kinds from the plan, about a third each:
//   1. messages that got the most laughs from other people (within 2 minutes)
//   2. the first message of each of the busiest bursts (a burst: gaps under 10 minutes)
//   3. the longest message of each of the busiest days
// Wide (default): 40 for each kind, so the server model can choose the best 40 of up to 120.
// Narrow: the old formula of 14 + 13 + 13, kept so we can compare prompt v1 with prompt v2.
export function selectCandidates(messages: Message[], narrow = false): number[] {
  const [funny, burst, day] = narrow ? [14, 13, 13] : [40, 40, 40];
  const laughs = new Map<number, number>();
  messages.forEach((m, i) => {
    if (!usable(m)) return;
    const laughers = new Set<string>();
    for (let j = i + 1; j < messages.length && messages[j].time - m.time <= 2 * MINUTE; j++)
      if (messages[j].author !== m.author && LAUGH.test(messages[j].text)) laughers.add(messages[j].author!);
    if (laughers.size > 0) laughs.set(i, laughers.size);
  });
  const funniest = [...laughs.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, funny).map(([i]) => i);

    const bursts: number[][] = [];
  messages.forEach((m, i) => {
    const previous = messages[i - 1];
    if (!previous || m.time - previous.time > 10 * MINUTE) bursts.push([]);
    bursts[bursts.length - 1].push(i);
  });
  const burstStarts = bursts
    .sort((a, b) => b.length - a.length || a[0] - b[0])
    .map((burst) => burst.find((i) => usable(messages[i])))
    .filter((i): i is number => i !== undefined)
    .slice(0, burst);

  const days = new Map<string, number[]>();
  messages.forEach((m, i) => {
    if (!days.has(dayKey(m.time))) days.set(dayKey(m.time), []);
    days.get(dayKey(m.time))!.push(i);
  });
  const busiestDays = [...days.values()]
    .sort((a, b) => b.length - a.length || a[0] - b[0])
    .map((day) => day.filter((i) => usable(messages[i])).sort((a, b) => messages[b].text.length - messages[a].text.length)[0])
    .filter((i): i is number => i !== undefined)
    .slice(0, day);

  // No message twice, in chat order.
  return [...new Set([...funniest, ...burstStarts, ...busiestDays])].slice(0, narrow ? NARROW_CANDIDATES : MAX_CANDIDATES).sort((a, b) => a - b);
}
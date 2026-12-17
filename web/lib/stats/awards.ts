import type { Message } from "../parser/types";
import {
  add,
  byPeople,
  dayKey,
  DAY,
  emojisIn,
  HOUR,
  LAUGH,
  median,
  MINUTE,
  rank,
  wordCount,
} from "./helpers";
import type { Awards, Result } from "./types";

// The rules from the brief, in one place, so the video can point at them.
export const RULES = {
  nightStartHour: 0,
  nightEndHour: 5, // Night owl: 00:00 to 04:59
  laughWindow: 2 * MINUTE, // Comedian: laughs by others within 2 minutes
  activeGap: 2 * HOUR, // Fastest replier: ignore gaps longer than 2 hours
  minimumReplies: 10,
  silence: 6 * HOUR, // Conversation starter: first message after 6 hours of quiet
  fullPeriodMargin: 30 * DAY, // Ghost: in the chat within 30 days of its start and end
  essayMinimumMessages: 50, // Essay writer: at least 50 messages
  smallGroup: 2, // 2 members: skip the awards that need an audience
};

const skip = <T>(reason: string): Result<T> => ({ ok: false, skip: reason });
const win = <T>(value: T): Result<T> => ({ ok: true, value });

type PersonMessage = Message & { author: string };
const isText = (m: Message) => m.type === "text" || m.type === "edited";

export function yearInNumbers(ms: PersonMessage[]): Awards["yearInNumbers"] {
  const perDay = new Map<string, number>();
  for (const m of ms) add(perDay, dayKey(m.time));
  const [busiest] = rank(perDay);
  if (!busiest) return skip("This chat has no messages from people yet.");
  return win({
    messages: ms.length,
    words: ms.filter(isText).reduce((sum, m) => sum + wordCount(m.text), 0),
    activeDays: perDay.size,
    members: new Set(ms.map((m) => m.author)).size,
    busiestDay: busiest.name,
    busiestDayMessages: busiest.value,
  });
}

export function topTalker(ms: PersonMessage[]): Awards["topTalker"] {
  const counts = new Map<string, number>();
  for (const m of ms) add(counts, m.author);
  const ranking = rank(counts);
  if (ranking.length === 0)
    return skip("This chat has no messages from people yet.");
  return win({ ranking, share: ranking[0].value / ms.length });
}

export function nightOwl(ms: PersonMessage[]): Awards["nightOwl"] {
  const counts = new Map<string, number>();
  const latest = new Map<string, number>(); // minutes after midnight
  for (const m of ms) {
    const d = new Date(m.time);
    if (
      d.getHours() < RULES.nightStartHour ||
      d.getHours() >= RULES.nightEndHour
    )
      continue;
    add(counts, m.author);
    latest.set(
      m.author,
      Math.max(latest.get(m.author) ?? 0, d.getHours() * 60 + d.getMinutes()),
    );
  }
  const [top] = rank(counts);
  if (!top)
    return skip(
      "Nobody sent a message between midnight and 05:00. This group sleeps well.",
    );
  const minutes = latest.get(top.name)!;
  const clock = `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
  return win({ name: top.name, count: top.value, latest: clock });
}

// Comedian: a message counts once if someone else laughs within 2 minutes after it.
export function comedian(
  ms: PersonMessage[],
  members: number,
): Awards["comedian"] {
  if (members <= RULES.smallGroup)
    return skip(
      "With only 2 of you, every laugh comes from the same person. No contest.",
    );
  const funny = new Map<string, number>();
  const sent = new Map<string, number>();
  ms.forEach((m, i) => {
    add(sent, m.author);
    for (
      let j = i + 1;
      j < ms.length && ms[j].time - m.time <= RULES.laughWindow;
      j++
    ) {
      if (ms[j].author !== m.author && LAUGH.test(ms[j].text)) {
        add(funny, m.author);
        break;
      }
    }
  });
  const [top] = rank(funny);
  if (!top)
    return skip("Nobody laughed in this chat. Not even once. We are worried.");
  return win({
    name: top.name,
    count: top.value,
    rate: top.value / sent.get(top.name)!,
  });
}

// Fastest replier: the time between a message and the next message by someone else, in live chats only.
export function fastestReplier(ms: PersonMessage[]): Awards["fastestReplier"] {
  const replies = new Map<string, number[]>();
  for (let i = 1; i < ms.length; i++) {
    const gap = ms[i].time - ms[i - 1].time;
    if (ms[i].author === ms[i - 1].author || gap > RULES.activeGap) continue;
    if (!replies.has(ms[i].author)) replies.set(ms[i].author, []);
    replies.get(ms[i].author)!.push(gap);
  }
  const medians = new Map<string, number>();
  for (const [name, gaps] of replies)
    if (gaps.length >= RULES.minimumReplies)
      medians.set(name, median(gaps) / 1000);
  const [top] = rank(medians, true);
  if (!top)
    return skip(
      `Nobody replied ${RULES.minimumReplies} times in a live chat. Slow and steady.`,
    );
  return win({ name: top.name, medianSeconds: Math.round(top.value) });
}

export function conversationStarter(
  ms: PersonMessage[],
): Awards["conversationStarter"] {
  const starts = new Map<string, number>();
  for (let i = 1; i < ms.length; i++)
    if (ms[i].time - ms[i - 1].time >= RULES.silence) add(starts, ms[i].author);
  const [top] = rank(starts);
  if (!top)
    return skip(
      "This chat never went quiet for 6 hours. Nobody had to start it again.",
    );
  return win({ name: top.name, count: top.value });
}

// Ghost: the longest silence of a member who was there from (about) the start to the end.
export function ghost(ms: PersonMessage[], members: number): Awards["ghost"] {
  if (members <= RULES.smallGroup)
    return skip("In a group of 2, a ghost is just a quiet chat. We let it go.");
  const start = ms[0].time;
  const end = ms[ms.length - 1].time;
  const last = new Map<string, number>();
  const first = new Map<string, number>();
  const longest = new Map<string, { gap: number; from: number; to: number }>();
  for (const m of ms) {
    if (!first.has(m.author)) first.set(m.author, m.time);
    const before = last.get(m.author);
    if (
      before !== undefined &&
      m.time - before > (longest.get(m.author)?.gap ?? 0)
    )
      longest.set(m.author, { gap: m.time - before, from: before, to: m.time });
    last.set(m.author, m.time);
  }
  const fullPeriod = (name: string) =>
    first.get(name)! - start <= RULES.fullPeriodMargin &&
    end - last.get(name)! <= RULES.fullPeriodMargin;
  const gaps = new Map<string, number>();
  for (const [name, g] of longest) if (fullPeriod(name)) gaps.set(name, g.gap);
  const [top] = rank(gaps);
  if (!top || top.value < DAY)
    return skip("Everyone stayed. Nobody went quiet for even a full day.");
  const g = longest.get(top.name)!;
  return win({
    name: top.name,
    days: Math.floor(g.gap / DAY),
    from: g.from,
    to: g.to,
  });
}

export function essayWriter(ms: PersonMessage[]): Awards["essayWriter"] {
  const words = new Map<string, number>();
  const texts = new Map<string, number>();
  for (const m of ms.filter(isText)) {
    add(words, m.author, wordCount(m.text));
    add(texts, m.author);
  }
  const averages = new Map<string, number>();
  for (const [name, n] of texts)
    if (n >= RULES.essayMinimumMessages)
      averages.set(name, words.get(name)! / n);
  const [top] = rank(averages);
  if (!top)
    return skip(
      `Nobody sent ${RULES.essayMinimumMessages} messages yet. The essays are still in draft.`,
    );
  const total = [...texts.values()].reduce((a, b) => a + b, 0);
  const allWords = [...words.values()].reduce((a, b) => a + b, 0);
  return win({
    name: top.name,
    averageWords: Math.round(top.value),
    groupAverageWords: Math.round(allWords / total),
  });
}

export function voiceNoteChampion(
  ms: PersonMessage[],
): Awards["voiceNoteChampion"] {
  const counts = new Map<string, number>();
  for (const m of ms) if (m.type === "voice") add(counts, m.author);
  const [top] = rank(counts);
  // Android exports without media write "<Media omitted>" for voice notes too, so we cannot see them.
  if (!top)
    return skip(
      "This export does not show voice notes. On Android, export with media to count them.",
    );
  return win({ name: top.name, count: top.value });
}

export function emojiOfTheYear(ms: PersonMessage[]): Awards["emojiOfTheYear"] {
  const total = new Map<string, number>();
  const bySender = new Map<string, Map<string, number>>();
  for (const m of ms) {
    for (const e of emojisIn(m.text)) {
      add(total, e);
      if (!bySender.has(e)) bySender.set(e, new Map());
      add(bySender.get(e)!, m.author);
    }
  }
  const [top] = rank(total);
  if (!top) return skip("Not a single emoji all year. A very serious group.");
  const [sender] = rank(bySender.get(top.name)!);
  return win({
    emoji: top.name,
    count: top.value,
    topSender: sender.name,
    topSenderCount: sender.value,
  });
}

// Peak hour: messages by weekday (0 = Sunday) and hour (0 to 23).
export function peakHour(ms: PersonMessage[]): Awards["peakHour"] {
  const grid = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  for (const m of ms) {
    const d = new Date(m.time);
    grid[d.getDay()][d.getHours()]++;
  }
  let best = { weekday: 0, hour: 0, count: -1 };
  grid.forEach((row, weekday) =>
    row.forEach((count, hour) => {
      if (count > best.count) best = { weekday, hour, count };
    }),
  );
  return win({ grid, ...best });
}

// computeAwards runs in the browser worker, next to the parser. The server never counts again.
export function computeAwards(messages: Message[]): Awards {
  const ms = byPeople(messages).sort((a, b) => a.time - b.time);
  const members = new Set(ms.map((m) => m.author)).size;
  return {
    yearInNumbers: yearInNumbers(ms),
    topTalker: topTalker(ms),
    nightOwl: nightOwl(ms),
    comedian: comedian(ms, members),
    fastestReplier: fastestReplier(ms),
    conversationStarter: conversationStarter(ms),
    ghost: ghost(ms, members),
    essayWriter: essayWriter(ms),
    voiceNoteChampion: voiceNoteChampion(ms),
    emojiOfTheYear: emojiOfTheYear(ms),
    peakHour: peakHour(ms),
  };
}

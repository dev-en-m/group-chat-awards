import { FINAL_TITLE, ORDER, TITLES, type AwardKey } from "../awards/meta";
import type { ModelOutput } from "../ai/types";
import type { Message } from "../parser/types";
import { restoreNames, type CodeBook } from "../privacy/names";
import type { CurrentReport } from "../report/current";
import type { StoryItem } from "./items";
import { freeStory } from "./items";

type Report = Pick<CurrentReport, "title" | "awards" | "hidden"> & {
  messages: Message[];
};

const fmt = (n: number) => n.toLocaleString("en-US");
const DAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
const clip = (s: string, n: number) =>
  s.length > n ? `${s.slice(0, n - 1)}…` : s;

export function paidStory(
  report: Report,
  output: ModelOutput,
  book: CodeBook,
): StoryItem[] {
  const say = (text: string | undefined) => restoreNames(text ?? "", book);
  const { awards, title } = report;
  const given = ORDER.filter((k) => awards[k].ok);
  const total = given.length + 1;
  const kicker = (k: AwardKey) =>
    `Award ${String(given.indexOf(k) + 1).padStart(2, "0")} of ${total}${title ? ` · ${title}` : ""}`;

  const items = freeStory({ ...report, id: 0, source: "upload" }).map((item) =>
    item.id in output.speeches && "speech" in item
      ? { ...item, speech: say(output.speeches[item.id as AwardKey]) }
      : item,
  );

  const plain = (
    key: AwardKey,
    winner: string,
    stat: string,
    statLabel: string,
  ) =>
    items.push({
      id: key,
      kicker: kicker(key),
      title: TITLES[key],
      type: "plain",
      winner,
      stat,
      statLabel,
      speech: say(output.speeches[key]),
    });

  const comedian = awards.comedian;
  if (comedian.ok)
    plain(
      "comedian",
      comedian.value.name,
      fmt(comedian.value.count),
      "messages that made the group laugh",
    );
  const fast = awards.fastestReplier;
  if (fast.ok)
    plain(
      "fastestReplier",
      fast.value.name,
      `${fmt(fast.value.medianSeconds)}s`,
      "typical reply time",
    );
  const starter = awards.conversationStarter;
  if (starter.ok)
    plain(
      "conversationStarter",
      starter.value.name,
      fmt(starter.value.count),
      "conversations started after 6 hours of silence",
    );
  const ghost = awards.ghost;
  if (ghost.ok)
    plain("ghost", ghost.value.name, fmt(ghost.value.days), "days of silence");
  const essay = awards.essayWriter;
  if (essay.ok)
    plain(
      "essayWriter",
      essay.value.name,
      fmt(essay.value.averageWords),
      `words in an average message (group: ${fmt(essay.value.groupAverageWords)})`,
    );
  const voice = awards.voiceNoteChampion;
  if (voice.ok)
    plain(
      "voiceNoteChampion",
      voice.value.name,
      fmt(voice.value.count),
      "voice notes this year",
    );
  const emoji = awards.emojiOfTheYear;
  if (emoji.ok)
    plain(
      "emojiOfTheYear",
      emoji.value.topSender,
      emoji.value.emoji,
      `sent ${fmt(emoji.value.count)} times, ${fmt(emoji.value.topSenderCount)} by ${emoji.value.topSender}`,
    );
  const peak = awards.peakHour;
  if (peak.ok)
    plain(
      "peakHour",
      `${DAYS[peak.value.weekday]} at ${String(peak.value.hour).padStart(2, "0")}:00`,
      fmt(peak.value.count),
      "messages in that hour, all year",
    );

  output.moments.slice(0, 5).forEach((m, n) => {
    const message = report.messages[m.candidateId];
    items.push({
      id: `moment-${m.candidateId}`,
      kicker: `Moment ${n + 1} of ${Math.min(5, output.moments.length)} · ${title ?? "Your group"}`,
      title: say(m.title),
      type: "moment",
      caption: say(m.caption),
      quote: message?.author
        ? `${message.author}: ${clip(message.text, 140)}`
        : "",
    });
  });

  items.push({
    id: "final",
    kicker: `The last card · ${title ?? "Your group"}`,
    title: FINAL_TITLE,
    type: "final",
    personality: say(output.personality),
    certificates: given.flatMap((k) => {
      const winner = winnerOf(report.awards, k);
      return winner ? [{ title: TITLES[k], winner }] : [];
    }),
  });
  return items;
}

function winnerOf(awards: Report["awards"], key: AwardKey): string | null {
  const a = awards[key];
  if (!a.ok) return null;
  const v = a.value as Record<string, unknown>;
  if (key === "topTalker") return (v.ranking as { name: string }[])[0].name;
  if (key === "emojiOfTheYear") return v.topSender as string;
  if (typeof v.name === "string") return v.name;
  return null;
}

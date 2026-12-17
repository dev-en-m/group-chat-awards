import {
  FINAL_TITLE,
  FREE,
  ORDER,
  SKIP_REASONS,
  TITLES,
  type AwardKey,
} from "../awards/meta";
import { freeSpeech, shortDate } from "../awards/freeSpeeches";
import type { CurrentReport } from "../report/current";

// One card in the story. Case 15 adds the paid kinds (emoji, heat map, final card, moments).
type Base = { id: string; kicker: string; title: string };
export type StoryItem =
  | (Base & {
      type: "note";
      intro: string;
      skipped: { title: string; reason: string }[];
      outro: string;
    })
  | (Base & {
      type: "numbers";
      nums: { v: string; l: string }[];
      speech: string;
    })
  | (Base & {
      type: "rank";
      winner: string;
      ranks: { name: string; count: string; w: number }[];
      speech: string;
    })
  | (Base & {
      type: "plain";
      winner: string;
      stat: string;
      statLabel: string;
      speech: string;
    })
  | (Base & { type: "moment"; caption: string; quote: string })
  | (Base & {
      type: "final";
      personality: string;
      certificates: { title: string; winner: string }[];
    });

const fmt = (n: number) => n.toLocaleString("en-US");

// freeStory turns the counts into the free cards: a note first if some awards were skipped,
// then the free awards that have a winner.
export function freeStory(report: CurrentReport): StoryItem[] {
  const { awards, title } = report;
  const given = ORDER.filter((k) => awards[k].ok);
  const total = given.length + 1; // + the final card
  const kicker = (k: AwardKey) =>
    `Award ${String(given.indexOf(k) + 1).padStart(2, "0")} of ${total}${title ? ` · ${title}` : ""}`;
  const items: StoryItem[] = [];

  const skipped = ORDER.filter((k) => !awards[k].ok);
  if (skipped.length > 0) {
    const year = awards.yearInNumbers.ok ? awards.yearInNumbers.value : null;
    const small = (year?.members ?? 0) <= 2;
    items.push({
      id: "note",
      type: "note",
      kicker: "Before your awards",
      title: small ? "A small but mighty chat" : "A few awards sat out",
      intro: `${small ? "Just 2 of you" : `${year?.members ?? 0} of you`}, and ${fmt(year?.messages ?? 0)} messages. Some awards could not be given, so we skipped them instead of showing an empty card:`,
      skipped: skipped.map((k) => ({
        title: TITLES[k],
        reason: SKIP_REASONS[k],
      })),
      outro: `You still get ${total} awards.${small ? " Small groups talk the most honestly." : ""}`,
    });
  }
  const year = awards.yearInNumbers;
  if (year.ok) {
    const v = year.value;
    items.push({
      id: "yearInNumbers",
      kicker: kicker("yearInNumbers"),
      title: TITLES.yearInNumbers,
      type: "numbers",
      speech: freeSpeech.yearInNumbers(v),
      nums: [
        { v: fmt(v.messages), l: "messages" },
        { v: fmt(v.words), l: "words" },
        { v: fmt(v.activeDays), l: "active days" },
        {
          v: shortDate(v.busiestDay),
          l: `busiest day, ${fmt(v.busiestDayMessages)} messages`,
        },
      ],
    });
  }
  const talker = awards.topTalker;
  if (talker.ok) {
    const v = talker.value;
    const top = v.ranking[0].value;
    items.push({
      id: "topTalker",
      kicker: kicker("topTalker"),
      title: TITLES.topTalker,
      type: "rank",
      winner: v.ranking[0].name,
      speech: freeSpeech.topTalker(v),
      ranks: v.ranking.slice(0, 8).map((x) => ({
        name: x.name,
        count: fmt(x.value),
        w: Math.round((x.value / top) * 100),
      })),
    });
  }
  const owl = awards.nightOwl;
  if (owl.ok) {
    const v = owl.value;
    items.push({
      id: "nightOwl",
      kicker: kicker("nightOwl"),
      title: TITLES.nightOwl,
      type: "plain",
      winner: v.name,
      stat: fmt(v.count),
      statLabel: "messages between 00:00 and 05:00",
      speech: freeSpeech.nightOwl(v),
    });
  }
  return items;
}

// The locked list on the left, in show order: paid awards that have a winner, then the final card.
export function lockedTitles(report: CurrentReport): string[] {
  return ORDER.filter((k) => !FREE.includes(k) && report.awards[k].ok)
    .map((k) => TITLES[k])
    .concat(FINAL_TITLE);
}

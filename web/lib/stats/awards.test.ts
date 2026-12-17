import { describe, expect, it } from "vitest";
import type { Message } from "../parser/types";
import * as A from "./awards";
import { byPeople, emojisIn, LAUGH } from "./helpers";

// msg("Kabir", "2026-03-12 21:46", "hi") builds one message in local time.
function msg(
  author: string,
  when: string,
  text = "hi",
  type: Message["type"] = "text",
): Message {
  const [date, clock] = when.split(" ");
  const [y, mo, d] = date.split("-").map(Number);
  const [h, mi, s = 0] = clock.split(":").map(Number);
  return {
    author,
    time: new Date(y, mo - 1, d, h, mi, s).getTime(),
    text,
    type,
  };
}
const people = (ms: Message[]) => byPeople(ms).sort((a, b) => a.time - b.time);
const value = <T>(
  r: { ok: true; value: T } | { ok: false; skip: string },
): T => {
  if (!r.ok) throw new Error(`skipped: ${r.skip}`);
  return r.value;
};

describe("helpers", () => {
  it("sees laughs and not ordinary words", () => {
    for (const t of ["😂", "hahaha", "HAHA", "lol", "lmao that", "😭😭"])
      expect(LAUGH.test(t), t).toBe(true);
    for (const t of ["ha", "hallo", "lollipop", "ok"])
      expect(LAUGH.test(t), t).toBe(false);
  });
  it("counts an emoji with a skin tone as one emoji", () => {
    expect(emojisIn("nice 👍🏽 👍🏽 ok 😂")).toEqual(["👍🏽", "👍🏽", "😂"]);
  });
});

describe("free awards", () => {
  const chat = people([
    msg("Kabir", "2026-03-12 21:00", "one two three"),
    msg("Riya", "2026-03-12 21:01", "four"),
    msg("Kabir", "2026-03-13 01:30", "five six"),
    msg("Kabir", "2026-03-13 04:52", "biryani", "text"),
    msg("Riya", "2026-03-13 09:00", "", "media"),
    msg("Kabir", "2026-03-12 21:05", "", "deleted"),
  ]);

  it("year in numbers counts messages, words, days and the busiest day", () => {
    expect(value(A.yearInNumbers(chat))).toEqual({
      messages: 6,
      words: 7,
      activeDays: 2,
      members: 2,
      busiestDay: "2026-03-12",
      busiestDayMessages: 3, // a tie: the earlier day wins
    });
  });
  it("top talker ranks everyone", () => {
    expect(value(A.topTalker(chat)).ranking).toEqual([
      { name: "Kabir", value: 4 },
      { name: "Riya", value: 2 },
    ]);
  });
  it("night owl counts 00:00 to 04:59 and finds the latest message", () => {
    expect(value(A.nightOwl(chat))).toEqual({
      name: "Kabir",
      count: 2,
      latest: "04:52",
    });
  });
  it("night owl is skipped when nobody is awake at night", () => {
    expect(A.nightOwl(people([msg("A", "2026-03-12 12:00")])).ok).toBe(false);
  });
});

describe("paid awards", () => {
  it("comedian counts messages that others laugh at within 2 minutes", () => {
    const ms = people([
      msg("Meera", "2026-03-12 20:00", "joke"),
      msg("Kabir", "2026-03-12 20:01", "😂"),
      msg("Meera", "2026-03-12 20:10", "joke 2"),
      msg("Riya", "2026-03-12 20:10:30", "hahaha"),
      msg("Kabir", "2026-03-12 20:20", "my joke"),
      msg("Kabir", "2026-03-12 20:20:10", "lol"), // own laugh: no
      msg("Riya", "2026-03-12 20:30", "late"),
      msg("Meera", "2026-03-12 20:35", "lol"), // 5 minutes: too late
    ]);
    expect(value(A.comedian(ms, 3))).toEqual({
      name: "Meera",
      count: 2,
      rate: 2 / 3,
    });
    expect(A.comedian(ms, 2)).toMatchObject({ ok: false });
  });

  it("fastest replier uses the median and ignores gaps over 2 hours", () => {
    const ms: Message[] = [];
    for (let i = 0; i < 12; i++) {
      ms.push(
        msg("Kabir", `2026-03-${10 + i} 10:00:00`),
        msg("Priya", `2026-03-${10 + i} 10:00:30`),
      );
      ms.push(
        msg("Rohan", `2026-03-${10 + i} 10:02:30`),
        msg("Kabir", `2026-03-${10 + i} 15:00:00`),
      ); // 5 hours: ignored
    }
    expect(value(A.fastestReplier(people(ms)))).toEqual({
      name: "Priya",
      medianSeconds: 30,
    });
  });

  it("conversation starter counts first messages after 6 hours of silence", () => {
    const ms = people([
      msg("Rohan", "2026-03-12 08:00"),
      msg("Riya", "2026-03-12 09:00"),
      msg("Rohan", "2026-03-12 16:00"),
      msg("Riya", "2026-03-13 09:00"),
      msg("Rohan", "2026-03-14 09:00"),
    ]);
    expect(value(A.conversationStarter(ms))).toEqual({
      name: "Rohan",
      count: 2,
    });
  });

  it("ghost is the longest silence of a full-period member", () => {
    const ms = people([
      msg("Ishaan", "2026-01-01 10:00"),
      msg("Tara", "2026-01-01 10:00"),
      msg("Late", "2026-06-01 10:00"),
      msg("Ishaan", "2026-06-02 10:00"),
      msg("Ishaan", "2026-07-13 10:00"),
      msg("Tara", "2026-12-20 10:00"),
      msg("Ishaan", "2026-12-21 10:00"),
      msg("Late", "2026-12-21 10:00"),
    ]);
    // Tara is silent from 1 January to 20 December: 353 days. Late joined in June, so Late cannot be the ghost.
    expect(value(A.ghost(ms, 3))).toMatchObject({ name: "Tara", days: 353 });
    expect(A.ghost(ms, 2)).toMatchObject({ ok: false });
  });
});

describe("more paid awards", () => {
  it("essay writer needs 50 messages and uses the average word count", () => {
    const ms: Message[] = [];
    for (let i = 0; i < 50; i++) {
      ms.push(
        msg(
          "Tara",
          `2026-03-12 10:${String(i).padStart(2, "0")}`,
          "one two three four five six",
        ),
      );
      ms.push(
        msg("Short", `2026-03-12 11:${String(i).padStart(2, "0")}`, "ok"),
      );
    }
    ms.push(
      msg(
        "Rare",
        "2026-03-12 12:00",
        "a very very very very very very very very long message",
      ),
    );
    expect(value(A.essayWriter(people(ms)))).toEqual({
      name: "Tara",
      averageWords: 6,
      groupAverageWords: 4,
    });
  });

  it("voice note champion, and a friendly skip when the export has no voice notes", () => {
    const ms = people([
      msg("Zoya", "2026-03-12 10:00", "", "voice"),
      msg("Zoya", "2026-03-12 10:01", "", "voice"),
      msg("A", "2026-03-12 10:02", "", "voice"),
    ]);
    expect(value(A.voiceNoteChampion(ms))).toEqual({ name: "Zoya", count: 2 });
    expect(
      A.voiceNoteChampion(people([msg("A", "2026-03-12 10:00", "", "media")])),
    ).toMatchObject({ ok: false });
  });

  it("emoji of the year, and who sends it most", () => {
    const ms = people([
      msg("Aarav", "2026-03-12 10:00", "😂😂 ok"),
      msg("Riya", "2026-03-12 10:01", "😂 🙏"),
    ]);
    expect(value(A.emojiOfTheYear(ms))).toEqual({
      emoji: "😂",
      count: 3,
      topSender: "Aarav",
      topSenderCount: 2,
    });
  });

  it("peak hour finds the busiest weekday and hour", () => {
    // 15 March 2026 is a Sunday.
    const ms = people([
      msg("A", "2026-03-15 22:00"),
      msg("B", "2026-03-15 22:30"),
      msg("A", "2026-03-16 09:00"),
    ]);
    expect(value(A.peakHour(ms))).toMatchObject({
      weekday: 0,
      hour: 22,
      count: 2,
    });
  });
});

describe("computeAwards", () => {
  it("ignores system lines and skips awards for a group of 2 with a friendly reason", () => {
    const awards = A.computeAwards([
      { author: null, time: 0, text: "Kabir created group", type: "system" },
      msg("Kabir", "2026-03-12 10:00"),
      msg("Riya", "2026-03-12 10:01"),
    ]);
    expect(value(awards.yearInNumbers).messages).toBe(2);
    expect(awards.ghost).toMatchObject({ ok: false });
    expect(awards.comedian).toMatchObject({ ok: false });
  });

  it("handles 100,000 messages in under 2 seconds", () => {
    const start = new Date(2026, 0, 1).getTime();
    const ms: Message[] = Array.from({ length: 100_000 }, (_, i) => ({
      author: `Member ${i % 8}`,
      time: start + i * 5 * 60_000,
      text: i % 7 ? "haha nice 😂" : "ok",
      type: "text",
    }));
    const started = performance.now();
    A.computeAwards(ms);
    expect(performance.now() - started).toBeLessThan(2000);
  });
});

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseChat } from "../parser/parse";
import { buildPayload } from "../privacy/payload";
import { restoreNames } from "../privacy/names";
import { computeAwards } from "../stats/awards";
import { SAMPLE_OUTPUT } from "./output";

// The same file the browser loads for "Try a sample chat".
const text = readFileSync(new URL("../../public/sample/goa-trip-gang.txt", import.meta.url), "utf8");
const parsed = parseChat(text);
if (!parsed.ok) throw new Error(parsed.reason);
const awards = computeAwards(parsed.messages);
const winner = (key: keyof typeof awards) => {
  const r = awards[key];
  if (!r.ok) throw new Error(`${key} skipped: ${r.skip}`);
  return r.value as Record<string, unknown>;
};

describe("sample chat: Goa Trip Gang", () => {
  it("has the expected size", () => {
    expect(winner("yearInNumbers")).toMatchObject({ messages: 6228, members: 8 });
  });

  it("gives the expected winner for each award", () => {
    expect((winner("topTalker").ranking as { name: string }[])[0].name).toBe("Priya");
    expect(winner("nightOwl").name).toBe("Kabir");
    expect(winner("comedian").name).toBe("Meera");
    expect(winner("fastestReplier").name).toBe("Priya");
    expect(winner("conversationStarter").name).toBe("Rohan");
    expect(winner("ghost")).toMatchObject({ name: "Ishaan", days: 40 });
    expect(winner("essayWriter").name).toBe("Tara");
    expect(winner("voiceNoteChampion").name).toBe("Zoya");
    expect(winner("emojiOfTheYear")).toMatchObject({ emoji: "😂", topSender: "Aarav" });
    expect(winner("peakHour")).toMatchObject({ weekday: 0, hour: 23 }); // Sunday 23:00
  });

  it("stored output matches the real payload: every moment is a real candidate", () => {
    const { payload, book } = buildPayload(parsed.messages, awards);
    const ids = new Set(payload.candidates.map((c) => c.id));
    for (const m of SAMPLE_OUTPUT.moments) expect(ids.has(m.candidateId), `moment ${m.candidateId}`).toBe(true);
    expect(Object.keys(SAMPLE_OUTPUT.speeches).sort()).toEqual(Object.keys(awards).sort());
    expect(restoreNames(SAMPLE_OUTPUT.speeches.nightOwl, book)).toContain("Kabir sent 261 messages");
  });
});
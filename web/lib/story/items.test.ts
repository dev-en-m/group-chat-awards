import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseChat } from "../parser/parse";
import { groupName } from "../report/groupName";
import { computeAwards } from "../stats/awards";
import type { Message } from "../parser/types";
import { freeStory, lockedTitles } from "./items";

const report = (messages: Message[]) => ({
  id: 1,
  source: "upload" as const,
  title: groupName(messages),
  messages,
  awards: computeAwards(messages),
  hidden: [],
});

describe("free story", () => {
  it("gives the sample chat 3 free cards out of 12, with the group name", () => {
    const parsed = parseChat(
      readFileSync(
        new URL("../../public/sample/goa-trip-gang.txt", import.meta.url),
        "utf8",
      ),
    );
    if (!parsed.ok) throw new Error(parsed.reason);
    const items = freeStory(report(parsed.messages));
    expect(items.map((i) => i.type)).toEqual(["numbers", "rank", "plain"]);
    expect(items[0].kicker).toBe("Award 01 of 12 · Goa Trip Gang");
    expect(lockedTitles(report(parsed.messages))).toHaveLength(9);
  });

  it("starts a group of 2 with a friendly note about the skipped awards", () => {
    const t0 = new Date(2026, 2, 12, 20, 0).getTime();
    const ms: Message[] = Array.from({ length: 60 }, (_, i) => ({
      author: i % 2 ? "Anya" : "Dev",
      time: t0 + i * 60_000,
      text: "hello there",
      type: "text",
    }));
    const items = freeStory(report(ms));
    expect(items[0]).toMatchObject({
      type: "note",
      title: "A small but mighty chat",
    });
    if (items[0].type !== "note") throw new Error("no note");
    expect(items[0].skipped.map((s) => s.title)).toContain("The ghost");
  });
});

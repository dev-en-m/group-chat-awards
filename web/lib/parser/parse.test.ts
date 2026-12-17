import { describe, expect, it } from "vitest";
import { android12, android24, iphone, iphone12 } from "./fixtures";
import { parseChat } from "./parse";
import type { Message } from "./types";

function parse(text: string): Message[] {
  const result = parseChat(text);
  if (!result.ok) throw new Error(`parse failed: ${result.reason}`);
  return result.messages;
}

const at = (y: number, mo: number, d: number, h: number, mi: number, s = 0) => new Date(y, mo - 1, d, h, mi, s).getTime();

describe("parseChat: one table for every format", () => {
  const cases: { name: string; input: string; index: number; want: Partial<Message> }[] = [
    { name: "android 24h text", input: android24, index: 2, want: { author: "Kabir", text: "Who is in for Goa?", type: "text", time: at(2026, 3, 12, 21, 46) } },
    { name: "android system line", input: android24, index: 1, want: { author: null, type: "system" } },
    { name: "android emoji name and continuation", input: android24, index: 3, want: { author: "Riya 🌸", text: "me!!\nand my cousin too" } },
    { name: "android phone number author, media", input: android24, index: 4, want: { author: "+91 98765 43210", type: "media", text: "" } },
    { name: "android deleted", input: android24, index: 5, want: { type: "deleted", text: "" } },
    { name: "android edited", input: android24, index: 6, want: { type: "edited", text: "see you at 9" } },
    { name: "android 12h PM", input: android12, index: 0, want: { time: at(2026, 3, 12, 21, 45) } },
    { name: "android 12h 12 AM is midnight", input: android12, index: 1, want: { time: at(2026, 3, 13, 0, 5) } },
    { name: "android voice note file", input: android12, index: 2, want: { type: "voice" } },
    { name: "iphone system line", input: iphone, index: 0, want: { author: null, type: "system" } },
    { name: "iphone text with seconds", input: iphone, index: 1, want: { author: "Kabir", text: "Who is in for Goa?", time: at(2026, 3, 12, 21, 46, 1) } },
    { name: "iphone unknown contact tilde", input: iphone, index: 2, want: { author: "Riya", text: "me!!" } },
    { name: "iphone image", input: iphone, index: 3, want: { type: "media" } },
    { name: "iphone voice note", input: iphone, index: 4, want: { type: "voice" } },
    { name: "iphone deleted", input: iphone, index: 5, want: { type: "deleted" } },
    { name: "iphone edited", input: iphone, index: 6, want: { type: "edited", text: "see you at 9" } },
    { name: "iphone 12h", input: iphone12, index: 0, want: { time: at(2026, 3, 12, 21, 45, 12) } },
  ];

  it.each(cases)("$name", ({ input, index, want }) => {
    expect(parse(input)[index]).toMatchObject(want);
  });
});

describe("parseChat: whole chats and failures", () => {
  it("counts messages, not lines", () => {
    expect(parse(android24)).toHaveLength(7);
    expect(parse(iphone)).toHaveLength(7);
  });

  it("reads month first when a second part is over 12", () => {
    expect(parse("3/13/26, 9:45 PM - A: hi")[0].time).toBe(at(2026, 3, 13, 21, 45));
  });

  it("gives clear failure reasons", () => {
    expect(parseChat("")).toEqual({ ok: false, reason: "empty_file" });
    expect(parseChat("  \n\n")).toEqual({ ok: false, reason: "empty_file" });
    expect(parseChat("Dear diary,\ntoday was fine.")).toEqual({ ok: false, reason: "not_whatsapp_export" });
  });

  it("parses 100,000 messages in under 2 seconds", () => {
    const lines = Array.from({ length: 100_000 }, (_, i) =>
      `12/03/2026, ${String(i % 24).padStart(2, "0")}:${String(i % 60).padStart(2, "0")} - Member ${i % 8}: message number ${i}`);
    const started = performance.now();
    const messages = parse(lines.join("\n"));
    expect(messages).toHaveLength(100_000);
    expect(performance.now() - started).toBeLessThan(2000);
  });
});
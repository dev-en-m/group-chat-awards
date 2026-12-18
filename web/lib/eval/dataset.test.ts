import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseChat } from "../parser/parse";
import { buildDataset, SLICES } from "./dataset";

const parsed = parseChat(readFileSync("public/sample/goa-trip-gang.txt", "utf8"));
const messages = parsed.ok ? parsed.messages : [];
const authors = [...new Set(messages.map((m) => m.author).filter((a): a is string => !!a))];

describe("buildDataset", () => {
  const items = buildDataset(messages);

  it("makes one item for each slice with a stable name", () => {
    expect(items.map((i) => i.name)).toEqual(SLICES.map((s) => s.name));
  });

  it("keeps only coded names and at most 40 candidates", () => {
    for (const item of items) {
      expect(item.payload.candidates.length).toBeLessThanOrEqual(40);
      expect(item.payload.members.every((m) => /^Member [A-Z]$/.test(m))).toBe(true);
      for (const name of authors) expect(JSON.stringify(item.payload)).not.toContain(name);
    }
  });

  it("keeps the narrow 40 for prompt v1 and a wide pool for prompt v2", () => {
    for (const item of items) {
      expect(item.payload.candidates.length).toBeLessThanOrEqual(40);
      expect(item.wide.length).toBeLessThanOrEqual(120);
      expect(item.wide.length).toBeGreaterThanOrEqual(item.payload.candidates.length);
      for (const c of item.payload.candidates) expect(item.wide.map((w) => w.id)).toContain(c.id);
    }
    expect(items.find((i) => i.name === "sample-full")!.wide.length).toBeGreaterThan(40);
  });

  it("makes smaller chats from smaller slices", () => {
    const small = items.find((i) => i.name === "sample-first-300")!;
    const full = items.find((i) => i.name === "sample-full")!;
    expect(small.messages).toBeLessThan(full.messages);
  });
});

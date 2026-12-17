import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseChat } from "../parser/parse";
import { codeNames } from "../privacy/names";
import { groupName } from "../report/groupName";
import { SAMPLE_OUTPUT } from "../sample/output";
import { computeAwards } from "../stats/awards";
import { paidStory } from "./paid";

const parsed = parseChat(
  readFileSync(
    new URL("../../public/sample/goa-trip-gang.txt", import.meta.url),
    "utf8",
  ),
);
if (!parsed.ok) throw new Error(parsed.reason);
const messages = parsed.messages;
const report = {
  title: groupName(messages),
  messages,
  awards: computeAwards(messages),
  hidden: [],
};
const book = codeNames(
  messages.filter((m) => m.author && m.type !== "system").map((m) => m.author!),
);

describe("paid story", () => {
  const items = paidStory(report, SAMPLE_OUTPUT, book);

  it("has every award, 5 moments and the final card, in order", () => {
    expect(items.map((i) => i.type)).toEqual([
      "numbers",
      "rank",
      "plain",
      ...Array(8).fill("plain"),
      ...Array(5).fill("moment"),
      "final",
    ]);
    expect(items[0].kicker).toBe("Award 01 of 12 · Goa Trip Gang");
    expect(items.at(-1)?.title).toBe("The group, certified");
  });

  it("puts the real names back into every speech, moment and the personality", () => {
    const text = JSON.stringify(items);
    expect(text).not.toMatch(/Member [A-Z]/);
    const top = items[1];
    if (top.type !== "rank") throw new Error("not a rank card");
    expect(top.speech).toContain(book.toName.get("Member A")!);
  });

  it("gives the final card a certificate for each award that has a winner", () => {
    const last = items.at(-1);
    if (last?.type !== "final") throw new Error("no final card");
    expect(last.certificates).toHaveLength(9);
    expect(last.certificates[0]).toEqual({
      title: "Top talker",
      winner: book.toName.get("Member A"),
    });
  });

  it("shows the quoted message on a moment card", () => {
    const moment = items.find((i) => i.type === "moment");
    if (moment?.type !== "moment") throw new Error("no moment");
    expect(moment.quote).toMatch(/^[^:]+: .+/);
  });

  it("works without the real chat: codes stay codes, and no quote is shown", () => {
    const codes = paidStory(
      { ...report, messages: [] },
      SAMPLE_OUTPUT,
      { toCode: new Map(), toName: new Map() },
    );
    const moment = codes.find((i) => i.type === "moment");
    expect(moment?.type === "moment" && moment.quote).toBe("");
    expect(JSON.stringify(codes)).toContain("Member A");
  });
});

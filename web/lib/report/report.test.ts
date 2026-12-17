import { describe, expect, it } from "vitest";
import { freeSpeech, shortDate } from "../awards/freeSpeeches";
import { groupName } from "./groupName";

describe("group name", () => {
  it("reads the name from system lines, and the last rename wins", () => {
    expect(
      groupName([
        {
          author: null,
          time: 0,
          text: 'Kabir created group "Goa Plan"',
          type: "system",
        },
        {
          author: null,
          time: 1,
          text: 'Riya changed the subject from "Goa Plan" to "Goa Trip Gang"',
          type: "system",
        },
      ]),
    ).toBe("Goa Trip Gang");
    expect(
      groupName([
        { author: "A", time: 0, text: 'created group "x"', type: "text" },
      ]),
    ).toBeNull();
  });
});

describe("free speeches", () => {
  it("use the real numbers", () => {
    expect(shortDate("2026-06-07")).toBe("7 Jun");
    expect(
      freeSpeech.topTalker({
        ranking: [
          { name: "Priya", value: 25 },
          { name: "Kabir", value: 75 },
        ],
        share: 0.25,
      }),
    ).toBe(
      "Priya sent 25% of everything this group said. The other one was the audience.",
    );
    expect(
      freeSpeech.nightOwl({ name: "Kabir", count: 261, latest: "04:11" }),
    ).toContain("the latest one at 04:11");
  });
});

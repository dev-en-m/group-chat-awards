import { describe, expect, it } from "vitest";
import { codeNames } from "../privacy/names";
import { decodeNames, encodeNames, restoreDeep, shareUrl } from "./link";

const book = codeNames(["Priya", "Priya", "Zoë 🙂", "Kabir", "Kabir", "Kabir"]);

describe("name map in the link", () => {
  it("survives the trip through the fragment, with accents and emoji", () => {
    const back = decodeNames(encodeNames(book));
    expect(back.toName.get("Member A")).toBe("Kabir");
    expect(back.toName.get("Member C")).toBe("Zoë 🙂");
  });

  it("uses only address-safe characters", () => {
    expect(encodeNames(book)).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it("gives an empty map for a missing or broken fragment", () => {
    expect(decodeNames("").toName.size).toBe(0);
    expect(decodeNames("%%%not-base64").toName.size).toBe(0);
    expect(decodeNames(encodeNames(book).slice(0, 10)).toName.size).toBe(0);
  });

  it("puts the map after # so the server never receives it", () => {
    const url = new URL(shareUrl("abc", book));
    expect(url.pathname).toBe("/s/abc");
    expect(url.search).toBe("");
    expect(url.hash.length).toBeGreaterThan(5);
  });
});

describe("restoreDeep", () => {
  it("restores names in every string, however deep", () => {
    const out = restoreDeep(
      { a: "Member A won", b: [{ c: "Member B and Member C" }], n: 5 },
      book,
    );
    expect(out).toEqual({
      a: "Kabir won",
      b: [{ c: "Priya and Zoë 🙂" }],
      n: 5,
    });
  });
});

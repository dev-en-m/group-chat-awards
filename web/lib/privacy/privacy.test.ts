import { describe, expect, it } from "vitest";
import type { Message } from "../parser/types";
import { computeAwards } from "../stats/awards";
import { MAX_CANDIDATES, MAX_CHARACTERS, selectCandidates } from "./candidates";
import { cleanText, namePatterns } from "./clean";
import { codeNames, restoreNames } from "./names";
import { buildPayload } from "./payload";

const t0 = new Date(2026, 2, 12, 20, 0).getTime();
const m = (author: string, minute: number, text: string): Message => ({ author, time: t0 + minute * 60_000, text, type: "text" });

const lines: [string, string][] = [
  ["Kabir", "who is coming to Goa this year"],
  ["Riya Sharma 🌸", "riya is coming, ask @Kabir about Priyanka"],
  ["Priyanka", "Priyanka is always coming, no doubt"],
  ["+91 98765 43210", "call me on +91 98765 43210 or mail kabir.k@gmail.com"],
  ["Kabir", "plan is here https://maps.google.com/goa?x=1 and www.goa-trip.in"],
  ["Riya Sharma 🌸", "@919812345678 please send the money to Sharma today"],
];
// Someone else laughs after every line, so every line becomes a candidate and must be cleaned.
const chat: Message[] = lines.flatMap(([author, text], i) => [
  m(author, i * 10, text),
  m(author === "Priyanka" ? "Kabir" : "Priyanka", i * 10 + 1, "😂"),
]);

describe("name coding", () => {
  const book = codeNames(chat.map((x) => x.author!));

  it("gives the most active member Member A, and ties go A to Z", () => {
    expect(book.toCode.get("Priyanka")).toBe("Member A"); // 7 messages
    expect(book.toCode.get("Kabir")).toBe("Member B"); // 3
    expect(book.toCode.get("Riya Sharma 🌸")).toBe("Member C"); // 2
    expect(book.toCode.get("+91 98765 43210")).toBe("Member D"); // 1
  });

  it("puts the real names back, and reads Member AB before Member A", () => {
    const big = codeNames(Array.from({ length: 30 }, (_, i) => `Person ${String(i).padStart(2, "0")}`));
    expect(restoreNames("Member A thanks Member AB", big)).toBe("Person 00 thanks Person 27");
    expect(restoreNames("Member C and Member Z", book)).toBe("Riya Sharma 🌸 and Member Z");
  });
});

describe("text cleaning", () => {
  const book = codeNames(chat.map((x) => x.author!));
  const clean = (text: string) => cleanText(text, namePatterns(book));

  it("replaces names and first names, but not inside other words", () => {
    expect(clean("riya is coming, ask @Kabir about Priyanka")).toBe("Member C is coming, ask Member B about Member A");
    expect(clean("send the money to Sharma")).toBe("send the money to Member C");
  });
  it("replaces phone numbers, emails, links and unknown mentions", () => {
    expect(clean("call me on +91 98765 43210 or mail kabir.k@gmail.com")).toBe("call me on Member D or mail [email]");
    expect(clean("call 98123 45678 now")).toBe("call [phone] now");
    expect(clean("see https://maps.google.com/goa?x=1 and www.goa-trip.in")).toBe("see [link] and [link]");
    expect(clean("@919812345678 hello")).toBe("[mention] hello");
  });
});

describe("candidates and payload", () => {
  it("chooses at most 40 messages and cuts each to 200 characters", () => {
    const long: Message[] = Array.from({ length: 5000 }, (_, i) =>
      m(`Friend ${i % 6}`, i * 7, i % 3 ? "lol that is so true " + "word ".repeat(80) : "this is a very funny joke"));
    const ids = selectCandidates(long);
    expect(ids.length).toBeLessThanOrEqual(MAX_CANDIDATES);
    expect(new Set(ids).size).toBe(ids.length);
    const { payload } = buildPayload(long, computeAwards(long));
    expect(payload.candidates.every((c) => c.text.length <= MAX_CHARACTERS)).toBe(true);
  });

  it("sends a wide pool of up to 120 messages, and the narrow formula of 40 stays inside it", () => {
    const long: Message[] = Array.from({ length: 5000 }, (_, i) =>
      m(`Friend ${i % 6}`, i * 7, i % 3 ? "lol that is so true " + "word ".repeat(80) : "this is a very funny joke " + i));
    const wide = selectCandidates(long);
    const narrow = selectCandidates(long, true);
    expect(narrow.length).toBeLessThanOrEqual(40);
    expect(wide.length).toBeGreaterThan(narrow.length);
    expect(wide.length).toBeLessThanOrEqual(MAX_CANDIDATES);
    expect(MAX_CANDIDATES).toBe(120);
    for (const id of narrow) expect(wide).toContain(id);
    const awards = computeAwards(long);
    expect(buildPayload(long, awards).payload.candidates.length).toBe(wide.length);
    expect(buildPayload(long, awards, true).payload.candidates.length).toBe(narrow.length);
  });

  it("proves the payload holds no name, phone number, email address or link", () => {
    const { payload, book } = buildPayload(chat, computeAwards(chat));
    expect(payload.candidates).toHaveLength(6); // every real line is in it, cleaned
    const sent = JSON.stringify(payload).toLowerCase();
    for (const secret of ["kabir", "riya", "sharma", "priyanka", "🌸", "98765", "919812345678", "gmail", "http", "www.", "@"])
      expect(sent, `payload contains "${secret}"`).not.toContain(secret);
    expect(payload.members).toEqual(["Member A", "Member B", "Member C", "Member D"]);
    expect(book.toName.get("Member A")).toBe("Priyanka"); // the code book stays in the browser
  });
});
import type { CodeBook } from "./names";

const LINK = /\b(?:https?:\/\/|www\.)\S+/gi;
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/g;
const MENTION = /@[\p{L}\p{N}_]+/gu; // WhatsApp mentions look like @Riya or @919876543210
const PHONE = /\+?\d[\d\s().-]{7,}\d/g; // 9 or more digits with spaces or dashes

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Each real name, and each word of 3 letters or more in it ("Riya" from "Riya Sharma 🌸"),
// becomes the member's code. The longest names go first, so "Riya Sharma" wins over "Riya".
export function namePatterns(book: CodeBook): { pattern: RegExp; code: string }[] {
  const pairs: { text: string; code: string }[] = [];
  for (const [name, code] of book.toCode) {
    pairs.push({ text: name, code });
    for (const word of name.split(/\s+/)) if (/\p{L}{3,}/u.test(word)) pairs.push({ text: word, code });
  }
  return pairs
    .sort((a, b) => b.text.length - a.text.length)
    .map(({ text, code }) => ({
      // Not inside another word: "Riya" must not change "Priyanka".
      pattern: new RegExp(`(?<![\\p{L}\\p{N}])${escape(text)}(?![\\p{L}\\p{N}])`, "giu"),
      code,
    }));
}

// cleanText removes everything that points at a real person.
// The order matters: links and emails first (they hold @ and digits), then names, then mentions, then phones.
export function cleanText(text: string, patterns: { pattern: RegExp; code: string }[]): string {
  let out = text.replace(LINK, "[link]").replace(EMAIL, "[email]");
  for (const { pattern, code } of patterns) out = out.replace(pattern, code);
  out = out.replace(/@(Member [A-Z]{1,2})\b/g, "$1"); // "@Riya" became "@Member B": keep the code
  return out.replace(MENTION, "[mention]").replace(PHONE, "[phone]");
}
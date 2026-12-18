import type { Message } from "../parser/types";
import type { Awards } from "../stats/types";
import { selectCandidates, MAX_CHARACTERS, type Candidate } from "./candidates";
import { cleanText, namePatterns } from "./clean";
import { codeNames, type CodeBook } from "./names";

export type Payload = { members: string[]; stats: Awards; candidates: Candidate[] };

// Every string in the awards that is exactly a member's name becomes that member's code.
function codeValues<T>(value: T, book: CodeBook): T {
  if (typeof value === "string") return (book.toCode.get(value) ?? value) as T;
  if (Array.isArray(value)) return value.map((v) => codeValues(v, book)) as T;
  if (value && typeof value === "object")
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, codeValues(v, book)])) as T;
  return value;
}

// buildPayload is the ONLY thing that leaves the browser. The code book stays behind.
export function buildPayload(messages: Message[], awards: Awards, narrow = false): { payload: Payload; book: CodeBook } {
  const people = messages.filter((m) => m.author !== null && m.type !== "system");
  const book = codeNames(people.map((m) => m.author!));
  const patterns = namePatterns(book);
  const candidates = selectCandidates(messages, narrow).map((id) => ({
    id,
    author: book.toCode.get(messages[id].author!)!,
    time: Math.floor(messages[id].time / 1000), // the server stores Unix seconds
    text: cleanText(messages[id].text, patterns).slice(0, MAX_CHARACTERS), // clean first, then cut
  }));
  return { payload: { members: [...book.toName.keys()], stats: codeValues(awards, book), candidates }, book };
}
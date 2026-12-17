import type { Message, MessageType, ParseResult } from "./types";

// One line that starts a message, for every format:
//   Android: 12/03/2026, 21:45 - Kabir: hi      or 3/12/26, 9:45\u202fPM - Kabir: hi
//   iPhone:  [12/03/2026, 21:45:12] Kabir: hi   or [3/12/26, 9:45:12\u202fPM] Kabir: hi
// Groups: 1 first date part, 2 second date part, 3 year, 4 hour, 5 minute, 6 second, 7 A or P, 8 the rest.
const START =
  /^\[?(\d{1,2})[/.](\d{1,2})[/.](\d{2,4}),? (\d{1,2}):(\d{2})(?::(\d{2}))?(?:[\s]?([AaPp])\.?[Mm]\.?)?\]?(?: -)? (.*)$/;

// Invisible direction marks that WhatsApp adds. We remove them after we read them.
const MARKS = /[\u200e\u200f\u202a-\u202e]/g;

type RawLine = {
  a: number;
  b: number;
  year: number;
  hour: number;
  minute: number;
  second: number;
  rest: string;
};

function readStart(line: string): RawLine | null {
  const m = START.exec(line.replace(/^\u200e/, ""));
  if (!m) return null;
  let hour = Number(m[4]);
  const half = m[7]?.toUpperCase();
  if (half === "P" && hour < 12) hour += 12; // 9 PM -> 21
  if (half === "A" && hour === 12) hour = 0; // 12 AM -> 0
  const year = Number(m[3]);
  return {
    a: Number(m[1]),
    b: Number(m[2]),
    year: year < 100 ? 2000 + year : year,
    hour,
    minute: Number(m[5]),
    second: Number(m[6] ?? 0),
    rest: m[8],
  };
}

// dayFirst looks at every date once. A first part over 12 can only be a day; a second part over 12
// can only be a day too. If no date tells us, we choose day first, like most WhatsApp users.
function dayFirst(lines: RawLine[]): boolean {
  for (const l of lines) {
    if (l.a > 12) return true;
    if (l.b > 12) return false;
  }
  return true;
}

const MEDIA =
  /^(<Media omitted>|(image|video|sticker|GIF|document|Contact card) omitted|.+ \(file attached\))$/i;
const VOICE = /^(audio omitted|PTT-.+\.opus \(file attached\))$/i;
const DELETED = /^(This message was deleted|You deleted this message)\.?$/;
const EDITED = /\s*<This message was edited>$/;

function classify(raw: string): { type: MessageType; text: string } {
  const text = raw.replace(MARKS, "").trim();
  if (VOICE.test(text)) return { type: "voice", text: "" }; // before MEDIA: a voice file is also "file attached"
  if (MEDIA.test(text)) return { type: "media", text: "" };
  if (DELETED.test(text)) return { type: "deleted", text: "" };
  if (EDITED.test(text))
    return { type: "edited", text: text.replace(EDITED, "") };
  return { type: "text", text };
}

// splitAuthor turns "Kabir: hi" into author and text. A line with no "name: " part is a system line.
// iPhone writes its system lines with the group name as author, and a mark at the start of the text.
function splitAuthor(rest: string): {
  author: string | null;
  body: string;
  system: boolean;
} {
  const i = rest.indexOf(": ");
  if (i <= 0) return { author: null, body: rest, system: true };
  const author = rest
    .slice(0, i)
    .replace(MARKS, "")
    .replace(/^~\s*/, "")
    .trim();
  const body = rest.slice(i + 2);
  const iphoneSystem =
    body.startsWith("\u200e") &&
    !MEDIA.test(body.replace(MARKS, "")) &&
    !VOICE.test(body.replace(MARKS, "")) &&
    !DELETED.test(body.replace(MARKS, ""));
  return { author, body, system: iphoneSystem };
}

export type Progress = (linesDone: number, linesTotal: number) => void;

export function parseChat(input: string, onProgress?: Progress): ParseResult {
  const lines = input.replace(/^\ufeff/, "").split(/\r?\n/);
  const firstLine = lines.find((l) => l.trim() !== "");
  if (firstLine === undefined) return { ok: false, reason: "empty_file" };
  if (!readStart(firstLine))
    return { ok: false, reason: "not_whatsapp_export" };

  // Pass 1: find where each message starts. Lines with no timestamp belong to the message before.
  const starts: { raw: RawLine; extra: string[] }[] = [];
  lines.forEach((line, i) => {
    const raw = readStart(line);
    if (raw) starts.push({ raw, extra: [] });
    else if (starts.length > 0 && line !== "")
      starts[starts.length - 1].extra.push(line);
    if (onProgress && i % 5000 === 0) onProgress(i, lines.length);
  });

  // Pass 2: now that we know the date order, build the messages.
  const dayIsFirst = dayFirst(starts.map((s) => s.raw));
  const messages: Message[] = starts.map(({ raw, extra }) => {
    const day = dayIsFirst ? raw.a : raw.b;
    const month = dayIsFirst ? raw.b : raw.a;
    const time = new Date(
      raw.year,
      month - 1,
      day,
      raw.hour,
      raw.minute,
      raw.second,
    ).getTime();
    const { author, body, system } = splitAuthor(raw.rest);
    const full = [body, ...extra].join("\n");
    if (system || author === null)
      return {
        time,
        author: null,
        text: full.replace(MARKS, "").trim(),
        type: "system",
      };
    return { time, author, ...classify(full) };
  });
  onProgress?.(lines.length, lines.length);
  return { ok: true, messages };
}

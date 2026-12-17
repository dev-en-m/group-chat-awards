// Makes the sample chat "Goa Trip Gang": 8 friends, one year, a clear winner for each award.
// It uses a fixed seed, so every run writes exactly the same file.
// Run from web/: npx tsx scripts/make-sample-chat.ts
import { writeFileSync } from "node:fs";

// A tiny random number generator with a seed (mulberry32), so the chat never changes between runs.
let seed = 2026;
function random(): number {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = <T>(items: T[]): T => items[Math.floor(random() * items.length)];
const chance = (p: number) => random() < p;

const MEMBERS = ["Priya", "Kabir", "Meera", "Aarav", "Rohan", "Ishaan", "Tara", "Zoya"];
// Priya talks most. The weights are her share of ordinary messages.
const WEIGHT: Record<string, number> = { Priya: 7, Kabir: 3, Meera: 3, Aarav: 3, Rohan: 2, Ishaan: 2, Tara: 1, Zoya: 2 };

const SHORT = [
  "ok", "same", "who is coming", "send the plan", "where are you", "on my way", "this is so true",
  "I am hungry", "who ate my samosa", "chai at 5?", "let's go this weekend", "not me", "100%",
  "did anyone book the tickets", "I can't today", "tomorrow then", "what time", "who has the charger",
  "the match was crazy", "office is killing me", "traffic is unreal today", "send pics", "ha ok",
];
const JOKES = [
  "Rohan's plan has 3 steps and none of them is booking", "my diet starts tomorrow, like every day since 2019",
  "Goa plan status: still a plan", "I have 47 tabs open and all of them are recipes",
  "my landlord texts me more than all of you", "I told my boss I was sick. He is in this group.",
  "the gym called. They want to know if I am alive", "Aarav's cooking set off the smoke alarm and the neighbours clapped",
];
const ESSAY =
  "okay so here is my full thought on the Goa plan, because nobody reads the long messages: " +
  "we book the train for Friday night, we share 2 rooms, Kabir does not choose the hotel this time, " +
  "and everyone sends the money to Priya before Wednesday or we all stay home again like last year";
const NIGHT = ["anyone awake", "can't sleep", "biryani at 3 am is a personality", "why is the sky so loud", "ok one more episode"];
const LAUGHS = ["😂", "😂😂", "hahaha", "lol", "🤣", "😭😂", "haha this"];
const EMOJI = ["😂", "😂", "🙏", "🔥", "❤️", "👀"];

type Line = { time: Date; author: string; text: string };
const lines: Line[] = [];
const say = (time: Date, author: string, text: string) => lines.push({ time: new Date(time), author, text });

function weightedMember(exclude: string[] = []): string {
  const pool = MEMBERS.filter((m) => !exclude.includes(m));
  const total = pool.reduce((sum, m) => sum + WEIGHT[m], 0);
  let r = random() * total;
  for (const m of pool) if ((r -= WEIGHT[m]) < 0) return m;
  return pool[pool.length - 1];
}

// Ishaan disappears from 2 June to 12 July: the Ghost.
const ghostFrom = new Date(2026, 5, 2, 23, 59);
const ghostTo = new Date(2026, 6, 12, 0, 0);
const away = (who: string, t: Date) => who === "Ishaan" && t > ghostFrom && t < ghostTo;

// One evening conversation. Priya answers fast, Meera makes people laugh, Tara writes essays.
function conversation(start: Date, size: number) {
  const t = new Date(start);
  let last = "";
  for (let i = 0; i < size; i++) {
    let who = weightedMember(last ? [last] : []);
    if (away(who, t)) who = "Priya";
    const gap = who === "Priya" ? 20 + random() * 25 : 60 + random() * 420; // seconds
    t.setSeconds(t.getSeconds() + gap);
    let text = pick(SHORT);
    if (who === "Meera" && chance(0.6)) text = pick(JOKES);
    if (who === "Tara" && chance(0.7)) text = ESSAY;
    if (who === "Zoya" && chance(0.5)) text = "\u200eaudio omitted"; // a voice note in an iPhone export
    if (who === "Aarav" && chance(0.5)) text = `${text} ${pick(EMOJI)}`;
    if (chance(0.06)) text = "\u200eimage omitted";
    say(t, who, text);
    // Meera's jokes get a laugh within a minute, from someone else.
    if (who === "Meera" && JOKES.includes(text)) {
      t.setSeconds(t.getSeconds() + 15 + random() * 30);
      const laugher = weightedMember(["Meera"]);
      if (!away(laugher, t)) say(t, laugher, pick(LAUGHS));
    }
    last = who;
  }
}

// The year: most days have a morning start by Rohan, an evening conversation, and some nights have Kabir.
const day = new Date(2026, 0, 1);
const end = new Date(2026, 11, 15);
say(new Date(2026, 0, 1, 0, 1), "", "Messages and calls are end-to-end encrypted. Only people in this chat can read them.");
say(new Date(2026, 0, 1, 0, 2), "", "Kabir created group \"Goa Trip Gang\"");
for (; day <= end; day.setDate(day.getDate() + 1)) {
  const y = day.getFullYear(), m = day.getMonth(), d = day.getDate();
  if (chance(0.85)) {
    const starter = chance(0.75) ? "Rohan" : weightedMember(["Rohan"]);
    say(new Date(y, m, d, 8 + Math.floor(random() * 2), Math.floor(random() * 60)), starter, pick(["good morning", "gm gm", "who is up", "chai?"]));
  }
  const sunday = day.getDay() === 0;
  const evening = new Date(y, m, d, sunday ? 22 : 19 + Math.floor(random() * 3), Math.floor(random() * 20));
  conversation(evening, sunday ? 30 + Math.floor(random() * 15) : 6 + Math.floor(random() * 12));
  if (chance(0.35)) {
    const night = new Date(y, m, d + 1, 1 + Math.floor(random() * 3), Math.floor(random() * 60));
    for (let i = 0; i < 2 + Math.floor(random() * 3); i++) {
      night.setMinutes(night.getMinutes() + 1 + Math.floor(random() * 6));
      say(night, chance(0.85) ? "Kabir" : "Zoya", pick(NIGHT));
    }
  }
}
// A few big days that become the "moments of the year".
const moments: [Date, string, string][] = [
  [new Date(2026, 2, 14, 21, 0), "Priya", "OFFICIAL: Goa is happening. 14 to 17 May. Everyone send 6,000 by Friday."],
  [new Date(2026, 2, 14, 21, 1), "Kabir", "I will book the hotel"],
  [new Date(2026, 2, 14, 21, 1, 30), "Meera", "the last hotel Kabir booked had no roof"],
  [new Date(2026, 4, 14, 6, 30), "Rohan", "we missed the train. all 8 of us. the train left with our bags"],
  [new Date(2026, 6, 12, 20, 0), "Ishaan", "hey guys what did I miss"],
  [new Date(2026, 6, 12, 20, 0, 40), "Priya", "Everything, Ishaan. You missed everything."],
  [new Date(2026, 9, 20, 23, 45), "Aarav", "I cooked biryani for the first time and the fire alarm is now my biggest fan 😂"],
  [new Date(2026, 11, 1, 21, 0), "Tara", "next year we actually go to Goa. I made a spreadsheet. It has 4 tabs. Please read it this time"],
];
for (const [time, author, text] of moments) {
  say(time, author, text);
  say(new Date(time.getTime() + 20_000), author === "Meera" ? "Priya" : "Meera", pick(LAUGHS));
  say(new Date(time.getTime() + 35_000), author === "Aarav" ? "Kabir" : "Aarav", pick(LAUGHS));
}

// iPhone format, because it keeps seconds: "[14/03/2026, 21:00:15] Priya: text".
// iPhone writes system lines with the group name as author and a hidden mark before the text.
const two = (n: number) => String(n).padStart(2, "0");
const text = lines
  .sort((a, b) => a.time.getTime() - b.time.getTime())
  .map(({ time: t, author, text }) => {
    const stamp = `[${two(t.getDate())}/${two(t.getMonth() + 1)}/${t.getFullYear()}, ${two(t.getHours())}:${two(t.getMinutes())}:${two(t.getSeconds())}]`;
    return author ? `${stamp} ${author}: ${text}` : `\u200e${stamp} Goa Trip Gang: \u200e${text}`;
  })
  .join("\n");
writeFileSync("public/sample/goa-trip-gang.txt", text + "\n");
console.log(`Wrote ${lines.length} messages to public/sample/goa-trip-gang.txt`);
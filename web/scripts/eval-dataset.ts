import { readFileSync, writeFileSync } from "node:fs";
import { buildDataset } from "../lib/eval/dataset";
import { parseChat } from "../lib/parser/parse";

const parsed = parseChat(readFileSync("public/sample/goa-trip-gang.txt", "utf8"));
if (!parsed.ok) throw new Error(parsed.reason);
const items = buildDataset(parsed.messages);
const file = items.map(({ name, messages, payload, wide }) => ({ name, messages, payload: { ...payload, wide } }));
writeFileSync(process.argv[2], JSON.stringify(file, null, 1));
console.log(items.map((i) => `${i.name}: ${i.messages} messages, ${i.payload.candidates.length} candidates, ${i.wide.length} wide, ${i.payload.members.length} members`).join("\n"));

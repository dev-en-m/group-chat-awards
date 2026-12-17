import type { Message } from "../parser/types";

// The group's name, from WhatsApp's own system lines. It stays in the browser, like every name.
// The last rename wins. With no such line, the cards simply leave the name out.
export function groupName(messages: Message[]): string | null {
  let name: string | null = null;
  for (const m of messages) {
    if (m.type !== "system") continue;
    const found =
      /(?:created group|changed the (?:subject|group name) (?:from ".*" )?to) "(.+)"/.exec(
        m.text,
      );
    if (found) name = found[1];
  }
  return name;
}

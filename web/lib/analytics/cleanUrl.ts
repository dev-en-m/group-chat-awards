import type { BeforeSendEvent } from "@vercel/analytics/next";

const HIDDEN = [
  { start: /^\/s\/[^/]+/, to: "/s/[code]" },
  { start: /^\/report\/[^/]+/, to: "/report/[id]" },
];

export function cleanUrl(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  const hidden = HIDDEN.find((h) => h.start.test(url.pathname));
  const path = hidden ? url.pathname.replace(hidden.start, hidden.to) : url.pathname;
  return url.origin + path;
}

export function cleanEvent(event: BeforeSendEvent): BeforeSendEvent | null {
  const url = cleanUrl(event.url);
  return url === null ? null : { ...event, url };
}

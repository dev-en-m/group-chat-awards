import type { BeforeSendEvent } from "@vercel/analytics/next";

const HIDDEN = [
  { start: /^\/s\/[^/]+/, to: "/s/[code]" },
  { start: /^\/report\/[^/]+/, to: "/report/[id]" },
];

export function cleanPath(path: string): string {
  const hidden = HIDDEN.find((h) => h.start.test(path));
  return hidden ? path.replace(hidden.start, hidden.to) : path;
}

export function cleanUrl(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  return url.origin + cleanPath(url.pathname);
}

export function cleanEvent(event: BeforeSendEvent): BeforeSendEvent | null {
  const url = cleanUrl(event.url);
  return url === null ? null : { ...event, url };
}

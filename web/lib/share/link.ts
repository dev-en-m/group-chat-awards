import { SITE_URL } from "../config";
import { restoreNames, type CodeBook } from "../privacy/names";

const toBase64Url = (text: string) =>
  btoa(String.fromCharCode(...new TextEncoder().encode(text)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

const fromBase64Url = (text: string) => {
  const bytes = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
  return new TextDecoder().decode(Uint8Array.from(bytes, (c) => c.charCodeAt(0)));
};

export const encodeNames = (book: CodeBook) =>
  toBase64Url(JSON.stringify(Object.fromEntries(book.toName)));

export function decodeNames(fragment: string): CodeBook {
  const toName = new Map<string, string>();
  try {
    const map = JSON.parse(fromBase64Url(fragment)) as Record<string, unknown>;
    for (const [code, name] of Object.entries(map))
      if (typeof name === "string") toName.set(code, name);
  } catch {
    toName.clear();
  }
  return { toCode: new Map(), toName };
}

export const shareUrl = (code: string, book: CodeBook) =>
  `${SITE_URL}/s/${code}#${encodeNames(book)}`;

export function restoreDeep<T>(value: T, book: CodeBook): T {
  if (typeof value === "string") return restoreNames(value, book) as T;
  if (Array.isArray(value)) return value.map((v) => restoreDeep(v, book)) as T;
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, restoreDeep(v, book)]),
    ) as T;
  return value;
}

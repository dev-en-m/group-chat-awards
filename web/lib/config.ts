// One place for the addresses. Vercel sets them in production, and .env.local sets them on your Mac.
export const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080";
export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
export const SITE_DOMAIN = new URL(SITE_URL).host; // the watermark on free cards

export function loginUrl(returnPath: string): string {
  return `${API_URL}/auth/login?return_to=${encodeURIComponent(SITE_URL + returnPath)}`;
}

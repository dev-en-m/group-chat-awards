export type Device = "android" | "iphone" | "desktop";

// The phone decides which export steps we show. On a computer we show both, with a switch.
export function detectDevice(userAgent: string): Device {
  if (/iPhone|iPad|iPod/i.test(userAgent)) return "iphone";
  if (/Android/i.test(userAgent)) return "android";
  return "desktop";
}
import type { CaptureResult } from "posthog-js";
import { cleanPath, cleanUrl } from "./cleanUrl";

type Props = Record<string, unknown>;

const URLISH = /(url|referrer|pathname)$/i;

function cleanValue(value: unknown): unknown {
  if (typeof value !== "string" || value.startsWith("$")) return value;
  if (value.startsWith("/")) return cleanPath(value.split(/[?#]/)[0]);
  return cleanUrl(value) ?? undefined;
}

function cleanProps(props: Props): Props {
  const out: Props = {};
  for (const [key, value] of Object.entries(props)) {
    if (!URLISH.test(key)) {
      out[key] = value;
      continue;
    }
    const cleaned = cleanValue(value);
    if (cleaned !== undefined) out[key] = cleaned;
  }
  return out;
}

export function cleanCapture(cr: CaptureResult): CaptureResult {
  return {
    ...cr,
    properties: cleanProps(cr.properties),
    ...(cr.$set && { $set: cleanProps(cr.$set) }),
    ...(cr.$set_once && { $set_once: cleanProps(cr.$set_once) }),
  };
}

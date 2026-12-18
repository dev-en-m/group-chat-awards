import type { Device } from "../device";

export const BUCKETS = ["under 500", "500 to 1k", "1k to 5k", "5k to 20k", "over 20k"] as const;
export type Bucket = (typeof BUCKETS)[number];
export type Reason = "wrong_file_type" | "not_whatsapp_export" | "too_small";
export type Currency = "inr" | "usd";

export type EventMap = {
  landing_viewed: undefined;
  sample_started: undefined;
  upload_started: { device: Device };
  parse_succeeded: { members: number; messages_bucket: Bucket };
  parse_failed: { reason: Reason };
  free_awards_completed: { awards_seen: number };
  paywall_viewed: undefined;
  consent_accepted: undefined;
  sign_in_started: undefined;
  signed_in: undefined;
  checkout_started: { currency: Currency };
  payment_succeeded: { currency: Currency };
  speeches_generated: { fallbacks: number };
  share_created: undefined;
};

const WORDS = new Set<string>(["android", "iphone", "desktop", "wrong_file_type", "not_whatsapp_export", "too_small", "inr", "usd", ...BUCKETS]);

export function safeProps(props: Record<string, unknown>): Record<string, number | boolean | string> {
  const out: Record<string, number | boolean | string> = {};
  for (const [key, value] of Object.entries(props)) {
    if (typeof value === "boolean" || (typeof value === "number" && Number.isFinite(value))) out[key] = value;
    else if (typeof value === "string" && WORDS.has(value)) out[key] = value;
  }
  return out;
}

export function messagesBucket(n: number): Bucket {
  if (n < 500) return BUCKETS[0];
  if (n < 1000) return BUCKETS[1];
  if (n < 5000) return BUCKETS[2];
  if (n < 20000) return BUCKETS[3];
  return BUCKETS[4];
}

export const currencyFor = (country: string | null): Currency => (country === "IN" ? "inr" : "usd");

export const rememberCurrency = (storage: Pick<Storage, "setItem"> | null, currency: Currency) =>
  storage?.setItem("ga_currency", currency);

export const recallCurrency = (storage: Pick<Storage, "getItem"> | null): Currency =>
  storage?.getItem("ga_currency") === "inr" ? "inr" : "usd";

export type Client = {
  capture(event: string, props: Record<string, unknown>): void;
  identify(id: string): void;
};

const EARLY = 50;

export function createTracker() {
  let client: Client | null = null;
  let early: Array<(c: Client) => void> = [];
  const run = (job: (c: Client) => void) => {
    if (client) job(client);
    else if (early.length < EARLY) early.push(job);
  };
  return {
    attach(c: Client) {
      client = c;
      early.forEach((job) => job(c));
      early = [];
    },
    track<K extends keyof EventMap>(event: K, props?: EventMap[K]) {
      const clean = safeProps((props ?? {}) as Record<string, unknown>);
      run((c) => c.capture(event, clean));
    },
    identify(id: string) {
      run((c) => c.identify(id));
    },
  };
}

export function createOnce(storage: Pick<Storage, "getItem" | "setItem"> | null) {
  return (key: string): boolean => {
    if (!storage) return true;
    if (storage.getItem(key)) return false;
    storage.setItem(key, "1");
    return true;
  };
}

export const tracker = createTracker();
export const track = tracker.track;

import { describe, expect, it, vi } from "vitest";
import { createOnce, createTracker, currencyFor, messagesBucket, recallCurrency, rememberCurrency, safeProps } from "./track";

describe("safeProps", () => {
  it("keeps numbers, booleans and the fixed words", () => {
    expect(safeProps({ members: 8, fell: true, device: "android", currency: "inr", messages_bucket: "1k to 5k", reason: "too_small" })).toEqual({
      members: 8,
      fell: true,
      device: "android",
      currency: "inr",
      messages_bucket: "1k to 5k",
      reason: "too_small",
    });
  });

  it("drops a name, a message, and any other text", () => {
    expect(safeProps({ who: "Rohan", text: "lol the goa plan is official", device: "android" })).toEqual({ device: "android" });
  });

  it("drops objects, arrays, null, undefined and numbers that are not finite", () => {
    expect(safeProps({ a: { b: 1 }, b: [1], c: null, d: undefined, e: NaN, f: Infinity, ok: 2 })).toEqual({ ok: 2 });
  });
});

describe("messagesBucket", () => {
  it("puts a count in a bucket", () => {
    expect(messagesBucket(0)).toBe("under 500");
    expect(messagesBucket(499)).toBe("under 500");
    expect(messagesBucket(500)).toBe("500 to 1k");
    expect(messagesBucket(1000)).toBe("1k to 5k");
    expect(messagesBucket(5000)).toBe("5k to 20k");
    expect(messagesBucket(20000)).toBe("over 20k");
  });

  it("only gives words that safeProps keeps", () => {
    for (const n of [0, 600, 2000, 9000, 50000]) expect(safeProps({ b: messagesBucket(n) })).toEqual({ b: messagesBucket(n) });
  });
});

describe("currencyFor", () => {
  it("matches the server: rupees for India, dollars for everyone else", () => {
    expect(currencyFor("IN")).toBe("inr");
    expect(currencyFor("US")).toBe("usd");
    expect(currencyFor(null)).toBe("usd");
  });
});

describe("tracker", () => {
  const client = () => ({ capture: vi.fn(), identify: vi.fn() });

  it("sends an event with safe properties", () => {
    const c = client();
    const t = createTracker();
    t.attach(c);
    t.track("upload_started", { device: "iphone" });
    t.track("paywall_viewed");
    expect(c.capture).toHaveBeenNthCalledWith(1, "upload_started", { device: "iphone" });
    expect(c.capture).toHaveBeenNthCalledWith(2, "paywall_viewed", {});
  });

  it("keeps early events and sends them when the client arrives", () => {
    const c = client();
    const t = createTracker();
    t.track("landing_viewed");
    t.identify("user-1");
    expect(c.capture).not.toHaveBeenCalled();
    t.attach(c);
    expect(c.capture).toHaveBeenCalledWith("landing_viewed", {});
    expect(c.identify).toHaveBeenCalledWith("user-1");
  });

  it("keeps at most 50 early events", () => {
    const c = client();
    const t = createTracker();
    for (let i = 0; i < 80; i++) t.track("paywall_viewed");
    t.attach(c);
    expect(c.capture).toHaveBeenCalledTimes(50);
  });

  it("identifies at once when the client is there", () => {
    const c = client();
    const t = createTracker();
    t.attach(c);
    t.identify("user-2");
    expect(c.identify).toHaveBeenCalledWith("user-2");
  });
});

describe("createOnce", () => {
  it("is true the first time for a key, and false after", () => {
    const store = new Map<string, string>();
    const once = createOnce({ getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v) });
    expect(once("signed_in")).toBe(true);
    expect(once("signed_in")).toBe(false);
    expect(once("other")).toBe(true);
  });

  it("is true when there is no storage, so no event is lost", () => {
    expect(createOnce(null)("signed_in")).toBe(true);
  });
});

describe("remembering the currency across the checkout", () => {
  it("gives back what was stored, and dollars when nothing or something odd is stored", () => {
    const store = new Map<string, string>();
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    expect(recallCurrency(storage)).toBe("usd");
    rememberCurrency(storage, "inr");
    expect(recallCurrency(storage)).toBe("inr");
    store.set("ga_currency", "Rohan");
    expect(recallCurrency(storage)).toBe("usd");
  });

  it("does nothing without storage", () => {
    expect(() => rememberCurrency(null, "inr")).not.toThrow();
    expect(recallCurrency(null)).toBe("usd");
  });
});

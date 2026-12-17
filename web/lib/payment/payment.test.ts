import { afterEach, describe, expect, it, vi } from "vitest";
import { priceLabel, startCheckout, waitForPaid } from "./payment";

afterEach(() => vi.unstubAllGlobals());

describe("priceLabel", () => {
  it("shows rupees for India and dollars for everyone else", () => {
    expect(priceLabel("IN")).toBe("₹99");
    expect(priceLabel("US")).toBe("$2.99");
    expect(priceLabel(null)).toBe("$2.99");
  });
});

describe("waitForPaid", () => {
  it("returns as soon as the status is not created", async () => {
    const get = vi
      .fn()
      .mockResolvedValueOnce({ status: "created" })
      .mockResolvedValueOnce({ status: "paid" });
    const got = await waitForPaid(get, { tries: 5, delayMs: 0 });
    expect(got?.status).toBe("paid");
    expect(get).toHaveBeenCalledTimes(2);
  });

  it("gives up after the last try", async () => {
    const get = vi.fn().mockResolvedValue({ status: "created" });
    expect(await waitForPaid(get, { tries: 3, delayMs: 0 })).toBeNull();
    expect(get).toHaveBeenCalledTimes(3);
  });

  it("stops when told to", async () => {
    const get = vi.fn().mockResolvedValue({ status: "created" });
    const ctl = new AbortController();
    ctl.abort();
    expect(
      await waitForPaid(get, { tries: 3, delayMs: 0, signal: ctl.signal }),
    ).toBeNull();
    expect(get).not.toHaveBeenCalled();
  });
});

describe("startCheckout", () => {
  it("asks the API for a checkout address with the country", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ url: "https://checkout.example/s" })),
      );
    vi.stubGlobal("fetch", fetchMock);
    expect(await startCheckout("r1", "IN")).toBe("https://checkout.example/s");
    expect(fetchMock.mock.calls[0][0]).toBe(
      "http://localhost:8080/v1/reports/r1/checkout",
    );
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      country: "IN",
    });
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import { apiFetch, endSession } from "./api";

const json = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), { status });

afterEach(() => vi.unstubAllGlobals());

describe("apiFetch", () => {
  it("sends the session cookie and reads JSON", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(json({ id: "1", email: "a@example.com" }, 200));
    vi.stubGlobal("fetch", fetchMock);
    const me = await apiFetch<{ email: string }>("/v1/me");
    expect(me.email).toBe("a@example.com");
    expect(fetchMock.mock.calls[0][0]).toBe("http://localhost:8080/v1/me");
    expect(fetchMock.mock.calls[0][1].credentials).toBe("include");
  });

  it("turns an error reply into ApiError with the status", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(json({ error: "not signed in" }, 401)),
    );
    await expect(apiFetch("/v1/me")).rejects.toMatchObject({
      status: 401,
      message: "not signed in",
    });
  });

  it("returns nothing for 204", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(null, { status: 204 })),
    );
    await expect(
      apiFetch("/auth/logout", { method: "POST" }),
    ).resolves.toBeUndefined();
  });
});

describe("endSession", () => {
  it("goes to the WorkOS logout address when the API gives one", async () => {
    const assign = vi.fn();
    vi.stubGlobal("window", { location: { assign } });
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          json({ logoutUrl: "https://auth.example/logout?x=1" }, 200),
        ),
    );
    await endSession();
    expect(assign).toHaveBeenCalledWith("https://auth.example/logout?x=1");
  });

  it("goes home when there is no WorkOS session to end", async () => {
    const assign = vi.fn();
    vi.stubGlobal("window", { location: { assign } });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(null, { status: 204 })),
    );
    await endSession();
    expect(assign).toHaveBeenCalledWith("/");
  });
});

describe("generateReport", () => {
  it("posts the stored sample output only when one is given", async () => {
    const fetchMock = vi
      .fn()
      .mockImplementation(async () =>
        json({ result: { personality: "p" }, fallbacks: 0 }, 200),
      );
    vi.stubGlobal("fetch", fetchMock);
    const { generateReport } = await import("./api");
    await generateReport("r1");
    await generateReport("r2", { personality: "stored" });
    expect(fetchMock.mock.calls[0][0]).toBe(
      "http://localhost:8080/v1/reports/r1/generate",
    );
    expect(fetchMock.mock.calls[0][1].body).toBe("{}");
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({
      result: { personality: "stored" },
    });
  });
});

describe("sendFeedback", () => {
  it("posts 1 for a thumbs up and 0 for a thumbs down", async () => {
    const fetchMock = vi
      .fn()
      .mockImplementation(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);
    const { sendFeedback } = await import("./api");
    await sendFeedback("r1", 1);
    await sendFeedback("r1", 0);
    expect(fetchMock.mock.calls[0][0]).toBe(
      "http://localhost:8080/v1/reports/r1/feedback",
    );
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ value: 1 });
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ value: 0 });
  });
});

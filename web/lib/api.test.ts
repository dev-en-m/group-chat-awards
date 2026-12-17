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

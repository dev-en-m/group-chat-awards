import { describe, expect, it, vi } from "vitest";
import { createSessionStore, navFor } from "./session";

describe("session store", () => {
  it("starts as loading, then becomes signed in with the email", async () => {
    const store = createSessionStore(() => Promise.resolve({ id: "u1", email: "a@b.c" }));
    expect(store.get()).toEqual({ status: "loading" });
    store.start();
    await vi.waitFor(() => expect(store.get()).toEqual({ status: "signed-in", id: "u1", email: "a@b.c" }));
  });

  it("becomes signed out when the call fails", async () => {
    const store = createSessionStore(() => Promise.reject(new Error("401")));
    store.start();
    await vi.waitFor(() => expect(store.get()).toEqual({ status: "signed-out" }));
  });

  it("asks the server one time, however many pages start it", async () => {
    const fetchMe = vi.fn(() => Promise.resolve({ id: "u1", email: "a@b.c" }));
    const store = createSessionStore(fetchMe);
    store.start();
    store.start();
    await vi.waitFor(() => expect(store.get().status).toBe("signed-in"));
    store.start();
    expect(fetchMe).toHaveBeenCalledTimes(1);
  });

  it("tells listeners about a change, and stops after unsubscribe", async () => {
    const store = createSessionStore(() => Promise.resolve({ id: "u1", email: "a@b.c" }));
    const listener = vi.fn();
    const off = store.subscribe(listener);
    store.start();
    await vi.waitFor(() => expect(listener).toHaveBeenCalledTimes(1));
    off();
    store.reset();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("asks again after a reset", async () => {
    const fetchMe = vi.fn(() => Promise.resolve({ id: "u1", email: "a@b.c" }));
    const store = createSessionStore(fetchMe);
    store.start();
    await vi.waitFor(() => expect(store.get().status).toBe("signed-in"));
    store.reset();
    expect(store.get()).toEqual({ status: "loading" });
    store.start();
    expect(fetchMe).toHaveBeenCalledTimes(2);
  });
});

describe("navFor", () => {
  it("sends a signed-in user to the reports, with links", () => {
    expect(navFor({ status: "signed-in", id: "u1", email: "a@b.c" })).toEqual({
      logoHref: "/overview",
      links: [
        { href: "/overview", label: "My reports" },
        { href: "/upload", label: "New report" },
      ],
    });
  });

  it("keeps the landing page for everyone else", () => {
    for (const status of ["loading", "signed-out"] as const)
      expect(navFor({ status })).toEqual({ logoHref: "/", links: [] });
  });
});

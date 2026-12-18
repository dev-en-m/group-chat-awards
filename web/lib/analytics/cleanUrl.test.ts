import { describe, expect, it } from "vitest";
import { cleanEvent, cleanPath, cleanUrl } from "./cleanUrl";

const SITE = "https://awards.devendram.com";

describe("cleanUrl", () => {
  it("drops the part after # so a share link never sends its name map", () => {
    const link = `${SITE}/s/Ab3dEfGh#eyJNZW1iZXIgQSI6IlJvaGFuIn0`;
    const cleaned = cleanUrl(link);
    expect(cleaned).toBe(`${SITE}/s/[code]`);
    expect(cleaned).not.toContain("#");
    expect(cleaned).not.toContain("Ab3dEfGh");
  });

  it("hides the share code, even with a long fragment and a query", () => {
    expect(cleanUrl(`${SITE}/s/xyz?utm=1#abc`)).toBe(`${SITE}/s/[code]`);
  });

  it("hides the report id", () => {
    expect(cleanUrl(`${SITE}/report/0a1b2c3d-4e5f`)).toBe(`${SITE}/report/[id]`);
  });

  it("drops the query string", () => {
    expect(cleanUrl(`${SITE}/paywall?session_id=cs_test_123&x=y`)).toBe(`${SITE}/paywall`);
  });

  it("keeps ordinary pages as they are", () => {
    for (const path of ["/", "/upload", "/overview", "/consent", "/awards"])
      expect(cleanUrl(SITE + path)).toBe(SITE + path);
  });

  it("keeps the host and the port, so local pages stay local", () => {
    expect(cleanUrl("http://localhost:3000/s/abc#def")).toBe("http://localhost:3000/s/[code]");
  });

  it("returns null for a value that is not a URL", () => {
    expect(cleanUrl("not a url")).toBeNull();
  });
});

describe("cleanEvent", () => {
  it("cleans the url and keeps the event type", () => {
    expect(cleanEvent({ type: "pageview", url: `${SITE}/s/abc#names` })).toEqual({
      type: "pageview",
      url: `${SITE}/s/[code]`,
    });
  });

  it("drops an event with a url that cannot be read", () => {
    expect(cleanEvent({ type: "event", url: "???" })).toBeNull();
  });
});

describe("cleanPath", () => {
  it("hides codes and ids in a path", () => {
    expect(cleanPath("/s/abc")).toBe("/s/[code]");
    expect(cleanPath("/report/123/extra")).toBe("/report/[id]/extra");
    expect(cleanPath("/upload")).toBe("/upload");
  });
});

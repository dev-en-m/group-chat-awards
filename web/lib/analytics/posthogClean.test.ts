import { describe, expect, it } from "vitest";
import { cleanCapture } from "./posthogClean";

const SITE = "https://awards.devendram.com";
const base = { uuid: "u", event: "paywall_viewed" };

describe("cleanCapture", () => {
  it("cleans every url, path and referrer that PostHog adds", () => {
    const out = cleanCapture({
      ...base,
      properties: {
        $current_url: `${SITE}/s/Ab3dEfGh?x=1#eyJNZW1iZXIgQSI6IlJvaGFuIn0`,
        $pathname: "/s/Ab3dEfGh",
        $referrer: `${SITE}/report/0a1b2c3d`,
        $session_entry_url: `${SITE}/s/Ab3dEfGh#names`,
        $session_entry_pathname: "/report/0a1b2c3d",
        $referring_domain: "awards.devendram.com",
        members: 8,
      },
    })!;
    expect(out.properties).toEqual({
      $current_url: `${SITE}/s/[code]`,
      $pathname: "/s/[code]",
      $referrer: `${SITE}/report/[id]`,
      $session_entry_url: `${SITE}/s/[code]`,
      $session_entry_pathname: "/report/[id]",
      $referring_domain: "awards.devendram.com",
      members: 8,
    });
  });

  it("cleans the values inside $set and $set_once, and keeps $direct", () => {
    const out = cleanCapture({
      ...base,
      properties: { $referrer: "$direct" },
      $set: { $current_url: `${SITE}/s/abc#x` },
      $set_once: { $initial_current_url: `${SITE}/s/abc?y=1#x`, $initial_referrer: "$direct", $initial_pathname: "/s/abc" },
    })!;
    expect(out.properties.$referrer).toBe("$direct");
    expect(out.$set).toEqual({ $current_url: `${SITE}/s/[code]` });
    expect(out.$set_once).toEqual({ $initial_current_url: `${SITE}/s/[code]`, $initial_referrer: "$direct", $initial_pathname: "/s/[code]" });
  });

  it("removes a url value that cannot be read", () => {
    const out = cleanCapture({ ...base, properties: { $current_url: "garbage text", members: 2 } })!;
    expect(out.properties).toEqual({ members: 2 });
  });

  it("leaves the other fields of the event as they are", () => {
    const out = cleanCapture({ ...base, properties: {}, $unset: ["x"] })!;
    expect(out.uuid).toBe("u");
    expect(out.event).toBe("paywall_viewed");
    expect(out.$unset).toEqual(["x"]);
  });
});

import { describe, expect, it } from "vitest";
import { detectDevice } from "./device";

describe("detectDevice", () => {
  it("finds the phone from the user agent", () => {
    expect(
      detectDevice(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15",
      ),
    ).toBe("iphone");
    expect(
      detectDevice(
        "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/131.0 Mobile",
      ),
    ).toBe("android");
    expect(
      detectDevice(
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0",
      ),
    ).toBe("desktop");
  });
});

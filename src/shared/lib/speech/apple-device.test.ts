import { describe, expect, it } from "vitest";

import { isAppleMobile } from "./apple-device";

describe("isAppleMobile", () => {
  it("recognizes iPhone Safari, the SahaFit iOS app and iPadOS presenting itself as a Mac", () => {
    expect(
      isAppleMobile(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
      ),
    ).toBe(true);
    expect(
      isAppleMobile(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 SahaFitApp/ios",
      ),
    ).toBe(true);
    expect(
      isAppleMobile(
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15",
        5,
      ),
    ).toBe(true);
  });

  it("leaves out a Mac, Android and Windows", () => {
    expect(
      isAppleMobile(
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15",
        0,
      ),
    ).toBe(false);
    expect(
      isAppleMobile("Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Mobile Safari/537.36"),
    ).toBe(false);
    expect(
      isAppleMobile(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Safari/537.36 Edg/129.0",
      ),
    ).toBe(false);
  });
});

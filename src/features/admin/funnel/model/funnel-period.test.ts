import { describe, expect, it } from "vitest";

import { funnelPeriodStart, parseFunnelPeriod } from "./funnel-period";

const now = new Date("2026-10-21T15:30:00Z");

describe("funnel periods", () => {
  it("reads the period of the address, 30 days otherwise", () => {
    expect(parseFunnelPeriod("7")).toBe("7");
    expect(parseFunnelPeriod("90")).toBe("90");
    expect(parseFunnelPeriod("launch")).toBe("launch");
    expect(parseFunnelPeriod("365")).toBe("30");
    expect(parseFunnelPeriod(["7", "90"])).toBe("30");
    expect(parseFunnelPeriod(undefined)).toBe("30");
  });

  it("starts at 00:00 UTC of its first day, today included", () => {
    expect(funnelPeriodStart("7", now).toISOString()).toBe("2026-10-15T00:00:00.000Z");
    expect(funnelPeriodStart("30", now).toISOString()).toBe("2026-09-22T00:00:00.000Z");
    expect(funnelPeriodStart("90", now).toISOString()).toBe("2026-07-24T00:00:00.000Z");
  });

  it("starts on the day the payments opened for the launch period", () => {
    expect(funnelPeriodStart("launch", now).toISOString()).toBe("2026-09-28T00:00:00.000Z");
  });
});

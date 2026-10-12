import { describe, expect, it } from "vitest";

import { interruptionView } from "./interruption-view";

const T0 = Date.UTC(2026, 8, 20, 7, 0, 0);

describe("interruption banner", () => {
  it("shows the hidden time while the GPS is not back yet", () => {
    expect(interruptionView({ hiddenAt: T0, returnedAt: T0 + 95_000, measured: false, gapMs: null, straightLineM: null })).toEqual({
      durationMs: 95_000,
      distance: { kind: "measuring" },
    });
  });

  it("then the gap and its straight line (never counted), or says the distance is unknown without one", () => {
    expect(interruptionView({ hiddenAt: T0, returnedAt: T0 + 95_000, measured: true, gapMs: 101_000, straightLineM: 312.4 })).toEqual({
      durationMs: 101_000,
      distance: { kind: "straight_line", meters: 312.4 },
    });
    const withoutLine = interruptionView({ hiddenAt: T0, returnedAt: T0 + 95_000, measured: true, gapMs: 101_000, straightLineM: null });
    expect(withoutLine.distance).toEqual({ kind: "unknown" });
    expect(interruptionView({ hiddenAt: T0, returnedAt: T0 + 95_000, measured: true, gapMs: null, straightLineM: Number.NaN })).toEqual({
      durationMs: 95_000,
      distance: { kind: "unknown" },
    });
  });
});

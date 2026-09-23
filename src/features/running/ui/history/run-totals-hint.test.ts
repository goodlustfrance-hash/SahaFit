import { describe, expect, it } from "vitest";

import { totals } from "../../model/aggregate";
import { runningHistoryFr } from "../../i18n/running-history.fr";
import { runningHistoryEn } from "../../i18n/running-history.en";

describe("totals: the average pace and its hint", () => {
  it("describes the time actually used (time during which the distance was measured), not the active time shown next to it", () => {
    // 10 km GPS run, 60 min active, 50 min observed (10 min without signal)
    const sum = totals([
      {
        id: "a",
        startedAt: 0,
        mode: "free",
        distanceM: 10_000,
        distanceSource: "gps",
        activeMs: 3_600_000,
        observedMs: 3_000_000,
        activeKcal: null,
        calorieStatus: "unavailable",
        steps: null,
      },
    ]);
    expect(sum.activeMs).toBe(3_600_000);
    // 50 min / 10 km = 5:00 /km: the measured time, as the hint says
    expect(sum.avgPaceSecPerKm).toBe(300);
    expect(runningHistoryFr.totals.avg_pace_hint).toMatch(/^Temps pendant lequel la distance a été mesurée ÷ distance/);
    expect(runningHistoryEn.totals.avg_pace_hint).toMatch(/^Time during which the distance was measured ÷ distance/);
    expect(runningHistoryFr.totals.avg_pace_hint).not.toContain("Temps total");
  });
});

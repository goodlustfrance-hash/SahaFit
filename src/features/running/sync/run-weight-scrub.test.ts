import { describe, expect, it } from "vitest";

import { makeConfig, makePayload, makeSummary } from "./test-fixtures";
import { holdsWeight, withoutConfigWeight, withoutRunWeight, withoutSummaryWeight } from "./run-weight-scrub";
import { runConfigSchema, runSessionPayloadSchema } from "./run-sync.schema";

describe("run weight scrub (health-data consent withdrawn)", () => {
  it("removes the weight from the config and the calorie estimate, and keeps the estimate itself", () => {
    const config = withoutConfigWeight(makeConfig({ weightKg: 72 }));
    expect(config).toMatchObject({ weightKg: null, weightSource: null, mode: "free" });
    // Still a valid run config: a scrubbed run can be uploaded again
    expect(runConfigSchema.safeParse(config).success).toBe(true);

    const summary = withoutSummaryWeight(makeSummary());
    expect(summary.calories).toEqual({ status: "estimated", activeKcal: 350.25, reason: null, weightKg: null, model: "compendium-2011-met-v1" });
    expect(summary.distanceM).toBe(6_000.5);
  });

  it("scrubs a whole upload, which stays valid", () => {
    const payload = withoutRunWeight(makePayload());
    expect(payload.config).toMatchObject({ weightKg: null, weightSource: null });
    expect(payload.summary.calories).toMatchObject({ weightKg: null, activeKcal: 350.25 });
    expect(runSessionPayloadSchema.safeParse(payload).success).toBe(true);
    expect(holdsWeight(payload.config, payload.summary)).toBe(false);
    expect(holdsWeight(makePayload().config, makePayload().summary)).toBe(true);
  });

  it("returns the same object when there is nothing to remove, and never touches other JSON", () => {
    const config = makeConfig({ weightKg: null, weightSource: null });
    expect(withoutConfigWeight(config)).toBe(config);
    const summary = makeSummary({ calories: { status: "unavailable", activeKcal: null, reason: "no_weight", weightKg: null, model: "m" } });
    expect(withoutSummaryWeight(summary)).toBe(summary);
    const run = { config, summary, id: "x" };
    expect(withoutRunWeight(run)).toBe(run);
    for (const value of [null, undefined, 3, "text", [1, 2], {}, { calories: null }, { calories: [70] }]) {
      expect(withoutConfigWeight(value)).toBe(value);
      expect(withoutSummaryWeight(value)).toBe(value);
    }
    // A tombstone ({} config and summary) stays as it is
    expect(withoutRunWeight({ config: {}, summary: {} })).toEqual({ config: {}, summary: {} });
    // Only a weight source left: removed as well
    expect(withoutConfigWeight({ weightKg: null, weightSource: "profile" })).toEqual({ weightKg: null, weightSource: null });
  });
});

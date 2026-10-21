import { beforeEach, describe, expect, it, vi } from "vitest";

import { incrementUsage, incrementUsageSql } from "./usage.server";

const mocks = vi.hoisted(() => ({ executeRaw: vi.fn() }));
vi.mock("@/shared/lib/prisma", () => ({ prisma: { $executeRaw: mocks.executeRaw } }));

const now = new Date("2026-10-21T08:00:00Z");

describe("incrementUsageSql", () => {
  it("adds one to the day's total in a single statement, every value bound", () => {
    const query = incrementUsageSql("visit", "instagram'; DROP TABLE usage_counters; --", now);
    expect(query.values).toEqual(["2026-10-21", "visit", "instagram'; DROP TABLE usage_counters; --"]);
    expect(query.text).not.toContain("DROP TABLE");
    expect(query.text).toMatch(/INSERT INTO "usage_counters" \("day", "event", "label", "count"\)/);
    expect(query.text).toMatch(/VALUES \(\$1::date, \$2, \$3, 1\)/);
    expect(query.text).toMatch(/ON CONFLICT \("day", "event", "label"\) DO UPDATE SET "count" = "usage_counters"\."count" \+ 1/);
  });
});

describe("incrementUsage", () => {
  beforeEach(() => {
    mocks.executeRaw.mockReset().mockResolvedValue(1);
  });

  it("stores the normalised label", async () => {
    await incrementUsage("signup_source", "Instagram", now);
    await incrementUsage("signup_source", "Mon lien", now);
    await incrementUsage("signup_source", undefined, now);
    const labels = mocks.executeRaw.mock.calls.map(([query]) => (query as { values: unknown[] }).values[2]);
    expect(labels).toEqual(["instagram", "other", ""]);
  });

  it("never throws, the table missing included, and logs only the first failure", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    mocks.executeRaw.mockRejectedValue(new Error("relation \"usage_counters\" does not exist"));
    await expect(incrementUsage("visit", "direct", now)).resolves.toBeUndefined();
    await expect(incrementUsage("signup", "email", now)).resolves.toBeUndefined();
    mocks.executeRaw.mockImplementation(() => {
      throw new Error("client not ready");
    });
    await expect(incrementUsage("visit", "direct", now)).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0][0])).toContain("usage_counters");
    warn.mockRestore();
  });
});

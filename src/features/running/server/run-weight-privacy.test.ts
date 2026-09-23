import { describe, expect, it, vi } from "vitest";

import { hasHealthDataConsent, scrubRunWeights, scrubRunWeightsSql } from "./run-weight-privacy";

import type { PrismaClient } from "@prisma/client";

describe("scrubRunWeightsSql", () => {
  it("binds the user id as a parameter and only targets that user's live runs", () => {
    const userId = "user-a'; DROP TABLE run_sessions; --";
    const query = scrubRunWeightsSql(userId);
    expect(query.values).toEqual([userId]);
    expect(query.text).not.toContain("DROP TABLE");
    expect(query.text).toMatch(/UPDATE "run_sessions"/);
    expect(query.text).toMatch(/WHERE "userId" = \$1\s+AND "deletedAt" IS NULL/);
  });

  it("nulls the column and the JSON copies, and keeps the calorie estimate", () => {
    const text = scrubRunWeightsSql("user-a").text;
    expect(text).toContain("\"weightKg\" = NULL");
    expect(text).toContain("jsonb_set(jsonb_set(\"config\", '{weightKg}', 'null'::jsonb), '{weightSource}', 'null'::jsonb)");
    expect(text).toContain("jsonb_set(\"summary\", '{calories,weightKg}', 'null'::jsonb)");
    expect(text).not.toContain("activeKcal");
    expect(text).not.toContain("revision");
    expect(text).toContain("\"updatedAt\" = CURRENT_TIMESTAMP");
  });

  it("runs it through $executeRaw (usable in a batch transaction)", async () => {
    const executeRaw = vi.fn(() => Promise.resolve(4));
    const db = { $executeRaw: executeRaw } as unknown as Pick<PrismaClient, "$executeRaw">;
    await expect(scrubRunWeights(db, "user-a")).resolves.toBe(4);
    expect(executeRaw).toHaveBeenCalledTimes(1);
    expect((executeRaw.mock.calls[0] as unknown[])[0]).toMatchObject({ values: ["user-a"] });
  });
});

describe("hasHealthDataConsent", () => {
  const dbWith = (onboardingPreferences: unknown, found = true) =>
    ({ user: { findUnique: async () => (found ? { onboardingPreferences } : null) } }) as unknown as Pick<PrismaClient, "user">;

  it("is true only when the profile says so", async () => {
    expect(await hasHealthDataConsent(dbWith({ healthDataConsent: true, weightKg: 70 }), "user-a")).toBe(true);
    expect(await hasHealthDataConsent(dbWith({ healthDataConsent: false }), "user-a")).toBe(false);
    expect(await hasHealthDataConsent(dbWith({ weightKg: 70 }), "user-a")).toBe(false);
    expect(await hasHealthDataConsent(dbWith(null), "user-a")).toBe(false);
    expect(await hasHealthDataConsent(dbWith({ healthDataConsent: "yes" }), "user-a")).toBe(false);
    expect(await hasHealthDataConsent(dbWith(undefined, false), "user-a")).toBe(false);
  });
});

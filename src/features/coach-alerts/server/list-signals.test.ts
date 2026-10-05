import { beforeEach, describe, expect, it, vi } from "vitest";

import { countOpenSignalsForCoach, listSignalsForCoach } from "./list-signals";

import type { Access } from "@/features/billing/model/access";

import { FREE_ACCESS } from "@/features/billing/model/access";

const mocks = vi.hoisted(() => ({
  prisma: { user: { findUnique: vi.fn() }, aiSignal: { count: vi.fn(), findMany: vi.fn() } },
  getAccess: vi.fn(),
}));
// Hoisted above the imports by vitest
vi.mock("@/shared/lib/prisma", () => ({ prisma: mocks.prisma }));
vi.mock("@/features/billing/server/access.server", () => ({ getAccess: mocks.getAccess }));

const COACH_PLAN: Access = {
  tier: "coach_elite",
  premium: true,
  source: "store",
  coachPlan: "coach_elite",
  maxStudents: null,
  subscription: null,
  trialOnly: false,
};

const asCoach = (access: Access) => {
  mocks.prisma.user.findUnique.mockResolvedValue({ onboardingPreferences: { accountType: "coach" } });
  mocks.getAccess.mockResolvedValue(access);
};

beforeEach(() => {
  mocks.prisma.user.findUnique.mockReset();
  mocks.prisma.aiSignal.count.mockReset().mockResolvedValue(3);
  mocks.prisma.aiSignal.findMany.mockReset().mockResolvedValue([]);
  mocks.getAccess.mockReset();
});

describe("coach alert lists", () => {
  it("lists and counts the students' alerts of a coach with a coach plan", async () => {
    asCoach(COACH_PLAN);
    await expect(countOpenSignalsForCoach("coach-a")).resolves.toBe(3);
    await listSignalsForCoach("coach-a", "open");
    const where = mocks.prisma.aiSignal.findMany.mock.calls[0][0].where;
    expect(where.AND).toEqual([expect.objectContaining({ audience: "coach_and_admin", userId: { not: "coach-a" } }), { status: "open" }]);
  });

  it("shows nothing to a coach account without a coach plan in force", async () => {
    asCoach({ ...FREE_ACCESS, tier: "premium", premium: true, source: "grant" });
    await expect(countOpenSignalsForCoach("free-coach")).resolves.toBe(0);
    await expect(listSignalsForCoach("free-coach", "all")).resolves.toEqual([]);
    expect(mocks.prisma.aiSignal.count).not.toHaveBeenCalled();
    expect(mocks.prisma.aiSignal.findMany).not.toHaveBeenCalled();
  });

  it("shows nothing to a member who is not a coach", async () => {
    mocks.prisma.user.findUnique.mockResolvedValue({ onboardingPreferences: { accountType: "individual" } });
    mocks.getAccess.mockResolvedValue(COACH_PLAN);
    await expect(countOpenSignalsForCoach("publisher")).resolves.toBe(0);
    await expect(listSignalsForCoach("publisher", "open")).resolves.toEqual([]);
    expect(mocks.prisma.aiSignal.findMany).not.toHaveBeenCalled();
  });
});

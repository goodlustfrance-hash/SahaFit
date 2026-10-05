import { beforeEach, describe, expect, it, vi } from "vitest";

import { setSignalStatusAction } from "./signal-status.action";

import type { Access } from "@/features/billing/model/access";

import { FREE_ACCESS } from "@/features/billing/model/access";

const mocks = vi.hoisted(() => ({
  prisma: { user: { findUnique: vi.fn() }, aiSignal: { count: vi.fn(), update: vi.fn() } },
  getAccess: vi.fn(),
  user: { id: "coach-a", email: "coach@example.test", role: "user" },
}));
// Hoisted above the imports by vitest
vi.mock("@/shared/lib/prisma", () => ({ prisma: mocks.prisma }));
vi.mock("@/features/billing/server/access.server", () => ({ getAccess: mocks.getAccess }));
vi.mock("@/entities/user/model/get-server-session-user", () => ({ serverAuth: async () => mocks.user }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const COACH_PLAN: Access = {
  tier: "coach_pro",
  premium: true,
  source: "stripe",
  coachPlan: "coach_pro",
  maxStudents: 30,
  subscription: null,
  trialOnly: false,
};

const resolve = () => setSignalStatusAction({ signalId: "signal-1", status: "resolved" });

beforeEach(() => {
  mocks.user = { id: "coach-a", email: "coach@example.test", role: "user" };
  mocks.prisma.user.findUnique.mockReset().mockResolvedValue({ onboardingPreferences: { accountType: "coach" } });
  mocks.prisma.aiSignal.count.mockReset().mockResolvedValue(1);
  mocks.prisma.aiSignal.update.mockReset().mockResolvedValue({});
  mocks.getAccess.mockReset().mockResolvedValue(COACH_PLAN);
});

describe("setSignalStatusAction", () => {
  it("lets a coach with a coach plan resolve an alert about their student", async () => {
    expect((await resolve())?.data).toEqual({ status: "resolved" });
    expect(mocks.prisma.aiSignal.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "signal-1" } }));
  });

  it("refuses a coach account whose coach plan is no longer in force", async () => {
    mocks.getAccess.mockResolvedValue(FREE_ACCESS);
    expect((await resolve())?.serverError).toBe("FORBIDDEN");
    expect(mocks.prisma.aiSignal.update).not.toHaveBeenCalled();
  });

  it("refuses an alert the coach does not see, and a member who is not a coach", async () => {
    mocks.prisma.aiSignal.count.mockResolvedValue(0);
    expect((await resolve())?.serverError).toBe("FORBIDDEN");
    mocks.prisma.user.findUnique.mockResolvedValue({ onboardingPreferences: { accountType: "individual" } });
    expect((await resolve())?.serverError).toBe("FORBIDDEN");
    expect(mocks.prisma.aiSignal.update).not.toHaveBeenCalled();
  });

  it("lets an admin handle any alert", async () => {
    mocks.user = { id: "admin", email: "admin@example.test", role: "admin" };
    mocks.prisma.user.findUnique.mockResolvedValue(null);
    expect((await resolve())?.data).toEqual({ status: "resolved" });
    expect(mocks.prisma.aiSignal.count).not.toHaveBeenCalled();
  });
});

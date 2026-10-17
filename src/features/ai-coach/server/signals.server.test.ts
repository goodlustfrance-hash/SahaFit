import { beforeEach, describe, expect, it, vi } from "vitest";

import { canHandleSignal, coachesOf, coachSignalsAccess, isLiveCoach } from "./signals.server";

import type { Access } from "@/features/billing/model/access";

import { FREE_ACCESS } from "@/features/billing/model/access";

const mocks = vi.hoisted(() => ({
  prisma: {
    userProgramEnrollment: { findMany: vi.fn() },
    user: { findUnique: vi.fn() },
    aiSignal: { count: vi.fn() },
  },
  getAccess: vi.fn(),
}));
// Hoisted above the imports by vitest
vi.mock("@/shared/lib/prisma", () => ({ prisma: mocks.prisma }));
vi.mock("@/features/billing/server/access.server", () => ({ getAccess: mocks.getAccess }));

const COACH_PLAN: Access = {
  tier: "coach_pro",
  premium: true,
  source: "stripe",
  coachPlan: "coach_pro",
  maxStudents: 30,
  subscription: null,
  trialOnly: false,
};
const PREMIUM_ONLY: Access = { ...FREE_ACCESS, tier: "premium", premium: true, source: "stripe" };

const coachType = { accountType: "coach" };
const memberType = { accountType: "individual" };

/** A program owner as the enrollment query selects it. */
const owner = (id: string, onboardingPreferences: unknown) => ({
  program: { owner: { id, email: `${id}@example.test`, firstName: id, lastName: "Doe", name: id, locale: "fr", onboardingPreferences } },
});

/** Who has which access, by user id (anyone else: free). */
const accessBy = (byId: Record<string, Access>) =>
  mocks.getAccess.mockImplementation(async (userId: string) => byId[userId] ?? FREE_ACCESS);

beforeEach(() => {
  mocks.prisma.userProgramEnrollment.findMany.mockReset();
  mocks.prisma.user.findUnique.mockReset();
  mocks.prisma.aiSignal.count.mockReset();
  mocks.getAccess.mockReset().mockResolvedValue(FREE_ACCESS);
});

describe("coachesOf", () => {
  it("keeps the program owners with a coach account and a coach plan in force", async () => {
    mocks.prisma.userProgramEnrollment.findMany.mockResolvedValue([owner("coach-a", coachType)]);
    accessBy({ "coach-a": COACH_PLAN });
    await expect(coachesOf("member")).resolves.toEqual([
      { id: "coach-a", email: "coach-a@example.test", name: "coach-a Doe", locale: "fr" },
    ]);
  });

  it("leaves out an owner who is a plain member, even a premium one, without reading their plan", async () => {
    mocks.prisma.userProgramEnrollment.findMany.mockResolvedValue([owner("publisher", memberType), owner("no-profile", null)]);
    accessBy({ publisher: COACH_PLAN, "no-profile": COACH_PLAN });
    await expect(coachesOf("member")).resolves.toEqual([]);
    expect(mocks.getAccess).not.toHaveBeenCalled();
  });

  it("leaves out a coach account without a coach plan in force (free, or Premium only)", async () => {
    mocks.prisma.userProgramEnrollment.findMany.mockResolvedValue([
      owner("free-coach", coachType),
      owner("premium-coach", coachType),
      owner("coach-a", coachType),
    ]);
    accessBy({ "premium-coach": PREMIUM_ONLY, "coach-a": COACH_PLAN });
    expect((await coachesOf("member")).map((coach) => coach.id)).toEqual(["coach-a"]);
  });

  it("counts a coach once over several programs and never the member themself", async () => {
    const enrollments = [owner("coach-a", coachType), owner("coach-a", coachType), owner("member", coachType)];
    mocks.prisma.userProgramEnrollment.findMany.mockResolvedValue(enrollments);
    accessBy({ "coach-a": COACH_PLAN, member: COACH_PLAN });
    expect((await coachesOf("member")).map((coach) => coach.id)).toEqual(["coach-a"]);
    expect(mocks.getAccess).toHaveBeenCalledTimes(1);
  });

  it("reads only the programs of owners who are not banned, so a banned coach gets no alert", async () => {
    const now = new Date("2026-10-17T10:00:00Z");
    mocks.prisma.userProgramEnrollment.findMany.mockResolvedValue([]);
    await expect(coachesOf("member", now)).resolves.toEqual([]);
    expect(mocks.prisma.userProgramEnrollment.findMany.mock.calls[0][0].where).toEqual({
      userId: "member",
      program: {
        ownerId: { not: null },
        AND: [{ OR: [{ ownerId: null }, { owner: { is: { OR: [{ banned: null }, { banned: false }, { banExpires: { lte: now } }] } } }] }],
      },
    });
  });
});

describe("isLiveCoach", () => {
  it("is true only for a coach account with a coach plan in force", async () => {
    accessBy({ "coach-a": COACH_PLAN, publisher: COACH_PLAN, "premium-coach": PREMIUM_ONLY });
    await expect(isLiveCoach({ id: "coach-a", onboardingPreferences: coachType })).resolves.toBe(true);
    await expect(isLiveCoach({ id: "publisher", onboardingPreferences: memberType })).resolves.toBe(false);
    await expect(isLiveCoach({ id: "premium-coach", onboardingPreferences: coachType })).resolves.toBe(false);
    await expect(isLiveCoach({ id: "free-coach", onboardingPreferences: coachType })).resolves.toBe(false);
  });
});

describe("coachSignalsAccess", () => {
  it("opens the alerts of the coach's students to a coach account with a coach plan", async () => {
    mocks.prisma.user.findUnique.mockResolvedValue({ onboardingPreferences: coachType });
    accessBy({ "coach-a": COACH_PLAN });
    await expect(coachSignalsAccess("coach-a")).resolves.toEqual({
      status: "open",
      where: {
        audience: "coach_and_admin",
        userId: { not: "coach-a" },
        user: { programEnrollments: { some: { program: { ownerId: "coach-a" } } } },
      },
    });
  });

  it("locks them for a coach account without a coach plan in force", async () => {
    mocks.prisma.user.findUnique.mockResolvedValue({ onboardingPreferences: coachType });
    accessBy({ "coach-a": PREMIUM_ONLY });
    await expect(coachSignalsAccess("coach-a")).resolves.toEqual({ status: "locked", where: null });
  });

  it("gives nothing to a member who is not a coach, whatever their plan", async () => {
    mocks.prisma.user.findUnique.mockResolvedValue({ onboardingPreferences: memberType });
    accessBy({ publisher: COACH_PLAN });
    await expect(coachSignalsAccess("publisher")).resolves.toEqual({ status: "none", where: null });
    mocks.prisma.user.findUnique.mockResolvedValue(null);
    await expect(coachSignalsAccess("gone")).resolves.toEqual({ status: "none", where: null });
  });
});

describe("canHandleSignal", () => {
  it("lets an admin handle any alert", async () => {
    await expect(canHandleSignal({ id: "admin", role: "admin" }, "signal-1")).resolves.toBe(true);
    expect(mocks.prisma.aiSignal.count).not.toHaveBeenCalled();
  });

  it("lets a coach with a coach plan handle only the alerts they see", async () => {
    mocks.prisma.user.findUnique.mockResolvedValue({ onboardingPreferences: coachType });
    accessBy({ "coach-a": COACH_PLAN });
    mocks.prisma.aiSignal.count.mockResolvedValueOnce(1).mockResolvedValueOnce(0);
    await expect(canHandleSignal({ id: "coach-a", role: "user" }, "signal-1")).resolves.toBe(true);
    await expect(canHandleSignal({ id: "coach-a", role: "user" }, "someone-elses")).resolves.toBe(false);
    expect(mocks.prisma.aiSignal.count).toHaveBeenLastCalledWith({
      where: { AND: [{ id: "someone-elses" }, expect.objectContaining({ audience: "coach_and_admin", userId: { not: "coach-a" } })] },
    });
  });

  it("refuses a coach without a coach plan and a plain member, without looking the alert up", async () => {
    mocks.prisma.user.findUnique.mockResolvedValue({ onboardingPreferences: coachType });
    await expect(canHandleSignal({ id: "free-coach", role: "user" }, "signal-1")).resolves.toBe(false);
    mocks.prisma.user.findUnique.mockResolvedValue({ onboardingPreferences: memberType });
    await expect(canHandleSignal({ id: "member", role: null }, "signal-1")).resolves.toBe(false);
    expect(mocks.prisma.aiSignal.count).not.toHaveBeenCalled();
  });
});

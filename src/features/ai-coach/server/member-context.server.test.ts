import { beforeEach, describe, expect, it, vi } from "vitest";

import { renderMemberContext } from "../model/prompts";
import { loadMemberSnapshot, loadRecentActivity } from "./member-context.server";

import type { Access } from "@/features/billing/model/access";

import { FREE_ACCESS } from "@/features/billing/model/access";

const mocks = vi.hoisted(() => ({
  prisma: {
    user: { findUnique: vi.fn() },
    aiMemberContext: { findUnique: vi.fn() },
    workoutSession: { count: vi.fn(), findMany: vi.fn(), findFirst: vi.fn() },
    runSession: { findMany: vi.fn(), findFirst: vi.fn() },
    userProgramEnrollment: { findMany: vi.fn() },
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

/** An active enrollment as the snapshot query selects it, in a program owned by `owner`. */
const enrollment = (title: string, owner: { id: string; accountType?: string } | null) => ({
  currentWeek: 1,
  currentSession: 2,
  completedSessions: 1,
  program: {
    title,
    titleEn: "",
    titleEs: "",
    titlePt: "",
    titleRu: "",
    titleZhCn: "",
    owner: owner && { id: owner.id, firstName: owner.id, lastName: "Doe", name: owner.id, onboardingPreferences: { accountType: owner.accountType } },
  },
});

beforeEach(() => {
  for (const model of Object.values(mocks.prisma)) for (const fn of Object.values(model)) fn.mockReset();
  mocks.prisma.user.findUnique.mockResolvedValue({ firstName: "Lina", name: "Lina", onboardingPreferences: {} });
  mocks.prisma.aiMemberContext.findUnique.mockResolvedValue(null);
  mocks.prisma.workoutSession.count.mockResolvedValue(0);
  mocks.prisma.workoutSession.findMany.mockResolvedValue([]);
  mocks.prisma.workoutSession.findFirst.mockResolvedValue(null);
  mocks.prisma.runSession.findMany.mockResolvedValue([]);
  mocks.prisma.runSession.findFirst.mockResolvedValue(null);
  mocks.getAccess.mockReset().mockImplementation(async (userId: string) => (userId === "coach-a" ? COACH_PLAN : FREE_ACCESS));
});

describe("loadMemberSnapshot", () => {
  it("names as coach only a program owner who gets the member's alerts (coach account, coach plan in force)", async () => {
    mocks.prisma.userProgramEnrollment.findMany.mockResolvedValue([
      enrollment("Boxe", { id: "coach-a", accountType: "coach" }),
      enrollment("Cardio", { id: "publisher", accountType: "individual" }),
      enrollment("Force", { id: "free-coach", accountType: "coach" }),
      enrollment("Mon programme", { id: "member", accountType: "coach" }),
      enrollment("Catalogue", null),
    ]);
    const snapshot = await loadMemberSnapshot("member", "fr", new Date("2026-10-02T10:00:00Z"));
    expect(snapshot.programs.map((program) => [program.title, program.coach])).toEqual([
      ["Boxe", "coach-a Doe"],
      ["Cardio", null],
      ["Force", null],
      ["Mon programme", null],
      ["Catalogue", null],
    ]);
    const text = renderMemberContext(snapshot);
    expect(text).toContain("Boxe: week 1, session 2, 1 sessions done (coach: coach-a Doe)");
    expect(text).not.toContain("publisher");
    expect(text).not.toContain("free-coach");
  });

  it("reads only the programs whose owner is not banned (a banned coach's programs are hidden from the member)", async () => {
    const now = new Date("2026-10-17T10:00:00Z");
    mocks.prisma.userProgramEnrollment.findMany.mockResolvedValue([]);
    await loadMemberSnapshot("member", "fr", now);
    expect(mocks.prisma.userProgramEnrollment.findMany.mock.calls[0][0].where).toEqual({
      userId: "member",
      isActive: true,
      completedAt: null,
      program: { OR: [{ ownerId: null }, { owner: { is: { OR: [{ banned: null }, { banned: false }, { banExpires: { lte: now } }] } } }] },
    });
  });
});

describe("loadRecentActivity", () => {
  it("lists the programs followed without a banned coach's", async () => {
    mocks.prisma.userProgramEnrollment.findMany.mockResolvedValue([]);
    await loadRecentActivity("member", "programs", 5, "fr");
    const where = mocks.prisma.userProgramEnrollment.findMany.mock.calls[0][0].where;
    expect(where).toMatchObject({ userId: "member" });
    expect(where.program.OR).toEqual([{ ownerId: null }, { owner: { is: expect.objectContaining({ OR: expect.any(Array) }) } }]);
  });
});
